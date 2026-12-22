using System.Text.Json;

namespace CozyDo.Host.Data;

public sealed class PortableProjectEnvelope
{
    public string Format { get; set; } = "cozydo.handoff.v1";
    public string ExportedAtUtc { get; set; } = string.Empty;
    public List<string> RequiredApps { get; set; } = [];
    public MeadowProject Project { get; set; } = new();
}

public sealed class ProjectHandoffPreview
{
    public string FilePath { get; set; } = string.Empty;
    public string ProjectName { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Goal { get; set; } = string.Empty;
    public int TasksCount { get; set; }
    public int LinksCount { get; set; }
    public int RecipesCount { get; set; }
    public List<string> RequiredApps { get; set; } = [];
    public string PortableProjectJson { get; set; } = string.Empty;
}

/// <summary>
/// Packages a CozyDo project into a sanitized, portable .cozyproj.json workspace handoff file
/// (stripping machine-local usernames/executable paths) and validates incoming handoff files
/// so imported projects can never execute untrusted local/UNC binaries.
/// </summary>
internal static class ProjectHandoffService
{
    public static string? ExportProjectInteractive(MeadowProject source, IWin32Window owner)
    {
        string safeFileName = string.Concat(source.Name.Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '-' : c)).Trim();
        if (string.IsNullOrWhiteSpace(safeFileName)) safeFileName = "project";

        using var dlg = new SaveFileDialog
        {
            Title = $"Export Portable Project Handoff — {source.Name}",
            Filter = "CozyDo Project Handoff (*.cozyproj.json)|*.cozyproj.json|JSON Files (*.json)|*.json",
            FileName = $"{safeFileName}.cozyproj.json",
            OverwritePrompt = true
        };

        if (dlg.ShowDialog(owner) != DialogResult.OK || string.IsNullOrWhiteSpace(dlg.FileName))
        {
            return null;
        }

        // Deep-clone via JSON so we sanitize without mutating the live project in memory
        string rawJson = JsonSerializer.Serialize(source, WorkspaceStore.JsonOptions);
        var clone = JsonSerializer.Deserialize<MeadowProject>(rawJson, WorkspaceStore.JsonOptions) ?? new MeadowProject();

        var requiredApps = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (!string.IsNullOrWhiteSpace(clone.Dna.MainAppName))
        {
            requiredApps.Add(clone.Dna.MainAppName);
        }
        else if (!string.IsNullOrWhiteSpace(clone.Dna.MainAppPath))
        {
            requiredApps.Add(Path.GetFileNameWithoutExtension(clone.Dna.MainAppPath));
        }

        foreach (var sec in clone.Dna.SecondaryApps)
        {
            if (!string.IsNullOrWhiteSpace(sec.Name)) requiredApps.Add(sec.Name);
            sec.TargetPath = string.Empty;
            sec.IconDataUrl = null;
        }

        foreach (var rec in clone.Recipes)
        {
            foreach (string ap in rec.AppPaths)
            {
                string nm = Path.GetFileNameWithoutExtension(ap);
                if (!string.IsNullOrWhiteSpace(nm)) requiredApps.Add(nm);
            }
            rec.AppPaths = [];
            rec.FolderPaths = rec.FolderPaths.Select( fp => SanitizePathToken(fp, clone.Dna.RootFolder)).ToList();

            foreach (var win in rec.Windows)
            {
                if (!string.IsNullOrWhiteSpace(win.AppName)) requiredApps.Add(win.AppName);
                win.ExecutablePath = null;
                win.FolderPath = win.FolderPath is not null ? SanitizePathToken(win.FolderPath, clone.Dna.RootFolder) : null;
            }
        }

        string originalRoot = clone.Dna.RootFolder;
        clone.Dna.MainAppPath = string.Empty;
        clone.Dna.RootFolder = string.IsNullOrWhiteSpace(originalRoot) ? string.Empty : "<PROJECT_ROOT>";

        foreach (var f in clone.FileRefs)
        {
            f.Path = SanitizePathToken(f.Path, originalRoot);
        }

        foreach (var inb in clone.Inbox)
        {
            if (!string.IsNullOrWhiteSpace(inb.FilePath))
            {
                inb.FilePath = SanitizePathToken(inb.FilePath, originalRoot);
            }
        }

