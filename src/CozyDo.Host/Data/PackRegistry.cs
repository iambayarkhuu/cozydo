using System.Text.Json;

namespace CozyDo.Host.Data;

public sealed class AnimalPackDescriptor
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Species { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string DefaultSlot { get; set; } = "perch_rock_left";
    public List<string> CompatibleSlots { get; set; } = [];
    public bool IsBuiltIn { get; set; }
    public string? ModelUrl { get; set; }
    public double Scale { get; set; } = 1.0;
    public string AccentColor { get; set; } = "#e59f28";
}

internal sealed class ExternalPackManifest
{
    public string? Id { get; set; }
    public string? Name { get; set; }
    public string? Species { get; set; }
    public string? Description { get; set; }
    public string? DefaultSlot { get; set; }
    public List<string>? CompatibleSlots { get; set; }
    public string? ModelFile { get; set; }
    public double? Scale { get; set; }
    public string? AccentColor { get; set; }
}

internal sealed class PackRegistry
{
    public string PacksDirectory { get; }

    public PackRegistry(string storageDirectory)
    {
        PacksDirectory = Path.Combine(storageDirectory, "Packs");
        Directory.CreateDirectory(PacksDirectory);
        EnsureReadmeHint();
    }

    public List<AnimalPackDescriptor> LoadCatalog()
    {
        var list = new List<AnimalPackDescriptor>
        {
            new()
            {
                Id = "ginger-cat",
                Name = "Marmalade (Sleeping Tabby)",
                Species = "Cat",
                Description = "Naps peacefully on the warm mossy boulder under the lantern. Purrs when petted.",
                DefaultSlot = "perch_rock_left",
                CompatibleSlots = ["perch_rock_left", "meadow_clover_mid"],
                IsBuiltIn = true,
                AccentColor = "#e58a3c"
            },
            new()
            {
                Id = "honey-bee",
                Name = "Sunny Bees & Butterflies",
                Species = "Ambient",
                Description = "Gentle golden honeybee and painted meadow butterflies drifting among the clovers.",
                DefaultSlot = "air_lantern_left",
                CompatibleSlots = ["air_lantern_left"],
                IsBuiltIn = true,
                AccentColor = "#f4b942"
            },
            new()
            {
                Id = "clover-bunny",
                Name = "Pippin (Clover Bunny)",
                Species = "Rabbit",
                Description = "Fluffy cream meadow bunny that nibbles white clovers and twitches its ears.",
                DefaultSlot = "meadow_clover_mid",
                CompatibleSlots = ["meadow_clover_mid", "cottage_garden", "perch_rock_left"],
                IsBuiltIn = true,
                AccentColor = "#9bc472"
            },
            new()
            {
                Id = "red-fox",
                Name = "Russet (Cozy Meadow Fox)",
                Species = "Fox",
                Description = "Curled russet fox with a fluffy white-tipped tail resting near the cottage path.",
                DefaultSlot = "cottage_garden",
                CompatibleSlots = ["cottage_garden", "meadow_clover_mid", "perch_rock_left"],
                IsBuiltIn = true,
                AccentColor = "#d9623b"
            }
        };

        try
        {
            foreach (string dir in Directory.GetDirectories(PacksDirectory))
            {
                string manifestPath = Path.Combine(dir, "manifest.json");
                if (!File.Exists(manifestPath)) continue;

                try
                {
                    string raw = File.ReadAllText(manifestPath);
                    var parsed = JsonSerializer.Deserialize<ExternalPackManifest>(raw, WorkspaceStore.JsonOptions);
                    if (parsed is null) continue;

                    string folderName = Path.GetFileName(dir);
                    string id = !string.IsNullOrWhiteSpace(parsed.Id) ? parsed.Id.Trim() : folderName;
                    string modelFile = !string.IsNullOrWhiteSpace(parsed.ModelFile) ? parsed.ModelFile.Trim() : "model.glb";
                    string fullModelPath = Path.Combine(dir, modelFile);

                    string? modelUrl = File.Exists(fullModelPath)
                        ? $"https://packs.cozydo.local/{Uri.EscapeDataString(folderName)}/{Uri.EscapeDataString(modelFile)}"
                        : null;

                    string defaultSlot = !string.IsNullOrWhiteSpace(parsed.DefaultSlot)
                        ? parsed.DefaultSlot
                        : "meadow_clover_mid";

                    var slots = parsed.CompatibleSlots is { Count: > 0 }
                        ? parsed.CompatibleSlots
                        : [defaultSlot];

                    // Allow external .glb pack with same id to override a built-in model seamlessly!
                    int existingIdx = list.FindIndex(x => string.Equals(x.Id, id, StringComparison.OrdinalIgnoreCase));
                    var desc = new AnimalPackDescriptor
                    {
                        Id = id,
                        Name = !string.IsNullOrWhiteSpace(parsed.Name) ? parsed.Name : id,
                        Species = parsed.Species ?? "Companion",
                        Description = parsed.Description ?? "Custom 3D companion pack.",
                        DefaultSlot = defaultSlot,
                        CompatibleSlots = slots,
                        IsBuiltIn = false,
                        ModelUrl = modelUrl,
                        Scale = parsed.Scale is > 0 ? parsed.Scale.Value : 1.0,
                        AccentColor = parsed.AccentColor ?? "#e59f28"
                    };

                    if (existingIdx >= 0)
                    {
                        list[existingIdx] = desc;
                    }
                    else
                    {
                        list.Add(desc);
                    }
                }
                catch
                {
                    // Skip malformed third-party pack manifest
                }
            }
        }
        catch
        {
            // Ignore IO enumeration issues
        }

        return list;
    }

    private void EnsureReadmeHint()
    {
        try
        {
            string hintFile = Path.Combine(PacksDirectory, "README-ANIMAL-PACKS.txt");
            if (File.Exists(hintFile)) return;

            File.WriteAllText(
                hintFile,
                """
                CozyDo Local 3D Animal Packs Folder
                ===================================
                Drop any custom 3D animal subfolder here containing:
                  1. manifest.json
                  2. model.glb (rigged or static glTF binary)

                Example folder: Packs/my-shiba/manifest.json
                {
                  "id": "my-shiba",
                  "name": "Mochi the Shiba",
                  "species": "Dog",
                  "description": "Happy Shiba Inu resting in the clover.",
                  "defaultSlot": "meadow_clover_mid",
                  "compatibleSlots": ["perch_rock_left", "meadow_clover_mid", "cottage_garden"],
                  "modelFile": "model.glb",
                  "scale": 1.0,
                  "accentColor": "#e69d45"
                }

                See docs/ANIMAL_PACKS_SPEC.md in the CozyDo repository for full animation clip conventions.
                """);
        }
        catch
        {
            // Non-critical helper file
        }
    }
}
