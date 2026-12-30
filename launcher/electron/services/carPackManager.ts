import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import type {
  AppPaths,
  CarPackInstallState,
  CarPackVehicleInfo,
  ImportCarPackResult,
  InstalledCarPackInfo,
  RemoveCarPackResult,
} from '../../src/types/ipc';
import { parseRelaxedInfoJson } from './mapManager';

export const JAPAN_CAR_PACK_URL =
  'https://www.modland.net/beamng.drive-mods/cars/japan-car-pack-3.html';

export type { CarPackInstallState };

const VEHICLE_DIR_REGEX = /^vehicles\/([A-Za-z0-9_-]+)\//i;
const VEHICLE_INFO_REGEX = /^vehicles\/([A-Za-z0-9_-]+)\/info\.json$/i;
const LEVEL_INFO_REGEX = /^levels\/([A-Za-z0-9_-]+)\/info\.json$/i;
const NOHESI_MOD_REGEX = /^lua\/ge\/extensions\/nohesi\//i;
const BEAMMP_ZIP_REGEX = /^beammp.*\.zip$/i;
const JAPAN_CAR_PACK_REGEX =
  /japan[\s_-]*car[\s_-]*pack|japan[\s_-]*pack|japancarpack|jdm[\s_-]*pack/i;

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
const STREAM_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB streaming chunk size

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

function isBeamNGRunning(): boolean {
  if (process.platform !== 'win32') return false;
  try {
    const out = execFileSync(
      'tasklist',
      ['/FI', 'IMAGENAME eq BeamNG.drive.x64.exe', '/NH'],
      { encoding: 'utf-8', timeout: 2500, windowsHide: true }
    );
    return out.toLowerCase().includes('beamng.drive.x64.exe');
  } catch {
    return false;
  }
}

