import type {
  AnimalPackDescriptor,
  CameraPose,
  ChromeBridgeStatusPayload,
  ClearingLandmark,
  HostToWebMessage,
  MeadowProject,
  MonitorInfoPayload,
  ProjectDnaConfig,
  WindowsThemePayload,
  WorkspaceState,
} from '../types';
import { findNextClearingSpot } from '../meadow/meadowMath';

interface WebView2Chrome {
  webview?: {
    postMessage: (message: unknown) => void;
    postMessageWithAdditionalObjects?: (
      message: unknown,
      additionalObjects: ArrayLike<unknown>
    ) => void;
    addEventListener: (
      type: 'message',
      listener: (event: MessageEvent<unknown>) => void
    ) => void;
    removeEventListener: (
      type: 'message',
      listener: (event: MessageEvent<unknown>) => void
    ) => void;
  };
}

declare global {
  interface Window {
    chrome?: WebView2Chrome;
  }
  interface DataTransferItem {
    getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
  }
}

const DEV_STORAGE_KEY = 'cozydo.workspace.v3';
const DEV_CHANNEL_NAME = 'cozydo-multi-monitor-sync';

export const DEFAULT_CHROME_STATUS: ChromeBridgeStatusPayload = {
  connected: false,
  extensionId: 'kenmapfilccgnlbfkldfbnhmbmgifeal',
  extensionDirectory: 'chrome-extension',
  nativeHostRegistered: false,
  openWindows: [],
};

export const DEFAULT_DNA: ProjectDnaConfig = {
  category: 'Creative Project',
  goal: '',
  heartbeat: 'auto',
  rootFolder: '',
  mainAppName: '',
  mainAppPath: '',
  secondaryApps: [],
  browserProfile: 'Default',
  defaultRecipeId: null,
  notifyWindowStart: '09:00',
  notifyWindowEnd: '18:00',
  notificationsMuted: false,
  scheduledOpenTime: null,
  ambientMood: 'sunrise',
  isTemporary: false,
};

export const DEFAULT_THEME: WindowsThemePayload = {
  isDark: true,
  isSystemDark: true,
  accentHex: '#e59f28',
  accentLightHex: '#f6c465',
  accentDarkHex: '#b87914',
  onAccentHex: '#1e1710',
  osTimeZoneIana: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
};

export const DEFAULT_PACKS: AnimalPackDescriptor[] = [
  {
    id: 'ginger-cat',
    name: 'Marmalade (Sleeping Tabby)',
    species: 'Cat',
    description:
      'Naps peacefully on the warm mossy boulder under the lantern. Purrs when petted.',
    defaultSlot: 'perch_rock_left',
    compatibleSlots: ['perch_rock_left', 'meadow_clover_mid'],
    isBuiltIn: true,
    scale: 1,
    accentColor: '#e58a3c',
  },
  {
    id: 'honey-bee',
    name: 'Sunny Bees & Butterflies',
    species: 'Ambient',
    description:
      'Gentle golden honeybee and painted meadow butterflies drifting among the clovers.',
    defaultSlot: 'air_lantern_left',
    compatibleSlots: ['air_lantern_left'],
    isBuiltIn: true,
    scale: 1,
    accentColor: '#f4b942',
  },
  {
    id: 'clover-bunny',
    name: 'Pippin (Clover Bunny)',
    species: 'Rabbit',
    description:
      'Fluffy cream meadow bunny that nibbles white clovers and twitches its ears.',
    defaultSlot: 'meadow_clover_mid',
    compatibleSlots: ['meadow_clover_mid', 'cottage_garden', 'perch_rock_left'],
    isBuiltIn: true,
    scale: 1,
    accentColor: '#9bc472',
  },
  {
    id: 'red-fox',
    name: 'Russet (Cozy Meadow Fox)',
    species: 'Fox',
    description:
      'Curled russet fox with a fluffy white-tipped tail resting near the cottage path.',
    defaultSlot: 'cottage_garden',
    compatibleSlots: ['cottage_garden', 'meadow_clover_mid', 'perch_rock_left'],
    isBuiltIn: true,
    scale: 1,
    accentColor: '#d9623b',
  },
];

export const DEFAULT_VISIBLE_WIDGETS = [
  'focus-bar',
  'notes',
  'tasks',
  'apps',
  'weather',
  'calendar',
  'projects',
];

