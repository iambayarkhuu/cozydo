using System.Text;

namespace CozyDo.Host.Data;

public sealed class DirectoryEntrySummary
{
    public string Name { get; set; } = string.Empty;
    public bool IsDirectory { get; set; }
    public long SizeBytes { get; set; }
}

public sealed class FilePreviewPayload
{
    public string Path { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Kind { get; set; } = "binary"; // "text" | "image" | "directory" | "binary" | "missing" | "error"
    public string Provider { get; set; } = "local";
    public string SyncState { get; set; } = "local";
    public long SizeBytes { get; set; }
    public string? LastModifiedUtc { get; set; }
    public string? TextContent { get; set; }
    public string? ImageDataUrl { get; set; }
    public List<DirectoryEntrySummary>? DirectoryEntries { get; set; }
    public bool Truncated { get; set; }
    public string? Message { get; set; }
}

public sealed class RecentFolderFileItem
{
    public string Name { get; set; } = string.Empty;
    public string Path { get; set; } = string.Empty;
    public string RelativePath { get; set; } = string.Empty;
    public string LastModifiedUtc { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string Source { get; set; } = "root"; // "root" | "downloads"
}

/// <summary>
/// Read-only, cloud-placeholder-safe file inspector for CozyDo.
/// Detects OneDrive / Google Drive / Dropbox / iCloud / UNC NAS sync states without forcing
/// unwanted cloud hydration, generates safe plain-text/image/folder previews, and scans
/// project root directories for recently modified files.
/// </summary>
internal static class FileInspectorService
{
    private const int MaxTextPreviewBytes = 128 * 1024; // 128 KB
    private const int MaxImagePreviewBytes = 6 * 1024 * 1024; // 6 MB
    private const int FileAttributeRecallOnOpen = 0x00040000;
    private const int FileAttributeRecallOnDataAccess = 0x00400000;

    private static readonly HashSet<string> TextExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".txt", ".md", ".markdown", ".json", ".jsonc", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
        ".cs", ".csproj", ".sln", ".slnx", ".py", ".rs", ".go", ".java", ".kt", ".c", ".cpp", ".h", ".hpp",
        ".shader", ".hlsl", ".glsl", ".cginc", ".uss", ".uxml", ".asmdef",
        ".css", ".scss", ".html", ".htm", ".xml", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf", ".env.example",
        ".ps1", ".sh", ".sql", ".graphql", ".csv", ".tsv", ".log", ".iss", ".gitignore", ".gitattributes"
    };

    private static readonly Dictionary<string, string> ImageMimeByExt = new(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".webp"] = "image/webp",
        [".gif"] = "image/gif",
        [".bmp"] = "image/bmp",
        [".ico"] = "image/x-icon",
        [".svg"] = "image/svg+xml"
    };

    private static readonly HashSet<string> SkippedDirectoryNames = new(StringComparer.OrdinalIgnoreCase)
    {
        ".git", ".svn", ".hg", ".vs", ".idea", "node_modules", "bin", "obj",
        "Library", "Temp", "Logs", "UserSettings", "MemoryCaptures", "dist", "staging", "Packages"
    };

    public static void EnrichFileRefs(IEnumerable<ProjectFileRef>? refs)
    {
        if (refs is null) return;
        foreach (var r in refs)
        {
            EnrichSingleFileRef(r);
        }
    }

    public static void EnrichSingleFileRef(ProjectFileRef fileRef)
    {
        if (fileRef is null || string.IsNullOrWhiteSpace(fileRef.Path)) return;

        string path = fileRef.Path.Trim();
        fileRef.Provider = DetectProvider(path);

        try
        {
            if (Directory.Exists(path))
            {
                fileRef.IsDirectory = true;
                var di = new DirectoryInfo(path);
                fileRef.SyncState = fileRef.Provider == "local" ? "local" : "synced";
                fileRef.LastModifiedUtc = di.LastWriteTimeUtc.ToString("O");
                return;
            }

            if (File.Exists(path))
            {
                fileRef.IsDirectory = false;
                var fi = new FileInfo(path);
                bool cloudOnly = IsCloudPlaceholderAttributes(fi.Attributes);
                fileRef.SyncState = cloudOnly
                    ? "cloud-only"
                    : (fileRef.Provider == "local" ? "local" : "synced");
                fileRef.SizeBytes = fi.Length;
                fileRef.LastModifiedUtc = fi.LastWriteTimeUtc.ToString("O");
                return;
            }

            fileRef.SyncState = "missing";
        }
        catch
        {
            fileRef.SyncState = "missing";
        }
    }

