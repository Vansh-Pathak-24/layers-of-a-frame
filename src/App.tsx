import { useSyncExternalStore } from 'react';
import { CinemaHUD } from './components/CinemaHUD';
import { useVirtualScroll } from './hooks/useVirtualScroll';
import { StageCanvas } from './scene/StageCanvas';
import { getActiveStage, subscribeActiveStage } from './state/sceneStore';

export function App() {
  useVirtualScroll();
  const activeStage = useSyncExternalStore(subscribeActiveStage, getActiveStage, getActiveStage);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-black text-white">
      <StageCanvas />
      <CinemaHUD activeStage={activeStage} />
    </main>
  );
}

export default App;
