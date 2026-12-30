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
    labelAnchor: [-2.15, 2.05, 0],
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
    labelAnchor: [1.35, 1.32, 0],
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
    labelAnchor: [-1.85, 1.18, 0],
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
    labelAnchor: [1.45, 2.28, 0],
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
    labelAnchor: [-1.95, 0.55, 0],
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
 * Returns the normalized layer separation factor (0 = stacked frame, 1 = fully split).
 * Includes a damped spring overshoot when layers slam shut in Act 4 (0.78 -> 0.90).
 */
export function computeSeparationFactor(progress: number): number {
  if (progress < 0.16) return 0;
  if (progress < 0.54) {
    return smoothstep(0.16, 0.54, progress);
  }
  if (progress < 0.78) return 1;
  if (progress < 0.94) {
    // Accelerate back to 0 and ring out with a tiny physical overshoot
    const localT = clamp01((progress - 0.78) / 0.16);
    if (localT < 0.45) {
      const drop = localT / 0.45;
      return 1 - easeInExpo(drop);
    }
    const bounceT = (localT - 0.45) / 0.55;
    return -Math.sin(bounceT * Math.PI * 2.5) * Math.exp(-bounceT * 5.2) * 0.14;
  }
  return 0;
}