function hasPathTraversal(rawName: string): boolean {
  if (rawName.includes('\0')) return true;
  if (/^[A-Za-z]:/.test(rawName)) return true;
  const slashNormalized = rawName.replace(/\\/g, '/');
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
  let base = path
    .basename(String(rawName ?? ''))
    .replace(/^\d{10,14}-/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim();

  if (!base || base === '.' || base === '..') {
    base = 'car_pack.zip';
  }
  if (!base.toLowerCase().endsWith('.zip')) {
    base = `${base}.zip`;
  }
  return base;
}

function makePackId(zipName: string): string {
  const stem = zipName.replace(/\.zip$/i, '').toLowerCase();
  const slug = stem.replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return slug || 'car_pack';
}

function isJapanPackMatch(zipName: string, title: string): boolean {
  return JAPAN_CAR_PACK_REGEX.test(zipName) || JAPAN_CAR_PACK_REGEX.test(title);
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
  const entries: CentralDirEntry[] = [];
  let pos = 0;

  while (pos + 46 <= cdBuf.length) {
    if (cdBuf.readUInt32LE(pos) !== CEN_SIG) {
      break;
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
    if (nextPos > cdBuf.length) break;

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

function inflateSmallEntryText(
  fd: number,
  fileSize: number,
  entry: CentralDirEntry,
  maxBytes: number
): string | null {
  if (
    !Number.isFinite(entry.uncompressedSize) ||
    !Number.isFinite(entry.compressedSize) ||
    entry.uncompressedSize < 0 ||
    entry.compressedSize < 0 ||
    entry.uncompressedSize > maxBytes ||
    entry.compressedSize > maxBytes ||
    entry.localHeaderOffset < 0 ||
    entry.localHeaderOffset + 30 > fileSize
  ) {
    return null;
  }

  const locBuf = readExact(fd, 30, entry.localHeaderOffset);
  if (locBuf.length < 30 || locBuf.readUInt32LE(0) !== LOC_SIG) {
    return null;
  }

  const lfNameLen = locBuf.readUInt16LE(26);
  const lfExtraLen = locBuf.readUInt16LE(28);
  const dataOffset = entry.localHeaderOffset + 30 + lfNameLen + lfExtraLen;
  if (dataOffset < 0 || dataOffset + entry.compressedSize > fileSize) {
    return null;
  }

  const rawData = readExact(fd, entry.compressedSize, dataOffset);
  if (entry.compressionMethod === 0) {
    if (rawData.length > maxBytes) return null;
    return rawData.toString('utf-8');
  }

  if (entry.compressionMethod === 8) {
    try {
      return zlib.inflateRawSync(rawData, { maxOutputLength: maxBytes }).toString('utf-8');
    } catch {
      return null;
    }
  }

  return null;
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
      const vehicles: CarPackVehicleInfo[] = [];
      let inflatedCount = 0;

      for (const [lowerKey, key] of vehicleKeys.entries()) {
        let name = formatReadableName(key) || key;
        let brand = '';

        const infoEntry = vehicleInfoEntries.get(lowerKey);
        if (infoEntry && inflatedCount < MAX_VEHICLE_INFO_FILES) {
          inflatedCount += 1;
          const infoText = inflateSmallEntryText(
            fd,
            stat.size,
            infoEntry,
            MAX_VEHICLE_INFO_JSON_BYTES
          );
          if (infoText) {
            const parsed = parseRelaxedInfoJson(infoText);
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
  const isJapanCarPack = isJapanPackMatch(zipName, title);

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
    if (a.isJapanCarPack !== b.isJapanCarPack) {
      return a.isJapanCarPack ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });
}

function copyFileAtomic(sourcePath: string, destPath: string): void {
  const srcResolved = path.resolve(sourcePath);
  const dstResolved = path.resolve(destPath);
  if (srcResolved.toLowerCase() === dstResolved.toLowerCase()) {
    return;
  }

  fs.mkdirSync(path.dirname(dstResolved), { recursive: true });
  const tmpPath = `${dstResolved}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.copyFileSync(srcResolved, tmpPath);
    fs.renameSync(tmpPath, dstResolved);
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

function extractNestedZipEntryToFile(
  srcFd: number,
  fileSize: number,
  entry: CentralDirEntry,
  destPath: string,
  remainingTotalBudget: number
): number {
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

  if (entry.compressionMethod === 0) {
    // Stored (uncompressed): stream in 4 MB chunks directly to disk
    let dstFd: number | null = null;
    try {
      dstFd = fs.openSync(destPath, 'w');
      const chunk = Buffer.alloc(Math.min(STREAM_CHUNK_BYTES, Math.max(1, entry.compressedSize)));
      let remaining = entry.compressedSize;
      let readOffset = dataOffset;
      let totalWritten = 0;

      while (remaining > 0) {
        const toRead = Math.min(chunk.length, remaining);
        const bytesRead = fs.readSync(srcFd, chunk, 0, toRead, readOffset);
        if (bytesRead <= 0) {
          throw new Error(`Leitura inesperada ao extrair "${entry.normalizedName}".`);
        }
        totalWritten += bytesRead;
        if (totalWritten > entryCap) {
          throw new Error(
            `Ficheiro interno "${entry.normalizedName}" excedeu o limite seguro de extração.`
          );
        }
        fs.writeSync(dstFd, chunk, 0, bytesRead);
        readOffset += bytesRead;
        remaining -= bytesRead;
      }

      return totalWritten;
    } finally {
      if (dstFd !== null) {
        try {
          fs.closeSync(dstFd);
        } catch {
          // Ignore
        }
      }
    }
  }

  if (entry.compressionMethod === 8) {
    // Deflate: bounded strictly by maxOutputLength anti-Zip-Bomb cap
    const compressedBuf = readExact(srcFd, entry.compressedSize, dataOffset);
    const inflated = zlib.inflateRawSync(compressedBuf, { maxOutputLength: entryCap });
    fs.writeFileSync(destPath, inflated);
    return inflated.length;
  }

  throw new Error(
    `Método de compressão ZIP não suportado (${entry.compressionMethod}) em "${entry.normalizedName}".`
  );
}

interface SingleInstallOutcome {
  pack?: InstalledCarPackInfo;
  copiedTargets: string[];
  warnings: string[];
  beamngRunningBlocked: boolean;
}

function installValidatedCarPackFile(
  sourceFilePath: string,
  safeZipName: string,
  vehicles: CarPackVehicleInfo[],
  paths: AppPaths,
  beamngRunning: boolean
): SingleInstallOutcome {
  const copiedTargets: string[] = [];
  const warnings: string[] = [];
  let inServerClient = false;
  let inBeamngMods = false;
  let beamngRunningBlocked = false;

  const serverExe = (paths?.beammpServerExe || '').trim();
  const userDir = (paths?.beamngUserDir || '').trim();

  if (serverExe) {
    try {
      const serverClientDir = path.join(path.dirname(serverExe), 'Resources', 'Client');
      const destPath = path.join(serverClientDir, safeZipName);
      copyFileAtomic(sourceFilePath, destPath);
      inServerClient = true;
      copiedTargets.push(destPath);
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
        copyFileAtomic(sourceFilePath, destPath);
        inBeamngMods = true;
        copiedTargets.push(destPath);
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
  pack.isJapanCarPack = isJapanPackMatch(safeZipName, pack.title);

  return {
    pack,
    copiedTargets,
    warnings,
    beamngRunningBlocked,
  };
}

/**
 * Validates and installs a Car Pack `.zip` (either a single BeamNG car pack or a Modland
 * bundle containing nested car `.zip`s) atomically into `<BeamNGUserDir>/mods/` and
 * `<ServerDir>/Resources/Client/`.
 */
export function importCarPackZip(sourceZipPath: string, paths: AppPaths): ImportCarPackResult {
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

    const outcome = installValidatedCarPackFile(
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
        const extractedSize = extractNestedZipEntryToFile(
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

      const outcome = installValidatedCarPackFile(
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
  isMap: boolean;
  isNoHesi: boolean;
} {
  let fd: number | null = null;
  try {
    const stat = fs.statSync(zipPath);
    if (!stat.isFile()) return { isMap: false, isNoHesi: false };
    fd = fs.openSync(zipPath, 'r');
    const cd = readZipCentralDirectory(fd, stat.size);
    if (!cd.ok) return { isMap: false, isNoHesi: false };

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
    return { isMap, isNoHesi };
  } catch {
    return { isMap: false, isNoHesi: false };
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
