using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using CozyDo.Host.Desktop;

namespace CozyDo.Host.Data;

public sealed class SubtaskItem
{
    public string Id { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public bool Done { get; set; }
}

public sealed class ProjectTask
{
    public string Id { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public bool Done { get; set; }
    public string Status { get; set; } = "todo"; // "todo" | "doing" | "waiting" | "done"
    public string Priority { get; set; } = "normal"; // "focus" | "normal" | "someday"
    public bool IsNextAction { get; set; }
    public string? WaitingOn { get; set; }
    public int? EstimateMinutes { get; set; }
    public string Recurrence { get; set; } = "none"; // "none" | "daily" | "weekly"
    public string? DependsOnTaskId { get; set; }
    public string? MilestoneId { get; set; }
    public List<string> Tags { get; set; } = [];
    public List<SubtaskItem> Subtasks { get; set; } = [];
    public List<string> AttachedIds { get; set; } = [];
    public string? CompletedAt { get; set; }
}

public sealed class ProjectLink
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Url { get; set; } = string.Empty;
    public string Kind { get; set; } = "web"; // "web" | "cloud-doc" | "clip" | "remote-server"
    public List<string> Tags { get; set; } = [];
    public string? Annotation { get; set; }
    public string? ClippedText { get; set; }
    public string ReadingStatus { get; set; } = "unread"; // "unread" | "reading" | "reviewed"
    public bool IsPermanentRef { get; set; }
    public string? AddedAt { get; set; }
}

public sealed class ProjectFileRef
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Path { get; set; } = string.Empty;
    public bool IsDirectory { get; set; }
    public string AddedAt { get; set; } = string.Empty;
    public string Provider { get; set; } = "local"; // "local" | "onedrive" | "gdrive" | "dropbox" | "icloud" | "network"
    public string SyncState { get; set; } = "local"; // "local" | "synced" | "cloud-only" | "missing"
    public List<string> Tags { get; set; } = [];
    public string? Annotation { get; set; }
    public string? Collection { get; set; }
    public string? LastModifiedUtc { get; set; }
    public long? SizeBytes { get; set; }
}

public sealed class PinnedAppItem
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string TargetPath { get; set; } = string.Empty;
    public string? IconDataUrl { get; set; }
}

public sealed class WeatherOverrideConfig
{
    public string City { get; set; } = string.Empty;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
}

public sealed class ChromeTabItem
{
    public int TabId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Url { get; set; } = string.Empty;
    public string? FavIconUrl { get; set; }
    public bool Pinned { get; set; }
    public bool Active { get; set; }
    public string? GroupKey { get; set; }
}

public sealed class ChromeTabGroupItem
{
    public string GroupKey { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Color { get; set; } = "grey";
    public bool Collapsed { get; set; }
}

public sealed class ChromeWindowBounds
{
    public int Left { get; set; }
    public int Top { get; set; }
    public int Width { get; set; }
    public int Height { get; set; }
    public string State { get; set; } = "normal";
}

public sealed class ProjectChromeSession
{
    public bool IsAttached { get; set; }
    public int? LiveWindowId { get; set; }
    public string? LastSessionId { get; set; }
    public bool LastClosedWasTabSession { get; set; }
    public bool AutoSyncToLinks { get; set; } = true;
    public ChromeWindowBounds? Bounds { get; set; }
    public List<ChromeTabItem> Tabs { get; set; } = [];
    public List<ChromeTabGroupItem> TabGroups { get; set; } = [];
    public string? UpdatedAt { get; set; }
}

public sealed class ProjectDnaConfig
{
    public string Category { get; set; } = "Creative Project";
    public string Goal { get; set; } = string.Empty;
    public string Heartbeat { get; set; } = "auto"; // "auto" | "moving" | "attention" | "waiting" | "paused" | "resting" | "completed"
    public string RootFolder { get; set; } = string.Empty;
    public string MainAppName { get; set; } = string.Empty;
    public string MainAppPath { get; set; } = string.Empty;
    public List<PinnedAppItem> SecondaryApps { get; set; } = [];
    public string BrowserProfile { get; set; } = "Default";
    public string? DefaultRecipeId { get; set; }
    public string NotifyWindowStart { get; set; } = "09:00";
    public string NotifyWindowEnd { get; set; } = "18:00";
    public bool NotificationsMuted { get; set; }
    public string? ScheduledOpenTime { get; set; }
    public string AmbientMood { get; set; } = "sunrise"; // "sunrise" | "golden" | "mist" | "twilight"
    public bool IsTemporary { get; set; }
}

public sealed class ProjectMilestone
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? TargetDate { get; set; }
    public bool Done { get; set; }
}

public sealed class ProjectInboxItem
{
    public string Id { get; set; } = string.Empty;
    public string Kind { get; set; } = "note"; // "note" | "link" | "file" | "clip"
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string? Url { get; set; }
    public string? FilePath { get; set; }
    public string CreatedAt { get; set; } = string.Empty;
}

