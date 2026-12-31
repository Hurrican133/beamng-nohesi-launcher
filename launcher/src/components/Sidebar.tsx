import React from 'react';
import {
  CloudDownload,
  Layers,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Terminal,
  Wrench,
} from 'lucide-react';
import { useAppStore, type NavTab } from '../store/useAppStore';

interface NavItemConfig {
  id: NavTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', label: 'Jogar', Icon: Play },
  { id: 'content', label: 'Conteúdo', Icon: Layers },
  { id: 'console', label: 'Consola', Icon: Terminal },
  { id: 'settings', label: 'Definições', Icon: SlidersHorizontal },
  { id: 'setup', label: 'Setup', Icon: Wrench },
];

export const Sidebar: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const detection = useAppStore((s) => s.detection);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const installedCarPacks = useAppStore((s) => s.installedCarPacks);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const isSyncing = useAppStore((s) => s.isBusy.syncing);
  const syncMod = useAppStore((s) => s.syncMod);
  const updateState = useAppStore((s) => s.updateState);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);

  const missingPathsCount = Object.values(detection).filter((d) => !d.found).length;
  const contentCount = installedMaps.length + installedCarPacks.length;
  const isContentInstalling =
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing' ||
    mapInstallState.status === 'browsing-hub' ||
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing' ||
    carPackInstallState.status === 'browsing-hub';
  const hasUpdateAvailable =
    updateState.status === 'available' || updateState.status === 'ready';
  const isCheckingUpdate = updateState.status === 'checking';

  const rawVersion = updateState.currentVersion?.trim();
  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : '';

  const handleVersionAction = () => {
    if (updateState.status === 'not-configured' || hasUpdateAvailable) {
      setActiveTab('setup');
      return;
    }
    void checkForUpdates(false);
  };

  return (
    <aside className="flex w-[216px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#0C0F14] px-3 py-4 select-none">
      {/* Primary Navigation */}
      <nav className="space-y-1" aria-label="Navegação principal">
        <div className="px-3 pb-2">
          <span className="text-[10px] font-semibold tracking-[0.14em] text-[#64748B] uppercase">
            Navegação
          </span>
        </div>

        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                active
                  ? 'bg-[#141821] text-[#FFFFFF]'
                  : 'bg-transparent text-[#94A3B8] hover:bg-[#141821]/60 hover:text-[#F4F6F8]'
              }`}
            >
              {active && (
                <span className="absolute top-2 bottom-2 left-0 w-[2px] rounded-r bg-[#E11D48]" />
              )}
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  active ? 'text-[#FFFFFF]' : 'text-[#64748B] group-hover:text-[#94A3B8]'
                }`}
              />
              <span className={`min-w-0 flex-1 truncate text-[13px] ${active ? 'font-semibold' : 'font-medium'}`}>
                {label}
              </span>
              {id === 'content' && isContentInstalling && (
                <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#10B981]" />
              )}
              {id === 'content' && !isContentInstalling && contentCount > 0 && (
                <span className="telemetry-num rounded bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                  {contentCount}
                </span>
              )}
              {id === 'console' && serverState.status === 'running' && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
              )}
              {id === 'setup' && missingPathsCount > 0 && (
                <span className="telemetry-num rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#F59E0B]">
                  {missingPathsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Compact Footer: Mod Status + Updates */}
      <div className="space-y-2 border-t border-white/[0.07] pt-3">
        <div className="rounded-lg border border-white/[0.08] bg-[#0F1218] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  modStatus.inSync ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                }`}
              />
              <span className="truncate text-[11px] font-medium text-[#F4F6F8]">
                {modStatus.inSync ? 'Mod Sincronizado' : 'Mod Pendente'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isSyncing}
            onClick={() => syncMod()}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#141821] px-2.5 py-1.5 text-[11px] font-medium text-[#F4F6F8] transition-colors hover:border-white/[0.22] hover:bg-[#1B202C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'A sincronizar...' : 'Sincronizar'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={isCheckingUpdate}
          onClick={handleVersionAction}
          title={
            hasUpdateAvailable
              ? `Atualização v${updateState.latestVersion} disponível`
              : updateState.status === 'not-configured'
                ? 'Configurar atualizações automáticas'
                : 'Verificar atualizações agora'
          }
          className={`group flex w-full flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left transition-colors disabled:opacity-60 ${
            hasUpdateAvailable
              ? 'border-white/[0.22] bg-[#141821] text-[#FFFFFF] hover:border-white/40'
              : 'border-white/[0.08] bg-[#0F1218] text-[#94A3B8] hover:border-white/[0.22] hover:text-[#F4F6F8]'
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium">
              {isCheckingUpdate ? (
                <RefreshCw className="h-3 w-3 shrink-0 animate-spin" />
              ) : (
                <CloudDownload className="h-3 w-3 shrink-0" />
              )}
              <span className="truncate">
                {isCheckingUpdate
                  ? 'A verificar...'
                  : hasUpdateAvailable
                    ? `Atualizar v${updateState.latestVersion}`
                    : 'Verificar Atualizações'}
              </span>
            </span>
            {hasUpdateAvailable && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E11D48]" />
            )}
          </div>
          {versionLabel && (
            <span className="telemetry-num text-[10px] text-[#64748B]">
              {versionLabel}
            </span>
          )}
        </button>
      </div>
    </aside>
  );
};
