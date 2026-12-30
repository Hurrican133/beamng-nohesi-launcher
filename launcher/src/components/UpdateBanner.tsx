import React from 'react';
import {
  ArrowDownToLine,
  ExternalLink,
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

export const UpdateBanner: React.FC = () => {
  const updateState = useAppStore((s) => s.updateState);
  const dismissed = useAppStore((s) => s.updateBannerDismissed);
  const downloadUpdate = useAppStore((s) => s.downloadUpdate);
  const installUpdateAndRestart = useAppStore((s) => s.installUpdateAndRestart);
  const dismissUpdateBanner = useAppStore((s) => s.dismissUpdateBanner);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);

  const isVisibleStatus =
    updateState.status === 'available' ||
    updateState.status === 'downloading' ||
    updateState.status === 'ready';

  if (!isVisibleStatus) return null;
  if (dismissed && updateState.status !== 'downloading') return null;

  const isDownloading = updateState.status === 'downloading';
  const isReady = updateState.status === 'ready';
  const versionLabel = updateState.latestVersion ? `v${updateState.latestVersion}` : 'Nova versão';
  const notesPreview = getNotesPreview(updateState.releaseNotes);

  return (
    <div className="relative shrink-0 border-b border-white/[0.08] bg-[#0F1218] px-6 py-2.5 xl:px-8">
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#141821]">
            {isDownloading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#F4F6F8]" />
            ) : (
              <Sparkles className={`h-4 w-4 ${isReady ? 'text-[#10B981]' : 'text-[#F4F6F8]'}`} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`telemetry-num inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                  isReady
                    ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                    : 'border-white/[0.12] bg-[#141821] text-[#F4F6F8]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isReady ? 'bg-[#10B981]' : 'bg-[#E11D48]'
                  }`}
                />
                <span>
                  {isReady
                    ? `Pronta a instalar · ${versionLabel}`
                    : isDownloading
                      ? `A transferir · ${versionLabel}`
                      : `Atualização ${versionLabel}`}
                </span>
              </span>

              <span className="text-[11px] font-medium text-[#64748B]">
                {updateState.isPortable ? 'Versão Portátil' : 'Instalador Windows'}
              </span>

              {updateState.releaseUrl && (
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
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#141821]">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-150"
                    style={{
                      width: `${Math.max(2, Math.min(100, updateState.downloadPercent))}%`,
                    }}
                  />
                </div>
              </div>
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
              onClick={() => downloadUpdate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0]"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span>Descarregar Atualização</span>
            </button>
          )}

          {isDownloading && (
            <button
              type="button"
              disabled
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3.5 py-1.5 text-xs font-medium text-[#94A3B8]"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>A descarregar...</span>
            </button>
          )}

          {isReady && (
            <button
              type="button"
              onClick={() => installUpdateAndRestart()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>Instalar & Reiniciar</span>
            </button>
          )}

          {!isDownloading && (
            <button
              type="button"
              onClick={() => dismissUpdateBanner()}
              title="Dispensar aviso"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-[#64748B] transition-colors hover:border-white/[0.12] hover:bg-[#141821] hover:text-[#F4F6F8]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
