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

/**
 * Minimal 3D-tracked HTML callouts anchored beside each separated layer during Act 2.
 * Clicking a label solos that layer so the viewer can inspect it in isolation.
 */
export function LayerLabels3D({ soloLayer, hudProgress }: LayerLabels3DProps) {
  const isVisible = hudProgress > 0.2 && hudProgress < 0.62;
  const opacity = isVisible
    ? Math.min(1, Math.min((hudProgress - 0.2) / 0.08, (0.62 - hudProgress) / 0.08))
    : 0;

  return (
    <>
      {LAYERS.map((layer) => (
        <TrackedLabel
          key={layer.id}
          layerId={layer.id}
          code={layer.code}
          label={layer.label}
          blendMode={layer.blendMode}
          anchor={layer.labelAnchor}
          isActive={soloLayer === layer.id}
          dimmed={soloLayer !== null && soloLayer !== layer.id}
          visible={isVisible}
          opacity={opacity}
        />
      ))}
    </>
  );
}

interface TrackedLabelProps {
  layerId: LayerId;
  code: string;
  label: string;
  blendMode: string;
  anchor: [number, number, number];
  isActive: boolean;
  dimmed: boolean;
  visible: boolean;
  opacity: number;
}

function TrackedLabel({
  layerId,
  code,
  label,
  blendMode,
  anchor,
  isActive,
  dimmed,
  visible,
  opacity,
}: TrackedLabelProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    groupRef.current.position.set(anchor[0], anchor[1], sceneRef.layerZ[layerId]);
  });

  if (!visible) return <group ref={groupRef} />;

  return (
    <group ref={groupRef} position={[anchor[0], anchor[1], sceneRef.layerZ[layerId]]}>
      <Html
        center
        style={{
          opacity: dimmed ? opacity * 0.35 : opacity,
          transition: 'opacity 180ms ease',
          pointerEvents: visible ? 'auto' : 'none',
        }}
      >
        <button
          type="button"
          onClick={() => setSoloLayer(layerId)}
          className={`group flex items-center gap-1.5 whitespace-nowrap border px-2 py-1 text-left font-mono text-[9px] tracking-[0.12em] backdrop-blur-sm transition-colors cursor-pointer sm:gap-2 sm:px-2.5 sm:text-[10px] sm:tracking-[0.14em] ${
            isActive
              ? 'border-white bg-white text-black'
              : 'border-white/35 bg-black/80 text-white hover:border-white hover:bg-black/95'
          }`}
        >
          <span
            className={`inline-block h-1.5 w-1.5 rounded-full ${
              isActive ? 'bg-black' : 'bg-white/75 group-hover:bg-white'
            }`}
          />
          <span className="font-medium">{code}</span>
          <span className={isActive ? 'text-black/65' : 'text-white/55'}>{label}</span>
          <span className={`hidden md:inline ${isActive ? 'text-black/50' : 'text-white/35'}`}>
            [{blendMode}]
          </span>
        </button>
      </Html>
    </group>
  );
}
