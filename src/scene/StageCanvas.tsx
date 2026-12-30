import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { LayerLabels3D } from './LayerLabels3D';
import { SceneLayers } from './SceneLayers';
import type { LayerId, StageIndex } from '../state/sceneStore';

interface StageCanvasProps {
  soloLayer: LayerId | null;
  activeStage: StageIndex;
}

export function StageCanvas({ soloLayer, activeStage }: StageCanvasProps) {
  return (
    <div className="fixed inset-0 h-[100dvh] w-screen bg-black">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ fov: 36, near: 0.1, far: 45, position: [0, 1.08, 5.55] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        <color attach="background" args={['#020202']} />
        <fog attach="fog" args={['#020202', 9.5, 28]} />

        <Suspense fallback={null}>
          <SceneLayers soloLayer={soloLayer} />
          <LayerLabels3D soloLayer={soloLayer} activeStage={activeStage} />
        </Suspense>

        <CameraRig />
      </Canvas>
    </div>
  );
}
