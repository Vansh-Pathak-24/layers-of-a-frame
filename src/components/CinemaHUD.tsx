import { useEffect, useRef, useState } from 'react';
import { AboutOverlay } from './AboutOverlay';
import { sceneRef, setTargetProgress, type StageIndex } from '../state/sceneStore';

interface CinemaHUDProps {
  activeStage: StageIndex;
}

interface StageCardInfo {
  titleMain: string;
  titleItalic: string;
  description: string;
  desktopPos: string;
}

const PROGRESS_DETENTS: Array<{ stage: StageIndex; value: number; label: string }> = [
  { stage: 0, value: 0.0, label: 'Opening frame' },
  { stage: 1, value: 0.26, label: 'Rocking Chair & CRT' },
  { stage: 2, value: 0.46, label: 'Cracked Slab & Masonry' },
  { stage: 3, value: 0.65, label: 'Volumetric Key Shaft' },
  { stage: 4, value: 0.82, label: 'Wind Fallout' },
  { stage: 5, value: 1.0, label: 'Final shot' },
];

const STAGE_CARDS: Partial<Record<StageIndex, StageCardInfo>> = {
  1: {
    titleMain: 'Rocking Chair',
    titleItalic: '& crt',
    description:
      'Hero subject pass isolated in Z-space — weathered wood rockers catching cold phosphor screen spill.',
    desktopPos: 'sm:left-[11vw] sm:top-[44vh] sm:bottom-auto sm:right-auto',
  },
  2: {
    titleMain: 'Cracked Slab',
    titleItalic: '& masonry',
    description:
      'Background plate pushed deep in Z-space — damp brick relief and damaged concrete floor.',
    desktopPos: 'sm:left-[11vw] sm:top-[28vh] sm:bottom-auto sm:right-auto',
  },
  3: {
    titleMain: 'Volumetric',
    titleItalic: 'key shaft',
    description:
      'Shadow-casting key pass and dual-layer GLSL haze cone tracking the subject.',
    desktopPos: 'sm:right-[8vw] sm:top-[28vh] sm:bottom-auto sm:left-auto',
  },
  4: {
    titleMain: 'Wind',
    titleItalic: 'fallout',
    description:
      'Multi-depth ash particulates carried across the beam and parting around your cursor.',
    desktopPos: 'sm:right-[8vw] sm:top-[42vh] sm:bottom-auto sm:left-auto',
  },
};

