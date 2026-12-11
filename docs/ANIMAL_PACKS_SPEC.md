# 3D Animal Packs Specification (`%LocalAppData%\CozyDo\Packs`)

CozyDo includes an extensible **zero-rebuild 3D Animal Pack system**. Users and artists can add new rigged (or static) `.glb` 3D animals simply by dropping a folder into `%LocalAppData%\CozyDo\Packs\` and clicking **Rescan `.glb` Packs** in **Animals**.

---

## 1. Folder Structure

On Windows, open the packs folder via **System Tray → Open Animal Packs Folder** or **Sidebar → Animals → Open Packs Folder**:

```text
%LocalAppData%\CozyDo\Packs\
└── shiba-mochi\
    ├── manifest.json     # Required pack metadata
    └── model.glb         # Binary glTF 2.0 3D mesh + textures + skeletal animations
```

At runtime, `CozyDo.Host` maps `%LocalAppData%\CozyDo\Packs` to `https://packs.cozydo.local/` via WebView2's `SetVirtualHostNameToFolderMapping`.

> **Tip — Overriding Built-In Starter Animals:** If you create a custom folder whose `id` matches a built-in starter (`ginger-cat`, `honey-bee`, `clover-bunny`, or `red-fox`), your custom `.glb` model automatically replaces the built-in procedural 3D mesh!

---

## 2. `manifest.json` Schema

```json
{
  "id": "shiba-mochi",
  "name": "Mochi (Sleeping Shiba)",
  "species": "Dog",
  "description": "Cozy Shiba Inu curled up enjoying the morning breeze.",
  "defaultSlot": "meadow_clover_mid",
  "compatibleSlots": [
    "perch_rock_left",
    "meadow_clover_mid",
    "cottage_garden"
  ],
  "modelFile": "model.glb",
  "scale": 1.0,
  "accentColor": "#e69d45"
}
```

### Field Reference
| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Yes | Unique kebab-case identifier (defaults to folder name if omitted). |
| `name` | `string` | Yes | Display name shown in the **Animals** collection drawer. |
| `species` | `string` | No | Short badge label (e.g., `"Cat"`, `"Dog"`, `"Rabbit"`, `"Bird"`). |
| `description` | `string` | No | Short cozy bio displayed on the animal card. |
| `defaultSlot` | `string` | Yes | Perch slot ID used when clicking **Invite to Meadow**. |
| `compatibleSlots` | `string[]` | Yes | List of perch slot IDs where this companion can be placed. |
| `modelFile` | `string` | No | Filename of the `.glb` inside the pack folder (defaults to `"model.glb"`). |
| `scale` | `number` | No | Uniform scale multiplier applied in 3D world units (defaults to `1.0`). |
| `accentColor` | `string` | No | Hex color dot shown on the animal card (`"#e69d45"`). |

---

## 3. Available 3D Perch Slots (`perchSlots.ts`)

| Slot ID | Name | World `(x, z)` | `yOffset` | Facing `rotationY` | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `perch_rock_left` | **Warm Mossy Boulder** | `(-3.47, 10.25)` | `+0.96m` | `0.35 rad` | Curled/sleeping medium pets (cats, foxes, small dogs) under the lantern. |
| `air_lantern_left` | **Lantern & Clover Breeze** | `(-4.40, 9.80)` | `+1.55m` | `0.00 rad` | Flying companions (bees, butterflies, songbirds). |
| `meadow_clover_mid` | **Sunlit Clover Patch** | `(1.35, 7.40)` | `+0.02m` | `-0.45 rad` | Grazing/sitting meadow animals (bunnies, shibas, ducklings). |
| `cottage_garden` | **Cottage Meadow Trail** | `(-1.35, 1.50)` | `+0.02m` | `0.25 rad` | Mid-ground companions (foxes, deer, sheep). |

---

## 4. Blender / Unity `.glb` Modeling & Animation Guidelines

1. **Scale & Origin:**
   - `1 unit = 1 meter`. A cat or bunny should be roughly `0.45m–0.75m` long.
   - Place the character's **pivot / origin `(0, 0, 0)` at ground contact** (bottom of paws/belly) facing **`+Z`** (forward).
2. **Watercolor Shading Compatibility:**
   - `GltfPetActor.tsx` automatically runs `applyWatercolorToObject3D()` on your `.glb`, converting standard glTF materials into CozyDo's **Watercolor Toon Shader** while keeping your hand-painted Base Color texture and skeletal skinning.
   - Export with **Base Color (Albedo)** textures only (`512×512` or `1024×1024`) and enable **Draco compression** if desired (`useGLTF` supports Draco out of the box).
3. **Animation Clip Naming Conventions:**
   - **Calm Idle Loop (Played Automatically):** Name any clip containing `Idle`, `Sleep`, `Rest`, or `Breath` (case-insensitive, e.g., `Idle_Sleep`). If none match, the first clip in the `.glb` loops automatically.
   - **Click / Petting Reaction (Played Once on Click):** Name any clip containing `Interact`, `Happy`, `Pet`, `Jump`, or `Stretch` (e.g., `Interact_Purr`). Clicking the animal plays this clip once and floats a warm `♡` above the companion!
