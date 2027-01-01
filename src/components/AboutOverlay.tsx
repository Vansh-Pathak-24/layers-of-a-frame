import { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface AboutOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function AboutOverlay({ open, onClose }: AboutOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="About Layers of a Frame"
      className="pointer-events-auto fixed inset-0 z-50 overflow-y-auto bg-[#040506]/96 text-[#eceae2]"
    >
      <div className="mx-auto flex min-h-[100dvh] max-w-3xl flex-col justify-between px-6 py-7 sm:px-10 sm:py-10">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <span className="font-display text-[21px] italic tracking-[0.06em] text-[#eceae2]/85 [text-shadow:0_0_24px_rgba(204,232,242,0.16)] sm:text-[24px]">
            ha1kan
          </span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer font-display text-[19px] italic tracking-[0.06em] text-[#eceae2]/75 transition-colors hover:text-white [text-shadow:0_0_24px_rgba(204,232,242,0.16)] sm:text-[21px]"
          >
            close
          </button>
        </div>

        {/* Main copy */}
        <div className="my-16 space-y-10">
          <h2 className="font-display text-[clamp(2.8rem,8vw,5.4rem)] font-normal uppercase leading-[0.88] tracking-[-0.02em] text-[#eceae2] [text-shadow:0_0_28px_rgba(204,232,242,0.15),0_2px_20px_rgba(0,0,0,0.95)]">
            LAYERS
            <br />
            <span className="italic font-normal lowercase tracking-[-0.01em] text-[#eceae2]/88">
              of a
            </span>{' '}
            FRAME
          </h2>

          <div className="space-y-6 font-sans text-[14px] leading-[1.8] tracking-[0.01em] text-[#eceae2]/75 sm:text-[15px]">
            <p>
              i made this to see how far a browser can go with 3d. it's one film shot pulled apart into
              its layers - the hero, the background, the lighting and the particles - because that's the
              work nobody sees once a shot looks finished.
            </p>
            <p>
              it all runs live with three.js and react three fiber. scrolling moves the camera, the chair
              keeps rocking by itself and the ash moves away when you move your mouse. it's an experiment,
              not a finished thing, and i keep changing it.
            </p>
          </div>
        </div>

        {/* Credit */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <p className="font-display text-[22px] italic tracking-[0.04em] text-[#eceae2]/90 [text-shadow:0_0_20px_rgba(204,232,242,0.14)]">
            created by ha1kan
          </p>

          <div className="flex flex-wrap items-center gap-6 font-display text-[17px] italic tracking-[0.05em] text-[#eceae2]/75">
            <a
              href="https://ha1a.dev"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-white"
            >
              portfolio ↗
            </a>
            <a
              href="https://github.com/Vansh-Pathak-24"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-white"
            >
              github ↗
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
