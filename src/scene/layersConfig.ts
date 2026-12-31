import type { LayerId } from '../state/sceneStore';

export interface LayerConfig {
  id: LayerId;
  /** Exact Blender group / Empty name used by GlbSceneSlot */
  groupName: 'L01_BG' | 'L02_SUBJECT' | 'L03_FX' | 'L04_LIGHT' | 'L05_FG';
  code: string;
  label: string;
  description: string;
  blendMode: 'NORMAL' | 'OVER' | 'SCREEN' | 'ADD' | 'MULTIPLY';
  /** Target Z offset when fully separated in Act 2 & Act 3 */
  zSpread: number;
  /** Damping factor per frame (lower = heavier inertia) */
  mass: number;
  /** World-space anchor for the 3D-tracked callout label */
  labelAnchor: [number, number, number];
}

export const LAYERS: LayerConfig[] = [
  {
    id: 1,
    groupName: 'L01_BG',
    code: '01 / PLATE',
    label: 'BRICK & STONE',
    description: 'Weathered masonry plate & floor slab',
    blendMode: 'NORMAL',
    zSpread: -3.2,
    mass: 0.055,
    labelAnchor: [-1.4, 1.95, 0],
  },
  {
    id: 2,
    groupName: 'L02_SUBJECT',
    code: '02 / HERO',
    label: 'MONOBLOC',
    description: 'Primary chair silhouette & contact shadow',
    blendMode: 'OVER',
    zSpread: -0.9,
    mass: 0.08,
    labelAnchor: [1.1, 1.28, 0],
  },
  {
    id: 3,
    groupName: 'L03_FX',
    code: '03 / FALLOUT',
    label: 'ASH SIM',
    description: 'Drifting nuclear-fallout particulates',
    blendMode: 'SCREEN',
    zSpread: 0.8,
    mass: 0.1,
    labelAnchor: [-1.15, 1.08, 0],
  },
  {
    id: 4,
    groupName: 'L04_LIGHT',
    code: '04 / VOLUMETRICS',
    label: 'SPOT CONE',
    description: 'Overhead key shaft & cool rim pass',
    blendMode: 'ADD',
    zSpread: 2.1,
    mass: 0.115,
    labelAnchor: [0.95, 2.15, 0],
  },
  {
    id: 5,
    groupName: 'L05_FG',
    code: '05 / MATTE',
    label: 'FRAME & BOKEH',
    description: 'Foreground vignette pillars & near ash',
    blendMode: 'MULTIPLY',
    zSpread: 3.6,
    mass: 0.14,
    labelAnchor: [-0.8, 0.55, 0],
  },
];

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function easeInExpo(t: number): number {
  return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
}

/**
 * Computes each layer's target world Z offset across the 6-stage sequential tour:
 *   0.00 - 0.14 : Title fly-through & wide camera pull-back
 *   0.14 - 0.34 : Chair (L02) comes close while Background (L01) pushes far back
 *   0.34 - 0.54 : Background (L01) inspection
 *   0.54 - 0.72 : Lighting (L04) inspection
 *   0.72 - 0.88 : Particles (L03 & L05) sweep close
 *   0.88 - 1.00 : Slam back to Z = 0 with spring overshoot
 */
const LAYER_KEYFRAMES: Record<LayerId, Array<[number, number]>> = {
  // L01_BG: Brick wall
  1: [
    [0.0, 0.0],
    [0.13, -1.8],
    [0.21, -5.5],
    [0.51, -5.5],
    [0.7, -5.5],
    [0.86, -4.8],
    [0.95, 0.0],
    [1.0, 0.0],
  ],
  // L02_SUBJECT: Rocking chair & fallen CRT TV (surges forward as camera dashes in)
  2: [
    [0.0, 0.0],
    [0.11, 0.85],
    [0.21, 2.2],
    [0.32, 2.2],
    [0.41, 0.6],
    [0.51, 0.6],
    [0.6, 0.85],
    [0.7, 0.85],
    [0.78, 0.9],
    [0.86, 0.9],
    [0.95, 0.0],
    [1.0, 0.0],
  ],
  // L03_FX: Wind-blown ash sim
  3: [
    [0.0, 0.0],
    [0.13, 0.5],
    [0.21, 1.4],
    [0.6, 1.4],
    [0.78, 3.0],
    [0.86, 3.0],
    [0.95, 0.0],
    [1.0, 0.0],
  ],
  // L04_LIGHT: Overhead spotlight & volumetric shaft (separates visibly in stage 3)
  4: [
    [0.0, 0.0],
    [0.13, 0.4],
    [0.21, 1.8],
    [0.32, 1.8],
    [0.41, 0.4],
    [0.51, 0.4],
    [0.6, 1.55],
    [0.7, 1.55],
    [0.78, 1.0],
    [0.86, 1.0],
    [0.95, 0.0],
    [1.0, 0.0],
  ],
  // L05_FG: Near bokeh wind ash
  5: [
    [0.0, 0.0],
    [0.13, 1.4],
    [0.21, 4.4],
    [0.78, 4.4],
    [0.86, 4.4],
    [0.95, 0.0],
    [1.0, 0.0],
  ],
};

function sampleKeyframes(keys: Array<[number, number]>, p: number): number {
  const x = clamp01(p);
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (x >= t0 && x <= t1) {
      const local = smoothstep(t0, t1, x);
      return v0 + (v1 - v0) * local;
    }
  }
  return keys[keys.length - 1][1];
}

export function computeLayerZ(layerId: LayerId, progress: number): number {
  const p = clamp01(progress);
  if (p >= 0.88 && p < 0.99) {
    // Accelerate back to Z=0 and finish with a damped spring overshoot
    const localT = clamp01((p - 0.88) / 0.11);
    const startZ = sampleKeyframes(LAYER_KEYFRAMES[layerId], 0.88);
    if (localT < 0.45) {
      return startZ * (1 - easeInExpo(localT / 0.45));
    }
    const bounceT = (localT - 0.45) / 0.55;
    return -startZ * Math.sin(bounceT * Math.PI * 2.5) * Math.exp(-bounceT * 5.2) * 0.12;
  }
  return sampleKeyframes(LAYER_KEYFRAMES[layerId], p);
}

/**
 * Returns the normalized layer separation factor (0 = stacked frame, 1 = fully split).
 * Kept for compatibility with GlbSceneSlot.
 */
export function computeSeparationFactor(progress: number): number {
  if (progress < 0.14) return smoothstep(0.0, 0.14, progress);
  if (progress < 0.88) return 1;
  if (progress < 0.99) {
    const localT = clamp01((progress - 0.88) / 0.11);
    if (localT < 0.45) return 1 - easeInExpo(localT / 0.45);
    const bounceT = (localT - 0.45) / 0.55;
    return -Math.sin(bounceT * Math.PI * 2.5) * Math.exp(-bounceT * 5.2) * 0.12;
  }
  return 0;
}
