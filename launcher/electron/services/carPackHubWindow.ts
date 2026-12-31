import crypto from 'crypto';
import { app, BrowserWindow, dialog } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
  CarPackInstallState,
  FeaturedCarPackId,
  InstalledCarPackInfo,
} from '../../src/types/ipc';
import { importCarPackZip } from './carPackManager';
import {
  guardWindowsReservedName,
  isBeamNGRunning,
  isPublicHttpsUrl,
} from './detector';

const CAR_PACK_HUB_PARTITION = 'persist:nohesi-carpack-hub';
const DEFAULT_HUB_TITLE =
  'Centro de Car Packs NoHesi — Clica no download (instala automaticamente)';
const BROWSING_HUB_MESSAGE =
  'Clica no link de download na janela do Centro de Car Packs — o Launcher instala tudo no BeamNG e no Servidor!';
const PROGRESS_THROTTLE_MS = 120;
const MAX_CARPACK_DOWNLOAD_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB cap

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

const ALLOWED_CARPACK_POPUP_DOMAINS = [
  'modland.net',
  'sharemods.com',
  'modsfire.com',
  'modsbase.com',
  'modshost.co',
  'workupload.com',
  'mediafire.com',
  'mega.nz',
  'drive.google.com',
  'googleusercontent.com',
  'github.com',
  'githubusercontent.com',
  'beamng.com',
];

export interface OpenCarPackHubOptions {
  parentWindow?: BrowserWindow | null;
  initialUrl: string;
  title?: string;
  packId?: FeaturedCarPackId;
  paths?: AppPaths;
  getPaths?: () => AppPaths;
  onStateChange: (patch: Partial<CarPackInstallState>) => void;
  onInstalled: (packs: InstalledCarPackInfo[]) => void;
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

  return ALLOWED_CARPACK_POPUP_DOMAINS.some((domain) => hostMatchesDomain(targetHost, domain));
}

function buildHubBaseTitle(packTitle?: string): string {
  const clean = typeof packTitle === 'string' ? packTitle.trim() : '';
  return clean ? `NoHesi Car Pack Hub · ${clean}` : DEFAULT_HUB_TITLE;
}

