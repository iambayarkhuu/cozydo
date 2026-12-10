import { Canvas } from '@react-three/fiber';
import { MeadowTerrain } from './MeadowTerrain';
import { WindGrassField } from './WindGrassField';
import { ProjectClearing } from './ProjectClearing';
import { CameraRig } from './CameraRig';
import type { CameraPose, MeadowProject, ViewportSlice } from '../types';

interface MeadowCanvasProps {
  projects: MeadowProject[];
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  isOccluded: boolean;
  ecoMode: boolean;
  viewport?: ViewportSlice;
  remoteCameraPose: CameraPose | null;
}

export function MeadowCanvas({
  projects,
  selectedProjectId,
  onSelectProject,
  isOccluded,
  ecoMode,
  viewport,
  remoteCameraPose,
}: MeadowCanvasProps) {
  const frameloop = isOccluded ? 'never' : ecoMode ? 'demand' : 'always';
  const animateWind = !isOccluded && !ecoMode;

  return (
    <div className="meadow-canvas-wrap">
      <Canvas
        frameloop={frameloop}
        dpr={[1, 1.5]}
        camera={{ position: [0, 2.24, 14.0], fov: 39, near: 0.15, far: 220 }}
        gl={{ antialias: true, powerPreference: 'low-power' }}
        onPointerMissed={(e) => {
          if (e.type === 'click' && selectedProjectId !== null) {
            onSelectProject(null);
          }
        }}
      >
        <MeadowTerrain projects={projects} animateWind={animateWind} />
        <WindGrassField projects={projects} animateWind={animateWind} />

        {projects.map((proj) => (
          <ProjectClearing
            key={proj.id}
            project={proj}
            allProjects={projects}
            isSelected={proj.id === selectedProjectId}
            onSelect={(id) => onSelectProject(id)}
            animateWind={animateWind}
          />
        ))}

        <CameraRig
          projects={projects}
          selectedProjectId={selectedProjectId}
          viewport={viewport}
          remoteCameraPose={remoteCameraPose}
        />
      </Canvas>
    </div>
  );
}
