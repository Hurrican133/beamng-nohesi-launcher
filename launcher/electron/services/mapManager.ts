import AdmZip from 'adm-zip';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type {
  AppPaths,
  ImportMapResult,
  InstalledMapInfo,
  SpawnPointInfo,
} from '../../src/types/ipc';

const LEVEL_INFO_REGEX = /^levels\/([^/]+)\/info\.json$/i;
const SHUTOKO_REGEX = /shuto|shutoko|c1|tokyo|wangan|srp/i;
const ADM_ZIP_MAX_BYTES = 128 * 1024 * 1024; // 128 MB threshold before switching to streaming CD reader
const MAX_CENTRAL_DIR_BYTES = 64 * 1024 * 1024;
const MAX_INFO_JSON_BYTES = 16 * 1024 * 1024;

const EOCD_SIG = 0x06054b50;
const ZIP64_LOCATOR_SIG = 0x07064b50;
const ZIP64_EOCD_SIG = 0x06064b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;

const scanCache = new Map<string, InstalledMapInfo | null>();
const MAX_CACHE_ENTRIES = 500;

interface ExtractedLevelInfo {
  id: string;
  infoText: string;
}

function normalizeZipEntryName(entryName: string): string {
  return String(entryName ?? '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function formatReadableName(raw: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.replace(/\b([a-z0-9]+)/gi, (word) => {
    if (word.length <= 2 && /^[a-z]\d$/i.test(word)) {
      return word.toUpperCase();
    }
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
}

function isLocalizationKey(value: string): boolean {
  return /^levels\.[^.\s]+\./i.test(value.trim());
}

function resolveSpawnTitle(sp: Record<string, unknown>, objectname: string): string {
  const rawTitle = typeof sp.title === 'string' ? sp.title.trim() : '';
  if (rawTitle && !isLocalizationKey(rawTitle)) {
    return rawTitle;
  }

  const rawTranslation = typeof sp.translationId === 'string' ? sp.translationId.trim() : '';
  if (rawTranslation) {
    if (isLocalizationKey(rawTranslation)) {
      const lastSeg = rawTranslation.split('.').pop() || '';
      const formatted = formatReadableName(lastSeg);
      if (formatted) return formatted;
    } else {
      return rawTranslation;
    }
  }

  if (rawTitle) {
    const lastSeg = rawTitle.split('.').pop() || '';
    const formatted = formatReadableName(lastSeg);
    if (formatted) return formatted;
  }

  return objectname;
}

/**
 * Strips comments and trailing commas outside quoted strings so BeamNG's relaxed
 * `info.json` files (including BOM and trailing commas) parse cleanly.
 */
function sanitizeRelaxedJson(input: string): string {
  // Pass 1: strip // and /* */ comments while preserving string literals
  let noComments = '';
  let inString = false;
  let escaped = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (inString) {
      noComments += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      noComments += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < input.length && input[i] !== '\n' && input[i] !== '\r') {
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      continue;
    }

    noComments += ch;
    i += 1;
  }

  // Pass 2: strip trailing commas before `}` or `]` outside string literals
  let out = '';
  inString = false;
  escaped = false;

  for (let j = 0; j < noComments.length; j += 1) {
    const ch = noComments[j];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === ',') {
      let k = j + 1;
      while (k < noComments.length && /\s/.test(noComments[k])) {
        k += 1;
      }
      if (noComments[k] === '}' || noComments[k] === ']') {
        continue;
      }
    }

    out += ch;
  }

  return out;
}

export function parseRelaxedInfoJson(rawText: string): Record<string, unknown> | null {
  const withoutBom = String(rawText ?? '').replace(/^\uFEFF/, '').trim();
  if (!withoutBom) return null;

  try {
    const parsed = JSON.parse(withoutBom);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall back to relaxed sanitizer
  }

  try {
    const sanitized = sanitizeRelaxedJson(withoutBom);
    const parsed = JSON.parse(sanitized);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }

  return null;
}

