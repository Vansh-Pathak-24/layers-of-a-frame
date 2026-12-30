import { useEffect, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Minus, Plus } from 'lucide-react';
import * as THREE from 'three';
import { sceneRef, type LayerId, type StageIndex } from '../state/sceneStore';

interface LayerLabels3DProps {
  soloLayer?: LayerId | null;
  activeStage: StageIndex;
}

interface StageCardSpec {
  layerId: LayerId;
  stageIndex: StageIndex;
  anchor: [number, number, number];
  code: string;
  title: string;
  description: string;
}

const STAGE_CARDS: StageCardSpec[] = [
  {
    layerId: 2,
    stageIndex: 1,
    anchor: [-0.82, 1.05, 0],
    code: '02 / SUBJECT',
    title: 'Vintage Chair',
    description:
      'The lone focal subject resting under the beam. Key light and crisp diagonal shadows separate its silhouette from the dark room.',
  },
  {
    layerId: 1,
    stageIndex: 2,
    anchor: [-0.95, 2.05, -1.6],
    code: '01 / PLATE',
    title: 'Brick Wall',
    description:
      'Real PBR masonry pushed deep in Z-space. Normal and roughness maps catch the raking graze light to add physical texture.',
  },
  {
    layerId: 4,
    stageIndex: 3,
    anchor: [-0.95, 2.25, 0],
    code: '04 / LIGHTING',
    title: 'Key Spotlight',
    description:
      'Overhead shadow-casting spotlight paired with a custom GLSL volumetric haze cone that gives air visible weight.',
  },
  {
    layerId: 3,
    stageIndex: 4,
    anchor: [0.95, 1.45, 0],
    code: '03 / PARTICLES',
    title: 'Wind Particles',
    description:
      'Layered fallout ash drifting horizontally close to the camera and parting softly as your cursor moves through the wind.',
  },
];

/**
 * Simple, readable click-to-expand title cards for each component stage.
 * Clicking expands/collapses the description only — it never hides or disables 3D layers.
 */
export function LayerLabels3D({ activeStage }: LayerLabels3DProps) {
  return (
    <>
      {STAGE_CARDS.map((card) => {
        const isVisible = activeStage === card.stageIndex;

        return (
          <TrackedCard
            key={card.layerId}
            spec={card}
            visible={isVisible}
          />
        );
      })}
    </>
  );
}

interface TrackedCardProps {
  spec: StageCardSpec;
  visible: boolean;
}

function TrackedCard({ spec, visible }: TrackedCardProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [expanded, setExpanded] = useState(false);

  // Auto-collapse when scrolling away from this stage
  useEffect(() => {
    if (!visible) setExpanded(false);
  }, [visible]);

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
          opacity: visible ? 1 : 0,
          transition: 'opacity 260ms cubic-bezier(0.32, 0.72, 0, 1)',
          pointerEvents: visible ? 'auto' : 'none',
        }}
      >
        <div className="rounded-xl border border-white/15 bg-black/75 p-1 backdrop-blur-xl shadow-lg">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((prev) => !prev);
            }}
            aria-expanded={expanded}
            className="block w-[220px] rounded-[calc(0.75rem-0.25rem)] px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.06] cursor-pointer sm:w-[250px]"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/55">
                  {spec.code}
                </div>
                <div className="mt-1 font-sans text-sm font-medium tracking-[-0.01em] text-white sm:text-[15px]">
                  {spec.title}
                </div>
              </div>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/20 text-white/80">
                {expanded ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
              </span>
            </div>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <p className="mt-2.5 border-t border-white/10 pt-2 font-sans text-xs font-light leading-relaxed text-white/75">
                  {spec.description}
                </p>
              </div>
            </div>
          </button>
        </div>
      </Html>
    </group>
  );
}
