import AdmZip from 'adm-zip';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Transform } from 'stream';
import { pipeline } from 'stream/promises';
import zlib from 'zlib';
import type {
  AppPaths,
  CarPackInstallState,
  CarPackVehicleInfo,
  FeaturedCarPackId,
  ImportCarPackResult,
  InstalledCarPackInfo,
  RemoveCarPackResult,
} from '../../src/types/ipc';
import {
  activateModsInBeamngDb,
  getSystemRoot,
  guardWindowsReservedName,
  isBeamMPServerRunning,
  isBeamNGRunning,
  resolveSystem32Tool,
} from './detector';
import { parseRelaxedInfoJson } from './mapManager';

export const FEATURED_CAR_PACK_URLS: Record<FeaturedCarPackId, string> = {
  japan_jdm: 'https://www.modland.net/beamng.drive-mods/cars/japan-car-pack-3.html',
  audi_pack: 'https://www.modland.net/beamng.drive-mods/cars/audi-car-pack-10-cars-2.html',
  bmw_pack: 'https://www.modland.net/beamng.drive-mods/cars/bmw-car-pack-11.html',
};

export const FEATURED_CAR_PACK_TITLES: Record<FeaturedCarPackId, string> = {
  japan_jdm: 'Japan Car Pack',
  audi_pack: 'Audi Car Pack',
  bmw_pack: 'BMW Car Pack',
};

export const JAPAN_CAR_PACK_URL = FEATURED_CAR_PACK_URLS.japan_jdm;

export type { CarPackInstallState };

const VEHICLE_DIR_REGEX = /^vehicles\/([A-Za-z0-9_-]+)\//i;
const VEHICLE_INFO_REGEX = /^vehicles\/([A-Za-z0-9_-]+)\/info\.json$/i;
const LEVEL_INFO_REGEX = /^levels\/([A-Za-z0-9_-]+)\/info\.json$/i;
const NOHESI_MOD_REGEX = /^lua\/ge\/extensions\/nohesi\//i;
const BEAMMP_ZIP_REGEX = /^beammp.*\.zip$/i;
const JAPAN_CAR_PACK_REGEX =
  /japan[\s_-]*car[\s_-]*pack|japan[\s_-]*pack|japancarpack|jdm[\s_-]*pack/i;
const AUDI_CAR_PACK_REGEX =
  /audi[\s_-]*car[\s_-]*pack|audi[\s_-]*pack|audicarpack/i;
const BMW_CAR_PACK_REGEX =
  /bmw[\s_-]*car[\s_-]*pack|bmw[\s_-]*pack|bmwcarpack/i;

const JDM_BRAND_TOKENS = new Set([
  'nissan',
  'toyota',
  'honda',
  'mazda',
  'subaru',
  'mitsubishi',
  'lexus',
  'acura',
  'infiniti',
  'datsun',
  'suzuki',
  'daihatsu',
  'nismo',
  'trd',
  'isuzu',
  'mitsuoka',
]);

const JDM_MODEL_TOKENS = new Set([
  'skyline',
  'silvia',
  'supra',
  'chaser',
  'rx7',
  'rx8',
  'civic',
  'nsx',
  's2000',
  'impreza',
  'wrx',
  'lancer',
  'evo',
  'gtr',
  'ae86',
  's13',
  's14',
  's15',
  'r32',
  'r33',
  'r34',
  'r35',
  'jzx90',
  'jzx100',
  'fd3s',
  'fc3s',
  'ek9',
  'eg6',
  'dc2',
  'dc5',
  '350z',
  '370z',
  '180sx',
  '240sx',
  '300zx',
  'miata',
  'mx5',
  'gt86',
  'gr86',
  'brz',
  'lfa',
  'celica',
  'mr2',
  'crx',
  'integra',
  'prelude',
  'soarer',
  'aristo',
  'fairlady',
  'cefiro',
  'laurel',
  'stagea',
  'hakosuka',
  'kenmeri',
]);

const JDM_COMPOUND_REGEX = /\b(rx[-_\s]?7|rx[-_\s]?8|gt[-_\s]?r|mx[-_\s]?5)\b/i;

const AUDI_BRAND_TOKENS = new Set(['audi', 'quattro', 'audisport']);

const AUDI_UNAMBIGUOUS_TOKENS = new Set([
  'rs2',
  'rs3',
  'rs4',
  'rs5',
  'rs6',
  'rs7',
  'rsq3',
  'rsq8',
  'ttrs',
  'tts',
  'sq5',
  'sq7',
  'sq8',
  'r8',
  'etron',
  'allroad',
  'avant',
  'urquattro',
  'sportquattro',
  'audir8',
  'auditt',
  'rs6c7',
  'rs6c8',
  'rs7c7',
  'rs7c8',
  'rs4b9',
  'rs4b8',
  'rs38v',
  'rs38y',
]);

// Only matched when brand is empty or explicitly Audi (avoids false positives on non-Audi mods)
const AUDI_SERIES_TOKENS = new Set([
  'a3',
  'a4',
  'a5',
  'a6',
  'a7',
  'a8',
  's3',
  's4',
  's5',
  's6',
  's7',
  's8',
  'q3',
  'q5',
  'q7',
  'q8',
]);

const AUDI_COMPOUND_REGEX = /\b(audi[\s_-]*sport|e[-_\s]?tron|audi[\s_-]*tt|rs[2-7][\s_-]*c[6-8])\b/i;

const BMW_BRAND_TOKENS = new Set(['bmw', 'alpina', 'bimmer', 'mpower']);

const BMW_UNAMBIGUOUS_TOKENS = new Set([
  'e24',
  'e28',
  'e30',
  'e31',
  'e34',
  'e36',
  'e38',
  'e39',
  'e46',
  'e60',
  'e61',
  'e63',
  'e64',
  'e70',
  'e82',
  'e90',
  'e91',
  'e92',
  'e93',
  'f10',
  'f11',
  'f20',
  'f22',
  'f30',
  'f32',
  'f80',
  'f82',
  'f87',
  'f90',
  'f92',
  'f95',
  'g20',
  'g30',
  'g80',
  'g82',
  'g87',
  'g90',
  'm1',
  'm2',
  'm3',
  'm4',
  'm5',
  'm6',
  'm8',
  'x5m',
  'x6m',
  'z3',
  'z4',
  'z8',
  'i8',
  '325i',
  '328i',
  '330i',
  '335i',
  '340i',
  'm340i',
  'm440i',
  'm550i',
  'm850i',
  '525i',
  '530i',
  '535i',
  '540i',
  '750i',
  '850i',
  'e30m3',
  'e36m3',
  'e46m3',
  'e60m5',
  'e92m3',
  'f80m3',
  'f82m4',
  'f87m2',
  'f90m5',
  'm5f90',
  'm3g80',
  'm4g82',
  'm2g87',
  'bmwm3',
  'bmwm4',
  'bmwm5',
]);

const BMW_COMPOUND_REGEX = /\b(m[\s_-]*power)\b/i;

const IGNORED_VEHICLE_KEYS = new Set([
  'common',
  'simple_traffic',
  'unicycle',
  'props',
]);

const MAX_CENTRAL_DIR_BYTES = 64 * 1024 * 1024; // 64 MB cap for Central Directory
const MAX_VEHICLE_INFO_JSON_BYTES = 512 * 1024; // 512 KB anti-Zip-Bomb cap per info.json
const MAX_VEHICLE_INFO_FILES = 40;
const MAX_NESTED_ZIPS = 60;
const MAX_NESTED_ENTRY_BYTES = 1536 * 1024 * 1024; // 1.5 GB per nested zip
const MAX_BUNDLE_TOTAL_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB total uncompressed bundle cap
const MAX_EXTRACTED_FILES = 15_000;
const EXTRACTOR_TIMEOUT_MS = 120_000;
const STREAM_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB streaming chunk size

const MISSING_EXTRACTOR_ERROR =
  'Este ficheiro é .rar/.7z — instala WinRAR ou 7-Zip para extrair automaticamente, ou extrai o .zip interior e importa-o aqui.';

export interface ArchiveExtractorInfo {
  kind: 'unrar' | 'winrar' | '7z' | 'tar';
  exePath: string;
}

const EOCD_SIG = 0x06054b50;
const ZIP64_LOCATOR_SIG = 0x07064b50;
const ZIP64_EOCD_SIG = 0x06064b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;

const MAX_CACHE_ENTRIES = 500;
const scanCache = new Map<string, InstalledCarPackInfo | null>();

