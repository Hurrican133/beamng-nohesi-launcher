import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  RotateCw,
  Settings,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ActionButton, NoHesiModal, StatusDot, type StatusDotTone } from './ui';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getParentDirectory(filePath: string): string {
  const trimmed = filePath.trim().replace(/[\\/]+$/, '');
  const lastSep = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));
  if (lastSep <= 0) return trimmed;
  if (lastSep === 2 && trimmed[1] === ':') {
    return `${trimmed.slice(0, 2)}\\`;
  }
  return trimmed.slice(0, lastSep);
}

function formatReleaseNotes(notes?: string): string[] {
  if (!notes) return [];
  return notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '• ').trim())
    .filter(Boolean);
}

export const UpdatePopover: React.FC = () => {
  const open = useAppStore((s) => s.updatePopoverOpen);
  const setOpen = useAppStore((s) => s.setUpdatePopoverOpen);
  const updateState = useAppStore((s) => s.updateState);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);
  const downloadUpdate = useAppStore((s) => s.downloadUpdate);
  const installUpdateAndRestart = useAppStore((s) => s.installUpdateAndRestart);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const openSettingsTab = useAppStore((s) => s.openSettingsTab);

  const [startingDownload, setStartingDownload] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (updateState.status !== 'available') setStartingDownload(false);
    if (updateState.status !== 'ready') setInstalling(false);
    if (updateState.status !== 'error') setRetrying(false);
  }, [updateState.status]);

  const isChecking = updateState.status === 'checking';
  const isDownloading = updateState.status === 'downloading';
  const isAvailable = updateState.status === 'available';
  const isReady = updateState.status === 'ready';
  const isError = updateState.status === 'error';
  const isNotConfigured = updateState.status === 'not-configured';

  const currentVersionLabel = updateState.currentVersion?.trim()
    ? `v${updateState.currentVersion.trim().replace(/^v/i, '')}`
    : 'v6.4.0';
  const latestVersionLabel = updateState.latestVersion?.trim()
    ? `v${updateState.latestVersion.trim().replace(/^v/i, '')}`
    : '';

  const statusMeta: { label: string; dot: StatusDotTone; pulse?: boolean; toneClass: string } =
    (() => {
      switch (updateState.status) {
        case 'checking':
          return {
            label: 'A verificar atualizações...',
            dot: 'idle',
            pulse: true,
            toneClass: 'text-[#CBD5E1]',
          };
        case 'up-to-date':
          return {
            label: 'Launcher atualizado',
            dot: 'online',
            toneClass: 'text-[#34D399]',
          };
        case 'available':
          return {
            label: `Nova versão ${latestVersionLabel} disponível`,
            dot: 'warning',
            pulse: true,
            toneClass: 'text-[#FBBF24]',
          };
        case 'downloading':
          return {
            label: `A transferir ${latestVersionLabel} (${Math.round(updateState.downloadPercent)}%)`,
            dot: 'warning',
            pulse: true,
            toneClass: 'text-[#F4F6F8]',
          };
        case 'ready':
          return {
            label: `Pronta a instalar · ${latestVersionLabel}`,
            dot: 'online',
            pulse: true,
            toneClass: 'text-[#34D399]',
          };
        case 'error':
          return {
            label: 'Erro ao atualizar',
            dot: 'error',
            toneClass: 'text-[#FB7185]',
          };
        case 'not-configured':
          return {
            label: 'Repositório não configurado',
            dot: 'idle',
            toneClass: 'text-[#94A3B8]',
          };
        default:
          return {
            label: 'Pronto',
            dot: 'idle',
            toneClass: 'text-[#94A3B8]',
          };
      }
    })();

  const noteLines = formatReleaseNotes(updateState.releaseNotes);
  const canOpenManualFallback = Boolean(
    updateState.downloadedFilePath || updateState.releaseUrl
  );

  const handleStartDownload = async () => {
    if (startingDownload || isDownloading) return;
    setStartingDownload(true);
    try {
      await downloadUpdate();
    } finally {
      setStartingDownload(false);
    }
  };

  const handleInstallAndRestart = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const ok = await installUpdateAndRestart();
      if (!ok || !window.nohesi) {
        setInstalling(false);
      }
    } catch {
      setInstalling(false);
    }
  };

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      if (updateState.downloadUrl) {
        await downloadUpdate();
      } else {
        await checkForUpdates(false);
      }
    } finally {
      setRetrying(false);
    }
  };

  const handleOpenManualFile = async () => {
    const filePath = updateState.downloadedFilePath?.trim();
    const openPathApi = window.nohesi?.util?.openPath;

    if (filePath && openPathApi) {
      try {
        const res = await openPathApi(filePath);
        if (res?.ok) return;

        const parentDir = getParentDirectory(filePath);
        if (parentDir && parentDir !== filePath) {
          const parentRes = await openPathApi(parentDir);
          if (parentRes?.ok) return;
        }
      } catch {
        // Fallback to release URL below
      }
    }

    if (updateState.releaseUrl) {
      await openExternalUrl(updateState.releaseUrl);
    }
  };

  const handleConfigureRepo = () => {
    setOpen(false);
    openSettingsTab('setup');
  };

  return (
    <NoHesiModal
      open={open}
      onClose={() => setOpen(false)}
      kicker="ATUALIZAÇÕES DO LAUNCHER"
      title={`NoHesi Launcher ${currentVersionLabel}`}
      subtitle={
        updateState.isPortable
          ? 'Distribuição Portátil Windows · Atualização direta via GitHub Releases'
          : 'Instalador Windows · Atualização automática via GitHub Releases'
      }
      maxWidth="md"
      footer={
        <>
          <div className="flex items-center gap-2">
            {!isNotConfigured && !isDownloading && !installing && (
              <ActionButton
                variant="secondary"
                size="sm"
                loading={isChecking}
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void checkForUpdates(false)}
              >
                Procurar
              </ActionButton>
            )}

            {isReady && canOpenManualFallback && (
              <ActionButton
                variant="ghost"
                size="sm"
                icon={<FolderOpen className="h-3.5 w-3.5" />}
                onClick={() => void handleOpenManualFile()}
                title="Abrir instalador manualmente caso não reinicie sozinho"
              >
                Abrir Ficheiro
              </ActionButton>
            )}

            {isError && updateState.releaseUrl && (
              <ActionButton
                variant="ghost"
                size="sm"
                icon={<ExternalLink className="h-3.5 w-3.5" />}
                onClick={() => void openExternalUrl(updateState.releaseUrl!)}
              >
                Baixar Manualmente
              </ActionButton>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isNotConfigured && (
              <ActionButton
                variant="primary"
                size="sm"
                icon={<Settings className="h-3.5 w-3.5" />}
                onClick={handleConfigureRepo}
              >
                Configurar Repositório
              </ActionButton>
            )}

            {isAvailable && (
              <ActionButton
                variant="primary"
                size="sm"
                loading={startingDownload}
                icon={<ArrowDownToLine className="h-3.5 w-3.5" />}
                onClick={() => void handleStartDownload()}
              >
                Transferir {latestVersionLabel}
              </ActionButton>
            )}

            {isReady && (
              <ActionButton
                variant="primary"
                size="sm"
                loading={installing}
                icon={<RotateCw className="h-3.5 w-3.5" />}
                onClick={() => void handleInstallAndRestart()}
              >
                Instalar & Reiniciar
              </ActionButton>
            )}

            {isError && (
              <ActionButton
                variant="primary"
                size="sm"
                loading={retrying}
                icon={<RotateCw className="h-3.5 w-3.5" />}
                onClick={() => void handleRetry()}
              >
                Tentar Novamente
              </ActionButton>
            )}

            <ActionButton variant="ghost" size="sm" onClick={() => setOpen(false)}>
              Fechar
            </ActionButton>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        {/* Status Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-white/[0.08] bg-[#0B0E13] px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <StatusDot status={statusMeta.dot} pulse={statusMeta.pulse} size="md" />
            <div>
              <div className={`text-[12.5px] font-bold ${statusMeta.toneClass}`}>
                {statusMeta.label}
              </div>
              <div className="telemetry-num mt-0.5 text-[11px] text-[#64748B]">
                {updateState.repo ? updateState.repo : 'Nenhum repositório GitHub definido'}
              </div>
            </div>
          </div>

          {updateState.releaseUrl && (
            <button
              type="button"
              onClick={() => void openExternalUrl(updateState.releaseUrl!)}
              className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#94A3B8] transition-colors hover:text-[#FFFFFF]"
            >
              <span>Ver no GitHub</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Live Download Progress */}
        {isDownloading && (
          <div className="rounded-[8px] border border-white/[0.08] bg-[#0F1218] p-3.5">
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="truncate font-medium text-[#CBD5E1]">
                {updateState.assetName || 'A transferir instalador...'}
              </span>
              <span className="telemetry-num shrink-0 font-bold text-[#FFFFFF]">
                {Math.round(updateState.downloadPercent)}%
                {updateState.totalBytes > 0
                  ? ` · ${formatBytes(updateState.downloadedBytes)} / ${formatBytes(updateState.totalBytes)}`
                  : ''}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#141821]">
              <div
                className="h-full rounded-full bg-[#E11D48] transition-all duration-150"
                style={{
                  width: `${Math.max(2, Math.min(100, updateState.downloadPercent))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Error Box */}
        {isError && (
          <div className="flex items-start gap-2.5 rounded-[8px] border border-[#E11D48]/35 border-l-[3px] border-l-[#E11D48] bg-[#E11D48]/10 px-3.5 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FB7185]" />
            <div className="min-w-0 flex-1 text-[12px] leading-relaxed text-[#FECDD3]">
              {updateState.error ||
                'Não foi possível concluir a atualização automática. Tenta novamente ou descarrega a release manualmente.'}
            </div>
          </div>
        )}

        {/* Ready Notice */}
        {isReady && (
          <div className="rounded-[8px] border border-[#10B981]/35 border-l-[3px] border-l-[#10B981] bg-[#10B981]/10 px-3.5 py-3 text-[12px] leading-relaxed text-[#A7F3D0]">
            Ficheiro transferido e verificado com sucesso. Clica em{' '}
            <strong className="text-[#FFFFFF]">Instalar &amp; Reiniciar</strong> para aplicar a nova
            versão automaticamente.
          </div>
        )}

        {/* Release Notes */}
        {noteLines.length > 0 && (
          <div className="space-y-1.5">
            <span className="nh-kicker">
              NOTAS DA VERSÃO {latestVersionLabel || currentVersionLabel}
            </span>
            <div className="max-h-44 overflow-y-auto rounded-[8px] border border-white/[0.08] bg-[#0B0E13] px-3.5 py-3">
              <ul className="space-y-1 text-[11.5px] leading-relaxed text-[#CBD5E1]">
                {noteLines.map((line, i) => (
                  <li key={i} className="break-words">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </NoHesiModal>
  );
};
