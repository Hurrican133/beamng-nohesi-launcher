import { create } from 'zustand';
import type {
  AppPaths,
  DetectionResult,
  DownloadProgress,
  InviteMethod,
  LogEntry,
  ModSyncResult,
  ModSyncStatus,
  NearMissEvent,
  NetworkStatus,
  NoHesiSettings,
  PersistedAppConfig,
  RecentServer,
  ServerConfig,
  ServerState,
  SetUpdateRepoResult,
  UpdateState,
} from '../types/ipc';

export type NavTab = 'home' | 'console' | 'settings' | 'setup';

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export const MAP_PRESETS = [
  {
    id: 'west_coast_usa',
    label: 'West Coast USA',
    subtitle: 'Autoestrada + Cidade · Recomendado',
    mapPath: '/levels/west_coast_usa/info.json',
    badge: 'Recomendado',
    accent: 'cyan' as const,
  },
  {
    id: 'italy',
    label: 'Italy',
    subtitle: 'Autoestrada Costeira & Túneis',
    mapPath: '/levels/italy/info.json',
    badge: 'Costeira',
    accent: 'amber' as const,
  },
  {
    id: 'hirochi_raceway',
    label: 'Hirochi Raceway',
    subtitle: 'Circuito Rápido & Treino Técnico',
    mapPath: '/levels/hirochi_raceway/info.json',
    badge: 'Pista',
    accent: 'crimson' as const,
  },
  {
    id: 'custom',
    label: 'Mapa Custom',
    subtitle: 'Shutoko / C1 / Mod personalizado',
    mapPath: '',
    badge: 'Custom',
    accent: 'slate' as const,
  },
];

export function resolveMapDisplayName(settings: NoHesiSettings): string {
  if (settings.mapId === 'custom') {
    const trimmed = settings.customMapPath.trim();
    if (!trimmed) return 'Mapa Custom';
    const match = trimmed.match(/\/levels\/([^/]+)\//i);
    return match ? `Custom · ${match[1]}` : `Custom · ${trimmed}`;
  }
  const found = MAP_PRESETS.find((p) => p.id === settings.mapId);
  return found ? found.label : settings.mapId;
}

export function resolveMapJsonPath(settings: NoHesiSettings): string {
  if (settings.mapId === 'custom') {
    return settings.customMapPath.trim() || '/levels/west_coast_usa/info.json';
  }
  return `/levels/${settings.mapId}/info.json`;
}

export function getInviteMethodTone(
  method: InviteMethod
): 'emerald' | 'cyan' | 'amber' {
  if (method === 'upnp-public') return 'emerald';
  if (method === 'radmin' || method === 'tailscale' || method === 'zerotier') return 'cyan';
  return 'amber';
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
    maxCars: 20,
    port: 30814,
    isPrivate: true,
    debug: false,
  },
  nohesiSettings: {
    mapId: 'west_coast_usa',
    customMapPath: '/levels/shutoko_revival_project/info.json',
    trafficCount: 12,
    trafficSpeedKmh: 110,
    trafficRisk: 0.55,
    trafficAiMode: 'traffic',
    autoSpawnTraffic: true,
    minScoreSpeedKmh: 80,
    nearMissDistanceM: 2.6,
    closeCallDistanceM: 1.6,
    multiplierDecaySec: 5.0,
    crashResetsCombo: true,
  },
  recentServers: [],
  updateRepo: '',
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
  bestIp: '85.242.19.104',
  bestAddress: '85.242.19.104:30814',
  bestMethod: 'upnp-public',
  bestMethodLabel: 'Internet Direta (UPnP)',
  firewallRuleAdded: true,
};

const DEFAULT_UPDATE_STATE: UpdateState = {
  status: 'not-configured',
  repo: '',
  currentVersion: '1.0.0',
  downloadPercent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  isPortable: false,
};

