import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Html, useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { applyWatercolorToObject3D } from '../shaders/WatercolorMaterial';

interface GltfPetActorProps {
  modelUrl: string;
  name: string;
  scale: number;
  animate: boolean;
  onPetted?: (message: string) => void;
}

class PetLoadBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function LoadedGltfPet({ modelUrl, name, scale, animate, onPetted }: GltfPetActorProps) {
  const gltf = useGLTF(modelUrl);
  const groupRef = useRef<THREE.Group>(null);
  const [pettedAt, setPettedAt] = useState(0);

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    applyWatercolorToObject3D(clone, 0.48);
    return clone;
  }, [gltf.scene]);

  const { actions, names } = useAnimations(gltf.animations, groupRef);

  useEffect(() => {
    if (names.length === 0) return;
    const idleName =
      names.find((n) => /sleep|idle|rest|breath/i.test(n)) ?? names[0];
    const action = actions[idleName];
    if (!action) return;

    action.reset().fadeIn(0.3).play();
    action.paused = !animate;
    return () => {
      action.fadeOut(0.2);
    };
  }, [actions, names, animate]);

  const handleClick = () => {
    setPettedAt(performance.now());
    onPetted?.(`${name} is happy to see you ♡`);

    const interactName = names.find((n) => /interact|happy|pet|jump|stretch/i.test(n));
    if (interactName && actions[interactName]) {
      const act = actions[interactName]!;
      act.reset().setLoop(THREE.LoopOnce, 1).play();
    }
  };

  const showHeart = pettedAt > 0 && performance.now() - pettedAt < 1800;

  return (
    <group
      ref={groupRef}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        handleClick();
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
      }}
    >
      {showHeart && (
        <Html position={[0, 1.2, 0]} center zIndexRange={[20, 0]}>
          <div className="pet-heart-pop">♡</div>
        </Html>
      )}
      <primitive object={clonedScene} />
    </group>
  );
}

export function GltfPetActor(props: GltfPetActorProps) {
  return (
    <PetLoadBoundary fallback={null}>
      <Suspense fallback={null}>
        <LoadedGltfPet {...props} />
      </Suspense>
    </PetLoadBoundary>
  );
}
