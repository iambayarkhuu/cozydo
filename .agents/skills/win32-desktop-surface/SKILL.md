---
name: win32-desktop-surface
description: >-
  Implements, debugs, and validates CozyDo's C# (.NET 11) multi-monitor Win32 desktop-layer
  host and WebView2 IPC bridge. Use whenever creating or modifying window styles, WndProc
  Z-order handling, Win+D survival, keyboard focus, Explorer file/folder drag-and-drop,
  multi-monitor hot-plugging, occlusion detection, or Explorer restart recovery.
---

# Win32 Multi-Monitor Desktop Surface (`net11.0-windows` + WebView2)

Follow this blueprint so CozyDo behaves strictly as the interactive Windows desktop surface across all monitors without modifying `explorer.exe`.

## 1. Per-Monitor Window Lifecycle (`DisplaySurfaceManager`)

1. Set `<ApplicationHighDpiMode>PerMonitorV2</ApplicationHighDpiMode>` in the `.csproj` (`<UseWindowsForms>true</UseWindowsForms>`, `<TargetFramework>net11.0-windows</TargetFramework>`).
2. Enumerate displays via `Screen.AllScreens` or `EnumDisplayMonitors` + `GetMonitorInfo` (`MONITORINFOEX`).
3. Spawn **one borderless surface window per monitor**, sized strictly to `rcWork` (the monitor's work area, leaving each monitor's taskbar untouched).
4. Listen on a hidden message window (or primary coordinator) for:
   - `WM_DISPLAYCHANGE` and `WM_SETTINGCHANGE` (`wParam == SPI_SETWORKAREA`): reconcile active monitors—create surfaces for newly plugged monitors, dispose surfaces for unplugged monitors, and resize existing surfaces when resolution, DPI, or taskbar bounds change.
   - `RegisterWindowMessage("TaskbarCreated")`: when `explorer.exe` restarts, re-discover `Progman` / `SHELLDLL_DefView`, re-bind ownership/Z-order on every surface, and re-ensure the System Tray icon.

## 2. Window Styles, `Win+D` Survival & Focus-Without-Raise

Apply these exact Win32 configurations to every monitor surface `HWND`:

1. **Styles (`CreateParams` / `SetWindowLongPtr`):**
   - `WS_POPUP | WS_VISIBLE | WS_CLIPCHILDREN` (no border, no caption, no `WS_MINIMIZEBOX` so `Win+M` ignores it).
   - Extended styles: add `WS_EX_TOOLWINDOW` and explicitly clear `WS_EX_APPWINDOW` (hides from Taskbar and `Alt+Tab`).
   - **Never set `WS_EX_NOACTIVATE`**—the window must activate normally when clicked so WebView2 receives native keyboard focus, clipboard shortcuts (`Ctrl+C`/`Ctrl+V`), and IME text input.

2. **DWM Peek Exclusion (`dwmapi.dll`):**
   ```csharp
   int trueVal = 1;
   DwmSetWindowAttribute(hwnd, DWMWA_EXCLUDED_FROM_PEEK /* 12 */, ref trueVal, sizeof(int));
   DwmSetWindowAttribute(hwnd, DWMWA_DISALLOW_PEEK /* 11 */, ref trueVal, sizeof(int));
   ```

3. **Shell Discovery & `Win+D` ("Raised Desktop") Synchronization:**
   - Locate `SHELLDLL_DefView` by checking `FindWindowEx(FindWindow("Progman", null), 0, "SHELLDLL_DefView", null)`, falling back to enumerating top-level `WorkerW` windows.
   - Track whether Windows is currently in **`Win+D` Raised Desktop mode** via `SetWinEventHook(EVENT_SYSTEM_FOREGROUND, ...)`:
     - When foreground switches to `Progman` or the desktop `WorkerW`, mark `isDesktopRaised = true` and bring all CozyDo monitor surfaces immediately above the raised desktop (`SetWindowPos(hwnd, HWND_TOP, ..., SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)`).
     - When foreground switches to any normal user window (neither CozyDo nor `Progman`/`WorkerW`/`Shell_TrayWnd`), mark `isDesktopRaised = false` and push CozyDo surfaces back to `HWND_BOTTOM`.

4. **`WndProc` Z-Order Lock (`WM_WINDOWPOSCHANGING`):**
   - When `!isDesktopRaised`, intercept `WM_WINDOWPOSCHANGING`: if `(pos->flags & SWP_NOZORDER) == 0`, set `pos->hwndInsertAfter = HWND_BOTTOM`.
   - **Why:** Clicking a visible corner of CozyDo next to a half-screen File Explorer window grants CozyDo full keyboard focus (`WM_ACTIVATE` / `CoreWebView2Controller.MoveFocus`) *without* CozyDo jumping in front of File Explorer.