// Mock data used strictly when previewing the Vite UI outside Electron
const PREVIEW_CONFIG: PersistedAppConfig = {
  paths: {
    beamngInstallDir: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\BeamNG.drive',
    beamngUserDir: 'C:\\Users\\Jogador\\AppData\\Local\\BeamNG.drive\\0.34',
    beammpLauncherExe: 'C:\\Users\\Jogador\\AppData\\Roaming\\BeamMP-Launcher\\BeamMP-Launcher.exe',
    beammpServerExe: 'C:\\BeamMP-Server\\BeamMP-Server.exe',
  },
  serverConfig: {
    name: 'NoHesi PT · Autoestrada Lisboa',
    description: 'Tráfego denso · Near-Miss & Close-Call Leaderboard.',
    authKey: 'demo-keymaster-0000-0000-0000',
    map: '/levels/west_coast_usa/info.json',
    maxPlayers: 10,
    maxCars: 20,
    port: 30814,
    isPrivate: true,
    debug: false,
  },
  nohesiSettings: { ...DEFAULT_CONFIG.nohesiSettings },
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
  updateRepo: '',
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
    detail: 'Versão 0.34',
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
    path: 'C:\\Users\\Jogador\\AppData\\Local\\BeamNG.drive\\0.34\\mods\\NoHesi.zip',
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
    line: '[INFO] BeamMP Server v3.4.0 iniciado na porta 30814 (UDP/TCP).',
  },
  {
    id: 3,
    ts: Date.now() - 48000,
    stream: 'stdout',
    line: '[NoHesi] Plugin carregado: mapa=/levels/west_coast_usa/info.json | tráfego=12 carros @ 110 km/h',
  },
  {
    id: 4,
    ts: Date.now() - 32000,
    stream: 'stdout',
    line: '[INFO] David_PT conectou-se ao servidor.',
  },
  {
    id: 5,
    ts: Date.now() - 18000,
    stream: 'stdout',
    line: '[INFO] TiagoM3 conectou-se ao servidor.',
  },
  {
    id: 6,
    ts: Date.now() - 7000,
    stream: 'stdout',
    line: '[NoHesi] CLOSE CALL! David_PT +2.450 pts (x4.8 @ 214 km/h)',
  },
];

const PREVIEW_NEAR_MISSES: NearMissEvent[] = [
  {
    id: 103,
    ts: Date.now() - 7000,
    playerName: 'David_PT',
    kind: 'close_call',
    points: 2450,
    multiplier: 4.8,
    speedKmh: 214,
  },
  {
    id: 102,
    ts: Date.now() - 19000,
    playerName: 'TiagoM3',
    kind: 'near_miss',
    points: 1180,
    multiplier: 3.4,
    speedKmh: 189,
  },
  {
    id: 101,
    ts: Date.now() - 34000,
    playerName: 'KikoGT3',
    kind: 'near_miss',
    points: 720,
    multiplier: 2.1,
    speedKmh: 162,
  },
];

let unsubscribeIPC: (() => void) | null = null;
let mockLogId = 100;

interface AppStoreState {
  activeTab: NavTab;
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
  upnpBusy: boolean;
  firewallBusy: boolean;
  updateState: UpdateState;
  updateBannerDismissed: boolean;
  logs: LogEntry[];
  nearMissFeed: NearMissEvent[];
  toasts: ToastItem[];

  setActiveTab: (tab: NavTab) => void;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  dismissUpdateBanner: () => void;

  setUpdateRepo: (repo: string) => Promise<SetUpdateRepoResult>;
  checkForUpdates: (silent?: boolean) => Promise<UpdateState>;
  downloadUpdate: () => Promise<boolean>;
  installUpdateAndRestart: () => Promise<boolean>;

  init: () => Promise<void>;
  autoDetectPaths: () => Promise<void>;
  updatePaths: (paths: AppPaths) => Promise<void>;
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

  startServer: (navigateToConsole?: boolean) => Promise<boolean>;
  stopServer: () => Promise<boolean>;
  restartServer: () => Promise<boolean>;
  sendServerCommand: (cmd: string) => Promise<boolean>;
  clearLogs: () => void;

