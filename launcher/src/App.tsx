import React, { useEffect } from 'react';
import { cleanupIPC, useAppStore } from './store/useAppStore';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { UpdateBanner } from './components/UpdateBanner';
import { HomeScreen } from './screens/HomeScreen';
import { ContentScreen } from './screens/ContentScreen';
import { HostConsoleScreen } from './screens/HostConsoleScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SetupScreen } from './screens/SetupScreen';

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
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090B0E] text-[#F4F6F8]">
      <TitleBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar />

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[#090B0E]">
          {isInitialized && <UpdateBanner />}

          <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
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
              <div className="mx-auto flex min-h-full w-full max-w-[1440px] flex-1 flex-col px-6 py-5 xl:px-8">
                {renderScreen()}
              </div>
            )}
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};

export default App;