## 3. WebView2 Hosting, Shared State & Non-Destructive File/Folder Drops

1. **Shared Environment & Asset Serving:**
   - Share one `CoreWebView2Environment` user-data folder under `%LocalAppData%\CozyDo\WebView2`.
   - Always map `SetVirtualHostNameToFolderMapping("packs.cozydo.local", PacksDirectory, CoreWebView2HostResourceAccessKind.Allow)` to `%LocalAppData%\CozyDo\Packs` for zero-rebuild local `.glb` animal packs (`PackRegistry.cs`).
   - In Debug/Dev, navigate to `http://localhost:5173/?monitorId=<deviceName>`.
   - In Release, map `SetVirtualHostNameToFolderMapping("cozydo.local", wwwrootPath, CoreWebView2HostResourceAccessKind.Allow)` and navigate to `https://cozydo.local/index.html?monitorId=<deviceName>`.

2. **Live Windows 11 Theme Sync & Native App Icons:**
   - `WindowsThemeService.cs` reads `AppsUseLightTheme` and DWM `AccentColor` (stored in `0xAABBGGRR` ABGR byte order) plus `TimeZoneInfo.TryConvertWindowsIdToIanaId`, broadcasting `theme.sync` live whenever `WM_SETTINGCHANGE` or `WM_DWMCOLORIZATIONCOLORCHANGED` (`0x0320`) fires.
   - `ShellIconExtractor.cs` extracts 40×40 PNG `data:image/png;base64,...` thumbnails via `Icon.ExtractAssociatedIcon` for pinned `.exe`/`.lnk` items in the `Apps` launcher widget.
   - `Win+\` (`Keys.OemPipe`) toggles **Peek Native Windows Desktop** with a 30-second balloon notification cooldown.

2. **State Broadcast Across All Monitors:**
   - All project mutations (`project.upsert`, `note.update`, `task.toggle`, `ref.add`, `ref.open`) go through a single C# `WorkspaceStore` (persisted atomically in `%LocalAppData%\CozyDo\workspace.json` or SQLite) and broadcast `workspace.sync` via `PostWebMessageAsJson` to **every** monitor's `CoreWebView2`.

3. **File & Folder Drag-and-Drop (Reference Only):**
   - Keep `AllowExternalDrop = true` on `WebView2`.
   - In React `onDragOver`: call `e.preventDefault(); e.dataTransfer.dropEffect = 'link';` (displays Windows shortcut badge and prevents browser navigation).
   - In React `onDrop`: call `e.preventDefault()` and pass `e.dataTransfer.files` to:
     ```ts
     window.chrome.webview.postMessageWithAdditionalObjects(
       { type: 'ref.dropFiles', projectId },
       e.dataTransfer.files
     );
     ```
   - In C# `CoreWebView2.WebMessageReceived`: iterate `e.AdditionalObjects.OfType<CoreWebView2File>()`, read `file.Path` (verify both files and directories resolve full disk paths; also expose a native `ref.pickFileOrFolder` command as a 1-click picker), and save only the path reference—never move or copy the file.
   - Open saved paths and URLs via `Process.Start(new ProcessStartInfo(target) { UseShellExecute = true })`.

## 4. Per-Monitor Occlusion Polling (Zero Idle GPU)

Run a lightweight 1-second C# timer checking:
1. `SHQueryUserNotificationState`: if `QUNS_BUSY`, `QUNS_RUNNING_D3D_FULL_SCREEN`, or `QUNS_NOT_PRESENT`, mark **all** monitors occluded.
2. Per monitor: check if any visible, non-minimized, non-cloaked (`DWMWA_CLOAKED == 0`) top-level window on that monitor is maximized (`IsZoomed(otherHwnd)`) or covers >= 95% of `rcWork`.
3. Whenever a monitor's `occluded` boolean changes, send `{"type": "monitor.occlusion", "occluded": true|false}` to that monitor's `CoreWebView2`.

## 5. Mandatory Validation Checklist

Before marking any desktop-host task complete, verify on Windows 11:
1. System Tray icon appears and **Quit CozyDo** cleanly exits, revealing untouched native wallpaper & icons.
2. With normal windows open, pressing `Win+D` immediately reveals CozyDo on all monitors.
3. With File Explorer covering half a monitor, clicking a note on the exposed half of CozyDo lets you type without covering File Explorer.
4. Dragging a local file and a folder from File Explorer drops a reference link, keeps the source file in place, and opens in its default Windows app when clicked.
5. Restarting `explorer.exe` restores CozyDo's desktop Z-order and tray icon with all data intact.