export const DEFAULT_WORKSPACE: WorkspaceState = {
  version: 3,
  activeProjectId: 'honey-hill',
  pinnedApps: [
    { id: 'app-vscode', name: 'VS Code', targetPath: 'code' },
    { id: 'app-chrome', name: 'Chrome', targetPath: 'https://google.com' },
    { id: 'app-explorer', name: 'Explorer', targetPath: 'explorer.exe' },
  ],
  equippedAnimals: {
    perch_rock_left: 'ginger-cat',
    air_lantern_left: 'honey-bee',
  },
  preferences: {
    brandTitle: 'Cozee',
    greetingSubtitle: 'Have a productive and cozy day ♡',
    themeMode: 'system',
    graphicsQuality: 'high',
    ecoMode: false,
    weatherOverride: null,
    visualDensity: 'balanced',
    startupBehavior: 'dashboard',
    visibleWidgets: DEFAULT_VISIBLE_WIDGETS,
    focusPresenceMode: false,
    quietHoursEnabled: false,
    quietHoursStart: '20:00',
    quietHoursEnd: '08:30',
    snoozeUntilUtc: null,
    watchDownloadsForActiveProject: false,
    frequentDirectories: [],
  },
  projects: [
    {
      id: 'honey-hill',
      name: 'Honey Hill',
      subtitle: 'Cozy meadow game & art direction',
      color: '#f4b942',
      landmark: 'beehive',
      position: [-8.5, -3.0],
      lastWorkedAt: new Date().toISOString(),
      dna: {
        ...DEFAULT_DNA,
        category: 'Game Development',
        goal: 'Ship playable cozy watercolor meadow vertical slice',
        ambientMood: 'sunrise',
      },
      notes:
        'Finish Honey Hill build\nReview watercolor shader lighting\nPlan next seasonal meadow update',
      tasks: [
        { id: 'hh-1', text: 'Fix UI alignment', done: true, status: 'done', priority: 'normal' },
        { id: 'hh-2', text: 'Update game assets', done: true, status: 'done', priority: 'normal' },
        {
          id: 'hh-3',
          text: 'Tune watercolor terrain rim shader',
          done: false,
          status: 'doing',
          priority: 'focus',
          isNextAction: true,
          tags: ['shader', 'art'],
          attachedIds: ['hh-link-1'],
        },
        { id: 'hh-4', text: 'Check server logs', done: false, status: 'todo', priority: 'normal' },
        { id: 'hh-5', text: 'Plan marketing', done: false, status: 'todo', priority: 'someday' },
      ],
      milestones: [
        { id: 'ms-1', title: 'Watercolor Shader Lock', done: true },
        { id: 'ms-2', title: 'First Playable Meadow Demo', done: false },
      ],
      links: [
        {
          id: 'hh-link-1',
          title: 'Three.js Examples',
          url: 'https://threejs.org/examples/',
          kind: 'web',
          tags: ['shader', 'reference'],
          readingStatus: 'reading',
        },
      ],
      fileRefs: [],
      inbox: [],
      memory: [
        {
          id: 'mem-1',
          kind: 'decision',
          summary: 'Chose Real 3D Watercolor Toon Shader over flat 2D layers',
          detail: 'Keeps dynamic sunrise lighting, swaying grass, and 3D animal companions cohesive.',
          timestamp: new Date().toISOString(),
        },
      ],
      noteHistory: [],
      recipes: [
        {
          id: 'rec-1',
          name: 'Coding & Shader Session',
          icon: 'code',
          appPaths: [],
          folderPaths: [],
          urls: ['https://threejs.org/examples/'],
          openChromeSession: true,
          windows: [],
        },
      ],
    },
    {
      id: 'portfolio-proj',
      name: 'Portfolio',
      subtitle: 'Design showcase & case studies',
      color: '#4ea8de',
      landmark: 'windmill',
      position: [8.0, -2.0],
      dna: {
        ...DEFAULT_DNA,
        category: 'Design & Writing',
        goal: 'Publish multi-monitor desktop case study',
        ambientMood: 'golden',
      },
      notes:
        'Capture golden-hour desktop screenshots\nWrite short technical overview',
      tasks: [
        {
          id: 'pf-1',
          text: 'Record multi-monitor meadow showcase',
          done: false,
          status: 'todo',
          priority: 'focus',
          isNextAction: true,
        },
        { id: 'pf-2', text: 'Polish typography & color palette', done: false, status: 'todo', priority: 'normal' },
      ],
      milestones: [],
      links: [],
      fileRefs: [],
      inbox: [],
      memory: [],
      noteHistory: [],
      recipes: [],
    },
    {
      id: 'personal-nook',
      name: 'Personal',
      subtitle: 'Reading list, sketches & daily life',
      color: '#a56cc1',
      landmark: 'picnic',
      position: [0.2, -11.0],
      dna: {
        ...DEFAULT_DNA,
        category: 'Personal & Reading',
        heartbeat: 'paused',
        ambientMood: 'mist',
      },
      notes:
        'Weekend reading & cozy soundtrack inspirations\nDrag local files or folders right onto the desktop anytime',
      tasks: [{ id: 'ps-1', text: 'Organize reference folders', done: false, status: 'todo', priority: 'someday' }],
      milestones: [],
      links: [],
      fileRefs: [],
      inbox: [],
      memory: [],
      noteHistory: [],
      recipes: [],
    },
  ],
};

