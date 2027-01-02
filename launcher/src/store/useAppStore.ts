import { create } from 'zustand';
import type {
  ActionResult,
  AppPaths,
  CarPackHubOpenOptions,
  CarPackInstallState,
  DetectionResult,
  DownloadProgress,
  GameplayPresetId,
  ImportCarPackResult,
  ImportMapResult,
  InstalledCarPackInfo,
  InstalledMapInfo,
  InviteMethod,
  LocalPerformanceSettings,
  LogEntry,
  MapInstallState,
  ModSyncResult,
  ModSyncStatus,
  NearMissEvent,
  NetworkDiagnosticResult,
  NetworkStatus,
  NoHesiSettings,
  OfficialCarPackState,
  OfficialCarServerPresetId,
  PersistedAppConfig,
  RecentServer,
  RemoveCarPackResult,
  RemoveMapResult,
  ServerConfig,
  ServerState,
  SetUpdateRepoResult,
  UpdateState,
} from '../types/ipc';
import {
  BUILTIN_MAPS,
  DEFAULT_LOCAL_PERFORMANCE,
  DEFAULT_NOHESI_SETTINGS,
  detectActivePreset,
  getGameplayPreset,
  getGfxBackendShortLabel,
  getPerfProfileShortLabel,
  getStarterVehicleLabel,
} from '../constants/presets';

export type AppTab = 'home' | 'content' | 'console' | 'settings' | 'setup';
export type NavTab = AppTab;
export type SettingsSubTab = 'performance' | 'traffic' | 'server' | 'setup';
export type ContentSubTab = 'maps' | 'cars' | 'starter';

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export function resolveMapDisplayName(
  settings: NoHesiSettings,
  installedMaps: InstalledMapInfo[] = []
): string {
  if (settings.mapId === 'custom') {
    const trimmed = settings.customMapPath.trim();
    if (!trimmed) return 'Shutoko / Mapa Custom';
    const matchedInstalled = installedMaps.find(
      (m) => m.levelPath.toLowerCase() === trimmed.toLowerCase()
    );
    if (matchedInstalled) {
      return matchedInstalled.title;
    }
    const match = trimmed.match(/\/levels\/([^/]+)\//i);
    if (match) {
      const slug = match[1];
      if (/shuto|shutoko|c1|tokyo|wangan|srp/i.test(slug)) {
        return `Shutoko · ${slug}`;
      }
      return `Custom · ${slug}`;
    }
    return `Custom · ${trimmed}`;
  }
  const found = BUILTIN_MAPS.find((p) => p.id === settings.mapId);
  return found ? found.label : settings.mapId;
}

export function resolveMapJsonPath(settings: NoHesiSettings): string {
  if (settings.mapId === 'custom') {
    return settings.customMapPath.trim() || '/levels/west_coast_usa/info.json';
  }
  return `/levels/${settings.mapId}/info.json`;
}

function normalizeGitHubRepoInput(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\/(releases|issues|pulls|tree|blob)(\/.*)?$/i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
}

function normalizeConfig(raw: PersistedAppConfig): PersistedAppConfig {
  const rawAdminPlayers = Array.isArray(raw.nohesiSettings?.adminPlayers)
    ? raw.nohesiSettings.adminPlayers
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim().slice(0, 48))
        .filter(Boolean)
        .slice(0, 16)
    : [];

  const mergedNoHesi: NoHesiSettings = {
    ...DEFAULT_NOHESI_SETTINGS,
    ...raw.nohesiSettings,
    trafficAiStyle:
      raw.nohesiSettings?.trafficAiStyle === 'realistic' ||
      raw.nohesiSettings?.trafficAiStyle === 'highway_flow' ||
      raw.nohesiSettings?.trafficAiStyle === 'aggressive'
        ? raw.nohesiSettings.trafficAiStyle
        : DEFAULT_NOHESI_SETTINGS.trafficAiStyle,
    modernTrafficFleet: raw.nohesiSettings?.modernTrafficFleet ?? true,
    trafficSignalsAndLights: raw.nohesiSettings?.trafficSignalsAndLights ?? true,
    trafficPoliceEnabled: raw.nohesiSettings?.trafficPoliceEnabled ?? false,
    autoSpawnTraffic: raw.nohesiSettings?.autoSpawnTraffic ?? true,
    smartTrafficVariance: raw.nohesiSettings?.smartTrafficVariance ?? true,
    smartTrafficRecycle: raw.nohesiSettings?.smartTrafficRecycle ?? true,
    simpleTrafficVehicles: raw.nohesiSettings?.simpleTrafficVehicles ?? true,
    starterVehicleEnabled: raw.nohesiSettings?.starterVehicleEnabled ?? true,
    starterVehicleModel: raw.nohesiSettings?.starterVehicleModel || 'etkc',
    starterVehicleConfig: raw.nohesiSettings?.starterVehicleConfig ?? '',
    activeSpawnZoneId: raw.nohesiSettings?.activeSpawnZoneId || 'default',
    adminPlayers: rawAdminPlayers,
  };
  mergedNoHesi.presetId = detectActivePreset(mergedNoHesi);

  const mergedPerf: LocalPerformanceSettings = {
    ...DEFAULT_LOCAL_PERFORMANCE,
    ...(raw.localPerformance ?? {}),
    displayMonitor: raw.localPerformance?.displayMonitor ?? '',
  };

  return {
    ...raw,
    nohesiSettings: mergedNoHesi,
    localPerformance: mergedPerf,
    shutokoDownloadUrl: typeof raw.shutokoDownloadUrl === 'string' ? raw.shutokoDownloadUrl : '',
    autoSyncOfficialCarPack:
      typeof raw.autoSyncOfficialCarPack === 'boolean' ? raw.autoSyncOfficialCarPack : true,
  };
}

const DEFAULT_CONFIG: PersistedAppConfig = {
  paths: {
    beamngInstallDir: '',
    beamngUserDir: '',
    beammpLauncherExe: '',
    beammpServerExe: '',
  },
  serverConfig: {
    name: 'NoHesi PT · Autoestrada',
    description: 'Tráfego denso, Near-Miss & Leaderboard em tempo real.',
    authKey: '',
    map: '/levels/west_coast_usa/info.json',
    maxPlayers: 10,
    maxCars: 24,
    port: 30814,
    isPrivate: true,
    debug: false,
  },
  nohesiSettings: { ...DEFAULT_NOHESI_SETTINGS },
  localPerformance: { ...DEFAULT_LOCAL_PERFORMANCE },
  recentServers: [],
  updateRepo: '',
  shutokoDownloadUrl: '',
  autoSyncOfficialCarPack: true,
};

const DEFAULT_OFFICIAL_CAR_PACK_STATE: OfficialCarPackState = {
  status: 'idle',
  releaseTag: 'cars-v1',
  autoSyncEnabled: true,
  installedCount: 0,
  totalCount: 0,
  installedBytes: 0,
  totalBytes: 0,
  downloadedBytes: 0,
  percent: 0,
  serverPreset: 'full_22',
  serverEnabledCount: 0,
  serverEnabledBytes: 0,
  speedBytesPerSec: 0,
  items: [],
  message: '',
};

const DEFAULT_MAP_INSTALL_STATE: MapInstallState = {
  status: 'idle',
  percent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  message: '',
};

const DEFAULT_CAR_PACK_INSTALL_STATE: CarPackInstallState = {
  status: 'idle',
  percent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  message: '',
};

const EMPTY_DETECTION: DetectionResult = {
  beamngInstallDir: { found: false, path: '' },
  beamngUserDir: { found: false, path: '' },
  beammpLauncherExe: { found: false, path: '' },
  beammpServerExe: { found: false, path: '' },
};

const EMPTY_MOD_STATUS: ModSyncStatus = {
  serverClientZip: { exists: false, path: '' },
  serverPlugin: { exists: false, path: '' },
  beamngSoloZip: { exists: false, path: '' },
  inSync: false,
};

const EMPTY_SERVER_STATE: ServerState = {
  status: 'stopped',
  lanAddress: '127.0.0.1',
  port: 30814,
  players: [],
  leaderboard: [],
};

const EMPTY_NETWORK_STATUS: NetworkStatus = {
  port: 30814,
  lanIp: '127.0.0.1',
  publicIp: '',
  upnpStatus: 'idle',
  upnpMessage: '',
  vpnInterfaces: [],
  bestIp: '127.0.0.1',
  bestAddress: '127.0.0.1:30814',
  bestMethod: 'lan',
  bestMethodLabel: 'Apenas Rede Local (LAN)',
  firewallRuleAdded: false,
};

const PREVIEW_NETWORK_STATUS: NetworkStatus = {
  port: 30814,
  lanIp: '192.168.1.24',
  publicIp: '85.242.19.104',
  upnpStatus: 'mapped',
  upnpMessage: 'Porta 30814 aberta automaticamente via UPnP.',
  vpnInterfaces: [
    {
      provider: 'radmin',
      label: 'Radmin VPN',
      ip: '26.114.82.19',
    },
  ],
  bestIp: '26.114.82.19',
  bestAddress: '26.114.82.19:30814',
  bestMethod: 'radmin',
  bestMethodLabel: 'Radmin VPN',
  firewallRuleAdded: true,
};

const DEFAULT_UPDATE_STATE: UpdateState = {
  status: 'not-configured',
  repo: '',
  currentVersion: '',
  downloadPercent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  isPortable: false,
};

const PREVIEW_UPDATE_STATE: UpdateState = {
  status: 'up-to-date',
  repo: 'Hurrican133/beamng-nohesi-launcher',
  currentVersion: '6.4.1',
  latestVersion: '6.4.1',
  downloadPercent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  isPortable: false,
  checkedAt: Date.now() - 1000 * 60 * 4,
};

// Mock data used strictly when previewing the Vite UI outside Electron
const PREVIEW_CONFIG: PersistedAppConfig = {
  paths: {
    beamngInstallDir: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\BeamNG.drive',
    beamngUserDir: 'C:\\Users\\Jogador\\AppData\\Local\\BeamNG.drive\\0.41',
    beammpLauncherExe: 'C:\\Users\\Jogador\\AppData\\Roaming\\BeamMP-Launcher\\BeamMP-Launcher.exe',
    beammpServerExe: 'C:\\BeamMP-Server\\BeamMP-Server.exe',
  },
  serverConfig: {
    name: 'NoHesi PT · Autoestrada Lisboa',
    description: 'Tráfego denso · Near-Miss & Close-Call Leaderboard.',
    authKey: 'demo-keymaster-0000-0000-0000',
    map: '/levels/west_coast_usa/info.json',
    maxPlayers: 10,
    maxCars: 24,
    port: 30814,
    isPrivate: true,
    debug: false,
  },
  nohesiSettings: { ...DEFAULT_NOHESI_SETTINGS },
  localPerformance: { ...DEFAULT_LOCAL_PERFORMANCE },
  recentServers: [
    {
      id: 'srv-1',
      name: 'NoHesi Amigos · Radmin',
      address: '26.114.82.19:30814',
      lastUsedAt: Date.now() - 1000 * 60 * 35,
      favorite: true,
    },
    {
      id: 'srv-2',
      name: 'Shutoko Night Run PT',
      address: '192.168.1.42:30814',
      lastUsedAt: Date.now() - 1000 * 60 * 60 * 14,
      favorite: false,
    },
  ],
  lastModSyncAt: Date.now() - 1000 * 60 * 8,
  updateRepo: 'Hurrican133/beamng-nohesi-launcher',
  shutokoDownloadUrl: '',
};

const PREVIEW_DETECTION: DetectionResult = {
  beamngInstallDir: {
    found: true,
    path: PREVIEW_CONFIG.paths.beamngInstallDir,
    detail: 'BeamNG.drive.exe detetado (Preview)',
  },
  beamngUserDir: {
    found: true,
    path: PREVIEW_CONFIG.paths.beamngUserDir,
    detail: 'Versão 0.41',
  },
  beammpLauncherExe: {
    found: true,
    path: PREVIEW_CONFIG.paths.beammpLauncherExe,
    detail: 'Cliente pronto',
  },
  beammpServerExe: {
    found: true,
    path: PREVIEW_CONFIG.paths.beammpServerExe,
    detail: 'Servidor pronto',
  },
};

const PREVIEW_MOD_STATUS: ModSyncStatus = {
  serverClientZip: {
    exists: true,
    path: 'C:\\BeamMP-Server\\Resources\\Client\\NoHesi.zip',
  },
  serverPlugin: {
    exists: true,
    path: 'C:\\BeamMP-Server\\Resources\\Server\\NoHesi\\main.lua',
  },
  beamngSoloZip: {
    exists: true,
    path: 'C:\\Users\\Jogador\\AppData\\Local\\BeamNG.drive\\0.41\\mods\\NoHesi.zip',
  },
  inSync: true,
  lastSyncedAt: Date.now() - 1000 * 60 * 8,
};

const PREVIEW_SERVER_STATE: ServerState = {
  status: 'running',
  pid: 14820,
  startedAt: Date.now() - 1000 * 60 * 12,
  lanAddress: '192.168.1.24',
  port: 30814,
  players: [
    { id: 0, name: 'David_PT' },
    { id: 1, name: 'TiagoM3' },
    { id: 2, name: 'KikoGT3' },
  ],
  leaderboard: [
    {
      id: 0,
      name: 'David_PT',
      score: 48250,
      bestScore: 64900,
      multiplier: 4.8,
      nearMisses: 31,
      speedKmh: 214,
    },
    {
      id: 1,
      name: 'TiagoM3',
      score: 31900,
      bestScore: 52100,
      multiplier: 3.4,
      nearMisses: 22,
      speedKmh: 189,
    },
    {
      id: 2,
      name: 'KikoGT3',
      score: 14600,
      bestScore: 29450,
      multiplier: 2.1,
      nearMisses: 11,
      speedKmh: 162,
    },
  ],
};

