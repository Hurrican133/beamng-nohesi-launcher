import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, session } from 'electron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AppPaths,
  CarPackHubOpenOptions,
  CarPackInstallState,
  FeaturedCarPackId,
  InstalledMapInfo,
  InviteMethod,
  LocalPerformanceSettings,
  LogEntry,
  MapInstallState,
  NearMissEvent,
  NetworkStatus,
  NoHesiSettings,
  OfficialCarPackState,
  OfficialCarServerPresetId,
  PersistedAppConfig,
  RecentServer,
  SavePathsResult,
  ServerConfig,
  ServerState,
  UpdateState,
} from '../src/types/ipc';
import { downloadBeamMPServer } from './services/beammpDownloader';
import {
  applyBeamngDisplayMonitor,
  applyPreLaunchPerfProfile,
  getPerfBackupStatus,
  resolveGfxBackend,
  restoreBeamngGraphicsBackup,
} from './services/beamngPerfConfig';
import { CarPackHubWindowController } from './services/carPackHubWindow';
import {
  FEATURED_CAR_PACK_TITLES,
  FEATURED_CAR_PACK_URLS,
  importCarPackZip,
  JAPAN_CAR_PACK_URL,
  removeCarPack,
  scanInstalledCarPacks,
} from './services/carPackManager';
import { autoDetectPaths, checkPaths, getSystemRoot, isPublicHttpsUrl } from './services/detector';
import {
  cleanupGameLauncher,
  getLanIp,
  isProcessRunningAsync,
  launchBeamMP,
  launchSolo,
  openExternalUrl,
  openLocalPath,
  writeLocalPerfFile,
} from './services/gameLauncher';
import { detectHardware } from './services/hardwareDetector';
import { MapHubWindowController } from './services/mapHubWindow';
import {
  importMapZip,
  removeMapZip,
  scanInstalledMaps,
  SHUTOKO_OFFICIAL_URL,
  ShutokoAutoInstaller,
  validateDirectMapUrl,
} from './services/mapManager';
import { getModSyncStatus, syncModAll } from './services/modSync';
import { NetworkHelper } from './services/networkHelper';
import { OfficialCarPackManager } from './services/officialCarPack';
import { ServerManager } from './services/serverManager';
import { AppUpdater, normalizeGitHubRepo } from './services/updater';
import { ConfigStore } from './store';

let mainWindow: BrowserWindow | null = null;
let store: ConfigStore;
let appUpdater: AppUpdater;
let officialCarPack: OfficialCarPackManager;
const serverManager = new ServerManager();
const networkHelper = new NetworkHelper();
const shutokoInstaller = new ShutokoAutoInstaller();
const mapHubWindow = new MapHubWindowController();
const carPackHubWindow = new CarPackHubWindowController();
const DEFAULT_CAR_PACK_INSTALL_STATE: CarPackInstallState = {
  status: 'idle',
  percent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  message: '',
};
let carPackInstallState: CarPackInstallState = { ...DEFAULT_CAR_PACK_INSTALL_STATE };
let isQuitting = false;
let didInitialUpdateCheck = false;

const STRICT_OWNER_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const UNC_OR_DEVICE_PATH_RE = /^(\\\\|\/\/)/;
const MAX_CLIPBOARD_TEXT_CHARS = 64 * 1024; // 64 KB cap on clipboard read/write
const QUIT_HARD_TIMEOUT_MS = 6000;
const ALLOWED_INVITE_METHODS: ReadonlySet<InviteMethod> = new Set([
  'upnp-public',
  'radmin',
  'tailscale',
  'zerotier',
  'hamachi',
  'lan',
]);

const PROD_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

function getDevServerUrl(): string {
  if (app.isPackaged) {
    return '';
  }
  if (process.env.VITE_DEV_SERVER_URL) {
    return process.env.VITE_DEV_SERVER_URL;
  }
  if (process.argv.includes('--dev')) {
    return 'http://localhost:5173';
  }
  return '';
}

function resolveRealOrAbsolute(targetPath: string): string {
  const abs = path.resolve(targetPath);
  try {
    return fs.realpathSync(abs);
  } catch {
    return abs;
  }
}

function isDriveRootOrSystemDir(dirPath: string): boolean {
  if (!dirPath) return true;
  const resolved = resolveRealOrAbsolute(dirPath);
  const parsed = path.parse(resolved);
  // Reject drive roots (e.g. C:\, D:\)
  if (path.dirname(resolved).toLowerCase() === resolved.toLowerCase() || parsed.root.toLowerCase() === resolved.toLowerCase()) {
    return true;
  }

  const lowerResolved = resolved.toLowerCase();
  const forbiddenExactDirs = [
    getSystemRoot(),
    path.join(getSystemRoot(), 'System32'),
    process.env.ProgramFiles || 'C:\\Program Files',
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
  ]
    .filter(Boolean)
    .map((d) => resolveRealOrAbsolute(d).toLowerCase());

  return forbiddenExactDirs.includes(lowerResolved);
}

