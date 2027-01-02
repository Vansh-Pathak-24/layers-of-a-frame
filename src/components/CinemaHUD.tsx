import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { SoundToggle } from './SoundToggle';
import { sceneRef, setTargetProgress, type StageIndex } from '../state/sceneStore';

interface CinemaHUDProps {
  activeStage: StageIndex;
}

interface StageFragment {
  title: string;
  body: string;
  pos: string;
}

// Same stops as DETENTS in useVirtualScroll
const PROGRESS_DETENTS: Array<{ stage: StageIndex; value: number; label: string }> = [
  { stage: 0, value: 0.0, label: 'Title' },
  { stage: 1, value: 0.2, label: 'Hero' },
  { stage: 2, value: 0.36, label: 'Background' },
  { stage: 3, value: 0.52, label: 'Lighting' },
  { stage: 4, value: 0.68, label: 'Particles' },
  { stage: 5, value: 0.86, label: 'Blackout' },
  { stage: 6, value: 1.0, label: 'Final frame' },
];

// Each stop explains one layer of the frame. The blackout (stage 5) stays silent.
const STAGE_FRAGMENTS: Partial<Record<StageIndex, StageFragment>> = {
  1: {
    title: 'The Hero',
    body: 'The rocking chair and the fallen CRT. Whatever the shot is actually about.',
    pos: 'left-7 right-7 bottom-[14vh] sm:right-auto sm:left-[9vw] sm:bottom-auto sm:top-[26vh]',
  },
  2: {
    title: 'The Background',
    body: 'Brick wall, stained plaster, a dark doorway and cracked concrete. The room everything sits in.',
    pos: 'left-7 right-7 bottom-[14vh] sm:left-auto sm:right-[8vw] sm:bottom-[18vh]',
  },
  3: {
    title: 'The Lighting',
    body: 'One key from above, a cold rim on the chair and a soft haze in the beam. It decides what you get to see.',
    pos: 'left-7 right-7 bottom-[14vh] sm:right-auto sm:left-[9vw] sm:bottom-[18vh]',
  },
  4: {
    title: 'The Particles',
    body: 'Ash drifting through the air, moving away from your cursor. Easy to miss, and it makes the air feel real.',
    pos: 'left-7 right-7 bottom-[14vh] sm:left-auto sm:right-[8vw] sm:bottom-auto sm:top-[26vh]',
  },
};

