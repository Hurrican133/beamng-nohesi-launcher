import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import AdmZip from 'adm-zip';
import type {
  AppPaths,
  ModSyncResult,
  ModSyncStatus,
  NoHesiSettings,
} from '../../src/types/ipc';
import { scanInstalledCarPacks } from './carPackManager';
import {
  activateModsInBeamngDb,
  isBeamMPServerRunning,
  isBeamNGRunning,
} from './detector';
import { inspectMapZip, scanInstalledMaps } from './mapManager';

const BEAMMP_ZIP_RE = /^beammp.*\.zip$/i;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const SYNC_META_ZIP_ENTRY = 'settings/nohesi_sync_meta.json';
const SERVER_SYNC_META_FILENAME = '.nohesi_sync_meta.json';
const PRESERVED_SERVER_RUNTIME_FILES = new Set([
  'records.json',
  'barriers.json',
  'spawns.json',
  'config.json',
  SERVER_SYNC_META_FILENAME,
]);

const VANILLA_LAYOUT_FILENAMES = [
  'freeroam.uilayout.json',
  'multiplayer.uilayout.json',
  'beammp.uilayout.json',
] as const;

const VANILLA_HUD_APP_NAMES = new Set([
  'tacho2',
  'damageapp',
  'forcedinduction',
  'simplepowertraincontrol',
]);

const STALE_NOHESI_HUD_APP_NAMES = new Set([
  'nohesihud',
  'nohesispeedo',
  'nohesitelemetry',
]);

export interface CleanupStaleHudDuplicatesResult {
  cleaned: boolean;
  removed: string[];
}

interface ModSyncMeta {
  version: string;
  modHash: string;
  settingsHash: string;
  fingerprint: string;
}

function safeExists(targetPath: string): boolean {
  if (!targetPath) return false;
  try {
    return fs.existsSync(targetPath);
  } catch {
    return false;
  }
}

function makeUniqueTmpPath(targetPath: string): string {
  return `${targetPath}.${process.pid}.${Date.now()}.${Math.random()
    .toString(16)
    .slice(2, 8)}.tmp`;
}

/**
 * Writes a buffer atomically via unique `.tmp` + rename with `try/finally` cleanup,
 * skipping the write completely if the existing file is already byte-identical
 * (prevents unnecessary BeamNG VFS reloads).
 */
function writeBufferAtomicIfChanged(targetPath: string, data: Buffer): boolean {
  try {
    if (safeExists(targetPath)) {
      const existing = fs.readFileSync(targetPath);
      if (existing.length === data.length && Buffer.compare(existing, data) === 0) {
        return false;
      }
    }
  } catch {
    // Proceed with atomic write
  }
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = makeUniqueTmpPath(targetPath);
  try {
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, targetPath);
    return true;
  } finally {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore temp cleanup failure
    }
  }
}

function writeUtf8NoBomAtomic(targetPath: string, text: string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = makeUniqueTmpPath(targetPath);
  try {
    fs.writeFileSync(tmpPath, text, 'utf-8');
    fs.renameSync(tmpPath, targetPath);
  } finally {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore temp cleanup failure
    }
  }
}

function isElectronPackaged(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as typeof import('electron');
    return Boolean(electron?.app?.isPackaged);
  } catch {
    return false;
  }
}

function getUserDataFallback(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as typeof import('electron');
    if (electron?.app?.getPath) {
      return electron.app.getPath('userData');
    }
  } catch {
    // ignore outside Electron
  }
  return path.join(os.tmpdir(), 'beamng-nohesi-launcher');
}

/**
 * Resolves the `mod/` source directory both in development and in packaged builds.
 */
