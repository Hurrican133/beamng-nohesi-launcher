import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AppPaths,
  GameplayPresetId,
  GfxBackend,
  LocalPerformanceSettings,
  NoHesiSettings,
  PerfProfileId,
  PersistedAppConfig,
  RecentServer,
  ServerConfig,
  TrafficAiStyle,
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
  maxCars: 24,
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
  trafficAiStyle: 'realistic',
  modernTrafficFleet: true,
  trafficSignalsAndLights: true,
  trafficPoliceEnabled: false,
  minScoreSpeedKmh: 80,
  nearMissDistanceM: 2.6,
  closeCallDistanceM: 1.6,
  multiplierDecaySec: 5.0,
  crashResetsCombo: true,
  autoSpawnTraffic: true,
  smartTrafficVariance: true,
  smartTrafficRecycle: true,
  simpleTrafficVehicles: true,
  starterVehicleEnabled: true,
  starterVehicleModel: 'etkc',
  starterVehicleConfig: '',
  activeSpawnZoneId: 'default',
  adminPlayers: [],
};

export const DEFAULT_LOCAL_PERFORMANCE: LocalPerformanceSettings = {
  useVulkan: false,
  adaptiveFpsEnabled: true,
  targetFps: 70,
  localMaxTraffic: 0,
  forceSimpleTraffic: false,
  lightHudMode: false,
  perfProfile: 'auto',
  gfxBackend: 'auto',
  preOptimizeBeforeLaunch: true,
  displayMonitor: '',
};

const VALID_PERF_PROFILES: ReadonlySet<PerfProfileId> = new Set([
  'auto',
  'quality',
  'balanced_70',
  'ultra_fps',
]);

const VALID_GFX_BACKENDS: ReadonlySet<GfxBackend> = new Set([
  'auto',
  'd3d12',
  'vulkan',
  'dx11',
]);

const VALID_TRAFFIC_AI_STYLES: ReadonlySet<TrafficAiStyle> = new Set([
  'realistic',
  'highway_flow',
  'aggressive',
]);

const VALID_PRESET_IDS: ReadonlySet<GameplayPresetId | 'custom'> = new Set([
  'chill_cruise',
  'nohesi_classic',
  'insane_traffic',
  'wrong_way_chaos',
  'custom',
]);

const AUTHKEY_ENC_PREFIX = 'enc:';
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const VALID_LEVEL_INFO_PATH_RE = /^\/levels\/[A-Za-z0-9_-]+\/info\.json$/;
const VALID_MAP_ID_RE = /^[A-Za-z0-9_-]+$/;

function getElectronModule(): typeof import('electron') | null {
  try {
    // Lazy require so pure helpers remain testable outside Electron runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('electron') as typeof import('electron');
  } catch {
    return null;
  }
}

function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  return Math.round(clampNumber(raw, min, max, fallback));
}

function clampFloat(
  raw: unknown,
  min: number,
  max: number,
  fallback: number,
  decimals = 2
): number {
  const factor = Math.pow(10, decimals);
  return Math.round(clampNumber(raw, min, max, fallback) * factor) / factor;
}

export function sanitizeLocalPath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.replace(CONTROL_CHARS_RE, '').trim();
  if (!trimmed) return '';
  // Reject UNC network paths (\\server\share, //server/share, \\?\UNC\...)
  if (/^\\\\/.test(trimmed) || /^\/\//.test(trimmed) || /^\\\\\?\\UNC\\/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function sanitizeStarterVehicleModel(raw: unknown, fallback = 'etkc'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  return cleaned || fallback;
}

export function sanitizeAdminPlayers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.replace(CONTROL_CHARS_RE, '').trim().slice(0, 48);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 16) break;
  }
  return result;
}

