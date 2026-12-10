import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { getTerrainHeight } from './meadowMath';
import { hostBridge } from '../bridge/hostBridge';
import type { CameraPose, MeadowProject, ViewportSlice } from '../types';

interface CameraRigProps {
  projects: MeadowProject[];
  selectedProjectId: string | null;
  viewport?: ViewportSlice;
  remoteCameraPose: CameraPose | null;
}

// Low, grounded meadow-level camera matching the reference photo:
// ~1.65m above local ground at z=14, looking gently across the rolling grass toward the horizon (~54% screen height)
const OVERVIEW_X = 0;
const OVERVIEW_Z = 14.0;
const OVERVIEW_EYE_HEIGHT = 1.65;
const OVERVIEW_TARGET = new THREE.Vector3(0, 1.62, -6.5);
const BASE_PRIMARY_FOV = 39;

function getOverviewPosition(projects: MeadowProject[]): THREE.Vector3 {
  const groundY = getTerrainHeight(OVERVIEW_X, OVERVIEW_Z, projects);
  return new THREE.Vector3(OVERVIEW_X, groundY + OVERVIEW_EYE_HEIGHT, OVERVIEW_Z);
}

export function CameraRig({
  projects,
  selectedProjectId,
  viewport,
  remoteCameraPose,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, size, invalidate } = useThree();

  const desiredPos = useRef(getOverviewPosition(projects));
  const desiredTarget = useRef(OVERVIEW_TARGET.clone());
  const isGliding = useRef(false);
  const isUserDragging = useRef(false);
  const didInitPose = useRef(false);
  const lastSyncSentAt = useRef(0);
  const lastBroadcastPos = useRef(new THREE.Vector3());
  const lastBroadcastTarget = useRef(new THREE.Vector3());
  const prevSelectedId = useRef<string | null>(selectedProjectId);

  // Place initial camera cleanly at grounded meadow eye-level on mount
  useEffect(() => {
    if (didInitPose.current || !controlsRef.current) return;
    didInitPose.current = true;
    const startPos = getOverviewPosition(projects);
    camera.position.copy(startPos);
    controlsRef.current.target.copy(OVERVIEW_TARGET);
    controlsRef.current.update();
    desiredPos.current.copy(startPos);
    desiredTarget.current.copy(OVERVIEW_TARGET);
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

  // Apply incoming synchronized camera pose from another monitor so all screens move as one world
  useEffect(() => {
    if (!remoteCameraPose || !controlsRef.current) return;
    isGliding.current = false;
    camera.position.set(...remoteCameraPose.position);
    controlsRef.current.target.set(...remoteCameraPose.target);
    controlsRef.current.update();
    lastBroadcastPos.current.copy(camera.position);
    lastBroadcastTarget.current.copy(controlsRef.current.target);
    invalidate();
  }, [remoteCameraPose, camera, invalidate]);

  // Glide smoothly at a low, cozy meadow-level angle when selecting a clearing or returning to Overview
  useEffect(() => {
    if (prevSelectedId.current === selectedProjectId) return;
    prevSelectedId.current = selectedProjectId;

    const selected = projects.find((p) => p.id === selectedProjectId);
    if (!selected) {
      desiredPos.current.copy(getOverviewPosition(projects));
      desiredTarget.current.copy(OVERVIEW_TARGET);
    } else {
      const [px, pz] = selected.position;
      const py = getTerrainHeight(px, pz, projects);
      const camX = px + 1.9;
      const camZ = pz + 6.6;
      const localCamGround = getTerrainHeight(camX, camZ, projects);
      const camY = Math.max(py + 1.75, localCamGround + 1.45);

      desiredTarget.current.set(px + 1.45, py + 1.15, pz);
      desiredPos.current.set(camX, camY, camZ);
    }
    isGliding.current = true;
    invalidate();
  }, [selectedProjectId, projects, invalidate]);

  const clampAboveMeadowGround = () => {
    const minGroundY = getTerrainHeight(camera.position.x, camera.position.z, projects) + 0.78;
    if (camera.position.y < minGroundY) {
      camera.position.y = minGroundY;
    }
  };

  const broadcastPoseIfChanged = (force = false) => {
    if (!controlsRef.current) return;
    const now = performance.now();
    if (!force && now - lastSyncSentAt.current < 22) return;

    const posDelta = camera.position.distanceToSquared(lastBroadcastPos.current);
    const tgtDelta = controlsRef.current.target.distanceToSquared(lastBroadcastTarget.current);
    if (!force && posDelta < 0.0001 && tgtDelta < 0.0001) return;

    lastSyncSentAt.current = now;
    lastBroadcastPos.current.copy(camera.position);
    lastBroadcastTarget.current.copy(controlsRef.current.target);

    hostBridge.sendCameraSync({
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [
        controlsRef.current.target.x,
        controlsRef.current.target.y,
        controlsRef.current.target.z,
      ],
    });
  };

  useFrame((_, delta) => {
    if (!controlsRef.current) return;

    if (isGliding.current) {
      const dt = Math.min(delta, 0.05);
      const smooth = 4.5;

      camera.position.lerp(desiredPos.current, 1 - Math.exp(-smooth * dt));
      controlsRef.current.target.lerp(desiredTarget.current, 1 - Math.exp(-smooth * dt));
      clampAboveMeadowGround();
      controlsRef.current.update();

      const posDist = camera.position.distanceTo(desiredPos.current);
      const tgtDist = controlsRef.current.target.distanceTo(desiredTarget.current);

      if (posDist < 0.04 && tgtDist < 0.04) {
        isGliding.current = false;
        broadcastPoseIfChanged(true);
      } else {
        broadcastPoseIfChanged(false);
        invalidate();
      }
    } else if (isUserDragging.current) {
      clampAboveMeadowGround();
      broadcastPoseIfChanged(false);
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={3.8}
      maxDistance={52}
      maxPolarAngle={Math.PI * 0.515}
      minPolarAngle={0.18}
      onStart={() => {
        isGliding.current = false;
        isUserDragging.current = true;
      }}
      onChange={() => {
        if (isUserDragging.current) {
          clampAboveMeadowGround();
          broadcastPoseIfChanged(false);
        }
      }}
      onEnd={() => {
        isUserDragging.current = false;
        clampAboveMeadowGround();
        broadcastPoseIfChanged(true);
      }}
    />
  );
}
