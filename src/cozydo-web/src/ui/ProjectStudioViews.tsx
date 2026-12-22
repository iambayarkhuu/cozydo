import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  Cloud,
  ExternalLink,
  Eye,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  HardDrive,
  Inbox,
  Layers,
  Link2,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Server,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import { formatBytes, formatRelativeTime } from '../services/projectIntelligence';
import type {
  AmbientMood,
  ChromeBridgeStatusPayload,
  FilePreviewPayload,
  MeadowProject,
  ProjectHeartbeat,
  ReadingStatus,
  RecentFolderFileItem,
  RecipeIconKind,
  SavedWindowPlacement,
  WorkspaceRecipe,
  WorkspaceState,
} from '../types';

export function WorkspaceDnaAndRecipesView({
  project,
  isNativeHost,
  capturedWindows,
  onClearCapturedWindows,
  onUpdateProject,
  onShowToast,
}: {
  project: MeadowProject;
  isNativeHost: boolean;
  capturedWindows: SavedWindowPlacement[] | null;
  onClearCapturedWindows: () => void;
  onUpdateProject: (updater: (prev: MeadowProject) => MeadowProject) => void;
  onShowToast: (msg: string) => void;
}) {
  const [recipeName, setRecipeName] = useState('');
  const [recipeIcon, setRecipeIcon] = useState<RecipeIconKind>('code');
  const [draftWindows, setDraftWindows] = useState<SavedWindowPlacement[]>([]);
  const [recipeUrlsText, setRecipeUrlsText] = useState('');

  // Sync draftWindows whenever C# sends freshly captured open desktop windows
  const activeDrafts = capturedWindows ?? draftWindows;

  const toggleDraftWindow = (idx: number) => {
    const base = [...activeDrafts];
    base[idx] = { ...base[idx], enabled: !base[idx].enabled };
    onClearCapturedWindows();
    setDraftWindows(base);
  };

  const saveCapturedRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    const name = recipeName.trim() || `Snapshot ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const urls = recipeUrlsText
      .split(/\r?\n|,/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u));

    const created: WorkspaceRecipe = {
      id: `rec-${Date.now().toString(36)}`,
      name,
      icon: recipeIcon,
      appPaths: project.dna.mainAppPath ? [project.dna.mainAppPath] : [],
      folderPaths: project.dna.rootFolder ? [project.dna.rootFolder] : [],
      urls,
      openChromeSession: true,
      windows: activeDrafts.filter((w) => w.enabled),
      lastCapturedAt: new Date().toISOString(),
    };

    onUpdateProject((p) => ({
      ...p,
      recipes: [created, ...p.recipes],
      dna: {
        ...p.dna,
        defaultRecipeId: p.dna.defaultRecipeId || created.id,
      },
      memory: [
        {
          id: `mem-${Date.now().toString(36)}`,
          kind: 'work',
          summary: `Saved workspace recipe "${created.name}" (${created.windows.length} window positions)`,
          timestamp: new Date().toISOString(),
        },
        ...p.memory,
      ],
    }));

    setRecipeName('');
    setRecipeUrlsText('');
    setDraftWindows([]);
    onClearCapturedWindows();
    onShowToast(`Saved workspace recipe "${created.name}"`);
  };

  const addQuickTemplateRecipe = (presetName: string, icon: RecipeIconKind) => {
    const created: WorkspaceRecipe = {
      id: `rec-${Date.now().toString(36)}`,
      name: presetName,
      icon,
      appPaths: project.dna.mainAppPath ? [project.dna.mainAppPath] : [],
      folderPaths: project.dna.rootFolder ? [project.dna.rootFolder] : [],
      urls: project.links.slice(0, 4).map((l) => l.url),
      openChromeSession: true,
      windows: [],
      lastCapturedAt: new Date().toISOString(),
    };
    onUpdateProject((p) => ({
      ...p,
      recipes: [...p.recipes, created],
    }));
    onShowToast(`Added "${presetName}" recipe to ${project.name}`);
  };

  return (
    <div className="modal-stack">
      {/* Top 1-Click Workspace Launch & Snapshot Capture Banner */}
      <div className="chrome-window-controller">
        <div className="chrome-controller-info">
          <div className="chrome-controller-head">
            <Layers size={16} />
            <strong>{project.name} — Workspace & Window Snapshots</strong>
          </div>
          <small className="modal-hint">
            Open your project&apos;s apps, folders, and browser tabs together—and restore window
            positions across your monitors in one click.
          </small>
        </div>

        <div className="chrome-controller-btns">
          <button
            type="button"
            className="accent-btn"
            onClick={() => hostBridge.launchProjectWorkspace(project.id, project.dna.defaultRecipeId)}
          >
            <Play size={14} /> Open Full Workspace
          </button>
          <button
            type="button"
            className="accent-btn secondary"
            onClick={() => hostBridge.captureOpenWindows()}
            title="Snapshot currently open desktop windows & monitor positions"
          >
            <Camera size={14} /> Capture Open Windows
          </button>
        </div>
      </div>

      {/* Live Captured Window Picker (when user clicks Capture Open Windows) */}
      {activeDrafts.length > 0 && (
        <form className="studio-subcard" onSubmit={saveCapturedRecipe}>
          <div className="files-action-bar">
            <strong>Pick Windows to Save into Recipe ({activeDrafts.filter((w) => w.enabled).length} selected)</strong>
            <button
              type="button"
              className="frosted-more-btn"
              onClick={() => {
                setDraftWindows([]);
                onClearCapturedWindows();
              }}
            >
              <X size={15} />
            </button>
          </div>

          <ul className="modal-list">
            {activeDrafts.map((w, idx) => (
              <li key={idx} className="modal-list-row">
                <label className="circle-check-row">
                  <input
                    type="checkbox"
                    checked={w.enabled}
                    onChange={() => toggleDraftWindow(idx)}
                  />
                  <div className="file-link-texts">
                    <strong>
                      {w.appName} — {w.windowTitle}
                    </strong>
                    <small>
                      {w.monitorDeviceName || 'Display'} ·{' '}
                      {w.isMaximized ? 'Maximized' : `${w.width}×${w.height} at (${w.left}, ${w.top})`}
                    </small>
                  </div>
                </label>
              </li>
            ))}
          </ul>

          <div className="modal-input-row">
            <select
              value={recipeIcon}
              onChange={(e) => setRecipeIcon(e.target.value as RecipeIconKind)}
              className="compact-select"
            >
              <option value="code">Coding</option>
              <option value="art">Art & 3D</option>
              <option value="research">Research</option>
              <option value="design">Design</option>
              <option value="meeting">Meeting</option>
            </select>
            <input
              type="text"
              placeholder="Recipe name (e.g. Coding Session, Shader Art, Testing)..."
              value={recipeName}
              onChange={(e) => setRecipeName(e.target.value)}
            />
            <button type="submit" className="accent-btn">
              <Check size={14} /> Save Recipe
            </button>
          </div>
          <input
            type="text"
            className="setting-text-input"
            placeholder="Optional extra URLs to open with this recipe (comma-separated https://...)..."
            value={recipeUrlsText}
            onChange={(e) => setRecipeUrlsText(e.target.value)}
          />
        </form>
      )}

      {/* Workspace Recipes List + 1-Click Preset Starters */}
      <div className="files-action-bar">
        <h3 className="subhead" style={{ margin: 0 }}>
          Workspace Recipes ({project.recipes.length})
        </h3>
        <div className="row-btns">
          <button
            type="button"
            className="chrome-mini-pill subtle"
            onClick={() => addQuickTemplateRecipe('Coding Session', 'code')}
          >
            + Coding
          </button>
          <button
            type="button"
            className="chrome-mini-pill subtle"
            onClick={() => addQuickTemplateRecipe('Research Session', 'research')}
          >
            + Research
          </button>
          <button
            type="button"
            className="chrome-mini-pill subtle"
            onClick={() => addQuickTemplateRecipe('Design & Art', 'art')}
          >
            + Design
          </button>
        </div>
      </div>

      {project.recipes.length === 0 ? (
        <p className="modal-hint">
          Click <strong>Capture Open Windows</strong> above (or pick a quick starter like{' '}
          <strong>+ Coding</strong>) to save reusable combinations of apps, folders, tabs, and window
          layouts.
        </p>
      ) : (
        <div className="perch-slots-grid">
          {project.recipes.map((rec) => {
            const isDefault = project.dna.defaultRecipeId === rec.id;
            return (
              <div key={rec.id} className="pack-card">
                <div className="pack-card-top">
                  <strong>{rec.name}</strong>
                  <span className="pack-tag">
                    {rec.windows.length > 0
                      ? `${rec.windows.length} window${rec.windows.length === 1 ? '' : 's'}`
                      : rec.icon}
                  </span>
                </div>
                <p>
                  {rec.windows.length > 0
                    ? rec.windows.map((w) => w.appName).join(', ')
                    : 'Opens configured Project DNA apps, root folder & Chrome session'}
                </p>
                <div className="row-btns">
                  <button
                    type="button"
                    className="accent-btn"
                    onClick={() => hostBridge.launchProjectWorkspace(project.id, rec.id)}
                  >
                    <Play size={13} /> Open
                  </button>
                  <button
                    type="button"
                    className={`accent-btn secondary`}
                    onClick={() =>
                      onUpdateProject((p) => ({
                        ...p,
                        dna: { ...p.dna, defaultRecipeId: isDefault ? null : rec.id },
                      }))
                    }
                  >
                    {isDefault ? 'Default ✓' : 'Set Default'}
                  </button>
                  <button
                    type="button"
                    className="frosted-more-btn"
                    title="Delete recipe"
                    onClick={() =>
                      onUpdateProject((p) => ({
                        ...p,
                        recipes: p.recipes.filter((r) => r.id !== rec.id),
                      }))
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Project DNA Configuration */}
      <h3 className="subhead">Project DNA — Environment & Identity</h3>
      <div className="studio-subcard">
        <div className="setting-group two-col">
          <div>
            <label>Category / Domain</label>
            <input
              type="text"
              className="setting-text-input"
              placeholder="e.g. Game Development, Design, Research..."
              value={project.dna.category}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  dna: { ...p.dna, category: e.target.value },
                }))
              }
            />
          </div>
          <div>
            <label>Project Heartbeat (No Guilt)</label>
            <select
              className="setting-text-input"
              value={project.dna.heartbeat}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  dna: { ...p.dna, heartbeat: e.target.value as ProjectHeartbeat },
                }))
              }
            >
              <option value="auto">Automatic (Gentle activity check)</option>
              <option value="moving">Moving forward</option>
              <option value="attention">Needs gentle attention</option>
              <option value="waiting">Waiting on something</option>
              <option value="paused">Paused intentionally (Guilt-free)</option>
              <option value="resting">Resting quietly</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>

        <div className="setting-group">
          <label>Desired Outcome / North-Star Goal</label>
          <input
            type="text"
            className="setting-text-input"
            placeholder="What does 'done' or steady progress look like for this project?"
            value={project.dna.goal}
            onChange={(e) =>
              onUpdateProject((p) => ({
                ...p,
                dna: { ...p.dna, goal: e.target.value },
              }))
            }
          />
        </div>

        <div className="setting-group two-col">
          <div>
            <label>Primary Local Root Folder</label>
            <div className="modal-input-row">
              <input
                type="text"
                placeholder="e.g. D:\Projects\HoneyHill"
                value={project.dna.rootFolder}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    dna: { ...p.dna, rootFolder: e.target.value },
                  }))
                }
              />
              {isNativeHost && (
                <button
                  type="button"
                  className="accent-btn secondary"
                  onClick={() => hostBridge.pickDnaRootFolder(project.id)}
                >
                  <FolderOpen size={14} /> Pick
                </button>
              )}
            </div>
          </div>

          <div>
            <label>Chrome Browser Profile</label>
            <input
              type="text"
              className="setting-text-input"
              placeholder="Default, Profile 1, Work..."
              value={project.dna.browserProfile}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  dna: { ...p.dna, browserProfile: e.target.value },
                }))
              }
            />
          </div>
        </div>

        <div className="setting-group two-col">
          <div>
            <label>Main Application</label>
            <div className="modal-input-row">
              <input
                type="text"
                placeholder="e.g. Unity, VS Code, Blender..."
                value={project.dna.mainAppName || project.dna.mainAppPath}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    dna: { ...p.dna, mainAppName: e.target.value },
                  }))
                }
              />
              {isNativeHost && (
                <button
                  type="button"
                  className="accent-btn secondary"
                  onClick={() => hostBridge.pickDnaApp(project.id, true)}
                >
                  Pick App
                </button>
              )}
            </div>
          </div>

          <div>
            <label>Secondary Applications ({project.dna.secondaryApps.length})</label>
            <div className="row-btns" style={{ flexWrap: 'wrap' }}>
              {project.dna.secondaryApps.map((app) => (
                <span key={app.id} className="attached-res-chip">
                  <span>{app.name}</span>
                  <button
                    type="button"
                    className="chip-x"
                    onClick={() =>
                      onUpdateProject((p) => ({
                        ...p,
                        dna: {
                          ...p.dna,
                          secondaryApps: p.dna.secondaryApps.filter((a) => a.id !== app.id),
                        },
                      }))
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
              {isNativeHost && (
                <button
                  type="button"
                  className="accent-btn secondary"
                  onClick={() => hostBridge.pickDnaApp(project.id, false)}
                >
                  <Plus size={13} /> Add App
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="setting-group two-col" style={{ borderBottom: 'none', paddingBottom: 0 }}>
          <div>
            <label>Project Notification Hours</label>
            <div className="modal-input-row">
              <input
                type="time"
                value={project.dna.notifyWindowStart}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    dna: { ...p.dna, notifyWindowStart: e.target.value },
                  }))
                }
              />
              <span>to</span>
              <input
                type="time"
                value={project.dna.notifyWindowEnd}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    dna: { ...p.dna, notifyWindowEnd: e.target.value },
                  }))
                }
              />
            </div>
          </div>

          <div>
            <label>Ambient Desk Mood & Optional Scheduled Prompt</label>
            <div className="modal-input-row">
              <select
                className="setting-text-input"
                value={project.dna.ambientMood}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    dna: { ...p.dna, ambientMood: e.target.value as AmbientMood },
                  }))
                }
              >
                <option value="sunrise">Warm Sunrise</option>
                <option value="golden">Golden Afternoon</option>
                <option value="mist">Calm Morning Mist</option>
                <option value="twilight">Cozy Twilight</option>
              </select>
              <input
                type="time"
                title="Optional gentle daily prompt time to open this project workspace"
                value={project.dna.scheduledOpenTime || ''}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    dna: { ...p.dna, scheduledOpenTime: e.target.value || null },
                  }))
                }
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectInboxView({
  project,
  onUpdateProject,
  onShowToast,
}: {
  project: MeadowProject;
  onUpdateProject: (updater: (prev: MeadowProject) => MeadowProject) => void;
  onShowToast: (msg: string) => void;
}) {
  const [rawCapture, setRawCapture] = useState('');

  const submitCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const text = rawCapture.trim();
    if (!text) return;
    const isUrl = /^https?:\/\//i.test(text);

    onUpdateProject((p) => ({
      ...p,
      inbox: [
        {
          id: `inb-${Date.now().toString(36)}`,
          kind: isUrl ? 'link' : 'note',
          title: isUrl ? new URL(text).hostname : text.slice(0, 56),
          content: text,
          url: isUrl ? text : null,
          createdAt: new Date().toISOString(),
        },
        ...p.inbox,
      ],
    }));
    setRawCapture('');
  };

  return (
    <div className="modal-stack">
      <p className="modal-hint">
        Throw links, web clips, thoughts, or rough tasks into <strong>{project.name}</strong>&apos;s
        Inbox without breaking flow—organize them whenever you&apos;re ready.
      </p>

      <form className="modal-input-row" onSubmit={submitCapture}>
        <Inbox size={16} />
        <input
          type="text"
          autoFocus
          placeholder="Paste a URL, snippet, or quick idea..."
          value={rawCapture}
          onChange={(e) => setRawCapture(e.target.value)}
        />
        <button type="submit" className="accent-btn">
          <Plus size={15} /> Capture
        </button>
      </form>

      {project.inbox.length === 0 ? (
        <p className="modal-hint">
          Inbox is calm and clear. You can also right-click any webpage or selected text in Chrome
          and choose <strong>Throw into CozyDo Project Inbox</strong>.
        </p>
      ) : (
        <ul className="modal-list">
          {project.inbox.map((item) => (
            <li key={item.id} className="modal-list-row">
              <div className="file-link-texts">
                <div className="chrome-tab-title-line">
                  <span className="pack-tag">{item.kind}</span>
                  <strong>{item.title}</strong>
                  <small>{formatRelativeTime(item.createdAt)}</small>
                </div>
                {item.content && item.content !== item.title && (
                  <small style={{ whiteSpace: 'pre-wrap' }}>{item.content}</small>
                )}
              </div>

              <div className="row-btns">
                <button
                  type="button"
                  className="chrome-mini-pill"
                  title="Convert into an actionable Task"
                  onClick={() => {
                    onUpdateProject((p) => {
                      const nextLinks = [...p.links];
                      const attachedIds: string[] = [];
                      if (item.url && /^https?:\/\//i.test(item.url)) {
                        const lid = `lnk-${Date.now().toString(36)}`;
                        nextLinks.push({
                          id: lid,
                          title: item.title,
                          url: item.url,
                          kind: item.kind === 'clip' ? 'clip' : 'web',
                          clippedText: item.kind === 'clip' ? item.content : null,
                          readingStatus: 'unread',
                          addedAt: new Date().toISOString(),
                        });
                        attachedIds.push(lid);
                      }
                      return {
                        ...p,
                        links: nextLinks,
                        tasks: [
                          ...p.tasks,
                          {
                            id: `tsk-${Date.now().toString(36)}`,
                            text: item.title,
                            done: false,
                            status: 'todo',
                            priority: 'normal',
                            attachedIds,
                          },
                        ],
                        inbox: p.inbox.filter((x) => x.id !== item.id),
                      };
                    });
                    onShowToast('Converted Inbox capture into a Task');
                  }}
                >
                  → Task
                </button>

                {item.url && (
                  <button
                    type="button"
                    className="chrome-mini-pill subtle"
                    title="Move to Project Resource Library"
                    onClick={() => {
                      onUpdateProject((p) => ({
                        ...p,
                        links: [
                          ...p.links,
                          {
                            id: `lnk-${Date.now().toString(36)}`,
                            title: item.title,
                            url: item.url!,
                            kind: item.kind === 'clip' ? 'clip' : 'web',
                            clippedText: item.kind === 'clip' ? item.content : null,
                            readingStatus: 'unread',
                            addedAt: new Date().toISOString(),
                          },
                        ],
                        inbox: p.inbox.filter((x) => x.id !== item.id),
                      }));
                      onShowToast('Saved to Resource Library');
                    }}
                  >
                    → Library
                  </button>
                )}

                <button
                  type="button"
                  className="chrome-mini-pill subtle"
                  title="Append to Field Notes"
                  onClick={() => {
                    const line = item.url ? `${item.title} (${item.url})` : item.content || item.title;
                    onUpdateProject((p) => ({
                      ...p,
                      notes: p.notes.trim() ? `${p.notes.trim()}\n${line}` : line,
                      inbox: p.inbox.filter((x) => x.id !== item.id),
                    }));
                    onShowToast('Appended to Field Notes');
                  }}
                >
                  → Notes
                </button>

                <button
                  type="button"
                  className="frosted-more-btn"
                  title="Dismiss item"
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      inbox: p.inbox.filter((x) => x.id !== item.id),
                    }))
                  }
                >
                  <X size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FilesAndResourcesView({
  workspace,
  project,
  isNativeHost,
  chromeStatus,
  activePreview,
  recentFiles,
  onClearPreview,
  onUpdateProject,
  onCopyFileToProject,
  onShowToast,
}: {
  workspace: WorkspaceState;
  project: MeadowProject;
  isNativeHost: boolean;
  chromeStatus: ChromeBridgeStatusPayload;
  activePreview: FilePreviewPayload | null;
  recentFiles: RecentFolderFileItem[];
  onClearPreview: () => void;
  onUpdateProject: (updater: (prev: MeadowProject) => MeadowProject) => void;
  onCopyFileToProject: (targetProjectId: string, filePath: string, fileName: string, isDir: boolean) => void;
  onShowToast: (msg: string) => void;
}) {
  const [manualPath, setManualPath] = useState('');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);
  const [tagInputById, setTagInputById] = useState<Record<string, string>>({});

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const f of project.fileRefs) (f.tags || []).forEach((t) => s.add(t));
    for (const l of project.links) (l.tags || []).forEach((t) => s.add(t));
    return Array.from(s).sort();
  }, [project.fileRefs, project.links]);

  const filteredFiles = useMemo(
    () =>
      selectedTag
        ? project.fileRefs.filter((f) => f.tags?.includes(selectedTag))
        : project.fileRefs,
    [project.fileRefs, selectedTag]
  );

  const filteredLinks = useMemo(
    () =>
      selectedTag
        ? project.links.filter((l) => l.tags?.includes(selectedTag))
        : project.links,
    [project.links, selectedTag]
  );

  const duplicateLinksCount = useMemo(() => {
    const seen = new Set<string>();
    let dupes = 0;
    for (const l of project.links) {
      const k = l.url.trim().replace(/\/+$/, '').toLowerCase();
      if (seen.has(k)) dupes++;
      else seen.add(k);
    }
    return dupes;
  }, [project.links]);

  const providerBadgeLabel = (provider?: string, syncState?: string) => {
    const pName =
      provider === 'onedrive'
        ? 'OneDrive'
        : provider === 'gdrive'
        ? 'Google Drive'
        : provider === 'dropbox'
        ? 'Dropbox'
        : provider === 'icloud'
        ? 'iCloud'
        : provider === 'network'
        ? 'NAS / Network'
        : 'Local';
    if (syncState === 'cloud-only') return `${pName} · Cloud-Only`;
    if (syncState === 'missing') return `${pName} · Missing`;
    if (provider && provider !== 'local') return `${pName} · Synced`;
    return 'Local';
  };

  const cycleReadingStatus = (current?: ReadingStatus): ReadingStatus => {
    if (current === 'reading') return 'reviewed';
    if (current === 'reviewed') return 'unread';
    return 'reading';
  };

  return (
    <div className="modal-stack">
      {/* Top Action Bar + Frequent Directories + Tag Filter */}
      <div className="files-action-bar">
        <div className="row-btns" style={{ flexWrap: 'wrap' }}>
          {isNativeHost && (
            <>
              <button
                type="button"
                className="accent-btn"
                onClick={() => hostBridge.pickNativeFileOrFolder(project.id, false)}
              >
                <FilePlus size={15} /> Link Local / Cloud File
              </button>
              <button
                type="button"
                className="accent-btn secondary"
                onClick={() => hostBridge.pickNativeFileOrFolder(project.id, true)}
              >
                <FolderPlus size={15} /> Link Folder / NAS
              </button>
              <button
                type="button"
                className="accent-btn secondary"
                onClick={() => hostBridge.scanRecentFolderFiles(project.id)}
                title="Scan project root folder for recently modified files"
              >
                <RefreshCw size={14} /> Scan Recent
              </button>
            </>
          )}
          {duplicateLinksCount > 0 && (
            <button
              type="button"
              className="chrome-mini-pill"
              onClick={() => {
                const seen = new Set<string>();
                onUpdateProject((p) => ({
                  ...p,
                  links: p.links.filter((l) => {
                    const k = l.url.trim().replace(/\/+$/, '').toLowerCase();
                    if (seen.has(k)) return false;
                    seen.add(k);
                    return true;
                  }),
                }));
                onShowToast(`Removed ${duplicateLinksCount} duplicate link(s)`);
              }}
            >
              <Sparkles size={12} /> Remove {duplicateLinksCount} Duplicate(s)
            </button>
          )}
        </div>
      </div>

      {/* Quick Access to Frequent Directories */}
      {workspace.preferences.frequentDirectories.length > 0 && (
        <div className="tag-filter-strip">
          <small className="modal-hint">Frequent dirs:</small>
          {workspace.preferences.frequentDirectories.slice(0, 4).map((dir) => {
            const short = dir.split(/[\\/]/).filter(Boolean).slice(-2).join('\\');
            return (
              <button
                key={dir}
                type="button"
                className="attached-res-chip"
                onClick={() => hostBridge.openTarget(dir)}
                title={`Open ${dir}`}
              >
                <Folder size={10} /> {short}
              </button>
            );
          })}
        </div>
      )}

      {/* Smart Tags Filter Bar */}
      {allTags.length > 0 && (
        <div className="tag-filter-strip">
          <Tag size={13} />
          <button
            type="button"
            className={`chrome-mini-pill ${selectedTag === null ? '' : 'subtle'}`}
            onClick={() => setSelectedTag(null)}
          >
            All
          </button>
          {allTags.map((tg) => (
            <button
              key={tg}
              type="button"
              className={`chrome-mini-pill ${selectedTag === tg ? '' : 'subtle'}`}
              onClick={() => setSelectedTag(selectedTag === tg ? null : tg)}
            >
              #{tg}
            </button>
          ))}
        </div>
      )}

      {/* Read-Only Safe File Preview Drawer */}
      {activePreview && (
        <div className="studio-subcard preview-drawer">
          <div className="files-action-bar">
            <div className="chrome-tab-title-line">
              <Eye size={15} />
              <strong>Read-Only Preview: {activePreview.name}</strong>
              <span className="pack-tag">
                {providerBadgeLabel(activePreview.provider, activePreview.syncState)}
              </span>
              {activePreview.sizeBytes > 0 && (
                <small className="modal-hint">{formatBytes(activePreview.sizeBytes)}</small>
              )}
            </div>
            <div className="row-btns">
              <button
                type="button"
                className="chrome-mini-pill"
                onClick={() => hostBridge.openTarget(activePreview.path)}
              >
                Open in Default App
              </button>
              <button type="button" className="frosted-more-btn" onClick={onClearPreview}>
                <X size={15} />
              </button>
            </div>
          </div>

          {activePreview.kind === 'image' && activePreview.imageDataUrl && (
            <div className="preview-image-box">
              <img src={activePreview.imageDataUrl} alt={activePreview.name} />
            </div>
          )}

          {activePreview.kind === 'text' && (
            <pre className="preview-code-box">
              {activePreview.textContent}
              {activePreview.truncated ? '\n\n… [Preview truncated at 128 KB for speed]' : ''}
            </pre>
          )}

          {activePreview.kind === 'directory' && activePreview.directoryEntries && (
            <ul className="modal-list" style={{ maxHeight: 200, overflowY: 'auto' }}>
              {activePreview.directoryEntries.map((de, i) => (
                <li key={i} className="modal-list-row">
                  <button
                    type="button"
                    className="file-link-main"
                    onClick={() =>
                      hostBridge.requestFilePreview(`${activePreview.path}\\${de.name}`)
                    }
                  >
                    {de.isDirectory ? <Folder size={14} /> : <FileText size={14} />}
                    <span>{de.name}</span>
                  </button>
                  {!de.isDirectory && <small className="modal-hint">{formatBytes(de.sizeBytes)}</small>}
                </li>
              ))}
            </ul>
          )}

          {activePreview.message && <p className="modal-hint">{activePreview.message}</p>}
        </div>
      )}

      {/* Manual Local / UNC / Cloud Path Input */}
      <form
        className="modal-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          const cleaned = manualPath.trim().replace(/^"(.*)"$/, '$1');
          if (!cleaned) return;
          const parts = cleaned.split(/[\\/]/).filter(Boolean);
          const name = parts[parts.length - 1] || cleaned;
          onUpdateProject((p) => ({
            ...p,
            fileRefs: [
              ...p.fileRefs,
              {
                id: `ref-${Date.now().toString(36)}`,
                name,
                path: cleaned,
                isDirectory: !name.includes('.'),
                addedAt: new Date().toISOString(),
                provider: cleaned.startsWith('\\\\') ? 'network' : 'local',
                syncState: 'local',
                tags: [],
              },
            ],
          }));
          setManualPath('');
        }}
      >
        <input
          type="text"
          placeholder="Paste local, OneDrive/Drive, or NAS path (e.g. \\NAS\Studio\HoneyHill or D:\Projects\Scene.unity)..."
          value={manualPath}
          onChange={(e) => setManualPath(e.target.value)}
        />
        <button type="submit" className="accent-btn secondary">
          + Link Path
        </button>
      </form>

      {/* Linked Files & Cloud/NAS Folders */}
      <h3 className="subhead">
        Linked Local, Cloud & NAS Files ({filteredFiles.length})
      </h3>
      <ul className="modal-list">
        {filteredFiles.map((r) => (
          <li key={r.id} className="modal-list-col">
            <div className="modal-list-rowInner">
              <button
                type="button"
                className="file-link-main"
                onClick={() => hostBridge.openTarget(r.path)}
              >
                {r.provider && r.provider !== 'local' ? (
                  <Cloud size={16} />
                ) : r.isDirectory ? (
                  <Folder size={16} />
                ) : (
                  <HardDrive size={16} />
                )}
                <div className="file-link-texts">
                  <div className="chrome-tab-title-line">
                    <strong>{r.name}</strong>
                    <span className="pack-tag">{providerBadgeLabel(r.provider, r.syncState)}</span>
                    {(r.tags || []).map((tg) => (
                      <span key={tg} className="attached-res-chip">
                        #{tg}
                      </span>
                    ))}
                  </div>
                  <small>
                    {r.path}
                    {r.sizeBytes ? ` · ${formatBytes(r.sizeBytes)}` : ''}
                    {r.lastModifiedUtc ? ` · Edited ${formatRelativeTime(r.lastModifiedUtc)}` : ''}
                  </small>
                  {r.annotation && <small className="resource-annotation">“{r.annotation}”</small>}
                </div>
              </button>

              <div className="row-btns">
                <button
                  type="button"
                  className="frosted-more-btn"
                  title="Read-only Quick Preview inside CozyDo"
                  onClick={() => hostBridge.requestFilePreview(r.path)}
                >
                  <Eye size={15} />
                </button>
                <button
                  type="button"
                  className="frosted-more-btn"
                  title="Add annotation or tags"
                  onClick={() =>
                    setEditingAnnotationId(editingAnnotationId === r.id ? null : r.id)
                  }
                >
                  <MessageSquare size={14} />
                </button>
                {workspace.projects.length > 1 && (
                  <select
                    className="compact-select"
                    value=""
                    title="Also link this file/folder into another project"
                    onChange={(e) => {
                      if (e.target.value) {
                        onCopyFileToProject(e.target.value, r.path, r.name, r.isDirectory);
                      }
                    }}
                  >
                    <option value="">+ Project…</option>
                    {workspace.projects
                      .filter((op) => op.id !== project.id)
                      .map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.name}
                        </option>
                      ))}
                  </select>
                )}
                {isNativeHost && (
                  <button
                    type="button"
                    className="frosted-more-btn"
                    title="Reveal in File Explorer"
                    onClick={() => hostBridge.revealInExplorer(r.path)}
                  >
                    <FolderOpen size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="frosted-more-btn"
                  title="Unlink reference (keeps file untouched)"
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      fileRefs: p.fileRefs.filter((x) => x.id !== r.id),
                    }))
                  }
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {editingAnnotationId === r.id && (
              <div className="annotation-drawer">
                <input
                  type="text"
                  placeholder="Write annotation note on this file..."
                  value={r.annotation || ''}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      fileRefs: p.fileRefs.map((x) =>
                        x.id === r.id ? { ...x, annotation: e.target.value } : x
                      ),
                    }))
                  }
                />
                <form
                  className="modal-input-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const rawTag = (tagInputById[r.id] || '').trim().replace(/^#/, '');
                    if (!rawTag) return;
                    onUpdateProject((p) => ({
                      ...p,
                      fileRefs: p.fileRefs.map((x) =>
                        x.id === r.id
                          ? { ...x, tags: Array.from(new Set([...(x.tags || []), rawTag])) }
                          : x
                      ),
                    }));
                    setTagInputById({ ...tagInputById, [r.id]: '' });
                  }}
                >
                  <input
                    type="text"
                    placeholder="Add #tag..."
                    value={tagInputById[r.id] || ''}
                    onChange={(e) => setTagInputById({ ...tagInputById, [r.id]: e.target.value })}
                  />
                  <button type="submit" className="chrome-mini-pill">
                    + Tag
                  </button>
                </form>
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* Recently Modified Files in Root Folder / Downloads */}
      {recentFiles.length > 0 && (
        <>
          <h3 className="subhead">
            Recently Modified in Root Folder{workspace.preferences.watchDownloadsForActiveProject ? ' & Downloads' : ''} ({recentFiles.length})
          </h3>
          <ul className="modal-list">
            {recentFiles.slice(0, 8).map((rf) => (
              <li key={rf.path} className="modal-list-row">
                <button
                  type="button"
                  className="file-link-main"
                  onClick={() => hostBridge.requestFilePreview(rf.path)}
                >
                  <FileText size={15} />
                  <div className="file-link-texts">
                    <div className="chrome-tab-title-line">
                      <strong>{rf.name}</strong>
                      <span className="pack-tag">
                        {rf.source === 'downloads' ? 'Recent Download' : 'Root Folder'}
                      </span>
                    </div>
                    <small>
                      {rf.relativePath} · {formatRelativeTime(rf.lastModifiedUtc)} ·{' '}
                      {formatBytes(rf.sizeBytes)}
                    </small>
                  </div>
                </button>
                <div className="row-btns">
                  <button
                    type="button"
                    className="chrome-mini-pill subtle"
                    onClick={() => {
                      onUpdateProject((p) => {
                        if (p.fileRefs.some((x) => x.path.toLowerCase() === rf.path.toLowerCase())) {
                          return p;
                        }
                        return {
                          ...p,
                          fileRefs: [
                            ...p.fileRefs,
                            {
                              id: `ref-${Date.now().toString(36)}`,
                              name: rf.name,
                              path: rf.path,
                              isDirectory: false,
                              addedAt: new Date().toISOString(),
                              provider: 'local',
                              syncState: 'local',
                            },
                          ],
                        };
                      });
                      onShowToast(`Linked "${rf.name}" into ${project.name}`);
                    }}
                  >
                    + Pin
                  </button>
                  <button
                    type="button"
                    className="frosted-more-btn"
                    onClick={() => hostBridge.openTarget(rf.path)}
                    title="Open file"
                  >
                    <ArrowRight size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Web Links, Remote Cloud Docs, SFTP & Clipped References */}
      <h3 className="subhead">
        Web Pages, Cloud Docs, Clips & Remote Endpoints ({filteredLinks.length})
      </h3>
      <form
        className="modal-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          let url = newLinkUrl.trim();
          if (!url) return;
          if (!/^(https?|sftp):\/\//i.test(url)) url = `https://${url}`;
          const title = newLinkTitle.trim() || url;
          const isSftp = /^sftp:\/\//i.test(url);
          const isCloud =
            /docs\.google\.com|drive\.google\.com|onedrive\.live\.com|sharepoint\.com|dropbox\.com|figma\.com|notion\.(so|site)/i.test(
              url
            );
          onUpdateProject((p) => ({
            ...p,
            links: [
              ...p.links,
              {
                id: `lnk-${Date.now().toString(36)}`,
                title,
                url,
                kind: isSftp ? 'remote-server' : isCloud ? 'cloud-doc' : 'web',
                readingStatus: 'unread',
                addedAt: new Date().toISOString(),
              },
            ],
          }));
          setNewLinkTitle('');
          setNewLinkUrl('');
        }}
      >
        <input
          type="text"
          placeholder="Label"
          value={newLinkTitle}
          onChange={(e) => setNewLinkTitle(e.target.value)}
          style={{ maxWidth: 160 }}
        />
        <input
          type="text"
          placeholder="https:// (Web / Google Docs / Figma / OneDrive) or sftp://host/path..."
          value={newLinkUrl}
          onChange={(e) => setNewLinkUrl(e.target.value)}
        />
        <button type="submit" className="accent-btn">
          + Resource
        </button>
      </form>

      <ul className="modal-list">
        {filteredLinks.map((l) => (
          <li key={l.id} className="modal-list-col">
            <div className="modal-list-rowInner">
              <button
                type="button"
                className="file-link-main"
                onClick={() => hostBridge.openTarget(l.url)}
              >
                {l.kind === 'remote-server' ? (
                  <Server size={16} />
                ) : l.kind === 'cloud-doc' ? (
                  <Cloud size={16} />
                ) : (
                  <Link2 size={16} />
                )}
                <div className="file-link-texts">
                  <div className="chrome-tab-title-line">
                    <strong>{l.title}</strong>
                    <span className="pack-tag">
                      {l.kind === 'cloud-doc'
                        ? 'Cloud Doc (Link)'
                        : l.kind === 'clip'
                        ? 'Web Clip'
                        : l.kind === 'remote-server'
                        ? 'SFTP Server'
                        : 'Web'}
                    </span>
                    {l.isPermanentRef && <span className="chrome-active-pill">Permanent Ref</span>}
                    {(l.tags || []).map((tg) => (
                      <span key={tg} className="attached-res-chip">
                        #{tg}
                      </span>
                    ))}
                  </div>
                  <small>{l.url}</small>
                  {l.clippedText && (
                    <small className="clipped-quote-box">“{l.clippedText}”</small>
                  )}
                  {l.annotation && <small className="resource-annotation">Note: {l.annotation}</small>}
                </div>
                <ExternalLink size={13} />
              </button>

              <div className="row-btns">
                <button
                  type="button"
                  className="chrome-mini-pill subtle"
                  title="Cycle reading progress (Unread → Reading → Reviewed)"
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      links: p.links.map((x) =>
                        x.id === l.id
                          ? { ...x, readingStatus: cycleReadingStatus(x.readingStatus) }
                          : x
                      ),
                    }))
                  }
                >
                  {l.readingStatus || 'unread'}
                </button>
                <button
                  type="button"
                  className="frosted-more-btn"
                  title="Mark as permanent reference"
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      links: p.links.map((x) =>
                        x.id === l.id ? { ...x, isPermanentRef: !x.isPermanentRef } : x
                      ),
                    }))
                  }
                >
                  <Bookmark size={14} fill={l.isPermanentRef ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  className="frosted-more-btn"
                  title="Annotate or tag link"
                  onClick={() =>
                    setEditingAnnotationId(editingAnnotationId === l.id ? null : l.id)
                  }
                >
                  <MessageSquare size={14} />
                </button>
                {isNativeHost && chromeStatus.connected && /^https?:\/\//i.test(l.url) && (
                  <button
                    type="button"
                    className="frosted-more-btn"
                    title={`Open in ${project.name}'s attached Chrome window`}
                    onClick={() => hostBridge.chromeOpenTab(project.id, l.url)}
                  >
                    <Globe size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className="frosted-more-btn"
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      links: p.links.filter((x) => x.id !== l.id),
                    }))
                  }
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {editingAnnotationId === l.id && (
              <div className="annotation-drawer">
                <input
                  type="text"
                  placeholder="Write annotation note on this webpage / document..."
                  value={l.annotation || ''}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      links: p.links.map((x) =>
                        x.id === l.id ? { ...x, annotation: e.target.value } : x
                      ),
                    }))
                  }
                />
                <form
                  className="modal-input-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const rawTag = (tagInputById[l.id] || '').trim().replace(/^#/, '');
                    if (!rawTag) return;
                    onUpdateProject((p) => ({
                      ...p,
                      links: p.links.map((x) =>
                        x.id === l.id
                          ? { ...x, tags: Array.from(new Set([...(x.tags || []), rawTag])) }
                          : x
                      ),
                    }));
                    setTagInputById({ ...tagInputById, [l.id]: '' });
                  }}
                >
                  <input
                    type="text"
                    placeholder="Add #tag..."
                    value={tagInputById[l.id] || ''}
                    onChange={(e) => setTagInputById({ ...tagInputById, [l.id]: e.target.value })}
                  />
                  <button type="submit" className="chrome-mini-pill">
                    + Tag
                  </button>
                </form>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
