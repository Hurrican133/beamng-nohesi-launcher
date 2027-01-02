import { contextBridge, ipcRenderer } from 'electron';
import type {
  ActionResult,
  AppPaths,
  ApplyPreLaunchPerfResult,
  CarPackHubOpenOptions,
  CarPackInstallState,
  DetectionResult,
  DownloadBeamMPServerResult,
  DownloadProgress,
  HardwareInfo,
  ImportCarPackResult,
  ImportMapResult,
  InstalledCarPackInfo,
  InstalledMapInfo,
  InviteMethod,
  LaunchBeamMPResult,
  LocalPerformanceSettings,
  LogEntry,
  MapInstallState,
  ModSyncResult,
  ModSyncStatus,
  NearMissEvent,
  NetworkDiagnosticResult,
  NetworkStatus,
  NoHesiAPI,
  NoHesiPerfAPI,
  NoHesiSettings,
  OfficialCarPackState,
  OfficialCarServerPresetId,
  PerfBackupStatus,
  PersistedAppConfig,
  RecentServer,
  RemoveCarPackResult,
  RemoveMapResult,
  RestoreGraphicsBackupResult,
  SavePathsResult,
  ServerConfig,
  ServerState,
  SetUpdateRepoResult,
  UpdateState,
} from '../src/types/ipc';

const perfApi: NoHesiPerfAPI = {
  detectHardware: (): Promise<HardwareInfo> => ipcRenderer.invoke('perf:detectHardware'),
  applyPreLaunchPerf: (): Promise<ApplyPreLaunchPerfResult> =>
    ipcRenderer.invoke('perf:applyPreLaunchPerf'),
  restoreGraphicsBackup: (): Promise<RestoreGraphicsBackupResult> =>
    ipcRenderer.invoke('perf:restoreGraphicsBackup'),
  getPerfBackupStatus: (): Promise<PerfBackupStatus> =>
    ipcRenderer.invoke('perf:getPerfBackupStatus'),
};

