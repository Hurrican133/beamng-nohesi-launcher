import React, { Suspense, lazy, useEffect } from 'react';
import { cleanupIPC, useAppStore } from './store/useAppStore';
import { TitleBar } from './components/TitleBar';
import { ToastContainer } from './components/ToastContainer';
import { UpdateBanner } from './components/UpdateBanner';
import { HomeScreen } from './screens/HomeScreen';

const ContentScreen = lazy(() =>
  import('./screens/ContentScreen').then((m) => ({ default: m.ContentScreen })),
);
const HostConsoleScreen = lazy(() =>
  import('./screens/HostConsoleScreen').then((m) => ({ default: m.HostConsoleScreen })),
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
);
const SetupScreen = lazy(() =>
  import('./screens/SetupScreen').then((m) => ({ default: m.SetupScreen })),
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
        return <SettingsScreen />;
      case 'setup':
        return <SetupScreen />;
      default:
        return <HomeScreen />;
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#07090D] text-[#F4F6F8]">
      <TitleBar />

      {isInitialized && <UpdateBanner />}

      <main className="relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#07090D]">
        {!isInitialized ? (
          <div className="flex h-full flex-1 items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/80 border-t-transparent" />
              <span className="telemetry-num text-xs tracking-wider text-[#94A3B8] uppercase">
                A carregar NoHesi Launcher...
              </span>
            </div>
          </div>
        ) : activeTab === 'home' ? (
          <div className="flex min-h-full w-full flex-1 flex-col">
            <HomeScreen />
          </div>
        ) : (
          <div className="mx-auto flex min-h-full w-full max-w-[1280px] flex-1 flex-col px-7 py-6">
            <Suspense
              fallback={
                <div className="flex flex-1 items-center justify-center">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/70 border-t-transparent" />
                </div>
              }
            >
              {renderScreen()}
            </Suspense>
          </div>
        )}
      </main>

      <ToastContainer />
    </div>
  );
};

export default App;
