using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO.Pipes;
using System.Text;
using System.Text.Json;
using CozyDo.Host.Data;
using CozyDo.Host.Desktop;
using CozyDo.Host.Native;

namespace CozyDo.Host.Chrome;

internal sealed record LiveChromeWindowSummary(
    int WindowId,
    string? AttachedProjectId,
    int TabCount,
    string Title,
    bool Focused);

internal sealed class ChromeBridgeStatusPayload
{
    public bool Connected { get; set; }
    public string ExtensionId { get; set; } = NativeMessagingRegistrar.DefaultExtensionId;
    public string ExtensionDirectory { get; set; } = string.Empty;
    public bool NativeHostRegistered { get; set; }
    public List<LiveChromeWindowSummary> OpenWindows { get; set; } = [];
}

internal sealed class ChromeBridgeServer : IDisposable
{
    private sealed class ConnectedBridgeClient(StreamWriter writer)
    {
        public StreamWriter Writer { get; } = writer;
        public SemaphoreSlim WriteLock { get; } = new(1, 1);
    }

    private sealed record PendingColdStart(
        string ProjectId,
        List<ChromeTabItem> ExpectedTabs,
        List<ChromeTabGroupItem> TabGroups,
        ChromeWindowBounds? Bounds,
        DateTimeOffset CreatedAtUtc);

    private static readonly UTF8Encoding Utf8NoBom = new(encoderShouldEmitUTF8Identifier: false);

    private readonly DesktopCoordinator _coordinator;
    private readonly CancellationTokenSource _cts = new();
    private readonly ConcurrentDictionary<Guid, ConnectedBridgeClient> _clients = new();
    private readonly object _stateLock = new();

    private List<LiveChromeWindowSummary> _openWindows = [];
    private PendingColdStart? _pendingColdStart;
    private bool _nativeHostRegistered;
    private readonly string _extensionDirectory;

    public bool IsConnected => !_clients.IsEmpty;

    public ChromeBridgeServer(DesktopCoordinator coordinator)
    {
        _coordinator = coordinator;
        _extensionDirectory = NativeMessagingRegistrar.ResolveExtensionDirectory();
        _nativeHostRegistered = NativeMessagingRegistrar.EnsureRegistered(_coordinator.Store.StorageDirectory);

        // Clear any stale runtime windowIds left over from a previous session while keeping
        // saved tabs, tab groups, bounds, and sessionIds intact.
        _coordinator.Store.ClearAllLiveChromeWindowIds();
    }

    public void Start()
    {
        // Spawn 2 concurrent accept loops so reconnects never wait on a disconnecting pipe
        _ = Task.Run(() => AcceptLoopAsync(_cts.Token));
        _ = Task.Run(() => AcceptLoopAsync(_cts.Token));
    }

    public ChromeBridgeStatusPayload GetStatusSnapshot()
    {
        lock (_stateLock)
        {
            return new ChromeBridgeStatusPayload
            {
                Connected = IsConnected,
                ExtensionId = NativeMessagingRegistrar.DefaultExtensionId,
                ExtensionDirectory = _extensionDirectory,
                NativeHostRegistered = _nativeHostRegistered,
                OpenWindows = [.. _openWindows]
            };
        }
    }

    public void ReRegisterNativeHost()
    {
        _nativeHostRegistered = NativeMessagingRegistrar.EnsureRegistered(_coordinator.Store.StorageDirectory);
        _coordinator.BroadcastChromeStatusFromServer();
    }

    public void BroadcastWorkspaceToExtension()
    {
        var snap = _coordinator.Store.GetSnapshot();
        var payload = new
        {
            type = "host.workspace",
            activeProjectId = snap.ActiveProjectId,
            projects = snap.Projects.Select(p => new
            {
                id = p.Id,
                name = p.Name,
                color = p.Color,
                linksCount = p.Links.Count,
                chromeSession = p.ChromeSession
            }).ToList()
        };

        SendToExtension(payload);
    }

    public void RequestOpenWindows()
    {
        SendToExtension(new { type = "cmd.listWindows" });
    }

    public void AttachWindow(string projectId, int windowId)
    {
        if (!IsConnected)
        {
            _coordinator.NotifyPrimaryToast("Chrome extension is not connected yet.");
            return;
        }

        var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
        bool autoSync = proj?.ChromeSession?.AutoSyncToLinks ?? true;

        SendToExtension(new
        {
            type = "cmd.attachWindow",
            projectId,
            windowId,
            autoSyncToLinks = autoSync
        });
    }