function normalizeProject(p: Partial<MeadowProject>, idx: number): MeadowProject {
  const fallback = DEFAULT_WORKSPACE.projects[idx % DEFAULT_WORKSPACE.projects.length];
  return {
    id: p.id || `proj-${idx}`,
    name: p.name || fallback.name,
    subtitle: p.subtitle ?? '',
    color: p.color || fallback.color,
    landmark: p.landmark || fallback.landmark,
    position: p.position || fallback.position,
    notes: p.notes ?? '',
    tasks: Array.isArray(p.tasks)
      ? p.tasks.map((t) => ({
          ...t,
          status: t.status || (t.done ? 'done' : 'todo'),
          priority: t.priority || 'normal',
          tags: Array.isArray(t.tags) ? t.tags : [],
          subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
          attachedIds: Array.isArray(t.attachedIds) ? t.attachedIds : [],
        }))
      : [],
    links: Array.isArray(p.links)
      ? p.links.map((l) => ({
          ...l,
          kind: l.kind || 'web',
          tags: Array.isArray(l.tags) ? l.tags : [],
          readingStatus: l.readingStatus || 'unread',
        }))
      : [],
    fileRefs: Array.isArray(p.fileRefs)
      ? p.fileRefs.map((f) => ({
          ...f,
          provider: f.provider || 'local',
          syncState: f.syncState || 'local',
          tags: Array.isArray(f.tags) ? f.tags : [],
        }))
      : [],
    chromeSession: p.chromeSession ?? null,
    dna: {
      ...DEFAULT_DNA,
      ...(p.dna ?? {}),
      secondaryApps: Array.isArray(p.dna?.secondaryApps) ? p.dna!.secondaryApps : [],
    },
    milestones: Array.isArray(p.milestones) ? p.milestones : [],
    inbox: Array.isArray(p.inbox) ? p.inbox : [],
    memory: Array.isArray(p.memory) ? p.memory : [],
    noteHistory: Array.isArray(p.noteHistory) ? p.noteHistory : [],
    recipes: Array.isArray(p.recipes)
      ? p.recipes.map((r) => ({
          ...r,
          appPaths: Array.isArray(r.appPaths) ? r.appPaths : [],
          folderPaths: Array.isArray(r.folderPaths) ? r.folderPaths : [],
          urls: Array.isArray(r.urls) ? r.urls : [],
          windows: Array.isArray(r.windows) ? r.windows : [],
        }))
      : [],
    lastWorkedAt: p.lastWorkedAt ?? null,
  };
}

function normalizeWorkspace(parsed: Partial<WorkspaceState>): WorkspaceState {
  const rawProjects =
    Array.isArray(parsed.projects) && parsed.projects.length > 0
      ? parsed.projects
      : DEFAULT_WORKSPACE.projects;
  const projects = rawProjects.map((p, idx) => normalizeProject(p, idx));

  const activeProjectId =
    parsed.activeProjectId && projects.some((p) => p.id === parsed.activeProjectId)
      ? parsed.activeProjectId
      : projects[0].id;

  const rawPrefs = parsed.preferences ?? ({} as Partial<WorkspaceState['preferences']>);

  return {
    version: 3,
    activeProjectId,
    projects,
    pinnedApps: Array.isArray(parsed.pinnedApps)
      ? parsed.pinnedApps
      : DEFAULT_WORKSPACE.pinnedApps,
    equippedAnimals:
      parsed.equippedAnimals && typeof parsed.equippedAnimals === 'object'
        ? parsed.equippedAnimals
        : DEFAULT_WORKSPACE.equippedAnimals,
    preferences: {
      ...DEFAULT_WORKSPACE.preferences,
      ...rawPrefs,
      visibleWidgets:
        Array.isArray(rawPrefs.visibleWidgets) && rawPrefs.visibleWidgets.length > 0
          ? rawPrefs.visibleWidgets
          : DEFAULT_VISIBLE_WIDGETS,
      frequentDirectories: Array.isArray(rawPrefs.frequentDirectories)
        ? rawPrefs.frequentDirectories
        : [],
    },
  };
}

function loadDevWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(DEV_STORAGE_KEY);
    if (raw) {
      return normalizeWorkspace(JSON.parse(raw) as Partial<WorkspaceState>);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_WORKSPACE;
}

class HostBridge {
  private listeners = new Set<(msg: HostToWebMessage) => void>();
  private devChannel: BroadcastChannel | null = null;

  public readonly isWebView2: boolean;
  public readonly queryMonitorId: string;

  constructor() {
    this.isWebView2 = Boolean(window.chrome?.webview);
    const params = new URLSearchParams(window.location.search);
    this.queryMonitorId = params.get('monitorId') || 'DISPLAY1';

    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.addEventListener('message', (event) => {
        const payload =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (payload && typeof payload === 'object' && 'type' in payload) {
          if (payload.type === 'workspace.sync' && payload.state) {
            payload.state = normalizeWorkspace(payload.state);
          }
          this.emit(payload as HostToWebMessage);
        }
      });
    } else if (typeof BroadcastChannel !== 'undefined') {
      this.devChannel = new BroadcastChannel(DEV_CHANNEL_NAME);
      this.devChannel.onmessage = (ev) => {
        if (
          ev.data &&
          (ev.data.type === 'workspace.sync' ||
            ev.data.type === 'camera.sync' ||
            ev.data.type === 'meadow.settings')
        ) {
          this.emit(ev.data as HostToWebMessage);
        }
      };
    }
  }

  public subscribe(fn: (msg: HostToWebMessage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(msg: HostToWebMessage) {
    for (const fn of this.listeners) {
      fn(msg);
    }
  }

  public requestInitialState() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'client.ready',
        monitorId: this.queryMonitorId,
      });
    } else {
      const info: MonitorInfoPayload = {
        monitorId: this.queryMonitorId,
        label: `Browser Preview (${this.queryMonitorId})`,
        isPrimary: this.queryMonitorId === 'DISPLAY1',
        isNativeHost: false,
      };
      this.emit({ type: 'monitor.info', info });
      this.emit({ type: 'theme.sync', theme: DEFAULT_THEME });
      this.emit({ type: 'packs.catalog', packs: DEFAULT_PACKS });
      this.emit({ type: 'startup.sync', enabled: false });
      this.emit({ type: 'chrome.status', status: DEFAULT_CHROME_STATUS });
      this.emit({ type: 'workspace.sync', state: loadDevWorkspace() });
    }
  }

  public saveWorkspace(next: WorkspaceState) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'workspace.save',
        state: next,
      });
    } else {
      localStorage.setItem(DEV_STORAGE_KEY, JSON.stringify(next));
      const msg: HostToWebMessage = { type: 'workspace.sync', state: next };
      this.emit(msg);
      this.devChannel?.postMessage(msg);
    }
  }

  public createProject(
    current: WorkspaceState,
    name: string,
    color = '#f4b942',
    landmark: ClearingLandmark = 'beehive',
    isTemporary = false,
    category = 'Creative Project'
  ): MeadowProject {
    const spot = findNextClearingSpot(current.projects);
    const nowIso = new Date().toISOString();
    const created: MeadowProject = {
      id: `proj-${Date.now().toString(36)}`,
      name: name.trim() || (isTemporary ? 'Quick Desk' : 'New Project'),
      subtitle: isTemporary ? 'Temporary short-lived workspace' : category,
      color,
      landmark,
      position: spot,
      notes: '',
      tasks: [],
      links: [],
      fileRefs: [],
      dna: {
        ...DEFAULT_DNA,
        category: isTemporary ? 'Temporary Workspace' : category,
        isTemporary,
      },
      milestones: [],
      inbox: [],
      memory: [
        {
          id: `mem-${Date.now().toString(36)}`,
          kind: 'work',
          summary: `Created ${isTemporary ? 'temporary workspace' : 'project'} "${name.trim() || 'New Project'}"`,
          timestamp: nowIso,
        },
      ],
      noteHistory: [],
      recipes: [],
      lastWorkedAt: nowIso,
    };
    const next: WorkspaceState = {
      ...current,
      activeProjectId: created.id,
      projects: [...current.projects, created],
    };
    this.saveWorkspace(next);
    return created;
  }

  public async handleDropEvent(
    e: React.DragEvent,
    projectId: string,
    current: WorkspaceState,
    intoInbox = false
  ) {
    e.preventDefault();
    e.stopPropagation();

    const rawItems = Array.from(e.dataTransfer.items || []);
    const rawFiles = Array.from(e.dataTransfer.files || []);
    const uriText =
      e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '';

    const handlePromises: Promise<FileSystemHandle | null>[] = rawItems
      .filter((item) => item.kind === 'file' && typeof item.getAsFileSystemHandle === 'function')
      .map((item) => item.getAsFileSystemHandle!().catch(() => null));

    if (!intoInbox && this.isWebView2 && window.chrome?.webview?.postMessageWithAdditionalObjects) {
      const handles = (await Promise.all(handlePromises)).filter(
        (h): h is FileSystemHandle => h !== null
      );

      if (handles.length > 0) {
        window.chrome.webview.postMessageWithAdditionalObjects(
          { type: 'ref.dropHandles', projectId },
          handles
        );
        return;
      }

      if (rawFiles.length > 0) {
        window.chrome.webview.postMessageWithAdditionalObjects(
          { type: 'ref.dropFiles', projectId },
          rawFiles
        );
        return;
      }
    }

    const trimmedUrl = uriText.split(/\r?\n/)[0]?.trim();
    if (trimmedUrl && /^https?:\/\//i.test(trimmedUrl)) {
      const next: WorkspaceState = {
        ...current,
        projects: current.projects.map((p) =>
          p.id === projectId
            ? intoInbox
              ? {
                  ...p,
                  inbox: [
                    {
                      id: `inb-${Date.now().toString(36)}`,
                      kind: 'link',
                      title: new URL(trimmedUrl).hostname,
                      content: trimmedUrl,
                      url: trimmedUrl,
                      createdAt: new Date().toISOString(),
                    },
                    ...p.inbox,
                  ],
                }
              : {
                  ...p,
                  links: [
                    ...p.links,
                    {
                      id: `lnk-${Date.now().toString(36)}`,
                      title: new URL(trimmedUrl).hostname,
                      url: trimmedUrl,
                      kind: 'web',
                      readingStatus: 'unread',
                      addedAt: new Date().toISOString(),
                    },
                  ],
                }
            : p
        ),
      };
      this.saveWorkspace(next);
      return;
    }

    if (!this.isWebView2 && rawFiles.length > 0) {
      const next: WorkspaceState = {
        ...current,
        projects: current.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                fileRefs: [
                  ...p.fileRefs,
                  ...rawFiles.map((f, idx) => ({
                    id: `ref-${Date.now().toString(36)}-${idx}`,
                    name: f.name,
                    path: `(Browser Preview) ${f.name}`,
                    isDirectory: f.size === 0 && !f.type && !f.name.includes('.'),
                    addedAt: new Date().toISOString(),
                    provider: 'local' as const,
                    syncState: 'local' as const,
                  })),
                ],
              }
            : p
        ),
      };
      this.saveWorkspace(next);
    }
  }

  public async handleAppDropEvent(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();

    const rawItems = Array.from(e.dataTransfer.items || []);
    const rawFiles = Array.from(e.dataTransfer.files || []);
    const handlePromises: Promise<FileSystemHandle | null>[] = rawItems
      .filter((item) => item.kind === 'file' && typeof item.getAsFileSystemHandle === 'function')
      .map((item) => item.getAsFileSystemHandle!().catch(() => null));

    if (this.isWebView2 && window.chrome?.webview?.postMessageWithAdditionalObjects) {
      const handles = (await Promise.all(handlePromises)).filter(
        (h): h is FileSystemHandle => h !== null
      );
      if (handles.length > 0) {
        window.chrome.webview.postMessageWithAdditionalObjects({ type: 'app.drop' }, handles);
        return;
      }
      if (rawFiles.length > 0) {
        window.chrome.webview.postMessageWithAdditionalObjects({ type: 'app.drop' }, rawFiles);
      }
    }
  }

  public pickPinnedApp() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'app.pick' });
    }
  }

  public refreshAnimalPacks() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'packs.refresh' });
    }
  }

  public openAnimalPacksFolder() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'packs.openFolder' });
    }
  }

  public pickNativeFileOrFolder(projectId: string, folder: boolean) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: folder ? 'ref.pickFolder' : 'ref.pickFile',
        projectId,
      });
    }
  }

  public openTarget(target: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'shell.open',
        target,
      });
    } else if (/^https?:\/\//i.test(target)) {
      window.open(target, '_blank', 'noopener,noreferrer');
    }
  }

  public revealInExplorer(path: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'shell.reveal',
        path,
      });
    }
  }

  public peekNativeDesktop() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'desktop.peek',
      });
    }
  }

  public setStartWithWindows(enabled: boolean) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'startup.set', enabled });
    } else {
      this.emit({ type: 'startup.sync', enabled });
    }
  }

  // --- Workspace Snapshots, Recipes, File Previews, DNA & Portable Handoff ---

  public captureOpenWindows() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'window.capture' });
    } else {
      this.emit({
        type: 'window.captured',
        windows: [
          {
            appName: 'Code',
            executablePath: 'code.exe',
            windowTitle: 'CozyDo — Visual Studio Code',
            left: 80,
            top: 60,
            width: 1280,
            height: 820,
            isMaximized: false,
            monitorDeviceName: 'DISPLAY1',
            enabled: true,
          },
        ],
      });
    }
  }

  public launchProjectWorkspace(projectId: string, recipeId?: string | null) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'workspace.launch',
        projectId,
        recipeId: recipeId || null,
      });
    } else {
      this.emit({ type: 'toast', message: 'Launched project workspace (Browser Preview)' });
    }
  }

  public pickDnaRootFolder(projectId: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'dna.pickRootFolder', projectId });
    }
  }

  public pickDnaApp(projectId: string, isMain: boolean) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'dna.pickApp', projectId, isMain });
    }
  }

  public requestFilePreview(path: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'file.previewRequest', path });
    } else {
      this.emit({
        type: 'file.preview',
        preview: {
          path,
          name: path.split(/[\\/]/).pop() || path,
          kind: 'text',
          provider: 'local',
          syncState: 'local',
          sizeBytes: 128,
          textContent: `Read-only preview of ${path} (run inside CozyDo desktop host for live disk inspection).`,
          truncated: false,
        },
      });
    }
  }

  public scanRecentFolderFiles(projectId: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'folder.scanRecent', projectId });
    }
  }

  public exportProjectHandoff(projectId: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'handoff.export', projectId });
    }
  }

  public pickImportHandoff() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'handoff.importPick' });
    }
  }

  public confirmImportHandoff(portableProjectJson: string, mappedRootFolder?: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'handoff.importConfirm',
        portableProjectJson,
        mappedRootFolder: mappedRootFolder || '',
      });
    }
  }

  // --- Chrome Window & Live Tabs Bridge ---

  public chromeRefreshWindows() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.refreshWindows' });
    }
  }

  public chromeAttachWindow(projectId: string, windowId: number) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.attach', projectId, windowId });
    }
  }

  public chromeDetachWindow(projectId: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.detach', projectId });
    }
  }

  public chromeSetAutoSync(projectId: string, enabled: boolean) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.setAutoSync', projectId, enabled });
    }
  }

  public chromeOpenOrRestoreWindow(projectId: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.openOrRestore', projectId });
    }
  }

  public chromeCloseWindow(projectId: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.closeWindow', projectId });
    }
  }

  public chromeOpenTab(projectId: string, url: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.openTab', projectId, url });
    } else if (/^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  public chromeActivateTab(projectId: string, tabId: number, titleHint?: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'chrome.activateTab',
        projectId,
        tabId,
        titleHint: titleHint || '',
      });
    }
  }

  public chromeCloseTab(projectId: string, tabId: number) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.closeTab', projectId, tabId });
    }
  }

  public chromeDedupeTabs(projectId: string) {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.dedupeTabs', projectId });
    }
  }

  public chromeOpenExtensionFolder() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.openExtensionFolder' });
    }
  }

  public chromeReRegisterHost() {
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'chrome.reRegisterHost' });
    }
  }

  public sendCameraSync(pose: CameraPose) {
    const msg: HostToWebMessage = { type: 'camera.sync', pose };
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage(msg);
    } else {
      this.devChannel?.postMessage(msg);
    }
  }

  public sendMeadowSettings(ecoMode: boolean) {
    const msg: HostToWebMessage = { type: 'meadow.settings', ecoMode };
    if (this.isWebView2 && window.chrome?.webview) {
      window.chrome.webview.postMessage(msg);
    } else {
      this.devChannel?.postMessage(msg);
    }
  }
}

export const hostBridge = new HostBridge();