export function resolveModRoot(): string {
  if (isElectronPackaged() && process.resourcesPath) {
    const packagedMod = path.join(process.resourcesPath, 'mod');
    if (safeExists(packagedMod)) {
      return packagedMod;
    }
  }

  const candidates = [
    // Compiled JS: <repo>/launcher/dist-electron/electron/services/modSync.js -> <repo>/mod
    path.resolve(__dirname, '../../../../mod'),
    // TS source:   <repo>/launcher/electron/services/modSync.ts -> <repo>/mod
    path.resolve(__dirname, '../../../mod'),
    // CWD is launcher/
    path.resolve(process.cwd(), '../mod'),
    // CWD is <repo>/
    path.resolve(process.cwd(), 'mod'),
  ];

  for (const dir of candidates) {
    if (safeExists(dir)) {
      return dir;
    }
  }

  // Default expected path
  return path.resolve(__dirname, '../../../../mod');
}

/**
 * Resolves the directory where a standalone ready-to-use `NoHesi.zip` is written.
 */
export function resolveDistModDir(modRoot: string): string {
  if (isElectronPackaged()) {
    return path.join(getUserDataFallback(), 'dist-mod');
  }
  return path.join(path.dirname(modRoot), 'dist-mod');
}

function walkFilesSorted(rootDir: string, currentDir: string = rootDir): string[] {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFilesSorted(rootDir, fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function readLauncherPackageVersion(): string {
  const candidates: string[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as typeof import('electron');
    if (electron?.app?.getVersion) {
      const ver = electron.app.getVersion();
      if (ver) return ver;
    }
    if (electron?.app?.getAppPath) {
      candidates.push(path.join(electron.app.getAppPath(), 'package.json'));
    }
  } catch {
    // ignore outside Electron
  }

  candidates.push(
    path.resolve(__dirname, '../../../package.json'),
    path.resolve(__dirname, '../../package.json'),
    path.resolve(process.cwd(), 'package.json')
  );

  for (const candidate of candidates) {
    try {
      if (safeExists(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as { version?: string };
        if (typeof parsed?.version === 'string' && parsed.version.trim()) {
          return parsed.version.trim();
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return '0.0.0';
}

function canonicalizeForHash(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeForHash(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) {
        out[key] = canonicalizeForHash(v);
      }
    }
    return out;
  }
  return value;
}

/**
 * Normalizes and deduplicates `adminPlayers` (supporting both player names and `beammp:<id>`),
 * prepending the configured host admin identity when provided.
 */
export function resolveEffectiveAdminPlayers(
  settings?: Partial<NoHesiSettings> | null,
  hostAdminIdentity?: string
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const addEntry = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    const cleaned = raw.replace(CONTROL_CHARS_RE, '').trim().slice(0, 48);
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(cleaned);
  };

  const envHostAdmin = (process.env.NOHESI_HOST_ADMIN || '').trim();
  if (hostAdminIdentity) {
    addEntry(hostAdminIdentity);
  } else if (envHostAdmin) {
    addEntry(envHostAdmin);
  }

  if (Array.isArray(settings?.adminPlayers)) {
    for (const entry of settings.adminPlayers) {
      if (result.length >= 16) break;
      addEntry(entry);
    }
  }

  return result;
}

function computeModSourceHash(modRoot: string): string {
  const hash = crypto.createHash('sha256');
  const version = readLauncherPackageVersion();
  hash.update(`ver:${version}\n`);

  const clientDir = path.join(modRoot, 'client');
  if (safeExists(clientDir)) {
    for (const fullPath of walkFilesSorted(clientDir)) {
      const rel = path.relative(clientDir, fullPath).split(path.sep).join('/');
      if (rel.toLowerCase() === 'settings/nohesi_config.json') continue;
      hash.update(`c:${rel}\0`);
      hash.update(fs.readFileSync(fullPath));
      hash.update('\0');
    }
  }

  const serverDir = path.join(modRoot, 'server');
  if (safeExists(serverDir)) {
    for (const fullPath of walkFilesSorted(serverDir)) {
      const rel = path.relative(serverDir, fullPath).split(path.sep).join('/');
      if (rel.toLowerCase() === 'config.json') continue;
      hash.update(`s:${rel}\0`);
      hash.update(fs.readFileSync(fullPath));
      hash.update('\0');
    }
  }

  return hash.digest('hex');
}

function computeSettingsHash(
  settings?: NoHesiSettings,
  hostAdminIdentity?: string
): string {
  if (!settings) return '';
  const effective: Record<string, unknown> = {
    ...settings,
    adminPlayers: resolveEffectiveAdminPlayers(settings, hostAdminIdentity),
  };
  delete effective.ipcToken;
  const serialized = JSON.stringify(canonicalizeForHash(effective));
  return crypto.createHash('sha256').update(serialized, 'utf-8').digest('hex');
}

export function computeModSyncMeta(
  modRoot: string,
  settings?: NoHesiSettings,
  hostAdminIdentity?: string
): ModSyncMeta {
  const version = readLauncherPackageVersion();
  const modHash = computeModSourceHash(modRoot);
  const settingsHash = computeSettingsHash(settings, hostAdminIdentity);
  const fingerprint = crypto
    .createHash('sha256')
    .update(`${version}|${modHash}|${settingsHash}`, 'utf-8')
    .digest('hex');
  return { version, modHash, settingsHash, fingerprint };
}

function parseModSyncMeta(rawText: string | null): ModSyncMeta | null {
  if (!rawText) return null;
  try {
    const parsed = JSON.parse(rawText.replace(/^\uFEFF/, '')) as Partial<ModSyncMeta>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.version === 'string' &&
      typeof parsed.modHash === 'string' &&
      typeof parsed.fingerprint === 'string'
    ) {
      return {
        version: parsed.version,
        modHash: parsed.modHash,
        settingsHash: typeof parsed.settingsHash === 'string' ? parsed.settingsHash : '',
        fingerprint: parsed.fingerprint,
      };
    }
  } catch {
    // Malformed or legacy file
  }
  return null;
}

function readZipSyncMeta(zipPath: string): ModSyncMeta | null {
  if (!safeExists(zipPath)) return null;
  try {
    const zip = new AdmZip(zipPath);
    const entry = zip.getEntry(SYNC_META_ZIP_ENTRY);
    if (!entry) return null;
    return parseModSyncMeta(entry.getData().toString('utf-8'));
  } catch {
    return null;
  }
}

function readServerPluginSyncMeta(serverPluginDir: string): ModSyncMeta | null {
  const metaPath = path.join(serverPluginDir, SERVER_SYNC_META_FILENAME);
  if (!safeExists(metaPath)) return null;
  try {
    return parseModSyncMeta(fs.readFileSync(metaPath, 'utf-8'));
  } catch {
    return null;
  }
}

function doesSyncMetaMatch(
  actual: ModSyncMeta | null,
  expected: ModSyncMeta,
  hasSettings: boolean
): boolean {
  if (!actual) return false;
  if (actual.version !== expected.version || actual.modHash !== expected.modHash) {
    return false;
  }
  if (hasSettings && actual.fingerprint !== expected.fingerprint) {
    return false;
  }
  return true;
}

/**
 * Pure testable helper: packages `clientModDir` into a BeamNG-compatible ZIP buffer
 * using forward-slash (`/`) entry paths and injects serialized `settings/nohesi_config.json`
 * plus `settings/nohesi_sync_meta.json`.
 */
export function buildClientModZip(
  clientModDir: string,
  settings: NoHesiSettings,
  syncMeta?: ModSyncMeta
): Buffer {
  if (!safeExists(clientModDir)) {
    throw new Error(`Diretório do mod cliente não encontrado: ${clientModDir}`);
  }

  const zip = new AdmZip();
  const files = walkFilesSorted(clientModDir);

  for (const fullPath of files) {
    const relativePath = path.relative(clientModDir, fullPath);
    const zipEntryPath = relativePath.split(path.sep).join('/');

    // Skip template config / meta; we inject the live serialized settings below
    if (
      zipEntryPath.toLowerCase() === 'settings/nohesi_config.json' ||
      zipEntryPath.toLowerCase() === SYNC_META_ZIP_ENTRY
    ) {
      continue;
    }

    const content = fs.readFileSync(fullPath);
    zip.addFile(zipEntryPath, content);
  }

  const normalizedSettings: NoHesiSettings = {
    ...settings,
    adminPlayers: resolveEffectiveAdminPlayers(settings),
  };
  const configBuffer = Buffer.from(JSON.stringify(normalizedSettings, null, 2) + '\n', 'utf-8');
  zip.addFile('settings/nohesi_config.json', configBuffer);

  if (syncMeta) {
    const metaBuffer = Buffer.from(JSON.stringify(syncMeta, null, 2) + '\n', 'utf-8');
    zip.addFile(SYNC_META_ZIP_ENTRY, metaBuffer);
  }

  return zip.toBuffer();
}

function copyDirectoryRecursive(srcDir: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      const data = fs.readFileSync(srcPath);
      writeBufferAtomicIfChanged(destPath, data);
    }
  }
}

/**
 * Removes obsolete `.lua` plugin files in `Resources/Server/NoHesi/` that no longer exist
 * in the current `mod/server/` source tree, while NEVER touching runtime JSON data
 * (`records.json`, `barriers.json`, `spawns.json`, `config.json`).
 */
function cleanObsoleteServerLuaFiles(srcDir: string, destDir: string): void {
  if (!safeExists(srcDir) || !safeExists(destDir)) return;

  const expectedLuaRelPaths = new Set<string>();
  const collectExpected = (current: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        collectExpected(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.lua')) {
        expectedLuaRelPaths.add(path.relative(srcDir, fullPath).toLowerCase());
      }
    }
  };
  collectExpected(srcDir);

  const pruneStale = (current: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        pruneStale(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      const lowerName = entry.name.toLowerCase();
      if (PRESERVED_SERVER_RUNTIME_FILES.has(lowerName)) continue;
      if (!lowerName.endsWith('.lua')) continue;

      const rel = path.relative(destDir, fullPath).toLowerCase();
      if (!expectedLuaRelPaths.has(rel)) {
        try {
          fs.unlinkSync(fullPath);
        } catch {
          // Ignore locked obsolete file
        }
      }
    }
  };
  pruneStale(destDir);
}

