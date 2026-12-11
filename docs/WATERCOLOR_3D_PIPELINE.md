# Real 3D Watercolor Shader & Asset Pipeline

CozyDo renders a **true 3D scene** styled like a warm sunrise watercolor book illustration rather than standard physically based (PBR) CG. This document covers the custom shaders, post-processing pipeline, performance tiers, and Blender/Unity `.glb` export guidelines.

---

## 1. Custom Watercolor Toon Material (`WatercolorMaterial.ts`)

Located at `src/cozydo-web/src/meadow/shaders/WatercolorMaterial.ts`, `createWatercolorMaterial()` replaces Three.js's standard PBR/Lambert shaders with a Non-Photorealistic (NPR) artist shader:

### Key Shading Stages
1. **World-Space Brush Wash Granulation (`washNoise`):**
   - Multi-octave trigonometric noise subtly perturbs both surface albedo and the `dot(N, L)` light boundary so cel-shading bands have organic, hand-brushed edges rather than sterile razor-sharp CG lines.
2. **3-Band Warm/Cool Artist Ramp:**
   - **Shadow Band (`uShadowTint`, default `#635888`):** Blends shadowed faces toward **cool periwinkle-violet** rather than gray/black—a classic watercolor technique that keeps shadows luminous and cozy.
   - **Mid Band (`uBaseColor`):** Preserves rich painted albedo texture or vertex color washes.
   - **Sunlit Band (`uHighlightTint`, default `#ffe0a3`):** Warms sun-facing surfaces toward golden-sunrise apricot.
3. **Backlit Sunrise Fresnel Rim:**
   - Computes view-angle Fresnel `pow(1 - max(dot(N, V), 0), 2.5)` modulated by sun backlight direction (`SUN_DIRECTION = normalize(0.22, 0.16, -0.96)`), painting a soft golden halo along the silhouettes of the sleeping cat, mossy boulder, wooden fence, cottage roof, and trees.
4. **Morning Valley Aerial Perspective:**
   - Smoothly blends distant geometry (`uFogNear = 34` → `uFogFar = 118`) into warm morningpeach haze (`#f4c89a`).

### Automatic `.glb` Conversion (`applyWatercolorToObject3D`)
When loading external `.glb` models (either environment props or 3D animal packs), call `applyWatercolorToObject3D(scene)`. It traverses every `THREE.Mesh`, extracts its `color` and base `map` texture, discards PBR metallic/roughness properties, and assigns a `WatercolorMaterial` while preserving vertex colors and skeletal skinning (`#include <skinning_vertex>`).

---

## 2. 90,000-Blade Multi-Layered Grass & Clover Field (`WindGrassField.tsx`)

- **Single Draw Call (`THREE.InstancedMesh`):** All 90,000 5-segment curved grass blades render in **one GPU draw call**, and all 1,950 foreground/mid-ground wildflowers (white clover globes, lilac-purple clovers, white daisies, golden buttercups) render in a second instanced draw call.
- **3 Botanical Layers:**
  1. **Thick Short Meadow Carpet:** Wide, dense turf (`scaleH: 0.32–0.60`, `scaleW: 1.35–2.05`) filling the visible meadow floor.
  2. **Noise-Clustered Tall Tussocks:** Coherent 2D tussock density (`getTussockDensity(x, z)`) forms wind-combed tall drifts (`scaleH: 0.74–1.50`) with darker ambient-occlusion root bases.
  3. **Golden Feather Seed Stalks:** Slender golden-wheat awns arching above tall tussocks.
- **Phase-Synced Wind Across Monitors:** Vertex displacement uses wall-clock seconds `((performance.timeOrigin + performance.now()) * 0.001) % 3600` with arc-length preservation (`worldPos.y` dips proportionally to horizontal bend) so gusts ripple continuously across monitor bezels.

---

## 3. Single-Pass Painterly Post-Processing (`WatercolorPostFX.tsx`)

Built on `@react-three/postprocessing` (`EffectComposer multisampling={4}`):

1. **`WatercolorPaperEffect` (Custom `postprocessing` `Effect`):**
   - **4-Quadrant Kuwahara Brush Filter (`uKuwaharaRadius = 1.55`):** Samples a 2×2 tap window in each of 4 quadrants and outputs the mean color of the quadrant with minimum variance—turning smooth 3D polygon shading into flat, directional wet-paint brushstrokes while keeping edges crisp.
   - **Pigment Edge Pooling (`uPigmentEdge = 0.24`):** Gently darkens high-contrast color boundaries to mimic watercolor pigment settling at the edge of drying washes.
   - **Cold-Press Paper Tooth (`uPaperStrength = 0.02`):** Adds a subtle organic paper grain across sky and meadow washes.
2. **Soft Warm `Bloom` (`intensity = 0.44`, `luminanceThreshold = 0.82`):**
   - Selectively blooms high-luminance emitters: the low horizon sun disc, the foreground wrought-iron hanging lantern (`#ffd275`), and the distant cottage windows (`#ffe29a`).

---

## 4. Graphics Quality Tiers & GPU Budgets

Because CozyDo runs all day on the desktop, users can switch quality tiers live in **Settings**:

| Quality Tier | Post-Processing | Frame Loop | Recommended Hardware |
| :--- | :--- | :--- | :--- |
| **`Painterly High`** *(Default)* | Kuwahara + Pigment Edge + Paper Grain + Mipmap Bloom | `always` (0% when occluded) | Dedicated GPU or modern integrated GPU (Iris Xe / Radeon 780M+) |
| **`Cozy Standard`** | Pigment Edge + Paper Grain + Mipmap Bloom *(Kuwahara skipped)* | `always` (0% when occluded) | Older integrated GPUs / high-DPI multi-monitor laptops |
| **`Laptop Eco`** | Bypassed (`null`) | `demand` (`0%` idle GPU even when visible) | Battery-saver / unplugged laptop work |

### Target Asset Budgets for Future Custom `.glb` Environment Props
- **Total Scene Triangles:** Keep combined `.glb` environment props under `~150,000` triangles (leaving headroom for the instanced grass field).
- **Textures:** Paint soft brush-textured **Base Color (Albedo)** maps only (`1024×1024` or `2048×2048` `.webp` / PNG). Omit normal, metallic, roughness, and AO texture maps—they increase `.glb` file size and are ignored by `WatercolorMaterial`.
