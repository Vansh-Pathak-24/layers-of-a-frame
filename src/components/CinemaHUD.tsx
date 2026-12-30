import { useEffect, useRef } from 'react';
import { sceneRef } from '../state/sceneStore';

interface CinemaHUDProps {
  hudProgress: number;
}

export function CinemaHUD({ hudProgress }: CinemaHUDProps) {
  const flashRef = useRef<HTMLDivElement>(null);

  // Drive optical slam flash directly from mutable ref for crisp response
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

  const showLetterbox = hudProgress < 0.08 || hudProgress > 0.9;

  // Title rushes straight toward the camera and fades like passing through the viewer
  const t = Math.max(0, Math.min(1, hudProgress / 0.15));
  const titleScale = 1 + Math.pow(t, 1.7) * 4.5;
  const titleOpacity = Math.max(0, 1 - Math.pow(t, 1.35));
  const titleBlur = t * 7;

  // Closing statement fades in once all layers lock back into one frame
  const closingOpacity = Math.max(0, Math.min(1, (hudProgress - 0.92) / 0.06));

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
        className="pointer-events-none fixed inset-x-0 top-0 bg-black transition-all duration-700 ease-out"
        style={{ height: showLetterbox ? 'clamp(28px, 5.2vh, 54px)' : '0px' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 bg-black transition-all duration-700 ease-out"
        style={{ height: showLetterbox ? 'clamp(28px, 5.2vh, 54px)' : '0px' }}
      />

      {/* Bare Title — raised above the chair, zooms through the camera on scroll */}
      {titleOpacity > 0.005 && (
        <div className="pointer-events-none fixed inset-0 flex items-start justify-center px-6 pt-[11vh] text-center sm:pt-[12vh]">
          <h1
            className="font-display text-[clamp(3.2rem,10.5vw,8.6rem)] font-normal uppercase leading-[0.86] tracking-[-0.02em] text-white mix-blend-difference will-change-transform"
            style={{
              transform: `scale(${titleScale.toFixed(4)})`,
              transformOrigin: '50% 32%',
              opacity: titleOpacity,
              filter: titleBlur > 0.05 ? `blur(${titleBlur.toFixed(2)}px)` : 'none',
            }}
          >
            LAYERS
            <br />
            <span className="italic font-normal lowercase tracking-[-0.01em] text-white/90">of a</span> FRAME
          </h1>
        </div>
      )}

      {/* Closing Display Title — matches opening Instrument Serif typography */}
      {closingOpacity > 0.005 && (
        <div
          className="pointer-events-none fixed inset-0 flex items-start justify-center px-6 pt-[11vh] text-center sm:pt-[12vh]"
          style={{
            opacity: closingOpacity,
            transform: `translateY(${((1 - closingOpacity) * 14).toFixed(2)}px)`,
          }}
        >
          <h2 className="font-display text-[clamp(2.8rem,9.5vw,7.8rem)] font-normal uppercase leading-[0.86] tracking-[-0.02em] text-white mix-blend-difference">
            ALL LAYERS
            <br />
            <span className="italic font-normal lowercase tracking-[-0.01em] text-white/90">make one</span> SHOT
          </h2>
        </div>
      )}
    </div>
  );
}
