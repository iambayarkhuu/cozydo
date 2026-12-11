// Deterministic procedural terrain height shared by Terrain mesh, Instanced Grass, Clearings, and CameraRig.

export function getRawHillHeight(x: number, z: number): number {
  const macro =
    Math.sin(x * 0.085) * Math.cos(z * 0.075) * 2.1 +
    Math.sin((x + z) * 0.055 + 0.8) * 1.25 +
    Math.cos(x * 0.16 - z * 0.14) * 0.42;

  // Gentle bowl uplift toward outer horizon hills (reduced by 60% -> 0.4x scale)
  const distSq = x * x + z * z;
  const rim = Math.max(0, (distSq - 320) * 0.0042);
  return (macro + Math.min(rim, 4.5) - 0.5) * 0.4;
}

export function getTerrainHeight(
  x: number,
  z: number,
  clearings?: ReadonlyArray<{ position: [number, number] }>
): number {
  const base = getRawHillHeight(x, z);
  if (!clearings || clearings.length === 0) return base;

  // Smoothly flatten small circular plateaus around each project clearing so landmarks sit level
  let h = base;
  for (const c of clearings) {
    const dx = x - c.position[0];
    const dz = z - c.position[1];
    const dist = Math.hypot(dx, dz);
    if (dist < 6.0) {
      const centerH = getRawHillHeight(c.position[0], c.position[1]);
      const t = Math.max(0, Math.min(1, (dist - 2.6) / 3.4));
      const smooth = t * t * (3 - 2 * t);
      h = centerH * (1 - smooth) + h * smooth;
    }
  }
  return h;
}

// Suggests an open [x, z] spot on the meadow for a newly created project clearing
export function findNextClearingSpot(existing: ReadonlyArray<{ position: [number, number] }>): [number, number] {
  const candidates: [number, number][] = [
    [-8.5, -3.5],
    [8.5, -2.5],
    [0.5, -11.5],
    [-10.5, 7.0],
    [10.0, 7.5],
    [-16.0, -9.5],
    [15.5, -9.0],
    [0.0, 8.5],
    [-17.0, 1.5],
    [17.0, 1.5],
  ];

  for (const cand of candidates) {
    const tooClose = existing.some(
      (e) => Math.hypot(e.position[0] - cand[0], e.position[1] - cand[1]) < 6.5
    );
    if (!tooClose) return cand;
  }

  const angle = existing.length * 2.39996; // golden angle spiral
  const radius = 12 + existing.length * 1.6;
  return [
    Math.round(Math.cos(angle) * radius * 10) / 10,
    Math.round(Math.sin(angle) * radius * 10) / 10,
  ];
}
