import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
import type { MeadowProject } from '../types';

const GRASS_COUNT = 90000;
const FLOWER_COUNT = 1950;
const FIELD_RADIUS = 56;

// Smooth 5-segment arched & finely tapered meadow blade (11 vertices, 9 triangles)
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const stops = [0.0, 0.2, 0.42, 0.66, 0.86, 1.0];
  const baseHalfWidth = 0.045;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < stops.length; i++) {
    const t = stops[i];
    // Natural graceful botanical arch
    const y = t - t * t * 0.06;
    const zArch = t * t * 0.24;

    if (i === stops.length - 1) {
      // Razor-fine blade tip
      positions.push(0.0, y, zArch);
      uvs.push(0.5, 1.0);
    } else {
      const w = baseHalfWidth * (1.0 - Math.pow(t, 1.15) * 0.86);
      positions.push(-w, y, zArch);
      positions.push(w, y, zArch);
      uvs.push(0.0, t);
      uvs.push(1.0, t);
    }
  }

  const tipIdx = (stops.length - 1) * 2;
  for (let seg = 0; seg < stops.length - 2; seg++) {
    const b = seg * 2;
    indices.push(b, b + 1, b + 2);
    indices.push(b + 1, b + 3, b + 2);
  }
  const lastPair = (stops.length - 2) * 2;
  indices.push(lastPair, lastPair + 1, tipIdx);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// Coherent 2D meadow tussock field (0..1): high values form tall wind-combed grass drifts,
// low values stay short velvety meadow lawn between drifts (matching the reference photo)
function getTussockDensity(x: number, z: number): number {
  const n1 = Math.sin(x * 0.36 + z * 0.22) * Math.cos(z * 0.33 - x * 0.19);
  const n2 = Math.sin(x * 0.78 - z * 0.64 + 1.7) * 0.5;
  const n3 = Math.cos(x * 0.16 + z * 0.48 - 0.9) * 0.45;
  return THREE.MathUtils.clamp((n1 + n2 + n3 + 1.35) / 2.75, 0, 1);
}

