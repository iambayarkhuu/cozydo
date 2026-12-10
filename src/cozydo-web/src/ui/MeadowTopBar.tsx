import { useState } from 'react';
import {
  Compass,
  EyeOff,
  Leaf,
  Monitor,
  Plus,
  Wind,
} from 'lucide-react';
import type { ClearingLandmark, MeadowProject, MonitorInfoPayload } from '../types';

interface MeadowTopBarProps {
  monitorInfo: MonitorInfoPayload;
  projects: MeadowProject[];
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onCreateProject: (name: string, landmark: ClearingLandmark) => void;
  ecoMode: boolean;
  onToggleEcoMode: () => void;
  onPeekDesktop: () => void;
}

export function MeadowTopBar({
  monitorInfo,
  projects,
  selectedProjectId,
  onSelectProject,
  onCreateProject,
  ecoMode,
  onToggleEcoMode,
  onPeekDesktop,
}: MeadowTopBarProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLandmark, setNewLandmark] = useState<ClearingLandmark>('beehive');

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateProject(newName.trim(), newLandmark);
    setNewName('');
    setCreating(false);
  };

  return (
    <header
      className="meadow-topbar"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="topbar-left">
        <button
          type="button"
          className={`pill-btn overview-btn ${selectedProjectId === null ? 'active' : ''}`}
          onClick={() => onSelectProject(null)}
          title="Zoom out to the full 3D Meadow overview (Esc)"
        >
          <Compass size={15} />
          <span>Meadow Overview</span>
        </button>

        <div className="clearing-pills" role="navigation" aria-label="Project clearings">
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`pill-btn project-pill ${p.id === selectedProjectId ? 'active' : ''}`}
              onClick={() => onSelectProject(p.id)}
            >
              <span className="dot" style={{ backgroundColor: p.color }} />
              <span>{p.name}</span>
            </button>
          ))}

          {!creating ? (
            <button
              type="button"
              className="pill-btn add-clearing-btn"
              onClick={() => setCreating(true)}
              title="Plant a new project clearing in the meadow"
            >
              <Plus size={14} />
              <span>New Clearing</span>
            </button>
          ) : (
            <form className="inline-create-form" onSubmit={submitCreate}>
              <input
                type="text"
                autoFocus
                placeholder="Clearing name..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setCreating(false);
                }}
              />
              <select
                value={newLandmark}
                onChange={(e) => setNewLandmark(e.target.value as ClearingLandmark)}
                aria-label="Clearing landmark style"
              >
                <option value="beehive">Beehive</option>
                <option value="campfire">Campfire</option>
                <option value="windmill">Windmill</option>
                <option value="picnic">Picnic</option>
              </select>
              <button type="submit" className="mini-confirm">
                Plant
              </button>
              <button
                type="button"
                className="mini-cancel"
                onClick={() => setCreating(false)}
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className={`pill-btn subtle-btn ${ecoMode ? 'eco-on' : ''}`}
          onClick={onToggleEcoMode}
          title={
            ecoMode
              ? 'Eco On-Demand rendering active (0% idle GPU). Click to enable live breeze.'
              : 'Live meadow breeze active. Click for Eco On-Demand mode.'
          }
        >
          {ecoMode ? <Leaf size={14} /> : <Wind size={14} />}
          <span>{ecoMode ? 'Eco Stillness' : 'Breeze On'}</span>
        </button>

        {monitorInfo.isNativeHost && (
          <button
            type="button"
            className="pill-btn subtle-btn"
            onClick={onPeekDesktop}
            title="Temporarily peek at your native Windows desktop icons (restore from Tray icon or Win+Alt+D)"
          >
            <EyeOff size={14} />
            <span>Peek Windows Desktop</span>
          </button>
        )}

        <div
          className="monitor-tag"
          title="Every monitor navigates independently while sharing all meadow projects live"
        >
          <Monitor size={13} />
          <span>{monitorInfo.label}</span>
        </div>
      </div>
    </header>
  );
}
