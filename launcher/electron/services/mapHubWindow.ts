import { BrowserWindow } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
  InstalledMapInfo,
  MapInstallState,
} from '../../src/types/ipc';
import { importMapZip } from './mapManager';

const MAP_HUB_PARTITION = 'persist:nohesi-map-hub';
const DEFAULT_HUB_TITLE =
  'Centro de Mapas NoHesi — Clica no download do Shutoko (instala automaticamente)';
const BROWSING_HUB_MESSAGE =
  'Clica no link de download na janela do Centro de Mapas — o Launcher instala tudo sozinho!';
const PROGRESS_THROTTLE_MS = 120;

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

function sanitizeDownloadFileName(rawName: string | undefined): string {
  const base = path
    .basename(String(rawName ?? ''))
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

    // Keep ALL navigation inside the integrated Launcher window (never spawn Chrome/Edge)
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url) && !win.isDestroyed()) {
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

      // Cancel any previous in-flight download before starting the newly clicked one
      if (this.activeDownloadItem && this.activeDownloadItem !== item) {
        this.cancelActiveDownload();
      }

      const safeName = sanitizeDownloadFileName(item.getFilename());
      const dlDir = path.join(os.tmpdir(), 'nohesi-map-dl');
      try {
        fs.mkdirSync(dlDir, { recursive: true });
      } catch {
        // Proceed; Electron will report failure via interrupted state if dir cannot be created
      }

      const tmpPath = path.join(dlDir, `${Date.now()}-${safeName}.tmp`);
      const finalPath = tmpPath.replace(/\.tmp$/i, '');

      this.activeDownloadItem = item;
      this.activeTmpPath = tmpPath;
      item.setSavePath(tmpPath);

      const initialTotal = item.getTotalBytes();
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

      item.on('updated', (_ev, state) => {
        if (this.activeDownloadItem !== item || this.closingByCancel) return;
        if (state !== 'progressing' || item.isPaused()) return;

        const now = Date.now();
        if (now - lastEmitAt < PROGRESS_THROTTLE_MS) return;
        lastEmitAt = now;

        const receivedBytes = item.getReceivedBytes();
        const totalBytes = item.getTotalBytes();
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
            message: 'A validar e instalar o mapa no Servidor e no BeamNG...',
          });

          if (!win.isDestroyed()) {
            win.setTitle('A validar e instalar o mapa... — Centro de Mapas NoHesi');
          }

          setImmediate(() => {
            try {
              if (this.closingByCancel) {
                return;
              }

              safeUnlink(finalPath);
              fs.renameSync(tmpPath, finalPath);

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
                  downloadedBytes: totalBytes,
                  totalBytes,
                  message: 'Shutoko instalado automaticamente!',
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
          });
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
