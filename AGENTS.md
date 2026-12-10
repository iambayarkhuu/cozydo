# CozyDo — Workspace Rules & Architectural Invariants

CozyDo is an interactive, cozy **3D Meadow project workspace** for Windows 11 that occupies **only the desktop surface** (revealed via `Win+D` or minimizing windows) across **all connected monitors**, without replacing `explorer.exe` or altering the Windows Start menu, taskbar, system tray, or normal window switching.

## Tech Stack
- **Native Host:** C# on **.NET 11** (`net11.0-windows`), Win32 P/Invoke + `Microsoft.Web.WebView2`
- **Frontend & 3D Meadow:** TypeScript, Vite, React, **Three.js / React Three Fiber (`@react-three/fiber`, `@react-three/drei`)**
- **Persistence:** Local-first storage (`%LocalAppData%\CozyDo`) storing project metadata, notes, tasks, URLs, and non-destructive file/folder path references.

## Non-Negotiable OS & Safety Invariants

1. **Never Modify or Replace `explorer.exe`:**
   - Never alter `HKLM`/`HKCU` `Winlogon\Shell`, never kill Explorer permanently, and never modify user wallpaper or desktop icon registry settings destructively.
   - Exiting CozyDo must leave the user's original Windows wallpaper, desktop icons, and taskbar 100% untouched.

2. **Always Provide an Emergency Exit:**
   - Every runnable desktop build MUST register a Windows System Tray icon (`NotifyIcon` / `Shell_NotifyIcon`) with an immediate **Quit CozyDo** menu action (plus a **Toggle / Peek Native Desktop** option) before locking any window onto the desktop layer.

3. **Use the Desktop-Owned Surface Pattern (Never Wallpaper Injection):**
   - Do **not** use the legacy `0x052C` `Progman -> WorkerW` wallpaper injection behind `SHELLDLL_DefView` (it breaks native keyboard focus, swallows mouse clicks, hijacks file drops, and is fragile on Windows 11 24H2–26H2+).
   - Instead, spawn opaque borderless `WS_POPUP` surfaces (`WS_EX_TOOLWINDOW`, unset `WS_EX_APPWINDOW`) positioned **above** `SHELLDLL_DefView` and locked **below** normal application windows (`WM_WINDOWPOSCHANGING -> HWND_BOTTOM` except during `Win+D` Raised Desktop state), with `DWMWA_EXCLUDED_FROM_PEEK = TRUE`.
   - Consult `.agents/skills/win32-desktop-surface/SKILL.md` whenever touching window styles, `WndProc`, focus, multi-monitor bounds, `TaskbarCreated`, or drag-and-drop.

4. **Symmetrical Multi-Monitor Architecture ("Nothing Fixed"):**
   - Never stretch one giant window across the combined virtual screen (breaks mixed DPI scaling, mixed resolutions, and per-monitor taskbars).
   - Spawn **one independent `HWND` + `WebView2` per monitor** sized to that monitor's `rcWork` (`PerMonitorV2` DPI-aware), dynamically adding/removing/resizing surfaces on `WM_DISPLAYCHANGE` and `WM_SETTINGCHANGE`.
   - All monitors connect to the **same shared C# project store**; any project clearing, note, task, or file drop can be managed from any monitor.

5. **Non-Destructive File & Folder References:**
   - Dragging files or folders from File Explorer onto CozyDo MUST use link/reference semantics (`DragDropEffects.Link` / `DROPEFFECT_LINK`) and store **only the absolute path**. Never move, copy, rename, or delete user source files on drop.
   - Opening a saved local path or URL MUST delegate to Windows associations (`ProcessStartInfo { FileName = target, UseShellExecute = true }`).

6. **Zero Idle GPU Waste When Occluded:**
   - Each monitor surface MUST track whether it is occluded (maximized window on that monitor or fullscreen D3D/presentation app via `SHQueryUserNotificationState`).
   - When occluded, pause that monitor's 3D render loop (`<Canvas frameloop="never" />`) so GPU/CPU usage drops to ~0%. Consult `.agents/skills/meadow-r3f-performance/SKILL.md` for R3F rendering and shader standards.
