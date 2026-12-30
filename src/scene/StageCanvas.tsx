import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { LayerLabels3D } from './LayerLabels3D';
import { SceneLayers } from './SceneLayers';
import type { LayerId } from '../state/sceneStore';

interface StageCanvasProps {
  soloLayer: LayerId | null;
  hudProgress: number;
}

export function StageCanvas({ soloLayer, hudProgress }: StageCanvasProps) {
  return (
    <div className="fixed inset-0 h-[100dvh] w-screen bg-black">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 36, near: 0.1, far: 45, position: [0, 1.08, 5.55] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.9,
        }}
      >
        <color attach="background" args={['#020202']} />
        <fog attach="fog" args={['#010101', 4.5, 13.5]} />

        <Suspense fallback={null}>
          <SceneLayers soloLayer={soloLayer} />
          <LayerLabels3D soloLayer={soloLayer} hudProgress={hudProgress} />
        </Suspense>

        <CameraRig />
      </Canvas>
    </div>
  );
}
