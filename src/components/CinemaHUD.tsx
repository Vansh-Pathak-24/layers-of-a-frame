import { useEffect, useRef, useState } from 'react';
import { sceneRef, type StageIndex } from '../state/sceneStore';

interface CinemaHUDProps {
  activeStage: StageIndex;
}

interface StageCardInfo {
  title: string;
  description: string;
}

const STAGE_CARDS: Partial<Record<StageIndex, StageCardInfo>> = {
  1: {
    title: 'Vintage Chair',
    description:
      'The lone focal subject resting under the beam. Key light and crisp diagonal shadows separate its silhouette from the dark room.',
  },
  2: {
    title: 'Brick Wall',
    description:
      'Real PBR masonry pushed deep in Z-space. Normal and roughness maps catch the raking graze light to add physical texture.',
  },
  3: {
    title: 'Key Spotlight',
    description:
      'Overhead shadow-casting spotlight paired with a custom GLSL volumetric haze shaft that gives air visible weight.',
  },
  4: {
    title: 'Wind Particles',
    description:
      'Layered fallout ash drifting horizontally close to the camera and parting softly as your cursor moves through the wind.',
  },
};

export function CinemaHUD({ activeStage }: CinemaHUDProps) {
  const flashRef = useRef<HTMLDivElement>(null);
  const topBarRef = useRef<HTMLDivElement>(null);
  const bottomBarRef = useRef<HTMLDivElement>(null);
  const openWrapRef = useRef<HTMLDivElement>(null);
  const openTitleRef = useRef<HTMLHeadingElement>(null);
  const closeWrapRef = useRef<HTMLDivElement>(null);

  const [expanded, setExpanded] = useState(false);

  // Auto-collapse card when navigating between stages
  useEffect(() => {
    setExpanded(false);
  }, [activeStage]);

  // Direct DOM mutations driven by sceneRef inside one RAF loop (zero React re-renders)
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const p = sceneRef.smoothProgress;
      const f = sceneRef.slamFlash;

      if (flashRef.current) {
        flashRef.current.style.opacity = f > 0.01 ? String(Math.min(0.6, f * 0.58)) : '0';
      }

      const showLetterbox = p < 0.08 || p > 0.9;
      const barH = showLetterbox ? 'clamp(28px, 5.2vh, 54px)' : '0px';
      if (topBarRef.current) topBarRef.current.style.height = barH;
      if (bottomBarRef.current) bottomBarRef.current.style.height = barH;

      // Opening title zooms toward the camera and disappears through the viewer
      const t = Math.max(0, Math.min(1, p / 0.15));
      const openOp = Math.max(0, 1 - Math.pow(t, 1.35));
      if (openWrapRef.current && openTitleRef.current) {
        openWrapRef.current.style.opacity = openOp > 0.005 ? String(openOp) : '0';
        openWrapRef.current.style.visibility = openOp > 0.005 ? 'visible' : 'hidden';
        if (openOp > 0.005) {
          const scale = 1 + Math.pow(t, 1.7) * 4.5;
          openTitleRef.current.style.transform = `scale(${scale.toFixed(3)})`;
          openTitleRef.current.style.filter = t > 0.02 ? `blur(${(t * 6).toFixed(1)}px)` : 'none';
        }
      }

      // Closing display title fades in after the slam locks
      const closeOp = Math.max(0, Math.min(1, (p - 0.92) / 0.06));
      if (closeWrapRef.current) {
        closeWrapRef.current.style.opacity = closeOp > 0.005 ? String(closeOp) : '0';
        closeWrapRef.current.style.visibility = closeOp > 0.005 ? 'visible' : 'hidden';
        if (closeOp > 0.005) {
          closeWrapRef.current.style.transform = `translateY(${((1 - closeOp) * 14).toFixed(1)}px)`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const card = STAGE_CARDS[activeStage];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Optical vignette */}
      <div className="cinema-vignette pointer-events-none fixed inset-0" />

      {/* Optical slam flash */}
      <div
        ref={flashRef}
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-white/70 via-white to-white/70"
        style={{ opacity: 0 }}
      />

      {/* Cinematic letterbox bars */}
      <div
        ref={topBarRef}
        className="pointer-events-none fixed inset-x-0 top-0 bg-black transition-[height] duration-700 ease-out"
        style={{ height: 'clamp(28px, 5.2vh, 54px)' }}
      />
      <div
        ref={bottomBarRef}
        className="pointer-events-none fixed inset-x-0 bottom-0 bg-black transition-[height] duration-700 ease-out"
        style={{ height: 'clamp(28px, 5.2vh, 54px)' }}
      />

      {/* Opening Display Title — raised above the chair, zooms through camera on scroll */}
      <div
        ref={openWrapRef}
        className="pointer-events-none fixed inset-0 flex items-start justify-center px-6 pt-[11vh] text-center sm:pt-[12vh]"
      >
        <h1
          ref={openTitleRef}
          className="font-display text-[clamp(3.2rem,10.5vw,8.6rem)] font-normal uppercase leading-[0.86] tracking-[-0.02em] text-white will-change-transform"
          style={{ transformOrigin: '50% 32%' }}
        >
          LAYERS
          <br />
          <span className="italic font-normal lowercase tracking-[-0.01em] text-white/90">of a</span> FRAME
        </h1>
      </div>

      {/* Closing Display Title — matches opening Instrument Serif typography */}
      <div
        ref={closeWrapRef}
        className="pointer-events-none fixed inset-0 flex items-start justify-center px-6 pt-[11vh] text-center sm:pt-[12vh]"
        style={{ opacity: 0, visibility: 'hidden' }}
      >
        <h2 className="font-display text-[clamp(2.8rem,9.5vw,7.8rem)] font-normal uppercase leading-[0.86] tracking-[-0.02em] text-white">
          ALL LAYERS
          <br />
          <span className="italic font-normal lowercase tracking-[-0.01em] text-white/90">make one</span> SHOT
        </h2>
      </div>

      {/* Sticky Stage Title Card (screen-space, zero top eyebrow text, zero backdrop-blur lag) */}
      <div
        className={`fixed bottom-12 left-6 z-30 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] sm:bottom-14 sm:left-12 ${
          card ? 'pointer-events-auto translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
        }`}
      >
        {card && (
          <div className="rounded-2xl border border-white/14 bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="group block w-[240px] rounded-[calc(1rem-0.25rem)] bg-[#0a0b0d]/92 px-4 py-3 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors hover:bg-[#111317]/95 cursor-pointer sm:w-[272px]"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-[15px] font-medium tracking-[-0.01em] text-white sm:text-base">
                  {card.title}
                </span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/18 bg-white/[0.06] text-white/85 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-105">
                  <svg
                    viewBox="0 0 12 12"
                    className={`h-3 w-3 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                      expanded ? 'rotate-45' : 'rotate-0'
                    }`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  >
                    <line x1="6" y1="1.5" x2="6" y2="10.5" />
                    <line x1="1.5" y1="6" x2="10.5" y2="6" />
                  </svg>
                </span>
              </div>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <p className="mt-3 border-t border-white/10 pt-2.5 font-sans text-xs font-light leading-relaxed text-white/75">
                    {card.description}
                  </p>
                </div>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