function readExact(fd: number, size: number, position: number): Buffer {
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
 * Reads only the ZIP Central Directory (supporting ZIP64) and inflates `levels/<id>/info.json`
 * directly from disk without loading multi-GB map archives (such as Shutoko Expressway) into RAM.
 */
export function extractLevelInfoStreaming(zipPath: string): ExtractedLevelInfo | null {
  const stat = fs.statSync(zipPath);
  const fileSize = stat.size;
  if (fileSize < 22) return null;

  const fd = fs.openSync(zipPath, 'r');
  try {
    const tailSize = Math.min(fileSize, 65536 + 22);
    const tailStart = fileSize - tailSize;
    const tail = readExact(fd, tailSize, tailStart);

    let eocdPos = -1;
    for (let i = tail.length - 22; i >= 0; i -= 1) {
      if (tail.readUInt32LE(i) === EOCD_SIG) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos === -1) return null;

    let cdSize = tail.readUInt32LE(eocdPos + 12);
    let cdOffset = tail.readUInt32LE(eocdPos + 16);

    // Check ZIP64 EOCD Locator right before EOCD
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
      return null;
    }

    const cdBuf = readExact(fd, cdSize, cdOffset);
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
      const normalized = normalizeZipEntryName(rawName);
      const match = normalized.match(LEVEL_INFO_REGEX);

      if (match?.[1]) {
        // Parse ZIP64 extra field if needed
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
          compressedSize > MAX_INFO_JSON_BYTES ||
          localHeaderOffset < 0 ||
          localHeaderOffset + 30 > fileSize
        ) {
          return { id: match[1], infoText: '' };
        }

        const locBuf = readExact(fd, 30, localHeaderOffset);
        if (locBuf.length < 30 || locBuf.readUInt32LE(0) !== LOC_SIG) {
          return { id: match[1], infoText: '' };
        }

        const lfNameLen = locBuf.readUInt16LE(26);
        const lfExtraLen = locBuf.readUInt16LE(28);
        const dataOffset = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
        if (dataOffset + compressedSize > fileSize) {
          return { id: match[1], infoText: '' };
        }

        const rawData = readExact(fd, compressedSize, dataOffset);
        let infoText = '';
        if (compressionMethod === 0) {
          infoText = rawData.toString('utf-8');
        } else if (compressionMethod === 8) {
          infoText = zlib.inflateRawSync(rawData).toString('utf-8');
        }

        return { id: match[1], infoText };
      }

      pos = nextPos;
    }

    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function extractLevelInfoWithAdmZip(zipPath: string): ExtractedLevelInfo | null {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const normalized = normalizeZipEntryName(entry.entryName);
    const match = normalized.match(LEVEL_INFO_REGEX);
    if (match?.[1]) {
      let infoText = '';
      try {
        infoText = entry.getData().toString('utf-8');
      } catch {
        infoText = '';
      }
      return { id: match[1], infoText };
    }
  }

  return null;
}

function buildInstalledMapInfo(
  zipPath: string,
  extracted: ExtractedLevelInfo
): InstalledMapInfo {
  const id = extracted.id;
  const zipName = path.basename(zipPath);
  const sourcePath = path.resolve(zipPath);
  const levelPath = `/levels/${id}/info.json`;

  const parsed = parseRelaxedInfoJson(extracted.infoText);

  const rawTitle = typeof parsed?.title === 'string' ? parsed.title.trim() : '';
  const title =
    rawTitle && !isLocalizationKey(rawTitle) ? rawTitle : formatReadableName(id) || id;

  const defaultSpawnPointName =
    typeof parsed?.defaultSpawnPointName === 'string'
      ? parsed.defaultSpawnPointName.trim()
      : '';

  const spawnPoints: SpawnPointInfo[] = [];
  const seenSpawnIds = new Set<string>();

  if (Array.isArray(parsed?.spawnPoints)) {
    for (const item of parsed.spawnPoints) {
      if (!item || typeof item !== 'object') continue;
      const sp = item as Record<string, unknown>;
      const objectname = typeof sp.objectname === 'string' ? sp.objectname.trim() : '';
      if (!objectname) continue;
      const key = objectname.toLowerCase();
      if (seenSpawnIds.has(key)) continue;
      seenSpawnIds.add(key);
      spawnPoints.push({
        objectname,
        title: resolveSpawnTitle(sp, objectname),
      });
    }
  }

  if (defaultSpawnPointName) {
    const defKey = defaultSpawnPointName.toLowerCase();
    const existingIdx = spawnPoints.findIndex((sp) => sp.objectname.toLowerCase() === defKey);
    if (existingIdx > 0) {
      const [defSp] = spawnPoints.splice(existingIdx, 1);
      spawnPoints.unshift(defSp);
    } else if (existingIdx === -1) {
      spawnPoints.unshift({
        objectname: defaultSpawnPointName,
        title: formatReadableName(defaultSpawnPointName) || defaultSpawnPointName,
      });
    }
  }

  const isShutoko =
    SHUTOKO_REGEX.test(id) || SHUTOKO_REGEX.test(title) || SHUTOKO_REGEX.test(zipName);

  return {
    id,
    title,
    levelPath,
    zipName,
    sourcePath,
    inServerClient: false,
    inBeamngMods: false,
    isShutoko,
    spawnPoints,
  };
}

