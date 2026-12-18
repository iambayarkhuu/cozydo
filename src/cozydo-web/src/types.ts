export type ClearingLandmark = 'beehive' | 'campfire' | 'windmill' | 'picnic';
export type ThemeMode = 'system' | 'dark' | 'light';
export type GraphicsQuality = 'high' | 'standard' | 'eco';
export type SidebarTab =
  | 'home'
  | 'notes'
  | 'tasks'
  | 'files'
  | 'chrome'
  | 'projects'
  | 'animals'
  | 'search'
  | 'settings';

export interface ProjectTask {
  id: string;
  text: string;
  done: boolean;
}

export interface ProjectLink {
  id: string;
  title: string;
  url: string;
}

export interface ProjectFileRef {
  id: string;
  name: string;
  path: string;
  isDirectory: boolean;
  addedAt: string;
}

export interface ChromeTabItem {
  tabId: number;
  title: string;
  url: string;
  favIconUrl?: string | null;
  pinned: boolean;
  active: boolean;
  groupKey?: string | null;
}

export interface ChromeTabGroupItem {
  groupKey: string;
  title: string;
  color: string;
  collapsed: boolean;
}

export interface ChromeWindowBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  state: string;
}

export interface ProjectChromeSession {
  isAttached: boolean;
  liveWindowId?: number | null;
  lastSessionId?: string | null;
  lastClosedWasTabSession?: boolean;
  autoSyncToLinks: boolean;
  bounds?: ChromeWindowBounds | null;
  tabs: ChromeTabItem[];
  tabGroups: ChromeTabGroupItem[];
  updatedAt?: string | null;
}

export interface LiveChromeWindowSummary {
  windowId: number;
  attachedProjectId?: string | null;
  tabCount: number;
  title: string;
  focused: boolean;
}

export interface ChromeBridgeStatusPayload {
  connected: boolean;
  extensionId: string;
  extensionDirectory: string;
  nativeHostRegistered: boolean;
  openWindows: LiveChromeWindowSummary[];
}

export interface PinnedAppItem {
  id: string;
  name: string;
  targetPath: string;
  iconDataUrl?: string | null;
}

export interface WeatherOverrideConfig {
  city: string;
  latitude: number;
  longitude: number;
}

export interface CozyPreferences {
  brandTitle: string;
  greetingSubtitle: string;
  themeMode: ThemeMode;
  graphicsQuality: GraphicsQuality;
  ecoMode: boolean;
  weatherOverride?: WeatherOverrideConfig | null;
}

export interface MeadowProject {
  id: string;
  name: string;
  subtitle: string;
  color: string;
  landmark: ClearingLandmark;
  position: [number, number];
  notes: string;
  tasks: ProjectTask[];
  links: ProjectLink[];
  fileRefs: ProjectFileRef[];
  chromeSession?: ProjectChromeSession | null;
}

export interface WorkspaceState {
  version: number;
  activeProjectId: string;
  projects: MeadowProject[];
  pinnedApps: PinnedAppItem[];
  equippedAnimals: Record<string, string>;
  preferences: CozyPreferences;
}

export interface WindowsThemePayload {
  isDark: boolean;
  isSystemDark: boolean;
  accentHex: string;
  accentLightHex: string;
  accentDarkHex: string;
  onAccentHex: string;
  osTimeZoneIana: string;
}

export interface AnimalPackDescriptor {
  id: string;
  name: string;
  species: string;
  description: string;
  defaultSlot: string;
  compatibleSlots: string[];
  isBuiltIn: boolean;
  modelUrl?: string | null;
  scale: number;
  accentColor: string;
}

export interface ViewportSlice {
  fullWidth: number;
  fullHeight: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  primaryHeight: number;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface MonitorInfoPayload {
  monitorId: string;
  label: string;
  isPrimary: boolean;
  isNativeHost: boolean;
  viewport?: ViewportSlice;
}

export type HostToWebMessage =
  | { type: 'workspace.sync'; state: WorkspaceState }
  | { type: 'monitor.info'; info: MonitorInfoPayload }
  | { type: 'monitor.occlusion'; occluded: boolean }
  | { type: 'theme.sync'; theme: WindowsThemePayload }
  | { type: 'packs.catalog'; packs: AnimalPackDescriptor[] }
  | { type: 'startup.sync'; enabled: boolean }
  | { type: 'chrome.status'; status: ChromeBridgeStatusPayload }
  | { type: 'camera.sync'; pose: CameraPose }
  | { type: 'meadow.settings'; ecoMode: boolean }
  | { type: 'toast'; message: string };
