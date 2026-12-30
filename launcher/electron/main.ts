import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage } from 'electron';
import fs from 'fs';
import path from 'path';
import type {
  AppPaths,
  InstalledMapInfo,
  LocalPerformanceSettings,
  LogEntry,
  MapInstallState,
  NearMissEvent,
  NetworkStatus,
  NoHesiSettings,
  RecentServer,
  ServerConfig,
  ServerState,
  UpdateState,
} from '../src/types/ipc';
import { downloadBeamMPServer } from './services/beammpDownloader';
import {
  applyPreLaunchPerfProfile,
  getPerfBackupStatus,
  restoreBeamngGraphicsBackup,
} from './services/beamngPerfConfig';
import { autoDetectPaths, checkPaths } from './services/detector';
import {
  getLanIp,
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
  scanInstalledMaps,
  SHUTOKO_OFFICIAL_URL,
  ShutokoAutoInstaller,
  validateDirectMapUrl,
} from './services/mapManager';
import { getModSyncStatus, syncModAll } from './services/modSync';
import { NetworkHelper } from './services/networkHelper';
import { ServerManager } from './services/serverManager';
import { AppUpdater } from './services/updater';
import { ConfigStore } from './store';

let mainWindow: BrowserWindow | null = null;
let store: ConfigStore;
let appUpdater: AppUpdater;
const serverManager = new ServerManager();
const networkHelper = new NetworkHelper();
const shutokoInstaller = new ShutokoAutoInstaller();
const mapHubWindow = new MapHubWindowController();
let isQuitting = false;
let didInitialUpdateCheck = false;

