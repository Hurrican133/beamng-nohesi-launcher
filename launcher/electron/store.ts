import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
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
};

export function createDefaultConfig(): PersistedAppConfig {
  return {
    paths: { ...DEFAULT_PATHS },
    serverConfig: { ...DEFAULT_SERVER_CONFIG },
    nohesiSettings: { ...DEFAULT_NOHESI_SETTINGS },
    recentServers: [],
    lastModSyncAt: undefined,
    updateRepo: '',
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
    recentServers,
    lastModSyncAt: typeof raw.lastModSyncAt === 'number' ? raw.lastModSyncAt : undefined,
    updateRepo: typeof raw.updateRepo === 'string' ? raw.updateRepo.trim() : '',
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
    const resolvedMap = resolveMapPathFromSettings(settings, current.serverConfig.map);
    return this.save({
      ...current,
      nohesiSettings: {
        ...current.nohesiSettings,
        ...settings,
      },
      serverConfig: {
        ...current.serverConfig,
        map: resolvedMap,
      },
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
}
