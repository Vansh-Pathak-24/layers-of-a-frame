import { useEffect, useRef, useState } from 'react';

const TARGET_VOLUME = 0.45;

/** Looping wind bed + one master mute button for every sound on the site. */
export function SoundToggle() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const audio = new Audio('/audio/wind.mp3');
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    audioRef.current = audio;

    let started = false;
    let fade = 0;

    const fadeIn = () => {
      window.clearInterval(fade);
      fade = window.setInterval(() => {
        audio.volume = Math.min(TARGET_VOLUME, audio.volume + 0.02);
        if (audio.volume >= TARGET_VOLUME) window.clearInterval(fade);
      }, 60);
    };

    // Browsers only allow sound after a real gesture, so keep trying until one works.
    const tryStart = () => {
      if (started) return;
      audio
        .play()
        .then(() => {
          started = true;
          fadeIn();
          detach();
        })
        .catch(() => {});
    };

    const events = ['pointerdown', 'keydown', 'touchend', 'wheel'] as const;
    const detach = () => events.forEach((e) => window.removeEventListener(e, tryStart));
    events.forEach((e) => window.addEventListener(e, tryStart, { passive: true }));

    const onVisibility = () => {
      if (!started) return;
      if (document.hidden) audio.pause();
      else audio.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(fade);
      detach();
      document.removeEventListener('visibilitychange', onVisibility);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      className="pointer-events-auto fixed bottom-5 right-5 z-30 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 text-[#eceae2]/75 transition-colors hover:border-white/60 hover:text-white sm:bottom-7 sm:right-8"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />
        {muted ? (
          <>
            <line x1="16" y1="9.5" x2="21" y2="14.5" />
            <line x1="21" y1="9.5" x2="16" y2="14.5" />
          </>
        ) : (
          <>
            <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
            <path d="M18 6.8a7.5 7.5 0 0 1 0 10.4" />
          </>
        )}
      </svg>
    </button>
  );
}
