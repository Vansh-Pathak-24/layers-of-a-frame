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
    const zPad = isPortrait ? 2.4 : 0;
    const obl: [number, number, number] = isPortrait ? [9.5, 2.6, 9.0] : [8.2, 2.1, 6.0];
    const oblEnd: [number, number, number] = isPortrait ? [9.0, 2.4, 8.4] : [7.6, 2.0, 5.6];

    const keyframes: CameraKeyframe[] = [
      // Darkness + static: wide, held back
      { t: 0.0, pos: [0.25, 1.0, 7.6 + zPad], look: [0.0, 0.72, 0.3], fov: 38 },
      { t: 0.07, pos: [0.2, 1.0, 7.4 + zPad], look: [0.0, 0.72, 0.3], fov: 38 },
      // One long, slow push towards the chair
      { t: 0.14, pos: [0.05, 1.02, 5.6 + zPad * 0.8], look: [-0.4, 0.66, -0.3], fov: 37 },
      { t: 0.21, pos: [-0.12, 1.04, 4.5 + zPad * 0.7], look: [-0.45, 0.62, -0.45], fov: 36 },
      { t: 0.27, pos: [-0.15, 1.04, 4.35 + zPad * 0.7], look: [-0.45, 0.62, -0.45], fov: 36 },
      // The TV, from the side its screen faces
      { t: 0.38, pos: [-0.9, 0.66, 3.0 + zPad * 0.6], look: [0.75, 0.18, 1.48], fov: 36 },
      { t: 0.45, pos: [-0.95, 0.64, 2.9 + zPad * 0.6], look: [0.75, 0.18, 1.48], fov: 36 },
      // One swing side-on so the gaps between layers show
      { t: 0.52, pos: obl, look: [-0.5, 1.2, -1.2], fov: 42 },
      { t: 0.74, pos: oblEnd, look: [-0.5, 1.2, -1.2], fov: 42 },
      // Hidden behind the blackout: back to the opening frame
      { t: 0.8, pos: [0.25, 1.0, 7.6 + zPad], look: [0.0, 0.72, 0.3], fov: 38 },
      { t: 1.0, pos: [0.25, 1.0, 7.6 + zPad], look: [0.0, 0.72, 0.3], fov: 38 },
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
