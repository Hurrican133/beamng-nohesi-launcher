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

export type GameplayPresetId =
  | 'chill_cruise'
  | 'nohesi_classic'
  | 'insane_traffic'
  | 'wrong_way_chaos';

export type BonusEventKind =
  | 'near_miss'
  | 'close_call'
  | 'wrong_way'
  | 'thread_needle'
  | 'speed_demon'
  | 'speed_trap'
  | 'tandem';

export type TrafficAiStyle = 'realistic' | 'highway_flow' | 'aggressive';

export interface NoHesiSettings {
  presetId?: GameplayPresetId | 'custom';
  mapId: string;
  customMapPath: string;
  trafficCount: number;
  trafficSpeedKmh: number;
  trafficRisk: number;
  trafficAiMode: 'traffic' | 'random';
  trafficAiStyle: TrafficAiStyle;
  modernTrafficFleet: boolean;
  trafficSignalsAndLights: boolean;
  trafficPoliceEnabled: boolean;
  minScoreSpeedKmh: number;
  nearMissDistanceM: number;
  closeCallDistanceM: number;
  multiplierDecaySec: number;
  crashResetsCombo: boolean;
  autoSpawnTraffic: boolean;
  smartTrafficVariance: boolean;
  smartTrafficRecycle: boolean;
  simpleTrafficVehicles: boolean;
  starterVehicleEnabled: boolean;
  starterVehicleModel: string;
  starterVehicleConfig: string;
  activeSpawnZoneId: string;
  adminPlayers?: string[];
}

export type PerfProfileId = 'auto' | 'quality' | 'balanced_70' | 'ultra_fps';

export type GfxBackend = 'auto' | 'd3d12' | 'vulkan' | 'dx11';

export interface DisplayMonitorInfo {
  id: string; // BeamNG format: '//./DISPLAY1'
  label: string; // e.g. 'Monitor 1 · 1920×1080'
  width: number;
  height: number;
  primary: boolean;
}

export interface HardwareInfo {
  cpuName: string;
  cpuCores: number;
  cpuThreads: number;
  ramGB: number;
  gpuName: string;
  gpuVramMB: number;
  recommendedProfile: Exclude<PerfProfileId, 'auto'>;
  recommendedBackend: Exclude<GfxBackend, 'auto'>;
  recommendedTrafficCap: number;
  summary: string;
  displays?: DisplayMonitorInfo[];
}

export interface PerfBackupStatus {
  hasBackup: boolean;
  backupPath: string;
  savedAt: number | null;
  activeProfile: string | null;
}

export interface ApplyPreLaunchPerfResult {
  ok: boolean;
  applied: boolean;
  resolvedProfile: string;
  error?: string;
}

export interface RestoreGraphicsBackupResult {
  ok: boolean;
  restored: boolean;
  error?: string;
}

export interface LocalPerformanceSettings {
  useVulkan: boolean;
  adaptiveFpsEnabled: boolean;
  targetFps: number;
  localMaxTraffic: number; // 0 = auto/server setting, 4..24 = local PC cap
  forceSimpleTraffic: boolean;
  lightHudMode: boolean;
  perfProfile: PerfProfileId;
  gfxBackend: GfxBackend;
  preOptimizeBeforeLaunch: boolean;
  displayMonitor?: string; // '' = auto, 'primary' = Windows primary, or '//./DISPLAY1'
}

export interface SpawnPointInfo {
  objectname: string;
  title: string;
}

export interface InstalledMapInfo {
  id: string; // e.g. 'c1' or 'shuto_expressway'
  title: string; // from info.json or formatted id
  levelPath: string; // e.g. '/levels/c1/info.json'
  zipName: string; // e.g. 'shutoko_expressway.zip'
  sourcePath: string;
  inServerClient: boolean;
  inBeamngMods: boolean;
  isShutoko: boolean;
  spawnPoints: SpawnPointInfo[];
}

export interface ImportMapResult {
  ok: boolean;
  map?: InstalledMapInfo;
  copiedTargets: string[];
  warnings: string[];
  error?: string;
}

