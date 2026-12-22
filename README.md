# CozyDo — Real 3D Watercolor Desktop Workspace for Windows 11

CozyDo transforms **only your Windows 11 desktop background surface** (revealed via `Win+D` or minimizing apps) across **all connected monitors** into an interactive, hand-painted **Real 3D Watercolor Meadow**—complete with live Windows 11 theme/accent synchronization, modular desktop productivity widgets, non-destructive local file linking, and 3D meadow companions—without altering `explorer.exe`, your taskbar, Start menu, or original files.

---

## Key Features

- **Real 3D Watercolor Meadow Across All Monitors:** Custom Non-Photorealistic (NPR) Watercolor Toon Shader (apricot sunrise highlights, periwinkle-violet shadows, golden Fresnel rim glow), 90,000 wind-swept grass blades & clovers, cozy smoking-chimney cottage, foreground lantern & mossy rock perch, and single-pass Kuwahara/bloom/paper-grain post-processing.
- **Calm Project-Centric Working Desk ("Pick What You Use"):** Project DNA, guilt-free Project Heartbeats, Today's Next Action strip with attached files/websites, 1-click Workspace & Window Arrangement Recipes across monitors, Quick Inbox (`Ctrl+Shift+I`), Kanban & Milestones planner, Note Version History, Project Memory & Decision Log (*"What was I working on?"*), Universal Natural-Language Search (`Ctrl+K`), Focus Presence mode, Quiet Hours & Notification Schedules, and sanitized `.cozyproj.json` Project Handoff.
- **Local, Cloud & NAS File Intelligence + Safe Read-Only Previews:** Non-destructive file/folder linking with automatic OneDrive / Google Drive / Dropbox / iCloud / NAS sync-state badges (cloud-placeholder-safe—never triggers unwanted cloud downloads), in-app text/code/image/folder previews, smart `#tags` & annotations, and root-folder recent file discovery.
- **Primary Display Control + Continuous Panoramic Secondary Displays:** Your Windows Primary Display hosts your chosen desk widgets (`Customize Desk` toggles & `Calm Minimal` / `Cozy Balanced` / `Full Studio` density), while secondary monitors render a seamless, uninterrupted panoramic extension of the same 3D meadow (`camera.setViewOffset`).
- **Live Windows 11 Theme & Accent Sync:** Automatically adapts frosted Acrylic/Mica glass to Windows Dark/Light mode and tints active controls, checkboxes, and today's calendar date with your live Windows DWM Accent Color.
- **Modular 3D Animals & Local `.glb` Packs:** Includes built-in 3D watercolor companions (*Marmalade the Sleeping Tabby*, *Sunny Bees & Butterflies*, *Pippin the Clover Bunny*, *Russet the Meadow Fox*) plus zero-rebuild loading of custom `.glb` animal packs from `%LocalAppData%\CozyDo\Packs`.
- **Chrome Window & Live Tabs Bridge (`Ctrl+Shift+T` Session Restore):** Bundled Manifest V3 Chrome Extension (`chrome-extension/`) + Native Messaging Named Pipe bridge attaches real Chrome windows to CozyDo projects—streaming live tabs, auto-saving opened webpages, saving tabs/links manually via Chrome's popup or right-click menu, opening/activating/closing tabs, and reopening closed project windows cleanly (`chrome.sessions.restore` + Tab Groups/Pinned backup + cold-start deduplication).
- **Zero Idle GPU Drain When Covered:** Automatically detects maximized apps or fullscreen games per monitor and pauses occluded 3D canvases (`frameloop="never"`, `0%` GPU).

---

## Quick Start

Build both the React Three Fiber 3D Watercolor frontend and the `.NET 11` multi-monitor desktop host (and launch immediately):

```powershell
.\build.ps1 -Run
```

Or launch the compiled standalone executable directly:

```powershell
.\src\CozyDo.Host\bin\Release\net11.0-windows\CozyDo.exe
```

### Building the Windows Installer (`CozyDoSetup.exe`)

Creates a standalone, self-contained Windows 10/11 x64 installer (requires [Inno Setup 6](https://jrsoftware.org/isinfo.php), installable via `winget install JRSoftware.InnoSetup`) into `dist\CozyDoSetup-0.2.0-win-x64.exe`:

```powershell
.\build.ps1 -Installer
```

The installer installs per-user into `%LocalAppData%\Programs\CozyDo` (no UAC admin prompt required), optionally enables **Start with Windows**, creates Start Menu / optional Desktop shortcuts, and cleanly removes the startup entry on uninstall while keeping your `%LocalAppData%\CozyDo` data safe.

### Hot-Reload Development Mode

```powershell
# Terminal 1: Start Vite dev server on http://localhost:5173
cd src\cozydo-web
npm run dev

# Terminal 2: Launch CozyDo host connected to Vite
dotnet run --project src\CozyDo.Host -- --dev
```

---

## Keyboard Shortcuts & Escape Hatches

| Shortcut / Action | Behavior |
| :--- | :--- |
| **`Win + D`** | Reveals the CozyDo 3D Meadow across all monitors. |
| **`Win + \`** | **Peek Native Windows Desktop** (hides CozyDo temporarily to reveal your untouched native wallpaper and desktop icons; press `Win + \` again to return). |
| **`Ctrl + K`** | Opens **Universal Natural-Language Search** across files, cloud docs, web clips, Chrome tabs, notes, tasks, and decisions. |
| **`Ctrl + Shift + I`** | Opens **Project Quick Inbox** for rapid unsorted link/note capture. |
| **`Esc`** | Blurs active text inputs or closes open modal drawers back to the `Home` dashboard. |
| **System Tray (`CozyDo`)** | Right-click anytime to *Peek Native Desktop*, *Re-anchor Surfaces*, *Open Animal Packs Folder*, *Open Data Folder*, toggle *Start with Windows*, or *Quit CozyDo*. |

---

## Documentation Map

Detailed technical and user guides live in the [`docs/`](./docs/) directory:

- [**Architecture & Win32 IPC Reference**](./docs/ARCHITECTURE.md) — `.NET 11` desktop-layer mechanics, multi-monitor frustum slicing, occlusion GPU pausing, live Windows theme sync, 3-tier weather location pipeline, and C# ↔ WebView2 message schema.
- [**Real 3D Watercolor Shader & Asset Pipeline**](./docs/WATERCOLOR_3D_PIPELINE.md) — NPR Watercolor Toon Shader ramps, Kuwahara/bloom/paper-grain post-processing, quality tiers, and Blender/Unity `.glb` export guidelines.
- [**3D Animal Packs Specification**](./docs/ANIMAL_PACKS_SPEC.md) — `manifest.json` schema, 3D perch slot coordinates, skeletal animation naming conventions, and testing local `.glb` packs in `%LocalAppData%\CozyDo\Packs`.
- [**User Guide**](./docs/USER_GUIDE.md) — Using dashboard widgets, non-destructive File Explorer drag-and-drop, pinning apps, customizing weather cities, and equipping 3D companions.
