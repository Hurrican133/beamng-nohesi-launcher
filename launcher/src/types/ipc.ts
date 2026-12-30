export interface AppPaths {
  beamngInstallDir: string;
  beamngUserDir: string;
  beammpLauncherExe: string;
  beammpServerExe: string;
}

export interface PathStatusItem {
  found: boolean;
  path: string;
  detail?: string;
}

export interface DetectionResult {
  beamngInstallDir: PathStatusItem;
  beamngUserDir: PathStatusItem;
  beammpLauncherExe: PathStatusItem;
  beammpServerExe: PathStatusItem;
}

export interface ServerConfig {
  name: string;
  description: string;
  authKey: string;
  map: string;
  maxPlayers: number;
  maxCars: number;
  port: number;
  isPrivate: boolean;
  debug: boolean;
}

export interface NoHesiSettings {
  mapId: string;
  customMapPath: string;
  trafficCount: number;
  trafficSpeedKmh: number;
  trafficRisk: number;
  trafficAiMode: 'traffic' | 'random';
  minScoreSpeedKmh: number;
  nearMissDistanceM: number;
  closeCallDistanceM: number;
  multiplierDecaySec: number;
  crashResetsCombo: boolean;
  autoSpawnTraffic: boolean;
}

export type InviteMethod = 'upnp-public' | 'radmin' | 'tailscale' | 'zerotier' | 'lan';

export interface VpnInterface {
  provider: 'radmin' | 'tailscale' | 'zerotier' | 'hamachi';
  label: string;
  ip: string;
}

export interface NetworkStatus {
  port: number;
  lanIp: string;
  publicIp: string;
  upnpStatus: 'idle' | 'mapping' | 'mapped' | 'failed';
  upnpMessage: string;
  vpnInterfaces: VpnInterface[];
  bestIp: string;
  bestAddress: string; // bestIp:port
  bestMethod: InviteMethod;
  bestMethodLabel: string;
  firewallRuleAdded: boolean;
}

export interface RecentServer {
  id: string;
  name: string;
  address: string; // host:port
  lastUsedAt: number;
  favorite?: boolean;
}

export interface PersistedAppConfig {
  paths: AppPaths;
  serverConfig: ServerConfig;
  nohesiSettings: NoHesiSettings;
  recentServers: RecentServer[];
  lastModSyncAt?: number;
  updateRepo: string;
}

export interface ModSyncStatus {
  serverClientZip: { exists: boolean; path: string };
  serverPlugin: { exists: boolean; path: string };
  beamngSoloZip: { exists: boolean; path: string };
  inSync: boolean;
  lastSyncedAt?: number;
}

export interface ModSyncResult {
  ok: boolean;
  syncedTargets: string[];
  warnings: string[];
  error?: string;
  status: ModSyncStatus;
}

export interface PlayerInfo {
  id: number;
  name: string;
}

export interface LeaderboardEntry {
  id: number;
  name: string;
  score: number;
  bestScore: number;
  multiplier: number;
  nearMisses: number;
  speedKmh: number;
}

export interface NearMissEvent {
  id: number;
  ts: number;
  playerName: string;
  kind: 'near_miss' | 'close_call';
  points: number;
  multiplier: number;
  speedKmh: number;
}

export interface LogEntry {
  id: number;
  ts: number;
  stream: 'stdout' | 'stderr' | 'system';
  line: string;
}

export interface ServerState {
  status: 'stopped' | 'starting' | 'running' | 'error';
  pid?: number;
  startedAt?: number;
  lanAddress: string;
  port: number;
  players: PlayerInfo[];
  leaderboard: LeaderboardEntry[];
  errorMessage?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export interface DownloadProgress {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  stage: 'resolving' | 'downloading' | 'done' | 'error';
  message?: string;
}

export interface DownloadBeamMPServerResult {
  ok: boolean;
  path?: string;
  error?: string;
}

export interface LaunchBeamMPResult extends ActionResult {
  copiedToClipboard: boolean;
}

export type UpdateStatus =
  | 'idle'
  | 'not-configured'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'error';

export interface UpdateState {
  status: UpdateStatus;
  repo: string;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  assetName?: string;
  assetSize?: number;
  downloadUrl?: string;
  downloadedFilePath?: string;
  downloadPercent: number;
  downloadedBytes: number;
  totalBytes: number;
  isPortable: boolean;
  error?: string;
  checkedAt?: number;
}

export interface SetUpdateRepoResult {
  ok: boolean;
  repo: string;
  error?: string;
}

export interface NoHesiAPI {
  config: {
    get: () => Promise<PersistedAppConfig>;
    savePaths: (paths: AppPaths) => Promise<PersistedAppConfig>;
    saveServerConfig: (cfg: ServerConfig) => Promise<PersistedAppConfig>;
    saveNoHesiSettings: (settings: NoHesiSettings) => Promise<PersistedAppConfig>;
    saveRecentServers: (servers: RecentServer[]) => Promise<PersistedAppConfig>;
  };
  setup: {
    autoDetect: () => Promise<{ paths: AppPaths; status: DetectionResult }>;
    checkPaths: (paths: AppPaths) => Promise<DetectionResult>;
    browsePath: (kind: 'file' | 'folder', title?: string) => Promise<string | null>;
    downloadBeamMPServer: () => Promise<DownloadBeamMPServerResult>;
    onDownloadProgress: (cb: (progress: DownloadProgress) => void) => () => void;
  };
  mod: {
    getStatus: () => Promise<ModSyncStatus>;
    syncAll: () => Promise<ModSyncResult>;
  };
  server: {
    getState: () => Promise<ServerState>;
    getLogs: () => Promise<LogEntry[]>;
    start: () => Promise<ActionResult>;
    stop: () => Promise<ActionResult>;
    restart: () => Promise<ActionResult>;
    sendCommand: (cmd: string) => Promise<ActionResult>;
    onStateChanged: (cb: (state: ServerState) => void) => () => void;
    onLog: (cb: (entry: LogEntry) => void) => () => void;
    onNearMiss: (cb: (ev: NearMissEvent) => void) => () => void;
  };
  game: {
    launchBeamMP: (connectAddress?: string) => Promise<LaunchBeamMPResult>;
    launchSolo: () => Promise<ActionResult>;
    getLanIp: () => Promise<string>;
  };
  network: {
    getStatus: () => Promise<NetworkStatus>;
    setupUpnp: () => Promise<NetworkStatus>;
    openFirewall: () => Promise<ActionResult>;
    copyInvite: () => Promise<{ ok: boolean; text: string; address: string }>;
    onStatusChanged: (cb: (status: NetworkStatus) => void) => () => void;
  };
  updater: {
    getState: () => Promise<UpdateState>;
    setRepo: (repo: string) => Promise<SetUpdateRepoResult>;
    check: () => Promise<UpdateState>;
    download: () => Promise<ActionResult>;
    installAndRestart: () => Promise<ActionResult>;
    onStateChanged: (cb: (state: UpdateState) => void) => () => void;
  };
  util: {
    copyText: (text: string) => Promise<void>;
    openExternal: (url: string) => Promise<ActionResult>;
    openPath: (targetPath: string) => Promise<ActionResult>;
  };
  window: {
    minimize: () => Promise<void>;
    maximizeToggle: () => Promise<void>;
    close: () => Promise<void>;
  };
}

declare global {
  interface Window {
    nohesi?: NoHesiAPI;
  }
}