export function normalizeNoHesiSettings(
  raw?: Partial<NoHesiSettings> | null,
  fallback: NoHesiSettings = DEFAULT_NOHESI_SETTINGS
): NoHesiSettings {
  const base = fallback || DEFAULT_NOHESI_SETTINGS;
  if (!raw || typeof raw !== 'object') {
    return {
      ...base,
      adminPlayers: [...(base.adminPlayers || [])],
    };
  }

  const presetId: GameplayPresetId | 'custom' =
    typeof raw.presetId === 'string' && VALID_PRESET_IDS.has(raw.presetId as GameplayPresetId | 'custom')
      ? (raw.presetId as GameplayPresetId | 'custom')
      : (base.presetId ?? 'nohesi_classic');

  const mapId =
    typeof raw.mapId === 'string'
      ? raw.mapId.replace(CONTROL_CHARS_RE, '').trim().slice(0, 128) || base.mapId
      : base.mapId;

  const customMapPath =
    typeof raw.customMapPath === 'string'
      ? raw.customMapPath.replace(CONTROL_CHARS_RE, '').trim().slice(0, 260)
      : base.customMapPath;

  const trafficCount = clampInt(raw.trafficCount, 0, 25, base.trafficCount);
  const trafficSpeedKmh = clampInt(raw.trafficSpeedKmh, 40, 220, base.trafficSpeedKmh);
  const trafficRisk = clampFloat(raw.trafficRisk, 0.1, 1.0, base.trafficRisk, 2);
  const trafficAiMode: 'traffic' | 'random' =
    raw.trafficAiMode === 'random' || raw.trafficAiMode === 'traffic'
      ? raw.trafficAiMode
      : base.trafficAiMode;
  const trafficAiStyle: TrafficAiStyle =
    typeof raw.trafficAiStyle === 'string' &&
    VALID_TRAFFIC_AI_STYLES.has(raw.trafficAiStyle as TrafficAiStyle)
      ? (raw.trafficAiStyle as TrafficAiStyle)
      : base.trafficAiStyle;

  const minScoreSpeedKmh = clampInt(raw.minScoreSpeedKmh, 40, 200, base.minScoreSpeedKmh);
  const nearMissDistanceM = clampFloat(raw.nearMissDistanceM, 1.5, 8.0, base.nearMissDistanceM, 2);
  const closeCallDistanceM = clampFloat(
    raw.closeCallDistanceM,
    0.8,
    nearMissDistanceM,
    Math.min(base.closeCallDistanceM, nearMissDistanceM),
    2
  );
  const multiplierDecaySec = clampFloat(
    raw.multiplierDecaySec,
    1.5,
    15.0,
    base.multiplierDecaySec,
    2
  );

  const starterVehicleModel = sanitizeStarterVehicleModel(
    raw.starterVehicleModel,
    base.starterVehicleModel || 'etkc'
  );
  const starterVehicleConfig =
    typeof raw.starterVehicleConfig === 'string'
      ? raw.starterVehicleConfig.replace(CONTROL_CHARS_RE, '').trim().slice(0, 128)
      : base.starterVehicleConfig;
  const activeSpawnZoneId =
    typeof raw.activeSpawnZoneId === 'string'
      ? raw.activeSpawnZoneId.replace(CONTROL_CHARS_RE, '').trim().slice(0, 64) || 'default'
      : base.activeSpawnZoneId || 'default';

  const adminPlayers =
    raw.adminPlayers !== undefined
      ? sanitizeAdminPlayers(raw.adminPlayers)
      : sanitizeAdminPlayers(base.adminPlayers);

  return {
    presetId,
    mapId,
    customMapPath,
    trafficCount,
    trafficSpeedKmh,
    trafficRisk,
    trafficAiMode,
    trafficAiStyle,
    modernTrafficFleet:
      typeof raw.modernTrafficFleet === 'boolean'
        ? raw.modernTrafficFleet
        : base.modernTrafficFleet,
    trafficSignalsAndLights:
      typeof raw.trafficSignalsAndLights === 'boolean'
        ? raw.trafficSignalsAndLights
        : base.trafficSignalsAndLights,
    trafficPoliceEnabled:
      typeof raw.trafficPoliceEnabled === 'boolean'
        ? raw.trafficPoliceEnabled
        : base.trafficPoliceEnabled,
    minScoreSpeedKmh,
    nearMissDistanceM,
    closeCallDistanceM,
    multiplierDecaySec,
    crashResetsCombo:
      typeof raw.crashResetsCombo === 'boolean' ? raw.crashResetsCombo : base.crashResetsCombo,
    autoSpawnTraffic:
      typeof raw.autoSpawnTraffic === 'boolean' ? raw.autoSpawnTraffic : base.autoSpawnTraffic,
    smartTrafficVariance:
      typeof raw.smartTrafficVariance === 'boolean'
        ? raw.smartTrafficVariance
        : base.smartTrafficVariance,
    smartTrafficRecycle:
      typeof raw.smartTrafficRecycle === 'boolean'
        ? raw.smartTrafficRecycle
        : base.smartTrafficRecycle,
    simpleTrafficVehicles:
      typeof raw.simpleTrafficVehicles === 'boolean'
        ? raw.simpleTrafficVehicles
        : base.simpleTrafficVehicles,
    starterVehicleEnabled:
      typeof raw.starterVehicleEnabled === 'boolean'
        ? raw.starterVehicleEnabled
        : base.starterVehicleEnabled,
    starterVehicleModel,
    starterVehicleConfig,
    activeSpawnZoneId,
    adminPlayers,
  };
}

