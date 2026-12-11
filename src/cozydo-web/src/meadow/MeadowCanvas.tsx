import { Canvas } from '@react-three/fiber';
import { MeadowTerrain } from './MeadowTerrain';
import { DistantValley } from './DistantValley';
import { ForegroundPerch } from './ForegroundPerch';
import { WindGrassField } from './WindGrassField';
import { AnimalSanctuary } from './animals/AnimalSanctuary';
import { WatercolorPostFX } from './WatercolorPostFX';
import { CameraRig } from './CameraRig';
import type {
  AnimalPackDescriptor,
  CameraPose,
  GraphicsQuality,
  MeadowProject,
  ViewportSlice,
} from '../types';

interface MeadowCanvasProps {
  projects: MeadowProject[];
  equippedAnimals: Record<string, string>;
  packsCatalog: AnimalPackDescriptor[];
  isOccluded: boolean;
  ecoMode: boolean;
  graphicsQuality: GraphicsQuality;
  viewport?: ViewportSlice;
  remoteCameraPose: CameraPose | null;
  onPetted?: (message: string) => void;
}

export function MeadowCanvas({
  projects,
  equippedAnimals,
  packsCatalog,
  isOccluded,
  ecoMode,
  graphicsQuality,
  viewport,
  remoteCameraPose,
  onPetted,
}: MeadowCanvasProps) {
  const effectiveEco = ecoMode || graphicsQuality === 'eco';
  const frameloop = isOccluded ? 'never' : effectiveEco ? 'demand' : 'always';
  const animateWind = !isOccluded && !effectiveEco;

  return (
    <div className="meadow-canvas-wrap">
      <Canvas
        frameloop={frameloop}
        dpr={[1, 1.5]}
        camera={{ position: [0, 4.45, 16.5], fov: 38, near: 0.15, far: 240 }}
        gl={{ antialias: true, powerPreference: 'low-power' }}
      >
        <DistantValley projects={projects} animateWind={animateWind} />
        <MeadowTerrain projects={projects} animateWind={animateWind} />
        <ForegroundPerch projects={projects} animateWind={animateWind} />
        <WindGrassField projects={projects} animateWind={animateWind} />

        <AnimalSanctuary
          projects={projects}
          equippedAnimals={equippedAnimals}
          packsCatalog={packsCatalog}
          animate={animateWind}
          onPetted={onPetted}
        />

        <CameraRig
          projects={projects}
          selectedProjectId={null}
          viewport={viewport}
          remoteCameraPose={remoteCameraPose}
        />

        <WatercolorPostFX quality={effectiveEco ? 'eco' : graphicsQuality} />
      </Canvas>
    </div>
  );
}