const PREVIEW_LOGS: LogEntry[] = [
  {
    id: 1,
    ts: Date.now() - 60000,
    stream: 'system',
    line: '[Launcher] Modo Preview ativo (fora do Electron) — dados demonstrativos carregados.',
  },
  {
    id: 2,
    ts: Date.now() - 54000,
    stream: 'stdout',
    line: '[INFO] BeamMP Server v3.9.3 iniciado na porta 30814 (UDP/TCP).',
  },
  {
    id: 3,
    ts: Date.now() - 48000,
    stream: 'stdout',
    line: '[NoHesi] Plugin carregado: preset=nohesi_classic | mapa=/levels/west_coast_usa/info.json | tráfego=12 carros @ 110 km/h',
  },
  {
    id: 4,
    ts: Date.now() - 32000,
    stream: 'stdout',
    line: '[INFO] David_PT conectou-se ao servidor (Slot #0 · etkc).',
  },
  {
    id: 5,
    ts: Date.now() - 18000,
    stream: 'stdout',
    line: '[NoHesi] THREAD THE NEEDLE! TiagoM3 +3.100 pts (x4.2 @ 205 km/h)',
  },
  {
    id: 6,
    ts: Date.now() - 7000,
    stream: 'stdout',
    line: '[NoHesi] SPEED DEMON! David_PT +4.850 pts (x6.4 @ 248 km/h)',
  },
];

const PREVIEW_NEAR_MISSES: NearMissEvent[] = [
  {
    id: 105,
    ts: Date.now() - 5000,
    playerName: 'David_PT',
    kind: 'speed_demon',
    points: 4850,
    multiplier: 6.4,
    speedKmh: 248,
  },
  {
    id: 104,
    ts: Date.now() - 12000,
    playerName: 'TiagoM3',
    kind: 'thread_needle',
    points: 3100,
    multiplier: 4.2,
    speedKmh: 205,
  },
  {
    id: 103,
    ts: Date.now() - 21000,
    playerName: 'David_PT',
    kind: 'close_call',
    points: 2450,
    multiplier: 4.8,
    speedKmh: 214,
  },
  {
    id: 102,
    ts: Date.now() - 33000,
    playerName: 'KikoGT3',
    kind: 'wrong_way',
    points: 1840,
    multiplier: 3.1,
    speedKmh: 176,
  },
  {
    id: 101,
    ts: Date.now() - 47000,
    playerName: 'TiagoM3',
    kind: 'near_miss',
    points: 980,
    multiplier: 2.4,
    speedKmh: 162,
  },
];

let unsubscribeIPC: (() => void) | null = null;
let initPromise: Promise<void> | null = null;
let mockLogId = 100;
let previewInstallRunId = 0;
let downloadingUpdateInFlight = false;
let installingUpdateInFlight = false;

export function cleanupIPC(): void {
  if (unsubscribeIPC) {
    unsubscribeIPC();
    unsubscribeIPC = null;
  }
}

interface AppStoreState {
  activeTab: NavTab;
  settingsSubTab: SettingsSubTab;
  contentSubTab: ContentSubTab;
  firstRunDismissed: boolean;
  updatePopoverOpen: boolean;
  isInitialized: boolean;
  isPreviewMode: boolean;
  isBusy: {
    detecting: boolean;
    syncing: boolean;
    saving: boolean;
    serverAction: boolean;
    launchingGame: boolean;
    downloadingBeamMP: boolean;
  };
  config: PersistedAppConfig;
  detection: DetectionResult;
  modStatus: ModSyncStatus;
  beammpDownloadProgress: DownloadProgress | null;
  serverState: ServerState;
  networkStatus: NetworkStatus;
  networkDiagnostic: NetworkDiagnosticResult | null;
  diagnosingNetwork: boolean;
  upnpBusy: boolean;
  firewallBusy: boolean;
  updateState: UpdateState;
  logs: LogEntry[];
  nearMissFeed: NearMissEvent[];
  toasts: ToastItem[];
  installedMaps: InstalledMapInfo[];
  mapInstallState: MapInstallState;
  installedCarPacks: InstalledCarPackInfo[];
  carPackInstallState: CarPackInstallState;
  officialCarPackState: OfficialCarPackState;
  importingMap: boolean;
  savingShutokoUrl: boolean;
  savingPerf: boolean;

  setActiveTab: (tab: NavTab) => void;
  setSettingsSubTab: (tab: SettingsSubTab) => void;
  openSettingsTab: (tab: SettingsSubTab) => void;
  setContentSubTab: (tab: ContentSubTab) => void;
  openContent: (subTab?: ContentSubTab) => void;
  dismissFirstRun: () => void;
  setUpdatePopoverOpen: (open: boolean) => void;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  dismissMapInstallError: () => void;
  dismissCarPackInstallError: () => void;
  clearNetworkDiagnostic: () => void;

  setUpdateRepo: (repo: string) => Promise<SetUpdateRepoResult>;
  checkForUpdates: (silent?: boolean) => Promise<UpdateState>;
  downloadUpdate: () => Promise<boolean>;
  installUpdateAndRestart: () => Promise<boolean>;

  init: () => Promise<void>;
  autoDetectPaths: () => Promise<void>;
  updatePaths: (paths: AppPaths) => Promise<ActionResult>;
  browseAndSetPath: (
    field: keyof AppPaths,
    kind: 'file' | 'folder',
    title: string
  ) => Promise<void>;
  downloadBeamMPServer: () => Promise<boolean>;
  saveAllSettings: (
    serverConfig: ServerConfig,
    nohesiSettings: NoHesiSettings,
    syncAfter?: boolean
  ) => Promise<boolean>;
  syncMod: () => Promise<ModSyncResult | null>;

  // v2.0 Quick Presets, Maps, Starter Car & Local Performance
  applyGameplayPreset: (presetId: GameplayPresetId, syncAfter?: boolean) => Promise<boolean>;
  selectMapPreset: (mapId: string, customLevelPath?: string) => Promise<boolean>;
  setStarterVehicle: (
    model: string,
    configName?: string,
    enabled?: boolean
  ) => Promise<boolean>;
  saveLocalPerformance: (patch: Partial<LocalPerformanceSettings>) => Promise<boolean>;
  refreshInstalledMaps: () => Promise<InstalledMapInfo[]>;
  openMapHub: (url?: string) => Promise<ActionResult>;
  importMapZip: (zipPath?: string) => Promise<ImportMapResult | null>;
  removeMap: (zipName: string) => Promise<RemoveMapResult>;
  autoInstallShutoko: () => Promise<(ImportMapResult & { watching?: boolean }) | null>;
  cancelMapInstall: () => Promise<boolean>;
  saveShutokoDownloadUrl: (
    url: string
  ) => Promise<{ ok: boolean; url: string; error?: string }>;

  refreshInstalledCarPacks: () => Promise<InstalledCarPackInfo[]>;
  openCarPackHub: (options?: CarPackHubOpenOptions) => Promise<ActionResult>;
  browseAndImportCarPack: () => Promise<ImportCarPackResult>;
  removeCarPack: (zipName: string) => Promise<RemoveCarPackResult>;
  cancelCarPackInstall: () => Promise<void>;

  refreshOfficialCarPack: () => Promise<OfficialCarPackState>;
  syncOfficialCarPack: (silent?: boolean) => Promise<ActionResult>;
  pauseOfficialCarPack: () => Promise<void>;
  cancelOfficialCarPack: () => Promise<void>;
  setAutoSyncOfficialCarPack: (enabled: boolean) => Promise<void>;
  setServerOfficialCars: (carIds: string[]) => Promise<ActionResult>;
  applyOfficialCarServerPreset: (
    presetId: Exclude<OfficialCarServerPresetId, 'custom'>
  ) => Promise<ActionResult>;
  removeAllOfficialCars: () => Promise<ActionResult>;

  startServer: (navigateToConsole?: boolean) => Promise<boolean>;
  stopServer: () => Promise<boolean>;
  restartServer: () => Promise<boolean>;
  sendServerCommand: (cmd: string) => Promise<boolean>;
  clearLogs: () => void;

  refreshNetworkStatus: () => Promise<NetworkStatus>;
  diagnoseNetwork: (preferredMethod?: InviteMethod) => Promise<NetworkDiagnosticResult>;
  setupUpnp: (silent?: boolean) => Promise<NetworkStatus>;
  openFirewall: () => Promise<boolean>;
  copyFriendInvite: (preferredMethod?: InviteMethod) => Promise<boolean>;
  copyNetworkInvite: (preferredMethod?: InviteMethod) => Promise<boolean>;

  launchBeamMP: (connectAddress?: string) => Promise<void>;
  launchSolo: () => Promise<void>;

  addRecentServer: (name: string, address: string) => Promise<void>;
  removeRecentServer: (id: string) => Promise<void>;
  toggleFavoriteServer: (id: string) => Promise<void>;

  copyToClipboard: (text: string, label?: string) => Promise<void>;
  openExternalUrl: (url: string) => Promise<void>;
  openLocalPath: (targetPath: string) => Promise<void>;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  activeTab: 'home',
  settingsSubTab: 'performance',
  contentSubTab: 'maps',
  firstRunDismissed: false,
  updatePopoverOpen: false,
  isInitialized: false,
  isPreviewMode: typeof window === 'undefined' || !window.nohesi,
  isBusy: {
    detecting: false,
    syncing: false,
    saving: false,
    serverAction: false,
    launchingGame: false,
    downloadingBeamMP: false,
  },
  config: DEFAULT_CONFIG,
  detection: EMPTY_DETECTION,
  modStatus: EMPTY_MOD_STATUS,
  beammpDownloadProgress: null,
  serverState: EMPTY_SERVER_STATE,
  networkStatus: EMPTY_NETWORK_STATUS,
  networkDiagnostic: null,
  diagnosingNetwork: false,
  upnpBusy: false,
  firewallBusy: false,
  updateState: DEFAULT_UPDATE_STATE,
  logs: [],
  nearMissFeed: [],
  toasts: [],
  installedMaps: [],
  mapInstallState: DEFAULT_MAP_INSTALL_STATE,
  installedCarPacks: [],
  carPackInstallState: DEFAULT_CAR_PACK_INSTALL_STATE,
  officialCarPackState: DEFAULT_OFFICIAL_CAR_PACK_STATE,
  importingMap: false,
  savingShutokoUrl: false,
  savingPerf: false,

  setActiveTab: (tab) => {
    if (tab === 'setup') {
      set({ activeTab: 'settings', settingsSubTab: 'setup' });
      return;
    }
    set({ activeTab: tab });
  },

  setSettingsSubTab: (tab) => set({ settingsSubTab: tab }),

  openSettingsTab: (tab) => set({ activeTab: 'settings', settingsSubTab: tab }),

  setContentSubTab: (tab) => set({ contentSubTab: tab }),

  openContent: (subTab) =>
    set((state) => ({
      activeTab: 'content',
      contentSubTab: subTab ?? state.contentSubTab,
    })),

  dismissFirstRun: () => set({ firstRunDismissed: true }),

  setUpdatePopoverOpen: (open) => set({ updatePopoverOpen: open }),

  dismissMapInstallError: () =>
    set((state) =>
      state.mapInstallState.status === 'error'
        ? { mapInstallState: DEFAULT_MAP_INSTALL_STATE }
        : state
    ),

  dismissCarPackInstallError: () =>
    set((state) =>
      state.carPackInstallState.status === 'error'
        ? { carPackInstallState: DEFAULT_CAR_PACK_INSTALL_STATE }
        : state
    ),

