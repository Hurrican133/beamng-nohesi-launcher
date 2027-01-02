import dns from 'dns';
import { EventEmitter } from 'events';
import fs from 'fs';
import http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import type {
  AppPaths,
  ImportMapResult,
  InstalledMapInfo,
  MapInstallState,
  RemoveMapResult,
  SpawnPointInfo,
} from '../../src/types/ipc';
import {
  activateModsInBeamngDb,
  guardWindowsReservedName,
  isBeamMPServerRunning,
  isBeamNGRunning,
  isPrivateOrNonPublicIp,
  isPublicHttpsUrl,
} from './detector';

export const SHUTOKO_OFFICIAL_URL =
  'https://www.beamng.com/threads/tokyos-shuto-expressway-metropolitan-expressway.61259/';

const LEVEL_INFO_REGEX = /^levels\/([A-Za-z0-9_-]+)\/info\.json$/i;
const NOHESI_MOD_REGEX = /^lua\/ge\/extensions\/nohesi\//i;
const BEAMMP_ZIP_REGEX = /^beammp.*\.zip$/i;
const SHUTOKO_REGEX = /shuto|shutoko|c1|tokyo|wangan|srp/i;
const ALLOWED_GITHUB_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
  'codeload.github.com',
]);
const MAX_CENTRAL_DIR_BYTES = 64 * 1024 * 1024;
const MAX_INFO_JSON_BYTES = 16 * 1024 * 1024;
const MAX_JSON_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_MAP_DOWNLOAD_BYTES = 3 * 1024 * 1024 * 1024; // 3 GB cap
const MIN_SHUTOKO_ZIP_BYTES = 100 * 1024; // 100 KB
const MAX_NON_MATCHING_ZIPS = 10;
const USER_AGENT = 'BeamNG-NoHesi-Launcher';
const MAX_REDIRECTS = 10;
const GITHUB_LOOKUP_TIMEOUT_MS = 5_000;
const DOWNLOAD_IDLE_TIMEOUT_MS = 30_000;
const PROGRESS_THROTTLE_MS = 120;
const DEFAULT_WATCH_POLL_MS = 2_500;
const DEFAULT_WATCH_MAX_MS = 20 * 60 * 1000; // 20 minutes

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

interface StreamingMapInspectResult {
  extracted: ExtractedLevelInfo | null;
  securityError?: string;
  corruptError?: string;
}

function isProtectedMapZipName(zipName: string): boolean {
  const lower = path.basename(String(zipName ?? '')).toLowerCase();
  return lower === 'nohesi.zip' || BEAMMP_ZIP_REGEX.test(lower);
}

function hasZipEntryPathTraversal(rawName: string): boolean {
  if (rawName.includes('\0')) return true;
  if (/^[A-Za-z]:/.test(rawName)) return true;
  if (rawName.includes(':')) return true;
  const slashNormalized = rawName.replace(/\\/g, '/');
  if (slashNormalized.startsWith('/')) return true;
  const segments = slashNormalized.split('/');
  return segments.some((seg) => seg === '..');
}

function isTrustedGitHubHttpsUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_GITHUB_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

const safePublicDnsLookup: NonNullable<https.RequestOptions['lookup']> = (
  hostname,
  options,
  callback
) => {
  const opts = typeof options === 'number' ? { family: options } : options || {};
  const wantAll = Boolean((opts as dns.LookupAllOptions).all);

  dns.lookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) {
      (callback as (e: NodeJS.ErrnoException | null, addr?: unknown, fam?: number) => void)(err);
      return;
    }
    const list = Array.isArray(addresses) ? addresses : [];
    if (list.length === 0) {
      (callback as (e: Error) => void)(new Error(`Falha ao resolver DNS para ${hostname}.`));
      return;
    }
    for (const item of list) {
      if (isPrivateOrNonPublicIp(item.address)) {
        (callback as (e: Error) => void)(
          new Error(
            `Ligação bloqueada por segurança (SSRF): "${hostname}" resolve para um endereço interno/privado (${item.address}).`
          )
        );
        return;
      }
    }
    if (wantAll) {
      (callback as (e: null, addrs: dns.LookupAddress[]) => void)(null, list);
    } else {
      (callback as (e: null, addr: string, family: number) => void)(
        null,
        list[0].address,
        list[0].family
      );
    }
  });
};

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