  refreshNetworkStatus: () => Promise<NetworkStatus>;
  setupUpnp: (silent?: boolean) => Promise<NetworkStatus>;
  openFirewall: () => Promise<boolean>;
  copyFriendInvite: () => Promise<boolean>;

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
  upnpBusy: false,
  firewallBusy: false,
  updateState: DEFAULT_UPDATE_STATE,
  updateBannerDismissed: false,
  logs: [],
  nearMissFeed: [],
  toasts: [],

  setActiveTab: (tab) => set({ activeTab: tab }),

  dismissUpdateBanner: () => set({ updateBannerDismissed: true }),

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
      set({
        isInitialized: true,
        isPreviewMode: true,
        config: PREVIEW_CONFIG,
        detection: PREVIEW_DETECTION,
        modStatus: PREVIEW_MOD_STATUS,
        serverState: PREVIEW_SERVER_STATE,
        networkStatus: PREVIEW_NETWORK_STATUS,
        updateState: DEFAULT_UPDATE_STATE,
        logs: PREVIEW_LOGS,
        nearMissFeed: PREVIEW_NEAR_MISSES,
      });
      return;
    }

    if (unsubscribeIPC) {
      unsubscribeIPC();
      unsubscribeIPC = null;
    }

    const unsubState = api.server.onStateChanged((serverState) => {
      set({ serverState });
    });

    const unsubLog = api.server.onLog((entry) => {
      set((state) => ({
        logs: [...state.logs, entry].slice(-500),
      }));
    });

    const unsubNearMiss = api.server.onNearMiss((ev) => {
      set((state) => ({
        nearMissFeed: [ev, ...state.nearMissFeed].slice(0, 30),
      }));
    });

    const unsubDownload = api.setup.onDownloadProgress((progress) => {
      set({ beammpDownloadProgress: progress });
    });

    const unsubUpdater = api.updater.onStateChanged((nextUpdateState) => {
      set((state) => ({
        updateState: nextUpdateState,
        updateBannerDismissed:
          nextUpdateState.status === 'available' &&
          state.updateState.latestVersion !== nextUpdateState.latestVersion
            ? false
            : state.updateBannerDismissed,
      }));
    });

    const unsubNetwork = api.network.onStatusChanged((networkStatus) => {
      set({ networkStatus });
    });

    unsubscribeIPC = () => {
      unsubState();
      unsubLog();
      unsubNearMiss();
      unsubDownload();
      unsubUpdater();
      unsubNetwork();
    };

    try {
      let config = await api.config.get();
      config = {
        ...config,
        nohesiSettings: {
          ...DEFAULT_CONFIG.nohesiSettings,
          ...config.nohesiSettings,
          autoSpawnTraffic: config.nohesiSettings.autoSpawnTraffic ?? true,
        },
      };
      const allPathsEmpty =
        !config.paths.beamngInstallDir &&
        !config.paths.beamngUserDir &&
        !config.paths.beammpLauncherExe &&
        !config.paths.beammpServerExe;

      let detection: DetectionResult;
      if (allPathsEmpty) {
        const detected = await api.setup.autoDetect();
        config = await api.config.savePaths(detected.paths);
        detection = detected.status;
      } else {
        detection = await api.setup.checkPaths(config.paths);
      }

      const [modStatus, serverState, logs, lanIp, updateState, networkStatus] = await Promise.all([
        api.mod.getStatus(),
        api.server.getState(),
        api.server.getLogs(),
        api.game.getLanIp(),
        api.updater.getState(),
        api.network.getStatus().catch(() => ({
          ...EMPTY_NETWORK_STATUS,
          port: config.serverConfig.port,
        })),
      ]);

      set({
        isInitialized: true,
        isPreviewMode: false,
        config,
        detection,
        modStatus,
        updateState,
        networkStatus,
        serverState: {
          ...serverState,
          lanAddress: serverState.lanAddress || lanIp || '127.0.0.1',
          port: serverState.port || config.serverConfig.port,
        },
        logs: logs.slice(-500),
      });
    } catch (err) {
      set({ isInitialized: true, isPreviewMode: false });
      get().addToast({
        kind: 'error',
        title: 'Erro ao inicializar launcher',
        message: err instanceof Error ? err.message : String(err),
      });
    }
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
      const updated = await api.config.savePaths(paths);
      const modStatus = await api.mod.getStatus();
      set({ config: updated, detection: status, modStatus });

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
      return;
    }

    const updated = await api.config.savePaths(paths);
    const [detection, modStatus] = await Promise.all([
      api.setup.checkPaths(updated.paths),
      api.mod.getStatus(),
    ]);
    set({ config: updated, detection, modStatus });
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
    await get().updatePaths(nextPaths);
    get().addToast({
      kind: 'success',
      title: 'Caminho atualizado',
      message: picked,
    });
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
        const updated = await api.config.savePaths(nextPaths);
        const [detection, modStatus] = await Promise.all([
          api.setup.checkPaths(updated.paths),
          api.mod.getStatus(),
        ]);
        set({ config: updated, detection, modStatus });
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
    const api = window.nohesi;
    const syncedServerConfig: ServerConfig = {
      ...serverConfig,
      map: resolveMapJsonPath(nohesiSettings),
    };

    set((s) => ({ isBusy: { ...s.isBusy, saving: true } }));
    try {
      if (!api) {
        set((s) => ({
          config: {
            ...s.config,
            serverConfig: syncedServerConfig,
            nohesiSettings,
          },
          serverState: {
            ...s.serverState,
            port: syncedServerConfig.port,
          },
          networkStatus: {
            ...s.networkStatus,
            port: syncedServerConfig.port,
            bestAddress: `${s.networkStatus.bestIp}:${syncedServerConfig.port}`,
          },
        }));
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
      const updated = await api.config.saveNoHesiSettings(nohesiSettings);
      const latestNetwork = await api.network.getStatus().catch(() => get().networkStatus);
      set((s) => ({
        config: updated,
        networkStatus: latestNetwork,
        serverState: {
          ...s.serverState,
          port: updated.serverConfig.port,
        },
      }));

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

  syncMod: async () => {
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
        const refreshed = await api.config.get();
        set({ config: refreshed });
        get().addToast({
          kind: result.warnings.length > 0 ? 'warning' : 'success',
          title: 'Mod sincronizado!',
          message:
            result.warnings.length > 0
              ? `${result.syncedTargets.length} destino(s) sincronizado(s). Aviso: ${result.warnings[0]}`
              : `${result.syncedTargets.length} destino(s) atualizado(s) com sucesso.`,
        });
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
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, serverAction: true } }));
    try {
      if (!api) {
        const port = get().config.serverConfig.port;
        set((s) => ({
          serverState: {
            ...PREVIEW_SERVER_STATE,
            status: 'running',
            startedAt: Date.now(),
            port,
          },
          logs: [
            ...s.logs,
            {
              id: ++mockLogId,
              ts: Date.now(),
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
        if (navigateToConsole) set({ activeTab: 'console' });
        get().addToast({
          kind: 'success',
          title: 'Sala NoHesi a iniciar!',
          message: `Porta ${get().config.serverConfig.port} ativa. A abrir porta UPnP automaticamente...`,
        });
        if (get().networkStatus.upnpStatus !== 'mapped' && !get().upnpBusy) {
          void get().setupUpnp(true);
        }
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
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, serverAction: true } }));
    try {
      if (!api) {
        set((s) => ({
          serverState: {
            ...PREVIEW_SERVER_STATE,
            status: 'running',
            startedAt: Date.now(),
            port: s.config.serverConfig.port,
          },
          logs: [
            ...s.logs,
            {
              id: ++mockLogId,
              ts: Date.now(),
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
    const trimmed = cmd.trim();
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
      set({ networkStatus: updated });
      return updated;
    }

    try {
      const status = await api.network.getStatus();
      set({ networkStatus: status });
      return status;
    } catch {
      return get().networkStatus;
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
        const next: NetworkStatus = {
          ...get().networkStatus,
          port,
          publicIp,
          upnpStatus: 'mapped',
          upnpMessage: `Porta ${port} aberta automaticamente via UPnP (Preview).`,
          bestIp: publicIp,
          bestAddress: `${publicIp}:${port}`,
          bestMethod: 'upnp-public',
          bestMethodLabel: 'Internet Direta (UPnP)',
        };
        set({ networkStatus: next });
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
      set({ networkStatus: status });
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
        set({ networkStatus: status });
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

  copyFriendInvite: async () => {
    const api = window.nohesi;
    try {
      if (!api) {
        const { networkStatus, config } = get();
        const address = networkStatus.bestAddress;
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

      const res = await api.network.copyInvite();
      if (res.ok) {
        get().addToast({
          kind: 'success',
          title: 'Convite copiado! Cola no Discord ou WhatsApp do teu colega.',
          message: res.address,
        });
        return true;
      }

      const fallbackAddr = get().networkStatus.bestAddress;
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
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, launchingGame: true } }));
    try {
      if (!api) {
        if (connectAddress && navigator.clipboard) {
          await navigator.clipboard.writeText(connectAddress).catch(() => {});
        }
        get().addToast({
          kind: 'success',
          title: connectAddress ? 'IP copiado & BeamMP simulado' : 'BeamMP simulado (Preview)',
          message: connectAddress
            ? `Cola ${connectAddress} no Direct Connect do BeamMP.`
            : 'BeamMP-Launcher.exe seria iniciado aqui.',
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
              ? `Cola ${connectAddress} em Multiplayer → Direct Connect (Ctrl+V).`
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
    const api = window.nohesi;
    set((s) => ({ isBusy: { ...s.isBusy, launchingGame: true } }));
    try {
      if (!api) {
        get().addToast({
          kind: 'success',
          title: 'Modo Solo iniciado (Preview)',
          message: 'NoHesi.zip sincronizado para BeamNG/mods e jogo lançado.',
        });
        return;
      }

      const res = await api.game.launchSolo();
      if (res.ok) {
        const modStatus = await api.mod.getStatus();
        set({ modStatus });
        get().addToast({
          kind: 'success',
          title: 'BeamNG.drive iniciado (Modo Solo)',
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
    const updated = await api.config.saveRecentServers(next);
    set({ config: updated });
  },

  removeRecentServer: async (id) => {
    const next = get().config.recentServers.filter((s) => s.id !== id);
    const api = window.nohesi;
    if (!api) {
      set((s) => ({ config: { ...s.config, recentServers: next } }));
      return;
    }
    const updated = await api.config.saveRecentServers(next);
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
    const updated = await api.config.saveRecentServers(next);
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
      window.open(url, '_blank', 'noopener,noreferrer');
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
    if (!api) {
      const cleaned = repo
        .trim()
        .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
        .replace(/\.git$/i, '')
        .replace(/\/+$/, '');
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

    const res = await api.updater.setRepo(repo);
    if (res.ok) {
      const [config, updateState] = await Promise.all([
        api.config.get(),
        api.updater.getState(),
      ]);
      set({ config, updateState });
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
    set((s) => ({
      updateState: next,
      updateBannerDismissed: next.status === 'available' ? false : s.updateBannerDismissed,
    }));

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
    const api = window.nohesi;
    set({ updateBannerDismissed: false });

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
  },

  installUpdateAndRestart: async () => {
    const api = window.nohesi;
    if (!api) {
      get().addToast({
        kind: 'info',
        title: 'Instalar & Reiniciar (Preview)',
        message: 'No Electron, o launcher fecharia e aplicaria a nova versão automaticamente.',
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
  },
}));