  clearNetworkDiagnostic: () => set({ networkDiagnostic: null }),

  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-4), { ...toast, id }],
    }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  init: async () => {
    const api = typeof window !== 'undefined' ? window.nohesi : undefined;

    if (!api) {
      if (!get().isInitialized) {
        set({
          isInitialized: true,
          isPreviewMode: true,
          config: normalizeConfig(PREVIEW_CONFIG),
          detection: PREVIEW_DETECTION,
          modStatus: PREVIEW_MOD_STATUS,
          serverState: PREVIEW_SERVER_STATE,
          networkStatus: PREVIEW_NETWORK_STATUS,
          updateState: PREVIEW_UPDATE_STATE,
          logs: PREVIEW_LOGS,
          nearMissFeed: PREVIEW_NEAR_MISSES,
          installedMaps: [],
          mapInstallState: DEFAULT_MAP_INSTALL_STATE,
          installedCarPacks: [],
          carPackInstallState: DEFAULT_CAR_PACK_INSTALL_STATE,
        });
      }
      return;
    }

    if (!unsubscribeIPC) {
      const unsubState = api.server.onStateChanged((serverState) => {
        set((state) => {
          const statusChanged = state.serverState.status !== serverState.status;
          const portChanged = state.serverState.port !== serverState.port;
          const shouldClearFeed =
            serverState.status === 'stopped' || serverState.status === 'starting';
          return {
            serverState,
            ...(shouldClearFeed ? { nearMissFeed: [] } : {}),
            ...(statusChanged || portChanged ? { networkDiagnostic: null } : {}),
          };
        });
      });

      const unsubLog = api.server.onLog((entry) => {
        set((state) => ({
          logs: [...state.logs, entry].slice(-500),
        }));
      });

      const unsubNearMiss = api.server.onNearMiss((ev) => {
        set((state) => ({
          nearMissFeed: [ev, ...state.nearMissFeed].slice(0, 35),
        }));
      });

      const unsubDownload = api.setup.onDownloadProgress((progress) => {
        set({ beammpDownloadProgress: progress });
      });

      const unsubUpdater = api.updater.onStateChanged((nextUpdateState) => {
        set({ updateState: nextUpdateState });
      });

      const unsubNetwork = api.network.onStatusChanged((networkStatus) => {
        set((state) => {
          const changed =
            state.networkStatus.port !== networkStatus.port ||
            state.networkStatus.bestAddress !== networkStatus.bestAddress ||
            state.networkStatus.upnpStatus !== networkStatus.upnpStatus ||
            state.networkStatus.firewallRuleAdded !== networkStatus.firewallRuleAdded;
          return {
            networkStatus,
            ...(changed ? { networkDiagnostic: null } : {}),
          };
        });
      });

      const unsubMapInstall = api.maps?.onInstallStateChanged
        ? api.maps.onInstallStateChanged((nextInstallState) => {
            const prev = get().mapInstallState;
            set({ mapInstallState: nextInstallState });

            if (
              nextInstallState.status === 'done' &&
              nextInstallState.installedMap &&
              (prev.status !== 'done' ||
                prev.installedMap?.levelPath !== nextInstallState.installedMap.levelPath)
            ) {
              void (async () => {
                try {
                  const [refreshedConfig, refreshedMaps, refreshedModStatus] = await Promise.all([
                    api.config.get(),
                    api.maps.listInstalled().catch(() => get().installedMaps),
                    api.mod.getStatus().catch(() => get().modStatus),
                  ]);
                  set({
                    config: normalizeConfig(refreshedConfig),
                    installedMaps: refreshedMaps,
                    modStatus: refreshedModStatus,
                  });
                } catch {
                  // Keep existing state if background refresh fails
                }
              })();

              get().addToast({
                kind: 'success',
                title: 'Shutoko instalado automaticamente e selecionado!',
                message: `${nextInstallState.installedMap.title} (${nextInstallState.installedMap.levelPath})`,
              });
            } else if (
              nextInstallState.status === 'error' &&
              nextInstallState.error &&
              (prev.status !== 'error' || prev.error !== nextInstallState.error)
            ) {
              get().addToast({
                kind: 'error',
                title: 'Erro ao instalar Shutoko',
                message: nextInstallState.error,
              });
            }
          })
        : () => {};

      const unsubCarPackInstall = api.carPacks?.onInstallStateChanged
        ? api.carPacks.onInstallStateChanged((nextState) => {
            const prev = get().carPackInstallState;
            set({ carPackInstallState: nextState });

            if (nextState.status === 'done' && prev.status !== 'done') {
              void (async () => {
                try {
                  const refreshedPacks = await api.carPacks.listInstalled();
                  set({ installedCarPacks: refreshedPacks });
                } catch {
                  // Keep existing state if background refresh fails
                }
              })();

              const packCount = nextState.installedPacks?.length ?? 0;
              const vehicleTotal =
                nextState.installedPacks?.reduce((acc, p) => acc + p.vehicleCount, 0) ?? 0;
              get().addToast({
                kind: 'success',
                title: 'Car Pack instalado com sucesso!',
                message:
                  nextState.message ||
                  (packCount > 0
                    ? `${packCount} pack(s) · ${vehicleTotal} carro(s) prontos na Garagem.`
                    : 'Pronto na Garagem (JDM & Mods).'),
              });
            } else if (
              nextState.status === 'error' &&
              nextState.error &&
              (prev.status !== 'error' || prev.error !== nextState.error)
            ) {
              get().addToast({
                kind: 'error',
                title: 'Erro ao instalar Car Pack',
                message: nextState.error,
              });
            }
          })
        : () => {};

      const unsubOfficialCars = api.officialCars?.onStateChanged
        ? api.officialCars.onStateChanged((nextState) => {
            const prev = get().officialCarPackState;
            set({ officialCarPackState: nextState });

            if (
              nextState.installedCount !== prev.installedCount ||
              (nextState.status === 'up-to-date' && prev.status !== 'up-to-date')
            ) {
              void (async () => {
                try {
                  const refreshedPacks = await api.carPacks.listInstalled();
                  set({ installedCarPacks: refreshedPacks });
                } catch {
                  // Ignore background refresh error
                }
              })();
            }

            if (
              nextState.status === 'up-to-date' &&
              prev.status !== 'up-to-date' &&
              prev.status !== 'idle' &&
              prev.installedCount < nextState.totalCount
            ) {
              get().addToast({
                kind: 'success',
                title: 'Pack Oficial NoHesi pronto!',
                message: `Todos os ${nextState.totalCount} carros oficiais estão sincronizados em Mods + Servidor.`,
              });
            } else if (
              nextState.status === 'error' &&
              nextState.error &&
              (prev.status !== 'error' || prev.error !== nextState.error)
            ) {
              get().addToast({
                kind: 'error',
                title: 'Erro ao sincronizar Pack Oficial',
                message: nextState.error,
              });
            }
          })
        : () => {};

      unsubscribeIPC = () => {
        unsubState();
        unsubLog();
        unsubNearMiss();
        unsubDownload();
        unsubUpdater();
        unsubNetwork();
        unsubMapInstall();
        unsubCarPackInstall();
        unsubOfficialCars();
      };
    }

    if (initPromise) {
      return initPromise;
    }
    if (get().isInitialized && !get().isPreviewMode) {
      return;
    }

    initPromise = (async () => {
      try {
        let config = normalizeConfig(await api.config.get());
        const allPathsEmpty =
          !config.paths.beamngInstallDir &&
          !config.paths.beamngUserDir &&
          !config.paths.beammpLauncherExe &&
          !config.paths.beammpServerExe;

        let detection: DetectionResult;
        if (allPathsEmpty) {
          const detected = await api.setup.autoDetect();
          const savedRes = await api.config.savePaths(detected.paths);
          config = normalizeConfig(savedRes.config ?? (await api.config.get()));
          detection = detected.status;
        } else {
          detection = await api.setup.checkPaths(config.paths);
        }

        const [
          modStatus,
          serverState,
          logs,
          lanIp,
          updateState,
          networkStatus,
          installedMaps,
          mapInstallState,
          installedCarPacks,
          carPackInstallState,
          officialCarPackState,
        ] = await Promise.all([
          api.mod.getStatus(),
          api.server.getState(),
          api.server.getLogs(),
          api.game.getLanIp(),
          api.updater.getState(),
          api.network.getStatus().catch(() => ({
            ...EMPTY_NETWORK_STATUS,
            port: config.serverConfig.port,
          })),
          api.maps ? api.maps.listInstalled().catch(() => []) : Promise.resolve([]),
          api.maps?.getInstallState
            ? api.maps.getInstallState().catch(() => DEFAULT_MAP_INSTALL_STATE)
            : Promise.resolve(DEFAULT_MAP_INSTALL_STATE),
          api.carPacks ? api.carPacks.listInstalled().catch(() => []) : Promise.resolve([]),
          api.carPacks?.getInstallState
            ? api.carPacks.getInstallState().catch(() => DEFAULT_CAR_PACK_INSTALL_STATE)
            : Promise.resolve(DEFAULT_CAR_PACK_INSTALL_STATE),
          api.officialCars?.getState
            ? api.officialCars.getState().catch(() => DEFAULT_OFFICIAL_CAR_PACK_STATE)
            : Promise.resolve(DEFAULT_OFFICIAL_CAR_PACK_STATE),
        ]);

        set({
          isInitialized: true,
          isPreviewMode: false,
          config,
          detection,
          modStatus,
          updateState,
          networkStatus,
          installedMaps,
          mapInstallState,
          installedCarPacks,
          carPackInstallState,
          officialCarPackState,
          serverState: {
            ...serverState,
            lanAddress: serverState.lanAddress || lanIp || '127.0.0.1',
            port: serverState.port || config.serverConfig.port,
          },
          logs: logs.slice(-500),
        });

        // Auto-sync Official NoHesi Car Pack on startup if enabled and cars are missing
        const hasAnyModTarget = Boolean(
          config.paths.beamngUserDir?.trim() || config.paths.beammpServerExe?.trim()
        );
        if (
          api.officialCars?.sync &&
          hasAnyModTarget &&
          config.autoSyncOfficialCarPack !== false &&
          officialCarPackState.totalCount > 0 &&
          officialCarPackState.installedCount < officialCarPackState.totalCount &&
          officialCarPackState.status !== 'downloading' &&
          officialCarPackState.status !== 'installing'
        ) {
          window.setTimeout(() => {
            const live = get();
            if (
              live.config.autoSyncOfficialCarPack !== false &&
              live.officialCarPackState.installedCount < live.officialCarPackState.totalCount &&
              live.officialCarPackState.status !== 'downloading' &&
              live.officialCarPackState.status !== 'installing'
            ) {
              void api.officialCars?.sync({ silent: true });
            }
          }, 1500);
        }
      } catch (err) {
        set({ isInitialized: true, isPreviewMode: false });
        get().addToast({
          kind: 'error',
          title: 'Erro ao inicializar launcher',
          message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        initPromise = null;
      }
    })();

    return initPromise;
  },

  autoDetectPaths: async () => {
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, detecting: true } }));
    try {
      if (!api) {
        set({
          detection: PREVIEW_DETECTION,
          config: { ...get().config, paths: PREVIEW_CONFIG.paths },
        });
        get().addToast({
          kind: 'success',
          title: 'Auto-deteção concluída (Preview)',
          message: 'Todos os 4 caminhos demonstrativos foram detetados.',
        });
        return;
      }

      const { paths, status } = await api.setup.autoDetect();
      const saveRes = await api.config.savePaths(paths);
      const updated = normalizeConfig(saveRes.config ?? (await api.config.get()));
      const [modStatus, installedMaps, installedCarPacks] = await Promise.all([
        api.mod.getStatus(),
        api.maps
          ? api.maps.listInstalled().catch(() => get().installedMaps)
          : Promise.resolve(get().installedMaps),
        api.carPacks
          ? api.carPacks.listInstalled().catch(() => get().installedCarPacks)
          : Promise.resolve(get().installedCarPacks),
      ]);
      set({ config: updated, detection: status, modStatus, installedMaps, installedCarPacks });

      const foundCount = Object.values(status).filter((item) => item.found).length;
      get().addToast({
        kind: foundCount === 4 ? 'success' : 'info',
        title: 'Auto-deteção concluída',
        message: `${foundCount} de 4 caminhos encontrados automaticamente.`,
      });
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Falha na auto-deteção',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, detecting: false } }));
    }
  },

  updatePaths: async (paths) => {
    const api = window.nohesi;
    if (!api) {
      set((s) => ({
        config: { ...s.config, paths },
        detection: {
          beamngInstallDir: { found: Boolean(paths.beamngInstallDir), path: paths.beamngInstallDir },
          beamngUserDir: { found: Boolean(paths.beamngUserDir), path: paths.beamngUserDir },
          beammpLauncherExe: { found: Boolean(paths.beammpLauncherExe), path: paths.beammpLauncherExe },
          beammpServerExe: { found: Boolean(paths.beammpServerExe), path: paths.beammpServerExe },
        },
      }));
      return { ok: true };
    }

    const saveRes = await api.config.savePaths(paths);
    if (!saveRes.ok) {
      return {
        ok: false,
        error: saveRes.error || 'Caminho inválido ou não permitido.',
      };
    }

    const updated = normalizeConfig(saveRes.config ?? (await api.config.get()));
    const [detection, modStatus, installedMaps, installedCarPacks] = await Promise.all([
      api.setup.checkPaths(updated.paths),
      api.mod.getStatus(),
      api.maps
        ? api.maps.listInstalled().catch(() => get().installedMaps)
        : Promise.resolve(get().installedMaps),
      api.carPacks
        ? api.carPacks.listInstalled().catch(() => get().installedCarPacks)
        : Promise.resolve(get().installedCarPacks),
    ]);
    set({ config: updated, detection, modStatus, installedMaps, installedCarPacks });
    return { ok: true };
  },

  browseAndSetPath: async (field, kind, title) => {
    const api = window.nohesi;
    if (!api) {
      get().addToast({
        kind: 'info',
        title: 'Seletor indisponível no browser',
        message: 'Abre o launcher via Electron para escolher ficheiros locais.',
      });
      return;
    }
    const picked = await api.setup.browsePath(kind, title);
    if (!picked) return;

    const nextPaths: AppPaths = {
      ...get().config.paths,
      [field]: picked,
    };
    const res = await get().updatePaths(nextPaths);
    if (res.ok) {
      get().addToast({
        kind: 'success',
        title: 'Caminho atualizado',
        message: picked,
      });
    } else {
      get().addToast({
        kind: 'error',
        title: 'Caminho rejeitado',
        message: res.error || `O ficheiro selecionado não é válido (${picked}).`,
      });
    }
  },

  downloadBeamMPServer: async () => {
    const api = window.nohesi;
    if (get().isBusy.downloadingBeamMP) return false;

    set((s) => ({
      isBusy: { ...s.isBusy, downloadingBeamMP: true },
      beammpDownloadProgress: {
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        stage: 'resolving',
        message: 'A consultar a última versão oficial do BeamMP-Server...',
      },
    }));

    try {
      if (!api) {
        const fakeTotal = 12 * 1024 * 1024;
        for (const pct of [25, 65, 100]) {
          await new Promise((r) => window.setTimeout(r, 220));
          set({
            beammpDownloadProgress: {
              percent: pct,
              downloadedBytes: Math.round((fakeTotal * pct) / 100),
              totalBytes: fakeTotal,
              stage: pct === 100 ? 'done' : 'downloading',
              message:
                pct === 100
                  ? 'BeamMP-Server.exe instalado com sucesso! (Preview)'
                  : 'A transferir BeamMP-Server.exe (Preview)...',
            },
          });
        }
        await get().updatePaths({
          ...get().config.paths,
          beammpServerExe: PREVIEW_CONFIG.paths.beammpServerExe,
        });
        get().addToast({
          kind: 'success',
          title: 'BeamMP-Server.exe instalado! (Preview)',
          message: PREVIEW_CONFIG.paths.beammpServerExe,
        });
        return true;
      }

      const res = await api.setup.downloadBeamMPServer();
      if (res.ok && res.path) {
        const nextPaths: AppPaths = {
          ...get().config.paths,
          beammpServerExe: res.path,
        };
        const saveRes = await api.config.savePaths(nextPaths);
        const updated = normalizeConfig(saveRes.config ?? (await api.config.get()));
        const [detection, modStatus, installedMaps, installedCarPacks] = await Promise.all([
          api.setup.checkPaths(updated.paths),
          api.mod.getStatus(),
          api.maps
            ? api.maps.listInstalled().catch(() => get().installedMaps)
            : Promise.resolve(get().installedMaps),
          api.carPacks
            ? api.carPacks.listInstalled().catch(() => get().installedCarPacks)
            : Promise.resolve(get().installedCarPacks),
        ]);
        set({ config: updated, detection, modStatus, installedMaps, installedCarPacks });
        get().addToast({
          kind: 'success',
          title: 'BeamMP-Server.exe instalado com sucesso!',
          message: res.path,
        });
        return true;
      }

      get().addToast({
        kind: 'error',
        title: 'Falha ao instalar BeamMP-Server',
        message: res.error || 'Verifica a tua ligação à internet e tenta novamente.',
      });
      return false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({
        beammpDownloadProgress: {
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          stage: 'error',
          message: msg,
        },
      });
      get().addToast({
        kind: 'error',
        title: 'Erro ao transferir BeamMP-Server',
        message: msg,
      });
      return false;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, downloadingBeamMP: false } }));
    }
  },

  saveAllSettings: async (serverConfig, nohesiSettings, syncAfter = false) => {
    if (get().isBusy.saving) return false;
    const api = window.nohesi;
    const prevPort = get().config.serverConfig.port;
    const normalizedSettings: NoHesiSettings = {
      ...nohesiSettings,
      presetId: detectActivePreset(nohesiSettings),
    };
    const syncedServerConfig: ServerConfig = {
      ...serverConfig,
      map: resolveMapJsonPath(normalizedSettings),
    };
    const portChanged = syncedServerConfig.port !== prevPort;

    set((s) => ({ isBusy: { ...s.isBusy, saving: true } }));
    try {
      if (!api) {
        set((s) => {
          const isLiveServer =
            s.serverState.status === 'running' || s.serverState.status === 'starting';
          return {
            config: {
              ...s.config,
              serverConfig: syncedServerConfig,
              nohesiSettings: normalizedSettings,
            },
            serverState: isLiveServer
              ? s.serverState
              : {
                  ...s.serverState,
                  port: syncedServerConfig.port,
                },
            networkStatus: isLiveServer
              ? s.networkStatus
              : {
                  ...s.networkStatus,
                  port: syncedServerConfig.port,
                  bestAddress: `${s.networkStatus.bestIp}:${syncedServerConfig.port}`,
                },
            ...(portChanged ? { networkDiagnostic: null } : {}),
          };
        });
        if (syncAfter) {
          await get().syncMod();
        } else {
          get().addToast({
            kind: 'success',
            title: 'Definições guardadas (Preview)',
          });
        }
        return true;
      }

      await api.config.saveServerConfig(syncedServerConfig);
      const updated = normalizeConfig(
        await api.config.saveNoHesiSettings(normalizedSettings)
      );
      const [latestNetwork, refreshedModStatus] = await Promise.all([
        api.network.getStatus().catch(() => get().networkStatus),
        api.mod.getStatus().catch(() => get().modStatus),
      ]);
      set((s) => {
        const isLiveServer =
          s.serverState.status === 'running' || s.serverState.status === 'starting';
        return {
          config: updated,
          networkStatus: latestNetwork,
          modStatus: refreshedModStatus,
          serverState: isLiveServer
            ? s.serverState
            : {
                ...s.serverState,
                port: updated.serverConfig.port,
              },
          ...(portChanged ? { networkDiagnostic: null } : {}),
        };
      });

      if (syncAfter) {
        const res = await get().syncMod();
        return Boolean(res?.ok);
      }

      get().addToast({
        kind: 'success',
        title: 'Definições guardadas',
        message: 'Configuração NoHesi e servidor atualizadas.',
      });
      return true;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao guardar definições',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, saving: false } }));
    }
  },

  applyGameplayPreset: async (presetId, syncAfter = false) => {
    if (get().isBusy.saving) return false;
    const preset = getGameplayPreset(presetId);
    if (!preset) return false;

    const current = get().config;
    const nextSettings: NoHesiSettings = {
      ...current.nohesiSettings,
      ...preset.values,
      presetId: preset.id,
    };

    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, saving: true } }));
    try {
      if (!api) {
        set((s) => ({
          config: {
            ...s.config,
            nohesiSettings: nextSettings,
          },
        }));
        if (syncAfter) {
          await get().syncMod();
        } else {
          get().addToast({
            kind: 'success',
            title: `Preset ${preset.label} aplicado`,
            message: `${preset.values.trafficCount} carros @ ${preset.values.trafficSpeedKmh} km/h · Risco ${preset.values.trafficRisk.toFixed(2)}`,
          });
        }
        return true;
      }

      const updated = normalizeConfig(await api.config.saveNoHesiSettings(nextSettings));
      const refreshedModStatus = await api.mod.getStatus().catch(() => get().modStatus);
      set({ config: updated, modStatus: refreshedModStatus });

      if (syncAfter) {
        await get().syncMod();
      } else {
        get().addToast({
          kind: 'success',
          title: `Preset ${preset.label} aplicado`,
          message: `${preset.values.trafficCount} carros @ ${preset.values.trafficSpeedKmh} km/h · Sincroniza ao iniciar a sala.`,
        });
      }
      return true;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao aplicar preset',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, saving: false } }));
    }
  },

  selectMapPreset: async (mapId, customLevelPath) => {
    if (get().isBusy.saving) return false;
    const current = get().config;
    const nextSettings: NoHesiSettings = {
      ...current.nohesiSettings,
      mapId,
      customMapPath:
        customLevelPath !== undefined ? customLevelPath : current.nohesiSettings.customMapPath,
      activeSpawnZoneId: 'default',
    };
    const nextServerConfig: ServerConfig = {
      ...current.serverConfig,
      map: resolveMapJsonPath(nextSettings),
    };

    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, saving: true } }));
    try {
      if (!api) {
        set((s) => ({
          config: {
            ...s.config,
            nohesiSettings: nextSettings,
            serverConfig: nextServerConfig,
          },
        }));
        get().addToast({
          kind: 'success',
          title: `Mapa selecionado: ${resolveMapDisplayName(nextSettings, get().installedMaps)}`,
          message: nextServerConfig.map,
        });
        return true;
      }

      // store.saveNoHesiSettings atomically updates serverConfig.map on disk
      const updated = normalizeConfig(await api.config.saveNoHesiSettings(nextSettings));
      const refreshedModStatus = await api.mod.getStatus().catch(() => get().modStatus);
      set({ config: updated, modStatus: refreshedModStatus });
      get().addToast({
        kind: 'success',
        title: `Mapa selecionado: ${resolveMapDisplayName(updated.nohesiSettings, get().installedMaps)}`,
        message: updated.serverConfig.map,
      });
      return true;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao selecionar mapa',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, saving: false } }));
    }
  },

  setStarterVehicle: async (model, configName, enabled) => {
    const current = get().config;
    const nextSettings: NoHesiSettings = {
      ...current.nohesiSettings,
      starterVehicleModel: model,
      starterVehicleConfig:
        configName !== undefined ? configName : current.nohesiSettings.starterVehicleConfig,
      starterVehicleEnabled:
        enabled !== undefined ? enabled : current.nohesiSettings.starterVehicleEnabled,
    };

    const api = window.nohesi;
    try {
      if (!api) {
        set((s) => ({
          config: {
            ...s.config,
            nohesiSettings: nextSettings,
          },
        }));
        get().addToast({
          kind: 'success',
          title: nextSettings.starterVehicleEnabled
            ? `Carro inicial: ${getStarterVehicleLabel(nextSettings.starterVehicleModel)}`
            : 'Carro inicial automático desativado',
        });
        return true;
      }

      const updated = normalizeConfig(await api.config.saveNoHesiSettings(nextSettings));
      const refreshedModStatus = await api.mod.getStatus().catch(() => get().modStatus);
      set({ config: updated, modStatus: refreshedModStatus });
      get().addToast({
        kind: 'success',
        title: updated.nohesiSettings.starterVehicleEnabled
          ? `Carro inicial: ${getStarterVehicleLabel(updated.nohesiSettings.starterVehicleModel)}`
          : 'Carro inicial automático desativado',
      });
      return true;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao guardar carro inicial',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  },

  saveLocalPerformance: async (patch) => {
    const current = get().config.localPerformance;
    let nextBackend = patch.gfxBackend ?? current.gfxBackend ?? 'auto';
    let nextUseVulkan = patch.useVulkan ?? current.useVulkan;
    if (patch.gfxBackend !== undefined) {
      nextUseVulkan = patch.gfxBackend === 'vulkan';
    } else if (patch.useVulkan !== undefined) {
      nextBackend = patch.useVulkan ? 'vulkan' : 'auto';
    }

    const merged: LocalPerformanceSettings = {
      ...DEFAULT_LOCAL_PERFORMANCE,
      ...current,
      ...patch,
      gfxBackend: nextBackend,
      useVulkan: nextUseVulkan,
      perfProfile: patch.perfProfile ?? current.perfProfile ?? 'auto',
      preOptimizeBeforeLaunch:
        patch.preOptimizeBeforeLaunch ?? current.preOptimizeBeforeLaunch ?? true,
      targetFps: Math.min(144, Math.max(30, Math.round(patch.targetFps ?? current.targetFps))),
      localMaxTraffic:
        (patch.localMaxTraffic ?? current.localMaxTraffic) <= 0
          ? 0
          : Math.min(24, Math.max(4, Math.round(patch.localMaxTraffic ?? current.localMaxTraffic))),
    };

    const api = window.nohesi;
    set({ savingPerf: true });
    try {
      if (!api) {
        set((s) => ({
          config: {
            ...s.config,
            localPerformance: merged,
          },
        }));
        const backendLabel = getGfxBackendShortLabel(merged.gfxBackend, merged.useVulkan);
        const profileLabel = getPerfProfileShortLabel(merged.perfProfile);
        get().addToast({
          kind: 'success',
          title: 'Performance local atualizada (Preview)',
          message: `${profileLabel} · ${backendLabel} · Auto-FPS ${merged.adaptiveFpsEnabled ? `${merged.targetFps} FPS` : 'OFF'}`,
        });
        return true;
      }

      const updated = normalizeConfig(await api.config.saveLocalPerformance(merged));
      set({ config: updated });
      get().addToast({
        kind: 'success',
        title: 'Performance local guardada',
        message: 'Aplicada apenas no teu PC (sem afetar a sala dos teus amigos).',
      });
      return true;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao guardar performance local',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    } finally {
      set({ savingPerf: false });
    }
  },

  refreshInstalledMaps: async () => {
    const api = window.nohesi;
    if (!api || !api.maps) {
      return get().installedMaps;
    }
    try {
      const maps = await api.maps.listInstalled();
      set({ installedMaps: maps });
      return maps;
    } catch {
      return get().installedMaps;
    }
  },

  openMapHub: async (url) => {
    const api = window.nohesi;
    if (!api || !api.maps?.openHub) {
      set({
        mapInstallState: {
          status: 'browsing-hub',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: 'Clica no download na janela — instala sozinho no Servidor + BeamNG!',
        },
      });
      get().addToast({
        kind: 'info',
        title: 'Centro de Mapas aberto! (Preview)',
        message: 'No Launcher desktop abre a janela integrada do Centro de Mapas.',
      });
      return { ok: true };
    }

    try {
      const res = await api.maps.openHub(url);
      if (!res.ok) {
        get().addToast({
          kind: 'error',
          title: 'Erro ao abrir Centro de Mapas',
          message: res.error || 'Não foi possível abrir a janela do Centro de Mapas.',
        });
      } else {
        get().addToast({
          kind: 'info',
          title: 'Centro de Mapas aberto!',
          message: 'Clica no download lá dentro — o Launcher instala sozinho.',
        });
      }
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().addToast({
        kind: 'error',
        title: 'Erro ao abrir Centro de Mapas',
        message: msg,
      });
      return { ok: false, error: msg };
    }
  },

  removeMap: async (zipName) => {
    const api = window.nohesi;
    if (!api || !api.maps?.remove) {
      set((s) => ({
        installedMaps: s.installedMaps.filter((m) => m.zipName !== zipName),
      }));
      get().addToast({
        kind: 'info',
        title: 'Mapa removido (Preview)',
        message: zipName,
      });
      return {
        ok: true,
        removedTargets: [zipName],
        warnings: [],
      };
    }

    try {
      const result = await api.maps.remove(zipName);
      if (!result.ok) {
        get().addToast({
          kind: 'error',
          title: 'Falha ao remover mapa',
          message: result.error || `Não foi possível remover ${zipName}.`,
        });
        return result;
      }

      const [refreshedMaps, refreshedConfig, refreshedModStatus] = await Promise.all([
        api.maps
          .listInstalled()
          .catch(() =>
            get().installedMaps.filter(
              (m) => m.zipName.toLowerCase() !== zipName.toLowerCase()
            )
          ),
        api.config.get().catch(() => null),
        api.mod.getStatus().catch(() => get().modStatus),
      ]);
      set((s) => ({
        installedMaps: refreshedMaps,
        modStatus: refreshedModStatus,
        ...(refreshedConfig ? { config: normalizeConfig(refreshedConfig) } : {}),
      }));

      get().addToast({
        kind: result.warnings.length > 0 ? 'warning' : 'success',
        title: 'Mapa removido',
        message:
          result.warnings.length > 0
            ? `${zipName} · Aviso: ${result.warnings[0]}`
            : `${zipName} removido de ${result.removedTargets.length} destino(s).`,
      });
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().addToast({
        kind: 'error',
        title: 'Erro ao remover mapa',
        message: msg,
      });
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: msg,
      };
    }
  },

  importMapZip: async (zipPath) => {
    const api = window.nohesi;
    if (get().importingMap) return null;

    set({ importingMap: true });
    try {
      if (!api || !api.maps) {
        await new Promise((r) => window.setTimeout(r, 420));
        const mockMap: InstalledMapInfo = {
          id: 'shutoko_revival_project',
          title: 'Shuto Expressway (C1 / Wangan)',
          levelPath: '/levels/shutoko_revival_project/info.json',
          zipName: 'shutoko_revival_project.zip',
          sourcePath: 'C:\\Downloads\\shutoko_revival_project.zip',
          inServerClient: true,
          inBeamngMods: true,
          isShutoko: true,
          spawnPoints: [
            { objectname: 'tatsumi_pa', title: 'Tatsumi PA' },
            { objectname: 'shibaura_pa', title: 'Shibaura PA' },
            { objectname: 'daikoku_pa', title: 'Daikoku PA' },
          ],
        };
        set((s) => ({
          installedMaps: [
            mockMap,
            ...s.installedMaps.filter((m) => m.levelPath !== mockMap.levelPath),
          ],
        }));
        await get().selectMapPreset('custom', mockMap.levelPath);
        get().addToast({
          kind: 'success',
          title: 'Mapa Shutoko importado! (Preview)',
          message: 'Instalado em Resources/Client e BeamNG/mods — pronto a jogar.',
        });
        return {
          ok: true,
          map: mockMap,
          copiedTargets: ['Resources/Client/shutoko_revival_project.zip', 'mods/shutoko_revival_project.zip'],
          warnings: [],
        };
      }

      const result = zipPath
        ? await api.maps.importZipPath(zipPath)
        : await api.maps.browseAndImportZip();

      if (!result.ok) {
        const isCancel =
          !result.error || /cancel/i.test(result.error);
        if (!isCancel) {
          get().addToast({
            kind: 'error',
            title: 'Falha ao importar mapa (.zip)',
            message: result.error,
          });
        }
        return result;
      }

      const refreshedMaps = await api.maps.listInstalled().catch(() => {
        const existing = get().installedMaps;
        return result.map
          ? [result.map, ...existing.filter((m) => m.levelPath !== result.map!.levelPath)]
          : existing;
      });
      set({ installedMaps: refreshedMaps });

      if (result.map) {
        const current = get().config;
        const nextSettings: NoHesiSettings = {
          ...current.nohesiSettings,
          mapId: 'custom',
          customMapPath: result.map.levelPath,
          activeSpawnZoneId: 'default',
        };
        const nextServer: ServerConfig = {
          ...current.serverConfig,
          map: result.map.levelPath,
        };
        await api.config.saveServerConfig(nextServer);
        const updated = normalizeConfig(await api.config.saveNoHesiSettings(nextSettings));
        set({ config: updated });

        get().addToast({
          kind: result.warnings.length > 0 ? 'warning' : 'success',
          title: `Mapa "${result.map.title}" importado e selecionado!`,
          message:
            result.warnings.length > 0
              ? `${result.copiedTargets.length} destino(s) instalado(s). Aviso: ${result.warnings[0]}`
              : `Instalado em ${result.copiedTargets.length} destino(s) (${result.map.levelPath}).`,
        });
      }

      return result;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao importar mapa (.zip)',
        message: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      set({ importingMap: false });
    }
  },

  autoInstallShutoko: async () => {
    const api = window.nohesi;
    const currentStatus = get().mapInstallState.status;
    if (
      currentStatus === 'scanning-downloads' ||
      currentStatus === 'resolving-url' ||
      currentStatus === 'downloading' ||
      currentStatus === 'installing'
    ) {
      return null;
    }

    try {
      if (!api || !api.maps?.autoInstallShutoko) {
        const runId = ++previewInstallRunId;
        const existingShutoko = get().installedMaps.find((m) => m.isShutoko);
        if (existingShutoko) {
          await get().selectMapPreset('custom', existingShutoko.levelPath);
          set({
            mapInstallState: {
              status: 'done',
              percent: 100,
              downloadedBytes: 0,
              totalBytes: 0,
              message: 'Shutoko pronto e selecionado (Preview).',
              installedMap: existingShutoko,
            },
          });
          return {
            ok: true,
            map: existingShutoko,
            copiedTargets: [],
            warnings: [],
          };
        }

        const directUrl = get().config.shutokoDownloadUrl.trim();
        if (directUrl) {
          const fakeTotal = 840 * 1024 * 1024;
          set({
            mapInstallState: {
              status: 'resolving-url',
              percent: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              message: 'A ligar ao link direto do Shutoko (Preview)...',
            },
          });
          await new Promise((r) => window.setTimeout(r, 260));
          if (runId !== previewInstallRunId) return null;

          for (const pct of [22, 56, 84, 100]) {
            set({
              mapInstallState: {
                status: 'downloading',
                percent: pct,
                downloadedBytes: Math.round((fakeTotal * pct) / 100),
                totalBytes: fakeTotal,
                message: 'A transferir Shutoko Expressway (Preview)...',
              },
            });
            await new Promise((r) => window.setTimeout(r, 260));
            if (runId !== previewInstallRunId) return null;
          }

          set({
            mapInstallState: {
              status: 'installing',
              percent: 100,
              downloadedBytes: fakeTotal,
              totalBytes: fakeTotal,
              message: 'A instalar em Resources/Client e BeamNG/mods...',
            },
          });
          await new Promise((r) => window.setTimeout(r, 300));
          if (runId !== previewInstallRunId) return null;

          const mockMap: InstalledMapInfo = {
            id: 'shutoko_revival_project',
            title: 'Shuto Expressway (C1 / Wangan)',
            levelPath: '/levels/shutoko_revival_project/info.json',
            zipName: 'shutoko_revival_project.zip',
            sourcePath: 'C:\\Downloads\\shutoko_revival_project.zip',
            inServerClient: true,
            inBeamngMods: true,
            isShutoko: true,
            spawnPoints: [
              { objectname: 'tatsumi_pa', title: 'Tatsumi PA' },
              { objectname: 'shibaura_pa', title: 'Shibaura PA' },
              { objectname: 'daikoku_pa', title: 'Daikoku PA' },
            ],
          };

          set((s) => ({
            installedMaps: [
              mockMap,
              ...s.installedMaps.filter((m) => m.levelPath !== mockMap.levelPath),
            ],
            mapInstallState: {
              status: 'done',
              percent: 100,
              downloadedBytes: fakeTotal,
              totalBytes: fakeTotal,
              message: 'Shutoko instalado com sucesso!',
              installedMap: mockMap,
            },
          }));
          await get().selectMapPreset('custom', mockMap.levelPath);
          get().addToast({
            kind: 'success',
            title: 'Shutoko instalado automaticamente e selecionado!',
            message: `${mockMap.title} (Preview)`,
          });
          return {
            ok: true,
            map: mockMap,
            copiedTargets: [
              'Resources/Client/shutoko_revival_project.zip',
              'mods/shutoko_revival_project.zip',
            ],
            warnings: [],
          };
        }

        if (currentStatus === 'browsing-hub') {
          get().addToast({
            kind: 'info',
            title:
              'Centro de Mapas aberto! Clica no download lá dentro — o Launcher instala sozinho.',
            message: 'Janela integrada em foco (Preview).',
          });
          return {
            ok: true,
            watching: true,
            copiedTargets: [],
            warnings: [],
          };
        }

        set({
          mapInstallState: {
            status: 'scanning-downloads',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: 'A procurar Shutoko na pasta Transferências...',
          },
        });
        await new Promise((r) => window.setTimeout(r, 320));
        if (runId !== previewInstallRunId) return null;

        set({
          mapInstallState: {
            status: 'browsing-hub',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: 'Clica no download na janela — instala sozinho no Servidor + BeamNG!',
          },
        });
        get().addToast({
          kind: 'info',
          title:
            'Centro de Mapas aberto! Clica no download lá dentro — o Launcher instala sozinho.',
          message: 'Modo Preview — no Launcher desktop abre a janela integrada sem browser externo.',
        });
        return {
          ok: true,
          watching: true,
          copiedTargets: [],
          warnings: [],
        };
      }

      const prevInstall = get().mapInstallState;
      const prevToastError = prevInstall.error;
      const result = await api.maps.autoInstallShutoko();

      if (result.watching) {
        const currentInstall = get().mapInstallState;
        const latestInstall =
          currentInstall.status === 'browsing-hub' ||
          currentInstall.status === 'watching-downloads'
            ? currentInstall
            : await api.maps.getInstallState().catch(() => currentInstall);

        if (latestInstall !== currentInstall) {
          set({ mapInstallState: latestInstall });
        }

        if (latestInstall.status === 'browsing-hub') {
          get().addToast({
            kind: 'info',
            title:
              'Centro de Mapas aberto! Clica no download lá dentro — o Launcher instala sozinho.',
          });
        } else {
          get().addToast({
            kind: 'info',
            title: 'Página oficial do Shutoko aberta',
            message:
              'Descarrega o .zip no browser — o Launcher deteta e instala sozinho mal termine!',
          });
        }
        return result;
      }

      if (result.ok && result.map) {
        const [refreshedConfig, refreshedMaps, refreshedModStatus] = await Promise.all([
          api.config.get(),
          api.maps.listInstalled().catch(() => get().installedMaps),
          api.mod.getStatus().catch(() => get().modStatus),
        ]);
        set({
          config: normalizeConfig(refreshedConfig),
          installedMaps: refreshedMaps,
          modStatus: refreshedModStatus,
        });
        if (
          prevInstall.status === 'done' &&
          prevInstall.installedMap?.levelPath === result.map.levelPath
        ) {
          get().addToast({
            kind: 'success',
            title: 'Shutoko pronto e selecionado!',
            message: `${result.map.title} (${result.map.levelPath})`,
          });
        }
        return result;
      }

      if (!result.ok && result.error && !/cancel/i.test(result.error)) {
        const latestState = get().mapInstallState;
        if (latestState.status !== 'error' || latestState.error !== result.error || latestState.error === prevToastError) {
          get().addToast({
            kind: 'error',
            title: 'Falha ao instalar Shutoko',
            message: result.error,
          });
        }
      }

      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({
        mapInstallState: {
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: msg,
          error: msg,
        },
      });
      get().addToast({
        kind: 'error',
        title: 'Erro ao instalar Shutoko',
        message: msg,
      });
      return null;
    }
  },

  cancelMapInstall: async () => {
    const api = window.nohesi;
    if (!api || !api.maps?.cancelAutoInstall) {
      previewInstallRunId += 1;
      set({ mapInstallState: DEFAULT_MAP_INSTALL_STATE });
      get().addToast({
        kind: 'info',
        title: 'Instalação do Shutoko cancelada (Preview)',
      });
      return true;
    }

    try {
      const res = await api.maps.cancelAutoInstall();
      const nextState = await api.maps
        .getInstallState()
        .catch(() => DEFAULT_MAP_INSTALL_STATE);
      set({ mapInstallState: nextState });
      if (res.ok) {
        get().addToast({
          kind: 'info',
          title: 'Instalação do Shutoko cancelada',
        });
      }
      return res.ok;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao cancelar instalação',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  },

  saveShutokoDownloadUrl: async (url) => {
    const api = window.nohesi;
    set({ savingShutokoUrl: true });
    try {
      if (!api || !api.maps?.setShutokoDownloadUrl) {
        const trimmed = url.trim();
        if (trimmed && !/^https:\/\//i.test(trimmed)) {
          const error = 'O link direto tem de começar por https:// (ou deixa vazio para remover).';
          get().addToast({
            kind: 'error',
            title: 'Link direto inválido',
            message: error,
          });
          return { ok: false, url: get().config.shutokoDownloadUrl, error };
        }
        set((s) => ({
          config: {
            ...s.config,
            shutokoDownloadUrl: trimmed,
          },
        }));
        get().addToast({
          kind: 'success',
          title: trimmed
            ? 'Link direto do Shutoko guardado! (Preview)'
            : 'Link direto do Shutoko removido (Preview)',
          message: trimmed || 'O Launcher vai usar Transferências / GitHub Releases.',
        });
        return { ok: true, url: trimmed };
      }

      const res = await api.maps.setShutokoDownloadUrl(url);
      if (res.ok) {
        const refreshed = await api.config.get();
        set({ config: normalizeConfig(refreshed) });
        get().addToast({
          kind: 'success',
          title: res.url
            ? 'Link direto do Shutoko guardado!'
            : 'Link direto do Shutoko removido',
          message:
            res.url ||
            'O Launcher vai procurar automaticamente em Transferências ou GitHub Releases.',
        });
      } else {
        get().addToast({
          kind: 'error',
          title: 'Link direto inválido',
          message: res.error || 'Indica um URL HTTPS válido para o ficheiro .zip.',
        });
      }
      return res;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      get().addToast({
        kind: 'error',
        title: 'Erro ao guardar link do Shutoko',
        message: error,
      });
      return { ok: false, url: get().config.shutokoDownloadUrl, error };
    } finally {
      set({ savingShutokoUrl: false });
    }
  },

  refreshInstalledCarPacks: async () => {
    const api = window.nohesi;
    if (!api || !api.carPacks) {
      return get().installedCarPacks;
    }
    try {
      const packs = await api.carPacks.listInstalled();
      set({ installedCarPacks: packs });
      return packs;
    } catch {
      return get().installedCarPacks;
    }
  },

  openCarPackHub: async (options) => {
    const api = window.nohesi;
    if (!api || !api.carPacks) {
      const normalized =
        typeof options === 'string'
          ? { url: options }
          : options ?? {};
      set({
        carPackInstallState: {
          status: 'browsing-hub',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: 'Clica no download na janela — instala sozinho no BeamNG + Servidor!',
          activePackId: normalized.packId,
          activePackTitle: normalized.title || 'Car Pack',
          activePackUrl: normalized.url,
        },
      });
      get().addToast({
        kind: 'info',
        title: 'Centro de Car Packs aberto! (Preview)',
        message: `No Launcher desktop abre a página de ${normalized.title || 'Car Packs'} integrada.`,
      });
      return { ok: true };
    }
    try {
      const res = await api.carPacks.openHub(options);
      if (!res.ok) {
        get().addToast({
          kind: 'error',
          title: 'Erro ao abrir Centro de Car Packs',
          message: res.error || 'Não foi possível abrir a janela do Centro de Car Packs.',
        });
      } else {
        get().addToast({
          kind: 'info',
          title: 'Centro de Car Packs aberto!',
          message: 'Clica no download lá dentro — o Launcher instala sozinho.',
        });
      }
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().addToast({
        kind: 'error',
        title: 'Erro ao abrir Centro de Car Packs',
        message: msg,
      });
      return { ok: false, error: msg };
    }
  },

  browseAndImportCarPack: async () => {
    const api = window.nohesi;
    if (!api || !api.carPacks) {
      const mockPack: InstalledCarPackInfo = {
        id: 'japan_car_pack_3',
        title: 'Japan Car Pack 3 (JDM)',
        zipName: 'japan_car_pack_3.zip',
        sourcePath: 'C:\\Downloads\\japan_car_pack_3.zip',
        sizeBytes: 642 * 1024 * 1024,
        vehicleCount: 4,
        vehicles: [
          { key: 'r34_skyline', name: 'Skyline GT-R R34', brand: 'Nissan' },
          { key: 'mk4_supra', name: 'Supra RZ MK4', brand: 'Toyota' },
          { key: 'fd3s_rx7', name: 'RX-7 FD3S', brand: 'Mazda' },
          { key: 's15_silvia', name: 'Silvia S15 Spec-R', brand: 'Nissan' },
        ],
        inBeamngMods: true,
        inServerClient: true,
        isJapanCarPack: true,
        matchedPackIds: ['japan_jdm'],
      };
      set((s) => ({
        installedCarPacks: [
          mockPack,
          ...s.installedCarPacks.filter((p) => p.zipName !== mockPack.zipName),
        ],
      }));
      get().addToast({
        kind: 'success',
        title: 'Car Pack importado! (Preview)',
        message: `${mockPack.title} · ${mockPack.vehicleCount} carros prontos na Garagem.`,
      });
      return {
        ok: true,
        packs: [mockPack],
        copiedTargets: ['mods/japan_car_pack_3.zip', 'Resources/Client/japan_car_pack_3.zip'],
        warnings: [],
      };
    }

    try {
      const result = await api.carPacks.browseAndImportZip();
      if (!result.ok) {
        const isCancel = !result.error || /cancel/i.test(result.error);
        if (!isCancel) {
          get().addToast({
            kind: 'error',
            title: 'Falha ao importar Car Pack (.zip)',
            message: result.error,
          });
        }
        return result;
      }

      const refreshed = await api.carPacks
        .listInstalled()
        .catch(() => get().installedCarPacks);
      set({ installedCarPacks: refreshed });

      const totalVehicles = result.packs.reduce((sum, p) => sum + p.vehicleCount, 0);
      const packLabel =
        result.packs.length === 1
          ? `"${result.packs[0].title}"`
          : `${result.packs.length} Car Packs`;
      get().addToast({
        kind: result.warnings.length > 0 ? 'warning' : 'success',
        title: `${packLabel} importado com sucesso!`,
        message:
          result.warnings.length > 0
            ? `${totalVehicles} carro(s) · Aviso: ${result.warnings[0]}`
            : `${totalVehicles} carro(s) instalados em ${result.copiedTargets.length} destino(s).`,
      });
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().addToast({
        kind: 'error',
        title: 'Erro ao importar Car Pack (.zip)',
        message: msg,
      });
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings: [],
        error: msg,
      };
    }
  },

  removeCarPack: async (zipName) => {
    const api = window.nohesi;
    if (!api || !api.carPacks) {
      set((s) => ({
        installedCarPacks: s.installedCarPacks.filter((p) => p.zipName !== zipName),
      }));
      get().addToast({
        kind: 'info',
        title: 'Car Pack removido (Preview)',
        message: zipName,
      });
      return {
        ok: true,
        removedTargets: [zipName],
        warnings: [],
      };
    }

    try {
      const result = await api.carPacks.remove(zipName);
      if (!result.ok) {
        get().addToast({
          kind: 'error',
          title: 'Falha ao remover Car Pack',
          message: result.error || `Não foi possível remover ${zipName}.`,
        });
        return result;
      }

      const refreshed = await api.carPacks
        .listInstalled()
        .catch(() =>
          get().installedCarPacks.filter(
            (p) => p.zipName.toLowerCase() !== zipName.toLowerCase()
          )
        );
      set({ installedCarPacks: refreshed });

      get().addToast({
        kind: result.warnings.length > 0 ? 'warning' : 'success',
        title: 'Car Pack removido',
        message:
          result.warnings.length > 0
            ? `${zipName} · Aviso: ${result.warnings[0]}`
            : `${zipName} removido de ${result.removedTargets.length} destino(s).`,
      });
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      get().addToast({
        kind: 'error',
        title: 'Erro ao remover Car Pack',
        message: msg,
      });
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: msg,
      };
    }
  },

  cancelCarPackInstall: async () => {
    const api = window.nohesi;
    if (!api || !api.carPacks) {
      set({ carPackInstallState: DEFAULT_CAR_PACK_INSTALL_STATE });
      get().addToast({
        kind: 'info',
        title: 'Instalação do Car Pack cancelada (Preview)',
      });
      return;
    }

    try {
      await api.carPacks.cancelInstall();
      const nextState = await api.carPacks
        .getInstallState()
        .catch(() => DEFAULT_CAR_PACK_INSTALL_STATE);
      set({ carPackInstallState: nextState });
      get().addToast({
        kind: 'info',
        title: 'Instalação do Car Pack cancelada',
      });
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao cancelar instalação do Car Pack',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  },

  refreshOfficialCarPack: async () => {
    const api = window.nohesi;
    if (!api?.officialCars?.getState) {
      return get().officialCarPackState;
    }
    try {
      const nextState = await api.officialCars.getState();
      set({ officialCarPackState: nextState });
      return nextState;
    } catch {
      return get().officialCarPackState;
    }
  },

  syncOfficialCarPack: async (silent = false) => {
    const api = window.nohesi;
    if (!api?.officialCars?.sync) {
      return { ok: false, error: 'Disponível apenas na aplicação Desktop.' };
    }
    const res = await api.officialCars.sync({ silent });
    if (!res.ok && res.error && !silent) {
      get().addToast({
        kind: 'warning',
        title: 'Sincronização do Pack Oficial',
        message: res.error,
      });
    }
    return res;
  },

  pauseOfficialCarPack: async () => {
    const api = window.nohesi;
    if (!api?.officialCars?.pause) return;
    await api.officialCars.pause();
  },

  cancelOfficialCarPack: async () => {
    const api = window.nohesi;
    if (!api?.officialCars?.cancel) return;
    await api.officialCars.cancel();
  },

  setAutoSyncOfficialCarPack: async (enabled: boolean) => {
    const api = window.nohesi;
    set((state) => ({
      config: { ...state.config, autoSyncOfficialCarPack: enabled },
      officialCarPackState: { ...state.officialCarPackState, autoSyncEnabled: enabled },
    }));
    if (!api?.officialCars?.setAutoSync) return;
    const nextState = await api.officialCars.setAutoSync(enabled);
    set({ officialCarPackState: nextState });
    get().addToast({
      kind: 'info',
      title: enabled ? 'Auto-Sync do Pack Oficial ligado' : 'Auto-Sync do Pack Oficial desligado',
      message: enabled
        ? 'Os carros oficiais NoHesi sincronizam automaticamente no arranque.'
        : 'Podes sincronizar manualmente quando quiseres em Conteúdo.',
    });
  },

  setServerOfficialCars: async (carIds: string[]) => {
    const api = window.nohesi;
    if (!api?.officialCars?.setServerCars) {
      return { ok: false, error: 'Disponível apenas na aplicação Desktop.' };
    }
    const res = await api.officialCars.setServerCars(carIds);
    if (res.ok) {
      const nextState =
        res.state || (await api.officialCars.getState().catch(() => get().officialCarPackState));
      const refreshedPacks = await api.carPacks
        .listInstalled()
        .catch(() => get().installedCarPacks);
      set({
        officialCarPackState: nextState,
        installedCarPacks: refreshedPacks,
      });
      get().addToast({
        kind: 'success',
        title: 'Carros do Servidor atualizados',
        message: `${nextState.serverEnabledCount}/${nextState.totalCount} carros ativos na sala (${(
          nextState.serverEnabledBytes /
          (1024 * 1024 * 1024)
        ).toFixed(2)} GB).`,
      });
    } else if (res.error) {
      get().addToast({
        kind: 'error',
        title: 'Não foi possível alterar os carros do servidor',
        message: res.error,
      });
    }
    return res;
  },

  applyOfficialCarServerPreset: async (presetId) => {
    const api = window.nohesi;
    if (!api?.officialCars?.applyServerPreset) {
      return { ok: false, error: 'Disponível apenas na aplicação Desktop.' };
    }
    const res = await api.officialCars.applyServerPreset(presetId);
    if (res.ok) {
      const nextState =
        res.state || (await api.officialCars.getState().catch(() => get().officialCarPackState));
      const refreshedPacks = await api.carPacks
        .listInstalled()
        .catch(() => get().installedCarPacks);
      set({
        officialCarPackState: nextState,
        installedCarPacks: refreshedPacks,
      });
      get().addToast({
        kind: 'success',
        title: 'Preset de Servidor aplicado',
        message: `${nextState.serverEnabledCount}/${nextState.totalCount} carros ativos na sala (${(
          nextState.serverEnabledBytes /
          (1024 * 1024 * 1024)
        ).toFixed(2)} GB) — 0 bytes re-baixados.`,
      });
    } else if (res.error) {
      get().addToast({
        kind: 'error',
        title: 'Não foi possível aplicar o preset de carros',
        message: res.error,
      });
    }
    return res;
  },

  removeAllOfficialCars: async () => {
    const api = window.nohesi;
    if (!api?.officialCars?.removeAll) {
      return { ok: false, error: 'Disponível apenas na aplicação Desktop.' };
    }
    const res = await api.officialCars.removeAll();
    if (res.ok) {
      const [refreshedOfficial, refreshedPacks] = await Promise.all([
        api.officialCars.getState().catch(() => get().officialCarPackState),
        api.carPacks.listInstalled().catch(() => get().installedCarPacks),
      ]);
      set({
        officialCarPackState: refreshedOfficial,
        installedCarPacks: refreshedPacks,
      });
      get().addToast({
        kind: 'info',
        title: 'Pack Oficial removido',
        message: 'Os ficheiros dos carros oficiais foram removidos de Mods e Servidor.',
      });
    } else if (res.error) {
      get().addToast({
        kind: 'error',
        title: 'Não foi possível remover o Pack Oficial',
        message: res.error,
      });
    }
    return res;
  },

  syncMod: async () => {
    if (get().isBusy.syncing) return null;
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, syncing: true } }));
    try {
      if (!api) {
        const now = Date.now();
        const status: ModSyncStatus = {
          ...PREVIEW_MOD_STATUS,
          inSync: true,
          lastSyncedAt: now,
        };
        set((s) => ({
          modStatus: status,
          config: { ...s.config, lastModSyncAt: now },
        }));
        get().addToast({
          kind: 'success',
          title: 'Mod NoHesi sincronizado!',
          message: 'Client ZIP, Plugin Servidor e Modo Solo prontos (Preview).',
        });
        return {
          ok: true,
          syncedTargets: ['Resources/Client/NoHesi.zip', 'Resources/Server/NoHesi', 'mods/NoHesi.zip'],
          warnings: [],
          status,
        };
      }

      const result = await api.mod.syncAll();
      set({ modStatus: result.status });

      if (result.ok) {
        const [refreshed, installedMaps] = await Promise.all([
          api.config.get(),
          api.maps
            ? api.maps.listInstalled().catch(() => get().installedMaps)
            : Promise.resolve(get().installedMaps),
        ]);
        set({ config: normalizeConfig(refreshed), installedMaps });
        if (result.pendingServerRestart) {
          get().addToast({
            kind: 'warning',
            title: 'Reinicia o servidor para aplicar alterações',
            message:
              result.warnings[0] ||
              'O BeamMP-Server está em execução. Reinicia o servidor para aplicar a atualização.',
          });
        } else {
          get().addToast({
            kind: result.warnings.length > 0 ? 'warning' : 'success',
            title: 'Mod sincronizado!',
            message:
              result.warnings.length > 0
                ? `${result.syncedTargets.length} destino(s) sincronizado(s). Aviso: ${result.warnings[0]}`
                : `${result.syncedTargets.length} destino(s) atualizado(s) com sucesso.`,
          });
        }
      } else {
        get().addToast({
          kind: 'error',
          title: 'Falha ao sincronizar mod',
          message: result.error || 'Verifica os caminhos no menu Setup & Mod.',
        });
      }
      return result;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao sincronizar mod',
        message: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, syncing: false } }));
    }
  },

  startServer: async (navigateToConsole = false) => {
    if (get().isBusy.serverAction) return false;
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, serverAction: true } }));
    try {
      if (!api) {
        const now = Date.now();
        const port = get().config.serverConfig.port;
        set((s) => ({
          serverState: {
            ...PREVIEW_SERVER_STATE,
            status: 'running',
            startedAt: now,
            port,
          },
          modStatus: {
            ...PREVIEW_MOD_STATUS,
            inSync: true,
            lastSyncedAt: now,
          },
          config: { ...s.config, lastModSyncAt: now },
          nearMissFeed: [],
          networkDiagnostic: null,
          logs: [
            ...s.logs,
            {
              id: ++mockLogId,
              ts: now,
              stream: 'system' as const,
              line: `[Preview] Servidor NoHesi iniciado na porta ${port}.`,
            },
          ].slice(-500),
        }));
        if (navigateToConsole) set({ activeTab: 'console' });
        get().addToast({ kind: 'success', title: 'Sala NoHesi criada! (Preview)' });
        if (get().networkStatus.upnpStatus !== 'mapped') {
          void get().setupUpnp(true);
        }
        return true;
      }

      const res = await api.server.start();
      if (res.ok) {
        const [refreshedModStatus, refreshedConfig] = await Promise.all([
          api.mod.getStatus().catch(() => null),
          api.config.get().catch(() => null),
        ]);
        set((s) => ({
          nearMissFeed: [],
          networkDiagnostic: null,
          ...(refreshedModStatus ? { modStatus: refreshedModStatus } : {}),
          ...(refreshedConfig
            ? {
                config: {
                  ...s.config,
                  lastModSyncAt: refreshedConfig.lastModSyncAt ?? s.config.lastModSyncAt,
                },
              }
            : {}),
        }));
        if (navigateToConsole) set({ activeTab: 'console' });
        get().addToast({
          kind: 'success',
          title: 'Sala NoHesi a iniciar!',
          message: `Porta ${get().config.serverConfig.port} ativa. A abrir porta UPnP automaticamente...`,
        });
        return true;
      }
      get().addToast({
        kind: 'error',
        title: 'Não foi possível iniciar o servidor',
        message: res.error || 'Verifica o caminho do BeamMP-Server.exe e a AuthKey.',
      });
      return false;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao iniciar servidor',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, serverAction: false } }));
    }
  },

  stopServer: async () => {
    if (get().isBusy.serverAction) return false;
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, serverAction: true } }));
    try {
      if (!api) {
        set((s) => ({
          serverState: {
            ...s.serverState,
            status: 'stopped',
            pid: undefined,
            startedAt: undefined,
            players: [],
          },
          nearMissFeed: [],
          networkDiagnostic: null,
          logs: [
            ...s.logs,
            {
              id: ++mockLogId,
              ts: Date.now(),
              stream: 'system' as const,
              line: '[Preview] Servidor terminado com sucesso.',
            },
          ].slice(-500),
        }));
        get().addToast({ kind: 'info', title: 'Servidor parado (Preview)' });
        return true;
      }

      const res = await api.server.stop();
      if (res.ok) {
        const refreshedModStatus = await api.mod.getStatus().catch(() => null);
        set((s) => ({
          nearMissFeed: [],
          networkDiagnostic: null,
          ...(refreshedModStatus ? { modStatus: refreshedModStatus } : {}),
        }));
        get().addToast({ kind: 'info', title: 'Servidor terminado' });
        return true;
      }
      get().addToast({
        kind: 'error',
        title: 'Erro ao parar servidor',
        message: res.error,
      });
      return false;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, serverAction: false } }));
    }
  },

  restartServer: async () => {
    if (get().isBusy.serverAction) return false;
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, serverAction: true } }));
    try {
      if (!api) {
        const now = Date.now();
        set((s) => ({
          serverState: {
            ...PREVIEW_SERVER_STATE,
            status: 'running',
            startedAt: now,
            port: s.config.serverConfig.port,
          },
          modStatus: {
            ...PREVIEW_MOD_STATUS,
            inSync: true,
            lastSyncedAt: now,
          },
          config: { ...s.config, lastModSyncAt: now },
          nearMissFeed: [],
          networkDiagnostic: null,
          logs: [
            ...s.logs,
            {
              id: ++mockLogId,
              ts: now,
              stream: 'system' as const,
              line: '[Preview] Servidor reiniciado.',
            },
          ].slice(-500),
        }));
        get().addToast({ kind: 'success', title: 'Servidor reiniciado (Preview)' });
        return true;
      }

      const res = await api.server.restart();
      if (res.ok) {
        const [refreshedModStatus, refreshedConfig] = await Promise.all([
          api.mod.getStatus().catch(() => null),
          api.config.get().catch(() => null),
        ]);
        set((s) => ({
          nearMissFeed: [],
          networkDiagnostic: null,
          ...(refreshedModStatus ? { modStatus: refreshedModStatus } : {}),
          ...(refreshedConfig
            ? {
                config: {
                  ...s.config,
                  lastModSyncAt: refreshedConfig.lastModSyncAt ?? s.config.lastModSyncAt,
                },
              }
            : {}),
        }));
        get().addToast({ kind: 'success', title: 'Servidor a reiniciar...' });
        return true;
      }
      get().addToast({
        kind: 'error',
        title: 'Erro ao reiniciar servidor',
        message: res.error,
      });
      return false;
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, serverAction: false } }));
    }
  },

  sendServerCommand: async (cmd) => {
    const trimmed = cmd.replace(/[\r\n]+/g, ' ').trim();
    if (!trimmed) return false;
    const api = window.nohesi;

    if (!api) {
      set((s) => ({
        logs: [
          ...s.logs,
          { id: ++mockLogId, ts: Date.now(), stream: 'system' as const, line: `> ${trimmed}` },
          {
            id: ++mockLogId,
            ts: Date.now(),
            stream: 'stdout' as const,
            line: `[Preview] Comando recebido: "${trimmed}"`,
          },
        ].slice(-500),
      }));
      return true;
    }

    const res = await api.server.sendCommand(trimmed);
    if (!res.ok) {
      get().addToast({
        kind: 'error',
        title: 'Falha ao enviar comando',
        message: res.error || 'O servidor precisa estar em execução.',
      });
      return false;
    }
    return true;
  },

  clearLogs: () => set({ logs: [] }),

  refreshNetworkStatus: async () => {
    const api = window.nohesi;
    if (!api) {
      const current = get().networkStatus;
      const port = get().config.serverConfig.port;
      const updated: NetworkStatus = {
        ...current,
        port,
        bestAddress: `${current.bestIp}:${port}`,
      };
      set({ networkStatus: updated, networkDiagnostic: null });
      return updated;
    }

    try {
      const status = await api.network.getStatus();
      set({ networkStatus: status, networkDiagnostic: null });
      return status;
    } catch {
      return get().networkStatus;
    }
  },

  diagnoseNetwork: async (preferredMethod) => {
    const api = window.nohesi;
    set({ diagnosingNetwork: true });
    try {
      if (!api) {
        await new Promise((r) => window.setTimeout(r, 250));
        const { serverState, networkStatus, config } = get();
        const port = networkStatus.port || config.serverConfig.port;
        const serverListening = serverState.status === 'running';
        const firewallAllowed = networkStatus.firewallRuleAdded;
        const vpnActive = networkStatus.vpnInterfaces.length > 0;
        const ok = serverListening && firewallAllowed;
        const result: NetworkDiagnosticResult = {
          ok,
          port,
          checkedAddress: networkStatus.bestAddress,
          methodLabel: networkStatus.bestMethodLabel,
          serverListening,
          firewallAllowed,
          vpnActive,
          summary: ok
            ? `Tudo pronto · Porta ${port} aberta · ${networkStatus.bestMethodLabel}`
            : !serverListening
              ? `Servidor parado — inicia o servidor para escutar na porta ${port}`
              : `Servidor ativo na porta ${port}, mas a Firewall do Windows precisa de ser aberta`,
          details: [
            `Endereço ativo: ${networkStatus.bestAddress} (${networkStatus.bestMethodLabel})`,
            serverListening
              ? `Servidor BeamMP: a escutar na porta ${port} (TCP OK)`
              : `Servidor BeamMP: sem resposta na porta ${port}`,
            firewallAllowed
              ? 'Firewall do Windows: regra "BeamNG NoHesi Server TCP" ativa'
              : 'Firewall do Windows: regra não encontrada — clica em Abrir Firewall',
            vpnActive
              ? `VPN ativa: ${networkStatus.vpnInterfaces.map((v) => `${v.label} (${v.ip})`).join(', ')}`
              : 'VPN: nenhuma interface detetada',
          ],
        };
        set({ networkDiagnostic: result });
        return result;
      }

      const result = await api.network.diagnose(preferredMethod);
      set((s) => ({
        networkDiagnostic: result,
        networkStatus:
          result.firewallAllowed && !s.networkStatus.firewallRuleAdded
            ? { ...s.networkStatus, firewallRuleAdded: true }
            : s.networkStatus,
      }));
      return result;
    } catch (err) {
      const { networkStatus, config } = get();
      const port = networkStatus.port || config.serverConfig.port;
      const fallback: NetworkDiagnosticResult = {
        ok: false,
        port,
        checkedAddress: networkStatus.bestAddress,
        methodLabel: networkStatus.bestMethodLabel,
        serverListening: false,
        firewallAllowed: networkStatus.firewallRuleAdded,
        vpnActive: networkStatus.vpnInterfaces.length > 0,
        summary: `Erro ao diagnosticar rede na porta ${port}`,
        details: [err instanceof Error ? err.message : String(err)],
      };
      set({ networkDiagnostic: fallback });
      return fallback;
    } finally {
      set({ diagnosingNetwork: false });
    }
  },

  setupUpnp: async (silent = false) => {
    const api = window.nohesi;
    if (get().upnpBusy) return get().networkStatus;

    set({ upnpBusy: true });
    try {
      if (!api) {
        await new Promise((r) => window.setTimeout(r, 350));
        const port = get().config.serverConfig.port;
        const publicIp = PREVIEW_NETWORK_STATUS.publicIp;
        const current = get().networkStatus;
        const radmin = current.vpnInterfaces.find((v) => v.provider === 'radmin' && v.ip);
        const tailscale = current.vpnInterfaces.find((v) => v.provider === 'tailscale' && v.ip);
        const zerotier = current.vpnInterfaces.find((v) => v.provider === 'zerotier' && v.ip);
        const hamachi = current.vpnInterfaces.find((v) => v.provider === 'hamachi' && v.ip);
        const bestIp = radmin?.ip ?? tailscale?.ip ?? zerotier?.ip ?? hamachi?.ip ?? publicIp;
        const bestMethod: InviteMethod = radmin
          ? 'radmin'
          : tailscale
            ? 'tailscale'
            : zerotier
              ? 'zerotier'
              : hamachi
                ? 'hamachi'
                : 'upnp-public';
        const bestMethodLabel = radmin
          ? 'Radmin VPN'
          : tailscale
            ? 'Tailscale VPN'
            : zerotier
              ? 'ZeroTier VPN'
              : hamachi
                ? 'Hamachi VPN'
                : 'Internet Direta (UPnP)';
        const next: NetworkStatus = {
          ...current,
          port,
          publicIp,
          upnpStatus: 'mapped',
          upnpMessage: `Porta ${port} aberta automaticamente via UPnP (Preview).`,
          bestIp,
          bestAddress: `${bestIp}:${port}`,
          bestMethod,
          bestMethodLabel,
        };
        set({ networkStatus: next, networkDiagnostic: null });
        if (!silent) {
          get().addToast({
            kind: 'success',
            title: 'Porta aberta automaticamente (UPnP)!',
            message: next.bestAddress,
          });
        }
        return next;
      }

      const status = await api.network.setupUpnp();
      set({ networkStatus: status, networkDiagnostic: null });
      if (!silent) {
        if (status.upnpStatus === 'mapped') {
          get().addToast({
            kind: 'success',
            title: 'Porta aberta automaticamente (UPnP)!',
            message: `O teu colega já pode ligar-se a ${status.bestAddress}.`,
          });
        } else {
          get().addToast({
            kind: 'warning',
            title: 'UPnP não disponível neste router',
            message:
              status.upnpMessage ||
              'Usa Radmin VPN (grátis e sem mexer no router) para jogar com amigos.',
          });
        }
      }
      return status;
    } catch (err) {
      if (!silent) {
        get().addToast({
          kind: 'error',
          title: 'Falha ao tentar abrir porta UPnP',
          message: err instanceof Error ? err.message : String(err),
        });
      }
      return get().networkStatus;
    } finally {
      set({ upnpBusy: false });
    }
  },

  openFirewall: async () => {
    const api = window.nohesi;
    if (get().firewallBusy) return false;

    set({ firewallBusy: true });
    try {
      const port = get().serverState.port || get().config.serverConfig.port;
      if (!api) {
        await new Promise((r) => window.setTimeout(r, 250));
        set((s) => ({
          networkStatus: { ...s.networkStatus, firewallRuleAdded: true },
          networkDiagnostic: null,
        }));
        get().addToast({
          kind: 'success',
          title: 'Firewall do Windows liberada! (Preview)',
          message: `Porta UDP/TCP ${port} autorizada para o servidor NoHesi.`,
        });
        return true;
      }

      const res = await api.network.openFirewall();
      if (res.ok) {
        const status = await api.network.getStatus().catch(() => ({
          ...get().networkStatus,
          firewallRuleAdded: true,
        }));
        set({ networkStatus: status, networkDiagnostic: null });
        get().addToast({
          kind: 'success',
          title: 'Firewall do Windows liberada!',
          message: `Porta UDP/TCP ${port} autorizada para ligações de amigos.`,
        });
        return true;
      }

      get().addToast({
        kind: 'error',
        title: 'Não foi possível liberar a Firewall',
        message:
          res.error || 'Aceita o pedido de administrador do Windows (UAC) e tenta novamente.',
      });
      return false;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Erro ao configurar Firewall',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    } finally {
      set({ firewallBusy: false });
    }
  },

  copyNetworkInvite: async (preferredMethod) => {
    return get().copyFriendInvite(preferredMethod);
  },

  copyFriendInvite: async (preferredMethod) => {
    const api = window.nohesi;
    try {
      if (!api) {
        const { networkStatus, config } = get();
        const port = networkStatus.port || config.serverConfig.port;
        let address = networkStatus.bestAddress;
        if (
          preferredMethod === 'upnp-public' &&
          networkStatus.upnpStatus === 'mapped' &&
          networkStatus.publicIp
        ) {
          address = `${networkStatus.publicIp}:${port}`;
        } else if (preferredMethod === 'lan' && networkStatus.lanIp) {
          address = `${networkStatus.lanIp}:${port}`;
        } else if (
          preferredMethod === 'radmin' ||
          preferredMethod === 'tailscale' ||
          preferredMethod === 'zerotier' ||
          preferredMethod === 'hamachi'
        ) {
          const matchedVpn = networkStatus.vpnInterfaces.find(
            (v) => v.provider === preferredMethod && v.ip
          );
          if (matchedVpn) {
            address = `${matchedVpn.ip}:${port}`;
          }
        }
        const inviteText = [
          `🚗 Entra na minha sala NoHesi (${config.serverConfig.name})!`,
          `IP: ${address}`,
          `No BeamNG: Mais... → Multiplayer → Direct Connect → Cola o IP e clica Connect`,
        ].join('\n');
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(inviteText).catch(() => {});
        }
        get().addToast({
          kind: 'success',
          title: 'Convite copiado! Cola no Discord ou WhatsApp do teu colega.',
          message: address,
        });
        return true;
      }

      const res = await api.network.copyInvite(preferredMethod);
      if (res.ok) {
        get().addToast({
          kind: 'success',
          title: 'Convite copiado! Cola no Discord ou WhatsApp do teu colega.',
          message: res.address,
        });
        return true;
      }

      const fallbackAddr = res.address || get().networkStatus.bestAddress;
      await api.util.copyText(fallbackAddr);
      get().addToast({
        kind: 'success',
        title: 'Convite copiado! Cola no Discord ou WhatsApp do teu colega.',
        message: fallbackAddr,
      });
      return true;
    } catch (err) {
      get().addToast({
        kind: 'error',
        title: 'Não foi possível copiar o convite',
        message: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  },

  launchBeamMP: async (connectAddress) => {
    if (get().isBusy.launchingGame) return;
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, launchingGame: true } }));
    try {
      const perf = get().config.localPerformance;
      const backendTag = getGfxBackendShortLabel(perf.gfxBackend, perf.useVulkan);
      const hasExplicitBackend = perf.gfxBackend && perf.gfxBackend !== 'auto';
      if (!api) {
        if (connectAddress && navigator.clipboard) {
          await navigator.clipboard.writeText(connectAddress).catch(() => {});
        }
        get().addToast({
          kind: 'success',
          title: connectAddress ? 'IP copiado & BeamMP simulado' : 'BeamMP simulado (Preview)',
          message: connectAddress
            ? `Cola ${connectAddress} no Direct Connect do BeamMP (${backendTag}).`
            : `BeamMP-Launcher.exe seria iniciado aqui (${backendTag}).`,
        });
        return;
      }

      const res = await api.game.launchBeamMP(connectAddress);
      if (res.ok) {
        get().addToast({
          kind: 'success',
          title: res.copiedToClipboard
            ? 'IP copiado & BeamMP iniciado!'
            : 'BeamMP-Launcher iniciado!',
          message:
            res.copiedToClipboard && connectAddress
              ? `Cola ${connectAddress} em Multiplayer → Direct Connect (Ctrl+V). · ${backendTag}`
              : hasExplicitBackend
                ? `Motor gráfico: ${backendTag}.`
                : undefined,
        });
      } else {
        get().addToast({
          kind: 'error',
          title: 'Não foi possível abrir o BeamMP',
          message: res.error || 'Configura o BeamMP-Launcher.exe em Setup & Mod.',
        });
      }
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, launchingGame: false } }));
    }
  },

  launchSolo: async () => {
    if (get().isBusy.launchingGame) return;
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, launchingGame: true } }));
    try {
      const perf = get().config.localPerformance;
      const backendTag = getGfxBackendShortLabel(perf.gfxBackend, perf.useVulkan);
      if (!api) {
        get().addToast({
          kind: 'success',
          title: 'Modo Solo iniciado (Preview)',
          message: `NoHesi.zip sincronizado para BeamNG/mods · ${backendTag}.`,
        });
        return;
      }

      const res = await api.game.launchSolo();
      if (res.ok) {
        const modStatus = await api.mod.getStatus();
        set({ modStatus });
        get().addToast({
          kind: 'success',
          title: `BeamNG.drive iniciado (Modo Solo · ${backendTag})`,
          message: 'NoHesi.zip sincronizado automaticamente na pasta mods.',
        });
      } else {
        get().addToast({
          kind: 'error',
          title: 'Falha ao iniciar Modo Solo',
          message: res.error || 'Verifica a instalação do BeamNG.drive em Setup & Mod.',
        });
      }
    } finally {
      set((s) => ({ isBusy: { ...s.isBusy, launchingGame: false } }));
    }
  },

  addRecentServer: async (name, address) => {
    const cleanAddress = address.trim();
    if (!cleanAddress) return;
    const cleanName = name.trim() || cleanAddress;

    const current = get().config.recentServers;
    const existing = current.find(
      (s) => s.address.toLowerCase() === cleanAddress.toLowerCase()
    );

    let next: RecentServer[];
    if (existing) {
      next = current.map((s) =>
        s.id === existing.id
          ? { ...s, name: name.trim() ? cleanName : s.name, lastUsedAt: Date.now() }
          : s
      );
    } else {
      const entry: RecentServer = {
        id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        address: cleanAddress,
        lastUsedAt: Date.now(),
        favorite: false,
      };
      next = [entry, ...current].slice(0, 12);
    }

    const api = window.nohesi;
    if (!api) {
      set((s) => ({ config: { ...s.config, recentServers: next } }));
      return;
    }
    const updated = normalizeConfig(await api.config.saveRecentServers(next));
    set({ config: updated });
  },

  removeRecentServer: async (id) => {
    const next = get().config.recentServers.filter((s) => s.id !== id);
    const api = window.nohesi;
    if (!api) {
      set((s) => ({ config: { ...s.config, recentServers: next } }));
      return;
    }
    const updated = normalizeConfig(await api.config.saveRecentServers(next));
    set({ config: updated });
  },

  toggleFavoriteServer: async (id) => {
    const next = get().config.recentServers.map((s) =>
      s.id === id ? { ...s, favorite: !s.favorite } : s
    );
    const api = window.nohesi;
    if (!api) {
      set((s) => ({ config: { ...s.config, recentServers: next } }));
      return;
    }
    const updated = normalizeConfig(await api.config.saveRecentServers(next));
    set({ config: updated });
  },

  copyToClipboard: async (text, label) => {
    const api = window.nohesi;
    try {
      if (api) {
        await api.util.copyText(text);
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
      get().addToast({
        kind: 'success',
        title: label ? `${label} copiado!` : 'Copiado para a área de transferência!',
        message: text,
      });
    } catch {
      get().addToast({
        kind: 'error',
        title: 'Não foi possível copiar',
        message: text,
      });
    }
  },

  openExternalUrl: async (url) => {
    const api = window.nohesi;
    if (!api) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') {
          get().addToast({
            kind: 'error',
            title: 'Ligação bloqueada',
            message: 'Apenas ligações HTTPS seguras são permitidas.',
          });
          return;
        }
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
      } catch {
        get().addToast({
          kind: 'error',
          title: 'Ligação inválida',
          message: url,
        });
      }
      return;
    }
    const res = await api.util.openExternal(url);
    if (!res.ok) {
      get().addToast({
        kind: 'error',
        title: 'Ligação bloqueada',
        message: res.error || url,
      });
    }
  },

  openLocalPath: async (targetPath) => {
    if (!targetPath) return;
    const api = window.nohesi;
    if (!api) {
      get().addToast({
        kind: 'info',
        title: 'Caminho local (Preview)',
        message: targetPath,
      });
      return;
    }
    const res = await api.util.openPath(targetPath);
    if (!res.ok) {
      get().addToast({
        kind: 'error',
        title: 'Não foi possível abrir o caminho',
        message: res.error || targetPath,
      });
    }
  },

  setUpdateRepo: async (repo) => {
    const api = window.nohesi;
    const cleaned = normalizeGitHubRepoInput(repo);
    if (!api) {
      if (cleaned && !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
        const err = 'Formato inválido. Usa utilizador/repositorio ou o link completo do GitHub.';
        get().addToast({ kind: 'error', title: 'Repositório inválido', message: err });
        return { ok: false, repo: get().config.updateRepo, error: err };
      }
      set((s) => ({
        config: { ...s.config, updateRepo: cleaned },
        updateState: {
          ...s.updateState,
          repo: cleaned,
          status: cleaned ? 'idle' : 'not-configured',
          error: undefined,
        },
      }));
      return { ok: true, repo: cleaned };
    }

    const res = await api.updater.setRepo(cleaned);
    if (res.ok) {
      const [config, updateState] = await Promise.all([
        api.config.get(),
        api.updater.getState(),
      ]);
      set({ config: normalizeConfig(config), updateState });
    } else {
      get().addToast({
        kind: 'error',
        title: 'Repositório GitHub inválido',
        message: res.error,
      });
    }
    return res;
  },

  checkForUpdates: async (silent = false) => {
    const api = window.nohesi;
    if (!api) {
      const repo = get().updateState.repo || get().config.updateRepo;
      if (!repo) {
        const next: UpdateState = {
          ...get().updateState,
          status: 'not-configured',
          repo: '',
          error: undefined,
          checkedAt: Date.now(),
        };
        set({ updateState: next });
        if (!silent) {
          get().addToast({
            kind: 'info',
            title: 'Repositório não configurado',
            message: 'Indica o repositório GitHub em Setup & Mod para ativar atualizações.',
          });
        }
        return next;
      }

      set((s) => ({ updateState: { ...s.updateState, status: 'checking', error: undefined } }));
      await new Promise((r) => window.setTimeout(r, 350));
      const next: UpdateState = {
        ...get().updateState,
        status: 'up-to-date',
        repo,
        latestVersion: get().updateState.currentVersion,
        error: undefined,
        checkedAt: Date.now(),
      };
      set({ updateState: next });
      if (!silent) {
        get().addToast({
          kind: 'success',
          title: 'Launcher atualizado! (Preview)',
          message: `Já tens a versão mais recente (v${next.currentVersion}).`,
        });
      }
      return next;
    }

    const next = await api.updater.check();
    set({ updateState: next });

    if (!silent) {
      if (next.status === 'available') {
        get().addToast({
          kind: 'info',
          title: `Nova atualização disponível (v${next.latestVersion})!`,
          message: 'Clica em "Descarregar Atualização" para instalar automaticamente.',
        });
      } else if (next.status === 'up-to-date') {
        get().addToast({
          kind: 'success',
          title: 'Launcher atualizado',
          message: `Já estás na versão mais recente (v${next.currentVersion}).`,
        });
      } else if (next.status === 'not-configured') {
        get().addToast({
          kind: 'info',
          title: 'Atualizações por configurar',
          message: 'Define o repositório GitHub em Setup & Mod.',
        });
      } else if (next.status === 'error') {
        get().addToast({
          kind: 'error',
          title: 'Erro ao verificar atualizações',
          message: next.error,
        });
      }
    }
    return next;
  },

  downloadUpdate: async () => {
    if (downloadingUpdateInFlight || get().updateState.status === 'downloading') {
      return false;
    }
    downloadingUpdateInFlight = true;
    const api = window.nohesi;

    try {
      if (!api) {
        const fakeTotal = 78 * 1024 * 1024;
        for (const pct of [20, 55, 85, 100]) {
          set((s) => ({
            updateState: {
              ...s.updateState,
              status: pct === 100 ? 'ready' : 'downloading',
              downloadPercent: pct,
              downloadedBytes: Math.round((fakeTotal * pct) / 100),
              totalBytes: fakeTotal,
            },
          }));
          await new Promise((r) => window.setTimeout(r, 200));
        }
        get().addToast({
          kind: 'success',
          title: 'Atualização transferida (Preview)',
          message: 'Pronta a instalar e reiniciar.',
        });
        return true;
      }

      const res = await api.updater.download();
      if (res.ok) {
        get().addToast({
          kind: 'success',
          title: 'Atualização pronta!',
          message: 'Clica em "Instalar & Reiniciar" para aplicar a nova versão.',
        });
        return true;
      }

      get().addToast({
        kind: 'error',
        title: 'Falha ao transferir atualização',
        message: res.error,
      });
      return false;
    } finally {
      downloadingUpdateInFlight = false;
    }
  },

  installUpdateAndRestart: async () => {
    if (installingUpdateInFlight) return false;
    installingUpdateInFlight = true;
    const api = window.nohesi;
    try {
      if (!api) {
        get().addToast({
          kind: 'info',
          title: 'Instalar & Reiniciar (Preview)',
          message:
            'No Electron, o launcher fecharia e aplicaria a nova versão automaticamente.',
        });
        return true;
      }

      const res = await api.updater.installAndRestart();
      if (!res.ok) {
        get().addToast({
          kind: 'error',
          title: 'Não foi possível aplicar a atualização',
          message: res.error,
        });
        return false;
      }
      return true;
    } finally {
      installingUpdateInFlight = false;
    }
  },
}));
