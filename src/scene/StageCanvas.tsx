import { memo, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRig } from './CameraRig';
import { SceneLayers } from './SceneLayers';

export const StageCanvas = memo(function StageCanvas() {
  return (
    <div className="fixed inset-0 h-[100dvh] w-screen bg-black">
      <Canvas
        shadows
        dpr={[1, 1.25]}
        camera={{ fov: 36, near: 0.1, far: 45, position: [0, 1.18, 5.85] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
      >
        <color attach="background" args={['#020202']} />
        <fog attach="fog" args={['#020202', 9.5, 28]} />

        <Suspense fallback={null}>
          <SceneLayers />
        </Suspense>

        <CameraRig />
      </Canvas>
    </div>
  );
});