    public void DetachWindow(string projectId)
    {
        var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
        int? liveWinId = proj?.ChromeSession?.LiveWindowId;

        if (_coordinator.Store.DetachProjectChromeWindow(projectId))
        {
            _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
        }

        if (IsConnected)
        {
            SendToExtension(new
            {
                type = "cmd.detachWindow",
                projectId,
                windowId = liveWinId
            });
        }
    }

    public void SetAutoSyncToLinks(string projectId, bool autoSync)
    {
        if (_coordinator.Store.SetProjectChromeAutoSync(projectId, autoSync))
        {
            _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
            BroadcastWorkspaceToExtension();
        }
    }

    public void OpenOrRestoreWindow(
        string projectId,
        string? browserProfile = null,
        List<string>? extraUrls = null)
    {
        var snap = _coordinator.Store.GetSnapshot();
        var project = snap.Projects.FirstOrDefault(p => p.Id == projectId);
        if (project is null) return;

        // Grant Windows 11 foreground permission & drop Raised Desktop state so Chrome rises cleanly
        _coordinator.PrepareForExternalWindowActivation();

        var fallbackTabs = BuildFallbackTabs(project);
        if (extraUrls is { Count: > 0 })
        {
            foreach (string rawUrl in extraUrls.Where(WorkspaceStore.IsSyncableHttpUrl))
            {
                if (!fallbackTabs.Any(t => string.Equals(t.Url.TrimEnd('/'), rawUrl.Trim().TrimEnd('/'), StringComparison.OrdinalIgnoreCase)))
                {
                    fallbackTabs.Add(new ChromeTabItem { TabId = 0, Title = rawUrl, Url = rawUrl.Trim() });
                }
            }
        }
        var session = project.ChromeSession;

        if (IsConnected)
        {
            SendToExtension(new
            {
                type = "cmd.openOrRestoreWindow",
                projectId = project.Id,
                projectName = project.Name,
                liveWindowId = session?.LiveWindowId,
                lastSessionId = session?.LastSessionId,
                lastClosedWasTabSession = session?.LastClosedWasTabSession ?? false,
                fallbackTabs,
                tabGroups = session?.TabGroups ?? [],
                bounds = session?.Bounds
            });
            return;
        }

        // Extension is not connected: check if chrome.exe is completely closed (Cold-Start Fix #3)
        bool chromeRunning = Process.GetProcessesByName("chrome").Length > 0;
        if (!chromeRunning)
        {
            string? chromeExe = NativeMessagingRegistrar.TryFindChromeExecutable();
            if (string.IsNullOrWhiteSpace(chromeExe))
            {
                _coordinator.NotifyPrimaryToast("Google Chrome was not found on this PC.");
                return;
            }

            lock (_stateLock)
            {
                _pendingColdStart = new PendingColdStart(
                    project.Id,
                    fallbackTabs,
                    session?.TabGroups ?? [],
                    session?.Bounds,
                    DateTimeOffset.UtcNow);
            }

            var psi = new ProcessStartInfo
            {
                FileName = chromeExe,
                UseShellExecute = false
            };

            // Optional Chrome Profile selection from Project DNA (sanitized strictly to safe profile directory names)
            string cleanProfile = SanitizeChromeProfileName(browserProfile ?? project.Dna?.BrowserProfile);
            if (!string.IsNullOrWhiteSpace(cleanProfile) &&
                !cleanProfile.Equals("Default", StringComparison.OrdinalIgnoreCase))
            {
                psi.ArgumentList.Add($"--profile-directory={cleanProfile}");
            }

            psi.ArgumentList.Add("--new-window");
            foreach (var tab in fallbackTabs)
            {
                if (WorkspaceStore.IsSyncableHttpUrl(tab.Url))
                {
                    psi.ArgumentList.Add(tab.Url);
                }
            }

            try
            {
                Process.Start(psi);
                _coordinator.NotifyPrimaryToast($"Opening Chrome window for \"{project.Name}\"...");
            }
            catch (Exception ex)
            {
                _coordinator.NotifyPrimaryToast($"Could not launch Chrome: {ex.Message}");
            }
            return;
        }

        _coordinator.NotifyPrimaryToast(
            "Load the CozyDo Chrome Extension once in chrome://extensions to control Chrome windows.");
    }

    public void DedupeWindowTabs(string projectId)
    {
        if (!IsConnected)
        {
            _coordinator.NotifyPrimaryToast("Chrome extension is not connected.");
            return;
        }

        var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
        SendToExtension(new
        {
            type = "cmd.dedupeTabs",
            projectId,
            windowId = proj?.ChromeSession?.LiveWindowId
        });
    }

