import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  Link2,
  MapPin,
  PawPrint,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Wind,
  X,
} from 'lucide-react';
import { PERCH_SLOTS } from '../meadow/animals/perchSlots';
import { hostBridge } from '../bridge/hostBridge';
import { searchCities, type CitySearchResult } from '../services/weatherService';
import type {
  AnimalPackDescriptor,
  ChromeBridgeStatusPayload,
  CozyPreferences,
  GraphicsQuality,
  MeadowProject,
  SidebarTab,
  ThemeMode,
  WindowsThemePayload,
  WorkspaceState,
} from '../types';

interface WorkspaceModalsProps {
  activeTab: SidebarTab;
  onClose: () => void;
  workspace: WorkspaceState;
  activeProject: MeadowProject;
  packsCatalog: AnimalPackDescriptor[];
  windowsTheme: WindowsThemePayload;
  chromeStatus: ChromeBridgeStatusPayload;
  isNativeHost: boolean;
  startWithWindows: boolean;
  onToggleStartWithWindows: (enabled: boolean) => void;
  onShowToast: (msg: string) => void;
  onUpdateProject: (projectId: string, updater: (prev: MeadowProject) => MeadowProject) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string, color: string) => void;
  onDeleteProject: (projectId: string) => void;
  onEquipAnimal: (slotId: string, packId: string | null) => void;
  onUpdatePreferences: (patch: Partial<CozyPreferences>) => void;
  onRefreshWeather: () => void;
}

const PROJECT_COLORS = ['#f4b942', '#4ea8de', '#a56cc1', '#7fb069', '#e07a5f', '#e58ca6'];
const TAB_GROUP_COLORS: Record<string, string> = {
  grey: '#9aa0a6',
  blue: '#8ab4f8',
  red: '#f28b82',
  yellow: '#fdd663',
  green: '#81c995',
  pink: '#ff8bcb',
  purple: '#c58af9',
  cyan: '#78d9ec',
  orange: '#fcad70',
};

