import type {
  AnimalPackDescriptor,
  CameraPose,
  ChromeBridgeStatusPayload,
  ClearingLandmark,
  HostToWebMessage,
  MeadowProject,
  MonitorInfoPayload,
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

const DEV_STORAGE_KEY = 'cozydo.workspace.v2';
const DEV_CHANNEL_NAME = 'cozydo-multi-monitor-sync';

export const DEFAULT_CHROME_STATUS: ChromeBridgeStatusPayload = {
  connected: false,
  extensionId: 'kenmapfilccgnlbfkldfbnhmbmgifeal',
  extensionDirectory: 'chrome-extension',
  nativeHostRegistered: false,
  openWindows: [],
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

export const DEFAULT_WORKSPACE: WorkspaceState = {
  version: 2,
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
  },
  projects: [
    {
      id: 'honey-hill',
      name: 'Honey Hill',
      subtitle: 'Cozy meadow game & art direction',
      color: '#f4b942',
      landmark: 'beehive',
      position: [-8.5, -3.0],
      notes:
        'Finish Honey Hill build\nReview watercolor shader lighting\nPlan next seasonal meadow update',
      tasks: [
        { id: 'hh-1', text: 'Fix UI alignment', done: true },
        { id: 'hh-2', text: 'Update game assets', done: true },
        { id: 'hh-3', text: 'Write blog post', done: false },
        { id: 'hh-4', text: 'Check server logs', done: false },
        { id: 'hh-5', text: 'Plan marketing', done: false },
      ],
      links: [
        {
          id: 'hh-link-1',
          title: 'Three.js Examples',
          url: 'https://threejs.org/examples/',
        },
      ],
      fileRefs: [],
    },
    {
      id: 'portfolio-proj',
      name: 'Portfolio',
      subtitle: 'Design showcase & case studies',
      color: '#4ea8de',
      landmark: 'windmill',
      position: [8.0, -2.0],
      notes:
        'Capture golden-hour desktop screenshots\nWrite short technical overview',
      tasks: [
        { id: 'pf-1', text: 'Record multi-monitor meadow showcase', done: false },
        { id: 'pf-2', text: 'Polish typography & color palette', done: false },
      ],
      links: [],
      fileRefs: [],
    },
    {
      id: 'personal-nook',
      name: 'Personal',
      subtitle: 'Reading list, sketches & daily life',
      color: '#a56cc1',
      landmark: 'picnic',
      position: [0.2, -11.0],
      notes:
        'Weekend reading & cozy soundtrack inspirations\nDrag local files or folders right onto the desktop anytime',
      tasks: [{ id: 'ps-1', text: 'Organize reference folders', done: false }],
      links: [],
      fileRefs: [],
    },
  ],
};

function normalizeWorkspace(parsed: Partial<WorkspaceState>): WorkspaceState {
  const projects =
    Array.isArray(parsed.projects) && parsed.projects.length > 0
      ? parsed.projects
      : DEFAULT_WORKSPACE.projects;
  const activeProjectId =
    parsed.activeProjectId && projects.some((p) => p.id === parsed.activeProjectId)
      ? parsed.activeProjectId
      : projects[0].id;

  return {
    version: 2,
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
      ...(parsed.preferences ?? {}),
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
    landmark: ClearingLandmark = 'beehive'
  ): MeadowProject {
    const spot = findNextClearingSpot(current.projects);
    const created: MeadowProject = {
      id: `proj-${Date.now().toString(36)}`,
      name: name.trim() || 'New Project',
      subtitle: 'Cozy workspace project',
      color,
      landmark,
      position: spot,
      notes: '',
      tasks: [],
      links: [],
      fileRefs: [],
    };
    const next: WorkspaceState = {
      ...current,
      activeProjectId: created.id,
      projects: [...current.projects, created],
    };
    this.saveWorkspace(next);
    return created;
  }

  public async handleDropEvent(e: React.DragEvent, projectId: string, current: WorkspaceState) {
    e.preventDefault();
    e.stopPropagation();

    const rawItems = Array.from(e.dataTransfer.items || []);
    const rawFiles = Array.from(e.dataTransfer.files || []);
    const uriText =
      e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '';

    const handlePromises: Promise<FileSystemHandle | null>[] = rawItems
      .filter((item) => item.kind === 'file' && typeof item.getAsFileSystemHandle === 'function')
      .map((item) => item.getAsFileSystemHandle!().catch(() => null));

    if (this.isWebView2 && window.chrome?.webview?.postMessageWithAdditionalObjects) {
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
            ? {
                ...p,
                links: [
                  ...p.links,
                  {
                    id: `lnk-${Date.now().toString(36)}`,
                    title: new URL(trimmedUrl).hostname,
                    url: trimmedUrl,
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
