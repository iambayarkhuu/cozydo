---
name: meadow-r3f-performance
description: >-
  Builds and optimizes CozyDo's 3D Meadow workspace in React Three Fiber (Three.js)
  and HTML/CSS project overlays. Use whenever working on the 3D terrain, instanced grass
  and wind shaders, camera navigation between project clearings, per-monitor independent
  views, DOM note/task cards, or occlusion/idle GPU pausing.
---

# 3D Meadow & Multi-Monitor R3F Standards (`@react-three/fiber`)

CozyDo runs continuously as the user's Windows desktop across one or more monitors. Every 3D visual choice must balance **cozy atmosphere** with **near-zero idle GPU/CPU drain** and **effortless 2D note/task usability**.

## 1. Per-Monitor Frame-Loop & Power Control

1. Bind `<Canvas>` `frameloop` dynamically to the C# host's `monitor.occlusion` message and user power mode:
   - **Monitor occluded** (maximized app or fullscreen game): `frameloop="never"` — halts `requestAnimationFrame` completely (`0%` GPU / `0%` CPU).
   - **Monitor visible + Ambient Wind active**: `frameloop="always"` with capped pixel ratio `dpr={[1, 1.5]}` and `gl={{ powerPreference: 'low-power', antialias: true }}`.
   - **Monitor visible + Eco / Static Wind mode**: `frameloop="demand"` — renders **only** when camera glides, hover highlights change, or `invalidate()` is called.
2. Never run `setInterval` or unthrottled React state updates inside `useFrame`. Mutate Three.js uniforms and refs directly inside `useFrame((state, delta) => ...)`.

## 2. Stylized 3D Meadow & Grass Rendering

1. **Single-Draw-Call Grass (`THREE.InstancedMesh`):**
   - Never mount thousands of individual React `<mesh>` nodes for grass or wildflowers.
   - Use `InstancedMesh` (e.g., 10,000–35,000 low-poly curved 3–4 segment blades per clearing/chunk) and call `instancedMesh.computeBoundingSphere()` so frustum culling works properly.
2. **GPU Vertex-Shader Wind:**
   - Keep grass blade root vertices pinned (`uv.y == 0`) on the terrain surface.
   - Displace upper vertices in the vertex shader using world-space `XZ` coherent waves (combining a slow macro breeze wave + subtle micro flutter driven by a single `uTime` uniform).
3. **Cozy Lighting & Palette:**
   - Prefer warm golden-hour / soft daylight hemisphere + directional lighting, gentle distance fog matching the sky horizon, and baked or stylized vertex-color gradients over expensive multi-cascade real-time shadows or heavy post-processing (`SSAO` / high-sample bloom).

## 3. Symmetrical Multi-Monitor Navigation ("Nothing Fixed")

1. Each monitor runs its own independent WebView2 viewport (`?monitorId=...`) backed by the **same shared `workspace` state** synced from the C# host.
2. **Camera & Selection State Are Local to Each Monitor; Data Is Global:**
   - Store `activeProjectId` and camera target **per monitor** (in local viewport state / `localStorage` keyed by `monitorId`), while `projects`, `notes`, `tasks`, `links`, and `fileRefs` come from the shared C# `WorkspaceStore`.
   - Monitor A can stay zoomed into the *Honey Hill* clearing editing notes while Monitor B shows the bird's-eye Meadow overview or another project clearing—and edits on either monitor reflect live across all monitors.
3. Smoothly glide the camera between the **Meadow Overview** and **Project Clearings** (signposts, picnic spots, beehives, campfires) using damped interpolation in `useFrame` (e.g., `THREE.MathUtils.damp3` or `CameraControls` from `@react-three/drei`), calling `invalidate()` during transitions when in `demand` mode.

## 4. Crisp 2D Organizer UI Over the 3D Meadow

1. **Never Render Editable Text as 3D Geometry:**
   - Keep in-world 3D labels minimal (short project signpost titles via `@react-three/drei` `<Text>` or `<Html distanceFactor={...}>` badges).
   - Render actual **project workspaces (Markdown notes, task checklists, web URLs, and file/folder drop zones)** in a **clean, translucent 2D React/CSS HUD overlay** layered above `<Canvas>`.
2. **Pointer & Keyboard Isolation:**
   - Stop pointer/wheel/keyboard event propagation on 2D HUD cards (`onPointerDown={(e) => e.stopPropagation()}`, `onWheel={(e) => e.stopPropagation()}`) so typing notes, selecting text, or scrolling a task list never pans or zooms the 3D meadow camera underneath.
   - Visual drop feedback: highlight the active project clearing or full-viewport drop target on `dragenter`/`dragover` with `e.dataTransfer.dropEffect = 'link'` so dropping files from File Explorer feels tactile and unmistakable.

## 5. Verification Steps

1. Confirm `<Canvas>` switches to `frameloop="never"` when receiving `{"type":"monitor.occlusion","occluded":true}` (verify 0 frame ticks in Chrome DevTools / performance monitor).
2. Confirm opening two browser tabs or two monitor surfaces (`?monitorId=DISPLAY1` and `?monitorId=DISPLAY2`) lets each navigate to different clearings independently while sharing live note/task edits.
3. Confirm typing, `Ctrl+A`/`Ctrl+C`/`Ctrl+V`, and scrolling inside a note card do not move the 3D camera.
