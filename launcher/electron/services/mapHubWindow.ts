import crypto from 'crypto';
import { app, BrowserWindow, dialog } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
  InstalledMapInfo,
  MapInstallState,
} from '../../src/types/ipc';
import {
  guardWindowsReservedName,
  isBeamNGRunning,
  isPublicHttpsUrl,
} from './detector';
import { importMapZip, inspectMapZip, removeStaleMapCopiesForId } from './mapManager';

const MAP_HUB_PARTITION = 'persist:nohesi-map-hub';
const DEFAULT_HUB_TITLE =
  'Centro de Mapas NoHesi — Clica no download do Shutoko (instala automaticamente)';
const BROWSING_HUB_MESSAGE =
  'Clica no link de download na janela do Centro de Mapas — o Launcher instala tudo sozinho!';
const PROGRESS_THROTTLE_MS = 120;
const MAX_MAP_DOWNLOAD_BYTES = 3 * 1024 * 1024 * 1024; // 3 GB cap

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

const ALLOWED_MAP_POPUP_DOMAINS = [
  'beamng.com',
  'github.com',
  'githubusercontent.com',
  'drive.google.com',
  'googleusercontent.com',
  'mega.nz',
  'mediafire.com',
  'modsfire.com',
  'sharemods.com',
  'modland.net',
  'nexusmods.com',
  'patreon.com',
];

export interface OpenMapHubOptions {
  parentWindow?: BrowserWindow | null;
  initialUrl: string;
  paths?: AppPaths;
  getPaths?: () => AppPaths;
  onStateChange: (patch: Partial<MapInstallState>) => void;
  onInstalled: (map: InstalledMapInfo) => void;
  icon?: Electron.NativeImage | string;
}

type WillDownloadHandler = (
  event: Electron.Event,
  item: Electron.DownloadItem,
  webContents: Electron.WebContents
) => void;

function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function hostMatchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function isAllowedPopupTarget(targetUrl: string, currentUrl: string): boolean {
  if (!isPublicHttpsUrl(targetUrl)) return false;
  const targetHost = extractHostname(targetUrl);
  if (!targetHost) return false;

  const currentHost = extractHostname(currentUrl);
  if (currentHost && targetHost === currentHost) {
    return true;
  }

  return ALLOWED_MAP_POPUP_DOMAINS.some((domain) => hostMatchesDomain(targetHost, domain));
}

function formatHubTitle(baseTitle: string, currentUrl: string): string {
  const host = extractHostname(currentUrl);
  return host ? `[${host}] ${baseTitle}` : baseTitle;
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
  return guardWindowsReservedName(base, 'shutoko_expressway.zip', 120);
}

