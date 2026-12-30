import { app, BrowserWindow, dialog } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
  InstalledMapInfo,
  MapInstallState,
} from '../../src/types/ipc';
import { importMapZip, inspectMapZip, removeStaleMapCopiesForId } from './mapManager';

const MAP_HUB_PARTITION = 'persist:nohesi-map-hub';
const DEFAULT_HUB_TITLE =
  'Centro de Mapas NoHesi — Clica no download do Shutoko (instala automaticamente)';
const BROWSING_HUB_MESSAGE =
  'Clica no link de download na janela do Centro de Mapas — o Launcher instala tudo sozinho!';
const PROGRESS_THROTTLE_MS = 120;
const MAX_MAP_DOWNLOAD_BYTES = 3 * 1024 * 1024 * 1024; // 3 GB cap

export interface OpenMapHubOptions {
  parentWindow?: BrowserWindow | null;
  initialUrl: string;
  paths: AppPaths;
  onStateChange: (patch: Partial<MapInstallState>) => void;
  onInstalled: (map: InstalledMapInfo) => void;
  icon?: Electron.NativeImage | string;
}

type WillDownloadHandler = (
  event: Electron.Event,
  item: Electron.DownloadItem,
  webContents: Electron.WebContents
) => void;

function isHttpsUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function getMapDownloadStagingDir(): string {
  try {
    if (app?.getPath) {
      return path.join(app.getPath('userData'), 'map-downloads');
    }
  } catch {
    // Fallback outside Electron runtime
  }
  return path.join(os.tmpdir(), 'nohesi-map-dl');
}

function sanitizeDownloadFileName(rawName: string | undefined): string {
  const base = path
    .basename(String(rawName ?? ''))
    .replace(/^\d{10,14}-/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim();

  if (!base || base === '.' || base === '..') {
    return 'shutoko_expressway.zip';
  }
  return base;
}

function safeUnlink(filePath: string | null): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors on locked/missing temp files
  }
}

function formatMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

/**
 * Manages the integrated Electron Map Hub child window with automatic
 * `session.on('will-download')` interception so users never leave the Launcher
 * to install Shutoko Expressway or other BeamNG map archives.
 */
export class MapHubWindowController {
  private win: BrowserWindow | null = null;
  private activeSession: Electron.Session | null = null;
  private activeDownloadHandler: WillDownloadHandler | null = null;
  private activeDownloadItem: Electron.DownloadItem | null = null;
  private activeTmpPath: string | null = null;
  private completedInstall = false;
  private closingByCancel = false;

  public isOpen(): boolean {
    return Boolean(this.win && !this.win.isDestroyed());
  }

  public focus(): void {
    if (!this.win || this.win.isDestroyed()) return;
    try {
      if (this.win.isMinimized()) {
        this.win.restore();
      }
      this.win.focus();
    } catch {
      // Ignore focus errors if window is closing
    }
  }

  private detachDownloadListener(): void {
    if (this.activeSession && this.activeDownloadHandler) {
      try {
        this.activeSession.removeListener('will-download', this.activeDownloadHandler);
      } catch {
        // Ignore if session was already destroyed
      }
    }
    this.activeSession = null;
    this.activeDownloadHandler = null;
  }

  private cancelActiveDownload(): void {
    const item = this.activeDownloadItem;
    const tmpPath = this.activeTmpPath;
    this.activeDownloadItem = null;
    this.activeTmpPath = null;

    if (item) {
      try {
        if (item.getState() === 'progressing' || item.getState() === 'interrupted') {
          item.cancel();
        }
      } catch {
        // Ignore cancel errors
      }
    }

    safeUnlink(tmpPath);
  }

