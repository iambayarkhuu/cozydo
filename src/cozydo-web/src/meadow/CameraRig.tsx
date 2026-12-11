import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
import type { CameraPose, MeadowProject, ViewportSlice } from '../types';

interface CameraRigProps {
  projects: MeadowProject[];
  selectedProjectId: string | null;
  viewport?: ViewportSlice;
  remoteCameraPose: CameraPose | null;
}

// Fixed gently elevated meadow-overlook camera matching the reference screenshot:
// ~4.2m above local ground at z=16.5, pitched ~7.8° downward so ~70% is sweeping meadow & ~30% is sky/horizon
const OVERVIEW_X = 0;
const OVERVIEW_Z = 16.5;
const OVERVIEW_EYE_HEIGHT = 4.2;
const OVERVIEW_TARGET = new THREE.Vector3(0, 1.55, -4.5);
const BASE_PRIMARY_FOV = 38;

export function CameraRig({ projects, viewport }: CameraRigProps) {
  const { camera, size, invalidate } = useThree();

  // Keep camera fixed at the grounded meadow eye-level pose (all orbit/pan/zoom/glide disabled)
  useEffect(() => {
    const groundY = getTerrainHeight(OVERVIEW_X, OVERVIEW_Z, projects);
    camera.position.set(OVERVIEW_X, groundY + OVERVIEW_EYE_HEIGHT, OVERVIEW_Z);
    camera.lookAt(OVERVIEW_TARGET);
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, projects, invalidate]);

  // Apply seamless multi-monitor panoramic frustum slicing centered on the Windows Primary display
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;

    if (viewport && viewport.fullWidth > 0 && viewport.fullHeight > 0) {
      const heightRatio = viewport.fullHeight / Math.max(1, viewport.primaryHeight);
      const halfBaseRad = THREE.MathUtils.degToRad(BASE_PRIMARY_FOV * 0.5);
      const scaledFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfBaseRad) * heightRatio));
      camera.fov = THREE.MathUtils.clamp(scaledFov, 34, 72);
      camera.setViewOffset(
        viewport.fullWidth,
        viewport.fullHeight,
        viewport.offsetX,
        viewport.offsetY,
        viewport.width,
        viewport.height
      );
    } else {
      camera.fov = BASE_PRIMARY_FOV;
      camera.clearViewOffset();
    }

    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, viewport, size.width, size.height, invalidate]);

  return null;
}
