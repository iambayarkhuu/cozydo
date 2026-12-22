import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Folder,
  Globe,
  Inbox,
  LayoutGrid,
  MapPin,
  MoreHorizontal,
  NotebookPen,
  Paperclip,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import {
  formatRelativeTime,
  resolveNextAction,
  resolveProjectHeartbeat,
} from '../services/projectIntelligence';
import type { WeatherSnapshot } from '../services/weatherService';
import type {
  MeadowProject,
  PinnedAppItem,
  SidebarTab,
  VisualDensity,
} from '../types';

export function GreetingHeader({
  subtitle,
  onOpenDeskPicker,
}: {
  subtitle: string;
  onOpenDeskPicker: () => void;
}) {
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning!';
    if (h < 18) return 'Good afternoon!';
    return 'Good evening!';
  }, []);

  return (
    <div className="greeting-header">
      <div className="greeting-title-row">
        <h1>{greeting}</h1>
        <svg className="greeting-sun-svg" width="36" height="36" viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="8" stroke="#ffd573" strokeWidth="2.2" />
          <path
            d="M20 5V8.5M20 31.5V35M5 20H8.5M31.5 20H35M9.4 9.4L12 12M28 28L30.6 30.6M30.6 9.4L28 12M12 28L9.4 30.6"
            stroke="#ffd573"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
        <button
          type="button"
          className="desk-customize-pill frosted-chrome"
          onClick={onOpenDeskPicker}
          title="Pick which widgets appear on your desk and adjust visual density"
        >
          <SlidersHorizontal size={13} />
          <span>Customize Desk</span>
        </button>
      </div>
      <p className="greeting-subtitle">{subtitle || 'Have a productive and cozy day ♡'}</p>
    </div>
  );
}