function validateAndSanitizeAppPaths(
  raw: AppPaths
): { ok: true; paths: AppPaths } | { ok: false; error: string } {
  const input = raw && typeof raw === 'object' ? raw : ({} as Partial<AppPaths>);

  const validateDir = (
    val: unknown,
    label: string
  ): { ok: true; value: string } | { ok: false; error: string } => {
    if (typeof val !== 'string') return { ok: true, value: '' };
    const trimmed = val.trim();
    if (!trimmed) return { ok: true, value: '' };
    if (UNC_OR_DEVICE_PATH_RE.test(trimmed)) {
      return { ok: false, error: `Caminhos de rede (UNC) não são permitidos em ${label}.` };
    }
    if (isDriveRootOrSystemDir(trimmed)) {
      return {
        ok: false,
        error: `Seleciona a pasta específica de ${label} (não a raiz do disco ou pasta de sistema).`,
      };
    }
    return { ok: true, value: trimmed };
  };

  const validateExpectedExe = (
    val: unknown,
    expectedLowerBasename: string,
    expectedDisplayName: string
  ): { ok: true; value: string } | { ok: false; error: string } => {
    if (typeof val !== 'string') return { ok: true, value: '' };
    const trimmed = val.trim();
    if (!trimmed) return { ok: true, value: '' };
    if (UNC_OR_DEVICE_PATH_RE.test(trimmed)) {
      return {
        ok: false,
        error: `Caminhos de rede (UNC) não são permitidos para ${expectedDisplayName}.`,
      };
    }
    const resolved = path.resolve(trimmed);
    const parent = path.dirname(resolved);
    if (isDriveRootOrSystemDir(parent)) {
      return {
        ok: false,
        error: `Localização inválida para ${expectedDisplayName}: não pode estar na raiz do disco ou em pastas do sistema.`,
      };
    }
    if (path.basename(resolved).toLowerCase() !== expectedLowerBasename) {
      return {
        ok: false,
        error: `Executável inválido: seleciona o ficheiro ${expectedDisplayName} (recebido "${path.basename(resolved)}").`,
      };
    }
    return { ok: true, value: trimmed };
  };

  const installDir = validateDir(input.beamngInstallDir, 'BeamNG.drive (Instalação)');
  if (!installDir.ok) return installDir;

  const userDir = validateDir(input.beamngUserDir, 'BeamNG.drive (Pasta de Utilizador)');
  if (!userDir.ok) return userDir;

  const launcherExe = validateExpectedExe(
    input.beammpLauncherExe,
    'beammp-launcher.exe',
    'BeamMP-Launcher.exe'
  );
  if (!launcherExe.ok) return launcherExe;

  const serverExe = validateExpectedExe(
    input.beammpServerExe,
    'beammp-server.exe',
    'BeamMP-Server.exe'
  );
  if (!serverExe.ok) return serverExe;

  return {
    ok: true,
    paths: {
      beamngInstallDir: installDir.value,
      beamngUserDir: userDir.value,
      beammpLauncherExe: launcherExe.value,
      beammpServerExe: serverExe.value,
    },
  };
}

function isPathInsideRoot(candidatePath: string, rootDir: string): boolean {
  if (!candidatePath || !rootDir) return false;
  if (isDriveRootOrSystemDir(rootDir)) return false;
  const resolvedCandidate = resolveRealOrAbsolute(candidatePath);
  const resolvedRoot = resolveRealOrAbsolute(rootDir);
  const rel = path.relative(resolvedRoot.toLowerCase(), resolvedCandidate.toLowerCase());
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function isAllowedMainWindowUrl(rawUrl: string, devUrl: string, prodIndexFilePath: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (devUrl) {
      const devOrigin = new URL(devUrl).origin;
      return parsed.origin === devOrigin;
    }
    if (parsed.protocol !== 'file:') {
      return false;
    }
    const targetFile = path.resolve(fileURLToPath(parsed)).toLowerCase();
    return targetFile === path.resolve(prodIndexFilePath).toLowerCase();
  } catch {
    return false;
  }
}

function validateAllowedLocalOpenPath(
  targetPath: string,
  cfg: PersistedAppConfig
): { ok: true; resolved: string } | { ok: false; error: string } {
  const trimmed = typeof targetPath === 'string' ? targetPath.trim() : '';
  if (!trimmed) {
    return { ok: false, error: 'Caminho vazio.' };
  }
  if (/[\x00-\x1f]/.test(trimmed)) {
    return { ok: false, error: 'Caminho contém caracteres inválidos.' };
  }
  if (UNC_OR_DEVICE_PATH_RE.test(trimmed)) {
    return { ok: false, error: 'Caminhos de rede (UNC) não são permitidos.' };
  }

  const resolved = resolveRealOrAbsolute(trimmed);
  if (UNC_OR_DEVICE_PATH_RE.test(resolved)) {
    return { ok: false, error: 'Caminhos de rede (UNC) não são permitidos.' };
  }

  const allowedRoots: string[] = [];
  if (cfg.paths.beamngInstallDir) allowedRoots.push(cfg.paths.beamngInstallDir);
  if (cfg.paths.beamngUserDir) allowedRoots.push(cfg.paths.beamngUserDir);
  if (cfg.paths.beammpLauncherExe) allowedRoots.push(path.dirname(cfg.paths.beammpLauncherExe));
  if (cfg.paths.beammpServerExe) allowedRoots.push(path.dirname(cfg.paths.beammpServerExe));
  try {
    allowedRoots.push(app.getPath('userData'));
  } catch {
    // ignore
  }
  try {
    allowedRoots.push(app.getPath('downloads'));
  } catch {
    // ignore
  }

  const allowed = allowedRoots.some((root) => isPathInsideRoot(resolved, root));
  if (!allowed) {
    return {
      ok: false,
      error: 'Acesso negado: o caminho está fora das pastas configuradas do Launcher.',
    };
  }

  return { ok: true, resolved };
}

