import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { createWatercolorMaterial } from '../shaders/WatercolorMaterial';

interface StarterPetProps {
  animate: boolean;
  onPetted?: (message: string) => void;
}

function PetHeartBubble({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <Html position={[0, 1.05, 0]} center zIndexRange={[20, 0]}>
      <div className="pet-heart-pop">♡</div>
    </Html>
  );
}

/**
 * Built-in 3D Sleeping Ginger Tabby Cat ("Marmalade") curled on the warm foreground boulder.
 * Features calm breathing chest motion, subtle ear twitches, tail sway, and click-to-pet reaction.
 */
export function SleepingGingerCat3D({ animate, onPetted }: StarterPetProps) {
  const bodyRef = useRef<THREE.Group>(null);
  const earLeftRef = useRef<THREE.Mesh>(null);
  const tailRef = useRef<THREE.Group>(null);
  const [pettedAt, setPettedAt] = useState<number>(0);

  const gingerMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#df7b30',
        shadowTint: '#6a4864',
        highlightTint: '#ffd88f',
        rimStrength: 0.56,
      }),
    []
  );

  const stripeMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#ad4d18',
        highlightTint: '#eb9d56',
        rimStrength: 0.35,
      }),
    []
  );

  const creamMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#fff4e0',
        shadowTint: '#85789c',
        highlightTint: '#fff9ec',
        rimStrength: 0.45,
      }),
    []
  );

  const noseMat = useMemo(
    () => createWatercolorMaterial({ color: '#e27f77', rimStrength: 0.2 }),
    []
  );

  const showHeart = pettedAt > 0 && performance.now() - pettedAt < 1800;

  useFrame(() => {
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    const sincePet = pettedAt > 0 ? (performance.now() - pettedAt) * 0.001 : 99;
    const petBounce = sincePet < 1.1 ? Math.sin(sincePet * Math.PI * 2.5) * Math.exp(-sincePet * 2.5) * 0.08 : 0;

    if (bodyRef.current) {
      const breath = animate ? Math.sin(t * 1.55) * 0.036 : 0;
      bodyRef.current.scale.set(1 + breath * 0.4, 1 + breath + petBounce, 1 + breath * 0.4);
    }

    if (animate && earLeftRef.current) {
      // Gentle ear twitch every ~6.5 seconds
      const cycle = t % 6.5;
      const twitch = cycle < 0.28 ? Math.sin((cycle / 0.28) * Math.PI * 2) * 0.24 : 0;
      earLeftRef.current.rotation.z = 0.28 + twitch;
    }

    if (animate && tailRef.current) {
      const tailSpeed = sincePet < 1.8 ? 5.2 : 1.1;
      tailRef.current.rotation.y = Math.sin(t * tailSpeed) * (sincePet < 1.8 ? 0.22 : 0.07);
    }
  });

  return (
    <group
      scale={1.08}
      onClick={(e) => {
        e.stopPropagation();
        setPettedAt(performance.now());
        onPetted?.('Marmalade purrs softly in the morning sun ♡');
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
      }}
    >
      <PetHeartBubble active={showHeart} />

      {/* Cozy curled sleeping body */}
      <group ref={bodyRef}>
        <mesh position={[-0.08, 0.26, -0.02]} scale={[1.28, 0.72, 0.96]} material={gingerMat}>
          <sphereGeometry args={[0.46, 20, 16]} />
        </mesh>
        {/* Soft cream belly fluff */}
        <mesh position={[0.04, 0.16, 0.22]} scale={[0.92, 0.45, 0.64]} material={creamMat}>
          <sphereGeometry args={[0.36, 16, 12]} />
        </mesh>
        {/* Ginger tabby back stripes */}
        {[-0.22, -0.04, 0.14].map((sx, idx) => (
          <mesh
            key={idx}
            position={[sx, 0.52, -0.04]}
            rotation={[0, 0.15, 0]}
            scale={[0.14, 0.12, 0.68]}
            material={stripeMat}
          >
            <sphereGeometry args={[0.42, 12, 10]} />
          </mesh>
        ))}

        {/* Resting tabby head tucked over front paws */}
        <group position={[0.42, 0.34, 0.18]} rotation={[0.08, 0.22, -0.08]}>
          <mesh scale={[1.05, 0.92, 0.98]} material={gingerMat}>
            <sphereGeometry args={[0.29, 18, 16]} />
          </mesh>
          {/* Cream cheeks & muzzle */}
          <mesh position={[0.08, -0.08, 0.18]} scale={[0.88, 0.58, 0.65]} material={creamMat}>
            <sphereGeometry args={[0.21, 14, 12]} />
          </mesh>
          {/* Little pink nose */}
          <mesh position={[0.13, -0.04, 0.3]} scale={[1.1, 0.8, 0.8]} material={noseMat}>
            <sphereGeometry args={[0.036, 10, 8]} />
          </mesh>
          {/* Peaceful closed sleeping eyelids */}
          <mesh position={[0.02, 0.02, 0.265]} rotation={[0, 0, -0.14]} material={stripeMat}>
            <boxGeometry args={[0.085, 0.018, 0.03]} />
          </mesh>
          <mesh position={[0.18, 0.02, 0.22]} rotation={[0, -0.45, 0.1]} material={stripeMat}>
            <boxGeometry args={[0.085, 0.018, 0.03]} />
          </mesh>

          {/* Pointed tabby ears */}
          <mesh
            ref={earLeftRef}
            position={[-0.12, 0.25, 0.02]}
            rotation={[0.12, 0, 0.28]}
            material={gingerMat}
          >
            <coneGeometry args={[0.11, 0.23, 6]} />
          </mesh>
          <mesh position={[0.16, 0.25, -0.03]} rotation={[0.12, -0.25, -0.26]} material={gingerMat}>
            <coneGeometry args={[0.11, 0.23, 6]} />
          </mesh>
        </group>

        {/* Tucked white paws under chin */}
        <mesh position={[0.38, 0.09, 0.36]} scale={[0.9, 0.55, 1.15]} material={creamMat}>
          <sphereGeometry args={[0.115, 12, 10]} />
        </mesh>
        <mesh position={[0.54, 0.09, 0.27]} scale={[0.9, 0.55, 1.15]} material={creamMat}>
          <sphereGeometry args={[0.11, 12, 10]} />
        </mesh>

        {/* Curled fluffy tail with cream tip */}
        <group ref={tailRef} position={[-0.48, 0.16, 0.12]}>
          <mesh position={[0.05, 0, 0.22]} rotation={[0, 0.5, Math.PI / 2]} material={gingerMat}>
            <cylinderGeometry args={[0.075, 0.09, 0.52, 10]} />
          </mesh>
          <mesh position={[0.25, 0, 0.34]} scale={[1.15, 0.85, 0.95]} material={creamMat}>
            <sphereGeometry args={[0.085, 10, 10]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/**
 * Built-in 3D Sunny Honeybee & Painted Watercolor Butterflies drifting near the lantern and clovers.
 */
export function SunnyBeeAndButterflies3D({ animate }: StarterPetProps) {
  const beeRef = useRef<THREE.Group>(null);
  const butterfly1Ref = useRef<THREE.Group>(null);
  const butterfly2Ref = useRef<THREE.Group>(null);

  const goldMat = useMemo(() => createWatercolorMaterial({ color: '#f4b938', rimStrength: 0.45 }), []);
  const darkMat = useMemo(() => createWatercolorMaterial({ color: '#33251b', rimStrength: 0.2 }), []);

  useFrame(() => {
    if (!animate) return;
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;

    if (beeRef.current) {
      beeRef.current.position.set(
        Math.sin(t * 1.25) * 0.85,
        Math.sin(t * 2.4) * 0.26,
        Math.cos(t * 0.95) * 0.65
      );
      beeRef.current.rotation.y = Math.cos(t * 1.25) * 0.8 + 0.6;
    }

    if (butterfly1Ref.current) {
      butterfly1Ref.current.position.set(
        2.6 + Math.cos(t * 0.85) * 1.4,
        -0.35 + Math.sin(t * 2.1) * 0.28,
        0.4 + Math.sin(t * 0.7) * 1.1
      );
      butterfly1Ref.current.rotation.y = -t * 0.85;
    }

    if (butterfly2Ref.current) {
      butterfly2Ref.current.position.set(
        4.8 + Math.sin(t * 0.72 + 1.5) * 1.8,
        -0.45 + Math.cos(t * 1.9) * 0.24,
        -0.6 + Math.cos(t * 0.65) * 1.2
      );
      butterfly2Ref.current.rotation.y = t * 0.72;
    }
  });

  return (
    <group>
      {/* Plump 3D Honeybee */}
      <group ref={beeRef} scale={0.75}>
        <mesh scale={[1.25, 0.95, 0.95]} material={goldMat}>
          <sphereGeometry args={[0.11, 12, 10]} />
        </mesh>
        <mesh position={[-0.02, 0, 0]} scale={[0.45, 0.98, 0.98]} material={darkMat}>
          <sphereGeometry args={[0.112, 12, 10]} />
        </mesh>
        <mesh position={[0.02, 0.11, 0.06]} rotation={[0.4, 0, 0]}>
          <planeGeometry args={[0.13, 0.17]} />
          <meshBasicMaterial color="#fffdf5" transparent opacity={0.78} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0.02, 0.11, -0.06]} rotation={[-0.4, 0, 0]}>
          <planeGeometry args={[0.13, 0.17]} />
          <meshBasicMaterial color="#fffdf5" transparent opacity={0.78} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Painted Meadow Butterflies */}
      <group ref={butterfly1Ref}>
        <mesh rotation={[0.45, 0, 0.2]}>
          <planeGeometry args={[0.18, 0.15]} />
          <meshBasicMaterial color="#ffe799" side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={butterfly2Ref}>
        <mesh rotation={[-0.4, 0, -0.2]}>
          <planeGeometry args={[0.17, 0.14]} />
          <meshBasicMaterial color="#d8b4f8" side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Built-in 3D Clover Meadow Bunny ("Pippin") — equippable from the Animals Collection drawer.
 */
export function CloverBunny3D({ animate, onPetted }: StarterPetProps) {
  const groupRef = useRef<THREE.Group>(null);
  const earsRef = useRef<THREE.Group>(null);
  const [pettedAt, setPettedAt] = useState(0);

  const furMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#f8efe0',
        shadowTint: '#84789c',
        highlightTint: '#fff9ed',
        rimStrength: 0.48,
      }),
    []
  );
  const pinkMat = useMemo(() => createWatercolorMaterial({ color: '#eba3a3', rimStrength: 0.2 }), []);

  const showHeart = pettedAt > 0 && performance.now() - pettedAt < 1800;

  useFrame(() => {
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    const sincePet = pettedAt > 0 ? (performance.now() - pettedAt) * 0.001 : 99;
    const hop = sincePet < 0.7 ? Math.abs(Math.sin(sincePet * Math.PI * 3)) * 0.24 : 0;

    if (groupRef.current) {
      groupRef.current.position.y = hop;
      if (animate) {
        groupRef.current.scale.y = 1 + Math.sin(t * 2.2) * 0.03;
      }
    }
    if (animate && earsRef.current) {
      earsRef.current.rotation.x = Math.sin(t * 1.4) * 0.08;
    }
  });

  return (
    <group
      ref={groupRef}
      scale={0.95}
      onClick={(e) => {
        e.stopPropagation();
        setPettedAt(performance.now());
        onPetted?.('Pippin does a happy clover hop ♡');
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
      }}
    >
      <PetHeartBubble active={showHeart} />
      <mesh position={[0, 0.26, 0]} scale={[0.92, 0.85, 1.15]} material={furMat}>
        <sphereGeometry args={[0.32, 16, 14]} />
      </mesh>
      <mesh position={[0, 0.46, 0.26]} material={furMat}>
        <sphereGeometry args={[0.21, 16, 14]} />
      </mesh>
      <mesh position={[0, 0.45, 0.46]} material={pinkMat}>
        <sphereGeometry args={[0.03, 8, 8]} />
      </mesh>
      <group ref={earsRef} position={[0, 0.64, 0.22]}>
        <mesh position={[-0.08, 0.16, 0]} rotation={[-0.18, 0, 0.14]} scale={[0.35, 1.2, 0.22]} material={furMat}>
          <sphereGeometry args={[0.18, 12, 10]} />
        </mesh>
        <mesh position={[0.08, 0.16, 0]} rotation={[-0.18, 0, -0.14]} scale={[0.35, 1.2, 0.22]} material={furMat}>
          <sphereGeometry args={[0.18, 12, 10]} />
        </mesh>
      </group>
      <mesh position={[0, 0.22, -0.36]} material={furMat}>
        <sphereGeometry args={[0.11, 10, 10]} />
      </mesh>
    </group>
  );
}

