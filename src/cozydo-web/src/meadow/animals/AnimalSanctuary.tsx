import { getTerrainHeight } from '../meadowMath';
import { PERCH_SLOTS } from './perchSlots';
import { GltfPetActor } from './GltfPetActor';
import {
  CloverBunny3D,
  CozyMeadowFox3D,
  SleepingGingerCat3D,
  SunnyBeeAndButterflies3D,
} from './StarterPets3D';
import type { AnimalPackDescriptor, MeadowProject } from '../../types';

interface AnimalSanctuaryProps {
  projects: MeadowProject[];
  equippedAnimals: Record<string, string>;
  packsCatalog: AnimalPackDescriptor[];
  animate: boolean;
  onPetted?: (message: string) => void;
}

export function AnimalSanctuary({
  projects,
  equippedAnimals,
  packsCatalog,
  animate,
  onPetted,
}: AnimalSanctuaryProps) {
  return (
    <group>
      {PERCH_SLOTS.map((slot) => {
        const packId = equippedAnimals[slot.id];
        if (!packId) return null;

        const pack = packsCatalog.find((p) => p.id === packId);
        const groundY = getTerrainHeight(slot.x, slot.z, projects);
        const worldPos: [number, number, number] = [
          slot.x,
          groundY + slot.yOffset,
          slot.z,
        ];

        return (
          <group
            key={`${slot.id}-${packId}`}
            position={worldPos}
            rotation={[0, slot.rotationY, 0]}
          >
            {pack?.modelUrl ? (
              <GltfPetActor
                modelUrl={pack.modelUrl}
                name={pack.name}
                scale={pack.scale || 1}
                animate={animate}
                onPetted={onPetted}
              />
            ) : packId === 'ginger-cat' ? (
              <SleepingGingerCat3D animate={animate} onPetted={onPetted} />
            ) : packId === 'honey-bee' ? (
              <SunnyBeeAndButterflies3D animate={animate} onPetted={onPetted} />
            ) : packId === 'clover-bunny' ? (
              <CloverBunny3D animate={animate} onPetted={onPetted} />
            ) : packId === 'red-fox' ? (
              <CozyMeadowFox3D animate={animate} onPetted={onPetted} />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}
