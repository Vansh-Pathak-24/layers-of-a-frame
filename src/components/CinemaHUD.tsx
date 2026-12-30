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

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Optical vignette + subtle grain */}
      <div className="cinema-vignette pointer-events-none fixed inset-0" />
      <div className="film-grain pointer-events-none fixed inset-0" />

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

      {/* Bare Title — zooms through the camera on scroll */}
      {titleOpacity > 0.005 && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center px-6 text-center">
          <h1
            className="font-display text-[clamp(2.4rem,9.2vw,7.4rem)] font-extrabold leading-[0.88] tracking-[-0.03em] text-white mix-blend-difference will-change-transform"
            style={{
              transform: `scale(${titleScale.toFixed(4)})`,
              transformOrigin: 'center center',
              opacity: titleOpacity,
              filter: titleBlur > 0.05 ? `blur(${titleBlur.toFixed(2)}px)` : 'none',
            }}
          >
            LAYERS OF
            <br />A FRAME
          </h1>
        </div>
      )}
    </div>
  );
}