function safeRemoveDir(dirPath: string | null): void {
  if (!dirPath) return;
  try {
    if (fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true });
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
 * Manages the integrated Electron Map Hub child window with session permission denial,
 * public-HTTPS enforcement, ad-popup blocking, pause-before-confirm downloads, and
 * automatic `will-download` installation into BeamNG & BeamMP Server.
 */
export class MapHubWindowController {
  private win: BrowserWindow | null = null;
  private activeSession: Electron.Session | null = null;
  private activeDownloadHandler: WillDownloadHandler | null = null;
  private activeDownloadItem: Electron.DownloadItem | null = null;
  private activeRunDir: string | null = null;
  private isConfirmDialogOpen = false;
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
    const runDir = this.activeRunDir;
    this.activeDownloadItem = null;
    this.activeRunDir = null;

    if (item) {
      try {
        if (item.getState() === 'progressing' || item.getState() === 'interrupted') {
          item.cancel();
        }
      } catch {
        // Ignore cancel errors
      }
    }

    safeRemoveDir(runDir);
  }

  public closeAndCancel(): void {
    this.closingByCancel = true;
    this.isConfirmDialogOpen = false;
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
    this.isConfirmDialogOpen = false;

    const { parentWindow, initialUrl, onStateChange, onInstalled, icon } = options;
    const resolvePaths = (): AppPaths =>
      options.getPaths
        ? options.getPaths()
        : options.paths || {
            beamngInstallDir: '',
            beamngUserDir: '',
            beammpLauncherExe: '',
            beammpServerExe: '',
          };

    const validParent =
      parentWindow && !parentWindow.isDestroyed() ? parentWindow : undefined;

    if (!isPublicHttpsUrl(initialUrl)) {
      const errMsg =
        'Apenas URLs HTTPS públicos e seguros são permitidos no Centro de Mapas.';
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
      backgroundColor: '#07090D',
      title: formatHubTitle(DEFAULT_HUB_TITLE, initialUrl),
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

    const updateTitleForCurrentUrl = (label = DEFAULT_HUB_TITLE) => {
      if (win.isDestroyed()) return;
      try {
        win.setTitle(formatHubTitle(label, win.webContents.getURL() || initialUrl));
      } catch {
        // Ignore title update errors
      }
    };

    // Keep our status title (with live [hostname]) visible instead of letting external pages spoof it
    win.on('page-title-updated', (event) => {
      event.preventDefault();
    });

    win.webContents.on('did-navigate', (_ev, url) => {
      if (!win.isDestroyed() && !this.activeDownloadItem) {
        win.setTitle(formatHubTitle(DEFAULT_HUB_TITLE, url));
      }
    });

    win.webContents.on('did-navigate-in-page', (_ev, url) => {
      if (!win.isDestroyed() && !this.activeDownloadItem) {
        win.setTitle(formatHubTitle(DEFAULT_HUB_TITLE, url));
      }
    });

    // Defense-in-depth: block webview attachment
    win.webContents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });

    // Enforce public HTTPS-only navigation inside the integrated Map Hub window
    win.webContents.on('will-navigate', (event, url) => {
      if (!isPublicHttpsUrl(url)) {
        event.preventDefault();
      }
    });

    win.webContents.on('will-redirect', (event, url) => {
      if (!isPublicHttpsUrl(url)) {
        event.preventDefault();
      }
    });

    // Only follow user-initiated popups to trusted hub/file-host domains; block ad popups
    win.webContents.setWindowOpenHandler(({ url, disposition }) => {
      const userInitiated = disposition === 'foreground-tab' || disposition === 'new-window';
      if (
        userInitiated &&
        !win.isDestroyed() &&
        isAllowedPopupTarget(url, win.webContents.getURL() || initialUrl)
      ) {
        void win.loadURL(url).catch(() => {
          // Ignore navigation errors when aborted or window closed
        });
      }
      return { action: 'deny' };
    });

    const hubSession = win.webContents.session;
    // Deny ALL browser web permissions (notifications, clipboard, media, geolocation, USB/HID, etc.)
    hubSession.setPermissionRequestHandler((_wc, _permission, callback) => {
      callback(false);
    });
    hubSession.setPermissionCheckHandler(() => false);

    const handleWillDownload: WillDownloadHandler = (_event, item) => {
      if (!this.win || this.win !== win || win.isDestroyed() || this.closingByCancel) {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        return;
      }

      // Serialize downloads while a confirmation dialog is already open
      if (this.isConfirmDialogOpen) {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        return;
      }

      // Enforce public HTTPS on the entire download URL redirect chain
      const urlChain = item.getURLChain();
      const urlsToCheck = urlChain.length > 0 ? urlChain : [item.getURL()];
      if (urlsToCheck.length === 0 || !urlsToCheck.every((u) => isPublicHttpsUrl(u))) {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        const errMsg =
          'Transferência bloqueada: apenas ligações HTTPS públicas e seguras são permitidas no Centro de Mapas.';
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

      const safeName = sanitizeDownloadFileName(item.getFilename());
      const lowerSafeName = safeName.toLowerCase();
      const ext = path.extname(lowerSafeName);

      if (BLOCKED_EXTENSIONS.has(ext)) {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        const errMsg = `Transferência bloqueada por segurança: ficheiros ${ext} não são mapas do BeamNG (.zip).`;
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
          // ignore
        }
        const errMsg =
          'Os ficheiros NoHesi.zip e BeamMP*.zip são reservados e não podem ser instalados como mapa.';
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

      if (ext && ext !== '.zip') {
        try {
          item.cancel();
        } catch {
          // ignore
        }
        const errMsg = `Formato "${ext}" não suportado: apenas ficheiros de mapa .zip são aceites.`;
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

      const finalZipName = ext === '.zip' ? safeName : `${safeName}.zip`;

      // Cancel any previous in-flight download before handling the newly clicked one
      if (this.activeDownloadItem && this.activeDownloadItem !== item) {
        this.cancelActiveDownload();
      }

      const downloadHost = extractHostname(urlsToCheck[urlsToCheck.length - 1]);
      const baseDlDir = getMapDownloadStagingDir();
      const runDir = path.join(
        baseDlDir,
        `dl-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
      );
      try {
        fs.mkdirSync(runDir, { recursive: true });
      } catch {
        // Proceed; Electron reports interrupted if directory cannot be created
      }

      const tmpPath = path.join(runDir, `${finalZipName}.tmp`);
      const finalPath = path.join(runDir, finalZipName);

      this.activeDownloadItem = item;
      this.activeRunDir = runDir;
      item.setSavePath(tmpPath);
      item.pause();

      let confirmed = false;
      let doneStateBeforeConfirm: 'completed' | 'cancelled' | 'interrupted' | null = null;
      let rejectedByUser = false;
      let rejectedForSize = false;
      let lastEmitAt = 0;

      const runInstallPipeline = async (): Promise<void> => {
        if (this.closingByCancel || rejectedByUser || rejectedForSize) {
          safeRemoveDir(runDir);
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
        updateTitleForCurrentUrl('A validar mapa... — Centro de Mapas NoHesi');

        try {
          if (this.closingByCancel) return;

          const diskStat = fs.statSync(tmpPath);
          if (diskStat.size > MAX_MAP_DOWNLOAD_BYTES) {
            throw new Error('O ficheiro transferido excede o limite máximo permitido de 3 GB.');
          }

          fs.renameSync(tmpPath, finalPath);

          const inspected = inspectMapZip(finalPath);
          if (this.closingByCancel) return;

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
            updateTitleForCurrentUrl();
            return;
          }

          onStateChange({
            status: 'installing',
            percent: 100,
            downloadedBytes: diskStat.size,
            totalBytes: diskStat.size,
            message: `A instalar ${inspected.map.title} no Servidor e no BeamNG...`,
          });
          updateTitleForCurrentUrl('A instalar o mapa... — Centro de Mapas NoHesi');

          const livePaths = resolvePaths();
          removeStaleMapCopiesForId(inspected.map.id, finalZipName, livePaths);

          const res = await importMapZip(finalPath, livePaths);
          if (this.closingByCancel) return;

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
            updateTitleForCurrentUrl();
          }
        } catch (err) {
          if (this.closingByCancel) return;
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
          updateTitleForCurrentUrl();
        } finally {
          if (this.activeRunDir === runDir) {
            this.activeRunDir = null;
          }
          safeRemoveDir(runDir);
        }
      };

      item.on('updated', (_ev, state) => {
        if (this.activeDownloadItem !== item || this.closingByCancel || rejectedByUser) return;
        if (!confirmed || state !== 'progressing' || item.isPaused()) return;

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
          updateTitleForCurrentUrl();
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

        updateTitleForCurrentUrl(
          `A transferir ${finalZipName} (${progressLabel}) — Centro de Mapas NoHesi`
        );
      });

      item.once('done', (_ev, state) => {
        const isCurrentDownload = this.activeDownloadItem === item;
        if (isCurrentDownload) {
          this.activeDownloadItem = null;
          if (confirmed || state !== 'completed') {
            if (this.activeRunDir === runDir) {
              this.activeRunDir = null;
            }
          }
        }

        if (rejectedForSize || rejectedByUser) {
          safeRemoveDir(runDir);
          return;
        }

        if (state === 'completed') {
          if (this.closingByCancel || !isCurrentDownload) {
            safeRemoveDir(runDir);
            return;
          }

          if (!confirmed) {
            doneStateBeforeConfirm = 'completed';
            return;
          }

          void runInstallPipeline();
          return;
        }

        safeRemoveDir(runDir);

        if (!isCurrentDownload || this.closingByCancel || this.completedInstall) {
          return;
        }

        if (!confirmed) {
          doneStateBeforeConfirm = state === 'cancelled' ? 'cancelled' : 'interrupted';
          return;
        }

        if (state === 'cancelled') {
          if (this.isOpen()) {
            updateTitleForCurrentUrl();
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
        updateTitleForCurrentUrl();
      });

      // Ask the user to confirm BEFORE resuming download (matching carPackHubWindow safety flow)
      this.isConfirmDialogOpen = true;
      void (async () => {
        try {
          const sizeLabel =
            initialTotal > 0 ? formatMegabytes(initialTotal) : 'Desconhecido (máx. 3.0 GB)';
          const detailLines = [
            `Ficheiro: ${finalZipName}`,
            `Tamanho: ${sizeLabel}`,
          ];
          if (downloadHost) {
            detailLines.push(`Origem HTTPS: ${downloadHost}`);
          }
          if (isBeamNGRunning()) {
            detailLines.push(
              'AVISO: O BeamNG.drive está aberto — fecha o jogo antes de concluir a instalação para que o mapa possa ser copiado para mods/.'
            );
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
            title: 'Confirmar Transferência de Mapa',
            message: 'Queres transferir e instalar este mapa no BeamNG e no teu Servidor BeamMP?',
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
            safeRemoveDir(runDir);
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
              safeRemoveDir(runDir);
            }

            if (this.isOpen()) {
              updateTitleForCurrentUrl();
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
            if (this.activeRunDir === runDir) {
              this.activeRunDir = null;
            }
            void runInstallPipeline();
            return;
          }

          if (doneStateBeforeConfirm === 'interrupted') {
            safeRemoveDir(runDir);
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
            updateTitleForCurrentUrl();
            return;
          }

          if (doneStateBeforeConfirm === 'cancelled') {
            safeRemoveDir(runDir);
            if (this.isOpen()) {
              updateTitleForCurrentUrl();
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
            safeRemoveDir(runDir);
            return;
          }

          onStateChange({
            status: 'downloading',
            percent: 0,
            downloadedBytes: item.getReceivedBytes(),
            totalBytes: item.getTotalBytes(),
            message: `A transferir ${finalZipName}...`,
          });
          updateTitleForCurrentUrl(`A transferir ${finalZipName} (0%) — Centro de Mapas NoHesi`);

          try {
            if (item.getState() === 'progressing' && item.isPaused()) {
              item.resume();
            } else if (item.getState() === 'interrupted' && item.canResume()) {
              item.resume();
            } else if (item.getState() === 'interrupted') {
              this.activeDownloadItem = null;
              if (this.activeRunDir === runDir) {
                this.activeRunDir = null;
              }
              safeRemoveDir(runDir);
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
              updateTitleForCurrentUrl();
            }
          } catch {
            // Ignore resume errors; Electron emits interrupted/done if failed
          }
        } finally {
          this.isConfirmDialogOpen = false;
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
      const wasAlreadyCancelling = this.closingByCancel;
      // Mark closed windows as cancelled so in-flight dialogs/async installs never execute afterward
      if (!this.completedInstall) {
        this.closingByCancel = true;
      }
      this.isConfirmDialogOpen = false;
      if (this.win === win) {
        this.win = null;
      }
      this.detachDownloadListener();
      this.cancelActiveDownload();

      if (!this.completedInstall && !wasAlreadyCancelling) {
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