function getDevServerUrl(): string {
  if (process.env.VITE_DEV_SERVER_URL) {
    return process.env.VITE_DEV_SERVER_URL;
  }
  if (process.argv.includes('--dev')) {
    return 'http://localhost:5173';
  }
  return '';
}

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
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
    backgroundColor: '#0B0D12',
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
      setTimeout(() => {
        const effectiveRepo = appUpdater.getState().repo;
        if (effectiveRepo) {
          void appUpdater.checkForUpdates(effectiveRepo);
        }
      }, 3000);
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const devUrl = getDevServerUrl();
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  // Config
  ipcMain.handle('config:get', () => store.get());

  ipcMain.handle('config:savePaths', (_event, paths: AppPaths) => {
    return store.savePaths(paths);
  });

  ipcMain.handle('config:saveServerConfig', (_event, cfg: ServerConfig) => {
    const updated = store.saveServerConfig(cfg);
    if (serverManager.getState().status === 'stopped') {
      serverManager.setNetworkInfo(getLanIp(), updated.serverConfig.port);
    }
    networkHelper.setPort(updated.serverConfig.port);
    return updated;
  });

  ipcMain.handle('config:saveNoHesiSettings', (_event, settings: NoHesiSettings) => {
    return store.saveNoHesiSettings(settings);
  });

  ipcMain.handle('config:saveLocalPerformance', (_event, perf: LocalPerformanceSettings) => {
    const updated = store.saveLocalPerformance(perf);
    if (updated.paths.beamngUserDir) {
      writeLocalPerfFile(updated.paths.beamngUserDir, updated.localPerformance);
    }
    return updated;
  });

  ipcMain.handle('config:saveRecentServers', (_event, servers: RecentServer[]) => {
    return store.saveRecentServers(servers);
  });

  // Hardware Detection & Pre-Launch BeamNG Graphics Optimizer
  ipcMain.handle('perf:detectHardware', () => detectHardware());

  ipcMain.handle('perf:applyPreLaunchPerf', async () => {
    const cfg = store.get();
    const hwInfo = await detectHardware();
    if (cfg.paths.beamngUserDir) {
      writeLocalPerfFile(cfg.paths.beamngUserDir, cfg.localPerformance);
    }
    return applyPreLaunchPerfProfile(cfg.paths.beamngUserDir, cfg.localPerformance, hwInfo);
  });

  ipcMain.handle('perf:restoreGraphicsBackup', () => {
    const cfg = store.get();
    return restoreBeamngGraphicsBackup(cfg.paths.beamngUserDir);
  });

  ipcMain.handle('perf:getPerfBackupStatus', () => {
    const cfg = store.get();
    return getPerfBackupStatus(cfg.paths.beamngUserDir);
  });

  // Custom & Shutoko Map Importer
  ipcMain.handle('maps:listInstalled', () => {
    const cfg = store.get();
    return scanInstalledMaps(cfg.paths);
  });

  ipcMain.handle('maps:browseAndImportZip', async () => {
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

  ipcMain.handle('maps:importZipPath', (_event, zipPath: string) => {
    const cfg = store.get();
    return importMapZip(zipPath, cfg.paths);
  });

  ipcMain.handle('maps:autoInstallShutoko', () => {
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
    const handleShutokoInstalled = (map: InstalledMapInfo) => {
      const latest = store.get();
      store.saveNoHesiSettings({
        ...latest.nohesiSettings,
        mapId: 'custom',
        customMapPath: map.levelPath,
      });
    };

    return shutokoInstaller.autoInstall(
      cfg.paths,
      cfg.shutokoDownloadUrl,
      effectiveRepo,
      handleShutokoInstalled,
      () => {
        const latestCfg = store.get();
        mapHubWindow.open({
          parentWindow: mainWindow,
          initialUrl: SHUTOKO_OFFICIAL_URL,
          paths: latestCfg.paths,
          icon: resolveWindowIcon(),
          onStateChange: (patch) => {
            shutokoInstaller.setExternalState(patch);
          },
          onInstalled: handleShutokoInstalled,
        });
      }
    );
  });

  ipcMain.handle('maps:cancelAutoInstall', () => {
    mapHubWindow.closeAndCancel();
    shutokoInstaller.cancel();
    return { ok: true };
  });

  ipcMain.handle('maps:getInstallState', () => shutokoInstaller.getState());

  ipcMain.handle('maps:setShutokoDownloadUrl', (_event, url: string) => {
    const validated = validateDirectMapUrl(url);
    if (validated === null) {
      return {
        ok: false,
        url: store.get().shutokoDownloadUrl,
        error:
          'Link inválido. Insere um link direto HTTPS válido (ex: https://.../shutoko.zip) ou deixa vazio para limpar.',
      };
    }
    store.saveShutokoDownloadUrl(validated);
    return {
      ok: true,
      url: validated,
    };
  });

  // Setup & Detection
  ipcMain.handle('setup:autoDetect', () => {
    const current = store.get();
    const detected = autoDetectPaths(current.paths);
    store.savePaths(detected.paths);
    return detected;
  });

  ipcMain.handle('setup:checkPaths', (_event, paths: AppPaths) => {
    return checkPaths(paths);
  });

  ipcMain.handle('setup:browsePath', async (_event, kind: 'file' | 'folder', title?: string) => {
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

  ipcMain.handle('setup:downloadBeamMPServer', async () => {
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
  ipcMain.handle('mod:getStatus', () => {
    const cfg = store.get();
    return getModSyncStatus(cfg.paths, cfg.lastModSyncAt);
  });

  ipcMain.handle('mod:syncAll', () => {
    const cfg = store.get();
    const result = syncModAll(cfg.paths, cfg.nohesiSettings);
    if (cfg.paths.beamngUserDir) {
      writeLocalPerfFile(cfg.paths.beamngUserDir, cfg.localPerformance);
    }
    if (result.ok) {
      store.setLastModSyncAt(result.status.lastSyncedAt ?? Date.now());
    }
    return result;
  });

  // BeamMP Server Control
  ipcMain.handle('server:getState', () => serverManager.getState());
  ipcMain.handle('server:getLogs', () => serverManager.getLogs());

  ipcMain.handle('server:start', async () => {
    const cfg = store.get();
    const res = await serverManager.start(cfg, getLanIp());
    if (res.ok) {
      store.setLastModSyncAt(Date.now());
      triggerAutoUpnp(cfg.serverConfig.port);
    }
    return res;
  });

  ipcMain.handle('server:stop', async () => {
    const [res] = await Promise.all([serverManager.stop(), networkHelper.teardownUpnp()]);
    return res;
  });

  ipcMain.handle('server:restart', async () => {
    const cfg = store.get();
    const res = await serverManager.restart(cfg, getLanIp());
    if (res.ok) {
      store.setLastModSyncAt(Date.now());
      triggerAutoUpnp(cfg.serverConfig.port);
    }
    return res;
  });

  ipcMain.handle('server:sendCommand', (_event, cmd: string) => serverManager.sendCommand(cmd));

  // Game Launchers & Network
  ipcMain.handle('game:launchBeamMP', async (_event, connectAddress?: string) => {
    const cfg = store.get();
    return launchBeamMP(cfg, connectAddress);
  });

  ipcMain.handle('game:launchSolo', async () => {
    const cfg = store.get();
    const res = await launchSolo(cfg);
    if (res.ok) {
      store.setLastModSyncAt(Date.now());
    }
    return res;
  });

  ipcMain.handle('game:getLanIp', () => getLanIp());

  // Multiplayer Network Helper (UPnP, VPN detection, Firewall, Friend Invite)
  ipcMain.handle('network:getStatus', () => {
    const cfg = store.get();
    return networkHelper.getStatus(cfg.serverConfig.port);
  });

  ipcMain.handle('network:setupUpnp', () => {
    const cfg = store.get();
    return networkHelper.setupUpnp(cfg.serverConfig.port);
  });

  ipcMain.handle('network:openFirewall', () => {
    const cfg = store.get();
    return networkHelper.openFirewall(cfg.serverConfig.port, cfg.paths.beammpServerExe);
  });

  ipcMain.handle('network:copyInvite', () => {
    const cfg = store.get();
    const effectiveRepo = appUpdater?.getState().repo || cfg.updateRepo;
    const invite = networkHelper.buildInvite(
      cfg.serverConfig.name,
      effectiveRepo,
      cfg.serverConfig.port
    );
    try {
      clipboard.writeText(invite.text);
      return invite;
    } catch {
      return { ...invite, ok: false };
    }
  });

  // Auto-Updater (GitHub Releases)
  ipcMain.handle('updater:getState', () => appUpdater.getState());

  ipcMain.handle('updater:setRepo', (_event, repo: string) => {
    const res = appUpdater.setRepo(repo);
    if (res.ok) {
      store.saveUpdateRepo(res.repo);
    }
    return res;
  });

  ipcMain.handle('updater:check', () => {
    const cfg = store.get();
    return appUpdater.checkForUpdates(cfg.updateRepo);
  });

  ipcMain.handle('updater:download', () => appUpdater.downloadUpdate());

  ipcMain.handle('updater:installAndRestart', async () => {
    mapHubWindow.closeAndCancel();
    shutokoInstaller.cancel();
    if (serverManager.getState().status !== 'stopped') {
      await serverManager.stop();
    }
    if (networkHelper.hasActiveUpnpMapping()) {
      await networkHelper.teardownUpnp();
    }
    return appUpdater.installUpdateAndRestart();
  });

  // Utilities
  ipcMain.handle('util:copyText', (_event, text: string) => {
    clipboard.writeText(String(text ?? ''));
  });

  ipcMain.handle('util:openExternal', (_event, url: string) => openExternalUrl(url));
  ipcMain.handle('util:openPath', (_event, targetPath: string) => openLocalPath(targetPath));

  // Frameless Window Controls
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:maximizeToggle', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });
}

// Forward ServerManager events to Renderer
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

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    store = new ConfigStore();
    const cfg = store.get();

    appUpdater = new AppUpdater(cfg.updateRepo);
    appUpdater.on('stateChanged', (state: UpdateState) => {
      sendToRenderer('updater:stateChanged', state);
    });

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
    registerIpcHandlers();
    void detectHardware();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('before-quit', (event) => {
    mapHubWindow.closeAndCancel();
    shutokoInstaller.cancel();
    if (isQuitting) return;
    const needsServerStop = serverManager.getState().status !== 'stopped';
    const needsUpnpTeardown = networkHelper.hasActiveUpnpMapping();
    if (needsServerStop || needsUpnpTeardown) {
      event.preventDefault();
      isQuitting = true;
      const tasks: Promise<unknown>[] = [];
      if (needsServerStop) tasks.push(serverManager.stop());
      if (needsUpnpTeardown) tasks.push(networkHelper.teardownUpnp());
      void Promise.allSettled(tasks).finally(() => {
        app.quit();
      });
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
