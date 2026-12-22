import { useMemo, useState } from 'react';
import {
  BellOff,
  BookmarkCheck,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Folder,
  FolderOpen,
  Globe,
  History,
  MapPin,
  Paperclip,
  PawPrint,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  Wind,
  X,
} from 'lucide-react';
import { PERCH_SLOTS } from '../meadow/animals/perchSlots';
import { hostBridge } from '../bridge/hostBridge';
import {
  evaluateCalmNotificationGate,
  formatRelativeTime,
  generateProjectBriefing,
  isTaskBlocked,
  runUniversalProjectSearch,
} from '../services/projectIntelligence';
import { searchCities, type CitySearchResult } from '../services/weatherService';
import {
  FilesAndResourcesView,
  ProjectInboxView,
  WorkspaceDnaAndRecipesView,
} from './ProjectStudioViews';
import { PAGE_INFO } from './pageInfo';
import type {
  AnimalPackDescriptor,
  ChromeBridgeStatusPayload,
  CozyPreferences,
  FilePreviewPayload,
  GraphicsQuality,
  MeadowProject,
  ProjectHandoffPreview,
  ProjectTask,
  RecentFolderFileItem,
  SavedWindowPlacement,
  SidebarTab,
  StartupBehavior,
  TaskPriority,
  TaskStatus,
  ThemeMode,
  VisualDensity,
  WindowsThemePayload,
  WorkspaceState,
} from '../types';

