import fs from 'fs';
import path from 'path';
import type {
  ApplyPreLaunchPerfResult,
  GfxBackend,
  HardwareInfo,
  LocalPerformanceSettings,
  PerfBackupStatus,
  PerfProfileId,
  RestoreGraphicsBackupResult,
} from '../../src/types/ipc';
import { isBeamNGRunning } from './detector';
import { parseRelaxedInfoJson } from './mapManager';

interface NoHesiGraphicsBackupV1 {
  version: 1;
  savedAt: number;
  activeProfile: string | null;
  localSettingsExisted: boolean;
  localSettingsRaw: string | null;
  cloudSettingsExisted: boolean;
  cloudSettingsRaw: string | null;
}

interface NoHesiGraphicsBackupV2 {
  version: 2;
  savedAt: number;
  activeProfile: string | null;
  localSettingsExisted: boolean;
  cloudSettingsExisted: boolean;
  managedLocalKeys: string[];
  localOriginalKeys: Record<string, unknown>;
  managedCloudKeys: string[];
  cloudOriginalKeys: Record<string, unknown>;
}

type NoHesiGraphicsBackup = NoHesiGraphicsBackupV1 | NoHesiGraphicsBackupV2;

// Verified BeamNG.drive v0.41 local graphics keys (settings/settings.json).
// Verified against live BeamNG v0.41 settings/defaults.json & settings/deprecated.json (ZERO obsolete/unrecognized keys).
const BALANCED_70_GRAPHICS_PATCH: Record<string, string | number | boolean> = {
  GraphicOverallQuality: 'Custom',
  GraphicTextureQuality: 'Low',
  GraphicLightingQuality: 'Low', // Keeps Advanced Lighting enabled so FSR 3 / DLSS remains available
  GraphicAntialias: 4, // Ensures temporal upscaling stays active even if user previously set AA=0
  GraphicAntialiasType: 'fsr3',
  GraphicUpscalingQuality: 0.75,
  GraphicUpscalingSharpness: 0.35,
  GraphicMeshQuality: 'Low',
  GraphicTerrainQuality: 'Low',
  GraphicShadowsQuality: 'Lowest',
  GraphicClusteredQuality: 'Lowest',
  GraphicDynReflectionQuality: 'Disabled',
  GraphicDynMirrorsQuality: 'Disabled',
  GraphicCloudsQuality: 'Disabled',
  PostFXSSAOGeneralQuality: 'Off',
  PostFXSSAOGeneralEnabled: false,
  PostFXScreenSpaceShadowsEnabled: false,
  PostFXSpecularOcclusionEnabled: false,
  PostFXSSRQuality: 'Off',
  PostFXSSREnabled: false,
  PostFXDOFGeneralEnabled: false,
  PostFXMotionBlurEnabled: false,
  lastSplitCastersEnabled: false,
  vehicleShadowEnabled: false,
  GraphicGrassDensity: 0,
  GraphicAnisotropic: 4,
  GraphicMaxDecalCount: 1500,
  SkipGenerateLicencePlate: true,
  lowFovDetailEnabled: false,
  vsync: false,
  fpsLimitEnabled: false,
  uiUpscaling: 0, // 0 = Native Resolution in BeamNG v0.41 (crisp CEF HUD, no 1440p/ultrawide overlap)
};

const ULTRA_FPS_GRAPHICS_PATCH: Record<string, string | number | boolean> = {
  ...BALANCED_70_GRAPHICS_PATCH,
  GraphicTextureQuality: 'Lowest',
  // NEVER use GraphicMeshQuality='Lowest' (detailAdjust=0.50): it culls vehicle body LODs & Shutoko road chunks.
  GraphicMeshQuality: 'Low',
  GraphicTerrainQuality: 'Lowest',
  GraphicLightingQuality: 'Low',
  GraphicAntialiasType: 'fsr3',
  GraphicUpscalingQuality: 0.588,
  GraphicShadowsQuality: 'Disabled',
  GraphicDynMirrorsQuality: 'Disabled',
  GraphicDynReflectionQuality: 'Disabled',
  PostFXSSAOGeneralQuality: 'Off',
  PostFXSSAOGeneralEnabled: false,
  PostFXMotionBlurEnabled: false,
  GraphicGrassDensity: 0,
  GraphicAnisotropic: 0,
  GraphicMaxDecalCount: 150,
  uiUpscaling: 720,
};

