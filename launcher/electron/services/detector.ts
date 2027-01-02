import { execFile, execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import type { AppPaths, DetectionResult, PathStatusItem } from '../../src/types/ipc';

export type System32ToolName =
  | 'powershell.exe'
  | 'netsh.exe'
  | 'tasklist.exe'
  | 'taskkill.exe'
  | 'tar.exe'
  | 'reg.exe';

export type ManagedWindowsProcessName =
  | 'BeamNG.drive.x64.exe'
  | 'BeamMP-Launcher.exe'
  | 'BeamMP-Server.exe';

const ALLOWED_MANAGED_PROCESS_NAMES: ReadonlySet<string> = new Set<ManagedWindowsProcessName>([
  'BeamNG.drive.x64.exe',
  'BeamMP-Launcher.exe',
  'BeamMP-Server.exe',
]);

const WINDOWS_RESERVED_BASENAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const PROCESS_CHECK_TIMEOUT_MS = 3500;
const BEAMMP_DB_ZIP_RE = /^beammp.*\.zip$/i;

export function getSystemRoot(): string {
  const raw = (process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows').trim();
  return raw || 'C:\\Windows';
}

export function resolveSystem32Tool(tool: System32ToolName): string {
  const sysRoot = getSystemRoot();
  if (tool === 'powershell.exe') {
    return path.join(sysRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  }
  return path.join(sysRoot, 'System32', tool);
}

function parseTasklistCsvHasImage(stdout: string, imageName: string): boolean {
  const targetLower = imageName.toLowerCase();
  const lines = String(stdout ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.some((line) => {
    if (!line.startsWith('"')) return false;
    const closingQuoteIdx = line.indexOf('"', 1);
    if (closingQuoteIdx === -1) return false;
    const firstColumn = line.slice(1, closingQuoteIdx).trim().toLowerCase();
    return firstColumn === targetLower;
  });
}

export function isWindowsProcessRunningSync(imageName: ManagedWindowsProcessName): boolean {
  if (process.platform !== 'win32' || !ALLOWED_MANAGED_PROCESS_NAMES.has(imageName)) {
    return false;
  }
  try {
    const tasklistPath = resolveSystem32Tool('tasklist.exe');
    const result = spawnSync(
      tasklistPath,
      ['/FI', `IMAGENAME eq ${imageName}`, '/NH', '/FO', 'CSV'],
      {
        cwd: getSystemRoot(),
        encoding: 'utf8',
        windowsHide: true,
        timeout: PROCESS_CHECK_TIMEOUT_MS,
      }
    );
    if (result.error || result.status !== 0 || typeof result.stdout !== 'string') {
      return false;
    }
    return parseTasklistCsvHasImage(result.stdout, imageName);
  } catch {
    return false;
  }
}

export function isWindowsProcessRunningAsync(
  imageName: ManagedWindowsProcessName
): Promise<boolean> {
  if (process.platform !== 'win32' || !ALLOWED_MANAGED_PROCESS_NAMES.has(imageName)) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    try {
      const tasklistPath = resolveSystem32Tool('tasklist.exe');
      execFile(
        tasklistPath,
        ['/FI', `IMAGENAME eq ${imageName}`, '/NH', '/FO', 'CSV'],
        {
          cwd: getSystemRoot(),
          encoding: 'utf8',
          windowsHide: true,
          timeout: PROCESS_CHECK_TIMEOUT_MS,
        },
        (err, stdout) => {
          if (err || typeof stdout !== 'string') {
            resolve(false);
            return;
          }
          resolve(parseTasklistCsvHasImage(stdout, imageName));
        }
      );
    } catch {
      resolve(false);
    }
  });
}

export function isBeamNGRunning(): boolean {
  return isWindowsProcessRunningSync('BeamNG.drive.x64.exe');
}

export function isBeamMPServerRunning(): boolean {
  return isWindowsProcessRunningSync('BeamMP-Server.exe');
}

/**
 * Ensures every specified `.zip` file present in `<beamngUserDir>/mods/` is marked
 * `"active": true` in BeamNG's `<beamngUserDir>/mods/db.json` (UTF-8 without BOM),
 * so newly installed maps/car packs and `NoHesi.zip` are immediately active in Solo mode.
 */
export function activateModsInBeamngDb(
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
      if (BEAMMP_DB_ZIP_RE.test(lowerFilename)) continue;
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
      const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.${Math.random()
        .toString(16)
        .slice(2, 8)}.tmp`;
      try {
        fs.writeFileSync(tmpPath, JSON.stringify(parsed, null, 2) + '\n', 'utf-8');
        fs.renameSync(tmpPath, dbPath);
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
    return enabledCount;
  } catch {
    // Non-fatal: BeamNG will regenerate db.json automatically if locked or malformed
    return 0;
  }
}

/**
 * Guards filenames against Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`,
 * `COM1-9`, `LPT1-9`) and caps overall length (default 120 chars) to avoid `MAX_PATH` issues.
 */
export function guardWindowsReservedName(
  fileName: string,
  fallback = 'file',
  maxLen = 120
): string {
  const cleaned = path.basename(String(fileName ?? '')).trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }

  const ext = path.extname(cleaned);
  let stem = ext ? cleaned.slice(0, -ext.length) : cleaned;
  // Trailing dots/spaces are silently stripped by Windows filesystem APIs
  stem = stem.replace(/[. ]+$/, '');
  if (!stem) {
    stem = fallback.replace(/\.[^.]+$/, '') || 'file';
  }

  // Check stem before first dot as well (e.g. `CON.txt` or `NUL.foo.zip`)
  const firstSegment = stem.split('.')[0] || stem;
  if (WINDOWS_RESERVED_BASENAME_RE.test(stem) || WINDOWS_RESERVED_BASENAME_RE.test(firstSegment)) {
    stem = `_${stem}`;
  }

  const allowedStemLen = Math.max(8, maxLen - ext.length);
  if (stem.length > allowedStemLen) {
    stem = stem.slice(0, allowedStemLen).replace(/[. ]+$/, '') || 'file';
  }

  return `${stem}${ext}`;
}

function isNonPublicIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = nums;

  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT / Tailscale
  if (a === 127) return true; // 127.0.0.0/8 Loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 Link-Local / Metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true; // 224.0.0.0/4 Multicast & 240.0.0.0/4 Reserved/Broadcast
  return false;
}