interface WorkspaceModalsProps {
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  onClose: () => void;
  workspace: WorkspaceState;
  activeProject: MeadowProject;
  packsCatalog: AnimalPackDescriptor[];
  windowsTheme: WindowsThemePayload;
  chromeStatus: ChromeBridgeStatusPayload;
  capturedWindows: SavedWindowPlacement[] | null;
  onClearCapturedWindows: () => void;
  activeFilePreview: FilePreviewPayload | null;
  onClearFilePreview: () => void;
  recentFiles: RecentFolderFileItem[];
  handoffPreview: ProjectHandoffPreview | null;
  onClearHandoffPreview: () => void;
  batchedDigest: string[];
  onClearBatchedDigest: () => void;
  isNativeHost: boolean;
  startWithWindows: boolean;
  onToggleStartWithWindows: (enabled: boolean) => void;
  onShowToast: (msg: string) => void;
  onUpdateProject: (projectId: string, updater: (prev: MeadowProject) => MeadowProject) => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string, color: string, isTemporary: boolean) => void;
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
  onSelectTab,
  onClose,
  workspace,
  activeProject,
  packsCatalog,
  windowsTheme,
  chromeStatus,
  capturedWindows,
  onClearCapturedWindows,
  activeFilePreview,
  onClearFilePreview,
  recentFiles,
  handoffPreview,
  onClearHandoffPreview,
  batchedDigest,
  onClearBatchedDigest,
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
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('normal');
  const [plannerMode, setPlannerMode] = useState<'list' | 'kanban' | 'milestones'>('list');
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDate, setMilestoneDate] = useState('');

  const [showNoteHistory, setShowNoteHistory] = useState(false);
  const [decisionSummary, setDecisionSummary] = useState('');
  const [decisionDetail, setDecisionDetail] = useState('');
  const [memoryFilter, setMemoryFilter] = useState<'all' | 'decision'>('all');

  const [chromeNewTabUrl, setChromeNewTabUrl] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [newProjColor, setNewProjColor] = useState(PROJECT_COLORS[0]);
  const [newProjTemp, setNewProjTemp] = useState(false);
  const [importRootPath, setImportRootPath] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);

  const searchHits = useMemo(
    () => runUniversalProjectSearch(searchQuery, workspace, recentFiles),
    [searchQuery, workspace, recentFiles]
  );

  const briefing = useMemo(
    () => generateProjectBriefing(activeProject, recentFiles),
    [activeProject, recentFiles]
  );

  const calmGate = useMemo(
    () => evaluateCalmNotificationGate(workspace.preferences, activeProject),
    [workspace.preferences, activeProject]
  );

  if (activeTab === 'home') return null;

  const toggleTaskWithRecurrence = (task: ProjectTask) => {
    const completing = !task.done;
    onUpdateProject(activeProject.id, (p) => {
      const updated = p.tasks.map((x) =>
        x.id === task.id
          ? {
              ...x,
              done: completing,
              status: (completing ? 'done' : 'todo') as TaskStatus,
              isNextAction: completing ? false : x.isNextAction,
              completedAt: completing ? new Date().toISOString() : null,
            }
          : x
      );
      // If a recurring daily/weekly task was completed, spawn the next calm occurrence automatically!
      if (completing && task.recurrence && task.recurrence !== 'none') {
        updated.push({
          ...task,
          id: `tsk-${Date.now().toString(36)}`,
          done: false,
          status: 'todo',
          isNextAction: false,
          completedAt: null,
          subtasks: (task.subtasks || []).map((s) => ({ ...s, done: false })),
        });
      }
      return { ...p, tasks: updated };
    });
  };

  const runCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setSearchingCity(true);
    const hits = await searchCities(cityQuery);
    setCityResults(hits);
    setSearchingCity(false);
  };

  const snoozeForMinutes = (mins: number | null) => {
    if (mins === null) {
      onUpdatePreferences({ snoozeUntilUtc: null });
      onShowToast('Resumed normal notification schedule');
      return;
    }
    const target = new Date(Date.now() + mins * 60 * 1000).toISOString();
    onUpdatePreferences({ snoozeUntilUtc: target });
    onShowToast(`Snoozed non-urgent notifications for ${mins >= 60 ? `${mins / 60}h` : `${mins}m`}`);
  };

  const pageInfo = PAGE_INFO[activeTab];

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cozy-modal frosted-chrome studio-wide-modal">
        <header className="modal-header">
          <div className="modal-header-text">
            <div className="modal-title-row">
              <h2>{pageInfo.title}</h2>
              {pageInfo.projectScoped && (
                <span className="modal-project-chip">
                  <span
                    className="modal-project-dot"
                    style={{ backgroundColor: activeProject.color }}
                    aria-hidden="true"
                  />
                  in {activeProject.name}
                </span>
              )}
            </div>
            {pageInfo.description && (
              <p className="modal-subtitle">{pageInfo.description}</p>
            )}
          </div>
          <button
            type="button"
            className="chrome-mini-pill subtle modal-close-btn"
            onClick={onClose}
            title="Close (Esc)"
          >
            <X size={14} /> Close
          </button>
        </header>

        <div className="modal-body">
          {/* WORKSPACE DNA & RECIPES VIEW */}
          {activeTab === 'workspace' && (
            <WorkspaceDnaAndRecipesView
              project={activeProject}
              isNativeHost={isNativeHost}
              capturedWindows={capturedWindows}
              onClearCapturedWindows={onClearCapturedWindows}
              onUpdateProject={(updater) => onUpdateProject(activeProject.id, updater)}
              onShowToast={onShowToast}
            />
          )}

          {/* PROJECT INBOX VIEW */}
          {activeTab === 'inbox' && (
            <ProjectInboxView
              project={activeProject}
              onUpdateProject={(updater) => onUpdateProject(activeProject.id, updater)}
              onShowToast={onShowToast}
            />
          )}

          {/* NOTES + VERSION HISTORY VIEW */}
          {activeTab === 'notes' && (
            <div className="modal-stack">
              <div className="files-action-bar">
                <p className="modal-hint" style={{ margin: 0 }}>
                  Notes save automatically across all monitors, along with earlier versions.
                </p>
                <div className="row-btns">
                  <button
                    type="button"
                    className="accent-btn secondary"
                    onClick={() => {
                      if (!activeProject.notes.trim()) return;
                      onUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        noteHistory: [
                          {
                            id: `ver-${Date.now().toString(36)}`,
                            label: 'Manual checkpoint',
                            content: p.notes,
                            savedAt: new Date().toISOString(),
                          },
                          ...p.noteHistory,
                        ].slice(0, 15),
                      }));
                      onShowToast('Saved note version checkpoint');
                    }}
                  >
                    <BookmarkCheck size={14} /> Save Checkpoint
                  </button>
                  <button
                    type="button"
                    className={`accent-btn ${showNoteHistory ? '' : 'secondary'}`}
                    onClick={() => setShowNoteHistory((v) => !v)}
                  >
                    <History size={14} /> History ({activeProject.noteHistory.length})
                  </button>
                </div>
              </div>

              {showNoteHistory && (
                <div className="studio-subcard">
                  <strong>Previous Note Versions</strong>
                  {activeProject.noteHistory.length === 0 ? (
                    <p className="modal-hint">
                      No checkpoints yet. CozyDo automatically snapshots notes as you edit, or click{' '}
                      <strong>Save Checkpoint</strong> anytime.
                    </p>
                  ) : (
                    <ul className="modal-list">
                      {activeProject.noteHistory.map((ver) => (
                        <li key={ver.id} className="modal-list-row">
                          <div className="file-link-texts">
                            <strong>
                              {ver.label} · {formatRelativeTime(ver.savedAt)}
                            </strong>
                            <small>{ver.content.replace(/\s+/g, ' ').slice(0, 110)}</small>
                          </div>
                          <button
                            type="button"
                            className="chrome-mini-pill"
                            onClick={() => {
                              onUpdateProject(activeProject.id, (p) => ({
                                ...p,
                                notes: ver.content,
                              }));
                              onShowToast('Restored note version');
                            }}
                          >
                            Restore
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <textarea
                className="modal-notes-editor"
                autoFocus
                rows={12}
                placeholder="Write project notes, architecture thoughts, or daily sketches..."
                value={activeProject.notes}
                onChange={(e) =>
                  onUpdateProject(activeProject.id, (p) => ({ ...p, notes: e.target.value }))
                }
              />
            </div>
          )}

          {/* PLAN, TASKS, KANBAN & MILESTONES VIEW */}
          {activeTab === 'tasks' && (
            <div className="modal-stack">
              <div className="files-action-bar">
                <div className="segmented-row">
                  <button
                    type="button"
                    className={`seg-btn ${plannerMode === 'list' ? 'active' : ''}`}
                    onClick={() => setPlannerMode('list')}
                  >
                    List ({activeProject.tasks.length})
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${plannerMode === 'kanban' ? 'active' : ''}`}
                    onClick={() => setPlannerMode('kanban')}
                  >
                    Board
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${plannerMode === 'milestones' ? 'active' : ''}`}
                    onClick={() => setPlannerMode('milestones')}
                  >
                    Milestones ({activeProject.milestones.length})
                  </button>
                </div>
              </div>

              {plannerMode !== 'milestones' && (
                <form
                  className="modal-input-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newTask.trim()) return;
                    onUpdateProject(activeProject.id, (p) => ({
                      ...p,
                      tasks: [
                        ...p.tasks,
                        {
                          id: `tsk-${Date.now().toString(36)}`,
                          text: newTask.trim(),
                          done: false,
                          status: 'todo',
                          priority: newTaskPriority,
                          isNextAction: p.tasks.every((x) => x.done),
                        },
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
                  <select
                    className="compact-select"
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                    title="Calm priority (Focus vs Normal vs Someday)"
                  >
                    <option value="focus">Focus Today</option>
                    <option value="normal">Normal</option>
                    <option value="someday">Someday</option>
                  </select>
                  <button type="submit" className="accent-btn">
                    <Plus size={15} /> Add Task
                  </button>
                </form>
              )}

              {/* CHECKLIST VIEW WITH EXPANDABLE ATTACHMENTS & SUBTASKS */}
              {plannerMode === 'list' && (
                <ul className="modal-list">
                  {activeProject.tasks.map((t) => {
                    const blocked = isTaskBlocked(t, activeProject.tasks);
                    const isExpanded = expandedTaskId === t.id;
                    const attachedCount = t.attachedIds?.length ?? 0;

                    return (
                      <li key={t.id} className="modal-list-col">
                        <div className="modal-list-rowInner">
                          <button
                            type="button"
                            className="circle-check-row"
                            onClick={() => toggleTaskWithRecurrence(t)}
                          >
                            <span className={`circle-box ${t.done ? 'checked' : ''}`}>
                              {t.done && <Check size={11} strokeWidth={3} />}
                            </span>
                            <span className={t.done ? 'line-done' : ''}>{t.text}</span>
                            {!t.done && t.isNextAction && (
                              <span className="chrome-active-pill">Next step</span>
                            )}
                            {!t.done && t.priority === 'focus' && (
                              <span className="pack-tag">Focus</span>
                            )}
                            {!t.done && (t.status === 'waiting' || blocked) && (
                              <span className="pack-tag">
                                {t.waitingOn ? `Waiting: ${t.waitingOn}` : 'Waiting'}
                              </span>
                            )}
                            {t.recurrence && t.recurrence !== 'none' && (
                              <span className="pack-tag">↻ {t.recurrence}</span>
                            )}
                          </button>

                          <div className="row-btns">
                            {!t.done && (
                              <button
                                type="button"
                                className={`chrome-mini-pill ${t.isNextAction ? '' : 'subtle'}`}
                                title="Set as this project's next step"
                                onClick={() =>
                                  onUpdateProject(activeProject.id, (p) => ({
                                    ...p,
                                    tasks: p.tasks.map((x) => ({
                                      ...x,
                                      isNextAction: x.id === t.id ? !x.isNextAction : false,
                                    })),
                                  }))
                                }
                              >
                                <Compass size={11} /> Next
                              </button>
                            )}
                            <button
                              type="button"
                              className={`chrome-mini-pill ${isExpanded || attachedCount > 0 ? '' : 'subtle'}`}
                              title="Attach files/websites, add subtasks, blockers, or recurrence"
                              onClick={() => setExpandedTaskId(isExpanded ? null : t.id)}
                            >
                              <Paperclip size={11} />
                              {attachedCount > 0 ? attachedCount : 'Details'}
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
                          </div>
                        </div>

                        {/* Progressive-Disclosure Task Enrichment & Resource Attachment Drawer */}
                        {isExpanded && (
                          <div className="annotation-drawer">
                            <div className="setting-group two-col" style={{ paddingBottom: 6 }}>
                              <div>
                                <label>Stage & Recurrence</label>
                                <div className="modal-input-row">
                                  <select
                                    className="compact-select"
                                    value={t.status || 'todo'}
                                    onChange={(e) => {
                                      const st = e.target.value as TaskStatus;
                                      onUpdateProject(activeProject.id, (p) => ({
                                        ...p,
                                        tasks: p.tasks.map((x) =>
                                          x.id === t.id
                                            ? { ...x, status: st, done: st === 'done' }
                                            : x
                                        ),
                                      }));
                                    }}
                                  >
                                    <option value="todo">To Do</option>
                                    <option value="doing">In Progress</option>
                                    <option value="waiting">Waiting / Blocked</option>
                                    <option value="done">Done</option>
                                  </select>
                                  <select
                                    className="compact-select"
                                    value={t.recurrence || 'none'}
                                    onChange={(e) =>
                                      onUpdateProject(activeProject.id, (p) => ({
                                        ...p,
                                        tasks: p.tasks.map((x) =>
                                          x.id === t.id
                                            ? {
                                                ...x,
                                                recurrence: e.target.value as
                                                  | 'none'
                                                  | 'daily'
                                                  | 'weekly',
                                              }
                                            : x
                                        ),
                                      }))
                                    }
                                  >
                                    <option value="none">One-time</option>
                                    <option value="daily">Repeats Daily</option>
                                    <option value="weekly">Repeats Weekly</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label>Waiting On / Dependency</label>
                                <div className="modal-input-row">
                                  <input
                                    type="text"
                                    placeholder="Waiting on person/review..."
                                    value={t.waitingOn || ''}
                                    onChange={(e) =>
                                      onUpdateProject(activeProject.id, (p) => ({
                                        ...p,
                                        tasks: p.tasks.map((x) =>
                                          x.id === t.id
                                            ? {
                                                ...x,
                                                waitingOn: e.target.value,
                                                status: e.target.value.trim()
                                                  ? 'waiting'
                                                  : x.status === 'waiting'
                                                  ? 'todo'
                                                  : x.status,
                                              }
                                            : x
                                        ),
                                      }))
                                    }
                                  />
                                  <select
                                    className="compact-select"
                                    value={t.dependsOnTaskId || ''}
                                    onChange={(e) =>
                                      onUpdateProject(activeProject.id, (p) => ({
                                        ...p,
                                        tasks: p.tasks.map((x) =>
                                          x.id === t.id
                                            ? { ...x, dependsOnTaskId: e.target.value || null }
                                            : x
                                        ),
                                      }))
                                    }
                                  >
                                    <option value="">No prerequisite</option>
                                    {activeProject.tasks
                                      .filter((ot) => ot.id !== t.id)
                                      .map((ot) => (
                                        <option key={ot.id} value={ot.id}>
                                          After: {ot.text.slice(0, 26)}
                                        </option>
                                      ))}
                                  </select>
                                </div>
                              </div>
                            </div>

                            {/* Attach Project Files & Websites directly to this Task! */}
                            <div>
                              <small className="modal-hint">
                                <strong>Attached Files & Websites</strong> (click to toggle attachment, or open directly):
                              </small>
                              <div className="tag-filter-strip" style={{ marginTop: 5 }}>
                                {activeProject.fileRefs.length === 0 &&
                                  activeProject.links.length === 0 && (
                                    <small className="modal-hint">
                                      Link files or websites in <strong>Files &amp; links</strong> to attach them to tasks.
                                    </small>
                                  )}
                                {activeProject.fileRefs.map((f) => {
                                  const attached = t.attachedIds?.includes(f.id);
                                  return (
                                    <span key={f.id} className="row-btns">
                                      <button
                                        type="button"
                                        className={`chrome-mini-pill ${attached ? '' : 'subtle'}`}
                                        onClick={() =>
                                          onUpdateProject(activeProject.id, (p) => ({
                                            ...p,
                                            tasks: p.tasks.map((x) =>
                                              x.id === t.id
                                                ? {
                                                    ...x,
                                                    attachedIds: attached
                                                      ? (x.attachedIds || []).filter((id) => id !== f.id)
                                                      : [...(x.attachedIds || []), f.id],
                                                  }
                                                : x
                                            ),
                                          }))
                                        }
                                      >
                                        {attached ? '✓ ' : '+ '}
                                        {f.name}
                                      </button>
                                      {attached && (
                                        <button
                                          type="button"
                                          className="frosted-more-btn"
                                          onClick={() => hostBridge.openTarget(f.path)}
                                          title={`Open ${f.path}`}
                                        >
                                          <ExternalLink size={11} />
                                        </button>
                                      )}
                                    </span>
                                  );
                                })}
                                {activeProject.links.map((l) => {
                                  const attached = t.attachedIds?.includes(l.id);
                                  return (
                                    <span key={l.id} className="row-btns">
                                      <button
                                        type="button"
                                        className={`chrome-mini-pill ${attached ? '' : 'subtle'}`}
                                        onClick={() =>
                                          onUpdateProject(activeProject.id, (p) => ({
                                            ...p,
                                            tasks: p.tasks.map((x) =>
                                              x.id === t.id
                                                ? {
                                                    ...x,
                                                    attachedIds: attached
                                                      ? (x.attachedIds || []).filter((id) => id !== l.id)
                                                      : [...(x.attachedIds || []), l.id],
                                                  }
                                                : x
                                            ),
                                          }))
                                        }
                                      >
                                        {attached ? '✓ ' : '+ '}
                                        {l.title}
                                      </button>
                                      {attached && (
                                        <button
                                          type="button"
                                          className="frosted-more-btn"
                                          onClick={() => hostBridge.openTarget(l.url)}
                                          title={`Open ${l.url}`}
                                        >
                                          <ExternalLink size={11} />
                                        </button>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Subtasks Checklist */}
                            <div style={{ marginTop: 6 }}>
                              {(t.subtasks || []).map((st) => (
                                <label key={st.id} className="desk-check-item" style={{ marginBottom: 4 }}>
                                  <input
                                    type="checkbox"
                                    checked={st.done}
                                    onChange={() =>
                                      onUpdateProject(activeProject.id, (p) => ({
                                        ...p,
                                        tasks: p.tasks.map((x) =>
                                          x.id === t.id
                                            ? {
                                                ...x,
                                                subtasks: (x.subtasks || []).map((s) =>
                                                  s.id === st.id ? { ...s, done: !s.done } : s
                                                ),
                                              }
                                            : x
                                        ),
                                      }))
                                    }
                                  />
                                  <span className={st.done ? 'line-done' : ''}>{st.text}</span>
                                </label>
                              ))}
                              <form
                                className="modal-input-row"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (!subtaskDraft.trim()) return;
                                  onUpdateProject(activeProject.id, (p) => ({
                                    ...p,
                                    tasks: p.tasks.map((x) =>
                                      x.id === t.id
                                        ? {
                                            ...x,
                                            subtasks: [
                                              ...(x.subtasks || []),
                                              {
                                                id: `sub-${Date.now().toString(36)}`,
                                                text: subtaskDraft.trim(),
                                                done: false,
                                              },
                                            ],
                                          }
                                        : x
                                    ),
                                  }));
                                  setSubtaskDraft('');
                                }}
                              >
                                <input
                                  type="text"
                                  placeholder="Add subtask step..."
                                  value={subtaskDraft}
                                  onChange={(e) => setSubtaskDraft(e.target.value)}
                                />
                                <button type="submit" className="chrome-mini-pill">
                                  + Subtask
                                </button>
                              </form>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* KANBAN BOARD VIEW */}
              {plannerMode === 'kanban' && (
                <div className="kanban-grid">
                  {(
                    [
                      ['todo', 'To Do'],
                      ['doing', 'In Progress'],
                      ['waiting', 'Waiting / Blocked'],
                      ['done', 'Completed'],
                    ] as Array<[TaskStatus, string]>
                  ).map(([colKey, colTitle]) => {
                    const colTasks = activeProject.tasks.filter(
                      (t) => (t.status || (t.done ? 'done' : 'todo')) === colKey
                    );
                    return (
                      <div key={colKey} className="kanban-col">
                        <div className="kanban-col-head">
                          <strong>{colTitle}</strong>
                          <span className="pack-tag">{colTasks.length}</span>
                        </div>
                        <div className="kanban-cards">
                          {colTasks.map((t) => (
                            <div key={t.id} className="kanban-card">
                              <span className={t.done ? 'line-done' : ''}>{t.text}</span>
                              {t.waitingOn && <small className="modal-hint">⏳ {t.waitingOn}</small>}
                              <div className="kanban-move-row">
                                {(['todo', 'doing', 'waiting', 'done'] as TaskStatus[])
                                  .filter((st) => st !== colKey)
                                  .map((st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      className="chrome-mini-pill subtle"
                                      onClick={() =>
                                        onUpdateProject(activeProject.id, (p) => ({
                                          ...p,
                                          tasks: p.tasks.map((x) =>
                                            x.id === t.id
                                              ? {
                                                  ...x,
                                                  status: st,
                                                  done: st === 'done',
                                                  isNextAction:
                                                    st === 'done' ? false : x.isNextAction,
                                                }
                                              : x
                                          ),
                                        }))
                                      }
                                    >
                                      → {st === 'doing' ? 'Doing' : st === 'waiting' ? 'Wait' : st === 'done' ? 'Done' : 'To Do'}
                                    </button>
                                  ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* GOALS & MILESTONES VIEW */}
              {plannerMode === 'milestones' && (
                <div className="modal-stack">
                  <div className="setting-group">
                    <label>Project Desired Outcome</label>
                    <input
                      type="text"
                      className="setting-text-input"
                      placeholder="Describe what success looks like for this project..."
                      value={activeProject.dna.goal}
                      onChange={(e) =>
                        onUpdateProject(activeProject.id, (p) => ({
                          ...p,
                          dna: { ...p.dna, goal: e.target.value },
                        }))
                      }
                    />
                  </div>

                  <form
                    className="modal-input-row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!milestoneTitle.trim()) return;
                      onUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        milestones: [
                          ...p.milestones,
                          {
                            id: `ms-${Date.now().toString(36)}`,
                            title: milestoneTitle.trim(),
                            targetDate: milestoneDate || null,
                            done: false,
                          },
                        ],
                      }));
                      setMilestoneTitle('');
                      setMilestoneDate('');
                    }}
                  >
                    <input
                      type="text"
                      placeholder="Add project milestone..."
                      value={milestoneTitle}
                      onChange={(e) => setMilestoneTitle(e.target.value)}
                    />
                    <input
                      type="date"
                      value={milestoneDate}
                      onChange={(e) => setMilestoneDate(e.target.value)}
                      style={{ maxWidth: 155 }}
                    />
                    <button type="submit" className="accent-btn">
                      <Plus size={14} /> Add Milestone
                    </button>
                  </form>

                  <ul className="modal-list">
                    {activeProject.milestones.map((ms) => (
                      <li key={ms.id} className="modal-list-row">
                        <button
                          type="button"
                          className="circle-check-row"
                          onClick={() =>
                            onUpdateProject(activeProject.id, (p) => ({
                              ...p,
                              milestones: p.milestones.map((x) =>
                                x.id === ms.id ? { ...x, done: !x.done } : x
                              ),
                            }))
                          }
                        >
                          <span className={`circle-box ${ms.done ? 'checked' : ''}`}>
                            {ms.done && <Check size={11} strokeWidth={3} />}
                          </span>
                          <span className={ms.done ? 'line-done' : ''}>{ms.title}</span>
                          {ms.targetDate && <span className="pack-tag">{ms.targetDate}</span>}
                        </button>
                        <button
                          type="button"
                          className="frosted-more-btn"
                          onClick={() =>
                            onUpdateProject(activeProject.id, (p) => ({
                              ...p,
                              milestones: p.milestones.filter((x) => x.id !== ms.id),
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
            </div>
          )}

          {/* FILES, CLOUD & RESOURCE LIBRARY VIEW */}
          {activeTab === 'files' && (
            <FilesAndResourcesView
              workspace={workspace}
              project={activeProject}
              isNativeHost={isNativeHost}
              chromeStatus={chromeStatus}
              activePreview={activeFilePreview}
              recentFiles={recentFiles}
              onClearPreview={onClearFilePreview}
              onUpdateProject={(updater) => onUpdateProject(activeProject.id, updater)}
              onCopyFileToProject={(targetPid, filePath, fileName, isDir) => {
                onUpdateProject(targetPid, (tp) => {
                  if (tp.fileRefs.some((r) => r.path.toLowerCase() === filePath.toLowerCase())) {
                    return tp;
                  }
                  return {
                    ...tp,
                    fileRefs: [
                      ...tp.fileRefs,
                      {
                        id: `ref-${Date.now().toString(36)}`,
                        name: fileName,
                        path: filePath,
                        isDirectory: isDir,
                        addedAt: new Date().toISOString(),
                        provider: 'local',
                        syncState: 'local',
                      },
                    ],
                  };
                });
                const targetName =
                  workspace.projects.find((p) => p.id === targetPid)?.name || 'project';
                onShowToast(`Also linked "${fileName}" into "${targetName}"`);
              }}
              onShowToast={onShowToast}
            />
          )}

          {/* CHROME WINDOW & LIVE TABS VIEW */}
          {activeTab === 'chrome' && (() => {
            const cs = activeProject.chromeSession;
            const isLiveOpen = typeof cs?.liveWindowId === 'number';
            const tabs = cs?.tabs ?? [];
            const groupsByKey = new Map((cs?.tabGroups ?? []).map((g) => [g.groupKey, g]));
            const autoSyncEnabled = cs?.autoSyncToLinks ?? true;
            const savedUrlsSet = new Set(
              activeProject.links.map((l) => l.url.trim().replace(/\/+$/, '').toLowerCase())
            );

            return (
              <div className="modal-stack">
                <div
                  className={`chrome-status-banner ${
                    chromeStatus.connected ? 'is-online' : 'is-offline'
                  }`}
                >
                  <div className="chrome-status-top">
                    <div className="chrome-status-title">
                      <span
                        className={`chrome-conn-dot ${
                          chromeStatus.connected ? 'online' : 'offline'
                        }`}
                      />
                      <strong>
                        {chromeStatus.connected
                          ? 'Chrome Extension Connected (Live Bidirectional Sync)'
                          : 'CozyDo Chrome Extension Not Connected Yet'}
                      </strong>
                    </div>
                    <div className="row-btns">
                      {chromeStatus.connected ? (
                        <>
                          {isLiveOpen && (
                            <button
                              type="button"
                              className="accent-btn secondary"
                              onClick={() => hostBridge.chromeDedupeTabs(activeProject.id)}
                              title="Close duplicate tabs in the attached Chrome window"
                            >
                              <Sparkles size={13} /> Close Duplicate Tabs
                            </button>
                          )}
                          <button
                            type="button"
                            className="accent-btn secondary"
                            onClick={() => hostBridge.chromeRefreshWindows()}
                          >
                            <RefreshCw size={13} /> Refresh Windows
                          </button>
                        </>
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
                                onShowToast(
                                  'Copied "chrome://extensions" — paste into Chrome address bar'
                                );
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
                      <strong>Developer mode</strong>, click <strong>Load unpacked</strong>, and
                      select CozyDo&apos;s <code>chrome-extension</code> folder.
                    </p>
                  )}
                </div>

                <div className="chrome-window-controller">
                  <div className="chrome-controller-info">
                    <div className="chrome-controller-head">
                      <Globe size={16} className={isLiveOpen ? 'chrome-ico-live' : ''} />
                      <strong>
                        {isLiveOpen
                          ? `Attached Chrome Window #${cs?.liveWindowId} (${tabs.length} live tab${
                              tabs.length === 1 ? '' : 's'
                            })`
                          : cs?.isAttached
                          ? `Closed Project Window (${tabs.length} saved tab${
                              tabs.length === 1 ? '' : 's'
                            })`
                          : `No Chrome Window Attached to "${activeProject.name}"`}
                      </strong>
                      {!isLiveOpen && cs?.isAttached && (
                        <span className="pack-tag">
                          {cs.lastSessionId ? 'Exact Ctrl+Shift+T Ready' : 'Tab Snapshot Ready'}
                        </span>
                      )}
                    </div>
                    <small className="modal-hint">
                      Profile: <code>{activeProject.dna.browserProfile || 'Default'}</code> ·
                      Right-click any webpage or highlighted text in Chrome to clip straight into{' '}
                      <strong>{activeProject.name}</strong>.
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
                      Auto-save opened tabs into <strong>{activeProject.name}</strong>&apos;s
                      Resource Library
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
                                title="Save to permanent Resource Library"
                                onClick={() =>
                                  onUpdateProject(activeProject.id, (p) => ({
                                    ...p,
                                    links: [
                                      ...p.links,
                                      {
                                        id: `lnk-${Date.now().toString(36)}`,
                                        title: tab.title || tab.url,
                                        url: tab.url,
                                        kind: 'web',
                                        readingStatus: 'unread',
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

          {/* PROJECT MEMORY, SESSION BRIEFING & DECISION LOG VIEW */}
          {activeTab === 'memory' && (
            <div className="modal-stack">
              <div className="studio-subcard">
                <div className="chrome-tab-title-line">
                  <Sparkles size={16} />
                  <strong>&ldquo;What was I working on in {activeProject.name}?&rdquo;</strong>
                  <span className="pack-tag">Last active {briefing.lastActiveText}</span>
                </div>
                <p className="modal-hint">{briefing.headline}</p>

                <ul className="briefing-bullets">
                  {briefing.lastCompletedTask && (
                    <li>
                      <strong>Latest progress:</strong> {briefing.lastCompletedTask}
                    </li>
                  )}
                  {briefing.lastDecision && (
                    <li>
                      <strong>Key decision:</strong> {briefing.lastDecision}
                    </li>
                  )}
                  {briefing.recentFileSummary && (
                    <li>
                      <strong>Files:</strong> {briefing.recentFileSummary}
                    </li>
                  )}
                  <li>
                    <strong>Research & Inbox:</strong> {briefing.unreadLinksCount} unread web
                    reference(s), {briefing.inboxCount} unsorted Inbox capture(s).
                  </li>
                </ul>

                <div className="tag-filter-strip">
                  <small className="modal-hint">Suggested next steps:</small>
                  {briefing.suggestedNextActions.map((sug, i) => (
                    <span key={i} className="attached-res-chip">
                      {sug}
                    </span>
                  ))}
                </div>
              </div>

              {/* Decision Log Form */}
              <h3 className="subhead">Record a Project Decision</h3>
              <form
                className="studio-subcard"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!decisionSummary.trim()) return;
                  onUpdateProject(activeProject.id, (p) => ({
                    ...p,
                    memory: [
                      {
                        id: `mem-${Date.now().toString(36)}`,
                        kind: 'decision',
                        summary: decisionSummary.trim(),
                        detail: decisionDetail.trim() || null,
                        timestamp: new Date().toISOString(),
                      },
                      ...p.memory,
                    ],
                  }));
                  setDecisionSummary('');
                  setDecisionDetail('');
                  onShowToast('Saved decision to History');
                }}
              >
                <div className="modal-input-row">
                  <input
                    type="text"
                    placeholder="What did you decide? (e.g. Use Kuwahara shader instead of 2D sprites)"
                    value={decisionSummary}
                    onChange={(e) => setDecisionSummary(e.target.value)}
                  />
                  <button type="submit" className="accent-btn">
                    + Log Decision
                  </button>
                </div>
                <input
                  type="text"
                  className="setting-text-input"
                  placeholder="Optional: Why did you choose this? (tradeoffs, links, context)..."
                  value={decisionDetail}
                  onChange={(e) => setDecisionDetail(e.target.value)}
                />
              </form>

              <div className="files-action-bar">
                <h3 className="subhead" style={{ margin: 0 }}>
                  History Timeline ({activeProject.memory.length})
                </h3>
                <div className="row-btns">
                  <button
                    type="button"
                    className={`chrome-mini-pill ${memoryFilter === 'all' ? '' : 'subtle'}`}
                    onClick={() => setMemoryFilter('all')}
                  >
                    All Activity
                  </button>
                  <button
                    type="button"
                    className={`chrome-mini-pill ${memoryFilter === 'decision' ? '' : 'subtle'}`}
                    onClick={() => setMemoryFilter('decision')}
                  >
                    Decisions Only
                  </button>
                </div>
              </div>

              <ul className="modal-list">
                {activeProject.memory
                  .filter((m) => memoryFilter === 'all' || m.kind === 'decision')
                  .map((mem) => (
                    <li key={mem.id} className="modal-list-row">
                      <div className="file-link-texts">
                        <div className="chrome-tab-title-line">
                          <span className="pack-tag">{mem.kind}</span>
                          <strong>{mem.summary}</strong>
                          <small>{formatRelativeTime(mem.timestamp)}</small>
                        </div>
                        {mem.detail && <small>{mem.detail}</small>}
                      </div>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* PROJECTS, TEMPORARY WORKSPACES & PORTABLE HANDOFF VIEW */}
          {activeTab === 'projects' && (
            <div className="modal-stack">
              <div className="files-action-bar">
                <p className="modal-hint" style={{ margin: 0 }}>
                  Each project keeps its own tasks, notes, files and links. Make one for each thing
                  you&apos;re working on.
                </p>
                {isNativeHost && (
                  <button
                    type="button"
                    className="accent-btn secondary"
                    onClick={() => hostBridge.pickImportHandoff()}
                  >
                    <Upload size={14} /> Import project from file
                  </button>
                )}
              </div>

              {/* Secure Import Check Banner */}
              {handoffPreview && (
                <div className="studio-subcard">
                  <div className="chrome-tab-title-line">
                    <ShieldAlert size={16} />
                    <strong>
                      Check before importing &ldquo;{handoffPreview.projectName}&rdquo;
                    </strong>
                    <span className="pack-tag">{handoffPreview.category}</span>
                  </div>
                  <p className="modal-hint">
                    Contains <strong>{handoffPreview.tasksCount}</strong> task(s),{' '}
                    <strong>{handoffPreview.linksCount}</strong> HTTPS link(s), and{' '}
                    <strong>{handoffPreview.recipesCount}</strong> app set(s). External app paths
                    are removed for safety.
                  </p>
                  {handoffPreview.requiredApps.length > 0 && (
                    <small className="modal-hint">
                      Recommended apps on your PC:{' '}
                      <strong>{handoffPreview.requiredApps.join(', ')}</strong> (you can link your
                      local copies in Project setup after import).
                    </small>
                  )}
                  <div className="modal-input-row">
                    <input
                      type="text"
                      placeholder="Optional: map <PROJECT_ROOT> to a local folder (e.g. D:\Projects\Shared)..."
                      value={importRootPath}
                      onChange={(e) => setImportRootPath(e.target.value)}
                    />
                    <button
                      type="button"
                      className="accent-btn"
                      onClick={() => {
                        hostBridge.confirmImportHandoff(
                          handoffPreview.portableProjectJson,
                          importRootPath
                        );
                        setImportRootPath('');
                        onClearHandoffPreview();
                      }}
                    >
                      <Check size={14} /> Import project
                    </button>
                    <button
                      type="button"
                      className="accent-btn secondary"
                      onClick={onClearHandoffPreview}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <form
                className="studio-subcard"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newProjName.trim()) return;
                  onCreateProject(newProjName.trim(), newProjColor, newProjTemp);
                  setNewProjName('');
                  setNewProjTemp(false);
                }}
              >
                <span className="form-field-label">New project</span>
                <div className="modal-input-row" style={{ flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    autoFocus
                    placeholder="Project name, e.g. Kitchen remodel or Thesis"
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                  />
                  <label
                    className="chrome-autosync-toggle"
                    title="For a short one-off task, easy to clean up later"
                  >
                    <input
                      type="checkbox"
                      checked={newProjTemp}
                      onChange={(e) => setNewProjTemp(e.target.checked)}
                    />
                    <span>Temporary</span>
                  </label>
                  <div className="color-swatches-labeled">
                    <small className="modal-hint">Color</small>
                    <div className="color-swatches">
                      {PROJECT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`swatch-dot ${newProjColor === c ? 'selected' : ''}`}
                          style={{ backgroundColor: c }}
                          onClick={() => setNewProjColor(c)}
                          aria-label={`Color ${c}`}
                          title="Choose project color"
                        />
                      ))}
                    </div>
                  </div>
                  <button type="submit" className="accent-btn">
                    <Plus size={15} /> Create
                  </button>
                </div>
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
                        aria-label={`Rename ${p.name}`}
                        onChange={(e) =>
                          onUpdateProject(p.id, (prev) => ({ ...prev, name: e.target.value }))
                        }
                      />
                      {p.dna?.isTemporary && <span className="pack-tag">Temporary</span>}
                    </div>
                    <div className="row-btns">
                      {isNativeHost && (
                        <button
                          type="button"
                          className="frosted-more-btn"
                          title="Save this project to a file to use on another PC"
                          aria-label={`Export ${p.name} to file`}
                          onClick={() => hostBridge.exportProjectHandoff(p.id)}
                        >
                          <Download size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className={`accent-btn ${p.id === activeProject.id ? '' : 'secondary'}`}
                        onClick={() => onSelectProject(p.id)}
                      >
                        {p.id === activeProject.id ? 'Current' : 'Open'}
                      </button>
                      {workspace.projects.length > 1 && (
                        <button
                          type="button"
                          className="frosted-more-btn"
                          title="Delete project (your files on disk are not touched)"
                          aria-label={`Delete ${p.name}`}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete "${p.name}"? Its tasks and notes in CozyDo will be removed. Your files on disk are not touched.`
                              )
                            ) {
                              onDeleteProject(p.id);
                            }
                          }}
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
                  Choose which animals live in your meadow. Click any animal to pet it!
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

              <h3 className="subhead">Available Pets ({packsCatalog.length})</h3>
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

          {/* UNIVERSAL NATURAL-LANGUAGE SEARCH VIEW */}
          {activeTab === 'search' && (
            <div className="modal-stack">
              <div className="modal-input-row">
                <Search size={16} />
                <input
                  type="text"
                  autoFocus
                  placeholder='Ask naturally: "terrain shader last week", "unread", "#art", "type:file", "type:decision"...'
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="tag-filter-strip">
                <small className="modal-hint">Quick filters:</small>
                {['unread', 'last week', 'type:file', 'type:task', 'type:web', 'type:decision'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="chrome-mini-pill subtle"
                      onClick={() =>
                        setSearchQuery((prev) =>
                          prev.includes(preset) ? prev : `${prev} ${preset}`.trim()
                        )
                      }
                    >
                      {preset}
                    </button>
                  )
                )}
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
                        } else if (hit.kind === 'Task' || hit.kind === 'Next Action' || hit.kind === 'Milestone') {
                          onSelectTab('tasks');
                        } else if (hit.kind === 'Decision') {
                          onSelectTab('memory');
                        } else if (hit.kind === 'Inbox') {
                          onSelectTab('inbox');
                        } else {
                          onSelectTab('notes');
                        }
                      }}
                    >
                      <span className="pack-tag">{hit.kind}</span>
                      <div className="file-link-texts">
                        <div className="chrome-tab-title-line">
                          <strong>{hit.label}</strong>
                          {hit.tags.map((tg) => (
                            <span key={tg} className="attached-res-chip">
                              #{tg}
                            </span>
                          ))}
                        </div>
                        <small>{hit.sublabel}</small>
                      </div>
                    </button>
                    {hit.previewFilePath && (
                      <button
                        type="button"
                        className="frosted-more-btn"
                        title="Preview file inside CozyDo"
                        onClick={() => {
                          onSelectProject(hit.projectId);
                          hostBridge.requestFilePreview(hit.previewFilePath!);
                          onSelectTab('files');
                        }}
                      >
                        <Eye size={15} />
                      </button>
                    )}
                  </li>
                ))}
                {searchQuery.trim() && searchHits.length === 0 && (
                  <p className="modal-hint">No matching items found.</p>
                )}
              </ul>
            </div>
          )}

          {/* CALM ATTENTION SCHEDULE, DESK & WINDOWS SETTINGS VIEW */}
          {activeTab === 'settings' && (
            <div className="modal-stack settings-grid">
              {/* 1. Quiet Hours & Notifications */}
              <div className="setting-group">
                <label>
                  <BellOff size={14} /> Quiet Hours & Notifications
                </label>
                <div className="weather-status-bar">
                  <span>
                    Status: <strong>{calmGate.statusLabel}</strong>
                  </span>
                  <div className="row-btns">
                    <button
                      type="button"
                      className="chrome-mini-pill subtle"
                      onClick={() => snoozeForMinutes(30)}
                    >
                      Snooze 30m
                    </button>
                    <button
                      type="button"
                      className="chrome-mini-pill subtle"
                      onClick={() => snoozeForMinutes(120)}
                    >
                      Snooze 2h
                    </button>
                    {workspace.preferences.snoozeUntilUtc && (
                      <button
                        type="button"
                        className="chrome-mini-pill"
                        onClick={() => snoozeForMinutes(null)}
                      >
                        Resume
                      </button>
                    )}
                  </div>
                </div>

                <div className="modal-input-row" style={{ flexWrap: 'wrap' }}>
                  <label className="chrome-autosync-toggle">
                    <input
                      type="checkbox"
                      checked={workspace.preferences.quietHoursEnabled}
                      onChange={(e) =>
                        onUpdatePreferences({ quietHoursEnabled: e.target.checked })
                      }
                    />
                    <span>Quiet Hours (hold back pop-ups silently):</span>
                  </label>
                  <input
                    type="time"
                    value={workspace.preferences.quietHoursStart}
                    onChange={(e) => onUpdatePreferences({ quietHoursStart: e.target.value })}
                    style={{ maxWidth: 125 }}
                  />
                  <span>to</span>
                  <input
                    type="time"
                    value={workspace.preferences.quietHoursEnd}
                    onChange={(e) => onUpdatePreferences({ quietHoursEnd: e.target.value })}
                    style={{ maxWidth: 125 }}
                  />
                </div>

                {batchedDigest.length > 0 && (
                  <div className="studio-subcard">
                    <div className="files-action-bar">
                      <strong>Held-back Notifications ({batchedDigest.length})</strong>
                      <button
                        type="button"
                        className="chrome-mini-pill subtle"
                        onClick={onClearBatchedDigest}
                      >
                        Clear
                      </button>
                    </div>
                    <ul className="briefing-bullets">
                      {batchedDigest.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* 2. Startup Choice, Visual Density & Downloads Helper */}
              <div className="setting-group">
                <label>Desk Density & Startup Behavior</label>
                <div className="segmented-row">
                  {(
                    [
                      ['minimal', 'Simple'],
                      ['balanced', 'Standard'],
                      ['studio', 'Everything'],
                    ] as Array<[VisualDensity, string]>
                  ).map(([dens, lbl]) => (
                    <button
                      key={dens}
                      type="button"
                      className={`seg-btn ${
                        workspace.preferences.visualDensity === dens ? 'active' : ''
                      }`}
                      onClick={() => onUpdatePreferences({ visualDensity: dens })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="segmented-row" style={{ marginTop: 4 }}>
                  {(
                    [
                      ['dashboard', 'Startup: Last project desk'],
                      ['restore-last', 'Startup: Ask to reopen last project apps'],
                      ['pure-meadow', 'Startup: Hide cards'],
                    ] as Array<[StartupBehavior, string]>
                  ).map(([sb, lbl]) => (
                    <button
                      key={sb}
                      type="button"
                      className={`seg-btn ${
                        workspace.preferences.startupBehavior === sb ? 'active' : ''
                      }`}
                      onClick={() => onUpdatePreferences({ startupBehavior: sb })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <label className="chrome-autosync-toggle" style={{ marginTop: 4 }}>
                  <input
                    type="checkbox"
                    checked={workspace.preferences.watchDownloadsForActiveProject}
                    onChange={(e) =>
                      onUpdatePreferences({ watchDownloadsForActiveProject: e.target.checked })
                    }
                  />
                  <span>
                    Suggest recent files from <code>Downloads</code> inside Files &amp; links
                    (never moves files automatically)
                  </span>
                </label>
              </div>

              {/* 3. Windows 11 Theme Sync */}
              <div className="setting-group">
                <label>Windows 11 Theme & Accent Synchronization</label>
                <div className="segmented-row">
                  {(['system', 'dark', 'light'] as ThemeMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`seg-btn ${
                        workspace.preferences.themeMode === mode ? 'active' : ''
                      }`}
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

              {/* 4. Real 3D Watercolor Graphics Quality */}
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
                      className={`seg-btn ${
                        workspace.preferences.graphicsQuality === q ? 'active' : ''
                      }`}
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

              {/* 5. Weather Location */}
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

              {/* 6. Windows Startup */}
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

              {/* 7. Branding */}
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