function formatHubTitle(baseTitle: string, currentUrl: string): string {
  const host = extractHostname(currentUrl);
  return host ? `[${host}] ${baseTitle}` : baseTitle;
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
  return guardWindowsReservedName(base, 'car_pack.zip', 120);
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
 * Manages the integrated Electron Car Pack Hub child window (Modland -> ShareMods/ModsFire)
 * with session permission denial, public-HTTPS enforcement, ad-popup blocking, native user
 * confirmation before download, and automatic async installation into BeamNG & BeamMP Server.
 */
export class CarPackHubWindowController {
  private win: BrowserWindow | null = null;
  private activeSession: Electron.Session | null = null;
  private activeDownloadHandler: WillDownloadHandler | null = null;
  private activeDownloadItem: Electron.DownloadItem | null = null;
  private activeRunDir: string | null = null;
  private isConfirmDialogOpen = false;
  private isInstalling = false;
  private completedInstall = false;
  private closingByCancel = false;
  private activePackId: FeaturedCarPackId | undefined = undefined;
  private activePackTitle: string | undefined = undefined;
  private activePackUrl: string | undefined = undefined;
  private currentHubTitle: string = DEFAULT_HUB_TITLE;
  private activeOnStateChange: ((patch: Partial<CarPackInstallState>) => void) | null = null;

  public isOpen(): boolean {
    return Boolean(this.win && !this.win.isDestroyed());
  }

  public isBusy(): boolean {
    return Boolean(this.activeDownloadItem || this.isConfirmDialogOpen || this.isInstalling);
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

  private emitState(patch: Partial<CarPackInstallState>): void {
    if (!this.activeOnStateChange) return;
    if (patch.status === 'idle') {
      this.activeOnStateChange({
        ...patch,
        activePackId: undefined,
        activePackTitle: undefined,
        activePackUrl: undefined,
      });
      return;
    }
    this.activeOnStateChange({
      activePackId: this.activePackId,
      activePackTitle: this.activePackTitle,
      activePackUrl: this.activePackUrl,
      ...patch,
    });
  }

  /**
   * Navigates an already-open Hub window to a new Car Pack URL if no download/confirm/install
   * is currently in flight; otherwise focuses the window without aborting active work.
   */
  public navigateOrFocus(
    url: string,
    title?: string,
    packId?: FeaturedCarPackId
  ): boolean {
    if (!this.isOpen() || !this.win || this.win.isDestroyed()) {
      return false;
    }

    if (this.isBusy()) {
      this.focus();
      return true;
    }

    if (!isPublicHttpsUrl(url)) {
      this.focus();
      return false;
    }

    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : undefined;
    this.activePackId = packId;
    this.activePackTitle = cleanTitle;
    this.activePackUrl = url;
    this.currentHubTitle = buildHubBaseTitle(cleanTitle);

    try {
      this.win.setTitle(formatHubTitle(this.currentHubTitle, url));
    } catch {
      // Ignore title update errors
    }

    this.emitState({
      status: 'browsing-hub',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      message: BROWSING_HUB_MESSAGE,
    });

    void this.win.loadURL(url).catch(() => {
      // Ignore load errors if window is closed or navigation superseded
    });

    this.focus();
    return true;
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
    this.isInstalling = false;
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
      this.navigateOrFocus(options.initialUrl, options.title, options.packId);
      return;
    }

    this.detachDownloadListener();
    this.cancelActiveDownload();
    this.completedInstall = false;
    this.closingByCancel = false;
    this.isConfirmDialogOpen = false;
    this.isInstalling = false;

    const { parentWindow, initialUrl, title, packId, onStateChange, onInstalled, icon } = options;
    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : undefined;
    this.activePackId = packId;
    this.activePackTitle = cleanTitle;
    this.activePackUrl = initialUrl;
    this.currentHubTitle = buildHubBaseTitle(cleanTitle);
    this.activeOnStateChange = onStateChange;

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
        'Apenas URLs HTTPS públicos e seguros são permitidos no Centro de Car Packs.';
      this.emitState({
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
      title: formatHubTitle(this.currentHubTitle, initialUrl),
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

    const updateTitleForCurrentUrl = (label?: string) => {
      if (win.isDestroyed()) return;
      try {
        win.setTitle(
          formatHubTitle(label ?? this.currentHubTitle, win.webContents.getURL() || this.activePackUrl || initialUrl)
        );
      } catch {
        // Ignore title update errors
      }
    };

    // Preserve launcher status title (showing live [hostname]) instead of letting external sites spoof it
    win.on('page-title-updated', (event) => {
      event.preventDefault();
    });

    win.webContents.on('did-navigate', (_ev, url) => {
      if (!win.isDestroyed() && !this.activeDownloadItem && !this.isInstalling) {
        win.setTitle(formatHubTitle(this.currentHubTitle, url));
      }
    });

    win.webContents.on('did-navigate-in-page', (_ev, url) => {
      if (!win.isDestroyed() && !this.activeDownloadItem && !this.isInstalling) {
        win.setTitle(formatHubTitle(this.currentHubTitle, url));
      }
    });

    // Defense-in-depth: block webview attachment
    win.webContents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });

    // Enforce public HTTPS-only navigation inside the integrated Car Pack Hub window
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

    // Keep user-initiated Modland -> ShareMods/ModsFire popups inside the Launcher window;
    // block background ad-network popups and unknown redirect origins.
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
          // Ignore
        }
        return;
      }

      // Serialize downloads while a confirmation dialog is already open
      if (this.isConfirmDialogOpen) {
        try {
          item.cancel();
        } catch {
          // Ignore
        }
        return;
      }

      // Enforce public HTTPS on the entire download redirect chain
      const urlChain = item.getURLChain();
      const urlsToCheck = urlChain.length > 0 ? urlChain : [item.getURL()];
      if (urlsToCheck.length === 0 || !urlsToCheck.every((u) => isPublicHttpsUrl(u))) {
        try {
          item.cancel();
        } catch {
          // Ignore
        }
        const errMsg =
          'Transferência bloqueada: apenas ligações HTTPS públicas e seguras são permitidas no Centro de Car Packs.';
        this.emitState({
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
          'Transferência bloqueada: o ficheiro excede o limite máximo permitido de 4 GB.';
        this.emitState({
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
        this.emitState({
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
        this.emitState({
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
        this.emitState({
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

      const downloadHost = extractHostname(urlsToCheck[urlsToCheck.length - 1]);
      const baseDlDir = getCarPackDownloadStagingDir();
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

        this.isInstalling = true;
        const totalBytes = item.getReceivedBytes() || item.getTotalBytes();
        this.emitState({
          status: 'installing',
          percent: 100,
          downloadedBytes: totalBytes,
          totalBytes,
          message: `A validar e instalar ${finalZipName} no BeamNG e no Servidor...`,
        });
        updateTitleForCurrentUrl(`A instalar ${finalZipName}... — ${this.currentHubTitle}`);

        try {
          const diskStat = fs.statSync(tmpPath);
          if (diskStat.size > MAX_CARPACK_DOWNLOAD_BYTES) {
            throw new Error('O ficheiro transferido excede o limite máximo permitido de 4 GB.');
          }

          fs.renameSync(tmpPath, finalPath);

          const livePaths = resolvePaths();
          const res = await importCarPackZip(finalPath, livePaths);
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

            this.emitState({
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
            this.emitState({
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
          if (this.closingByCancel) {
            return;
          }
          const errMsg =
            err instanceof Error && err.message
              ? `Falha ao instalar o Car Pack transferido: ${err.message}`
              : 'O ficheiro transferido não parece ser um Car Pack válido do BeamNG (.zip).';
          this.emitState({
            status: 'error',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: errMsg,
            error: errMsg,
          });
          updateTitleForCurrentUrl();
        } finally {
          this.isInstalling = false;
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

        if (
          receivedBytes > MAX_CARPACK_DOWNLOAD_BYTES ||
          totalBytes > MAX_CARPACK_DOWNLOAD_BYTES
        ) {
          rejectedForSize = true;
          this.cancelActiveDownload();
          const errMsg =
            'Transferência cancelada: o ficheiro excedeu o limite máximo permitido de 4 GB.';
          this.emitState({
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

        this.emitState({
          status: 'downloading',
          percent,
          downloadedBytes: receivedBytes,
          totalBytes,
          message: `A transferir ${finalZipName} — ${progressLabel}...`,
        });

        updateTitleForCurrentUrl(
          `A transferir ${finalZipName} (${progressLabel}) — ${this.currentHubTitle}`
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
            this.emitState({
              status: 'browsing-hub',
              percent: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              message: BROWSING_HUB_MESSAGE,
            });
          } else {
            this.emitState({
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
        this.emitState({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: errMsg,
          error: errMsg,
        });
        updateTitleForCurrentUrl();
      });

      // Ask the user to confirm before resuming the download
      this.isConfirmDialogOpen = true;
      void (async () => {
        try {
          const sizeLabel =
            initialTotal > 0 ? formatMegabytes(initialTotal) : 'Desconhecido (máx. 4.0 GB)';
          const detailLines = [
            `Ficheiro: ${finalZipName}`,
            `Tamanho: ${sizeLabel}`,
          ];
          if (downloadHost) {
            detailLines.push(`Origem HTTPS: ${downloadHost}`);
          }
          if (isBeamNGRunning()) {
            detailLines.push(
              'AVISO: O BeamNG.drive está aberto — fecha o jogo antes de concluir a transferência para que o Car Pack possa ser instalado em mods/.'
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
            title: 'Confirmar Transferência de Car Pack',
            message:
              'Queres transferir e instalar este Car Pack no BeamNG e no teu Servidor BeamMP?',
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
              this.emitState({
                status: 'browsing-hub',
                percent: 0,
                downloadedBytes: 0,
                totalBytes: 0,
                message: BROWSING_HUB_MESSAGE,
              });
            } else {
              this.emitState({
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
            this.emitState({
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
              this.emitState({
                status: 'browsing-hub',
                percent: 0,
                downloadedBytes: 0,
                totalBytes: 0,
                message: BROWSING_HUB_MESSAGE,
              });
            } else {
              this.emitState({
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

          this.emitState({
            status: 'downloading',
            percent: 0,
            downloadedBytes: item.getReceivedBytes(),
            totalBytes: item.getTotalBytes(),
            message: `A transferir ${finalZipName}...`,
          });
          updateTitleForCurrentUrl(
            `A transferir ${finalZipName} (0%) — ${this.currentHubTitle}`
          );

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
              this.emitState({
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
            // Ignore resume errors; Electron will emit interrupted/done if failed
          }
        } finally {
          this.isConfirmDialogOpen = false;
        }
      })();
    };

    this.activeSession = hubSession;
    this.activeDownloadHandler = handleWillDownload;
    hubSession.on('will-download', handleWillDownload);

    this.emitState({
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
      this.isInstalling = false;
      if (this.win === win) {
        this.win = null;
      }
      this.detachDownloadListener();
      this.cancelActiveDownload();

      if (!this.completedInstall && !wasAlreadyCancelling) {
        this.emitState({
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