const grassVertexShader = /* glsl */ `
  uniform float uTime;
  attribute vec3 aTint;
  attribute vec2 aTrait; // x = clumpShade (0..1), y = isGoldenStalk (0 or 1)

  varying float vHeight;
  varying vec3 vTint;
  varying vec2 vTrait;
  varying float vFogDepth;
  varying float vWindCrest;

  void main() {
    vHeight = uv.y;
    vTint = aTint;
    vTrait = aTrait;

    vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // Approximate blade height from instance Y basis vector length
    float bladeHeight = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));

    // Prevailing rightward afternoon breeze + travelling gusts combing across the hills
    float travelWave = sin(worldBase.x * 0.18 - uTime * 1.55 + worldBase.z * 0.14)
                     + 0.52 * sin(worldBase.x * 0.41 - uTime * 2.30 - worldBase.z * 0.24);
    float microFlutter = 0.13 * sin(worldBase.x * 2.15 + worldBase.z * 1.75 + uTime * 4.4);

    // Tall tussocks & seed stalks lean more gracefully into the prevailing breeze than short turf
    float tallness = clamp((bladeHeight - 0.32) / 1.05, 0.15, 1.25);
    float prevailingLean = 0.36 * tallness;
    float gustBend = (travelWave * 0.22 + microFlutter) * (0.45 + 0.65 * tallness);

    float bendFactor = pow(uv.y, 1.55);
    float totalBend = (prevailingLean + gustBend) * bendFactor;

    vWindCrest = clamp(travelWave * 0.5 + 0.5, 0.0, 1.0);

    vec4 worldPos = instanceMatrix * vec4(position, 1.0);
    worldPos.x += totalBend * bladeHeight;
    worldPos.z -= totalBend * 0.18 * bladeHeight;
    // Preserve blade arc length when bent so tips droop naturally instead of stretching upward
    worldPos.y -= min(0.48, totalBend * totalBend * 0.32) * uv.y * bladeHeight;

    vec4 mvPosition = viewMatrix * worldPos;
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const grassFragmentShader = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying float vHeight;
  varying vec3 vTint;
  varying vec2 vTrait;
  varying float vFogDepth;
  varying float vWindCrest;

  void main() {
    float clumpAO = vTrait.x;
    float isStalk = vTrait.y;

    // Watercolor golden-sunrise meadow palette: cool violet-emerald roots -> warm honey-gold tips
    vec3 deepRoot   = mix(vec3(0.18, 0.35, 0.16), vec3(0.14, 0.22, 0.24), clumpAO);
    vec3 vibrantMid = vec3(0.39, 0.64, 0.18);
    vec3 sunlitTip  = vec3(0.90, 0.87, 0.42);

    vec3 greenBlade = mix(deepRoot, vibrantMid, smoothstep(0.0, 0.52, vHeight));
    greenBlade = mix(greenBlade, sunlitTip, smoothstep(0.45, 1.0, vHeight));

    // Golden-wheat feathery seed stalks / awns arching among the green tufts
    vec3 stalkRoot = vec3(0.45, 0.44, 0.18);
    vec3 stalkHead = vec3(0.92, 0.80, 0.48);
    vec3 goldenStalk = mix(stalkRoot, stalkHead, smoothstep(0.18, 0.92, vHeight));

    vec3 blade = mix(greenBlade, goldenStalk, isStalk) * vTint;

    // Luminous subsurface sunlit bands where wind combs tall crests toward the sun
    float sheen = vWindCrest * smoothstep(0.32, 1.0, vHeight);
    blade += vec3(0.14, 0.15, 0.04) * sheen;

    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    vec3 finalColor = mix(blade, uFogColor, fogFactor);
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

const flowerVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vColor;
  varying float vFogDepth;

  void main() {
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(1.0, 0.88, 0.45);
    #endif

    vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float stemScale = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));

    float travelWave = sin(worldBase.x * 0.18 - uTime * 1.55 + worldBase.z * 0.14)
                     + 0.52 * sin(worldBase.x * 0.41 - uTime * 2.30 - worldBase.z * 0.24);
    float sway = (0.20 + travelWave * 0.16) * stemScale;

    vec4 worldPos = instanceMatrix * vec4(position, 1.0);
    worldPos.x += sway;
    worldPos.z -= sway * 0.18;

    vec4 mvPosition = viewMatrix * worldPos;
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const flowerFragmentShader = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vColor;
  varying float vFogDepth;

  void main() {
    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    gl_FragColor = vec4(mix(vColor, uFogColor, fogFactor), 1.0);
  }
`;

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface WindGrassFieldProps {
  projects: MeadowProject[];
  animateWind: boolean;
}

