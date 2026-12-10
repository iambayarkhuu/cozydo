export type ClearingLandmark = 'beehive' | 'campfire' | 'windmill' | 'picnic';

export interface ProjectTask {
  id: string;
  text: string;
  done: boolean;
}

export interface ProjectLink {
  id: string;
  title: string;
  url: string;
}

export interface ProjectFileRef {
  id: string;
  name: string;
  path: string;
  isDirectory: boolean;
  addedAt: string;
}

export interface MeadowProject {
  id: string;
  name: string;
  subtitle: string;
  color: string;
  landmark: ClearingLandmark;
  position: [number, number]; // [x, z] on meadow terrain
  notes: string;
  tasks: ProjectTask[];
  links: ProjectLink[];
  fileRefs: ProjectFileRef[];
}

export interface WorkspaceState {
  version: number;
  projects: MeadowProject[];
}

export interface ViewportSlice {
  fullWidth: number;
  fullHeight: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  primaryHeight: number;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface MonitorInfoPayload {
  monitorId: string;
  label: string;
  isPrimary: boolean;
  isNativeHost: boolean;
  viewport?: ViewportSlice;
}

export type HostToWebMessage =
  | { type: 'workspace.sync'; state: WorkspaceState }
  | { type: 'monitor.info'; info: MonitorInfoPayload }
  | { type: 'monitor.occlusion'; occluded: boolean }
  | { type: 'camera.sync'; pose: CameraPose }
  | { type: 'meadow.settings'; ecoMode: boolean }
  | { type: 'toast'; message: string };
