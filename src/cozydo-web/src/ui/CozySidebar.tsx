import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  FolderClosed,
  FolderKanban,
  Globe,
  Home,
  PawPrint,
  Search,
  Settings,
} from 'lucide-react';
import type { SidebarTab } from '../types';

interface CozySidebarProps {
  brandTitle: string;
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  widgetsHidden: boolean;
  onToggleWidgetsHidden: () => void;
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
  isNativeHost,
  chromeConnected,
  onPeekDesktop,
}: CozySidebarProps) {
  const mainItems: Array<{ id: SidebarTab; label: string; icon: React.ReactNode; liveDot?: boolean }> = [
    { id: 'home', label: 'Home', icon: <Home size={16} /> },
    { id: 'notes', label: 'Notes', icon: <FileText size={16} /> },
    { id: 'tasks', label: 'Tasks', icon: <CheckCircle2 size={16} /> },
    { id: 'files', label: 'Files', icon: <FolderClosed size={16} /> },
    { id: 'chrome', label: 'Chrome', icon: <Globe size={16} />, liveDot: chromeConnected },
    { id: 'projects', label: 'Projects', icon: <FolderKanban size={16} /> },
    { id: 'animals', label: 'Animals', icon: <PawPrint size={16} /> },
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
            <path d="M3 11.5L12 4L21 11.5" stroke="#f5b851" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M5.5 10.2V19.5C5.5 20.05 5.95 20.5 6.5 20.5H17.5C18.05 20.5 18.5 20.05 18.5 19.5V10.2" fill="#f5deb8" />
            <path d="M4.2 11.2L12 4.6L19.8 11.2" fill="#d96b4b" />
            <rect x="10.2" y="14.2" width="3.6" height="6.3" rx="1" fill="#7c5333" />
            <circle cx="15.5" cy="13.5" r="1.3" fill="#ffe184" />
          </svg>
        </span>
        <span className="brand-name">{brandTitle || 'Cozee'}</span>
      </div>

      {/* Primary Section Links */}
      <div className="sidebar-nav-group">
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
            {item.liveDot && <span className="sidebar-live-dot" title="Chrome extension connected" />}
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
          title="Search notes, tasks, files & links (Ctrl+K)"
        >
          <span className="nav-icon">
            <Search size={16} />
          </span>
          <span>Search</span>
        </button>

        <button
          type="button"
          className={`sidebar-nav-btn ${activeTab === 'settings' ? 'is-active' : ''}`}
          onClick={() => onSelectTab('settings')}
        >
          <span className="nav-icon">
            <Settings size={16} />
          </span>
          <span>Settings</span>
        </button>
      </div>

      <div className="sidebar-spacer" />

      {/* Bottom Meadow Controls */}
      <div className="sidebar-footer">
        <button
          type="button"
          className="sidebar-subtle-btn"
          onClick={onToggleWidgetsHidden}
          title={widgetsHidden ? 'Show dashboard cards' : 'Hide cards to admire the 3D meadow'}
        >
          {widgetsHidden ? <Eye size={14} /> : <EyeOff size={14} />}
          <span>{widgetsHidden ? 'Show Cards' : 'Pure Meadow'}</span>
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
