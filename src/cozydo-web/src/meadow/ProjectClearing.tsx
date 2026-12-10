import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
import type { MeadowProject } from '../types';

interface ProjectClearingProps {
  project: MeadowProject;
  allProjects: MeadowProject[];
  isSelected: boolean;
  onSelect: (id: string) => void;
  animateWind: boolean;
}

export function ProjectClearing({
  project,
  allProjects,
  isSelected,
  onSelect,
  animateWind,
}: ProjectClearingProps) {
  const [hovered, setHovered] = useState(false);
  const windmillBladesRef = useRef<THREE.Group>(null);
  const fireRef = useRef<THREE.Mesh>(null);
  const beesRef = useRef<THREE.Group>(null);

  const [x, z] = project.position;
  const y = useMemo(() => getTerrainHeight(x, z, allProjects), [x, z, allProjects]);

  const stoneRing = useMemo(() => {
    const stones: Array<{ pos: [number, number, number]; rot: number; s: number }> = [];
    const count = 14;
    for (let i = 0; i < count; i++) {
      // Leave a cozy opening on the front path side
      if (i === 3 || i === 4) continue;
      const a = (i / count) * Math.PI * 2;
      stones.push({
        pos: [Math.cos(a) * 2.55, 0.08, Math.sin(a) * 2.55],
        rot: a * 1.7,
        s: 0.22 + (i % 3) * 0.05,
      });
    }
    return stones;
  }, []);

  useFrame(() => {
    if (!animateWind) return;
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    if (windmillBladesRef.current) {
      windmillBladesRef.current.rotation.z = -t * 1.1;
    }
    if (fireRef.current) {
      const pulse = 1 + Math.sin(t * 7.5) * 0.12;
      fireRef.current.scale.set(pulse, 1 + Math.cos(t * 9.0) * 0.16, pulse);
    }
    if (beesRef.current) {
      beesRef.current.rotation.y = t * 1.6;
      beesRef.current.position.y = 1.45 + Math.sin(t * 3.2) * 0.1;
    }
  });

  const openTasks = project.tasks.filter((t) => !t.done).length;
  const doneTasks = project.tasks.length - openTasks;
  const refCount = project.fileRefs.length + project.links.length;

  return (
    <group position={[x, y, z]}>
      {/* Invisible generous click/hover hit cylinder */}
      <mesh
        position={[0, 1.1, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(project.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'default';
        }}
      >
        <cylinderGeometry args={[2.8, 2.8, 2.4, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Cozy Clearing Ground Disc & Selection Halo */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[2.5, 28]} />
        <meshLambertMaterial color={hovered || isSelected ? '#dfc08a' : '#cfa96e'} />
      </mesh>

      {(hovered || isSelected) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
          <ringGeometry args={[2.52, 2.82, 36]} />
          <meshBasicMaterial
            color={project.color}
            transparent
            opacity={isSelected ? 0.9 : 0.6}
          />
        </mesh>
      )}

      {/* Stone Ring Border */}
      {stoneRing.map((st, idx) => (
        <mesh
          key={idx}
          position={st.pos}
          rotation={[0, st.rot, 0]}
          scale={[st.s * 1.35, st.s * 0.65, st.s]}
        >
          <dodecahedronGeometry args={[1, 0]} />
          <meshLambertMaterial color="#9e978e" />
        </mesh>
      ))}

      {/* Wooden Signpost + Warm Lantern */}
      <group position={[-1.55, 0, 1.1]} rotation={[0, 0.45, 0]}>
        <mesh position={[0, 0.85, 0]}>
          <cylinderGeometry args={[0.08, 0.1, 1.7, 7]} />
          <meshLambertMaterial color="#7a5230" />
        </mesh>
        <mesh position={[0.32, 1.35, 0]}>
          <boxGeometry args={[0.78, 0.34, 0.09]} />
          <meshLambertMaterial color="#b58149" />
        </mesh>
        {/* Little hanging lantern */}
        <mesh position={[-0.22, 1.25, 0]}>
          <boxGeometry args={[0.18, 0.24, 0.18]} />
          <meshBasicMaterial color="#ffe18c" />
        </mesh>
      </group>

      {/* Landmark Theme 1: Honey Hill Beehive */}
      {project.landmark === 'beehive' && (
        <group position={[0.25, 0, -0.15]}>
          {/* Wooden stand */}
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.72, 0.8, 0.56, 8]} />
            <meshLambertMaterial color="#8d5e34" />
          </mesh>
          {/* Tiered golden beehive */}
          <mesh position={[0, 0.78, 0]}>
            <cylinderGeometry args={[0.62, 0.68, 0.42, 12]} />
            <meshLambertMaterial color="#f4b942" />
          </mesh>
          <mesh position={[0, 1.15, 0]}>
            <cylinderGeometry args={[0.5, 0.6, 0.38, 12]} />
            <meshLambertMaterial color="#f7c85c" />
          </mesh>
          <mesh position={[0, 1.48, 0]}>
            <coneGeometry args={[0.48, 0.38, 12]} />
            <meshLambertMaterial color="#e29e28" />
          </mesh>
          {/* Hive entrance */}
          <mesh position={[0, 0.74, 0.63]}>
            <boxGeometry args={[0.18, 0.2, 0.08]} />
            <meshBasicMaterial color="#3b2614" />
          </mesh>
          {/* Orbiting little golden bees */}
          <group ref={beesRef} position={[0, 1.45, 0]}>
            <mesh position={[0.85, 0.1, 0]}>
              <sphereGeometry args={[0.07, 8, 8]} />
              <meshBasicMaterial color="#ffd166" />
            </mesh>
            <mesh position={[-0.78, -0.05, 0.4]}>
              <sphereGeometry args={[0.065, 8, 8]} />
              <meshBasicMaterial color="#ffd166" />
            </mesh>
          </group>
        </group>
      )}

      {/* Landmark Theme 2: Cozy Campfire & Log Benches */}
      {project.landmark === 'campfire' && (
        <group position={[0.15, 0, -0.1]}>
          {/* Crossed firewood logs */}
          <mesh position={[0, 0.14, 0]} rotation={[0, 0.4, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.95, 7]} />
            <meshLambertMaterial color="#6e4726" />
          </mesh>
          <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0.4, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.95, 7]} />
            <meshLambertMaterial color="#5c3a1e" />
          </mesh>
          {/* Warm animated flame */}
          <mesh ref={fireRef} position={[0, 0.55, 0]}>
            <coneGeometry args={[0.38, 0.82, 7]} />
            <meshBasicMaterial color="#ff9233" />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <coneGeometry args={[0.22, 0.5, 6]} />
            <meshBasicMaterial color="#ffe07d" />
          </mesh>
          {/* Cozy log bench */}
          <mesh position={[1.15, 0.22, -0.75]} rotation={[0, -0.65, Math.PI / 2]}>
            <cylinderGeometry args={[0.2, 0.2, 1.35, 8]} />
            <meshLambertMaterial color="#8c5e37" />
          </mesh>
        </group>
      )}

      {/* Landmark Theme 3: Meadow Windmill */}
      {project.landmark === 'windmill' && (
        <group position={[0.2, 0, -0.2]}>
          <mesh position={[0, 1.05, 0]}>
            <cylinderGeometry args={[0.42, 0.68, 2.1, 8]} />
            <meshLambertMaterial color="#f5efe6" />
          </mesh>
          <mesh position={[0, 2.32, 0]}>
            <coneGeometry args={[0.54, 0.62, 8]} />
            <meshLambertMaterial color="#c96a4b" />
          </mesh>
          <group ref={windmillBladesRef} position={[0, 1.85, 0.48]}>
            <mesh>
              <boxGeometry args={[2.1, 0.16, 0.05]} />
              <meshLambertMaterial color="#d8a46f" />
            </mesh>
            <mesh>
              <boxGeometry args={[0.16, 2.1, 0.05]} />
              <meshLambertMaterial color="#d8a46f" />
            </mesh>
          </group>
        </group>
      )}

      {/* Landmark Theme 4: Sunlit Picnic Blanket & Parasol */}
      {project.landmark === 'picnic' && (
        <group position={[0.15, 0, -0.1]}>
          <mesh position={[0, 0.05, 0]} rotation={[0, 0.3, 0]}>
            <boxGeometry args={[1.7, 0.05, 1.4]} />
            <meshLambertMaterial color="#e87a64" />
          </mesh>
          {/* Wicker basket */}
          <mesh position={[0.38, 0.24, 0.2]} rotation={[0, -0.2, 0]}>
            <boxGeometry args={[0.52, 0.34, 0.38]} />
            <meshLambertMaterial color="#b98349" />
          </mesh>
          {/* Parasol */}
          <mesh position={[-0.45, 0.95, -0.35]}>
            <cylinderGeometry args={[0.05, 0.05, 1.9, 6]} />
            <meshLambertMaterial color="#7d5634" />
          </mesh>
          <mesh position={[-0.45, 1.92, -0.35]}>
            <coneGeometry args={[1.05, 0.52, 9]} />
            <meshLambertMaterial color="#fff3d6" />
          </mesh>
        </group>
      )}

      {/* Crisp Floating Clearing Signpost Pill */}
      <Html
        position={[0, 2.45, 0]}
        center
        distanceFactor={19}
        zIndexRange={[15, 0]}
      >
        <button
          type="button"
          className={`clearing-badge ${isSelected ? 'is-selected' : ''}`}
          style={{ '--accent': project.color } as React.CSSProperties}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(project.id);
          }}
        >
          <span className="clearing-dot" style={{ backgroundColor: project.color }} />
          <span className="clearing-title">{project.name}</span>
          <span className="clearing-meta">
            {project.tasks.length > 0 ? `${doneTasks}/${project.tasks.length}✓` : 'notes'}
            {refCount > 0 ? ` · ${refCount}📎` : ''}
          </span>
        </button>
      </Html>
    </group>
  );
}
