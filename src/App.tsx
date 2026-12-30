import { useSyncExternalStore } from 'react';
import { CinemaHUD } from './components/CinemaHUD';
import { OverlayPanels } from './components/OverlayPanels';
import { useVirtualScroll } from './hooks/useVirtualScroll';
import { StageCanvas } from './scene/StageCanvas';
import { getUIState, subscribeUIState } from './state/sceneStore';

export function App() {
  useVirtualScroll();
  const ui = useSyncExternalStore(subscribeUIState, getUIState, getUIState);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-black text-white">
      <StageCanvas soloLayer={ui.soloLayer} hudProgress={ui.hudProgress} />
      <CinemaHUD
        activeAct={ui.activeAct}
        soloLayer={ui.soloLayer}
        activePanel={ui.activePanel}
        hudProgress={ui.hudProgress}
      />
      <OverlayPanels activePanel={ui.activePanel} />
    </main>
  );
}

export default App;