export function WindGrassField({ projects, animateWind }: WindGrassFieldProps) {
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);

  const bladeGeometry = useMemo(() => createGrassBladeGeometry(), []);
  const flowerGeometry = useMemo(() => {
    const g = new THREE.DodecahedronGeometry(0.085, 0);
    g.scale(1.15, 0.72, 1.15);
    g.translate(0, 0.48, 0);
    return g;
  }, []);

  const grassMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFogColor: { value: new THREE.Color('#f4c89a') },
          uFogNear: { value: 38 },
          uFogFar: { value: 118 },
        },
        vertexShader: grassVertexShader,
        fragmentShader: grassFragmentShader,
        side: THREE.DoubleSide,
      }),
    []
  );

  const flowerMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFogColor: { value: new THREE.Color('#f4c89a') },
          uFogNear: { value: 38 },
          uFogFar: { value: 118 },
        },
        vertexShader: flowerVertexShader,
        fragmentShader: flowerFragmentShader,
      }),
    []
  );

  // Populate multi-layered clumped grass (short lawn + tall wind-swept tussocks + golden seed stalks)
  useEffect(() => {
    const mesh = grassRef.current;
    if (!mesh) return;

    const tintArray = new Float32Array(GRASS_COUNT * 3);
    const traitArray = new Float32Array(GRASS_COUNT * 2);

    const dummy = new THREE.Object3D();
    let placed = 0;
    let seed = 1;

    // 1) Lush foreground framing tufts right in front of the camera
    // 2) Dense short-grass carpet pass across the main visible meadow (x: -30..30, z: -20..15)
    // 3) Full 56m panoramic meadow fill
    const FOREGROUND_QUOTA = 2600;
    const SHORT_CARPET_END = 36000;

    while (placed < GRASS_COUNT && seed < GRASS_COUNT * 5) {
      let x: number;
      let z: number;
      const isForegroundPass = placed < FOREGROUND_QUOTA;
      const isShortCarpetPass = placed >= FOREGROUND_QUOTA && placed < SHORT_CARPET_END;

      if (isForegroundPass) {
        x = (seededRandom(seed * 7 + 1) - 0.5) * 14.5;
        z = 8.4 + seededRandom(seed * 7 + 2) * 5.1;
      } else if (isShortCarpetPass) {
        x = (seededRandom(seed * 7 + 1) - 0.5) * 62.0;
        z = -22.0 + seededRandom(seed * 7 + 2) * 37.5;
      } else {
        // Bias density toward visible foreground & mid-ground while covering the full 56m panorama
        const r = Math.pow(seededRandom(seed * 7 + 1), 0.72) * FIELD_RADIUS;
        const theta = seededRandom(seed * 7 + 2) * Math.PI * 2;
        x = Math.cos(theta) * r;
        z = Math.sin(theta) * r - 1.5;
      }
      seed++;

      // Keep a small 1.15m breathing circle directly around the camera lens at (0, 14.0)
      if (Math.hypot(x - 0.0, z - 14.0) < 1.15) continue;

      // Keep grass out of the foreground mossy boulder slab (-3.55, 10.2) so the rock & cat stay clean
      if (Math.hypot(x - -3.55, z - 10.2) < 1.55) continue;

      // Extra tussock boost on foreground left & right corners to match reference framing
      const cornerFraming =
        isForegroundPass && Math.abs(x) > 1.05 && z > 10.6 ? 0.32 : 0.0;
      const tussock = THREE.MathUtils.clamp(getTussockDensity(x, z) + cornerFraming, 0, 1);

      const roleRoll = seededRandom(seed * 13 + 5);
      const isGoldenStalk = !isShortCarpetPass && tussock > 0.56 && roleRoll > 0.925;
      const isTallTussock =
        !isShortCarpetPass &&
        !isGoldenStalk &&
        ((tussock > 0.48 && roleRoll < 0.74) || (isForegroundPass && Math.abs(x) > 1.2 && roleRoll < 0.65));

      let scaleH: number;
      let scaleW: number;
      if (isGoldenStalk) {
        scaleH = 1.05 + seededRandom(seed * 5 + 3) * 0.52;
        scaleW = 0.62 + seededRandom(seed * 5 + 4) * 0.25;
      } else if (isTallTussock) {
        scaleH = 0.74 + tussock * 0.42 + seededRandom(seed * 5 + 3) * 0.34;
        scaleW = 0.92 + seededRandom(seed * 5 + 4) * 0.45;
      } else {
        // Thick, lush short meadow turf carpet between tall clumps
        scaleH = 0.32 + seededRandom(seed * 5 + 3) * 0.28;
        scaleW = 1.35 + seededRandom(seed * 5 + 4) * 0.7;
      }

      const y = getTerrainHeight(x, z, projects);

      // Bias blade facing so the built-in botanical arch leans mostly rightward (+X) with natural splay
      const yaw =
        Math.PI * 0.5 + (seededRandom(seed * 17) - 0.5) * (isTallTussock || isGoldenStalk ? 1.55 : 2.8);
      const pitch = 0.08 + seededRandom(seed * 11) * 0.18;
      const roll = (seededRandom(seed * 19) - 0.5) * 0.22;

      dummy.position.set(x, y - 0.025, z);
      dummy.rotation.set(pitch, yaw, roll);
      dummy.scale.set(scaleW, scaleH, scaleW);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      const r1 = seededRandom(seed * 3 + 1);
      const r2 = seededRandom(seed * 3 + 2);
      tintArray[placed * 3 + 0] = 0.88 + r1 * 0.24;
      tintArray[placed * 3 + 1] = 0.91 + r2 * 0.18;
      tintArray[placed * 3 + 2] = 0.82 + r1 * 0.22;

      traitArray[placed * 2 + 0] = isTallTussock ? tussock : tussock * 0.35;
      traitArray[placed * 2 + 1] = isGoldenStalk ? 1.0 : 0.0;

      placed++;
    }

    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    for (let i = placed; i < GRASS_COUNT; i++) {
      mesh.setMatrixAt(i, dummy.matrix);
    }

    bladeGeometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tintArray, 3));
    bladeGeometry.setAttribute('aTrait', new THREE.InstancedBufferAttribute(traitArray, 2));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();

    // Wildflowers (fluffy white clovers, lilac-purple clovers, white daisies, golden buttercups)
    const flowers = flowerRef.current;
    if (flowers) {
      const flowerPalette = [
        new THREE.Color('#fff9ee'), // white clover globe (abundant in foreground!)
        new THREE.Color('#fffdf8'), // meadow daisy
        new THREE.Color('#b57edc'), // purple/lilac clover
        new THREE.Color('#d991c7'), // soft rose clover
        new THREE.Color('#ffcf3d'), // golden buttercup
      ];
      let fPlaced = 0;
      let fSeed = 211;
      const FG_FLOWERS = 620;

      while (fPlaced < FLOWER_COUNT && fSeed < FLOWER_COUNT * 6) {
        let fx: number;
        let fz: number;
        if (fPlaced < FG_FLOWERS) {
          fx = -2.2 + seededRandom(fSeed * 9 + 1) * 14.0;
          fz = 7.2 + seededRandom(fSeed * 9 + 2) * 6.8;
        } else {
          const r = Math.pow(seededRandom(fSeed * 9 + 1), 0.74) * (FIELD_RADIUS - 3);
          const theta = seededRandom(fSeed * 9 + 2) * Math.PI * 2;
          fx = Math.cos(theta) * r;
          fz = Math.sin(theta) * r - 1.5;
        }
        fSeed++;

        if (Math.hypot(fx, fz - 16.5) < 1.35) continue;
        if (Math.hypot(fx - -3.55, fz - 10.2) < 1.7) continue;

        const fy = getTerrainHeight(fx, fz, projects);
        const s = (fPlaced < FG_FLOWERS ? 0.85 : 0.65) + seededRandom(fSeed * 3) * 0.75;
        dummy.position.set(fx, fy, fz);
        dummy.rotation.set(0, seededRandom(fSeed * 5) * Math.PI * 2, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        flowers.setMatrixAt(fPlaced, dummy.matrix);
        flowers.setColorAt(
          fPlaced,
          flowerPalette[Math.floor(seededRandom(fSeed * 19) * flowerPalette.length)]
        );
        fPlaced++;
      }

      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      for (let i = fPlaced; i < FLOWER_COUNT; i++) {
        flowers.setMatrixAt(i, dummy.matrix);
      }

      flowers.instanceMatrix.needsUpdate = true;
      if (flowers.instanceColor) {
        flowers.instanceColor.needsUpdate = true;
        flowerMaterial.needsUpdate = true;
      }
      flowers.computeBoundingSphere();
    }
  }, [projects, bladeGeometry, flowerMaterial]);

  useFrame(() => {
    if (!animateWind) return;
    // Shared wall-clock phase so wind gusts flow seamlessly across monitor bezels
    const syncedTime = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    grassMaterial.uniforms.uTime.value = syncedTime;
    flowerMaterial.uniforms.uTime.value = syncedTime;
  });

  return (
    <group>
      <instancedMesh
        ref={grassRef}
        args={[bladeGeometry, grassMaterial, GRASS_COUNT]}
        frustumCulled
      />
      <instancedMesh
        ref={flowerRef}
        args={[flowerGeometry, flowerMaterial, FLOWER_COUNT]}
        frustumCulled
      />
    </group>
  );
}