    private static string SanitizeChromeProfileName(string? profile)
    {
        if (string.IsNullOrWhiteSpace(profile)) return "Default";
        var allowed = profile.Trim().Where(c => char.IsLetterOrDigit(c) || c is ' ' or '-' or '_').ToArray();
        return allowed.Length > 0 ? new string(allowed) : "Default";
    }

    public void CloseWindow(string projectId)
    {
        var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
        int? liveWinId = proj?.ChromeSession?.LiveWindowId;
        if (liveWinId is null) return;

        if (!IsConnected)
        {
            _coordinator.NotifyPrimaryToast("Chrome extension is not connected.");
            return;
        }

        SendToExtension(new
        {
            type = "cmd.closeWindow",
            projectId,
            windowId = liveWinId.Value
        });
    }

    public void OpenTab(string projectId, string url)
    {
        string normalized = url.Trim();
        if (string.IsNullOrWhiteSpace(normalized))
        {
            normalized = "chrome://newtab/";
        }
        else if (!normalized.Contains("://", StringComparison.Ordinal))
        {
            normalized = $"https://{normalized}";
        }

        _coordinator.PrepareForExternalWindowActivation();

        if (!IsConnected)
        {
            // Fall back to opening URL with Windows default browser if extension isn't active
            if (WorkspaceStore.IsSyncableHttpUrl(normalized))
            {
                WorkspaceStore.OpenWithWindowsDefault(normalized);
            }
            return;
        }

        var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
        SendToExtension(new
        {
            type = "cmd.openTab",
            projectId,
            windowId = proj?.ChromeSession?.LiveWindowId,
            url = normalized
        });
    }

    public void ActivateTab(string projectId, int tabId, string? titleHint)
    {
        _coordinator.PrepareForExternalWindowActivation();

        if (!IsConnected) return;

        var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
        SendToExtension(new
        {
            type = "cmd.activateTab",
            projectId,
            windowId = proj?.ChromeSession?.LiveWindowId,
            tabId,
            titleHint
        });
    }

    public void CloseTab(string projectId, int tabId)
    {
        if (!IsConnected) return;

        var proj = _coordinator.Store.GetSnapshot().Projects.FirstOrDefault(p => p.Id == projectId);
        SendToExtension(new
        {
            type = "cmd.closeTab",
            projectId,
            windowId = proj?.ChromeSession?.LiveWindowId,
            tabId
        });
    }

    private static List<ChromeTabItem> BuildFallbackTabs(MeadowProject project)
    {
        var sessionTabs = project.ChromeSession?.Tabs
            .Where(t => WorkspaceStore.IsSyncableHttpUrl(t.Url))
            .ToList();

        if (sessionTabs is { Count: > 0 })
        {
            return sessionTabs;
        }

        return project.Links
            .Where(l => WorkspaceStore.IsSyncableHttpUrl(l.Url))
            .Select(l => new ChromeTabItem
            {
                TabId = 0,
                Title = l.Title,
                Url = l.Url,
                Pinned = false,
                Active = false
            })
            .ToList();
    }