interface CentralDirEntry {
  rawName: string;
  normalizedName: string;
  isDirectory: boolean;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

interface CentralDirReadResult {
  ok: boolean;
  entries: CentralDirEntry[];
  hasTraversal: boolean;
  error?: string;
}

export interface InspectCarPackResult {
  ok: boolean;
  isBundle: boolean;
  vehicles: CarPackVehicleInfo[];
  nestedZipCount: number;
  error?: string;
}

function hasPathTraversal(rawName: string): boolean {
  if (rawName.includes('\0')) return true;
  if (/^[A-Za-z]:/.test(rawName)) return true;
  // Block NTFS Alternate Data Streams (e.g. `file.txt:stream`) and drive specifiers
  if (rawName.includes(':')) return true;
  const slashNormalized = rawName.replace(/\\/g, '/');
  if (slashNormalized.startsWith('/')) return true;
  const segments = slashNormalized.split('/');
  return segments.some((seg) => seg === '..');
}

function normalizeZipEntryName(entryName: string): string {
  return String(entryName ?? '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function formatReadableName(raw: string): string {
  const cleaned = String(raw ?? '')
    .replace(/\.zip$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.replace(/\b([a-z0-9]+)/gi, (word) => {
    if (word.length <= 3 && /^(r\d{2}|s\d{2}|gt\d?|jdm|rx\d|z\d{2}|e\d{2}|mk\d)$/i.test(word)) {
      return word.toUpperCase();
    }
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
}

function isProtectedZipName(zipName: string): boolean {
  const lower = path.basename(String(zipName ?? '')).toLowerCase();
  return lower === 'nohesi.zip' || BEAMMP_ZIP_REGEX.test(lower);
}

function sanitizeCarPackZipName(rawName: string): string {
  let decoded = String(rawName ?? '');
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    decoded = String(rawName ?? '');
  }
  let base = path
    .basename(decoded)
    .replace(/^\d{10,14}-/, '')
    .replace(/\.(rar|7z)$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim();

  if (!base || base === '.' || base === '..') {
    base = 'car_pack.zip';
  }
  if (!base.toLowerCase().endsWith('.zip')) {
    base = `${base}.zip`;
  }
  return guardWindowsReservedName(base, 'car_pack.zip', 120);
}

function getArchiveExtractorCandidates(ext?: '.rar' | '.7z'): ArchiveExtractorInfo[] {
  const tarExe = resolveSystem32Tool('tar.exe');
  const pfRoots = Array.from(
    new Set(
      [
        process.env.ProgramFiles,
        process.env['ProgramFiles(x86)'],
        'C:\\Program Files',
        'C:\\Program Files (x86)',
      ]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => path.normalize(v.trim()))
    )
  );

  const unrarList: ArchiveExtractorInfo[] = pfRoots.map((root) => ({
    kind: 'unrar',
    exePath: path.join(root, 'WinRAR', 'UnRAR.exe'),
  }));
  const winrarList: ArchiveExtractorInfo[] = pfRoots.map((root) => ({
    kind: 'winrar',
    exePath: path.join(root, 'WinRAR', 'WinRAR.exe'),
  }));
  const sevenZipList: ArchiveExtractorInfo[] = pfRoots.map((root) => ({
    kind: '7z',
    exePath: path.join(root, '7-Zip', '7z.exe'),
  }));
  const bsdtar: ArchiveExtractorInfo = {
    kind: 'tar',
    exePath: tarExe,
  };

  const ordered =
    ext === '.7z'
      ? [...sevenZipList, ...winrarList, bsdtar]
      : [...unrarList, ...sevenZipList, ...winrarList, bsdtar];

  const seen = new Set<string>();
  return ordered.filter((item) => {
    const key = item.exePath.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function findArchiveExtractors(ext?: '.rar' | '.7z'): ArchiveExtractorInfo[] {
  if (process.platform !== 'win32') return [];
  const found: ArchiveExtractorInfo[] = [];
  for (const candidate of getArchiveExtractorCandidates(ext)) {
    try {
      if (fs.existsSync(candidate.exePath) && fs.statSync(candidate.exePath).isFile()) {
        found.push(candidate);
      }
    } catch {
      // Ignore inaccessible paths
    }
  }
  return found;
}

/**
 * Safely discovers an installed Windows archive extractor (WinRAR / UnRAR / 7-Zip / bsdtar)
 * using only absolute paths and zero shell invocation.
 */
export function findArchiveExtractor(ext?: '.rar' | '.7z'): ArchiveExtractorInfo | null {
  const list = findArchiveExtractors(ext);
  return list.length > 0 ? list[0] : null;
}

interface ArchivePreValidationResult {
  ok: boolean;
  unsupported?: boolean;
  securityViolation?: boolean;
  fatalNoRetry?: boolean;
  error?: string;
}

function isFatalNoRetrySpawn(
  err: Error | undefined,
  signal: NodeJS.Signals | null | undefined,
  stderr: string
): boolean {
  const code = (err as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'ETIMEDOUT' || code === 'ENOSPC') return true;
  if (signal === 'SIGTERM' || signal === 'SIGKILL') return true;
  if (/timed out|timeout|enospc|no space|disk full|espa[çc]o insuficiente/i.test(stderr)) {
    return true;
  }
  return false;
}

function validatePreExtractArchivePath(rawPath: string): string | null {
  const cleaned = String(rawPath ?? '').replace(/[\r\n]+$/, '');
  if (!cleaned) return null;
  if (hasPathTraversal(cleaned)) {
    return 'Arquivo rejeitado por segurança (pré-extração): contém caminho perigoso ("..", absoluto, drive ou NTFS ADS ":").';
  }
  return null;
}

function parse7zSltListing(stdout: string): ArchivePreValidationResult {
  const sepIdx = stdout.indexOf('----------');
  if (sepIdx === -1) {
    return {
      ok: false,
      unsupported: true,
      error: 'Formato de listagem 7-Zip não reconhecido.',
    };
  }

  const body = stdout.slice(sepIdx + '----------'.length);
  const blocks = body.split(/\r?\n\r?\n+/);
  let fileCount = 0;
  let totalBytes = 0;

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let entryPath = '';
    let size = 0;
    let isFolder = false;
    let attrs = '';
    let characteristics = '';
    let symLink = '';
    let hardLink = '';

    for (const line of lines) {
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim().toLowerCase();
      const val = line.slice(eqIdx + 1).trim();

      if (key === 'path') entryPath = val;
      else if (key === 'size') {
        const parsed = Number.parseInt(val, 10);
        if (Number.isFinite(parsed) && parsed > 0) size = parsed;
      } else if (key === 'folder') isFolder = val === '+';
      else if (key === 'attributes') attrs = val;
      else if (key === 'characteristics') characteristics = val;
      else if (key === 'symbolic link') symLink = val;
      else if (key === 'hard link') hardLink = val;
    }

    if (!entryPath) continue;

    if (
      symLink ||
      hardLink ||
      /reparse|symlink|link/i.test(characteristics) ||
      /\bL\b|^[A-Z._-]*L[A-Z._-]*(?:\s|$)/.test(attrs) ||
      /(?:^|\s)l[rwxst-]{9}/i.test(attrs)
    ) {
      return {
        ok: false,
        securityViolation: true,
        error:
          'Arquivo rejeitado por segurança (pré-extração): contém ligações simbólicas/junctions ou reparse points.',
      };
    }

    const pathErr = validatePreExtractArchivePath(entryPath);
    if (pathErr) {
      return { ok: false, securityViolation: true, error: pathErr };
    }

    if (!isFolder) {
      fileCount += 1;
      if (fileCount > MAX_EXTRACTED_FILES) {
        return {
          ok: false,
          securityViolation: true,
          error: `Arquivo rejeitado por segurança (pré-extração): excede o limite máximo de ${MAX_EXTRACTED_FILES} ficheiros.`,
        };
      }
      totalBytes += size;
      if (totalBytes > MAX_BUNDLE_TOTAL_BYTES) {
        return {
          ok: false,
          securityViolation: true,
          error:
            'Arquivo rejeitado por segurança (pré-extração): tamanho descomprimido excede o limite de 4 GB (proteção anti-bomb).',
        };
      }
    }
  }

  if (fileCount === 0) {
    return {
      ok: false,
      error: 'O arquivo não contém ficheiros extraíveis válidos.',
    };
  }

  return { ok: true };
}

function parseUnrarTechnicalListing(stdout: string): ArchivePreValidationResult {
  const blocks = stdout.split(/\r?\n\r?\n+/);
  let fileCount = 0;
  let totalBytes = 0;
  let sawAnyEntry = false;

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let entryName = '';
    let entryType = '';
    let entrySize = 0;
    let entryTarget = '';
    let entryAttrs = '';
    let entryService = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim().toLowerCase();
      const val = line.slice(colonIdx + 1).trim();

      if (key === 'name') entryName = val;
      else if (key === 'type') entryType = val;
      else if (key === 'size') {
        const parsed = Number.parseInt(val, 10);
        if (Number.isFinite(parsed) && parsed > 0) entrySize = parsed;
      } else if (key === 'target' || key === 'symlink target') entryTarget = val;
      else if (key === 'attributes') entryAttrs = val;
      else if (key === 'service') entryService = val;
    }

    if (!entryName && !entryType && !entryService) continue;
    sawAnyEntry = true;

    const lowerType = entryType.toLowerCase();
    const lowerService = entryService.toLowerCase();

    // Block RAR5 NTFS Alternate Data Streams (Service: STM / Type: Service + STM) and any links/reparse
    if (
      lowerService === 'stm' ||
      (lowerType === 'service' && (entryName.toUpperCase() === 'STM' || entryName.includes(':'))) ||
      /symlink|hardlink|junction|link|reparse/i.test(lowerType) ||
      Boolean(entryTarget)
    ) {
      return {
        ok: false,
        securityViolation: true,
        error:
          'Arquivo rejeitado por segurança (pré-extração): contém symlinks, junctions ou NTFS Alternate Data Streams (ADS).',
      };
    }

    // Benign archive metadata headers (e.g. CMT archive comment, QO quick open)
    if (lowerType === 'service') {
      continue;
    }

    if (
      /\bL\b|^[A-Z._-]*L[A-Z._-]*(?:\s|$)/.test(entryAttrs) ||
      /^l[rwxst-]{9}/i.test(entryAttrs)
    ) {
      return {
        ok: false,
        securityViolation: true,
        error:
          'Arquivo rejeitado por segurança (pré-extração): contém atributos de symlink/reparse point.',
      };
    }

    if (entryName) {
      const pathErr = validatePreExtractArchivePath(entryName);
      if (pathErr) {
        return { ok: false, securityViolation: true, error: pathErr };
      }
    }

    if (lowerType !== 'directory') {
      fileCount += 1;
      if (fileCount > MAX_EXTRACTED_FILES) {
        return {
          ok: false,
          securityViolation: true,
          error: `Arquivo rejeitado por segurança (pré-extração): excede o limite máximo de ${MAX_EXTRACTED_FILES} ficheiros.`,
        };
      }
      totalBytes += entrySize;
      if (totalBytes > MAX_BUNDLE_TOTAL_BYTES) {
        return {
          ok: false,
          securityViolation: true,
          error:
            'Arquivo rejeitado por segurança (pré-extração): tamanho descomprimido excede o limite de 4 GB (proteção anti-bomb).',
        };
      }
    }
  }

  if (!sawAnyEntry) {
    return {
      ok: false,
      unsupported: true,
      error: 'Não foi possível ler a listagem técnica do arquivo RAR.',
    };
  }
  if (fileCount === 0) {
    return {
      ok: false,
      error: 'O arquivo não contém ficheiros extraíveis válidos.',
    };
  }

  return { ok: true };
}

function parseTarVerboseListing(stdout: string): ArchivePreValidationResult {
  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { ok: false, unsupported: true, error: 'Listagem tar vazia.' };
  }

  let fileCount = 0;
  let totalBytes = 0;

  for (const line of lines) {
    const modeChar = line[0];
    if (
      modeChar === 'l' ||
      modeChar === 'h' ||
      modeChar === 'b' ||
      modeChar === 'c' ||
      modeChar === 'p' ||
      line.includes(' -> ') ||
      line.includes(' link to ')
    ) {
      return {
        ok: false,
        securityViolation: true,
        error:
          'Arquivo rejeitado por segurança (pré-extração): contém ligações simbólicas, hard links ou dispositivos especiais.',
      };
    }

    // bsdtar -tvf format:
    // drwxr-xr-x  0 user group       0 Jan  1 00:00 path/to/dir/
    // -rw-r--r--  0 user group  123456 Jan  1 00:00 path/to/file.zip
    const match = line.match(
      /^([d\-rwxstST]{10})\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\d+\s+\S+\s+(.+)$/
    );
    if (!match) {
      return {
        ok: false,
        unsupported: true,
        error: 'Formato de listagem bsdtar não reconhecido.',
      };
    }

    const mode = match[1];
    const size = Number.parseInt(match[2], 10) || 0;
    const entryPath = match[3];
    const pathErr = validatePreExtractArchivePath(entryPath);
    if (pathErr) {
      return { ok: false, securityViolation: true, error: pathErr };
    }

    if (!mode.startsWith('d')) {
      fileCount += 1;
      if (fileCount > MAX_EXTRACTED_FILES) {
        return {
          ok: false,
          securityViolation: true,
          error: `Arquivo rejeitado por segurança (pré-extração): excede o limite máximo de ${MAX_EXTRACTED_FILES} ficheiros.`,
        };
      }
      totalBytes += size;
      if (totalBytes > MAX_BUNDLE_TOTAL_BYTES) {
        return {
          ok: false,
          securityViolation: true,
          error:
            'Arquivo rejeitado por segurança (pré-extração): tamanho descomprimido excede o limite de 4 GB (proteção anti-bomb).',
        };
      }
    }
  }

  if (fileCount === 0) {
    return {
      ok: false,
      error: 'O arquivo não contém ficheiros extraíveis válidos.',
    };
  }

  return { ok: true };
}

interface AsyncSpawnResult {
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  error?: Error;
  timedOut: boolean;
}

function spawnBufferedAsync(
  command: string,
  args: string[],
  options: {
    cwd: string;
    timeoutMs: number;
    maxStdoutBytes: number;
    maxStderrBytes: number;
  }
): Promise<AsyncSpawnResult> {
  return new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let stdoutLen = 0;
    let stderrLen = 0;
    let maxBufferErr: Error | undefined;
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    const finish = (res: AsyncSpawnResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };

    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
      });
    } catch (err) {
      resolve({
        status: null,
        signal: null,
        stdout: '',
        stderr: '',
        error: err instanceof Error ? err : new Error(String(err)),
        timedOut: false,
      });
      return;
    }

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, 1500).unref();
    }, options.timeoutMs);
    timer.unref();

    child.stdout?.on('data', (chunk: Buffer) => {
      if (maxBufferErr) return;
      stdoutLen += chunk.length;
      if (stdoutLen > options.maxStdoutBytes) {
        maxBufferErr = new Error('Saída do extrator excedeu o limite seguro de memória.');
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore
        }
        return;
      }
      stdoutChunks.push(chunk);
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderrLen >= options.maxStderrBytes) return;
      const remaining = options.maxStderrBytes - stderrLen;
      const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      stderrLen += slice.length;
      stderrChunks.push(slice);
    });

    child.once('error', (err) => {
      finish({
        status: null,
        signal: null,
        stdout: Buffer.concat(stdoutChunks).toString('utf-8'),
        stderr: Buffer.concat(stderrChunks).toString('utf-8'),
        error: err,
        timedOut,
      });
    });

    child.once('close', (code, signal) => {
      const timeoutErr = timedOut
        ? Object.assign(new Error('Tempo limite excedido ao processar o arquivo.'), {
            code: 'ETIMEDOUT',
          })
        : undefined;
      finish({
        status: code,
        signal,
        stdout: Buffer.concat(stdoutChunks).toString('utf-8'),
        stderr: Buffer.concat(stderrChunks).toString('utf-8'),
        error: maxBufferErr ?? timeoutErr,
        timedOut,
      });
    });
  });
}

