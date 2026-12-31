import fs from 'fs';
import path from 'path';
import type {
  ApplyPreLaunchPerfResult,
  HardwareInfo,
  LocalPerformanceSettings,
  PerfBackupStatus,
  PerfProfileId,
  RestoreGraphicsBackupResult,
} from '../../src/types/ipc';
import { isBeamNGRunning } from './detector';
import { parseRelaxedInfoJson } from './mapManager';

interface NoHesiGraphicsBackup {
  version: 1;
  savedAt: number;
  activeProfile: string | null;
  localSettingsExisted: boolean;
  localSettingsRaw: string | null;
  cloudSettingsExisted: boolean;
  cloudSettingsRaw: string | null;
}

// Verified BeamNG.drive v0.41 local graphics keys (settings/settings.json).
// ZERO obsolete v0.3x keys.
const BALANCED_70_GRAPHICS_PATCH: Record<string, string | number | boolean> = {
  GraphicOverallQuality: 'Custom',
  GraphicTextureQuality: 'Low',
  GraphicLightingQuality: 'Low', // Keeps Advanced Lighting enabled so FSR 3 remains available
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
  GraphicMeshQuality: 'Lowest',
  GraphicTerrainQuality: 'Lowest',
  GraphicShadowsQuality: 'Disabled',
  GraphicUpscalingQuality: 0.588,
};

// Verified BeamNG.drive v0.41 cloud traffic keys (settings/cloud/settings.json).
// Verified against BeamNG.drive settings/defaults.json & lua/ge/extensions/gameplay/traffic.lua.
const CLOUD_TRAFFIC_PATCH: Record<string, string | number | boolean> = {
  trafficSimpleVehicles: true,
  trafficEnableSwitching: false,
  enableSeatOccupants: false,
};

// Obsolete BeamNG v0.3x local settings keys that emit "Unrecognized setting name" warnings in v0.41.
const OBSOLETE_LOCAL_SETTINGS_KEYS = [
  'GraphicDynReflection',
  'PostFXSSAO',
] as const;

function selectPreferredAntialiasType(hwInfo: HardwareInfo | null | undefined): 'dlss' | 'fsr3' {
  const gpuName = String(hwInfo?.gpuName || '');
  return /\brtx\b/i.test(gpuName) ? 'dlss' : 'fsr3';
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
    const parsed = JSON.parse(raw) as Partial<NoHesiGraphicsBackup>;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return {
      version: 1,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      activeProfile: typeof parsed.activeProfile === 'string' ? parsed.activeProfile : null,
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
  hwInfo: HardwareInfo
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
    // Save lossless raw backup BEFORE first modification; preserve original raw text on subsequent applies.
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

    if (!existingBackup) {
      const localSettingsExisted = fs.existsSync(localSettingsPath);
      const localSettingsRaw = localSettingsExisted
        ? fs.readFileSync(localSettingsPath, 'utf-8')
        : null;
      const cloudSettingsExisted = fs.existsSync(cloudSettingsPath);
      const cloudSettingsRaw = cloudSettingsExisted
        ? fs.readFileSync(cloudSettingsPath, 'utf-8')
        : null;

      const backupPayload: NoHesiGraphicsBackup = {
        version: 1,
        savedAt: Date.now(),
        activeProfile: resolvedProfile,
        localSettingsExisted,
        localSettingsRaw,
        cloudSettingsExisted,
        cloudSettingsRaw,
      };
      writeTextAtomic(backupPath, JSON.stringify(backupPayload, null, 2) + '\n');
    } else if (existingBackup.activeProfile !== resolvedProfile) {
      const updatedBackup: NoHesiGraphicsBackup = {
        ...existingBackup,
        activeProfile: resolvedProfile,
      };
      writeTextAtomic(backupPath, JSON.stringify(updatedBackup, null, 2) + '\n');
    }

    // Merge verified v0.41 local graphics keys into settings/settings.json
    // Use NVIDIA DLSS on RTX GPUs (Tensor Cores, lower shader/VRAM pressure) and FSR 3 on GTX/AMD/Intel.
    const graphicsPatch =
      resolvedProfile === 'ultra_fps' ? ULTRA_FPS_GRAPHICS_PATCH : BALANCED_70_GRAPHICS_PATCH;
    const preferredAaType = selectPreferredAntialiasType(hwInfo);
    const localRead = readJsonObjectStrict(localSettingsPath);
    if (!localRead.ok) {
      return {
        ok: false,
        applied: false,
        resolvedProfile,
        error: localRead.error,
      };
    }
    const cloudRead = readJsonObjectStrict(cloudSettingsPath);
    if (!cloudRead.ok) {
      return {
        ok: false,
        applied: false,
        resolvedProfile,
        error: cloudRead.error,
      };
    }

    const mergedLocal: Record<string, unknown> = {
      ...localRead.data,
      ...graphicsPatch,
      GraphicAntialiasType: preferredAaType,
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
 */
export function applyBeamngDisplayMonitor(
  beamngUserDir: string,
  displayMonitor: string | undefined,
  hwInfo?: HardwareInfo | null
): { ok: boolean; applied: boolean; displayId?: string; error?: string } {
  const userDir = (beamngUserDir || '').trim();
  const rawChoice = typeof displayMonitor === 'string' ? displayMonitor.trim() : '';
  if (!userDir) {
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

  // Empty choice (`''` = Automatic): clear any previously forced GraphicDisplayDriver key
  if (!rawChoice) {
    if (!fs.existsSync(localSettingsPath)) {
      return { ok: true, applied: false };
    }
    try {
      const localRead = readJsonObjectStrict(localSettingsPath);
      if (!localRead.ok) {
        return { ok: false, applied: false, error: localRead.error };
      }
      if (!('GraphicDisplayDriver' in localRead.data)) {
        return { ok: true, applied: false };
      }
      const merged: Record<string, unknown> = { ...localRead.data };
      delete merged.GraphicDisplayDriver;
      writeTextAtomic(localSettingsPath, JSON.stringify(merged, null, 2) + '\n');
      return { ok: true, applied: true, displayId: '' };
    } catch (err) {
      return {
        ok: false,
        applied: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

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

    if (backup.localSettingsExisted && typeof backup.localSettingsRaw === 'string') {
      writeTextAtomic(localSettingsPath, backup.localSettingsRaw);
    } else if (!backup.localSettingsExisted && fs.existsSync(localSettingsPath)) {
      fs.unlinkSync(localSettingsPath);
    }

    if (backup.cloudSettingsExisted && typeof backup.cloudSettingsRaw === 'string') {
      writeTextAtomic(cloudSettingsPath, backup.cloudSettingsRaw);
    } else if (!backup.cloudSettingsExisted && fs.existsSync(cloudSettingsPath)) {
      fs.unlinkSync(cloudSettingsPath);
    }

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
