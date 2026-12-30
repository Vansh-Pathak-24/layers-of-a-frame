import { useEffect, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeSeparationFactor, LAYERS } from './layersConfig';
import { sceneRef } from '../state/sceneStore';

interface GlbSceneSlotProps {
  /** Path inside /public, e.g. "/models/scene.glb" */
  url: string;
}

/**
 * Drop-in slot for the final Blender `.glb` export.
 *
 * Blender naming contract:
 *   Place each layer inside a named Empty/Group:
 *   - L01_BG
 *   - L02_SUBJECT
 *   - L03_FX
 *   - L04_LIGHT
 *   - L05_FG
 *
 * When ready, swap `<SceneLayers />` for `<GlbSceneSlot url="/models/scene.glb" />`
 * inside StageCanvas.tsx. Keep the exported GLB under 3MB (Draco + WebP textures).
 */
export function GlbSceneSlot({ url }: GlbSceneSlotProps) {
  const { scene } = useGLTF(url);
  const layerRefs = useRef<(THREE.Object3D | null)[]>([]);

  useEffect(() => {
    layerRefs.current = LAYERS.map((cfg) => scene.getObjectByName(cfg.groupName) ?? null);
  }, [scene]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const sep = computeSeparationFactor(sceneRef.smoothProgress);

    LAYERS.forEach((cfg, idx) => {
      const obj = layerRefs.current[idx];
      if (!obj) return;
      const targetZ = cfg.zSpread * sep;
      const damp = 1 - Math.exp(-cfg.mass * 60 * dt);
      obj.position.z += (targetZ - obj.position.z) * damp;
      sceneRef.layerZ[cfg.id] = obj.position.z;
    });
  });

  return <primitive object={scene} />;
}