function inspectLevelInfoStreamingInternal(zipPath: string): StreamingMapInspectResult {
  const stat = fs.statSync(zipPath);
  const fileSize = stat.size;
  if (fileSize < 22) return { extracted: null };

  const fd = fs.openSync(zipPath, 'r');
  try {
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
    if (eocdPos === -1) return { extracted: null };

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
      return { extracted: null };
    }

    const cdBuf = readExact(fd, cdSize, cdOffset);
    if (cdBuf.length !== cdSize) {
      return {
        extracted: null,
        corruptError: 'Ficheiro .zip corrompido ou truncado (diretório central incompleto).',
      };
    }
    let pos = 0;

    let matchedLevel: {
      id: string;
      compressionMethod: number;
      compressedSize: number;
      uncompressedSize: number;
      localHeaderOffset: number;
    } | null = null;
    let firstFileEntry: {
      compressionMethod: number;
      compressedSize: number;
      uncompressedSize: number;
      localHeaderOffset: number;
    } | null = null;

    // Walk EVERY Central Directory entry to enforce path traversal, NoHesi shadowing, and bounds checks
    while (pos < cdBuf.length) {
      if (pos + 46 > cdBuf.length || cdBuf.readUInt32LE(pos) !== CEN_SIG) {
        return {
          extracted: null,
          corruptError: 'Ficheiro .zip corrompido ou truncado (assinatura de diretório central inválida).',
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
          extracted: null,
          corruptError: 'Ficheiro .zip corrompido ou truncado (registo central incompleto).',
        };
      }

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
          extracted: null,
          corruptError: 'Ficheiro .zip corrompido ou truncado (entrada fora dos limites do ficheiro).',
        };
      }

      const rawName = cdBuf.subarray(nameStart, nameEnd).toString('utf-8');
      if (hasZipEntryPathTraversal(rawName)) {
        return {
          extracted: null,
          securityError:
            'Ficheiro .zip rejeitado por segurança: contém caminhos inválidos (path traversal / drive / ADS).',
        };
      }

      const normalized = normalizeZipEntryName(rawName);
      if (NOHESI_MOD_REGEX.test(normalized)) {
        return {
          extracted: null,
          securityError:
            'Este ficheiro .zip contém extensões do mod NoHesi (lua/ge/extensions/nohesi/) e não pode ser importado como mapa.',
        };
      }

      if (!normalized.endsWith('/')) {
        if (!firstFileEntry) {
          firstFileEntry = {
            compressionMethod,
            compressedSize,
            uncompressedSize,
            localHeaderOffset,
          };
        }
        if (!matchedLevel) {
          const match = normalized.match(LEVEL_INFO_REGEX);
          if (match?.[1]) {
            matchedLevel = {
              id: match[1],
              compressionMethod,
              compressedSize,
              uncompressedSize,
              localHeaderOffset,
            };
          }
        }
      }

      pos = nextPos;
    }

    if (!matchedLevel) {
      return { extracted: null };
    }

    // Spot-check first file entry local header + payload bounds if distinct from info.json
    if (firstFileEntry && firstFileEntry.localHeaderOffset !== matchedLevel.localHeaderOffset) {
      const firstLoc = readExact(fd, 30, firstFileEntry.localHeaderOffset);
      if (firstLoc.length < 30 || firstLoc.readUInt32LE(0) !== LOC_SIG) {
        return {
          extracted: null,
          corruptError:
            'Ficheiro .zip corrompido: assinatura de cabeçalho local (LOC_SIG) inválida.',
        };
      }
      const fNameLen = firstLoc.readUInt16LE(26);
      const fExtraLen = firstLoc.readUInt16LE(28);
      const fDataOffset = firstFileEntry.localHeaderOffset + 30 + fNameLen + fExtraLen;
      if (fDataOffset < 0 || fDataOffset + firstFileEntry.compressedSize > fileSize) {
        return {
          extracted: null,
          corruptError:
            'Ficheiro .zip corrompido ou truncado: dados de entrada fora dos limites do ficheiro.',
        };
      }
    }

    const { id, compressionMethod, compressedSize, uncompressedSize, localHeaderOffset } =
      matchedLevel;

    if (
      !Number.isFinite(uncompressedSize) ||
      !Number.isFinite(compressedSize) ||
      uncompressedSize < 0 ||
      compressedSize < 0 ||
      uncompressedSize > MAX_INFO_JSON_BYTES ||
      compressedSize > MAX_INFO_JSON_BYTES ||
      localHeaderOffset < 0 ||
      localHeaderOffset + 30 > fileSize
    ) {
      return {
        extracted: null,
        corruptError: 'Ficheiro .zip corrompido: metadados de info.json inválidos ou fora dos limites.',
      };
    }

    const locBuf = readExact(fd, 30, localHeaderOffset);
    if (locBuf.length < 30 || locBuf.readUInt32LE(0) !== LOC_SIG) {
      return {
        extracted: null,
        corruptError:
          'Ficheiro .zip corrompido: assinatura local (LOC_SIG) inválida em levels/<mapa>/info.json.',
      };
    }

    const lfNameLen = locBuf.readUInt16LE(26);
    const lfExtraLen = locBuf.readUInt16LE(28);
    const dataOffset = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
    if (dataOffset < 0 || dataOffset + compressedSize > fileSize) {
      return {
        extracted: null,
        corruptError:
          'Ficheiro .zip corrompido ou truncado: payload de levels/<mapa>/info.json fora dos limites.',
      };
    }

    const rawData = readExact(fd, compressedSize, dataOffset);
    if (rawData.length !== compressedSize) {
      return {
        extracted: null,
        corruptError:
          'Ficheiro .zip truncado: leitura incompleta dos dados de levels/<mapa>/info.json.',
      };
    }

    let infoText = '';
    if (compressionMethod === 0) {
      if (rawData.length > MAX_INFO_JSON_BYTES) {
        return {
          extracted: null,
          corruptError: 'Ficheiro .zip rejeitado: info.json excede o tamanho máximo permitido.',
        };
      }
      infoText = rawData.toString('utf-8');
    } else if (compressionMethod === 8) {
      try {
        infoText = zlib
          .inflateRawSync(rawData, { maxOutputLength: MAX_INFO_JSON_BYTES })
          .toString('utf-8');
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        return {
          extracted: null,
          corruptError:
            code === 'ERR_BUFFER_TOO_LARGE'
              ? 'Ficheiro .zip rejeitado: info.json descomprimido excede o tamanho máximo permitido.'
              : 'Ficheiro .zip corrompido ou truncado: falha ao descomprimir levels/<mapa>/info.json.',
        };
      }
    } else {
      return {
        extracted: null,
        corruptError: `Ficheiro .zip corrompido ou método de compressão não suportado (${compressionMethod}).`,
      };
    }

    return { extracted: { id, infoText } };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Reads only the ZIP Central Directory (supporting ZIP64) and inflates `levels/<id>/info.json`
 * directly from disk without loading multi-GB map archives into RAM, while validating every
 * entry against path traversal and NoHesi mod shadowing.
 */
export function extractLevelInfoStreaming(zipPath: string): ExtractedLevelInfo | null {
  return inspectLevelInfoStreamingInternal(zipPath).extracted;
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

  if (isProtectedMapZipName(trimmed)) {
    return {
      ok: false,
      error:
        'Os ficheiros NoHesi.zip e BeamMP*.zip são reservados e não podem ser importados como mapa.',
    };
  }

  try {
    const inspected = inspectLevelInfoStreamingInternal(trimmed);
    if (inspected.securityError) {
      return { ok: false, error: inspected.securityError };
    }
    if (inspected.corruptError) {
      return { ok: false, error: inspected.corruptError };
    }
    if (!inspected.extracted) {
      return {
        ok: false,
        error:
          'Este ficheiro .zip não contém um mapa válido do BeamNG (levels/<mapa>/info.json não encontrado).',
      };
    }

    const map = buildInstalledMapInfo(trimmed, inspected.extracted);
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
    if (isProtectedMapZipName(entry.name)) continue;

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
 * Removes stale or timestamped `.zip` copies in `<ServerDir>/Resources/Client` and
 * `<BeamNGUserDir>/mods` that contain the same map `id` (excluding `keepFileName`
 * and `nohesi.zip`). Prevents multi-GB duplicate map accumulation on reinstalls.
 */
export function removeStaleMapCopiesForId(
  mapId: string,
  keepFileName: string,
  paths: AppPaths
): number {
  const cleanId = String(mapId ?? '').trim().toLowerCase();
  if (!cleanId) return 0;
  const keepLower = path.basename(String(keepFileName ?? '')).toLowerCase();

  const targetDirs: string[] = [];
  const serverExe = (paths?.beammpServerExe || '').trim();
  if (serverExe) {
    targetDirs.push(path.join(path.dirname(serverExe), 'Resources', 'Client'));
  }
  const userDir = (paths?.beamngUserDir || '').trim();
  if (userDir) {
    targetDirs.push(path.join(userDir, 'mods'));
  }

  let removedCount = 0;
  for (const dirPath of targetDirs) {
    let entries: fs.Dirent[];
    try {
      if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
        continue;
      }
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const lowerName = entry.name.toLowerCase();
      if (!lowerName.endsWith('.zip')) continue;
      if (isProtectedMapZipName(entry.name)) continue;
      if (keepLower && lowerName === keepLower) continue;

      const fullPath = path.join(dirPath, entry.name);
      const inspected = inspectZipCached(fullPath);
      if (inspected && inspected.id.toLowerCase() === cleanId) {
        try {
          fs.unlinkSync(fullPath);
          invalidateCacheForPath(fullPath);
          removedCount += 1;
        } catch {
          // Best-effort cleanup; ignore locked files
        }
      }
    }
  }

  return removedCount;
}

async function copyMapFileAtomic(sourcePath: string, destPath: string): Promise<void> {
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
      // ignore temp cleanup failure
    }
    throw err;
  }
}

