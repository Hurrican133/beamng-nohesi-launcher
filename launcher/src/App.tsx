import React, { useEffect } from 'react';
import { useAppStore } from './store/useAppStore';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { UpdateBanner } from './components/UpdateBanner';
import { HomeScreen } from './screens/HomeScreen';
import { HostConsoleScreen } from './screens/HostConsoleScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SetupScreen } from './screens/SetupScreen';

export const App: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const isInitialized = useAppStore((s) => s.isInitialized);
  const init = useAppStore((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  const renderScreen = () => {
    switch (activeTab) {
      case 'home':
        return <HomeScreen />;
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
    <div className="carbon-backdrop flex h-screen w-screen flex-col overflow-hidden text-slate-100">
      <TitleBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar />

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {isInitialized && <UpdateBanner />}

          <div className="relative min-h-0 flex-1 overflow-hidden">
            {!isInitialized ? (
              <div className="flex h-full items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#00E5FF] border-t-transparent" />
                  <span className="telemetry-num text-xs tracking-wider text-slate-400 uppercase">
                    A carregar telemetria NoHesi...
                  </span>
                </div>
              </div>
            ) : (
              renderScreen()
            )}
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};

export default App;