export function WorkspaceModals({
  activeTab,
  onClose,
  workspace,
  activeProject,
  packsCatalog,
  windowsTheme,
  chromeStatus,
  isNativeHost,
  startWithWindows,
  onToggleStartWithWindows,
  onShowToast,
  onUpdateProject,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onEquipAnimal,
  onUpdatePreferences,
  onRefreshWeather,
}: WorkspaceModalsProps) {
  const [newTask, setNewTask] = useState('');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [chromeNewTabUrl, setChromeNewTabUrl] = useState('');
  const [manualPath, setManualPath] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [newProjColor, setNewProjColor] = useState(PROJECT_COLORS[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      projectId: string;
      projectName: string;
      kind: 'Note' | 'Task' | 'File' | 'Link' | 'Chrome Tab';
      label: string;
      target?: string;
      chromeTabId?: number;
    }> = [];

    for (const p of workspace.projects) {
      for (const line of p.notes.split(/\r?\n/)) {
        if (line.toLowerCase().includes(q)) {
          results.push({ projectId: p.id, projectName: p.name, kind: 'Note', label: line });
        }
      }
      for (const t of p.tasks) {
        if (t.text.toLowerCase().includes(q)) {
          results.push({ projectId: p.id, projectName: p.name, kind: 'Task', label: t.text });
        }
      }
      for (const f of p.fileRefs) {
        if (f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)) {
          results.push({
            projectId: p.id,
            projectName: p.name,
            kind: 'File',
            label: `${f.name} — ${f.path}`,
            target: f.path,
          });
        }
      }
      for (const l of p.links) {
        if (l.title.toLowerCase().includes(q) || l.url.toLowerCase().includes(q)) {
          results.push({
            projectId: p.id,
            projectName: p.name,
            kind: 'Link',
            label: `${l.title} — ${l.url}`,
            target: l.url,
          });
        }
      }
      for (const ct of p.chromeSession?.tabs ?? []) {
        if (ct.title.toLowerCase().includes(q) || ct.url.toLowerCase().includes(q)) {
          results.push({
            projectId: p.id,
            projectName: p.name,
            kind: 'Chrome Tab',
            label: `${ct.title} — ${ct.url}`,
            target: ct.url,
            chromeTabId: typeof p.chromeSession?.liveWindowId === 'number' ? ct.tabId : undefined,
          });
        }
      }
    }
    return results.slice(0, 30);
  }, [searchQuery, workspace.projects]);

  if (activeTab === 'home') return null;

  const runCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setSearchingCity(true);
    const hits = await searchCities(cityQuery);
    setCityResults(hits);
    setSearchingCity(false);
  };

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="cozy-modal frosted-chrome">
        <header className="modal-header">
          <div className="modal-title-row">
            {activeTab === 'notes' && <h2>{activeProject.name} — Field Notes</h2>}
            {activeTab === 'tasks' && <h2>{activeProject.name} — Tasks</h2>}
            {activeTab === 'files' && <h2>{activeProject.name} — Files & Web Links</h2>}
            {activeTab === 'chrome' && <h2>{activeProject.name} — Chrome Window & Live Tabs</h2>}
            {activeTab === 'projects' && <h2>Projects Workspace</h2>}
            {activeTab === 'animals' && <h2>3D Animal Sanctuary & Local Packs</h2>}
            {activeTab === 'search' && <h2>Search Workspace</h2>}
            {activeTab === 'settings' && <h2>Settings & Windows Theme</h2>}
          </div>
          <button type="button" className="frosted-more-btn" onClick={onClose} title="Close (Esc)">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          {/* NOTES VIEW */}
          {activeTab === 'notes' && (
            <div className="modal-stack">
              <p className="modal-hint">
                Notes auto-save instantly across all monitors in <strong>{activeProject.name}</strong>.
              </p>
              <textarea
                className="modal-notes-editor"
                autoFocus
                rows={12}
                placeholder="Write project notes, art direction, or daily thoughts..."
                value={activeProject.notes}
                onChange={(e) =>
                  onUpdateProject(activeProject.id, (p) => ({ ...p, notes: e.target.value }))
                }
              />
            </div>
          )}

          {/* TASKS VIEW */}
          {activeTab === 'tasks' && (
            <div className="modal-stack">
              <form
                className="modal-input-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTask.trim()) return;
                  onUpdateProject(activeProject.id, (p) => ({
                    ...p,
                    tasks: [
                      ...p.tasks,
                      { id: `tsk-${Date.now().toString(36)}`, text: newTask.trim(), done: false },
                    ],
                  }));
                  setNewTask('');
                }}
              >
                <input
                  type="text"
                  autoFocus
                  placeholder={`Add a task to ${activeProject.name}...`}
                  value={newTask}
                  onChange={(e) => setNewTask(e.target.value)}
                />
                <button type="submit" className="accent-btn">
                  <Plus size={15} /> Add Task
                </button>
              </form>

              <ul className="modal-list">
                {activeProject.tasks.map((t) => (
                  <li key={t.id} className="modal-list-row">
                    <button
                      type="button"
                      className="circle-check-row"
                      onClick={() =>
                        onUpdateProject(activeProject.id, (p) => ({
                          ...p,
                          tasks: p.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)),
                        }))
                      }
                    >
                      <span className={`circle-box ${t.done ? 'checked' : ''}`}>
                        {t.done && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span className={t.done ? 'line-done' : ''}>{t.text}</span>
                    </button>
                    <button
                      type="button"
                      className="frosted-more-btn"
                      onClick={() =>
                        onUpdateProject(activeProject.id, (p) => ({
                          ...p,
                          tasks: p.tasks.filter((x) => x.id !== t.id),
                        }))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* FILES & LINKS VIEW */}
          {activeTab === 'files' && (
            <div className="modal-stack">
              <div className="files-action-bar">
                {isNativeHost && (
                  <>
                    <button
                      type="button"
                      className="accent-btn"
                      onClick={() => hostBridge.pickNativeFileOrFolder(activeProject.id, false)}
                    >
                      <FilePlus size={15} /> Link Local File
                    </button>
                    <button
                      type="button"
                      className="accent-btn secondary"
                      onClick={() => hostBridge.pickNativeFileOrFolder(activeProject.id, true)}
                    >
                      <FolderPlus size={15} /> Link Local Folder
                    </button>
                  </>
                )}
                <span className="modal-hint">
                  Or drag files/folders from File Explorer anywhere onto the desktop (originals never move).
                </span>
              </div>

              <form
                className="modal-input-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleaned = manualPath.trim().replace(/^"(.*)"$/, '$1');
                  if (!cleaned) return;
                  const parts = cleaned.split(/[\\/]/).filter(Boolean);
                  const name = parts[parts.length - 1] || cleaned;
                  onUpdateProject(activeProject.id, (p) => ({
                    ...p,
                    fileRefs: [
                      ...p.fileRefs,
                      {
                        id: `ref-${Date.now().toString(36)}`,
                        name,
                        path: cleaned,
                        isDirectory: !name.includes('.'),
                        addedAt: new Date().toISOString(),
                      },
                    ],
                  }));
                  setManualPath('');
                }}
              >
                <input
                  type="text"
                  placeholder="Paste local path (e.g. C:\Projects\HoneyHill\Assets\Meadow.unity)..."
                  value={manualPath}
                  onChange={(e) => setManualPath(e.target.value)}
                />
                <button type="submit" className="accent-btn secondary">
                  + Path
                </button>
              </form>

              <h3 className="subhead">Linked Local Files & Folders ({activeProject.fileRefs.length})</h3>
              <ul className="modal-list">
                {activeProject.fileRefs.map((r) => (
                  <li key={r.id} className="modal-list-row">
                    <button
                      type="button"
                      className="file-link-main"
                      onClick={() => hostBridge.openTarget(r.path)}
                    >
                      {r.isDirectory ? <Folder size={16} /> : <FileText size={16} />}
                      <div className="file-link-texts">
                        <strong>{r.name}</strong>
                        <small>{r.path}</small>
                      </div>
                    </button>
                    <div className="row-btns">
                      {isNativeHost && (
                        <button
                          type="button"
                          className="frosted-more-btn"
                          title="Show in File Explorer"
                          onClick={() => hostBridge.revealInExplorer(r.path)}
                        >
                          <FolderOpen size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="frosted-more-btn"
                        title="Unlink reference (keeps file on disk)"
                        onClick={() =>
                          onUpdateProject(activeProject.id, (p) => ({
                            ...p,
                            fileRefs: p.fileRefs.filter((x) => x.id !== r.id),
                          }))
                        }
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <h3 className="subhead">Saved Web Links ({activeProject.links.length})</h3>
              <form
                className="modal-input-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  let url = newLinkUrl.trim();
                  if (!url) return;
                  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
                  const title = newLinkTitle.trim() || url;
                  onUpdateProject(activeProject.id, (p) => ({
                    ...p,
                    links: [
                      ...p.links,
                      { id: `lnk-${Date.now().toString(36)}`, title, url },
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
                  placeholder="https://..."
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                />
                <button type="submit" className="accent-btn">
                  + Link
                </button>
              </form>

              <ul className="modal-list">
                {activeProject.links.map((l) => (
                  <li key={l.id} className="modal-list-row">
                    <button
                      type="button"
                      className="file-link-main"
                      onClick={() => hostBridge.openTarget(l.url)}
                    >
                      <Link2 size={16} />
                      <div className="file-link-texts">
                        <strong>{l.title}</strong>
                        <small>{l.url}</small>
                      </div>
                      <ExternalLink size={13} />
                    </button>
                    <div className="row-btns">
                      {isNativeHost && chromeStatus.connected && (
                        <button
                          type="button"
                          className="frosted-more-btn"
                          title={`Open in ${activeProject.name}'s attached Chrome window`}
                          onClick={() => hostBridge.chromeOpenTab(activeProject.id, l.url)}
                        >
                          <Globe size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="frosted-more-btn"
                        onClick={() =>
                          onUpdateProject(activeProject.id, (p) => ({
                            ...p,
                            links: p.links.filter((x) => x.id !== l.id),
                          }))
                        }
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* CHROME WINDOW & LIVE TABS VIEW */}
          {activeTab === 'chrome' && (() => {
            const cs = activeProject.chromeSession;
            const isLiveOpen = typeof cs?.liveWindowId === 'number';
            const tabs = cs?.tabs ?? [];
            const groupsByKey = new Map(
              (cs?.tabGroups ?? []).map((g) => [g.groupKey, g])
            );
            const autoSyncEnabled = cs?.autoSyncToLinks ?? true;
            const savedUrlsSet = new Set(
              activeProject.links.map((l) => l.url.trim().replace(/\/+$/, '').toLowerCase())
            );

            return (
              <div className="modal-stack">
                {/* 1. Native Messaging Bridge Status / Setup Card */}
                <div className={`chrome-status-banner ${chromeStatus.connected ? 'is-online' : 'is-offline'}`}>
                  <div className="chrome-status-top">
                    <div className="chrome-status-title">
                      <span className={`chrome-conn-dot ${chromeStatus.connected ? 'online' : 'offline'}`} />
                      <strong>
                        {chromeStatus.connected
                          ? 'Chrome Extension Connected (Live Bidirectional Sync)'
                          : 'CozyDo Chrome Extension Not Connected Yet'}
                      </strong>
                    </div>
                    <div className="row-btns">
                      {chromeStatus.connected ? (
                        <button
                          type="button"
                          className="accent-btn secondary"
                          onClick={() => hostBridge.chromeRefreshWindows()}
                        >
                          <RefreshCw size={13} /> Refresh Windows
                        </button>
                      ) : (
                        isNativeHost && (
                          <>
                            <button
                              type="button"
                              className="accent-btn"
                              onClick={() => hostBridge.chromeOpenExtensionFolder()}
                            >
                              <FolderOpen size={14} /> 1. Open Extension Folder
                            </button>
                            <button
                              type="button"
                              className="accent-btn secondary"
                              onClick={() => {
                                void navigator.clipboard?.writeText('chrome://extensions');
                                onShowToast('Copied "chrome://extensions" — paste into Chrome address bar');
                              }}
                            >
                              <Copy size={13} /> 2. Copy chrome://extensions
                            </button>
                            <button
                              type="button"
                              className="frosted-more-btn"
                              title="Repair Windows Registry Native Messaging entry"
                              onClick={() => hostBridge.chromeReRegisterHost()}
                            >
                              <RefreshCw size={14} />
                            </button>
                          </>
                        )
                      )}
                    </div>
                  </div>

                  {!chromeStatus.connected && (
                    <p className="modal-hint" style={{ marginTop: 6 }}>
                      One-time setup: open <code>chrome://extensions</code> in Chrome, enable{' '}
                      <strong>Developer mode</strong> (top-right), click <strong>Load unpacked</strong>, and
                      select CozyDo&apos;s <code>chrome-extension</code> folder. Native Messaging (
                      <code>{chromeStatus.extensionId}</code>) is already registered automatically.
                    </p>
                  )}
                </div>

                {/* 2. Active Project Window Controls */}
                <div className="chrome-window-controller">
                  <div className="chrome-controller-info">
                    <div className="chrome-controller-head">
                      <Globe size={16} className={isLiveOpen ? 'chrome-ico-live' : ''} />
                      <strong>
                        {isLiveOpen
                          ? `Attached Chrome Window #${cs?.liveWindowId} (${tabs.length} live tab${tabs.length === 1 ? '' : 's'})`
                          : cs?.isAttached
                          ? `Closed Project Window (${tabs.length} saved tab${tabs.length === 1 ? '' : 's'})`
                          : `No Chrome Window Attached to "${activeProject.name}"`}
                      </strong>
                      {!isLiveOpen && cs?.isAttached && (
                        <span className="pack-tag">
                          {cs.lastSessionId ? 'Exact Ctrl+Shift+T Ready' : 'Tab Snapshot Ready'}
                        </span>
                      )}
                    </div>
                    <small className="modal-hint">
                      {isLiveOpen
                        ? 'Opening or closing tabs in Chrome updates this project live. Closing the window saves its exact Ctrl+Shift+T session.'
                        : cs?.isAttached
                        ? 'Reopen restores tabs, pinned state, tab groups, window position, and per-tab history without duplicating.'
                        : 'Attach an existing Chrome window below, or open a dedicated Chrome window for this project.'}
                    </small>
                  </div>

                  <div className="chrome-controller-btns">
                    {isLiveOpen ? (
                      <>
                        <button
                          type="button"
                          className="accent-btn"
                          onClick={() => hostBridge.chromeOpenOrRestoreWindow(activeProject.id)}
                        >
                          <ExternalLink size={14} /> Focus Window
                        </button>
                        <button
                          type="button"
                          className="accent-btn secondary"
                          onClick={() => hostBridge.chromeCloseWindow(activeProject.id)}
                        >
                          <X size={14} /> Close Window
                        </button>
                        <button
                          type="button"
                          className="frosted-more-btn"
                          title="Detach window without closing Chrome"
                          onClick={() => hostBridge.chromeDetachWindow(activeProject.id)}
                        >
                          <Unlink size={15} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="accent-btn"
                          disabled={!isNativeHost}
                          onClick={() => hostBridge.chromeOpenOrRestoreWindow(activeProject.id)}
                        >
                          <RotateCcw size={14} />
                          {cs?.isAttached
                            ? 'Reopen Window (Ctrl+Shift+T)'
                            : `Open "${activeProject.name}" Window`}
                        </button>
                        {cs?.isAttached && (
                          <button
                            type="button"
                            className="frosted-more-btn"
                            title="Forget saved window snapshot"
                            onClick={() => hostBridge.chromeDetachWindow(activeProject.id)}
                          >
                            <Unlink size={15} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* 3. Auto-Sync Opened Tabs Toggle + Open Tab Form */}
                <div className="files-action-bar">
                  <label className="chrome-autosync-toggle">
                    <input
                      type="checkbox"
                      checked={autoSyncEnabled}
                      onChange={(e) =>
                        hostBridge.chromeSetAutoSync(activeProject.id, e.target.checked)
                      }
                    />
                    <span>
                      Auto-save opened tabs into <strong>{activeProject.name}</strong>&apos;s Saved Web Links
                    </span>
                  </label>
                </div>

                <form
                  className="modal-input-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    hostBridge.chromeOpenTab(activeProject.id, chromeNewTabUrl);
                    setChromeNewTabUrl('');
                  }}
                >
                  <input
                    type="text"
                    placeholder={`Open URL inside ${activeProject.name}'s Chrome window (or leave blank for New Tab)...`}
                    value={chromeNewTabUrl}
                    onChange={(e) => setChromeNewTabUrl(e.target.value)}
                  />
                  <button type="submit" className="accent-btn">
                    <Plus size={15} /> Open Tab
                  </button>
                </form>

                {/* 4. Live / Saved Window Tabs List */}
                <h3 className="subhead">
                  {isLiveOpen ? 'Live Tabs in Attached Window' : 'Saved Window Tabs'} ({tabs.length})
                </h3>
                {tabs.length === 0 ? (
                  <p className="modal-hint">
                    No window tabs captured yet. Attach an open Chrome window below or click{' '}
                    <strong>Open &ldquo;{activeProject.name}&rdquo; Window</strong> above.
                  </p>
                ) : (
                  <ul className="modal-list">
                    {tabs.map((tab, idx) => {
                      const grp = tab.groupKey ? groupsByKey.get(tab.groupKey) : undefined;
                      const normalized = tab.url.trim().replace(/\/+$/, '').toLowerCase();
                      const isHttp = /^https?:\/\//i.test(tab.url);
                      const alreadySaved = isHttp && savedUrlsSet.has(normalized);

                      return (
                        <li key={`${tab.tabId}-${idx}`} className="modal-list-row">
                          <button
                            type="button"
                            className="file-link-main"
                            onClick={() => {
                              if (isLiveOpen && tab.tabId > 0) {
                                hostBridge.chromeActivateTab(activeProject.id, tab.tabId, tab.title);
                              } else {
                                hostBridge.chromeOpenOrRestoreWindow(activeProject.id);
                              }
                            }}
                            title={
                              isLiveOpen
                                ? 'Switch to this tab in Chrome'
                                : 'Reopen project Chrome window'
                            }
                          >
                            {tab.favIconUrl ? (
                              <img src={tab.favIconUrl} alt="" className="chrome-tab-favicon" />
                            ) : (
                              <Globe size={15} />
                            )}
                            <div className="file-link-texts">
                              <div className="chrome-tab-title-line">
                                {tab.pinned && (
                                  <span className="chrome-pin-chip" title="Pinned tab">
                                    <Pin size={10} />
                                  </span>
                                )}
                                {grp && (
                                  <span
                                    className="chrome-group-pill"
                                    style={{
                                      backgroundColor: TAB_GROUP_COLORS[grp.color] || '#9aa0a6',
                                    }}
                                  >
                                    {grp.title || grp.color}
                                  </span>
                                )}
                                <strong>{tab.title || tab.url || 'New Tab'}</strong>
                                {isLiveOpen && tab.active && (
                                  <span className="chrome-active-pill">Active</span>
                                )}
                              </div>
                              <small>{tab.url}</small>
                            </div>
                          </button>

                          <div className="row-btns">
                            {isHttp && !alreadySaved && (
                              <button
                                type="button"
                                className="frosted-more-btn"
                                title="Save to permanent Project Web Links"
                                onClick={() =>
                                  onUpdateProject(activeProject.id, (p) => ({
                                    ...p,
                                    links: [
                                      ...p.links,
                                      {
                                        id: `lnk-${Date.now().toString(36)}`,
                                        title: tab.title || tab.url,
                                        url: tab.url,
                                      },
                                    ],
                                  }))
                                }
                              >
                                <Plus size={14} />
                              </button>
                            )}
                            {isLiveOpen && tab.tabId > 0 && (
                              <button
                                type="button"
                                className="frosted-more-btn"
                                title="Close tab in Chrome"
                                onClick={() =>
                                  hostBridge.chromeCloseTab(activeProject.id, tab.tabId)
                                }
                              >
                                <X size={15} />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* 5. Attach Any Currently Open Chrome Window */}
                {chromeStatus.connected && (
                  <>
                    <h3 className="subhead">
                      Open Chrome Windows ({chromeStatus.openWindows.length})
                    </h3>
                    {chromeStatus.openWindows.length === 0 ? (
                      <p className="modal-hint">No open normal Chrome windows detected.</p>
                    ) : (
                      <ul className="modal-list">
                        {chromeStatus.openWindows.map((w) => {
                          const attachedProj = w.attachedProjectId
                            ? workspace.projects.find((p) => p.id === w.attachedProjectId)
                            : undefined;
                          const isThisProj = w.attachedProjectId === activeProject.id;

                          return (
                            <li key={w.windowId} className="modal-list-row">
                              <div className="file-link-main" style={{ cursor: 'default' }}>
                                <Globe size={15} />
                                <div className="file-link-texts">
                                  <strong>{w.title}</strong>
                                  <small>
                                    Window #{w.windowId} · {w.tabCount} tab
                                    {w.tabCount === 1 ? '' : 's'}
                                    {attachedProj ? ` · Attached to ${attachedProj.name}` : ''}
                                  </small>
                                </div>
                              </div>
                              <div className="row-btns">
                                {isThisProj ? (
                                  <span className="pack-tag">Attached ✓</span>
                                ) : (
                                  <button
                                    type="button"
                                    className="accent-btn secondary"
                                    onClick={() =>
                                      hostBridge.chromeAttachWindow(activeProject.id, w.windowId)
                                    }
                                  >
                                    Attach to {activeProject.name}
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* PROJECTS VIEW */}
          {activeTab === 'projects' && (
            <div className="modal-stack">
              <form
                className="modal-input-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newProjName.trim()) return;
                  onCreateProject(newProjName.trim(), newProjColor);
                  setNewProjName('');
                }}
              >
                <input
                  type="text"
                  autoFocus
                  placeholder="New project name..."
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                />
                <div className="color-swatches">
                  {PROJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`swatch-dot ${newProjColor === c ? 'selected' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setNewProjColor(c)}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
                <button type="submit" className="accent-btn">
                  <Plus size={15} /> Create
                </button>
              </form>

              <ul className="modal-list">
                {workspace.projects.map((p) => (
                  <li key={p.id} className="modal-list-row">
                    <div className="proj-edit-row">
                      <Folder size={18} style={{ color: p.color }} fill={p.color} />
                      <input
                        type="text"
                        className="inline-proj-input"
                        value={p.name}
                        onChange={(e) =>
                          onUpdateProject(p.id, (prev) => ({ ...prev, name: e.target.value }))
                        }
                      />
                    </div>
                    <div className="row-btns">
                      <button
                        type="button"
                        className={`accent-btn ${p.id === activeProject.id ? '' : 'secondary'}`}
                        onClick={() => onSelectProject(p.id)}
                      >
                        {p.id === activeProject.id ? 'Active' : 'Switch'}
                      </button>
                      {workspace.projects.length > 1 && (
                        <button
                          type="button"
                          className="frosted-more-btn"
                          title="Delete project (local files stay untouched)"
                          onClick={() => onDeleteProject(p.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 3D ANIMALS & PACKS VIEW */}
          {activeTab === 'animals' && (
            <div className="modal-stack">
              <div className="files-action-bar">
                <p className="modal-hint" style={{ margin: 0 }}>
                  Choose which 3D watercolor companions relax in your meadow. Click any animal in the 3D scene to pet it!
                </p>
                {isNativeHost && (
                  <div className="row-btns">
                    <button
                      type="button"
                      className="accent-btn secondary"
                      onClick={() => hostBridge.openAnimalPacksFolder()}
                    >
                      <FolderOpen size={14} /> Open Packs Folder
                    </button>
                    <button
                      type="button"
                      className="accent-btn secondary"
                      onClick={() => hostBridge.refreshAnimalPacks()}
                    >
                      <RefreshCw size={14} /> Rescan .glb Packs
                    </button>
                  </div>
                )}
              </div>

              <div className="perch-slots-grid">
                {PERCH_SLOTS.map((slot) => {
                  const equippedId = workspace.equippedAnimals[slot.id] || '';
                  const compatible = packsCatalog.filter((pk) =>
                    pk.compatibleSlots.includes(slot.id)
                  );
                  return (
                    <div key={slot.id} className="perch-slot-card">
                      <div className="perch-slot-head">
                        <PawPrint size={15} />
                        <div>
                          <strong>{slot.label}</strong>
                          <small>{slot.description}</small>
                        </div>
                      </div>
                      <select
                        value={equippedId}
                        onChange={(e) =>
                          onEquipAnimal(slot.id, e.target.value ? e.target.value : null)
                        }
                      >
                        <option value="">— Empty Perch —</option>
                        {compatible.map((pk) => (
                          <option key={pk.id} value={pk.id}>
                            {pk.name} ({pk.isBuiltIn ? 'Starter 3D' : 'Custom .glb Pack'})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              <h3 className="subhead">Available 3D Companions ({packsCatalog.length})</h3>
              <div className="packs-catalog-grid">
                {packsCatalog.map((pk) => {
                  const activeSlot = Object.entries(workspace.equippedAnimals).find(
                    ([, val]) => val === pk.id
                  )?.[0];
                  return (
                    <div key={pk.id} className="pack-card">
                      <div className="pack-card-top">
                        <span className="pack-dot" style={{ backgroundColor: pk.accentColor }} />
                        <strong>{pk.name}</strong>
                        <span className="pack-tag">{pk.species}</span>
                      </div>
                      <p>{pk.description}</p>
                      <button
                        type="button"
                        className={`accent-btn ${activeSlot ? 'secondary' : ''}`}
                        onClick={() => {
                          if (activeSlot) {
                            onEquipAnimal(activeSlot, null);
                          } else {
                            onEquipAnimal(pk.defaultSlot, pk.id);
                          }
                        }}
                      >
                        {activeSlot ? 'Resting in Meadow ✓ (Click to Rest)' : 'Invite to Meadow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SEARCH VIEW */}
          {activeTab === 'search' && (
            <div className="modal-stack">
              <div className="modal-input-row">
                <Search size={16} />
                <input
                  type="text"
                  autoFocus
                  placeholder="Search across all project notes, tasks, files, and links..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <ul className="modal-list">
                {searchHits.map((hit, idx) => (
                  <li key={idx} className="modal-list-row">
                    <button
                      type="button"
                      className="file-link-main"
                      onClick={() => {
                        onSelectProject(hit.projectId);
                        if (hit.chromeTabId && hit.chromeTabId > 0) {
                          hostBridge.chromeActivateTab(hit.projectId, hit.chromeTabId, hit.label);
                        } else if (hit.kind === 'Chrome Tab') {
                          hostBridge.chromeOpenOrRestoreWindow(hit.projectId);
                        } else if (hit.target) {
                          hostBridge.openTarget(hit.target);
                        } else {
                          onClose();
                        }
                      }}
                    >
                      <span className="pack-tag">{hit.kind}</span>
                      <div className="file-link-texts">
                        <strong>{hit.label}</strong>
                        <small>Project: {hit.projectName}</small>
                      </div>
                    </button>
                  </li>
                ))}
                {searchQuery.trim() && searchHits.length === 0 && (
                  <p className="modal-hint">No matching items found.</p>
                )}
              </ul>
            </div>
          )}

          {/* SETTINGS VIEW */}
          {activeTab === 'settings' && (
            <div className="modal-stack settings-grid">
              <div className="setting-group">
                <label>Windows 11 Theme & Accent Synchronization</label>
                <div className="segmented-row">
                  {(['system', 'dark', 'light'] as ThemeMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`seg-btn ${workspace.preferences.themeMode === mode ? 'active' : ''}`}
                      onClick={() => onUpdatePreferences({ themeMode: mode })}
                    >
                      {mode === 'system'
                        ? `Match Windows (${windowsTheme.isDark ? 'Dark' : 'Light'})`
                        : mode === 'dark'
                        ? 'Dark Frosted'
                        : 'Light Frosted'}
                    </button>
                  ))}
                </div>
                <small className="setting-sub">
                  Live Windows Accent Color:{' '}
                  <span
                    className="inline-accent-chip"
                    style={{ backgroundColor: windowsTheme.accentHex }}
                  />{' '}
                  <code>{windowsTheme.accentHex}</code> · OS Timezone:{' '}
                  <code>{windowsTheme.osTimeZoneIana}</code>
                </small>
              </div>

              <div className="setting-group">
                <label>
                  <Sparkles size={14} /> Real 3D Watercolor Graphics Quality
                </label>
                <div className="segmented-row">
                  {(
                    [
                      ['high', 'Painterly High (Kuwahara + Bloom)'],
                      ['standard', 'Cozy Standard (Bloom + Paper)'],
                      ['eco', 'Laptop Eco (0% Idle GPU)'],
                    ] as Array<[GraphicsQuality, string]>
                  ).map(([q, label]) => (
                    <button
                      key={q}
                      type="button"
                      className={`seg-btn ${workspace.preferences.graphicsQuality === q ? 'active' : ''}`}
                      onClick={() =>
                        onUpdatePreferences({
                          graphicsQuality: q,
                          ecoMode: q === 'eco',
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="accent-btn secondary"
                  style={{ alignSelf: 'flex-start', marginTop: 6 }}
                  onClick={() =>
                    onUpdatePreferences({ ecoMode: !workspace.preferences.ecoMode })
                  }
                >
                  <Wind size={14} />
                  {workspace.preferences.ecoMode
                    ? 'Meadow Breeze Paused (Click to Resume Wind)'
                    : 'Meadow Breeze Active (Click to Pause Wind)'}
                </button>
              </div>

              <div className="setting-group">
                <label>
                  <MapPin size={14} /> Weather Location (3-Tier Automatic or Pinned City)
                </label>
                <div className="weather-status-bar">
                  <span>
                    Current mode:{' '}
                    <strong>
                      {workspace.preferences.weatherOverride
                        ? `Pinned: ${workspace.preferences.weatherOverride.city}`
                        : `Automatic (${windowsTheme.osTimeZoneIana})`}
                    </strong>
                  </span>
                  {workspace.preferences.weatherOverride && (
                    <button
                      type="button"
                      className="accent-btn secondary"
                      onClick={() => {
                        onUpdatePreferences({ weatherOverride: null });
                        setTimeout(onRefreshWeather, 50);
                      }}
                    >
                      Use Automatic Windows Timezone
                    </button>
                  )}
                </div>

                <form className="modal-input-row" onSubmit={runCitySearch}>
                  <input
                    type="text"
                    placeholder="Search any city worldwide (e.g. Ulaanbaatar, Tokyo, London)..."
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                  />
                  <button type="submit" className="accent-btn">
                    {searchingCity ? '...' : 'Find City'}
                  </button>
                </form>

                {cityResults.length > 0 && (
                  <ul className="modal-list">
                    {cityResults.map((c, idx) => (
                      <li key={idx} className="modal-list-row">
                        <span>
                          <strong>{c.name}</strong>, {c.country}
                        </span>
                        <button
                          type="button"
                          className="accent-btn"
                          onClick={() => {
                            onUpdatePreferences({
                              weatherOverride: {
                                city: c.name,
                                latitude: c.latitude,
                                longitude: c.longitude,
                              },
                            });
                            setCityResults([]);
                            setCityQuery('');
                            setTimeout(onRefreshWeather, 50);
                          }}
                        >
                          Pin City
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="setting-group">
                <label>Windows Startup</label>
                <div className="weather-status-bar">
                  <div>
                    <strong>Start with Windows</strong>
                    <div className="setting-sub" style={{ marginTop: 2 }}>
                      Automatically launch CozyDo on your desktop when you sign in to Windows 11.
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`accent-btn ${startWithWindows ? '' : 'secondary'}`}
                    disabled={!isNativeHost}
                    onClick={() => onToggleStartWithWindows(!startWithWindows)}
                  >
                    {startWithWindows ? 'Enabled ✓' : 'Disabled'}
                  </button>
                </div>
              </div>

              <div className="setting-group two-col">
                <div>
                  <label>Sidebar Brand Name</label>
                  <input
                    type="text"
                    className="setting-text-input"
                    value={workspace.preferences.brandTitle}
                    onChange={(e) => onUpdatePreferences({ brandTitle: e.target.value })}
                  />
                </div>
                <div>
                  <label>Greeting Subtitle</label>
                  <input
                    type="text"
                    className="setting-text-input"
                    value={workspace.preferences.greetingSubtitle}
                    onChange={(e) =>
                      onUpdatePreferences({ greetingSubtitle: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
