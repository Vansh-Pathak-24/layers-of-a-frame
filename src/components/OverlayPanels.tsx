import { useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import { setActivePanel, type PanelType } from '../state/sceneStore';

interface OverlayPanelsProps {
  activePanel: PanelType;
}

interface BreakdownShot {
  id: string;
  title: string;
  role: string;
  meta: string;
  note: string;
  accent: string;
}

const SHOTS: BreakdownShot[] = [
  {
    id: '01',
    title: 'STILL AFTER IMPACT',
    role: 'LOOKDEV · VOLUMETRICS · COMP',
    meta: '42 PASSES · BLENDER / THREE.JS · 4K EXR',
    note: 'Monobloc study under single overhead sodium shaft. Fallout particulates driven procedurally in real time.',
    accent: '#e5e0d4',
  },
  {
    id: '02',
    title: 'CONCRETE ECHO',
    role: 'LIGHTING · ATMOSPHERE · GRADE',
    meta: '31 PASSES · HOUDINI / NUKE · ACEScg',
    note: 'Deep shadow masonry plate split into depth mattes so ambient haze reacts cleanly to camera parallax.',
    accent: '#9fb1c7',
  },
  {
    id: '03',
    title: 'DEAD FREQUENCY',
    role: 'FX SIM · COMPOSITING · GRAIN',
    meta: '56 PASSES · CUSTOM GLSL · 2.39:1',
    note: 'Analog flicker and subtle halation layered over low-poly geometry to preserve an eerie, raw filmic texture.',
    accent: '#d6c8b6',
  },
];

function ShotWipeCard({ shot }: { shot: BreakdownShot }) {
  const [wipe, setWipe] = useState(52);

  return (
    <article className="border-t border-white/15 pt-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-xs text-white/40">{shot.id}</span>
          <h3 className="font-display text-lg font-bold tracking-[0.04em] sm:text-2xl">{shot.title}</h3>
        </div>
        <span className="font-mono text-[10px] tracking-[0.16em] text-white/45">{shot.meta}</span>
      </div>

      {/* Interactive Before (Wireframe/Raw Plate) <-> After (Final Comp) wipe */}
      <div className="relative aspect-[21/9] w-full overflow-hidden border border-white/15 bg-[#050506]">
        {/* Final Comp base layer */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at 50% 18%, ${shot.accent}2e 0%, rgba(12,12,14,0.85) 52%, #020202 92%)`,
            }}
          />
          <svg viewBox="0 0 840 360" className="relative h-full w-full opacity-90" preserveAspectRatio="xMidYMid slice">
            {/* Soft cone beam */}
            <polygon points="390,0 450,0 640,360 200,360" fill={shot.accent} fillOpacity="0.14" />
            {/* Minimal brick horizon */}
            <line x1="0" y1="278" x2="840" y2="278" stroke={shot.accent} strokeOpacity="0.22" strokeWidth="1" />
            {/* Stylized chair silhouette */}
            <g transform="translate(382,168)" fill="#d8d5cc">
              <rect x="8" y="0" width="60" height="58" rx="3" opacity="0.92" />
              <rect x="4" y="60" width="68" height="10" rx="2" opacity="0.95" />
              <line x1="12" y1="70" x2="8" y2="112" stroke="#b8b4aa" strokeWidth="5" />
              <line x1="64" y1="70" x2="68" y2="112" stroke="#b8b4aa" strokeWidth="5" />
              <line x1="20" y1="70" x2="18" y2="108" stroke="#85817a" strokeWidth="4" />
              <line x1="56" y1="70" x2="58" y2="108" stroke="#85817a" strokeWidth="4" />
            </g>
            {/* Atmospheric ash specks */}
            <circle cx="310" cy="112" r="2.2" fill={shot.accent} fillOpacity="0.7" />
            <circle cx="520" cy="96" r="1.8" fill={shot.accent} fillOpacity="0.6" />
            <circle cx="465" cy="165" r="2.6" fill={shot.accent} fillOpacity="0.55" />
            <circle cx="352" cy="215" r="1.6" fill={shot.accent} fillOpacity="0.5" />
            <circle cx="496" cy="238" r="2.0" fill={shot.accent} fillOpacity="0.65" />
          </svg>
          <span className="absolute right-3 top-3 font-mono text-[9px] tracking-[0.2em] text-white/75">
            FINAL COMP
          </span>
        </div>

        {/* Raw Plate / Wireframe clipped layer */}
        <div
          className="absolute inset-0 overflow-hidden bg-[#0a0a0c]"
          style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }}
        >
          <svg viewBox="0 0 840 360" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
            <defs>
              <pattern id={`grid-${shot.id}`} width="28" height="28" patternUnits="userSpaceOnUse">
                <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="840" height="360" fill={`url(#grid-${shot.id})`} />
            {/* Wireframe light cone */}
            <polygon points="390,0 450,0 640,360 200,360" fill="none" stroke="rgba(255,255,255,0.28)" strokeDasharray="5 5" />
            {/* Tracking crosses */}
            <text x="150" y="95" fill="rgba(255,255,255,0.45)" fontSize="11" fontFamily="monospace">+ TRK_01</text>
            <text x="640" y="135" fill="rgba(255,255,255,0.45)" fontSize="11" fontFamily="monospace">+ TRK_02</text>
            <text x="190" y="255" fill="rgba(255,255,255,0.45)" fontSize="11" fontFamily="monospace">+ GND_03</text>
            {/* Wireframe chair */}
            <g transform="translate(382,168)" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.2">
              <rect x="8" y="0" width="60" height="58" rx="3" />
              <line x1="23" y1="0" x2="23" y2="58" />
              <line x1="38" y1="0" x2="38" y2="58" />
              <line x1="53" y1="0" x2="53" y2="58" />
              <rect x="4" y="60" width="68" height="10" rx="2" />
              <line x1="12" y1="70" x2="8" y2="112" />
              <line x1="64" y1="70" x2="68" y2="112" />
              <line x1="20" y1="70" x2="18" y2="108" />
              <line x1="56" y1="70" x2="58" y2="108" />
            </g>
          </svg>
          <span className="absolute left-3 top-3 font-mono text-[9px] tracking-[0.2em] text-white/75">
            RAW PLATE / WIRE
          </span>
        </div>

        {/* Vertical divider line */}
        <div
          className="pointer-events-none absolute inset-y-0 w-[1px] bg-white"
          style={{ left: `${wipe}%` }}
        >
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-white bg-black px-1.5 py-0.5 font-mono text-[8px] tracking-widest">
            ||
          </span>
        </div>

        {/* Accessible range control overlay */}
        <input
          type="range"
          min={4}
          max={96}
          value={wipe}
          onChange={(e) => setWipe(Number(e.target.value))}
          aria-label={`Compare raw plate and final comp for ${shot.title}`}
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>

      <div className="mt-3 flex flex-col justify-between gap-2 text-xs text-white/60 sm:flex-row">
        <p className="max-w-xl leading-relaxed">{shot.note}</p>
        <span className="font-mono text-[10px] tracking-[0.16em] text-white/40">{shot.role}</span>
      </div>
    </article>
  );
}