export function getModSyncStatus(
  paths: AppPaths,
  lastSyncedAt?: number,
  settings?: NoHesiSettings,
  hostAdminIdentity?: string
): ModSyncStatus {
  const serverDir = paths.beammpServerExe ? path.dirname(paths.beammpServerExe) : '';

  const serverClientZipPath = serverDir
    ? path.join(serverDir, 'Resources', 'Client', 'NoHesi.zip')
    : '';
  const serverPluginDir = serverDir
    ? path.join(serverDir, 'Resources', 'Server', 'NoHesi')
    : '';
  const serverPluginPath = serverPluginDir ? path.join(serverPluginDir, 'main.lua') : '';
  const beamngSoloZipPath = paths.beamngUserDir
    ? path.join(paths.beamngUserDir, 'mods', 'NoHesi.zip')
    : '';

  const serverClientZipExists = safeExists(serverClientZipPath);
  const serverPluginExists = safeExists(serverPluginPath);
  const beamngSoloZipExists = safeExists(beamngSoloZipPath);

  const hasAnyTarget = Boolean(serverDir || paths.beamngUserDir);
  const modRoot = resolveModRoot();
  const expectedMeta = computeModSyncMeta(modRoot, settings, hostAdminIdentity);
  const hasSettings = Boolean(settings);

  const serverFilesExist = !serverDir || (serverClientZipExists && serverPluginExists);
  const soloFileExists = !paths.beamngUserDir || beamngSoloZipExists;

  const serverClientMatches =
    !serverDir ||
    (serverClientZipExists &&
      doesSyncMetaMatch(readZipSyncMeta(serverClientZipPath), expectedMeta, hasSettings));
  const serverPluginMatches =
    !serverDir ||
    (serverPluginExists &&
      doesSyncMetaMatch(readServerPluginSyncMeta(serverPluginDir), expectedMeta, hasSettings));
  const soloMatches =
    !paths.beamngUserDir ||
    (beamngSoloZipExists &&
      doesSyncMetaMatch(readZipSyncMeta(beamngSoloZipPath), expectedMeta, hasSettings));

  const serverOk = serverClientMatches && serverPluginMatches;
  const soloOk = soloMatches;
  const pendingServerRestart = Boolean(serverDir && !serverOk && isBeamMPServerRunning());
  const inSync = hasAnyTarget && serverOk && soloOk && !pendingServerRestart;

  let outOfSyncReason: string | undefined;
  if (!inSync) {
    if (!hasAnyTarget) {
      outOfSyncReason = 'Configura as pastas do BeamNG ou BeamMP-Server em Setup.';
    } else if (pendingServerRestart) {
      outOfSyncReason = 'Reinicia o servidor para aplicar alterações.';
    } else if (!serverFilesExist || !soloFileExists) {
      outOfSyncReason = 'Ficheiros do mod ainda não instalados em todos os destinos.';
    } else {
      outOfSyncReason = 'Configurações ou versão do mod alteradas — sincroniza para aplicar.';
    }
  }

  return {
    serverClientZip: { exists: serverClientZipExists, path: serverClientZipPath },
    serverPlugin: { exists: serverPluginExists, path: serverPluginPath },
    beamngSoloZip: { exists: beamngSoloZipExists, path: beamngSoloZipPath },
    inSync,
    pendingServerRestart,
    outOfSyncReason,
    lastSyncedAt,
  };
}

