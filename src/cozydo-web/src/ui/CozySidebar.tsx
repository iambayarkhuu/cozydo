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
import type { SidebarTab } from '../types';

interface CozySidebarProps {
  brandTitle: string;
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
  const mainItems: Array<{
    id: SidebarTab;
    label: string;
    icon: React.ReactNode;
    liveDot?: boolean;
    badgeCount?: number;
  }> = [
    { id: 'home', label: 'Home', icon: <Home size={15} /> },
    { id: 'workspace', label: 'Workspace', icon: <Layers size={15} /> },
    { id: 'inbox', label: 'Inbox', icon: <Inbox size={15} />, badgeCount: inboxCount },
    { id: 'tasks', label: 'Plan & Tasks', icon: <CheckCircle2 size={15} /> },
    { id: 'notes', label: 'Notes', icon: <FileText size={15} /> },
    { id: 'files', label: 'Files & Cloud', icon: <FolderClosed size={15} /> },
    { id: 'chrome', label: 'Chrome', icon: <Globe size={15} />, liveDot: chromeConnected },
    { id: 'memory', label: 'Memory', icon: <Clock size={15} /> },
    { id: 'projects', label: 'Projects', icon: <FolderKanban size={15} /> },
    { id: 'animals', label: 'Animals', icon: <PawPrint size={15} /> },
  ];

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

      {/* Primary Section Links */}
      <div className="sidebar-nav-group sidebar-scroll-nav">
        {mainItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`sidebar-nav-btn ${activeTab === item.id && !widgetsHidden ? 'is-active' : ''}`}
            onClick={() => {
              if (widgetsHidden) onToggleWidgetsHidden();
              onSelectTab(item.id);
            }}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
            {item.liveDot && (
              <span className="sidebar-live-dot" title="Chrome extension connected" />
            )}
            {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
              <span className="sidebar-calm-badge">{item.badgeCount}</span>
            )}
          </button>
        ))}
      </div>

      <div className="sidebar-divider" />

      {/* Utility Links */}
      <div className="sidebar-nav-group">
        <button
          type="button"
          className={`sidebar-nav-btn ${activeTab === 'search' ? 'is-active' : ''}`}
          onClick={() => onSelectTab('search')}
          title="Universal search across files, web clips, tabs, notes, tasks & decisions (Ctrl+K)"
        >
          <span className="nav-icon">
            <Search size={15} />
          </span>
          <span>Search</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-btn ${activeTab === 'settings' ? 'is-active' : ''}`}
          onClick={() => onSelectTab('settings')}
        >
          <span className="nav-icon">
            <Settings size={15} />
          </span>
          <span>Calm & Desk</span>
          {batchedDigestCount > 0 && (
            <span className="sidebar-calm-badge" title="Batched quiet notifications">
              {batchedDigestCount}
            </span>
          )}
        </button>
      </div>

      <div className="sidebar-spacer" />

      {/* Bottom Calm Attention & Meadow Controls */}
      <div className="sidebar-footer">
        <button
          type="button"
          className={`sidebar-subtle-btn ${focusPresenceMode ? 'presence-active' : ''}`}
          onClick={onToggleFocusPresence}
          title="Project Presence: hide unrelated projects and batch non-urgent notifications"
        >
          <ShieldCheck size={14} />
          <span>{focusPresenceMode ? 'Presence On ✓' : 'Focus Presence'}</span>
        </button>

        <button
          type="button"
          className="sidebar-subtle-btn"
          onClick={onToggleWidgetsHidden}
          title={widgetsHidden ? 'Show desk cards' : 'Hide cards to admire the 3D meadow'}
        >
          {widgetsHidden ? <Eye size={14} /> : <EyeOff size={14} />}
          <span>{widgetsHidden ? 'Show Desk' : 'Pure Meadow'}</span>
        </button>

        {isNativeHost && (
          <button
            type="button"
            className="sidebar-subtle-btn"
            onClick={onPeekDesktop}
            title="Temporarily reveal native Windows desktop icons (Win+\)"
          >
            <span>Peek Desktop (Win+\)</span>
          </button>
        )}
      </div>
    </nav>
  );
}