public sealed class ProjectMemoryEntry
{
    public string Id { get; set; } = string.Empty;
    public string Kind { get; set; } = "work"; // "work" | "decision" | "task" | "file" | "web" | "launch"
    public string Summary { get; set; } = string.Empty;
    public string? Detail { get; set; }
    public string Timestamp { get; set; } = string.Empty;
}

public sealed class NoteVersionSnapshot
{
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string SavedAt { get; set; } = string.Empty;
}

public sealed class SavedWindowPlacement
{
    public string AppName { get; set; } = string.Empty;
    public string? ExecutablePath { get; set; }
    public string WindowTitle { get; set; } = string.Empty;
    public string? FolderPath { get; set; }
    public int Left { get; set; }
    public int Top { get; set; }
    public int Width { get; set; }
    public int Height { get; set; }
    public bool IsMaximized { get; set; }
    public string? MonitorDeviceName { get; set; }
    public bool Enabled { get; set; } = true;
}

public sealed class WorkspaceRecipe
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Icon { get; set; } = "code"; // "code" | "research" | "design" | "art" | "meeting" | "custom"
    public List<string> AppPaths { get; set; } = [];
    public List<string> FolderPaths { get; set; } = [];
    public List<string> Urls { get; set; } = [];
    public bool OpenChromeSession { get; set; } = true;
    public List<SavedWindowPlacement> Windows { get; set; } = [];
    public string? LastCapturedAt { get; set; }
}

public sealed class CozyPreferences
{
    public string BrandTitle { get; set; } = "Cozee";
    public string GreetingSubtitle { get; set; } = "Have a productive and cozy day ♡";
    public string ThemeMode { get; set; } = "system"; // "system" | "dark" | "light"
    public string GraphicsQuality { get; set; } = "high"; // "high" | "standard" | "eco"
    public bool EcoMode { get; set; }
    public WeatherOverrideConfig? WeatherOverride { get; set; }
    public string VisualDensity { get; set; } = "balanced"; // "minimal" | "balanced" | "studio"
    public string StartupBehavior { get; set; } = "dashboard"; // "dashboard" | "restore-last" | "pure-meadow"
    public List<string> VisibleWidgets { get; set; } = ["focus-bar", "notes", "tasks", "apps", "weather", "calendar", "projects"];
    public bool FocusPresenceMode { get; set; }
    public bool QuietHoursEnabled { get; set; }
    public string QuietHoursStart { get; set; } = "20:00";
    public string QuietHoursEnd { get; set; } = "08:30";
    public string? SnoozeUntilUtc { get; set; }
    public bool WatchDownloadsForActiveProject { get; set; }
    public List<string> FrequentDirectories { get; set; } = [];
}

public sealed class MeadowProject
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public string Color { get; set; } = "#f4b942";
    public string Landmark { get; set; } = "beehive";
    public double[] Position { get; set; } = [0, 0];
    public string Notes { get; set; } = string.Empty;
    public List<ProjectTask> Tasks { get; set; } = [];
    public List<ProjectLink> Links { get; set; } = [];
    public List<ProjectFileRef> FileRefs { get; set; } = [];
    public ProjectChromeSession? ChromeSession { get; set; }
    public ProjectDnaConfig Dna { get; set; } = new();
    public List<ProjectMilestone> Milestones { get; set; } = [];
    public List<ProjectInboxItem> Inbox { get; set; } = [];
    public List<ProjectMemoryEntry> Memory { get; set; } = [];
    public List<NoteVersionSnapshot> NoteHistory { get; set; } = [];
    public List<WorkspaceRecipe> Recipes { get; set; } = [];
    public string? LastWorkedAt { get; set; }
}

public sealed class WorkspaceState
{
    public int Version { get; set; } = 3;
    public string ActiveProjectId { get; set; } = "honey-hill";
    public List<MeadowProject> Projects { get; set; } = [];
    public List<PinnedAppItem> PinnedApps { get; set; } = [];
    public Dictionary<string, string> EquippedAnimals { get; set; } = new();
    public CozyPreferences Preferences { get; set; } = new();
}

public sealed class WorkspaceStore
{
    private readonly object _gate = new();
    private readonly string _storageDir;
    private readonly string _workspacePath;
    private WorkspaceState _current;

    public static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public string StorageDirectory => _storageDir;