const api: NoHesiAPI = {
  config: {
    get: (): Promise<PersistedAppConfig> => ipcRenderer.invoke('config:get'),
    savePaths: (paths: AppPaths): Promise<SavePathsResult> =>
      ipcRenderer.invoke('config:savePaths', paths),
    saveServerConfig: (cfg: ServerConfig): Promise<PersistedAppConfig> =>
      ipcRenderer.invoke('config:saveServerConfig', cfg),
    saveNoHesiSettings: (settings: NoHesiSettings): Promise<PersistedAppConfig> =>
      ipcRenderer.invoke('config:saveNoHesiSettings', settings),
    saveLocalPerformance: (perf: LocalPerformanceSettings): Promise<PersistedAppConfig> =>
      ipcRenderer.invoke('config:saveLocalPerformance', perf),
    saveRecentServers: (servers: RecentServer[]): Promise<PersistedAppConfig> =>
      ipcRenderer.invoke('config:saveRecentServers', servers),
  },
  perf: perfApi,
  maps: {
    listInstalled: (): Promise<InstalledMapInfo[]> => ipcRenderer.invoke('maps:listInstalled'),
    openHub: (url?: string): Promise<ActionResult> => ipcRenderer.invoke('maps:openHub', url),
    browseAndImportZip: (): Promise<ImportMapResult> =>
      ipcRenderer.invoke('maps:browseAndImportZip'),
    importZipPath: (zipPath: string): Promise<ImportMapResult> =>
      ipcRenderer.invoke('maps:importZipPath', zipPath),
    remove: (zipName: string): Promise<RemoveMapResult> =>
      ipcRenderer.invoke('maps:remove', zipName),
    autoInstallShutoko: (): Promise<ImportMapResult & { watching?: boolean }> =>
      ipcRenderer.invoke('maps:autoInstallShutoko'),
    cancelAutoInstall: (): Promise<ActionResult> =>
      ipcRenderer.invoke('maps:cancelAutoInstall'),
    getInstallState: (): Promise<MapInstallState> =>
      ipcRenderer.invoke('maps:getInstallState'),
    setShutokoDownloadUrl: (
      url: string
    ): Promise<{ ok: boolean; url: string; error?: string }> =>
      ipcRenderer.invoke('maps:setShutokoDownloadUrl', url),
    onInstallStateChanged: (cb: (state: MapInstallState) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: MapInstallState) => cb(state);
      ipcRenderer.on('maps:installStateChanged', listener);
      return () => {
        ipcRenderer.removeListener('maps:installStateChanged', listener);
      };
    },
  },
  carPacks: {
    listInstalled: (): Promise<InstalledCarPackInfo[]> =>
      ipcRenderer.invoke('carPacks:listInstalled'),
    openHub: (options?: CarPackHubOpenOptions): Promise<ActionResult> =>
      ipcRenderer.invoke('carPacks:openHub', options),
    browseAndImportZip: (): Promise<ImportCarPackResult> =>
      ipcRenderer.invoke('carPacks:browseAndImportZip'),
    remove: (zipName: string): Promise<RemoveCarPackResult> =>
      ipcRenderer.invoke('carPacks:remove', zipName),
    cancelInstall: (): Promise<ActionResult> =>
      ipcRenderer.invoke('carPacks:cancelInstall'),
    getInstallState: (): Promise<CarPackInstallState> =>
      ipcRenderer.invoke('carPacks:getInstallState'),
    onInstallStateChanged: (cb: (state: CarPackInstallState) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: CarPackInstallState) =>
        cb(state);
      ipcRenderer.on('carPacks:installStateChanged', listener);
      return () => {
        ipcRenderer.removeListener('carPacks:installStateChanged', listener);
      };
    },
  },
  officialCars: {
    getState: (): Promise<OfficialCarPackState> => ipcRenderer.invoke('officialCars:getState'),
    sync: (options?: { silent?: boolean }): Promise<ActionResult> =>
      ipcRenderer.invoke('officialCars:sync', options),
    pause: (): Promise<ActionResult> => ipcRenderer.invoke('officialCars:pause'),
    cancel: (): Promise<ActionResult> => ipcRenderer.invoke('officialCars:cancel'),
    setAutoSync: (enabled: boolean): Promise<OfficialCarPackState> =>
      ipcRenderer.invoke('officialCars:setAutoSync', enabled),
    setServerCars: (
      carIds: string[]
    ): Promise<ActionResult & { state?: OfficialCarPackState }> =>
      ipcRenderer.invoke('officialCars:setServerCars', carIds),
    applyServerPreset: (
      presetId: Exclude<OfficialCarServerPresetId, 'custom'>
    ): Promise<ActionResult & { state?: OfficialCarPackState }> =>
      ipcRenderer.invoke('officialCars:applyServerPreset', presetId),
    removeAll: (): Promise<ActionResult> => ipcRenderer.invoke('officialCars:removeAll'),
    onStateChanged: (cb: (state: OfficialCarPackState) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: OfficialCarPackState) =>
        cb(state);
      ipcRenderer.on('officialCars:stateChanged', listener);
      return () => {
        ipcRenderer.removeListener('officialCars:stateChanged', listener);
      };
    },
  },
  setup: {
    autoDetect: (): Promise<{ paths: AppPaths; status: DetectionResult }> =>
      ipcRenderer.invoke('setup:autoDetect'),
    checkPaths: (paths: AppPaths): Promise<DetectionResult> =>
      ipcRenderer.invoke('setup:checkPaths', paths),
    browsePath: (kind: 'file' | 'folder', title?: string): Promise<string | null> =>
      ipcRenderer.invoke('setup:browsePath', kind, title),
    downloadBeamMPServer: (): Promise<DownloadBeamMPServerResult> =>
      ipcRenderer.invoke('setup:downloadBeamMPServer'),
    onDownloadProgress: (cb: (progress: DownloadProgress) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, progress: DownloadProgress) =>
        cb(progress);
      ipcRenderer.on('setup:downloadProgress', listener);
      return () => {
        ipcRenderer.removeListener('setup:downloadProgress', listener);
      };
    },
  },
  mod: {
    getStatus: (): Promise<ModSyncStatus> => ipcRenderer.invoke('mod:getStatus'),
    syncAll: (): Promise<ModSyncResult> => ipcRenderer.invoke('mod:syncAll'),
  },
  server: {
    getState: (): Promise<ServerState> => ipcRenderer.invoke('server:getState'),
    getLogs: (): Promise<LogEntry[]> => ipcRenderer.invoke('server:getLogs'),
    start: (): Promise<ActionResult> => ipcRenderer.invoke('server:start'),
    stop: (): Promise<ActionResult> => ipcRenderer.invoke('server:stop'),
    restart: (): Promise<ActionResult> => ipcRenderer.invoke('server:restart'),
    sendCommand: (cmd: string): Promise<ActionResult> =>
      ipcRenderer.invoke('server:sendCommand', cmd),
    onStateChanged: (cb: (state: ServerState) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: ServerState) => cb(state);
      ipcRenderer.on('server:stateChanged', listener);
      return () => {
        ipcRenderer.removeListener('server:stateChanged', listener);
      };
    },
    onLog: (cb: (entry: LogEntry) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, entry: LogEntry) => cb(entry);
      ipcRenderer.on('server:log', listener);
      return () => {
        ipcRenderer.removeListener('server:log', listener);
      };
    },
    onNearMiss: (cb: (ev: NearMissEvent) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, ev: NearMissEvent) => cb(ev);
      ipcRenderer.on('server:nearMiss', listener);
      return () => {
        ipcRenderer.removeListener('server:nearMiss', listener);
      };
    },
  },
  game: {
    launchBeamMP: (connectAddress?: string): Promise<LaunchBeamMPResult> =>
      ipcRenderer.invoke('game:launchBeamMP', connectAddress),
    launchSolo: (): Promise<ActionResult> => ipcRenderer.invoke('game:launchSolo'),
    getLanIp: (): Promise<string> => ipcRenderer.invoke('game:getLanIp'),
  },
  network: {
    getStatus: (): Promise<NetworkStatus> => ipcRenderer.invoke('network:getStatus'),
    setupUpnp: (): Promise<NetworkStatus> => ipcRenderer.invoke('network:setupUpnp'),
    openFirewall: (): Promise<ActionResult> => ipcRenderer.invoke('network:openFirewall'),
    copyInvite: (
      preferredMethod?: InviteMethod
    ): Promise<{ ok: boolean; text: string; address: string }> =>
      ipcRenderer.invoke('network:copyInvite', preferredMethod),
    diagnose: (preferredMethod?: InviteMethod): Promise<NetworkDiagnosticResult> =>
      ipcRenderer.invoke('network:diagnose', preferredMethod),
    onStatusChanged: (cb: (status: NetworkStatus) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, status: NetworkStatus) => cb(status);
      ipcRenderer.on('network:statusChanged', listener);
      return () => {
        ipcRenderer.removeListener('network:statusChanged', listener);
      };
    },
  },
  updater: {
    getState: (): Promise<UpdateState> => ipcRenderer.invoke('updater:getState'),
    setRepo: (repo: string): Promise<SetUpdateRepoResult> =>
      ipcRenderer.invoke('updater:setRepo', repo),
    check: (): Promise<UpdateState> => ipcRenderer.invoke('updater:check'),
    download: (): Promise<ActionResult> => ipcRenderer.invoke('updater:download'),
    installAndRestart: (): Promise<ActionResult> =>
      ipcRenderer.invoke('updater:installAndRestart'),
    onStateChanged: (cb: (state: UpdateState) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: UpdateState) => cb(state);
      ipcRenderer.on('updater:stateChanged', listener);
      return () => {
        ipcRenderer.removeListener('updater:stateChanged', listener);
      };
    },
  },
  util: {
    copyText: (text: string): Promise<void> => ipcRenderer.invoke('util:copyText', text),
    readClipboard: (): Promise<string> => ipcRenderer.invoke('util:readClipboard'),
    openExternal: (url: string): Promise<ActionResult> =>
      ipcRenderer.invoke('util:openExternal', url),
    openPath: (targetPath: string): Promise<ActionResult> =>
      ipcRenderer.invoke('util:openPath', targetPath),
  },
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
    maximizeToggle: (): Promise<void> => ipcRenderer.invoke('window:maximizeToggle'),
    close: (): Promise<void> => ipcRenderer.invoke('window:close'),
  },
};

contextBridge.exposeInMainWorld('nohesi', api);
contextBridge.exposeInMainWorld('nohesiApi', perfApi);