/**
 * Inspects an untrusted `.rar`/`.7z` archive asynchronously BEFORE extracting a single byte to disk:
 * validates file count (`<= 15,000`), total uncompressed bytes (`<= 4 GB`), zero `..`/absolute/
 * drive-letter/ADS (`:`) paths, and zero symlink/hardlink/reparse entries.
 */
async function preValidateExternalArchive(
  extractor: ArchiveExtractorInfo,
  archivePath: string
): Promise<ArchivePreValidationResult> {
  if (extractor.kind === 'winrar') {
    // WinRAR.exe is a GUI binary and does not reliably emit technical listing to stdout
    return { ok: false, unsupported: true };
  }

  let listArgs: string[];
  switch (extractor.kind) {
    case '7z':
      listArgs = ['l', '-slt', '-p', archivePath];
      break;
    case 'unrar':
      listArgs = ['vta', '-p-', '-c-', archivePath];
      break;
    case 'tar':
      listArgs = ['-tvf', archivePath];
      break;
  }

  try {
    const res = await spawnBufferedAsync(extractor.exePath, listArgs, {
      cwd: getSystemRoot(),
      timeoutMs: 60_000,
      maxStdoutBytes: 32 * 1024 * 1024,
      maxStderrBytes: 2 * 1024 * 1024,
    });
    const stderr = res.stderr.trim();
    const stdout = res.stdout;

    if (res.error || res.timedOut || isFatalNoRetrySpawn(res.error, res.signal, stderr)) {
      return {
        ok: false,
        fatalNoRetry: res.timedOut || isFatalNoRetrySpawn(res.error, res.signal, stderr),
        error: res.error?.message || stderr || 'Timeout ao validar arquivo antes da extração.',
      };
    }

    if (res.status !== 0) {
      return {
        ok: false,
        unsupported: true,
        error: stderr || `Listagem de pré-validação terminou com código ${res.status}.`,
      };
    }

    if (extractor.kind === '7z') {
      return parse7zSltListing(stdout);
    }
    if (extractor.kind === 'unrar') {
      return parseUnrarTechnicalListing(stdout);
    }
    return parseTarVerboseListing(stdout);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runArchiveExtractor(
  extractor: ArchiveExtractorInfo,
  archivePath: string,
  destDir: string
): Promise<{ ok: boolean; error?: string; fatalNoRetry?: boolean }> {
  const destWithSep = destDir.endsWith(path.sep) ? destDir : `${destDir}${path.sep}`;
  let args: string[];

  switch (extractor.kind) {
    case 'unrar':
      args = ['x', '-o+', '-y', '-p-', '-ol-', '-idq', archivePath, destWithSep];
      break;
    case 'winrar':
      args = ['x', '-o+', '-y', '-p-', '-ol-', '-ibck', archivePath, destWithSep];
      break;
    case '7z':
      args = ['x', '-y', '-bd', '-p', '-snl-', '-snh-', `-o${destDir}`, archivePath];
      break;
    case 'tar':
      args = ['-xf', archivePath, '-C', destDir];
      break;
  }

  try {
    const res = await spawnBufferedAsync(extractor.exePath, args, {
      cwd: getSystemRoot(),
      timeoutMs: EXTRACTOR_TIMEOUT_MS,
      maxStdoutBytes: 4 * 1024 * 1024,
      maxStderrBytes: 2 * 1024 * 1024,
    });
    const stderr = res.stderr.trim();
    const fatalNoRetry = res.timedOut || isFatalNoRetrySpawn(res.error, res.signal, stderr);

    if (res.error) {
      return { ok: false, error: res.error.message, fatalNoRetry };
    }
    if (res.status !== 0) {
      return {
        ok: false,
        error: stderr || `Extrator terminou com código ${res.status}.`,
        fatalNoRetry,
      };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: msg,
      fatalNoRetry: isFatalNoRetrySpawn(err instanceof Error ? err : undefined, null, msg),
    };
  }
}

interface ExtractedTreeScan {
  ok: boolean;
  error?: string;
  nestedZipPaths: string[];
  vehicleRoots: string[];
  hasNoHesiMod: boolean;
  hasLevelInfo: boolean;
}

function scanAndValidateExtractedDir(extractRoot: string): ExtractedTreeScan {
  const resolvedRoot = fs.realpathSync(extractRoot);
  const nestedZipPaths: string[] = [];
  const vehicleRoots = new Set<string>();
  let hasNoHesiMod = false;
  let hasLevelInfo = false;
  let fileCount = 0;
  let totalBytes = 0;

  const isInsideRoot = (candidate: string): boolean => {
    const rel = path.relative(resolvedRoot.toLowerCase(), candidate.toLowerCase());
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  };

  const stack: string[] = [resolvedRoot];

  while (stack.length > 0) {
    const currentDir = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (err) {
      return {
        ok: false,
        error: `Falha ao inspecionar ficheiros extraídos: ${
          err instanceof Error ? err.message : String(err)
        }`,
        nestedZipPaths: [],
        vehicleRoots: [],
        hasNoHesiMod: false,
        hasLevelInfo: false,
      };
    }

    for (const entry of entries) {
      if (hasPathTraversal(entry.name)) {
        return {
          ok: false,
          error:
            'Arquivo rejeitado por segurança: contém caminhos inválidos (path traversal "..").',
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }

      if (entry.isSymbolicLink()) {
        return {
          ok: false,
          error: 'Arquivo rejeitado por segurança: contém ligações simbólicas (symlinks).',
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }

      const fullPath = path.resolve(currentDir, entry.name);
      if (!isInsideRoot(fullPath)) {
        return {
          ok: false,
          error:
            'Arquivo rejeitado por segurança: ficheiro extraído fora da pasta temporária (path traversal).',
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }

      // Check lstatSync + realpathSync on EVERY directory AND file to catch Windows NTFS junctions & symlinks
      let st: fs.Stats;
      try {
        st = fs.lstatSync(fullPath);
      } catch (err) {
        return {
          ok: false,
          error: `Falha ao validar entrada extraída: ${
            err instanceof Error ? err.message : String(err)
          }`,
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }
      if (st.isSymbolicLink()) {
        return {
          ok: false,
          error: 'Arquivo rejeitado por segurança: contém ligações simbólicas/junctions (symlinks).',
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }
      let resolvedRealPath: string;
      try {
        resolvedRealPath = fs.realpathSync(fullPath);
      } catch {
        return {
          ok: false,
          error: 'Arquivo rejeitado por segurança: caminho real inválido ou quebrado.',
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }
      if (!isInsideRoot(resolvedRealPath)) {
        return {
          ok: false,
          error:
            'Arquivo rejeitado por segurança: ligação simbólica/junction aponta para fora da pasta temporária.',
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }

      const relFromRoot = normalizeZipEntryName(path.relative(resolvedRoot, resolvedRealPath));
      if (relFromRoot.startsWith('__MACOSX/') || relFromRoot.includes('/__MACOSX/')) {
        continue;
      }

      if (st.isDirectory()) {
        if (entry.name.toLowerCase() === 'vehicles') {
          try {
            const subEntries = fs.readdirSync(fullPath, { withFileTypes: true });
            const hasValidVehicleSubdir = subEntries.some(
              (sub) =>
                sub.isDirectory() &&
                !sub.isSymbolicLink() &&
                /^[A-Za-z0-9_-]+$/.test(sub.name) &&
                !IGNORED_VEHICLE_KEYS.has(sub.name.toLowerCase())
            );
            if (hasValidVehicleSubdir) {
              vehicleRoots.add(currentDir);
            }
          } catch {
            // Ignore unreadable subdirectory
          }
        }
        stack.push(resolvedRealPath);
        continue;
      }

      if (!st.isFile()) continue;

      fileCount += 1;
      if (fileCount > MAX_EXTRACTED_FILES) {
        return {
          ok: false,
          error: `Arquivo rejeitado por segurança: excede o limite máximo de ${MAX_EXTRACTED_FILES} ficheiros extraídos.`,
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }

      totalBytes += st.size;
      if (totalBytes > MAX_BUNDLE_TOTAL_BYTES) {
        return {
          ok: false,
          error: 'Arquivo rejeitado por segurança: excede o limite total de 4 GB após extração.',
          nestedZipPaths: [],
          vehicleRoots: [],
          hasNoHesiMod: false,
          hasLevelInfo: false,
        };
      }

      if (/(^|\/)lua\/ge\/extensions\/nohesi\//i.test(relFromRoot)) {
        hasNoHesiMod = true;
      }
      if (/(^|\/)levels\/[A-Za-z0-9_-]+\/info\.json$/i.test(relFromRoot)) {
        hasLevelInfo = true;
      }

      const lowerFile = entry.name.toLowerCase();
      if (lowerFile.endsWith('.zip') && !entry.name.startsWith('._')) {
        nestedZipPaths.push(fullPath);
      }
    }
  }

  return {
    ok: true,
    nestedZipPaths,
    vehicleRoots: Array.from(vehicleRoots),
    hasNoHesiMod,
    hasLevelInfo,
  };
}

async function importExternalArchiveCarPack(
  sourceResolved: string,
  ext: '.rar' | '.7z',
  paths: AppPaths
): Promise<ImportCarPackResult> {
  const extractors = findArchiveExtractors(ext);
  if (extractors.length === 0) {
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings: [],
      error: MISSING_EXTRACTOR_ERROR,
    };
  }

  // SECURITY GATE: ALWAYS pre-validate archive listing BEFORE extracting any byte to disk!
  let validatedByExtractor: ArchiveExtractorInfo | null = null;
  let lastPreValidateError = '';

  for (const candidate of extractors) {
    const preCheck = await preValidateExternalArchive(candidate, sourceResolved);
    if (preCheck.ok) {
      validatedByExtractor = candidate;
      break;
    }
    if (preCheck.securityViolation || preCheck.fatalNoRetry) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings: [],
        error:
          preCheck.error ||
          'Arquivo rejeitado por segurança durante a inspeção pré-extração.',
      };
    }
    if (preCheck.error) {
      lastPreValidateError = preCheck.error;
    }
  }

  if (!validatedByExtractor) {
    const onlyTarOrGui = extractors.every((e) => e.kind === 'tar' || e.kind === 'winrar');
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings: [],
      error: onlyTarOrGui
        ? MISSING_EXTRACTOR_ERROR
        : `Não foi possível validar o conteúdo do ficheiro ${ext} antes da extração: ${
            lastPreValidateError ||
            'verifica se o arquivo não está corrompido ou protegido por palavra-passe.'
          }`,
    };
  }

  // Prefer the extractor that successfully validated the archive first
  const orderedExtractors: ArchiveExtractorInfo[] = [
    validatedByExtractor,
    ...extractors.filter((e) => e.exePath.toLowerCase() !== validatedByExtractor!.exePath.toLowerCase()),
  ];

  const serverExe = (paths?.beammpServerExe || '').trim();
  const userDir = (paths?.beamngUserDir || '').trim();
  const beamngRunning = isBeamNGRunning();
  const warnings: string[] = [];

  if (!serverExe) {
    warnings.push(
      'BeamMP-Server.exe não configurado — Car Pack copiado apenas para o Modo Solo (mods/).'
    );
  }
  if (!userDir) {
    warnings.push(
      'Pasta de utilizador do BeamNG não configurada — Car Pack copiado apenas para o Servidor BeamMP.'
    );
  }

  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nohesi-carpack-archive-'));
  try {
    let extractedDir = '';
    let lastExtractError = '';

    for (let i = 0; i < orderedExtractors.length; i += 1) {
      const attemptDir = path.join(stagingDir, `extract_${i}`);
      fs.mkdirSync(attemptDir, { recursive: true });
      const res = await runArchiveExtractor(orderedExtractors[i], sourceResolved, attemptDir);
      if (res.ok) {
        extractedDir = attemptDir;
        break;
      }
      lastExtractError = res.error || '';
      try {
        fs.rmSync(attemptDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup failure between attempts
      }
      // Never retry remaining extractors on timeout or out-of-disk-space errors
      if (res.fatalNoRetry) {
        break;
      }
    }

    if (!extractedDir) {
      const onlyTar = extractors.every((e) => e.kind === 'tar');
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error: onlyTar
          ? MISSING_EXTRACTOR_ERROR
          : `Não foi possível extrair o ficheiro ${ext}: ${
              lastExtractError || 'verifica se o arquivo não está corrompido ou protegido por palavra-passe.'
            }`,
      };
    }

    const scan = scanAndValidateExtractedDir(extractedDir);
    if (!scan.ok) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error: scan.error || 'Falha de segurança ao validar os ficheiros extraídos.',
      };
    }

    if (scan.hasNoHesiMod) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error:
          'Este arquivo contém o mod principal NoHesi e não pode ser importado como Car Pack.',
      };
    }

    if (scan.hasLevelInfo && scan.nestedZipPaths.length === 0 && scan.vehicleRoots.length === 0) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error:
          'Este arquivo contém um mapa do BeamNG (levels/*/info.json), não um Car Pack. Usa a secção de Mapas.',
      };
    }

    const installedPacks: InstalledCarPackInfo[] = [];
    const copiedTargets: string[] = [];
    const usedNames = new Set<string>();
    let anyBeamngBlocked = false;

    const allocateSafeName = (rawName: string): string => {
      let safeName = sanitizeCarPackZipName(rawName);
      if (usedNames.has(safeName.toLowerCase())) {
        const stem = safeName.replace(/\.zip$/i, '');
        let suffix = 2;
        while (usedNames.has(`${stem}_${suffix}.zip`.toLowerCase())) {
          suffix += 1;
        }
        safeName = `${stem}_${suffix}.zip`;
      }
      usedNames.add(safeName.toLowerCase());
      return safeName;
    };

    // Case A: Extracted archive contains nested .zip car mods
    if (scan.nestedZipPaths.length > 0) {
      if (scan.nestedZipPaths.length > MAX_NESTED_ZIPS) {
        return {
          ok: false,
          packs: [],
          copiedTargets: [],
          warnings,
          error: `Este arquivo contém ${scan.nestedZipPaths.length} ficheiros .zip internos (máximo permitido: ${MAX_NESTED_ZIPS}).`,
        };
      }

      for (const nestedZip of scan.nestedZipPaths) {
        const rawBase = path.basename(nestedZip);
        const safeName = allocateSafeName(rawBase);

        if (isProtectedZipName(safeName)) {
          warnings.push(`Ignorado ficheiro reservado dentro do arquivo: ${rawBase}`);
          continue;
        }

        const nestedCheck = inspectCarPackZip(nestedZip);
        if (!nestedCheck.ok || nestedCheck.isBundle || nestedCheck.vehicles.length === 0) {
          warnings.push(
            `Ignorado "${rawBase}": ${
              nestedCheck.error || 'não contém veículos válidos do BeamNG (vehicles/<carro>/).'
            }`
          );
          continue;
        }

        const outcome = await installValidatedCarPackFile(
          nestedZip,
          safeName,
          nestedCheck.vehicles,
          paths,
          beamngRunning
        );
        warnings.push(...outcome.warnings);
        if (outcome.beamngRunningBlocked) {
          anyBeamngBlocked = true;
        }
        if (outcome.pack && outcome.copiedTargets.length > 0) {
          installedPacks.push(outcome.pack);
          copiedTargets.push(...outcome.copiedTargets);
        }
      }
    }

    // Case B: Extracted archive contains direct vehicles/<model>/ folders
    if (installedPacks.length === 0 && scan.vehicleRoots.length > 0) {
      const packedDir = path.join(stagingDir, 'packed');
      fs.mkdirSync(packedDir, { recursive: true });

      const archiveBaseName = path.basename(sourceResolved);
      for (const rootDir of scan.vehicleRoots) {
        const rootBaseName =
          path.resolve(rootDir).toLowerCase() === path.resolve(extractedDir).toLowerCase()
            ? archiveBaseName
            : path.basename(rootDir);
        const safeName = allocateSafeName(rootBaseName);
        if (isProtectedZipName(safeName)) {
          warnings.push(`Ignorada pasta reservada dentro do arquivo: ${rootBaseName}`);
          continue;
        }

        const zip = new AdmZip();
        const modTopFolders = ['vehicles', 'art', 'lua', 'sound', 'ui', 'scripts', 'mod_info'];
        for (const folderName of modTopFolders) {
          const folderPath = path.join(rootDir, folderName);
          if (fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory()) {
            zip.addLocalFolder(folderPath, folderName);
          }
        }

        const packedZipPath = path.join(packedDir, safeName);
        zip.writeZip(packedZipPath);

        const packedCheck = inspectCarPackZip(packedZipPath);
        if (!packedCheck.ok || packedCheck.isBundle || packedCheck.vehicles.length === 0) {
          warnings.push(
            `Ignorado "${rootBaseName}": ${
              packedCheck.error || 'não contém veículos válidos do BeamNG (vehicles/<carro>/).'
            }`
          );
          continue;
        }

        const outcome = await installValidatedCarPackFile(
          packedZipPath,
          safeName,
          packedCheck.vehicles,
          paths,
          beamngRunning
        );
        warnings.push(...outcome.warnings);
        if (outcome.beamngRunningBlocked) {
          anyBeamngBlocked = true;
        }
        if (outcome.pack && outcome.copiedTargets.length > 0) {
          installedPacks.push(outcome.pack);
          copiedTargets.push(...outcome.copiedTargets);
        }
      }
    }

    if (anyBeamngBlocked) {
      warnings.push(
        'BeamNG.drive está aberto — fecha o jogo antes de copiar para mods/ (Modo Solo) para evitar erros no BeamNG.'
      );
    }

    if (installedPacks.length === 0 || copiedTargets.length === 0) {
      return {
        ok: false,
        packs: [],
        copiedTargets,
        warnings,
        error: anyBeamngBlocked
          ? 'Fecha o BeamNG.drive antes de instalar este Car Pack em mods/.'
          : warnings[warnings.length - 1] ||
            'Nenhum Car Pack válido com veículos BeamNG (vehicles/<carro>/ ou .zip internos) foi encontrado neste arquivo.',
      };
    }

    return {
      ok: true,
      packs: installedPacks,
      copiedTargets,
      warnings,
    };
  } catch (err) {
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings,
      error: `Falha ao processar o ficheiro ${ext}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  } finally {
    try {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // Ignore staging cleanup errors
    }
  }
}

function makePackId(zipName: string): string {
  const stem = zipName.replace(/\.zip$/i, '').toLowerCase();
  const slug = stem.replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return slug || 'car_pack';
}

function isJapanPackMatch(zipName: string, title: string): boolean {
  return JAPAN_CAR_PACK_REGEX.test(zipName) || JAPAN_CAR_PACK_REGEX.test(title);
}

function tokenizeLower(text: string): string[] {
  return String(text ?? '')
    .toLowerCase()
    .match(/[a-z0-9]+/g) ?? [];
}

function hasAnyToken(tokens: string[], set: ReadonlySet<string>): boolean {
  for (const tok of tokens) {
    if (set.has(tok)) return true;
  }
  return false;
}

function detectMatchedPackIds(
  zipName: string,
  title: string,
  vehicles: CarPackVehicleInfo[]
): FeaturedCarPackId[] {
  const matched = new Set<FeaturedCarPackId>();

  const zipStem = String(zipName ?? '').replace(/\.zip$/i, '');
  const headerText = `${zipStem} ${title}`;
  const headerTokens = tokenizeLower(headerText);

  // 1. Pack-name & header-level checks
  if (
    isJapanPackMatch(zipName, title) ||
    hasAnyToken(headerTokens, JDM_BRAND_TOKENS) ||
    hasAnyToken(headerTokens, JDM_MODEL_TOKENS) ||
    JDM_COMPOUND_REGEX.test(headerText)
  ) {
    matched.add('japan_jdm');
  }

  if (
    AUDI_CAR_PACK_REGEX.test(zipName) ||
    AUDI_CAR_PACK_REGEX.test(title) ||
    hasAnyToken(headerTokens, AUDI_BRAND_TOKENS) ||
    hasAnyToken(headerTokens, AUDI_UNAMBIGUOUS_TOKENS) ||
    AUDI_COMPOUND_REGEX.test(headerText)
  ) {
    matched.add('audi_pack');
  }

  if (
    BMW_CAR_PACK_REGEX.test(zipName) ||
    BMW_CAR_PACK_REGEX.test(title) ||
    hasAnyToken(headerTokens, BMW_BRAND_TOKENS) ||
    hasAnyToken(headerTokens, BMW_UNAMBIGUOUS_TOKENS) ||
    BMW_COMPOUND_REGEX.test(headerText)
  ) {
    matched.add('bmw_pack');
  }

  // 2. Vehicle-level checks ({ brand, name, key })
  for (const v of vehicles) {
    const brandText = String(v.brand ?? '').trim();
    const nameText = String(v.name ?? '').trim();
    const keyText = String(v.key ?? '').trim();
    const combinedText = `${brandText} ${nameText} ${keyText}`;

    const brandTokens = tokenizeLower(brandText);
    const vehicleTokens = tokenizeLower(combinedText);

    const isJdmVeh =
      hasAnyToken(vehicleTokens, JDM_BRAND_TOKENS) ||
      hasAnyToken(vehicleTokens, JDM_MODEL_TOKENS) ||
      JDM_COMPOUND_REGEX.test(combinedText);
    if (isJdmVeh) {
      matched.add('japan_jdm');
    }

    const brandIsAudiOrEmpty =
      brandTokens.length === 0 || hasAnyToken(brandTokens, AUDI_BRAND_TOKENS);
    const isAudiVeh =
      hasAnyToken(vehicleTokens, AUDI_BRAND_TOKENS) ||
      hasAnyToken(vehicleTokens, AUDI_UNAMBIGUOUS_TOKENS) ||
      AUDI_COMPOUND_REGEX.test(combinedText) ||
      (brandIsAudiOrEmpty && !isJdmVeh && hasAnyToken(vehicleTokens, AUDI_SERIES_TOKENS));
    if (isAudiVeh) {
      matched.add('audi_pack');
    }

    const isBmwVeh =
      hasAnyToken(vehicleTokens, BMW_BRAND_TOKENS) ||
      hasAnyToken(vehicleTokens, BMW_UNAMBIGUOUS_TOKENS) ||
      BMW_COMPOUND_REGEX.test(combinedText);
    if (isBmwVeh) {
      matched.add('bmw_pack');
    }
  }

  const ordered: FeaturedCarPackId[] = [];
  if (matched.has('japan_jdm')) ordered.push('japan_jdm');
  if (matched.has('audi_pack')) ordered.push('audi_pack');
  if (matched.has('bmw_pack')) ordered.push('bmw_pack');
  return ordered;
}

function derivePackTitle(zipName: string, vehicles: CarPackVehicleInfo[]): string {
  const formattedFile = formatReadableName(zipName);
  if (isJapanPackMatch(zipName, formattedFile)) {
    return formattedFile || 'Japan Car Pack';
  }

  if (vehicles.length === 1) {
    const v = vehicles[0];
    const name = v.name.trim();
    const brand = v.brand.trim();
    if (brand && name) {
      if (name.toLowerCase().startsWith(brand.toLowerCase())) {
        return name;
      }
      return `${brand} ${name}`;
    }
    if (name) return name;
  }

  return formattedFile || zipName.replace(/\.zip$/i, '');
}

function readExact(fd: number, size: number, position: number): Buffer {
  if (size <= 0) return Buffer.alloc(0);
  const buf = Buffer.alloc(size);
  let totalRead = 0;
  while (totalRead < size) {
    const bytesRead = fs.readSync(fd, buf, totalRead, size - totalRead, position + totalRead);
    if (bytesRead <= 0) {
      break;
    }
    totalRead += bytesRead;
  }
  return totalRead === size ? buf : buf.subarray(0, totalRead);
}

/**
 * Streams and parses only the ZIP Central Directory (supporting ZIP64) directly from disk.
 * Handles multi-GB Car Pack archives with low RAM usage and checks every entry for path traversal.
 */
function readZipCentralDirectory(fd: number, fileSize: number): CentralDirReadResult {
  if (fileSize < 22) {
    return {
      ok: false,
      entries: [],
      hasTraversal: false,
      error: 'Ficheiro .zip inválido ou incompleto.',
    };
  }

  const tailSize = Math.min(fileSize, 65536 + 22);
  const tailStart = fileSize - tailSize;
  const tail = readExact(fd, tailSize, tailStart);

  let eocdPos = -1;
  let fallbackEocdPos = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === EOCD_SIG) {
      if (fallbackEocdPos === -1) {
        fallbackEocdPos = i;
      }
      const commentLen = tail.readUInt16LE(i + 20);
      if (i + 22 + commentLen === tail.length) {
        eocdPos = i;
        break;
      }
    }
  }
  if (eocdPos === -1) {
    eocdPos = fallbackEocdPos;
  }
  if (eocdPos === -1) {
    return {
      ok: false,
      entries: [],
      hasTraversal: false,
      error: 'Assinatura ZIP (EOCD) não encontrada — o ficheiro pode estar corrompido.',
    };
  }

  let cdSize = tail.readUInt32LE(eocdPos + 12);
  let cdOffset = tail.readUInt32LE(eocdPos + 16);

  // Check ZIP64 EOCD Locator immediately preceding EOCD
  if ((cdOffset === 0xffffffff || cdSize === 0xffffffff) && eocdPos >= 20) {
    const locPos = eocdPos - 20;
    if (tail.readUInt32LE(locPos) === ZIP64_LOCATOR_SIG) {
      const zip64EocdOffset = Number(tail.readBigUInt64LE(locPos + 8));
      if (zip64EocdOffset >= 0 && zip64EocdOffset + 56 <= fileSize) {
        const z64 = readExact(fd, 56, zip64EocdOffset);
        if (z64.length >= 56 && z64.readUInt32LE(0) === ZIP64_EOCD_SIG) {
          cdSize = Number(z64.readBigUInt64LE(40));
          cdOffset = Number(z64.readBigUInt64LE(48));
        }
      }
    }
  }

  if (
    !Number.isFinite(cdSize) ||
    !Number.isFinite(cdOffset) ||
    cdSize <= 0 ||
    cdSize > MAX_CENTRAL_DIR_BYTES ||
    cdOffset < 0 ||
    cdOffset + cdSize > fileSize
  ) {
    return {
      ok: false,
      entries: [],
      hasTraversal: false,
      error: 'Diretório central do ficheiro .zip inválido ou excede o limite seguro.',
    };
  }

  const cdBuf = readExact(fd, cdSize, cdOffset);
  if (cdBuf.length !== cdSize) {
    return {
      ok: false,
      entries: [],
      hasTraversal: false,
      error: 'Diretório central do ficheiro .zip truncado ou corrompido.',
    };
  }
  const entries: CentralDirEntry[] = [];
  let pos = 0;

  while (pos < cdBuf.length) {
    if (pos + 46 > cdBuf.length || cdBuf.readUInt32LE(pos) !== CEN_SIG) {
      return {
        ok: false,
        entries: [],
        hasTraversal: false,
        error: 'Ficheiro .zip corrompido ou truncado (assinatura de diretório central inválida).',
      };
    }

    const compressionMethod = cdBuf.readUInt16LE(pos + 10);
    let compressedSize = cdBuf.readUInt32LE(pos + 20);
    let uncompressedSize = cdBuf.readUInt32LE(pos + 24);
    const nameLen = cdBuf.readUInt16LE(pos + 28);
    const extraLen = cdBuf.readUInt16LE(pos + 30);
    const commentLen = cdBuf.readUInt16LE(pos + 32);
    let localHeaderOffset = cdBuf.readUInt32LE(pos + 42);

    const nameStart = pos + 46;
    const nameEnd = nameStart + nameLen;
    const extraEnd = nameEnd + extraLen;
    const nextPos = extraEnd + commentLen;
    if (nextPos > cdBuf.length) {
      return {
        ok: false,
        entries: [],
        hasTraversal: false,
        error: 'Ficheiro .zip corrompido ou truncado (registo central incompleto).',
      };
    }

    const rawName = cdBuf.subarray(nameStart, nameEnd).toString('utf-8');
    if (hasPathTraversal(rawName)) {
      return {
        ok: false,
        entries: [],
        hasTraversal: true,
        error:
          'Ficheiro .zip rejeitado por segurança: contém caminhos inválidos (path traversal "..").',
      };
    }

    // Parse ZIP64 extended information extra field if needed
    if (
      uncompressedSize === 0xffffffff ||
      compressedSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      let exPos = nameEnd;
      while (exPos + 4 <= extraEnd) {
        const headerId = cdBuf.readUInt16LE(exPos);
        const dataSize = cdBuf.readUInt16LE(exPos + 2);
        const dataStart = exPos + 4;
        if (headerId === 0x0001 && dataStart + dataSize <= extraEnd) {
          let cursor = dataStart;
          if (uncompressedSize === 0xffffffff && cursor + 8 <= dataStart + dataSize) {
            uncompressedSize = Number(cdBuf.readBigUInt64LE(cursor));
            cursor += 8;
          }
          if (compressedSize === 0xffffffff && cursor + 8 <= dataStart + dataSize) {
            compressedSize = Number(cdBuf.readBigUInt64LE(cursor));
            cursor += 8;
          }
          if (localHeaderOffset === 0xffffffff && cursor + 8 <= dataStart + dataSize) {
            localHeaderOffset = Number(cdBuf.readBigUInt64LE(cursor));
          }
          break;
        }
        exPos = dataStart + dataSize;
      }
    }

    if (
      !Number.isFinite(compressedSize) ||
      !Number.isFinite(uncompressedSize) ||
      !Number.isFinite(localHeaderOffset) ||
      compressedSize < 0 ||
      uncompressedSize < 0 ||
      localHeaderOffset < 0 ||
      localHeaderOffset + 30 > fileSize ||
      localHeaderOffset + 30 + compressedSize > fileSize
    ) {
      return {
        ok: false,
        entries: [],
        hasTraversal: false,
        error: 'Ficheiro .zip corrompido ou truncado (entrada fora dos limites do ficheiro).',
      };
    }

    const normalizedName = normalizeZipEntryName(rawName);
    const isDirectory = normalizedName.endsWith('/');

    entries.push({
      rawName,
      normalizedName,
      isDirectory,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    pos = nextPos;
  }

  return { ok: true, entries, hasTraversal: false };
}

function validateZipEntryLocalHeader(
  fd: number,
  fileSize: number,
  entry: CentralDirEntry
): { ok: true; dataOffset: number } | { ok: false; error: string } {
  if (
    !Number.isFinite(entry.uncompressedSize) ||
    !Number.isFinite(entry.compressedSize) ||
    !Number.isFinite(entry.localHeaderOffset) ||
    entry.uncompressedSize < 0 ||
    entry.compressedSize < 0 ||
    entry.localHeaderOffset < 0 ||
    entry.localHeaderOffset + 30 > fileSize
  ) {
    return {
      ok: false,
      error: `Ficheiro .zip corrompido ou truncado: metadados inválidos em "${entry.normalizedName}".`,
    };
  }

  const locBuf = readExact(fd, 30, entry.localHeaderOffset);
  if (locBuf.length < 30 || locBuf.readUInt32LE(0) !== LOC_SIG) {
    return {
      ok: false,
      error: `Ficheiro .zip corrompido: assinatura local (LOC_SIG) inválida em "${entry.normalizedName}".`,
    };
  }

  const lfNameLen = locBuf.readUInt16LE(26);
  const lfExtraLen = locBuf.readUInt16LE(28);
  const dataOffset = entry.localHeaderOffset + 30 + lfNameLen + lfExtraLen;
  if (dataOffset < 0 || dataOffset + entry.compressedSize > fileSize) {
    return {
      ok: false,
      error: `Ficheiro .zip corrompido ou truncado: payload fora dos limites em "${entry.normalizedName}".`,
    };
  }

  if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
    return {
      ok: false,
      error: `Ficheiro .zip corrompido ou método de compressão não suportado (${entry.compressionMethod}) em "${entry.normalizedName}".`,
    };
  }

  return { ok: true, dataOffset };
}

function inflateSmallEntryStrict(
  fd: number,
  fileSize: number,
  entry: CentralDirEntry,
  maxBytes: number
): { ok: true; text: string } | { ok: false; error: string } {
  const header = validateZipEntryLocalHeader(fd, fileSize, entry);
  if (!header.ok) {
    return header;
  }

  if (entry.uncompressedSize > maxBytes || entry.compressedSize > maxBytes) {
    return {
      ok: false,
      error: `Entrada "${entry.normalizedName}" excede o limite seguro de leitura.`,
    };
  }

  const rawData = readExact(fd, entry.compressedSize, header.dataOffset);
  if (rawData.length !== entry.compressedSize) {
    return {
      ok: false,
      error: `Ficheiro .zip truncado: leitura incompleta de "${entry.normalizedName}".`,
    };
  }

  if (entry.compressionMethod === 0) {
    if (rawData.length > maxBytes) {
      return {
        ok: false,
        error: `Entrada "${entry.normalizedName}" excede o limite seguro de leitura.`,
      };
    }
    return { ok: true, text: rawData.toString('utf-8') };
  }

  try {
    const text = zlib
      .inflateRawSync(rawData, { maxOutputLength: maxBytes })
      .toString('utf-8');
    return { ok: true, text };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    return {
      ok: false,
      error:
        code === 'ERR_BUFFER_TOO_LARGE'
          ? `Entrada "${entry.normalizedName}" descomprimida excede o limite seguro.`
          : `Ficheiro .zip corrompido ou truncado: falha ao descomprimir "${entry.normalizedName}".`,
    };
  }
}

function isNestedZipCandidate(entry: CentralDirEntry): boolean {
  if (entry.isDirectory) return false;
  const norm = entry.normalizedName;
  if (!norm.toLowerCase().endsWith('.zip')) return false;
  if (norm.startsWith('__MACOSX/') || norm.includes('/__MACOSX/')) return false;
  const base = path.posix.basename(norm);
  if (!base || base.startsWith('._')) return false;
  return true;
}

/**
 * Inspects a Car Pack `.zip` by streaming only its ZIP64 Central Directory from disk.
 * Detects direct `vehicles/<key>/` packs (inflating up to 40 `info.json` files with a 512 KB cap)
 * as well as Modland nested-`.zip` bundles (up to 60 nested zips).
 */
export function inspectCarPackZip(zipPath: string): InspectCarPackResult {
  const trimmed = (zipPath || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      isBundle: false,
      vehicles: [],
      nestedZipCount: 0,
      error: 'Caminho do ficheiro .zip vazio.',
    };
  }

  const baseLower = path.basename(trimmed).toLowerCase();
  if (baseLower === 'nohesi.zip') {
    return {
      ok: false,
      isBundle: false,
      vehicles: [],
      nestedZipCount: 0,
      error:
        'O ficheiro NoHesi.zip é reservado ao mod principal e não pode ser importado como Car Pack.',
    };
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(trimmed);
  } catch {
    return {
      ok: false,
      isBundle: false,
      vehicles: [],
      nestedZipCount: 0,
      error: `Ficheiro .zip não encontrado: ${trimmed}`,
    };
  }

  if (!stat.isFile()) {
    return {
      ok: false,
      isBundle: false,
      vehicles: [],
      nestedZipCount: 0,
      error: 'O caminho selecionado não é um ficheiro .zip válido.',
    };
  }

  if (!trimmed.toLowerCase().endsWith('.zip')) {
    return {
      ok: false,
      isBundle: false,
      vehicles: [],
      nestedZipCount: 0,
      error: 'Seleciona um ficheiro de Car Pack com extensão .zip.',
    };
  }

  let fd: number | null = null;
  try {
    fd = fs.openSync(trimmed, 'r');
    const cd = readZipCentralDirectory(fd, stat.size);
    if (!cd.ok) {
      return {
        ok: false,
        isBundle: false,
        vehicles: [],
        nestedZipCount: 0,
        error: cd.error || 'Não foi possível ler o ficheiro .zip.',
      };
    }

    let hasLevelInfo = false;
    let hasNoHesiMod = false;
    const vehicleKeys = new Map<string, string>(); // lowerKey -> originalKey
    const vehicleInfoEntries = new Map<string, CentralDirEntry>(); // lowerKey -> info.json entry
    const vehicleFirstFileEntries = new Map<string, CentralDirEntry>(); // lowerKey -> first file entry
    const nestedZipEntries: CentralDirEntry[] = [];

    for (const entry of cd.entries) {
      const norm = entry.normalizedName;
      if (!norm) continue;

      if (NOHESI_MOD_REGEX.test(norm)) {
        hasNoHesiMod = true;
        break;
      }

      if (!entry.isDirectory && LEVEL_INFO_REGEX.test(norm)) {
        hasLevelInfo = true;
      }

      const vehMatch = norm.match(VEHICLE_DIR_REGEX);
      if (vehMatch?.[1]) {
        const key = vehMatch[1];
        const lowerKey = key.toLowerCase();
        if (!IGNORED_VEHICLE_KEYS.has(lowerKey)) {
          if (!vehicleKeys.has(lowerKey)) {
            vehicleKeys.set(lowerKey, key);
          }
          if (!entry.isDirectory && !vehicleFirstFileEntries.has(lowerKey)) {
            vehicleFirstFileEntries.set(lowerKey, entry);
          }
          if (!entry.isDirectory && VEHICLE_INFO_REGEX.test(norm) && !vehicleInfoEntries.has(lowerKey)) {
            vehicleInfoEntries.set(lowerKey, entry);
          }
        }
      }

      if (isNestedZipCandidate(entry)) {
        nestedZipEntries.push(entry);
      }
    }

    if (hasNoHesiMod) {
      return {
        ok: false,
        isBundle: false,
        vehicles: [],
        nestedZipCount: 0,
        error:
          'Este ficheiro .zip contém o mod principal NoHesi e não pode ser importado como Car Pack.',
      };
    }

    if (hasLevelInfo && vehicleKeys.size === 0) {
      return {
        ok: false,
        isBundle: false,
        vehicles: [],
        nestedZipCount: 0,
        error:
          'Este ficheiro .zip é um mapa do BeamNG (levels/*/info.json), não um Car Pack. Usa a secção de Mapas.',
      };
    }

    // Direct BeamNG Car Pack containing vehicles/<key>/
    if (vehicleKeys.size > 0) {
      if (cd.entries.length > 0) {
        const rootEntryCheck = validateZipEntryLocalHeader(fd, stat.size, cd.entries[0]);
        if (!rootEntryCheck.ok) {
          return {
            ok: false,
            isBundle: false,
            vehicles: [],
            nestedZipCount: 0,
            error: rootEntryCheck.error,
          };
        }
      }
      const vehicles: CarPackVehicleInfo[] = [];
      let inflatedCount = 0;

      for (const [lowerKey, key] of vehicleKeys.entries()) {
        let name = formatReadableName(key) || key;
        let brand = '';

        const infoEntry = vehicleInfoEntries.get(lowerKey);
        const firstEntry = vehicleFirstFileEntries.get(lowerKey);

        if (firstEntry && firstEntry !== infoEntry) {
          const headerCheck = validateZipEntryLocalHeader(fd, stat.size, firstEntry);
          if (!headerCheck.ok) {
            return {
              ok: false,
              isBundle: false,
              vehicles: [],
              nestedZipCount: 0,
              error: headerCheck.error,
            };
          }
          // If no info.json exists for this vehicle, strictly validate inflate on a small vehicle file
          if (
            !infoEntry &&
            firstEntry.compressionMethod === 8 &&
            firstEntry.compressedSize <= MAX_VEHICLE_INFO_JSON_BYTES &&
            firstEntry.uncompressedSize <= MAX_VEHICLE_INFO_JSON_BYTES
          ) {
            const sampleInflate = inflateSmallEntryStrict(
              fd,
              stat.size,
              firstEntry,
              MAX_VEHICLE_INFO_JSON_BYTES
            );
            if (!sampleInflate.ok) {
              return {
                ok: false,
                isBundle: false,
                vehicles: [],
                nestedZipCount: 0,
                error: sampleInflate.error,
              };
            }
          }
        }

        if (infoEntry && inflatedCount < MAX_VEHICLE_INFO_FILES) {
          inflatedCount += 1;
          const inflated = inflateSmallEntryStrict(
            fd,
            stat.size,
            infoEntry,
            MAX_VEHICLE_INFO_JSON_BYTES
          );
          if (!inflated.ok) {
            return {
              ok: false,
              isBundle: false,
              vehicles: [],
              nestedZipCount: 0,
              error: inflated.error,
            };
          }
          const parsed = parseRelaxedInfoJson(inflated.text);
          if (parsed) {
            const rawName =
              typeof parsed.Name === 'string'
                ? parsed.Name.trim()
                : typeof parsed.name === 'string'
                  ? parsed.name.trim()
                  : '';
            const rawBrand =
              typeof parsed.Brand === 'string'
                ? parsed.Brand.trim()
                : typeof parsed.brand === 'string'
                  ? parsed.brand.trim()
                  : '';
            if (rawName) name = rawName;
            if (rawBrand) brand = rawBrand;
          }
        } else if (infoEntry) {
          const headerCheck = validateZipEntryLocalHeader(fd, stat.size, infoEntry);
          if (!headerCheck.ok) {
            return {
              ok: false,
              isBundle: false,
              vehicles: [],
              nestedZipCount: 0,
              error: headerCheck.error,
            };
          }
        }

        vehicles.push({ key, name, brand });
      }

      vehicles.sort((a, b) => {
        const labelA = `${a.brand} ${a.name}`.trim();
        const labelB = `${b.brand} ${b.name}`.trim();
        return labelA.localeCompare(labelB);
      });

      return {
        ok: true,
        isBundle: false,
        vehicles,
        nestedZipCount: 0,
      };
    }

    // Modland Bundle: top-level vehicles/ empty, contains nested .zip archives
    if (nestedZipEntries.length > 0) {
      if (nestedZipEntries.length > MAX_NESTED_ZIPS) {
        return {
          ok: false,
          isBundle: false,
          vehicles: [],
          nestedZipCount: nestedZipEntries.length,
          error: `Este pacote contém ${nestedZipEntries.length} ficheiros .zip internos (máximo permitido: ${MAX_NESTED_ZIPS}).`,
        };
      }

      for (const nestedEntry of nestedZipEntries) {
        const headerCheck = validateZipEntryLocalHeader(fd, stat.size, nestedEntry);
        if (!headerCheck.ok) {
          return {
            ok: false,
            isBundle: false,
            vehicles: [],
            nestedZipCount: 0,
            error: headerCheck.error,
          };
        }
      }

      return {
        ok: true,
        isBundle: true,
        vehicles: [],
        nestedZipCount: nestedZipEntries.length,
      };
    }

    return {
      ok: false,
      isBundle: false,
      vehicles: [],
      nestedZipCount: 0,
      error:
        'Este ficheiro .zip não contém veículos válidos do BeamNG (pasta vehicles/<carro>/ não encontrada).',
    };
  } catch (err) {
    return {
      ok: false,
      isBundle: false,
      vehicles: [],
      nestedZipCount: 0,
      error: `Não foi possível ler o ficheiro .zip: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors
      }
    }
  }
}

