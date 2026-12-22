using System.Runtime.InteropServices;
using System.Text;

namespace CozyDo.Host.Native;

internal static class Win32Interop
{
    public const int GWL_EXSTYLE = -20;
    public const int GWLP_HWNDPARENT = -8;

    public const int WS_EX_TOOLWINDOW = 0x00000080;
    public const int WS_EX_APPWINDOW = 0x00040000;
    public const int WS_EX_TOPMOST = 0x00000008;

    public const int WM_WINDOWPOSCHANGING = 0x0046;
    public const int WM_DISPLAYCHANGE = 0x007E;
    public const int WM_SETTINGCHANGE = 0x001A;
    public const int WM_SYSCOMMAND = 0x0112;
    public const int WM_HOTKEY = 0x0312;
    public const int WM_DWMCOLORIZATIONCOLORCHANGED = 0x0320;

    public const int SC_MINIMIZE = 0xF020;
    public const int SW_MAXIMIZE = 3;
    public const int SW_RESTORE = 9;
    public const uint ASFW_ANY = 0xFFFFFFFF;
    public const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
    public const int STD_INPUT_HANDLE = -10;
    public const int STD_OUTPUT_HANDLE = -11;

    public static readonly IntPtr HWND_TOP = IntPtr.Zero;
    public static readonly IntPtr HWND_BOTTOM = new(1);

    public const uint SWP_NOSIZE = 0x0001;
    public const uint SWP_NOMOVE = 0x0002;
    public const uint SWP_NOZORDER = 0x0004;
    public const uint SWP_NOACTIVATE = 0x0010;
    public const uint SWP_SHOWWINDOW = 0x0040;

    public const int DWMWA_DISALLOW_PEEK = 11;
    public const int DWMWA_EXCLUDED_FROM_PEEK = 12;
    public const int DWMWA_CLOAKED = 14;

    public const uint GA_ROOT = 2;
    public const uint GW_HWNDPREV = 3;

    public const uint EVENT_SYSTEM_FOREGROUND = 0x0003;
    public const uint WINEVENT_OUTOFCONTEXT = 0x0000;
    public const uint WINEVENT_SKIPOWNPROCESS = 0x0002;

    public const uint MOD_ALT = 0x0001;
    public const uint MOD_CONTROL = 0x0002;
    public const uint MOD_SHIFT = 0x0004;
    public const uint MOD_WIN = 0x0008;
    public const uint MOD_NOREPEAT = 0x4000;

    public enum QUERY_USER_NOTIFICATION_STATE
    {
        QUNS_NOT_PRESENT = 1,
        QUNS_BUSY = 2,
        QUNS_RUNNING_D3D_FULL_SCREEN = 3,
        QUNS_PRESENTATION_MODE = 4,
        QUNS_ACCEPTS_NOTIFICATIONS = 5,
        QUNS_QUIET_TIME = 6,
        QUNS_APP = 7
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct WINDOWPOS
    {
        public IntPtr hwnd;
        public IntPtr hwndInsertAfter;
        public int x;
        public int y;
        public int cx;
        public int cy;
        public uint flags;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;

        public int Width => Right - Left;
        public int Height => Bottom - Top;
    }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    public delegate void WinEventDelegate(
        IntPtr hWinEventHook,
        uint eventType,
        IntPtr hwnd,
        int idObject,
        int idChild,
        uint dwEventThread,
        uint dwmsEventTime);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string? lpClassName, string? lpWindowName);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindowEx(
        IntPtr parentHandle,
        IntPtr childAfter,
        string? className,
        string? windowTitle);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern IntPtr GetAncestor(IntPtr hwnd, uint gaFlags);