function encryptAuthKeyForDisk(plaintext: string): string {
  const key = typeof plaintext === 'string' ? plaintext : '';
  if (!key) return '';
  if (key.startsWith(AUTHKEY_ENC_PREFIX)) return key;

  try {
    const electron = getElectronModule();
    if (electron?.safeStorage?.isEncryptionAvailable?.()) {
      const encrypted = electron.safeStorage.encryptString(key);
      return `${AUTHKEY_ENC_PREFIX}${encrypted.toString('base64')}`;
    }
    if (electron) {
      console.warn(
        '[store] Electron safeStorage encryption is unavailable; AuthKey will be saved without OS keystore encryption.'
      );
    }
  } catch (err) {
    console.warn(
      '[store] safeStorage.encryptString failed; falling back:',
      err instanceof Error ? err.message : String(err)
    );
  }
  return key;
}

function decryptAuthKeyFromDisk(stored: unknown): {
  value: string;
  failedEncrypted: string | null;
} {
  if (typeof stored !== 'string' || !stored) {
    return { value: '', failedEncrypted: null };
  }
  if (stored.startsWith(AUTHKEY_ENC_PREFIX)) {
    try {
      const electron = getElectronModule();
      if (electron?.safeStorage?.isEncryptionAvailable?.()) {
        const buf = Buffer.from(stored.slice(AUTHKEY_ENC_PREFIX.length), 'base64');
        return {
          value: electron.safeStorage.decryptString(buf),
          failedEncrypted: null,
        };
      }
      console.warn(
        '[store] safeStorage encryption unavailable while loading encrypted AuthKey; preserving encrypted value on disk.'
      );
    } catch (err) {
      console.warn(
        '[store] Failed to decrypt stored AuthKey (transient OS keystore error); preserving raw encrypted key:',
        err instanceof Error ? err.message : String(err)
      );
    }
    return { value: '', failedEncrypted: stored };
  }
  return { value: stored, failedEncrypted: null };
}

function sanitizeRecentServers(raw: unknown): RecentServer[] {
  if (!Array.isArray(raw)) return [];
  const out: RecentServer[] = [];
  for (const s of raw) {
    if (!s || typeof s !== 'object') continue;
    const item = s as Partial<RecentServer>;
    if (typeof item.address !== 'string') continue;
    const address = item.address.replace(CONTROL_CHARS_RE, '').trim().slice(0, 128);
    if (!address) continue;
    const rawName = typeof item.name === 'string' ? item.name : address;
    const name = rawName.replace(CONTROL_CHARS_RE, '').trim().slice(0, 80) || address;
    const lastUsedAtRaw = Number(item.lastUsedAt);
    const lastUsedAt = Number.isFinite(lastUsedAtRaw) && lastUsedAtRaw > 0 ? lastUsedAtRaw : Date.now();
    const rawId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id
        : `${address}-${lastUsedAt}`;
    const id = rawId.replace(CONTROL_CHARS_RE, '').trim().slice(0, 128) || `${address}-${lastUsedAt}`;

    out.push({
      id,
      name,
      address,
      lastUsedAt,
      favorite: Boolean(item.favorite),
    });
    if (out.length >= 25) break;
  }
  return out;
}

