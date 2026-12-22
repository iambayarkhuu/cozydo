export type ClearingLandmark = 'beehive' | 'campfire' | 'windmill' | 'picnic';
export type ThemeMode = 'system' | 'dark' | 'light';
export type GraphicsQuality = 'high' | 'standard' | 'eco';
export type VisualDensity = 'minimal' | 'balanced' | 'studio';
export type StartupBehavior = 'dashboard' | 'restore-last' | 'pure-meadow';
export type AmbientMood = 'sunrise' | 'golden' | 'mist' | 'twilight';
export type ProjectHeartbeat =
  | 'auto'
  | 'moving'
  | 'attention'
  | 'waiting'
  | 'paused'
  | 'resting'
  | 'completed';
export type TaskStatus = 'todo' | 'doing' | 'waiting' | 'done';
export type TaskPriority = 'focus' | 'normal' | 'someday';
export type LinkResourceKind = 'web' | 'cloud-doc' | 'clip' | 'remote-server';
export type ReadingStatus = 'unread' | 'reading' | 'reviewed';
export type FileProviderKind = 'local' | 'onedrive' | 'gdrive' | 'dropbox' | 'icloud' | 'network';
export type FileSyncState = 'local' | 'synced' | 'cloud-only' | 'missing';
export type RecipeIconKind = 'code' | 'research' | 'design' | 'art' | 'meeting' | 'custom';

export type SidebarTab =
  | 'home'
  | 'workspace'
  | 'inbox'
  | 'notes'
  | 'tasks'
  | 'files'
  | 'chrome'
  | 'memory'
  | 'projects'
  | 'animals'
  | 'search'
  | 'settings';

export interface SubtaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface ProjectTask {
  id: string;
  text: string;
  done: boolean;
  status?: TaskStatus;
  priority?: TaskPriority;
  isNextAction?: boolean;
  waitingOn?: string | null;
  estimateMinutes?: number | null;
  recurrence?: 'none' | 'daily' | 'weekly';
  dependsOnTaskId?: string | null;
  milestoneId?: string | null;
  tags?: string[];
  subtasks?: SubtaskItem[];
  attachedIds?: string[];
  completedAt?: string | null;
}

export interface ProjectLink {
  id: string;
  title: string;
  url: string;
  kind?: LinkResourceKind;
  tags?: string[];
  annotation?: string | null;
  clippedText?: string | null;
  readingStatus?: ReadingStatus;
  isPermanentRef?: boolean;
  addedAt?: string | null;
}

export interface ProjectFileRef {
  id: string;
  name: string;
  path: string;
  isDirectory: boolean;
  addedAt: string;
  provider?: FileProviderKind;
  syncState?: FileSyncState;
  tags?: string[];
  annotation?: string | null;
  collection?: string | null;
  lastModifiedUtc?: string | null;
  sizeBytes?: number | null;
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

export interface ProjectDnaConfig {
  category: string;
  goal: string;
  heartbeat: ProjectHeartbeat;
  rootFolder: string;
  mainAppName: string;
  mainAppPath: string;
  secondaryApps: PinnedAppItem[];
  browserProfile: string;
  defaultRecipeId?: string | null;
  notifyWindowStart: string;
  notifyWindowEnd: string;
  notificationsMuted: boolean;
  scheduledOpenTime?: string | null;
  ambientMood: AmbientMood;
  isTemporary: boolean;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  targetDate?: string | null;
  done: boolean;
}

export interface ProjectInboxItem {
  id: string;
  kind: 'note' | 'link' | 'file' | 'clip';
  title: string;
  content: string;
  url?: string | null;
  filePath?: string | null;
  createdAt: string;
}

export interface ProjectMemoryEntry {
  id: string;
  kind: 'work' | 'decision' | 'task' | 'file' | 'web' | 'launch';
  summary: string;
  detail?: string | null;
  timestamp: string;
}

export interface NoteVersionSnapshot {
  id: string;
  label: string;
  content: string;
  savedAt: string;
}

export interface SavedWindowPlacement {
  appName: string;
  executablePath?: string | null;
  windowTitle: string;
  folderPath?: string | null;
  left: number;
  top: number;
  width: number;
  height: number;
  isMaximized: boolean;
  monitorDeviceName?: string | null;
  enabled: boolean;
}

export interface WorkspaceRecipe {
  id: string;
  name: string;
  icon: RecipeIconKind;
  appPaths: string[];
  folderPaths: string[];
  urls: string[];
  openChromeSession: boolean;
  windows: SavedWindowPlacement[];
  lastCapturedAt?: string | null;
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
  visualDensity: VisualDensity;
  startupBehavior: StartupBehavior;
  visibleWidgets: string[];
  focusPresenceMode: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  snoozeUntilUtc?: string | null;
  watchDownloadsForActiveProject: boolean;
  frequentDirectories: string[];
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
  dna: ProjectDnaConfig;
  milestones: ProjectMilestone[];
  inbox: ProjectInboxItem[];
  memory: ProjectMemoryEntry[];
  noteHistory: NoteVersionSnapshot[];
  recipes: WorkspaceRecipe[];
  lastWorkedAt?: string | null;
}

export interface WorkspaceState {
  version: number;
  activeProjectId: string;
  projects: MeadowProject[];
  pinnedApps: PinnedAppItem[];
  equippedAnimals: Record<string, string>;
  preferences: CozyPreferences;
}

export interface FilePreviewPayload {
  path: string;
  name: string;
  kind: 'text' | 'image' | 'directory' | 'binary' | 'missing' | 'error';
  provider: FileProviderKind;
  syncState: FileSyncState;
  sizeBytes: number;
  lastModifiedUtc?: string | null;
  textContent?: string | null;
  imageDataUrl?: string | null;
  directoryEntries?: Array<{ name: string; isDirectory: boolean; sizeBytes: number }>;
  truncated: boolean;
  message?: string | null;
}

export interface RecentFolderFileItem {
  name: string;
  path: string;
  relativePath: string;
  lastModifiedUtc: string;
  sizeBytes: number;
  source: 'root' | 'downloads';
}

export interface ProjectHandoffPreview {
  filePath: string;
  projectName: string;
  category: string;
  goal: string;
  tasksCount: number;
  linksCount: number;
  recipesCount: number;
  requiredApps: string[];
  portableProjectJson: string;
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
  | { type: 'window.captured'; windows: SavedWindowPlacement[] }
  | { type: 'file.preview'; preview: FilePreviewPayload }
  | { type: 'folder.recentFiles'; projectId: string; files: RecentFolderFileItem[] }
  | { type: 'handoff.preview'; preview: ProjectHandoffPreview }
  | { type: 'camera.sync'; pose: CameraPose }
  | { type: 'meadow.settings'; ecoMode: boolean }
  | { type: 'toast'; message: string };
