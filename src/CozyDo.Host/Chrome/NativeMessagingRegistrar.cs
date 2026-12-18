using System.Text.Json;
using Microsoft.Win32;

namespace CozyDo.Host.Chrome;

internal static class NativeMessagingRegistrar
{
    public const string HostName = "com.cozydo.chromebridge";
    public const string PipeName = "CozyDo.ChromeBridge.v1";

    /// <summary>
    /// Deterministic Chrome Extension ID derived from the fixed 2048-bit RSA public "key"
    /// embedded in chrome-extension/manifest.json, ensuring unpacked installs share a
    /// constant ID across all folder paths and machines.
    /// </summary>
    public const string DefaultExtensionId = "kenmapfilccgnlbfkldfbnhmbmgifeal";

    private const string ChromeNativeHostsRegistryKey = @"Software\Google\Chrome\NativeMessagingHosts\" + HostName;
    private const string ChromiumNativeHostsRegistryKey = @"Software\Chromium\NativeMessagingHosts\" + HostName;

    public static bool EnsureRegistered(string storageDirectory)
    {
        try
        {
            string? exePath = Environment.ProcessPath;
            if (string.IsNullOrWhiteSpace(exePath) || !File.Exists(exePath))
            {
                return false;
            }

            Directory.CreateDirectory(storageDirectory);
            var allowedOrigins = BuildAllowedOrigins(storageDirectory);

            var manifest = new
            {
                name = HostName,
                description = "CozyDo 3D Meadow Chrome Window & Tab Bridge",
                path = exePath,
                type = "stdio",
                allowed_origins = allowedOrigins
            };

            string manifestPath = Path.Combine(storageDirectory, $"{HostName}.json");
            string json = JsonSerializer.Serialize(manifest, new JsonSerializerOptions { WriteIndented = true });
            File.WriteAllText(manifestPath, json);

            using (var key = Registry.CurrentUser.CreateSubKey(ChromeNativeHostsRegistryKey, writable: true))
            {
                key?.SetValue(null, manifestPath, RegistryValueKind.String);
            }

            using (var chromiumKey = Registry.CurrentUser.CreateSubKey(ChromiumNativeHostsRegistryKey, writable: true))
            {
                chromiumKey?.SetValue(null, manifestPath, RegistryValueKind.String);
            }

            return true;
        }
        catch
        {
            return false;
        }
    }

    public static bool IsRegistered()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(ChromeNativeHostsRegistryKey, writable: false);
            string? manifestPath = key?.GetValue(null) as string;
            return !string.IsNullOrWhiteSpace(manifestPath) && File.Exists(manifestPath);
        }
        catch
        {
            return false;
        }
    }

    public static string ResolveExtensionDirectory()
    {
        string baseDir = AppContext.BaseDirectory;

        // 1. Installed / published layout: <AppDir>\chrome-extension
        string bundled = Path.Combine(baseDir, "chrome-extension");
        if (Directory.Exists(bundled)) return bundled;

        // 2. Repo dev/build layout: src\CozyDo.Host\bin\<Config>\net11.0-windows -> ..\..\..\..\..\chrome-extension
        string? cursor = baseDir.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        for (int i = 0; i < 6 && !string.IsNullOrWhiteSpace(cursor); i++)
        {
            string candidate = Path.Combine(cursor, "chrome-extension");
            if (Directory.Exists(candidate)) return Path.GetFullPath(candidate);
            cursor = Path.GetDirectoryName(cursor);
        }

        return bundled;
    }

    public static string? TryFindChromeExecutable()
    {
        string[] regPaths =
        [
            @"Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe"
        ];

        foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            foreach (string sub in regPaths)
            {
                try
                {
                    using var key = root.OpenSubKey(sub, writable: false);
                    string? val = key?.GetValue(null) as string;
                    if (!string.IsNullOrWhiteSpace(val))
                    {
                        string cleaned = val.Trim('"');
                        if (File.Exists(cleaned)) return cleaned;
                    }
                }
                catch
                {
                    // Ignore registry lookup errors
                }
            }
        }

        string[] diskCandidates =
        [
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe")
        ];

        return diskCandidates.FirstOrDefault(File.Exists);
    }

    private static List<string> BuildAllowedOrigins(string storageDirectory)
    {
        var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            DefaultExtensionId
        };

        string extraPath = Path.Combine(storageDirectory, "chrome-extension-ids.txt");
        if (File.Exists(extraPath))
        {
            try
            {
                foreach (string line in File.ReadAllLines(extraPath))
                {
                    string trimmed = line.Trim();
                    if (trimmed.Length == 32 && trimmed.All(char.IsLetter))
                    {
                        ids.Add(trimmed.ToLowerInvariant());
                    }
                }
            }
            catch
            {
                // Ignore custom ID file read failures
            }
        }

        return ids.Select(id => $"chrome-extension://{id.ToLowerInvariant()}/").ToList();
    }
}