    public static string DetectProvider(string path)
    {
        if (string.IsNullOrWhiteSpace(path)) return "local";
        if (path.StartsWith(@"\\", StringComparison.Ordinal)) return "network";

        if (path.Contains(@"\OneDrive", StringComparison.OrdinalIgnoreCase)) return "onedrive";
        if (path.Contains(@"\Google Drive", StringComparison.OrdinalIgnoreCase) ||
            path.Contains(@"\My Drive", StringComparison.OrdinalIgnoreCase)) return "gdrive";
        if (path.Contains(@"\Dropbox", StringComparison.OrdinalIgnoreCase)) return "dropbox";
        if (path.Contains(@"\iCloudDrive", StringComparison.OrdinalIgnoreCase)) return "icloud";

        try
        {
            string? root = Path.GetPathRoot(path);
            if (!string.IsNullOrWhiteSpace(root))
            {
                var drive = new DriveInfo(root);
                if (drive.DriveType == DriveType.Network) return "network";
            }
        }
        catch
        {
            // Ignore drive check errors
        }

        return "local";
    }

    public static FilePreviewPayload BuildSafePreview(string rawPath)
    {
        string path = rawPath?.Trim() ?? string.Empty;
        string name = Path.GetFileName(path.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));
        if (string.IsNullOrWhiteSpace(name)) name = path;

        string provider = DetectProvider(path);

