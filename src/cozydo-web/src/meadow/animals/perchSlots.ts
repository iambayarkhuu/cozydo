import { ROCK_PERCH_ANCHOR } from '../ForegroundPerch';

export interface PerchSlotDefinition {
  id: string;
  label: string;
  description: string;
  x: number;
  z: number;
  yOffset: number;
  rotationY: number;
}

export const PERCH_SLOTS: ReadonlyArray<PerchSlotDefinition> = [
  {
    id: 'perch_rock_left',
    label: 'Warm Mossy Boulder',
    description: 'Sun-warmed foreground stone slab beneath the glowing hanging lantern.',
    x: ROCK_PERCH_ANCHOR.x + 0.08,
    z: ROCK_PERCH_ANCHOR.z + 0.05,
    yOffset: ROCK_PERCH_ANCHOR.topOffset,
    rotationY: 0.35,
  },
  {
    id: 'air_lantern_left',
    label: 'Lantern & Clover Breeze',
    description: 'Ambient flight path drifting between the wooden fence and foreground clovers.',
    x: -4.4,
    z: 9.8,
    yOffset: 1.55,
    rotationY: 0.0,
  },
  {
    id: 'meadow_clover_mid',
    label: 'Sunlit Clover Patch',
    description: 'Open foreground-mid wildflower patch bathed in morning sun.',
    x: 1.35,
    z: 7.4,
    yOffset: 0.02,
    rotationY: -0.45,
  },
  {
    id: 'cottage_garden',
    label: 'Cottage Meadow Trail',
    description: 'Peaceful hillside overlook along the winding trail toward the cottage.',
    x: -1.35,
    z: 1.5,
    yOffset: 0.02,
    rotationY: 0.25,
  },
];
