import crypto from 'crypto';
import { EventEmitter } from 'events';
import fs from 'fs';
import type http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';
import type {
  ActionResult,
  AppPaths,
  OfficialCarCategory,
  OfficialCarItemStatus,
  OfficialCarPackState,
  OfficialCarServerPresetId,
} from '../../src/types/ipc';
import {
  activateModsInBeamngDb,
  isBeamMPServerRunning,
  isBeamNGRunning,
} from './detector';
import { normalizeGitHubRepo } from './updater';

export const OFFICIAL_CAR_PACK_RELEASE_TAG = 'cars-v1';
export const DEFAULT_OFFICIAL_CAR_PACK_REPO = 'Hurrican133/beamng-nohesi-launcher';

const USER_AGENT = 'BeamNG-NoHesi-Launcher';
const MAX_REDIRECTS = 10;
const REQUEST_TIMEOUT_MS = 45_000;
const PROGRESS_EMIT_INTERVAL_MS = 180;

const ALLOWED_GITHUB_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
  'codeload.github.com',
]);

export interface OfficialCarManifestItem {
  id: string;
  title: string;
  brand: string;
  category: OfficialCarCategory;
  vehicleDir: string;
  configCount: number;
  zipName: string;
  sizeBytes: number;
  sha256: string;
  legacyAliases: string[];
  obsoleteZips?: string[];
}

export const OFFICIAL_CAR_PACK_MANIFEST: ReadonlyArray<OfficialCarManifestItem> = [
  {
    id: 'bmw_1_f21',
    title: 'BMW 1-Series M135i (F21)',
    brand: 'BMW',
    category: 'euro',
    vehicleDir: 'M135i',
    configCount: 24,
    zipName: 'NoHesi_BMW_1Series_F21.zip',
    sizeBytes: 230_167_822,
    sha256: '7045ae8ef6b8a5442a562d9a0d6f621ccb9b5e42439712dd476a200f176252e6',
    legacyAliases: ['BMW_1-Series_F21_modland.zip'],
  },
  {
    id: 'bmw_m3_e90',
    title: 'BMW M3 (E90)',
    brand: 'BMW',
    category: 'euro',
    vehicleDir: 'e90sca',
    configCount: 31,
    zipName: 'NoHesi_BMW_M3_E90.zip',
    sizeBytes: 966_795_718,
    sha256: '9bc68e65a6e63fa559241fa90d91f5daaaf9d0cc1106fb662b719d1cf905132e',
    legacyAliases: ['BMW_E90_3_Series_v1.2_Scape.zip'],
  },
  {
    id: 'bmw_m5_g90',
    title: 'BMW M5 (G90)',
    brand: 'BMW',
    category: 'euro',
    vehicleDir: 'g90bbn',
    configCount: 61,
    zipName: 'NoHesi_BMW_M5_G90.zip',
    sizeBytes: 443_562_088,
    sha256: '083c1dd37ed8220a71a890a0d6447bfdffeddc81e0f7d3d8b1f013822207a6ac',
    legacyAliases: ['BMW_g90_bbnV1_31.zip'],
  },
  {
    id: 'bmw_m5_f90',
    title: 'BMW M5 (F90)',
    brand: 'BMW',
    category: 'euro',
    vehicleDir: 'f90bbn',
    configCount: 161,
    zipName: 'NoHesi_BMW_M5_F90.zip',
    sizeBytes: 660_414_920,
    sha256: '51349ca44416d6c8ea73feeb963a18685bc8274c7938a67b920429320538452d',
    legacyAliases: ['f90bbnV3_3.zip'],
  },
  {
    id: 'bmw_m2_g87',
    title: 'BMW M2 (G87)',
    brand: 'BMW',
    category: 'euro',
    vehicleDir: 'g87st',
    configCount: 47,
    zipName: 'NoHesi_BMW_M2_G87.zip',
    sizeBytes: 375_039_246,
    sha256: '6d0da6f76533c291b35cad1dc48f14d0d3ae343f6ec46044a60aedeb36a33139',
    legacyAliases: ['BMW M2 G87.zip', 'BMW_M2_G87.zip', 'BMW.M2.G87.zip'],
  },
  {
    id: 'nissan_r34',
    title: 'Nissan Skyline GT-R (R34)',
    brand: 'Nissan',
    category: 'jdm',
    vehicleDir: 'estr34',
    configCount: 14,
    zipName: 'NoHesi_Nissan_Skyline_R34.zip',
    sizeBytes: 173_374_666,
    sha256: '6da59021015ff91834fc0a83c5f00ce719afe611d4873ce09fef8f89c79a24ac',
    legacyAliases: ['Nissan_skyline_R34_GTR_modland.zip'],
  },
  {
    id: 'nissan_300zx',
    title: 'Nissan 300ZX',
    brand: 'Nissan',
    category: 'jdm',
    vehicleDir: 'n300zx',
    configCount: 18,
    zipName: 'NoHesi_Nissan_300ZX.zip',
    sizeBytes: 122_430_767,
    sha256: '9e53dd42e4676c8bdb5432417932cddd2f09b4d3f7f2c82f696069795c42f184',
    legacyAliases: ['300zx_modland.zip'],
  },
  {
    id: 'mazda_rx7',
    title: 'Mazda RX-7',
    brand: 'Mazda',
    category: 'jdm',
    vehicleDir: 'rx7',
    configCount: 23,
    zipName: 'NoHesi_Mazda_RX7.zip',
    sizeBytes: 153_740_262,
    sha256: '0624fe04f7e85be14da1062a68dd2d9218521ddfe7b4457f7b5c1c3930a8dfa3',
    legacyAliases: ['Mazda_RX-7_Updated_PBR.zip'],
  },
  {
    id: 'mazda_miata',
    title: 'Mazda Miata',
    brand: 'Mazda',
    category: 'jdm',
    vehicleDir: 'RLA_miata',
    configCount: 9,
    zipName: 'NoHesi_Mazda_Miata.zip',
    sizeBytes: 82_642_426,
    sha256: '89b36e2bd85257192738169d1ac940cd9f80272e30e553f6a4df9f4d91eb45a0',
    legacyAliases: ['miata.zip'],
  },
  {
    id: 'toyota_supra_mk4',
    title: 'Toyota Supra Mk4 (JZA80)',
    brand: 'Toyota',
    category: 'jdm',
    vehicleDir: 'estjza80',
    configCount: 22,
    zipName: 'NoHesi_Toyota_Supra_Mk4.zip',
    sizeBytes: 156_251_946,
    sha256: '5311572a8fec35c4c2bf7b229a35add2fc35fee1b2503c50ab81f6fa3f859d8f',
    legacyAliases: ['SupraMk4 (1).zip', 'SupraMk4.zip'],
  },
  {
    id: 'audi_rs5_b9',
    title: 'Audi RS5 (B9)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'rs5b9law',
    configCount: 3,
    zipName: 'NoHesi_Audi_RS5_B9.zip',
    sizeBytes: 46_490_400,
    sha256: 'a43772a5450cd266b1958561a2cc87f0b759856d9e868bfd42da8fbe9f4b63dd',
    legacyAliases: ['2020_audi_rs5_b9_coupe_v1.0pbr_iamthelaw105.zip'],
  },
  {
    id: 'audi_a4_b9_avant',
    title: 'Audi A4 / RS4 Avant (B9)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'rs4b9',
    configCount: 8,
    zipName: 'NoHesi_Audi_A4_B9_Avant.zip',
    sizeBytes: 138_597_651,
    sha256: '5d7111216c8f66b4e151c5bfd56373d037b99bf56b770a553a65cc5c0d94c4d5',
    legacyAliases: ['A4_B9_AVANT.zip'],
  },
  {
    id: 'audi_a6_c7',
    title: 'Audi A6 (C7)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'a6c7',
    configCount: 48,
    zipName: 'NoHesi_Audi_A6_C7.zip',
    sizeBytes: 78_160_752,
    sha256: '3011b16bb85367e31c1c437dc762114956547e8b95b3e26318c5972ca7052510',
    legacyAliases: ['AUDI A6.zip', 'AUDI_A6.zip'],
  },
  {
    id: 'audi_r8',
    title: 'Audi R8 V10 (2020 PBR)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'r8',
    configCount: 2,
    zipName: 'NoHesi_Audi_R8_2020.zip',
    sizeBytes: 91_294_023,
    sha256: '42ed9e0bc8a27b55529c806e1968d903841f44dfc05aa91ff9282d5bd0b5171d',
    legacyAliases: ['Audi R8 2020 Update.zip', 'Audi_R8_2020_Update.zip'],
    obsoleteZips: ['NoHesi_Audi_R8.zip', 'Audi R8.zip', 'Audi_R8.zip'],
  },
  {
    id: 'audi_rs6_c8',
    title: 'Audi RS6 (C8)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'rs6c8',
    configCount: 5,
    zipName: 'NoHesi_Audi_RS6_C8.zip',
    sizeBytes: 89_465_401,
    sha256: '04a513deb67ce3922ef96b50da48c6a36430dc4d338f232740929d31fb881928',
    legacyAliases: ['Audi RS 6.zip', 'Audi_RS_6.zip'],
  },
  {
    id: 'audi_rs6_c7',
    title: 'Audi RS6 Avant (C7)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'rs6c7',
    configCount: 5,
    zipName: 'NoHesi_Audi_RS6_C7.zip',
    sizeBytes: 89_742_862,
    sha256: '69c0311cf2b1070edb1b9aabca0e6351111581e4251c3885e7daea5b1e221c8c',
    legacyAliases: ['Audi-RS6 Rizon.zip', 'Audi-RS6_Rizon.zip'],
  },
  {
    id: 'audi_a8_d5',
    title: 'Audi A8 (D5)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'a8',
    configCount: 6,
    zipName: 'NoHesi_Audi_A8_D5.zip',
    sizeBytes: 100_981_861,
    sha256: 'e56c6c8dd2e609b49a884935f31201e892010f23fec87f3dbece212cb101e4d8',
    legacyAliases: ['Audi_A8__40.zip'],
  },
  {
    id: 'audi_rs3_8y',
    title: 'Audi RS3 / A3 (8Y)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'rs322',
    configCount: 4,
    zipName: 'NoHesi_Audi_RS3_8Y.zip',
    sizeBytes: 275_824_102,
    sha256: '925ddc8e1d9333632ba1af52e5def9f21e9895d7b7430d7d8843f2145e019506',
    legacyAliases: ['audi_rs3.zip'],
  },
  {
    id: 'audi_tt_mk3',
    title: 'Audi TT / TTS (8S)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'tt8s',
    configCount: 18,
    zipName: 'NoHesi_Audi_TT_Mk3.zip',
    sizeBytes: 122_267_993,
    sha256: '51627cc28242f56a7141453eb40bb3462135b646505e98fe963548a505c15ba6',
    legacyAliases: ['Audi_TTS8.zip'],
  },
  {
    id: 'audi_rs7',
    title: 'Audi RS7',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'rs7_AE',
    configCount: 6,
    zipName: 'NoHesi_Audi_RS7.zip',
    sizeBytes: 198_672_713,
    sha256: 'b98240e9b151d934da74e7bb9b3815a783ab56d8e17e77066e4b55802c32f593',
    legacyAliases: ['beamngRS7_1.1.zip'],
  },
  {
    id: 'audi_etron_gt',
    title: 'Audi RS e-tron GT',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'AudiRSetronGT',
    configCount: 7,
    zipName: 'NoHesi_Audi_eTron_GT.zip',
    sizeBytes: 273_550_012,
    sha256: '2a50239ddd7223747fd56852ab67d73cc0e2807a9d76a894f651e1338c1b3720',
    legacyAliases: ['KDMAudiETron.zip'],
  },
  {
    id: 'audi_a8_d3',
    title: 'Audi A8 (D3 / 4E)',
    brand: 'Audi',
    category: 'euro',
    vehicleDir: 'rxx_a8',
    configCount: 44,
    zipName: 'NoHesi_Audi_A8_D3.zip',
    sizeBytes: 94_449_124,
    sha256: 'c96a18e90a69a3aa0a31bea7bcb5985c13b08d9773cbb445d34c0f34c1d4eaeb',
    legacyAliases: ['rxx_a8.zip'],
  },
];

