using System.Diagnostics;
using CozyDo.Host.Data;
using CozyDo.Host.Native;

namespace CozyDo.Host.Desktop;

/// <summary>
/// Captures open desktop application window bounds per monitor and safely launches/restores
/// project workspaces and Workspace Recipes without executing arbitrary shell commands.
/// </summary>
internal static class WindowLayoutService
{
    private static readonly HashSet<string> AllowedExecutableExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".exe", ".lnk", ".appref-ms"
    };

    public static List<SavedWindowPlacement> CaptureOpenWindows(Func<IntPtr, bool> isCozyDoSurface)
    {
        var results = new List<SavedWindowPlacement>();
        uint ownPid = (uint)Environment.ProcessId;

        Win32Interop.EnumWindows((hWnd, _) =>
        {
            if (isCozyDoSurface(hWnd)) return true;
            if (!Win32Interop.IsWindowVisible(hWnd) || Win32Interop.IsWindowCloaked(hWnd)) return true;

            string cls = Win32Interop.GetClassNameString(hWnd);
            if (Win32Interop.IsShellDesktopOrTrayClass(cls)) return true;

            long exStyle = Win32Interop.GetWindowLongPtr(hWnd, Win32Interop.GWL_EXSTYLE).ToInt64();
            bool isToolWindow = (exStyle & Win32Interop.WS_EX_TOOLWINDOW) != 0;
            bool isAppWindow = (exStyle & Win32Interop.WS_EX_APPWINDOW) != 0;
            if (isToolWindow && !isAppWindow) return true;

            string title = Win32Interop.GetWindowTitleString(hWnd).Trim();
            if (string.IsNullOrWhiteSpace(title)) return true;

            Win32Interop.GetWindowThreadProcessId(hWnd, out uint pid);
            if (pid == 0 || pid == ownPid) return true;

            if (!Win32Interop.GetWindowRect(hWnd, out var rect)) return true;
            if (rect.Width < 120 || rect.Height < 90) return true;

            string? exePath = Win32Interop.TryGetProcessExecutablePath(pid);
            string appName = !string.IsNullOrWhiteSpace(exePath)
                ? Path.GetFileNameWithoutExtension(exePath)
                : cls;

            // Skip background Windows UWP host shells without a real user window
            if (string.Equals(appName, "TextInputHost", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(appName, "SearchHost", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(appName, "StartMenuExperienceHost", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            Screen screen = Screen.FromHandle(hWnd);
            bool isMax = Win32Interop.IsZoomed(hWnd);
            bool isMin = Win32Interop.IsIconic(hWnd);

            int left = isMin ? screen.WorkingArea.Left + 60 : rect.Left;
            int top = isMin ? screen.WorkingArea.Top + 50 : rect.Top;
            int width = isMin ? Math.Min(1280, screen.WorkingArea.Width - 120) : rect.Width;
            int height = isMin ? Math.Min(820, screen.WorkingArea.Height - 100) : rect.Height;

            results.Add(new SavedWindowPlacement
            {
                AppName = appName,
                ExecutablePath = exePath,
                WindowTitle = title,
                Left = left,
                Top = top,
                Width = width,
                Height = height,
                IsMaximized = isMax,
                MonitorDeviceName = screen.DeviceName,
                Enabled = true
            });

            return true;
        }, IntPtr.Zero);

        return results;
    }

    public static async Task<string> LaunchProjectOrRecipeAsync(
        MeadowProject project,
        WorkspaceRecipe? recipe,
        DesktopCoordinator coordinator,
        Func<IntPtr, bool> isCozyDoSurface)
    {
        coordinator.PrepareForExternalWindowActivation();

        int launchedApps = 0;
        int openedFolders = 0;
        int arrangedWindows = 0;

        var appPaths = new List<string>();
        var folderPaths = new List<string>();
        var urls = new List<string>();
        bool openChrome = true;
        List<SavedWindowPlacement> placements = [];

        if (recipe is not null)
        {
            appPaths.AddRange(recipe.AppPaths);
            folderPaths.AddRange(recipe.FolderPaths);
            urls.AddRange(recipe.Urls.Where(WorkspaceStore.IsSyncableHttpUrl));
            openChrome = recipe.OpenChromeSession;
            placements = recipe.Windows.Where(w => w.Enabled).ToList();
        }
        else
        {
            if (!string.IsNullOrWhiteSpace(project.Dna.MainAppPath))
            {
                appPaths.Add(project.Dna.MainAppPath);
            }
            appPaths.AddRange(project.Dna.SecondaryApps.Select(a => a.TargetPath));

            if (!string.IsNullOrWhiteSpace(project.Dna.RootFolder))
            {
                folderPaths.Add(project.Dna.RootFolder);
            }
            folderPaths.AddRange(project.FileRefs.Where(f => f.IsDirectory).Take(3).Select(f => f.Path));

            var defaultRecipe = !string.IsNullOrWhiteSpace(project.Dna.DefaultRecipeId)
                ? project.Recipes.FirstOrDefault(r => r.Id == project.Dna.DefaultRecipeId)
                : project.Recipes.FirstOrDefault();
            if (defaultRecipe is not null)
            {
                placements = defaultRecipe.Windows.Where(w => w.Enabled).ToList();
            }
        }

        // 1. Safely launch verified local applications (only if not already running)
        var runningExePaths = CollectRunningUserWindowExecutables(isCozyDoSurface);
        foreach (string rawApp in appPaths.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            if (TryLaunchVerifiedAppIfNotRunning(rawApp, runningExePaths))
            {
                launchedApps++;
            }
        }

        // Also launch any saved window placement executables that aren't open yet (skipping explorer/chrome which are handled cleanly below)
        foreach (var wp in placements)
        {
            if (string.IsNullOrWhiteSpace(wp.ExecutablePath)) continue;
            string exeName = Path.GetFileNameWithoutExtension(wp.ExecutablePath);
            if (exeName.Equals("explorer", StringComparison.OrdinalIgnoreCase) ||
                exeName.Equals("chrome", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }
            if (TryLaunchVerifiedAppIfNotRunning(wp.ExecutablePath, runningExePaths))
            {
                launchedApps++;
                runningExePaths.Add(wp.ExecutablePath);
            }
        }

        // 2. Open existing project folders in File Explorer
        foreach (string rawFolder in folderPaths.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            string folder = rawFolder.Trim();
            if (!string.IsNullOrWhiteSpace(folder) && Directory.Exists(folder))
            {
                try
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = "explorer.exe",
                        Arguments = $"\"{folder}\"",
                        UseShellExecute = true
                    });
                    openedFolders++;
                }
                catch
                {
                    // Ignore explorer launch errors
                }
            }
        }

        // 3. Open or restore attached Chrome window (with optional recipe URLs or project browser profile)
        if (openChrome &&
            (project.ChromeSession?.IsAttached == true ||
             project.Links.Count > 0 ||
             urls.Count > 0))
        {
            coordinator.ChromeBridge.OpenOrRestoreWindow(
                project.Id,
                project.Dna.BrowserProfile,
                urls);
        }

        // 4. Restore saved window bounds across connected monitors
        if (placements.Count > 0)
        {
            if (launchedApps > 0)
            {
                await Task.Delay(950);
            }
            arrangedWindows = ApplyWindowPlacements(placements, isCozyDoSurface);
        }

        string label = recipe is not null ? $"\"{recipe.Name}\"" : $"\"{project.Name}\" workspace";
        coordinator.Store.AppendMemory(
            project.Id,
            "launch",
            $"Opened {label}",
            $"Apps: {launchedApps}, Folders: {openedFolders}, Windows arranged: {arrangedWindows}");

        return $"Opened {label} ({launchedApps} app{(launchedApps == 1 ? "" : "s")}, {openedFolders} folder{(openedFolders == 1 ? "" : "s")}{(arrangedWindows > 0 ? $", {arrangedWindows} window{(arrangedWindows == 1 ? "" : "s")} positioned" : "")})";
    }

    private static bool TryLaunchVerifiedAppIfNotRunning(string rawPath, HashSet<string> runningExePaths)
    {
        if (string.IsNullOrWhiteSpace(rawPath)) return false;
        string fullPath = rawPath.Trim();

        // Security check: never launch UNC remote binaries or disallowed file extensions automatically
        if (fullPath.StartsWith(@"\\", StringComparison.Ordinal)) return false;
        string ext = Path.GetExtension(fullPath);
        if (!AllowedExecutableExtensions.Contains(ext)) return false;
        if (!File.Exists(fullPath)) return false;

        if (runningExePaths.Contains(fullPath)) return false;

        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = fullPath,
                UseShellExecute = true
            });
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static HashSet<string> CollectRunningUserWindowExecutables(Func<IntPtr, bool> isCozyDoSurface)
    {
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        Win32Interop.EnumWindows((hWnd, _) =>
        {
            if (isCozyDoSurface(hWnd) || !Win32Interop.IsWindowVisible(hWnd)) return true;
            Win32Interop.GetWindowThreadProcessId(hWnd, out uint pid);
            string? exe = Win32Interop.TryGetProcessExecutablePath(pid);
            if (!string.IsNullOrWhiteSpace(exe))
            {
                set.Add(exe);
            }
            return true;
        }, IntPtr.Zero);
        return set;
    }

    private static int ApplyWindowPlacements(
        List<SavedWindowPlacement> placements,
        Func<IntPtr, bool> isCozyDoSurface)
    {
        var liveWindows = new List<(IntPtr Hwnd, string? ExePath, string AppName, string Title)>();
        uint ownPid = (uint)Environment.ProcessId;

        Win32Interop.EnumWindows((hWnd, _) =>
        {
            if (isCozyDoSurface(hWnd)) return true;
            if (!Win32Interop.IsWindowVisible(hWnd) || Win32Interop.IsWindowCloaked(hWnd)) return true;
            string cls = Win32Interop.GetClassNameString(hWnd);
            if (Win32Interop.IsShellDesktopOrTrayClass(cls)) return true;

            Win32Interop.GetWindowThreadProcessId(hWnd, out uint pid);
            if (pid == 0 || pid == ownPid) return true;

            string title = Win32Interop.GetWindowTitleString(hWnd);
            if (string.IsNullOrWhiteSpace(title)) return true;

            string? exe = Win32Interop.TryGetProcessExecutablePath(pid);
            string appName = !string.IsNullOrWhiteSpace(exe) ? Path.GetFileNameWithoutExtension(exe) : string.Empty;
            liveWindows.Add((hWnd, exe, appName, title));
            return true;
        }, IntPtr.Zero);

        var usedHwnds = new HashSet<IntPtr>();
        int positioned = 0;

        foreach (var wp in placements)
        {
            var match = liveWindows.FirstOrDefault(lw =>
                !usedHwnds.Contains(lw.Hwnd) &&
                ((!string.IsNullOrWhiteSpace(wp.ExecutablePath) &&
                  string.Equals(lw.ExePath, wp.ExecutablePath, StringComparison.OrdinalIgnoreCase)) ||
                 (!string.IsNullOrWhiteSpace(wp.AppName) &&
                  string.Equals(lw.AppName, wp.AppName, StringComparison.OrdinalIgnoreCase))));

            if (match.Hwnd == IntPtr.Zero) continue;
            usedHwnds.Add(match.Hwnd);

            Rectangle clamped = ClampRectToConnectedMonitors(wp);
            _ = Win32Interop.ShowWindow(match.Hwnd, Win32Interop.SW_RESTORE);
            _ = Win32Interop.SetWindowPos(
                match.Hwnd,
                Win32Interop.HWND_TOP,
                clamped.Left,
                clamped.Top,
                clamped.Width,
                clamped.Height,
                Win32Interop.SWP_SHOWWINDOW);

            if (wp.IsMaximized)
            {
                _ = Win32Interop.ShowWindow(match.Hwnd, Win32Interop.SW_MAXIMIZE);
            }
            positioned++;
        }

        return positioned;
    }

    private static Rectangle ClampRectToConnectedMonitors(SavedWindowPlacement wp)
    {
        Screen[] screens = Screen.AllScreens;
        Screen targetScreen = (!string.IsNullOrWhiteSpace(wp.MonitorDeviceName)
                                  ? screens.FirstOrDefault(s => string.Equals(s.DeviceName, wp.MonitorDeviceName, StringComparison.OrdinalIgnoreCase))
                                  : null)
                              ?? Screen.FromPoint(new Point(wp.Left + 40, wp.Top + 40))
                              ?? screens.FirstOrDefault(s => s.Primary)
                              ?? screens[0];

        Rectangle work = targetScreen.WorkingArea;
        int w = Math.Clamp(wp.Width > 120 ? wp.Width : 1200, 320, work.Width);
        int h = Math.Clamp(wp.Height > 90 ? wp.Height : 800, 240, work.Height);
        int x = Math.Clamp(wp.Left, work.Left, Math.Max(work.Left, work.Right - w));
        int y = Math.Clamp(wp.Top, work.Top, Math.Max(work.Top, work.Bottom - h));
        return new Rectangle(x, y, w, h);
    }
}
