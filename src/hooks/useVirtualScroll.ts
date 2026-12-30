import { useEffect } from 'react';
import {
  getUIState,
  sceneRef,
  setActivePanel,
  setSoloLayer,
  setTargetProgress,
  type LayerId,
} from '../state/sceneStore';

const WHEEL_SENSITIVITY = 0.00055;
const TOUCH_SENSITIVITY = 0.0019;
const KEY_STEP = 0.065;

export function useVirtualScroll() {
  useEffect(() => {
    let lastTouchY: number | null = null;

    const onWheel = (e: WheelEvent) => {
      if (getUIState().activePanel !== 'none') return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      setTargetProgress(sceneRef.targetProgress + delta * WHEEL_SENSITIVITY);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (getUIState().activePanel !== 'none') return;
      if (e.touches.length === 1) {
        lastTouchY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (getUIState().activePanel !== 'none') return;
      if (e.touches.length !== 1 || lastTouchY === null) return;
      e.preventDefault();
      const currentY = e.touches[0].clientY;
      const dy = lastTouchY - currentY;
      lastTouchY = currentY;
      setTargetProgress(sceneRef.targetProgress + dy * TOUCH_SENSITIVITY);
    };

    const onTouchEnd = () => {
      lastTouchY = null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      sceneRef.pointer.x = nx;
      sceneRef.pointer.y = ny;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        if (getUIState().activePanel !== 'none') {
          setActivePanel('none');
        } else if (getUIState().soloLayer !== null) {
          setSoloLayer(null);
        }
        return;
      }

      if (getUIState().activePanel !== 'none') return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setTargetProgress(sceneRef.targetProgress + KEY_STEP);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setTargetProgress(sceneRef.targetProgress - KEY_STEP);
      } else if (e.key === '0') {
        setSoloLayer(null);
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        setSoloLayer(Number(e.key) as LayerId);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