export const OFFICIAL_CAR_PACK_TOTAL_BYTES = OFFICIAL_CAR_PACK_MANIFEST.reduce(
  (sum, item) => sum + item.sizeBytes,
  0
);

export const HEAVY_CAR_THRESHOLD_BYTES = 400_000_000;

export const OFFICIAL_CAR_SERVER_PRESETS: Readonly<
  Record<Exclude<OfficialCarServerPresetId, 'custom'>, ReadonlyArray<string>>
> = {
  fast_8: [
    'bmw_m2_g87',
    'bmw_1_f21',
    'audi_r8',
    'audi_rs6_c8',
    'audi_rs7',
    'audi_rs3_8y',
    'nissan_r34',
    'toyota_supra_mk4',
  ],
  audi_jdm: OFFICIAL_CAR_PACK_MANIFEST.filter(
    (c) => c.brand === 'Audi' || c.category === 'jdm'
  ).map((c) => c.id),
  bmw_jdm: OFFICIAL_CAR_PACK_MANIFEST.filter(
    (c) => c.brand === 'BMW' || c.category === 'jdm'
  ).map((c) => c.id),
  full_22: OFFICIAL_CAR_PACK_MANIFEST.map((c) => c.id),
};

const VALID_CAR_IDS = new Set(OFFICIAL_CAR_PACK_MANIFEST.map((c) => c.id));

function detectServerPreset(enabledIds: Set<string>): OfficialCarServerPresetId {
  for (const key of ['fast_8', 'audi_jdm', 'bmw_jdm', 'full_22'] as const) {
    const presetIds = OFFICIAL_CAR_SERVER_PRESETS[key];
    if (
      enabledIds.size === presetIds.length &&
      presetIds.every((id) => enabledIds.has(id))
    ) {
      return key;
    }
  }
  return 'custom';
}

function getElectronModule(): typeof import('electron') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('electron') as typeof import('electron');
  } catch {
    return null;
  }
}

