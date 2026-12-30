import { useSyncExternalStore } from 'react';
import { CinemaHUD } from './components/CinemaHUD';
import { useVirtualScroll } from './hooks/useVirtualScroll';
import { StageCanvas } from './scene/StageCanvas';
import { getUIState, subscribeUIState } from './state/sceneStore';

export function App() {
  useVirtualScroll();
  const ui = useSyncExternalStore(subscribeUIState, getUIState, getUIState);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-black text-white">
      <StageCanvas soloLayer={ui.soloLayer} hudProgress={ui.hudProgress} />
      <CinemaHUD hudProgress={ui.hudProgress} />
    </main>
  );
}

export default App;