function buildInstalledCarPackInfo(
  zipPath: string,
  sizeBytes: number,
  vehicles: CarPackVehicleInfo[],
  inBeamngMods: boolean,
  inServerClient: boolean
): InstalledCarPackInfo {
  const sourcePath = path.resolve(zipPath);
  const zipName = path.basename(sourcePath);
  const title = derivePackTitle(zipName, vehicles);
  const matchedPackIds = detectMatchedPackIds(zipName, title, vehicles);
  const isJapanCarPack = matchedPackIds.includes('japan_jdm');

  return {
    id: makePackId(zipName),
    title,
    zipName,
    sourcePath,
    sizeBytes,
    vehicleCount: vehicles.length,
    vehicles: vehicles.map((v) => ({ ...v })),
    inBeamngMods,
    inServerClient,
    isJapanCarPack,
    matchedPackIds,
  };
}

function invalidateCacheForPath(filePath: string): void {
  const prefix = `${path.resolve(filePath).toLowerCase()}|`;
  for (const key of Array.from(scanCache.keys())) {
    if (key.startsWith(prefix)) {
      scanCache.delete(key);
    }
  }
}

function inspectCarPackCached(zipPath: string): InstalledCarPackInfo | null {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(zipPath);
  } catch {
    return null;
  }

  if (!stat.isFile()) return null;

  const resolved = path.resolve(zipPath);
  const cacheKey = `${resolved.toLowerCase()}|${stat.size}|${stat.mtimeMs}`;
  if (scanCache.has(cacheKey)) {
    const cached = scanCache.get(cacheKey);
    return cached
      ? {
          ...cached,
          vehicles: cached.vehicles.map((v) => ({ ...v })),
          matchedPackIds: cached.matchedPackIds ? [...cached.matchedPackIds] : [],
        }
      : null;
  }

  const res = inspectCarPackZip(resolved);
  const value =
    res.ok && !res.isBundle && res.vehicles.length > 0
      ? buildInstalledCarPackInfo(resolved, stat.size, res.vehicles, false, false)
      : null;

  if (scanCache.size >= MAX_CACHE_ENTRIES) {
    scanCache.clear();
  }
  scanCache.set(cacheKey, value);

  return value
    ? {
        ...value,
        vehicles: value.vehicles.map((v) => ({ ...v })),
        matchedPackIds: value.matchedPackIds ? [...value.matchedPackIds] : [],
      }
    : null;
}