export function normalizeLocalPerformance(
  raw?: Partial<LocalPerformanceSettings> | null
): LocalPerformanceSettings {
  const base = DEFAULT_LOCAL_PERFORMANCE;
  if (!raw || typeof raw !== 'object') {
    return { ...base };
  }

  const isLegacyConfig = raw.perfProfile === undefined && raw.gfxBackend === undefined;

  const rawTargetFps = Number(raw.targetFps);
  let targetFps = base.targetFps;
  if (isLegacyConfig && rawTargetFps === 40) {
    targetFps = base.targetFps; // Migrate legacy default 40 -> 70
  } else if (Number.isFinite(rawTargetFps)) {
    targetFps = Math.max(30, Math.min(144, Math.round(rawTargetFps)));
  }

  const rawLocalMax = Number(raw.localMaxTraffic);
  let localMaxTraffic = base.localMaxTraffic;
  if (Number.isFinite(rawLocalMax)) {
    localMaxTraffic = rawLocalMax <= 0 ? 0 : Math.max(4, Math.min(24, Math.round(rawLocalMax)));
  }

  const perfProfile: PerfProfileId =
    raw.perfProfile && VALID_PERF_PROFILES.has(raw.perfProfile)
      ? raw.perfProfile
      : base.perfProfile;

  const gfxBackend: GfxBackend =
    raw.gfxBackend && VALID_GFX_BACKENDS.has(raw.gfxBackend)
      ? raw.gfxBackend
      : base.gfxBackend;

  const preOptimizeBeforeLaunch =
    typeof raw.preOptimizeBeforeLaunch === 'boolean'
      ? raw.preOptimizeBeforeLaunch
      : base.preOptimizeBeforeLaunch;

  const useVulkan =
    gfxBackend === 'vulkan'
      ? true
      : gfxBackend === 'd3d12' || gfxBackend === 'dx11'
        ? false
        : typeof raw.useVulkan === 'boolean'
          ? raw.useVulkan
          : base.useVulkan;

  let displayMonitor = '';
  if (typeof raw.displayMonitor === 'string') {
    const cleanedDisplay = raw.displayMonitor.replace(CONTROL_CHARS_RE, '').trim().replace(/\\/g, '/');
    if (cleanedDisplay === 'primary') {
      displayMonitor = 'primary';
    } else if (/^\/\/\.\/DISPLAY\d+$/i.test(cleanedDisplay)) {
      displayMonitor = cleanedDisplay.toUpperCase();
    }
  }

  return {
    useVulkan,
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
    perfProfile,
    gfxBackend,
    preOptimizeBeforeLaunch,
    displayMonitor,
  };
}

export function createDefaultConfig(): PersistedAppConfig {
  return {
    paths: { ...DEFAULT_PATHS },
    serverConfig: { ...DEFAULT_SERVER_CONFIG },
    nohesiSettings: {
      ...DEFAULT_NOHESI_SETTINGS,
      adminPlayers: [],
    },
    localPerformance: { ...DEFAULT_LOCAL_PERFORMANCE },
    recentServers: [],
    lastModSyncAt: undefined,
    updateRepo: '',
    shutokoDownloadUrl: '',
  };
}

export function resolveMapPathFromSettings(settings: NoHesiSettings, fallbackMap?: string): string {
  const safeFallback =
    typeof fallbackMap === 'string' && VALID_LEVEL_INFO_PATH_RE.test(fallbackMap.trim())
      ? fallbackMap.trim()
      : '/levels/west_coast_usa/info.json';

  if (settings.mapId === 'custom') {
    const custom = (settings.customMapPath || '').trim();
    if (custom && VALID_LEVEL_INFO_PATH_RE.test(custom)) {
      return custom;
    }
    return safeFallback;
  }

  const cleanId = (settings.mapId || 'west_coast_usa').trim();
  if (!cleanId) {
    return safeFallback;
  }
  if (VALID_LEVEL_INFO_PATH_RE.test(cleanId)) {
    return cleanId;
  }
  if (VALID_MAP_ID_RE.test(cleanId)) {
    return `/levels/${cleanId}/info.json`;
  }
  return safeFallback;
}