/**
 * Pure testable helper: inspects a BeamNG map `.zip`, locates `levels/<id>/info.json`,
 * extracts title & spawn points, and detects Shutoko Expressway variants.
 */
export function inspectMapZip(zipPath: string): {
  ok: boolean;
  map?: InstalledMapInfo;
  error?: string;
} {
  const trimmed = (zipPath || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Caminho do ficheiro .zip vazio.' };
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(trimmed);
  } catch {
    return { ok: false, error: `Ficheiro .zip não encontrado: ${trimmed}` };
  }

  if (!stat.isFile()) {
    return { ok: false, error: 'O caminho selecionado não é um ficheiro .zip válido.' };
  }

  if (!trimmed.toLowerCase().endsWith('.zip')) {
    return { ok: false, error: 'Seleciona um ficheiro de mapa com extensão .zip.' };
  }

  try {
    const extracted =
      stat.size <= ADM_ZIP_MAX_BYTES
        ? extractLevelInfoWithAdmZip(trimmed)
        : extractLevelInfoStreaming(trimmed);

    if (!extracted) {
      return {
        ok: false,
        error:
          'Este ficheiro .zip não contém um mapa válido do BeamNG (levels/<mapa>/info.json não encontrado).',
      };
    }

    const map = buildInstalledMapInfo(trimmed, extracted);
    return { ok: true, map };
  } catch (err) {
    return {
      ok: false,
      error: `Não foi possível ler o ficheiro .zip: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}

function inspectZipCached(zipPath: string): InstalledMapInfo | null {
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
          spawnPoints: cached.spawnPoints.map((sp) => ({ ...sp })),
        }
      : null;
  }

  const res = inspectMapZip(resolved);
  const value = res.ok && res.map ? res.map : null;

  if (scanCache.size >= MAX_CACHE_ENTRIES) {
    scanCache.clear();
  }
  scanCache.set(cacheKey, value);

  return value
    ? {
        ...value,
        spawnPoints: value.spawnPoints.map((sp) => ({ ...sp })),
      }
    : null;
}

function scanDirectoryForMaps(
  dirPath: string,
  target: 'server' | 'solo',
  byLevelPath: Map<string, InstalledMapInfo>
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
    if (lowerName === 'nohesi.zip') continue;

    const fullPath = path.join(dirPath, entry.name);
    const map = inspectZipCached(fullPath);
    if (!map) continue;

    const key = map.levelPath.toLowerCase();
    const existing = byLevelPath.get(key);
    if (existing) {
      if (target === 'server') existing.inServerClient = true;
      if (target === 'solo') existing.inBeamngMods = true;
      if (existing.spawnPoints.length === 0 && map.spawnPoints.length > 0) {
        existing.spawnPoints = map.spawnPoints;
      }
      if (!existing.isShutoko && map.isShutoko) {
        existing.isShutoko = true;
      }
    } else {
      byLevelPath.set(key, {
        ...map,
        inServerClient: target === 'server',
        inBeamngMods: target === 'solo',
      });
    }
  }
}

/**
 * Scans `<ServerDir>/Resources/Client/*.zip` and `<BeamNGUserDir>/mods/*.zip` for valid
 * BeamNG maps (`levels/<id>/info.json`), deduplicating by `levelPath`.
 */
export function scanInstalledMaps(paths: AppPaths): InstalledMapInfo[] {
  const byLevelPath = new Map<string, InstalledMapInfo>();

  const serverExe = (paths?.beammpServerExe || '').trim();
  if (serverExe) {
    const serverClientDir = path.join(path.dirname(serverExe), 'Resources', 'Client');
    scanDirectoryForMaps(serverClientDir, 'server', byLevelPath);
  }

  const userDir = (paths?.beamngUserDir || '').trim();
  if (userDir) {
    const modsDir = path.join(userDir, 'mods');
    scanDirectoryForMaps(modsDir, 'solo', byLevelPath);
  }

  return Array.from(byLevelPath.values()).sort((a, b) => {
    if (a.isShutoko !== b.isShutoko) {
      return a.isShutoko ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });
}

function invalidateCacheForPath(filePath: string): void {
  const prefix = `${path.resolve(filePath).toLowerCase()}|`;
  for (const key of Array.from(scanCache.keys())) {
    if (key.startsWith(prefix)) {
      scanCache.delete(key);
    }
  }
}

/**
 * Validates a map `.zip` via `inspectMapZip` and copies it into both
 * `<ServerDir>/Resources/Client/<basename>` and `<BeamNGUserDir>/mods/<basename>`.
 */
export function importMapZip(zipPath: string, paths: AppPaths): ImportMapResult {
  const inspected = inspectMapZip(zipPath);
  if (!inspected.ok || !inspected.map) {
    return {
      ok: false,
      copiedTargets: [],
      warnings: [],
      error:
        inspected.error ||
        'O ficheiro .zip não contém um mapa válido do BeamNG (levels/<mapa>/info.json).',
    };
  }

  const sourceResolved = path.resolve(zipPath.trim());
  const zipName = path.basename(sourceResolved);
  const copiedTargets: string[] = [];
  const warnings: string[] = [];
  let inServerClient = false;
  let inBeamngMods = false;

  const serverExe = (paths?.beammpServerExe || '').trim();
  const userDir = (paths?.beamngUserDir || '').trim();

  if (!serverExe && !userDir) {
    return {
      ok: false,
      map: inspected.map,
      copiedTargets: [],
      warnings: [],
      error:
        'Configura primeiro a pasta de utilizador do BeamNG ou o BeamMP-Server.exe em Setup & Mod antes de importar um mapa.',
    };
  }

  if (serverExe) {
    try {
      const serverClientDir = path.join(path.dirname(serverExe), 'Resources', 'Client');
      fs.mkdirSync(serverClientDir, { recursive: true });
      const destPath = path.join(serverClientDir, zipName);
      if (path.resolve(destPath).toLowerCase() !== sourceResolved.toLowerCase()) {
        fs.copyFileSync(sourceResolved, destPath);
        invalidateCacheForPath(destPath);
      }
      inServerClient = true;
      copiedTargets.push(destPath);
    } catch (err) {
      warnings.push(
        `Falha ao copiar mapa para Resources/Client: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  } else {
    warnings.push(
      'BeamMP-Server.exe não configurado — mapa não foi copiado para o servidor (apenas Modo Solo).'
    );
  }

  if (userDir) {
    try {
      const modsDir = path.join(userDir, 'mods');
      fs.mkdirSync(modsDir, { recursive: true });
      const destPath = path.join(modsDir, zipName);
      if (path.resolve(destPath).toLowerCase() !== sourceResolved.toLowerCase()) {
        fs.copyFileSync(sourceResolved, destPath);
        invalidateCacheForPath(destPath);
      }
      inBeamngMods = true;
      copiedTargets.push(destPath);
    } catch (err) {
      warnings.push(
        `Falha ao copiar mapa para mods/ do BeamNG: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  } else {
    warnings.push(
      'Pasta de utilizador do BeamNG não configurada — mapa não foi copiado para o Modo Solo.'
    );
  }

  if (copiedTargets.length === 0) {
    return {
      ok: false,
      map: inspected.map,
      copiedTargets,
      warnings,
      error: warnings[0] || 'Não foi possível copiar o mapa para nenhuma pasta de destino.',
    };
  }

  return {
    ok: true,
    map: {
      ...inspected.map,
      inServerClient,
      inBeamngMods,
    },
    copiedTargets,
    warnings,
  };
}
