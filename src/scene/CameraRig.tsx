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
}

/**
 * Keyframed camera tour matching the sequential layer choreography:
 *   0.00       : Locked front-on frame
 *   0.14       : Wide camera pull-back as title zooms through the viewer
 *   0.26       : Chair close-up (background pushed far back)
 *   0.45       : Background brick/stone plate
 *   0.64       : Lighting / volumetric spotlight cone
 *   0.80       : Wind-blown fallout particles
 *   0.93-1.00  : Return front-on & slam recoil shake
 */
function sampleCamera(
  keys: CameraKeyframe[],
  p: number,
  outPos: THREE.Vector3,
  outLook: THREE.Vector3
) {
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
      return;
    }
  }
  const last = keys[keys.length - 1];
  outPos.set(...last.pos);
  outLook.set(...last.look);
}

export function CameraRig() {
  const { camera, size } = useThree();
  const currentPos = useRef(new THREE.Vector3(0, 1.08, 5.55));
  const currentLook = useRef(new THREE.Vector3(0, 0.92, -0.35));

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = sceneRef.smoothProgress;
    const isPortrait = size.width / Math.max(size.height, 1) < 0.85;
    const zPad = isPortrait ? 2.2 : 0;

    const keyframes: CameraKeyframe[] = [
      { t: 0.0, pos: [0, 1.08, 5.55 + zPad], look: [0, 0.92, -0.35] },
      { t: 0.13, pos: [0.4, 1.65, 10.6 + zPad * 1.15], look: [0, 1.0, -0.8] },
      // Chair sticky dwell plateau (0.21 - 0.32)
      { t: 0.21, pos: [isPortrait ? 1.35 : 1.9, 1.06, 5.65 + zPad * 0.55], look: [0, 0.72, 2.4] },
      { t: 0.32, pos: [isPortrait ? 1.35 : 1.9, 1.06, 5.65 + zPad * 0.55], look: [0, 0.72, 2.4] },
      // Background sticky dwell plateau (0.41 - 0.51)
      { t: 0.41, pos: [isPortrait ? 2.1 : 3.6, 1.95, 2.1 + zPad * 0.75], look: [0, 1.75, -5.5] },
      { t: 0.51, pos: [isPortrait ? 2.1 : 3.6, 1.95, 2.1 + zPad * 0.75], look: [0, 1.75, -5.5] },
      // Lighting sticky dwell plateau (0.60 - 0.70)
      { t: 0.6, pos: [isPortrait ? 0.9 : 1.25, 2.9, 6.2 + zPad * 0.65], look: [0, 1.95, 1.9] },
      { t: 0.7, pos: [isPortrait ? 0.9 : 1.25, 2.9, 6.2 + zPad * 0.65], look: [0, 1.95, 1.9] },
      // Particles sticky dwell plateau (0.78 - 0.86)
      { t: 0.78, pos: [isPortrait ? -1.45 : -2.35, 1.4, 6.1 + zPad * 0.65], look: [0.1, 1.2, 3.1] },
      { t: 0.86, pos: [isPortrait ? -1.45 : -2.35, 1.4, 6.1 + zPad * 0.65], look: [0.1, 1.2, 3.1] },
      { t: 0.94, pos: [0, 1.08, 5.55 + zPad], look: [0, 0.92, -0.35] },
      { t: 1.0, pos: [0, 1.08, 5.55 + zPad], look: [0, 0.92, -0.35] },
    ];

    sampleCamera(keyframes, p, TMP_POS, TMP_LOOK);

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

    camera.position.copy(currentPos.current);
    camera.lookAt(currentLook.current);
  });

  return null;
}