function scanDirectoryForCarPacks(
  dirPath: string,
  target: 'mods' | 'server',
  byZipName: Map<string, InstalledCarPackInfo>
): void {
  if (!dirPath) return;

  let entries: fs.Dirent[];
  try {
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
      return;
    }
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const lowerName = entry.name.toLowerCase();
    if (!lowerName.endsWith('.zip')) continue;
    if (isProtectedZipName(entry.name)) continue;

    const fullPath = path.join(dirPath, entry.name);
    const pack = inspectCarPackCached(fullPath);
    if (!pack) continue;

    const existing = byZipName.get(lowerName);
    if (existing) {
      if (target === 'mods') existing.inBeamngMods = true;
      if (target === 'server') existing.inServerClient = true;
      if (existing.vehicles.length === 0 && pack.vehicles.length > 0) {
        existing.vehicles = pack.vehicles;
        existing.vehicleCount = pack.vehicles.length;
      }
      if (!existing.isJapanCarPack && pack.isJapanCarPack) {
        existing.isJapanCarPack = true;
      }
      if (pack.matchedPackIds && pack.matchedPackIds.length > 0) {
        const merged = new Set<FeaturedCarPackId>([
          ...(existing.matchedPackIds ?? []),
          ...pack.matchedPackIds,
        ]);
        existing.matchedPackIds = Array.from(merged);
      }
    } else {
      byZipName.set(lowerName, {
        ...pack,
        inBeamngMods: target === 'mods',
        inServerClient: target === 'server',
      });
    }
  }
}