function getCacheDir(): string {
  const electron = getElectronModule();
  if (electron?.app?.getPath) {
    try {
      const userData = electron.app.getPath('userData');
      if (userData) {
        return path.join(userData, 'official-cars-cache');
      }
    } catch {
      // Fallback to os.tmpdir
    }
  }
  return path.join(os.tmpdir(), 'beamng-nohesi-official-cars-cache');
}

function validateTrustedGitHubHttpsUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Protocolo não permitido (${parsed.protocol}). Apenas HTTPS.`);
  }
  if (!ALLOWED_GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Host não confiável para transferência: ${parsed.hostname}`);
  }
  return parsed;
}

function resolveTargetDirs(paths: AppPaths): {
  beamngModsDir: string | null;
  serverClientDir: string | null;
  beammpCacheDir: string | null;
} {
  const userDir = (paths.beamngUserDir || '').trim();
  const serverExe = (paths.beammpServerExe || '').trim();
  const launcherExe = (paths.beammpLauncherExe || '').trim();
  const launcherDir = launcherExe && fs.existsSync(launcherExe) ? path.dirname(launcherExe) : '';
  return {
    beamngModsDir: userDir ? path.join(userDir, 'mods') : null,
    serverClientDir: serverExe ? path.join(path.dirname(serverExe), 'Resources', 'Client') : null,
    beammpCacheDir: launcherDir ? path.join(launcherDir, 'Resources') : null,
  };
}

export function getBeamMPCacheFileName(zipName: string, sha256: string): string {
  const base = zipName.replace(/\.zip$/i, '');
  return `${base}-${sha256.slice(0, 8).toLowerCase()}.zip`;
}

function findBeamMPCacheMatch(
  beammpCacheDir: string | null,
  item: OfficialCarManifestItem
): { path: string; isCanonical: boolean; sizeBytes: number } | null {
  if (!beammpCacheDir || !fs.existsSync(beammpCacheDir)) {
    return null;
  }
  const canonicalName = getBeamMPCacheFileName(item.zipName, item.sha256);
  const candidates = [
    canonicalName,
    ...item.legacyAliases.map((a) => getBeamMPCacheFileName(a, item.sha256)),
  ];
  for (let i = 0; i < candidates.length; i++) {
    const candidatePath = path.join(beammpCacheDir, candidates[i]);
    try {
      const stat = fs.statSync(candidatePath);
      if (stat.isFile() && stat.size === item.sizeBytes) {
        return {
          path: candidatePath,
          isCanonical: i === 0,
          sizeBytes: stat.size,
        };
      }
    } catch {
      // Continue scanning aliases
    }
  }
  return null;
}

