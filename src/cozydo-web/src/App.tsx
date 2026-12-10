import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MeadowCanvas } from './meadow/MeadowCanvas';
import { MeadowTopBar } from './ui/MeadowTopBar';
import { ProjectPanel } from './ui/ProjectPanel';
import { DEFAULT_WORKSPACE, hostBridge } from './bridge/hostBridge';
import type {
  CameraPose,
  ClearingLandmark,
  MeadowProject,
  MonitorInfoPayload,
  WorkspaceState,
} from './types';

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(DEFAULT_WORKSPACE);
  const [monitorInfo, setMonitorInfo] = useState<MonitorInfoPayload>({
    monitorId: hostBridge.queryMonitorId,
    label: hostBridge.queryMonitorId,
    isPrimary: true,
    isNativeHost: hostBridge.isWebView2,
  });

  // Per-monitor independent camera / clearing selection ("nothing fixed" across monitors!)
  const selectionStorageKey = `cozydo.selected.${hostBridge.queryMonitorId}`;
  const [selectedProjectId, setSelectedProjectIdState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(selectionStorageKey) || null;
    } catch {
      return null;
    }
  });

  const [isOccluded, setIsOccluded] = useState(false);
  const [ecoMode, setEcoMode] = useState(false);
  const [remoteCameraPose, setRemoteCameraPose] = useState<CameraPose | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dragDepthRef = useRef(0);

  const setSelectedProjectId = useCallback(
    (id: string | null) => {
      setSelectedProjectIdState(id);
      try {
        if (id) sessionStorage.setItem(selectionStorageKey, id);
        else sessionStorage.removeItem(selectionStorageKey);
      } catch {
        // ignore storage errors
      }
    },
    [selectionStorageKey]
  );

  useEffect(() => {
    const unsub = hostBridge.subscribe((msg) => {
      if (msg.type === 'workspace.sync') {
        setWorkspace(msg.state);
      } else if (msg.type === 'monitor.info') {
        setMonitorInfo(msg.info);
      } else if (msg.type === 'monitor.occlusion') {
        setIsOccluded(msg.occluded);
      } else if (msg.type === 'camera.sync') {
        setRemoteCameraPose(msg.pose);
      } else if (msg.type === 'meadow.settings') {
        setEcoMode(msg.ecoMode);
      } else if (msg.type === 'toast') {
        setToast(msg.message);
      }
    });
    hostBridge.requestInitialState();
    return unsub;
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Escape key returns to full Meadow Overview when not typing inside an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          (document.activeElement as HTMLElement).blur();
        } else if (selectedProjectId !== null) {
          setSelectedProjectId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProjectId, setSelectedProjectId]);

  const selectedProject = useMemo(
    () => workspace.projects.find((p) => p.id === selectedProjectId) ?? null,
    [workspace.projects, selectedProjectId]
  );

  const dropTargetProject = selectedProject ?? workspace.projects[0] ?? null;

  const handleUpdateProject = useCallback(
    (projectId: string, updater: (prev: MeadowProject) => MeadowProject) => {
      setWorkspace((curr) => {
        const next: WorkspaceState = {
          ...curr,
          projects: curr.projects.map((p) => (p.id === projectId ? updater(p) : p)),
        };
        hostBridge.saveWorkspace(next);
        return next;
      });
    },
    []
  );

  const handleCreateProject = useCallback(
    (name: string, landmark: ClearingLandmark) => {
      const created = hostBridge.createProject(workspace, name, landmark);
      setSelectedProjectId(created.id);
    },
    [workspace, setSelectedProjectId]
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      const next: WorkspaceState = {
        ...workspace,
        projects: workspace.projects.filter((p) => p.id !== id),
      };
      hostBridge.saveWorkspace(next);
      if (selectedProjectId === id) {
        setSelectedProjectId(null);
      }
    },
    [workspace, selectedProjectId, setSelectedProjectId]
  );

  return (
    <div
      className="app-shell"
      onDragEnter={(e) => {
        e.preventDefault();
        dragDepthRef.current += 1;
        setIsDraggingOver(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'link';
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={async (e) => {
        dragDepthRef.current = 0;
        setIsDraggingOver(false);
        if (!dropTargetProject) return;
        await hostBridge.handleDropEvent(e, dropTargetProject.id, workspace);
        setSelectedProjectId(dropTargetProject.id);
      }}
    >
      <MeadowCanvas
        projects={workspace.projects}
        selectedProjectId={selectedProject?.id ?? null}
        onSelectProject={setSelectedProjectId}
        isOccluded={isOccluded}
        ecoMode={ecoMode}
        viewport={monitorInfo.viewport}
        remoteCameraPose={remoteCameraPose}
      />

      {monitorInfo.isPrimary && (
        <MeadowTopBar
          monitorInfo={monitorInfo}
          projects={workspace.projects}
          selectedProjectId={selectedProject?.id ?? null}
          onSelectProject={setSelectedProjectId}
          onCreateProject={handleCreateProject}
          ecoMode={ecoMode}
          onToggleEcoMode={() =>
            setEcoMode((v) => {
              const next = !v;
              hostBridge.sendMeadowSettings(next);
              return next;
            })
          }
          onPeekDesktop={() => hostBridge.peekNativeDesktop()}
        />
      )}

      {selectedProject && (
        <ProjectPanel
          project={selectedProject}
          isNativeHost={monitorInfo.isNativeHost}
          onUpdateProject={(updater) => handleUpdateProject(selectedProject.id, updater)}
          onDeleteProject={handleDeleteProject}
          onClose={() => setSelectedProjectId(null)}
          onOpenTarget={(target) => hostBridge.openTarget(target)}
          onRevealPath={(path) => hostBridge.revealInExplorer(path)}
          onPickNative={(folder) =>
            hostBridge.pickNativeFileOrFolder(selectedProject.id, folder)
          }
        />
      )}

      {isDraggingOver && dropTargetProject && (
        <div className="drop-overlay">
          <div className="drop-overlay-card">
            <h3>Link into "{dropTargetProject.name}"</h3>
            <p>
              Drop files, folders, or URLs here — CozyDo saves a path reference only and
              leaves your original files right where they are.
            </p>
          </div>
        </div>
      )}

      {toast ? (
        <div className="meadow-toast">{toast}</div>
      ) : (
        monitorInfo.isPrimary &&
        !selectedProject && (
          <div className="meadow-bottom-hint">
            Click any meadow clearing to write notes, manage tasks, or drop files · Drag to
            orbit
          </div>
        )
      )}
    </div>
  );
}
