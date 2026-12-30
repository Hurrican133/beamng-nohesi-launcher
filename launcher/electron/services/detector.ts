import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AppPaths, DetectionResult, PathStatusItem } from '../../src/types/ipc';

function safeExists(targetPath: string): boolean {
  if (!targetPath) return false;
  try {
    return fs.existsSync(targetPath);
  } catch {
    return false;
  }
}

function safeIsFile(targetPath: string): boolean {
  if (!targetPath) return false;
  try {
    return fs.statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function safeIsDirectory(targetPath: string): boolean {
  if (!targetPath) return false;
  try {
    return fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function safeReadFile(targetPath: string): string | null {
  try {
    return fs.readFileSync(targetPath, 'utf-8');
  } catch {
    return null;
  }
}

function safeReaddir(targetPath: string): fs.Dirent[] {
  try {
    return fs.readdirSync(targetPath, { withFileTypes: true });
  } catch {
    return [];
  }
}

/**
 * Extracts Steam library root paths from a `libraryfolders.vdf` file.
 */
export function parseSteamLibraryFolders(vdfContent: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  // Modern VDF uses `"path" "C:\\Program Files (x86)\\Steam"`
  const pathRegex = /"path"\s+"([^"]+)"/gi;
  let match: RegExpExecArray | null;
  while ((match = pathRegex.exec(vdfContent)) !== null) {
    const raw = match[1].replace(/\\\\/g, '\\').trim();
    if (raw) {
      const normalized = path.normalize(raw);
      const key = normalized.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push(normalized);
      }
    }
  }

  // Legacy VDF used numeric keys directly mapping to paths `"1" "D:\\SteamLibrary"`
  const legacyRegex = /^\s*"\d+"\s+"([A-Za-z]:\\[^"]+)"/gm;
  while ((match = legacyRegex.exec(vdfContent)) !== null) {
    const raw = match[1].replace(/\\\\/g, '\\').trim();
    if (raw) {
      const normalized = path.normalize(raw);
      const key = normalized.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push(normalized);
      }
    }
  }

  return results;
}

function findBeamNGExeInDir(dir: string): string | null {
  if (!safeIsDirectory(dir)) return null;
  const candidates = [
    path.join(dir, 'BeamNG.drive.exe'),
    path.join(dir, 'Bin64', 'BeamNG.drive.x64.exe'),
  ];
  for (const exe of candidates) {
    if (safeIsFile(exe)) {
      return exe;
    }
  }
  return null;
}