/**
 * Validates a map `.zip` via `inspectMapZip` and copies it atomically (off the main thread)
 * into `<ServerDir>/Resources/Client/<basename>` and `<BeamNGUserDir>/mods/<basename>`.
 * Guards `mods/` against overwriting while BeamNG.drive is running.
 */
export async function importMapZip(zipPath: string, paths: AppPaths): Promise<ImportMapResult> {
  const candidateBase = path.basename((zipPath || '').trim());
  if (isProtectedMapZipName(candidateBase)) {
    return {
      ok: false,
      copiedTargets: [],
      warnings: [],
      error:
        'Os ficheiros NoHesi.zip e BeamMP*.zip são reservados e não podem ser importados como mapa.',
    };
  }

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
  const zipName = sanitizeZipFileName(path.basename(sourceResolved), 'custom_map.zip');
  if (isProtectedMapZipName(zipName)) {
    return {
      ok: false,
      copiedTargets: [],
      warnings: [],
      error: 'Nome de ficheiro reservado não permitido para mapa.',
    };
  }
  const copiedTargets: string[] = [];
  const warnings: string[] = [];
  let inServerClient = false;
  let inBeamngMods = false;
  let beamngRunningBlocked = false;
  let serverRunningBlocked = false;

  const serverExe = (paths?.beammpServerExe || '').trim();
  const userDir = (paths?.beamngUserDir || '').trim();
  const serverRunning = serverExe ? isBeamMPServerRunning() : false;
  const beamngRunning = userDir ? isBeamNGRunning() : false;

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
    if (serverRunning) {
      serverRunningBlocked = true;
      warnings.push(
        'BeamMP-Server está em execução — para o servidor antes de copiar ou atualizar o mapa em Resources/Client/.'
      );
    } else {
      try {
        const serverClientDir = path.join(path.dirname(serverExe), 'Resources', 'Client');
        const destPath = path.join(serverClientDir, zipName);
        await copyMapFileAtomic(sourceResolved, destPath);
        inServerClient = true;
        copiedTargets.push(destPath);
      } catch (err) {
        warnings.push(
          `Falha ao copiar mapa para Resources/Client: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }
  } else {
    warnings.push(
      'BeamMP-Server.exe não configurado — mapa não foi copiado para o servidor (apenas Modo Solo).'
    );
  }

  if (userDir) {
    if (beamngRunning) {
      beamngRunningBlocked = true;
      warnings.push(
        'BeamNG.drive está aberto — fecha o jogo antes de copiar o mapa para mods/ (Modo Solo) para evitar erros ou corrupção.'
      );
    } else {
      try {
        const modsDir = path.join(userDir, 'mods');
        const destPath = path.join(modsDir, zipName);
        await copyMapFileAtomic(sourceResolved, destPath);
        inBeamngMods = true;
        copiedTargets.push(destPath);
      } catch (err) {
        warnings.push(
          `Falha ao copiar mapa para mods/ do BeamNG: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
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
      error:
        beamngRunningBlocked && serverRunningBlocked
          ? 'Fecha o BeamNG.drive e para o BeamMP-Server antes de instalar este mapa.'
          : beamngRunningBlocked
            ? 'Fecha o BeamNG.drive antes de instalar este mapa em mods/.'
            : serverRunningBlocked
              ? 'Para o BeamMP-Server antes de instalar este mapa em Resources/Client/.'
              : warnings[0] || 'Não foi possível copiar o mapa para nenhuma pasta de destino.',
    };
  }

  // Remove stale/duplicate copies of this same map ID in the directories we safely updated
  removeStaleMapCopiesForId(inspected.map.id, zipName, {
    beamngInstallDir: '',
    beammpLauncherExe: '',
    beammpServerExe: inServerClient ? serverExe : '',
    beamngUserDir: inBeamngMods ? userDir : '',
  });

  // Auto-activate the newly installed map zip in BeamNG mods/db.json (if present)
  if (inBeamngMods && userDir && !beamngRunning) {
    activateModsInBeamngDb(userDir, [zipName]);
  }

  return {
    ok: true,
    map: {
      ...inspected.map,
      zipName,
      inServerClient,
      inBeamngMods,
    },
    copiedTargets,
    warnings,
  };
}

/**
 * Safely removes a custom map `.zip` from both `<BeamNGUserDir>/mods/` and
 * `<ServerDir>/Resources/Client/`. Refuses path traversal, reserved mods (`NoHesi.zip`,
 * `BeamMP*.zip`), non-map archives, and any removal while BeamNG.drive or BeamMP-Server runs.
 */
export function removeMapZip(zipName: string, paths: AppPaths): RemoveMapResult {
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
      error: 'Apenas ficheiros .zip podem ser removidos como mapa.',
    };
  }

  if (isProtectedMapZipName(trimmed)) {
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
      error: 'Fecha o BeamNG.drive antes de remover um mapa.',
    };
  }

  if (isBeamMPServerRunning()) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: 'Para o BeamMP-Server antes de remover um mapa.',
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

    const inspected = inspectLevelInfoStreamingInternal(candidatePath);
    if (inspected.securityError) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error: 'Este ficheiro .zip está protegido ou contém o mod principal NoHesi e não pode ser removido aqui.',
      };
    }
    if (!inspected.extracted) {
      return {
        ok: false,
        removedTargets: [],
        warnings: [],
        error:
          'Este ficheiro .zip não é um mapa BeamNG válido (levels/*/info.json) e não pode ser removido como mapa.',
      };
    }

    verifiedTargets.push(candidatePath);
  }

  if (verifiedTargets.length === 0) {
    return {
      ok: false,
      removedTargets: [],
      warnings: [],
      error: `Mapa "${trimmed}" não encontrado nas pastas do BeamNG ou do Servidor.`,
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

interface DirZipCandidate {
  zipPath: string;
  name: string;
  size: number;
  mtimeMs: number;
  priorityMatch: boolean;
}

function listZipCandidatesInDir(dirPath: string): DirZipCandidate[] {
  const trimmedDir = (dirPath || '').trim();
  if (!trimmedDir) return [];

  let entries: fs.Dirent[];
  try {
    if (!fs.existsSync(trimmedDir) || !fs.statSync(trimmedDir).isDirectory()) {
      return [];
    }
    entries = fs.readdirSync(trimmedDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const matching: DirZipCandidate[] = [];
  const nonMatching: DirZipCandidate[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const lower = entry.name.toLowerCase();
    if (
      !lower.endsWith('.zip') ||
      lower.endsWith('.crdownload') ||
      lower.endsWith('.part') ||
      lower.endsWith('.tmp') ||
      lower === 'nohesi.zip'
    ) {
      continue;
    }

    const fullPath = path.join(trimmedDir, entry.name);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }

    if (!stat.isFile() || stat.size < MIN_SHUTOKO_ZIP_BYTES) {
      continue;
    }

    const candidate: DirZipCandidate = {
      zipPath: fullPath,
      name: entry.name,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      priorityMatch: SHUTOKO_REGEX.test(entry.name),
    };

    if (candidate.priorityMatch) {
      matching.push(candidate);
    } else {
      nonMatching.push(candidate);
    }
  }

  matching.sort((a, b) => b.mtimeMs - a.mtimeMs);
  nonMatching.sort((a, b) => b.mtimeMs - a.mtimeMs);

  return [...matching, ...nonMatching.slice(0, MAX_NON_MATCHING_ZIPS)];
}

/**
 * Pure testable helper: scans top-level `.zip` files in `dirPath` (skipping partial downloads,
 * `NoHesi.zip`, and files < 100 KB), prioritizing Shutoko-like filenames and newest modification
 * times (capping non-matching zips checked to top 10 newest), returning the first valid Shutoko map.
 */
export function findShutokoZipInDir(
  dirPath: string
): { zipPath: string; map: InstalledMapInfo } | null {
  const candidates = listZipCandidatesInDir(dirPath);
  for (const candidate of candidates) {
    const res = inspectMapZip(candidate.zipPath);
    if (res.ok && res.map && res.map.isShutoko === true) {
      return { zipPath: candidate.zipPath, map: res.map };
    }
  }
  return null;
}

/**
 * Pure testable helper: validates a direct map download URL.
 * Accepts empty string (`''`) to clear the custom URL, or a valid public `https://` URL.
 * Rejects `http:`, credentials, loopback, RFC1918, link-local, IPv6 ULA, and malformed URLs (`null`).
 */
export function validateDirectMapUrl(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!isPublicHttpsUrl(trimmed)) return null;

  try {
    return new URL(trimmed).toString();
  } catch {
    return null;
  }
}

function getElectronModule(): typeof import('electron') | null {
  try {
    // Lazy require so mapManager remains unit-testable outside Electron runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('electron') as typeof import('electron');
  } catch {
    return null;
  }
}

function getDefaultDownloadsDir(): string {
  const electron = getElectronModule();
  try {
    if (electron?.app?.getPath) {
      const downloadsPath = electron.app.getPath('downloads');
      if (downloadsPath) return downloadsPath;
    }
  } catch {
    // Fall back to os.homedir()/Downloads
  }
  return path.join(os.homedir(), 'Downloads');
}

async function openExternalUrlSafe(url: string): Promise<void> {
  const electron = getElectronModule();
  if (electron?.shell?.openExternal) {
    await electron.shell.openExternal(url);
  }
}

function readLauncherPackageMapConfig(): {
  nohesiShutokoUrl?: string;
  nohesiUpdateRepo?: string;
} {
  const electron = getElectronModule();
  const candidates: string[] = [];
  if (electron?.app?.getAppPath) {
    candidates.push(path.join(electron.app.getAppPath(), 'package.json'));
  }
  candidates.push(
    path.resolve(__dirname, '../../../package.json'),
    path.resolve(__dirname, '../../package.json'),
    path.resolve(process.cwd(), 'package.json')
  );

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as {
          nohesiShutokoUrl?: string;
          nohesiUpdateRepo?: string;
        };
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return {};
}

function normalizeGitHubRepoSlug(raw?: string): string {
  const trimmed = String(raw ?? '')
    .trim()
    .replace(/\/+$/, '');
  if (!trimmed) return '';

  const slugRe = /^[A-Za-z0-9_.-]+$/;
  const validatePair = (owner: string, repo: string): string => {
    const cleanRepo = repo.replace(/\.git$/i, '');
    if (
      owner &&
      cleanRepo &&
      owner !== '.' &&
      owner !== '..' &&
      cleanRepo !== '.' &&
      cleanRepo !== '..' &&
      slugRe.test(owner) &&
      slugRe.test(cleanRepo)
    ) {
      return `${owner}/${cleanRepo}`;
    }
    return '';
  };

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'github.com' && host !== 'www.github.com') return '';
      const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
      return parts.length === 2 ? validatePair(parts[0], parts[1]) : '';
    } catch {
      return '';
    }
  }

  const parts = trimmed.split('/');
  return parts.length === 2 ? validatePair(parts[0], parts[1]) : '';
}

