import type {
  CameraPose,
  ClearingLandmark,
  HostToWebMessage,
  MeadowProject,
  MonitorInfoPayload,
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

const DEV_STORAGE_KEY = 'cozydo.workspace.v1';
const DEV_CHANNEL_NAME = 'cozydo-multi-monitor-sync';

export const DEFAULT_WORKSPACE: WorkspaceState = {
  version: 1,
  projects: [
    {
      id: 'honey-hill',
      name: 'Honey Hill',
      subtitle: 'Cozy meadow game & art direction',
      color: '#f4b942',
      landmark: 'beehive',
      position: [-8.5, -3.0],
      notes:
        'Art direction notes:\n• Warm golden-hour sunlight filtering through tall meadow grass\n• Hand-painted wooden signposts & gentle breeze gusts\n• Keep local Unity scene & reference links right here on the desktop!',
      tasks: [
        { id: 'hh-1', text: 'Tune wind sway shader speed & sunlit blade tips', done: true },
        { id: 'hh-2', text: 'Drop Meadow.unity scene path onto this clearing', done: false },
        { id: 'hh-3', text: 'Sketch beehive & wildflower color palette', done: false },
      ],
      links: [
        {
          id: 'hh-link-1',
          title: 'Three.js Instanced Grass Reference',
          url: 'https://threejs.org/examples/',
        },
      ],
      fileRefs: [],
    },
    {
      id: 'cozydo-desk',
      name: 'CozyDo Workspace',
      subtitle: 'Windows 11 desktop meadow organizer',
      color: '#e07a5f',
      landmark: 'campfire',
      position: [8.0, -2.0],
      notes:
        'Acceptance checklist on Windows 11:\n1. Press Win+D with apps open -> Meadow appears immediately\n2. Click here & type while another window sits open nearby\n3. Drag any file or folder from File Explorer onto a clearing!',
      tasks: [
        { id: 'cd-1', text: 'Test Win+D desktop reveal across monitors', done: false },
        { id: 'cd-2', text: 'Type notes with native keyboard focus', done: false },
        { id: 'cd-3', text: 'Drag a file or folder from File Explorer', done: false },
      ],
      links: [
        {
          id: 'cd-link-1',
          title: 'React Three Fiber Docs',
          url: 'https://r3f.pmnd.rs/',
        },
      ],
      fileRefs: [],
    },
    {
      id: 'sunlit-study',
      name: 'Sunlit Reading Nook',
      subtitle: 'Research links, inspirations & sketches',
      color: '#7fb069',
      landmark: 'picnic',
      position: [0.2, -11.0],
      notes:
        'Each monitor has its own independent camera! Try opening different clearings on different monitors—edits sync everywhere instantly.',
      tasks: [
        { id: 'sr-1', text: 'Collect cozy soundtrack & ambient wind refs', done: false },
      ],
      links: [],
      fileRefs: [],
    },
  ],
};

function loadDevWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(DEV_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        return parsed;
      }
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
    landmark: ClearingLandmark = 'windmill'
  ): MeadowProject {
    const palette: Record<ClearingLandmark, string> = {
      beehive: '#f4b942',
      campfire: '#e07a5f',
      windmill: '#6ba3be',
      picnic: '#7fb069',
    };
    const spot = findNextClearingSpot(current.projects);
    const created: MeadowProject = {
      id: `proj-${Date.now().toString(36)}`,
      name: name.trim() || 'New Meadow Clearing',
      subtitle: 'Cozy project spot',
      color: palette[landmark],
      landmark,
      position: spot,
      notes: '',
      tasks: [],
      links: [],
      fileRefs: [],
    };
    const next: WorkspaceState = {
      ...current,
      projects: [...current.projects, created],
    };
    this.saveWorkspace(next);
    return created;
  }

  public async handleDropEvent(e: React.DragEvent, projectId: string, current: WorkspaceState) {
    e.preventDefault();
    e.stopPropagation();

    // Capture items and files synchronously BEFORE awaiting promises!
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

    // Handle dropped URLs (e.g. dragged from a browser address bar!)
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

    // Browser preview fallback when running outside WebView2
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