// Verified BeamNG.drive v0.41 cloud traffic keys (settings/cloud/settings.json).
// Verified against BeamNG.drive settings/defaults.json & lua/ge/extensions/gameplay/traffic.lua.
const CLOUD_TRAFFIC_PATCH: Record<string, string | number | boolean> = {
  trafficSimpleVehicles: true,
  trafficEnableSwitching: false,
  enableSeatOccupants: false,
};

// Managed key lists for safe key-level backup/restore (never overwrites audio/FFB/controls/monitor).
const MANAGED_LOCAL_KEYS: ReadonlyArray<string> = Array.from(
  new Set([
    ...Object.keys(BALANCED_70_GRAPHICS_PATCH),
    ...Object.keys(ULTRA_FPS_GRAPHICS_PATCH),
  ])
);

const MANAGED_CLOUD_KEYS: ReadonlyArray<string> = Object.keys(CLOUD_TRAFFIC_PATCH);

// Obsolete BeamNG v0.3x local settings keys that emit "Unrecognized setting name" warnings in v0.41.
const OBSOLETE_LOCAL_SETTINGS_KEYS = [
  'GraphicDynReflection',
  'PostFXSSAO',
] as const;

function selectPreferredAntialiasType(hwInfo: HardwareInfo | null | undefined): 'dlss' | 'fsr3' {
  const gpuName = String(hwInfo?.gpuName || '');
  return /\brtx\b/i.test(gpuName) ? 'dlss' : 'fsr3';
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function pickManagedKeys(
  source: Record<string, unknown>,
  managedKeys: ReadonlyArray<string>
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const key of managedKeys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      picked[key] = source[key];
    }
  }
  return picked;
}

export function resolveGfxBackend(
  backend: GfxBackend | undefined,
  hwInfo: HardwareInfo,
  perfProfile?: PerfProfileId
): Exclude<GfxBackend, 'auto'> {
  const is4GbGpu = hwInfo.gpuVramMB > 0 && hwInfo.gpuVramMB <= 4600;
  // BeamNG.drive v0.41 enforces a 5.50 GB VRAM minimum for D3D12 (below that, D3D12 overflows VRAM & drops meshes/roads).
  const isBelowD3d12Min = hwInfo.gpuVramMB > 0 && hwInfo.gpuVramMB < 5600;
  const resolvedProfile = resolvePerfProfile(perfProfile, hwInfo);

  if (backend === 'dx11') {
    return 'dx11';
  }
  if (backend === 'd3d12') {
    // Guard 4 GB GPUs in ultra_fps onto DX11 so forced D3D12 never causes VRAM eviction / invisible car bodies & roads
    if (is4GbGpu && resolvedProfile === 'ultra_fps') {
      return 'dx11';
    }
    return 'd3d12';
  }
  if (backend === 'vulkan') {
    // Guard 4 GB GPUs in ultra_fps onto DX11 (Vulkan exhausts 4 GB VRAM & stalls to ~30 FPS on Shutoko)
    if (is4GbGpu && resolvedProfile === 'ultra_fps') {
      return 'dx11';
    }
    return 'vulkan';
  }

  // backend === 'auto' (or undefined): respect BeamNG v0.41's 5.50 GB D3D12 VRAM floor
  if (isBelowD3d12Min) {
    return 'dx11';
  }
  if (hwInfo.gpuVramMB === 0) {
    return 'd3d12';
  }
  return hwInfo.recommendedBackend || 'd3d12';
}

