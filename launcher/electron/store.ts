import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
  LocalPerformanceSettings,
  NoHesiSettings,
  PersistedAppConfig,
  RecentServer,
  ServerConfig,
} from '../src/types/ipc';

export const DEFAULT_PATHS: AppPaths = {
  beamngInstallDir: '',
  beamngUserDir: '',
  beammpLauncherExe: '',
  beammpServerExe: '',
};

export const DEFAULT_SERVER_CONFIG: ServerConfig = {
  name: 'NoHesi Traffic Server',
  description: 'BeamNG NoHesi - Trafego Denso & Pontuacao',
  authKey: '',
  map: '/levels/west_coast_usa/info.json',
  maxPlayers: 10,
  maxCars: 20,
  port: 30814,
  isPrivate: false,
  debug: false,
};

export const DEFAULT_NOHESI_SETTINGS: NoHesiSettings = {
  presetId: 'nohesi_classic',
  mapId: 'west_coast_usa',
  customMapPath: '',
  trafficCount: 12,
  trafficSpeedKmh: 110,
  trafficRisk: 0.6,
  trafficAiMode: 'traffic',
  minScoreSpeedKmh: 80,
  nearMissDistanceM: 2.6,
  closeCallDistanceM: 1.6,
  multiplierDecaySec: 5.0,
  crashResetsCombo: true,
  autoSpawnTraffic: true,
  smartTrafficVariance: true,
  smartTrafficRecycle: true,
  simpleTrafficVehicles: false,
  starterVehicleEnabled: true,
  starterVehicleModel: 'etkc',
  starterVehicleConfig: '',
  activeSpawnZoneId: 'default',
};

export const DEFAULT_LOCAL_PERFORMANCE: LocalPerformanceSettings = {
  useVulkan: false,
  adaptiveFpsEnabled: true,
  targetFps: 40,
  localMaxTraffic: 0,
  forceSimpleTraffic: false,
  lightHudMode: false,
};

export function normalizeLocalPerformance(
  raw?: Partial<LocalPerformanceSettings> | null
): LocalPerformanceSettings {
  const base = DEFAULT_LOCAL_PERFORMANCE;
  if (!raw || typeof raw !== 'object') {
    return { ...base };
  }

  const rawTargetFps = Number(raw.targetFps);
  const targetFps = Number.isFinite(rawTargetFps)
    ? Math.max(25, Math.min(60, Math.round(rawTargetFps)))
    : base.targetFps;

  const rawLocalMax = Number(raw.localMaxTraffic);
  let localMaxTraffic = base.localMaxTraffic;
  if (Number.isFinite(rawLocalMax)) {
    localMaxTraffic = rawLocalMax <= 0 ? 0 : Math.max(4, Math.min(24, Math.round(rawLocalMax)));
  }

  return {
    useVulkan: typeof raw.useVulkan === 'boolean' ? raw.useVulkan : base.useVulkan,
    adaptiveFpsEnabled:
      typeof raw.adaptiveFpsEnabled === 'boolean'
        ? raw.adaptiveFpsEnabled
        : base.adaptiveFpsEnabled,
    targetFps,
    localMaxTraffic,
    forceSimpleTraffic:
      typeof raw.forceSimpleTraffic === 'boolean'
        ? raw.forceSimpleTraffic
        : base.forceSimpleTraffic,
    lightHudMode: typeof raw.lightHudMode === 'boolean' ? raw.lightHudMode : base.lightHudMode,
  };
}

export function createDefaultConfig(): PersistedAppConfig {
  return {
    paths: { ...DEFAULT_PATHS },
    serverConfig: { ...DEFAULT_SERVER_CONFIG },
    nohesiSettings: { ...DEFAULT_NOHESI_SETTINGS },
    localPerformance: { ...DEFAULT_LOCAL_PERFORMANCE },
    recentServers: [],
    lastModSyncAt: undefined,
    updateRepo: '',
    shutokoDownloadUrl: '',
  };
}

export function resolveMapPathFromSettings(settings: NoHesiSettings, fallbackMap?: string): string {
  if (settings.mapId === 'custom') {
    const custom = (settings.customMapPath || '').trim();
    if (custom) {
      return custom;
    }
    return fallbackMap || '/levels/west_coast_usa/info.json';
  }
  const cleanId = (settings.mapId || 'west_coast_usa').trim();
  if (!cleanId) {
    return fallbackMap || '/levels/west_coast_usa/info.json';
  }
  if (cleanId.startsWith('/levels/')) {
    return cleanId;
  }
  return `/levels/${cleanId}/info.json`;
}

function getConfigFilePath(): string {
  let userDataDir = '';
  try {
    // Lazy require so pure helpers remain testable outside Electron runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as typeof import('electron');
    if (electron?.app?.getPath) {
      userDataDir = electron.app.getPath('userData');
    }
  } catch {
    userDataDir = '';
  }

  if (!userDataDir) {
    userDataDir = path.join(os.tmpdir(), 'beamng-nohesi-launcher');
  }
  return path.join(userDataDir, 'nohesi-launcher.json');
}

