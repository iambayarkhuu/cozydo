import { useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  ExternalLink,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Link2,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { ClearingLandmark, MeadowProject } from '../types';

interface ProjectPanelProps {
  project: MeadowProject;
  isNativeHost: boolean;
  onUpdateProject: (updater: (prev: MeadowProject) => MeadowProject) => void;
  onDeleteProject: (id: string) => void;
  onClose: () => void;
  onOpenTarget: (target: string) => void;
  onRevealPath: (path: string) => void;
  onPickNative: (folder: boolean) => void;
}

const LANDMARK_OPTIONS: Array<{ value: ClearingLandmark; label: string; color: string }> = [
  { value: 'beehive', label: 'Beehive', color: '#f4b942' },
  { value: 'campfire', label: 'Campfire', color: '#e07a5f' },
  { value: 'windmill', label: 'Windmill', color: '#6ba3be' },
  { value: 'picnic', label: 'Picnic', color: '#7fb069' },
];

export function ProjectPanel({
  project,
  isNativeHost,
  onUpdateProject,
  onDeleteProject,
  onClose,
  onOpenTarget,
  onRevealPath,
  onPickNative,
}: ProjectPanelProps) {
  const [newTaskText, setNewTaskText] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [manualPath, setManualPath] = useState('');
  const [showManualPath, setShowManualPath] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    onUpdateProject((p) => ({
      ...p,
      tasks: [
        ...p.tasks,
        { id: `tsk-${Date.now().toString(36)}`, text, done: false },
      ],
    }));
    setNewTaskText('');
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    let url = newLinkUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    let fallbackHost = url;
    try {
      fallbackHost = new URL(url).hostname;
    } catch {
      // keep raw
    }
    const title = newLinkTitle.trim() || fallbackHost;
    onUpdateProject((p) => ({
      ...p,
      links: [
        ...p.links,
        { id: `lnk-${Date.now().toString(36)}`, title, url },
      ],
    }));
    setNewLinkUrl('');
    setNewLinkTitle('');
  };

  const handleAddManualPath = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualPath.trim().replace(/^"(.*)"$/, '$1');
    if (!cleaned) return;
    const parts = cleaned.split(/[\\/]/).filter(Boolean);
    const name = parts[parts.length - 1] || cleaned;
    const isDir = !name.includes('.');
    onUpdateProject((p) => ({
      ...p,
      fileRefs: [
        ...p.fileRefs,
        {
          id: `ref-${Date.now().toString(36)}`,
          name,
          path: cleaned,
          isDirectory: isDir,
          addedAt: new Date().toISOString(),
        },
      ],
    }));
    setManualPath('');
    setShowManualPath(false);
  };

  return (
    <aside
      className="project-panel"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="panel-header">
        <button
          type="button"
          className="icon-btn back-btn"
          onClick={onClose}
          title="Return to Meadow Overview (Esc)"
        >
          <ArrowLeft size={16} />
        </button>

        <div className="panel-title-group">
          <input
            type="text"
            className="project-title-input"
            value={project.name}
            aria-label="Project name"
            onChange={(e) =>
              onUpdateProject((p) => ({ ...p, name: e.target.value }))
            }
          />
          <div className="panel-landmark-row">
            {LANDMARK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`landmark-chip ${project.landmark === opt.value ? 'selected' : ''}`}
                onClick={() =>
                  onUpdateProject((p) => ({
                    ...p,
                    landmark: opt.value,
                    color: opt.color,
                  }))
                }
              >
                <span className="dot" style={{ backgroundColor: opt.color }} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          title="Close clearing card"
        >
          <X size={16} />
        </button>
      </div>

      <div className="panel-scroll">
        {/* Section 1: Field Notes */}
        <section className="panel-section">
          <div className="section-heading">
            <span>Field Notes</span>
            <span className={`focus-pill ${noteFocused ? 'is-focused' : ''}`}>
              {noteFocused ? 'Keyboard Focus Active' : 'Click to type'}
            </span>
          </div>
          <textarea
            className="notes-textarea"
            rows={5}
            placeholder="Jot down ideas, scene notes, or next steps right on your desktop..."
            value={project.notes}
            onFocus={() => setNoteFocused(true)}
            onBlur={() => setNoteFocused(false)}
            onChange={(e) =>
              onUpdateProject((p) => ({ ...p, notes: e.target.value }))
            }
          />
        </section>

        {/* Section 2: Tasks */}
        <section className="panel-section">
          <div className="section-heading">
            <span>Tasks</span>
            <span className="section-count">
              {project.tasks.filter((t) => t.done).length}/{project.tasks.length}
            </span>
          </div>

          <ul className="item-list">
            {project.tasks.map((task) => (
              <li key={task.id} className={`task-row ${task.done ? 'is-done' : ''}`}>
                <button
                  type="button"
                  className="check-btn"
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      tasks: p.tasks.map((t) =>
                        t.id === task.id ? { ...t, done: !t.done } : t
                      ),
                    }))
                  }
                >
                  {task.done ? <CheckSquare size={16} /> : <Square size={16} />}
                  <span className="task-label">{task.text}</span>
                </button>
                <button
                  type="button"
                  className="row-remove-btn"
                  title="Remove task"
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      tasks: p.tasks.filter((t) => t.id !== task.id),
                    }))
                  }
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>

          <form className="quick-add-row" onSubmit={handleAddTask}>
            <input
              type="text"
              placeholder="Add a task and press Enter..."
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
            />
            <button type="submit" aria-label="Add task">
              <Plus size={15} />
            </button>
          </form>
        </section>

        {/* Section 3: Local File & Folder References (Non-Destructive Paths) */}
        <section className="panel-section">
          <div className="section-heading">
            <span>Local Files & Folders</span>
            <div className="heading-actions">
              {isNativeHost && (
                <>
                  <button
                    type="button"
                    className="tiny-action-btn"
                    onClick={() => onPickNative(false)}
                    title="Browse and link a local file without moving it"
                  >
                    <FilePlus size={13} /> File
                  </button>
                  <button
                    type="button"
                    className="tiny-action-btn"
                    onClick={() => onPickNative(true)}
                    title="Browse and link a local folder without moving it"
                  >
                    <FolderPlus size={13} /> Folder
                  </button>
                </>
              )}
              <button
                type="button"
                className="tiny-action-btn"
                onClick={() => setShowManualPath((v) => !v)}
                title="Paste a local Windows path manually"
              >
                + Path
              </button>
            </div>
          </div>

          <div className="drop-hint-card">
            Drag any file or folder from <strong>File Explorer</strong> onto this clearing.
            CozyDo saves a <em>path reference only</em>—your source files never move.
          </div>

          {showManualPath && (
            <form className="quick-add-row" onSubmit={handleAddManualPath}>
              <input
                type="text"
                autoFocus
                placeholder="C:\Projects\HoneyHill\Assets\Meadow.unity"
                value={manualPath}
                onChange={(e) => setManualPath(e.target.value)}
              />
              <button type="submit" aria-label="Save path reference">
                <Plus size={15} />
              </button>
            </form>
          )}

          {project.fileRefs.length > 0 && (
            <ul className="item-list refs-list">
              {project.fileRefs.map((refItem) => (
                <li key={refItem.id} className="ref-row">
                  <button
                    type="button"
                    className="ref-open-btn"
                    onClick={() => onOpenTarget(refItem.path)}
                    title={`Open with Windows default app:\n${refItem.path}`}
                  >
                    {refItem.isDirectory ? (
                      <Folder size={16} className="ref-icon folder-color" />
                    ) : (
                      <FileText size={16} className="ref-icon file-color" />
                    )}
                    <div className="ref-text">
                      <span className="ref-name">{refItem.name}</span>
                      <span className="ref-path">{refItem.path}</span>
                    </div>
                  </button>
                  <div className="ref-actions">
                    {isNativeHost && (
                      <button
                        type="button"
                        className="row-icon-btn"
                        title="Show in File Explorer"
                        onClick={() => onRevealPath(refItem.path)}
                      >
                        <FolderOpen size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="row-remove-btn"
                      title="Unlink reference (keeps file on disk untouched)"
                      onClick={() =>
                        onUpdateProject((p) => ({
                          ...p,
                          fileRefs: p.fileRefs.filter((r) => r.id !== refItem.id),
                        }))
                      }
                    >
                      <X size={13} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Section 4: Saved Web Links */}
        <section className="panel-section">
          <div className="section-heading">
            <span>Web Links</span>
            <span className="section-count">{project.links.length}</span>
          </div>

          {project.links.length > 0 && (
            <ul className="item-list">
              {project.links.map((lnk) => (
                <li key={lnk.id} className="ref-row">
                  <button
                    type="button"
                    className="ref-open-btn"
                    onClick={() => onOpenTarget(lnk.url)}
                    title={lnk.url}
                  >
                    <Link2 size={15} className="ref-icon link-color" />
                    <div className="ref-text">
                      <span className="ref-name">{lnk.title}</span>
                      <span className="ref-path">{lnk.url}</span>
                    </div>
                    <ExternalLink size={13} className="ext-icon" />
                  </button>
                  <button
                    type="button"
                    className="row-remove-btn"
                    title="Remove link"
                    onClick={() =>
                      onUpdateProject((p) => ({
                        ...p,
                        links: p.links.filter((l) => l.id !== lnk.id),
                      }))
                    }
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form className="link-add-grid" onSubmit={handleAddLink}>
            <input
              type="text"
              placeholder="Label (optional)"
              value={newLinkTitle}
              onChange={(e) => setNewLinkTitle(e.target.value)}
            />
            <div className="quick-add-row">
              <input
                type="text"
                placeholder="https://..."
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
              />
              <button type="submit" aria-label="Save web link">
                <Plus size={15} />
              </button>
            </div>
          </form>
        </section>

        {/* Footer Danger Zone */}
        <div className="panel-footer">
          {!confirmDelete ? (
            <button
              type="button"
              className="delete-clearing-btn"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={13} />
              <span>Remove Clearing</span>
            </button>
          ) : (
            <div className="confirm-delete-bar">
              <span>Remove "{project.name}"? (Local disk files stay untouched)</span>
              <button
                type="button"
                className="confirm-yes"
                onClick={() => onDeleteProject(project.id)}
              >
                Remove
              </button>
              <button
                type="button"
                className="confirm-no"
                onClick={() => setConfirmDelete(false)}
              >
                Keep
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