/**
 * Ensures every specified `.zip` file present in `<beamngUserDir>/mods/` is marked
 * `"active": true` in BeamNG's `<beamngUserDir>/mods/db.json` (UTF-8 without BOM),
 * so previous BeamMP sessions never leave `NoHesi.zip`, Shutoko C1, or Car Packs disabled.
 */
export function ensureModsActiveInBeamngDb(
  beamngUserDir: string,
  zipFilenames: string[]
): number {
  return activateModsInBeamngDb(beamngUserDir, zipFilenames);
}

/**
 * Discovers `NoHesi.zip`, all installed custom map `.zip`s (including Shutoko C1),
 * and all installed Car Pack `.zip`s present in `<beamngUserDir>/mods/`.
 */
export function collectManagedSoloModZips(beamngUserDir: string): string[] {
  const userDir = (beamngUserDir || '').trim();
  if (!userDir) return [];
  const modsDir = path.join(userDir, 'mods');
  if (!safeExists(modsDir)) return [];

  const result: string[] = [];
  const seen = new Set<string>();
  const addZip = (name: string) => {
    const base = path.basename(String(name ?? '').trim());
    if (!base) return;
    const lower = base.toLowerCase();
    if (!lower.endsWith('.zip') || BEAMMP_ZIP_RE.test(lower)) return;
    if (seen.has(lower)) return;
    if (!safeExists(path.join(modsDir, base))) return;
    seen.add(lower);
    result.push(base);
  };

  addZip('NoHesi.zip');

  const soloOnlyPaths: AppPaths = {
    beamngInstallDir: '',
    beamngUserDir: userDir,
    beammpLauncherExe: '',
    beammpServerExe: '',
  };

  try {
    const maps = scanInstalledMaps(soloOnlyPaths);
    for (const m of maps) {
      if (m.inBeamngMods && m.zipName) {
        addZip(m.zipName);
      }
    }
  } catch {
    // Continue scanning car packs
  }

  try {
    const packs = scanInstalledCarPacks(soloOnlyPaths);
    for (const p of packs) {
      if (p.inBeamngMods && p.zipName) {
        addZip(p.zipName);
      }
    }
  } catch {
    // Continue with direct directory check
  }

  // Also check any remaining map .zip files in mods/ (e.g. if multiple custom map zips exist)
  try {
    const entries = fs.readdirSync(modsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const lower = entry.name.toLowerCase();
      if (!lower.endsWith('.zip') || BEAMMP_ZIP_RE.test(lower) || seen.has(lower)) continue;
      const inspected = inspectMapZip(path.join(modsDir, entry.name));
      if (inspected.ok && inspected.map) {
        addZip(entry.name);
      }
    }
  } catch {
    // Ignore directory read failure
  }

  return result;
}

