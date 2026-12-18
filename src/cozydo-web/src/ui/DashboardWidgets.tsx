import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  Folder,
  Globe,
  LayoutGrid,
  MapPin,
  MoreHorizontal,
  NotebookPen,
  Plus,
  RotateCcw,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { hostBridge } from '../bridge/hostBridge';
import type { WeatherSnapshot } from '../services/weatherService';
import type { MeadowProject, PinnedAppItem, SidebarTab } from '../types';

export function GreetingHeader({ subtitle }: { subtitle: string }) {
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
        {/* Hand-drawn warm sun doodle */}
        <svg className="greeting-sun-svg" width="38" height="38" viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="8" stroke="#ffd573" strokeWidth="2.2" />
          <path
            d="M20 5V8.5M20 31.5V35M5 20H8.5M31.5 20H35M9.4 9.4L12 12M28 28L30.6 30.6M30.6 9.4L28 12M12 28L9.4 30.6"
            stroke="#ffd573"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <p className="greeting-subtitle">{subtitle || 'Have a productive and cozy day ♡'}</p>
    </div>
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
          title={`Open full ${project.name} notes`}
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
            <p className="empty-stationery">Click here to jot down cozy notes for {project.name}...</p>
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

      {/* Hand-painted corner white clover botanical flourish */}
      <svg className="clover-corner-art" width="68" height="68" viewBox="0 0 68 68" fill="none" aria-hidden="true">
        <path d="M48 66C48 52 50 40 53 28" stroke="#5f893d" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M35 66C37 56 39 48 37 39" stroke="#6f9949" strokeWidth="1.9" strokeLinecap="round" />
        <ellipse cx="42" cy="56" rx="7" ry="4" transform="rotate(-28 42 56)" fill="#6f9c47" opacity="0.85" />
        <ellipse cx="56" cy="52" rx="7" ry="4.2" transform="rotate(24 56 52)" fill="#588336" opacity="0.85" />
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
            title="Expand tasks view"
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
    // Monday-first grid matching the mockup (Mon..Sun)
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
          <button type="button" className="frosted-more-btn" onClick={() => stepMonth(-1)} aria-label="Previous month">
            <ChevronLeft size={15} />
          </button>
          <button type="button" className="frosted-more-btn" onClick={() => stepMonth(1)} aria-label="Next month">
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
  isNativeHost,
  onSelectProject,
  onManageProjects,
}: {
  projects: MeadowProject[];
  activeProjectId: string;
  isNativeHost: boolean;
  onSelectProject: (id: string) => void;
  onManageProjects: (tab: SidebarTab) => void;
}) {
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const cs = activeProject?.chromeSession;
  const isLiveOpen = typeof cs?.liveWindowId === 'number';
  const savedTabCount = cs?.tabs?.length ?? 0;
  const linkCount = activeProject?.links?.length ?? 0;

  return (
    <section className="frosted-chrome projects-widget">
      <div className="frosted-card-header">
        <div className="frosted-title">
          <Folder size={15} className="accent-folder-ico" />
          <span>Projects</span>
        </div>
        <button
          type="button"
          className="frosted-more-btn"
          onClick={() => onManageProjects('projects')}
          title="Manage all projects"
        >
          <MoreHorizontal size={15} />
        </button>
      </div>

      <ul className="projects-mini-list">
        {projects.map((p) => {
          const isActive = p.id === activeProjectId;
          const projLiveChrome = typeof p.chromeSession?.liveWindowId === 'number';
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
                  {isActive && <span className="proj-active-dot" />}
                  {projLiveChrome && (
                    <span className="proj-chrome-live-dot" title="Chrome window open" />
                  )}
                </span>
                <ChevronRight size={14} className="proj-arrow" />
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
