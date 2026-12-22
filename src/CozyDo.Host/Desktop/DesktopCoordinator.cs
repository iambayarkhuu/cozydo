using System.Drawing.Drawing2D;
using System.Text.Json;
using CozyDo.Host.Chrome;
using CozyDo.Host.Data;
using CozyDo.Host.Native;
using Microsoft.Web.WebView2.Core;
using Timer = System.Windows.Forms.Timer;

namespace CozyDo.Host.Desktop;

internal readonly record struct ViewportSlicePayload(
    int FullWidth,
    int FullHeight,
    int OffsetX,
    int OffsetY,
    int Width,
    int Height,
    int PrimaryHeight);

internal sealed class DesktopCoordinator : ApplicationContext
{
    private const int HOTKEY_ID_PEEK = 0xC02D;

    private readonly string? _devServerUrl;
    private readonly bool _smokeTest;
    private readonly bool _launchedAtStartup;
    private readonly string _wwwrootPath;
    private readonly Dictionary<string, DesktopSurfaceForm> _surfaces = new(StringComparer.OrdinalIgnoreCase);

    private readonly NotifyIcon _trayIcon;
    private readonly ToolStripMenuItem _peekMenuItem;
    private readonly ToolStripMenuItem _startWithWindowsMenuItem;
    private readonly SystemEventWindow _messageWindow;
    private readonly SynchronizationContext _uiSyncContext;
    private readonly Timer _occlusionTimer;

    // Keep delegate rooted so GC never collects the native WinEvent callback!
    private readonly Win32Interop.WinEventDelegate _foregroundHookDelegate;
    private IntPtr _foregroundHookHandle;

    private CoreWebView2Environment? _webViewEnv;
    private IntPtr _desktopRootHwnd;
    private bool _isPeekingNativeDesktop;
    private DateTimeOffset _lastPeekNotificationAt = DateTimeOffset.MinValue;
    private string? _lastCameraSyncJson;
    private string? _lastSettingsJson;
    private string _cachedThemeJson = string.Empty;
    private string _cachedPacksJson = string.Empty;

    public WorkspaceStore Store { get; }
    public PackRegistry Packs { get; }
    public ChromeBridgeServer ChromeBridge { get; }
    public bool IsDesktopRaised { get; private set; }