    [DllImport("user32.dll")]
    public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool AllowSetForegroundWindow(uint dwProcessId);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("kernel32.dll")]
    public static extern uint GetCurrentThreadId();

    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern IntPtr GetStdHandle(int nStdHandle);

    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool CloseHandle(IntPtr hObject);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool QueryFullProcessImageNameW(
        IntPtr hProcess,
        uint dwFlags,
        StringBuilder lpExeName,
        ref int lpdwSize);

    public static string? TryGetProcessExecutablePath(uint processId)
    {
        if (processId == 0) return null;
        IntPtr hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, processId);
        if (hProc == IntPtr.Zero) return null;
        try
        {
            var sb = new StringBuilder(1024);
            int size = sb.Capacity;
            return QueryFullProcessImageNameW(hProc, 0, sb, ref size) && size > 0
                ? sb.ToString(0, size)
                : null;
        }
        finally
        {
            _ = CloseHandle(hProc);
        }
    }

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsZoomed(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(
        IntPtr hWnd,
        IntPtr hWndInsertAfter,
        int X,
        int Y,
        int cx,
        int cy,
        uint uFlags);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
    public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")]
    public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern uint RegisterWindowMessage(string lpString);

    [DllImport("user32.dll")]
    public static extern IntPtr SetWinEventHook(
        uint eventMin,
        uint eventMax,
        IntPtr hmodWinEventProc,
        WinEventDelegate lpfnWinEventProc,
        uint idProcess,
        uint idThread,
        uint dwFlags);

    [DllImport("user32.dll")]
    public static extern bool UnhookWinEvent(IntPtr hWinEventHook);

    [DllImport("user32.dll")]
    public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

    [DllImport("user32.dll")]
    public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

    [DllImport("user32.dll")]
    public static extern bool DestroyIcon(IntPtr hIcon);

    [DllImport("dwmapi.dll")]
    public static extern int DwmSetWindowAttribute(
        IntPtr hwnd,
        int dwAttribute,
        ref int pvAttribute,
        int cbAttribute);

    [DllImport("dwmapi.dll")]
    public static extern int DwmGetWindowAttribute(
        IntPtr hwnd,
        int dwAttribute,
        out int pvAttribute,
        int cbAttribute);

    [DllImport("shell32.dll")]
    public static extern int SHQueryUserNotificationState(out QUERY_USER_NOTIFICATION_STATE pquns);

    public static string GetClassNameString(IntPtr hWnd)
    {
        if (hWnd == IntPtr.Zero) return string.Empty;
        var sb = new StringBuilder(256);
        int len = GetClassName(hWnd, sb, sb.Capacity);
        return len > 0 ? sb.ToString(0, len) : string.Empty;
    }

    public static string GetWindowTitleString(IntPtr hWnd)
    {
        if (hWnd == IntPtr.Zero) return string.Empty;
        var sb = new StringBuilder(512);
        int len = GetWindowText(hWnd, sb, sb.Capacity);
        return len > 0 ? sb.ToString(0, len) : string.Empty;
    }

    /// <summary>
    /// Grants Windows 11 foreground activation permission so chrome.exe can raise its window
    /// immediately without merely flashing orange on the taskbar.
    /// </summary>
    public static void GrantForegroundActivation()
    {
        _ = AllowSetForegroundWindow(ASFW_ANY);
    }

    /// <summary>
    /// Brings a matching Chrome window (Chrome_WidgetWin_1) cleanly to the foreground on Windows 11,
    /// unminimizing if needed and bypassing taskbar-flash restrictions when triggered from CozyDo.
    /// </summary>
    public static bool TryFocusChromeWindow(string? activeTabTitleHint = null)
    {
        GrantForegroundActivation();

        IntPtr bestMatch = IntPtr.Zero;
        IntPtr anyChrome = IntPtr.Zero;

        EnumWindows((hWnd, _) =>
        {
            if (!IsWindowVisible(hWnd) || IsWindowCloaked(hWnd)) return true;
            if (GetClassNameString(hWnd) != "Chrome_WidgetWin_1") return true;

            string title = GetWindowTitleString(hWnd);
            if (string.IsNullOrWhiteSpace(title)) return true;
            if (!title.Contains("Chrome", StringComparison.OrdinalIgnoreCase)) return true;

            if (anyChrome == IntPtr.Zero)
            {
                anyChrome = hWnd;
            }

            if (!string.IsNullOrWhiteSpace(activeTabTitleHint) &&
                title.Contains(activeTabTitleHint, StringComparison.OrdinalIgnoreCase))
            {
                bestMatch = hWnd;
                return false;
            }

            return true;
        }, IntPtr.Zero);

        IntPtr target = bestMatch != IntPtr.Zero ? bestMatch : anyChrome;
        if (target == IntPtr.Zero) return false;

        if (IsIconic(target))
        {
            _ = ShowWindow(target, SW_RESTORE);
        }

        if (SetForegroundWindow(target))
        {
            return true;
        }

        IntPtr fg = GetForegroundWindow();
        uint currentThread = GetCurrentThreadId();
        uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out _) : 0;
        bool attached = false;
        try
        {
            if (fgThread != 0 && fgThread != currentThread)
            {
                attached = AttachThreadInput(currentThread, fgThread, true);
            }
            _ = SetForegroundWindow(target);
            return GetForegroundWindow() == target;
        }
        finally
        {
            if (attached)
            {
                _ = AttachThreadInput(currentThread, fgThread, false);
            }
        }
    }

    public static bool IsWindowCloaked(IntPtr hWnd)
    {
        if (DwmGetWindowAttribute(hWnd, DWMWA_CLOAKED, out int cloaked, sizeof(int)) == 0)
        {
            return cloaked != 0;
        }
        return false;
    }

    public static void ApplyDesktopPeekExclusion(IntPtr hWnd)
    {
        int enabled = 1;
        _ = DwmSetWindowAttribute(hWnd, DWMWA_EXCLUDED_FROM_PEEK, ref enabled, sizeof(int));
        _ = DwmSetWindowAttribute(hWnd, DWMWA_DISALLOW_PEEK, ref enabled, sizeof(int));
    }

    /// <summary>
    /// Locates Windows Explorer's SHELLDLL_DefView and its root desktop container
    /// (Progman on Windows 11 24H2-26H2, or a top-level WorkerW when split).
    /// Never sends 0x052C and never mutates Explorer's window hierarchy.
    /// </summary>
    public static (IntPtr DesktopRoot, IntPtr ShellDefView) FindShellDesktopHost()
    {
        IntPtr progman = FindWindow("Progman", null);
        IntPtr defView = IntPtr.Zero;

        if (progman != IntPtr.Zero)
        {
            defView = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (defView != IntPtr.Zero)
            {
                return (progman, defView);
            }
        }

        IntPtr foundRoot = IntPtr.Zero;
        EnumWindows((hWnd, _) =>
        {
            if (GetClassNameString(hWnd) == "WorkerW")
            {
                IntPtr candidate = FindWindowEx(hWnd, IntPtr.Zero, "SHELLDLL_DefView", null);
                if (candidate != IntPtr.Zero)
                {
                    defView = candidate;
                    foundRoot = hWnd;
                    return false;
                }
            }
            return true;
        }, IntPtr.Zero);

        if (foundRoot != IntPtr.Zero)
        {
            return (foundRoot, defView);
        }

        return (progman, defView);
    }

    public static bool IsShellDesktopOrTrayClass(string className)
    {
        return className is "Progman"
            or "WorkerW"
            or "SHELLDLL_DefView"
            or "SysListView32"
            or "Shell_TrayWnd"
            or "Shell_SecondaryTrayWnd"
            or "NotifyIconOverflowWindow"
            or "TopLevelWindowForOverflowXamlIsland"
            or "Windows.UI.Core.CoreWindow"
            or "XamlExplorerHostIslandWindow";
    }
}
