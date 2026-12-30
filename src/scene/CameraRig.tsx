import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp01, smoothstep } from './layersConfig';
import { sceneRef } from '../state/sceneStore';

const TMP_POS = new THREE.Vector3();
const TMP_LOOK = new THREE.Vector3();

/**
 * 4-Act camera choreography:
 * Act 1 (0.00 - 0.16): Locked dead-on cinema frame + subtle pointer parallax.
 * Act 2 (0.16 - 0.54): Swings off-axis so all 5 Z-separated layers read cleanly.
 * Act 3 (0.54 - 0.78): Pushes physically through the separated layer stack.
 * Act 4 (0.78 - 1.00): Snaps back front-on with a tight recoil shake on slam.
 */
export function CameraRig() {
  const { camera, size } = useThree();
  const currentPos = useRef(new THREE.Vector3(0, 1.05, 5.6));
  const currentLook = useRef(new THREE.Vector3(0, 0.92, -0.35));

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = sceneRef.smoothProgress;
    const isPortrait = size.width / Math.max(size.height, 1) < 0.85;
    const zPad = isPortrait ? 2.1 : 0;

    // Base front-on framing
    const homePos = { x: 0, y: 1.08, z: 5.55 + zPad };
    const homeLook = { x: 0, y: 0.9, z: -0.35 };

    // Act 2 off-axis inspection angle (~26 deg right, slightly elevated)
    const splitPos = { x: isPortrait ? 2.75 : 4.15, y: 1.72, z: 6.15 + zPad * 0.9 };
    const splitLook = { x: 0.05, y: 1.05, z: 0.25 };

    // Act 3 fly-through inside the stack
    const flyPos = { x: isPortrait ? 0.9 : 1.15, y: 1.24, z: 0.85 };
    const flyLook = { x: 0, y: 0.95, z: -2.9 };

    if (p < 0.16) {
      TMP_POS.set(homePos.x, homePos.y, homePos.z);
      TMP_LOOK.set(homeLook.x, homeLook.y, homeLook.z);
    } else if (p < 0.54) {
      const t = smoothstep(0.16, 0.52, p);
      TMP_POS.set(
        THREE.MathUtils.lerp(homePos.x, splitPos.x, t),
        THREE.MathUtils.lerp(homePos.y, splitPos.y, t),
        THREE.MathUtils.lerp(homePos.z, splitPos.z, t)
      );
      TMP_LOOK.set(
        THREE.MathUtils.lerp(homeLook.x, splitLook.x, t),
        THREE.MathUtils.lerp(homeLook.y, splitLook.y, t),
        THREE.MathUtils.lerp(homeLook.z, splitLook.z, t)
      );
    } else if (p < 0.78) {
      const t = smoothstep(0.54, 0.76, p);
      TMP_POS.set(
        THREE.MathUtils.lerp(splitPos.x, flyPos.x, t),
        THREE.MathUtils.lerp(splitPos.y, flyPos.y, t),
        THREE.MathUtils.lerp(splitPos.z, flyPos.z, t)
      );
      TMP_LOOK.set(
        THREE.MathUtils.lerp(splitLook.x, flyLook.x, t),
        THREE.MathUtils.lerp(splitLook.y, flyLook.y, t),
        THREE.MathUtils.lerp(splitLook.z, flyLook.z, t)
      );
    } else {
      const t = smoothstep(0.78, 0.9, p);
      TMP_POS.set(
        THREE.MathUtils.lerp(flyPos.x, homePos.x, t),
        THREE.MathUtils.lerp(flyPos.y, homePos.y, t),
        THREE.MathUtils.lerp(flyPos.z, homePos.z, t)
      );
      TMP_LOOK.set(
        THREE.MathUtils.lerp(flyLook.x, homeLook.x, t),
        THREE.MathUtils.lerp(flyLook.y, homeLook.y, t),
        THREE.MathUtils.lerp(flyLook.z, homeLook.z, t)
      );
    }

    // Subtle pointer parallax strongest in Act 1 & Act 4
    const parallaxWeight = p < 0.16 ? 1 : p > 0.9 ? 1 : 0.45;
    TMP_POS.x += sceneRef.pointer.x * 0.24 * parallaxWeight;
    TMP_POS.y += sceneRef.pointer.y * 0.12 * parallaxWeight;

    // Tiny micro-shake when layers slam back into Z=0
    if (sceneRef.shake > 0.001) {
      const s = clamp01(sceneRef.shake) * 0.095;
      TMP_POS.x += (Math.sin(performance.now() * 0.11) * s);
      TMP_POS.y += (Math.cos(performance.now() * 0.17) * s * 0.7);
    }

    const alpha = 1 - Math.exp(-6.5 * dt);
    currentPos.current.lerp(TMP_POS, alpha);
    currentLook.current.lerp(TMP_LOOK, alpha);

    camera.position.copy(currentPos.current);
    camera.lookAt(currentLook.current);
  });

  return null;
}