    public DesktopCoordinator(string? devServerUrl, bool smokeTest, bool launchedAtStartup = false)
    {
        if (SynchronizationContext.Current is null)
        {
            SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
        }
        _uiSyncContext = SynchronizationContext.Current!;

        _devServerUrl = devServerUrl;
        _smokeTest = smokeTest;
        _launchedAtStartup = launchedAtStartup;
        _wwwrootPath = ResolveWwwrootPath();
        Store = new WorkspaceStore();
        Packs = new PackRegistry(Store.StorageDirectory);
        ChromeBridge = new ChromeBridgeServer(this);
        _cachedThemeJson = BuildThemeSyncJson();
        _cachedPacksJson = BuildPacksCatalogJson();

        // 1. Register emergency & convenience System Tray icon BEFORE locking any desktop surface
        _peekMenuItem = new ToolStripMenuItem("Peek Native Windows Desktop (Win+\\)", null, (_, _) => TogglePeekNativeDesktop());
        _startWithWindowsMenuItem = new ToolStripMenuItem("Start with Windows", null, (_, _) =>
        {
            bool nextState = !AutoStartupService.IsEnabled();
            SetStartWithWindows(nextState, originSurface: null);
        })
        {
            Checked = AutoStartupService.IsEnabled()
        };

        var contextMenu = new ContextMenuStrip();
        contextMenu.Items.Add(_peekMenuItem);
        contextMenu.Items.Add(new ToolStripMenuItem("Re-anchor Meadow Surfaces", null, (_, _) => RebindShellAndAnchor()));
        contextMenu.Items.Add(new ToolStripMenuItem("Open Chrome Extension Folder", null, (_, _) => WorkspaceStore.OpenWithWindowsDefault(NativeMessagingRegistrar.ResolveExtensionDirectory())));
        contextMenu.Items.Add(new ToolStripMenuItem("Open Animal Packs Folder", null, (_, _) => WorkspaceStore.OpenWithWindowsDefault(Packs.PacksDirectory)));
        contextMenu.Items.Add(new ToolStripMenuItem("Open CozyDo Data Folder", null, (_, _) => WorkspaceStore.OpenWithWindowsDefault(Store.StorageDirectory)));
        contextMenu.Items.Add(new ToolStripSeparator());
        contextMenu.Items.Add(_startWithWindowsMenuItem);
        contextMenu.Items.Add(new ToolStripSeparator());
        contextMenu.Items.Add(new ToolStripMenuItem("Quit CozyDo", null, (_, _) => ExitThread()));

        _trayIcon = new NotifyIcon
        {
            Icon = CreateMeadowTrayIcon(),
            Text = "CozyDo — 3D Meadow (Win+\\ to Peek)",
            ContextMenuStrip = contextMenu,
            Visible = true
        };
        _trayIcon.DoubleClick += (_, _) =>
        {
            if (_isPeekingNativeDesktop) TogglePeekNativeDesktop();
        };

        // 2. Hidden Win32 message sink for TaskbarCreated (Explorer restart), WM_DISPLAYCHANGE, and Peek hotkey (Win+\)
        _messageWindow = new SystemEventWindow(this);
        bool hotkeyRegistered = Win32Interop.RegisterHotKey(
            _messageWindow.Handle,
            HOTKEY_ID_PEEK,
            Win32Interop.MOD_WIN | Win32Interop.MOD_NOREPEAT,
            (uint)Keys.OemPipe);
        if (!hotkeyRegistered)
        {
            // Fallback if another app claimed Win+\
            _ = Win32Interop.RegisterHotKey(
                _messageWindow.Handle,
                HOTKEY_ID_PEEK,
                Win32Interop.MOD_CONTROL | Win32Interop.MOD_ALT | Win32Interop.MOD_SHIFT | Win32Interop.MOD_NOREPEAT,
                (uint)Keys.D);
        }

        // 3. Foreground WinEventHook to detect Win+D ("Show Desktop" raises Progman/WorkerW)
        _foregroundHookDelegate = OnSystemForegroundChanged;
        _foregroundHookHandle = Win32Interop.SetWinEventHook(
            Win32Interop.EVENT_SYSTEM_FOREGROUND,
            Win32Interop.EVENT_SYSTEM_FOREGROUND,
            IntPtr.Zero,
            _foregroundHookDelegate,
            0,
            0,
            Win32Interop.WINEVENT_OUTOFCONTEXT | Win32Interop.WINEVENT_SKIPOWNPROCESS);

        // 4. Per-monitor occlusion polling (pauses R3F Canvas to 0% GPU when covered)
        _occlusionTimer = new Timer { Interval = 1000 };
        _occlusionTimer.Tick += (_, _) => CheckPerMonitorOcclusion();

        // 5. Start local Named Pipe server for CozyDo Chrome Extension Native Messaging bridge
        ChromeBridge.Start();

        _ = InitializeAsync();
    }