        // Strip live browser runtime IDs while keeping tab URLs as portable browser references
        if (clone.ChromeSession is not null)
        {
            clone.ChromeSession.LiveWindowId = null;
            clone.ChromeSession.LastSessionId = null;
            clone.ChromeSession.LastClosedWasTabSession = false;
            clone.ChromeSession.Tabs = clone.ChromeSession.Tabs
                .Where(t => WorkspaceStore.IsSyncableHttpUrl(t.Url))
                .Select(t => new ChromeTabItem
                {
                    TabId = 0,
                    Title = t.Title,
                    Url = t.Url,
                    Pinned = t.Pinned,
                    GroupKey = t.GroupKey
                })
                .ToList();
        }

        clone.NoteHistory = [];

        var envelope = new PortableProjectEnvelope
        {
            Format = "cozydo.handoff.v1",
            ExportedAtUtc = DateTimeOffset.UtcNow.ToString("O"),
            RequiredApps = requiredApps.Where(a => !string.IsNullOrWhiteSpace(a)).OrderBy(a => a).ToList(),
            Project = clone
        };

        string outputJson = JsonSerializer.Serialize(envelope, WorkspaceStore.JsonOptions);
        File.WriteAllText(dlg.FileName, outputJson);
        return dlg.FileName;
    }

    public static ProjectHandoffPreview? PickAndPreviewImportInteractive(IWin32Window owner)
    {
        using var dlg = new OpenFileDialog
        {
            Title = "Import CozyDo Portable Project Handoff (.cozyproj.json)",
            Filter = "CozyDo Project Handoff (*.cozyproj.json;*.json)|*.cozyproj.json;*.json",
            CheckFileExists = true
        };

        if (dlg.ShowDialog(owner) != DialogResult.OK || string.IsNullOrWhiteSpace(dlg.FileName))
        {
            return null;
        }

        var fileInfo = new FileInfo(dlg.FileName);
        if (fileInfo.Length > 5 * 1024 * 1024)
        {
            throw new InvalidOperationException("Handoff file exceeds the 5 MB safety limit.");
        }

        string raw = File.ReadAllText(dlg.FileName);
        var envelope = JsonSerializer.Deserialize<PortableProjectEnvelope>(raw, WorkspaceStore.JsonOptions);
        MeadowProject? proj = envelope?.Project;
        if (proj is null || string.IsNullOrWhiteSpace(proj.Name))
        {
            // Support bare project JSON fallback if valid
            proj = JsonSerializer.Deserialize<MeadowProject>(raw, WorkspaceStore.JsonOptions);
        }

        if (proj is null || string.IsNullOrWhiteSpace(proj.Name))
        {
            throw new InvalidOperationException("Selected file is not a valid CozyDo Project Handoff package.");
        }

        SanitizeImportedProjectInPlace(proj, mappedLocalRoot: null);

        string sanitizedJson = JsonSerializer.Serialize(proj, WorkspaceStore.JsonOptions);
        return new ProjectHandoffPreview
        {
            FilePath = dlg.FileName,
            ProjectName = proj.Name,
            Category = proj.Dna?.Category ?? "Imported Project",
            Goal = proj.Dna?.Goal ?? string.Empty,
            TasksCount = proj.Tasks?.Count ?? 0,
            LinksCount = proj.Links?.Count ?? 0,
            RecipesCount = proj.Recipes?.Count ?? 0,
            RequiredApps = envelope?.RequiredApps ?? [],
            PortableProjectJson = sanitizedJson
        };
    }

    public static MeadowProject? FinalizeVerifiedImport(string sanitizedProjectJson, string? mappedLocalRoot)
    {
        var proj = JsonSerializer.Deserialize<MeadowProject>(sanitizedProjectJson, WorkspaceStore.JsonOptions);
        if (proj is null) return null;

        SanitizeImportedProjectInPlace(proj, mappedLocalRoot);
        return proj;
    }