    private async Task AcceptLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            NamedPipeServerStream? server = null;
            Guid clientId = Guid.NewGuid();
            try
            {
                server = new NamedPipeServerStream(
                    NativeMessagingRegistrar.PipeName,
                    PipeDirection.InOut,
                    NamedPipeServerStream.MaxAllowedServerInstances,
                    PipeTransmissionMode.Byte,
                    PipeOptions.Asynchronous);

                await server.WaitForConnectionAsync(ct).ConfigureAwait(false);

                using var reader = new StreamReader(server, Utf8NoBom, detectEncodingFromByteOrderMarks: false, bufferSize: 16384, leaveOpen: true);
                using var writer = new StreamWriter(server, Utf8NoBom, bufferSize: 16384, leaveOpen: true) { AutoFlush = true };

                var client = new ConnectedBridgeClient(writer);
                _clients[clientId] = client;

                _coordinator.BroadcastChromeStatusFromServer();
                BroadcastWorkspaceToExtension();
                DispatchPendingColdStartIfFresh();

                while (!ct.IsCancellationRequested && server.IsConnected)
                {
                    string? line = await reader.ReadLineAsync(ct).ConfigureAwait(false);
                    if (line is null) break;
                    if (!string.IsNullOrWhiteSpace(line))
                    {
                        HandleExtensionMessage(line);
                    }
                }
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch
            {
                // Pipe broken or connection aborted; recycle listener cleanly
            }
            finally
            {
                if (_clients.TryRemove(clientId, out var removed))
                {
                    removed.WriteLock.Dispose();
                }

                server?.Dispose();

                if (_clients.IsEmpty && !ct.IsCancellationRequested)
                {
                    lock (_stateLock)
                    {
                        _openWindows = [];
                    }
                    _coordinator.Store.ClearAllLiveChromeWindowIds();
                    _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
                }
            }
        }
    }

    private void DispatchPendingColdStartIfFresh()
    {
        PendingColdStart? pending;
        lock (_stateLock)
        {
            pending = _pendingColdStart;
            _pendingColdStart = null;
        }

        if (pending is null) return;
        if ((DateTimeOffset.UtcNow - pending.CreatedAtUtc) > TimeSpan.FromSeconds(25)) return;

        SendToExtension(new
        {
            type = "cmd.adoptColdStart",
            projectId = pending.ProjectId,
            expectedTabs = pending.ExpectedTabs,
            tabGroups = pending.TabGroups,
            bounds = pending.Bounds
        });
    }

    private void HandleExtensionMessage(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeProp)) return;
            string? msgType = typeProp.GetString();

            switch (msgType)
            {
                case "ext.hello":
                case "ext.windows":
                {
                    if (root.TryGetProperty("openWindows", out var winsEl) && winsEl.ValueKind == JsonValueKind.Array)
                    {
                        var parsedWins = winsEl.Deserialize<List<LiveChromeWindowSummary>>(WorkspaceStore.JsonOptions) ?? [];
                        lock (_stateLock)
                        {
                            _openWindows = parsedWins;
                        }
                    }

                    _coordinator.BroadcastChromeStatusFromServer();
                    if (msgType == "ext.hello")
                    {
                        BroadcastWorkspaceToExtension();
                        DispatchPendingColdStartIfFresh();
                    }
                    break;
                }

                case "ext.windowSnapshot":
                {
                    string projectId = root.TryGetProperty("projectId", out var pidEl) ? pidEl.GetString() ?? string.Empty : string.Empty;
                    if (string.IsNullOrWhiteSpace(projectId)) break;

                    int? liveWindowId = root.TryGetProperty("liveWindowId", out var widEl) && widEl.ValueKind == JsonValueKind.Number
                        ? widEl.GetInt32()
                        : null;
                    bool isAttached = !root.TryGetProperty("isAttached", out var attEl) || attEl.ValueKind != JsonValueKind.False;

                    string? lastSessionId = null;
                    if (root.TryGetProperty("lastSessionId", out var sidEl))
                    {
                        lastSessionId = sidEl.ValueKind == JsonValueKind.String ? sidEl.GetString() ?? string.Empty : string.Empty;
                    }

                    bool? lastClosedWasTab = null;
                    if (root.TryGetProperty("lastClosedWasTabSession", out var tabSessEl) &&
                        tabSessEl.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    {
                        lastClosedWasTab = tabSessEl.GetBoolean();
                    }

                    ChromeWindowBounds? bounds = root.TryGetProperty("bounds", out var bEl) && bEl.ValueKind == JsonValueKind.Object
                        ? bEl.Deserialize<ChromeWindowBounds>(WorkspaceStore.JsonOptions)
                        : null;

                    List<ChromeTabItem>? tabs = root.TryGetProperty("tabs", out var tEl) && tEl.ValueKind == JsonValueKind.Array
                        ? tEl.Deserialize<List<ChromeTabItem>>(WorkspaceStore.JsonOptions)
                        : null;

                    List<ChromeTabGroupItem>? tabGroups = root.TryGetProperty("tabGroups", out var gEl) && gEl.ValueKind == JsonValueKind.Array
                        ? gEl.Deserialize<List<ChromeTabGroupItem>>(WorkspaceStore.JsonOptions)
                        : null;

                    bool preserveIfEmpty = root.TryGetProperty("preserveTabsIfEmpty", out var pEl) && pEl.ValueKind == JsonValueKind.True;

                    if (root.TryGetProperty("openWindows", out var winsEl) && winsEl.ValueKind == JsonValueKind.Array)
                    {
                        var parsedWins = winsEl.Deserialize<List<LiveChromeWindowSummary>>(WorkspaceStore.JsonOptions) ?? [];
                        lock (_stateLock)
                        {
                            _openWindows = parsedWins;
                        }
                    }

                    _coordinator.Store.ApplyChromeWindowSnapshot(
                        projectId,
                        liveWindowId,
                        isAttached,
                        lastSessionId,
                        lastClosedWasTab,
                        bounds,
                        tabs,
                        tabGroups,
                        preserveIfEmpty);

                    _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
                    break;
                }

                case "ext.windowDetached":
                {
                    string projectId = root.TryGetProperty("projectId", out var pidEl) ? pidEl.GetString() ?? string.Empty : string.Empty;
                    if (!string.IsNullOrWhiteSpace(projectId) && _coordinator.Store.DetachProjectChromeWindow(projectId))
                    {
                        _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
                    }
                    break;
                }

                case "ext.addLinks":
                {
                    string? projectId = root.TryGetProperty("projectId", out var pidEl) ? pidEl.GetString() : null;
                    string? clippedText = root.TryGetProperty("clippedText", out var clipEl) && clipEl.ValueKind == JsonValueKind.String
                        ? clipEl.GetString()
                        : null;
                    var items = new List<(string Url, string? Title)>();

                    if (root.TryGetProperty("links", out var linksEl) && linksEl.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var item in linksEl.EnumerateArray())
                        {
                            string u = item.TryGetProperty("url", out var uEl) ? uEl.GetString() ?? string.Empty : string.Empty;
                            string? t = item.TryGetProperty("title", out var tEl) ? tEl.GetString() : null;
                            if (!string.IsNullOrWhiteSpace(u))
                            {
                                items.Add((u, t));
                            }
                        }
                    }

                    if (items.Count > 0)
                    {
                        var (added, projName) = _coordinator.Store.AddProjectLinks(projectId, items, clippedText);
                        _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
                        BroadcastWorkspaceToExtension();

                        string msg = !string.IsNullOrWhiteSpace(clippedText)
                            ? $"Clipped web selection to \"{projName}\""
                            : (added > 0
                                ? $"Saved {added} Chrome tab{(added == 1 ? "" : "s")} to \"{projName}\""
                                : $"Already saved in \"{projName}\"");
                        _coordinator.NotifyPrimaryToast(msg);
                    }
                    break;
                }

                case "ext.addInbox":
                {
                    string? projectId = root.TryGetProperty("projectId", out var pidEl) ? pidEl.GetString() : null;
                    string kind = root.TryGetProperty("kind", out var kEl) ? kEl.GetString() ?? "clip" : "clip";
                    string title = root.TryGetProperty("title", out var tEl) ? tEl.GetString() ?? "Web Capture" : "Web Capture";
                    string content = root.TryGetProperty("content", out var cEl) ? cEl.GetString() ?? string.Empty : string.Empty;
                    string? url = root.TryGetProperty("url", out var uEl) ? uEl.GetString() : null;

                    var (_, projName) = _coordinator.Store.AddInboxClip(projectId, kind, title, content, url);
                    _coordinator.BroadcastWorkspaceAndChromeStatusFromServer();
                    _coordinator.NotifyPrimaryToast($"Captured into \"{projName}\" Inbox");
                    break;
                }

                case "ext.setAutoSync":
                {
                    string projectId = root.TryGetProperty("projectId", out var pidEl) ? pidEl.GetString() ?? string.Empty : string.Empty;
                    if (!string.IsNullOrWhiteSpace(projectId) &&
                        root.TryGetProperty("enabled", out var enEl) &&
                        enEl.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    {
                        SetAutoSyncToLinks(projectId, enEl.GetBoolean());
                    }
                    break;
                }

                case "ext.focusWindow":
                {
                    string? titleHint = root.TryGetProperty("titleHint", out var th) ? th.GetString() : null;
                    _coordinator.FocusChromeWindowOnUiThread(titleHint);
                    break;
                }

                case "ext.toast":
                {
                    if (root.TryGetProperty("message", out var msgEl) && msgEl.ValueKind == JsonValueKind.String)
                    {
                        string? m = msgEl.GetString();
                        if (!string.IsNullOrWhiteSpace(m))
                        {
                            _coordinator.NotifyPrimaryToast(m);
                        }
                    }
                    break;
                }
            }
        }
        catch
        {
            // Ignore malformed messages from extension pipe
        }
    }

    private void SendToExtension(object payload)
    {
        if (_clients.IsEmpty) return;

        string line = JsonSerializer.Serialize(payload, WorkspaceStore.JsonOptions);
        foreach (var kvp in _clients)
        {
            var client = kvp.Value;
            _ = Task.Run(async () =>
            {
                await client.WriteLock.WaitAsync().ConfigureAwait(false);
                try
                {
                    await client.Writer.WriteLineAsync(line).ConfigureAwait(false);
                }
                catch
                {
                    // Disconnected pipe will clean up in AcceptLoopAsync
                }
                finally
                {
                    try
                    {
                        client.WriteLock.Release();
                    }
                    catch
                    {
                        // Disposed
                    }
                }
            });
        }
    }

    public void Dispose()
    {
        _cts.Cancel();
        _cts.Dispose();
    }
}
