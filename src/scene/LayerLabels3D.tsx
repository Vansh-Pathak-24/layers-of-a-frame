import { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sceneRef, type LayerId } from '../state/sceneStore';

interface LayerLabels3DProps {
  soloLayer?: LayerId | null;
  hudProgress: number;
}

interface StageCardSpec {
  layerId: LayerId;
  start: number;
  end: number;
  anchor: [number, number, number];
  code: string;
  blendTag: string;
  title: string;
  description: string;
}

const STAGE_CARDS: StageCardSpec[] = [
  {
    layerId: 2,
    start: 0.18,
    end: 0.34,
    anchor: [-0.85, 1.05, 0],
    code: '02 / SUBJECT',
    blendTag: 'OVER',
    title: 'Monobloc Subject',
    description:
      'Isolated hero geometry anchoring the frame — sculpted by top-down shadow falloff and cold rim separation.',
  },
  {
    layerId: 1,
    start: 0.38,
    end: 0.54,
    anchor: [-1.05, 2.05, -1.6],
    code: '01 / PLATE',
    blendTag: 'NORMAL',
    title: 'Weathered Masonry Plate',
    description:
      'Deep brick and concrete backdrop pushed back in Z-space to establish scale, grit, and quiet tension.',
  },
  {
    layerId: 4,
    start: 0.56,
    end: 0.72,
    anchor: [-1.0, 2.25, 0],
    code: '04 / VOLUMETRICS',
    blendTag: 'ADD',
    title: 'Volumetric Key Shaft',
    description:
      'Tight overhead sodium-desaturated spotlight paired with a custom GLSL volumetric haze cone.',
  },
  {
    layerId: 3,
    start: 0.74,
    end: 0.88,
    anchor: [0.95, 1.45, 0],
    code: '03 / FALLOUT',
    blendTag: 'SCREEN',
    title: 'Wind Fallout Simulation',
    description:
      'Multi-depth ash carried horizontally by wind turbulence, parting subtly around cursor movement.',
  },
];

/**
 * Displays a descriptive, non-clickable Double-Bezel title card for the layer
 * currently in focus during the scroll tour.
 */
export function LayerLabels3D({ hudProgress }: LayerLabels3DProps) {
  return (
    <>
      {STAGE_CARDS.map((card) => {
        const isVisible = hudProgress >= card.start && hudProgress <= card.end;
        const opacity = isVisible
          ? Math.min(1, Math.min((hudProgress - card.start) / 0.04, (card.end - hudProgress) / 0.04))
          : 0;

        return (
          <TrackedCard
            key={card.layerId}
            spec={card}
            visible={isVisible}
            opacity={opacity}
          />
        );
      })}
    </>
  );
}

interface TrackedCardProps {
  spec: StageCardSpec;
  visible: boolean;
  opacity: number;
}

function TrackedCard({ spec, visible, opacity }: TrackedCardProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    groupRef.current.position.set(
      spec.anchor[0],
      spec.anchor[1],
      spec.anchor[2] + sceneRef.layerZ[spec.layerId]
    );
  });

  if (!visible) return <group ref={groupRef} />;

  return (
    <group
      ref={groupRef}
      position={[spec.anchor[0], spec.anchor[1], spec.anchor[2] + sceneRef.layerZ[spec.layerId]]}
    >
      <Html
        center
        style={{
          opacity,
          transition: 'opacity 180ms cubic-bezier(0.32, 0.72, 0, 1)',
          pointerEvents: 'none',
        }}
      >
        <div className="pointer-events-none select-none rounded-2xl border border-white/12 bg-white/[0.04] p-1 backdrop-blur-xl">
          <div className="w-[235px] rounded-[calc(1rem-0.25rem)] bg-black/82 px-4 py-3 text-left shadow-[inset_0_1px_1px_rgba(255,255,255,0.12)] sm:w-[265px]">
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.2em] text-white/45">
              <span>{spec.code}</span>
              <span className="text-white/35">{spec.blendTag}</span>
            </div>
            <h2 className="mt-1.5 font-display text-xl font-normal leading-none text-white sm:text-2xl">
              {spec.title}
            </h2>
            <p className="mt-2 font-sans text-[11px] font-light leading-relaxed text-white/65">
              {spec.description}
            </p>
          </div>
        </div>
      </Html>
    </group>
  );
}
