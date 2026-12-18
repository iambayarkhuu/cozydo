using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using CozyDo.Host.Desktop;

namespace CozyDo.Host.Data;

public sealed class ProjectTask
{
    public string Id { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public bool Done { get; set; }
}

public sealed class ProjectLink
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Url { get; set; } = string.Empty;
}

public sealed class ProjectFileRef
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Path { get; set; } = string.Empty;
    public bool IsDirectory { get; set; }
    public string AddedAt { get; set; } = string.Empty;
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

public sealed class CozyPreferences
{
    public string BrandTitle { get; set; } = "Cozee";
    public string GreetingSubtitle { get; set; } = "Have a productive and cozy day ♡";
    public string ThemeMode { get; set; } = "system"; // "system" | "dark" | "light"
    public string GraphicsQuality { get; set; } = "high"; // "high" | "standard" | "eco"
    public bool EcoMode { get; set; }
    public WeatherOverrideConfig? WeatherOverride { get; set; }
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
}

public sealed class WorkspaceState
{
    public int Version { get; set; } = 2;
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
            foreach (var nextProj in next.Projects)
            {
                var existing = _current.Projects.FirstOrDefault(p => p.Id == nextProj.Id);
                if (existing?.ChromeSession is not null && nextProj.ChromeSession is null)
                {
                    nextProj.ChromeSession = existing.ChromeSession;
                }
            }
            _current = next;
            PersistLocked();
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
        IEnumerable<(string Url, string? Title)> items)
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
                bool exists = project.Links.Any(l => string.Equals(NormalizeUrlKey(l.Url), NormalizeUrlKey(url), StringComparison.OrdinalIgnoreCase));
                if (exists) continue;

                string title = !string.IsNullOrWhiteSpace(rawTitle) ? rawTitle.Trim() : TryExtractHost(url);
                project.Links.Add(new ProjectLink
                {
                    Id = $"lnk-{Guid.NewGuid():N}"[..12],
                    Title = title,
                    Url = url
                });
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

            // Ensure no two projects claim the exact same live Chrome windowId simultaneously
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
            PersistLocked();
            return project.Name;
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
                    Url = t.Url.Trim()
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
        return url.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
               url.StartsWith("https://", StringComparison.OrdinalIgnoreCase);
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

                project.FileRefs.Add(new ProjectFileRef
                {
                    Id = $"ref-{Guid.NewGuid():N}"[..12],
                    Name = displayName,
                    Path = fullPath,
                    IsDirectory = isDir,
                    AddedAt = DateTimeOffset.UtcNow.ToString("O")
                });
                added++;
            }

            if (added > 0)
            {
                PersistLocked();
            }

            return (added, project.Name);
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

    public static void OpenWithWindowsDefault(string target)
    {
        if (string.IsNullOrWhiteSpace(target)) return;

        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = target,
                UseShellExecute = true
            });
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"Windows could not open:\n{target}\n\n{ex.Message}",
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

        if (state.Version < 2)
        {
            state.Version = 2;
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

    private static WorkspaceState CreateSeededWorkspace() => new()
    {
        Version = 2,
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
            EcoMode = false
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
                Notes = "Finish Honey Hill build\nReview watercolor shader lighting\nPlan next seasonal meadow update",
                Tasks =
                [
                    new ProjectTask { Id = "hh-1", Text = "Fix UI alignment", Done = true },
                    new ProjectTask { Id = "hh-2", Text = "Update game assets", Done = true },
                    new ProjectTask { Id = "hh-3", Text = "Write blog post", Done = false },
                    new ProjectTask { Id = "hh-4", Text = "Check server logs", Done = false },
                    new ProjectTask { Id = "hh-5", Text = "Plan marketing", Done = false }
                ],
                Links =
                [
                    new ProjectLink { Id = "hh-lnk-1", Title = "Three.js Examples", Url = "https://threejs.org/examples/" }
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
                Notes = "Capture cozy golden-hour screenshots\nWrite short technical writeup on Windows 11 desktop layering",
                Tasks =
                [
                    new ProjectTask { Id = "pf-1", Text = "Record multi-monitor meadow showcase", Done = false },
                    new ProjectTask { Id = "pf-2", Text = "Polish typography & color palette", Done = false }
                ],
                Links =
                [
                    new ProjectLink { Id = "pf-lnk-1", Title = "React Three Fiber Docs", Url = "https://r3f.pmnd.rs/" }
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
                Notes = "Weekend reading & cozy soundtrack inspirations\nDrop local reference folders right onto the desktop anytime",
                Tasks =
                [
                    new ProjectTask { Id = "ps-1", Text = "Organize desktop reference folders", Done = false }
                ]
            }
        ]
    };
}