function expandIpv6ToWords(rawIpv6: string): number[] | null {
  const withoutZone = rawIpv6.split('%')[0].toLowerCase();
  // Convert trailing dotted-quad IPv4 (e.g. ::ffff:127.0.0.1) into two 16-bit hex words
  let normalized = withoutZone;
  const v4TailMatch = normalized.match(/:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v4TailMatch) {
    const octets = v4TailMatch[1].split('.').map((p) => Number(p));
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = normalized.slice(0, normalized.length - v4TailMatch[1].length) + `${hi}:${lo}`;
  }

  const halves = normalized.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 0)) {
    return null;
  }

  const all = [...left, ...Array<string>(Math.max(0, missing)).fill('0'), ...right];
  if (all.length !== 8) return null;

  const words: number[] = [];
  for (const w of all) {
    if (!/^[0-9a-f]{1,4}$/i.test(w)) return null;
    words.push(Number.parseInt(w, 16));
  }
  return words;
}

/**
 * Returns true if `rawIp` is a loopback, RFC1918 private, link-local, CGNAT,
 * IPv6 ULA/link-local/multicast/IPv4-mapped-private, or otherwise non-public IP address.
 */
export function isPrivateOrNonPublicIp(rawIp: string): boolean {
  const cleaned = String(rawIp ?? '')
    .trim()
    .replace(/^\[|\]$/g, '')
    .split('%')[0];
  const ipVersion = net.isIP(cleaned);
  if (ipVersion === 4) {
    return isNonPublicIpv4(cleaned);
  }
  if (ipVersion === 6) {
    const words = expandIpv6ToWords(cleaned);
    if (!words) return true;

    const allZero = words.every((w) => w === 0);
    if (allZero) return true; // ::
    const isLoopback = words.slice(0, 7).every((w) => w === 0) && words[7] === 1;
    if (isLoopback) return true; // ::1

    // IPv4-mapped (::ffff:0:0/96) or IPv4-compatible (::/96) or NAT64 well-known (64:ff9b::/96)
    const isV4Mapped =
      words[0] === 0 &&
      words[1] === 0 &&
      words[2] === 0 &&
      words[3] === 0 &&
      words[4] === 0 &&
      (words[5] === 0xffff || words[5] === 0);
    const isNat64 =
      words[0] === 0x0064 &&
      words[1] === 0xff9b &&
      words[2] === 0 &&
      words[3] === 0 &&
      words[4] === 0 &&
      words[5] === 0;
    if (isV4Mapped || isNat64) {
      const embeddedIpv4 = `${(words[6] >> 8) & 0xff}.${words[6] & 0xff}.${(words[7] >> 8) & 0xff}.${words[7] & 0xff}`;
      return isNonPublicIpv4(embeddedIpv4);
    }

    // ULA fc00::/7
    if ((words[0] & 0xfe00) === 0xfc00) return true;
    // Link-local fe80::/10
    if ((words[0] & 0xffc0) === 0xfe80) return true;
    // Deprecated site-local fec0::/10
    if ((words[0] & 0xffc0) === 0xfec0) return true;
    // Multicast ff00::/8
    if ((words[0] & 0xff00) === 0xff00) return true;
    // Discard 100::/64
    if (words[0] === 0x0100 && words[1] === 0 && words[2] === 0 && words[3] === 0) return true;
    // Documentation 2001:db8::/32
    if (words[0] === 0x2001 && words[1] === 0x0db8) return true;

    return false;
  }
  return false;
}