function getPrivateMapDownloadsDir(): string {
  const electron = getElectronModule();
  try {
    if (electron?.app?.getPath) {
      return path.join(electron.app.getPath('userData'), 'map-downloads');
    }
  } catch {
    // Fallback outside Electron runtime
  }
  return path.join(os.tmpdir(), 'nohesi-map-dl');
}

function sanitizeZipFileName(rawName: string | undefined, fallback = 'shutoko_expressway.zip'): string {
  if (!rawName) return fallback;
  let decoded = rawName;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    decoded = rawName;
  }

  let base = path
    .basename(decoded)
    .replace(/^\d{10,14}-/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim();

  if (!base || base === '.' || base === '..') {
    return fallback;
  }
  if (!base.toLowerCase().endsWith('.zip')) {
    return fallback;
  }
  base = guardWindowsReservedName(base, fallback, 120);
  if (isProtectedMapZipName(base)) {
    return fallback;
  }
  return base;
}

function extractFileNameFromContentDisposition(header: string | undefined): string | null {
  if (!header) return null;
  const utf8Match = header.match(/filename\*\s*=\s*UTF-8''([^;\r\n]+)/i);
  if (utf8Match?.[1]) {
    const cleaned = sanitizeZipFileName(utf8Match[1].replace(/^["']|["']$/g, ''), '');
    if (cleaned) return cleaned;
  }
  const plainMatch = header.match(/filename\s*=\s*(?:"([^"]+)"|([^;\r\n]+))/i);
  const raw = plainMatch?.[1] || plainMatch?.[2];
  if (raw) {
    const cleaned = sanitizeZipFileName(raw.trim(), '');
    if (cleaned) return cleaned;
  }
  return null;
}

function deriveZipFileNameFromUrl(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    const seg = path.basename(parsed.pathname);
    return sanitizeZipFileName(seg, 'shutoko_expressway.zip');
  } catch {
    return 'shutoko_expressway.zip';
  }
}

function safeUnlinkFile(targetPath: string): void {
  try {
    if (targetPath && fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // ignore cleanup errors
  }
}

class DownloadCancelledError extends Error {
  constructor() {
    super('Instalação cancelada.');
    this.name = 'DownloadCancelledError';
  }
}

interface ResolvedDirectDownload {
  url: string;
  fileName: string;
  expectedSize: number;
}

interface GitHubMapsRelease {
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
    size?: number;
  }>;
}

function fetchHttpsJson<T>(
  urlStr: string,
  timeoutMs: number,
  signal: AbortSignal,
  onRequest?: (req: http.ClientRequest | null) => void,
  redirectDepth = 0
): Promise<T | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DownloadCancelledError());
      return;
    }
    if (redirectDepth > MAX_REDIRECTS) {
      resolve(null);
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      resolve(null);
      return;
    }

    if (!isTrustedGitHubHttpsUrl(parsed.toString())) {
      resolve(null);
      return;
    }

    let settled = false;
    const finishResolve = (val: T | null) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      onRequest?.(null);
      resolve(val);
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      onRequest?.(null);
      reject(err);
    };

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/vnd.github+json',
        },
        timeout: timeoutMs,
        lookup: safePublicDnsLookup,
      },
      (res) => {
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, urlStr).toString();
          } catch {
            finishResolve(null);
            return;
          }
          signal.removeEventListener('abort', onAbort);
          onRequest?.(null);
          fetchHttpsJson<T>(nextUrl, timeoutMs, signal, onRequest, redirectDepth + 1).then(
            finishResolve,
            finishReject
          );
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          finishResolve(null);
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          totalBytes += chunk.length;
          if (totalBytes > MAX_JSON_RESPONSE_BYTES) {
            res.destroy();
            req.destroy();
            finishResolve(null);
            return;
          }
          chunks.push(chunk);
        });
        res.on('aborted', () => {
          if (signal.aborted) {
            finishReject(new DownloadCancelledError());
          } else {
            finishResolve(null);
          }
        });
        res.on('end', () => {
          try {
            const parsedJson = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as T;
            finishResolve(parsedJson);
          } catch {
            finishResolve(null);
          }
        });
        res.on('error', () => {
          if (signal.aborted) {
            finishReject(new DownloadCancelledError());
          } else {
            finishResolve(null);
          }
        });
      }
    );

    const onAbort = () => {
      req.destroy(new DownloadCancelledError());
      finishReject(new DownloadCancelledError());
    };

    signal.addEventListener('abort', onAbort, { once: true });
    onRequest?.(req);

    req.on('timeout', () => {
      req.destroy();
      finishResolve(null);
    });
    req.on('error', () => {
      if (signal.aborted) {
        finishReject(new DownloadCancelledError());
      } else {
        finishResolve(null);
      }
    });
  });
}

