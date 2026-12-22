import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  FolderClosed,
  FolderKanban,
  Globe,
  Home,
  Inbox,
  Layers,
  PawPrint,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { PAGE_INFO } from './pageInfo';
import type { SidebarTab } from '../types';

interface CozySidebarProps {
  brandTitle: string;
  activeProjectName: string;
  activeProjectColor: string;
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  widgetsHidden: boolean;
  onToggleWidgetsHidden: () => void;
  focusPresenceMode: boolean;
  onToggleFocusPresence: () => void;
  inboxCount: number;
  batchedDigestCount: number;
  isNativeHost: boolean;
  chromeConnected: boolean;
  onPeekDesktop: () => void;
}

export function CozySidebar({
  brandTitle,
  activeProjectName,
  activeProjectColor,
  activeTab,
  onSelectTab,
  widgetsHidden,
  onToggleWidgetsHidden,
  focusPresenceMode,
  onToggleFocusPresence,
  inboxCount,
  batchedDigestCount,
  isNativeHost,
  chromeConnected,
  onPeekDesktop,
}: CozySidebarProps) {
  const projectItems: Array<{
    id: SidebarTab;
    icon: React.ReactNode;
    liveDot?: boolean;
    badgeCount?: number;
  }> = [
    { id: 'home', icon: <Home size={15} /> },
    { id: 'tasks', icon: <CheckCircle2 size={15} /> },
    { id: 'notes', icon: <FileText size={15} /> },
    { id: 'inbox', icon: <Inbox size={15} />, badgeCount: inboxCount },
    { id: 'files', icon: <FolderClosed size={15} /> },
    { id: 'chrome', icon: <Globe size={15} />, liveDot: chromeConnected },
    { id: 'memory', icon: <Clock size={15} /> },
    { id: 'workspace', icon: <Layers size={15} /> },
  ];

  const globalItems: Array<{
    id: SidebarTab;
    icon: React.ReactNode;
    badgeCount?: number;
    badgeTitle?: string;
    extraTitle?: string;
  }> = [
    { id: 'projects', icon: <FolderKanban size={15} /> },
    {
      id: 'search',
      icon: <Search size={15} />,
      extraTitle: ' (Ctrl+K)',
    },
    { id: 'animals', icon: <PawPrint size={15} /> },
    {
      id: 'settings',
      icon: <Settings size={15} />,
      badgeCount: batchedDigestCount,
      badgeTitle: 'Notifications held back during quiet hours',
    },
  ];

  const handleNav = (tab: SidebarTab) => {
    if (widgetsHidden) onToggleWidgetsHidden();
    onSelectTab(tab);
  };

  return (
    <nav
      className="cozy-sidebar frosted-chrome"
      aria-label="Workspace navigation"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Cozy Cottage Brand Header */}
      <div className="sidebar-brand">
        <span className="cottage-badge" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M3 11.5L12 4L21 11.5"
              stroke="#f5b851"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M5.5 10.2V19.5C5.5 20.05 5.95 20.5 6.5 20.5H17.5C18.05 20.5 18.5 20.05 18.5 19.5V10.2"
              fill="#f5deb8"
            />
            <path d="M4.2 11.2L12 4.6L19.8 11.2" fill="#d96b4b" />
            <rect x="10.2" y="14.2" width="3.6" height="6.3" rx="1" fill="#7c5333" />
            <circle cx="15.5" cy="13.5" r="1.3" fill="#ffe184" />
          </svg>
        </span>
        <span className="brand-name">{brandTitle || 'Cozee'}</span>
      </div>

      {/* Current Project Switcher */}
      <button
        type="button"
        className="sidebar-project-switch"
        onClick={() => handleNav('projects')}
        title="Switch project or create a new one"
      >
        <span
          className="sidebar-project-dot"
          style={{ backgroundColor: activeProjectColor }}
          aria-hidden="true"
        />
        <span className="sidebar-project-meta">
          <span className="sidebar-project-caption">Current project</span>
          <span className="sidebar-project-name">{activeProjectName || 'None'}</span>
        </span>
        <span className="sidebar-project-change">Change</span>
      </button>

      {/* Scrollable Navigation Sections */}
      <div className="sidebar-scroll-nav">
        <div className="sidebar-section-label">This project</div>
        <div className="sidebar-nav-group">
          {projectItems.map((item) => {
            const info = PAGE_INFO[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-nav-btn ${activeTab === item.id && !widgetsHidden ? 'is-active' : ''}`}
                title={info.description || 'Your desk overview'}
                onClick={() => handleNav(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{info.label}</span>
                {item.liveDot && (
                  <span className="sidebar-live-dot" title="Chrome extension connected" />
                )}
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span className="sidebar-calm-badge">{item.badgeCount}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="sidebar-divider" />

        <div className="sidebar-section-label">Everything</div>
        <div className="sidebar-nav-group">
          {globalItems.map((item) => {
            const info = PAGE_INFO[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-nav-btn ${activeTab === item.id && !widgetsHidden ? 'is-active' : ''}`}
                title={`${info.description}${item.extraTitle ?? ''}`}
                onClick={() => handleNav(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{info.label}</span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span className="sidebar-calm-badge" title={item.badgeTitle}>
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="sidebar-spacer" />

      {/* Bottom Focus & Meadow Controls */}
      <div className="sidebar-footer">
        <button
          type="button"
          className={`sidebar-subtle-btn ${focusPresenceMode ? 'presence-active' : ''}`}
          onClick={onToggleFocusPresence}
          title="Show only the current project and hold back non-urgent pop-ups"
        >
          <ShieldCheck size={14} />
          <span>{focusPresenceMode ? 'Focus mode: on' : 'Focus mode'}</span>
        </button>

        <button
          type="button"
          className="sidebar-subtle-btn"
          onClick={onToggleWidgetsHidden}
          title={widgetsHidden ? 'Show the cards on your desk' : 'Hide the cards to enjoy the 3D meadow'}
        >
          {widgetsHidden ? <Eye size={14} /> : <EyeOff size={14} />}
          <span>{widgetsHidden ? 'Show cards' : 'Hide cards'}</span>
        </button>

        {isNativeHost && (
          <button
            type="button"
            className="sidebar-subtle-btn"
            onClick={onPeekDesktop}
            title="Temporarily hide CozyDo to see your normal desktop icons (Win+\)"
          >
            <span>Show Windows desktop</span>
          </button>
        )}
      </div>
    </nav>
  );
}