/**
 * Validates that a URL is strictly HTTPS, has no embedded credentials, and targets
 * a public host (blocking loopback, RFC1918, link-local, CGNAT, IPv6 ULA, `.local`, etc.).
 */
export function isPublicHttpsUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\x00-\x1f\r\n]/.test(trimmed)) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
  if (!host) return false;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host.endsWith('.lan')
  ) {
    return false;
  }

  // Reject single-integer or hex/octal IPv4 obfuscation (e.g. https://2130706433 or https://0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return false;
  }

  const ipVer = net.isIP(host);
  if (ipVer !== 0) {
    return !isPrivateOrNonPublicIp(host);
  }

  // Require at least one dot for public DNS hostnames (blocks bare intranet hostnames like https://router/)
  if (!host.includes('.')) {
    return false;
  }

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

function readSteamPathFromRegistry(): string {
  if (process.platform !== 'win32') return '';
  try {
    const regExe = resolveSystem32Tool('reg.exe');
    const out = execFileSync(
      regExe,
      ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'],
      {
        cwd: getSystemRoot(),
        encoding: 'utf8',
        windowsHide: true,
        timeout: 1500,
      }
    );
    const match = out.match(/SteamPath\s+REG_SZ\s+(.+)/i);
    if (match?.[1]) {
      const cleaned = match[1].trim().replace(/\//g, '\\');
      if (cleaned && safeIsDirectory(cleaned)) {
        return path.normalize(cleaned);
      }
    }
  } catch {
    // Steam registry key unavailable or reg.exe restricted
  }
  return '';
}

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
  // Never scan process.cwd() in packaged/portable builds (e.g. when launched from Downloads)
  if (isElectronPackaged()) {
    return [];
  }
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
  const vdfPaths: string[] = [];
  const regSteamPath = readSteamPathFromRegistry();
  if (regSteamPath) {
    vdfPaths.push(path.join(regSteamPath, 'steamapps', 'libraryfolders.vdf'));
  }
  vdfPaths.push(
    'C:\\Program Files (x86)\\Steam\\steamapps\\libraryfolders.vdf',
    'C:\\Program Files\\Steam\\steamapps\\libraryfolders.vdf'
  );

  const candidateDirs: string[] = [];
  if (regSteamPath) {
    candidateDirs.push(path.join(regSteamPath, 'steamapps', 'common', 'BeamNG.drive'));
  }

  for (const vdfPath of vdfPaths) {
    const content = safeReadFile(vdfPath);
    if (content) {
      const libs = parseSteamLibraryFolders(content);
      for (const lib of libs) {
        candidateDirs.push(path.join(lib, 'steamapps', 'common', 'BeamNG.drive'));
      }
    }
  }

  const drives = ['C:', 'D:', 'E:', 'F:'];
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

  // Check modern BeamNG 0.35+ (`Local\BeamNG\BeamNG.drive\current`) FIRST before legacy `Local\BeamNG.drive`
  const modernCurrentDir = path.join(localAppData, 'BeamNG', 'BeamNG.drive', 'current');
  if (safeIsDirectory(modernCurrentDir)) {
    return modernCurrentDir;
  }

  const baseCandidates = [
    path.join(localAppData, 'BeamNG', 'BeamNG.drive'),
    path.join(localAppData, 'BeamNG.drive'),
    path.join(userProfile, 'Documents', 'BeamNG.drive'),
  ];

  for (const baseDir of baseCandidates) {
    if (!safeIsDirectory(baseDir)) continue;

    // BeamNG 0.35+ uses a `current` folder or versioned folders like `0.34`, `0.35`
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

function readBeamMPLauncherFromRegistry(): string {
  if (process.platform !== 'win32') return '';
  const regExe = resolveSystem32Tool('reg.exe');
  const uninstallHives = [
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  ];

  const tryExtractExe = (rawVal: string): string => {
    const cleaned = rawVal.trim().replace(/^"(.*)"$/, '$1').trim();
    if (!cleaned) return '';

    // DisplayIcon may look like: D:\BeamMP-Launcher\BeamMP-Launcher.exe,0
    const withoutIconIndex = cleaned.replace(/,-?\d+$/, '').replace(/^"(.*)"$/, '$1').trim();
    if (/beammp-launcher\.exe$/i.test(withoutIconIndex) && safeIsFile(withoutIconIndex)) {
      return path.normalize(withoutIconIndex);
    }

    // InstallLocation / Inno Setup: App Path directory
    if (safeIsDirectory(withoutIconIndex)) {
      const inDir = path.join(withoutIconIndex, 'BeamMP-Launcher.exe');
      if (safeIsFile(inDir)) {
        return path.normalize(inDir);
      }
    }

    // UninstallString may look like: "D:\BeamMP-Launcher\unins000.exe" /SILENT
    const quotedExeMatch = cleaned.match(/^"([^"]+\.exe)"/i) || cleaned.match(/^([^\s"]+\.exe)/i);
    if (quotedExeMatch?.[1]) {
      const dir = path.dirname(quotedExeMatch[1]);
      const sibling = path.join(dir, 'BeamMP-Launcher.exe');
      if (safeIsFile(sibling)) {
        return path.normalize(sibling);
      }
    }

    return '';
  };

  for (const hive of uninstallHives) {
    try {
      const out = execFileSync(regExe, ['query', hive, '/s', '/f', 'BeamMP-Launcher'], {
        cwd: getSystemRoot(),
        encoding: 'utf8',
        windowsHide: true,
        timeout: 2000,
      });
      const lines = out.split(/\r?\n/);
      for (const line of lines) {
        const regMatch = line.match(/^\s+.+?\s+REG_(?:EXPAND_)?SZ\s+(.+)$/i);
        if (!regMatch?.[1]) continue;
        const resolved = tryExtractExe(regMatch[1]);
        if (resolved) {
          return resolved;
        }
      }
    } catch {
      // Hive absent or no matches (reg.exe returns exit code 1 when 0 matches)
    }
  }

  return '';
}