    private async Task InitializeAsync()
    {
        try
        {
            if (_launchedAtStartup)
            {
                // Give Explorer/Progman a brief moment to settle right after Windows sign-in
                for (int attempt = 0; attempt < 15; attempt++)
                {
                    var (root, defView) = Win32Interop.FindShellDesktopHost();
                    if (root != IntPtr.Zero && defView != IntPtr.Zero) break;
                    await Task.Delay(500);
                }
            }

            string webViewDataDir = Path.Combine(Store.StorageDirectory, "WebView2");
            _webViewEnv = await CoreWebView2Environment.CreateAsync(userDataFolder: webViewDataDir);

            await ReconcileMonitorsAsync();
            RebindShellAndAnchor();
            _occlusionTimer.Start();

            if (_smokeTest)
            {
                await Task.Delay(1200);
                Console.WriteLine($"SMOKE_OK monitors={_surfaces.Count} desktopRoot=0x{_desktopRootHwnd:X} wwwroot={_wwwrootPath}");
                ExitThread();
            }
        }
        catch (Exception ex)
        {
            if (_smokeTest)
            {
                Console.Error.WriteLine($"SMOKE_FAIL {ex}");
                Environment.ExitCode = 1;
                ExitThread();
                return;
            }

            MessageBox.Show(
                $"CozyDo failed to initialize WebView2:\n{ex.Message}",
                "CozyDo Startup Error",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            ExitThread();
        }
    }

    public async Task ReconcileMonitorsAsync()
    {
        if (_webViewEnv is null) return;

        Screen[] screens = Screen.AllScreens;
        if (screens.Length == 0) return;

        // Compute a virtual projection frustum centered on Windows' Primary display so the
        // primary monitor is always the focal center and secondary monitors extend the exact
        // same continuous 3D meadow outward across bezels.
        Screen primary = screens.FirstOrDefault(s => s.Primary) ?? screens[0];
        int minLeft = screens.Min(s => s.WorkingArea.Left);
        int maxRight = screens.Max(s => s.WorkingArea.Right);
        int minTop = screens.Min(s => s.WorkingArea.Top);
        int maxBottom = screens.Max(s => s.WorkingArea.Bottom);

        int pCenterX = primary.WorkingArea.Left + (primary.WorkingArea.Width / 2);
        int pCenterY = primary.WorkingArea.Top + (primary.WorkingArea.Height / 2);

        int halfW = Math.Max(pCenterX - minLeft, maxRight - pCenterX);
        int halfH = Math.Max(pCenterY - minTop, maxBottom - pCenterY);
        int fullWidth = Math.Max(1, halfW * 2);
        int fullHeight = Math.Max(1, halfH * 2);
        int originX = pCenterX - halfW;
        int originY = pCenterY - halfH;
        int primaryHeight = Math.Max(1, primary.WorkingArea.Height);

        var activeKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        for (int i = 0; i < screens.Length; i++)
        {
            Screen screen = screens[i];
            string key = screen.DeviceName;
            activeKeys.Add(key);

            var slice = new ViewportSlicePayload(
                FullWidth: fullWidth,
                FullHeight: fullHeight,
                OffsetX: screen.WorkingArea.Left - originX,
                OffsetY: screen.WorkingArea.Top - originY,
                Width: Math.Max(1, screen.WorkingArea.Width),
                Height: Math.Max(1, screen.WorkingArea.Height),
                PrimaryHeight: primaryHeight);

            if (_surfaces.TryGetValue(key, out var existing))
            {
                existing.UpdateScreenBounds(screen, i + 1, slice);
            }
            else
            {
                var surface = new DesktopSurfaceForm(this, screen, i + 1, slice);
                _surfaces[key] = surface;
                surface.Show();
                await surface.InitializeWebViewAsync(_webViewEnv, _devServerUrl, _wwwrootPath);
            }
        }

        var removedKeys = _surfaces.Keys.Where(k => !activeKeys.Contains(k)).ToList();
        foreach (string staleKey in removedKeys)
        {
            if (_surfaces.Remove(staleKey, out var staleForm))
            {
                staleForm.Close();
                staleForm.Dispose();
            }
        }

        RebindShellAndAnchor();
    }

    public void RebindShellAndAnchor()
    {
        if (_isPeekingNativeDesktop) return;

        var (desktopRoot, _) = Win32Interop.FindShellDesktopHost();
        _desktopRootHwnd = desktopRoot;

        IntPtr fg = Win32Interop.GetForegroundWindow();
        string fgClass = Win32Interop.GetClassNameString(fg);
        if (fg != IntPtr.Zero && (fg == _desktopRootHwnd || fgClass is "Progman" or "WorkerW"))
        {
            IsDesktopRaised = true;
        }

        ApplyZOrderToAllSurfaces();
    }

    private void OnSystemForegroundChanged(
        IntPtr hWinEventHook,
        uint eventType,
        IntPtr hwnd,
        int idObject,
        int idChild,
        uint dwEventThread,
        uint dwmsEventTime)
    {
        if (hwnd == IntPtr.Zero || _isPeekingNativeDesktop) return;

        IntPtr rootHwnd = Win32Interop.GetAncestor(hwnd, Win32Interop.GA_ROOT);
        if (rootHwnd == IntPtr.Zero) rootHwnd = hwnd;

        // Ignore foreground activation of CozyDo's own surfaces
        if (IsCozyDoSurface(rootHwnd)) return;

        string cls = Win32Interop.GetClassNameString(rootHwnd);

        // Win+D ("Show Desktop") brings Progman or the desktop WorkerW to foreground!
        if (rootHwnd == _desktopRootHwnd || cls is "Progman" or "WorkerW")
        {
            IsDesktopRaised = true;
            ApplyZOrderToAllSurfaces();
            CheckPerMonitorOcclusion();
            return;
        }

        // Ignore taskbar, tray overflow, and Start menu flyouts so shell UI doesn't flicker
        if (Win32Interop.IsShellDesktopOrTrayClass(cls))
        {
            return;
        }

        // A normal application window became foreground -> exit Win+D Raised Desktop state
        if (IsDesktopRaised)
        {
            IsDesktopRaised = false;
            ApplyZOrderToAllSurfaces();
        }
        CheckPerMonitorOcclusion();
    }

    private void ApplyZOrderToAllSurfaces()
    {
        IntPtr insertAfter = IsDesktopRaised
            ? Win32Interop.HWND_TOP
            : FindLowestNormalWindowAboveDesktop();

        foreach (var surface in _surfaces.Values)
        {
            surface.BindDesktopOwnerAndLayer(_desktopRootHwnd, insertAfter, IsDesktopRaised);
        }
    }

    /// <summary>
    /// Walks upward from Progman/WorkerW via GW_HWNDPREV to find the lowest window immediately
    /// above the native desktop (skipping CozyDo's own surfaces), so SetWindowPos places
    /// CozyDo strictly BELOW all normal windows and strictly ABOVE Progman/SHELLDLL_DefView.
    /// </summary>
    private IntPtr FindLowestNormalWindowAboveDesktop()
    {
        if (_desktopRootHwnd == IntPtr.Zero) return Win32Interop.HWND_BOTTOM;

        IntPtr cursor = Win32Interop.GetWindow(_desktopRootHwnd, Win32Interop.GW_HWNDPREV);
        int guard = 0;
        while (cursor != IntPtr.Zero && guard++ < 512)
        {
            if (!IsCozyDoSurface(cursor))
            {
                return cursor;
            }
            cursor = Win32Interop.GetWindow(cursor, Win32Interop.GW_HWNDPREV);
        }

        return Win32Interop.HWND_BOTTOM;
    }

    private bool IsCozyDoSurface(IntPtr hwnd)
    {
        foreach (var surface in _surfaces.Values)
        {
            if (surface.IsHandleCreated && surface.Handle == hwnd)
            {
                return true;
            }
        }
        return false;
    }

    private void CheckPerMonitorOcclusion()
    {
        if (_isPeekingNativeDesktop || _surfaces.Count == 0) return;

        bool globalFullscreenBusy = false;
        if (Win32Interop.SHQueryUserNotificationState(out var quns) == 0)
        {
            globalFullscreenBusy = quns is Win32Interop.QUERY_USER_NOTIFICATION_STATE.QUNS_RUNNING_D3D_FULL_SCREEN
                or Win32Interop.QUERY_USER_NOTIFICATION_STATE.QUNS_NOT_PRESENT;
        }

        if (globalFullscreenBusy)
        {
            foreach (var surface in _surfaces.Values)
            {
                surface.SetOccluded(true);
            }
            return;
        }

        if (IsDesktopRaised)
        {
            foreach (var surface in _surfaces.Values)
            {
                surface.SetOccluded(false);
            }
            return;
        }

        // EnumWindows iterates top-to-bottom in Z-order: any visible, unminimized, uncloaked
        // window encountered BEFORE a monitor's CozyDo surface that covers >= 94% of its bounds
        // occludes that specific monitor.
        foreach (var surface in _surfaces.Values)
        {
            if (!surface.IsHandleCreated) continue;

            Rectangle targetRect = surface.Bounds;
            double requiredArea = targetRect.Width * (double)targetRect.Height * 0.94;
            bool occluded = false;

            Win32Interop.EnumWindows((hWnd, _) =>
            {
                if (hWnd == surface.Handle)
                {
                    // Reached CozyDo in Z-order; nothing underneath can occlude it
                    return false;
                }

                if (IsCozyDoSurface(hWnd)) return true;
                if (!Win32Interop.IsWindowVisible(hWnd) || Win32Interop.IsIconic(hWnd)) return true;
                if (Win32Interop.IsWindowCloaked(hWnd)) return true;

                string cls = Win32Interop.GetClassNameString(hWnd);
                if (Win32Interop.IsShellDesktopOrTrayClass(cls)) return true;

                if (Win32Interop.GetWindowRect(hWnd, out var r))
                {
                    var winRect = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
                    var overlap = Rectangle.Intersect(targetRect, winRect);
                    if (overlap.Width > 0 && overlap.Height > 0)
                    {
                        double overlapArea = overlap.Width * (double)overlap.Height;
                        if (overlapArea >= requiredArea)
                        {
                            occluded = true;
                            return false;
                        }
                    }
                }

                return true;
            }, IntPtr.Zero);

            surface.SetOccluded(occluded);
        }
    }

    public void UpdateAndBroadcastWorkspace(WorkspaceState nextState)
    {
        Store.SaveState(nextState);
        string json = Store.GetSnapshotJson();
        foreach (var surface in _surfaces.Values)
        {
            surface.BroadcastWorkspaceJson(json);
        }
        ChromeBridge.BroadcastWorkspaceToExtension();
    }

    public void RunOnUiThread(Action action)
    {
        if (SynchronizationContext.Current == _uiSyncContext)
        {
            action();
        }
        else
        {
            _uiSyncContext.Post(_ =>
            {
                try
                {
                    action();
                }
                catch
                {
                    // Ignore UI dispatch race during shutdown
                }
            }, null);
        }
    }

    public string GetChromeStatusSyncJson()
    {
        var status = ChromeBridge.GetStatusSnapshot();
        return JsonSerializer.Serialize(new { type = "chrome.status", status }, WorkspaceStore.JsonOptions);
    }

    public void BroadcastChromeStatusFromServer()
    {
        RunOnUiThread(() =>
        {
            string json = GetChromeStatusSyncJson();
            foreach (var surface in _surfaces.Values)
            {
                surface.SendRawJsonMessage(json);
            }
        });
    }

    public void BroadcastWorkspaceAndChromeStatusFromServer()
    {
        RunOnUiThread(() =>
        {
            string wsJson = Store.GetSnapshotJson();
            string chromeJson = GetChromeStatusSyncJson();
            foreach (var surface in _surfaces.Values)
            {
                surface.BroadcastWorkspaceJson(wsJson);
                surface.SendRawJsonMessage(chromeJson);
            }
        });
    }

    public void NotifyPrimaryToast(string message)
    {
        RunOnUiThread(() =>
        {
            var target = _surfaces.Values.FirstOrDefault(s => s.IsPrimaryMonitor)
                         ?? _surfaces.Values.FirstOrDefault();
            target?.SendToast(message);
        });
    }

    public void PrepareForExternalWindowActivation()
    {
        Win32Interop.GrantForegroundActivation();
        RunOnUiThread(() =>
        {
            Win32Interop.GrantForegroundActivation();
            if (IsDesktopRaised)
            {
                IsDesktopRaised = false;
                ApplyZOrderToAllSurfaces();
            }
        });
    }

    public void FocusChromeWindowOnUiThread(string? titleHint)
    {
        RunOnUiThread(() =>
        {
            if (IsDesktopRaised)
            {
                IsDesktopRaised = false;
                ApplyZOrderToAllSurfaces();
            }
            _ = Win32Interop.TryFocusChromeWindow(titleHint);
        });
    }

    public List<SavedWindowPlacement> CaptureOpenDesktopWindows()
    {
        return WindowLayoutService.CaptureOpenWindows(IsCozyDoSurface);
    }

    public async Task LaunchProjectWorkspaceAsync(string projectId, string? recipeId = null)
    {
        var snap = Store.GetSnapshot();
        var project = snap.Projects.FirstOrDefault(p => p.Id == projectId);
        if (project is null) return;

        var recipe = !string.IsNullOrWhiteSpace(recipeId)
            ? project.Recipes.FirstOrDefault(r => r.Id == recipeId)
            : null;

        string summary = await WindowLayoutService.LaunchProjectOrRecipeAsync(
            project,
            recipe,
            this,
            IsCozyDoSurface);

        BroadcastWorkspaceAndChromeStatusFromServer();
        NotifyPrimaryToast(summary);
    }

    public void UpdateProjectDnaRootFolder(string projectId, string folderPath, DesktopSurfaceForm originSurface)
    {
        var snap = Store.GetSnapshot();
        var proj = snap.Projects.FirstOrDefault(p => p.Id == projectId);
        if (proj is null) return;

        proj.Dna.RootFolder = folderPath;
        Store.AppendMemory(projectId, "file", $"Set project root folder: {folderPath}");
        UpdateAndBroadcastWorkspace(snap);
        originSurface.SendToast($"Set root folder for \"{proj.Name}\"");
    }

    public void UpdateProjectDnaApp(string projectId, string appPath, bool isMainApp, DesktopSurfaceForm originSurface)
    {
        if (!File.Exists(appPath)) return;
        var snap = Store.GetSnapshot();
        var proj = snap.Projects.FirstOrDefault(p => p.Id == projectId);
        if (proj is null) return;

        string label = Path.GetFileNameWithoutExtension(appPath);
        if (string.IsNullOrWhiteSpace(label)) label = Path.GetFileName(appPath);

        if (isMainApp)
        {
            proj.Dna.MainAppName = label;
            proj.Dna.MainAppPath = appPath;
        }
        else if (!proj.Dna.SecondaryApps.Any(a => string.Equals(a.TargetPath, appPath, StringComparison.OrdinalIgnoreCase)))
        {
            proj.Dna.SecondaryApps.Add(new PinnedAppItem
            {
                Id = $"sapp-{Guid.NewGuid():N}"[..10],
                Name = label,
                TargetPath = appPath,
                IconDataUrl = ShellIconExtractor.GetIconDataUrl(appPath)
            });
        }

        Store.AppendMemory(projectId, "work", $"Configured {(isMainApp ? "main" : "secondary")} app: {label}");
        UpdateAndBroadcastWorkspace(snap);
        originSurface.SendToast($"Linked {label} to \"{proj.Name}\"");
    }

    public void SendCurrentSharedStateTo(DesktopSurfaceForm target)
    {
        if (!string.IsNullOrEmpty(_lastSettingsJson))
        {
            target.SendRawJsonMessage(_lastSettingsJson);
        }
        if (!string.IsNullOrEmpty(_lastCameraSyncJson))
        {
            target.SendRawJsonMessage(_lastCameraSyncJson);
        }
    }

    public void BroadcastCameraSync(string rawJson, DesktopSurfaceForm origin)
    {
        _lastCameraSyncJson = rawJson;
        foreach (var surface in _surfaces.Values)
        {
            if (!ReferenceEquals(surface, origin))
            {
                surface.SendRawJsonMessage(rawJson);
            }
        }
    }

    public void BroadcastMeadowSettings(string rawJson, DesktopSurfaceForm origin)
    {
        _lastSettingsJson = rawJson;
        foreach (var surface in _surfaces.Values)
        {
            if (!ReferenceEquals(surface, origin))
            {
                surface.SendRawJsonMessage(rawJson);
            }
        }
    }

    public void AddPathsAndBroadcast(
        string projectId,
        IEnumerable<string> paths,
        DesktopSurfaceForm originSurface)
    {
        var (added, projectName) = Store.AddFileReferences(projectId, paths);
        string json = Store.GetSnapshotJson();
        foreach (var surface in _surfaces.Values)
        {
            surface.BroadcastWorkspaceJson(json);
        }

        if (added > 0)
        {
            originSurface.SendToast(
                $"Linked {added} item{(added == 1 ? "" : "s")} to \"{projectName}\" (source files untouched)");
        }
        else
        {
            originSurface.SendToast($"Already linked in \"{projectName}\"");
        }
    }

    public void AddPinnedAppsAndBroadcast(IEnumerable<string> paths, DesktopSurfaceForm originSurface)
    {
        int added = Store.AddPinnedApps(paths);
        string json = Store.GetSnapshotJson();
        foreach (var surface in _surfaces.Values)
        {
            surface.BroadcastWorkspaceJson(json);
        }

        if (added > 0)
        {
            originSurface.SendToast($"Pinned {added} app{(added == 1 ? "" : "s")} to Apps launcher");
        }
    }

    public string GetThemeSyncJson() => _cachedThemeJson;
    public string GetPacksCatalogJson() => _cachedPacksJson;

    public string GetStartupSyncJson()
    {
        bool enabled = AutoStartupService.IsEnabled();
        return JsonSerializer.Serialize(new { type = "startup.sync", enabled }, WorkspaceStore.JsonOptions);
    }

    public void SetStartWithWindows(bool enabled, DesktopSurfaceForm? originSurface = null)
    {
        bool ok = AutoStartupService.SetEnabled(enabled);
        bool actual = AutoStartupService.IsEnabled();
        _startWithWindowsMenuItem.Checked = actual;

        string json = JsonSerializer.Serialize(new { type = "startup.sync", enabled = actual }, WorkspaceStore.JsonOptions);
        foreach (var surface in _surfaces.Values)
        {
            surface.SendRawJsonMessage(json);
        }

        string toastMsg = ok
            ? (actual ? "CozyDo will start automatically with Windows" : "Removed CozyDo from Windows startup")
            : "Could not update Windows startup setting";

        if (originSurface is not null)
        {
            originSurface.SendToast(toastMsg);
        }
        else
        {
            foreach (var surface in _surfaces.Values)
            {
                if (surface.IsPrimaryMonitor)
                {
                    surface.SendToast(toastMsg);
                    break;
                }
            }
        }
    }

    public void RefreshAndBroadcastWindowsTheme()
    {
        string next = BuildThemeSyncJson();
        if (next == _cachedThemeJson) return;
        _cachedThemeJson = next;
        foreach (var surface in _surfaces.Values)
        {
            surface.SendRawJsonMessage(_cachedThemeJson);
        }
    }

    public void RefreshAndBroadcastPacks(DesktopSurfaceForm? originSurface = null)
    {
        _cachedPacksJson = BuildPacksCatalogJson();
        foreach (var surface in _surfaces.Values)
        {
            surface.SendRawJsonMessage(_cachedPacksJson);
        }
        originSurface?.SendToast("Refreshed local 3D Animal Packs catalog");
    }

    private static string BuildThemeSyncJson()
    {
        var theme = WindowsThemeService.ReadCurrentTheme();
        return JsonSerializer.Serialize(new { type = "theme.sync", theme }, WorkspaceStore.JsonOptions);
    }

    private string BuildPacksCatalogJson()
    {
        var packs = Packs.LoadCatalog();
        return JsonSerializer.Serialize(new { type = "packs.catalog", packs }, WorkspaceStore.JsonOptions);
    }

    public void TogglePeekNativeDesktop()
    {
        _isPeekingNativeDesktop = !_isPeekingNativeDesktop;
        _peekMenuItem.Checked = _isPeekingNativeDesktop;

        if (_isPeekingNativeDesktop)
        {
            foreach (var surface in _surfaces.Values)
            {
                surface.SetOccluded(true);
                surface.Hide();
            }
            DateTimeOffset now = DateTimeOffset.UtcNow;
            if ((now - _lastPeekNotificationAt) >= TimeSpan.FromSeconds(30))
            {
                _lastPeekNotificationAt = now;
                _trayIcon.ShowBalloonTip(
                    2200,
                    "Peeking at Native Windows Desktop",
                    "Press Win+\\ or click the CozyDo tray icon to return to your 3D Meadow.",
                    ToolTipIcon.Info);
            }
        }
        else
        {
            foreach (var surface in _surfaces.Values)
            {
                surface.Show();
                surface.SetOccluded(false);
            }
            RebindShellAndAnchor();
        }
    }

    internal void OnExplorerRestarted()
    {
        // Re-assert tray visibility and re-bind to the new Progman / SHELLDLL_DefView HWNDs
        _trayIcon.Visible = false;
        _trayIcon.Visible = true;
        RebindShellAndAnchor();
    }

    protected override void ExitThreadCore()
    {
        ChromeBridge.Dispose();
        _occlusionTimer.Stop();
        _occlusionTimer.Dispose();

        if (_foregroundHookHandle != IntPtr.Zero)
        {
            Win32Interop.UnhookWinEvent(_foregroundHookHandle);
            _foregroundHookHandle = IntPtr.Zero;
        }

        if (_messageWindow.Handle != IntPtr.Zero)
        {
            Win32Interop.UnregisterHotKey(_messageWindow.Handle, HOTKEY_ID_PEEK);
        }
        _messageWindow.DestroyHandle();

        _trayIcon.Visible = false;
        _trayIcon.Dispose();

        foreach (var surface in _surfaces.Values.ToList())
        {
            surface.Close();
            surface.Dispose();
        }
        _surfaces.Clear();

        base.ExitThreadCore();
    }

    private static string ResolveWwwrootPath()
    {
        string baseDir = AppContext.BaseDirectory;
        string candidate1 = Path.Combine(baseDir, "wwwroot");
        if (Directory.Exists(candidate1)) return candidate1;

        // Fallback when running via `dotnet run` from project directory
        string candidate2 = Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..", "wwwroot"));
        if (Directory.Exists(candidate2)) return candidate2;

        return candidate1;
    }

    private static Icon CreateMeadowTrayIcon()
    {
        try
        {
            string icoPath = Path.Combine(AppContext.BaseDirectory, "Assets", "cozydo.ico");
            if (File.Exists(icoPath))
            {
                return new Icon(icoPath, 32, 32);
            }
        }
        catch
        {
            // Fall back to GDI-drawn icon
        }

        using var bmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Color.Transparent);

            using var skyBrush = new SolidBrush(Color.FromArgb(245, 222, 179));
            g.FillEllipse(skyBrush, 1, 1, 30, 30);

            using var sunBrush = new SolidBrush(Color.FromArgb(244, 185, 66));
            g.FillEllipse(sunBrush, 16, 6, 9, 9);

            using var hillBack = new SolidBrush(Color.FromArgb(115, 172, 67));
            g.FillPie(hillBack, -4, 13, 28, 22, 180, 180);

            using var hillFront = new SolidBrush(Color.FromArgb(74, 128, 44));
            g.FillPie(hillFront, 6, 15, 28, 20, 180, 180);

            using var borderPen = new Pen(Color.FromArgb(90, 65, 35), 1.8f);
            g.DrawEllipse(borderPen, 1.5f, 1.5f, 29f, 29f);
        }

