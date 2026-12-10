import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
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

  // Rolling meadow terrain geometry with stylized vertex colors (earthy clearing paths + lush hills)
  const terrainGeometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(180, 180, 148, 148);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const lushLow = new THREE.Color('#4f8434');
    const sunlitHigh = new THREE.Color('#7db546');
    const warmEarth = new THREE.Color('#c9a66b');
    const temp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z, projects);
      pos.setY(i, y);

      const heightMix = THREE.MathUtils.clamp((y + 1.5) / 4.2, 0, 1);
      temp.copy(lushLow).lerp(sunlitHigh, heightMix);

      // Blend warm earthy clearing soil inside each project spot & gentle central trail
      let earthWeight = 0;
      for (const p of projects) {
        const d = Math.hypot(x - p.position[0], z - p.position[1]);
        if (d < 3.6) {
          earthWeight = Math.max(earthWeight, 1 - THREE.MathUtils.smoothstep(d, 1.8, 3.6));
        }
      }
      if (earthWeight > 0) {
        temp.lerp(warmEarth, earthWeight * 0.82);
      }

      colors[i * 3 + 0] = temp.r;
      colors[i * 3 + 1] = temp.g;
      colors[i * 3 + 2] = temp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
  }, [projects]);

  // Perimeter trees framing the wider multi-monitor horizon hills
  const trees = useMemo(() => {
    const list: Array<{
      pos: [number, number, number];
      scale: number;
      kind: 'pine' | 'oak';
      tint: string;
    }> = [];
    const count = 64;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + seeded(i * 3) * 0.12;
      const radius = 40 + seeded(i * 7 + 1) * 22;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius - 3;
      const y = getTerrainHeight(x, z, projects);
      list.push({
        pos: [x, y, z],
        scale: 0.95 + seeded(i * 11) * 0.85,
        kind: i % 3 === 0 ? 'oak' : 'pine',
        tint: i % 2 === 0 ? '#467a31' : '#588e3a',
      });
    }
    return list;
  }, [projects]);

  // Stepping stones linking project clearings toward the meadow center (0, -4)
  const steppingStones = useMemo(() => {
    const stones: Array<{ pos: [number, number, number]; rot: number; scale: number }> = [];
    const hub: [number, number] = [0, -4.5];
    projects.forEach((p, pIdx) => {
      const dist = Math.hypot(p.position[0] - hub[0], p.position[1] - hub[1]);
      const steps = Math.max(3, Math.floor(dist / 1.45));
      for (let s = 2; s < steps - 1; s++) {
        const t = s / steps;
        const wobble = Math.sin(t * Math.PI * 2 + pIdx) * 0.45;
        const x = THREE.MathUtils.lerp(hub[0], p.position[0], t) + wobble;
        const z = THREE.MathUtils.lerp(hub[1], p.position[1], t) - wobble * 0.5;
        const y = getTerrainHeight(x, z, projects);
        stones.push({
          pos: [x, y + 0.03, z],
          rot: seeded(pIdx * 31 + s) * Math.PI,
          scale: 0.28 + seeded(pIdx * 17 + s) * 0.14,
        });
      }
    });
    return stones;
  }, [projects]);

  // Drifting golden pollen motes across the wide meadow
  const pollenPositions = useMemo(() => {
    const count = 220;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 0] = (seeded(i * 3 + 1) - 0.5) * 90;
      arr[i * 3 + 1] = 1.0 + seeded(i * 3 + 2) * 7.0;
      arr[i * 3 + 2] = (seeded(i * 3 + 3) - 0.5) * 72 - 3;
    }
    return arr;
  }, []);

  useFrame(() => {
    if (!animateWind || !pollenRef.current) return;
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    pollenRef.current.rotation.y = t * 0.018;
    pollenRef.current.position.y = Math.sin(t * 0.6) * 0.22;
  });

  return (
    <group>
      <color attach="background" args={['#f4e1c1']} />
      <fog attach="fog" args={['#f4e1c1', 42, 118]} />

      <Sky
        distance={450000}
        sunPosition={[45, 18, -35]}
        inclination={0.52}
        azimuth={0.22}
        turbidity={6.5}
        rayleigh={1.35}
      />

      {/* Warm Golden-Hour Lighting */}
      <hemisphereLight args={['#d8eeff', '#597d35', 0.95]} />
      <directionalLight position={[28, 32, -18]} intensity={1.75} color="#fff1d0" />
      <directionalLight position={[-18, 12, 22]} intensity={0.35} color="#ffd9a8" />

      {/* Stylized Fluffy Low-Poly Clouds */}
      {[
        [-18, 17, -28, 1.4],
        [14, 19, -32, 1.7],
        [26, 16, -18, 1.1],
        [-26, 18, -12, 1.2],
      ].map(([cx, cy, cz, cs], idx) => (
        <group key={idx} position={[cx, cy, cz]} scale={cs}>
          <mesh position={[0, 0, 0]}>
            <icosahedronGeometry args={[2.2, 1]} />
            <meshLambertMaterial color="#fffaf0" transparent opacity={0.92} />
          </mesh>
          <mesh position={[1.9, -0.3, 0.3]}>
            <icosahedronGeometry args={[1.6, 1]} />
            <meshLambertMaterial color="#fffaf0" transparent opacity={0.9} />
          </mesh>
          <mesh position={[-1.8, -0.35, -0.2]}>
            <icosahedronGeometry args={[1.5, 1]} />
            <meshLambertMaterial color="#fffaf0" transparent opacity={0.9} />
          </mesh>
        </group>
      ))}

      {/* Rolling Meadow Mesh */}
      <mesh geometry={terrainGeometry}>
        <meshLambertMaterial vertexColors />
      </mesh>

      {/* Stepping Stones */}
      {steppingStones.map((st, idx) => (
        <mesh
          key={idx}
          position={st.pos}
          rotation={[0, st.rot, 0]}
          scale={[st.scale * 1.3, st.scale * 0.35, st.scale]}
        >
          <dodecahedronGeometry args={[1, 0]} />
          <meshLambertMaterial color="#b5aca0" />
        </mesh>
      ))}

      {/* Perimeter Horizon Trees */}
      {trees.map((tree, idx) => (
        <group key={idx} position={tree.pos} scale={tree.scale}>
          {/* Trunk */}
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.18, 0.28, 1.6, 7]} />
            <meshLambertMaterial color="#7c5836" />
          </mesh>
          {tree.kind === 'pine' ? (
            <>
              <mesh position={[0, 2.2, 0]}>
                <coneGeometry args={[1.35, 2.2, 7]} />
                <meshLambertMaterial color={tree.tint} />
              </mesh>
              <mesh position={[0, 3.35, 0]}>
                <coneGeometry args={[1.0, 1.9, 7]} />
                <meshLambertMaterial color="#5c963e" />
              </mesh>
            </>
          ) : (
            <>
              <mesh position={[0, 2.5, 0]}>
                <dodecahedronGeometry args={[1.45, 1]} />
                <meshLambertMaterial color={tree.tint} />
              </mesh>
              <mesh position={[0.75, 2.2, 0.4]}>
                <dodecahedronGeometry args={[0.95, 1]} />
                <meshLambertMaterial color="#6ca647" />
              </mesh>
            </>
          )}
        </group>
      ))}

      {/* Drifting Sunlit Pollen Motes */}
      <points ref={pollenRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[pollenPositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          color="#fff3b0"
          size={0.14}
          transparent
          opacity={0.75}
          sizeAttenuation
        />
      </points>
    </group>
  );
}
