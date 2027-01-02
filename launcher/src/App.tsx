import React, { Suspense, lazy, useEffect } from 'react';
import { cleanupIPC, useAppStore } from './store/useAppStore';
import { TitleBar } from './components/TitleBar';
import { StatusFooter } from './components/StatusFooter';
import { FirstRunSetupModal } from './components/FirstRunSetupModal';
import { UpdatePopover } from './components/UpdatePopover';
import { ToastContainer } from './components/ToastContainer';
import { NoHesiTopSweep } from './components/ui';
import { HomeScreen } from './screens/HomeScreen';

const ContentScreen = lazy(() =>
  import('./screens/ContentScreen').then((m) => ({ default: m.ContentScreen }))
);
const HostConsoleScreen = lazy(() =>
  import('./screens/HostConsoleScreen').then((m) => ({ default: m.HostConsoleScreen }))
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);

export const App: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const isInitialized = useAppStore((s) => s.isInitialized);
  const init = useAppStore((s) => s.init);

  useEffect(() => {
    void init();
    return () => {
      cleanupIPC();
    };
  }, [init]);

  const renderScreen = () => {
    switch (activeTab) {
      case 'home':
        return <HomeScreen />;
      case 'content':
        return <ContentScreen />;
      case 'console':
        return <HostConsoleScreen />;
      case 'settings':
      case 'setup':
        return <SettingsScreen />;
      default:
        return <HomeScreen />;
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090B0E] text-[#F4F6F8]">
      <TitleBar />
      <NoHesiTopSweep triggerKey={activeTab} />

      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#090B0E]">
        {!isInitialized ? (
          <div className="flex h-full flex-1 items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/80 border-t-transparent" />
              <span className="telemetry-num text-xs tracking-wider text-[#94A3B8] uppercase">
                A carregar NoHesi Launcher...
              </span>
            </div>
          </div>
        ) : (
          <div className="flex h-full w-full min-h-0 flex-1 flex-col">
            <Suspense
              fallback={
                <div className="flex h-full flex-1 items-center justify-center">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/70 border-t-transparent" />
                </div>
              }
            >
              {renderScreen()}
            </Suspense>
          </div>
        )}
      </main>

      <StatusFooter />
      <FirstRunSetupModal />
      <UpdatePopover />
      <ToastContainer />
    </div>
  );
};

export default App;
