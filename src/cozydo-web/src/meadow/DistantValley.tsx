import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
import { createWatercolorMaterial, SUN_DIRECTION } from './shaders/WatercolorMaterial';
import type { MeadowProject } from '../types';

function seeded(n: number): number {
  const x = Math.sin(n * 91.3458 + 14.23) * 47453.5453;
  return x - Math.floor(x);
}

// Painterly Sunrise Sky Dome Shader (golden-peach horizon -> rose -> watercolor cerulean blue + sun glow)
const skyVertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const skyFragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -0.1, 1.0);

    // Subtle watercolor wash paper texture across the sky
    float wash = (sin(d.x * 19.0 + d.y * 14.0) + cos(d.z * 17.0 - d.y * 23.0)) * 0.012;
    float hc = clamp(h + wash, 0.0, 1.0);

    vec3 horizonGold = vec3(0.99, 0.82, 0.56);
    vec3 warmApricot = vec3(0.94, 0.67, 0.56);
    vec3 softPeriwinkle = vec3(0.54, 0.62, 0.83);
    vec3 zenithBlue = vec3(0.25, 0.42, 0.70);

    vec3 col = mix(horizonGold, warmApricot, smoothstep(0.0, 0.11, hc));
    col = mix(col, softPeriwinkle, smoothstep(0.09, 0.28, hc));
    col = mix(col, zenithBlue, smoothstep(0.24, 0.68, hc));

    // Glowing morning sun disc & warm atmospheric halo over the valley ridge
    float sunDot = max(dot(d, uSunDir), 0.0);
    float halo = pow(sunDot, 7.0) * 0.48 + pow(sunDot, 36.0) * 0.55;
    float disc = smoothstep(0.9982, 0.9994, sunDot);
    col += vec3(1.0, 0.84, 0.52) * halo;
    col = mix(col, vec3(1.0, 0.98, 0.88), disc);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Volumetric 3D Watercolor Cloud Shader (apricot-gold sun rims + rose midtones + periwinkle cloud bases)
const cloudVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const cloudFragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    float sunLit = dot(N, uSunDir) * 0.5 + 0.5;
    float topness = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    float wash = sin(vWorldPos.x * 0.35 + vWorldPos.y * 0.45) * 0.06;

    vec3 shadowSlate = vec3(0.49, 0.53, 0.73);
    vec3 roseMid     = vec3(0.93, 0.74, 0.66);
    vec3 sunlitCream = vec3(1.00, 0.93, 0.78);

    float band = clamp(sunLit * 0.62 + topness * 0.44 + wash, 0.0, 1.0);
    vec3 col = mix(shadowSlate, roseMid, smoothstep(0.22, 0.56, band));
    col = mix(col, sunlitCream, smoothstep(0.52, 0.84, band));

    gl_FragColor = vec4(col, 0.96);
  }
