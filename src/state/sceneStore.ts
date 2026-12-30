export type LayerId = 1 | 2 | 3 | 4 | 5;
export type ActIndex = 0 | 1 | 2 | 3;
export type StageIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type PanelType = 'none' | 'work' | 'about' | 'book';

export interface SceneLiveRef {
  targetProgress: number;
  smoothProgress: number;
  velocity: number;
  pointer: { x: number; y: number };
  slamFlash: number;
  wasBelowSlam: boolean;
  /** Per-layer live Z position updated by SceneLayers for HUD/labels sync */
  layerZ: Record<LayerId, number>;
  /** Current slam recoil shake amplitude (0..1) */
  shake: number;
}

/**
 * High-frequency mutable state read directly inside R3F useFrame loops.
 * Avoids React re-renders at 60fps.
 */
export const sceneRef: SceneLiveRef = {
  targetProgress: 0,
  smoothProgress: 0,
  velocity: 0,
  pointer: { x: 0, y: 0 },
  slamFlash: 0,
  wasBelowSlam: true,
  layerZ: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  shake: 0,
};

export interface UIStateSnapshot {
  activeAct: ActIndex;
  activeStage: StageIndex;
  soloLayer: LayerId | null;
  activePanel: PanelType;
  hudProgress: number;
}

const ACT_META: Record<ActIndex, { label: string; short: string }> = {
  0: { label: 'THE FRAME', short: 'ACT 01' },
  1: { label: 'Z-SPLIT', short: 'ACT 02' },
  2: { label: 'FLY-THROUGH', short: 'ACT 03' },
  3: { label: 'THE SLAM', short: 'ACT 04' },
};

export function getActMeta(act: ActIndex) {
  return ACT_META[act];
}

export function computeAct(progress: number): ActIndex {
  if (progress < 0.16) return 0;
  if (progress < 0.54) return 1;
  if (progress < 0.78) return 2;
  return 3;
}

export function computeStage(progress: number): StageIndex {
  if (progress >= 0.92) return 5;
  if (progress >= 0.73 && progress <= 0.88) return 4;
  if (progress >= 0.56 && progress <= 0.72) return 3;
  if (progress >= 0.38 && progress <= 0.54) return 2;
  if (progress >= 0.19 && progress <= 0.35) return 1;
  return 0;
}

type Listener = () => void;

const listeners = new Set<Listener>();

let state: UIStateSnapshot = {
  activeAct: 0,
  activeStage: 0,
  soloLayer: null,
  activePanel: 'none',
  hudProgress: 0,
};

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeUIState(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getUIState(): UIStateSnapshot {
  return state;
}

export function setSoloLayer(layer: LayerId | null) {
  const next = state.soloLayer === layer ? null : layer;
  if (next === state.soloLayer) return;
  state = { ...state, soloLayer: next };
  emit();
}

export function setActivePanel(panel: PanelType) {
  if (panel === state.activePanel) return;
  state = { ...state, activePanel: panel };
  emit();
}

export function setTargetProgress(next: number) {
  const clamped = Math.max(0, Math.min(1, next));
  sceneRef.targetProgress = clamped;
}

export function syncHudProgress(progress: number) {
  const nextAct = computeAct(progress);
  const nextStage = computeStage(progress);
  const progressChanged = Math.abs(progress - state.hudProgress) > 0.006;
  if (!progressChanged && nextAct === state.activeAct && nextStage === state.activeStage) return;
  state = {
    ...state,
    hudProgress: progress,
    activeAct: nextAct,
    activeStage: nextStage,
  };
  emit();
}

export function formatTimecode(progress: number): string {
  const totalFrames = Math.round(Math.max(0, Math.min(1, progress)) * 240);
  const seconds = Math.floor(totalFrames / 24);
  const frames = totalFrames % 24;
  return `01:00:${String(seconds).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}