        try
        {
            if (Directory.Exists(path))
            {
                var di = new DirectoryInfo(path);
                var entries = di.EnumerateFileSystemInfos()
                    .OrderByDescending(e => (e.Attributes & FileAttributes.Directory) != 0)
                    .ThenBy(e => e.Name, StringComparer.OrdinalIgnoreCase)
                    .Take(60)
                    .Select(e => new DirectoryEntrySummary
                    {
                        Name = e.Name,
                        IsDirectory = e is DirectoryInfo,
                        SizeBytes = e is FileInfo fi ? fi.Length : 0
                    })
                    .ToList();

                return new FilePreviewPayload
                {
                    Path = path,
                    Name = name,
                    Kind = "directory",
                    Provider = provider,
                    SyncState = provider == "local" ? "local" : "synced",
                    LastModifiedUtc = di.LastWriteTimeUtc.ToString("O"),
                    DirectoryEntries = entries,
                    Truncated = entries.Count == 60
                };
            }

            if (!File.Exists(path))
            {
                return new FilePreviewPayload
                {
                    Path = path,
                    Name = name,
                    Kind = "missing",
                    Provider = provider,
                    SyncState = "missing",
                    Message = "File not found on disk (it may have been moved, renamed, or lives on an unmounted drive)."
                };
            }

            var fileInfo = new FileInfo(path);
            bool cloudOnly = IsCloudPlaceholderAttributes(fileInfo.Attributes);
            string syncState = cloudOnly ? "cloud-only" : (provider == "local" ? "local" : "synced");

            // Never force-download unhydrated cloud-only files during a lightweight preview!
            if (cloudOnly)
            {
                return new FilePreviewPayload
                {
                    Path = path,
                    Name = name,
                    Kind = "binary",
                    Provider = provider,
                    SyncState = "cloud-only",
                    SizeBytes = fileInfo.Length,
                    LastModifiedUtc = fileInfo.LastWriteTimeUtc.ToString("O"),
                    Message = "Cloud online-only file. Click \"Open in Default App\" to stream or download on demand."
                };
            }

            string ext = Path.GetExtension(path);

            // Safe Image Preview (via <img> data URL — scripts inside SVGs cannot execute inside <img>)
            if (ImageMimeByExt.TryGetValue(ext, out string? mime) && fileInfo.Length <= MaxImagePreviewBytes)
            {
                byte[] bytes = ReadBytesNonLocking(path, (int)fileInfo.Length);
                string b64 = Convert.ToBase64String(bytes);
                return new FilePreviewPayload
                {
                    Path = path,
                    Name = name,
                    Kind = "image",
                    Provider = provider,
                    SyncState = syncState,
                    SizeBytes = fileInfo.Length,
                    LastModifiedUtc = fileInfo.LastWriteTimeUtc.ToString("O"),
                    ImageDataUrl = $"data:{mime};base64,{b64}"
                };
            }

            // Safe Plain-Text / Code Preview
            bool knownText = TextExtensions.Contains(ext);
            if (knownText || fileInfo.Length <= 64 * 1024)
            {
                int toRead = (int)Math.Min(fileInfo.Length, MaxTextPreviewBytes);
                byte[] sample = ReadBytesNonLocking(path, toRead);
                bool looksBinary = !knownText && sample.Take(Math.Min(sample.Length, 2048)).Any(b => b == 0);

                if (!looksBinary)
                {
                    string text = Encoding.UTF8.GetString(sample).Replace("\0", string.Empty);
                    return new FilePreviewPayload
                    {
                        Path = path,
                        Name = name,
                        Kind = "text",
                        Provider = provider,
                        SyncState = syncState,
                        SizeBytes = fileInfo.Length,
                        LastModifiedUtc = fileInfo.LastWriteTimeUtc.ToString("O"),
                        TextContent = text,
                        Truncated = fileInfo.Length > MaxTextPreviewBytes
                    };
                }
            }

            return new FilePreviewPayload
            {
                Path = path,
                Name = name,
                Kind = "binary",
                Provider = provider,
                SyncState = syncState,
                SizeBytes = fileInfo.Length,
                LastModifiedUtc = fileInfo.LastWriteTimeUtc.ToString("O"),
                Message = "Binary or rich asset file. Open in its native Windows application to view or edit."
            };
        }
        catch (Exception ex)
        {
            return new FilePreviewPayload
            {
                Path = path,
                Name = name,
                Kind = "error",
                Provider = provider,
                SyncState = "missing",
                Message = $"Preview unavailable: {ex.Message}"
            };
        }
    }

    public static List<RecentFolderFileItem> ScanRecentFiles(string? rootFolder, bool includeRecentDownloads)
    {
        var results = new List<RecentFolderFileItem>();

        if (!string.IsNullOrWhiteSpace(rootFolder) && Directory.Exists(rootFolder))
        {
            var candidates = new List<FileInfo>();
            int inspected = 0;
            CollectRecentFilesBounded(new DirectoryInfo(rootFolder), depth: 0, maxDepth: 4, ref inspected, maxFiles: 1400, candidates);

            foreach (var fi in candidates.OrderByDescending(f => f.LastWriteTimeUtc).Take(14))
            {
                results.Add(new RecentFolderFileItem
                {
                    Name = fi.Name,
                    Path = fi.FullName,
                    RelativePath = Path.GetRelativePath(rootFolder, fi.FullName),
                    LastModifiedUtc = fi.LastWriteTimeUtc.ToString("O"),
                    SizeBytes = fi.Length,
                    Source = "root"
                });
            }
        }

        if (includeRecentDownloads)
        {
            try
            {
                string downloadsDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
                    "Downloads");
                if (Directory.Exists(downloadsDir))
                {
                    DateTime cutoff = DateTime.UtcNow.AddHours(-48);
                    var dlFiles = new DirectoryInfo(downloadsDir)
                        .EnumerateFiles()
                        .Where(f => !f.Name.EndsWith(".crdownload", StringComparison.OrdinalIgnoreCase) &&
                                    !f.Name.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase) &&
                                    f.LastWriteTimeUtc >= cutoff)
                        .OrderByDescending(f => f.LastWriteTimeUtc)
                        .Take(6);

                    foreach (var fi in dlFiles)
                    {
                        results.Add(new RecentFolderFileItem
                        {
                            Name = fi.Name,
                            Path = fi.FullName,
                            RelativePath = "Downloads\\" + fi.Name,
                            LastModifiedUtc = fi.LastWriteTimeUtc.ToString("O"),
                            SizeBytes = fi.Length,
                            Source = "downloads"
                        });
                    }
                }
            }
            catch
            {
                // Ignore Downloads folder read failures
            }
        }

        return results;
    }

    private static void CollectRecentFilesBounded(
        DirectoryInfo dir,
        int depth,
        int maxDepth,
        ref int inspected,
        int maxFiles,
        List<FileInfo> sink)
    {
        if (depth > maxDepth || inspected >= maxFiles) return;

        try
        {
            foreach (var fi in dir.EnumerateFiles())
            {
                if (fi.Name.StartsWith('.')) continue;
                sink.Add(fi);
                if (++inspected >= maxFiles) return;
            }

            if (depth == maxDepth) return;

            foreach (var sub in dir.EnumerateDirectories())
            {
                if (sub.Name.StartsWith('.') || SkippedDirectoryNames.Contains(sub.Name)) continue;
                if ((sub.Attributes & FileAttributes.ReparsePoint) != 0 && IsCloudPlaceholderAttributes(sub.Attributes)) continue;
                CollectRecentFilesBounded(sub, depth + 1, maxDepth, ref inspected, maxFiles, sink);
                if (inspected >= maxFiles) return;
            }
        }
        catch
        {
            // Skip directories with restricted permissions
        }
    }

    private static bool IsCloudPlaceholderAttributes(FileAttributes attrs)
    {
        int raw = (int)attrs;
        return (attrs & FileAttributes.Offline) != 0 ||
               (raw & FileAttributeRecallOnOpen) != 0 ||
               (raw & FileAttributeRecallOnDataAccess) != 0;
    }

    private static byte[] ReadBytesNonLocking(string path, int count)
    {
        using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        byte[] buffer = new byte[count];
        int offset = 0;
        while (offset < count)
        {
            int read = fs.Read(buffer, offset, count - offset);
            if (read <= 0) break;
            offset += read;
        }
        return offset == count ? buffer : buffer[..offset];
    }
}
