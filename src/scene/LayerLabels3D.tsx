import { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LAYERS } from './layersConfig';
import { sceneRef, setSoloLayer, type LayerId } from '../state/sceneStore';

interface LayerLabels3DProps {
  soloLayer: LayerId | null;
  hudProgress: number;
}

const STAGE_WINDOWS: Array<{ layerId: LayerId; start: number; end: number; anchor: [number, number, number] }> = [
  { layerId: 2, start: 0.18, end: 0.34, anchor: [0.68, 1.12, 0] },
  { layerId: 1, start: 0.38, end: 0.54, anchor: [-1.15, 2.25, -1.6] },
  { layerId: 4, start: 0.56, end: 0.72, anchor: [0.95, 2.45, 0] },
  { layerId: 3, start: 0.74, end: 0.88, anchor: [-0.85, 1.45, 0] },
];

/**
 * Shows only the crisp 3D-tracked callout for the layer currently in focus.
 */
export function LayerLabels3D({ soloLayer, hudProgress }: LayerLabels3DProps) {
  return (
    <>
      {STAGE_WINDOWS.map((win) => {
        const layer = LAYERS.find((l) => l.id === win.layerId);
        if (!layer) return null;

        const isVisible = hudProgress >= win.start && hudProgress <= win.end;
        const opacity = isVisible
          ? Math.min(1, Math.min((hudProgress - win.start) / 0.04, (win.end - hudProgress) / 0.04))
          : 0;

        return (
          <TrackedLabel
            key={layer.id}
            layerId={layer.id}
            code={layer.code}
            label={layer.label}
            anchor={win.anchor}
            isActive={soloLayer === layer.id}
            visible={isVisible}
            opacity={opacity}
          />
        );
      })}
    </>
  );
}

interface TrackedLabelProps {
  layerId: LayerId;
  code: string;
  label: string;
  anchor: [number, number, number];
  isActive: boolean;
  visible: boolean;
  opacity: number;
}

function TrackedLabel({
  layerId,
  code,
  label,
  anchor,
  isActive,
  visible,
  opacity,
}: TrackedLabelProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    groupRef.current.position.set(anchor[0], anchor[1], anchor[2] + sceneRef.layerZ[layerId]);
  });

  if (!visible) return <group ref={groupRef} />;

  return (
    <group ref={groupRef} position={[anchor[0], anchor[1], anchor[2] + sceneRef.layerZ[layerId]]}>
      <Html
        center
        style={{
          opacity,
          transition: 'opacity 140ms ease',
          pointerEvents: visible ? 'auto' : 'none',
        }}
      >
        <button
          type="button"
          onClick={() => setSoloLayer(layerId)}
          className={`flex items-center gap-2 whitespace-nowrap border px-2.5 py-1 text-left font-mono text-[10px] tracking-[0.14em] backdrop-blur-sm transition-colors cursor-pointer ${
            isActive
              ? 'border-white bg-white text-black'
              : 'border-white/35 bg-black/80 text-white hover:border-white'
          }`}
        >
          <span className={`inline-block h-1.5 w-1.5 rounded-full ${isActive ? 'bg-black' : 'bg-white/80'}`} />
          <span className="font-medium">{code}</span>
          <span className={isActive ? 'text-black/65' : 'text-white/55'}>{label}</span>
        </button>
      </Html>
    </group>
  );
}
