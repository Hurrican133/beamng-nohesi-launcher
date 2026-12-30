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
    <div className="shrink-0 border-b border-[#00E5FF]/30 bg-gradient-to-r from-[#091826]/95 via-[#131229]/95 to-[#1E0E20]/95 px-5 py-2.5 shadow-lg shadow-black/40 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              isReady
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                : 'border-[#00E5FF]/45 bg-gradient-to-br from-[#00E5FF]/20 to-[#A855F7]/20 text-[#00E5FF]'
            }`}
          >
            {isDownloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`telemetry-num inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
                  isReady
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                }`}
              >
                {isReady
                  ? `Pronta a instalar · ${versionLabel}`
                  : isDownloading
                    ? `A transferir · ${versionLabel}`
                    : `Atualização ${versionLabel}`}
              </span>

              <span className="text-[10px] font-medium text-slate-400">
                {updateState.isPortable ? 'Versão Portátil' : 'Instalador Windows'}
              </span>

              {updateState.releaseUrl && (
                <button
                  type="button"
                  onClick={() => openExternalUrl(updateState.releaseUrl!)}
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 transition-colors hover:text-[#00E5FF]"
                >
                  <span>Ver notas</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              )}
            </div>

            {isDownloading ? (
              <div className="mt-1.5 max-w-lg">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="truncate">{updateState.assetName || 'A descarregar...'}</span>
                  <span className="telemetry-num ml-2 shrink-0 font-semibold text-[#00E5FF]">
                    {updateState.downloadPercent}%
                    {updateState.totalBytes > 0
                      ? ` · ${formatBytes(updateState.downloadedBytes)} / ${formatBytes(updateState.totalBytes)}`
                      : ''}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#171E2F]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] via-[#A855F7] to-[#FF2E55] transition-all duration-150"
                    style={{
                      width: `${Math.max(2, Math.min(100, updateState.downloadPercent))}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <p className="mt-0.5 truncate text-xs text-slate-300">
                {isReady
                  ? 'Ficheiro transferido e validado. Reinicia agora para concluir a atualização.'
                  : notesPreview ||
                    `Nova versão ${versionLabel} disponível no GitHub Releases (atual: v${updateState.currentVersion}).`}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {updateState.status === 'available' && (
            <button
              type="button"
              onClick={() => downloadUpdate()}
              className="cta-shimmer inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#00E5FF] to-[#38BDF8] px-3.5 py-1.5 text-xs font-bold text-[#07090E] shadow-md shadow-[#00E5FF]/25 transition-all hover:brightness-110"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span>Descarregar Atualização</span>
            </button>
          )}

          {isDownloading && (
            <button
              type="button"
              disabled
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3.5 py-1.5 text-xs font-semibold text-[#00E5FF] opacity-80"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>A descarregar...</span>
            </button>
          )}

          {isReady && (
            <button
              type="button"
              onClick={() => installUpdateAndRestart()}
              className="cta-shimmer inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-[#07090E] shadow-md shadow-emerald-400/25 transition-all hover:bg-emerald-300"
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
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors hover:border-slate-400/20 hover:bg-[#171E2F] hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