/**
 * Re-enables `NoHesi.zip`, all installed custom maps (incl. Shutoko C1), and all
 * installed Car Packs inside `<beamngUserDir>/mods/db.json`.
 */
export function ensureAllNoHesiModsActiveInBeamngDb(beamngUserDir: string): string[] {
  const zips = collectManagedSoloModZips(beamngUserDir);
  if (zips.length > 0) {
    ensureModsActiveInBeamngDb(beamngUserDir, zips);
  }
  return zips;
}

/**
 * Removes stale legacy NoHesi HUD app entries (`noHesiHud`, `noHesiSpeedo`, `noHesiTelemetry`)
 * from BeamNG's default vanilla layouts (`freeroam.uilayout.json`, `multiplayer.uilayout.json`,
 * `beammp.uilayout.json`) when those layouts also contain vanilla speedo/HUD apps
 * (`tacho2`, `damageApp`, `forcedInduction`, `simplePowertrainControl`).
 * Leaves vanilla apps intact for classic mode and never throws on missing or malformed files.
 */
export function cleanupStaleHudDuplicates(
  beamngUserDir: string
): CleanupStaleHudDuplicatesResult {
  const removed: string[] = [];
  let cleaned = false;

  const userDir = typeof beamngUserDir === 'string' ? beamngUserDir.trim() : '';
  if (!userDir) {
    return { cleaned, removed };
  }

  const layoutsDir = path.join(userDir, 'settings', 'ui_apps', 'layouts', 'default');
  if (!safeExists(layoutsDir)) {
    return { cleaned, removed };
  }

  for (const filename of VANILLA_LAYOUT_FILENAMES) {
    const filePath = path.join(layoutsDir, filename);
    if (!safeExists(filePath)) continue;

    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;

      const rawText = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
      const parsed: unknown = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;

      const layoutObj = parsed as Record<string, unknown>;
      if (!Array.isArray(layoutObj.apps)) continue;

      let hasVanillaHud = false;
      let hasStaleNoHesi = false;

      for (const entry of layoutObj.apps) {
        if (!entry || typeof entry !== 'object') continue;
        const appName = (entry as { appName?: unknown }).appName;
        if (typeof appName !== 'string') continue;
        const lower = appName.trim().toLowerCase();
        if (VANILLA_HUD_APP_NAMES.has(lower)) {
          hasVanillaHud = true;
        } else if (STALE_NOHESI_HUD_APP_NAMES.has(lower)) {
          hasStaleNoHesi = true;
        }
      }

      if (!hasVanillaHud || !hasStaleNoHesi) continue;

      const fileRemoved: string[] = [];
      const filteredApps = layoutObj.apps.filter((entry) => {
        if (!entry || typeof entry !== 'object') return true;
        const appName = (entry as { appName?: unknown }).appName;
        if (typeof appName !== 'string') return true;
        const trimmed = appName.trim();
        if (STALE_NOHESI_HUD_APP_NAMES.has(trimmed.toLowerCase())) {
          fileRemoved.push(trimmed);
          return false;
        }
        return true;
      });

      if (fileRemoved.length === 0) continue;

      const updatedLayout: Record<string, unknown> = {
        ...layoutObj,
        apps: filteredApps,
      };
      writeUtf8NoBomAtomic(filePath, JSON.stringify(updatedLayout, null, 2) + '\n');
      cleaned = true;
      removed.push(...fileRemoved);
    } catch {
      // Non-fatal: skip unreadable, malformed, or locked layout files
    }
  }

  return { cleaned, removed };
}

