import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MeadowCanvas } from './meadow/MeadowCanvas';
import { CozySidebar } from './ui/CozySidebar';
import {
  AppsLauncherWidget,
  CalendarWidget,
  DeskQuickPickerPopover,
  GettingStartedCard,
  GreetingHeader,
  ProjectPresenceCard,
  ProjectsWidget,
  QuickInboxDeskCard,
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
import { evaluateCalmNotificationGate } from './services/projectIntelligence';
import { fetchCozyWeather, type WeatherSnapshot } from './services/weatherService';
import type {
  AnimalPackDescriptor,
  CameraPose,
  ChromeBridgeStatusPayload,
  CozyPreferences,
  FilePreviewPayload,
  MeadowProject,
  MonitorInfoPayload,
  ProjectHandoffPreview,
  RecentFolderFileItem,
  SavedWindowPlacement,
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
  const [showDeskPicker, setShowDeskPicker] = useState(false);
  const [showGettingStarted, setShowGettingStarted] = useState(() => {
    try {
      return localStorage.getItem('cozydo.gettingStarted.dismissed') !== '1';
    } catch {
      return true;
    }
  });
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [startWithWindows, setStartWithWindows] = useState(false);
  const [chromeStatus, setChromeStatus] = useState<ChromeBridgeStatusPayload>(DEFAULT_CHROME_STATUS);

  const [capturedWindows, setCapturedWindows] = useState<SavedWindowPlacement[] | null>(null);
  const [activeFilePreview, setActiveFilePreview] = useState<FilePreviewPayload | null>(null);
  const [recentFilesByProject, setRecentFilesByProject] = useState<
    Record<string, RecentFolderFileItem[]>
  >({});
  const [handoffPreview, setHandoffPreview] = useState<ProjectHandoffPreview | null>(null);

  const [isOccluded, setIsOccluded] = useState(false);
  const [remoteCameraPose, setRemoteCameraPose] = useState<CameraPose | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [batchedDigest, setBatchedDigest] = useState<string[]>([]);
  const [scheduledPromptProject, setScheduledPromptProject] = useState<MeadowProject | null>(null);

  const dragDepthRef = useRef(0);
  const startupAppliedRef = useRef(false);
  const triggeredSchedulesRef = useRef<Set<string>>(new Set());
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const showCalmToast = useCallback((message: string, bypassQuietGate = false) => {
    const curr = workspaceRef.current;
    const proj =
      curr.projects.find((p) => p.id === curr.activeProjectId) ?? curr.projects[0];
    const gate = evaluateCalmNotificationGate(curr.preferences, proj);
    if (bypassQuietGate || gate.allowPopups) {
      setToast(message);
    } else {
      setBatchedDigest((prev) => [
        `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — ${message}`,
        ...prev.slice(0, 29),
      ]);
    }
  }, []);

  // Subscribe to C# host IPC messages
  useEffect(() => {
    const unsub = hostBridge.subscribe((msg) => {
      if (msg.type === 'workspace.sync') {
        setWorkspace(msg.state);
        if (!startupAppliedRef.current) {
          startupAppliedRef.current = true;
          if (msg.state.preferences.startupBehavior === 'pure-meadow') {
            setWidgetsHidden(true);
          } else if (msg.state.preferences.startupBehavior === 'restore-last') {
            const lastProj =
              msg.state.projects.find((p) => p.id === msg.state.activeProjectId) ??
              msg.state.projects[0];
            if (lastProj) setScheduledPromptProject(lastProj);
          }
        }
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
      } else if (msg.type === 'window.captured') {
        setCapturedWindows(msg.windows);
      } else if (msg.type === 'file.preview') {
        setActiveFilePreview(msg.preview);
      } else if (msg.type === 'folder.recentFiles') {
        setRecentFilesByProject((prev) => ({ ...prev, [msg.projectId]: msg.files }));
      } else if (msg.type === 'handoff.preview') {
        setHandoffPreview(msg.preview);
        setActiveTab('projects');
      } else if (msg.type === 'camera.sync') {
        setRemoteCameraPose(msg.pose);
      } else if (msg.type === 'meadow.settings') {
        setWorkspace((prev) => ({
          ...prev,
          preferences: { ...prev.preferences, ecoMode: msg.ecoMode },
        }));
      } else if (msg.type === 'toast') {
        showCalmToast(msg.message);
      }
    });
    hostBridge.requestInitialState();
    return unsub;
  }, [showCalmToast]);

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

  const activeProject = useMemo(
    () =>
      workspace.projects.find((p) => p.id === workspace.activeProjectId) ??
      workspace.projects[0],
    [workspace.projects, workspace.activeProjectId]
  );

  // Refresh Chrome windows or recent root-folder files on demand
  useEffect(() => {
    if (activeTab === 'chrome') {
      hostBridge.chromeRefreshWindows();
    } else if (
      (activeTab === 'files' || activeTab === 'memory' || activeTab === 'search') &&
      activeProject
    ) {
      hostBridge.scanRecentFolderFiles(activeProject.id);
    }
  }, [activeTab, activeProject]);

  // Gentle Scheduled Project Workspace Prompt (never auto-hijacks focus while typing!)
  useEffect(() => {
    if (!monitorInfo.isPrimary) return;
    const id = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const dayKey = `${now.toDateString()}-${hhmm}`;

      for (const proj of workspaceRef.current.projects) {
        if (proj.dna.scheduledOpenTime === hhmm) {
          const triggerKey = `${proj.id}:${dayKey}`;
          if (!triggeredSchedulesRef.current.has(triggerKey)) {
            triggeredSchedulesRef.current.add(triggerKey);
            setScheduledPromptProject(proj);
          }
        }
      }
    }, 25000);
    return () => window.clearInterval(id);
  }, [monitorInfo.isPrimary]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Global keyboard shortcuts: Ctrl+K (Universal Search), Ctrl+Shift+I (Quick Inbox), Esc (Home)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setWidgetsHidden(false);
        setActiveTab('search');
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setWidgetsHidden(false);
        setActiveTab('inbox');
      } else if (e.key === 'Escape') {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          (document.activeElement as HTMLElement).blur();
        } else if (showDeskPicker) {
          setShowDeskPicker(false);
        } else if (activeTab !== 'home') {
          setActiveTab('home');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, showDeskPicker]);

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
        projects: curr.projects.map((p) =>
          p.id === projectId
            ? { ...updater(p), lastWorkedAt: new Date().toISOString() }
            : p
        ),
      }));
    },
    [commitWorkspace]
  );

  const handleSelectProject = useCallback(
    (projectId: string) => {
      setActiveFilePreview(null);
      setCapturedWindows(null);
      commitWorkspace((curr) => ({ ...curr, activeProjectId: projectId }));
      hostBridge.scanRecentFolderFiles(projectId);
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

  const handleDismissGettingStarted = useCallback(() => {
    setShowGettingStarted(false);
    try {
      localStorage.setItem('cozydo.gettingStarted.dismissed', '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleShowGettingStarted = useCallback(() => {
    setShowGettingStarted(true);
    try {
      localStorage.removeItem('cozydo.gettingStarted.dismissed');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const visibleWidgets = workspace.preferences.visibleWidgets;
  const density = workspace.preferences.visualDensity;
  const showWidget = (id: string) => {
    if (density === 'minimal') {
      return id === 'focus-bar' || id === 'projects' || id === 'weather';
    }
    return visibleWidgets.includes(id);
  };

  const activeRecentFiles = activeProject
    ? recentFilesByProject[activeProject.id] || []
    : [];

  return (
    <div
      className={`app-shell ${resolvedIsDark ? 'theme-dark' : 'theme-light'} density-${density} mood-${
        activeProject?.dna?.ambientMood || 'sunrise'
      }`}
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
        onPetted={(msg) => showCalmToast(msg, true)}
      />

      {/* Primary Windows Display: Left Frosted Sidebar + Calm Personal Working Desk */}
      {monitorInfo.isPrimary && (
        <>
          <CozySidebar
            brandTitle={workspace.preferences.brandTitle}
            activeProjectName={activeProject?.name ?? ''}
            activeProjectColor={activeProject?.color ?? '#999'}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            widgetsHidden={widgetsHidden}
            onToggleWidgetsHidden={() => setWidgetsHidden((v) => !v)}
            focusPresenceMode={workspace.preferences.focusPresenceMode}
            onToggleFocusPresence={() =>
              handleUpdatePreferences({
                focusPresenceMode: !workspace.preferences.focusPresenceMode,
              })
            }
            inboxCount={activeProject?.inbox?.length ?? 0}
            batchedDigestCount={batchedDigest.length}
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
                <GreetingHeader
                  subtitle={workspace.preferences.greetingSubtitle}
                  onOpenDeskPicker={() => setShowDeskPicker((v) => !v)}
                />

                {showGettingStarted && (
                  <GettingStartedCard
                    projectName={activeProject.name}
                    onOpenProjects={() => setActiveTab('projects')}
                    onDismiss={handleDismissGettingStarted}
                  />
                )}

                {showDeskPicker && (
                  <DeskQuickPickerPopover
                    visibleWidgets={visibleWidgets}
                    visualDensity={density}
                    onToggleWidget={(wId) => {
                      const next = visibleWidgets.includes(wId)
                        ? visibleWidgets.filter((x) => x !== wId)
                        : [...visibleWidgets, wId];
                      handleUpdatePreferences({ visibleWidgets: next });
                    }}
                    onChangeDensity={(d) => handleUpdatePreferences({ visualDensity: d })}
                    onShowGettingStarted={() => {
                      handleShowGettingStarted();
                      setShowDeskPicker(false);
                    }}
                    onClose={() => setShowDeskPicker(false)}
                  />
                )}

                {/* Gentle Scheduled / Startup Workspace Restore Prompt */}
                {scheduledPromptProject && (
                  <div className="frosted-chrome gentle-schedule-prompt">
                    <span>
                      Time to work on <strong>{scheduledPromptProject.name}</strong>? Open its apps
                      and files now.
                    </span>
                    <div className="row-btns">
                      <button
                        type="button"
                        className="chrome-mini-pill"
                        onClick={() => {
                          handleSelectProject(scheduledPromptProject.id);
                          hostBridge.launchProjectWorkspace(
                            scheduledPromptProject.id,
                            scheduledPromptProject.dna.defaultRecipeId
                          );
                          setScheduledPromptProject(null);
                        }}
                      >
                        Open project apps
                      </button>
                      <button
                        type="button"
                        className="chrome-mini-pill subtle"
                        onClick={() => setScheduledPromptProject(null)}
                      >
                        Not now
                      </button>
                    </div>
                  </div>
                )}

                {showWidget('focus-bar') && (
                  <ProjectPresenceCard
                    project={activeProject}
                    onLaunchWorkspace={(recipeId) =>
                      hostBridge.launchProjectWorkspace(activeProject.id, recipeId)
                    }
                    onCompleteNextAction={(taskId) =>
                      handleUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        tasks: p.tasks.map((t) =>
                          t.id === taskId
                            ? {
                                ...t,
                                done: true,
                                status: 'done',
                                isNextAction: false,
                                completedAt: new Date().toISOString(),
                              }
                            : t
                        ),
                      }))
                    }
                    onSetNextActionText={(text) =>
                      handleUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        tasks: [
                          {
                            id: `tsk-${Date.now().toString(36)}`,
                            text,
                            done: false,
                            status: 'doing',
                            priority: 'focus',
                            isNextAction: true,
                          },
                          ...p.tasks.map((x) => ({ ...x, isNextAction: false })),
                        ],
                      }))
                    }
                    onOpenTab={setActiveTab}
                  />
                )}

                {(showWidget('notes') || showWidget('tasks')) && (
                  <div className="stationery-pair">
                    {showWidget('notes') && (
                      <QuickNotesCard
                        project={activeProject}
                        onUpdateNotes={(notes) =>
                          handleUpdateProject(activeProject.id, (p) => ({ ...p, notes }))
                        }
                        onExpandNotes={() => setActiveTab('notes')}
                      />
                    )}

                    {showWidget('tasks') && (
                      <TodaysTasksCard
                        project={activeProject}
                        onToggleTask={(taskId) =>
                          handleUpdateProject(activeProject.id, (p) => ({
                            ...p,
                            tasks: p.tasks.map((t) =>
                              t.id === taskId
                                ? {
                                    ...t,
                                    done: !t.done,
                                    status: !t.done ? 'done' : 'todo',
                                    isNextAction: !t.done ? false : t.isNextAction,
                                  }
                                : t
                            ),
                          }))
                        }
                        onAddTask={(text) =>
                          handleUpdateProject(activeProject.id, (p) => ({
                            ...p,
                            tasks: [
                              ...p.tasks,
                              {
                                id: `tsk-${Date.now().toString(36)}`,
                                text,
                                done: false,
                                status: 'todo',
                                priority: 'normal',
                              },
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
                    )}
                  </div>
                )}

                {(showWidget('inbox') || density === 'studio') && density !== 'minimal' && (
                  <QuickInboxDeskCard
                    project={activeProject}
                    onQuickCapture={(text) => {
                      const isUrl = /^https?:\/\//i.test(text);
                      handleUpdateProject(activeProject.id, (p) => ({
                        ...p,
                        inbox: [
                          {
                            id: `inb-${Date.now().toString(36)}`,
                            kind: isUrl ? 'link' : 'note',
                            title: isUrl ? new URL(text).hostname : text.slice(0, 56),
                            content: text,
                            url: isUrl ? text : null,
                            createdAt: new Date().toISOString(),
                          },
                          ...p.inbox,
                        ],
                      }));
                      showCalmToast(`Saved to "${activeProject.name}" Inbox`, true);
                    }}
                    onOpenInbox={() => setActiveTab('inbox')}
                  />
                )}
              </div>

              <div className="dashboard-right-zone">
                <div className="right-upper-stack">
                  {showWidget('weather') && (
                    <WeatherWidget
                      weather={weather}
                      onOpenWeatherSettings={() => setActiveTab('settings')}
                    />
                  )}

                  {showWidget('apps') && (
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
                  )}

                  {showWidget('calendar') && <CalendarWidget />}
                </div>

                {showWidget('projects') && (
                  <ProjectsWidget
                    projects={workspace.projects}
                    activeProjectId={activeProject.id}
                    focusPresenceMode={workspace.preferences.focusPresenceMode}
                    isNativeHost={monitorInfo.isNativeHost}
                    onSelectProject={handleSelectProject}
                    onToggleFocusPresence={() =>
                      handleUpdatePreferences({
                        focusPresenceMode: !workspace.preferences.focusPresenceMode,
                      })
                    }
                    onManageProjects={setActiveTab}
                  />
                )}
              </div>
            </main>
          )}

          {activeProject && (
            <WorkspaceModals
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              onClose={() => setActiveTab('home')}
              workspace={workspace}
              activeProject={activeProject}
              packsCatalog={packsCatalog}
              windowsTheme={windowsTheme}
              chromeStatus={chromeStatus}
              capturedWindows={capturedWindows}
              onClearCapturedWindows={() => setCapturedWindows(null)}
              activeFilePreview={activeFilePreview}
              onClearFilePreview={() => setActiveFilePreview(null)}
              recentFiles={activeRecentFiles}
              handoffPreview={handoffPreview}
              onClearHandoffPreview={() => setHandoffPreview(null)}
              batchedDigest={batchedDigest}
              onClearBatchedDigest={() => setBatchedDigest([])}
              isNativeHost={monitorInfo.isNativeHost}
              startWithWindows={startWithWindows}
              onToggleStartWithWindows={(enabled) => hostBridge.setStartWithWindows(enabled)}
              onShowToast={(msg) => showCalmToast(msg, true)}
              onUpdateProject={handleUpdateProject}
              onSelectProject={handleSelectProject}
              onCreateProject={(name, color, isTemp) => {
                hostBridge.createProject(workspace, name, color, 'beehive', isTemp);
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
            <h3>Drop to add to &ldquo;{activeProject.name}&rdquo;</h3>
            <p>CozyDo only saves a shortcut. Your files stay exactly where they are.</p>
          </div>
        </div>
      )}

      {toast && <div className="meadow-toast frosted-chrome">{toast}</div>}
    </div>
  );
}