`;

interface DistantValleyProps {
  projects: MeadowProject[];
  animateWind: boolean;
}

export function DistantValley({ projects, animateWind }: DistantValleyProps) {
  const smokeGroupRef = useRef<THREE.Group>(null);
  const cloudsGroupRef = useRef<THREE.Group>(null);

  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSunDir: { value: SUN_DIRECTION.clone() } },
        vertexShader: skyVertexShader,
        fragmentShader: skyFragmentShader,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  const cloudMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSunDir: { value: SUN_DIRECTION.clone() } },
        vertexShader: cloudVertexShader,
        fragmentShader: cloudFragmentShader,
        transparent: true,
      }),
    []
  );

  // Far alpine mountain range & closer wooded ridge spanning wide multi-monitor panoramas
  const { farMountainGeo, nearRidgeGeo } = useMemo(() => {
    const buildRidge = (
      width: number,
      depth: number,
      segsX: number,
      peakHeight: number,
      seedOffset: number
    ) => {
      const g = new THREE.PlaneGeometry(width, depth, segsX, 18);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position;
      const cols = new Float32Array(pos.count * 3);

      const baseCol = new THREE.Color(seedOffset === 0 ? '#5c6d96' : '#4a6868');
      const snowCol = new THREE.Color(seedOffset === 0 ? '#dfd9e8' : '#7b9971');
      const c = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const frontFalloff = Math.sin(
          THREE.MathUtils.clamp((z + depth * 0.5) / depth, 0, 1) * Math.PI
        );

        // Dip slightly around x = 8..16 so the rising golden sun peeks over a valley saddle!
        const sunSaddle = 1.0 - 0.48 * Math.exp(-Math.pow((x - 11.5) / 14.0, 2));
        const ridgeWave =
          Math.abs(Math.sin(x * 0.055 + seedOffset)) * 0.62 +
          Math.abs(Math.cos(x * 0.12 - seedOffset * 1.7)) * 0.28 +
          Math.sin(x * 0.24 + z * 0.15) * 0.1;

        const y = ridgeWave * peakHeight * frontFalloff * sunSaddle - 0.6;
        pos.setY(i, y);

        const t = THREE.MathUtils.clamp(y / (peakHeight * 0.72), 0, 1);
        c.copy(baseCol).lerp(snowCol, t * t);
        cols[i * 3 + 0] = c.r;
        cols[i * 3 + 1] = c.g;
        cols[i * 3 + 2] = c.b;
      }

      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.computeVertexNormals();
      return g;
    };

    return {
      farMountainGeo: buildRidge(260, 34, 120, 16.5, 0),
      nearRidgeGeo: buildRidge(230, 24, 96, 8.2, 2.4),
    };
  }, []);

  const mountainMat = useMemo(
    () =>
      createWatercolorMaterial({
        vertexColors: true,
        shadowTint: '#4f5580',
        highlightTint: '#f7cba0',
        rimStrength: 0.22,
        fogNear: 55,
        fogFar: 145,
      }),
    []
  );

  // Materials for the Cozy Mid-Ground Stone & Timber Cottage
  const cottageWallMat = useMemo(
    () => createWatercolorMaterial({ color: '#eedcc2', rimStrength: 0.3 }),
    []
  );
  const cottageRoofMat = useMemo(
    () => createWatercolorMaterial({ color: '#6f5348', highlightTint: '#e8a87c', rimStrength: 0.42 }),
    []
  );
  const cottageTimberMat = useMemo(
    () => createWatercolorMaterial({ color: '#5b3f2b', rimStrength: 0.22 }),
    []
  );
  const cottageStoneMat = useMemo(
    () => createWatercolorMaterial({ color: '#8a8583', rimStrength: 0.28 }),
    []
  );
  const pineFoliageMat = useMemo(
    () => createWatercolorMaterial({ color: '#476f42', highlightTint: '#d8c977', rimStrength: 0.4 }),
    []
  );

  // Towering sunlit cumulus cloud banks matching the concept painting
  const cloudBanks = useMemo(
    () => [
      { pos: [-26, 17.5, -72] as [number, number, number], scale: 1.55, puffs: [
        [0, 0, 0, 4.2], [3.6, -0.8, 0.5, 3.3], [-3.8, -1.1, -0.4, 3.1], [1.6, 2.6, -0.3, 3.0], [-1.7, 2.1, 0.2, 2.7]
      ]},
      { pos: [-4, 15.0, -76] as [number, number, number], scale: 1.45, puffs: [
        [0, 0, 0, 4.4], [3.9, -0.9, 0.3, 3.2], [-3.5, -0.7, 0.4, 3.4], [0.8, 2.8, 0, 3.1]
      ]},
      { pos: [27, 16.5, -70] as [number, number, number], scale: 1.65, puffs: [
        [0, 0, 0, 4.5], [-4.0, -1.0, 0.4, 3.4], [4.1, -0.7, -0.3, 3.5], [1.4, 2.9, 0.2, 3.2], [-1.5, 2.2, -0.2, 2.8]
      ]},
      { pos: [-54, 15.5, -68] as [number, number, number], scale: 1.4, puffs: [
        [0, 0, 0, 4.0], [3.4, -0.8, 0.2, 3.0], [-3.2, -0.9, -0.2, 2.9]
      ]},
      { pos: [56, 15.8, -68] as [number, number, number], scale: 1.45, puffs: [
        [0, 0, 0, 4.1], [3.5, -0.7, 0.2, 3.1], [-3.3, -0.9, -0.2, 3.0]
      ]},
    ],
    []
  );

  // Mid-ground pine & woodland trees flanking the cottage valley
  const valleyTrees = useMemo(() => {
    const arr: Array<{ pos: [number, number, number]; s: number }> = [];
    for (let i = 0; i < 42; i++) {
      const x = -68 + (i / 41) * 136 + (seeded(i * 5) - 0.5) * 2.4;
      // Leave a cozy clearing gap right around the cottage (x = -3.5..6.5)
      if (x > -3.2 && x < 6.2) continue;
      const z = -22 - seeded(i * 11 + 3) * 14;
      const y = getTerrainHeight(x, z, projects);
      arr.push({ pos: [x, y, z], s: 0.85 + seeded(i * 17) * 0.75 });
    }
    return arr;
  }, [projects]);

  const cottageX = 1.4;
  const cottageZ = -20.5;
  const cottageY = useMemo(
    () => getTerrainHeight(cottageX, cottageZ, projects),
    [projects]
  );

  useFrame(() => {
    if (!animateWind) return;
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;

    // Gentle rising chimney smoke puffs
    if (smokeGroupRef.current) {
      smokeGroupRef.current.children.forEach((child, idx) => {
        const phase = (t * 0.28 + idx * 0.25) % 1.0;
        child.position.y = phase * 3.1;
        child.position.x = Math.sin(phase * 4.0 + idx) * 0.35 + phase * 0.55;
        const sc = 0.24 + phase * 0.48;
        child.scale.setScalar(sc);
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
          child.material.opacity = Math.sin(phase * Math.PI) * 0.55;
        }
      });
    }

    if (cloudsGroupRef.current) {
      cloudsGroupRef.current.position.x = Math.sin(t * 0.015) * 1.8;
    }
  });

  return (
    <group>
      {/* Painterly Sunrise Sky Sphere */}
      <mesh material={skyMaterial}>
        <sphereGeometry args={[168, 40, 28]} />
      </mesh>

      {/* Distant Snow-Dusted Alpine Mountains & Wooded Foothills */}
      <mesh geometry={farMountainGeo} material={mountainMat} position={[0, -0.4, -74]} />
      <mesh geometry={nearRidgeGeo} material={mountainMat} position={[0, -0.5, -48]} />

      {/* Soft Morning Valley Mist Ribbons */}
      {[-34, -44, -58].map((mz, idx) => (
        <mesh key={idx} position={[0, 1.3 + idx * 0.55, mz]}>
          <planeGeometry args={[220, 4.2]} />
          <meshBasicMaterial
            color="#f7dfc0"
            transparent
            opacity={0.26 - idx * 0.05}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Volumetric 3D Watercolor Cumulus Clouds */}
      <group ref={cloudsGroupRef}>
        {cloudBanks.map((bank, bIdx) => (
          <group key={bIdx} position={bank.pos} scale={bank.scale}>
            {bank.puffs.map(([px, py, pz, r], pIdx) => (
              <mesh key={pIdx} position={[px, py, pz]} material={cloudMaterial}>
                <icosahedronGeometry args={[r, 2]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Cozy 3D Stone & Timber Meadow Cottage with Glowing Windows & Smoking Chimney */}
      <group position={[cottageX, cottageY, cottageZ]} rotation={[0, -0.28, 0]}>
        {/* Main plaster & stone body */}
        <mesh position={[0, 1.15, 0]} material={cottageWallMat}>
          <boxGeometry args={[3.8, 2.3, 2.9]} />
        </mesh>
        {/* Pitched gabled roof */}
        <mesh position={[0, 2.95, 0]} rotation={[0, Math.PI / 4, 0]} material={cottageRoofMat}>
          <coneGeometry args={[3.15, 1.75, 4]} />
        </mesh>
        {/* Cozy front gable wing */}
        <mesh position={[-0.55, 1.0, 1.15]} material={cottageWallMat}>
          <boxGeometry args={[1.85, 2.0, 1.2]} />
        </mesh>
        <mesh
          position={[-0.55, 2.45, 1.15]}
          rotation={[0, Math.PI / 4, 0]}
          material={cottageRoofMat}
        >
          <coneGeometry args={[1.55, 1.15, 4]} />
        </mesh>
        {/* Timber beams & wooden door */}
        <mesh position={[-0.55, 0.72, 1.77]} material={cottageTimberMat}>
          <boxGeometry args={[0.58, 1.25, 0.08]} />
        </mesh>
        {/* Warm glowing cottage windows (picked up by Bloom!) */}
        {[
          [0.95, 1.18, 1.47],
          [-0.55, 1.78, 1.77],
          [1.92, 1.18, 0.25],
        ].map(([wx, wy, wz], idx) => (
          <mesh
            key={idx}
            position={[wx, wy, wz]}
            rotation={[0, idx === 2 ? Math.PI / 2 : 0, 0]}
          >
            <planeGeometry args={[0.56, 0.62]} />
            <meshBasicMaterial color="#ffe29a" />
          </mesh>
        ))}
        {/* Stone chimney + animated smoke puffs */}
        <mesh position={[1.15, 2.95, -0.45]} material={cottageStoneMat}>
          <boxGeometry args={[0.58, 2.1, 0.58]} />
        </mesh>
        <group ref={smokeGroupRef} position={[1.15, 4.1, -0.45]}>
          {[0, 1, 2, 3].map((idx) => (
            <mesh key={idx}>
              <icosahedronGeometry args={[1, 1]} />
              <meshBasicMaterial color="#fff6e8" transparent opacity={0.4} depthWrite={false} />
            </mesh>
          ))}
        </group>

        {/* Mid-ground rustic pasture fence beside the cottage */}
        {[-5.2, -3.8, -2.4, 2.6, 4.0, 5.4].map((fx, idx) => (
          <group key={idx} position={[fx, 0, 1.7]}>
            <mesh position={[0, 0.42, 0]} material={cottageTimberMat}>
              <boxGeometry args={[0.12, 0.85, 0.12]} />
            </mesh>
            {idx !== 2 && idx !== 5 && (
              <>
                <mesh position={[0.7, 0.58, 0]} material={cottageTimberMat}>
                  <boxGeometry args={[1.45, 0.08, 0.06]} />
                </mesh>
                <mesh position={[0.7, 0.32, 0]} material={cottageTimberMat}>
                  <boxGeometry args={[1.45, 0.08, 0.06]} />
                </mesh>
              </>
            )}
          </group>
        ))}
      </group>

      {/* Woodland Pine & Bushy Trees Flanking the Valley */}
      {valleyTrees.map((tr, idx) => (
        <group key={idx} position={tr.pos} scale={tr.s}>
          <mesh position={[0, 0.75, 0]} material={cottageTimberMat}>
            <cylinderGeometry args={[0.15, 0.24, 1.5, 6]} />
          </mesh>
          <mesh position={[0, 2.0, 0]} material={pineFoliageMat}>
            <coneGeometry args={[1.25, 2.1, 7]} />
          </mesh>
          <mesh position={[0, 3.1, 0]} material={pineFoliageMat}>
            <coneGeometry args={[0.95, 1.85, 7]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