    private static void SanitizeImportedProjectInPlace(MeadowProject proj, string? mappedLocalRoot)
    {
        proj.Dna ??= new ProjectDnaConfig();
        // SECURITY INVARIANT: Never retain executable paths from an external handoff file!
        proj.Dna.MainAppPath = string.Empty;
        proj.Dna.SecondaryApps ??= [];
        foreach (var app in proj.Dna.SecondaryApps)
        {
            app.TargetPath = string.Empty;
            app.IconDataUrl = null;
        }

        string cleanRoot = !string.IsNullOrWhiteSpace(mappedLocalRoot) && Directory.Exists(mappedLocalRoot.Trim())
            ? mappedLocalRoot.Trim()
            : string.Empty;
        proj.Dna.RootFolder = cleanRoot;

        // Allow only http:// and https:// URLs in imported links, inbox clips, recipes, and Chrome tabs
        proj.Links = (proj.Links ?? [])
            .Where(l => WorkspaceStore.IsSyncableHttpUrl(l.Url))
            .ToList();

        proj.Inbox ??= [];
        foreach (var inb in proj.Inbox)
        {
            if (!string.IsNullOrWhiteSpace(inb.Url) && !WorkspaceStore.IsSyncableHttpUrl(inb.Url))
            {
                inb.Url = null;
            }
            if (!string.IsNullOrWhiteSpace(inb.FilePath))
            {
                inb.FilePath = ResolveImportedTokenPath(inb.FilePath, cleanRoot);
            }
        }

        proj.FileRefs ??= [];
        foreach (var f in proj.FileRefs)
        {
            f.Path = ResolveImportedTokenPath(f.Path, cleanRoot);
        }

        proj.Recipes ??= [];
        foreach (var rec in proj.Recipes)
        {
            rec.AppPaths = [];
            rec.Urls = (rec.Urls ?? []).Where(WorkspaceStore.IsSyncableHttpUrl).ToList();
            rec.FolderPaths = (rec.FolderPaths ?? [])
                .Select(fp => ResolveImportedTokenPath(fp, cleanRoot))
                .Where(fp => !string.IsNullOrWhiteSpace(fp))
                .ToList();

            rec.Windows ??= [];
            foreach (var w in rec.Windows)
            {
                w.ExecutablePath = null;
                w.FolderPath = w.FolderPath is not null ? ResolveImportedTokenPath(w.FolderPath, cleanRoot) : null;
            }
        }

        if (proj.ChromeSession is not null)
        {
            proj.ChromeSession.LiveWindowId = null;
            proj.ChromeSession.LastSessionId = null;
            proj.ChromeSession.LastClosedWasTabSession = false;
            proj.ChromeSession.Tabs = (proj.ChromeSession.Tabs ?? [])
                .Where(t => WorkspaceStore.IsSyncableHttpUrl(t.Url))
                .ToList();
        }
    }

    private static string SanitizePathToken(string rawPath, string? projectRoot)
    {
        if (string.IsNullOrWhiteSpace(rawPath)) return string.Empty;
        string trimmed = rawPath.Trim();

        if (!string.IsNullOrWhiteSpace(projectRoot) &&
            trimmed.StartsWith(projectRoot.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            string rel = Path.GetRelativePath(projectRoot.Trim(), trimmed);
            return rel == "." ? "<PROJECT_ROOT>" : $"<PROJECT_ROOT>\\{rel}";
        }

        string userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (!string.IsNullOrWhiteSpace(userProfile) &&
            trimmed.StartsWith(userProfile, StringComparison.OrdinalIgnoreCase))
        {
            string rel = Path.GetRelativePath(userProfile, trimmed);
            return $"<USER_HOME>\\{rel}";
        }

        return Path.GetFileName(trimmed);
    }

    private static string ResolveImportedTokenPath(string tokenPath, string cleanRoot)
    {
        if (string.IsNullOrWhiteSpace(tokenPath)) return string.Empty;
        if (tokenPath.StartsWith("<PROJECT_ROOT>", StringComparison.OrdinalIgnoreCase))
        {
            if (string.IsNullOrWhiteSpace(cleanRoot)) return tokenPath;
            string suffix = tokenPath["<PROJECT_ROOT>".Length..].TrimStart('\\', '/');
            return string.IsNullOrWhiteSpace(suffix) ? cleanRoot : Path.GetFullPath(Path.Combine(cleanRoot, suffix));
        }
        return tokenPath;
    }
}