  public closeAndCancel(): void {
    this.closingByCancel = true;
    this.detachDownloadListener();
    this.cancelActiveDownload();

    const targetWin = this.win;
    this.win = null;
    if (targetWin && !targetWin.isDestroyed()) {
      try {
        targetWin.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  public open(options: OpenMapHubOptions): void {
    if (this.isOpen()) {
      this.focus();
      return;
    }

    this.detachDownloadListener();
    this.cancelActiveDownload();
    this.completedInstall = false;
    this.closingByCancel = false;

    const { parentWindow, initialUrl, paths, onStateChange, onInstalled, icon } = options;
    const validParent =
      parentWindow && !parentWindow.isDestroyed() ? parentWindow : undefined;

    if (!isHttpsUrl(initialUrl)) {
      const errMsg = 'Apenas URLs HTTPS seguros são permitidos no Centro de Mapas.';
      onStateChange({
        status: 'error',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: errMsg,
        error: errMsg,
      });
      return;
    }

    const win = new BrowserWindow({
      width: 1140,
      height: 760,
      minWidth: 900,
      minHeight: 600,
      parent: validParent,
      backgroundColor: '#0B0D12',
      title: DEFAULT_HUB_TITLE,
      autoHideMenuBar: true,
      ...(icon ? { icon } : {}),
      webPreferences: {
        partition: MAP_HUB_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.win = win;

    // Keep our status title visible instead of letting external pages overwrite it
    win.on('page-title-updated', (event) => {
      event.preventDefault();
    });

    // Enforce HTTPS-only navigation inside the integrated Map Hub window
    win.webContents.on('will-navigate', (event, url) => {
      if (!isHttpsUrl(url)) {
        event.preventDefault();
      }
    });

    win.webContents.on('will-redirect', (event, url) => {
      if (!isHttpsUrl(url)) {
        event.preventDefault();
      }
    });

    // Keep ALL navigation inside the integrated Launcher window (HTTPS only, never spawn external browser)
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (isHttpsUrl(url) && !win.isDestroyed()) {
        void win.loadURL(url).catch(() => {
          // Ignore navigation errors when aborted or window closed
        });
      }
      return { action: 'deny' };
    });

    const hubSession = win.webContents.session;
    const handleWillDownload: WillDownloadHandler = (_event, item) => {
      if (!this.win || this.win !== win || win.isDestroyed()) {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        return;
      }

      // Enforce HTTPS on the entire download URL redirect chain
      const urlChain = item.getURLChain();
      const urlsToCheck = urlChain.length > 0 ? urlChain : [item.getURL()];
      if (urlsToCheck.length === 0 || !urlsToCheck.every((u) => isHttpsUrl(u))) {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        const errMsg =
          'Transferência bloqueada: apenas ligações HTTPS seguras são permitidas no Centro de Mapas.';
        onStateChange({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: errMsg,
          error: errMsg,
        });
        return;
      }

      const initialTotal = item.getTotalBytes();
      if (initialTotal > MAX_MAP_DOWNLOAD_BYTES) {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        const errMsg =
          'Transferência bloqueada: o ficheiro excede o limite máximo permitido de 3 GB.';
        onStateChange({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: errMsg,
          error: errMsg,
        });
        return;
      }

      // Cancel any previous in-flight download before starting the newly clicked one
      if (this.activeDownloadItem && this.activeDownloadItem !== item) {
        this.cancelActiveDownload();
      }

      const safeName = sanitizeDownloadFileName(item.getFilename());
      if (safeName.toLowerCase() === 'nohesi.zip') {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        const errMsg =
          'O ficheiro NoHesi.zip é reservado ao mod principal e não pode ser instalado como mapa.';
        onStateChange({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: errMsg,
          error: errMsg,
        });
        return;
      }

      let downloadHost = '';
      try {
        downloadHost = new URL(urlsToCheck[urlsToCheck.length - 1]).hostname;
      } catch {
        downloadHost = '';
      }

      const dlDir = getMapDownloadStagingDir();
      try {
        fs.mkdirSync(dlDir, { recursive: true });
      } catch {
        // Proceed; Electron will report failure via interrupted state if dir cannot be created
      }

      const tmpPath = path.join(dlDir, `${safeName}.${Date.now()}.tmp`);
      const finalPath = path.join(dlDir, safeName);

      this.activeDownloadItem = item;
      this.activeTmpPath = tmpPath;
      item.setSavePath(tmpPath);

      onStateChange({
        status: 'downloading',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: initialTotal,
        message: `A transferir ${safeName}...`,
      });
      if (!win.isDestroyed()) {
        win.setTitle(`A transferir ${safeName} (0%) — Centro de Mapas NoHesi`);
      }

      let lastEmitAt = 0;
      let rejectedForSize = false;

      item.on('updated', (_ev, state) => {
        if (this.activeDownloadItem !== item || this.closingByCancel) return;
        if (state !== 'progressing' || item.isPaused()) return;

        const receivedBytes = item.getReceivedBytes();
        const totalBytes = item.getTotalBytes();

        if (receivedBytes > MAX_MAP_DOWNLOAD_BYTES || totalBytes > MAX_MAP_DOWNLOAD_BYTES) {
          rejectedForSize = true;
          this.cancelActiveDownload();
          const errMsg =
            'Transferência cancelada: o ficheiro excedeu o limite máximo permitido de 3 GB.';
          onStateChange({
            status: 'error',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: errMsg,
            error: errMsg,
          });
          if (!win.isDestroyed()) {
            win.setTitle(DEFAULT_HUB_TITLE);
          }
          return;
        }

        const now = Date.now();
        if (now - lastEmitAt < PROGRESS_THROTTLE_MS) return;
        lastEmitAt = now;

        const percent =
          totalBytes > 0
            ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100))
            : 0;

        const progressLabel =
          totalBytes > 0
            ? `${percent}% (${formatMegabytes(receivedBytes)} / ${formatMegabytes(totalBytes)})`
            : formatMegabytes(receivedBytes);

        onStateChange({
          status: 'downloading',
          percent,
          downloadedBytes: receivedBytes,
          totalBytes,
          message: `A transferir ${safeName} — ${progressLabel}...`,
        });

        if (!win.isDestroyed()) {
          win.setTitle(`A transferir ${safeName} (${progressLabel}) — Centro de Mapas NoHesi`);
        }
      });

      item.once('done', (_ev, state) => {
        const isCurrentDownload = this.activeDownloadItem === item;
        if (isCurrentDownload) {
          this.activeDownloadItem = null;
          this.activeTmpPath = null;
        }

        if (rejectedForSize) {
          safeUnlink(tmpPath);
          return;
        }

        if (state === 'completed') {
          if (this.closingByCancel || !isCurrentDownload) {
            safeUnlink(tmpPath);
            return;
          }

          const totalBytes = item.getReceivedBytes() || item.getTotalBytes();
          onStateChange({
            status: 'installing',
            percent: 100,
            downloadedBytes: totalBytes,
            totalBytes,
            message: 'A validar o ficheiro transferido...',
          });

          if (!win.isDestroyed()) {
            win.setTitle('A validar mapa... — Centro de Mapas NoHesi');
          }

          void (async () => {
            try {
              if (this.closingByCancel) {
                return;
              }

              const diskStat = fs.statSync(tmpPath);
              if (diskStat.size > MAX_MAP_DOWNLOAD_BYTES) {
                throw new Error('O ficheiro transferido excede o limite máximo permitido de 3 GB.');
              }

              safeUnlink(finalPath);
              fs.renameSync(tmpPath, finalPath);

              const inspected = inspectMapZip(finalPath);
              if (this.closingByCancel) {
                return;
              }

              if (!inspected.ok || !inspected.map) {
                const errMsg =
                  inspected.error ||
                  'O ficheiro transferido não parece ser um mapa BeamNG (.zip). Tenta o link principal do mapa.';
                onStateChange({
                  status: 'error',
                  percent: 0,
                  downloadedBytes: 0,
                  totalBytes: 0,
                  message: errMsg,
                  error: errMsg,
                });
                if (!win.isDestroyed()) {
                  win.setTitle(DEFAULT_HUB_TITLE);
                }
                return;
              }

              const detailLines = [
                `Mapa detetado: ${inspected.map.title} (${inspected.map.id})`,
                `Tamanho: ${formatMegabytes(diskStat.size)}`,
              ];
              if (downloadHost) {
                detailLines.push(`Origem HTTPS: ${downloadHost}`);
              }
              if (!inspected.map.isShutoko) {
                detailLines.push(
                  'Aviso: este ficheiro não parece ser o Shutoko Expressway. Confirma que confias na origem antes de instalar.'
                );
              }

              const dialogOwner =
                !win.isDestroyed()
                  ? win
                  : validParent && !validParent.isDestroyed()
                    ? validParent
                    : undefined;

              const confirmOptions: Electron.MessageBoxOptions = {
                type: 'question',
                buttons: ['Instalar Mapa', 'Cancelar'],
                defaultId: 0,
                cancelId: 1,
                noLink: true,
                title: 'Confirmar Instalação de Mapa',
                message: `Instalar mapa descarregado "${safeName}" no BeamNG e BeamMP?`,
                detail: detailLines.join('\n'),
              };

              const confirmResult = dialogOwner
                ? await dialog.showMessageBox(dialogOwner, confirmOptions)
                : await dialog.showMessageBox(confirmOptions);

              if (this.closingByCancel) {
                return;
              }

              if (confirmResult.response !== 0) {
                if (this.isOpen()) {
                  if (!win.isDestroyed()) {
                    win.setTitle(DEFAULT_HUB_TITLE);
                  }
                  onStateChange({
                    status: 'browsing-hub',
                    percent: 0,
                    downloadedBytes: 0,
                    totalBytes: 0,
                    message: BROWSING_HUB_MESSAGE,
                  });
                } else {
                  onStateChange({
                    status: 'idle',
                    percent: 0,
                    downloadedBytes: 0,
                    totalBytes: 0,
                    message: '',
                  });
                }
                return;
              }

              onStateChange({
                status: 'installing',
                percent: 100,
                downloadedBytes: diskStat.size,
                totalBytes: diskStat.size,
                message: `A instalar ${inspected.map.title} no Servidor e no BeamNG...`,
              });
              if (!win.isDestroyed()) {
                win.setTitle('A instalar o mapa... — Centro de Mapas NoHesi');
              }

              // Clean up stale / timestamped duplicate zips for the same map ID before copying
              removeStaleMapCopiesForId(inspected.map.id, safeName, paths);

              const res = importMapZip(finalPath, paths);
              if (this.closingByCancel) {
                return;
              }

              if (res.ok && res.map) {
                this.completedInstall = true;
                try {
                  onInstalled(res.map);
                } catch {
                  // Never propagate consumer callback errors
                }

                onStateChange({
                  status: 'done',
                  percent: 100,
                  downloadedBytes: diskStat.size,
                  totalBytes: diskStat.size,
                  message: `${res.map.title} instalado com sucesso!`,
                  installedMap: res.map,
                });

                if (!win.isDestroyed()) {
                  win.close();
                }
              } else {
                const errMsg =
                  res.error ||
                  'O ficheiro transferido não parece ser um mapa BeamNG (.zip). Tenta o link principal do mapa.';
                onStateChange({
                  status: 'error',
                  percent: 0,
                  downloadedBytes: 0,
                  totalBytes: 0,
                  message: errMsg,
                  error: errMsg,
                });
                if (!win.isDestroyed()) {
                  win.setTitle(DEFAULT_HUB_TITLE);
                }
              }
            } catch (err) {
              if (this.closingByCancel) {
                return;
              }
              const errMsg =
                err instanceof Error && err.message
                  ? `Falha ao processar o ficheiro transferido: ${err.message}`
                  : 'O ficheiro transferido não parece ser um mapa BeamNG (.zip). Tenta o link principal do mapa.';
              onStateChange({
                status: 'error',
                percent: 0,
                downloadedBytes: 0,
                totalBytes: 0,
                message: errMsg,
                error: errMsg,
              });
              if (!win.isDestroyed()) {
                win.setTitle(DEFAULT_HUB_TITLE);
              }
            } finally {
              safeUnlink(tmpPath);
              safeUnlink(finalPath);
            }
          })();
          return;
        }

        safeUnlink(tmpPath);

        if (!isCurrentDownload || this.closingByCancel || this.completedInstall) {
          return;
        }

        if (state === 'cancelled') {
          if (this.isOpen()) {
            if (!win.isDestroyed()) {
              win.setTitle(DEFAULT_HUB_TITLE);
            }
            onStateChange({
              status: 'browsing-hub',
              percent: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              message: BROWSING_HUB_MESSAGE,
            });
          } else {
            onStateChange({
              status: 'idle',
              percent: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              message: '',
            });
          }
          return;
        }

        // state === 'interrupted'
        const errMsg =
          'A transferência do mapa foi interrompida. Tenta clicar novamente no link de download.';
        onStateChange({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: errMsg,
          error: errMsg,
        });
        if (!win.isDestroyed()) {
          win.setTitle(DEFAULT_HUB_TITLE);
        }
      });
    };

    this.activeSession = hubSession;
    this.activeDownloadHandler = handleWillDownload;
    hubSession.on('will-download', handleWillDownload);

    onStateChange({
      status: 'browsing-hub',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      message: BROWSING_HUB_MESSAGE,
    });

    win.on('closed', () => {
      if (this.win === win) {
        this.win = null;
      }
      this.detachDownloadListener();
      this.cancelActiveDownload();

      if (!this.completedInstall && !this.closingByCancel) {
        onStateChange({
          status: 'idle',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: '',
        });
      }
    });

    void win.loadURL(initialUrl).catch(() => {
      // Ignore load errors if user closes window immediately
    });
  }
}
