using Microsoft.Win32;

namespace CozyDo.Host.Desktop;

public sealed class WindowsThemePayload
{
    public bool IsDark { get; init; } = true;
    public bool IsSystemDark { get; init; } = true;
    public string AccentHex { get; init; } = "#e59f28";
    public string AccentLightHex { get; init; } = "#f6c465";
    public string AccentDarkHex { get; init; } = "#b87914";
    public string OnAccentHex { get; init; } = "#1f1912";
    public string OsTimeZoneIana { get; init; } = "UTC";
}

internal static class WindowsThemeService
{
    private const string PersonalizeKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
    private const string DwmKeyPath = @"Software\Microsoft\Windows\DWM";

    public static WindowsThemePayload ReadCurrentTheme()
    {
        bool appsUseLight = false;
        bool systemUsesLight = false;

        try
        {
            using RegistryKey? pKey = Registry.CurrentUser.OpenSubKey(PersonalizeKeyPath);
            if (pKey is not null)
            {
                if (pKey.GetValue("AppsUseLightTheme") is int appLight)
                {
                    appsUseLight = appLight != 0;
                }
                if (pKey.GetValue("SystemUsesLightTheme") is int sysLight)
                {
                    systemUsesLight = sysLight != 0;
                }
            }
        }
        catch
        {
            // Default to cozy dark frosted theme matching Windows 11 dark mode
        }

        Color accent = Color.FromArgb(229, 159, 40); // warm golden fallback
        try
        {
            using RegistryKey? dwmKey = Registry.CurrentUser.OpenSubKey(DwmKeyPath);
            if (dwmKey is not null)
            {
                // Note: Windows DWM AccentColor DWORD is stored in ABGR byte order (0xAABBGGRR)
                if (dwmKey.GetValue("AccentColor") is int abgr && abgr != 0)
                {
                    uint u = unchecked((uint)abgr);
                    int r = (int)(u & 0xFF);
                    int g = (int)((u >> 8) & 0xFF);
                    int b = (int)((u >> 16) & 0xFF);
                    accent = Color.FromArgb(r, g, b);
                }
                else if (dwmKey.GetValue("ColorizationColor") is int argb && argb != 0)
                {
                    // ColorizationColor is stored in ARGB byte order (0xAARRGGBB)
                    uint u = unchecked((uint)argb);
                    int r = (int)((u >> 16) & 0xFF);
                    int g = (int)((u >> 8) & 0xFF);
                    int b = (int)(u & 0xFF);
                    accent = Color.FromArgb(r, g, b);
                }
            }
        }
        catch
        {
            // Keep golden fallback
        }

        Color light = Blend(accent, Color.White, 0.34);
        Color dark = Blend(accent, Color.Black, 0.28);

        double lum = (0.2126 * accent.R + 0.7152 * accent.G + 0.0722 * accent.B) / 255.0;
        string onAccent = lum > 0.56 ? "#1e1710" : "#ffffff";

        string ianaTz = ResolveLocalIanaTimeZone();

        return new WindowsThemePayload
        {
            IsDark = !appsUseLight,
            IsSystemDark = !systemUsesLight,
            AccentHex = ToHex(accent),
            AccentLightHex = ToHex(light),
            AccentDarkHex = ToHex(dark),
            OnAccentHex = onAccent,
            OsTimeZoneIana = ianaTz
        };
    }

    private static string ResolveLocalIanaTimeZone()
    {
        try
        {
            string winId = TimeZoneInfo.Local.Id;
            if (TimeZoneInfo.TryConvertWindowsIdToIanaId(winId, out string? iana) &&
                !string.IsNullOrWhiteSpace(iana))
            {
                return iana;
            }
            return winId;
        }
        catch
        {
            return "UTC";
        }
    }

    private static Color Blend(Color a, Color b, double amount)
    {
        int r = Math.Clamp((int)Math.Round(a.R + (b.R - a.R) * amount), 0, 255);
        int g = Math.Clamp((int)Math.Round(a.G + (b.G - a.G) * amount), 0, 255);
        int bl = Math.Clamp((int)Math.Round(a.B + (b.B - a.B) * amount), 0, 255);
        return Color.FromArgb(r, g, bl);
    }

    private static string ToHex(Color c) => $"#{c.R:X2}{c.G:X2}{c.B:X2}";
}
