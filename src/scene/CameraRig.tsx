import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp01, smoothstep } from './layersConfig';
import { sceneRef } from '../state/sceneStore';

const TMP_POS = new THREE.Vector3();
const TMP_LOOK = new THREE.Vector3();

interface CameraKeyframe {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

/**
 * Eerie dash-in scroll choreography with dynamic FOV so scrolling feels like
 * rushing physically inside the post-incident room rather than sliding on rails.
 */
function sampleCamera(
  keys: CameraKeyframe[],
  p: number,
  outPos: THREE.Vector3,
  outLook: THREE.Vector3
): number {
  const x = clamp01(p);
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i];
    const k1 = keys[i + 1];
    if (x >= k0.t && x <= k1.t) {
      const local = smoothstep(k0.t, k1.t, x);
      outPos.set(
        THREE.MathUtils.lerp(k0.pos[0], k1.pos[0], local),
        THREE.MathUtils.lerp(k0.pos[1], k1.pos[1], local),
        THREE.MathUtils.lerp(k0.pos[2], k1.pos[2], local)
      );
      outLook.set(
        THREE.MathUtils.lerp(k0.look[0], k1.look[0], local),
        THREE.MathUtils.lerp(k0.look[1], k1.look[1], local),
        THREE.MathUtils.lerp(k0.look[2], k1.look[2], local)
      );
      return THREE.MathUtils.lerp(k0.fov, k1.fov, local);
    }
  }
  const last = keys[keys.length - 1];
  outPos.set(...last.pos);
  outLook.set(...last.look);
  return last.fov;
}

export function CameraRig() {
  const { camera, size } = useThree();
  const currentPos = useRef(new THREE.Vector3(0, 1.22, 6.1));
  const currentLook = useRef(new THREE.Vector3(0.08, 0.65, 0.25));
  const currentFov = useRef(36);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const p = sceneRef.smoothProgress;
    const isPortrait = size.width / Math.max(size.height, 1) < 0.85;
    const zPad = isPortrait ? 1.8 : 0;

    const keyframes: CameraKeyframe[] = [
      // Wide lonely doorway
      { t: 0.0, pos: [0, 1.22, 6.1 + zPad], look: [0.08, 0.65, 0.25], fov: 36 },
      // Dash-in swoop past fallen TV as title flies through viewer
      { t: 0.11, pos: [0.58, 0.88, 4.95 + zPad * 0.7], look: [0.05, 0.58, 1.15], fov: 43 },
      // Stage 1: Rocking Chair & fallen CRT dwell plateau (full margin for both props)
      {
        t: 0.21,
        pos: [isPortrait ? 1.15 : 1.55, 1.18, 6.25 + zPad * 0.5],
        look: [0.16, 0.36, 2.75],
        fov: 40,
      },
      {
        t: 0.32,
        pos: [isPortrait ? 1.15 : 1.55, 1.18, 6.25 + zPad * 0.5],
        look: [0.16, 0.36, 2.75],
        fov: 40,
      },
      // Stage 2: Cracked Slab & masonry dwell plateau
      {
        t: 0.41,
        pos: [isPortrait ? 1.25 : 1.85, 1.48, 1.55 + zPad * 0.5],
        look: [-0.1, 1.45, -5.2],
        fov: 37,
      },
      {
        t: 0.51,
        pos: [isPortrait ? 1.25 : 1.85, 1.48, 1.55 + zPad * 0.5],
        look: [-0.1, 1.45, -5.2],
        fov: 37,
      },
      // Stage 3: Volumetric key shaft dwell plateau
      {
        t: 0.6,
        pos: [isPortrait ? 0.45 : 0.65, 1.42, 5.75 + zPad * 0.45],
        look: [0.08, 1.08, 1.15],
        fov: 36,
      },
      {
        t: 0.7,
        pos: [isPortrait ? 0.45 : 0.65, 1.42, 5.75 + zPad * 0.45],
        look: [0.08, 1.08, 1.15],
        fov: 36,
      },
      // Stage 4: Wind fallout dwell plateau
      {
        t: 0.78,
        pos: [isPortrait ? -0.75 : -1.15, 1.04, 4.85 + zPad * 0.45],
        look: [0.15, 0.84, 1.25],
        fov: 39,
      },
      {
        t: 0.86,
        pos: [isPortrait ? -0.75 : -1.15, 1.04, 4.85 + zPad * 0.45],
        look: [0.15, 0.84, 1.25],
        fov: 39,
      },
      // Return to wide lonely doorway
      { t: 0.94, pos: [0, 1.22, 6.1 + zPad], look: [0.08, 0.65, 0.25], fov: 36 },
      { t: 1.0, pos: [0, 1.22, 6.1 + zPad], look: [0.08, 0.65, 0.25], fov: 36 },
    ];

    const targetFov = sampleCamera(keyframes, p, TMP_POS, TMP_LOOK);

    // Subtle handheld 35mm breathing drift so Frame 0 feels alive immediately
    TMP_POS.x += Math.sin(t * 0.55) * 0.045;
    TMP_POS.y += Math.cos(t * 0.42) * 0.028;
    TMP_POS.z += Math.sin(t * 0.35) * 0.05;

    // Subtle pointer parallax strongest at start & locked end
    const parallaxWeight = p < 0.12 || p > 0.93 ? 1 : 0.4;
    TMP_POS.x += sceneRef.pointer.x * 0.24 * parallaxWeight;
    TMP_POS.y += sceneRef.pointer.y * 0.12 * parallaxWeight;

    // Micro-shake when layers slam shut
    if (sceneRef.shake > 0.001) {
      const s = clamp01(sceneRef.shake) * 0.095;
      TMP_POS.x += Math.sin(performance.now() * 0.11) * s;
      TMP_POS.y += Math.cos(performance.now() * 0.17) * s * 0.7;
    }

    const alpha = 1 - Math.exp(-6.5 * dt);
    currentPos.current.lerp(TMP_POS, alpha);
    currentLook.current.lerp(TMP_LOOK, alpha);
    currentFov.current += (targetFov - currentFov.current) * alpha;

    camera.position.copy(currentPos.current);
    camera.lookAt(currentLook.current);

    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - currentFov.current) > 0.02) {
      camera.fov = currentFov.current;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}
