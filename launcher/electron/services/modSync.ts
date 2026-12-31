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
import { isBeamMPServerRunning, isBeamNGRunning } from './detector';
import { inspectMapZip, scanInstalledMaps } from './mapManager';

const BEAMMP_ZIP_RE = /^beammp.*\.zip$/i;
const PRESERVED_SERVER_RUNTIME_FILES = new Set([
  'records.json',
  'barriers.json',
  'spawns.json',
  'config.json',
]);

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

/**
 * Pure testable helper: packages `clientModDir` into a BeamNG-compatible ZIP buffer
 * using forward-slash (`/`) entry paths and injects serialized `settings/nohesi_config.json`.
 */
export function buildClientModZip(clientModDir: string, settings: NoHesiSettings): Buffer {
  if (!safeExists(clientModDir)) {
    throw new Error(`Diretório do mod cliente não encontrado: ${clientModDir}`);
  }

  const zip = new AdmZip();
  const files = walkFilesSorted(clientModDir);

  for (const fullPath of files) {
    const relativePath = path.relative(clientModDir, fullPath);
    const zipEntryPath = relativePath.split(path.sep).join('/');

    // Skip template config; we inject the live serialized settings below
    if (zipEntryPath.toLowerCase() === 'settings/nohesi_config.json') {
      continue;
    }

    const content = fs.readFileSync(fullPath);
    zip.addFile(zipEntryPath, content);
  }

  const configBuffer = Buffer.from(JSON.stringify(settings, null, 2) + '\n', 'utf-8');
  zip.addFile('settings/nohesi_config.json', configBuffer);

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

export function getModSyncStatus(paths: AppPaths, lastSyncedAt?: number): ModSyncStatus {
  const serverDir = paths.beammpServerExe ? path.dirname(paths.beammpServerExe) : '';

  const serverClientZipPath = serverDir
    ? path.join(serverDir, 'Resources', 'Client', 'NoHesi.zip')
    : '';
  const serverPluginPath = serverDir
    ? path.join(serverDir, 'Resources', 'Server', 'NoHesi', 'main.lua')
    : '';
  const beamngSoloZipPath = paths.beamngUserDir
    ? path.join(paths.beamngUserDir, 'mods', 'NoHesi.zip')
    : '';

  const serverClientZipExists = safeExists(serverClientZipPath);
  const serverPluginExists = safeExists(serverPluginPath);
  const beamngSoloZipExists = safeExists(beamngSoloZipPath);

  const hasAnyTarget = Boolean(serverDir || paths.beamngUserDir);
  const serverOk = !serverDir || (serverClientZipExists && serverPluginExists);
  const soloOk = !paths.beamngUserDir || beamngSoloZipExists;

  return {
    serverClientZip: { exists: serverClientZipExists, path: serverClientZipPath },
    serverPlugin: { exists: serverPluginExists, path: serverPluginPath },
    beamngSoloZip: { exists: beamngSoloZipExists, path: beamngSoloZipPath },
    inSync: hasAnyTarget && serverOk && soloOk,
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
  const userDir = (beamngUserDir || '').trim();
  if (!userDir || !Array.isArray(zipFilenames) || zipFilenames.length === 0) {
    return 0;
  }

  const modsDir = path.join(userDir, 'mods');
  const dbPath = path.join(modsDir, 'db.json');
  if (!safeExists(dbPath)) {
    return 0;
  }

  try {
    const raw = fs.readFileSync(dbPath, 'utf-8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw) as {
      header?: Record<string, unknown>;
      mods?: Record<string, Record<string, unknown>>;
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.mods || typeof parsed.mods !== 'object') {
      return 0;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const seenLower = new Set<string>();
    let changed = false;
    let enabledCount = 0;

    for (const rawZipName of zipFilenames) {
      if (typeof rawZipName !== 'string') continue;
      const zipFilename = path.basename(rawZipName.trim());
      if (!zipFilename) continue;
      const lowerFilename = zipFilename.toLowerCase();
      if (!lowerFilename.endsWith('.zip')) continue;
      if (BEAMMP_ZIP_RE.test(lowerFilename)) continue;
      if (seenLower.has(lowerFilename)) continue;
      seenLower.add(lowerFilename);

      const fullZipPath = path.join(modsDir, zipFilename);
      let zipStat: fs.Stats;
      try {
        zipStat = fs.statSync(fullZipPath);
        if (!zipStat.isFile()) continue;
      } catch {
        continue;
      }

      const modKey = zipFilename.replace(/\.zip$/i, '').toLowerCase();
      const targetFullpathLower = `/mods/${lowerFilename}`;

      let existingKey: string | null = null;
      if (parsed.mods[modKey] && typeof parsed.mods[modKey] === 'object') {
        existingKey = modKey;
      } else {
        for (const [key, entry] of Object.entries(parsed.mods)) {
          if (!entry || typeof entry !== 'object') continue;
          const entryFile = String(entry.filename ?? '').toLowerCase();
          const entryFull = String(entry.fullpath ?? '').toLowerCase();
          if (entryFile === lowerFilename || entryFull === targetFullpathLower) {
            existingKey = key;
            break;
          }
        }
      }

      if (existingKey) {
        const existing = parsed.mods[existingKey];
        if (existing.active !== true) {
          existing.active = true;
          changed = true;
        }
        if (existing.stat && typeof existing.stat === 'object') {
          const stat = existing.stat as Record<string, unknown>;
          if (stat.filesize !== zipStat.size) {
            stat.filesize = zipStat.size;
            stat.modtime = nowSec;
            stat.accesstime = nowSec;
            changed = true;
          }
        }
      } else {
        parsed.mods[modKey] = {
          active: true,
          dateAdded: nowSec,
          dirname: '/mods/',
          filename: zipFilename,
          fullpath: `/mods/${zipFilename}`,
          modType: modKey === 'nohesi' ? 'app' : 'unknown',
          modname: modKey,
          stat: {
            accesstime: nowSec,
            createtime: nowSec,
            filesize: zipStat.size,
            filetype: 'file',
            modtime: nowSec,
            readonly: false,
          },
        };
        changed = true;
      }
      enabledCount += 1;
    }

    if (changed) {
      // Preserve UTF-8 without BOM
      writeUtf8NoBomAtomic(dbPath, JSON.stringify(parsed, null, 2) + '\n');
    }
    return enabledCount;
  } catch {
    // Non-fatal: BeamNG will regenerate db.json automatically if locked or malformed
    return 0;
  }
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

export interface SyncModAllOptions {
  ipcToken?: string;
  ignoreRunningServer?: boolean;
}

function readExistingIpcTokenFromDisk(configPath: string): string | undefined {
  try {
    if (!safeExists(configPath)) return undefined;
    const raw = fs.readFileSync(configPath, 'utf-8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed?.ipcToken === 'string' && /^[A-Fa-f0-9]{16,64}$/.test(parsed.ipcToken)) {
      return parsed.ipcToken;
    }
  } catch {
    // ignore
  }
  return undefined;
}

export function syncModAll(
  paths: AppPaths,
  settings: NoHesiSettings,
  options?: SyncModAllOptions
): ModSyncResult {
  const syncedTargets: string[] = [];
  const warnings: string[] = [];

  try {
    const modRoot = resolveModRoot();
    const clientModDir = path.join(modRoot, 'client');
    const serverModDir = path.join(modRoot, 'server');

    if (!safeExists(clientModDir)) {
      const status = getModSyncStatus(paths);
      return {
        ok: false,
        syncedTargets,
        warnings,
        error: `Pasta do mod cliente não encontrada em: ${clientModDir}`,
        status,
      };
    }

    const zipBuffer = buildClientModZip(clientModDir, settings);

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

      fs.mkdirSync(clientResDir, { recursive: true });
      const serverClientZip = path.join(clientResDir, 'NoHesi.zip');
      let serverZipIdentical = false;
      if (safeExists(serverClientZip)) {
        try {
          const existing = fs.readFileSync(serverClientZip);
          serverZipIdentical =
            existing.length === zipBuffer.length && Buffer.compare(existing, zipBuffer) === 0;
        } catch {
          serverZipIdentical = false;
        }
      }

      if (serverRunning && safeExists(serverClientZip) && !serverZipIdentical) {
        warnings.push(
          'BeamMP-Server está em execução — para ou reinicia o servidor para aplicar a atualização de Resources/Client/NoHesi.zip.'
        );
      } else {
        if (!serverZipIdentical) {
          writeBufferAtomicIfChanged(serverClientZip, zipBuffer);
        }
        syncedTargets.push(serverClientZip);
      }

      fs.mkdirSync(serverPluginDir, { recursive: true });
      if (safeExists(serverModDir)) {
        copyDirectoryRecursive(serverModDir, serverPluginDir);
        cleanObsoleteServerLuaFiles(serverModDir, serverPluginDir);
      } else {
        warnings.push(`Pasta do plugin de servidor não encontrada em: ${serverModDir}`);
      }

      const serverConfigPath = path.join(serverPluginDir, 'config.json');
      const serverConfigPayload: Record<string, unknown> = { ...settings };
      if (typeof options?.ipcToken === 'string' && /^[A-Fa-f0-9]{16,64}$/.test(options.ipcToken)) {
        serverConfigPayload.ipcToken = options.ipcToken;
      } else if (serverRunning) {
        const preservedToken = readExistingIpcTokenFromDisk(serverConfigPath);
        if (preservedToken) {
          serverConfigPayload.ipcToken = preservedToken;
        }
      }
      writeUtf8NoBomAtomic(serverConfigPath, JSON.stringify(serverConfigPayload, null, 2) + '\n');
      syncedTargets.push(serverPluginDir);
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
        }
        syncedTargets.push(soloZipPath);
      }
    } else {
      warnings.push(
        'Pasta de utilizador do BeamNG não configurada — sincronização para Modo Solo ignorada.'
      );
    }

    const now = Date.now();
    const status = getModSyncStatus(paths, now);

    return {
      ok: true,
      syncedTargets,
      warnings,
      status,
    };
  } catch (err) {
    const status = getModSyncStatus(paths);
    return {
      ok: false,
      syncedTargets,
      warnings,
      error: err instanceof Error ? err.message : String(err),
      status,
    };
  }
}
