using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;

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
    public int Version { get; set; } = 1;
    public List<MeadowProject> Projects { get; set; } = [];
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

    private void PersistLocked()
    {
        string tmp = _workspacePath + ".tmp";
        string json = JsonSerializer.Serialize(_current, JsonOptions);
        File.WriteAllText(tmp, json);
        File.Move(tmp, _workspacePath, overwrite: true);
    }

    private static WorkspaceState CreateSeededWorkspace() => new()
    {
        Version = 1,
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
                Notes = "Art direction notes:\n• Warm golden-hour sunlight filtering through tall meadow grass\n• Hand-painted wooden signposts & gentle breeze gusts\n• Drag local Unity scenes, folders, or notes right onto this clearing!",
                Tasks =
                [
                    new ProjectTask { Id = "hh-1", Text = "Tune wind sway shader speed & sunlit blade tips", Done = true },
                    new ProjectTask { Id = "hh-2", Text = "Drag a file or folder from File Explorer onto Honey Hill", Done = false },
                    new ProjectTask { Id = "hh-3", Text = "Test typing notes after pressing Win+D", Done = false }
                ],
                Links =
                [
                    new ProjectLink { Id = "hh-lnk-1", Title = "Three.js Examples", Url = "https://threejs.org/examples/" }
                ]
            },
            new MeadowProject
            {
                Id = "cozydo-desk",
                Name = "CozyDo Workspace",
                Subtitle = "Windows 11 desktop meadow organizer",
                Color = "#e07a5f",
                Landmark = "campfire",
                Position = [8.0, -2.0],
                Notes = "Windows 11 Desktop Acceptance Tests:\n1. Press Win+D -> CozyDo meadow appears immediately\n2. Click here & type while File Explorer sits open next to it\n3. Drag files/folders from Explorer -> opens in default app, original stays in place!",
                Tasks =
                [
                    new ProjectTask { Id = "cd-1", Text = "Verify Win+D reveal on all monitors", Done = false },
                    new ProjectTask { Id = "cd-2", Text = "Verify keyboard focus without covering open windows", Done = false },
                    new ProjectTask { Id = "cd-3", Text = "Verify Explorer file/folder link drop", Done = false }
                ],
                Links =
                [
                    new ProjectLink { Id = "cd-lnk-1", Title = "React Three Fiber Docs", Url = "https://r3f.pmnd.rs/" }
                ]
            },
            new MeadowProject
            {
                Id = "sunlit-study",
                Name = "Sunlit Reading Nook",
                Subtitle = "Research links, inspirations & sketches",
                Color = "#7fb069",
                Landmark = "picnic",
                Position = [0.2, -11.0],
                Notes = "Every monitor navigates independently across the meadow while sharing all projects live.",
                Tasks =
                [
                    new ProjectTask { Id = "sr-1", Text = "Try opening different clearings on different monitors", Done = false }
                ]
            }
        ]
    };
}
