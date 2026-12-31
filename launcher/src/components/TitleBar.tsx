import React from 'react';
import {
  CloudDownload,
  Layers,
  Minus,
  PackageCheck,
  Play,
  RefreshCw,
  Server,
  SlidersHorizontal,
  Square,
  Terminal,
  Wrench,
  X,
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

const SERVER_INDICATOR: Record<
  'stopped' | 'starting' | 'running' | 'error',
  { label: string; dotClass: string; textClass: string }
> = {
  running: {
    label: 'Online',
    dotClass: 'bg-[#10B981]',
    textClass: 'text-[#F4F6F8]',
  },
  starting: {
    label: 'A iniciar',
    dotClass: 'bg-[#F59E0B] animate-pulse',
    textClass: 'text-[#94A3B8]',
  },
  error: {
    label: 'Erro',
    dotClass: 'bg-[#E11D48]',
    textClass: 'text-[#E11D48]',
  },
  stopped: {
    label: 'Offline',
    dotClass: 'bg-[#8292A8]',
    textClass: 'text-[#94A3B8]',
  },
};

export const TitleBar: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const serverState = useAppStore((s) => s.serverState);
  const modStatus = useAppStore((s) => s.modStatus);
  const isSyncing = useAppStore((s) => s.isBusy.syncing);
  const syncMod = useAppStore((s) => s.syncMod);
  const detection = useAppStore((s) => s.detection);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const installedCarPacks = useAppStore((s) => s.installedCarPacks);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const updateState = useAppStore((s) => s.updateState);
  const updateBannerDismissed = useAppStore((s) => s.updateBannerDismissed);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);
  const installUpdateAndRestart = useAppStore((s) => s.installUpdateAndRestart);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);

  const indicator = SERVER_INDICATOR[serverState.status];
  const rawVersion = updateState.currentVersion?.trim();
  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'LAUNCHER';

  const missingPathsCount = Object.values(detection).filter((d) => !d.found).length;
  const contentCount = installedMaps.length + installedCarPacks.length;
  const isContentInstalling =
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing' ||
    mapInstallState.status === 'browsing-hub' ||
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing' ||
    carPackInstallState.status === 'browsing-hub';

  const isUpdateAvailable = updateState.status === 'available';
  const isUpdateReady = updateState.status === 'ready';
  const isUpdateDownloading = updateState.status === 'downloading';
  const isUpdateError = updateState.status === 'error';
  const isCheckingUpdate = updateState.status === 'checking';
  const hasUpdateAttention = isUpdateAvailable || isUpdateReady || isUpdateError;

  const handleUpdateClick = () => {
    if (updateState.status === 'not-configured') {
      setActiveTab('setup');
      return;
    }
    if (isUpdateReady) {
      if (updateBannerDismissed) {
        useAppStore.setState({ updateBannerDismissed: false });
      } else {
        void installUpdateAndRestart();
      }
      return;
    }
    if (hasUpdateAttention) {
      if (updateBannerDismissed) {
        useAppStore.setState({ updateBannerDismissed: false });
      } else {
        const bannerEl = document.getElementById('nohesi-update-banner');
        bannerEl?.focus({ preventScroll: true });
      }
      return;
    }
    void checkForUpdates(false);
  };

  const handleMinimize = () => {
    window.nohesi?.window.minimize();
  };

  const handleMaximize = () => {
    window.nohesi?.window.maximizeToggle();
  };

  const handleClose = () => {
    window.nohesi?.window.close();
  };

  const updateTitle = isUpdateReady
    ? updateBannerDismissed
      ? `Mostrar aviso de atualização v${updateState.latestVersion} pronta`
      : `Instalar atualização v${updateState.latestVersion} e reiniciar`
    : isUpdateAvailable
      ? `Atualização v${updateState.latestVersion} disponível`
      : isUpdateDownloading
        ? `A transferir atualização (${updateState.downloadPercent}%)`
        : updateState.status === 'not-configured'
          ? 'Configurar atualizações automáticas'
          : 'Verificar atualizações agora';

  const modSyncTitle = isSyncing
    ? 'A sincronizar mod NoHesi...'
    : modStatus.inSync
      ? 'Mod sincronizado — clique para re-sincronizar'
      : 'Mod pendente — clique para sincronizar';

  const serverPillTitle = `Servidor: ${indicator.label} — Abrir Consola`;

  return (
    <header className="app-drag relative z-20 flex h-14 shrink-0 items-center gap-2 border-b border-white/[0.07] bg-[#07090D] pr-2 pl-4 select-none xl:gap-3 xl:pl-5">
      {/* Left: Crisp NOHESI motorsport wordmark + crimson slash + version pill */}
      <div className="flex shrink-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="h-[18px] w-[3px] shrink-0 -skew-x-[14deg] bg-[#E11D48]"
        />
        <span className="text-[14px] font-extrabold tracking-[0.22em] text-[#F4F6F8] uppercase">
          NOHESI
        </span>
        <span className="telemetry-num rounded border border-white/[0.08] bg-[#0D1117] px-1.5 py-0.5 text-[10px] font-medium tracking-wider text-[#94A3B8]">
          {versionLabel}
        </span>

        {isPreviewMode && (
          <span className="rounded border border-white/[0.08] bg-[#131923] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#8292A8] uppercase">
            Preview
          </span>
        )}
      </div>

      {/* Left drag spacer so nav centers cleanly on wide screens and remains draggable at 1024px */}
      <div className="app-drag h-full min-w-[12px] flex-1" aria-hidden="true" />

      {/* Center: Full-height Horizontal Navigation Tabs */}
      <nav
        aria-label="Navegação principal"
        className="app-no-drag flex h-full shrink-0 items-stretch gap-0.5 xl:gap-1"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex h-full items-center gap-1.5 px-2.5 text-[13px] transition-colors xl:gap-2 xl:px-3.5 ${
                active
                  ? 'font-semibold text-[#FFFFFF]'
                  : 'font-medium text-[#94A3B8] hover:text-[#F4F6F8]'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                  active
                    ? 'text-[#FFFFFF]'
                    : 'text-[#8292A8] group-hover:text-[#CBD5E1]'
                }`}
              />
              <span className="whitespace-nowrap">{label}</span>

              {id === 'content' && isContentInstalling && (
                <span
                  title="Instalação em curso"
                  className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#10B981]"
                />
              )}
              {id === 'content' && !isContentInstalling && contentCount > 0 && (
                <span className="telemetry-num rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#CBD5E1]">
                  {contentCount}
                </span>
              )}
              {id === 'console' && serverState.status === 'running' && (
                <span
                  title="Servidor online"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
                />
              )}
              {id === 'setup' && missingPathsCount > 0 && (
                <span
                  title={`${missingPathsCount} caminho(s) em falta`}
                  className="telemetry-num rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#F59E0B]"
                >
                  {missingPathsCount}
                </span>
              )}

              {active && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 bottom-0 left-2 h-[2px] bg-[#E11D48]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Dedicated right drag spacer so window dragging & controls never clip at 1024px */}
      <div className="app-drag h-full min-w-[16px] flex-1" aria-hidden="true" />

      {/* Right: Compact Mod Sync, Update, Server Status pills + Window Controls */}
      <div className="app-no-drag flex shrink-0 items-center gap-1.5 xl:gap-2">
        {/* 1-click Mod Sync pill */}
        <button
          type="button"
          disabled={isSyncing}
          onClick={() => void syncMod()}
          title={modSyncTitle}
          aria-label={modSyncTitle}
          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 xl:px-2.5 ${
            modStatus.inSync
              ? 'border-white/[0.08] bg-[#0D1117] text-[#CBD5E1] hover:border-white/[0.2] hover:bg-[#131923] hover:text-[#F4F6F8]'
              : 'border-[#F59E0B]/30 bg-[#0D1117] text-[#F59E0B] hover:border-[#F59E0B]/55 hover:bg-[#131923]'
          }`}
        >
          {isSyncing ? (
            <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-[#94A3B8]" />
          ) : (
            <>
              <PackageCheck className="h-3.5 w-3.5 shrink-0 xl:hidden" />
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  modStatus.inSync ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                }`}
              />
            </>
          )}
          <span className="hidden whitespace-nowrap xl:inline">
            {isSyncing
              ? 'A sincronizar...'
              : modStatus.inSync
                ? 'Mod OK'
                : 'Sincronizar'}
          </span>
        </button>

        {/* Compact Update pill */}
        <button
          type="button"
          disabled={isCheckingUpdate || isUpdateDownloading}
          onClick={handleUpdateClick}
          title={updateTitle}
          aria-label={updateTitle}
          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            isUpdateReady
              ? 'border-[#10B981]/35 bg-[#0D1117] text-[#10B981] hover:border-[#10B981]/60 hover:bg-[#131923]'
              : isUpdateAvailable || isUpdateError
                ? 'border-[#E11D48]/40 bg-[#0D1117] text-[#F4F6F8] hover:border-[#E11D48]/70 hover:bg-[#131923]'
                : 'border-white/[0.08] bg-[#0D1117] text-[#94A3B8] hover:border-white/[0.2] hover:bg-[#131923] hover:text-[#F4F6F8]'
          }`}
        >
          {isCheckingUpdate || isUpdateDownloading ? (
            <RefreshCw className="h-3 w-3 shrink-0 animate-spin" />
          ) : (
            <CloudDownload className="h-3.5 w-3.5 shrink-0" />
          )}

          {isUpdateDownloading && (
            <span className="telemetry-num text-[10px]">
              {updateState.downloadPercent}%
            </span>
          )}
          {isUpdateReady && (
            <>
              <span className="hidden whitespace-nowrap xl:inline">Instalar</span>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
            </>
          )}
          {isUpdateAvailable && (
            <>
              <span className="telemetry-num hidden whitespace-nowrap xl:inline">
                {updateState.latestVersion ? `v${updateState.latestVersion}` : 'Update'}
              </span>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E11D48]" />
            </>
          )}
          {isUpdateError && (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E11D48]" />
          )}
        </button>

        {/* Compact Server Status pill */}
        <button
          type="button"
          onClick={() => setActiveTab('console')}
          title={serverPillTitle}
          aria-label={serverPillTitle}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0D1117] px-2 text-[11px] font-medium transition-colors hover:border-white/[0.2] hover:bg-[#131923] xl:px-2.5"
        >
          <Server className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] xl:hidden" />
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${indicator.dotClass}`} />
          <span className={`hidden whitespace-nowrap xl:inline ${indicator.textClass}`}>
            {indicator.label}
          </span>
        </button>

        <div className="mx-0.5 h-4 w-px bg-white/[0.08]" />

        {/* Frameless Windows Window Controls */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={handleMinimize}
            aria-label="Minimizar"
            className="flex h-8 w-9 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#131923] hover:text-[#F4F6F8]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleMaximize}
            aria-label="Maximizar ou Restaurar"
            className="flex h-8 w-9 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#131923] hover:text-[#F4F6F8]"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar"
            className="flex h-8 w-9 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#E11D48] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