    public WorkspaceStore()
    {
        _storageDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "CozyDo");
        Directory.CreateDirectory(_storageDir);
        _workspacePath = Path.Combine(_storageDir, "workspace.json");
        _current = LoadOrCreateDefault();
    }

    public WorkspaceState GetSnapshot()
    {
        lock (_gate)
        {
            return _current;
        }
    }

    public string GetSnapshotJson()
    {
        lock (_gate)
        {
            return JsonSerializer.Serialize(_current, JsonOptions);
        }
    }

    public void SaveState(WorkspaceState next)
    {
        lock (_gate)
        {
            ShellIconExtractor.PopulateMissingIcons(next.PinnedApps);
            string nowIso = DateTimeOffset.UtcNow.ToString("O");

            foreach (var nextProj in next.Projects)
            {
                nextProj.Dna ??= new ProjectDnaConfig();
                ShellIconExtractor.PopulateMissingIcons(nextProj.Dna.SecondaryApps);
                FileInspectorService.EnrichFileRefs(nextProj.FileRefs);

                var existing = _current.Projects.FirstOrDefault(p => p.Id == nextProj.Id);
                if (existing is not null)
                {
                    if (existing.ChromeSession is not null && nextProj.ChromeSession is null)
                    {
                        nextProj.ChromeSession = existing.ChromeSession;
                    }

                    // Auto-checkpoint rolling Note Version History when note text changes meaningfully
                    if (!string.Equals(existing.Notes.Trim(), nextProj.Notes.Trim(), StringComparison.Ordinal) &&
                        !string.IsNullOrWhiteSpace(existing.Notes))
                    {
                        bool shouldCheckpoint = nextProj.NoteHistory.Count == 0;
                        if (!shouldCheckpoint &&
                            DateTimeOffset.TryParse(nextProj.NoteHistory[0].SavedAt, out var lastSaved))
                        {
                            shouldCheckpoint = (DateTimeOffset.UtcNow - lastSaved) >= TimeSpan.FromMinutes(3) ||
                                               Math.Abs(nextProj.Notes.Length - nextProj.NoteHistory[0].Content.Length) >= 120;
                        }

                        if (shouldCheckpoint)
                        {
                            nextProj.NoteHistory.Insert(0, new NoteVersionSnapshot
                            {
                                Id = $"ver-{Guid.NewGuid():N}"[..10],
                                Label = "Auto-saved note version",
                                Content = existing.Notes,
                                SavedAt = nowIso
                            });
                            if (nextProj.NoteHistory.Count > 15)
                            {
                                nextProj.NoteHistory.RemoveRange(15, nextProj.NoteHistory.Count - 15);
                            }
                        }
                    }

                    // Track newly completed tasks in Project Memory automatically
                    foreach (var nt in nextProj.Tasks)
                    {
                        if (nt.Done && nt.Status != "done") nt.Status = "done";
                        if (!nt.Done && nt.Status == "done") nt.Status = "todo";

                        var prevTask = existing.Tasks.FirstOrDefault(t => t.Id == nt.Id);
                        if (nt.Done && (prevTask is null || !prevTask.Done))
                        {
                            nt.CompletedAt ??= nowIso;
                            if (nt.IsNextAction) nt.IsNextAction = false;
                            AppendMemoryLocked(nextProj, "task", $"Completed task: {nt.Text}", null);
                        }
                    }
                }
            }

            _current = next;
            PersistLocked();
        }
    }

    public void AppendMemory(string projectId, string kind, string summary, string? detail = null)
    {
        lock (_gate)
        {
            var project = _current.Projects.FirstOrDefault(p => p.Id == projectId);
            if (project is null) return;
            AppendMemoryLocked(project, kind, summary, detail);
            PersistLocked();
        }
    }

    private static void AppendMemoryLocked(MeadowProject project, string kind, string summary, string? detail)
    {
        string nowIso = DateTimeOffset.UtcNow.ToString("O");
        project.LastWorkedAt = nowIso;
        project.Memory ??= [];
        project.Memory.Insert(0, new ProjectMemoryEntry
        {
            Id = $"mem-{Guid.NewGuid():N}"[..10],
            Kind = kind,
            Summary = summary,
            Detail = detail,
            Timestamp = nowIso
        });
        if (project.Memory.Count > 60)
        {
            project.Memory.RemoveRange(60, project.Memory.Count - 60);
        }
    }

    public (int AddedCount, string ProjectName) AddInboxClip(
        string? projectId,
        string kind,
        string title,
        string content,
        string? url = null,
        string? filePath = null)
    {
        lock (_gate)
        {
            var project = (!string.IsNullOrWhiteSpace(projectId)
                              ? _current.Projects.FirstOrDefault(p => p.Id == projectId)
                              : null)
                          ?? _current.Projects.FirstOrDefault(p => p.Id == _current.ActiveProjectId)
                          ?? _current.Projects.FirstOrDefault();
            if (project is null) return (0, string.Empty);

            if (!string.IsNullOrWhiteSpace(url) && !IsSafeExternalUrl(url))
            {
                url = null;
            }

            project.Inbox ??= [];
            project.Inbox.Insert(0, new ProjectInboxItem
            {
                Id = $"inb-{Guid.NewGuid():N}"[..10],
                Kind = kind,
                Title = string.IsNullOrWhiteSpace(title) ? "Quick Capture" : title.Trim(),
                Content = content?.Trim() ?? string.Empty,
                Url = url?.Trim(),
                FilePath = filePath?.Trim(),
                CreatedAt = DateTimeOffset.UtcNow.ToString("O")
            });

            AppendMemoryLocked(project, kind == "clip" ? "web" : "work", $"Captured to Inbox: {title}", url ?? filePath);
            PersistLocked();
            return (1, project.Name);
        }
    }

    public bool ClearAllLiveChromeWindowIds()
    {
        lock (_gate)
        {
            bool changed = false;
            foreach (var p in _current.Projects)
            {
                if (p.ChromeSession?.LiveWindowId is not null)
                {
                    p.ChromeSession.LiveWindowId = null;
                    changed = true;
                }
            }

            if (changed)
            {
                PersistLocked();
            }
            return changed;
        }
    }

    public (int AddedCount, string ProjectName) AddProjectLinks(
        string? projectId,
        IEnumerable<(string Url, string? Title)> items,
        string? clippedText = null)
    {
        lock (_gate)
        {
            var project = (!string.IsNullOrWhiteSpace(projectId)
                              ? _current.Projects.FirstOrDefault(p => p.Id == projectId)
                              : null)
                          ?? _current.Projects.FirstOrDefault(p => p.Id == _current.ActiveProjectId)
                          ?? _current.Projects.FirstOrDefault();
            if (project is null) return (0, string.Empty);

            int added = 0;
            foreach (var (rawUrl, rawTitle) in items)
            {
                if (!IsSyncableHttpUrl(rawUrl)) continue;
                string url = rawUrl.Trim();
                var existing = project.Links.FirstOrDefault(l =>
                    string.Equals(NormalizeUrlKey(l.Url), NormalizeUrlKey(url), StringComparison.OrdinalIgnoreCase));

                if (existing is not null)
                {
                    if (!string.IsNullOrWhiteSpace(clippedText))
                    {
                        existing.ClippedText = string.IsNullOrWhiteSpace(existing.ClippedText)
                            ? clippedText.Trim()
                            : $"{existing.ClippedText}\n\n{clippedText.Trim()}";
                        existing.Kind = "clip";
                        added++;
                    }
                    continue;
                }

                string title = !string.IsNullOrWhiteSpace(rawTitle) ? rawTitle.Trim() : TryExtractHost(url);
                project.Links.Add(new ProjectLink
                {
                    Id = $"lnk-{Guid.NewGuid():N}"[..12],
                    Title = title,
                    Url = url,
                    Kind = !string.IsNullOrWhiteSpace(clippedText)
                        ? "clip"
                        : ClassifyUrlKind(url),
                    ClippedText = string.IsNullOrWhiteSpace(clippedText) ? null : clippedText.Trim(),
                    ReadingStatus = "unread",
                    AddedAt = DateTimeOffset.UtcNow.ToString("O")
                });
                AppendMemoryLocked(project, "web", $"Saved web resource: {title}", url);
                added++;
            }

            if (added > 0)
            {
                PersistLocked();
            }

            return (added, project.Name);
        }
    }

    public bool SetProjectChromeAutoSync(string projectId, bool autoSync)
    {
        lock (_gate)
        {
            var project = _current.Projects.FirstOrDefault(p => p.Id == projectId);
            if (project is null) return false;

            project.ChromeSession ??= new ProjectChromeSession();
            project.ChromeSession.AutoSyncToLinks = autoSync;

            if (autoSync && project.ChromeSession.Tabs.Count > 0)
            {
                SyncHttpTabsIntoProjectLinksLocked(project, project.ChromeSession.Tabs);
            }

            PersistLocked();
            return true;
        }
    }

    public bool DetachProjectChromeWindow(string projectId)
    {
        lock (_gate)
        {
            var project = _current.Projects.FirstOrDefault(p => p.Id == projectId);
            if (project?.ChromeSession is null) return false;

            project.ChromeSession.IsAttached = false;
            project.ChromeSession.LiveWindowId = null;
            project.ChromeSession.LastSessionId = null;
            project.ChromeSession.LastClosedWasTabSession = false;
            PersistLocked();
            return true;
        }
    }

    public string? ApplyChromeWindowSnapshot(
        string projectId,
        int? liveWindowId,
        bool isAttached,
        string? lastSessionId,
        bool? lastClosedWasTabSession,
        ChromeWindowBounds? bounds,
        List<ChromeTabItem>? tabs,
        List<ChromeTabGroupItem>? tabGroups,
        bool preserveTabsIfNullOrEmpty = false)
    {
        lock (_gate)
        {
            var project = _current.Projects.FirstOrDefault(p => p.Id == projectId);
            if (project is null) return null;

            if (liveWindowId is int winId)
            {
                foreach (var other in _current.Projects)
                {
                    if (other.Id != projectId && other.ChromeSession?.LiveWindowId == winId)
                    {
                        other.ChromeSession.LiveWindowId = null;
                    }
                }
            }

            var session = project.ChromeSession ?? new ProjectChromeSession();
            session.IsAttached = isAttached;
            session.LiveWindowId = liveWindowId;

            if (lastSessionId is not null)
            {
                session.LastSessionId = string.IsNullOrWhiteSpace(lastSessionId) ? null : lastSessionId;
            }
            if (lastClosedWasTabSession.HasValue)
            {
                session.LastClosedWasTabSession = lastClosedWasTabSession.Value;
            }
            if (bounds is not null && bounds.Width > 80 && bounds.Height > 80)
            {
                session.Bounds = bounds;
            }

            if (tabs is not null && !(preserveTabsIfNullOrEmpty && tabs.Count == 0))
            {
                session.Tabs = tabs;
                if (session.AutoSyncToLinks && liveWindowId.HasValue)
                {
                    SyncHttpTabsIntoProjectLinksLocked(project, tabs);
                }
            }

            if (tabGroups is not null && !(preserveTabsIfNullOrEmpty && tabGroups.Count == 0 && (tabs is null || tabs.Count == 0)))
            {
                session.TabGroups = tabGroups;
            }

            session.UpdatedAt = DateTimeOffset.UtcNow.ToString("O");
            project.ChromeSession = session;
            project.LastWorkedAt = session.UpdatedAt;
            PersistLocked();
            return project.Name;
        }
    }

    public MeadowProject ImportTransferredProject(MeadowProject imported)
    {
        lock (_gate)
        {
            imported.Id = $"proj-{Guid.NewGuid():N}"[..10];
            imported.Dna ??= new ProjectDnaConfig();
            FileInspectorService.EnrichFileRefs(imported.FileRefs);
            AppendMemoryLocked(imported, "work", $"Imported portable project handoff \"{imported.Name}\"", null);
            _current.Projects.Add(imported);
            _current.ActiveProjectId = imported.Id;
            PersistLocked();
            return imported;
        }
    }

    private static void SyncHttpTabsIntoProjectLinksLocked(MeadowProject project, IEnumerable<ChromeTabItem> tabs)
    {
        foreach (var t in tabs)
        {
            if (!IsSyncableHttpUrl(t.Url)) continue;
            string key = NormalizeUrlKey(t.Url);
            var existing = project.Links.FirstOrDefault(l =>
                string.Equals(NormalizeUrlKey(l.Url), key, StringComparison.OrdinalIgnoreCase));
            if (existing is null)
            {
                project.Links.Add(new ProjectLink
                {
                    Id = $"lnk-{Guid.NewGuid():N}"[..12],
                    Title = !string.IsNullOrWhiteSpace(t.Title) ? t.Title.Trim() : TryExtractHost(t.Url),
                    Url = t.Url.Trim(),
                    Kind = ClassifyUrlKind(t.Url),
                    ReadingStatus = "unread",
                    AddedAt = DateTimeOffset.UtcNow.ToString("O")
                });
            }
            else if (!string.IsNullOrWhiteSpace(t.Title) &&
                     (string.IsNullOrWhiteSpace(existing.Title) || existing.Title == existing.Url))
            {
                existing.Title = t.Title.Trim();
            }
        }
    }

    public static bool IsSyncableHttpUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        return Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri) &&
               (uri.Scheme.Equals("http", StringComparison.OrdinalIgnoreCase) ||
                uri.Scheme.Equals("https", StringComparison.OrdinalIgnoreCase));
    }

    public static bool IsSafeExternalUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        return Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri) &&
               (uri.Scheme.Equals("http", StringComparison.OrdinalIgnoreCase) ||
                uri.Scheme.Equals("https", StringComparison.OrdinalIgnoreCase) ||
                uri.Scheme.Equals("sftp", StringComparison.OrdinalIgnoreCase));
    }

    public static string ClassifyUrlKind(string url)
    {
        if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri)) return "web";
        if (uri.Scheme.Equals("sftp", StringComparison.OrdinalIgnoreCase)) return "remote-server";

        string host = uri.Host.ToLowerInvariant();
        if (host.Contains("docs.google.com") ||
            host.Contains("drive.google.com") ||
            host.Contains("onedrive.live.com") ||
            host.Contains("sharepoint.com") ||
            host.Contains("dropbox.com") ||
            host.Contains("figma.com") ||
            host.Contains("notion.so") ||
            host.Contains("notion.site"))
        {
            return "cloud-doc";
        }
        return "web";
    }

    private static string NormalizeUrlKey(string url) => url.Trim().TrimEnd('/');

    private static string TryExtractHost(string url)
    {
        return Uri.TryCreate(url, UriKind.Absolute, out var u) && !string.IsNullOrWhiteSpace(u.Host)
            ? u.Host
            : url;
    }

    /// <summary>
    /// Stores non-destructive absolute path references to dropped/picked files and folders.
    /// Never moves, copies, renames, or alters user source files on disk.
    /// </summary>
    public (int AddedCount, string ProjectName) AddFileReferences(
        string projectId,
        IEnumerable<string> rawPaths)
    {
        lock (_gate)
        {
            var project = _current.Projects.FirstOrDefault(p => p.Id == projectId)
                          ?? _current.Projects.FirstOrDefault(p => p.Id == _current.ActiveProjectId)
                          ?? _current.Projects.FirstOrDefault();
            if (project is null)
            {
                return (0, string.Empty);
            }

            int added = 0;
            foreach (string raw in rawPaths)
            {
                if (string.IsNullOrWhiteSpace(raw)) continue;
                string fullPath = raw.Trim();

                bool alreadyExists = project.FileRefs.Any(
                    r => string.Equals(r.Path, fullPath, StringComparison.OrdinalIgnoreCase));
                if (alreadyExists) continue;

                bool isDir = Directory.Exists(fullPath);
                string displayName = Path.GetFileName(fullPath.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));
                if (string.IsNullOrWhiteSpace(displayName))
                {
                    displayName = fullPath;
                }

                var fileRef = new ProjectFileRef
                {
                    Id = $"ref-{Guid.NewGuid():N}"[..12],
                    Name = displayName,
                    Path = fullPath,
                    IsDirectory = isDir,
                    AddedAt = DateTimeOffset.UtcNow.ToString("O")
                };
                FileInspectorService.EnrichSingleFileRef(fileRef);
                project.FileRefs.Add(fileRef);

                if (isDir)
                {
                    RememberFrequentDirectoryLocked(fullPath);
                }
                else
                {
                    string? parentDir = Path.GetDirectoryName(fullPath);
                    if (!string.IsNullOrWhiteSpace(parentDir))
                    {
                        RememberFrequentDirectoryLocked(parentDir);
                    }
                }

                AppendMemoryLocked(project, "file", $"Linked {(isDir ? "folder" : "file")}: {displayName}", fullPath);
                added++;
            }

            if (added > 0)
            {
                PersistLocked();
            }

            return (added, project.Name);
        }
    }

    private void RememberFrequentDirectoryLocked(string dirPath)
    {
        if (string.IsNullOrWhiteSpace(dirPath) || !Directory.Exists(dirPath)) return;
        _current.Preferences.FrequentDirectories ??= [];
        _current.Preferences.FrequentDirectories.RemoveAll(d => string.Equals(d, dirPath, StringComparison.OrdinalIgnoreCase));
        _current.Preferences.FrequentDirectories.Insert(0, dirPath);
        if (_current.Preferences.FrequentDirectories.Count > 8)
        {
            _current.Preferences.FrequentDirectories.RemoveRange(8, _current.Preferences.FrequentDirectories.Count - 8);
        }
    }

    public int AddPinnedApps(IEnumerable<string> rawPaths)
    {
        lock (_gate)
        {
            int added = 0;
            foreach (string raw in rawPaths)
            {
                if (string.IsNullOrWhiteSpace(raw)) continue;
                string fullPath = raw.Trim();
                if (!File.Exists(fullPath)) continue;

                bool exists = _current.PinnedApps.Any(
                    a => string.Equals(a.TargetPath, fullPath, StringComparison.OrdinalIgnoreCase));
                if (exists) continue;

                string label = Path.GetFileNameWithoutExtension(fullPath);
                if (string.IsNullOrWhiteSpace(label)) label = Path.GetFileName(fullPath);

                _current.PinnedApps.Add(new PinnedAppItem
                {
                    Id = $"app-{Guid.NewGuid():N}"[..10],
                    Name = label,
                    TargetPath = fullPath,
                    IconDataUrl = ShellIconExtractor.GetIconDataUrl(fullPath)
                });
                added++;
            }

            if (added > 0)
            {
                PersistLocked();
            }
            return added;
        }
    }

    /// <summary>
    /// Opens a verified local file/folder/app path or allowlisted http/https/sftp URL via Windows Shell.
    /// Blocks unsafe URI schemes (javascript:, ms-msdt:, search-ms:, etc.).
    /// </summary>
    public static void OpenWithWindowsDefault(string target)
    {
        if (string.IsNullOrWhiteSpace(target)) return;
        string trimmed = target.Trim();

        // Security check: if it looks like a URI scheme (not a Windows drive "C:\" or UNC "\\"),
        // allow only safe http/https/sftp protocols.
        bool isDrivePath = trimmed.Length >= 2 && char.IsLetter(trimmed[0]) && trimmed[1] == ':';
        bool isUncPath = trimmed.StartsWith(@"\\", StringComparison.Ordinal);
        if (!isDrivePath && !isUncPath && trimmed.Contains(':'))
        {
            if (!IsSafeExternalUrl(trimmed))
            {
                MessageBox.Show(
                    $"Blocked potentially unsafe URI scheme:\n{trimmed}",
                    "CozyDo Security Guard",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
                return;
            }
        }

        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = trimmed,
                UseShellExecute = true
            });
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"Windows could not open:\n{trimmed}\n\n{ex.Message}",
                "CozyDo — Open Reference",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
        }
    }

    public static void RevealInFileExplorer(string path)
    {
        if (string.IsNullOrWhiteSpace(path)) return;

        try
        {
            if (File.Exists(path))
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = "explorer.exe",
                    Arguments = $"/select,\"{path}\"",
                    UseShellExecute = true
                });
            }
            else if (Directory.Exists(path))
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = path,
                    UseShellExecute = true
                });
            }
        }
        catch
        {
            // Ignore shell launch errors
        }
    }

    private WorkspaceState LoadOrCreateDefault()
    {
        try
        {
            if (File.Exists(_workspacePath))
            {
                string json = File.ReadAllText(_workspacePath);
                var parsed = JsonSerializer.Deserialize<WorkspaceState>(json, JsonOptions);
                if (parsed is { Projects.Count: > 0 })
                {
                    bool migrated = UpgradeStateIfNeeded(parsed);
                    _current = parsed;
                    if (migrated)
                    {
                        PersistLocked();
                    }
                    return parsed;
                }
            }
        }
        catch
        {
            // Fall back to default seeded workspace
        }

        var seeded = CreateSeededWorkspace();
        _current = seeded;
        PersistLocked();
        return seeded;
    }

    private static bool UpgradeStateIfNeeded(WorkspaceState state)
    {
        bool changed = false;

        if (string.IsNullOrWhiteSpace(state.ActiveProjectId) ||
            !state.Projects.Any(p => p.Id == state.ActiveProjectId))
        {
            state.ActiveProjectId = state.Projects[0].Id;
            changed = true;
        }

        state.Preferences ??= new CozyPreferences();
        if (string.IsNullOrWhiteSpace(state.Preferences.BrandTitle))
        {
            state.Preferences.BrandTitle = "Cozee";
            changed = true;
        }
        if (string.IsNullOrWhiteSpace(state.Preferences.ThemeMode))
        {
            state.Preferences.ThemeMode = "system";
            changed = true;
        }
        if (string.IsNullOrWhiteSpace(state.Preferences.GraphicsQuality))
        {
            state.Preferences.GraphicsQuality = "high";
            changed = true;
        }
        if (string.IsNullOrWhiteSpace(state.Preferences.VisualDensity))
        {
            state.Preferences.VisualDensity = "balanced";
            changed = true;
        }
        if (string.IsNullOrWhiteSpace(state.Preferences.StartupBehavior))
        {
            state.Preferences.StartupBehavior = "dashboard";
            changed = true;
        }
        if (state.Preferences.VisibleWidgets is null || state.Preferences.VisibleWidgets.Count == 0)
        {
            state.Preferences.VisibleWidgets = ["focus-bar", "notes", "tasks", "apps", "weather", "calendar", "projects"];
            changed = true;
        }
        state.Preferences.FrequentDirectories ??= [];

        if (state.PinnedApps is null || state.PinnedApps.Count == 0)
        {
            state.PinnedApps = ShellIconExtractor.DiscoverDefaultPinnedApps();
            changed = true;
        }
        else
        {
            ShellIconExtractor.PopulateMissingIcons(state.PinnedApps);
        }

        if (state.EquippedAnimals is null || state.EquippedAnimals.Count == 0)
        {
            state.EquippedAnimals = new Dictionary<string, string>
            {
                ["perch_rock_left"] = "ginger-cat",
                ["air_lantern_left"] = "honey-bee"
            };
            changed = true;
        }

        foreach (var proj in state.Projects)
        {
            proj.Dna ??= new ProjectDnaConfig();
            proj.Milestones ??= [];
            proj.Inbox ??= [];
            proj.Memory ??= [];
            proj.NoteHistory ??= [];
            proj.Recipes ??= [];

            foreach (var t in proj.Tasks)
            {
                t.Tags ??= [];
                t.Subtasks ??= [];
                t.AttachedIds ??= [];
                if (string.IsNullOrWhiteSpace(t.Status))
                {
                    t.Status = t.Done ? "done" : "todo";
                    changed = true;
                }
                if (string.IsNullOrWhiteSpace(t.Priority))
                {
                    t.Priority = "normal";
                    changed = true;
                }
            }

            foreach (var l in proj.Links)
            {
                l.Tags ??= [];
                if (string.IsNullOrWhiteSpace(l.Kind))
                {
                    l.Kind = ClassifyUrlKind(l.Url);
                    changed = true;
                }
                if (string.IsNullOrWhiteSpace(l.ReadingStatus))
                {
                    l.ReadingStatus = "unread";
                    changed = true;
                }
            }

            FileInspectorService.EnrichFileRefs(proj.FileRefs);
        }

        if (state.Version < 3)
        {
            state.Version = 3;
            changed = true;
        }

        return changed;
    }

    private void PersistLocked()
    {
        string tmp = _workspacePath + ".tmp";
        string json = JsonSerializer.Serialize(_current, JsonOptions);
        File.WriteAllText(tmp, json);
        File.Move(tmp, _workspacePath, overwrite: true);
    }

    private static WorkspaceState CreateSeededWorkspace()
    {
        string nowIso = DateTimeOffset.UtcNow.ToString("O");
        return new WorkspaceState
        {
            Version = 3,
            ActiveProjectId = "honey-hill",
            PinnedApps = ShellIconExtractor.DiscoverDefaultPinnedApps(),
            EquippedAnimals = new Dictionary<string, string>
            {
                ["perch_rock_left"] = "ginger-cat",
                ["air_lantern_left"] = "honey-bee"
            },
            Preferences = new CozyPreferences
            {
                BrandTitle = "Cozee",
                GreetingSubtitle = "Have a productive and cozy day ♡",
                ThemeMode = "system",
                GraphicsQuality = "high",
                EcoMode = false,
                VisualDensity = "balanced",
                StartupBehavior = "dashboard",
                VisibleWidgets = ["focus-bar", "notes", "tasks", "apps", "weather", "calendar", "projects"]
            },
            Projects =
            [
                new MeadowProject
                {
                    Id = "honey-hill",
                    Name = "Honey Hill",
                    Subtitle = "Cozy meadow game & art direction",
                    Color = "#f4b942",
                    Landmark = "beehive",
                    Position = [-8.5, -3.0],
                    LastWorkedAt = nowIso,
                    Dna = new ProjectDnaConfig
                    {
                        Category = "Game Development",
                        Goal = "Ship playable cozy watercolor meadow vertical slice",
                        Heartbeat = "auto",
                        BrowserProfile = "Default",
                        NotifyWindowStart = "09:00",
                        NotifyWindowEnd = "18:00",
                        AmbientMood = "sunrise"
                    },
                    Notes = "Finish Honey Hill build\nReview watercolor shader lighting\nPlan next seasonal meadow update",
                    Tasks =
                    [
                        new ProjectTask { Id = "hh-1", Text = "Fix UI alignment", Done = true, Status = "done", Priority = "normal" },
                        new ProjectTask { Id = "hh-2", Text = "Update game assets", Done = true, Status = "done", Priority = "normal" },
                        new ProjectTask { Id = "hh-3", Text = "Tune watercolor terrain rim shader", Done = false, Status = "doing", Priority = "focus", IsNextAction = true, AttachedIds = ["hh-lnk-1"], Tags = ["shader", "art"] },
                        new ProjectTask { Id = "hh-4", Text = "Check server logs", Done = false, Status = "todo", Priority = "normal" },
                        new ProjectTask { Id = "hh-5", Text = "Plan marketing", Done = false, Status = "todo", Priority = "someday" }
                    ],
                    Milestones =
                    [
                        new ProjectMilestone { Id = "ms-1", Title = "Watercolor Shader Lock", Done = true },
                        new ProjectMilestone { Id = "ms-2", Title = "First Playable Meadow Demo", Done = false }
                    ],
                    Links =
                    [
                        new ProjectLink { Id = "hh-lnk-1", Title = "Three.js Examples", Url = "https://threejs.org/examples/", Kind = "web", Tags = ["shader", "reference"], ReadingStatus = "reading", AddedAt = nowIso }
                    ],
                    Memory =
                    [
                        new ProjectMemoryEntry
                        {
                            Id = "mem-seed-1",
                            Kind = "decision",
                            Summary = "Chose Real 3D Watercolor Toon Shader over flat 2D layers",
                            Detail = "Keeps dynamic sunrise lighting, swaying grass, and 3D animal companions cohesive across monitors.",
                            Timestamp = nowIso
                        }
                    ],
                    Recipes =
                    [
                        new WorkspaceRecipe
                        {
                            Id = "rec-coding",
                            Name = "Coding & Shader Session",
                            Icon = "code",
                            Urls = ["https://threejs.org/examples/"],
                            OpenChromeSession = true
                        }
                    ]
                },
                new MeadowProject
                {
                    Id = "portfolio-proj",
                    Name = "Portfolio",
                    Subtitle = "Design showcase & case studies",
                    Color = "#4ea8de",
                    Landmark = "windmill",
                    Position = [8.0, -2.0],
                    Dna = new ProjectDnaConfig
                    {
                        Category = "Design & Writing",
                        Goal = "Publish multi-monitor desktop case study",
                        Heartbeat = "auto",
                        AmbientMood = "golden"
                    },
                    Notes = "Capture cozy golden-hour screenshots\nWrite short technical writeup on Windows 11 desktop layering",
                    Tasks =
                    [
                        new ProjectTask { Id = "pf-1", Text = "Record multi-monitor meadow showcase", Done = false, Status = "todo", Priority = "focus", IsNextAction = true },
                        new ProjectTask { Id = "pf-2", Text = "Polish typography & color palette", Done = false, Status = "todo", Priority = "normal" }
                    ],
                    Links =
                    [
                        new ProjectLink { Id = "pf-lnk-1", Title = "React Three Fiber Docs", Url = "https://r3f.pmnd.rs/", Kind = "web", ReadingStatus = "unread", AddedAt = nowIso }
                    ]
                },
                new MeadowProject
                {
                    Id = "personal-nook",
                    Name = "Personal",
                    Subtitle = "Reading list, sketches & daily life",
                    Color = "#a56cc1",
                    Landmark = "picnic",
                    Position = [0.2, -11.0],
                    Dna = new ProjectDnaConfig
                    {
                        Category = "Personal & Reading",
                        Goal = "Keep a calm, clutter-free reading & sketch corner",
                        Heartbeat = "paused",
                        AmbientMood = "mist"
                    },
                    Notes = "Weekend reading & cozy soundtrack inspirations\nDrop local reference folders right onto the desktop anytime",
                    Tasks =
                    [
                        new ProjectTask { Id = "ps-1", Text = "Organize desktop reference folders", Done = false, Status = "todo", Priority = "someday" }
                    ]
                }
            ]
        };
    }
}