export function CinemaHUD({ activeStage }: CinemaHUDProps) {
  const topBarRef = useRef<HTMLDivElement>(null);
  const bottomBarRef = useRef<HTMLDivElement>(null);
  const openWrapRef = useRef<HTMLDivElement>(null);
  const openTitleRef = useRef<HTMLHeadingElement>(null);
  const closeWrapRef = useRef<HTMLDivElement>(null);
  const cardParallaxRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const progressNumRef = useRef<HTMLSpanElement>(null);

  const [expanded, setExpanded] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  // Sync modal state to mutable sceneRef so wheel/touch scroll pauses inside About
  useEffect(() => {
    sceneRef.isModalOpen = aboutOpen;
    return () => {
      sceneRef.isModalOpen = false;
    };
  }, [aboutOpen]);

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

      // Update left-edge designer progress rail fill & tabular counter
      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleY(${Math.max(0, Math.min(1, p)).toFixed(4)})`;
      }
      if (progressNumRef.current) {
        const pct = Math.round(Math.max(0, Math.min(1, p)) * 100);
        progressNumRef.current.textContent = String(pct).padStart(2, '0');
      }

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

      {/* Top-left ha1kan signature & top-right about trigger (unified eerie Instrument Serif) */}
      <button
        type="button"
        onClick={() => {
          setAboutOpen(false);
          setTargetProgress(0);
        }}
        className="pointer-events-auto fixed left-5 top-5 z-30 cursor-pointer font-display text-[21px] italic tracking-[0.06em] text-[#eceae2]/85 transition-colors hover:text-white [text-shadow:0_0_24px_rgba(204,232,242,0.16),0_2px_14px_rgba(0,0,0,0.95)] sm:left-8 sm:top-7 sm:text-[24px]"
      >
        ha1kan
      </button>

      <button
        type="button"
        onClick={() => setAboutOpen(true)}
        className="pointer-events-auto fixed right-5 top-5 z-30 cursor-pointer font-display text-[19px] italic tracking-[0.06em] text-[#eceae2]/75 transition-colors hover:text-white [text-shadow:0_0_24px_rgba(204,232,242,0.16),0_2px_14px_rgba(0,0,0,0.95)] sm:right-8 sm:top-7 sm:text-[21px]"
      >
        about
      </button>

      {/* Minimal Designer Left-Edge Vernier Progress Rail */}
      <nav
        aria-label="Scroll progress"
        className="pointer-events-auto fixed left-4 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-3 sm:left-7"
      >
        <span
          ref={progressNumRef}
          className="font-mono text-[9px] tabular-nums tracking-[0.22em] text-white/45"
        >
          00
        </span>

        <div className="relative h-[132px] w-[1px] bg-white/14 sm:h-[164px]">
          <div
            ref={progressFillRef}
            className="absolute inset-0 origin-top bg-white/85 will-change-transform"
            style={{ transform: 'scaleY(0)' }}
          />
          {PROGRESS_DETENTS.map((d) => {
            const isActive = activeStage === d.stage;
            return (
              <button
                key={d.stage}
                type="button"
                onClick={() => setTargetProgress(d.value)}
                aria-label={`Jump to ${d.label}`}
                title={d.label}
                className="group absolute left-0 flex h-4 w-5 -translate-x-[6px] -translate-y-1/2 cursor-pointer items-center justify-center"
                style={{ top: `${d.value * 100}%` }}
              >
                <span
                  className={`block h-[1px] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    isActive
                      ? 'w-[9px] bg-white'
                      : 'w-[3px] bg-white/28 group-hover:w-[7px] group-hover:bg-white/75'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Opening Display Title — raised above the chair, zooms through camera on scroll */}
      <div
        ref={openWrapRef}
        className="pointer-events-none fixed inset-0 flex items-start justify-center px-6 pt-[11vh] text-center sm:pt-[12vh]"
      >
        <h1
          ref={openTitleRef}
          className="font-display text-[clamp(3.2rem,10.5vw,8.6rem)] font-normal uppercase leading-[0.86] tracking-[-0.02em] text-[#eceae2] [text-shadow:0_0_28px_rgba(204,232,242,0.15),0_2px_20px_rgba(0,0,0,0.95)] will-change-transform"
          style={{ transformOrigin: '50% 32%' }}
        >
          LAYERS
          <br />
          <span className="italic font-normal lowercase tracking-[-0.01em] text-[#eceae2]/88">of a</span> FRAME
        </h1>
      </div>

      {/* Closing Display Title — matches opening Instrument Serif typography */}
      <div
        ref={closeWrapRef}
        className="pointer-events-none fixed inset-0 flex items-start justify-center px-6 pt-[11vh] text-center sm:pt-[12vh]"
        style={{ opacity: 0, visibility: 'hidden' }}
      >
        <h2 className="font-display text-[clamp(2.8rem,9.5vw,7.8rem)] font-normal uppercase leading-[0.86] tracking-[-0.02em] text-[#eceae2] [text-shadow:0_0_28px_rgba(204,232,242,0.15),0_2px_20px_rgba(0,0,0,0.95)]">
          ALL LAYERS
          <br />
          <span className="italic font-normal lowercase tracking-[-0.01em] text-[#eceae2]/88">make one</span> SHOT
        </h2>
      </div>

      {/* Editorial Stage Annotation — Instrument Serif + left-aligned Swiss axis */}
      <div
        className={`fixed inset-x-10 bottom-12 z-30 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] sm:inset-x-auto ${
          card
            ? `${card.desktopPos} pointer-events-auto translate-y-0 opacity-100`
            : 'pointer-events-none translate-y-2 opacity-0'
        }`}
      >
        <div ref={cardParallaxRef} className="will-change-transform">
          {card && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="group block w-full max-w-[270px] cursor-pointer text-left [text-shadow:0_0_24px_rgba(204,232,242,0.14),0_2px_20px_rgba(0,0,0,0.95)]"
            >
              <div className="flex items-start justify-between gap-4">
                <span className="font-display text-[28px] font-normal leading-[0.94] tracking-[-0.015em] text-[#eceae2] sm:text-[34px]">
                  {card.titleMain}{' '}
                  <span className="italic font-normal text-[#eceae2]/85">{card.titleItalic}</span>
                </span>
                <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/25 text-white/75 transition-colors duration-300 group-hover:border-white/60 group-hover:text-white">
                  <svg
                    viewBox="0 0 12 12"
                    className={`h-2.5 w-2.5 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                      expanded ? 'rotate-45' : 'rotate-0'
                    }`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.25"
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
                  <span className="mt-3 block h-[1px] w-7 bg-white/30" />
                  <p className="mt-2.5 max-w-[245px] font-sans text-[12px] font-light leading-[1.65] tracking-[0.01em] text-white/68">
                    {card.description}
                  </p>
                </div>
              </div>
            </button>
          )}
        </div>
      </div>
      <AboutOverlay open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