export function detectBeamMPLauncherExe(): string {
  const fromRegistry = readBeamMPLauncherFromRegistry();
  if (fromRegistry) {
    return fromRegistry;
  }

  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');

  const candidates: string[] = [
    path.join(appData, 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
    path.join(localAppData, 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
    'D:\\BeamMP-Launcher\\BeamMP-Launcher.exe',
  ];

  const drives = ['C:', 'D:', 'E:', 'F:'];
  for (const drive of drives) {
    candidates.push(
      path.join(`${drive}\\`, 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
      path.join(`${drive}\\`, 'BeamMP', 'BeamMP-Launcher.exe'),
      path.join(`${drive}\\`, 'Program Files', 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
      path.join(`${drive}\\`, 'Program Files (x86)', 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
      path.join(`${drive}\\`, 'Games', 'BeamMP-Launcher', 'BeamMP-Launcher.exe'),
      path.join(`${drive}\\`, 'Games', 'BeamMP', 'BeamMP-Launcher.exe')
    );
  }

  for (const ws of getWorkspaceCandidates()) {
    candidates.push(
      path.join(ws, 'BeamMP-Launcher.exe'),
      path.join(ws, 'BeamMP', 'BeamMP-Launcher.exe'),
      path.join(ws, 'BeamMP-Launcher', 'BeamMP-Launcher.exe')
    );
  }

  const seen = new Set<string>();
  for (const exe of candidates) {
    const normalized = path.normalize(exe);
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (safeIsFile(normalized)) {
      return normalized;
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
    'E:\\BeamMP\\BeamMP-Server.exe',
    'E:\\BeamMP-Server\\BeamMP-Server.exe',
    'F:\\BeamMP\\BeamMP-Server.exe',
    'F:\\BeamMP-Server\\BeamMP-Server.exe',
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
