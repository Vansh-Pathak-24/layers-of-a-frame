import { useEffect } from 'react';
import { sceneRef, setTargetProgress } from '../state/sceneStore';

const WHEEL_SENSITIVITY = 0.00022;
const TOUCH_SENSITIVITY = 0.0009;
const KEY_STEP = 0.05;
// title · hero · background · lighting · particles · blackout · final frame
export const DETENTS = [0.0, 0.2, 0.36, 0.52, 0.68, 0.86, 1.0];
const SNAP_DELAY_MS = 180;
const MIN_INTENT = 0.0015;
const LAND_TOLERANCE = 0.05;

export function useVirtualScroll() {
  useEffect(() => {
    let lastTouchY: number | null = null;
    let snapTimer: number | null = null;
    let gestureStart: number | null = null;

    const beginGesture = () => {
      if (gestureStart === null) gestureStart = sceneRef.targetProgress;
    };

    // Snap in the direction the user actually scrolled, so even a small deliberate
    // scroll moves to the next stop instead of falling back to the one it left.
    const settle = () => {
      const cur = sceneRef.targetProgress;
      const start = gestureStart ?? cur;
      gestureStart = null;
      const moved = cur - start;
      if (Math.abs(moved) < MIN_INTENT) return;

      let target = cur;
      if (moved > 0) {
        const next = DETENTS.find((d) => d > start + 0.001 && d >= cur - LAND_TOLERANCE);
        target = next ?? DETENTS[DETENTS.length - 1];
      } else {
        const prev = [...DETENTS].reverse().find((d) => d < start - 0.001 && d <= cur + LAND_TOLERANCE);
        target = prev ?? DETENTS[0];
      }
      setTargetProgress(target);
    };

    const scheduleSettle = () => {
      if (snapTimer !== null) window.clearTimeout(snapTimer);
      snapTimer = window.setTimeout(settle, SNAP_DELAY_MS);
    };

    const nudge = (delta: number) => {
      beginGesture();
      setTargetProgress(sceneRef.targetProgress + delta);
      scheduleSettle();
    };

    const onWheel = (e: WheelEvent) => {
      if (sceneRef.isModalOpen) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      nudge(delta * WHEEL_SENSITIVITY);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (sceneRef.isModalOpen) return;
      if (e.touches.length === 1) lastTouchY = e.touches[0].clientY;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (sceneRef.isModalOpen) return;
      if (e.touches.length !== 1 || lastTouchY === null) return;
      e.preventDefault();
      const currentY = e.touches[0].clientY;
      const dy = lastTouchY - currentY;
      lastTouchY = currentY;
      nudge(dy * TOUCH_SENSITIVITY);
    };

    const onTouchEnd = () => {
      if (sceneRef.isModalOpen) return;
      lastTouchY = null;
      scheduleSettle();
    };

    const onPointerMove = (e: PointerEvent) => {
      sceneRef.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      sceneRef.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (sceneRef.isModalOpen) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        nudge(KEY_STEP);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        nudge(-KEY_STEP);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      if (snapTimer !== null) window.clearTimeout(snapTimer);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