async function linkOrCopyAtomicAsync(srcPath: string, destPath: string): Promise<void> {
  const destDir = path.dirname(destPath);
  await fs.promises.mkdir(destDir, { recursive: true });
  const tmpPath = `${destPath}.${process.pid}.${Date.now()}.nohesi.tmp`;
  try {
    try {
      await fs.promises.link(srcPath, tmpPath);
    } catch {
      await fs.promises.copyFile(srcPath, tmpPath);
    }
    await fs.promises.rename(tmpPath, destPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        await fs.promises.unlink(tmpPath);
      }
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

function updateBeamMPModsJson(
  beammpCacheDir: string | null,
  entries: Array<{ zipName: string; hashedName: string }>
): void {
  if (!beammpCacheDir || entries.length === 0) return;
  try {
    fs.mkdirSync(beammpCacheDir, { recursive: true });
    const modsJsonPath = path.join(beammpCacheDir, 'mods.json');
    let data: Record<string, number> = {};
    if (fs.existsSync(modsJsonPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(modsJsonPath, 'utf-8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          data = parsed as Record<string, number>;
        }
      } catch {
        data = {};
      }
    }
    const now = Date.now();
    for (const entry of entries) {
      data[entry.zipName] = now;
      data[entry.hashedName] = now;
    }
    const tmpPath = `${modsJsonPath}.${process.pid}.${now}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf-8');
    fs.renameSync(tmpPath, modsJsonPath);
  } catch {
    // Non-fatal: BeamMP-Launcher still checks the hashed zip filename on disk directly
  }
}

function cleanupLegacyBeamMPCacheInDir(
  beammpCacheDir: string | null,
  item: OfficialCarManifestItem
): void {
  if (!beammpCacheDir || !fs.existsSync(beammpCacheDir)) return;
  const canonicalName = getBeamMPCacheFileName(item.zipName, item.sha256);
  if (!fs.existsSync(path.join(beammpCacheDir, canonicalName))) return;
  const namesToClean = [...item.legacyAliases, ...(item.obsoleteZips || [])];
  const basePrefixes = namesToClean
    .map((n) => n.replace(/\.zip$/i, '').toLowerCase())
    .filter((b) => b.length > 0);
  try {
    for (const file of fs.readdirSync(beammpCacheDir)) {
      const low = file.toLowerCase();
      if (low === canonicalName.toLowerCase() || !low.endsWith('.zip')) continue;
      const matchesOld =
        namesToClean.some((n) => low === n.toLowerCase()) ||
        basePrefixes.some(
          (bp) => low.startsWith(`${bp}-`) && /^[0-9a-f]{8}\.zip$/i.test(low.slice(bp.length + 1))
        );
      if (matchesOld) {
        try {
          fs.unlinkSync(path.join(beammpCacheDir, file));
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
}

function findMatchingZipInDir(
  dirPath: string | null,
  item: OfficialCarManifestItem
): { path: string; isCanonical: boolean; sizeBytes: number } | null {
  if (!dirPath || !fs.existsSync(dirPath)) {
    return null;
  }

  const candidates = [item.zipName, ...item.legacyAliases];
  for (let i = 0; i < candidates.length; i++) {
    const candidatePath = path.join(dirPath, candidates[i]);
    try {
      const stat = fs.statSync(candidatePath);
      if (stat.isFile() && stat.size === item.sizeBytes) {
        return {
          path: candidatePath,
          isCanonical: i === 0,
          sizeBytes: stat.size,
        };
      }
    } catch {
      // Continue scanning aliases
    }
  }

  return null;
}

function getPartialBytes(cacheDir: string, zipName: string): number {
  const partPath = path.join(cacheDir, `${zipName}.part`);
  try {
    const stat = fs.statSync(partPath);
    return stat.isFile() && stat.size > 0 ? stat.size : 0;
  } catch {
    return 0;
  }
}

function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

async function copyFileAtomicAsync(srcPath: string, destPath: string): Promise<void> {
  const destDir = path.dirname(destPath);
  await fs.promises.mkdir(destDir, { recursive: true });
  const tmpPath = `${destPath}.${process.pid}.${Date.now()}.nohesi.tmp`;
  try {
    await fs.promises.copyFile(srcPath, tmpPath);
    await fs.promises.rename(tmpPath, destPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        await fs.promises.unlink(tmpPath);
      }
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

function cleanupLegacyAliasesInDir(
  dirPath: string | null,
  item: OfficialCarManifestItem
): void {
  if (!dirPath || !fs.existsSync(dirPath)) return;
  const canonicalPath = path.join(dirPath, item.zipName);
  if (!fs.existsSync(canonicalPath)) return;

  const namesToClean = [...item.legacyAliases, ...(item.obsoleteZips || [])];
  for (const alias of namesToClean) {
    if (alias.toLowerCase() === item.zipName.toLowerCase()) continue;
    const aliasPath = path.join(dirPath, alias);
    try {
      if (fs.existsSync(aliasPath)) {
        fs.unlinkSync(aliasPath);
      }
    } catch {
      // Non-fatal if alias is locked
    }
  }
}

export class OfficialCarPackManager extends EventEmitter {
  private repo: string;
  private autoSyncEnabled: boolean;
  private serverEnabledIds: Set<string>;
  private state: OfficialCarPackState;
  private runningPromise: Promise<ActionResult> | null = null;
  private activeRequest: http.ClientRequest | null = null;
  private activeResponse: http.IncomingMessage | null = null;
  private activeWriteStream: fs.WriteStream | null = null;
  private pauseRequested = false;
  private cancelRequested = false;
  private clearCacheOnCancel = false;

  constructor(repo?: string, autoSyncEnabled = true, initialServerCarIds?: string[]) {
    super();
    this.repo = normalizeGitHubRepo(repo || '') || DEFAULT_OFFICIAL_CAR_PACK_REPO;
    this.autoSyncEnabled = autoSyncEnabled !== false;
    this.serverEnabledIds = new Set(
      Array.isArray(initialServerCarIds)
        ? initialServerCarIds.filter((id) => VALID_CAR_IDS.has(id))
        : OFFICIAL_CAR_SERVER_PRESETS.full_22
    );
    this.state = this.buildIdleState({
      beamngInstallDir: '',
      beamngUserDir: '',
      beammpLauncherExe: '',
      beammpServerExe: '',
    });
  }

  public getServerEnabledCarIds(): string[] {
    return OFFICIAL_CAR_PACK_MANIFEST.filter((c) => this.serverEnabledIds.has(c.id)).map(
      (c) => c.id
    );
  }

  public setRepo(repo?: string): void {
    this.repo = normalizeGitHubRepo(repo || '') || DEFAULT_OFFICIAL_CAR_PACK_REPO;
  }

  public setAutoSyncEnabled(enabled: boolean): OfficialCarPackState {
    this.autoSyncEnabled = Boolean(enabled);
    this.state = {
      ...this.state,
      autoSyncEnabled: this.autoSyncEnabled,
    };
    this.emitState();
    return this.getState();
  }

  public getState(): OfficialCarPackState {
    return {
      ...this.state,
      items: this.state.items.map((item) => ({ ...item })),
    };
  }

  private emitState(): void {
    this.emit('stateChanged', this.getState());
  }

  private buildIdleState(paths: AppPaths): OfficialCarPackState {
    const { beamngModsDir, serverClientDir, beammpCacheDir } = resolveTargetDirs(paths);
    const cacheDir = getCacheDir();

    let installedCount = 0;
    let installedBytes = 0;
    let partialBytesTotal = 0;
    let serverEnabledCount = 0;
    let serverEnabledBytes = 0;

    const items: OfficialCarItemStatus[] = OFFICIAL_CAR_PACK_MANIFEST.map((item) => {
      const modMatch = findMatchingZipInDir(beamngModsDir, item);
      const srvMatch = findMatchingZipInDir(serverClientDir, item);
      const mpCacheMatch = findBeamMPCacheMatch(beammpCacheDir, item);
      const inBeamngMods = Boolean(modMatch);
      const inServerClient = Boolean(srvMatch);
      const inBeamMPCache = Boolean(mpCacheMatch && mpCacheMatch.isCanonical);
      const enabledOnServer = this.serverEnabledIds.has(item.id);
      const needsMods = Boolean(beamngModsDir);
      const needsServer = Boolean(serverClientDir) && enabledOnServer;
      const needsCache = Boolean(beammpCacheDir);
      const installed =
        (needsMods || Boolean(serverClientDir)) &&
        (!needsMods || inBeamngMods) &&
        (!needsServer || inServerClient) &&
        (!needsCache || inBeamMPCache);

      if (enabledOnServer) {
        serverEnabledCount++;
        serverEnabledBytes += item.sizeBytes;
      }

      const partBytes = installed ? 0 : Math.min(item.sizeBytes, getPartialBytes(cacheDir, item.zipName));
      if (installed) {
        installedCount++;
        installedBytes += item.sizeBytes;
      } else {
        partialBytesTotal += partBytes;
      }

      return {
        id: item.id,
        title: item.title,
        brand: item.brand,
        category: item.category,
        vehicleDir: item.vehicleDir,
        configCount: item.configCount,
        zipName: item.zipName,
        sizeBytes: item.sizeBytes,
        installed,
        inBeamngMods,
        inServerClient,
        enabledOnServer,
        isHeavy: item.sizeBytes >= HEAVY_CAR_THRESHOLD_BYTES,
        partialBytes: partBytes,
      };
    });

    const allInstalled = installedCount === OFFICIAL_CAR_PACK_MANIFEST.length;
    const effectiveBytes = installedBytes + partialBytesTotal;
    const percent =
      OFFICIAL_CAR_PACK_TOTAL_BYTES > 0
        ? Math.min(100, (effectiveBytes / OFFICIAL_CAR_PACK_TOTAL_BYTES) * 100)
        : 0;

    const status = allInstalled
      ? 'up-to-date'
      : partialBytesTotal > 0
        ? 'paused'
        : 'idle';

    const serverPreset = detectServerPreset(this.serverEnabledIds);

    return {
      status,
      releaseTag: OFFICIAL_CAR_PACK_RELEASE_TAG,
      autoSyncEnabled: this.autoSyncEnabled,
      installedCount,
      totalCount: OFFICIAL_CAR_PACK_MANIFEST.length,
      installedBytes,
      totalBytes: OFFICIAL_CAR_PACK_TOTAL_BYTES,
      downloadedBytes: effectiveBytes,
      percent: allInstalled ? 100 : percent,
      serverPreset,
      serverEnabledCount,
      serverEnabledBytes,
      speedBytesPerSec: 0,
      items,
      message: allInstalled
        ? `Todos os ${OFFICIAL_CAR_PACK_MANIFEST.length} carros prontos (${serverEnabledCount} ativos no servidor).`
        : partialBytesTotal > 0
          ? `Transferência pausada (${installedCount}/${OFFICIAL_CAR_PACK_MANIFEST.length} carros prontos).`
          : `${installedCount}/${OFFICIAL_CAR_PACK_MANIFEST.length} carros oficiais instalados.`,
    };
  }

  public refreshStatus(paths: AppPaths): OfficialCarPackState {
    if (this.runningPromise) {
      return this.getState();
    }
    this.state = this.buildIdleState(paths);
    this.emitState();
    return this.getState();
  }

  private getAssetDownloadUrl(zipName: string): string {
    return `https://github.com/${this.repo}/releases/download/${OFFICIAL_CAR_PACK_RELEASE_TAG}/${encodeURIComponent(
      zipName
    )}`;
  }

  private downloadFileResumable(
    url: string,
    partPath: string,
    expectedSize: number,
    onProgress: (downloadedBytes: number, speedBps: number) => void,
    redirectCount = 0
  ): Promise<'done' | 'paused' | 'cancelled'> {
    return new Promise((resolve, reject) => {
      if (this.cancelRequested) {
        resolve('cancelled');
        return;
      }
      if (this.pauseRequested) {
        resolve('paused');
        return;
      }
      if (redirectCount > MAX_REDIRECTS) {
        reject(new Error('Demasiados redirecionamentos ao transferir carro do GitHub.'));
        return;
      }

      let parsed: URL;
      try {
        parsed = validateTrustedGitHubHttpsUrl(url);
      } catch (err) {
        reject(err);
        return;
      }

      fs.mkdirSync(path.dirname(partPath), { recursive: true });
      let existingBytes = 0;
      try {
        const stat = fs.statSync(partPath);
        if (stat.isFile()) {
          if (stat.size === expectedSize) {
            onProgress(expectedSize, 0);
            resolve('done');
            return;
          }
          if (stat.size > 0 && stat.size < expectedSize) {
            existingBytes = stat.size;
          } else if (stat.size > expectedSize) {
            fs.unlinkSync(partPath);
            existingBytes = 0;
          }
        }
      } catch {
        existingBytes = 0;
      }

      const headers: Record<string, string> = {
        'User-Agent': USER_AGENT,
        Accept: 'application/octet-stream',
      };
      if (existingBytes > 0) {
        headers.Range = `bytes=${existingBytes}-`;
      }

      let settled = false;
      const finish = (outcome: 'done' | 'paused' | 'cancelled' | Error) => {
        if (settled) return;
        settled = true;
        this.activeRequest = null;
        this.activeResponse = null;
        this.activeWriteStream = null;
        if (outcome instanceof Error) {
          reject(outcome);
        } else {
          resolve(outcome);
        }
      };

      const closeWriteStreamAndFinish = (
        ws: fs.WriteStream,
        outcome: 'done' | 'paused' | 'cancelled' | Error
      ) => {
        if (settled) return;
        if (ws.closed || ws.destroyed) {
          finish(outcome);
          return;
        }
        let doneClosed = false;
        const onClosed = () => {
          if (doneClosed) return;
          doneClosed = true;
          finish(outcome);
        };
        ws.once('close', onClosed);
        ws.once('error', onClosed);
        try {
          ws.end();
        } catch {
          try {
            ws.destroy();
          } catch {
            onClosed();
          }
        }
        setTimeout(onClosed, 1500);
      };

      const req = https.get(
        parsed.toString(),
        {
          headers,
          timeout: REQUEST_TIMEOUT_MS,
        },
        (res) => {
          this.activeResponse = res;
          const status = res.statusCode ?? 0;

          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            this.activeRequest = null;
            this.activeResponse = null;
            let nextUrl: string;
            try {
              nextUrl = new URL(res.headers.location, parsed).toString();
            } catch {
              finish(new Error('URL de redirecionamento inválido do GitHub.'));
              return;
            }
            this.downloadFileResumable(nextUrl, partPath, expectedSize, onProgress, redirectCount + 1)
              .then((resStatus) => finish(resStatus))
              .catch((err) => finish(err instanceof Error ? err : new Error(String(err))));
            return;
          }

          if (status === 416) {
            res.resume();
            try {
              if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
            } catch {
              // ignore
            }
            this.downloadFileResumable(url, partPath, expectedSize, onProgress, redirectCount + 1)
              .then((resStatus) => finish(resStatus))
              .catch((err) => finish(err instanceof Error ? err : new Error(String(err))));
            return;
          }

          if (status !== 200 && status !== 206) {
            res.resume();
            finish(
              new Error(
                status === 404
                  ? `Asset não encontrado na release ${OFFICIAL_CAR_PACK_RELEASE_TAG} (HTTP 404).`
                  : `Erro HTTP ${status} ao transferir carro do GitHub.`
              )
            );
            return;
          }

          const isAppend = status === 206 && existingBytes > 0;
          let downloaded = isAppend ? existingBytes : 0;
          const ws = fs.createWriteStream(partPath, {
            flags: isAppend ? 'a' : 'w',
          });
          this.activeWriteStream = ws;

          let lastEmitTime = Date.now();
          let lastSampleBytes = downloaded;
          let smoothedSpeed = 0;

          onProgress(downloaded, 0);

          res.on('data', (chunk: Buffer) => {
            if (this.cancelRequested || this.pauseRequested) {
              req.destroy();
              res.destroy();
              closeWriteStreamAndFinish(ws, this.cancelRequested ? 'cancelled' : 'paused');
              return;
            }
            downloaded += chunk.length;
            if (downloaded > expectedSize + 1024 * 1024) {
              req.destroy();
              res.destroy();
              ws.destroy();
              try {
                fs.unlinkSync(partPath);
              } catch {
                // ignore
              }
              finish(new Error('Tamanho do ficheiro excede o manifesto oficial.'));
              return;
            }

            const now = Date.now();
            const dtMs = now - lastEmitTime;
            if (dtMs >= PROGRESS_EMIT_INTERVAL_MS) {
              const instSpeed = ((downloaded - lastSampleBytes) * 1000) / Math.max(1, dtMs);
              smoothedSpeed =
                smoothedSpeed > 0 ? smoothedSpeed * 0.65 + instSpeed * 0.35 : instSpeed;
              lastEmitTime = now;
              lastSampleBytes = downloaded;
              onProgress(Math.min(downloaded, expectedSize), Math.max(0, Math.round(smoothedSpeed)));
            }
          });

          res.pipe(ws);

          ws.on('finish', () => {
            if (this.cancelRequested) {
              closeWriteStreamAndFinish(ws, 'cancelled');
            } else if (this.pauseRequested) {
              closeWriteStreamAndFinish(ws, 'paused');
            } else if (downloaded < expectedSize) {
              // Keep .part intact so user can resume right where it dropped!
              closeWriteStreamAndFinish(
                ws,
                new Error(
                  'Ligação interrompida a meio da transferência. Clica em Retomar para continuar de onde ficou.'
                )
              );
            } else {
              onProgress(downloaded, smoothedSpeed);
              closeWriteStreamAndFinish(ws, 'done');
            }
          });

          ws.on('error', (err) => {
            req.destroy();
            if (this.cancelRequested) {
              finish('cancelled');
            } else if (this.pauseRequested) {
              finish('paused');
            } else {
              finish(err);
            }
          });

          res.on('error', (err) => {
            if (this.cancelRequested) {
              closeWriteStreamAndFinish(ws, 'cancelled');
            } else if (this.pauseRequested) {
              closeWriteStreamAndFinish(ws, 'paused');
            } else {
              closeWriteStreamAndFinish(ws, err);
            }
          });

          res.on('close', () => {
            if (settled) return;
            if (this.cancelRequested) {
              closeWriteStreamAndFinish(ws, 'cancelled');
            } else if (this.pauseRequested) {
              closeWriteStreamAndFinish(ws, 'paused');
            } else if (!res.complete && downloaded < expectedSize) {
              closeWriteStreamAndFinish(
                ws,
                new Error(
                  'Ligação interrompida a meio da transferência. Clica em Retomar para continuar de onde ficou.'
                )
              );
            }
          });
        }
      );

      this.activeRequest = req;

      req.on('timeout', () => {
        req.destroy();
        if (this.activeWriteStream) {
          closeWriteStreamAndFinish(
            this.activeWriteStream,
            new Error('Tempo limite excedido ao transferir do GitHub.')
          );
        } else {
          finish(new Error('Tempo limite excedido ao transferir do GitHub.'));
        }
      });

      req.on('error', (err) => {
        const outcome: 'paused' | 'cancelled' | Error = this.cancelRequested
          ? 'cancelled'
          : this.pauseRequested
            ? 'paused'
            : err;
        if (this.activeWriteStream) {
          closeWriteStreamAndFinish(this.activeWriteStream, outcome);
        } else {
          finish(outcome);
        }
      });

      req.on('close', () => {
        if (settled) return;
        if (this.cancelRequested || this.pauseRequested) {
          const outcome = this.cancelRequested ? 'cancelled' : 'paused';
          if (this.activeWriteStream) {
            closeWriteStreamAndFinish(this.activeWriteStream, outcome);
          } else {
            finish(outcome);
          }
        }
      });
    });
  }

  public async sync(
    paths: AppPaths,
    options: { silent?: boolean; onCarInstalled?: () => void } = {}
  ): Promise<ActionResult> {
    if (this.runningPromise) {
      return { ok: true };
    }

    const { beamngModsDir, serverClientDir, beammpCacheDir } = resolveTargetDirs(paths);
    if (!beamngModsDir && !serverClientDir) {
      const msg =
        'Configura primeiro a pasta de utilizador do BeamNG ou o Servidor BeamMP em Setup & Mod.';
      if (!options.silent) {
        this.state = { ...this.buildIdleState(paths), status: 'error', error: msg, message: msg };
        this.emitState();
      }
      return { ok: false, error: msg };
    }

    const preState = this.buildIdleState(paths);
    if (preState.status === 'up-to-date') {
      this.state = preState;
      this.emitState();
      return { ok: true };
    }

    if (isBeamNGRunning() || isBeamMPServerRunning()) {
      const msg =
        'Fecha o BeamNG.drive e o Servidor BeamMP para concluir a sincronização dos carros oficiais.';
      this.state = {
        ...preState,
        status: 'paused',
        message: msg,
        error: options.silent ? undefined : msg,
      };
      this.emitState();
      return { ok: false, error: msg };
    }

    this.pauseRequested = false;
    this.cancelRequested = false;
    this.clearCacheOnCancel = false;

    const run = (async (): Promise<ActionResult> => {
      const cacheDir = getCacheDir();
      const newlyActivatedNames: string[] = [];

      try {
        await fs.promises.mkdir(cacheDir, { recursive: true });
        if (beamngModsDir) await fs.promises.mkdir(beamngModsDir, { recursive: true });
        if (serverClientDir) await fs.promises.mkdir(serverClientDir, { recursive: true });
        if (beammpCacheDir) await fs.promises.mkdir(beammpCacheDir, { recursive: true });

        let workingState = this.buildIdleState(paths);
        this.state = {
          ...workingState,
          status: 'checking',
          message: 'A verificar carros oficiais instalados...',
          error: undefined,
        };
        this.emitState();

        for (let idx = 0; idx < OFFICIAL_CAR_PACK_MANIFEST.length; idx++) {
          if (this.cancelRequested || this.pauseRequested) break;

          const item = OFFICIAL_CAR_PACK_MANIFEST[idx];
          const modMatch = findMatchingZipInDir(beamngModsDir, item);
          const srvMatch = findMatchingZipInDir(serverClientDir, item);
          const mpCacheMatch = findBeamMPCacheMatch(beammpCacheDir, item);
          const enabledOnServer = this.serverEnabledIds.has(item.id);
          const needsMods = Boolean(beamngModsDir);
          const needsServer = Boolean(serverClientDir) && enabledOnServer;
          const needsCache = Boolean(beammpCacheDir);

          // If disabled on server, ensure it is not left behind in Resources/Client/
          if (!enabledOnServer && serverClientDir && !isBeamMPServerRunning()) {
            for (const name of [item.zipName, ...item.legacyAliases, ...(item.obsoleteZips || [])]) {
              const p = path.join(serverClientDir, name);
              try {
                if (fs.existsSync(p)) fs.unlinkSync(p);
              } catch {
                // ignore
              }
            }
          }

          // Already canonical in all required targets (Mods + enabled Server + BeamMP-Launcher cache)
          if (
            (!needsMods || (modMatch && modMatch.isCanonical)) &&
            (!needsServer || (srvMatch && srvMatch.isCanonical)) &&
            (!needsCache || (mpCacheMatch && mpCacheMatch.isCanonical))
          ) {
            cleanupLegacyAliasesInDir(beamngModsDir, item);
            if (enabledOnServer) cleanupLegacyAliasesInDir(serverClientDir, item);
            cleanupLegacyBeamMPCacheInDir(beammpCacheDir, item);
            continue;
          }

          // Re-check running processes before writing to live game/server folders
          if (isBeamNGRunning() || isBeamMPServerRunning()) {
            this.pauseRequested = true;
            break;
          }

          // Fast local reuse! If the car already exists in Mods, Server, or BeamMP cache,
          // verify SHA-256 once and mirror locally without downloading a single byte!
          const localReuse = modMatch || srvMatch || mpCacheMatch;
          let localReuseVerifiedPath: string | null = null;
          if (localReuse) {
            this.state = {
              ...this.buildIdleState(paths),
              status: 'installing',
              currentCarId: item.id,
              currentCarTitle: item.title,
              currentCarPercent: 50,
              message: `A validar cópia local de ${item.title}...`,
            };
            this.emitState();

            try {
              const localHash = await computeFileSha256(localReuse.path);
              if (localHash === item.sha256) {
                localReuseVerifiedPath = localReuse.path;
              }
            } catch {
              localReuseVerifiedPath = null;
            }
          }

          let sourceZipPath = localReuseVerifiedPath;
          const partPath = path.join(cacheDir, `${item.zipName}.part`);

          if (!sourceZipPath) {
            const baseState = this.buildIdleState(paths);
            const baseCompletedBytes = baseState.installedBytes;
            const downloadUrl = this.getAssetDownloadUrl(item.zipName);

            const dlStatus = await this.downloadFileResumable(
              downloadUrl,
              partPath,
              item.sizeBytes,
              (carBytes, speedBps) => {
                const overallBytes = Math.min(
                  OFFICIAL_CAR_PACK_TOTAL_BYTES,
                  baseCompletedBytes + carBytes
                );
                const overallPct =
                  OFFICIAL_CAR_PACK_TOTAL_BYTES > 0
                    ? (overallBytes / OFFICIAL_CAR_PACK_TOTAL_BYTES) * 100
                    : 0;
                const carPct =
                  item.sizeBytes > 0 ? Math.min(100, (carBytes / item.sizeBytes) * 100) : 0;

                this.state = {
                  ...baseState,
                  status: 'downloading',
                  currentCarId: item.id,
                  currentCarTitle: item.title,
                  currentCarPercent: carPct,
                  downloadedBytes: overallBytes,
                  percent: Math.min(99.5, overallPct),
                  speedBytesPerSec: speedBps,
                  message: `A transferir ${item.title} (${idx + 1}/${OFFICIAL_CAR_PACK_MANIFEST.length})...`,
                  error: undefined,
                };
                this.emitState();
              }
            );

            if (dlStatus === 'paused') {
              const pausedState = this.buildIdleState(paths);
              this.state = {
                ...pausedState,
                status: 'paused',
                currentCarId: item.id,
                currentCarTitle: item.title,
                message: `Transferência pausada em ${item.title}. Podes retomar quando quiseres.`,
                error: undefined,
              };
              this.emitState();
              return { ok: true };
            }

            if (dlStatus === 'cancelled') {
              if (this.clearCacheOnCancel) {
                this.clearPartialCacheFiles();
              }
              const idleState = this.buildIdleState(paths);
              this.state = {
                ...idleState,
                status: idleState.installedCount === idleState.totalCount ? 'up-to-date' : 'idle',
                message: 'Sincronização cancelada.',
                error: undefined,
              };
              this.emitState();
              return { ok: true };
            }

            // Strict SHA-256 verification before installation
            this.state = {
              ...this.buildIdleState(paths),
              status: 'installing',
              currentCarId: item.id,
              currentCarTitle: item.title,
              currentCarPercent: 100,
              speedBytesPerSec: 0,
              message: `A verificar integridade SHA-256 de ${item.title}...`,
            };
            this.emitState();

            const actualHash = await computeFileSha256(partPath);
            if (actualHash !== item.sha256) {
              try {
                await fs.promises.unlink(partPath);
              } catch {
                // ignore
              }
              throw new Error(
                `Falha de verificação SHA-256 em ${item.title}. Tenta novamente.`
              );
            }
            sourceZipPath = partPath;
          }

          // Re-check running processes right before atomic install
          if (isBeamNGRunning() || isBeamMPServerRunning()) {
            this.pauseRequested = true;
            break;
          }

          this.state = {
            ...this.buildIdleState(paths),
            status: 'installing',
            currentCarId: item.id,
            currentCarTitle: item.title,
            currentCarPercent: 100,
            speedBytesPerSec: 0,
            message: `A instalar ${item.title} em Mods + Servidor BeamMP...`,
          };
          this.emitState();

          if (beamngModsDir) {
            const targetModPath = path.join(beamngModsDir, item.zipName);
            const alreadyModCanonical = Boolean(modMatch && modMatch.isCanonical);
            if (
              !alreadyModCanonical &&
              path.resolve(sourceZipPath).toLowerCase() !==
                path.resolve(targetModPath).toLowerCase()
            ) {
              await copyFileAtomicAsync(sourceZipPath, targetModPath);
            }
            cleanupLegacyAliasesInDir(beamngModsDir, item);
            newlyActivatedNames.push(item.zipName);
          }

          if (serverClientDir && enabledOnServer) {
            const targetSrvPath = path.join(serverClientDir, item.zipName);
            const alreadySrvCanonical = Boolean(srvMatch && srvMatch.isCanonical);
            if (
              !alreadySrvCanonical &&
              path.resolve(sourceZipPath).toLowerCase() !==
                path.resolve(targetSrvPath).toLowerCase()
            ) {
              await linkOrCopyAtomicAsync(sourceZipPath, targetSrvPath);
            }
            cleanupLegacyAliasesInDir(serverClientDir, item);
          }

          // Pre-seed BeamMP-Launcher/Resources/<base>-<sha256_8>.zip so joining ANY NoHesi server
          // hits 100% local cache (0 bytes downloaded over BeamMP TCP!).
          if (beammpCacheDir) {
            const hashedName = getBeamMPCacheFileName(item.zipName, item.sha256);
            const targetCachePath = path.join(beammpCacheDir, hashedName);
            const alreadyCacheCanonical = Boolean(mpCacheMatch && mpCacheMatch.isCanonical);
            if (
              !alreadyCacheCanonical &&
              path.resolve(sourceZipPath).toLowerCase() !==
                path.resolve(targetCachePath).toLowerCase()
            ) {
              await linkOrCopyAtomicAsync(sourceZipPath, targetCachePath);
            }
            cleanupLegacyBeamMPCacheInDir(beammpCacheDir, item);
            updateBeamMPModsJson(beammpCacheDir, [{ zipName: item.zipName, hashedName }]);
          }

          if (sourceZipPath === partPath) {
            try {
              await fs.promises.unlink(partPath);
            } catch {
              // Non-fatal cache cleanup
            }
          }

          if (paths.beamngUserDir && newlyActivatedNames.length > 0) {
            activateModsInBeamngDb(paths.beamngUserDir, newlyActivatedNames);
          }

          options.onCarInstalled?.();
          workingState = this.buildIdleState(paths);
          this.state = {
            ...workingState,
            status:
              workingState.installedCount === workingState.totalCount
                ? 'up-to-date'
                : 'downloading',
          };
          this.emitState();
        }

        if (paths.beamngUserDir && newlyActivatedNames.length > 0) {
          activateModsInBeamngDb(paths.beamngUserDir, newlyActivatedNames);
        }

        const finalState = this.buildIdleState(paths);
        if (this.pauseRequested && finalState.status !== 'up-to-date') {
          this.state = {
            ...finalState,
            status: 'paused',
            message: 'Sincronização pausada.',
          };
          this.emitState();
          return { ok: true };
        }

        this.state = finalState;
        this.emitState();
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const errState = this.buildIdleState(paths);
        this.state = {
          ...errState,
          status: 'error',
          error: message,
          message,
        };
        this.emitState();
        return { ok: false, error: message };
      } finally {
        if (this.cancelRequested && this.clearCacheOnCancel) {
          this.clearPartialCacheFiles();
        }
        this.runningPromise = null;
        this.activeRequest = null;
        this.activeResponse = null;
        this.activeWriteStream = null;
      }
    })();

    this.runningPromise = run;
    return run;
  }

  private clearPartialCacheFiles(): void {
    const cacheDir = getCacheDir();
    try {
      if (fs.existsSync(cacheDir)) {
        for (const f of fs.readdirSync(cacheDir)) {
          if (f.endsWith('.part')) {
            try {
              fs.unlinkSync(path.join(cacheDir, f));
            } catch {
              // ignore
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  public pause(): ActionResult {
    this.pauseRequested = true;
    if (this.activeResponse) {
      try {
        this.activeResponse.destroy();
      } catch {
        // ignore
      }
    }
    if (this.activeRequest) {
      try {
        this.activeRequest.destroy();
      } catch {
        // ignore
      }
    }
    if (!this.runningPromise && this.state.status !== 'up-to-date') {
      this.state = {
        ...this.state,
        status: 'paused',
        speedBytesPerSec: 0,
        message: 'Sincronização pausada.',
      };
      this.emitState();
    }
    return { ok: true };
  }

  public cancel(clearPartialCache = false): ActionResult {
    this.cancelRequested = true;
    this.pauseRequested = false;
    this.clearCacheOnCancel = Boolean(clearPartialCache);
    if (this.activeResponse) {
      try {
        this.activeResponse.destroy();
      } catch {
        // ignore
      }
    }
    if (this.activeRequest) {
      try {
        this.activeRequest.destroy();
      } catch {
        // ignore
      }
    }
    if (!this.runningPromise) {
      if (clearPartialCache) {
        this.clearPartialCacheFiles();
      }
      this.state = {
        ...this.state,
        status: this.state.installedCount === this.state.totalCount ? 'up-to-date' : 'idle',
        speedBytesPerSec: 0,
        error: undefined,
      };
      this.emitState();
    }
    return { ok: true };
  }

  public async applyServerSelection(
    paths: AppPaths,
    carIds: string[]
  ): Promise<ActionResult & { state?: OfficialCarPackState }> {
    if (this.runningPromise) {
      return {
        ok: false,
        error: 'Aguarda o fim da transferência antes de alterar os carros ativos no servidor.',
      };
    }
    if (isBeamMPServerRunning()) {
      return {
        ok: false,
        error: 'Para o Servidor BeamMP antes de alterar os carros ativos na sala.',
      };
    }

    const nextIds = new Set(
      Array.isArray(carIds) ? carIds.filter((id) => VALID_CAR_IDS.has(id)) : []
    );
    this.serverEnabledIds = nextIds;

    const { beamngModsDir, serverClientDir, beammpCacheDir } = resolveTargetDirs(paths);
    if (serverClientDir) {
      try {
        await fs.promises.mkdir(serverClientDir, { recursive: true });
        for (const item of OFFICIAL_CAR_PACK_MANIFEST) {
          const enabled = nextIds.has(item.id);
          const srvMatch = findMatchingZipInDir(serverClientDir, item);
          if (enabled) {
            if (!srvMatch || !srvMatch.isCanonical) {
              const source =
                findMatchingZipInDir(beamngModsDir, item) ||
                findBeamMPCacheMatch(beammpCacheDir, item);
              if (source) {
                const targetSrvPath = path.join(serverClientDir, item.zipName);
                await linkOrCopyAtomicAsync(source.path, targetSrvPath);
                cleanupLegacyAliasesInDir(serverClientDir, item);
              }
            }
          } else {
            for (const name of [item.zipName, ...item.legacyAliases, ...(item.obsoleteZips || [])]) {
              const p = path.join(serverClientDir, name);
              try {
                if (fs.existsSync(p)) {
                  fs.unlinkSync(p);
                }
              } catch {
                // ignore locked
              }
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.state = this.buildIdleState(paths);
        this.emitState();
        return { ok: false, error: msg, state: this.getState() };
      }
    }

    this.state = this.buildIdleState(paths);
    this.emitState();
    return { ok: true, state: this.getState() };
  }

  public async applyServerPreset(
    paths: AppPaths,
    presetId: Exclude<OfficialCarServerPresetId, 'custom'>
  ): Promise<ActionResult & { state?: OfficialCarPackState }> {
    const ids = OFFICIAL_CAR_SERVER_PRESETS[presetId];
    if (!ids) {
      return { ok: false, error: `Preset de carros inválido: ${String(presetId)}` };
    }
    return this.applyServerSelection(paths, [...ids]);
  }

  /**
   * Converts duplicate physical copies between `BeamNG/mods/` and `BeamMP-Server/Resources/Client/`
   * on the same NTFS volume into zero-space HardLinks (frees ~4.6 GB on C: without losing any file!).
   */
  public async deduplicateSameDriveHardlinks(paths: AppPaths): Promise<{ linkedCount: number; savedBytes: number }> {
    if (isBeamNGRunning() || isBeamMPServerRunning()) {
      return { linkedCount: 0, savedBytes: 0 };
    }
    const { beamngModsDir, serverClientDir } = resolveTargetDirs(paths);
    if (!beamngModsDir || !serverClientDir) return { linkedCount: 0, savedBytes: 0 };
    if (!fs.existsSync(beamngModsDir) || !fs.existsSync(serverClientDir)) {
      return { linkedCount: 0, savedBytes: 0 };
    }
    const rootA = path.parse(path.resolve(beamngModsDir)).root.toLowerCase();
    const rootB = path.parse(path.resolve(serverClientDir)).root.toLowerCase();
    if (!rootA || rootA !== rootB) return { linkedCount: 0, savedBytes: 0 };

    let linkedCount = 0;
    let savedBytes = 0;
    for (const item of OFFICIAL_CAR_PACK_MANIFEST) {
      const modPath = path.join(beamngModsDir, item.zipName);
      const srvPath = path.join(serverClientDir, item.zipName);
      if (!fs.existsSync(modPath) || !fs.existsSync(srvPath)) continue;
      try {
        const stA = fs.statSync(modPath);
        const stB = fs.statSync(srvPath);
        if (stA.size !== item.sizeBytes || stB.size !== item.sizeBytes) continue;
        if (stA.ino && stB.ino && stA.ino === stB.ino && stA.dev === stB.dev) continue;
        await linkOrCopyAtomicAsync(modPath, srvPath);
        linkedCount++;
        savedBytes += item.sizeBytes;
      } catch {
        // non-fatal
      }
    }
    return { linkedCount, savedBytes };
  }

  public removeAll(paths: AppPaths): ActionResult {
    if (this.runningPromise) {
      return {
        ok: false,
        error: 'Pausa ou cancela a transferência antes de remover o Pack Oficial.',
      };
    }
    if (isBeamNGRunning() || isBeamMPServerRunning()) {
      return {
        ok: false,
        error: 'Fecha o BeamNG.drive e o Servidor BeamMP antes de remover os carros oficiais.',
      };
    }

    const { beamngModsDir, serverClientDir, beammpCacheDir } = resolveTargetDirs(paths);
    const dirs = [beamngModsDir, serverClientDir].filter((d): d is string => Boolean(d));
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue;
      for (const item of OFFICIAL_CAR_PACK_MANIFEST) {
        const names = [item.zipName, ...item.legacyAliases];
        for (const name of names) {
          const target = path.join(dir, name);
          try {
            if (fs.existsSync(target)) {
              fs.unlinkSync(target);
            }
          } catch {
            // ignore locked
          }
        }
      }
    }
    if (beammpCacheDir && fs.existsSync(beammpCacheDir)) {
      for (const item of OFFICIAL_CAR_PACK_MANIFEST) {
        const hashedNames = [
          getBeamMPCacheFileName(item.zipName, item.sha256),
          ...item.legacyAliases.map((a) => getBeamMPCacheFileName(a, item.sha256)),
        ];
        for (const name of hashedNames) {
          const target = path.join(beammpCacheDir, name);
          try {
            if (fs.existsSync(target)) {
              fs.unlinkSync(target);
            }
          } catch {
            // ignore locked
          }
        }
      }
    }

    this.cancel(true);
    this.state = this.buildIdleState(paths);
    this.emitState();
    return { ok: true };
  }
}
