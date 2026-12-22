# CozyDo System Architecture & Win32 IPC Reference

CozyDo is split into two cleanly separated layers communicating over WebView2 JSON messages and virtual HTTPS hosts:

1. **`src/CozyDo.Host` (`.NET 11` / `net11.0-windows` C# Native Host):** Owns Win32 desktop-layer Z-ordering, multi-monitor window lifecycle, per-monitor occlusion detection, live Windows 11 theme & accent color synchronization, native `.exe`/`.lnk` icon extraction, local persistence (`%LocalAppData%\CozyDo`), and custom `.glb` animal pack hosting.
2. **`src/cozydo-web` (React 19 + TypeScript + Vite + React Three Fiber):** Renders the panoramic Real 3D Watercolor Meadow across all monitors and the spatial Cozy Dashboard HUD on the Windows Primary Display.

---

## 1. Desktop-Owned Surface Pattern (Why Not Wallpaper Injection?)

Legacy live-wallpaper engines inject a child window *behind* `SHELLDLL_DefView` via undocumented `Progman` message `0x052C`. That pattern breaks native keyboard focus, swallows mouse clicks, hijacks Explorer file drops onto the real Desktop folder, and proved fragile across Windows 11 24H2–26H2 compositor updates.

Instead, CozyDo spawns **one opaque borderless `WS_POPUP` window (`DesktopSurfaceForm`) per monitor** (`PerMonitorV2` DPI-aware, sized strictly to `Screen.WorkingArea` so per-monitor taskbars stay untouched):

- **Hidden from Taskbar, `Alt+Tab`, `Win+M`, and Aero Peek:**
  - `WS_EX_TOOLWINDOW` set, `WS_EX_APPWINDOW` and `WS_MINIMIZEBOX` cleared.
  - `DwmSetWindowAttribute` sets `DWMWA_EXCLUDED_FROM_PEEK = 1` and `DWMWA_DISALLOW_PEEK = 1`.
- **`Win+D` ("Raised Desktop") Synchronization:**
  - `SetWinEventHook(EVENT_SYSTEM_FOREGROUND)` monitors foreground transitions. When `Win+D` raises `Progman` or `WorkerW`, `DesktopCoordinator` marks `IsDesktopRaised = true` and elevates CozyDo surfaces directly above `Progman`. When any normal user window activates, `IsDesktopRaised` returns to `false` and CozyDo re-anchors immediately below the lowest normal window (`GW_HWNDPREV` walk from `Progman`).
- **Keyboard Focus Without Covering Open Windows:**
  - `WS_EX_NOACTIVATE` is intentionally **not** set so WebView2 receives native keyboard focus, clipboard shortcuts, and IME composition.
  - `DesktopSurfaceForm.WndProc` intercepts `WM_WINDOWPOSCHANGING` and adds `SWP_NOZORDER` whenever `!IsDesktopRaised`, allowing side-by-side typing next to half-screen windows without CozyDo jumping in front of them.
- **Explorer Crash / Restart Recovery:**
  - `SystemEventWindow` listens for `RegisterWindowMessage("TaskbarCreated")` to re-discover `Progman`/`SHELLDLL_DefView`, re-anchor all surfaces, and re-assert the System Tray icon whenever `explorer.exe` restarts.

---

## 2. Multi-Monitor Panoramic Projection (`setViewOffset`)

Rather than stretching one giant window across all monitors (which breaks mixed DPI scaling and mixed monitor heights), each monitor runs an independent `DesktopSurfaceForm`:

1. `DesktopCoordinator.ReconcileMonitorsAsync()` computes a symmetric virtual bounding frustum centered on **Windows' Primary Display** (`Screen.Primary == true`):
   - `halfW = max(primaryCenterX - minLeft, maxRight - primaryCenterX)`
   - `halfH = max(primaryCenterY - minTop, maxBottom - primaryCenterY)`
2. Each monitor receives its exact pixel slice `(fullWidth, fullHeight, offsetX, offsetY, width, height, primaryHeight)` via `monitor.info`.
3. In `CameraRig.tsx`, `PerspectiveCamera.setViewOffset(...)` carves out each monitor's exact slice of one unified 3D frustum, while wind/cloud/animal shaders sample wall-clock time `((performance.timeOrigin + performance.now()) * 0.001) % 3600` so wind gusts travel seamlessly across monitor bezels.
4. Only the **Primary Monitor** (`isPrimary === true`) renders the sidebar and floating dashboard widgets; secondary monitors render pure, uninterrupted 3D meadow artwork while keeping full animal interaction and File Explorer drag-and-drop.

---

## 3. Zero-GPU Per-Monitor Occlusion Pausing

Every 1,000 ms, `DesktopCoordinator.CheckPerMonitorOcclusion()` evaluates:
1. `SHQueryUserNotificationState`: pauses **all** monitors during fullscreen Direct3D games (`QUNS_RUNNING_D3D_FULL_SCREEN`) or locked/away sessions (`QUNS_NOT_PRESENT`).
2. Top-to-bottom Z-order walk via `EnumWindows`: if any visible, unminimized, uncloaked (`DWMWA_CLOAKED == 0`) non-shell window *above* a monitor's CozyDo surface covers `>= 94%` of that monitor's `WorkingArea`, C# sends `{"type": "monitor.occlusion", "occluded": true}` to that monitor only.
3. `MeadowCanvas.tsx` switches `<Canvas frameloop="never" />`, dropping that monitor's WebGL render loop to **0 FPS / ~0% GPU**.

---

## 4. Live Windows 11 Theme Sync & 3-Tier Weather Pipeline

### Windows Theme Service (`WindowsThemeService.cs`)
- Reads `AppsUseLightTheme` / `SystemUsesLightTheme` from `HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize`.
- Reads `AccentColor` (`0xAABBGGRR` ABGR byte order) or `ColorizationColor` (`0xAARRGGBB`) from `HKCU\Software\Microsoft\Windows\DWM`.
- Listens to `WM_SETTINGCHANGE` and `WM_DWMCOLORIZATIONCOLORCHANGED` (`0x0320`) to broadcast live `theme.sync` updates to CSS variables (`--win-accent`, `--chrome-bg`, `.theme-dark` / `.theme-light`).

### 3-Tier Location + Open-Meteo Weather (`weatherService.ts`)
Windows 11 exposes no public OS weather API, and desktop `Geolocator` calls often fail on wired PCs or VPNs. CozyDo resolves weather reliably via:
1. **Tier 1 — User Pinned City:** Uses `{ city, latitude, longitude }` saved in `workspace.json` (via Open-Meteo geocoding search in `Settings`).
2. **Tier 2 — OS IANA Timezone (`TimeZoneInfo.TryConvertWindowsIdToIanaId`):** Maps city-identifying OS timezones (e.g., `Asia/Ulaanbaatar` → *Ulaanbaatar*) offline with zero permission prompts and complete VPN immunity.
3. **Tier 3 — HTTPS IP Fallback (`ipwho.is`):** Used only when no city is pinned and the OS timezone is generic.
Weather responses from Open-Meteo are cached in `localStorage` for 30 minutes with offline stale-cache fallback.

---

## 5. WebView2 Virtual Hosts & IPC Message Catalog

### Virtual HTTPS Hosts
| Virtual Host | Mapped Local Directory | Purpose |
| :--- | :--- | :--- |
| `https://cozydo.local/` | `<AppBase>/wwwroot` | Production Vite + React Three Fiber bundle |
| `https://packs.cozydo.local/` | `%LocalAppData%\CozyDo\Packs` | Local `.glb` 3D Animal Packs |

### Host → Web Messages (`PostWebMessageAsJson`)
| `type` | Payload Summary |
| :--- | :--- |
| `monitor.info` | `{ monitorId, label, isPrimary, isNativeHost, viewport }` |
| `theme.sync` | `{ theme: { isDark, accentHex, accentLightHex, accentDarkHex, onAccentHex, osTimeZoneIana } }` |
| `packs.catalog` | `{ packs: AnimalPackDescriptor[] }` (built-in + custom `.glb` packs) |
| `startup.sync` | `{ enabled: boolean }` (reflects `HKCU\...\Run` and `StartupApproved\Run`) |
| `chrome.status` | `{ status: { connected, extensionId, extensionDirectory, nativeHostRegistered, openWindows } }` |
| `workspace.sync` | `{ state: WorkspaceState }` (`v3` projects with DNA, recipes, tasks, milestones, inbox, memory, noteHistory, fileRefs, links, chromeSession, preferences) |
| `window.captured` | `{ windows: SavedWindowPlacement[] }` (live desktop window coordinates & monitor assignments) |
| `file.preview` | `{ preview: FilePreviewPayload }` (cloud-placeholder-safe read-only text, image, or folder preview) |
| `folder.recentFiles` | `{ projectId, files: RecentFolderFileItem[] }` (bounded read-only root-folder & opt-in Downloads scan) |
| `handoff.preview` | `{ preview: ProjectHandoffPreview }` (sanitized `.cozyproj.json` security review payload) |
| `monitor.occlusion` | `{ occluded: boolean }` |
| `toast` | `{ message: string }` |

### Web → Host Messages (`window.chrome.webview.postMessage[WithAdditionalObjects]`)
| `type` | Behavior in `CozyDo.Host` |
| :--- | :--- |
| `client.ready` | Triggers initial state dump (`monitor.info`, `theme.sync`, `packs.catalog`, `startup.sync`, `workspace.sync`, `monitor.occlusion`). |
| `workspace.save` | Persists `WorkspaceState` atomically (`.tmp` swap) and broadcasts `workspace.sync` to all monitors. |
| `ref.dropHandles` / `ref.dropFiles` | Extracts `CoreWebView2FileSystemHandle.Path` / `CoreWebView2File.Path` and stores non-destructive path references. |
| `ref.pickFile` / `ref.pickFolder` | Opens native `OpenFileDialog` / `FolderBrowserDialog` to link paths non-destructively. |
| `app.pick` / `app.drop` | Extracts native 40×40 PNG icon via `Icon.ExtractAssociatedIcon` and pins `.exe`/`.lnk` to `PinnedApps`. |
| `packs.refresh` / `packs.openFolder` | Rescans `%LocalAppData%\CozyDo\Packs` or opens it in File Explorer. |
| `startup.set` | Enables/disables per-user Windows login startup (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run\CozyDo` with `--startup`). |
| `shell.open` / `shell.reveal` | Opens file/folder/URL with default Windows app (`UseShellExecute = true`) or `explorer.exe /select`. |
| `desktop.peek` | Toggles **Peek Native Windows Desktop** (`Win+\`). |
| `chrome.attach` / `chrome.detach` | Attaches or detaches a live Chrome `windowId` to a CozyDo project via Named Pipe (`CozyDo.ChromeBridge.v1`). |
| `chrome.openOrRestore` / `chrome.closeWindow` | Focuses an open project Chrome window, restores a closed one (`chrome.sessions.restore` + Tab Groups/Pinned backup + cold-start `--new-window` launch), or closes it. |
| `chrome.openTab` / `chrome.activateTab` / `chrome.closeTab` | Creates, focuses (with Win32 `AllowSetForegroundWindow` / `SetForegroundWindow`), or closes individual tabs inside an attached Chrome window. |
| `chrome.setAutoSync` | Toggles automatic saving of newly opened `http(s)` tabs in an attached window to `Project.Links`. |
| `chrome.dedupeTabs` | Detects and closes duplicate unpinned URLs in the project's attached Chrome window. |
| `window.capture` / `workspace.launch` | Captures visible user window coordinates via `WindowLayoutService.cs` or launches verified local apps, folders, Chrome profile/tabs, and clamps/restores window positions across connected monitors. |
| `dna.pickRootFolder` / `dna.pickApp` | Native folder/executable pickers for Project DNA configuration. |
| `file.previewRequest` / `folder.scanRecent` | Invokes `FileInspectorService.cs` (inspecting `FileAttributes.Offline` / `FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS` so cloud-only OneDrive/Drive files are never involuntarily downloaded). |
| `handoff.export` / `handoff.importPick` / `handoff.importConfirm` | Exports sanitized `.cozyproj.json` packages (`<PROJECT_ROOT>` tokenization) and imports external handoff packages through `ProjectHandoffService.cs` (stripping external executable paths and enforcing `http`/`https` scheme allowlists). |

---

## 6. Chrome Extension & Native Messaging Bridge (`src/CozyDo.Host/Chrome` + `chrome-extension/`)

Because Chrome 136+ blocks `--remote-debugging-port` on the user's default profile to protect App-Bound Encryption cookies, CozyDo controls real everyday Chrome windows via an official **Manifest V3 Extension + Native Messaging + Named Pipe** pipeline:

1. **Deterministic Extension ID (`kenmapfilccgnlbfkldfbnhmbmgifeal`):** `chrome-extension/manifest.json` embeds a fixed 2048-bit RSA public `"key"` so *Load unpacked* produces the exact same Extension ID across every folder path and machine, matching `NativeMessagingRegistrar.cs` (`HKCU\Software\Google\Chrome\NativeMessagingHosts\com.cozydo.chromebridge`).
2. **Single-Binary Silent `WinExe` Stdio Relay (`ChromeStdioBridge.cs`):** When Chrome launches `CozyDo.exe` with `chrome-extension://<id>/`, `Program.Main` enters `ChromeStdioBridge.Run()` before touching WinForms or the desktop mutex, binding raw Win32 `STD_INPUT_HANDLE` / `STD_OUTPUT_HANDLE` pipes (4-byte little-endian length-prefixed UTF-8 JSON) and relaying newline-delimited JSON over `NamedPipeClientStream("CozyDo.ChromeBridge.v1")` with automatic host reconnect.
3. **Five Real-World Session & Window Safeguards:**
   - **Closed Session & 1-Tab `Ctrl+W` Rescue:** Preserves pre-close tabs when `removeInfo.isWindowClosing` or the last tab closes; matches `chrome.sessions.getRecentlyClosed()` across both `entry.window` and 1-tab `entry.tab`; if restoring a 1-tab `session.tab` injects into another open Chrome window, detaches `restored.tab.id` into its own standalone window via `chrome.windows.create({ tabId })` while preserving back/forward tab history.
   - **Tab Groups & Pinned Backup:** Snapshots `chrome.tabGroups` (titles, colors, collapsed state) and `tab.pinned`, automatically re-applying any group metadata dropped by `chrome.sessions.restore()` or during fallback `chrome.windows.create()` (>25 closed sessions).
   - **Cold-Start Deduplication:** When `chrome.exe` is completely closed, `ChromeBridgeServer` launches `chrome.exe --new-window <urls>` directly and queues `cmd.adoptColdStart` so the extension attaches to that startup window and closes any extra blank `chrome://newtab` startup window.
   - **Windows 11 Foreground Focus Grant:** `DesktopCoordinator` calls `AllowSetForegroundWindow(ASFW_ANY)`, drops `IsDesktopRaised` if active, and invokes `Win32Interop.TryFocusChromeWindow(titleHint)` so Chrome comes cleanly to the front without flashing orange on the taskbar.
   - **MV3 Keep-Alive:** The open `chrome.runtime.connectNative()` port keeps the Manifest V3 service worker alive while connected and auto-reconnects on `onDisconnect`.