function downloadHttpsZipWithRedirects(
  urlStr: string,
  tmpDestPath: string,
  fallbackTotalBytes: number,
  signal: AbortSignal,
  onProgress: (downloadedBytes: number, totalBytes: number) => void,
  onRequest?: (req: http.ClientRequest | null) => void,
  redirectDepth = 0
): Promise<{ downloadedBytes: number; expectedBytes: number; suggestedFileName?: string }> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DownloadCancelledError());
      return;
    }
    if (redirectDepth > MAX_REDIRECTS) {
      reject(new Error('Demasiados redirecionamentos durante a transferência do mapa.'));
      return;
    }

    const validUrl = validateDirectMapUrl(urlStr);
    if (!validUrl) {
      reject(
        new Error(
          'Ligação bloqueada por segurança: apenas URLs públicos HTTPS sem endereços internos são permitidos.'
        )
      );
      return;
    }
    const parsed = new URL(validUrl);

    let settled = false;
    let activeRes: http.IncomingMessage | null = null;
    let fileStream: fs.WriteStream | null = null;

    const cleanupListeners = () => {
      signal.removeEventListener('abort', onAbort);
      onRequest?.(null);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      try {
        activeRes?.destroy();
      } catch {
        // ignore
      }
      const stream = fileStream;
      fileStream = null;
      if (stream && !stream.closed) {
        let rejected = false;
        const done = () => {
          if (rejected) return;
          rejected = true;
          clearTimeout(fallbackTimer);
          reject(err);
        };
        const fallbackTimer = setTimeout(done, 1000);
        fallbackTimer.unref();
        stream.once('close', done);
        try {
          stream.destroy();
        } catch {
          done();
        }
      } else {
        reject(err);
      }
    };

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': USER_AGENT,
        },
        timeout: DOWNLOAD_IDLE_TIMEOUT_MS,
        lookup: safePublicDnsLookup,
      },
      (res) => {
        activeRes = res;
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, urlStr).toString();
          } catch {
            fail(new Error('Redirecionamento inválido recebido do servidor.'));
            return;
          }
          cleanupListeners();
          downloadHttpsZipWithRedirects(
            nextUrl,
            tmpDestPath,
            fallbackTotalBytes,
            signal,
            onProgress,
            onRequest,
            redirectDepth + 1
          ).then(
            (result) => {
              if (!settled) {
                settled = true;
                resolve(result);
              }
            },
            (err) => {
              if (!settled) {
                settled = true;
                reject(err);
              }
            }
          );
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          fail(new Error(`Falha ao transferir o mapa Shutoko (HTTP ${status}).`));
          return;
        }

        const contentType = String(res.headers['content-type'] ?? '').toLowerCase();
        if (contentType.includes('text/html')) {
          res.resume();
          fail(
            new Error(
              'O link configurado aponta para uma página web (HTML) e não para um ficheiro .zip direto.'
            )
          );
          return;
        }

        const suggestedFileName =
          extractFileNameFromContentDisposition(
            typeof res.headers['content-disposition'] === 'string'
              ? res.headers['content-disposition']
              : undefined
          ) ?? undefined;

        const headerLen = Number.parseInt(String(res.headers['content-length'] ?? '0'), 10);
        const expectedBytes = Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0;
        const totalBytes = expectedBytes > 0 ? expectedBytes : fallbackTotalBytes;

        if (expectedBytes > MAX_MAP_DOWNLOAD_BYTES) {
          res.resume();
          fail(new Error('O ficheiro de mapa excede o limite máximo permitido (3 GB).'));
          return;
        }

        let downloadedBytes = 0;
        fileStream = fs.createWriteStream(tmpDestPath);

        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          downloadedBytes += chunk.length;
          if (downloadedBytes > MAX_MAP_DOWNLOAD_BYTES) {
            fail(new Error('O ficheiro de mapa excede o limite máximo permitido (3 GB).'));
            return;
          }
          onProgress(downloadedBytes, totalBytes);
        });

        res.on('aborted', () => {
          if (signal.aborted) {
            fail(new DownloadCancelledError());
          } else {
            fail(new Error('Transferência interrompida inesperadamente pelo servidor.'));
          }
        });

        res.on('error', (err) => {
          if (signal.aborted) {
            fail(new DownloadCancelledError());
          } else {
            fail(new Error(`Erro durante a transferência: ${err.message}`));
          }
        });

        fileStream.on('error', (err) => {
          fail(new Error(`Erro ao gravar ficheiro temporário em disco: ${err.message}`));
        });

        fileStream.on('finish', () => {
          if (settled) return;
          if (signal.aborted) {
            fail(new DownloadCancelledError());
            return;
          }
          const streamToClose = fileStream;
          streamToClose?.close(() => {
            if (settled) return;
            settled = true;
            cleanupListeners();
            resolve({
              downloadedBytes,
              expectedBytes,
              suggestedFileName,
            });
          });
        });

        res.pipe(fileStream);
      }
    );

    const onAbort = () => {
      req.destroy(new DownloadCancelledError());
      fail(new DownloadCancelledError());
    };

    signal.addEventListener('abort', onAbort, { once: true });
    onRequest?.(req);

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido durante a transferência do mapa.'));
    });

    req.on('error', (err) => {
      if (signal.aborted || err instanceof DownloadCancelledError) {
        fail(new DownloadCancelledError());
      } else {
        fail(new Error(`Falha de rede durante a transferência: ${err.message}`));
      }
    });
  });
}