function getConfigFilePath(): string {
  let userDataDir = '';
  const electron = getElectronModule();
  if (electron?.app?.getPath) {
    try {
      userDataDir = electron.app.getPath('userData');
    } catch {
      userDataDir = '';
    }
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

  const mergedNoHesi: NoHesiSettings = normalizeNoHesiSettings(
    raw.nohesiSettings,
    defaults.nohesiSettings
  );

  const mergedLocalPerf: LocalPerformanceSettings = normalizeLocalPerformance(
    raw.localPerformance
  );

  const rawServer: Partial<ServerConfig> =
    raw.serverConfig && typeof raw.serverConfig === 'object' ? raw.serverConfig : {};
  const mergedServer: ServerConfig = {
    ...defaults.serverConfig,
    ...rawServer,
    name:
      typeof rawServer.name === 'string'
        ? rawServer.name.replace(CONTROL_CHARS_RE, '')
        : defaults.serverConfig.name,
    description:
      typeof rawServer.description === 'string'
        ? rawServer.description.replace(CONTROL_CHARS_RE, '')
        : defaults.serverConfig.description,
    authKey:
      typeof rawServer.authKey === 'string'
        ? rawServer.authKey.replace(CONTROL_CHARS_RE, '').trim()
        : defaults.serverConfig.authKey,
    map:
      typeof rawServer.map === 'string'
        ? rawServer.map.replace(CONTROL_CHARS_RE, '').trim() || defaults.serverConfig.map
        : defaults.serverConfig.map,
    port: clampInt(rawServer.port, 1024, 65535, defaults.serverConfig.port),
    maxPlayers: clampInt(rawServer.maxPlayers, 1, 100, defaults.serverConfig.maxPlayers),
    maxCars: clampInt(rawServer.maxCars, 1, 200, defaults.serverConfig.maxCars),
    isPrivate:
      typeof rawServer.isPrivate === 'boolean'
        ? rawServer.isPrivate
        : defaults.serverConfig.isPrivate,
    debug:
      typeof rawServer.debug === 'boolean' ? rawServer.debug : defaults.serverConfig.debug,
  };

  const rawPaths = raw.paths && typeof raw.paths === 'object' ? raw.paths : {};
  const mergedPaths: AppPaths = {
    beamngInstallDir: sanitizeLocalPath((rawPaths as Partial<AppPaths>).beamngInstallDir),
    beamngUserDir: sanitizeLocalPath((rawPaths as Partial<AppPaths>).beamngUserDir),
    beammpLauncherExe: sanitizeLocalPath((rawPaths as Partial<AppPaths>).beammpLauncherExe),
    beammpServerExe: sanitizeLocalPath((rawPaths as Partial<AppPaths>).beammpServerExe),
  };

  const recentServers = sanitizeRecentServers(raw.recentServers);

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
    autoSyncOfficialCarPack:
      typeof raw.autoSyncOfficialCarPack === 'boolean' ? raw.autoSyncOfficialCarPack : true,
    officialCarServerIds: Array.isArray(raw.officialCarServerIds)
      ? raw.officialCarServerIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim().slice(0, 64))
          .slice(0, 64)
      : undefined,
  };
}

export class ConfigStore {
  private filePath: string;
  private cache: PersistedAppConfig | null = null;
  private preservedEncryptedAuthKey: string | null = null;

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
        const rawStoredAuthKey =
          parsed?.serverConfig && typeof parsed.serverConfig.authKey === 'string'
            ? parsed.serverConfig.authKey
            : '';
        if (parsed?.serverConfig && rawStoredAuthKey) {
          const dec = decryptAuthKeyFromDisk(rawStoredAuthKey);
          this.preservedEncryptedAuthKey = dec.failedEncrypted;
          parsed.serverConfig = {
            ...parsed.serverConfig,
            authKey: dec.value,
          };
        }
        this.cache = mergeConfig(parsed);

        // Silently migrate legacy plaintext authKey on disk to safeStorage when available
        if (
          rawStoredAuthKey &&
          !rawStoredAuthKey.startsWith(AUTHKEY_ENC_PREFIX) &&
          this.cache.serverConfig.authKey
        ) {
          try {
            const electron = getElectronModule();
            if (electron?.safeStorage?.isEncryptionAvailable?.()) {
              this.writeConfigToDisk(this.cache);
            }
          } catch {
            // Non-fatal; will encrypt on next save
          }
        }

