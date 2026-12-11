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
            _current = next;
            PersistLocked();
        }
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