function createIdleInstallState(): MapInstallState {
  return {
    status: 'idle',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    message: '',
  };
}

export interface ShutokoAutoInstallerOptions {
  getDownloadsDir?: () => string;
  openExternal?: (url: string) => Promise<void> | void;
  watchPollIntervalMs?: number;
  watchMaxDurationMs?: number;
  tempDir?: string;
}

/**
 * Orchestrates 1-Click Automatic Shutoko Installation:
 * 1) Already installed in BeamNG/Server
 * 2) Already downloaded in Windows Downloads folder
 * 3) Direct HTTPS URL (configured URL -> package.json `nohesiShutokoUrl` -> GitHub `maps` release)
 * 4) Zero-Effort fallback: opens official BeamNG Shutoko thread & watches Downloads folder
 *    for a newly finished Shutoko `.zip`, installing it automatically once file size stabilizes.
 */
export class ShutokoAutoInstaller extends EventEmitter {
  private state: MapInstallState = createIdleInstallState();
  private readonly options: ShutokoAutoInstallerOptions;
  private activeAbortController: AbortController | null = null;
  private activeRequest: http.ClientRequest | null = null;
  private watchTimer: NodeJS.Timeout | null = null;
  private activeRunId = 0;
  private isBusy = false;

  constructor(options: ShutokoAutoInstallerOptions = {}) {
    super();
    this.options = options;
  }

  public getState(): MapInstallState {
    return {
      ...this.state,
      ...(this.state.installedMap
        ? {
            installedMap: {
              ...this.state.installedMap,
              spawnPoints: this.state.installedMap.spawnPoints.map((sp) => ({ ...sp })),
            },
          }
        : {}),
    };
  }

  private setState(next: MapInstallState): MapInstallState {
    this.state = { ...next };
    const snapshot = this.getState();
    this.emit('stateChanged', snapshot);
    return snapshot;
  }

  public setExternalState(patch: Partial<MapInstallState>): MapInstallState {
    const next: MapInstallState = {
      ...this.state,
      ...patch,
    };
    if (patch.status && patch.status !== 'error' && !('error' in patch)) {
      delete next.error;
    }
    if (patch.status && patch.status !== 'done' && !('installedMap' in patch)) {
      delete next.installedMap;
    }
    if (patch.status && patch.status !== 'watching-downloads' && !('watchDir' in patch)) {
      delete next.watchDir;
    }
    return this.setState(next);
  }

  private stopWatcher(): void {
    if (this.watchTimer) {
      clearInterval(this.watchTimer);
      this.watchTimer = null;
    }
  }

  private resolveDownloadsDir(): string {
    if (this.options.getDownloadsDir) {
      return this.options.getDownloadsDir();
    }
    return getDefaultDownloadsDir();
  }

  private async openOfficialPage(): Promise<void> {
    try {
      if (this.options.openExternal) {
        await this.options.openExternal(SHUTOKO_OFFICIAL_URL);
      } else {
        await openExternalUrlSafe(SHUTOKO_OFFICIAL_URL);
      }
    } catch {
      // Opening browser should never break watcher fallback
    }
  }

  private invokeInstalledCallback(
    onInstalled: ((map: InstalledMapInfo) => void) | undefined,
    map: InstalledMapInfo
  ): void {
    if (!onInstalled) return;
    try {
      onInstalled(map);
    } catch {
      // Never propagate consumer callback errors
    }
  }

  public cancel(): void {
    this.activeRunId += 1;
    this.isBusy = false;
    this.stopWatcher();

    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {
        // ignore
      }
      this.activeAbortController = null;
    }

    if (this.activeRequest) {
      try {
        this.activeRequest.destroy();
      } catch {
        // ignore
      }
      this.activeRequest = null;
    }