/**
 * Built-in 3D Cozy Meadow Fox ("Russet") — equippable companion.
 */
export function CozyMeadowFox3D({ animate, onPetted }: StarterPetProps) {
  const tailRef = useRef<THREE.Group>(null);
  const [pettedAt, setPettedAt] = useState(0);

  const russetMat = useMemo(
    () =>
      createWatercolorMaterial({
        color: '#d45a2a',
        shadowTint: '#5e3f5c',
        highlightTint: '#ffbe73',
        rimStrength: 0.5,
      }),
    []
  );
  const creamMat = useMemo(() => createWatercolorMaterial({ color: '#fff4e2', rimStrength: 0.42 }), []);
  const darkEarMat = useMemo(() => createWatercolorMaterial({ color: '#33241e', rimStrength: 0.2 }), []);

  const showHeart = pettedAt > 0 && performance.now() - pettedAt < 1800;

  useFrame(() => {
    if (!animate || !tailRef.current) return;
    const t = ((performance.timeOrigin + performance.now()) * 0.001) % 3600;
    tailRef.current.rotation.y = Math.sin(t * 1.4) * 0.12;
  });

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        setPettedAt(performance.now());
        onPetted?.('Russet wags his fluffy tail ♡');
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
      }}
    >
      <PetHeartBubble active={showHeart} />
      <mesh position={[0, 0.25, 0]} scale={[1.15, 0.72, 0.92]} material={russetMat}>
        <sphereGeometry args={[0.38, 18, 14]} />
      </mesh>
      <group position={[0.32, 0.36, 0.16]} rotation={[0, 0.25, 0]}>
        <mesh scale={[0.95, 0.85, 1.1]} material={russetMat}>
          <sphereGeometry args={[0.23, 16, 12]} />
        </mesh>
        <mesh position={[0, -0.05, 0.22]} rotation={[Math.PI / 2, 0, 0]} material={creamMat}>
          <coneGeometry args={[0.12, 0.24, 10]} />
        </mesh>
        <mesh position={[-0.1, 0.22, 0]} rotation={[0, 0, 0.2]} material={darkEarMat}>
          <coneGeometry args={[0.085, 0.2, 6]} />
        </mesh>
        <mesh position={[0.1, 0.22, 0]} rotation={[0, 0, -0.2]} material={darkEarMat}>
          <coneGeometry args={[0.085, 0.2, 6]} />
        </mesh>
      </group>
      <group ref={tailRef} position={[-0.36, 0.18, 0.18]}>
        <mesh position={[0.06, 0, 0.18]} rotation={[0, 0.5, Math.PI / 2]} scale={[1, 1.2, 1]} material={russetMat}>
          <sphereGeometry args={[0.16, 14, 10]} />
        </mesh>
        <mesh position={[0.24, 0, 0.28]} material={creamMat}>
          <sphereGeometry args={[0.13, 12, 10]} />
        </mesh>
      </group>
    </group>
  );
}