export function OverlayPanels({ activePanel }: OverlayPanelsProps) {
  const [submitted, setSubmitted] = useState(false);

  if (activePanel === 'none') return null;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-black/92 backdrop-blur-md"
      style={{ touchAction: 'pan-y' }}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="mx-auto min-h-full max-w-5xl px-5 py-8 sm:px-10 sm:py-12">
        {/* Panel Header */}
        <div className="mb-10 flex items-center justify-between border-b border-white/15 pb-5">
          <div className="font-mono text-[10px] tracking-[0.26em] text-white/55">
            {activePanel === 'work' && 'SELECTED BREAKDOWNS — 01 / 03'}
            {activePanel === 'about' && 'MANIFESTO — INVISIBLE CRAFT'}
            {activePanel === 'book' && 'CALL SHEET — STATUS: BOOKING Q1'}
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setActivePanel('none');
            }}
            className="flex items-center gap-2 border border-white/25 px-3 py-1.5 font-mono text-[10px] tracking-[0.18em] text-white/80 transition-colors hover:border-white hover:text-white cursor-pointer"
          >
            CLOSE <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* WORK Panel */}
        {activePanel === 'work' && (
          <div className="space-y-12 pb-16">
            <div>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-6xl">
                WORK
              </h2>
              <p className="mt-2 font-mono text-[11px] tracking-[0.16em] text-white/50">
                DRAG ACROSS ANY FRAME TO WIPE BETWEEN RAW WIRE &amp; FINAL COMP.
              </p>
            </div>
            <div className="space-y-12">
              {SHOTS.map((shot) => (
                <ShotWipeCard key={shot.id} shot={shot} />
              ))}
            </div>
          </div>
        )}

        {/* ABOUT Panel */}
        {activePanel === 'about' && (
          <div className="max-w-3xl space-y-10 pb-16">
            <h2 className="font-display text-3xl font-extrabold leading-[0.98] tracking-[-0.03em] sm:text-6xl">
              GREAT VFX IS SUPPOSED TO DISAPPEAR.
            </h2>
            <p className="text-base font-light leading-relaxed text-white/70 sm:text-lg">
              Layers of a Frame is an experimental single-frame VFX study exploring the quiet labour
              behind a finished image. Every still you think looks effortless is actually plates,
              geometry, drifting simulation, volumetric light, and foreground matte locked together
              in a single split second.
            </p>
            <div className="grid gap-6 border-t border-white/15 pt-8 sm:grid-cols-3">
              <div>
                <div className="font-mono text-[10px] tracking-[0.2em] text-white/40">01 / CONCEPT</div>
                <p className="mt-2 text-xs leading-relaxed text-white/65">
                  Placeholder procedural stage now; built to accept a custom Blender GLB under 3MB without changing the motion rig.
                </p>
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.2em] text-white/40">02 / PIPELINE</div>
                <p className="mt-2 text-xs leading-relaxed text-white/65">
                  React, TypeScript, Three.js, React Three Fiber, custom GLSL volumetric shader, and damped spring Z-space choreography.
                </p>
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.2em] text-white/40">03 / INTENT</div>
                <p className="mt-2 text-xs leading-relaxed text-white/65">
                  Zero vertical scrolling. Pure black canvas. High contrast editorial typography built for desktop, mobile, and reel captures.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* BOOK Panel */}
        {activePanel === 'book' && (
          <div className="max-w-2xl space-y-8 pb-16">
            <div>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-6xl">
                SHOT BRIEF
              </h2>
              <p className="mt-3 font-mono text-[11px] tracking-[0.16em] text-white/50">
                AVAILABLE FOR EXPERIMENTAL WEB, MUSIC VISUALS &amp; CREATIVE DIRECTION.
              </p>
            </div>

            {submitted ? (
              <div className="border border-white/30 bg-white/5 p-8">
                <div className="mb-3 flex items-center gap-2 font-mono text-xs tracking-[0.2em] text-white">
                  <Check className="h-4 w-4" /> BRIEF LOGGED
                </div>
                <p className="text-sm leading-relaxed text-white/65">
                  This is a prototype booking sheet. Hook this form to Resend, Formspree, or an API route when deploying live.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-6 border border-white/30 px-4 py-2 font-mono text-[10px] tracking-[0.2em] text-white transition-colors hover:border-white cursor-pointer"
                >
                  SEND ANOTHER
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid gap-6 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block font-mono text-[10px] tracking-[0.2em] text-white/45">
                      NAME / ARTIST
                    </span>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Kairo Vance"
                      className="w-full border-b border-white/25 bg-transparent py-2.5 text-sm text-white outline-none transition-colors placeholder:text-white/25 focus:border-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block font-mono text-[10px] tracking-[0.2em] text-white/45">
                      EMAIL
                    </span>
                    <input
                      required
                      type="email"
                      placeholder="you@domain.com"
                      className="w-full border-b border-white/25 bg-transparent py-2.5 text-sm text-white outline-none transition-colors placeholder:text-white/25 focus:border-white"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-2 block font-mono text-[10px] tracking-[0.2em] text-white/45">
                    SHOT / PROJECT BRIEF
                  </span>
                  <textarea
                    required
                    rows={4}
                    placeholder="Describe the frame, mood, references, and target timeline..."
                    className="w-full resize-none border-b border-white/25 bg-transparent py-2.5 text-sm text-white outline-none transition-colors placeholder:text-white/25 focus:border-white"
                  />
                </label>

                <button
                  type="submit"
                  className="border border-white bg-white px-7 py-3 font-mono text-[11px] font-medium tracking-[0.22em] text-black transition-opacity hover:opacity-85 cursor-pointer"
                >
                  SUBMIT CALL SHEET
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