function mergeConfig(raw: Partial<PersistedAppConfig> | null | undefined): PersistedAppConfig {
  const defaults = createDefaultConfig();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const mergedNoHesi: NoHesiSettings = {
    ...defaults.nohesiSettings,
    ...(raw.nohesiSettings || {}),
  };

  const mergedLocalPerf: LocalPerformanceSettings = normalizeLocalPerformance(
    raw.localPerformance
  );

  const mergedServer: ServerConfig = {
    ...defaults.serverConfig,
    ...(raw.serverConfig || {}),
  };

  const mergedPaths: AppPaths = {
    ...defaults.paths,
    ...(raw.paths || {}),
  };

  const recentServers: RecentServer[] = Array.isArray(raw.recentServers)
    ? raw.recentServers
        .filter((s): s is RecentServer => Boolean(s && typeof s.address === 'string'))
        .map((s) => ({
          id: String(s.id || `${s.address}-${s.lastUsedAt || Date.now()}`),
          name: String(s.name || s.address),
          address: String(s.address).trim(),
          lastUsedAt: Number(s.lastUsedAt || Date.now()),
          favorite: Boolean(s.favorite),
        }))
    : [];

  return {
    paths: mergedPaths,
    serverConfig: mergedServer,
    nohesiSettings: mergedNoHesi,
    localPerformance: mergedLocalPerf,
    recentServers,
    lastModSyncAt: typeof raw.lastModSyncAt === 'number' ? raw.lastModSyncAt : undefined,
    updateRepo: typeof raw.updateRepo === 'string' ? raw.updateRepo.trim() : '',
    shutokoDownloadUrl:
      typeof raw.shutokoDownloadUrl === 'string' ? raw.shutokoDownloadUrl.trim() : '',
  };
}

export class ConfigStore {
  private filePath: string;
  private cache: PersistedAppConfig | null = null;

  constructor(customFilePath?: string) {
    this.filePath = customFilePath || getConfigFilePath();
  }

  public get(): PersistedAppConfig {
    if (this.cache) {
      return this.cache;
    }

    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(content) as Partial<PersistedAppConfig>;
        this.cache = mergeConfig(parsed);
        return this.cache;
      }
    } catch {
      // Fall back to defaults on corrupt or unreadable config
    }

    this.cache = createDefaultConfig();
    return this.cache;
  }

  public save(config: PersistedAppConfig): PersistedAppConfig {
    const normalized = mergeConfig(config);
    this.cache = normalized;
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(normalized, null, 2) + '\n', 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch {
      try {
        fs.writeFileSync(this.filePath, JSON.stringify(normalized, null, 2) + '\n', 'utf-8');
      } catch {
        // Ignore write error in restricted environments; in-memory cache remains updated
      }
    }
    return normalized;
  }

  public savePaths(paths: AppPaths): PersistedAppConfig {
    const current = this.get();
    return this.save({
      ...current,
      paths: {
        beamngInstallDir: (paths.beamngInstallDir || '').trim(),
        beamngUserDir: (paths.beamngUserDir || '').trim(),
        beammpLauncherExe: (paths.beammpLauncherExe || '').trim(),
        beammpServerExe: (paths.beammpServerExe || '').trim(),
      },
    });
  }

  public saveServerConfig(cfg: ServerConfig): PersistedAppConfig {
    const current = this.get();
    return this.save({
      ...current,
      serverConfig: {
        ...current.serverConfig,
        ...cfg,
        port: Math.max(1024, Math.min(65535, Math.round(Number(cfg.port) || 30814))),
        maxPlayers: Math.max(1, Math.min(100, Math.round(Number(cfg.maxPlayers) || 10))),
        maxCars: Math.max(1, Math.min(200, Math.round(Number(cfg.maxCars) || 20))),
      },
    });
  }

  public saveNoHesiSettings(settings: NoHesiSettings): PersistedAppConfig {
    const current = this.get();
    const nextSettings: NoHesiSettings = {
      ...current.nohesiSettings,
      ...settings,
      starterVehicleModel: (settings.starterVehicleModel ?? current.nohesiSettings.starterVehicleModel ?? 'etkc').trim() || 'etkc',
      starterVehicleConfig: (settings.starterVehicleConfig ?? current.nohesiSettings.starterVehicleConfig ?? '').trim(),
      activeSpawnZoneId: (settings.activeSpawnZoneId ?? current.nohesiSettings.activeSpawnZoneId ?? 'default').trim() || 'default',
    };
    const resolvedMap = resolveMapPathFromSettings(nextSettings, current.serverConfig.map);
    return this.save({
      ...current,
      nohesiSettings: nextSettings,
      serverConfig: {
        ...current.serverConfig,
        map: resolvedMap,
      },
    });
  }

  public saveLocalPerformance(perf: LocalPerformanceSettings): PersistedAppConfig {
    const current = this.get();
    const normalized = normalizeLocalPerformance({
      ...current.localPerformance,
      ...perf,
    });
    return this.save({
      ...current,
      localPerformance: normalized,
    });
  }

  public saveRecentServers(servers: RecentServer[]): PersistedAppConfig {
    const current = this.get();
    return this.save({
      ...current,
      recentServers: servers.slice(0, 25),
    });
  }

  public setLastModSyncAt(timestamp: number): PersistedAppConfig {
    const current = this.get();
    return this.save({
      ...current,
      lastModSyncAt: timestamp,
    });
  }

  public saveUpdateRepo(repo: string): PersistedAppConfig {
    const current = this.get();
    return this.save({
      ...current,
      updateRepo: (repo || '').trim(),
    });
  }

  public saveShutokoDownloadUrl(url: string): PersistedAppConfig {
    const current = this.get();
    return this.save({
      ...current,
      shutokoDownloadUrl: (url || '').trim(),
    });
  }
}
