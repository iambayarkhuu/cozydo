import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
import { createWatercolorMaterial } from './shaders/WatercolorMaterial';
import type { MeadowProject } from '../types';

function seeded(n: number): number {
  const x = Math.sin(n * 91.3458) * 47453.5453;
  return x - Math.floor(x);
}

interface MeadowTerrainProps {
  projects: MeadowProject[];
  animateWind: boolean;
}

export function MeadowTerrain({ projects, animateWind }: MeadowTerrainProps) {
  const pollenRef = useRef<THREE.Points>(null);

  // Rolling watercolor meadow terrain with warm golden-hour & cool meadow-shadow vertex wash
  const terrainGeometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(200, 190, 148, 148);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const lushValley = new THREE.Color('#477833');
    const sunlitCrest = new THREE.Color('#8aba48');
    const warmPath = new THREE.Color('#c9a46d');
    const temp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z, projects);
      pos.setY(i, y);

      const heightMix = THREE.MathUtils.clamp((y + 0.6) / 1.9, 0, 1);
      temp.copy(lushValley).lerp(sunlitCrest, heightMix);

      // Gentle winding dirt path curving down from the foreground meadow toward the cottage (1.4, -20.5)
      const pathCenterX = Math.sin((z + 20.5) * 0.14) * 1.8 + 1.1;
      if (z < 7.0 && z > -21.5) {
        const pathDist = Math.abs(x - pathCenterX);
        if (pathDist < 2.2) {
          const pw = 1 - THREE.MathUtils.smoothstep(pathDist, 0.55, 2.2);
          temp.lerp(warmPath, pw * 0.72);
        }
      }

      colors[i * 3 + 0] = temp.r;
      colors[i * 3 + 1] = temp.g;
      colors[i * 3 + 2] = temp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
  }, [projects]);

  const terrainMaterial = useMemo(
    () =>
      createWatercolorMaterial({
        vertexColors: true,
        shadowTint: '#4f5178',
        highlightTint: '#f8d78e',
        rimStrength: 0.18,
        granulation: 0.65,
        fogNear: 38,
        fogFar: 122,
      }),
    []
  );

  // Drifting golden morning pollen & sunbeam motes
  const pollenPositions = useMemo(() => {
    const count = 240;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 0] = (seeded(i * 3 + 1) - 0.5) * 90;
      arr[i * 3 + 1] = 0.8 + seeded(i * 3 + 2) * 6.5;
      arr[i * 3 + 2] = (seeded(i * 3 + 3) - 0.5) * 70 - 2;
    }
    return arr;
  }, []);

  useFrame(() => {
    if (!animateWind || !pollenRef.current) return;
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    pollenRef.current.rotation.y = t * 0.016;
    pollenRef.current.position.y = Math.sin(t * 0.55) * 0.2;
  });

  return (
    <group>
      <color attach="background" args={['#f4c89a']} />

      {/* Warm Golden-Sunrise Hemisphere + Directional Sun Lighting */}
      <hemisphereLight args={['#ffd9ae', '#4e597a', 0.95]} />
      <directionalLight position={[22, 16, -68]} intensity={1.85} color="#ffd89c" />
      <directionalLight position={[-16, 12, 24]} intensity={0.4} color="#c5c9f0" />

      {/* Rolling Watercolor Meadow Mesh */}
      <mesh geometry={terrainGeometry} material={terrainMaterial} />

      {/* Drifting Sunlit Morning Pollen Motes */}
      <points ref={pollenRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[pollenPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#ffe79e"
          size={0.13}
          transparent
          opacity={0.78}
          sizeAttenuation
        />
      </points>
    </group>
  );
}
