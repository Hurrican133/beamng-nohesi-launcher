import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import AdmZip from 'adm-zip';
import type {
  AppPaths,
  ModSyncResult,
  ModSyncStatus,
  NoHesiSettings,
} from '../../src/types/ipc';

function safeExists(targetPath: string): boolean {
  if (!targetPath) return false;
  try {
    return fs.existsSync(targetPath);
  } catch {
    return false;
  }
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

/**
 * Writes a buffer atomically via `.tmp` + rename, skipping the write completely
 * if the existing file is already byte-identical (prevents unnecessary BeamNG VFS reloads).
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
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, data);
  fs.renameSync(tmpPath, targetPath);
  return true;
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
      fs.copyFileSync(srcPath, destPath);
    }
  }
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

function ensureModActiveInBeamngDb(
  modsDir: string,
  modKey: string,
  zipFilename: string,
  zipSizeBytes: number
): void {
  const dbPath = path.join(modsDir, 'db.json');
  if (!safeExists(dbPath)) {
    return;
  }

  try {
    const raw = fs.readFileSync(dbPath, 'utf-8');
    const parsed = JSON.parse(raw) as {
      header?: Record<string, unknown>;
      mods?: Record<string, Record<string, unknown>>;
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.mods || typeof parsed.mods !== 'object') {
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const existing = parsed.mods[modKey];
    if (existing && typeof existing === 'object') {
      existing.active = true;
      if (existing.stat && typeof existing.stat === 'object') {
        const stat = existing.stat as Record<string, unknown>;
        stat.filesize = zipSizeBytes;
        stat.modtime = nowSec;
        stat.accesstime = nowSec;
      }
    } else {
      parsed.mods[modKey] = {
        active: true,
        dateAdded: nowSec,
        dirname: '/mods/',
        filename: zipFilename,
        fullpath: `/mods/${zipFilename}`,
        modType: 'app',
        modname: modKey,
        stat: {
          accesstime: nowSec,
          createtime: nowSec,
          filesize: zipSizeBytes,
          filetype: 'file',
          modtime: nowSec,
          readonly: false,
        },
      };
    }

    const tmpPath = `${dbPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(parsed, null, 2) + '\n', 'utf-8');
    fs.renameSync(tmpPath, dbPath);
  } catch {
    // Non-fatal: BeamNG will regenerate db.json automatically if locked or malformed
  }
}

export function syncModAll(paths: AppPaths, settings: NoHesiSettings): ModSyncResult {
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

      fs.mkdirSync(clientResDir, { recursive: true });
      const serverClientZip = path.join(clientResDir, 'NoHesi.zip');
      writeBufferAtomicIfChanged(serverClientZip, zipBuffer);
      syncedTargets.push(serverClientZip);

      fs.mkdirSync(serverPluginDir, { recursive: true });
      if (safeExists(serverModDir)) {
        copyDirectoryRecursive(serverModDir, serverPluginDir);
      } else {
        warnings.push(`Pasta do plugin de servidor não encontrada em: ${serverModDir}`);
      }

      const serverConfigPath = path.join(serverPluginDir, 'config.json');
      fs.writeFileSync(serverConfigPath, JSON.stringify(settings, null, 2) + '\n', 'utf-8');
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
      let isIdentical = false;
      if (alreadyExists) {
        try {
          const existing = fs.readFileSync(soloZipPath);
          isIdentical = existing.length === zipBuffer.length && Buffer.compare(existing, zipBuffer) === 0;
        } catch {
          isIdentical = false;
        }
      }

      if (alreadyExists && !isIdentical && isBeamNGRunning()) {
        warnings.push(
          'BeamNG.drive está aberto — fecha o jogo antes de sincronizar o NoHesi.zip para evitar Fatal Lua Error ao recarregar o mod em tempo real.'
        );
      } else {
        if (!isIdentical) {
          writeBufferAtomicIfChanged(soloZipPath, zipBuffer);
        }
        // Ensure BeamNG doesn't leave NoHesi disabled after a previous BeamMP session
        ensureModActiveInBeamngDb(modsDir, 'nohesi', 'NoHesi.zip', zipBuffer.length);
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