        return this.cache;
      }
    } catch (err) {
      // Preserve a .bak backup before falling back to defaults on a corrupted config
      try {
        if (fs.existsSync(this.filePath)) {
          const bakPath = `${this.filePath}.bak`;
          fs.copyFileSync(this.filePath, bakPath);
          console.warn(
            `[store] Corrupted config file detected; saved backup to ${bakPath}:`,
            err instanceof Error ? err.message : String(err)
          );
        }
      } catch (bakErr) {
        console.warn(
          '[store] Failed to create .bak backup of corrupted config:',
          bakErr instanceof Error ? bakErr.message : String(bakErr)
        );
      }
    }

    this.cache = createDefaultConfig();
    return this.cache;
  }

  private writeConfigToDisk(normalized: PersistedAppConfig): void {
    const authKeyForDisk =
      !normalized.serverConfig.authKey && this.preservedEncryptedAuthKey
        ? this.preservedEncryptedAuthKey
        : encryptAuthKeyForDisk(normalized.serverConfig.authKey);

    const diskPayload: PersistedAppConfig = {
      ...normalized,
      serverConfig: {
        ...normalized.serverConfig,
        authKey: authKeyForDisk,
      },
    };
    const serialized = JSON.stringify(diskPayload, null, 2) + '\n';
    const dir = path.dirname(this.filePath);
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.${Math.random()
      .toString(16)
      .slice(2, 8)}.tmp`;

    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(tmpPath, serialized, 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (renameErr) {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // ignore temp cleanup failure
      }
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(this.filePath, serialized, 'utf-8');
      } catch (directErr) {
        console.error(
          '[store] Failed to persist config file:',
          directErr instanceof Error ? directErr.message : String(directErr),
          '(rename error:',
          renameErr instanceof Error ? renameErr.message : String(renameErr),
          ')'
        );
      }
    }
  }

  public save(config: PersistedAppConfig): PersistedAppConfig {
    const normalized = mergeConfig(config);
    if (normalized.serverConfig.authKey) {
      this.preservedEncryptedAuthKey = null;
    }
    this.cache = normalized;
    this.writeConfigToDisk(normalized);
    return normalized;
  }

  public savePaths(paths: AppPaths): PersistedAppConfig {
    const current = this.get();
    const safeInput = paths && typeof paths === 'object' ? paths : ({} as Partial<AppPaths>);
    return this.save({
      ...current,
      paths: {
        beamngInstallDir: sanitizeLocalPath(safeInput.beamngInstallDir),
        beamngUserDir: sanitizeLocalPath(safeInput.beamngUserDir),
        beammpLauncherExe: sanitizeLocalPath(safeInput.beammpLauncherExe),
        beammpServerExe: sanitizeLocalPath(safeInput.beammpServerExe),
      },
    });
  }

  public saveServerConfig(cfg: ServerConfig): PersistedAppConfig {
    const current = this.get();
    const safeInput = cfg && typeof cfg === 'object' ? cfg : ({} as Partial<ServerConfig>);
    return this.save({
      ...current,
      serverConfig: {
        ...current.serverConfig,
        ...safeInput,
        port: clampInt(safeInput.port, 1024, 65535, current.serverConfig.port || 30814),
        maxPlayers: clampInt(safeInput.maxPlayers, 1, 100, current.serverConfig.maxPlayers || 10),
        maxCars: clampInt(
          safeInput.maxCars,
          1,
          200,
          current.serverConfig.maxCars || DEFAULT_SERVER_CONFIG.maxCars
        ),
      },
    });
  }

  public saveNoHesiSettings(settings: NoHesiSettings): PersistedAppConfig {
    const current = this.get();
    const nextSettings = normalizeNoHesiSettings(settings, current.nohesiSettings);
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
      recentServers: sanitizeRecentServers(servers),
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

  public saveAutoSyncOfficialCarPack(enabled: boolean): PersistedAppConfig {
    const current = this.get();
    return this.save({
      ...current,
      autoSyncOfficialCarPack: Boolean(enabled),
    });
  }

  public saveOfficialCarServerIds(carIds: string[]): PersistedAppConfig {
    const current = this.get();
    const clean = Array.isArray(carIds)
      ? Array.from(
          new Set(
            carIds
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
              .map((id) => id.trim().slice(0, 64))
          )
        ).slice(0, 64)
      : [];
    return this.save({
      ...current,
      officialCarServerIds: clean,
    });
  }
}