    this.setState(createIdleInstallState());
  }

  private async resolveDirectDownloadSource(
    configuredUrl: string | undefined,
    updateRepo: string | undefined,
    signal: AbortSignal
  ): Promise<ResolvedDirectDownload | null> {
    // Priority 1: User-configured HTTPS URL
    const validConfigured = validateDirectMapUrl(configuredUrl || '');
    if (validConfigured) {
      return {
        url: validConfigured,
        fileName: deriveZipFileNameFromUrl(validConfigured),
        expectedSize: 0,
      };
    }

    // Priority 2: Bundled launcher/package.json nohesiShutokoUrl
    const pkgConfig = readLauncherPackageMapConfig();
    const validPkgUrl = validateDirectMapUrl(pkgConfig.nohesiShutokoUrl || '');
    if (validPkgUrl) {
      return {
        url: validPkgUrl,
        fileName: deriveZipFileNameFromUrl(validPkgUrl),
        expectedSize: 0,
      };
    }

    // Priority 3: GitHub release tagged `maps` (5s timeout, silent fallback on 404/error)
    const repoSlug =
      normalizeGitHubRepoSlug(updateRepo) || normalizeGitHubRepoSlug(pkgConfig.nohesiUpdateRepo);
    if (!repoSlug) {
      return null;
    }

    const apiUrl = `https://api.github.com/repos/${repoSlug}/releases/tags/maps`;
    const release = await fetchHttpsJson<GitHubMapsRelease>(
      apiUrl,
      GITHUB_LOOKUP_TIMEOUT_MS,
      signal,
      (req) => {
        this.activeRequest = req;
      }
    );

    if (!release || !Array.isArray(release.assets) || release.assets.length === 0) {
      return null;
    }

    const zipAssets = release.assets
      .map((asset) => {
        const name = typeof asset?.name === 'string' ? asset.name.trim() : '';
        const rawUrl = asset?.browser_download_url || '';
        const validUrl =
          isTrustedGitHubHttpsUrl(rawUrl) ? validateDirectMapUrl(rawUrl) : null;
        const size = typeof asset?.size === 'number' && asset.size > 0 ? asset.size : 0;
        return { name, validUrl, size };
      })
      .filter(
        (asset): asset is { name: string; validUrl: string; size: number } =>
          Boolean(
            asset.name &&
              asset.name.toLowerCase().endsWith('.zip') &&
              !isProtectedMapZipName(asset.name) &&
              asset.validUrl
          )
      );

    if (zipAssets.length === 0) {
      return null;
    }

    const preferred = zipAssets.find((a) => SHUTOKO_REGEX.test(a.name)) ?? zipAssets[0];
    return {
      url: preferred.validUrl,
      fileName: sanitizeZipFileName(preferred.name, 'shutoko_expressway.zip'),
      expectedSize: preferred.size,
    };
  }

  private startDownloadsWatcher(
    runId: number,
    downloadsDir: string,
    paths: AppPaths,
    onInstalled?: (map: InstalledMapInfo) => void
  ): void {
    this.stopWatcher();

    const pollIntervalMs = Math.max(25, this.options.watchPollIntervalMs ?? DEFAULT_WATCH_POLL_MS);
    const maxDurationMs = Math.max(
      pollIntervalMs * 2,
      this.options.watchMaxDurationMs ?? DEFAULT_WATCH_MAX_MS
    );
    const startedAt = Date.now();

    const tracked = new Map<string, { size: number; stableTicks: number }>();
    const rejectedSignatures = new Map<string, string>();
    let pollInFlight = false;

    this.setState({
      status: 'watching-downloads',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      message: 'A vigiar pasta Transferências...',
      watchDir: downloadsDir,
    });

    this.watchTimer = setInterval(() => {
      if (pollInFlight) return;
      if (runId !== this.activeRunId) {
        this.stopWatcher();
        return;
      }

      if (Date.now() - startedAt >= maxDurationMs) {
        this.stopWatcher();
        if (runId === this.activeRunId) {
          this.setState({
            status: 'idle',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: 'Vigilância da pasta Transferências terminada (tempo limite atingido).',
          });
        }
        return;
      }

      pollInFlight = true;
      try {
        const candidates = listZipCandidatesInDir(downloadsDir);
        const presentKeys = new Set<string>();

        for (const candidate of candidates) {
          const key = path.resolve(candidate.zipPath).toLowerCase();
          presentKeys.add(key);

          const signature = `${candidate.size}|${candidate.mtimeMs}`;
          if (rejectedSignatures.get(key) === signature) {
            continue;
          }

          const prev = tracked.get(key);
          if (prev && prev.size === candidate.size) {
            prev.stableTicks += 1;
          } else {
            tracked.set(key, { size: candidate.size, stableTicks: 1 });
          }

          const entry = tracked.get(key);
          if (!entry || entry.stableTicks < 2) {
            continue;
          }

          const inspected = inspectMapZip(candidate.zipPath);
          if (inspected.ok && inspected.map) {
            if (inspected.map.isShutoko === true) {
              this.stopWatcher();
              this.isBusy = true;

              this.setState({
                status: 'installing',
                percent: 90,
                downloadedBytes: candidate.size,
                totalBytes: candidate.size,
                message: `Shutoko detetado (${candidate.name})! A instalar...`,
                watchDir: downloadsDir,
              });

              const zipToInstall = candidate.zipPath;
              const zipSize = candidate.size;

              setImmediate(() => {
                void (async () => {
                  try {
                    if (runId !== this.activeRunId) {
                      return;
                    }
                    const importRes = await importMapZip(zipToInstall, paths);
                    if (runId !== this.activeRunId) {
                      return;
                    }
                    if (importRes.ok && importRes.map) {
                      this.invokeInstalledCallback(onInstalled, importRes.map);
                      this.setState({
                        status: 'done',
                        percent: 100,
                        downloadedBytes: zipSize,
                        totalBytes: zipSize,
                        message: `${importRes.map.title} instalado automaticamente!`,
                        installedMap: importRes.map,
                      });
                    } else {
                      const errMsg = importRes.error || 'Falha ao instalar o mapa Shutoko.';
                      this.setState({
                        status: 'error',
                        percent: 0,
                        downloadedBytes: 0,
                        totalBytes: 0,
                        message: errMsg,
                        error: errMsg,
                      });
                    }
                  } finally {
                    if (runId === this.activeRunId) {
                      this.isBusy = false;
                    }
                  }
                })();
              });
              return;
            }

            // Valid zip, but not Shutoko — cache rejection for this size+mtime
            rejectedSignatures.set(key, signature);
          } else if (entry.stableTicks >= 4) {
            // Consistently invalid/non-map zip across multiple stable ticks
            rejectedSignatures.set(key, signature);
          }
        }

        // Prune removed or renamed entries
        for (const key of Array.from(tracked.keys())) {
          if (!presentKeys.has(key)) {
            tracked.delete(key);
            rejectedSignatures.delete(key);
          }
        }
      } finally {
        pollInFlight = false;
      }
    }, pollIntervalMs);
  }

  public async autoInstall(
    paths: AppPaths,
    configuredUrl?: string,
    updateRepo?: string,
    onInstalled?: (map: InstalledMapInfo) => void,
    openInternalHub?: () => void
  ): Promise<ImportMapResult & { watching?: boolean }> {
    // Allow re-triggering cleanly if currently watching Downloads; reject if actively downloading/installing
    if (this.state.status === 'watching-downloads') {
      this.stopWatcher();
    } else if (this.isBusy) {
      return {
        ok: false,
        copiedTargets: [],
        warnings: [],
        error: 'Já existe uma instalação do Shutoko em curso.',
      };
    }

    const runId = ++this.activeRunId;
    this.isBusy = true;

    const abortController = new AbortController();
    this.activeAbortController = abortController;

    const releaseRun = () => {
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
      this.activeRequest = null;
      if (runId === this.activeRunId) {
        this.isBusy = false;
      }
    };

    try {
      // Step 1: Already installed?
      const installedMaps = scanInstalledMaps(paths);
      const existingShutoko = installedMaps.find((m) => m.isShutoko);
      if (existingShutoko) {
        this.invokeInstalledCallback(onInstalled, existingShutoko);
        this.setState({
          status: 'done',
          percent: 100,
          downloadedBytes: 0,
          totalBytes: 0,
          message: `${existingShutoko.title} já está instalado!`,
          installedMap: existingShutoko,
        });
        releaseRun();
        return {
          ok: true,
          map: existingShutoko,
          copiedTargets: [],
          warnings: [],
        };
      }

      // Ensure at least one installation target path is configured before scanning/downloading
      const hasServerPath = Boolean((paths?.beammpServerExe || '').trim());
      const hasUserDirPath = Boolean((paths?.beamngUserDir || '').trim());
      if (!hasServerPath && !hasUserDirPath) {
        const errMsg =
          'Configura primeiro a pasta de utilizador do BeamNG ou o BeamMP-Server.exe em Setup & Mod antes de instalar o Shutoko.';
        this.setState({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: errMsg,
          error: errMsg,
        });
        releaseRun();
        return {
          ok: false,
          copiedTargets: [],
          warnings: [],
          error: errMsg,
        };
      }

      // Step 2: Already in Windows Downloads?
      const downloadsDir = this.resolveDownloadsDir();
      this.setState({
        status: 'scanning-downloads',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: 'A procurar o Shutoko na pasta Transferências...',
        watchDir: downloadsDir,
      });

      const foundInDownloads = findShutokoZipInDir(downloadsDir);
      if (runId !== this.activeRunId || abortController.signal.aborted) {
        releaseRun();
        return {
          ok: false,
          copiedTargets: [],
          warnings: [],
          error: 'Instalação cancelada.',
        };
      }

      if (foundInDownloads) {
        this.setState({
          status: 'installing',
          percent: 90,
          downloadedBytes: 0,
          totalBytes: 0,
          message: `A instalar ${foundInDownloads.map.title} a partir de Transferências...`,
          watchDir: downloadsDir,
        });

        await new Promise<void>((resolve) => setImmediate(resolve));
        if (runId !== this.activeRunId || abortController.signal.aborted) {
          releaseRun();
          return {
            ok: false,
            copiedTargets: [],
            warnings: [],
            error: 'Instalação cancelada.',
          };
        }

        const importRes = await importMapZip(foundInDownloads.zipPath, paths);
        if (importRes.ok && importRes.map) {
          this.invokeInstalledCallback(onInstalled, importRes.map);
          this.setState({
            status: 'done',
            percent: 100,
            downloadedBytes: 0,
            totalBytes: 0,
            message: `${importRes.map.title} instalado com sucesso!`,
            installedMap: importRes.map,
          });
        } else {
          const errMsg = importRes.error || 'Falha ao instalar o mapa Shutoko.';
          this.setState({
            status: 'error',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: errMsg,
            error: errMsg,
          });
        }

        releaseRun();
        return importRes;
      }

      // Step 3: Direct HTTPS download URL (configuredUrl -> package.json -> GitHub `maps` release)
      this.setState({
        status: 'resolving-url',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: 'A verificar link direto para transferência automática...',
      });

      const directSource = await this.resolveDirectDownloadSource(
        configuredUrl,
        updateRepo,
        abortController.signal
      );

      if (runId !== this.activeRunId || abortController.signal.aborted) {
        releaseRun();
        return {
          ok: false,
          copiedTargets: [],
          warnings: [],
          error: 'Instalação cancelada.',
        };
      }

      if (directSource) {
        const dlDir = this.options.tempDir || getPrivateMapDownloadsDir();
        fs.mkdirSync(dlDir, { recursive: true });

        let finalZipPath = path.join(dlDir, directSource.fileName);
        const partialTmpPath = `${finalZipPath}.tmp`;
        safeUnlinkFile(partialTmpPath);
        safeUnlinkFile(finalZipPath);

        try {
          this.setState({
            status: 'downloading',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: directSource.expectedSize,
            message: `A transferir ${directSource.fileName}...`,
          });

          let lastEmitAt = 0;
          const { downloadedBytes, expectedBytes, suggestedFileName } =
            await downloadHttpsZipWithRedirects(
              directSource.url,
              partialTmpPath,
              directSource.expectedSize,
              abortController.signal,
              (downloaded, total) => {
                if (runId !== this.activeRunId || abortController.signal.aborted) return;
                const now = Date.now();
                if (now - lastEmitAt >= PROGRESS_THROTTLE_MS) {
                  lastEmitAt = now;
                  const percent =
                    total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 0;
                  this.setState({
                    status: 'downloading',
                    percent,
                    downloadedBytes: downloaded,
                    totalBytes: total,
                    message: `A transferir ${directSource.fileName}...`,
                  });
                }
              },
              (req) => {
                this.activeRequest = req;
              }
            );

          if (runId !== this.activeRunId || abortController.signal.aborted) {
            throw new DownloadCancelledError();
          }

          if (downloadedBytes <= 0) {
            throw new Error('O ficheiro transferido está vazio.');
          }
          if (expectedBytes > 0 && downloadedBytes !== expectedBytes) {
            throw new Error(
              `Transferência incompleta (${downloadedBytes} de ${expectedBytes} bytes recebidos).`
            );
          }

          if (suggestedFileName) {
            finalZipPath = path.join(dlDir, suggestedFileName);
            safeUnlinkFile(finalZipPath);
          }
          fs.renameSync(partialTmpPath, finalZipPath);

          this.setState({
            status: 'installing',
            percent: 100,
            downloadedBytes,
            totalBytes: downloadedBytes,
            message: 'Transferência concluída! A instalar Shutoko no Servidor e no BeamNG...',
          });

          await new Promise<void>((resolve) => setImmediate(resolve));
          if (runId !== this.activeRunId || abortController.signal.aborted) {
            throw new DownloadCancelledError();
          }

          const importRes = await importMapZip(finalZipPath, paths);
          if (importRes.ok && importRes.map) {
            this.invokeInstalledCallback(onInstalled, importRes.map);
            this.setState({
              status: 'done',
              percent: 100,
              downloadedBytes,
              totalBytes: downloadedBytes,
              message: `${importRes.map.title} instalado com sucesso!`,
              installedMap: importRes.map,
            });
          } else {
            const errMsg = importRes.error || 'Falha ao instalar o mapa transferido.';
            this.setState({
              status: 'error',
              percent: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              message: errMsg,
              error: errMsg,
            });
          }

          return importRes;
        } finally {
          safeUnlinkFile(partialTmpPath);
          safeUnlinkFile(finalZipPath);
          releaseRun();
        }
      }

      // Step 4: Integrated Map Hub Window (preferred) or Downloads Watcher Fallback
      if (openInternalHub) {
        if (runId !== this.activeRunId || abortController.signal.aborted) {
          releaseRun();
          return {
            ok: false,
            copiedTargets: [],
            warnings: [],
            error: 'Instalação cancelada.',
          };
        }

        releaseRun();
        openInternalHub();

        return {
          ok: true,
          watching: true,
          copiedTargets: [],
          warnings: [],
        };
      }

      // Fallback when no internal Hub window is provided (e.g., unit tests)
      await this.openOfficialPage();

      if (runId !== this.activeRunId || abortController.signal.aborted) {
        releaseRun();
        return {
          ok: false,
          copiedTargets: [],
          warnings: [],
          error: 'Instalação cancelada.',
        };
      }

      releaseRun();
      this.startDownloadsWatcher(runId, downloadsDir, paths, onInstalled);

      return {
        ok: true,
        watching: true,
        copiedTargets: [],
        warnings: [],
      };
    } catch (err) {
      releaseRun();
      if (
        err instanceof DownloadCancelledError ||
        runId !== this.activeRunId ||
        abortController.signal.aborted
      ) {
        return {
          ok: false,
          copiedTargets: [],
          warnings: [],
          error: 'Instalação cancelada.',
        };
      }

      const errMsg = err instanceof Error ? err.message : String(err);
      this.setState({
        status: 'error',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: errMsg,
        error: errMsg,
      });
      return {
        ok: false,
        copiedTargets: [],
        warnings: [],
        error: errMsg,
      };
    }
  }
}