export interface RemoveMapResult {
  ok: boolean;
  removedTargets: string[];
  warnings: string[];
  error?: string;
}

export interface SavePathsResult {
  ok: boolean;
  config?: PersistedAppConfig;
  error?: string;
}

export type MapInstallStatus =
  | 'idle'
  | 'scanning-downloads'
  | 'browsing-hub'
  | 'watching-downloads'
  | 'resolving-url'
  | 'downloading'
  | 'installing'
  | 'done'
  | 'error';

export interface MapInstallState {
  status: MapInstallStatus;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  message: string;
  watchDir?: string;
  installedMap?: InstalledMapInfo;
  error?: string;
}

export type FeaturedCarPackId = 'japan_jdm' | 'audi_pack' | 'bmw_pack';

export type CarPackHubOpenOptions =
  | string
  | { packId?: FeaturedCarPackId; url?: string; title?: string };

export interface CarPackVehicleInfo {
  key: string;
  name: string;
  brand: string;
}

export interface InstalledCarPackInfo {
  id: string;
  title: string;
  zipName: string;
  sourcePath: string;
  sizeBytes: number;
  vehicleCount: number;
  vehicles: CarPackVehicleInfo[];
  inBeamngMods: boolean;
  inServerClient: boolean;
  isJapanCarPack: boolean;
  matchedPackIds?: FeaturedCarPackId[];
}

export interface ImportCarPackResult {
  ok: boolean;
  packs: InstalledCarPackInfo[];
  copiedTargets: string[];
  warnings: string[];
  error?: string;
}

export interface RemoveCarPackResult {
  ok: boolean;
  removedTargets: string[];
  warnings: string[];
  error?: string;
}

export type CarPackInstallStatus =
  | 'idle'
  | 'browsing-hub'
  | 'downloading'
  | 'installing'
  | 'done'
  | 'error';

export interface CarPackInstallState {
  status: CarPackInstallStatus;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  message: string;
  activePackId?: FeaturedCarPackId;
  activePackTitle?: string;
  activePackUrl?: string;
  installedPacks?: InstalledCarPackInfo[];
  error?: string;
}

export type OfficialCarCategory = 'euro' | 'jdm';

export type OfficialCarServerPresetId =
  | 'fast_8'
  | 'audi_jdm'
  | 'bmw_jdm'
  | 'full_22'
  | 'custom';

export interface OfficialCarItemStatus {
  id: string;
  title: string;
  brand: string;
  category: OfficialCarCategory;
  vehicleDir: string;
  configCount: number;
  zipName: string;
  sizeBytes: number;
  installed: boolean;
  inBeamngMods: boolean;
  inServerClient: boolean;
  enabledOnServer: boolean;
  isHeavy?: boolean;
  partialBytes: number;
}

export type OfficialCarPackStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'paused'
  | 'installing'
  | 'up-to-date'
  | 'error';

export interface OfficialCarPackState {
  status: OfficialCarPackStatus;
  releaseTag: string;
  autoSyncEnabled: boolean;
  installedCount: number;
  totalCount: number;
  installedBytes: number;
  totalBytes: number;
  downloadedBytes: number;
  percent: number;
  serverPreset: OfficialCarServerPresetId;
  serverEnabledCount: number;
  serverEnabledBytes: number;
  currentCarId?: string;
  currentCarTitle?: string;
  currentCarPercent?: number;
  speedBytesPerSec: number;
  items: OfficialCarItemStatus[];
  message: string;
  error?: string;
}

export type InviteMethod =
  | 'upnp-public'
  | 'radmin'
  | 'tailscale'
  | 'zerotier'
  | 'hamachi'
  | 'lan';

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

export interface NetworkDiagnosticResult {
  ok: boolean;
  port: number;
  checkedAddress: string;
  methodLabel: string;
  serverListening: boolean;
  firewallAllowed: boolean;
  vpnActive: boolean;
  summary: string;
  details: string[];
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
  localPerformance: LocalPerformanceSettings;
  recentServers: RecentServer[];
  lastModSyncAt?: number;
  updateRepo: string;
  shutokoDownloadUrl: string;
  autoSyncOfficialCarPack?: boolean;
  officialCarServerIds?: string[];
}