        IntPtr hIcon = bmp.GetHicon();
        try
        {
            using var temp = Icon.FromHandle(hIcon);
            return (Icon)temp.Clone();
        }
        finally
        {
            Win32Interop.DestroyIcon(hIcon);
        }
    }

    private sealed class SystemEventWindow : NativeWindow
    {
        private readonly DesktopCoordinator _owner;
        private readonly uint _wmTaskbarCreated;

        public SystemEventWindow(DesktopCoordinator owner)
        {
            _owner = owner;
            _wmTaskbarCreated = Win32Interop.RegisterWindowMessage("TaskbarCreated");
            CreateHandle(new CreateParams { Caption = "CozyDoSystemEventSink" });
        }

        protected override void WndProc(ref Message m)
        {
            if (_wmTaskbarCreated != 0 && m.Msg == _wmTaskbarCreated)
            {
                _owner.OnExplorerRestarted();
                return;
            }

            if (m.Msg is Win32Interop.WM_DISPLAYCHANGE or Win32Interop.WM_SETTINGCHANGE)
            {
                if (m.Msg == Win32Interop.WM_SETTINGCHANGE)
                {
                    _owner.RefreshAndBroadcastWindowsTheme();
                }
                _ = _owner.ReconcileMonitorsAsync();
            }
            else if (m.Msg == Win32Interop.WM_DWMCOLORIZATIONCOLORCHANGED)
            {
                _owner.RefreshAndBroadcastWindowsTheme();
            }
            else if (m.Msg == Win32Interop.WM_HOTKEY && (int)m.WParam == HOTKEY_ID_PEEK)
            {
                _owner.TogglePeekNativeDesktop();
                return;
            }

            base.WndProc(ref m);
        }
    }
}
