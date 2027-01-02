import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CloudDownload,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  RotateCw,
} from 'lucide-react';
import {
  getGfxBackendShortLabel,
  getPerfProfileShortLabel,
} from '../constants/presets';
import { useAppStore } from '../store/useAppStore';
import { StatusDot, type StatusDotTone } from './ui';

function formatBackendTag(backend?: string, useVulkan?: boolean): string {
  const short = getGfxBackendShortLabel(backend, useVulkan);
  if (short === 'DirectX 11') return 'DX11';
  if (short === 'DirectX 12') return 'DX12';
  return short;
}

export const StatusFooter: React.FC = () => {
  const serverState = useAppStore((s) => s.serverState);
  const modStatus = useAppStore((s) => s.modStatus);
  const localPerformance = useAppStore((s) => s.config.localPerformance);
  const officialCarPackState = useAppStore((s) => s.officialCarPackState);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const updateState = useAppStore((s) => s.updateState);
  const isBusy = useAppStore((s) => s.isBusy);

  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openSettingsTab = useAppStore((s) => s.openSettingsTab);
  const openContent = useAppStore((s) => s.openContent);
  const syncMod = useAppStore((s) => s.syncMod);
  const copyNetworkInvite = useAppStore((s) => s.copyNetworkInvite);
  const restartServer = useAppStore((s) => s.restartServer);
  const setUpdatePopoverOpen = useAppStore((s) => s.setUpdatePopoverOpen);

  const [copiedInvite, setCopiedInvite] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCopyInvite = async () => {
    const ok = await copyNetworkInvite();
    if (!ok) return;
    setCopiedInvite(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedInvite(false);
      copiedTimerRef.current = null;
    }, 2000);
  };

  const serverDot: StatusDotTone =
    serverState.status === 'running'
      ? 'online'
      : serverState.status === 'starting'
        ? 'warning'
        : serverState.status === 'error'
          ? 'error'
          : 'idle';

  const serverLabel =
    serverState.status === 'running'
      ? `Servidor Online · ${serverState.players.length} jog.`
      : serverState.status === 'starting'
        ? 'A iniciar'
        : serverState.status === 'error'
          ? 'Erro'
          : 'Offline';

  const rawVersion = updateState.currentVersion?.trim();
  const modVersionTag = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'v6.4.0';

  const backendTag = formatBackendTag(
    localPerformance.gfxBackend,
    localPerformance.useVulkan
  );
  const perfTag =
    localPerformance.perfProfile === 'auto'
      ? `${localPerformance.targetFps || 70}+ FPS`
      : getPerfProfileShortLabel(localPerformance.perfProfile);

  // Determine optional compact background transfer pill
  let activeTransfer: { label: string; subTab: 'maps' | 'cars' } | null = null;
  if (
    officialCarPackState.status === 'downloading' ||
    officialCarPackState.status === 'installing'
  ) {
    activeTransfer = {
      label: `Pack Oficial ${officialCarPackState.installedCount}/${officialCarPackState.totalCount} · ${Math.round(officialCarPackState.percent)}%`,
      subTab: 'cars',
    };
  } else if (
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing' ||
    mapInstallState.status === 'resolving-url' ||
    mapInstallState.status === 'scanning-downloads'
  ) {
    activeTransfer = {
      label: `Shutoko · ${Math.round(mapInstallState.percent)}%`,
      subTab: 'maps',
    };
  } else if (
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing'
  ) {
    activeTransfer = {
      label: `${carPackInstallState.activePackTitle || 'Car Pack'} · ${Math.round(carPackInstallState.percent)}%`,
      subTab: 'cars',
    };
  }

  // Update chip styling
  const updateChip = (() => {
    switch (updateState.status) {
      case 'ready':
        return {
          label: 'Instalar & Reiniciar',
          cls: 'border-[#E11D48]/50 bg-[#E11D48]/15 text-[#FECDD3] hover:border-[#E11D48] hover:bg-[#E11D48]/25 font-bold',
          dot: 'error' as StatusDotTone,
          spinning: false,
        };
      case 'downloading':
        return {
          label: `A transferir ${Math.round(updateState.downloadPercent)}%`,
          cls: 'border-white/[0.14] bg-[#141821] text-[#F4F6F8] font-semibold',
          dot: null,
          spinning: true,
        };
      case 'available':
        return {
          label: updateState.latestVersion ? `Nova v${updateState.latestVersion}` : 'Nova Versão',
          cls: 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FBBF24] hover:border-[#F59E0B]/65 hover:bg-[#F59E0B]/20 font-semibold',
          dot: 'warning' as StatusDotTone,
          spinning: false,
        };
      case 'checking':
        return {
          label: 'A verificar...',
          cls: 'border-white/[0.08] bg-transparent text-[#94A3B8] font-medium',
          dot: null,
          spinning: true,
        };
      case 'error':
        return {
          label: 'Erro Update',
          cls: 'border-[#E11D48]/40 bg-[#E11D48]/10 text-[#FDA4AF] hover:bg-[#E11D48]/20 font-semibold',
          dot: 'error' as StatusDotTone,
          spinning: false,
        };
      case 'not-configured':
        return {
          label: 'Atualizações',
          cls: 'border-white/[0.08] bg-transparent text-[#64748B] hover:border-white/[0.22] hover:text-[#CBD5E1] font-medium',
          dot: null,
          spinning: false,
        };
      default:
        return {
          label: 'Atualizado',
          cls: 'border-white/[0.08] bg-transparent text-[#94A3B8] hover:border-white/[0.22] hover:bg-white/[0.04] hover:text-[#F4F6F8] font-medium',
          dot: null,
          spinning: false,
        };
    }
  })();

  return (
    <footer className="relative z-20 flex h-10 shrink-0 items-center justify-between gap-3 border-t border-white/[0.08] bg-[#090B0E] px-4 select-none">
      {/* Left: Live Telemetry Stream */}
      <div className="telemetry-num flex min-w-0 items-center gap-2 text-[11px]">
        {/* Server Status -> Sala */}
        <button
          type="button"
          onClick={() => setActiveTab('console')}
          title="Abrir painel da Sala & Consola"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] px-1.5 py-1 text-[#CBD5E1] transition-colors hover:bg-white/[0.05] hover:text-[#FFFFFF]"
        >
          <StatusDot status={serverDot} pulse={serverState.status === 'starting'} />
          <span
            className={
              serverState.status === 'running'
                ? 'font-semibold text-[#F4F6F8]'
                : serverState.status === 'error'
                  ? 'font-semibold text-[#FB7185]'
                  : 'text-[#94A3B8]'
            }
          >
            {serverLabel}
          </span>
        </button>

        <span aria-hidden="true" className="text-[#334155]">
          ·
        </span>

        {/* 1-Click Mod Sync */}
        <button
          type="button"
          disabled={isBusy.syncing}
          onClick={() => void syncMod()}
          title={
            isBusy.syncing
              ? 'A sincronizar Mod NoHesi...'
              : modStatus.inSync
                ? 'Mod sincronizado — clique para re-sincronizar'
                : 'Sincronizar Mod NoHesi em Servidor + Solo'
          }
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-[5px] px-1.5 py-1 transition-colors hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-60 ${
            modStatus.inSync ? 'text-[#34D399]' : 'text-[#FBBF24]'
          }`}
        >
          {isBusy.syncing ? (
            <RefreshCw className="h-3 w-3 shrink-0 animate-spin text-[#CBD5E1]" />
          ) : (
            <StatusDot status={modStatus.inSync ? 'online' : 'warning'} />
          )}
          <span className="font-medium">
            {isBusy.syncing
              ? 'A sincronizar...'
              : modStatus.inSync
                ? `Mod ${modVersionTag} Sync`
                : 'Sincronizar Mod'}
          </span>
        </button>

        <span aria-hidden="true" className="text-[#334155]">
          ·
        </span>

        {/* Performance & Graphics Backend Tag -> Definições (Performance) */}
        <button
          type="button"
          onClick={() => openSettingsTab('performance')}
          title="Abrir Definições de Performance & Motor Gráfico"
          className="inline-flex shrink-0 items-center gap-1 rounded-[5px] px-1.5 py-1 text-[#94A3B8] transition-colors hover:bg-white/[0.05] hover:text-[#F4F6F8]"
        >
          <span>{backendTag}</span>
          <span aria-hidden="true" className="text-[#475569]">
            ·
          </span>
          <span>{perfTag}</span>
        </button>

        {/* Optional Compact Background Transfer Indicator */}
        {activeTransfer && (
          <>
            <span aria-hidden="true" className="text-[#334155]">
              ·
            </span>
            <button
              type="button"
              onClick={() => openContent(activeTransfer.subTab)}
              title="Ver progresso em Conteúdo"
              className="inline-flex min-w-0 items-center gap-1.5 rounded-[5px] border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[#34D399] transition-colors hover:bg-[#10B981]/20"
            >
              <Download className="h-3 w-3 shrink-0 animate-pulse" />
              <span className="truncate font-semibold">{activeTransfer.label}</span>
            </button>
          </>
        )}
      </div>

      {/* Right: Quick Global Actions */}
      <div className="flex shrink-0 items-center gap-2">
        {serverState.status === 'running' && (
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            title="Copiar convite e IP ativo da sala para a área de transferência"
            className={`inline-flex h-7 items-center gap-1.5 rounded-[5px] border px-2.5 text-[11px] font-semibold transition-colors active:scale-[0.97] ${
              copiedInvite
                ? 'border-[#10B981]/45 bg-[#10B981]/15 text-[#34D399]'
                : 'border-white/[0.12] bg-[#151A24] text-[#F4F6F8] hover:border-white/[0.26] hover:bg-[#1E2636]'
            }`}
          >
            {copiedInvite ? (
              <>
                <Check className="h-3 w-3 shrink-0 text-[#10B981]" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3 shrink-0 text-[#CBD5E1]" />
                <span>Copiar Convite</span>
              </>
            )}
          </button>
        )}

        {modStatus.pendingServerRestart && (
          <button
            type="button"
            disabled={isBusy.serverAction}
            onClick={() => void restartServer()}
            title="O Mod NoHesi foi atualizado — reinicia a sala para aplicar"
            className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 text-[11px] font-semibold text-[#FBBF24] transition-colors hover:border-[#F59E0B]/65 hover:bg-[#F59E0B]/20 active:scale-[0.97] disabled:opacity-50"
          >
            <RotateCw className={`h-3 w-3 shrink-0 ${isBusy.serverAction ? 'animate-spin' : ''}`} />
            <span>Reiniciar Sala</span>
          </button>
        )}

        {/* Update Status Chip -> Opens UpdatePopover */}
        <button
          type="button"
          onClick={() => setUpdatePopoverOpen(true)}
          title="Ver estado e detalhes de atualizações do Launcher"
          className={`telemetry-num inline-flex h-7 items-center gap-1.5 rounded-[5px] border px-2.5 text-[11px] transition-colors active:scale-[0.97] ${updateChip.cls}`}
        >
          {updateChip.spinning ? (
            <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
          ) : updateChip.dot ? (
            <StatusDot status={updateChip.dot} />
          ) : (
            <CloudDownload className="h-3 w-3 shrink-0" />
          )}
          <span>{updateChip.label}</span>
        </button>
      </div>
    </footer>
  );
};
