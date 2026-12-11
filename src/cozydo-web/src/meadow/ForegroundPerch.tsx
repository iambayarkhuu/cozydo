import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
import { createWatercolorMaterial } from './shaders/WatercolorMaterial';
import type { MeadowProject } from '../types';

interface ForegroundPerchProps {
  projects: MeadowProject[];
  animateWind: boolean;
}

// World-space coordinates exported so AnimalSanctuary places the sleeping cat flush on the boulder!
export const ROCK_PERCH_ANCHOR = {
  x: -3.55,
  z: 10.2,
  topOffset: 0.96,
};

export function ForegroundPerch({ projects, animateWind }: ForegroundPerchProps) {
  const lanternRef = useRef<THREE.Group>(null);
  const leavesRef = useRef<THREE.Group>(null);

  const groundY = useMemo(
    () => getTerrainHeight(ROCK_PERCH_ANCHOR.x, ROCK_PERCH_ANCHOR.z, projects),
    [projects]
  );

  const stoneMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#7c7672',
        shadowTint: '#484364',
        highlightTint: '#f2c894',
        rimStrength: 0.38,
        granulation: 0.75,
      }),
    []
  );

  const mossMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#5a8738',
        highlightTint: '#d8db6e',
        rimStrength: 0.35,
      }),
    []
  );

  const barkMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#5a402c',
        shadowTint: '#3e3352',
        highlightTint: '#d99f6c',
        rimStrength: 0.3,
      }),
    []
  );

  const fenceWoodMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#73543b',
        highlightTint: '#e3b07e',
        rimStrength: 0.32,
      }),
    []
  );

  const leafWarmMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#5f8d37',
        shadowTint: '#3c4c63',
        highlightTint: '#f6d16b',
        rimStrength: 0.52,
      }),
    []
  );

  const ironMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#342c2a',
        rimStrength: 0.25,
      }),
    []
  );

  // Clustered fluffy watercolor foliage puffs arching from the upper-left tree bough
  const foliagePuffs = useMemo(
    () => [
      [-1.1, 3.6, 0.3, 0.95],
      [-0.2, 3.85, 0.4, 0.85],
      [0.65, 3.7, 0.2, 0.76],
      [-1.75, 2.85, 0.5, 0.92],
      [-0.85, 3.05, 0.6, 0.78],
      [-2.1, 2.0, 0.3, 0.88],
      [1.25, 3.85, -0.1, 0.65],
    ],
    []
  );

  useFrame(() => {
    if (!animateWind) return;
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    if (lanternRef.current) {
      lanternRef.current.rotation.z = Math.sin(t * 1.35) * 0.045 + 0.02;
      lanternRef.current.rotation.x = Math.cos(t * 1.05) * 0.025;
    }
    if (leavesRef.current) {
      leavesRef.current.rotation.z = Math.sin(t * 1.2) * 0.02;
    }
  });

  return (
    <group position={[ROCK_PERCH_ANCHOR.x, groundY, ROCK_PERCH_ANCHOR.z]}>
      {/* Layered 3D Mossy Sun-Warmed Boulder Perch (lower-left foreground hero rock) */}
      <group>
        {/* Main flat-topped boulder slab */}
        <mesh position={[0, 0.45, 0]} scale={[1.55, 0.52, 1.18]} material={stoneMat}>
          <dodecahedronGeometry args={[1.05, 1]} />
        </mesh>
        {/* Secondary supporting boulders */}
        <mesh position={[-1.15, 0.34, 0.28]} scale={[0.95, 0.46, 0.88]} material={stoneMat}>
          <dodecahedronGeometry args={[0.9, 1]} />
        </mesh>
        <mesh position={[1.08, 0.26, 0.32]} scale={[0.78, 0.36, 0.72]} material={stoneMat}>
          <dodecahedronGeometry args={[0.85, 1]} />
        </mesh>
        {/* Soft mossy cushion patches along the boulder edges */}
        <mesh position={[-0.78, 0.82, 0.24]} scale={[0.58, 0.14, 0.46]} material={mossMat}>
          <icosahedronGeometry args={[0.8, 1]} />
        </mesh>
        <mesh position={[0.74, 0.78, -0.22]} scale={[0.48, 0.12, 0.42]} material={mossMat}>
          <icosahedronGeometry args={[0.75, 1]} />
        </mesh>
      </group>

      {/* Rustic Split-Rail Wooden Fence Angling Behind the Boulder */}
      <group position={[-2.35, 0.05, -0.95]} rotation={[0, 0.24, 0]}>
        {[0, 1.35, 2.7].map((px, idx) => (
          <group key={idx} position={[px, 0, 0]}>
            <mesh position={[0, 0.62, 0]} rotation={[0, 0, (idx - 1) * 0.03]} material={fenceWoodMat}>
              <boxGeometry args={[0.16, 1.28, 0.15]} />
            </mesh>
            {idx < 2 && (
              <>
                <mesh position={[0.68, 0.92, 0.05]} rotation={[0, 0, -0.02]} material={fenceWoodMat}>
                  <boxGeometry args={[1.46, 0.13, 0.06]} />
                </mesh>
                <mesh position={[0.68, 0.52, 0.05]} rotation={[0, 0, 0.015]} material={fenceWoodMat}>
                  <boxGeometry args={[1.46, 0.13, 0.06]} />
                </mesh>
              </>
            )}
          </group>
        ))}
      </group>

      {/* Framing Left Tree Trunk, Arching Bough & Glowing Hanging Iron Lantern */}
      <group position={[-1.95, 0, -0.55]}>
        {/* Gnarled trunk on far left edge */}
        <mesh position={[-0.75, 2.1, 0]} rotation={[0, 0, -0.14]} material={barkMat}>
          <cylinderGeometry args={[0.36, 0.56, 4.5, 9]} />
        </mesh>
        {/* Arching bough reaching out over the rock perch */}
        <mesh position={[0.35, 3.25, 0.18]} rotation={[0.08, 0, -1.18]} material={barkMat}>
          <cylinderGeometry args={[0.13, 0.26, 2.55, 8]} />
        </mesh>

        {/* Clustered Watercolor Leaf Canopy */}
        <group ref={leavesRef}>
          {foliagePuffs.map(([lx, ly, lz, ls], idx) => (
            <mesh key={idx} position={[lx, ly, lz]} scale={ls} material={leafWarmMat}>
              <icosahedronGeometry args={[0.85, 1]} />
            </mesh>
          ))}
        </group>

        {/* Swaying Wrought-Iron Hanging Lantern */}
        <group ref={lanternRef} position={[0.62, 2.86, 0.24]}>
          {/* Chain */}
          <mesh position={[0, -0.22, 0]} material={ironMat}>
            <cylinderGeometry args={[0.022, 0.022, 0.44, 6]} />
          </mesh>
          {/* Lantern cap */}
          <mesh position={[0, -0.48, 0]} rotation={[0, Math.PI / 4, 0]} material={ironMat}>
            <coneGeometry args={[0.26, 0.22, 4]} />
          </mesh>
          {/* Glowing warm amber glass core (picked up by Bloom!) */}
          <mesh position={[0, -0.72, 0]}>
            <boxGeometry args={[0.27, 0.36, 0.27]} />
            <meshBasicMaterial color="#ffd275" />
          </mesh>
          {/* Lantern base */}
          <mesh position={[0, -0.94, 0]} material={ironMat}>
            <boxGeometry args={[0.33, 0.07, 0.33]} />
          </mesh>
          {/* Real warm point light illuminating the sleeping cat & mossy rock below */}
          <pointLight
            position={[0.2, -0.75, 0.3]}
            color="#ffbe5c"
            intensity={2.4}
            distance={6.5}
            decay={1.6}
          />
        </group>
      </group>
    </group>
  );
}