const AboutOverlay = lazy(() => import('./AboutOverlay').then((m) => ({ default: m.AboutOverlay })));

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function CinemaHUD({ activeStage }: CinemaHUDProps) {
  const topBarRef = useRef<HTMLDivElement>(null);
  const bottomBarRef = useRef<HTMLDivElement>(null);
  const blackoutRef = useRef<HTMLDivElement>(null);
  const openWrapRef = useRef<HTMLDivElement>(null);
  const closeWrapRef = useRef<HTMLDivElement>(null);
  const cardParallaxRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);

  const [aboutOpen, setAboutOpen] = useState(false);

  // Pause scroll hijacking while About is open
  useEffect(() => {
    sceneRef.isModalOpen = aboutOpen;
    return () => {
      sceneRef.isModalOpen = false;
    };
  }, [aboutOpen]);

  // Direct DOM mutations driven by sceneRef inside one RAF loop (zero React re-renders)
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const tick = () => {
      const now = performance.now();
      const p = sceneRef.smoothProgress;

      const showLetterbox = p < 0.08 || p > 0.93;
      const barH = showLetterbox ? 'clamp(28px, 5.2vh, 54px)' : '0px';
      if (topBarRef.current) topBarRef.current.style.height = barH;
      if (bottomBarRef.current) bottomBarRef.current.style.height = barH;

      // Hard cut to black, then the changed frame comes back
      if (blackoutRef.current) {
        const blk = smooth(0.745, 0.765, p) * (1 - smooth(0.885, 0.905, p));
        blackoutRef.current.style.opacity = blk.toFixed(3);
      }

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleY(${clamp01(p).toFixed(4)})`;
      }

      // Opening title: flickers in out of the dark, then dissolves as the camera pushes in
      if (openWrapRef.current) {
        const intro = clamp01((now - start - 700) / 2200);
        const flick = intro < 1 ? (Math.sin(now * 0.11) > 0.15 ? 1 : 0.2) : Math.sin(now * 0.0017) > 0.992 ? 0.45 : 1;
        const out = 1 - smooth(0.0, 0.1, p);
        const op = intro * flick * out;
        openWrapRef.current.style.opacity = op > 0.004 ? op.toFixed(3) : '0';
        openWrapRef.current.style.visibility = op > 0.004 ? 'visible' : 'hidden';
      }

      // Closing line, once the layers have slammed shut
      if (closeWrapRef.current) {
        const appear = smooth(0.955, 0.99, p);
        const flick = appear < 1 ? (Math.sin(now * 0.13) > 0.1 ? 1 : 0.3) : 1;
        const op = appear * flick;
        closeWrapRef.current.style.opacity = op > 0.004 ? op.toFixed(3) : '0';
        closeWrapRef.current.style.visibility = op > 0.004 ? 'visible' : 'hidden';
      }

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

  const fragment = STAGE_FRAGMENTS[activeStage];
  const textShadow = '[text-shadow:0_0_24px_rgba(204,232,242,0.16),0_2px_16px_rgba(0,0,0,0.95)]';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      <div className="cinema-vignette pointer-events-none fixed inset-0" />

      {/* Blackout cut */}
      <div ref={blackoutRef} className="pointer-events-none fixed inset-0 bg-black" style={{ opacity: 0 }} />

      {/* Letterbox bars */}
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

      <button
        type="button"
        onClick={() => {
          setAboutOpen(false);
          setTargetProgress(0);
        }}
        className={`pointer-events-auto fixed left-5 top-5 z-30 cursor-pointer font-display text-[21px] italic tracking-[0.06em] text-[#eceae2]/85 transition-colors hover:text-white sm:left-8 sm:top-7 sm:text-[24px] ${textShadow}`}
      >
        ha1kan
      </button>

      <button
        type="button"
        onClick={() => setAboutOpen(true)}
        className={`pointer-events-auto fixed right-5 top-5 z-30 cursor-pointer font-display text-[19px] italic tracking-[0.06em] text-[#eceae2]/75 transition-colors hover:text-white sm:right-8 sm:top-7 sm:text-[21px] ${textShadow}`}
      >
        about
      </button>

      {/* Progress rail (hidden on phones so it never crosses the set) */}
      <nav
        aria-label="Scroll progress"
        className="pointer-events-auto fixed left-7 top-1/2 z-30 hidden -translate-y-1/2 sm:block"
      >
        <div className="relative h-[164px] w-[1px] bg-white/14">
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
                    isActive ? 'w-[9px] bg-white' : 'w-[3px] bg-white/28 group-hover:w-[7px] group-hover:bg-white/75'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Opening title, lower left */}
      <div
        ref={openWrapRef}
        className="pointer-events-none fixed bottom-[12vh] left-6 right-6 sm:left-[8vw] sm:right-auto"
        style={{ opacity: 0 }}
      >
        <h1
          className={`font-display text-[clamp(2.2rem,6.4vw,5.2rem)] font-normal leading-[0.95] tracking-[-0.01em] text-[#eceae2] ${textShadow}`}
        >
          Layers <span className="italic text-[#eceae2]/85">of a</span> Frame
        </h1>
      </div>

      {/* Closing line, same place as the opening title */}
      <div
        ref={closeWrapRef}
        className="pointer-events-none fixed bottom-[12vh] left-6 right-6 sm:left-[8vw] sm:right-auto"
        style={{ opacity: 0, visibility: 'hidden' }}
      >
        <h2
          className={`font-display text-[clamp(2.2rem,6.4vw,5.2rem)] font-normal italic leading-[0.95] tracking-[-0.01em] text-[#eceae2] ${textShadow}`}
        >
          All layers make one shot.
        </h2>
      </div>

      {/* Fragments */}
      <div
        className={`fixed z-30 transition-opacity duration-500 ease-out ${
          fragment ? `${fragment.pos} opacity-100` : 'pointer-events-none opacity-0'
        }`}
      >
        <div ref={cardParallaxRef} className="will-change-transform">
          {fragment && (
            <div key={activeStage} className="fragment max-w-[300px]">
              <h3 className={`font-display text-[30px] font-normal leading-[1] tracking-[-0.01em] text-[#eceae2] sm:text-[38px] ${textShadow}`}>
                {fragment.title}
              </h3>
              <p className={`mt-3 font-sans text-[13px] leading-[1.65] tracking-[0.02em] text-[#eceae2]/75 sm:text-[14px] ${textShadow}`}>
                {fragment.body}
              </p>
            </div>
          )}
        </div>
      </div>

      <SoundToggle />

      {aboutOpen && (
        <Suspense fallback={null}>
          <AboutOverlay open={aboutOpen} onClose={() => setAboutOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