function compareVersionNames(a: string, b: string): number {
  const partsA = a.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const partsB = b.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i += 1) {
    const va = partsA[i] ?? 0;
    const vb = partsB[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return a.localeCompare(b);
}

function getWorkspaceCandidates(): string[] {
  const roots = new Set<string>();
  const possible = [
    process.cwd(),
    path.resolve(process.cwd(), '..'),
    path.resolve(__dirname, '../../../..'),
    path.resolve(__dirname, '../../..'),
  ];
  for (const dir of possible) {
    if (safeIsDirectory(dir)) {
      roots.add(path.normalize(dir));
    }
  }
  return Array.from(roots);
}

export function detectBeamNGInstallDir(): string {
  const vdfPaths = [
    'C:\\Program Files (x86)\\Steam\\steamapps\\libraryfolders.vdf',
    'C:\\Program Files\\Steam\\steamapps\\libraryfolders.vdf',
  ];

  const candidateDirs: string[] = [];

  for (const vdfPath of vdfPaths) {
    const content = safeReadFile(vdfPath);
    if (content) {
      const libs = parseSteamLibraryFolders(content);
      for (const lib of libs) {
        candidateDirs.push(path.join(lib, 'steamapps', 'common', 'BeamNG.drive'));
      }
    }
  }

  const drives = ['C:', 'D:', 'E:'];
  for (const drive of drives) {
    candidateDirs.push(
      path.join(`${drive}\\`, 'Program Files (x86)', 'Steam', 'steamapps', 'common', 'BeamNG.drive'),
      path.join(`${drive}\\`, 'Program Files', 'Steam', 'steamapps', 'common', 'BeamNG.drive'),
      path.join(`${drive}\\`, 'SteamLibrary', 'steamapps', 'common', 'BeamNG.drive'),
      path.join(`${drive}\\`, 'Steam', 'steamapps', 'common', 'BeamNG.drive'),
      path.join(`${drive}\\`, 'Games', 'BeamNG.drive'),
      path.join(`${drive}\\`, 'BeamNG.drive')
    );
  }

  const checked = new Set<string>();
  for (const dir of candidateDirs) {
    const normalized = path.normalize(dir);
    const key = normalized.toLowerCase();
    if (checked.has(key)) continue;
    checked.add(key);
    if (findBeamNGExeInDir(normalized)) {
      return normalized;
    }
  }

  return '';
}

export function detectBeamNGUserDir(): string {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const userProfile = process.env.USERPROFILE || os.homedir();

  const baseCandidates = [
    path.join(localAppData, 'BeamNG.drive'),
    path.join(localAppData, 'BeamNG', 'BeamNG.drive'),
    path.join(userProfile, 'Documents', 'BeamNG.drive'),
  ];

  for (const baseDir of baseCandidates) {
    if (!safeIsDirectory(baseDir)) continue;

    // BeamNG 0.35+ may use a `current` folder or versioned folders like `0.34`, `0.35`
    const currentDir = path.join(baseDir, 'current');
    if (safeIsDirectory(currentDir)) {
      return currentDir;
    }

    const entries = safeReaddir(baseDir).filter((d) => d.isDirectory());
    const versionDirs = entries
      .map((d) => d.name)
      .filter((name) => /^\d+(\.\d+)+$/.test(name))
      .sort(compareVersionNames);

    if (versionDirs.length > 0) {
      return path.join(baseDir, versionDirs[versionDirs.length - 1]);
    }

    if (safeIsDirectory(path.join(baseDir, 'mods')) || safeIsDirectory(path.join(baseDir, 'settings'))) {
      return baseDir;
    }
  }

  return '';
}

export function detectBeamMPLauncherExe(): string {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');

  const candidates = [
    path.join(appData, 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
    path.join(localAppData, 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
    'C:\\BeamMP\\BeamMP-Launcher.exe',
    'C:\\BeamMP-Launcher\\BeamMP-Launcher.exe',
    'C:\\Program Files\\BeamMP-Launcher\\BeamMP-Launcher.exe',
    'C:\\Program Files (x86)\\BeamMP-Launcher\\BeamMP-Launcher.exe',
    'D:\\BeamMP\\BeamMP-Launcher.exe',
  ];

  for (const ws of getWorkspaceCandidates()) {
    candidates.push(
      path.join(ws, 'BeamMP-Launcher.exe'),
      path.join(ws, 'BeamMP', 'BeamMP-Launcher.exe'),
      path.join(ws, 'BeamMP-Launcher', 'BeamMP-Launcher.exe')
    );
  }

  for (const exe of candidates) {
    if (safeIsFile(exe)) {
      return path.normalize(exe);
    }
  }

  return '';
}

function getLauncherUserDataDir(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as typeof import('electron');
    if (electron?.app?.getPath) {
      return electron.app.getPath('userData');
    }
  } catch {
    // Running outside Electron (e.g. unit tests)
  }
  return '';
}

export function detectBeamMPServerExe(): string {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const userProfile = process.env.USERPROFILE || os.homedir();
  const userDataDir = getLauncherUserDataDir();

  const candidates: string[] = [];

  if (userDataDir) {
    candidates.push(path.join(userDataDir, 'beammp-server', 'BeamMP-Server.exe'));
  }

  candidates.push(
    path.join(appData, 'beamng-nohesi-launcher', 'beammp-server', 'BeamMP-Server.exe'),
    'C:\\BeamMP\\BeamMP-Server.exe',
    'C:\\BeamMP-Server\\BeamMP-Server.exe',
    'D:\\BeamMP\\BeamMP-Server.exe',
    'D:\\BeamMP-Server\\BeamMP-Server.exe',
    'E:\\BeamMP-Server\\BeamMP-Server.exe',
    path.join(appData, 'BeamMP-Launcher', 'BeamMP-Server.exe'),
    path.join(localAppData, 'BeamMP-Launcher', 'BeamMP-Server.exe'),
    path.join(userProfile, 'Desktop', 'BeamMP-Server', 'BeamMP-Server.exe'),
    path.join(userProfile, 'Documents', 'BeamMP-Server', 'BeamMP-Server.exe')
  );

  for (const ws of getWorkspaceCandidates()) {
    candidates.push(
      path.join(ws, 'BeamMP-Server.exe'),
      path.join(ws, 'server', 'BeamMP-Server.exe'),
      path.join(ws, 'BeamMP', 'BeamMP-Server.exe'),
      path.join(ws, 'BeamMP-Server', 'BeamMP-Server.exe')
    );
  }

  for (const exe of candidates) {
    if (safeIsFile(exe)) {
      return path.normalize(exe);
    }
  }

  return '';
}

function checkBeamNGInstall(dir: string): PathStatusItem {
  if (!dir) {
    return { found: false, path: '', detail: 'Pasta de instalação não configurada' };
  }
  const exe = findBeamNGExeInDir(dir);
  if (exe) {
    return { found: true, path: dir, detail: path.basename(exe) };
  }
  if (safeIsDirectory(dir)) {
    return { found: false, path: dir, detail: 'BeamNG.drive.exe não encontrado nesta pasta' };
  }
  return { found: false, path: dir, detail: 'Pasta não encontrada' };
}

function checkBeamNGUserDir(dir: string): PathStatusItem {
  if (!dir) {
    return { found: false, path: '', detail: 'Pasta de utilizador não configurada' };
  }
  if (safeIsDirectory(dir)) {
    const hasMods = safeIsDirectory(path.join(dir, 'mods'));
    return {
      found: true,
      path: dir,
      detail: hasMods ? 'Pasta mods/ pronta' : 'Pasta válida (mods/ será criada ao sincronizar)',
    };
  }
  return { found: false, path: dir, detail: 'Pasta não encontrada' };
}

function checkExe(exePath: string, expectedName: string): PathStatusItem {
  if (!exePath) {
    return { found: false, path: '', detail: `${expectedName} não configurado` };
  }
  if (safeIsFile(exePath)) {
    return { found: true, path: exePath, detail: path.basename(exePath) };
  }
  if (safeExists(exePath)) {
    return { found: false, path: exePath, detail: 'Seleciona o ficheiro .exe e não a pasta' };
  }
  return { found: false, path: exePath, detail: 'Ficheiro não encontrado' };
}

export function checkPaths(paths: AppPaths): DetectionResult {
  return {
    beamngInstallDir: checkBeamNGInstall(paths.beamngInstallDir),
    beamngUserDir: checkBeamNGUserDir(paths.beamngUserDir),
    beammpLauncherExe: checkExe(paths.beammpLauncherExe, 'BeamMP-Launcher.exe'),
    beammpServerExe: checkExe(paths.beammpServerExe, 'BeamMP-Server.exe'),
  };
}

export function autoDetectPaths(existing?: Partial<AppPaths>): {
  paths: AppPaths;
  status: DetectionResult;
} {
  const current: AppPaths = {
    beamngInstallDir: existing?.beamngInstallDir || '',
    beamngUserDir: existing?.beamngUserDir || '',
    beammpLauncherExe: existing?.beammpLauncherExe || '',
    beammpServerExe: existing?.beammpServerExe || '',
  };

  const currentStatus = checkPaths(current);

  const merged: AppPaths = {
    beamngInstallDir: currentStatus.beamngInstallDir.found
      ? current.beamngInstallDir
      : detectBeamNGInstallDir() || current.beamngInstallDir,
    beamngUserDir: currentStatus.beamngUserDir.found
      ? current.beamngUserDir
      : detectBeamNGUserDir() || current.beamngUserDir,
    beammpLauncherExe: currentStatus.beammpLauncherExe.found
      ? current.beammpLauncherExe
      : detectBeamMPLauncherExe() || current.beammpLauncherExe,
    beammpServerExe: currentStatus.beammpServerExe.found
      ? current.beammpServerExe
      : detectBeamMPServerExe() || current.beammpServerExe,
  };

  return {
    paths: merged,
    status: checkPaths(merged),
  };
}