export interface ModSyncStatus {
  serverClientZip: { exists: boolean; path: string };
  serverPlugin: { exists: boolean; path: string };
  beamngSoloZip: { exists: boolean; path: string };
  inSync: boolean;
  pendingServerRestart?: boolean;
  outOfSyncReason?: string;
  lastSyncedAt?: number;
}

export interface ModSyncResult {
  ok: boolean;
  syncedTargets: string[];
  warnings: string[];
  pendingServerRestart?: boolean;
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
  kind: BonusEventKind;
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

export interface NoHesiPerfAPI {
  detectHardware: () => Promise<HardwareInfo>;
  applyPreLaunchPerf: () => Promise<ApplyPreLaunchPerfResult>;
  restoreGraphicsBackup: () => Promise<RestoreGraphicsBackupResult>;
  getPerfBackupStatus: () => Promise<PerfBackupStatus>;
}

export interface NoHesiAPI {
  config: {
    get: () => Promise<PersistedAppConfig>;
    savePaths: (paths: AppPaths) => Promise<SavePathsResult>;
    saveServerConfig: (cfg: ServerConfig) => Promise<PersistedAppConfig>;
    saveNoHesiSettings: (settings: NoHesiSettings) => Promise<PersistedAppConfig>;
    saveLocalPerformance: (perf: LocalPerformanceSettings) => Promise<PersistedAppConfig>;
    saveRecentServers: (servers: RecentServer[]) => Promise<PersistedAppConfig>;
  };
  perf: NoHesiPerfAPI;
  maps: {
    listInstalled: () => Promise<InstalledMapInfo[]>;
    openHub: (url?: string) => Promise<ActionResult>;
    browseAndImportZip: () => Promise<ImportMapResult>;
    importZipPath: (zipPath: string) => Promise<ImportMapResult>;
    remove: (zipName: string) => Promise<RemoveMapResult>;
    autoInstallShutoko: () => Promise<ImportMapResult & { watching?: boolean }>;
    cancelAutoInstall: () => Promise<ActionResult>;
    getInstallState: () => Promise<MapInstallState>;
    setShutokoDownloadUrl: (url: string) => Promise<{ ok: boolean; url: string; error?: string }>;
    onInstallStateChanged: (cb: (state: MapInstallState) => void) => () => void;
  };
  carPacks: {
    listInstalled: () => Promise<InstalledCarPackInfo[]>;
    openHub: (options?: CarPackHubOpenOptions) => Promise<{ ok: boolean; error?: string }>;
    browseAndImportZip: () => Promise<ImportCarPackResult>;
    remove: (zipName: string) => Promise<RemoveCarPackResult>;
    cancelInstall: () => Promise<ActionResult>;
    getInstallState: () => Promise<CarPackInstallState>;
    onInstallStateChanged: (cb: (state: CarPackInstallState) => void) => () => void;
  };
  officialCars: {
    getState: () => Promise<OfficialCarPackState>;
    sync: (options?: { silent?: boolean }) => Promise<ActionResult>;
    pause: () => Promise<ActionResult>;
    cancel: () => Promise<ActionResult>;
    setAutoSync: (enabled: boolean) => Promise<OfficialCarPackState>;
    setServerCars: (
      carIds: string[]
    ) => Promise<ActionResult & { state?: OfficialCarPackState }>;
    applyServerPreset: (
      presetId: Exclude<OfficialCarServerPresetId, 'custom'>
    ) => Promise<ActionResult & { state?: OfficialCarPackState }>;
    removeAll: () => Promise<ActionResult>;
    onStateChanged: (cb: (state: OfficialCarPackState) => void) => () => void;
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
    copyInvite: (
      preferredMethod?: InviteMethod
    ) => Promise<{ ok: boolean; text: string; address: string }>;
    diagnose: (preferredMethod?: InviteMethod) => Promise<NetworkDiagnosticResult>;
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
    readClipboard: () => Promise<string>;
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
    nohesiApi?: NoHesiPerfAPI;
  }
}
