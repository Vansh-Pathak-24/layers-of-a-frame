import { useEffect, useRef, useState } from 'react';
import { sceneRef, type StageIndex } from '../state/sceneStore';

interface CinemaHUDProps {
  activeStage: StageIndex;
}

interface StageCardInfo {
  title: string;
  hook: string;
  description: string;
  align: 'left' | 'right';
  desktopPos: string;
}

const STAGE_CARDS: Partial<Record<StageIndex, StageCardInfo>> = {
  1: {
    title: 'Rocking Chair & CRT',
    hook: 'Stillness humming on an empty channel.',
    description:
      'Hero subject pass isolated in Z-space — weathered wood rockers catching cold phosphor screen spill.',
    align: 'left',
    desktopPos: 'sm:left-[7vw] sm:top-[46vh] sm:bottom-auto sm:right-auto',
  },
  2: {
    title: 'Cracked Slab & Masonry',
    hook: 'Every fracture anchors the room.',
    description:
      'Background plate pushed deep in Z-space — damp brick relief and damaged concrete floor.',
    align: 'left',
    desktopPos: 'sm:left-[8vw] sm:top-[28vh] sm:bottom-auto sm:right-auto',
  },
  3: {
    title: 'Volumetric Key Shaft',
    hook: 'One overhead beam carves the dark.',
    description:
      'Shadow-casting key pass and dual-layer GLSL haze cone tracking the subject.',
    align: 'right',
    desktopPos: 'sm:right-[8vw] sm:top-[28vh] sm:bottom-auto sm:left-auto',
  },
  4: {
    title: 'Wind Fallout Pass',
    hook: 'Dead air drifting across the lens.',
    description:
      'Multi-depth ash particulates carried across the beam and parting around your cursor.',
    align: 'right',
    desktopPos: 'sm:right-[8vw] sm:top-[44vh] sm:bottom-auto sm:left-auto',
  },
};

export function CinemaHUD({ activeStage }: CinemaHUDProps) {
  const topBarRef = useRef<HTMLDivElement>(null);
  const bottomBarRef = useRef<HTMLDivElement>(null);
  const openWrapRef = useRef<HTMLDivElement>(null);
  const openTitleRef = useRef<HTMLHeadingElement>(null);
  const closeWrapRef = useRef<HTMLDivElement>(null);
  const cardParallaxRef = useRef<HTMLDivElement>(null);

  const [expanded, setExpanded] = useState(false);

  // Auto-collapse annotation when navigating between stages
  useEffect(() => {
    setExpanded(false);
  }, [activeStage]);

  // Direct DOM mutations driven by sceneRef inside one RAF loop (zero React re-renders)
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const p = sceneRef.smoothProgress;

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

      // Subtle inverse pointer parallax so annotations live inside the 3D film space
      if (cardParallaxRef.current) {
        const px = (-sceneRef.pointer.x * 9).toFixed(1);
        const py = (sceneRef.pointer.y * 6).toFixed(1);
        cardParallaxRef.current.style.transform = `translate3d(${px}px, ${py}px, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const card = STAGE_CARDS[activeStage];
  const isRight = card?.align === 'right';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Optical vignette */}
      <div className="cinema-vignette pointer-events-none fixed inset-0" />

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

      {/* Eerie Floating Editorial Annotation (frameless, italic hook, pointer parallax) */}
      <div
        className={`fixed inset-x-6 bottom-12 z-30 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] sm:inset-x-auto ${
          card ? `${card.desktopPos} pointer-events-auto translate-y-0 opacity-100` : 'pointer-events-none translate-y-2 opacity-0'
        }`}
      >
        <div ref={cardParallaxRef} className="will-change-transform">
          {card && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className={`group relative block w-full max-w-[265px] cursor-pointer py-1.5 [text-shadow:0_2px_18px_rgba(0,0,0,0.98)] ${
                isRight
                  ? 'border-l border-white/35 pl-4 text-left sm:border-l-0 sm:border-r sm:pl-0 sm:pr-4 sm:text-right'
                  : 'border-l border-white/35 pl-4 text-left'
              }`}
            >
              {/* Soft pulsing 4px indicator dot at the top of the hairline stem */}
              <span
                className={`absolute top-0 h-1.5 w-1.5 rounded-full bg-white/75 animate-pulse ${
                  isRight ? '-left-[3.5px] sm:left-auto sm:-right-[3.5px]' : '-left-[3.5px]'
                }`}
              />

              <div className={`flex items-center gap-3 ${isRight ? 'sm:flex-row-reverse' : ''}`}>
                <span className="font-sans text-[15px] font-normal tracking-[0.04em] text-white transition-all duration-300 group-hover:tracking-[0.06em] sm:text-[17px]">
                  {card.title}
                </span>
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-white/70 transition-colors duration-300 group-hover:text-white">
                  <svg
                    viewBox="0 0 12 12"
                    className={`h-3 w-3 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                      expanded ? 'rotate-45' : 'rotate-0'
                    }`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  >
                    <line x1="6" y1="1.5" x2="6" y2="10.5" />
                    <line x1="1.5" y1="6" x2="10.5" y2="6" />
                  </svg>
                </span>
              </div>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  <div
                    className={`mt-2.5 h-[1px] w-full bg-gradient-to-r ${
                      isRight
                        ? 'from-white/45 via-white/15 to-transparent sm:bg-gradient-to-l'
                        : 'from-white/45 via-white/15 to-transparent'
                    }`}
                  />
                  <p className="mt-2.5 font-display text-[17px] italic font-normal leading-snug text-white/95">
                    {card.hook}
                  </p>
                  <p className="mt-1.5 font-sans text-[11px] font-light leading-relaxed text-white/70">
                    {card.description}
                  </p>
                </div>
              </div>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
