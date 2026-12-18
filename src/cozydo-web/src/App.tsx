import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MeadowCanvas } from './meadow/MeadowCanvas';
import { CozySidebar } from './ui/CozySidebar';
import {
  AppsLauncherWidget,
  CalendarWidget,
  GreetingHeader,
  ProjectsWidget,
  QuickNotesCard,
  TodaysTasksCard,
  WeatherWidget,
} from './ui/DashboardWidgets';
import { WorkspaceModals } from './ui/WorkspaceModals';
import {
  DEFAULT_CHROME_STATUS,
  DEFAULT_PACKS,
  DEFAULT_THEME,
  DEFAULT_WORKSPACE,
  hostBridge,
} from './bridge/hostBridge';
import { fetchCozyWeather, type WeatherSnapshot } from './services/weatherService';
import type {
  AnimalPackDescriptor,
  CameraPose,
  ChromeBridgeStatusPayload,
  CozyPreferences,
  MeadowProject,
  MonitorInfoPayload,
  SidebarTab,
  WindowsThemePayload,
  WorkspaceState,
} from './types';

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(DEFAULT_WORKSPACE);
  const [windowsTheme, setWindowsTheme] = useState<WindowsThemePayload>(DEFAULT_THEME);
  const [packsCatalog, setPacksCatalog] = useState<AnimalPackDescriptor[]>(DEFAULT_PACKS);
  const [monitorInfo, setMonitorInfo] = useState<MonitorInfoPayload>({
    monitorId: hostBridge.queryMonitorId,
    label: hostBridge.queryMonitorId,
    isPrimary: true,
    isNativeHost: hostBridge.isWebView2,
  });

  const [activeTab, setActiveTab] = useState<SidebarTab>('home');
  const [widgetsHidden, setWidgetsHidden] = useState(false);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [startWithWindows, setStartWithWindows] = useState(false);
  const [chromeStatus, setChromeStatus] = useState<ChromeBridgeStatusPayload>(DEFAULT_CHROME_STATUS);
  const [isOccluded, setIsOccluded] = useState(false);
  const [remoteCameraPose, setRemoteCameraPose] = useState<CameraPose | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dragDepthRef = useRef(0);

  // Subscribe to C# host IPC messages
  useEffect(() => {
    const unsub = hostBridge.subscribe((msg) => {
      if (msg.type === 'workspace.sync') {
        setWorkspace(msg.state);
      } else if (msg.type === 'monitor.info') {
        setMonitorInfo(msg.info);
      } else if (msg.type === 'monitor.occlusion') {
        setIsOccluded(msg.occluded);
      } else if (msg.type === 'theme.sync') {
        setWindowsTheme(msg.theme);
      } else if (msg.type === 'packs.catalog') {
        setPacksCatalog(msg.packs);
      } else if (msg.type === 'startup.sync') {
        setStartWithWindows(msg.enabled);
      } else if (msg.type === 'chrome.status') {
        setChromeStatus(msg.status);
      } else if (msg.type === 'camera.sync') {
        setRemoteCameraPose(msg.pose);
      } else if (msg.type === 'meadow.settings') {
        setWorkspace((prev) => ({
          ...prev,
          preferences: { ...prev.preferences, ecoMode: msg.ecoMode },
        }));
      } else if (msg.type === 'toast') {
        setToast(msg.message);
      }
    });
    hostBridge.requestInitialState();
    return unsub;
  }, []);

  // Apply live Windows 11 Accent Color CSS variables
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--win-accent', windowsTheme.accentHex);
    root.style.setProperty('--win-accent-light', windowsTheme.accentLightHex);
    root.style.setProperty('--win-accent-dark', windowsTheme.accentDarkHex);
    root.style.setProperty('--win-on-accent', windowsTheme.onAccentHex);
  }, [windowsTheme]);

  // Load & refresh 3-tier weather every 30 minutes on the primary monitor
  const refreshWeather = useCallback(
    async (force = false) => {
      if (!monitorInfo.isPrimary) return;
      const snap = await fetchCozyWeather(
        workspace.preferences.weatherOverride,
        windowsTheme.osTimeZoneIana,
        force
      );
      if (snap) setWeather(snap);
    },
    [
      monitorInfo.isPrimary,
      workspace.preferences.weatherOverride,
      windowsTheme.osTimeZoneIana,
    ]
  );

  useEffect(() => {
    void refreshWeather(false);
    const id = window.setInterval(() => void refreshWeather(false), 30 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [refreshWeather]);

  useEffect(() => {
    if (activeTab === 'chrome') {
      hostBridge.chromeRefreshWindows();
    }
  }, [activeTab]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Global keyboard shortcuts: Ctrl+K for Search, Esc to return to Home dashboard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setWidgetsHidden(false);
        setActiveTab('search');
      } else if (e.key === 'Escape') {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          (document.activeElement as HTMLElement).blur();
        } else if (activeTab !== 'home') {
          setActiveTab('home');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab]);

  const activeProject = useMemo(
    () =>
      workspace.projects.find((p) => p.id === workspace.activeProjectId) ??
      workspace.projects[0],
    [workspace.projects, workspace.activeProjectId]
  );

  const resolvedIsDark =
    workspace.preferences.themeMode === 'system'
      ? windowsTheme.isDark
      : workspace.preferences.themeMode === 'dark';

  const commitWorkspace = useCallback((updater: (prev: WorkspaceState) => WorkspaceState) => {
    setWorkspace((curr) => {
      const next = updater(curr);
      hostBridge.saveWorkspace(next);
      return next;
    });
  }, []);

  const handleUpdateProject = useCallback(
    (projectId: string, updater: (prev: MeadowProject) => MeadowProject) => {
      commitWorkspace((curr) => ({
        ...curr,
        projects: curr.projects.map((p) => (p.id === projectId ? updater(p) : p)),
      }));
    },
    [commitWorkspace]
  );

  const handleSelectProject = useCallback(
    (projectId: string) => {
      commitWorkspace((curr) => ({ ...curr, activeProjectId: projectId }));
    },
    [commitWorkspace]
  );

  const handleEquipAnimal = useCallback(
    (slotId: string, packId: string | null) => {
      commitWorkspace((curr) => {
        const nextEquipped = { ...curr.equippedAnimals };
        if (!packId) {
          delete nextEquipped[slotId];
        } else {
          // Ensure one unique animal isn't duplicated across two perches simultaneously
          for (const [k, v] of Object.entries(nextEquipped)) {
            if (v === packId) delete nextEquipped[k];
          }
          nextEquipped[slotId] = packId;
        }
        return { ...curr, equippedAnimals: nextEquipped };
      });
    },
    [commitWorkspace]
  );

  const handleUpdatePreferences = useCallback(
    (patch: Partial<CozyPreferences>) => {
      commitWorkspace((curr) => {
        const nextPrefs = { ...curr.preferences, ...patch };
        if (patch.ecoMode !== undefined) {
          hostBridge.sendMeadowSettings(patch.ecoMode);
        }
        return { ...curr, preferences: nextPrefs };
      });
    },
    [commitWorkspace]
  );

  return (
    <div
      className={`app-shell ${resolvedIsDark ? 'theme-dark' : 'theme-light'}`}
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
        if (dragDepthRef.current === 0) setIsDraggingOver(false);
      }}
      onDrop={async (e) => {
        dragDepthRef.current = 0;
        setIsDraggingOver(false);
        if (!activeProject) return;
        await hostBridge.handleDropEvent(e, activeProject.id, workspace);
      }}
    >
      {/* Continuous Panoramic Real 3D Watercolor Meadow Across All Monitors */}
      <MeadowCanvas
        projects={workspace.projects}
        equippedAnimals={workspace.equippedAnimals}
        packsCatalog={packsCatalog}
        isOccluded={isOccluded}
        ecoMode={workspace.preferences.ecoMode}
        graphicsQuality={workspace.preferences.graphicsQuality}
        viewport={monitorInfo.viewport}
        remoteCameraPose={remoteCameraPose}
        onPetted={(msg) => setToast(msg)}
      />

      {/* Primary Windows Display: Left Frosted Sidebar + Spatial Cozy Dashboard */}
      {monitorInfo.isPrimary && (
        <>
          <CozySidebar
            brandTitle={workspace.preferences.brandTitle}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            widgetsHidden={widgetsHidden}
            onToggleWidgetsHidden={() => setWidgetsHidden((v) => !v)}
            isNativeHost={monitorInfo.isNativeHost}
            chromeConnected={chromeStatus.connected}
            onPeekDesktop={() => hostBridge.peekNativeDesktop()}
          />

          {!widgetsHidden && activeProject && (
            <main
              className="dashboard-layer"
              onPointerDown={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
            >
              <div className="dashboard-left-zone">
                <GreetingHeader subtitle={workspace.preferences.greetingSubtitle} />

                <div className="stationery-pair">
                  <QuickNotesCard
                    project={activeProject}
                    onUpdateNotes={(notes) =>
                      handleUpdateProject(activeProject.id, (p) => ({ ...p, notes }))
                    }
                    onExpandNotes={() => setActiveTab('notes')}
                  />

                  <TodaysTasksCard
                    project={activeProject}
                    onToggleTask={(taskId) =>
                      handleUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        tasks: p.tasks.map((t) =>
                          t.id === taskId ? { ...t, done: !t.done } : t
                        ),
                      }))
                    }
                    onAddTask={(text) =>
                      handleUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        tasks: [
                          ...p.tasks,
                          { id: `tsk-${Date.now().toString(36)}`, text, done: false },
                        ],
                      }))
                    }
                    onRemoveTask={(taskId) =>
                      handleUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        tasks: p.tasks.filter((t) => t.id !== taskId),
                      }))
                    }
                    onExpandTasks={() => setActiveTab('tasks')}
                  />
                </div>
              </div>

              <div className="dashboard-right-zone">
                <div className="right-upper-stack">
                  <WeatherWidget
                    weather={weather}
                    onOpenWeatherSettings={() => setActiveTab('settings')}
                  />

                  <AppsLauncherWidget
                    apps={workspace.pinnedApps}
                    isNativeHost={monitorInfo.isNativeHost}
                    onLaunchApp={(path) => hostBridge.openTarget(path)}
                    onRemoveApp={(id) =>
                      commitWorkspace((curr) => ({
                        ...curr,
                        pinnedApps: curr.pinnedApps.filter((a) => a.id !== id),
                      }))
                    }
                  />

                  <CalendarWidget />
                </div>

                <ProjectsWidget
                  projects={workspace.projects}
                  activeProjectId={activeProject.id}
                  isNativeHost={monitorInfo.isNativeHost}
                  onSelectProject={handleSelectProject}
                  onManageProjects={setActiveTab}
                />
              </div>
            </main>
          )}

          {activeProject && (
            <WorkspaceModals
              activeTab={activeTab}
              onClose={() => setActiveTab('home')}
              workspace={workspace}
              activeProject={activeProject}
              packsCatalog={packsCatalog}
              windowsTheme={windowsTheme}
              chromeStatus={chromeStatus}
              isNativeHost={monitorInfo.isNativeHost}
              startWithWindows={startWithWindows}
              onToggleStartWithWindows={(enabled) => hostBridge.setStartWithWindows(enabled)}
              onShowToast={(msg) => setToast(msg)}
              onUpdateProject={handleUpdateProject}
              onSelectProject={handleSelectProject}
              onCreateProject={(name, color) => {
                hostBridge.createProject(workspace, name, color);
              }}
              onDeleteProject={(id) => {
                commitWorkspace((curr) => {
                  const remaining = curr.projects.filter((p) => p.id !== id);
                  return {
                    ...curr,
                    projects: remaining,
                    activeProjectId:
                      curr.activeProjectId === id
                        ? remaining[0]?.id ?? ''
                        : curr.activeProjectId,
                  };
                });
              }}
              onEquipAnimal={handleEquipAnimal}
              onUpdatePreferences={handleUpdatePreferences}
              onRefreshWeather={() => void refreshWeather(true)}
            />
          )}
        </>
      )}

      {/* Non-destructive File Explorer Drag-and-Drop Overlay (Active on Every Monitor!) */}
      {isDraggingOver && activeProject && (
        <div className="drop-overlay">
          <div className="drop-overlay-card frosted-chrome">
            <h3>Link into &ldquo;{activeProject.name}&rdquo;</h3>
            <p>
              Drop local files, folders, or URLs here — CozyDo saves a path reference only and
              keeps your source files untouched.
            </p>
          </div>
        </div>
      )}

      {toast && <div className="meadow-toast frosted-chrome">{toast}</div>}
    </div>
  );
}
