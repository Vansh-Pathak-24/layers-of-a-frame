import { useEffect } from 'react';
import { sceneRef, setTargetProgress } from '../state/sceneStore';

const WHEEL_SENSITIVITY = 0.00018;
const TOUCH_SENSITIVITY = 0.00075;
const KEY_STEP = 0.045;
const DETENTS = [0.0, 0.26, 0.46, 0.65, 0.82, 1.0];
const DETENT_RADIUS = 0.065;
const DETENT_DELAY_MS = 220;

export function useVirtualScroll() {
  useEffect(() => {
    let lastTouchY: number | null = null;
    let snapTimer: number | null = null;

    const scheduleDetentSnap = () => {
      if (snapTimer !== null) {
        window.clearTimeout(snapTimer);
      }
      snapTimer = window.setTimeout(() => {
        const cur = sceneRef.targetProgress;
        let closest = DETENTS[0];
        let minDist = Math.abs(cur - closest);
        for (const d of DETENTS) {
          const dist = Math.abs(cur - d);
          if (dist < minDist) {
            minDist = dist;
            closest = d;
          }
        }
        if (minDist > 0.001 && minDist <= DETENT_RADIUS) {
          setTargetProgress(closest);
        }
      }, DETENT_DELAY_MS);
    };

    const onWheel = (e: WheelEvent) => {
      if (sceneRef.isModalOpen) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      setTargetProgress(sceneRef.targetProgress + delta * WHEEL_SENSITIVITY);
      scheduleDetentSnap();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (sceneRef.isModalOpen) return;
      if (e.touches.length === 1) {
        lastTouchY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (sceneRef.isModalOpen) return;
      if (e.touches.length !== 1 || lastTouchY === null) return;
      e.preventDefault();
      const currentY = e.touches[0].clientY;
      const dy = lastTouchY - currentY;
      lastTouchY = currentY;
      setTargetProgress(sceneRef.targetProgress + dy * TOUCH_SENSITIVITY);
      scheduleDetentSnap();
    };

    const onTouchEnd = () => {
      if (sceneRef.isModalOpen) return;
      lastTouchY = null;
      scheduleDetentSnap();
    };

    const onPointerMove = (e: PointerEvent) => {
      sceneRef.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      sceneRef.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (sceneRef.isModalOpen) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setTargetProgress(sceneRef.targetProgress + KEY_STEP);
        scheduleDetentSnap();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setTargetProgress(sceneRef.targetProgress - KEY_STEP);
        scheduleDetentSnap();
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