/**
 * Scans `<BeamNGUserDir>/mods/*.zip` and `<ServerDir>/Resources/Client/*.zip`
 * for installed Car Packs, skipping `NoHesi.zip`, `BeamMP*.zip`, and map-only zips.
 */
export function scanInstalledCarPacks(paths: AppPaths): InstalledCarPackInfo[] {
  const byZipName = new Map<string, InstalledCarPackInfo>();

  const userDir = (paths?.beamngUserDir || '').trim();
  if (userDir) {
    const modsDir = path.join(userDir, 'mods');
    scanDirectoryForCarPacks(modsDir, 'mods', byZipName);
  }

  const serverExe = (paths?.beammpServerExe || '').trim();
  if (serverExe) {
    const serverClientDir = path.join(path.dirname(serverExe), 'Resources', 'Client');
    scanDirectoryForCarPacks(serverClientDir, 'server', byZipName);
  }

  return Array.from(byZipName.values()).sort((a, b) => {
    const aFeatured = (a.matchedPackIds?.length ?? 0) > 0 || a.isJapanCarPack;
    const bFeatured = (b.matchedPackIds?.length ?? 0) > 0 || b.isJapanCarPack;
    if (aFeatured !== bFeatured) {
      return aFeatured ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });
}

async function copyFileAtomicAsync(sourcePath: string, destPath: string): Promise<void> {
  const srcResolved = path.resolve(sourcePath);
  const dstResolved = path.resolve(destPath);
  if (srcResolved.toLowerCase() === dstResolved.toLowerCase()) {
    return;
  }

  fs.mkdirSync(path.dirname(dstResolved), { recursive: true });
  const tmpPath = `${dstResolved}.${process.pid}.${Date.now()}.${Math.random()
    .toString(16)
    .slice(2, 8)}.tmp`;
  try {
    await fs.promises.copyFile(srcResolved, tmpPath);
    await fs.promises.rename(tmpPath, dstResolved);
    invalidateCacheForPath(dstResolved);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
}

async function extractNestedZipEntryToFileAsync(
  sourceZipPath: string,
  srcFd: number,
  fileSize: number,
  entry: CentralDirEntry,
  destPath: string,
  remainingTotalBudget: number
): Promise<number> {
  const entryCap = Math.min(MAX_NESTED_ENTRY_BYTES, remainingTotalBudget);
  if (entryCap <= 0) {
    throw new Error('Limite total de extração de 4 GB excedido para este pacote.');
  }

  if (
    !Number.isFinite(entry.compressedSize) ||
    !Number.isFinite(entry.uncompressedSize) ||
    entry.compressedSize < 0 ||
    entry.uncompressedSize < 0 ||
    entry.compressedSize > MAX_NESTED_ENTRY_BYTES ||
    entry.uncompressedSize > entryCap ||
    entry.localHeaderOffset < 0 ||
    entry.localHeaderOffset + 30 > fileSize
  ) {
    throw new Error(
      `Ficheiro interno "${entry.normalizedName}" excede os limites seguros de extração.`
    );
  }

  const locBuf = readExact(srcFd, 30, entry.localHeaderOffset);
  if (locBuf.length < 30 || locBuf.readUInt32LE(0) !== LOC_SIG) {
    throw new Error(`Cabeçalho ZIP inválido para "${entry.normalizedName}".`);
  }

  const lfNameLen = locBuf.readUInt16LE(26);
  const lfExtraLen = locBuf.readUInt16LE(28);
  const dataOffset = entry.localHeaderOffset + 30 + lfNameLen + lfExtraLen;
  if (dataOffset < 0 || dataOffset + entry.compressedSize > fileSize) {
    throw new Error(`Dados truncados para "${entry.normalizedName}".`);
  }

  if (entry.compressedSize === 0) {
    await fs.promises.writeFile(destPath, Buffer.alloc(0));
    return 0;
  }

  if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
    throw new Error(
      `Método de compressão ZIP não suportado (${entry.compressionMethod}) em "${entry.normalizedName}".`
    );
  }

  let totalWritten = 0;
  const byteLimiter = new Transform({
    transform(chunk: Buffer, _enc, callback) {
      totalWritten += chunk.length;
      if (totalWritten > entryCap) {
        callback(
          new Error(
            `Ficheiro interno "${entry.normalizedName}" excedeu o limite seguro de extração.`
          )
        );
        return;
      }
      callback(null, chunk);
    },
  });

  const readStream = fs.createReadStream(sourceZipPath, {
    start: dataOffset,
    end: dataOffset + entry.compressedSize - 1,
    highWaterMark: STREAM_CHUNK_BYTES,
  });
  const writeStream = fs.createWriteStream(destPath);

  try {
    if (entry.compressionMethod === 0) {
      await pipeline(readStream, byteLimiter, writeStream);
    } else {
      await pipeline(readStream, zlib.createInflateRaw(), byteLimiter, writeStream);
    }
    return totalWritten;
  } catch (err) {
    try {
      if (fs.existsSync(destPath)) {
        fs.unlinkSync(destPath);
      }
    } catch {
      // Ignore partial file cleanup error
    }
    throw err;
  }
}

interface SingleInstallOutcome {
  pack?: InstalledCarPackInfo;
  copiedTargets: string[];
  warnings: string[];
  beamngRunningBlocked: boolean;
}

async function installValidatedCarPackFile(
  sourceFilePath: string,
  safeZipName: string,
  vehicles: CarPackVehicleInfo[],
  paths: AppPaths,
  beamngRunning: boolean
): Promise<SingleInstallOutcome> {
  const copiedTargets: string[] = [];
  const warnings: string[] = [];
  let inServerClient = false;
  let inBeamngMods = false;
  let beamngRunningBlocked = false;

  const serverExe = (paths?.beammpServerExe || '').trim();
  const userDir = (paths?.beamngUserDir || '').trim();

  if (serverExe) {
    const serverRunning = isBeamMPServerRunning();
    try {
      const serverClientDir = path.join(path.dirname(serverExe), 'Resources', 'Client');
      const destPath = path.join(serverClientDir, safeZipName);
      if (serverRunning && fs.existsSync(destPath)) {
        warnings.push(
          `BeamMP-Server está em execução — para o servidor antes de substituir ${safeZipName} em Resources/Client/.`
        );
      } else {
        await copyFileAtomicAsync(sourceFilePath, destPath);
        inServerClient = true;
        copiedTargets.push(destPath);
        if (serverRunning) {
          warnings.push(
            `BeamMP-Server está em execução — reinicia o servidor para carregar ${safeZipName}.`
          );
        }
      }
    } catch (err) {
      warnings.push(
        `Falha ao copiar ${safeZipName} para Resources/Client: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  if (userDir) {
    if (beamngRunning) {
      beamngRunningBlocked = true;
    } else {
      try {
        const modsDir = path.join(userDir, 'mods');
        const destPath = path.join(modsDir, safeZipName);
        await copyFileAtomicAsync(sourceFilePath, destPath);
        inBeamngMods = true;
        copiedTargets.push(destPath);
        activateModsInBeamngDb(userDir, [safeZipName]);
      } catch (err) {
        warnings.push(
          `Falha ao copiar ${safeZipName} para mods/ do BeamNG: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }
  }

  if (copiedTargets.length === 0) {
    return { copiedTargets, warnings, beamngRunningBlocked };
  }

  let sizeBytes = 0;
  try {
    sizeBytes = fs.statSync(sourceFilePath).size;
  } catch {
    sizeBytes = 0;
  }

  const primaryPath = copiedTargets[0];
  const pack = buildInstalledCarPackInfo(
    primaryPath,
    sizeBytes,
    vehicles,
    inBeamngMods,
    inServerClient
  );
  // Preserve clean zipName in case sourcePath differed
  pack.zipName = safeZipName;
  pack.id = makePackId(safeZipName);
  pack.title = derivePackTitle(safeZipName, vehicles);
  pack.matchedPackIds = detectMatchedPackIds(safeZipName, pack.title, vehicles);
  pack.isJapanCarPack = pack.matchedPackIds.includes('japan_jdm');

  return {
    pack,
    copiedTargets,
    warnings,
    beamngRunningBlocked,
  };
}

/**
 * Validates and installs a Car Pack `.zip` / `.rar` / `.7z` (either a single BeamNG car pack
 * or a Modland bundle containing nested car `.zip`s) asynchronously and atomically into
 * `<BeamNGUserDir>/mods/` and `<ServerDir>/Resources/Client/`.
 */
export async function importCarPackZip(
  sourceZipPath: string,
  paths: AppPaths
): Promise<ImportCarPackResult> {
  const trimmed = (sourceZipPath || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings: [],
      error: 'Caminho do ficheiro .zip vazio.',
    };
  }

  const candidateBase = path.basename(trimmed);
  if (isProtectedZipName(candidateBase)) {
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings: [],
      error:
        'Os ficheiros NoHesi.zip e BeamMP*.zip são reservados e não podem ser importados como Car Pack.',
    };
  }

  const serverExe = (paths?.beammpServerExe || '').trim();
  const userDir = (paths?.beamngUserDir || '').trim();
  if (!serverExe && !userDir) {
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings: [],
      error:
        'Configura primeiro a pasta de utilizador do BeamNG ou o BeamMP-Server.exe em Setup & Mod antes de importar um Car Pack.',
    };
  }

  const ext = path.extname(trimmed).toLowerCase();
  if (ext === '.rar' || ext === '.7z') {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(trimmed);
    } catch {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings: [],
        error: `Ficheiro ${ext} não encontrado: ${trimmed}`,
      };
    }
    if (!stat.isFile()) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings: [],
        error: `O caminho selecionado não é um ficheiro ${ext} válido.`,
      };
    }
    return importExternalArchiveCarPack(path.resolve(trimmed), ext, paths);
  }

  const inspected = inspectCarPackZip(trimmed);
  if (!inspected.ok) {
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings: [],
      error:
        inspected.error ||
        'O ficheiro .zip não contém um Car Pack válido do BeamNG (vehicles/<carro>/).',
    };
  }

  const sourceResolved = path.resolve(trimmed);
  const beamngRunning = isBeamNGRunning();
  const warnings: string[] = [];

  if (!serverExe) {
    warnings.push(
      'BeamMP-Server.exe não configurado — Car Pack copiado apenas para o Modo Solo (mods/).'
    );
  }
  if (!userDir) {
    warnings.push(
      'Pasta de utilizador do BeamNG não configurada — Car Pack copiado apenas para o Servidor BeamMP.'
    );
  }

  // Case 1: Direct single Car Pack .zip
  if (!inspected.isBundle) {
    const safeName = sanitizeCarPackZipName(path.basename(sourceResolved));
    if (isProtectedZipName(safeName)) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error: 'Nome de ficheiro reservado não permitido para Car Pack.',
      };
    }

    const outcome = await installValidatedCarPackFile(
      sourceResolved,
      safeName,
      inspected.vehicles,
      paths,
      beamngRunning
    );
    warnings.push(...outcome.warnings);

    if (outcome.beamngRunningBlocked) {
      warnings.push(
        'BeamNG.drive está aberto — fecha o jogo antes de copiar para mods/ (Modo Solo) para evitar erros no BeamNG.'
      );
    }

    if (!outcome.pack || outcome.copiedTargets.length === 0) {
      return {
        ok: false,
        packs: [],
        copiedTargets: outcome.copiedTargets,
        warnings,
        error: outcome.beamngRunningBlocked
          ? 'Fecha o BeamNG.drive antes de instalar este Car Pack em mods/.'
          : warnings[warnings.length - 1] ||
            'Não foi possível copiar o Car Pack para nenhuma pasta de destino.',
      };
    }

    return {
      ok: true,
      packs: [outcome.pack],
      copiedTargets: outcome.copiedTargets,
      warnings,
    };
  }

  // Case 2: Modland Bundle containing nested car .zip files
  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nohesi-carpack-bundle-'));
  let srcFd: number | null = null;

  try {
    const stat = fs.statSync(sourceResolved);
    srcFd = fs.openSync(sourceResolved, 'r');
    const cd = readZipCentralDirectory(srcFd, stat.size);
    if (!cd.ok) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error: cd.error || 'Não foi possível ler o pacote .zip.',
      };
    }

    const nestedEntries = cd.entries.filter(isNestedZipCandidate);
    if (nestedEntries.length === 0) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error: 'Nenhum ficheiro .zip interno válido encontrado neste pacote.',
      };
    }
    if (nestedEntries.length > MAX_NESTED_ZIPS) {
      return {
        ok: false,
        packs: [],
        copiedTargets: [],
        warnings,
        error: `Este pacote contém ${nestedEntries.length} ficheiros .zip internos (máximo permitido: ${MAX_NESTED_ZIPS}).`,
      };
    }

    const installedPacks: InstalledCarPackInfo[] = [];
    const copiedTargets: string[] = [];
    const usedNames = new Set<string>();
    let totalExtractedBytes = 0;
    let anyBeamngBlocked = false;

    for (const entry of nestedEntries) {
      const rawBase = path.posix.basename(entry.normalizedName);
      let safeName = sanitizeCarPackZipName(rawBase);

      if (isProtectedZipName(safeName)) {
        warnings.push(`Ignorado ficheiro reservado dentro do pacote: ${rawBase}`);
        continue;
      }

      // Disambiguate colliding nested zip basenames
      if (usedNames.has(safeName.toLowerCase())) {
        const stem = safeName.replace(/\.zip$/i, '');
        let suffix = 2;
        while (usedNames.has(`${stem}_${suffix}.zip`.toLowerCase())) {
          suffix += 1;
        }
        safeName = `${stem}_${suffix}.zip`;
      }
      usedNames.add(safeName.toLowerCase());

      const remainingBudget = MAX_BUNDLE_TOTAL_BYTES - totalExtractedBytes;
      const stagedPath = path.join(stagingDir, safeName);

      try {
        const extractedSize = await extractNestedZipEntryToFileAsync(
          sourceResolved,
          srcFd,
          stat.size,
          entry,
          stagedPath,
          remainingBudget
        );
        totalExtractedBytes += extractedSize;
      } catch (err) {
        warnings.push(
          `Não foi possível extrair "${rawBase}": ${
            err instanceof Error ? err.message : String(err)
          }`
        );
        continue;
      }

      const nestedCheck = inspectCarPackZip(stagedPath);
      if (!nestedCheck.ok || nestedCheck.isBundle || nestedCheck.vehicles.length === 0) {
        warnings.push(
          `Ignorado "${rawBase}": ${
            nestedCheck.error || 'não contém veículos válidos do BeamNG (vehicles/<carro>/).'
          }`
        );
        continue;
      }

      const outcome = await installValidatedCarPackFile(
        stagedPath,
        safeName,
        nestedCheck.vehicles,
        paths,
        beamngRunning
      );
      warnings.push(...outcome.warnings);
      if (outcome.beamngRunningBlocked) {
        anyBeamngBlocked = true;
      }
      if (outcome.pack && outcome.copiedTargets.length > 0) {
        installedPacks.push(outcome.pack);
        copiedTargets.push(...outcome.copiedTargets);
      }
    }

    if (anyBeamngBlocked) {
      warnings.push(
        'BeamNG.drive está aberto — fecha o jogo antes de copiar para mods/ (Modo Solo) para evitar erros no BeamNG.'
      );
    }

    if (installedPacks.length === 0 || copiedTargets.length === 0) {
      return {
        ok: false,
        packs: [],
        copiedTargets,
        warnings,
        error: anyBeamngBlocked
          ? 'Fecha o BeamNG.drive antes de instalar este Car Pack em mods/.'
          : warnings[warnings.length - 1] ||
            'Nenhum Car Pack válido com veículos BeamNG foi encontrado dentro do pacote.',
      };
    }

    return {
      ok: true,
      packs: installedPacks,
      copiedTargets,
      warnings,
    };
  } catch (err) {
    return {
      ok: false,
      packs: [],
      copiedTargets: [],
      warnings,
      error: `Falha ao processar o pacote de Car Packs: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  } finally {
    if (srcFd !== null) {
      try {
        fs.closeSync(srcFd);
      } catch {
        // Ignore
      }
    }
    try {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // Ignore staging cleanup errors
    }
  }
}

function inspectZipSafetyForRemoval(zipPath: string): {
  ok: boolean;
  isMap: boolean;
  isNoHesi: boolean;
  error?: string;
} {
  let fd: number | null = null;
  try {
    const stat = fs.statSync(zipPath);
    if (!stat.isFile()) {
      return { ok: false, isMap: false, isNoHesi: false, error: 'O alvo não é um ficheiro regular.' };
    }
    fd = fs.openSync(zipPath, 'r');
    const cd = readZipCentralDirectory(fd, stat.size);
    if (!cd.ok) {
      return {
        ok: false,
        isMap: false,
        isNoHesi: false,
        error: cd.error || 'Não foi possível inspecionar o ficheiro .zip antes da remoção.',
      };
    }

    let isMap = false;
    let isNoHesi = false;
    for (const entry of cd.entries) {
      if (NOHESI_MOD_REGEX.test(entry.normalizedName)) {
        isNoHesi = true;
      }
      if (!entry.isDirectory && LEVEL_INFO_REGEX.test(entry.normalizedName)) {
        isMap = true;
      }
      if (isMap || isNoHesi) break;
    }
    return { ok: true, isMap, isNoHesi };
  } catch (err) {
    return {
      ok: false,
      isMap: false,
      isNoHesi: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore
      }
    }
  }
}

/**
 * Safely removes a Car Pack `.zip` from both `<BeamNGUserDir>/mods/` and
 * `<ServerDir>/Resources/Client/`. Refuses traversal, reserved mods, map zips,
 * and any removal while BeamNG.drive is running.
 */
export function removeCarPack(zipName: string, paths: AppPaths): RemoveCarPackResult {
  const trimmed = String(zipName ?? '').trim();
  if (
    !trimmed ||
    trimmed.includes('..') ||
    /[\\/\0]/.test(trimmed) ||
    path.basename(trimmed) !== trimmed
  ) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: 'Nome de ficheiro inválido para remoção.',
    };
  }

  if (!trimmed.toLowerCase().endsWith('.zip')) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: 'Apenas ficheiros .zip podem ser removidos como Car Pack.',
    };
  }

  if (isProtectedZipName(trimmed)) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: 'Os ficheiros NoHesi.zip e BeamMP*.zip são protegidos e não podem ser removidos.',
    };
  }

  if (isBeamNGRunning()) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: 'Fecha o BeamNG.drive antes de remover um Car Pack.',
    };
  }

  if (isBeamMPServerRunning()) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: 'Para o BeamMP-Server antes de remover um Car Pack.',
    };
  }

  const candidateDirs: string[] = [];
  const userDir = (paths?.beamngUserDir || '').trim();
  if (userDir) {
    candidateDirs.push(path.join(userDir, 'mods'));
  }
  const serverExe = (paths?.beammpServerExe || '').trim();
  if (serverExe) {
    candidateDirs.push(path.join(path.dirname(serverExe), 'Resources', 'Client'));
  }

  if (candidateDirs.length === 0) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: 'Nenhuma pasta do BeamNG ou Servidor BeamMP configurada.',
    };
  }

  // First pass: resolve existing candidates and verify none is a map or NoHesi mod
  const verifiedTargets: string[] = [];
  for (const dirPath of candidateDirs) {
    const resolvedDir = path.resolve(dirPath);
    const candidatePath = path.resolve(resolvedDir, trimmed);
    if (path.dirname(candidatePath).toLowerCase() !== resolvedDir.toLowerCase()) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: 'Caminho de destino inválido.',
      };
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(candidatePath);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;

    const safety = inspectZipSafetyForRemoval(candidatePath);
    if (!safety.ok) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: `Remoção bloqueada por segurança: não foi possível verificar o conteúdo de "${trimmed}" (${
          safety.error || 'arquivo ilegível'
        }).`,
      };
    }
    if (safety.isNoHesi) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: 'Este ficheiro .zip contém o mod principal NoHesi e não pode ser removido aqui.',
      };
    }
    if (safety.isMap) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error:
          'Este ficheiro .zip contém um mapa do BeamNG (levels/*/info.json) e não pode ser removido como Car Pack.',
      };
    }

    verifiedTargets.push(candidatePath);
  }

  if (verifiedTargets.length === 0) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: `Car Pack "${trimmed}" não encontrado nas pastas do BeamNG ou do Servidor.`,
    };
  }

  const removedTargets: string[] = [];
  const warnings: string[] = [];

  for (const targetPath of verifiedTargets) {
    try {
      fs.unlinkSync(targetPath);
      invalidateCacheForPath(targetPath);
      removedTargets.push(targetPath);
    } catch (err) {
      warnings.push(
        `Falha ao remover ${targetPath}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  if (removedTargets.length === 0) {
    return {
      ok: false,
      removedTargets,
      warnings,
      error: warnings[0] || `Não foi possível remover "${trimmed}".`,
    };
  }

  return {
    ok: true,
    removedTargets,
    warnings,
  };
}
