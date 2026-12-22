using System.Runtime.InteropServices;
using System.Text.Json;
using CozyDo.Host.Chrome;
using CozyDo.Host.Data;
using CozyDo.Host.Native;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CozyDo.Host.Desktop;

internal sealed class DesktopSurfaceForm : Form
{
    private readonly DesktopCoordinator _coordinator;
    private readonly WebView2 _webView;
    private bool _allowExplicitZOrder;
    private bool _isWebReady;
    private bool _isOccluded;

    public string MonitorId { get; }
    public string MonitorLabel { get; private set; }
    public bool IsPrimaryMonitor { get; private set; }
    private ViewportSlicePayload _viewportSlice;

    public DesktopSurfaceForm(
        DesktopCoordinator coordinator,
        Screen screen,
        int displayNumber,
        ViewportSlicePayload viewportSlice)
    {
        _coordinator = coordinator;
        _viewportSlice = viewportSlice;
        MonitorId = SanitizeMonitorId(screen.DeviceName);
        IsPrimaryMonitor = screen.Primary;
        MonitorLabel = screen.Primary
            ? $"Monitor {displayNumber} (Primary)"
            : $"Monitor {displayNumber}";

        Text = $"CozyDo Meadow ({MonitorLabel})";
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        ShowInTaskbar = false;
        TopMost = false;
        DoubleBuffered = true;
        BackColor = Color.FromArgb(233, 215, 185);
        Bounds = screen.WorkingArea;

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(233, 215, 185),
            AllowExternalDrop = true
        };
        Controls.Add(_webView);
    }

    protected override CreateParams CreateParams
    {
        get
        {
            CreateParams cp = base.CreateParams;
            // Remove minimize box so Win+M ignores CozyDo, and hide from Alt+Tab & Taskbar
            cp.Style &= ~0x00020000; // ~WS_MINIMIZEBOX
            cp.ExStyle |= Win32Interop.WS_EX_TOOLWINDOW;
            cp.ExStyle &= ~Win32Interop.WS_EX_APPWINDOW;
            return cp;
        }
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Win32Interop.ApplyDesktopPeekExclusion(Handle);
    }

    public async Task InitializeWebViewAsync(CoreWebView2Environment env, string? devServerUrl, string wwwrootPath)
    {
        await _webView.EnsureCoreWebView2Async(env);

        var settings = _webView.CoreWebView2.Settings;
        settings.IsStatusBarEnabled = false;
        settings.AreDefaultContextMenusEnabled = true;
        settings.IsZoomControlEnabled = false;
        settings.IsWebMessageEnabled = true;

        _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;

        // Always map %LocalAppData%\CozyDo\Packs to https://packs.cozydo.local for custom .glb animal packs
        _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
            "packs.cozydo.local",
            _coordinator.Packs.PacksDirectory,
            CoreWebView2HostResourceAccessKind.Allow);

        string query = $"?monitorId={Uri.EscapeDataString(MonitorId)}";
        if (!string.IsNullOrWhiteSpace(devServerUrl))
        {
            _webView.CoreWebView2.Navigate($"{devServerUrl.TrimEnd('/')}/{query}");
        }
        else
        {
            try
            {
                await _webView.CoreWebView2.Profile.ClearBrowsingDataAsync(
                    CoreWebView2BrowsingDataKinds.DiskCache);
            }
            catch
            {
                // Ignore if disk cache is busy across sibling monitor WebViews
            }

            string indexPath = Path.Combine(wwwrootPath, "index.html");
            long buildStamp = File.Exists(indexPath)
                ? File.GetLastWriteTimeUtc(indexPath).Ticks
                : DateTime.UtcNow.Ticks;

            _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "cozydo.local",
                wwwrootPath,
                CoreWebView2HostResourceAccessKind.Allow);
            _webView.CoreWebView2.Navigate($"https://cozydo.local/index.html{query}&v={buildStamp}");
        }
    }

    public void UpdateScreenBounds(Screen screen, int displayNumber, ViewportSlicePayload viewportSlice)
    {
        IsPrimaryMonitor = screen.Primary;
        _viewportSlice = viewportSlice;
        MonitorLabel = screen.Primary
            ? $"Monitor {displayNumber} (Primary)"
            : $"Monitor {displayNumber}";

        if (Bounds != screen.WorkingArea)
        {
            Bounds = screen.WorkingArea;
        }

        if (_isWebReady)
        {
            SendMonitorInfo();
        }
    }

    public void BindDesktopOwnerAndLayer(IntPtr desktopRoot, IntPtr insertAfterHwnd, bool raisedByWinD)
    {
        if (!IsHandleCreated || IsDisposed) return;

        Win32Interop.ApplyDesktopPeekExclusion(Handle);

        if (desktopRoot != IntPtr.Zero)
        {
            Win32Interop.SetWindowLongPtr(Handle, Win32Interop.GWLP_HWNDPARENT, desktopRoot);
        }

        _allowExplicitZOrder = true;
        try
        {
            IntPtr targetOrder = raisedByWinD
                ? Win32Interop.HWND_TOP
                : (insertAfterHwnd != IntPtr.Zero ? insertAfterHwnd : Win32Interop.HWND_BOTTOM);

            Win32Interop.SetWindowPos(
                Handle,
                targetOrder,
                0, 0, 0, 0,
                Win32Interop.SWP_NOMOVE | Win32Interop.SWP_NOSIZE | Win32Interop.SWP_NOACTIVATE);
        }
        finally
        {
            _allowExplicitZOrder = false;
        }
    }

    public void SetOccluded(bool occluded)
    {
        if (_isOccluded == occluded) return;
        _isOccluded = occluded;
        PostJsonMessage(new { type = "monitor.occlusion", occluded });
    }

    public void BroadcastWorkspaceJson(string workspaceJson)
    {
        if (!_isWebReady || _webView.CoreWebView2 is null) return;
        _webView.CoreWebView2.PostWebMessageAsJson(
            $"{{\"type\":\"workspace.sync\",\"state\":{workspaceJson}}}");
    }

    public void SendRawJsonMessage(string rawJson)
    {
        if (!_isWebReady || _webView.CoreWebView2 is null) return;
        _webView.CoreWebView2.PostWebMessageAsJson(rawJson);
    }

    public void SendToast(string message)
    {
        PostJsonMessage(new { type = "toast", message });
    }

    private void SendMonitorInfo()
    {
        PostJsonMessage(new
        {
            type = "monitor.info",
            info = new
            {
                monitorId = MonitorId,
                label = MonitorLabel,
                isPrimary = IsPrimaryMonitor,
                isNativeHost = true,
                viewport = new
                {
                    fullWidth = _viewportSlice.FullWidth,
                    fullHeight = _viewportSlice.FullHeight,
                    offsetX = _viewportSlice.OffsetX,
                    offsetY = _viewportSlice.OffsetY,
                    width = _viewportSlice.Width,
                    height = _viewportSlice.Height,
                    primaryHeight = _viewportSlice.PrimaryHeight
                }
            }
        });
    }

    private void PostJsonMessage(object payload)
    {
        if (!_isWebReady || _webView.CoreWebView2 is null) return;
        string json = JsonSerializer.Serialize(payload, WorkspaceStore.JsonOptions);
        _webView.CoreWebView2.PostWebMessageAsJson(json);
    }

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeProp)) return;
            string? msgType = typeProp.GetString();

            switch (msgType)
            {
                case "client.ready":
                    _isWebReady = true;
                    SendMonitorInfo();
                    SendRawJsonMessage(_coordinator.GetThemeSyncJson());
                    SendRawJsonMessage(_coordinator.GetPacksCatalogJson());
                    SendRawJsonMessage(_coordinator.GetStartupSyncJson());
                    SendRawJsonMessage(_coordinator.GetChromeStatusSyncJson());
                    BroadcastWorkspaceJson(_coordinator.Store.GetSnapshotJson());
                    _coordinator.SendCurrentSharedStateTo(this);
                    PostJsonMessage(new { type = "monitor.occlusion", occluded = _isOccluded });
                    break;

                case "startup.set":
                    if (root.TryGetProperty("enabled", out var enabledEl) &&
                        enabledEl.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    {
                        _coordinator.SetStartWithWindows(enabledEl.GetBoolean(), this);
                    }
                    break;

                case "app.pick":
                {
                    using var dlg = new OpenFileDialog
                    {
                        Title = "Pin Application or Shortcut to Cozee Apps Widget",
                        Filter = "Applications & Shortcuts (*.exe;*.lnk;*.url)|*.exe;*.lnk;*.url|All Files (*.*)|*.*",
                        Multiselect = true,
                        DereferenceLinks = false
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK && dlg.FileNames.Length > 0)
                    {
                        _coordinator.AddPinnedAppsAndBroadcast(dlg.FileNames, this);
                    }
                    break;
                }

                case "app.drop":
                {
                    var appPaths = ExtractDroppedPaths(e.AdditionalObjects);
                    if (appPaths.Count > 0)
                    {
                        _coordinator.AddPinnedAppsAndBroadcast(appPaths, this);
                    }
                    break;
                }

                case "packs.refresh":
                    _coordinator.RefreshAndBroadcastPacks(this);
                    break;

                case "packs.openFolder":
                    WorkspaceStore.OpenWithWindowsDefault(_coordinator.Packs.PacksDirectory);
                    break;

                case "camera.sync":
                    _coordinator.BroadcastCameraSync(e.WebMessageAsJson, this);
                    break;

                case "meadow.settings":
                    _coordinator.BroadcastMeadowSettings(e.WebMessageAsJson, this);
                    break;

                case "workspace.save":
                    if (root.TryGetProperty("state", out var stateEl))
                    {
                        var nextState = stateEl.Deserialize<WorkspaceState>(WorkspaceStore.JsonOptions);
                        if (nextState is not null)
                        {
                            _coordinator.UpdateAndBroadcastWorkspace(nextState);
                        }
                    }
                    break;

                case "ref.dropHandles":
                case "ref.dropFiles":
                {
                    string projectId = root.TryGetProperty("projectId", out var pidEl)
                        ? pidEl.GetString() ?? string.Empty
                        : string.Empty;

                    var droppedPaths = ExtractDroppedPaths(e.AdditionalObjects);

                    if (droppedPaths.Count > 0)
                    {
                        _coordinator.AddPathsAndBroadcast(projectId, droppedPaths, this);
                    }
                    break;
                }

                case "ref.pickFile":
                {
                    string projectId = root.TryGetProperty("projectId", out var pidEl)
                        ? pidEl.GetString() ?? string.Empty
                        : string.Empty;
                    using var dlg = new OpenFileDialog
                    {
                        Title = "Link Local Files into CozyDo Clearing (Files stay in place)",
                        Multiselect = true,
                        CheckFileExists = true
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK && dlg.FileNames.Length > 0)
                    {
                        _coordinator.AddPathsAndBroadcast(projectId, dlg.FileNames, this);
                    }
                    break;
                }

                case "ref.pickFolder":
                {
                    string projectId = root.TryGetProperty("projectId", out var pidEl)
                        ? pidEl.GetString() ?? string.Empty
                        : string.Empty;
                    using var dlg = new FolderBrowserDialog
                    {
                        Description = "Link Local Folder into CozyDo Clearing (Folder stays in place)",
                        UseDescriptionForTitle = true
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK && !string.IsNullOrWhiteSpace(dlg.SelectedPath))
                    {
                        _coordinator.AddPathsAndBroadcast(projectId, [dlg.SelectedPath], this);
                    }
                    break;
                }

                case "shell.open":
                    if (root.TryGetProperty("target", out var targetEl))
                    {
                        WorkspaceStore.OpenWithWindowsDefault(targetEl.GetString() ?? string.Empty);
                    }
                    break;

                case "shell.reveal":
                    if (root.TryGetProperty("path", out var pathEl))
                    {
                        WorkspaceStore.RevealInFileExplorer(pathEl.GetString() ?? string.Empty);
                    }
                    break;

                case "desktop.peek":
                    _coordinator.TogglePeekNativeDesktop();
                    break;

                case "chrome.refreshWindows":
                    _coordinator.ChromeBridge.RequestOpenWindows();
                    break;

                case "chrome.attach":
                    if (root.TryGetProperty("projectId", out var attPid) &&
                        root.TryGetProperty("windowId", out var attWid) &&
                        attWid.ValueKind == JsonValueKind.Number)
                    {
                        _coordinator.ChromeBridge.AttachWindow(attPid.GetString() ?? string.Empty, attWid.GetInt32());
                    }
                    break;

                case "chrome.detach":
                    if (root.TryGetProperty("projectId", out var detPid))
                    {
                        _coordinator.ChromeBridge.DetachWindow(detPid.GetString() ?? string.Empty);
                    }
                    break;

                case "chrome.setAutoSync":
                    if (root.TryGetProperty("projectId", out var syncPid) &&
                        root.TryGetProperty("enabled", out var syncEn) &&
                        syncEn.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    {
                        _coordinator.ChromeBridge.SetAutoSyncToLinks(syncPid.GetString() ?? string.Empty, syncEn.GetBoolean());
                    }
                    break;

                case "chrome.openOrRestore":
                    if (root.TryGetProperty("projectId", out var openPid))
                    {
                        _coordinator.ChromeBridge.OpenOrRestoreWindow(openPid.GetString() ?? string.Empty);
                    }
                    break;

                case "chrome.closeWindow":
                    if (root.TryGetProperty("projectId", out var closePid))
                    {
                        _coordinator.ChromeBridge.CloseWindow(closePid.GetString() ?? string.Empty);
                    }
                    break;

                case "chrome.openTab":
                    if (root.TryGetProperty("projectId", out var tabPid) &&
                        root.TryGetProperty("url", out var tabUrl))
                    {
                        _coordinator.ChromeBridge.OpenTab(
                            tabPid.GetString() ?? string.Empty,
                            tabUrl.GetString() ?? string.Empty);
                    }
                    break;

                case "chrome.activateTab":
                    if (root.TryGetProperty("projectId", out var actPid) &&
                        root.TryGetProperty("tabId", out var actTid) &&
                        actTid.ValueKind == JsonValueKind.Number)
                    {
                        string? hint = root.TryGetProperty("titleHint", out var th) ? th.GetString() : null;
                        _coordinator.ChromeBridge.ActivateTab(
                            actPid.GetString() ?? string.Empty,
                            actTid.GetInt32(),
                            hint);
                    }
                    break;

                case "chrome.closeTab":
                    if (root.TryGetProperty("projectId", out var clsPid) &&
                        root.TryGetProperty("tabId", out var clsTid) &&
                        clsTid.ValueKind == JsonValueKind.Number)
                    {
                        _coordinator.ChromeBridge.CloseTab(clsPid.GetString() ?? string.Empty, clsTid.GetInt32());
                    }
                    break;

                case "chrome.openExtensionFolder":
                    WorkspaceStore.OpenWithWindowsDefault(NativeMessagingRegistrar.ResolveExtensionDirectory());
                    break;

                case "chrome.reRegisterHost":
                    _coordinator.ChromeBridge.ReRegisterNativeHost();
                    SendToast("Re-registered Chrome Native Messaging bridge in Windows Registry");
                    break;

                case "chrome.dedupeTabs":
                    if (root.TryGetProperty("projectId", out var dedupePid))
                    {
                        _coordinator.ChromeBridge.DedupeWindowTabs(dedupePid.GetString() ?? string.Empty);
                    }
                    break;

                case "window.capture":
                {
                    var captured = _coordinator.CaptureOpenDesktopWindows();
                    PostJsonMessage(new { type = "window.captured", windows = captured });
                    SendToast($"Captured {captured.Count} open desktop window{(captured.Count == 1 ? "" : "s")}");
                    break;
                }

                case "workspace.launch":
                {
                    string projectId = root.TryGetProperty("projectId", out var lpId)
                        ? lpId.GetString() ?? string.Empty
                        : string.Empty;
                    string? recipeId = root.TryGetProperty("recipeId", out var lrId) && lrId.ValueKind == JsonValueKind.String
                        ? lrId.GetString()
                        : null;
                    if (!string.IsNullOrWhiteSpace(projectId))
                    {
                        _ = _coordinator.LaunchProjectWorkspaceAsync(projectId, recipeId);
                    }
                    break;
                }

                case "dna.pickRootFolder":
                {
                    string projectId = root.TryGetProperty("projectId", out var dPid)
                        ? dPid.GetString() ?? string.Empty
                        : string.Empty;
                    using var dlg = new FolderBrowserDialog
                    {
                        Description = "Select Primary Local Root Folder for Project",
                        UseDescriptionForTitle = true
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK && !string.IsNullOrWhiteSpace(dlg.SelectedPath))
                    {
                        _coordinator.UpdateProjectDnaRootFolder(projectId, dlg.SelectedPath, this);
                    }
                    break;
                }

                case "dna.pickApp":
                {
                    string projectId = root.TryGetProperty("projectId", out var daPid)
                        ? daPid.GetString() ?? string.Empty
                        : string.Empty;
                    bool isMain = !root.TryGetProperty("isMain", out var imEl) || imEl.ValueKind != JsonValueKind.False;
                    using var dlg = new OpenFileDialog
                    {
                        Title = isMain ? "Select Main Project Application (.exe / .lnk)" : "Add Secondary Project Application (.exe / .lnk)",
                        Filter = "Applications & Shortcuts (*.exe;*.lnk;*.appref-ms)|*.exe;*.lnk;*.appref-ms",
                        DereferenceLinks = false
                    };
                    if (dlg.ShowDialog(this) == DialogResult.OK && !string.IsNullOrWhiteSpace(dlg.FileName))
                    {
                        _coordinator.UpdateProjectDnaApp(projectId, dlg.FileName, isMain, this);
                    }
                    break;
                }

                case "file.previewRequest":
                {
                    if (root.TryGetProperty("path", out var fpEl))
                    {
                        string path = fpEl.GetString() ?? string.Empty;
                        _ = Task.Run(() =>
                        {
                            var preview = FileInspectorService.BuildSafePreview(path);
                            _coordinator.RunOnUiThread(() =>
                            {
                                PostJsonMessage(new { type = "file.preview", preview });
                            });
                        });
                    }
                    break;
                }

                case "folder.scanRecent":
                {
                    string projectId = root.TryGetProperty("projectId", out var srPid)
                        ? srPid.GetString() ?? string.Empty
                        : string.Empty;
                    var snap = _coordinator.Store.GetSnapshot();
                    var proj = snap.Projects.FirstOrDefault(p => p.Id == projectId);
                    if (proj is not null)
                    {
                        string rootFolder = proj.Dna.RootFolder;
                        bool includeDownloads = snap.Preferences.WatchDownloadsForActiveProject;
                        _ = Task.Run(() =>
                        {
                            var files = FileInspectorService.ScanRecentFiles(rootFolder, includeDownloads);
                            _coordinator.RunOnUiThread(() =>
                            {
                                PostJsonMessage(new { type = "folder.recentFiles", projectId, files });
                            });
                        });
                    }
                    break;
                }

                case "handoff.export":
                {
                    string projectId = root.TryGetProperty("projectId", out var exPid)
                        ? exPid.GetString() ?? string.Empty
                        : string.Empty;
                    var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
                    if (proj is not null)
                    {
                        string? savedPath = ProjectHandoffService.ExportProjectInteractive(proj, this);
                        if (!string.IsNullOrWhiteSpace(savedPath))
                        {
                            SendToast($"Exported sanitized project handoff: {Path.GetFileName(savedPath)}");
                        }
                    }
                    break;
                }

                case "handoff.importPick":
                {
                    try
                    {
                        var preview = ProjectHandoffService.PickAndPreviewImportInteractive(this);
                        if (preview is not null)
                        {
                            PostJsonMessage(new { type = "handoff.preview", preview });
                        }
                    }
                    catch (Exception ex)
                    {
                        SendToast($"Import blocked: {ex.Message}");
                    }
                    break;
                }

                case "handoff.importConfirm":
                {
                    if (root.TryGetProperty("portableProjectJson", out var pjEl) && pjEl.ValueKind == JsonValueKind.String)
                    {
                        string portableJson = pjEl.GetString() ?? string.Empty;
                        string? mappedRoot = root.TryGetProperty("mappedRootFolder", out var mrEl) && mrEl.ValueKind == JsonValueKind.String
                            ? mrEl.GetString()
                            : null;

                        var validated = ProjectHandoffService.FinalizeVerifiedImport(portableJson, mappedRoot);
                        if (validated is not null)
                        {
                            var imported = _coordinator.Store.ImportTransferredProject(validated);
                            _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
                            _coordinator.ChromeBridge.BroadcastWorkspaceToExtension();
                            SendToast($"Imported project \"{imported.Name}\" safely");
                        }
                    }
                    break;
                }
            }
        }
        catch
        {
            // Ignore malformed messages
        }
    }

    protected override unsafe void WndProc(ref Message m)
    {
        if (m.Msg == Win32Interop.WM_SYSCOMMAND &&
            ((int)m.WParam & 0xFFF0) == Win32Interop.SC_MINIMIZE)
        {
            // Never minimize the desktop surface
            return;
        }

        if (m.Msg == Win32Interop.WM_WINDOWPOSCHANGING &&
            !_allowExplicitZOrder &&
            !_coordinator.IsDesktopRaised &&
            m.LParam != IntPtr.Zero)
        {
            // Preserve current desktop Z-order when clicked so CozyDo receives full keyboard
            // focus without jumping in front of open windows (like half-screen File Explorer)!
            var pos = (Win32Interop.WINDOWPOS*)m.LParam;
            pos->flags |= Win32Interop.SWP_NOZORDER;
        }

        base.WndProc(ref m);
    }

    private static List<string> ExtractDroppedPaths(IReadOnlyList<object>? additionalObjects)
    {
        var list = new List<string>();
        if (additionalObjects is null) return list;

        foreach (object? obj in additionalObjects)
        {
            if (obj is CoreWebView2FileSystemHandle fsHandle &&
                !string.IsNullOrWhiteSpace(fsHandle.Path))
            {
                list.Add(fsHandle.Path);
            }
            else if (obj is CoreWebView2File file &&
                     !string.IsNullOrWhiteSpace(file.Path))
            {
                list.Add(file.Path);
            }
        }
        return list;
    }

    private static string SanitizeMonitorId(string deviceName)
    {
        var chars = deviceName.Where(char.IsLetterOrDigit).ToArray();
        return chars.Length > 0 ? new string(chars) : "DISPLAY1";
    }
}
