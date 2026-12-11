# CozyDo — Real 3D Watercolor Desktop Workspace for Windows 11

CozyDo transforms **only your Windows 11 desktop background surface** (revealed via `Win+D` or minimizing apps) across **all connected monitors** into an interactive, hand-painted **Real 3D Watercolor Meadow**—complete with live Windows 11 theme/accent synchronization, modular desktop productivity widgets, non-destructive local file linking, and 3D meadow companions—without altering `explorer.exe`, your taskbar, Start menu, or original files.

---

## Key Features

- **Real 3D Watercolor Meadow Across All Monitors:** Custom Non-Photorealistic (NPR) Watercolor Toon Shader (apricot sunrise highlights, periwinkle-violet shadows, golden Fresnel rim glow), 90,000 wind-swept grass blades & clovers, cozy smoking-chimney cottage, foreground lantern & mossy rock perch, and single-pass Kuwahara/bloom/paper-grain post-processing.
- **Primary Display Control + Continuous Panoramic Secondary Displays:** Your Windows Primary Display hosts the spatial dashboard widgets (`Quick Notes`, `Today's Tasks`, `Apps` launcher, `Calendar`, `Weather`, `Projects`, and left navigation rail), while secondary monitors render a seamless, uninterrupted panoramic extension of the same 3D meadow (`camera.setViewOffset`).
- **Live Windows 11 Theme & Accent Sync:** Automatically adapts frosted Acrylic/Mica glass to Windows Dark/Light mode and tints active controls, checkboxes, and today's calendar date with your live Windows DWM Accent Color.
- **Modular 3D Animals & Local `.glb` Packs:** Includes built-in 3D watercolor companions (*Marmalade the Sleeping Tabby*, *Sunny Bees & Butterflies*, *Pippin the Clover Bunny*, *Russet the Meadow Fox*) plus zero-rebuild loading of custom `.glb` animal packs from `%LocalAppData%\CozyDo\Packs`.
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
| **`Ctrl + K`** | Opens global workspace **Search** across all project notes, tasks, files, and links. |
| **`Esc`** | Blurs active text inputs or closes open modal drawers back to the `Home` dashboard. |
| **System Tray (`CozyDo`)** | Right-click anytime to *Peek Native Desktop*, *Re-anchor Surfaces*, *Open Animal Packs Folder*, *Open Data Folder*, or *Quit CozyDo*. |

---

## Documentation Map

Detailed technical and user guides live in the [`docs/`](./docs/) directory:

- [**Architecture & Win32 IPC Reference**](./docs/ARCHITECTURE.md) — `.NET 11` desktop-layer mechanics, multi-monitor frustum slicing, occlusion GPU pausing, live Windows theme sync, 3-tier weather location pipeline, and C# ↔ WebView2 message schema.
- [**Real 3D Watercolor Shader & Asset Pipeline**](./docs/WATERCOLOR_3D_PIPELINE.md) — NPR Watercolor Toon Shader ramps, Kuwahara/bloom/paper-grain post-processing, quality tiers, and Blender/Unity `.glb` export guidelines.
- [**3D Animal Packs Specification**](./docs/ANIMAL_PACKS_SPEC.md) — `manifest.json` schema, 3D perch slot coordinates, skeletal animation naming conventions, and testing local `.glb` packs in `%LocalAppData%\CozyDo\Packs`.
- [**User Guide**](./docs/USER_GUIDE.md) — Using dashboard widgets, non-destructive File Explorer drag-and-drop, pinning apps, customizing weather cities, and equipping 3D companions.
