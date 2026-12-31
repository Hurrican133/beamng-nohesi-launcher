import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ExternalLink,
  FolderOpen,
  Loader2,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getNotesPreview(notes?: string): string {
  if (!notes) return '';
  const cleaned = notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '• ').trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ');
  return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
}

function getParentDirectory(filePath: string): string {
  const trimmed = filePath.trim().replace(/[\\/]+$/, '');
  const lastSep = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));
  if (lastSep <= 0) return trimmed;
  // Preserve Windows drive root like "C:\"
  if (lastSep === 2 && trimmed[1] === ':') {
    return `${trimmed.slice(0, 2)}\\`;
  }
  return trimmed.slice(0, lastSep);
}

export const UpdateBanner: React.FC = () => {
  const updateState = useAppStore((s) => s.updateState);
  const dismissed = useAppStore((s) => s.updateBannerDismissed);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);
  const downloadUpdate = useAppStore((s) => s.downloadUpdate);
  const installUpdateAndRestart = useAppStore((s) => s.installUpdateAndRestart);
  const dismissUpdateBanner = useAppStore((s) => s.dismissUpdateBanner);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);

  const [installing, setInstalling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [startingDownload, setStartingDownload] = useState(false);

  useEffect(() => {
    if (updateState.status !== 'ready') {
      setInstalling(false);
    }
    if (updateState.status !== 'error') {
      setRetrying(false);
    }
    if (updateState.status !== 'available') {
      setStartingDownload(false);
    }
  }, [updateState.status]);

  const isVisibleStatus =
    updateState.status === 'available' ||
    updateState.status === 'downloading' ||
    updateState.status === 'ready' ||
    updateState.status === 'error';

  if (!isVisibleStatus) return null;
  if (dismissed && updateState.status !== 'downloading') return null;

  const isDownloading = updateState.status === 'downloading';
  const isReady = updateState.status === 'ready';
  const isError = updateState.status === 'error';
  const versionLabel = updateState.latestVersion ? `v${updateState.latestVersion}` : 'Nova versão';
  const notesPreview = getNotesPreview(updateState.releaseNotes);
  const canOpenManualFallback = Boolean(updateState.downloadedFilePath || updateState.releaseUrl);

  const handleInstallAndRestart = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      const result = (await installUpdateAndRestart()) as
        | boolean
        | { ok?: boolean }
        | undefined;
      const failed =
        result === false ||
        (typeof result === 'object' && result !== null && result.ok === false);
      if (failed || !window.nohesi) {
        setInstalling(false);
      }
    } catch {
      setInstalling(false);
    }
  };

  const handleRetryUpdate = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      if (updateState.downloadUrl) {
        await downloadUpdate();
      } else {
        await checkForUpdates();
      }
    } finally {
      setRetrying(false);
    }
  };

  const handleStartDownload = async () => {
    if (startingDownload || isDownloading) return;
    setStartingDownload(true);
    try {
      await downloadUpdate();
    } finally {
      setStartingDownload(false);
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
        // Fall through to releaseUrl fallback below
      }
    }

    if (updateState.releaseUrl) {
      await openExternalUrl(updateState.releaseUrl);
    }
  };

  return (
    <div
      id="nohesi-update-banner"
      tabIndex={-1}
      className={`relative shrink-0 border-b bg-[#0D1117] px-6 py-2.5 outline-none xl:px-8 ${
        isError ? 'border-[#E11D48]/30' : 'border-white/[0.08]'
      }`}
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              isError
                ? 'border-[#E11D48]/30 bg-[#E11D48]/10'
                : 'border-white/[0.08] bg-[#131923]'
            }`}
          >
            {isDownloading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#F4F6F8]" />
            ) : isError ? (
              <AlertTriangle className="h-4 w-4 text-[#E11D48]" />
            ) : (
              <Sparkles className={`h-4 w-4 ${isReady ? 'text-[#10B981]' : 'text-[#F4F6F8]'}`} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`telemetry-num inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                  isError
                    ? 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#E11D48]'
                    : isReady
                      ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                      : 'border-white/[0.12] bg-[#131923] text-[#F4F6F8]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isError ? 'bg-[#E11D48]' : isReady ? 'bg-[#10B981]' : 'bg-[#E11D48]'
                  }`}
                />
                <span>
                  {isError
                    ? 'Erro na atualização'
                    : isReady
                      ? `Pronta a instalar · ${versionLabel}`
                      : isDownloading
                        ? `A transferir · ${versionLabel}`
                        : `Atualização ${versionLabel}`}
                </span>
              </span>

              <span className="text-[11px] font-medium text-[#8292A8]">
                {updateState.isPortable ? 'Versão Portátil' : 'Instalador Windows'}
              </span>

              {!isError && updateState.releaseUrl && (
                <button
                  type="button"
                  onClick={() => openExternalUrl(updateState.releaseUrl!)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#94A3B8] transition-colors hover:text-[#FFFFFF]"
                >
                  <span>Ver notas</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              )}
            </div>

            {isDownloading ? (
              <div className="mt-1.5 max-w-lg">
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span className="truncate">{updateState.assetName || 'A descarregar...'}</span>
                  <span className="telemetry-num ml-2 shrink-0 font-semibold text-[#F4F6F8]">
                    {updateState.downloadPercent}%
                    {updateState.totalBytes > 0
                      ? ` · ${formatBytes(updateState.downloadedBytes)} / ${formatBytes(updateState.totalBytes)}`
                      : ''}
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#131923]">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-150"
                    style={{
                      width: `${Math.max(2, Math.min(100, updateState.downloadPercent))}%`,
                    }}
                  />
                </div>
              </div>
            ) : isError ? (
              <p
                title={updateState.error || undefined}
                className="mt-0.5 line-clamp-2 text-xs text-[#CBD5E1]"
              >
                {updateState.error ||
                  'Não foi possível concluir a atualização automática. Tenta novamente ou descarrega manualmente.'}
              </p>
            ) : (
              <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                {isReady
                  ? 'Ficheiro transferido e validado. Reinicia agora para concluir a atualização.'
                  : notesPreview ||
                    `Nova versão ${versionLabel} disponível no GitHub Releases${
                      updateState.currentVersion ? ` (atual: v${updateState.currentVersion})` : ''
                    }.`}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {updateState.status === 'available' && (
            <button
              type="button"
              disabled={startingDownload || isDownloading}
              onClick={() => void handleStartDownload()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {startingDownload ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowDownToLine className="h-3.5 w-3.5" />
              )}
              <span>{startingDownload ? 'A iniciar...' : 'Descarregar Atualização'}</span>
            </button>
          )}

          {isDownloading && (
            <button
              type="button"
              disabled
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3.5 py-1.5 text-xs font-medium text-[#94A3B8]"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>A descarregar...</span>
            </button>
          )}

          {isReady && (
            <>
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallAndRestart()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  installing
                    ? 'cursor-not-allowed border border-white/[0.12] bg-[#131923] text-[#F4F6F8]'
                    : 'bg-[#FFFFFF] text-[#07090D] hover:bg-[#E2E8F0]'
                }`}
              >
                {installing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>A reiniciar...</span>
                  </>
                ) : (
                  <>
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Instalar & Reiniciar</span>
                  </>
                )}
              </button>

              {canOpenManualFallback && (
                <button
                  type="button"
                  onClick={() => void handleOpenManualFile()}
                  title="Se não reiniciar automaticamente, abre o ficheiro manualmente"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-white/[0.24] hover:bg-[#1A202C] hover:text-[#FFFFFF]"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Abrir Ficheiro</span>
                </button>
              )}
            </>
          )}

          {isError && (
            <>
              <button
                type="button"
                disabled={retrying}
                onClick={() => void handleRetryUpdate()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  retrying
                    ? 'cursor-not-allowed border border-white/[0.12] bg-[#131923] text-[#F4F6F8]'
                    : 'bg-[#FFFFFF] text-[#07090D] hover:bg-[#E2E8F0]'
                }`}
              >
                {retrying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCw className="h-3.5 w-3.5" />
                )}
                <span>Tentar Novamente</span>
              </button>

              {updateState.releaseUrl && (
                <button
                  type="button"
                  onClick={() => void openExternalUrl(updateState.releaseUrl!)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-white/[0.24] hover:bg-[#1A202C] hover:text-[#FFFFFF]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Baixar Manualmente</span>
                </button>
              )}
            </>
          )}

          {!isDownloading && !installing && (
            <button
              type="button"
              onClick={() => dismissUpdateBanner()}
              title="Dispensar aviso"
              aria-label="Dispensar aviso de atualização"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-[#8292A8] transition-colors hover:border-white/[0.12] hover:bg-[#131923] hover:text-[#F4F6F8]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