function getSettingsPaths(beamngUserDir: string): {
  settingsDir: string;
  localSettingsPath: string;
  cloudSettingsPath: string;
  backupPath: string;
} {
  const settingsDir = path.join(beamngUserDir, 'settings');
  return {
    settingsDir,
    localSettingsPath: path.join(settingsDir, 'settings.json'),
    cloudSettingsPath: path.join(settingsDir, 'cloud', 'settings.json'),
    backupPath: path.join(settingsDir, 'nohesi_graphics_backup.json'),
  };
}

function writeTextAtomic(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random()
    .toString(16)
    .slice(2, 8)}.nohesi.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore temp cleanup errors
    }
    throw err;
  }
}

function readJsonObjectStrict(
  filePath: string
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  if (!fs.existsSync(filePath)) {
    return { ok: true, data: {} };
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const cleaned = raw.replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      return { ok: true, data: {} };
    }
    const parsed = parseRelaxedInfoJson(cleaned);
    if (!parsed) {
      return {
        ok: false,
        error: `Não foi possível interpretar ${path.basename(filePath)} (JSON inválido ou em gravação). Operação cancelada para proteger as tuas definições do BeamNG.`,
      };
    }
    return { ok: true, data: { ...parsed } };
  } catch (err) {
    return {
      ok: false,
      error: `Erro ao ler ${path.basename(filePath)}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}

function readBackupFile(backupPath: string): NoHesiGraphicsBackup | null {
  if (!fs.existsSync(backupPath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(backupPath, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!isPlainRecord(parsed)) {
      return null;
    }

    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now();
    const activeProfile = typeof parsed.activeProfile === 'string' ? parsed.activeProfile : null;

    if (
      parsed.version === 2 &&
      isPlainRecord(parsed.localOriginalKeys) &&
      isPlainRecord(parsed.cloudOriginalKeys)
    ) {
      const managedLocalKeys = Array.isArray(parsed.managedLocalKeys)
        ? parsed.managedLocalKeys.filter((k): k is string => typeof k === 'string' && k.length > 0)
        : [...MANAGED_LOCAL_KEYS];
      const managedCloudKeys = Array.isArray(parsed.managedCloudKeys)
        ? parsed.managedCloudKeys.filter((k): k is string => typeof k === 'string' && k.length > 0)
        : [...MANAGED_CLOUD_KEYS];

      return {
        version: 2,
        savedAt,
        activeProfile,
        localSettingsExisted: Boolean(parsed.localSettingsExisted),
        cloudSettingsExisted: Boolean(parsed.cloudSettingsExisted),
        managedLocalKeys: managedLocalKeys.length > 0 ? managedLocalKeys : [...MANAGED_LOCAL_KEYS],
        localOriginalKeys: { ...parsed.localOriginalKeys },
        managedCloudKeys: managedCloudKeys.length > 0 ? managedCloudKeys : [...MANAGED_CLOUD_KEYS],
        cloudOriginalKeys: { ...parsed.cloudOriginalKeys },
      };
    }

    const looksLikeV1 =
      parsed.version === 1 ||
      'localSettingsExisted' in parsed ||
      'localSettingsRaw' in parsed ||
      'cloudSettingsExisted' in parsed ||
      'cloudSettingsRaw' in parsed;
    if (!looksLikeV1) {
      return null;
    }

    return {
      version: 1,
      savedAt,
      activeProfile,
      localSettingsExisted: Boolean(parsed.localSettingsExisted),
      localSettingsRaw:
        typeof parsed.localSettingsRaw === 'string' ? parsed.localSettingsRaw : null,
      cloudSettingsExisted: Boolean(parsed.cloudSettingsExisted),
      cloudSettingsRaw:
        typeof parsed.cloudSettingsRaw === 'string' ? parsed.cloudSettingsRaw : null,
    };
  } catch {
    return null;
  }
}

export function resolvePerfProfile(
  profile: PerfProfileId | undefined,
  hwInfo: HardwareInfo
): Exclude<PerfProfileId, 'auto'> {
  if (profile === 'quality' || profile === 'balanced_70' || profile === 'ultra_fps') {
    return profile;
  }
  return hwInfo.recommendedProfile;
}

export function getPerfBackupStatus(beamngUserDir: string): PerfBackupStatus {
  const userDir = (beamngUserDir || '').trim();
  if (!userDir) {
    return {
      hasBackup: false,
      backupPath: '',
      savedAt: null,
      activeProfile: null,
    };
  }

  const { backupPath } = getSettingsPaths(userDir);
  if (!fs.existsSync(backupPath)) {
    return {
      hasBackup: false,
      backupPath,
      savedAt: null,
      activeProfile: null,
    };
  }

  const parsed = readBackupFile(backupPath);
  return {
    hasBackup: true,
    backupPath,
    savedAt: parsed ? parsed.savedAt : null,
    activeProfile: parsed ? parsed.activeProfile : null,
  };
}

export function applyPreLaunchPerfProfile(
  beamngUserDir: string,
  perf: LocalPerformanceSettings,
  hwInfo: HardwareInfo,
  resolvedBackend?: Exclude<GfxBackend, 'auto'>
): ApplyPreLaunchPerfResult {
  const userDir = (beamngUserDir || '').trim();
  const resolvedProfile = resolvePerfProfile(perf.perfProfile, hwInfo);

  if (!userDir) {
    return {
      ok: false,
      applied: false,
      resolvedProfile,
      error: 'Pasta de utilizador do BeamNG não configurada.',
    };
  }

  if (isBeamNGRunning()) {
    return {
      ok: false,
      applied: false,
      resolvedProfile,
      error:
        'BeamNG.drive está aberto — fecha o jogo antes de alterar o perfil gráfico em settings.json.',
    };
  }

  const { localSettingsPath, cloudSettingsPath, backupPath } = getSettingsPaths(userDir);

  if (resolvedProfile === 'quality') {
    if (fs.existsSync(backupPath)) {
      const restoreRes = restoreBeamngGraphicsBackup(userDir);
      if (!restoreRes.ok) {
        return {
          ok: false,
          applied: false,
          resolvedProfile: 'quality',
          error:
            restoreRes.error ||
            'Não foi possível restaurar o backup de gráficos ao mudar para o perfil Qualidade.',
        };
      }
    }
    return {
      ok: true,
      applied: false,
      resolvedProfile: 'quality',
    };
  }

  try {
    // Validate existing backup BEFORE modifying anything.
    // If a backup file already exists on disk but is corrupt JSON, NEVER overwrite it with downgraded settings.
    const backupExistsOnDisk = fs.existsSync(backupPath);
    const existingBackup = backupExistsOnDisk ? readBackupFile(backupPath) : null;
    if (backupExistsOnDisk && !existingBackup) {
      const warning =
        'Ficheiro nohesi_graphics_backup.json existente está corrompido — backup preservado sem sobrescrever para proteger os teus gráficos originais.';
      console.warn(`[beamngPerfConfig] ${warning}`);
      return {
        ok: false,
        applied: false,
        resolvedProfile,
        error: warning,
      };
    }

    // Parse current local & cloud settings strictly BEFORE creating a backup or writing patches.
    const localSettingsExisted = fs.existsSync(localSettingsPath);
    const localRead = readJsonObjectStrict(localSettingsPath);
    if (!localRead.ok) {
      return {
        ok: false,
        applied: false,
        resolvedProfile,
        error: localRead.error,
      };
    }
    const cloudSettingsExisted = fs.existsSync(cloudSettingsPath);
    const cloudRead = readJsonObjectStrict(cloudSettingsPath);
    if (!cloudRead.ok) {
      return {
        ok: false,
        applied: false,
        resolvedProfile,
        error: cloudRead.error,
      };
    }

    // Save key-level backup BEFORE first modification; preserve original snapshot on subsequent applies.
    if (!existingBackup) {
      const backupPayload: NoHesiGraphicsBackupV2 = {
        version: 2,
        savedAt: Date.now(),
        activeProfile: resolvedProfile,
        localSettingsExisted,
        cloudSettingsExisted,
        managedLocalKeys: [...MANAGED_LOCAL_KEYS],
        localOriginalKeys: pickManagedKeys(localRead.data, MANAGED_LOCAL_KEYS),
        managedCloudKeys: [...MANAGED_CLOUD_KEYS],
        cloudOriginalKeys: pickManagedKeys(cloudRead.data, MANAGED_CLOUD_KEYS),
      };
      writeTextAtomic(backupPath, JSON.stringify(backupPayload, null, 2) + '\n');
    } else if (existingBackup.activeProfile !== resolvedProfile) {
      const updatedBackup: NoHesiGraphicsBackup = {
        ...existingBackup,
        activeProfile: resolvedProfile,
      };
      writeTextAtomic(backupPath, JSON.stringify(updatedBackup, null, 2) + '\n');
    }

    // Merge verified v0.41 local graphics keys into settings/settings.json with backend-aware upscaling.
    const effectiveBackend =
      resolvedBackend ?? resolveGfxBackend(perf.gfxBackend, hwInfo, perf.perfProfile);
    const isLowVramGpu = hwInfo.gpuVramMB > 0 && hwInfo.gpuVramMB <= 4600;
    const basePatch =
      resolvedProfile === 'ultra_fps' ? ULTRA_FPS_GRAPHICS_PATCH : BALANCED_70_GRAPHICS_PATCH;

    const backendOverrides: Record<string, string | number | boolean> = {};
    if (effectiveBackend === 'dx11') {
      // DirectX 11 (official BeamNG v0.41 backend for <5.5 GB VRAM GPUs like GTX 1650):
      // In BeamNG v0.41 graphic.lua, FXAA uses UpscaleMode::Bilinear so GraphicUpscalingQuality scales 3D render
      // resolution cleanly even on DX11 + Basic Lighting! Combining Basic Lighting ('Lowest') + 72% Bilinear scale
      // cuts GPU pixel & deferred shading load dramatically for 75-110+ FPS on GTX 1650 with intact car/road meshes.
      backendOverrides.GraphicAntialias = 4;
      backendOverrides.GraphicAntialiasType = 'fxaa';
      backendOverrides.GraphicShadowsQuality = 'Disabled';
      if (resolvedProfile === 'ultra_fps') {
        backendOverrides.GraphicLightingQuality = 'Lowest'; // Basic Lighting (zero deferred G-buffer / clustered pass)
        backendOverrides.GraphicUpscalingQuality = 0.72; // 1382x778 on 1080p -> ~48% fewer shaded pixels, crisp HUD
      } else {
        backendOverrides.GraphicLightingQuality = 'Low';
        backendOverrides.GraphicUpscalingQuality = 0.80;
      }
    } else {
      // Direct3D 12 / Vulkan (>= 5.5 GB VRAM): keep Advanced Lighting ('Low') so DLSS / FSR 3 remains active.
      backendOverrides.GraphicLightingQuality = 'Low';
      backendOverrides.GraphicAntialiasType = selectPreferredAntialiasType(hwInfo);
      backendOverrides.GraphicUpscalingQuality = resolvedProfile === 'ultra_fps' ? 0.588 : 0.75;
    }

    if (resolvedProfile === 'ultra_fps' || isLowVramGpu) {
      backendOverrides.uiUpscaling = 720;
    }

    const mergedLocal: Record<string, unknown> = {
      ...localRead.data,
      ...basePatch,
      ...backendOverrides,
    };
    for (const obsoleteKey of OBSOLETE_LOCAL_SETTINGS_KEYS) {
      delete mergedLocal[obsoleteKey];
    }
    writeTextAtomic(localSettingsPath, JSON.stringify(mergedLocal, null, 2) + '\n');

    // Merge verified v0.41 cloud traffic keys into settings/cloud/settings.json
    const mergedCloud: Record<string, unknown> = {
      ...cloudRead.data,
      ...CLOUD_TRAFFIC_PATCH,
    };
    writeTextAtomic(cloudSettingsPath, JSON.stringify(mergedCloud, null, 2) + '\n');

    return {
      ok: true,
      applied: true,
      resolvedProfile,
    };
  } catch (err) {
    return {
      ok: false,
      applied: false,
      resolvedProfile,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Applies the selected target monitor (`GraphicDisplayDriver`) directly to
 * `<BeamNGUserDir>/settings/settings.json` before launch so BeamNG opens on the right display.
 * When `displayMonitor` is empty (`""` = Auto), preserves BeamNG's existing `GraphicDisplayDriver`.
 */
export function applyBeamngDisplayMonitor(
  beamngUserDir: string,
  displayMonitor: string | undefined,
  hwInfo?: HardwareInfo | null
): { ok: boolean; applied: boolean; displayId?: string; error?: string } {
  const userDir = (beamngUserDir || '').trim();
  const rawChoice = typeof displayMonitor === 'string' ? displayMonitor.trim() : '';
  if (!userDir || !rawChoice) {
    // Empty choice (`''` = Auto): preserve BeamNG's existing GraphicDisplayDriver without touching settings.json
    return { ok: true, applied: false };
  }

  if (isBeamNGRunning()) {
    return {
      ok: false,
      applied: false,
      error: 'Fecha o BeamNG.drive antes de alterar o monitor em settings.json.',
    };
  }

  const localSettingsPath = path.join(userDir, 'settings', 'settings.json');

  let resolvedDisplay = '';
  if (rawChoice === 'primary') {
    const primary = hwInfo?.displays?.find((d) => d.primary) || hwInfo?.displays?.[0];
    resolvedDisplay = primary?.id || '';
  } else if (/^\/\/\.\/DISPLAY\d+$/i.test(rawChoice)) {
    resolvedDisplay = rawChoice.toUpperCase();
  }

  if (!resolvedDisplay) {
    return { ok: true, applied: false };
  }

  try {
    const localRead = readJsonObjectStrict(localSettingsPath);
    if (!localRead.ok) {
      return { ok: false, applied: false, error: localRead.error };
    }
    if (String(localRead.data.GraphicDisplayDriver || '').toUpperCase() === resolvedDisplay) {
      return { ok: true, applied: false, displayId: resolvedDisplay };
    }
    const merged: Record<string, unknown> = {
      ...localRead.data,
      GraphicDisplayDriver: resolvedDisplay,
    };
    writeTextAtomic(localSettingsPath, JSON.stringify(merged, null, 2) + '\n');
    return { ok: true, applied: true, displayId: resolvedDisplay };
  } catch (err) {
    return {
      ok: false,
      applied: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function parseRawBackupSnapshot(
  raw: string | null,
  fileLabel: string
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: true, data: {} };
  }
  const cleaned = raw.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { ok: true, data: {} };
  }
  const parsed = parseRelaxedInfoJson(cleaned);
  if (!parsed) {
    return {
      ok: false,
      error: `Não foi possível interpretar o snapshot de ${fileLabel} no backup de gráficos.`,
    };
  }
  return { ok: true, data: { ...parsed } };
}

function restoreManagedKeysInFile(
  filePath: string,
  fileExistedBeforeBackup: boolean,
  managedKeys: ReadonlyArray<string>,
  originalKeys: Record<string, unknown>,
  currentData: Record<string, unknown>,
  fileCurrentlyExists: boolean
): void {
  if (!fileCurrentlyExists) {
    if (fileExistedBeforeBackup && Object.keys(originalKeys).length > 0) {
      writeTextAtomic(filePath, JSON.stringify(originalKeys, null, 2) + '\n');
    }
    return;
  }

  const merged: Record<string, unknown> = { ...currentData };
  for (const key of managedKeys) {
    if (Object.prototype.hasOwnProperty.call(originalKeys, key)) {
      merged[key] = originalKeys[key];
    } else {
      delete merged[key];
    }
  }

  if (!fileExistedBeforeBackup && Object.keys(merged).length === 0) {
    fs.unlinkSync(filePath);
    return;
  }

  writeTextAtomic(filePath, JSON.stringify(merged, null, 2) + '\n');
}

export function restoreBeamngGraphicsBackup(beamngUserDir: string): RestoreGraphicsBackupResult {
  const userDir = (beamngUserDir || '').trim();
  if (!userDir) {
    return {
      ok: false,
      restored: false,
      error: 'Pasta de utilizador do BeamNG não configurada.',
    };
  }

  if (isBeamNGRunning()) {
    return {
      ok: false,
      restored: false,
      error: 'Fecha o BeamNG.drive antes de restaurar o backup de gráficos.',
    };
  }

  const { localSettingsPath, cloudSettingsPath, backupPath } = getSettingsPaths(userDir);
  if (!fs.existsSync(backupPath)) {
    return {
      ok: true,
      restored: false,
    };
  }

  try {
    const backup = readBackupFile(backupPath);
    if (!backup) {
      return {
        ok: false,
        restored: false,
        error: 'Ficheiro de backup de gráficos inválido ou corrompido.',
      };
    }

    // Read & validate current files BEFORE modifying anything so we never wipe audio/FFB/controls/monitor.
    const localCurrentlyExists = fs.existsSync(localSettingsPath);
    const localCurrentRead = readJsonObjectStrict(localSettingsPath);
    if (!localCurrentRead.ok) {
      return {
        ok: false,
        restored: false,
        error: localCurrentRead.error,
      };
    }

    const cloudCurrentlyExists = fs.existsSync(cloudSettingsPath);
    const cloudCurrentRead = readJsonObjectStrict(cloudSettingsPath);
    if (!cloudCurrentRead.ok) {
      return {
        ok: false,
        restored: false,
        error: cloudCurrentRead.error,
      };
    }

    let managedLocalKeys: ReadonlyArray<string>;
    let localOriginalKeys: Record<string, unknown>;
    let managedCloudKeys: ReadonlyArray<string>;
    let cloudOriginalKeys: Record<string, unknown>;

    if (backup.version === 2) {
      managedLocalKeys = Array.from(new Set([...backup.managedLocalKeys, ...MANAGED_LOCAL_KEYS]));
      localOriginalKeys = backup.localOriginalKeys;
      managedCloudKeys = Array.from(new Set([...backup.managedCloudKeys, ...MANAGED_CLOUD_KEYS]));
      cloudOriginalKeys = backup.cloudOriginalKeys;
    } else {
      // Safe key-level restore for legacy v1 full-file backups: extract ONLY managed graphics/perf keys.
      managedLocalKeys = MANAGED_LOCAL_KEYS;
      managedCloudKeys = MANAGED_CLOUD_KEYS;

      if (backup.localSettingsExisted) {
        const parsedOrigLocal = parseRawBackupSnapshot(backup.localSettingsRaw, 'settings.json');
        if (!parsedOrigLocal.ok) {
          return { ok: false, restored: false, error: parsedOrigLocal.error };
        }
        localOriginalKeys = pickManagedKeys(parsedOrigLocal.data, MANAGED_LOCAL_KEYS);
      } else {
        localOriginalKeys = {};
      }

      if (backup.cloudSettingsExisted) {
        const parsedOrigCloud = parseRawBackupSnapshot(
          backup.cloudSettingsRaw,
          'cloud/settings.json'
        );
        if (!parsedOrigCloud.ok) {
          return { ok: false, restored: false, error: parsedOrigCloud.error };
        }
        cloudOriginalKeys = pickManagedKeys(parsedOrigCloud.data, MANAGED_CLOUD_KEYS);
      } else {
        cloudOriginalKeys = {};
      }
    }

    restoreManagedKeysInFile(
      localSettingsPath,
      backup.localSettingsExisted,
      managedLocalKeys,
      localOriginalKeys,
      localCurrentRead.data,
      localCurrentlyExists
    );

    restoreManagedKeysInFile(
      cloudSettingsPath,
      backup.cloudSettingsExisted,
      managedCloudKeys,
      cloudOriginalKeys,
      cloudCurrentRead.data,
      cloudCurrentlyExists
    );

    fs.unlinkSync(backupPath);
    return {
      ok: true,
      restored: true,
    };
  } catch (err) {
    return {
      ok: false,
      restored: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
