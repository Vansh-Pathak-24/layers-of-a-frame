import { useEffect, useRef } from 'react';
import { ArrowDown } from 'lucide-react';
import { LAYERS } from '../scene/layersConfig';
import {
  formatTimecode,
  getActMeta,
  sceneRef,
  setActivePanel,
  setSoloLayer,
  setTargetProgress,
  type ActIndex,
  type LayerId,
  type PanelType,
} from '../state/sceneStore';

interface CinemaHUDProps {
  activeAct: ActIndex;
  soloLayer: LayerId | null;
  activePanel: PanelType;
  hudProgress: number;
}

const CHAPTER_TICKS = [
  { pos: 0, label: '01 FRAME' },
  { pos: 0.36, label: '02 SPLIT' },
  { pos: 0.66, label: '03 PASS' },
  { pos: 0.92, label: '04 SLAM' },
];

export function CinemaHUD({ activeAct, soloLayer, activePanel, hudProgress }: CinemaHUDProps) {
  const flashRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef<HTMLDivElement>(null);

  // Drive optical slam flash directly from mutable ref for crisp 150ms response
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      if (flashRef.current) {
        const f = sceneRef.slamFlash;
        flashRef.current.style.opacity = f > 0.01 ? String(Math.min(0.65, f * 0.62)) : '0';
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const actMeta = getActMeta(activeAct);
  const showLetterbox = activeAct === 0 || activeAct === 3;
  const heroOpacity = Math.max(0, Math.min(1, 1 - hudProgress / 0.14));
  const endCueOpacity = Math.max(0, Math.min(1, (hudProgress - 0.88) / 0.08));

  const scrubFromClientX = (clientX: number) => {
    if (!scrubRef.current) return;
    const rect = scrubRef.current.getBoundingClientRect();
    const ratio = (clientX - rect.left) / Math.max(rect.width, 1);
    setTargetProgress(ratio);
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubFromClientX(e.clientX);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    scrubFromClientX(e.clientX);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-hidden">
      {/* Optical vignette + subtle grain */}
      <div className="cinema-vignette pointer-events-none fixed inset-0" />
      <div className="film-grain pointer-events-none fixed inset-0" />

      {/* Optical slam flash */}
      <div
        ref={flashRef}
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-white/70 via-white to-white/70"
        style={{ opacity: 0 }}
      />

      {/* Cinematic letterbox bars (tighten at Act 1 & Act 4, retract during Z-Split/Fly-Through) */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 bg-black transition-all duration-700 ease-out"
        style={{ height: showLetterbox ? 'clamp(28px, 5.2vh, 54px)' : '0px' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 bg-black transition-all duration-700 ease-out"
        style={{ height: showLetterbox ? 'clamp(28px, 5.2vh, 54px)' : '0px' }}
      />

      {/* Top Navigation Bar */}
      <header className="relative z-30 flex items-center justify-between px-4 py-4 sm:px-8 sm:py-5">
        <button
          type="button"
          onClick={() => {
            setActivePanel('none');
            setSoloLayer(null);
            setTargetProgress(0);
          }}
          className="pointer-events-auto flex items-center gap-3 text-left transition-opacity hover:opacity-80 cursor-pointer"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-white" />
          <div className="leading-none">
            <div className="font-display text-xs font-bold tracking-[0.14em] text-white sm:text-sm">
              LAYERS OF A FRAME
            </div>
            <div className="mt-1 hidden font-mono text-[9px] tracking-[0.2em] text-white/45 sm:block">
              EXPERIMENTAL VFX STUDY — 2.39:1
            </div>
          </div>
        </button>

        <nav className="pointer-events-auto flex items-center gap-4 font-mono text-[10px] tracking-[0.18em] sm:gap-7 sm:text-[11px]">
          {(['work', 'about', 'book'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setActivePanel(activePanel === item ? 'none' : item)}
              className={`uppercase transition-colors cursor-pointer ${
                activePanel === item ? 'text-white underline underline-offset-4' : 'text-white/60 hover:text-white'
              }`}
            >
              {item}
            </button>
          ))}
        </nav>
      </header>

      {/* Center Hero Title (Act 1 only) */}
      <div
        className="pointer-events-none fixed inset-x-0 top-[14vh] flex flex-col items-center px-6 text-center transition-transform duration-300 sm:top-[13vh]"
        style={{
          opacity: activePanel === 'none' ? heroOpacity : 0,
          transform: `translateY(${-hudProgress * 95}px)`,
        }}
      >
        <p className="mb-3 font-mono text-[9px] tracking-[0.34em] text-white/55 sm:text-[11px]">
          35MM ANAMORPHIC · 5 PASS BREAKDOWN
        </p>
        <h1 className="font-display text-[clamp(2.4rem,9.2vw,7.4rem)] font-extrabold leading-[0.88] tracking-[-0.03em] text-white mix-blend-difference">
          LAYERS OF
          <br />A FRAME
        </h1>
        <p className="mt-4 max-w-md font-sans text-[11px] font-light tracking-[0.2em] text-white/55 uppercase sm:text-xs">
          Invisible VFX labour, made visible.
        </p>
      </div>

      {/* Scroll cue (Act 1) */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-32 flex flex-col items-center gap-2 transition-opacity sm:bottom-24"
        style={{ opacity: activePanel === 'none' ? heroOpacity : 0 }}
      >
        <span className="font-mono text-[9px] tracking-[0.3em] text-white/50">SCROLL TO SPLIT</span>
        <ArrowDown className="h-3.5 w-3.5 animate-bounce text-white/50" />
      </div>

      {/* Act 4 Completion CTA */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-[13vh] flex flex-col items-center gap-4 px-4 text-center"
        style={{ opacity: activePanel === 'none' ? endCueOpacity : 0 }}
      >
        <p className="font-mono text-[10px] tracking-[0.32em] text-white/60">
          FRAME LOCKED — 05 / 05 PASSES REASSEMBLED
        </p>
        <div
          className={`flex flex-wrap items-center justify-center gap-3 ${
            endCueOpacity > 0.4 && activePanel === 'none' ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={() => setActivePanel('work')}
            className="border border-white bg-white px-5 py-2 font-mono text-[10px] font-medium tracking-[0.2em] text-black transition-opacity hover:opacity-85 cursor-pointer"
          >
            EXPLORE WORK
          </button>
          <button
            type="button"
            onClick={() => setActivePanel('book')}
            className="border border-white/40 bg-black/70 px-5 py-2 font-mono text-[10px] tracking-[0.2em] text-white transition-colors hover:border-white cursor-pointer"
          >
            BOOK A SHOT
          </button>
        </div>
      </div>

      {/* Bottom VFX Telemetry & Scrub Bar */}
      <footer className="relative z-30 flex flex-col gap-3 px-4 pb-4 pt-2 sm:px-8 sm:pb-5">
        {/* Layer Solo Controls + Timecode */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          {/* Timecode + Act */}
          <div className="flex items-center gap-3 font-mono text-[10px] tracking-[0.16em] sm:gap-4 sm:text-[11px]">
            <span className="tabular-nums text-white">{formatTimecode(hudProgress)}</span>
            <span className="text-white/25">|</span>
            <span className="text-white/65">
              {actMeta.short} — <span className="text-white">{actMeta.label}</span>
            </span>
          </div>

          {/* Layer Solo Strip */}
          <div className="pointer-events-auto flex items-center gap-1 font-mono text-[9px] tracking-[0.14em] sm:gap-1.5 sm:text-[10px]">
            <button
              type="button"
              onClick={() => setSoloLayer(null)}
              className={`border px-2 py-1 transition-colors cursor-pointer ${
                soloLayer === null
                  ? 'border-white bg-white text-black'
                  : 'border-white/20 bg-black/60 text-white/55 hover:border-white/60 hover:text-white'
              }`}
            >
              ALL
            </button>
            {LAYERS.map((layer) => (
              <button
                key={layer.id}
                type="button"
                title={`${layer.code} — ${layer.description}`}
                onClick={() => setSoloLayer(layer.id)}
                className={`border px-2 py-1 transition-colors cursor-pointer ${
                  soloLayer === layer.id
                    ? 'border-white bg-white text-black'
                    : 'border-white/20 bg-black/60 text-white/55 hover:border-white/60 hover:text-white'
                }`}
              >
                L0{layer.id}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Scrub Timeline */}
        <div
          ref={scrubRef}
          onPointerDown={handleScrubPointerDown}
          onPointerMove={handleScrubPointerMove}
          className="pointer-events-auto relative h-5 w-full cursor-ew-resize py-2"
          role="slider"
          aria-label="Scene breakdown timeline"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hudProgress * 100)}
        >
          <div className="relative h-[1px] w-full bg-white/20">
            <div
              className="absolute inset-y-0 left-0 bg-white"
              style={{ width: `${(hudProgress * 100).toFixed(2)}%` }}
            />
            {CHAPTER_TICKS.map((tick) => (
              <span
                key={tick.pos}
                className="absolute top-1/2 h-2 w-[1px] -translate-y-1/2 bg-white/40"
                style={{ left: `${tick.pos * 100}%` }}
              />
            ))}
            <span
              className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 border border-white bg-black"
              style={{ left: `${(hudProgress * 100).toFixed(2)}%` }}
            />
          </div>
        </div>
      </footer>
    </div>
  );
}
