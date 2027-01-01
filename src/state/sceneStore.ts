export type LayerId = 1 | 2 | 3 | 4 | 5;
export type StageIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface SceneLiveRef {
  targetProgress: number;
  smoothProgress: number;
  velocity: number;
  pointer: { x: number; y: number };
  wasBelowSlam: boolean;
  layerZ: Record<LayerId, number>;
  shake: number;
  isModalOpen: boolean;
}

/**
 * High-frequency mutable state read directly inside R3F useFrame and CinemaHUD RAF loops.
 * Zero React re-renders during smooth scrolling.
 */
export const sceneRef: SceneLiveRef = {
  targetProgress: 0,
  smoothProgress: 0,
  velocity: 0,
  pointer: { x: 0, y: 0 },
  wasBelowSlam: true,
  layerZ: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  shake: 0,
  isModalOpen: false,
};

export function computeStage(progress: number): StageIndex {
  if (progress >= 0.9) return 6;
  if (progress >= 0.745) return 5;
  if (progress >= 0.6) return 4;
  if (progress >= 0.44) return 3;
  if (progress >= 0.28) return 2;
  if (progress >= 0.11) return 1;
  return 0;
}

type Listener = () => void;

const listeners = new Set<Listener>();
let activeStage: StageIndex = 0;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeActiveStage(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveStage(): StageIndex {
  return activeStage;
}

export function setTargetProgress(next: number) {
  sceneRef.targetProgress = Math.max(0, Math.min(1, next));
}

export function syncActiveStage(progress: number) {
  const next = computeStage(progress);
  if (next === activeStage) return;
  activeStage = next;
  emit();
}