export interface SyncModAllOptions {
  ipcToken?: string;
  ignoreRunningServer?: boolean;
  hostAdminIdentity?: string;
}

export function syncModAll(
  paths: AppPaths,
  settings: NoHesiSettings,
  options?: SyncModAllOptions
): ModSyncResult {
  const syncedTargets: string[] = [];
  const warnings: string[] = [];
  let pendingServerRestart = false;

  const effectiveSettings: NoHesiSettings = {
    ...settings,
    adminPlayers: resolveEffectiveAdminPlayers(settings, options?.hostAdminIdentity),
  };

  try {
    const modRoot = resolveModRoot();
    const clientModDir = path.join(modRoot, 'client');
    const serverModDir = path.join(modRoot, 'server');

    if (!safeExists(clientModDir)) {
      const status = getModSyncStatus(
        paths,
        undefined,
        effectiveSettings,
        options?.hostAdminIdentity
      );
      return {
        ok: false,
        syncedTargets,
        warnings,
        error: `Pasta do mod cliente não encontrada em: ${clientModDir}`,
        status,
      };
    }

    const syncMeta = computeModSyncMeta(
      modRoot,
      effectiveSettings,
      options?.hostAdminIdentity
    );
    const zipBuffer = buildClientModZip(clientModDir, effectiveSettings, syncMeta);

    // Always produce a standalone copy at <repoRoot>/dist-mod/NoHesi.zip
    try {
      const distModDir = resolveDistModDir(modRoot);
      fs.mkdirSync(distModDir, { recursive: true });
      const distZipPath = path.join(distModDir, 'NoHesi.zip');
      writeBufferAtomicIfChanged(distZipPath, zipBuffer);
      syncedTargets.push(distZipPath);
    } catch (err) {
      warnings.push(
        `Não foi possível gravar cópia em dist-mod/NoHesi.zip: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }

    // 1. BeamMP Server targets (Client zip + Server plugin)
    if (paths.beammpServerExe) {
      const serverDir = path.dirname(paths.beammpServerExe);
      const clientResDir = path.join(serverDir, 'Resources', 'Client');
      const serverPluginDir = path.join(serverDir, 'Resources', 'Server', 'NoHesi');
      const serverRunning = !options?.ignoreRunningServer && isBeamMPServerRunning();
      const serverClientZip = path.join(clientResDir, 'NoHesi.zip');
      const serverPluginMain = path.join(serverPluginDir, 'main.lua');

      const serverAlreadySynced =
        safeExists(serverClientZip) &&
        safeExists(serverPluginMain) &&
        doesSyncMetaMatch(readZipSyncMeta(serverClientZip), syncMeta, true) &&
        doesSyncMetaMatch(readServerPluginSyncMeta(serverPluginDir), syncMeta, true);

      if (serverRunning && !serverAlreadySynced) {
        // Never partially overwrite Resources/Server/NoHesi/config.json or .lua live while server runs
        pendingServerRestart = true;
        warnings.push(
          'BeamMP-Server está em execução — reinicia o servidor para aplicar alterações ao mod e à configuração.'
        );
      } else if (serverRunning && serverAlreadySynced) {
        syncedTargets.push(serverClientZip, serverPluginDir);
      } else {
        fs.mkdirSync(clientResDir, { recursive: true });
        writeBufferAtomicIfChanged(serverClientZip, zipBuffer);
        syncedTargets.push(serverClientZip);

        fs.mkdirSync(serverPluginDir, { recursive: true });
        if (safeExists(serverModDir)) {
          copyDirectoryRecursive(serverModDir, serverPluginDir);
          cleanObsoleteServerLuaFiles(serverModDir, serverPluginDir);
        } else {
          warnings.push(`Pasta do plugin de servidor não encontrada em: ${serverModDir}`);
        }

        const serverConfigPath = path.join(serverPluginDir, 'config.json');
        const serverConfigPayload: Record<string, unknown> = { ...effectiveSettings };
        if (typeof options?.ipcToken === 'string' && /^[A-Fa-f0-9]{16,64}$/.test(options.ipcToken)) {
          serverConfigPayload.ipcToken = options.ipcToken;
        }
        writeUtf8NoBomAtomic(serverConfigPath, JSON.stringify(serverConfigPayload, null, 2) + '\n');
        writeUtf8NoBomAtomic(
          path.join(serverPluginDir, SERVER_SYNC_META_FILENAME),
          JSON.stringify(syncMeta, null, 2) + '\n'
        );
        syncedTargets.push(serverPluginDir);
      }
    } else {
      warnings.push(
        'Caminho do BeamMP-Server.exe não configurado — mod de servidor ignorado (apenas dist-mod/NoHesi.zip gerado).'
      );
    }

    // 2. BeamNG Solo mods target (guard against hot-overwriting mounted zip while BeamNG runs)
    if (paths.beamngUserDir) {
      const modsDir = path.join(paths.beamngUserDir, 'mods');
      fs.mkdirSync(modsDir, { recursive: true });
      const soloZipPath = path.join(modsDir, 'NoHesi.zip');
      const alreadyExists = safeExists(soloZipPath);
      const beamngRunning = isBeamNGRunning();
      let isIdentical = false;
      if (alreadyExists) {
        try {
          const existing = fs.readFileSync(soloZipPath);
          isIdentical = existing.length === zipBuffer.length && Buffer.compare(existing, zipBuffer) === 0;
        } catch {
          isIdentical = false;
        }
      }

      if (alreadyExists && !isIdentical && beamngRunning) {
        warnings.push(
          'BeamNG.drive está aberto — fecha o jogo antes de sincronizar o NoHesi.zip para evitar Fatal Lua Error ao recarregar o mod em tempo real.'
        );
      } else {
        if (!isIdentical) {
          writeBufferAtomicIfChanged(soloZipPath, zipBuffer);
        }
        // Re-enable NoHesi.zip + ALL installed custom maps (Shutoko C1) + ALL installed Car Packs in mods/db.json
        if (!beamngRunning) {
          ensureAllNoHesiModsActiveInBeamngDb(paths.beamngUserDir);
          try {
            cleanupStaleHudDuplicates(paths.beamngUserDir);
          } catch {
            // Non-fatal HUD layout cleanup
          }
        }
        syncedTargets.push(soloZipPath);
      }
    } else {
      warnings.push(
        'Pasta de utilizador do BeamNG não configurada — sincronização para Modo Solo ignorada.'
      );
    }

    // 3. Pre-seed BeamMP-Launcher/Resources/NoHesi-<sha256_8>.zip for instant cache hit on server join
    if (paths.beammpLauncherExe && safeExists(paths.beammpLauncherExe)) {
      try {
        const mpResDir = path.join(path.dirname(paths.beammpLauncherExe), 'Resources');
        fs.mkdirSync(mpResDir, { recursive: true });
        const zipSha8 = crypto.createHash('sha256').update(zipBuffer).digest('hex').slice(0, 8);
        const cachedName = `NoHesi-${zipSha8}.zip`;
        const cachedPath = path.join(mpResDir, cachedName);
        writeBufferAtomicIfChanged(cachedPath, zipBuffer);

        const modsJsonPath = path.join(mpResDir, 'mods.json');
        let modsData: Record<string, number> = {};
        if (safeExists(modsJsonPath)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(modsJsonPath, 'utf-8'));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              modsData = parsed as Record<string, number>;
            }
          } catch {
            modsData = {};
          }
        }
        const ts = Date.now();
        modsData['NoHesi.zip'] = ts;
        modsData[cachedName] = ts;
        writeUtf8NoBomAtomic(modsJsonPath, JSON.stringify(modsData));
      } catch {
        // Non-fatal cache seed
      }
    }

    const now = Date.now();
    const status = getModSyncStatus(paths, now, effectiveSettings, options?.hostAdminIdentity);
    if (pendingServerRestart) {
      status.pendingServerRestart = true;
      status.inSync = false;
      status.outOfSyncReason = 'Reinicia o servidor para aplicar alterações.';
    }

    return {
      ok: true,
      syncedTargets,
      warnings,
      pendingServerRestart,
      status,
    };
  } catch (err) {
    const status = getModSyncStatus(
      paths,
      undefined,
      effectiveSettings,
      options?.hostAdminIdentity
    );
    return {
      ok: false,
      syncedTargets,
      warnings,
      pendingServerRestart,
      error: err instanceof Error ? err.message : String(err),
      status,
    };
  }
}