function validateAllowedMapImportPath(
  zipPath: string,
  cfg: PersistedAppConfig
): { ok: true; resolved: string } | { ok: false; error: string } {
  const trimmed = typeof zipPath === 'string' ? zipPath.trim() : '';
  if (!trimmed) {
    return { ok: false, error: 'Caminho do ficheiro .zip vazio.' };
  }
  if (/[\x00-\x1f]/.test(trimmed)) {
    return { ok: false, error: 'Caminho do ficheiro .zip inválido.' };
  }
  if (UNC_OR_DEVICE_PATH_RE.test(trimmed)) {
    return { ok: false, error: 'Caminhos de rede (UNC) não são permitidos para importar mapas.' };
  }

  const resolved = resolveRealOrAbsolute(trimmed);
  if (UNC_OR_DEVICE_PATH_RE.test(resolved)) {
    return { ok: false, error: 'Caminhos de rede (UNC) não são permitidos para importar mapas.' };
  }

  const baseName = path.basename(resolved).toLowerCase();
  if (!baseName.endsWith('.zip')) {
    return { ok: false, error: 'Seleciona um ficheiro de mapa com extensão .zip.' };
  }
  if (baseName === 'nohesi.zip') {
    return {
      ok: false,
      error:
        'O ficheiro NoHesi.zip é reservado ao mod principal e não pode ser importado como mapa.',
    };
  }

  try {
    if (!fs.statSync(resolved).isFile()) {
      return { ok: false, error: 'O caminho indicado não é um ficheiro .zip válido.' };
    }
  } catch {
    return { ok: false, error: `Ficheiro .zip não encontrado: ${resolved}` };
  }

  const allowedRoots: string[] = [];
  for (const key of ['downloads', 'desktop', 'documents'] as const) {
    try {
      allowedRoots.push(app.getPath(key));
    } catch {
      // ignore
    }
  }
  try {
    allowedRoots.push(path.join(app.getPath('userData'), 'map-downloads'));
  } catch {
    // ignore
  }
  if (cfg.paths.beamngUserDir) allowedRoots.push(cfg.paths.beamngUserDir);
  if (cfg.paths.beammpServerExe) allowedRoots.push(path.dirname(cfg.paths.beammpServerExe));

  const allowed = allowedRoots.some((root) => isPathInsideRoot(resolved, root));
  if (!allowed) {
    return {
      ok: false,
      error:
        'Caminho não autorizado. Usa o botão de seleção de ficheiros ou coloca o mapa em Transferências.',
    };
  }

  return { ok: true, resolved };
}

function configureDefaultSessionCsp(): void {
  // Always deny browser permissions by default (notifications, clipboard, media, geolocation, USB/HID, etc.)
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);

  const devUrl = getDevServerUrl();
  if (devUrl) {
    return;
  }

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...(details.responseHeaders ?? {}) };
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === 'content-security-policy') {
        delete headers[key];
      }
    }
    headers['Content-Security-Policy'] = [PROD_CSP];
    callback({ responseHeaders: headers });
  });
}

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function updateCarPackInstallState(patch: Partial<CarPackInstallState>): void {
  const nextStatus = patch.status ?? carPackInstallState.status;
  carPackInstallState = {
    ...carPackInstallState,
    ...patch,
    activePackId:
      nextStatus === 'idle'
        ? patch.activePackId
        : 'activePackId' in patch
          ? patch.activePackId
          : carPackInstallState.activePackId,
    activePackTitle:
      nextStatus === 'idle'
        ? patch.activePackTitle
        : 'activePackTitle' in patch
          ? patch.activePackTitle
          : carPackInstallState.activePackTitle,
    activePackUrl:
      nextStatus === 'idle'
        ? patch.activePackUrl
        : 'activePackUrl' in patch
          ? patch.activePackUrl
          : carPackInstallState.activePackUrl,
    error: nextStatus === 'error' ? patch.error ?? carPackInstallState.error : undefined,
    installedPacks:
      nextStatus === 'done'
        ? patch.installedPacks ?? carPackInstallState.installedPacks
        : undefined,
  };
  sendToRenderer('carPacks:installStateChanged', { ...carPackInstallState });
}

function triggerAutoUpnp(port: number): void {
  void networkHelper
    .setupUpnp(port)
    .then((status) => {
      if (status.upnpStatus === 'mapped') {
        serverManager.appendSystemLog(
          `[Rede] UPnP ativo: ${status.bestAddress} (${status.upnpMessage})`
        );
      } else if (status.upnpMessage) {
        serverManager.appendSystemLog(`[Rede] ${status.upnpMessage}`);
      }
    })
    .catch(() => {
      // Never propagate background UPnP errors
    });
}

