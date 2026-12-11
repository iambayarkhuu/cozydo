import type { WeatherOverrideConfig } from '../types';

export interface WeatherSnapshot {
  city: string;
  temperatureC: number;
  condition: string;
  iconKind: 'sunny' | 'partly' | 'cloudy' | 'rain' | 'snow' | 'storm';
  isDay: boolean;
  fetchedAt: number;
}

export interface CitySearchResult {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

const WEATHER_CACHE_KEY = 'cozydo.weather.cache.v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

// Offline zero-permission & VPN-proof mapping from Windows/IANA timezones to city coordinates
const TIMEZONE_COORDS: Record<string, { city: string; lat: number; lon: number }> = {
  'Asia/Ulaanbaatar': { city: 'Ulaanbaatar', lat: 47.9184, lon: 106.9177 },
  'Asia/Ulan_Bator': { city: 'Ulaanbaatar', lat: 47.9184, lon: 106.9177 },
  'Ulaanbaatar Standard Time': { city: 'Ulaanbaatar', lat: 47.9184, lon: 106.9177 },
  'Asia/Hovd': { city: 'Khovd', lat: 48.0056, lon: 91.6419 },
  'Asia/Choibalsan': { city: 'Choibalsan', lat: 48.0726, lon: 114.5326 },
  'Asia/Tokyo': { city: 'Tokyo', lat: 35.6762, lon: 139.6503 },
  'Asia/Seoul': { city: 'Seoul', lat: 37.5665, lon: 126.978 },
  'Asia/Shanghai': { city: 'Shanghai', lat: 31.2304, lon: 121.4737 },
  'Asia/Taipei': { city: 'Taipei', lat: 25.033, lon: 121.5654 },
  'Asia/Singapore': { city: 'Singapore', lat: 1.3521, lon: 103.8198 },
  'Asia/Bangkok': { city: 'Bangkok', lat: 13.7563, lon: 100.5018 },
  'Europe/London': { city: 'London', lat: 51.5072, lon: -0.1276 },
  'Europe/Berlin': { city: 'Berlin', lat: 52.52, lon: 13.405 },
  'Europe/Paris': { city: 'Paris', lat: 48.8566, lon: 2.3522 },
  'America/New_York': { city: 'New York', lat: 40.7128, lon: -74.006 },
  'America/Chicago': { city: 'Chicago', lat: 41.8781, lon: -87.6298 },
  'America/Denver': { city: 'Denver', lat: 39.7392, lon: -104.9903 },
  'America/Los_Angeles': { city: 'Los Angeles', lat: 34.0522, lon: -118.2437 },
  'Australia/Sydney': { city: 'Sydney', lat: -33.8688, lon: 151.2093 },
};

function decodeWmoWeather(code: number): {
  condition: string;
  iconKind: WeatherSnapshot['iconKind'];
} {
  if (code === 0) return { condition: 'Sunny', iconKind: 'sunny' };
  if (code === 1 || code === 2) return { condition: 'Partly Sunny', iconKind: 'partly' };
  if (code === 3 || (code >= 45 && code <= 48)) return { condition: 'Cloudy', iconKind: 'cloudy' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'Rainy', iconKind: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'Snowy', iconKind: 'snow' };
  }
  if (code >= 95) return { condition: 'Stormy', iconKind: 'storm' };
  return { condition: 'Clear', iconKind: 'partly' };
}

/**
 * 3-Tier Location Resolution:
 * 1) User Manual Override in workspace.json (immune to VPNs & privacy blocks)
 * 2) OS IANA Timezone -> offline city table OR Open-Meteo city name geocoding (zero permission prompt & VPN-proof)
 * 3) HTTPS IP lookup fallback (ipwho.is)
 */
async function resolveBestLocation(
  override: WeatherOverrideConfig | null | undefined,
  osTimeZoneIana: string
): Promise<{ city: string; lat: number; lon: number }> {
  // Tier 1: Manual override
  if (override && override.city) {
    return {
      city: override.city,
      lat: override.latitude,
      lon: override.longitude,
    };
  }

  // Tier 2A: Exact match in offline IANA timezone dictionary
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const candidates = [osTimeZoneIana, browserTz].filter(Boolean);
  for (const tz of candidates) {
    if (TIMEZONE_COORDS[tz]) {
      return TIMEZONE_COORDS[tz];
    }
  }

  // Tier 2B: Extract city token from IANA "Region/City_Name" and geocode via Open-Meteo
  for (const tz of candidates) {
    if (tz.includes('/') && !tz.startsWith('Etc/')) {
      const parts = tz.split('/');
      const rawCity = parts[parts.length - 1].replace(/_/g, ' ').trim();
      if (rawCity.length > 2) {
        const hits = await searchCities(rawCity);
        if (hits.length > 0) {
          return {
            city: hits[0].name,
            lat: hits[0].latitude,
            lon: hits[0].longitude,
          };
        }
      }
    }
  }

  // Tier 3: Coarse HTTPS IP geolocation fallback
  try {
    const res = await fetch('https://ipwho.is/');
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && typeof data.latitude === 'number') {
        return {
          city: data.city || 'Local',
          lat: data.latitude,
          lon: data.longitude,
        };
      }
    }
  } catch {
    // Offline fallback
  }

  return { city: 'Ulaanbaatar', lat: 47.9184, lon: 106.9177 };
}

export async function fetchCozyWeather(
  override: WeatherOverrideConfig | null | undefined,
  osTimeZoneIana: string,
  forceRefresh = false
): Promise<WeatherSnapshot | null> {
  const cacheKeySuffix = override?.city || osTimeZoneIana || 'auto';

  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(`${WEATHER_CACHE_KEY}.${cacheKeySuffix}`);
      if (raw) {
        const cached = JSON.parse(raw) as WeatherSnapshot;
        if (Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
          return cached;
        }
      }
    } catch {
      // ignore cache errors
    }
  }

  try {
    const loc = await resolveBestLocation(override, osTimeZoneIana);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code,is_day&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Open-Meteo HTTP error');

    const json = await res.json();
    const curr = json.current;
    const decoded = decodeWmoWeather(Number(curr.weather_code ?? 0));

    const snap: WeatherSnapshot = {
      city: loc.city,
      temperatureC: Math.round(Number(curr.temperature_2m ?? 12)),
      condition: decoded.condition,
      iconKind: decoded.iconKind,
      isDay: Number(curr.is_day ?? 1) !== 0,
      fetchedAt: Date.now(),
    };

    try {
      localStorage.setItem(`${WEATHER_CACHE_KEY}.${cacheKeySuffix}`, JSON.stringify(snap));
    } catch {
      // ignore storage quota
    }
    return snap;
  } catch {
    // Return stale cached weather if offline so the widget never breaks
    try {
      const raw = localStorage.getItem(`${WEATHER_CACHE_KEY}.${cacheKeySuffix}`);
      if (raw) return JSON.parse(raw) as WeatherSnapshot;
    } catch {
      // ignore
    }
    return null;
  }
}

export async function searchCities(query: string): Promise<CitySearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`
    );
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data?.results)) return [];
    return data.results.map((r: Record<string, unknown>) => ({
      name: String(r.name ?? ''),
      country: String(r.country ?? ''),
      latitude: Number(r.latitude ?? 0),
      longitude: Number(r.longitude ?? 0),
    }));
  } catch {
    return [];
  }
}
