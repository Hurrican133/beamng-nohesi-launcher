import React from 'react';
import {
  CheckCircle2,
  CloudDownload,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Terminal,
  Wrench,
  AlertCircle,
} from 'lucide-react';
import { useAppStore, type NavTab } from '../store/useAppStore';

interface NavItemConfig {
  id: NavTab;
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', label: 'Jogar', hint: 'Host · Amigos · Solo', Icon: Play },
  { id: 'console', label: 'Consola Servidor', hint: 'Logs & Leaderboard', Icon: Terminal },
  { id: 'settings', label: 'Definições NoHesi', hint: 'Mapa · Tráfego · Regras', Icon: SlidersHorizontal },
  { id: 'setup', label: 'Setup & Mod', hint: 'Caminhos & Deploy', Icon: Wrench },
];

export const Sidebar: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const detection = useAppStore((s) => s.detection);
  const isSyncing = useAppStore((s) => s.isBusy.syncing);
  const syncMod = useAppStore((s) => s.syncMod);
  const updateState = useAppStore((s) => s.updateState);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);

  const missingPathsCount = Object.values(detection).filter((d) => !d.found).length;
  const hasUpdateAvailable =
    updateState.status === 'available' || updateState.status === 'ready';
  const isCheckingUpdate = updateState.status === 'checking';

  const handleVersionAction = () => {
    if (updateState.status === 'not-configured') {
      setActiveTab('setup');
      return;
    }
    if (hasUpdateAvailable) {
      setActiveTab('setup');
      return;
    }
    void checkForUpdates(false);
  };

  return (
    <aside className="flex w-[224px] shrink-0 flex-col justify-between border-r border-[#242C3D] bg-[#12161F]/90 p-3">
      {/* Navigation */}
      <div className="space-y-1">
        <div className="px-2.5 pb-2 text-[10px] font-semibold tracking-widest text-slate-500 uppercase">
          Navegação
        </div>
        {NAV_ITEMS.map(({ id, label, hint, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`group relative flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                active
                  ? 'border-[#00E5FF]/40 bg-[#191F2C] text-slate-50 shadow-sm shadow-[#00E5FF]/10'
                  : 'border-transparent bg-transparent text-slate-400 hover:border-[#242C3D] hover:bg-[#191F2C]/60 hover:text-slate-200'
              }`}
            >
              {active && (
                <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-[#00E5FF]" />
              )}
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  active ? 'text-[#00E5FF]' : 'text-slate-400 group-hover:text-slate-200'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[13px] font-semibold">{label}</span>
                  {id === 'console' && serverState.status === 'running' && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/70" />
                  )}
                  {id === 'setup' && missingPathsCount > 0 && (
                    <span className="telemetry-num rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      {missingPathsCount}
                    </span>
                  )}
                </div>
                <div className="truncate text-[11px] text-slate-500">{hint}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Mod Sync Widget & Version Footer */}
      <div className="space-y-2.5">
        <div className="rounded-xl border border-[#242C3D] bg-[#0B0D12]/80 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Estado do Mod
            </span>
            {modStatus.inSync ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                Sincronizado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                <AlertCircle className="h-3 w-3" />
                Pendente
              </span>
            )}
          </div>

          <div className="mt-2 space-y-1 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span>Client ZIP</span>
              <span className={modStatus.serverClientZip.exists ? 'text-emerald-400' : 'text-slate-500'}>
                {modStatus.serverClientZip.exists ? 'OK' : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Plugin Servidor</span>
              <span className={modStatus.serverPlugin.exists ? 'text-emerald-400' : 'text-slate-500'}>
                {modStatus.serverPlugin.exists ? 'OK' : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Solo Mods</span>
              <span className={modStatus.beamngSoloZip.exists ? 'text-emerald-400' : 'text-slate-500'}>
                {modStatus.beamngSoloZip.exists ? 'OK' : '—'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isSyncing}
            onClick={() => syncMod()}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3 py-2 text-xs font-semibold text-[#00E5FF] transition-all hover:bg-[#00E5FF]/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'A sincronizar...' : 'Sincronizar Mod'}</span>
          </button>
        </div>

        {/* Version & Quick Update Trigger */}
        <button
          type="button"
          disabled={isCheckingUpdate}
          onClick={handleVersionAction}
          title={
            hasUpdateAvailable
              ? `Atualização v${updateState.latestVersion} disponível — clicar para ver`
              : updateState.status === 'not-configured'
                ? 'Configurar atualizações automáticas (GitHub Releases)'
                : 'Verificar atualizações agora'
          }
          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors disabled:opacity-60 ${
            hasUpdateAvailable
              ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] hover:bg-[#00E5FF]/18'
              : 'border-[#242C3D]/80 bg-[#0B0D12]/60 text-slate-400 hover:border-[#242C3D] hover:text-slate-200'
          }`}
        >
          <span className="telemetry-num flex items-center gap-1.5 font-semibold">
            {hasUpdateAvailable && (
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#00E5FF] shadow-sm shadow-[#00E5FF]/80" />
            )}
            <span>v{updateState.currentVersion || '1.0.0'}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-medium">
            {isCheckingUpdate ? (
              <>
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span>A verificar</span>
              </>
            ) : hasUpdateAvailable ? (
              <>
                <CloudDownload className="h-3 w-3" />
                <span>v{updateState.latestVersion}</span>
              </>
            ) : (
              <>
                <CloudDownload className="h-3 w-3 opacity-70" />
                <span>Atualizações</span>
              </>
            )}
          </span>
        </button>
      </div>
    </aside>
  );
};