function resolveWindowIcon(): Electron.NativeImage | string | undefined {
  const candidates = app.isPackaged
    ? [
        path.join(app.getAppPath(), 'build', 'icon.png'),
        path.join(app.getAppPath(), 'build', 'icon.ico'),
        path.join(process.resourcesPath || '', 'build', 'icon.ico'),
        path.join(process.resourcesPath || '', 'build', 'icon.png'),
      ]
    : [
        path.join(__dirname, '../../build/icon.ico'),
        path.join(__dirname, '../../build/icon.png'),
        path.join(app.getAppPath(), 'build', 'icon.ico'),
        path.join(app.getAppPath(), 'build', 'icon.png'),
      ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (fs.existsSync(candidate)) {
        if (candidate.endsWith('.png')) {
          const img = nativeImage.createFromPath(candidate);
          if (!img.isEmpty()) return img;
        } else {
          return candidate;
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return undefined;
}

function createWindow(): void {
  const windowIcon = resolveWindowIcon();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    backgroundColor: '#07090D',
    show: false,
    title: 'BeamNG NoHesi Launcher',
    ...(windowIcon ? { icon: windowIcon } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    if (!didInitialUpdateCheck && appUpdater) {
      didInitialUpdateCheck = true;
      const updateTimer = setTimeout(() => {
        const effectiveRepo = appUpdater.getState().repo;
        if (effectiveRepo) {
          void appUpdater.checkForUpdates(effectiveRepo);
        }
      }, 3000);
      updateTimer.unref();
    }
  });

  const devUrl = getDevServerUrl();
  const prodIndexFilePath = path.join(__dirname, '../../dist/index.html');

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedMainWindowUrl(targetUrl, devUrl, prodIndexFilePath)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('will-redirect', (event, targetUrl) => {
    if (!isAllowedMainWindowUrl(targetUrl, devUrl, prodIndexFilePath)) {
      event.preventDefault();
    }
  });

  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(prodIndexFilePath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function handleIpc<TArgs extends unknown[], TResult>(
  channel: string,
  handler: (event: Electron.IpcMainInvokeEvent, ...args: TArgs) => TResult | Promise<TResult>
): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (!mainWindow || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents) {
      throw new Error(`Unauthorized IPC sender for channel: ${channel}`);
    }
    return handler(event, ...(args as TArgs));
  });
}

function registerIpcHandlers(): void {
  // Config
  handleIpc('config:get', () => store.get());

  handleIpc('config:savePaths', (_event, paths: AppPaths): SavePathsResult => {
    const validated = validateAndSanitizeAppPaths(paths);
    if (!validated.ok) {
      return {
        ok: false,
        config: store.get(),
        error: validated.error,
      };
    }
    const saved = store.savePaths(validated.paths);
    if (officialCarPack) {
      officialCarPack.refreshStatus(saved.paths);
    }
    return {
      ok: true,
      config: saved,
    };
  });

  handleIpc('config:saveServerConfig', (_event, cfg: ServerConfig) => {
    const updated = store.saveServerConfig(cfg);
    if (serverManager.getState().status === 'stopped') {
      serverManager.setNetworkInfo(getLanIp(), updated.serverConfig.port);
      networkHelper.setPort(updated.serverConfig.port);
    }
    return updated;
  });

  handleIpc('config:saveNoHesiSettings', (_event, settings: NoHesiSettings) => {
    return store.saveNoHesiSettings(settings);
  });

  handleIpc('config:saveLocalPerformance', async (_event, perf: LocalPerformanceSettings) => {
    const updated = store.saveLocalPerformance(perf);
    if (updated.paths.beamngUserDir) {
      writeLocalPerfFile(updated.paths.beamngUserDir, updated.localPerformance);
      const beamngRunning = await isProcessRunningAsync('BeamNG.drive.x64.exe');
      if (!beamngRunning) {
        const hwInfo = await detectHardware().catch(() => null);
        if (hwInfo && updated.localPerformance.preOptimizeBeforeLaunch !== false) {
          const resolvedBackend = resolveGfxBackend(
            updated.localPerformance.gfxBackend,
            hwInfo,
            updated.localPerformance.perfProfile
          );
          const perfRes = applyPreLaunchPerfProfile(
            updated.paths.beamngUserDir,
            updated.localPerformance,
            hwInfo,
            resolvedBackend
          );
          if (!perfRes.ok) {
            console.warn(
              '[main] config:saveLocalPerformance applyPreLaunchPerfProfile failed:',
              perfRes.error || 'unknown error'
            );
          }
        }
        const monitorRes = applyBeamngDisplayMonitor(
          updated.paths.beamngUserDir,
          updated.localPerformance.displayMonitor ?? '',
          hwInfo
        );
        if (!monitorRes.ok) {
          console.warn(
            '[main] config:saveLocalPerformance applyBeamngDisplayMonitor failed:',
            monitorRes.error || 'unknown error'
          );
        }
      }
    }
    return updated;
  });

  handleIpc('config:saveRecentServers', (_event, servers: RecentServer[]) => {
    return store.saveRecentServers(servers);
  });

  // Hardware Detection & Pre-Launch BeamNG Graphics Optimizer
  handleIpc('perf:detectHardware', () => detectHardware());

  handleIpc('perf:applyPreLaunchPerf', async () => {
    const cfg = store.get();
    const hwInfo = await detectHardware();
    if (cfg.paths.beamngUserDir) {
      writeLocalPerfFile(cfg.paths.beamngUserDir, cfg.localPerformance);
    }
    const resolvedBackend = resolveGfxBackend(
      cfg.localPerformance.gfxBackend,
      hwInfo,
      cfg.localPerformance.perfProfile
    );
    return applyPreLaunchPerfProfile(
      cfg.paths.beamngUserDir,
      cfg.localPerformance,
      hwInfo,
      resolvedBackend
    );
  });

  handleIpc('perf:restoreGraphicsBackup', () => {
    const cfg = store.get();
    return restoreBeamngGraphicsBackup(cfg.paths.beamngUserDir);
  });

  handleIpc('perf:getPerfBackupStatus', () => {
    const cfg = store.get();
    return getPerfBackupStatus(cfg.paths.beamngUserDir);
  });

  // Custom & Shutoko Map Importer
  const handleMapHubInstalled = (map: InstalledMapInfo) => {
    const latest = store.get();
    store.saveNoHesiSettings({
      ...latest.nohesiSettings,
      mapId: 'custom',
      customMapPath: map.levelPath,
    });
  };

  handleIpc('maps:listInstalled', () => {
    const cfg = store.get();
    return scanInstalledMaps(cfg.paths);
  });

  handleIpc('maps:openHub', (_event, rawUrl?: string) => {
    let initialUrl = SHUTOKO_OFFICIAL_URL;
    if (typeof rawUrl === 'string' && rawUrl.trim()) {
      const trimmed = rawUrl.trim();
      if (!isPublicHttpsUrl(trimmed)) {
        return {
          ok: false,
          error: 'URL inválido. Apenas ligações HTTPS públicas e seguras são permitidas.',
        };
      }
      initialUrl = new URL(trimmed).toString();
    }

    if (mapHubWindow.isOpen()) {
      mapHubWindow.focus();
      return { ok: true };
    }

    shutokoInstaller.cancel();
    mapHubWindow.open({
      parentWindow: mainWindow,
      initialUrl,
      getPaths: () => store.get().paths,
      icon: resolveWindowIcon(),
      onStateChange: (patch) => {
        shutokoInstaller.setExternalState(patch);
      },
      onInstalled: handleMapHubInstalled,
    });
    return { ok: true };
  });

  handleIpc('maps:remove', (_event, zipName: string) => {
    if (typeof zipName !== 'string' || !zipName.trim()) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: 'Nome do ficheiro .zip do mapa inválido.',
      };
    }
    const cfg = store.get();
    const res = removeMapZip(zipName, cfg.paths);
    if (res.ok && cfg.nohesiSettings.mapId === 'custom' && cfg.nohesiSettings.customMapPath) {
      const remaining = scanInstalledMaps(cfg.paths);
      const targetLower = cfg.nohesiSettings.customMapPath.trim().toLowerCase();
      const stillExists = remaining.some((m) => m.levelPath.toLowerCase() === targetLower);
      if (!stillExists) {
        store.saveNoHesiSettings({
          ...cfg.nohesiSettings,
          mapId: 'west_coast_usa',
          customMapPath: '',
          activeSpawnZoneId: 'default',
        });
      }
    }
    return res;
  });

  handleIpc('maps:browseAndImportZip', async () => {
    if (!mainWindow) {
      return {
        ok: false,
        copiedTargets: [],
        warnings: [],
        error: 'Janela principal indisponível.',
      };
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar Mapa BeamNG (.zip) — Shutoko / Mapa Custom',
      properties: ['openFile'],
      filters: [
        { name: 'Mapas BeamNG (.zip)', extensions: ['zip'] },
        { name: 'Todos os Ficheiros', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return {
        ok: false,
        copiedTargets: [],
        warnings: [],
      };
    }
    const cfg = store.get();
    return importMapZip(result.filePaths[0], cfg.paths);
  });

  handleIpc('maps:importZipPath', (_event, zipPath: string) => {
    const cfg = store.get();
    const checked = validateAllowedMapImportPath(zipPath, cfg);
    if (!checked.ok) {
      return {
        ok: false,
        copiedTargets: [],
        warnings: [],
        error: checked.error,
      };
    }
    return importMapZip(checked.resolved, cfg.paths);
  });

  handleIpc('maps:autoInstallShutoko', () => {
    if (mapHubWindow.isOpen()) {
      mapHubWindow.focus();
      return {
        ok: true,
        watching: true,
        copiedTargets: [],
        warnings: [],
      };
    }

    const cfg = store.get();
    const effectiveRepo = appUpdater?.getState().repo || cfg.updateRepo;

    return shutokoInstaller.autoInstall(
      cfg.paths,
      cfg.shutokoDownloadUrl,
      effectiveRepo,
      handleMapHubInstalled,
      () => {
        mapHubWindow.open({
          parentWindow: mainWindow,
          initialUrl: SHUTOKO_OFFICIAL_URL,
          getPaths: () => store.get().paths,
          icon: resolveWindowIcon(),
          onStateChange: (patch) => {
            shutokoInstaller.setExternalState(patch);
          },
          onInstalled: handleMapHubInstalled,
        });
      }
    );
  });

  handleIpc('maps:cancelAutoInstall', () => {
    mapHubWindow.closeAndCancel();
    shutokoInstaller.cancel();
    return { ok: true };
  });

  handleIpc('maps:getInstallState', () => shutokoInstaller.getState());

  handleIpc('maps:setShutokoDownloadUrl', (_event, url: string) => {
    const validated = validateDirectMapUrl(url);
    if (validated === null) {
      return {
        ok: false,
        url: store.get().shutokoDownloadUrl,
        error:
          'Link inválido. Insere um link direto HTTPS público válido (ex: https://.../shutoko.zip) ou deixa vazio para limpar.',
      };
    }
    store.saveShutokoDownloadUrl(validated);
    return {
      ok: true,
      url: validated,
    };
  });

  // Car Packs Manager (Japan Car Pack / Community Vehicle Mods)
  handleIpc('carPacks:listInstalled', () => {
    const cfg = store.get();
    return scanInstalledCarPacks(cfg.paths);
  });

  handleIpc('carPacks:getInstallState', () => ({ ...carPackInstallState }));

  handleIpc('carPacks:openHub', (_event, options?: CarPackHubOpenOptions) => {
    let initialUrl = JAPAN_CAR_PACK_URL;
    let packId: FeaturedCarPackId | undefined = 'japan_jdm';
    let packTitle: string | undefined = FEATURED_CAR_PACK_TITLES.japan_jdm;

    const findFeaturedPackByUrl = (candidateUrl: string): FeaturedCarPackId | undefined => {
      const normalized = candidateUrl.trim().toLowerCase();
      for (const [id, featuredUrl] of Object.entries(FEATURED_CAR_PACK_URLS) as Array<
        [FeaturedCarPackId, string]
      >) {
        if (featuredUrl.toLowerCase() === normalized) {
          return id;
        }
      }
      return undefined;
    };

    if (options !== undefined && options !== null) {
      if (typeof options === 'string') {
        const trimmed = options.trim();
        if (trimmed) {
          if (!isPublicHttpsUrl(trimmed)) {
            return {
              ok: false,
              error: 'URL inválido. Apenas ligações HTTPS públicas e seguras são permitidas.',
            };
          }
          initialUrl = new URL(trimmed).toString();
          const matchedId = findFeaturedPackByUrl(initialUrl);
          packId = matchedId;
          packTitle = matchedId ? FEATURED_CAR_PACK_TITLES[matchedId] : undefined;
        }
      } else if (typeof options === 'object') {
        const rawPackId = options.packId;
        const validPackId =
          typeof rawPackId === 'string' && rawPackId in FEATURED_CAR_PACK_URLS
            ? (rawPackId as FeaturedCarPackId)
            : undefined;

        const rawUrl = typeof options.url === 'string' ? options.url.trim() : '';
        if (rawUrl) {
          if (!isPublicHttpsUrl(rawUrl)) {
            return {
              ok: false,
              error: 'URL inválido. Apenas ligações HTTPS públicas e seguras são permitidas.',
            };
          }
          initialUrl = new URL(rawUrl).toString();
        } else if (validPackId) {
          initialUrl = FEATURED_CAR_PACK_URLS[validPackId];
        } else {
          initialUrl = JAPAN_CAR_PACK_URL;
        }

        packId = validPackId ?? findFeaturedPackByUrl(initialUrl);
        const rawTitle = typeof options.title === 'string' ? options.title.trim() : '';
        packTitle = rawTitle || (packId ? FEATURED_CAR_PACK_TITLES[packId] : undefined);
      } else {
        return {
          ok: false,
          error: 'Parâmetros inválidos para abrir o Centro de Car Packs.',
        };
      }
    }

    if (carPackHubWindow.isOpen()) {
      carPackHubWindow.navigateOrFocus(initialUrl, packTitle, packId);
      return { ok: true };
    }

    carPackHubWindow.open({
      parentWindow: mainWindow,
      initialUrl,
      title: packTitle,
      packId,
      getPaths: () => store.get().paths,
      icon: resolveWindowIcon(),
      onStateChange: updateCarPackInstallState,
      onInstalled: () => {},
    });
    return { ok: true };
  });

  handleIpc('carPacks:browseAndImportZip', async () => {
    if (!mainWindow) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings: [],
        error: 'Janela principal indisponível.',
      };
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar Car Pack BeamNG (.zip, .rar, .7z) — Japan Car Pack / Mod de Carros',
      properties: ['openFile'],
      filters: [
        { name: 'Car Packs BeamNG (.zip, .rar, .7z)', extensions: ['zip', 'rar', '7z'] },
        { name: 'Todos os Ficheiros', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings: [],
      };
    }
    const cfg = store.get();
    return importCarPackZip(result.filePaths[0], cfg.paths);
  });

  handleIpc('carPacks:remove', (_event, zipName: string) => {
    if (typeof zipName !== 'string' || !zipName.trim()) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: 'Nome do ficheiro .zip do Car Pack inválido.',
      };
    }
    const cfg = store.get();
    return removeCarPack(zipName, cfg.paths);
  });

  handleIpc('carPacks:cancelInstall', () => {
    carPackHubWindow.closeAndCancel();
    updateCarPackInstallState({ ...DEFAULT_CAR_PACK_INSTALL_STATE });
    return { ok: true };
  });

  // Official NoHesi Car Pack (GitHub Release cars-v1 auto-sync)
  handleIpc('officialCars:getState', () => {
    const cfg = store.get();
    return officialCarPack.refreshStatus(cfg.paths);
  });

  handleIpc('officialCars:sync', async (_event, options?: { silent?: boolean }) => {
    const cfg = store.get();
    return officialCarPack.sync(cfg.paths, {
      silent: Boolean(options?.silent),
    });
  });

  handleIpc('officialCars:pause', () => {
    return officialCarPack.pause();
  });

  handleIpc('officialCars:cancel', () => {
    return officialCarPack.cancel(false);
  });

  handleIpc('officialCars:setAutoSync', (_event, enabled: boolean) => {
    const flag = Boolean(enabled);
    store.saveAutoSyncOfficialCarPack(flag);
    return officialCarPack.setAutoSyncEnabled(flag);
  });

  handleIpc('officialCars:setServerCars', async (_event, carIds: string[]) => {
    const cfg = store.get();
    const cleanIds = Array.isArray(carIds)
      ? carIds.filter((id): id is string => typeof id === 'string')
      : [];
    const res = await officialCarPack.applyServerSelection(cfg.paths, cleanIds);
    if (res.ok) {
      store.saveOfficialCarServerIds(officialCarPack.getServerEnabledCarIds());
    }
    return res;
  });

  handleIpc(
    'officialCars:applyServerPreset',
    async (_event, presetId: Exclude<OfficialCarServerPresetId, 'custom'>) => {
      const cfg = store.get();
      const res = await officialCarPack.applyServerPreset(cfg.paths, presetId);
      if (res.ok) {
        store.saveOfficialCarServerIds(officialCarPack.getServerEnabledCarIds());
      }
      return res;
    }
  );

  handleIpc('officialCars:removeAll', () => {
    const cfg = store.get();
    return officialCarPack.removeAll(cfg.paths);
  });

  // Setup & Detection
  handleIpc('setup:autoDetect', () => {
    const current = store.get();
    const detected = autoDetectPaths(current.paths);
    store.savePaths(detected.paths);
    if (officialCarPack) {
      officialCarPack.refreshStatus(detected.paths);
    }
    return detected;
  });

  handleIpc('setup:checkPaths', (_event, paths: AppPaths) => {
    return checkPaths(paths);
  });

  handleIpc('setup:browsePath', async (_event, kind: 'file' | 'folder', title?: string) => {
    if (!mainWindow) return null;
    const isFile = kind === 'file';
    const result = await dialog.showOpenDialog(mainWindow, {
      title: title || (isFile ? 'Selecionar Executável' : 'Selecionar Pasta'),
      properties: isFile ? ['openFile'] : ['openDirectory'],
      filters: isFile
        ? [
            { name: 'Executáveis Windows', extensions: ['exe'] },
            { name: 'Todos os Ficheiros', extensions: ['*'] },
          ]
        : undefined,
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  handleIpc('setup:downloadBeamMPServer', async () => {
    const result = await downloadBeamMPServer((progress) => {
      sendToRenderer('setup:downloadProgress', progress);
    });
    if (result.ok && result.path) {
      const current = store.get();
      store.savePaths({
        ...current.paths,
        beammpServerExe: result.path,
      });
    }
    return result;
  });

  // Mod Sync
  handleIpc('mod:getStatus', () => {
    const cfg = store.get();
    return getModSyncStatus(cfg.paths, cfg.lastModSyncAt, cfg.nohesiSettings);
  });

  handleIpc('mod:syncAll', () => {
    const cfg = store.get();
    const result = syncModAll(cfg.paths, cfg.nohesiSettings);
    if (cfg.paths.beamngUserDir) {
      writeLocalPerfFile(cfg.paths.beamngUserDir, cfg.localPerformance);
    }
    if (result.ok && !result.pendingServerRestart) {
      store.setLastModSyncAt(result.status.lastSyncedAt ?? Date.now());
    }
    return result;
  });

  // BeamMP Server Control
  handleIpc('server:getState', () => serverManager.getState());
  handleIpc('server:getLogs', () => serverManager.getLogs());

  handleIpc('server:start', async () => {
    const cfg = store.get();
    networkHelper.setPort(cfg.serverConfig.port);
    const res = await serverManager.start(cfg, getLanIp());
    if (res.ok) {
      store.setLastModSyncAt(Date.now());
      triggerAutoUpnp(cfg.serverConfig.port);
    }
    return res;
  });

  handleIpc('server:stop', async () => {
    const [res] = await Promise.all([serverManager.stop(), networkHelper.teardownUpnp()]);
    const cfg = store.get();
    serverManager.setNetworkInfo(getLanIp(), cfg.serverConfig.port);
    networkHelper.setPort(cfg.serverConfig.port);
    return res;
  });

  handleIpc('server:restart', async () => {
    const cfg = store.get();
    networkHelper.setPort(cfg.serverConfig.port);
    const res = await serverManager.restart(cfg, getLanIp());
    if (res.ok) {
      store.setLastModSyncAt(Date.now());
      triggerAutoUpnp(cfg.serverConfig.port);
    }
    return res;
  });

  handleIpc('server:sendCommand', (_event, cmd: string) => serverManager.sendCommand(cmd));

  // Game Launchers & Network
  handleIpc('game:launchBeamMP', async (_event, connectAddress?: string) => {
    const cfg = store.get();
    return launchBeamMP(cfg, connectAddress);
  });

  handleIpc('game:launchSolo', async () => {
    const cfg = store.get();
    const res = await launchSolo(cfg);
    if (res.ok) {
      store.setLastModSyncAt(Date.now());
    }
    return res;
  });

  handleIpc('game:getLanIp', () => getLanIp());

  // Multiplayer Network Helper (UPnP, VPN detection, Firewall, Friend Invite)
  handleIpc('network:getStatus', () => {
    const cfg = store.get();
    return networkHelper.getStatus(cfg.serverConfig.port);
  });

  handleIpc('network:setupUpnp', () => {
    const cfg = store.get();
    return networkHelper.setupUpnp(cfg.serverConfig.port);
  });

  handleIpc('network:openFirewall', () => {
    const cfg = store.get();
    return networkHelper.openFirewall(cfg.serverConfig.port, cfg.paths.beammpServerExe);
  });

  handleIpc('network:copyInvite', (_event, preferredMethod?: InviteMethod) => {
    const safeMethod: InviteMethod | undefined =
      typeof preferredMethod === 'string' &&
      ALLOWED_INVITE_METHODS.has(preferredMethod as InviteMethod)
        ? (preferredMethod as InviteMethod)
        : undefined;
    const cfg = store.get();
    const effectiveRepo = appUpdater?.getState().repo || cfg.updateRepo;
    const invite = networkHelper.buildInvite(
      cfg.serverConfig.name,
      effectiveRepo,
      cfg.serverConfig.port,
      safeMethod
    );
    try {
      clipboard.writeText(invite.text);
      return invite;
    } catch {
      return { ...invite, ok: false };
    }
  });

  handleIpc('network:diagnose', (_event, preferredMethod?: InviteMethod) => {
    const safeMethod: InviteMethod | undefined =
      typeof preferredMethod === 'string' &&
      ALLOWED_INVITE_METHODS.has(preferredMethod as InviteMethod)
        ? (preferredMethod as InviteMethod)
        : undefined;
    const cfg = store.get();
    return networkHelper.diagnose(cfg.serverConfig.port, safeMethod);
  });

  // Auto-Updater (GitHub Releases)
  handleIpc('updater:getState', () => appUpdater.getState());

  handleIpc('updater:setRepo', async (_event, repo: string) => {
    const raw = typeof repo === 'string' ? repo.trim() : '';

    // Empty string resets back to the official bundled repository
    if (!raw) {
      const res = appUpdater.setRepo('');
      if (res.ok) {
        store.saveUpdateRepo(res.repo);
        if (officialCarPack) {
          officialCarPack.setRepo(res.repo);
        }
      }
      return res;
    }

    // Normalize full GitHub URLs (https://github.com/owner/repo) BEFORE strict owner/repo check
    const normalized = normalizeGitHubRepo(raw);
    if (!normalized || !STRICT_OWNER_REPO_RE.test(normalized)) {
      return {
        ok: false,
        repo: appUpdater.getState().repo,
        error:
          'Formato inválido. Usa "utilizador/repositorio" ou https://github.com/utilizador/repositorio.',
      };
    }

    const [ownerSeg, repoSeg] = normalized.split('/');
    if (
      ownerSeg === '.' ||
      ownerSeg === '..' ||
      repoSeg === '.' ||
      repoSeg === '..'
    ) {
      return {
        ok: false,
        repo: appUpdater.getState().repo,
        error: 'Repositório GitHub inválido.',
      };
    }

    const defaultRepo = appUpdater.getDefaultRepo();
    const currentRepo = appUpdater.getState().repo;
    const isOfficialRepo =
      Boolean(defaultRepo) && normalized.toLowerCase() === defaultRepo.toLowerCase();
    const isAlreadyActive = normalized.toLowerCase() === currentRepo.toLowerCase();

    if (defaultRepo && !isOfficialRepo && !isAlreadyActive) {
      const confirmOpts: Electron.MessageBoxOptions = {
        type: 'warning',
        buttons: ['Confirmar Repositório', 'Cancelar'],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
        title: 'Alterar Repositório de Atualizações',
        message: `Tens a certeza que queres alterar o repositório de atualizações para "${normalized}"?`,
        detail:
          `O repositório oficial é "${defaultRepo}".\n` +
          'As atualizações automáticas descarregam e executam ficheiros .exe a partir do repositório configurado. Só continua se confiares totalmente nesta origem.',
      };

      const confirm =
        mainWindow && !mainWindow.isDestroyed()
          ? await dialog.showMessageBox(mainWindow, confirmOpts)
          : await dialog.showMessageBox(confirmOpts);

      if (confirm.response !== 0) {
        return {
          ok: false,
          repo: currentRepo,
          error: 'Alteração do repositório de atualizações cancelada pelo utilizador.',
        };
      }
    }

    const res = appUpdater.setRepo(normalized);
    if (res.ok) {
      store.saveUpdateRepo(res.repo);
      if (officialCarPack) officialCarPack.setRepo(res.repo);
    }
    return res;
  });

  handleIpc('updater:check', () => {
    const cfg = store.get();
    return appUpdater.checkForUpdates(cfg.updateRepo);
  });

  handleIpc('updater:download', () => appUpdater.downloadUpdate());

  handleIpc('updater:installAndRestart', async () => {
    mapHubWindow.closeAndCancel();
    carPackHubWindow.closeAndCancel();
    shutokoInstaller.cancel();
    if (officialCarPack) officialCarPack.pause();
    if (serverManager.getState().status !== 'stopped') {
      await serverManager.stop();
    }
    if (networkHelper.hasActiveUpnpMapping()) {
      await networkHelper.teardownUpnp();
    }
    return appUpdater.installUpdateAndRestart();
  });

  // Utilities
  handleIpc('util:copyText', (_event, text: string) => {
    try {
      const safeText = String(text ?? '').slice(0, MAX_CLIPBOARD_TEXT_CHARS);
      clipboard.writeText(safeText);
    } catch (err) {
      console.warn(
        '[main] clipboard.writeText failed:',
        err instanceof Error ? err.message : String(err)
      );
    }
  });

  // Shared Contract E: Safe Electron clipboard read (capped at 64 KB, never throws on locked clipboard)
  handleIpc('util:readClipboard', (): string => {
    try {
      return String(clipboard.readText() ?? '').slice(0, MAX_CLIPBOARD_TEXT_CHARS);
    } catch (err) {
      console.warn(
        '[main] clipboard.readText failed:',
        err instanceof Error ? err.message : String(err)
      );
      return '';
    }
  });

  handleIpc('util:openExternal', (_event, url: string) => openExternalUrl(url));
  handleIpc('util:openPath', (_event, targetPath: string) => {
    const checked = validateAllowedLocalOpenPath(targetPath, store.get());
    if (!checked.ok) {
      return { ok: false, error: checked.error };
    }
    return openLocalPath(checked.resolved);
  });

  // Frameless Window Controls
  handleIpc('window:minimize', () => {
    mainWindow?.minimize();
  });

  handleIpc('window:maximizeToggle', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  handleIpc('window:close', () => {
    mainWindow?.close();
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  // Forward module events to Renderer only in the primary instance
  serverManager.on('state', (state: ServerState) => {
    sendToRenderer('server:stateChanged', state);
  });

  serverManager.on('log', (entry: LogEntry) => {
    sendToRenderer('server:log', entry);
  });

  serverManager.on('nearMiss', (ev: NearMissEvent) => {
    sendToRenderer('server:nearMiss', ev);
  });

  networkHelper.on('statusChanged', (status: NetworkStatus) => {
    sendToRenderer('network:statusChanged', status);
  });

  shutokoInstaller.on('stateChanged', (state: MapInstallState) => {
    sendToRenderer('maps:installStateChanged', state);
  });

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app
    .whenReady()
    .then(() => {
      store = new ConfigStore();
      const cfg = store.get();

      appUpdater = new AppUpdater(cfg.updateRepo);
      appUpdater.on('stateChanged', (state: UpdateState) => {
        sendToRenderer('updater:stateChanged', state);
      });

      officialCarPack = new OfficialCarPackManager(
        cfg.updateRepo,
        cfg.autoSyncOfficialCarPack !== false,
        cfg.officialCarServerIds
      );
      officialCarPack.on('stateChanged', (state: OfficialCarPackState) => {
        sendToRenderer('officialCars:stateChanged', state);
      });
      void officialCarPack.deduplicateSameDriveHardlinks(cfg.paths).catch(() => {});

      // Auto-detect once on initial boot if no paths have been set yet
      const allPathsEmpty =
        !cfg.paths.beamngInstallDir &&
        !cfg.paths.beamngUserDir &&
        !cfg.paths.beammpLauncherExe &&
        !cfg.paths.beammpServerExe;

      if (allPathsEmpty) {
        const detected = autoDetectPaths(cfg.paths);
        store.savePaths(detected.paths);
      }

      const initialPort = store.get().serverConfig.port;
      serverManager.setNetworkInfo(getLanIp(), initialPort);
      networkHelper.setPort(initialPort);
      void networkHelper.probeFirewallStatus(initialPort);
      configureDefaultSessionCsp();
      registerIpcHandlers();
      void detectHardware();
      createWindow();

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          createWindow();
        }
      });
    })
    .catch((err) => {
      console.error(
        '[main] Fatal error during app.whenReady():',
        err instanceof Error ? err.stack || err.message : String(err)
      );
      app.quit();
    });

  app.on('before-quit', (event) => {
    cleanupGameLauncher();
    mapHubWindow.closeAndCancel();
    carPackHubWindow.closeAndCancel();
    shutokoInstaller.cancel();
    if (officialCarPack) {
      officialCarPack.pause();
    }
    if (isQuitting) return;
    const needsServerStop = serverManager.getState().status !== 'stopped';
    const needsUpnpTeardown = networkHelper.hasActiveUpnpMapping();
    if (needsServerStop || needsUpnpTeardown) {
      event.preventDefault();
      isQuitting = true;
      const tasks: Promise<unknown>[] = [];
      if (needsServerStop) tasks.push(serverManager.stop());
      if (needsUpnpTeardown) tasks.push(networkHelper.teardownUpnp());

      let finished = false;
      const completeQuit = () => {
        if (finished) return;
        finished = true;
        clearTimeout(hardTimeout);
        app.quit();
      };
      const hardTimeout = setTimeout(() => {
        console.warn('[main] Shutdown cleanup timed out after 6s; forcing quit.');
        completeQuit();
      }, QUIT_HARD_TIMEOUT_MS);
      hardTimeout.unref();

      void Promise.allSettled(tasks).finally(completeQuit);
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
