import { app, BrowserWindow, dialog } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
  CarPackInstallState,
  InstalledCarPackInfo,
} from '../../src/types/ipc';
import { importCarPackZip } from './carPackManager';

const CAR_PACK_HUB_PARTITION = 'persist:nohesi-carpack-hub';
const DEFAULT_HUB_TITLE =
  'Centro de Car Packs NoHesi — Clica no download (instala automaticamente)';
const BROWSING_HUB_MESSAGE =
  'Clica no link de download na janela do Centro de Car Packs — o Launcher instala tudo no BeamNG e no Servidor!';
const PROGRESS_THROTTLE_MS = 120;
const MAX_CARPACK_DOWNLOAD_BYTES = 3 * 1024 * 1024 * 1024; // 3 GB cap

const BLOCKED_EXTENSIONS = new Set([
  '.exe',
  '.msi',
  '.bat',
  '.cmd',
  '.ps1',
  '.vbs',
  '.scr',
  '.com',
  '.dll',
  '.apk',
  '.dmg',
  '.jar',
]);

const BEAMMP_ZIP_REGEX = /^beammp.*\.zip$/i;
const ALLOWED_CARPACK_EXTENSIONS = new Set(['.zip', '.rar', '.7z']);

export interface OpenCarPackHubOptions {
  parentWindow?: BrowserWindow | null;
  initialUrl: string;
  title?: string;
  paths: AppPaths;
  onStateChange: (patch: Partial<CarPackInstallState>) => void;
  onInstalled: (packs: InstalledCarPackInfo[]) => void;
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

function getCarPackDownloadStagingDir(): string {
  try {
    if (app?.getPath) {
      return path.join(app.getPath('userData'), 'carpack-downloads');
    }
  } catch {
    // Fallback outside Electron runtime
  }
  return path.join(os.tmpdir(), 'nohesi-carpack-dl');
}

function sanitizeDownloadFileName(rawName: string | undefined): string {
  const base = path
    .basename(String(rawName ?? ''))
    .replace(/^\d{10,14}-/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim();

  if (!base || base === '.' || base === '..') {
    return 'car_pack.zip';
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
 * Manages the integrated Electron Car Pack Hub child window (Modland -> ShareMods/ModsFire)
 * with HTTPS-only enforcement, native user confirmation, and automatic `will-download`
 * installation into both BeamNG `mods/` and BeamMP Server `Resources/Client/`.
 */
export class CarPackHubWindowController {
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

  public open(options: OpenCarPackHubOptions): void {
    if (this.isOpen()) {
      this.focus();
      return;
    }

    this.detachDownloadListener();
    this.cancelActiveDownload();
    this.completedInstall = false;
    this.closingByCancel = false;

    const { parentWindow, initialUrl, title, paths, onStateChange, onInstalled, icon } = options;
    const hubTitle = title?.trim() || DEFAULT_HUB_TITLE;
    const validParent =
      parentWindow && !parentWindow.isDestroyed() ? parentWindow : undefined;

    if (!isHttpsUrl(initialUrl)) {
      const errMsg = 'Apenas URLs HTTPS seguros são permitidos no Centro de Car Packs.';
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
      title: hubTitle,
      autoHideMenuBar: true,
      ...(icon ? { icon } : {}),
      webPreferences: {
        partition: CAR_PACK_HUB_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.win = win;

    // Preserve launcher status title instead of letting external sites overwrite it
    win.on('page-title-updated', (event) => {
      event.preventDefault();
    });

    // Enforce HTTPS-only navigation inside the integrated Car Pack Hub window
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

    // Keep Modland -> ShareMods/ModsFire popups inside the Launcher window (HTTPS only)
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
          // Ignore
        }
        return;
      }

      // Enforce HTTPS on the entire download redirect chain
      const urlChain = item.getURLChain();
      const urlsToCheck = urlChain.length > 0 ? urlChain : [item.getURL()];
      if (urlsToCheck.length === 0 || !urlsToCheck.every((u) => isHttpsUrl(u))) {
        try {
          item.cancel();
        } catch {
          // Ignore
        }
        const errMsg =
          'Transferência bloqueada: apenas ligações HTTPS seguras são permitidas no Centro de Car Packs.';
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
      if (initialTotal > MAX_CARPACK_DOWNLOAD_BYTES) {
        try {
          item.cancel();
        } catch {
          // Ignore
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

      const safeName = sanitizeDownloadFileName(item.getFilename());
      const lowerSafeName = safeName.toLowerCase();
      const ext = path.extname(lowerSafeName);

      if (BLOCKED_EXTENSIONS.has(ext)) {
        try {
          item.cancel();
        } catch {
          // Ignore
        }
        const errMsg = `Transferência bloqueada por segurança: ficheiros ${ext} não são Car Packs do BeamNG (.zip, .rar ou .7z).`;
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

      if (lowerSafeName === 'nohesi.zip' || BEAMMP_ZIP_REGEX.test(lowerSafeName)) {
        try {
          item.cancel();
        } catch {
          // Ignore
        }
        const errMsg =
          'Os ficheiros NoHesi.zip e BeamMP*.zip são reservados e não podem ser instalados como Car Pack.';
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

      if (ext && !ALLOWED_CARPACK_EXTENSIONS.has(ext)) {
        try {
          item.cancel();
        } catch {
          // Ignore
        }
        const errMsg = `Formato "${ext}" não suportado: apenas ficheiros .zip, .rar e .7z são aceites como Car Packs.`;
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

      const finalZipName = ALLOWED_CARPACK_EXTENSIONS.has(ext) ? safeName : `${safeName}.zip`;

      // Cancel any previous in-flight download before handling the newly clicked one
      if (this.activeDownloadItem && this.activeDownloadItem !== item) {
        this.cancelActiveDownload();
      }

      let downloadHost = '';
      try {
        downloadHost = new URL(urlsToCheck[urlsToCheck.length - 1]).hostname;
      } catch {
        downloadHost = '';
      }

      const dlDir = getCarPackDownloadStagingDir();
      try {
        fs.mkdirSync(dlDir, { recursive: true });
      } catch {
        // Proceed; Electron reports interrupted if directory cannot be created
      }

      const tmpPath = path.join(dlDir, `${finalZipName}.${Date.now()}.tmp`);
      const finalPath = path.join(dlDir, finalZipName);

      this.activeDownloadItem = item;
      this.activeTmpPath = tmpPath;
      item.setSavePath(tmpPath);
      item.pause();

      let confirmed = false;
      let doneStateBeforeConfirm: 'completed' | 'cancelled' | 'interrupted' | null = null;
      let rejectedByUser = false;
      let rejectedForSize = false;
      let lastEmitAt = 0;

      const runInstallPipeline = (): void => {
        if (this.closingByCancel || rejectedByUser || rejectedForSize) {
          safeUnlink(tmpPath);
          safeUnlink(finalPath);
          return;
        }

        const totalBytes = item.getReceivedBytes() || item.getTotalBytes();
        onStateChange({
          status: 'installing',
          percent: 100,
          downloadedBytes: totalBytes,
          totalBytes,
          message: `A validar e instalar ${finalZipName} no BeamNG e no Servidor...`,
        });
        if (!win.isDestroyed()) {
          win.setTitle(`A instalar ${finalZipName}... — Centro de Car Packs NoHesi`);
        }

        try {
          const diskStat = fs.statSync(tmpPath);
          if (diskStat.size > MAX_CARPACK_DOWNLOAD_BYTES) {
            throw new Error('O ficheiro transferido excede o limite máximo permitido de 3 GB.');
          }

          safeUnlink(finalPath);
          fs.renameSync(tmpPath, finalPath);

          const res = importCarPackZip(finalPath, paths);
          if (this.closingByCancel) {
            return;
          }

          if (res.ok && res.packs.length > 0) {
            this.completedInstall = true;
            try {
              onInstalled(res.packs);
            } catch {
              // Never propagate consumer callback errors
            }

            const totalVehicles = res.packs.reduce((sum, p) => sum + p.vehicleCount, 0);
            const summaryLabel =
              res.packs.length === 1
                ? `${res.packs[0].title} (${totalVehicles} ${totalVehicles === 1 ? 'carro' : 'carros'}) instalado com sucesso!`
                : `${res.packs.length} Car Packs (${totalVehicles} carros) instalados com sucesso!`;

            onStateChange({
              status: 'done',
              percent: 100,
              downloadedBytes: diskStat.size,
              totalBytes: diskStat.size,
              message: summaryLabel,
              installedPacks: res.packs,
            });

            if (!win.isDestroyed()) {
              win.close();
            }
          } else {
            const errMsg =
              res.error ||
              'O ficheiro transferido não parece ser um Car Pack válido do BeamNG (.zip).';
            onStateChange({
              status: 'error',
              percent: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              message: errMsg,
              error: errMsg,
            });
            if (!win.isDestroyed()) {
              win.setTitle(hubTitle);
            }
          }
        } catch (err) {
          if (this.closingByCancel) {
            return;
          }
          const errMsg =
            err instanceof Error && err.message
              ? `Falha ao instalar o Car Pack transferido: ${err.message}`
              : 'O ficheiro transferido não parece ser um Car Pack válido do BeamNG (.zip).';
          onStateChange({
            status: 'error',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: errMsg,
            error: errMsg,
          });
          if (!win.isDestroyed()) {
            win.setTitle(hubTitle);
          }
        } finally {
          safeUnlink(tmpPath);
          safeUnlink(finalPath);
        }
      };

      item.on('updated', (_ev, state) => {
        if (this.activeDownloadItem !== item || this.closingByCancel || rejectedByUser) return;
        if (!confirmed || state !== 'progressing' || item.isPaused()) return;

        const receivedBytes = item.getReceivedBytes();
        const totalBytes = item.getTotalBytes();

        if (
          receivedBytes > MAX_CARPACK_DOWNLOAD_BYTES ||
          totalBytes > MAX_CARPACK_DOWNLOAD_BYTES
        ) {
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
            win.setTitle(hubTitle);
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
          message: `A transferir ${finalZipName} — ${progressLabel}...`,
        });

        if (!win.isDestroyed()) {
          win.setTitle(`A transferir ${finalZipName} (${progressLabel}) — Centro de Car Packs NoHesi`);
        }
      });

      item.once('done', (_ev, state) => {
        const isCurrentDownload = this.activeDownloadItem === item;
        if (isCurrentDownload) {
          this.activeDownloadItem = null;
          if (confirmed || state !== 'completed') {
            this.activeTmpPath = null;
          }
        }

        if (rejectedForSize || rejectedByUser) {
          safeUnlink(tmpPath);
          return;
        }

        if (state === 'completed') {
          if (this.closingByCancel || !isCurrentDownload) {
            safeUnlink(tmpPath);
            return;
          }

          if (!confirmed) {
            // Very small file finished before user dismissed the confirmation dialog
            doneStateBeforeConfirm = 'completed';
            return;
          }

          runInstallPipeline();
          return;
        }

        safeUnlink(tmpPath);

        if (!isCurrentDownload || this.closingByCancel || this.completedInstall) {
          return;
        }

        if (!confirmed) {
          doneStateBeforeConfirm = state === 'cancelled' ? 'cancelled' : 'interrupted';
          return;
        }

        if (state === 'cancelled') {
          if (this.isOpen()) {
            if (!win.isDestroyed()) {
              win.setTitle(hubTitle);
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
          'A transferência do Car Pack foi interrompida. Tenta clicar novamente no link de download.';
        onStateChange({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: errMsg,
          error: errMsg,
        });
        if (!win.isDestroyed()) {
          win.setTitle(hubTitle);
        }
      });

      // Ask the user to confirm before resuming the download
      void (async () => {
        const sizeLabel =
          initialTotal > 0 ? formatMegabytes(initialTotal) : 'Desconhecido (máx. 3.0 GB)';
        const detailLines = [
          `Ficheiro: ${finalZipName}`,
          `Tamanho: ${sizeLabel}`,
        ];
        if (downloadHost) {
          detailLines.push(`Origem HTTPS: ${downloadHost}`);
        }

        const dialogOwner = !win.isDestroyed()
          ? win
          : validParent && !validParent.isDestroyed()
            ? validParent
            : undefined;

        const confirmOptions: Electron.MessageBoxOptions = {
          type: 'question',
          buttons: ['Transferir e Instalar', 'Cancelar'],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
          title: 'Confirmar Transferência de Car Pack',
          message: 'Queres transferir e instalar este Car Pack no BeamNG e no teu Servidor BeamMP?',
          detail: detailLines.join('\n'),
        };

        let confirmResponse = 1;
        try {
          const confirmResult = dialogOwner
            ? await dialog.showMessageBox(dialogOwner, confirmOptions)
            : await dialog.showMessageBox(confirmOptions);
          confirmResponse = confirmResult.response;
        } catch {
          confirmResponse = 1;
        }

        if (this.closingByCancel) {
          rejectedByUser = true;
          safeUnlink(tmpPath);
          return;
        }

        if (confirmResponse !== 0) {
          rejectedByUser = true;
          if (this.activeDownloadItem === item) {
            this.cancelActiveDownload();
          } else {
            try {
              if (item.getState() === 'progressing' || item.getState() === 'interrupted') {
                item.cancel();
              }
            } catch {
              // Ignore
            }
            safeUnlink(tmpPath);
          }

          if (this.isOpen()) {
            if (!win.isDestroyed()) {
              win.setTitle(hubTitle);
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

        confirmed = true;

        if (doneStateBeforeConfirm === 'completed') {
          if (this.activeTmpPath === tmpPath) {
            this.activeTmpPath = null;
          }
          runInstallPipeline();
          return;
        }

        if (doneStateBeforeConfirm === 'interrupted') {
          safeUnlink(tmpPath);
          const errMsg =
            'A ligação do download expirou antes da confirmação. Clica novamente no link de download.';
          onStateChange({
            status: 'error',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: errMsg,
            error: errMsg,
          });
          if (!win.isDestroyed()) {
            win.setTitle(hubTitle);
          }
          return;
        }

        if (doneStateBeforeConfirm === 'cancelled') {
          safeUnlink(tmpPath);
          if (this.isOpen()) {
            if (!win.isDestroyed()) {
              win.setTitle(hubTitle);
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

        if (this.activeDownloadItem !== item) {
          safeUnlink(tmpPath);
          return;
        }

        onStateChange({
          status: 'downloading',
          percent: 0,
          downloadedBytes: item.getReceivedBytes(),
          totalBytes: item.getTotalBytes(),
          message: `A transferir ${finalZipName}...`,
        });
        if (!win.isDestroyed()) {
          win.setTitle(`A transferir ${finalZipName} (0%) — Centro de Car Packs NoHesi`);
        }

        try {
          if (item.getState() === 'progressing' && item.isPaused()) {
            item.resume();
          } else if (item.getState() === 'interrupted' && item.canResume()) {
            item.resume();
          } else if (item.getState() === 'interrupted') {
            this.activeDownloadItem = null;
            this.activeTmpPath = null;
            safeUnlink(tmpPath);
            const errMsg =
              'A ligação do download expirou antes da confirmação. Clica novamente no link de download.';
            onStateChange({
              status: 'error',
              percent: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              message: errMsg,
              error: errMsg,
            });
            if (!win.isDestroyed()) {
              win.setTitle(hubTitle);
            }
          }
        } catch {
          // Ignore resume errors; Electron will emit interrupted/done if failed
        }
      })();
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