export function DeskQuickPickerPopover({
  visibleWidgets,
  visualDensity,
  onToggleWidget,
  onChangeDensity,
  onClose,
}: {
  visibleWidgets: string[];
  visualDensity: VisualDensity;
  onToggleWidget: (widgetId: string) => void;
  onChangeDensity: (density: VisualDensity) => void;
  onClose: () => void;
}) {
  const widgetOptions: Array<{ id: string; label: string }> = [
    { id: 'focus-bar', label: 'Project Presence & Next Action' },
    { id: 'notes', label: 'Quick Notes Stationery' },
    { id: 'tasks', label: "Today's Tasks Stationery" },
    { id: 'inbox', label: 'Quick Inbox Capture Card' },
    { id: 'weather', label: 'Weather Pill' },
    { id: 'apps', label: 'Pinned Apps Launcher' },
    { id: 'calendar', label: 'Monthly Calendar' },
    { id: 'projects', label: 'Projects & Chrome Switcher' },
  ];

  return (
    <div className="desk-picker-popover frosted-chrome">
      <div className="frosted-card-header">
        <div className="frosted-title">
          <SlidersHorizontal size={14} />
          <span>Pick Your Working Desk</span>
        </div>
        <button type="button" className="frosted-more-btn" onClick={onClose}>
          <X size={15} />
        </button>
      </div>

      <div className="desk-density-row">
        {(['minimal', 'balanced', 'studio'] as VisualDensity[]).map((d) => (
          <button
            key={d}
            type="button"
            className={`seg-btn ${visualDensity === d ? 'active' : ''}`}
            onClick={() => onChangeDensity(d)}
          >
            {d === 'minimal' ? 'Calm Minimal' : d === 'balanced' ? 'Cozy Balanced' : 'Full Studio'}
          </button>
        ))}
      </div>

      <div className="desk-widget-checks">
        {widgetOptions.map((w) => {
          const active = visibleWidgets.includes(w.id);
          return (
            <label key={w.id} className="desk-check-item">
              <input
                type="checkbox"
                checked={active}
                onChange={() => onToggleWidget(w.id)}
              />
              <span>{w.label}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function ProjectPresenceCard({
  project,
  onLaunchWorkspace,
  onCompleteNextAction,
  onSetNextActionText,
  onOpenTab,
}: {
  project: MeadowProject;
  onLaunchWorkspace: (recipeId?: string | null) => void;
  onCompleteNextAction: (taskId: string) => void;
  onSetNextActionText: (text: string) => void;
  onOpenTab: (tab: SidebarTab) => void;
}) {
  const [quickNext, setQuickNext] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const heartbeat = useMemo(() => resolveProjectHeartbeat(project), [project]);
  const nextAction = useMemo(() => resolveNextAction(project), [project]);
  const lastMemory = project.memory?.[0];

  const attachedResources = useMemo(() => {
    if (!nextAction?.attachedIds?.length) return [];
    const items: Array<{ id: string; label: string; target: string }> = [];
    for (const aid of nextAction.attachedIds) {
      const f = project.fileRefs.find((r) => r.id === aid);
      if (f) items.push({ id: f.id, label: f.name, target: f.path });
      const l = project.links.find((r) => r.id === aid);
      if (l) items.push({ id: l.id, label: l.title, target: l.url });
    }
    return items;
  }, [nextAction, project.fileRefs, project.links]);

  return (
    <section className="frosted-chrome presence-desk-card">
      <div className="presence-top-row">
        <div className="presence-identity">
          <span className="presence-color-orb" style={{ backgroundColor: project.color }} />
          <div>
            <div className="presence-name-row">
              <strong>{project.name}</strong>
              {project.dna.isTemporary && <span className="pack-tag">Temp Desk</span>}
              <button
                type="button"
                className={`heartbeat-pill tone-${heartbeat.tone}`}
                onClick={() => onOpenTab('workspace')}
                title={`${heartbeat.description} (Click to configure Project DNA)`}
              >
                <span className="hb-dot" />
                {heartbeat.label}
              </button>
            </div>
            <button
              type="button"
              className="previously-summary-btn"
              onClick={() => onOpenTab('memory')}
              title="Open Project Memory & 'What was I working on?' summary"
            >
              <Clock size={11} />
              <span>
                {lastMemory
                  ? `Previously (${formatRelativeTime(lastMemory.timestamp)}): ${lastMemory.summary}`
                  : `${project.dna.category}${project.dna.goal ? ` · ${project.dna.goal}` : ''}`}
              </span>
            </button>
          </div>
        </div>

        <div className="presence-launch-group">
          {project.recipes.length > 0 && (
            <select
              className="recipe-mini-select"
              value={selectedRecipeId}
              onChange={(e) => setSelectedRecipeId(e.target.value)}
              aria-label="Choose Workspace Recipe"
            >
              <option value="">Default Workspace</option>
              {project.recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="accent-btn launch-ws-btn"
            onClick={() => onLaunchWorkspace(selectedRecipeId || project.dna.defaultRecipeId)}
            title="Open project apps, folders, Chrome tabs, and restore window arrangement"
          >
            <Play size={13} />
            <span>Open Workspace</span>
          </button>
        </div>
      </div>

      {/* Next Action Bar ("What's the single next thing I should do?") */}
      <div className="next-action-bar">
        <span className="next-action-tag">
          <Compass size={12} /> Next Action
        </span>

        {nextAction ? (
          <div className="next-action-active">
            <button
              type="button"
              className="circle-check-row"
              onClick={() => onCompleteNextAction(nextAction.id)}
              title="Complete Next Action and advance"
            >
              <span className="circle-box" />
              <span className="next-action-text">{nextAction.text}</span>
            </button>

            {attachedResources.map((res) => (
              <button
                key={res.id}
                type="button"
                className="attached-res-chip"
                onClick={() => hostBridge.openTarget(res.target)}
                title={`Open attached resource: ${res.target}`}
              >
                <Paperclip size={10} />
                <span>{res.label}</span>
              </button>
            ))}

            <button
              type="button"
              className="frosted-more-btn"
              onClick={() => onOpenTab('tasks')}
              title="Change Next Action or attach files/links"
            >
              <Sparkles size={13} />
            </button>
          </div>
        ) : (
          <form
            className="next-action-empty-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickNext.trim()) return;
              onSetNextActionText(quickNext.trim());
              setQuickNext('');
            }}
          >
            <input
              type="text"
              placeholder={`What's the next single step for ${project.name}?`}
              value={quickNext}
              onChange={(e) => setQuickNext(e.target.value)}
            />
            <button type="submit" className="chrome-mini-pill">
              Set
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

export function QuickInboxDeskCard({
  project,
  onQuickCapture,
  onOpenInbox,
}: {
  project: MeadowProject;
  onQuickCapture: (text: string) => void;
  onOpenInbox: () => void;
}) {
  const [captureText, setCaptureText] = useState('');

  return (
    <section className="frosted-chrome quick-inbox-card">
      <div className="frosted-card-header" style={{ marginBottom: 7 }}>
        <div className="frosted-title">
          <Inbox size={14} />
          <span>{project.name} Inbox</span>
          {project.inbox.length > 0 && (
            <span className="pack-tag">{project.inbox.length} unsorted</span>
          )}
        </div>
        <button
          type="button"
          className="frosted-more-btn"
          onClick={onOpenInbox}
          title="Triage Project Inbox"
        >
          <MoreHorizontal size={15} />
        </button>
      </div>
      <form
        className="modal-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!captureText.trim()) return;
          onQuickCapture(captureText.trim());
          setCaptureText('');
        }}
      >
        <input
          type="text"
          placeholder="Toss a quick link, idea, or note into Inbox (decide where it goes later)..."
          value={captureText}
          onChange={(e) => setCaptureText(e.target.value)}
        />
        <button type="submit" className="chrome-mini-pill">
          <Plus size={13} /> Toss
        </button>
      </form>
    </section>
  );
}

interface QuickNotesCardProps {
  project: MeadowProject;
  onUpdateNotes: (notes: string) => void;
  onExpandNotes: () => void;
}

export function QuickNotesCard({
  project,
  onUpdateNotes,
  onExpandNotes,
}: QuickNotesCardProps) {
  const [quickLine, setQuickLine] = useState('');
  const [isEditingRaw, setIsEditingRaw] = useState(false);

  const lines = useMemo(
    () =>
      project.notes
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean),
    [project.notes]
  );

  const handleAppendLine = (e: React.FormEvent) => {
    e.preventDefault();
    const text = quickLine.trim();
    if (!text) return;
    const next = project.notes.trim() ? `${project.notes.trim()}\n${text}` : text;
    onUpdateNotes(next);
    setQuickLine('');
  };

  return (
    <section className="stationery-card notes-card">
      <div className="card-top-row">
        <div className="card-heading">
          <NotebookPen size={16} className="stationery-icon amber" />
          <span>Quick Notes</span>
        </div>
        <button
          type="button"
          className="card-more-btn"
          onClick={onExpandNotes}
          title={`Open full ${project.name} notes & version history`}
        >
          <MoreHorizontal size={16} />
        </button>
      </div>

      {isEditingRaw ? (
        <textarea
          className="stationery-inline-textarea"
          autoFocus
          value={project.notes}
          rows={5}
          onBlur={() => setIsEditingRaw(false)}
          onChange={(e) => onUpdateNotes(e.target.value)}
        />
      ) : (
        <div
          className="notes-preview-lines"
          onClick={() => setIsEditingRaw(true)}
          title="Click to edit notes directly"
        >
          {lines.length === 0 ? (
            <p className="empty-stationery">
              Click here to jot down cozy notes for {project.name}...
            </p>
          ) : (
            lines.slice(0, 4).map((line, idx) => (
              <div key={idx} className={`note-line ${idx === 0 ? 'brush-highlighted' : ''}`}>
                <span>{line}</span>
              </div>
            ))
          )}
        </div>
      )}

      <form className="stationery-add-pill" onSubmit={handleAppendLine}>
        <input
          type="text"
          placeholder="Add a new note..."
          value={quickLine}
          onChange={(e) => setQuickLine(e.target.value)}
        />
        <button type="submit" aria-label="Add note line">
          <Plus size={15} />
        </button>
      </form>

      <svg
        className="clover-corner-art"
        width="68"
        height="68"
        viewBox="0 0 68 68"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M48 66C48 52 50 40 53 28"
          stroke="#5f893d"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M35 66C37 56 39 48 37 39"
          stroke="#6f9949"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <ellipse
          cx="42"
          cy="56"
          rx="7"
          ry="4"
          transform="rotate(-28 42 56)"
          fill="#6f9c47"
          opacity="0.85"
        />
        <ellipse
          cx="56"
          cy="52"
          rx="7"
          ry="4.2"
          transform="rotate(24 56 52)"
          fill="#588336"
          opacity="0.85"
        />
        <circle cx="53" cy="24" r="7.5" fill="#fffdf6" stroke="#d5ceb8" strokeWidth="1" />
        <circle cx="51" cy="22" r="2" fill="#e7e3ce" />
        <circle cx="56" cy="25" r="2" fill="#e7e3ce" />
        <circle cx="36" cy="36" r="5.5" fill="#fffdf6" stroke="#d5ceb8" strokeWidth="1" />
      </svg>
    </section>
  );
}

interface TodaysTasksCardProps {
  project: MeadowProject;
  onToggleTask: (taskId: string) => void;
  onAddTask: (text: string) => void;
  onRemoveTask: (taskId: string) => void;
  onExpandTasks: () => void;
}

export function TodaysTasksCard({
  project,
  onToggleTask,
  onAddTask,
  onRemoveTask,
  onExpandTasks,
}: TodaysTasksCardProps) {
  const [taskInput, setTaskInput] = useState('');
  const doneCount = project.tasks.filter((t) => t.done).length;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskInput.trim()) return;
    onAddTask(taskInput.trim());
    setTaskInput('');
  };

  return (
    <section className="stationery-card tasks-card">
      <div className="card-top-row">
        <div className="card-heading">
          <span className="task-badge-check">
            <Check size={12} strokeWidth={3} />
          </span>
          <span>Today&apos;s Tasks</span>
        </div>
        <div className="card-top-right">
          <span className="tasks-ratio">
            {doneCount}/{project.tasks.length}
          </span>
          <button
            type="button"
            className="card-more-btn"
            onClick={onExpandTasks}
            title="Open Kanban board, milestones & task attachments"
          >
            <MoreHorizontal size={15} />
          </button>
        </div>
      </div>

      <ul className="stationery-task-list">
        {project.tasks.slice(0, 5).map((t) => (
          <li key={t.id} className={t.done ? 'done' : ''}>
            <button
              type="button"
              className="circle-check-row"
              onClick={() => onToggleTask(t.id)}
            >
              <span className={`circle-box ${t.done ? 'checked' : ''}`}>
                {t.done && <Check size={11} strokeWidth={3} />}
              </span>
              <span className="task-str">{t.text}</span>
              {!t.done && t.isNextAction && (
                <span className="task-calm-chip focus">Next</span>
              )}
              {!t.done && t.status === 'waiting' && (
                <span className="task-calm-chip waiting">Waiting</span>
              )}
              {Boolean(t.attachedIds?.length) && (
                <span
                  className="task-calm-chip"
                  title={`${t.attachedIds!.length} attached resource(s)`}
                >
                  <Paperclip size={9} /> {t.attachedIds!.length}
                </span>
              )}
            </button>
            <button
              type="button"
              className="subtle-del"
              onClick={() => onRemoveTask(t.id)}
              title="Remove task"
            >
              <X size={12} />
            </button>
          </li>
        ))}
      </ul>

      <form className="stationery-task-input" onSubmit={submit}>
        <input
          type="text"
          placeholder="Add a task..."
          value={taskInput}
          onChange={(e) => setTaskInput(e.target.value)}
        />
        <button type="submit" aria-label="Add task">
          <Plus size={14} />
        </button>
      </form>
    </section>
  );
}

export function WeatherWidget({
  weather,
  onOpenWeatherSettings,
}: {
  weather: WeatherSnapshot | null;
  onOpenWeatherSettings: () => void;
}) {
  const renderIcon = () => {
    const kind = weather?.iconKind ?? 'sunny';
    if (kind === 'rain') return <CloudRain size={26} className="weather-ico rain" />;
    if (kind === 'snow') return <CloudSnow size={26} className="weather-ico snow" />;
    if (kind === 'storm') return <Zap size={26} className="weather-ico storm" />;
    if (kind === 'cloudy') return <Cloud size={26} className="weather-ico cloud" />;
    if (kind === 'partly') return <CloudSun size={26} className="weather-ico sun" />;
    return <Sun size={26} className="weather-ico sun" />;
  };

  return (
    <div className="frosted-chrome weather-widget">
      <div className="weather-main">
        {renderIcon()}
        <div className="weather-temp-col">
          <span className="weather-temp">
            {weather ? `${weather.temperatureC}°C` : '12°C'}
          </span>
          <span className="weather-cond">{weather?.condition ?? 'Sunny'}</span>
        </div>
        <button
          type="button"
          className="frosted-more-btn"
          onClick={onOpenWeatherSettings}
          title="Configure weather city"
        >
          <MoreHorizontal size={15} />
        </button>
      </div>
      <div className="weather-city-row">
        <MapPin size={12} />
        <span>{weather?.city ?? 'Detecting...'}</span>
      </div>
    </div>
  );
}

export function AppsLauncherWidget({
  apps,
  isNativeHost,
  onLaunchApp,
  onRemoveApp,
}: {
  apps: PinnedAppItem[];
  isNativeHost: boolean;
  onLaunchApp: (path: string) => void;
  onRemoveApp: (id: string) => void;
}) {
  const [editMode, setEditMode] = useState(false);

  const fallbackTileColor = (name: string) => {
    const colors = ['#3b82f6', '#eab308', '#6366f1', '#10b981', '#ec4899', '#f97316'];
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
    return colors[Math.abs(h) % colors.length];
  };

  return (
    <section
      className="frosted-chrome apps-widget"
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'link';
      }}
      onDrop={(e) => {
        void hostBridge.handleAppDropEvent(e);
      }}
    >
      <div className="frosted-card-header">
        <div className="frosted-title">
          <LayoutGrid size={15} />
          <span>Apps</span>
        </div>
        <div className="frosted-actions">
          {isNativeHost && (
            <button
              type="button"
              className="frosted-more-btn"
              onClick={() => hostBridge.pickPinnedApp()}
              title="Pin an application or shortcut (.exe / .lnk)"
            >
              <Plus size={15} />
            </button>
          )}
          <button
            type="button"
            className="frosted-more-btn"
            onClick={() => setEditMode((v) => !v)}
            title="Toggle unpin buttons"
          >
            <MoreHorizontal size={15} />
          </button>
        </div>
      </div>

      <div className="apps-grid">
        {apps.slice(0, 6).map((app) => (
          <div key={app.id} className="app-tile-wrap">
            <button
              type="button"
              className="app-tile-btn"
              onClick={() => onLaunchApp(app.targetPath)}
              title={app.targetPath}
            >
              {app.iconDataUrl ? (
                <img src={app.iconDataUrl} alt="" className="app-native-icon" />
              ) : (
                <span
                  className="app-fallback-icon"
                  style={{ backgroundColor: fallbackTileColor(app.name) }}
                >
                  {app.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="app-label">{app.name}</span>
            </button>
            {editMode && (
              <button
                type="button"
                className="app-unpin-badge"
                onClick={() => onRemoveApp(app.id)}
                title="Unpin app"
              >
                <X size={10} />
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function CalendarWidget() {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const cells = useMemo(() => {
    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay();
    const leading = (firstDayJs + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const arr: Array<{ day: number; inMonth: boolean; isToday: boolean }> = [];
    for (let i = leading - 1; i >= 0; i--) {
      arr.push({ day: prevMonthDays - i, inMonth: false, isToday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday =
        d === today.getDate() &&
        viewMonth === today.getMonth() &&
        viewYear === today.getFullYear();
      arr.push({ day: d, inMonth: true, isToday });
    }
    let nextD = 1;
    while (arr.length < 35) {
      arr.push({ day: nextD++, inMonth: false, isToday: false });
    }
    return arr.slice(0, 42);
  }, [viewYear, viewMonth, today]);

  const stepMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  return (
    <section className="frosted-chrome calendar-widget">
      <div className="frosted-card-header">
        <div className="frosted-title">
          <CalendarIcon size={15} />
          <span>{monthLabel}</span>
        </div>
        <div className="frosted-actions">
          <button
            type="button"
            className="frosted-more-btn"
            onClick={() => stepMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            className="frosted-more-btn"
            onClick={() => stepMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div className="cal-weekdays">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <div className="cal-grid">
        {cells.map((c, idx) => (
          <span
            key={idx}
            className={`cal-day ${c.inMonth ? '' : 'muted'} ${c.isToday ? 'is-today' : ''}`}
          >
            {c.day}
          </span>
        ))}
      </div>
    </section>
  );
}

export function ProjectsWidget({
  projects,
  activeProjectId,
  focusPresenceMode,
  isNativeHost,
  onSelectProject,
  onToggleFocusPresence,
  onManageProjects,
}: {
  projects: MeadowProject[];
  activeProjectId: string;
  focusPresenceMode: boolean;
  isNativeHost: boolean;
  onSelectProject: (id: string) => void;
  onToggleFocusPresence: () => void;
  onManageProjects: (tab: SidebarTab) => void;
}) {
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const visibleProjects = focusPresenceMode
    ? projects.filter((p) => p.id === activeProject?.id)
    : projects;

  const cs = activeProject?.chromeSession;
  const isLiveOpen = typeof cs?.liveWindowId === 'number';
  const savedTabCount = cs?.tabs?.length ?? 0;
  const linkCount = activeProject?.links?.length ?? 0;

  return (
    <section className="frosted-chrome projects-widget">
      <div className="frosted-card-header">
        <div className="frosted-title">
          <Folder size={15} className="accent-folder-ico" />
          <span>{focusPresenceMode ? 'Focused Project' : 'Projects'}</span>
        </div>
        <div className="frosted-actions">
          {focusPresenceMode && projects.length > 1 && (
            <button
              type="button"
              className="chrome-mini-pill subtle"
              onClick={onToggleFocusPresence}
              title="Exit Project Presence to see all projects"
            >
              Show All
            </button>
          )}
          <button
            type="button"
            className="frosted-more-btn"
            onClick={() => onManageProjects('projects')}
            title="Manage projects, temporary desks & portable handoff"
          >
            <MoreHorizontal size={15} />
          </button>
        </div>
      </div>

      <ul className="projects-mini-list">
        {visibleProjects.map((p) => {
          const isActive = p.id === activeProjectId;
          const projLiveChrome = typeof p.chromeSession?.liveWindowId === 'number';
          const hb = resolveProjectHeartbeat(p);
          return (
            <li key={p.id}>
              <button
                type="button"
                className={`project-mini-btn ${isActive ? 'active' : ''}`}
                onClick={() => onSelectProject(p.id)}
              >
                <span className="proj-left">
                  <Folder size={15} style={{ color: p.color }} fill={p.color} />
                  <span className="proj-name">{p.name}</span>
                  {p.dna?.isTemporary && <span className="temp-mini-tag">Temp</span>}
                  {isActive && <span className="proj-active-dot" />}
                  {projLiveChrome && (
                    <span className="proj-chrome-live-dot" title="Chrome window open" />
                  )}
                </span>
                <span className={`mini-hb-dot tone-${hb.tone}`} title={hb.label} />
              </button>
            </li>
          );
        })}
      </ul>

      {isNativeHost && activeProject && (
        <div className="project-chrome-quickbar">
          <button
            type="button"
            className="chrome-quick-status"
            onClick={() => onManageProjects('chrome')}
            title={`Manage Chrome window & tabs for ${activeProject.name}`}
          >
            <Globe size={13} className={isLiveOpen ? 'chrome-ico-live' : ''} />
            <span>
              {isLiveOpen
                ? `Chrome (${savedTabCount} live)`
                : cs?.isAttached && savedTabCount > 0
                ? `Chrome (${savedTabCount} closed)`
                : 'Chrome Window'}
            </span>
          </button>

          <div className="chrome-quick-actions">
            {isLiveOpen ? (
              <>
                <button
                  type="button"
                  className="chrome-mini-pill"
                  onClick={() => hostBridge.chromeOpenOrRestoreWindow(activeProject.id)}
                  title="Bring attached Chrome window to front"
                >
                  Focus
                </button>
                <button
                  type="button"
                  className="chrome-mini-pill subtle"
                  onClick={() => hostBridge.chromeCloseWindow(activeProject.id)}
                  title="Close window (can reopen via Ctrl+Shift+T)"
                >
                  Close
                </button>
              </>
            ) : cs?.isAttached || savedTabCount > 0 || linkCount > 0 ? (
              <button
                type="button"
                className="chrome-mini-pill"
                onClick={() => hostBridge.chromeOpenOrRestoreWindow(activeProject.id)}
                title="Reopen project Chrome window (Ctrl+Shift+T restore)"
              >
                <RotateCcw size={11} />
                {cs?.isAttached ? 'Reopen' : 'Open'}
              </button>
            ) : (
              <button
                type="button"
                className="chrome-mini-pill subtle"
                onClick={() => onManageProjects('chrome')}
              >
                Attach
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
