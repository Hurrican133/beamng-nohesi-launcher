import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  Flame,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Terminal,
  Wrench,
} from 'lucide-react';
import { useAppStore, type NavTab } from '../store/useAppStore';
import { detectActivePreset, getGameplayPreset } from '../constants/presets';

interface NavItemConfig {
  id: NavTab;
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', label: 'Jogar', hint: 'Host · Amigos · Solo', Icon: Play },
  { id: 'console', label: 'Consola Servidor', hint: 'Logs & Leaderboard', Icon: Terminal },
  { id: 'settings', label: 'Definições NoHesi', hint: 'Mapas · IA · FPS', Icon: SlidersHorizontal },
  { id: 'setup', label: 'Setup & Mod', hint: 'Caminhos & Deploy', Icon: Wrench },
];

const PRESET_PILL_STYLES: Record<string, string> = {
  emerald: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
  cyan: 'border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]',
  violet: 'border-[#A855F7]/40 bg-[#A855F7]/15 text-[#C084FC]',
  crimson: 'border-[#FF2E55]/40 bg-[#FF2E55]/15 text-[#FF5C7A]',
  custom: 'border-slate-400/20 bg-slate-500/10 text-slate-300',
};

export const Sidebar: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const detection = useAppStore((s) => s.detection);
  const nohesiSettings = useAppStore((s) => s.config.nohesiSettings);
  const isSyncing = useAppStore((s) => s.isBusy.syncing);
  const syncMod = useAppStore((s) => s.syncMod);
  const updateState = useAppStore((s) => s.updateState);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);

  const missingPathsCount = Object.values(detection).filter((d) => !d.found).length;
  const hasUpdateAvailable =
    updateState.status === 'available' || updateState.status === 'ready';
  const isCheckingUpdate = updateState.status === 'checking';

  const activePresetId = detectActivePreset(nohesiSettings);
  const activePreset = getGameplayPreset(activePresetId);
  const presetPillStyle = PRESET_PILL_STYLES[activePreset ? activePreset.accent : 'custom'];

  const handleVersionAction = () => {
    if (updateState.status === 'not-configured' || hasUpdateAvailable) {
      setActiveTab('setup');
      return;
    }
    void checkForUpdates(false);
  };

  return (
    <aside className="glass-chrome flex w-[228px] shrink-0 flex-col justify-between border-r border-slate-400/15 p-3">
      {/* Navigation */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-2.5 pb-1.5">
          <span className="text-[10px] font-semibold tracking-widest text-slate-500 uppercase">
            Navegação
          </span>
          <span className="telemetry-num text-[9px] font-bold tracking-wider text-[#00E5FF]/70 uppercase">
            NIGHT HWY
          </span>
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
                  ? 'border-[#00E5FF]/40 bg-gradient-to-r from-[#00E5FF]/14 via-[#171E2F]/90 to-[#A855F7]/10 text-slate-50 shadow-md shadow-[#00E5FF]/10'
                  : 'border-transparent bg-transparent text-slate-400 hover:border-slate-400/15 hover:bg-[#171E2F]/55 hover:text-slate-200'
              }`}
            >
              {active && (
                <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-gradient-to-b from-[#00E5FF] via-[#A855F7] to-[#FF2E55] shadow-[0_0_10px_#00E5FF]" />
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
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/80" />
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

        {/* Active Preset Compact Pill */}
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`mt-2 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all hover:brightness-115 ${presetPillStyle}`}
          title="Preset de tráfego atual — clicar para ajustar"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[9px] font-bold tracking-widest uppercase opacity-80">
              <Flame className="h-3 w-3" />
              <span>Preset Ativo</span>
            </div>
            <div className="truncate text-xs font-bold">
              {activePreset ? activePreset.label : 'Personalizado'}
            </div>
          </div>
          <span className="telemetry-num shrink-0 rounded-md bg-black/30 px-1.5 py-0.5 text-[10px] font-semibold">
            {nohesiSettings.trafficCount}x
          </span>
        </button>
      </div>

      {/* Bottom Mod Sync Widget & Version Footer */}
      <div className="space-y-2.5">
        <div className="rounded-xl border border-slate-400/15 bg-[#07090E]/75 p-3 shadow-inner shadow-black/40">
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
              <span
                className={
                  modStatus.serverClientZip.exists ? 'font-semibold text-emerald-400' : 'text-slate-500'
                }
              >
                {modStatus.serverClientZip.exists ? 'OK' : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Plugin Servidor</span>
              <span
                className={
                  modStatus.serverPlugin.exists ? 'font-semibold text-emerald-400' : 'text-slate-500'
                }
              >
                {modStatus.serverPlugin.exists ? 'OK' : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Solo Mods</span>
              <span
                className={
                  modStatus.beamngSoloZip.exists ? 'font-semibold text-emerald-400' : 'text-slate-500'
                }
              >
                {modStatus.beamngSoloZip.exists ? 'OK' : '—'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isSyncing}
            onClick={() => syncMod()}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-gradient-to-r from-[#00E5FF]/15 to-[#A855F7]/15 px-3 py-2 text-xs font-semibold text-[#00E5FF] transition-all hover:from-[#00E5FF]/25 hover:to-[#A855F7]/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'A sincronizar...' : 'Sincronizar Mod'}</span>
          </button>
        </div>

        {/* Version v2.0.0 & Quick Update Trigger */}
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
          className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-[11px] transition-colors disabled:opacity-60 ${
            hasUpdateAvailable
              ? 'border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#00E5FF] hover:bg-[#00E5FF]/20'
              : 'border-slate-400/15 bg-[#07090E]/70 text-slate-400 hover:border-[#00E5FF]/35 hover:text-slate-200'
          }`}
        >
          <span className="telemetry-num flex items-center gap-1.5 font-bold">
            {hasUpdateAvailable ? (
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#00E5FF] shadow-sm shadow-[#00E5FF]/80" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-[#A855F7]" />
            )}
            <span>v{updateState.currentVersion || '2.0.0'}</span>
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
                <CloudDownload className="h-3 w-3 opacity-75" />
                <span>Atualizações</span>
              </>
            )}
          </span>
        </button>
      </div>
    </aside>
  );
};
