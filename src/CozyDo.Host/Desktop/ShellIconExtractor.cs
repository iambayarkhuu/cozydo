using System.Collections.Concurrent;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using CozyDo.Host.Data;

namespace CozyDo.Host.Desktop;

internal static class ShellIconExtractor
{
    private static readonly ConcurrentDictionary<string, string?> IconCache = new(StringComparer.OrdinalIgnoreCase);

    public static string? GetIconDataUrl(string targetPath)
    {
        if (string.IsNullOrWhiteSpace(targetPath)) return null;
        if (IconCache.TryGetValue(targetPath, out string? cached)) return cached;

        string? dataUrl = ExtractPngDataUrl(targetPath);
        IconCache[targetPath] = dataUrl;
        return dataUrl;
    }

    private static string? ExtractPngDataUrl(string rawPath)
    {
        try
        {
            string resolved = ResolveExecutableOrFile(rawPath);
            if (!File.Exists(resolved)) return null;

            using Icon? ico = Icon.ExtractAssociatedIcon(resolved);
            if (ico is null) return null;

            using var bmp = new Bitmap(40, 40, PixelFormat.Format32bppArgb);
            using (var g = Graphics.FromImage(bmp))
            {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);
                using var srcBmp = ico.ToBitmap();
                g.DrawImage(srcBmp, new Rectangle(0, 0, 40, 40));
            }

            using var ms = new MemoryStream();
            bmp.Save(ms, ImageFormat.Png);
            return $"data:image/png;base64,{Convert.ToBase64String(ms.ToArray())}";
        }
        catch
        {
            return null;
        }
    }

    private static string ResolveExecutableOrFile(string path)
    {
        if (File.Exists(path)) return path;

        // Resolve bare system executables like "explorer.exe" or "notepad.exe"
        string winDir = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        string sysCandidate = Path.Combine(winDir, path);
        if (File.Exists(sysCandidate)) return sysCandidate;

        string sys32Candidate = Path.Combine(Environment.SystemDirectory, path);
        if (File.Exists(sys32Candidate)) return sys32Candidate;

        return path;
    }

    public static List<PinnedAppItem> DiscoverDefaultPinnedApps()
    {
        string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string progFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string progFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        string winDir = Environment.GetFolderPath(Environment.SpecialFolder.Windows);

        var candidates = new (string Name, string[] Paths)[]
        {
            ("VS Code", [
                Path.Combine(localApp, "Programs", "Microsoft VS Code", "Code.exe"),
                Path.Combine(progFiles, "Microsoft VS Code", "Code.exe")
            ]),
            ("Chrome", [
                Path.Combine(progFiles, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(progFilesX86, "Google", "Chrome", "Application", "chrome.exe")
            ]),
            ("Edge", [
                Path.Combine(progFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(progFiles, "Microsoft", "Edge", "Application", "msedge.exe")
            ]),
            ("Discord", [
                Path.Combine(localApp, "Discord", "Update.exe")
            ]),
            ("Unity Hub", [
                Path.Combine(progFiles, "Unity Hub", "Unity Hub.exe")
            ]),
            ("Notion", [
                Path.Combine(localApp, "Programs", "Notion", "Notion.exe")
            ]),
            ("Explorer", [
                Path.Combine(winDir, "explorer.exe")
            ]),
            ("Notepad", [
                Path.Combine(Environment.SystemDirectory, "notepad.exe"),
                Path.Combine(winDir, "notepad.exe")
            ])
        };

        var result = new List<PinnedAppItem>();
        foreach (var (name, paths) in candidates)
        {
            string? found = paths.FirstOrDefault(File.Exists);
            if (found is null) continue;

            // Avoid adding both Chrome and Edge by default if we already have 6 items
            if (result.Count >= 6) break;

            result.Add(new PinnedAppItem
            {
                Id = $"app-{Guid.NewGuid():N}"[..10],
                Name = name,
                TargetPath = found,
                IconDataUrl = GetIconDataUrl(found)
            });
        }

        return result;
    }

    public static void PopulateMissingIcons(IEnumerable<PinnedAppItem> apps)
    {
        foreach (var app in apps)
        {
            if (string.IsNullOrWhiteSpace(app.IconDataUrl) && !string.IsNullOrWhiteSpace(app.TargetPath))
            {
                app.IconDataUrl = GetIconDataUrl(app.TargetPath);
            }
        }
    }
}
