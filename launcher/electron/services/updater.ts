import { spawn } from 'child_process';
import crypto from 'crypto';
import { EventEmitter } from 'events';
import fs from 'fs';
import type http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';
import type { ActionResult, SetUpdateRepoResult, UpdateState } from '../../src/types/ipc';
import { resolveSystem32Tool } from './detector';

const USER_AGENT = 'BeamNG-NoHesi-Launcher';
const MAX_REDIRECTS = 10;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_TEXT_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB
const MIN_VALID_EXE_BYTES = 50 * 1024;
const MAX_UPDATE_DOWNLOAD_BYTES = 512 * 1024 * 1024; // 512 MB hard cap
const MAX_PORTABLE_LOG_BYTES = 512 * 1024; // 512 KB log rotation threshold
const SLUG_RE = /^[A-Za-z0-9_.-]+$/;

const ALLOWED_GITHUB_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
  'codeload.github.com',
]);

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  body?: string;
  html_url?: string;
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
    size?: number;
  }>;
}

/**
 * Strips leading `v`/`V` and compares numeric `major.minor.patch`.
 * Returns `-1` if a < b, `0` if equal, `1` if a > b.
 */
export function compareSemver(a: string, b: string): number {
  const parseParts = (raw: string): [number, number, number] => {
    const cleaned = String(raw ?? '')
      .trim()
      .replace(/^v/i, '')
      .split(/[+-]/)[0];
    const segments = cleaned.split('.');
    const major = Number.parseInt(segments[0] ?? '0', 10);
    const minor = Number.parseInt(segments[1] ?? '0', 10);
    const patch = Number.parseInt(segments[2] ?? '0', 10);
    return [
      Number.isFinite(major) && major >= 0 ? major : 0,
      Number.isFinite(minor) && minor >= 0 ? minor : 0,
      Number.isFinite(patch) && patch >= 0 ? patch : 0,
    ];
  };

  const [aMaj, aMin, aPat] = parseParts(a);
  const [bMaj, bMin, bPat] = parseParts(b);

  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

function isValidSlugSegment(segment: string): boolean {
  if (!segment || segment === '.' || segment === '..') return false;
  return SLUG_RE.test(segment);
}

/**
 * Accepts `owner/repo` or `https://github.com/owner/repo(.git)?` (also supports
 * `http://`, `www.github.com`, trailing slash, or `git@github.com:owner/repo.git`).
 * Returns normalized `owner/repo` or `null` if invalid.
 */
export function normalizeGitHubRepo(input: string): string | null {
  if (typeof input !== 'string') return null;
  let trimmed = input.trim();
  if (!trimmed) return null;

  // Strip trailing slashes
  trimmed = trimmed.replace(/\/+$/, '');

  // Handle SSH form: git@github.com:owner/repo(.git)?
  const sshMatch = trimmed.match(/^git@github\.com:([^/]+)\/([^/]+)$/i);
  if (sshMatch) {
    const owner = sshMatch[1];
    const repo = sshMatch[2].replace(/\.git$/i, '');
    return isValidSlugSegment(owner) && isValidSlugSegment(repo) ? `${owner}/${repo}` : null;
  }

  // Handle full URL form
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'github.com' && host !== 'www.github.com') {
        return null;
      }
      const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
      if (parts.length !== 2) return null;
      const owner = parts[0];
      const repo = parts[1].replace(/\.git$/i, '');
      return isValidSlugSegment(owner) && isValidSlugSegment(repo) ? `${owner}/${repo}` : null;
    } catch {
      return null;
    }
  }

  // Handle bare github.com/owner/repo
  if (/^(www\.)?github\.com\//i.test(trimmed)) {
    const rest = trimmed.replace(/^(www\.)?github\.com\//i, '');
    const parts = rest.split('/');
    if (parts.length !== 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    return isValidSlugSegment(owner) && isValidSlugSegment(repo) ? `${owner}/${repo}` : null;
  }

  // Handle owner/repo(.git)?
  const parts = trimmed.split('/');
  if (parts.length !== 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  return isValidSlugSegment(owner) && isValidSlugSegment(repo) ? `${owner}/${repo}` : null;
}

/**
 * Selects the best Windows `.exe` release asset:
 * - Portable mode: prefers `*Portable*.exe`, then any non-Setup `.exe`, then any `.exe`.
 * - NSIS installed mode: prefers `*Setup*.exe`, then any non-Portable `.exe`, then any `.exe`.
 */
export function selectReleaseAsset(
  assets: ReleaseAsset[],
  isPortable: boolean
): ReleaseAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  const exeAssets = assets.filter(
    (a): a is ReleaseAsset =>
      Boolean(
        a &&
          typeof a.name === 'string' &&
          typeof a.browser_download_url === 'string' &&
          a.browser_download_url.trim().length > 0 &&
          a.name.toLowerCase().endsWith('.exe')
      )
  );

  if (exeAssets.length === 0) return null;

  if (isPortable) {
    const portable = exeAssets.find((a) => /portable/i.test(a.name));
    if (portable) return portable;
    const nonSetup = exeAssets.find((a) => !/setup/i.test(a.name));
    return nonSetup ?? exeAssets[0];
  }

  const setup = exeAssets.find((a) => /setup/i.test(a.name));
  if (setup) return setup;
  const nonPortable = exeAssets.find((a) => !/portable/i.test(a.name));
  return nonPortable ?? exeAssets[0];
}

function getElectronApp(): typeof import('electron').app | null {
  try {
    // Lazy require so pure helpers remain testable outside Electron runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron') as typeof import('electron');
    return electron?.app ?? null;
  } catch {
    return null;
  }
}

function readLauncherPackageJson(): { version?: string; nohesiUpdateRepo?: string } {
  const electronApp = getElectronApp();
  const candidates: string[] = [];
  if (electronApp?.getAppPath) {
    candidates.push(path.join(electronApp.getAppPath(), 'package.json'));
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
          version?: string;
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

function validateTrustedGitHubHttpsUrl(urlStr: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error('URL de transferência inválido.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Apenas ligações HTTPS seguras são permitidas para atualizações.');
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_GITHUB_HOSTS.has(host)) {
    throw new Error(`Host não autorizado para atualização: ${host}`);
  }
  return parsed;
}

function getPrivateUpdatesDir(): string {
  const electronApp = getElectronApp();
  try {
    if (electronApp?.getPath) {
      return path.join(electronApp.getPath('userData'), 'updates');
    }
  } catch {
    // Fallback for unit-test environments without Electron userData
  }
  return path.join(os.tmpdir(), 'nohesi-updates');
}

export function sanitizeUpdateAssetName(rawName: string): string {
  const base = path.basename(String(rawName ?? '')).replace(/[^A-Za-z0-9._-]/g, '_');
  const trimmed = base.replace(/^\.+/, '');
  if (!trimmed || trimmed === '.' || trimmed === '..') {
    return 'BeamNG-NoHesi-Launcher-Update.exe';
  }
  return trimmed.toLowerCase().endsWith('.exe') ? trimmed : `${trimmed}.exe`;
}

export function parseSha256Sums(manifestText: string): Map<string, string> {
  const map = new Map<string, string>();
  const lines = String(manifestText ?? '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (!match) continue;
    const hash = match[1].toLowerCase();
    const fileName = path.basename(match[2].trim().replace(/^\.\//, '')).toLowerCase();
    if (fileName) {
      map.set(fileName, hash);
    }
  }
  return map;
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

function hashesEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

class HttpStatusError extends Error {
  public readonly statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function fetchText(urlStr: string, acceptHeader = '*/*', redirectDepth = 0): Promise<string> {
  return new Promise((resolve, reject) => {
    if (redirectDepth > MAX_REDIRECTS) {
      reject(new Error('Demasiados redirecionamentos ao consultar o GitHub.'));
      return;
    }

    let parsed: URL;
    try {
      parsed = validateTrustedGitHubHttpsUrl(urlStr);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    let settled = false;
    const finishResolve = (val: string) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: acceptHeader,
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, parsed.toString()).toString();
          } catch {
            finishReject(new Error('Cabeçalho de redirecionamento inválido recebido do GitHub.'));
            return;
          }
          fetchText(nextUrl, acceptHeader, redirectDepth + 1).then(finishResolve, finishReject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          if (status === 404) {
            finishReject(
              new HttpStatusError(404, 'Nenhuma release publicada ainda neste repositório.')
            );
            return;
          }
          if (status === 403 || status === 429) {
            finishReject(
              new HttpStatusError(
                status,
                `Limite de pedidos da API do GitHub atingido (HTTP ${status}). Tenta novamente dentro de alguns minutos.`
              )
            );
            return;
          }
          finishReject(
            new HttpStatusError(status, `Erro ao consultar GitHub Releases (HTTP ${status}).`)
          );
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          totalBytes += chunk.length;
          if (totalBytes > MAX_TEXT_RESPONSE_BYTES) {
            res.destroy();
            req.destroy();
            finishReject(new Error('Resposta do GitHub excedeu o limite máximo permitido.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('aborted', () => {
          finishReject(new Error('Ligação ao GitHub interrompida inesperadamente.'));
        });
        res.on('end', () => finishResolve(Buffer.concat(chunks).toString('utf-8')));
        res.on('error', (err) => finishReject(err));
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido ao contactar o GitHub.'));
    });
    req.on('error', (err) => {
      finishReject(new Error(`Falha de ligação à internet: ${err.message}`));
    });
  });
}

async function fetchJson<T>(urlStr: string): Promise<T> {
  const raw = await fetchText(urlStr, 'application/vnd.github+json');
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    throw new Error(
      `Resposta inválida da API do GitHub: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

function downloadFileWithRedirects(
  urlStr: string,
  tmpDestPath: string,
  fallbackTotalBytes: number,
  onChunk: (downloadedBytes: number, totalBytes: number) => void,
  redirectDepth = 0
): Promise<{ downloadedBytes: number; expectedBytes: number }> {
  return new Promise((resolve, reject) => {
    if (redirectDepth > MAX_REDIRECTS) {
      reject(new Error('Demasiados redirecionamentos durante a transferência.'));
      return;
    }

    let parsed: URL;
    try {
      parsed = validateTrustedGitHubHttpsUrl(urlStr);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    let settled = false;
    let activeRes: http.IncomingMessage | null = null;
    let fileStream: fs.WriteStream | null = null;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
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
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        activeRes = res;
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, parsed.toString()).toString();
          } catch {
            fail(
              new Error('Cabeçalho de redirecionamento inválido recebido durante a transferência.')
            );
            return;
          }
          downloadFileWithRedirects(
            nextUrl,
            tmpDestPath,
            fallbackTotalBytes,
            onChunk,
            redirectDepth + 1
          ).then(
            (result) => {
              if (!settled) {
                settled = true;
                resolve(result);
              }
            },
            (err) => {
              fail(err instanceof Error ? err : new Error(String(err)));
            }
          );
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          fail(new Error(`Falha ao transferir atualização (HTTP ${status}).`));
          return;
        }

        const headerLen = Number.parseInt(String(res.headers['content-length'] ?? '0'), 10);
        if (Number.isFinite(headerLen) && headerLen > MAX_UPDATE_DOWNLOAD_BYTES) {
          res.resume();
          fail(
            new Error(
              'O ficheiro de atualização excede o limite máximo permitido de segurança (512 MB).'
            )
          );
          return;
        }

        const totalBytes =
          Number.isFinite(headerLen) && headerLen > 0 ? headerLen : fallbackTotalBytes;

        let downloadedBytes = 0;
        const stream = fs.createWriteStream(tmpDestPath);
        fileStream = stream;

        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          downloadedBytes += chunk.length;
          if (downloadedBytes > MAX_UPDATE_DOWNLOAD_BYTES) {
            req.destroy();
            fail(
              new Error(
                'Transferência cancelada: a atualização excedeu o limite máximo permitido (512 MB).'
              )
            );
            return;
          }
          onChunk(downloadedBytes, totalBytes);
        });

        res.on('aborted', () => {
          fail(new Error('Transferência interrompida inesperadamente pelo servidor.'));
        });

        res.on('error', (err) => fail(new Error(`Erro durante a transferência: ${err.message}`)));
        stream.on('error', (err) =>
          fail(new Error(`Erro ao gravar ficheiro em disco: ${err.message}`))
        );

        stream.on('finish', () => {
          if (settled) return;
          settled = true;
          fileStream = null;
          stream.close(() => {
            resolve({
              downloadedBytes,
              expectedBytes: Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0,
            });
          });
        });

        res.pipe(stream);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido durante a transferência da atualização.'));
    });
    req.on('error', (err) => {
      fail(new Error(`Falha de rede durante a transferência: ${err.message}`));
    });
  });
}

function safeUnlink(targetPath: string): void {
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // ignore cleanup errors
  }
}

function resolvePowerShellExe(): string {
  const absolutePs = resolveSystem32Tool('powershell.exe');
  if (fs.existsSync(absolutePs)) {
    return absolutePs;
  }
  return absolutePs;
}

const STRIPPED_CHILD_ENV_KEYS = new Set([
  'PORTABLE_EXECUTABLE_FILE',
  'PORTABLE_EXECUTABLE_DIR',
  'PORTABLE_EXECUTABLE_APP_FILENAME',
  'ELECTRON_RUN_AS_NODE',
]);

export function buildCleanChildEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(baseEnv)) {
    if (STRIPPED_CHILD_ENV_KEYS.has(key.toUpperCase())) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

function spawnDetachedAndVerify(
  command: string,
  args: string[],
  options: {
    cwd: string;
    env?: NodeJS.ProcessEnv;
    windowsHide?: boolean;
  }
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      detached: true,
      stdio: 'ignore',
      windowsHide: options.windowsHide ?? true,
    });

    const onError = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const onSpawn = () => {
      if (settled) return;
      settled = true;
      child.off('error', onError);
      child.unref();
      resolve();
    };

    child.once('error', onError);
    child.once('spawn', onSpawn);
  });
}

export interface PortableUpdateScriptOptions {
  parentPid?: number;
  logFilePath?: string;
  expectedSha256?: string;
}

export function buildPortableUpdatePowerShellScript(
  pid: number,
  sourceExe: string,
  targetExe: string,
  versionedAssetName: string,
  options?: PortableUpdateScriptOptions
): string {
  const safeAssetName = sanitizeUpdateAssetName(versionedAssetName);
  const versionedPath = path.join(path.dirname(targetExe), safeAssetName);
  const logFilePath =
    options?.logFilePath || path.join(path.dirname(sourceExe), 'portable-update.log');
  const safePid = Math.max(1, Math.floor(pid));
  const safeParentPid =
    typeof options?.parentPid === 'number' && Number.isFinite(options.parentPid) && options.parentPid > 0
      ? Math.floor(options.parentPid)
      : 0;
  const rawSha = typeof options?.expectedSha256 === 'string' ? options.expectedSha256.trim().toLowerCase() : '';
  const safeExpectedSha256 = /^[0-9a-f]{64}$/.test(rawSha) ? rawSha : '';

  const srcB64 = Buffer.from(sourceExe, 'utf8').toString('base64');
  const dstB64 = Buffer.from(targetExe, 'utf8').toString('base64');
  const fallbackDstB64 = Buffer.from(versionedPath, 'utf8').toString('base64');
  const logPathB64 = Buffer.from(logFilePath, 'utf8').toString('base64');

  return [
    '$ErrorActionPreference = "Continue"',
    `$targetPid = ${safePid}`,
    `$parentPid = ${safeParentPid}`,
    `$expectedSha256 = '${safeExpectedSha256}'`,
    `$src = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${srcB64}'))`,
    `$dst = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${dstB64}'))`,
    `$fallbackDst = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${fallbackDstB64}'))`,
    `$logPath = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${logPathB64}'))`,
    '$utf8NoBom = New-Object System.Text.UTF8Encoding($false)',
    '',
    'function Write-UpdateLog {',
    '  param([string]$Message)',
    '  try {',
    '    $logDir = [System.IO.Path]::GetDirectoryName($logPath)',
    '    if ($logDir -and -not (Test-Path -LiteralPath $logDir)) {',
    '      New-Item -ItemType Directory -Path $logDir -Force | Out-Null',
    '    }',
    `    if ((Test-Path -LiteralPath $logPath) -and ((Get-Item -LiteralPath $logPath).Length -gt ${MAX_PORTABLE_LOG_BYTES})) {`,
    '      [System.IO.File]::WriteAllText($logPath, "", $utf8NoBom)',
    '    }',
    '    $ts = [DateTime]::Now.ToString("yyyy-MM-dd HH:mm:ss.fff")',
    '    $line = "[$ts] $Message`r`n"',
    '    [System.IO.File]::AppendAllText($logPath, $line, $utf8NoBom)',
    '  } catch {',
    '    # Logging must never abort the update',
    '  }',
    '}',
    '',
    'function Test-ExeSha256 {',
    '  param([string]$FilePath)',
    '  if ([string]::IsNullOrWhiteSpace($expectedSha256)) { return $true }',
    '  try {',
    '    $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $FilePath -ErrorAction Stop).Hash.ToLowerInvariant()',
    '    if ($actual -ne $expectedSha256) {',
    '      Write-UpdateLog "FATAL: SHA-256 mismatch for $FilePath (expected $expectedSha256, got $actual)"',
    '      return $false',
    '    }',
    '    return $true',
    '  } catch {',
    '    Write-UpdateLog "FATAL: SHA-256 check threw for ${FilePath}: $($_.Exception.Message)"',
    '    return $false',
    '  }',
    '}',
    '',
    'function Get-ProcessSnapshot {',
    '  param([string]$ProcessNameFilter = "")',
    '  try {',
    '    if (-not [string]::IsNullOrWhiteSpace($ProcessNameFilter)) {',
    '      $escaped = $ProcessNameFilter.Replace("\'", "\'\'")',
    '      return @(Get-CimInstance -ClassName Win32_Process -Filter ("Name = \'" + $escaped + "\'") -ErrorAction Stop)',
    '    }',
    '    return @(Get-CimInstance -ClassName Win32_Process -ErrorAction Stop)',
    '  } catch {',
    '    try {',
    '      if (-not [string]::IsNullOrWhiteSpace($ProcessNameFilter)) {',
    '        $escaped = $ProcessNameFilter.Replace("\'", "\'\'")',
    '        return @(Get-WmiObject -Class Win32_Process -Filter ("Name = \'" + $escaped + "\'") -ErrorAction Stop)',
    '      }',
    '      return @(Get-WmiObject -Class Win32_Process -ErrorAction Stop)',
    '    } catch {',
    '      return @()',
    '    }',
    '  }',
    '}',
    '',
    'function Normalize-WinPath {',
    '  param([string]$PathValue)',
    '  if ([string]::IsNullOrWhiteSpace($PathValue)) { return "" }',
    '  try {',
    '    return [System.IO.Path]::GetFullPath($PathValue).TrimEnd("\\")',
    '  } catch {',
    '    return $PathValue.Trim().TrimEnd("\\")',
    '  }',
    '}',
    '',
    'function Copy-VerifiedExe {',
    '  param([string]$FromPath, [string]$ToPath, [long]$ExpectedBytes)',
    '  $tmpTo = "$ToPath.updating.$PID.tmp"',
    '  try {',
    '    if (Test-Path -LiteralPath $tmpTo) {',
    '      Remove-Item -LiteralPath $tmpTo -Force -ErrorAction SilentlyContinue',
    '    }',
    '    Copy-Item -LiteralPath $FromPath -Destination $tmpTo -Force -ErrorAction Stop',
    '    if (-not (Test-Path -LiteralPath $tmpTo)) {',
    '      throw "Temp staged destination missing after copy: $tmpTo"',
    '    }',
    '    $tmpLen = (Get-Item -LiteralPath $tmpTo -ErrorAction Stop).Length',
    '    if ($ExpectedBytes -gt 0 -and $tmpLen -ne $ExpectedBytes) {',
    '      throw "Temp destination size mismatch after copy (expected $ExpectedBytes, got $tmpLen)"',
    '    }',
    '    if (-not (Test-ExeSha256 -FilePath $tmpTo)) {',
    '      throw "Temp destination failed SHA-256 verification before atomic replace"',
    '    }',
    '    Move-Item -LiteralPath $tmpTo -Destination $ToPath -Force -ErrorAction Stop',
    '    if (-not (Test-Path -LiteralPath $ToPath)) {',
    '      throw "Destination missing after atomic rename: $ToPath"',
    '    }',
    '    $actualLen = (Get-Item -LiteralPath $ToPath -ErrorAction Stop).Length',
    '    if ($ExpectedBytes -gt 0 -and $actualLen -ne $ExpectedBytes) {',
    '      throw "Destination size mismatch after atomic rename (expected $ExpectedBytes, got $actualLen)"',
    '    }',
    '  } catch {',
    '    if (Test-Path -LiteralPath $tmpTo) {',
    '      Remove-Item -LiteralPath $tmpTo -Force -ErrorAction SilentlyContinue',
    '    }',
    '    throw',
    '  }',
    '}',
    '',
    'function Invoke-LaunchPortableExe {',
    '  param([string]$ExePath)',
    '  if ([string]::IsNullOrWhiteSpace($ExePath) -or -not (Test-Path -LiteralPath $ExePath)) {',
    '    Write-UpdateLog "Launch skipped: target does not exist: $ExePath"',
    '    return $false',
    '  }',
    '  $launchDir = [System.IO.Path]::GetDirectoryName($ExePath)',
    '  if (-not $launchDir -or -not (Test-Path -LiteralPath $launchDir)) {',
    '    $launchDir = $safeCwd',
    '  }',
    '  try {',
    '    Unblock-File -LiteralPath $ExePath -ErrorAction SilentlyContinue',
    '  } catch {}',
    '',
    '  # Attempt 1: Start-Process with explicit WorkingDirectory',
    '  try {',
    '    Write-UpdateLog "Launch attempt 1 (Start-Process): $ExePath (cwd: $launchDir)"',
    '    $proc = Start-Process -FilePath $ExePath -WorkingDirectory $launchDir -PassThru -ErrorAction Stop',
    '    if ($null -ne $proc) {',
    '      Start-Sleep -Milliseconds 300',
    '      $launchOk = $true',
    '      $exited = $false',
    '      try {',
    '        $exited = [bool]$proc.HasExited',
    '        if ($exited -and $proc.ExitCode -ne 0) {',
    '          Write-UpdateLog "Launch attempt 1 exited immediately with code $($proc.ExitCode)"',
    '          $launchOk = $false',
    '        }',
    '      } catch {}',
    '      if ($launchOk) {',
    '        Write-UpdateLog "Launch attempt 1 succeeded (PID=$($proc.Id), HasExited=$exited)"',
    '        return $true',
    '      }',
    '    } else {',
    '      Write-UpdateLog "Launch attempt 1 returned null process"',
    '    }',
    '  } catch {',
    '    Write-UpdateLog "Launch attempt 1 failed: $($_.Exception.Message)"',
    '  }',
    '',
    '  # Attempt 2: Direct CreateProcess via ProcessStartInfo (UseShellExecute = false)',
    '  try {',
    '    Write-UpdateLog "Launch attempt 2 (Process.Start): $ExePath (cwd: $launchDir)"',
    '    $psi = New-Object System.Diagnostics.ProcessStartInfo',
    '    $psi.FileName = $ExePath',
    '    $psi.WorkingDirectory = $launchDir',
    '    $psi.UseShellExecute = $false',
    '    $proc = [System.Diagnostics.Process]::Start($psi)',
    '    if ($null -ne $proc) {',
    '      Start-Sleep -Milliseconds 300',
    '      $launchOk = $true',
    '      $exited = $false',
    '      try {',
    '        $exited = [bool]$proc.HasExited',
    '        if ($exited -and $proc.ExitCode -ne 0) {',
    '          Write-UpdateLog "Launch attempt 2 exited immediately with code $($proc.ExitCode)"',
    '          $launchOk = $false',
    '        }',
    '      } catch {}',
    '      if ($launchOk) {',
    '        Write-UpdateLog "Launch attempt 2 succeeded (PID=$($proc.Id), HasExited=$exited)"',
    '        return $true',
    '      }',
    '    } else {',
    '      Write-UpdateLog "Launch attempt 2 returned null process"',
    '    }',
    '  } catch {',
    '    Write-UpdateLog "Launch attempt 2 failed: $($_.Exception.Message)"',
    '  }',
    '',
    '  # Attempt 3: explorer.exe shell launch (avoids cmd.exe %VAR% expansion and drive-root quoting edge cases)',
    '  try {',
    '    $sysRoot = if ($env:SystemRoot) { $env:SystemRoot } else { "C:\\Windows" }',
    '    $explorerExe = Join-Path $sysRoot "explorer.exe"',
    '    if (-not (Test-Path -LiteralPath $explorerExe)) { $explorerExe = "explorer.exe" }',
    '    Write-UpdateLog "Launch attempt 3 (explorer.exe): $ExePath"',
    `    Start-Process -FilePath $explorerExe -ArgumentList ('"' + $ExePath + '"') -WorkingDirectory $launchDir -ErrorAction Stop`,
    '    Write-UpdateLog "Launch attempt 3 dispatched"',
    '    return $true',
    '  } catch {',
    '    Write-UpdateLog "Launch attempt 3 failed: $($_.Exception.Message)"',
    '  }',
    '',
    '  return $false',
    '}',
    '',
    'Write-UpdateLog "=== Portable Update Start (HelperPID=$PID, TargetPID=$targetPid, ParentPID=$parentPid) ==="',
    'Write-UpdateLog "Initial CWD: $((Get-Location).Path)"',
    'Write-UpdateLog "Source: $src"',
    'Write-UpdateLog "Target: $dst"',
    'Write-UpdateLog "FallbackTarget: $fallbackDst"',
    '',
    '# Move CWD out of any NSIS temp extraction directory immediately so NSIS cleanup never stalls or invalidates CWD',
    '$safeCwd = [System.IO.Path]::GetDirectoryName($src)',
    'if (-not $safeCwd -or -not (Test-Path -LiteralPath $safeCwd)) {',
    '  $safeCwd = $env:TEMP',
    '}',
    'if ($safeCwd -and (Test-Path -LiteralPath $safeCwd)) {',
    '  try {',
    '    Set-Location -LiteralPath $safeCwd -ErrorAction SilentlyContinue',
    '    [System.Environment]::CurrentDirectory = $safeCwd',
    '    Write-UpdateLog "Safe CWD set to: $safeCwd"',
    '  } catch {',
    '    Write-UpdateLog "Warning: failed to switch CWD: $($_.Exception.Message)"',
    '  }',
    '}',
    '',
    '$dstNorm = Normalize-WinPath $dst',
    '$dstFileName = [System.IO.Path]::GetFileName($dst)',
    '$innerExeNorm = ""',
    '$wrapperPids = New-Object System.Collections.Generic.HashSet[int]',
    '',
    '# Inspect process tree before Electron exits so we know both inner exe and outer NSIS portable wrapper PID(s)',
    '$initialProcs = Get-ProcessSnapshot',
    '$targetProcInfo = $initialProcs | Where-Object { $_.ProcessId -eq $targetPid } | Select-Object -First 1',
    'if ($null -ne $targetProcInfo) {',
    '  $innerExeNorm = Normalize-WinPath $targetProcInfo.ExecutablePath',
    '  if ($parentPid -le 0 -and $targetProcInfo.ParentProcessId -gt 0) {',
    '    $parentPid = [int]$targetProcInfo.ParentProcessId',
    '  }',
    '  Write-UpdateLog "Detected inner exe: $innerExeNorm (ParentPID=$parentPid)"',
    '}',
    'foreach ($procInfo in $initialProcs) {',
    '  $procId = [int]$procInfo.ProcessId',
    '  if ($procId -eq $PID -or $procId -eq $targetPid) { continue }',
    '  $exeNorm = Normalize-WinPath $procInfo.ExecutablePath',
    '  if ($exeNorm -and $dstNorm -and ($exeNorm -ieq $dstNorm)) {',
    '    [void]$wrapperPids.Add($procId)',
    '  } elseif ($parentPid -gt 0 -and $procId -eq $parentPid) {',
    '    if ($procInfo.Name -and $dstFileName -and ($procInfo.Name -ieq $dstFileName)) {',
    '      [void]$wrapperPids.Add($procId)',
    '    }',
    '  }',
    '}',
    'if ($wrapperPids.Count -gt 0) {',
    '  Write-UpdateLog ("Detected outer NSIS wrapper PID(s): " + (($wrapperPids | ForEach-Object { $_ }) -join ", "))',
    '}',
    '',
    '# 1. Wait cleanly for Electron main PID to exit (max ~12s; force-stop after ~8s to avoid hanging)',
    'for ($i = 0; $i -lt 30; $i++) {',
    '  $p = Get-Process -Id $targetPid -ErrorAction SilentlyContinue',
    '  if (-not $p) { break }',
    '  if ($i -eq 20) {',
    '    Write-UpdateLog "Electron PID $targetPid still alive after 8s; forcing exit"',
    '    Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue',
    '  }',
    '  Start-Sleep -Milliseconds 400',
    '}',
    'Write-UpdateLog "Electron main PID $targetPid wait complete"',
    '',
    '# 2. Wait ONLY for remaining Electron helper/renderer/GPU processes whose ExecutablePath matches $innerExeNorm.',
    '# NEVER terminate unrelated child processes such as BeamNG.drive.x64.exe or BeamMP-Launcher.exe!',
    'if ($innerExeNorm -ne "") {',
    '  $innerFileName = [System.IO.Path]::GetFileName($innerExeNorm)',
    '  $innerBaseName = [System.IO.Path]::GetFileNameWithoutExtension($innerExeNorm)',
    '  for ($i = 0; $i -lt 15; $i++) {',
    '    $lightweightProcs = @(Get-Process -Name $innerBaseName -ErrorAction SilentlyContinue)',
    '    if ($lightweightProcs.Count -eq 0) { break }',
    '    $snap = Get-ProcessSnapshot -ProcessNameFilter $innerFileName',
    '    $remainingChildren = @()',
    '    foreach ($procInfo in $snap) {',
    '      $procId = [int]$procInfo.ProcessId',
    '      if ($procId -eq $PID -or $procId -eq $targetPid) { continue }',
    '      $exeNorm = Normalize-WinPath $procInfo.ExecutablePath',
    '      if ($exeNorm -and ($exeNorm -ieq $innerExeNorm)) {',
    '        $remainingChildren += $procId',
    '      }',
    '    }',
    '    if ($remainingChildren.Count -eq 0) { break }',
    '    if ($i -eq 10) {',
    '      Write-UpdateLog ("Force-stopping lingering Electron helper PID(s): " + ($remainingChildren -join ", "))',
    '      foreach ($childPid in $remainingChildren) {',
    '        Stop-Process -Id $childPid -Force -ErrorAction SilentlyContinue',
    '      }',
    '    }',
    '    Start-Sleep -Milliseconds 300',
    '  }',
    '}',
    '',
    '# 3. Wait for outer NSIS portable wrapper to finish cleaning %TEMP% and release file lock on $dst (max ~20s)',
    '$dstBaseName = if ($dstFileName) { [System.IO.Path]::GetFileNameWithoutExtension($dstFileName) } else { "" }',
    'for ($i = 0; $i -lt 40; $i++) {',
    '  $aliveWrappers = @()',
    '  foreach ($wPid in $wrapperPids) {',
    '    if (Get-Process -Id $wPid -ErrorAction SilentlyContinue) {',
    '      $aliveWrappers += $wPid',
    '    }',
    '  }',
    '  if ($aliveWrappers.Count -eq 0 -and $dstNorm -and $dstBaseName) {',
    '    $namedWrappers = @(Get-Process -Name $dstBaseName -ErrorAction SilentlyContinue)',
    '    if ($namedWrappers.Count -gt 0) {',
    '      $snap = Get-ProcessSnapshot -ProcessNameFilter $dstFileName',
    '      foreach ($procInfo in $snap) {',
    '        $procId = [int]$procInfo.ProcessId',
    '        if ($procId -eq $PID) { continue }',
    '        $exeNorm = Normalize-WinPath $procInfo.ExecutablePath',
    '        if ($exeNorm -and ($exeNorm -ieq $dstNorm)) {',
    '          $aliveWrappers += $procId',
    '        }',
    '      }',
    '    }',
    '  }',
    '  if ($aliveWrappers.Count -eq 0) {',
    '    Write-UpdateLog "Outer portable wrapper exited cleanly"',
    '    break',
    '  }',
    '  if ($i -eq 39) {',
    '    Write-UpdateLog ("Warning: outer wrapper PID(s) still alive after 20s: " + ($aliveWrappers -join ", "))',
    '  }',
    '  Start-Sleep -Milliseconds 500',
    '}',
    '',
    '# Brief settle delay for Windows file locks and Chromium SingletonLock teardown',
    'Start-Sleep -Milliseconds 500',
    '',
    'if (-not (Test-Path -LiteralPath $src)) {',
    '  Write-UpdateLog "FATAL: Staged update file missing at $src"',
    '  Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue',
    '  exit 1',
    '}',
    'if (-not (Test-ExeSha256 -FilePath $src)) {',
    '  Write-UpdateLog "FATAL: Aborting update because staged source failed SHA-256 verification."',
    '  Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue',
    '  exit 1',
    '}',
    '$srcBytes = (Get-Item -LiteralPath $src -ErrorAction Stop).Length',
    'Write-UpdateLog "Verified source exists ($srcBytes bytes) and passed SHA-256 check"',
    '',
    '# 4. Try replacing the original portable .exe in-place',
    '$launchPath = $null',
    '$lastCopyErr = ""',
    'for ($attempt = 1; $attempt -le 15; $attempt++) {',
    '  try {',
    '    Copy-VerifiedExe -FromPath $src -ToPath $dst -ExpectedBytes $srcBytes',
    '    $launchPath = $dst',
    '    Write-UpdateLog "Replaced target in-place on attempt ${attempt}: $dst"',
    '    break',
    '  } catch {',
    '    $lastCopyErr = $_.Exception.Message',
    '    if ($attempt -eq 1 -or $attempt -eq 15) {',
    '      Write-UpdateLog "In-place copy attempt $attempt failed: $lastCopyErr"',
    '    }',
    '    Start-Sleep -Milliseconds 500',
    '  }',
    '}',
    '',
    '# 5. Fallback if original .exe remained locked or protected: place versioned .exe beside it, else run from updates dir',
    'if (-not $launchPath -and ($fallbackDst -ine $dst)) {',
    '  for ($attempt = 1; $attempt -le 3; $attempt++) {',
    '    try {',
    '      Copy-VerifiedExe -FromPath $src -ToPath $fallbackDst -ExpectedBytes $srcBytes',
    '      $launchPath = $fallbackDst',
    '      Write-UpdateLog "Copied to versioned fallback path on attempt ${attempt}: $fallbackDst"',
    '      break',
    '    } catch {',
    '      Write-UpdateLog "Fallback copy attempt $attempt failed: $($_.Exception.Message)"',
    '      Start-Sleep -Milliseconds 500',
    '    }',
    '  }',
    '}',
    'if (-not $launchPath) {',
    '  Write-UpdateLog "Using staged source directly as launch fallback: $src"',
    '  $launchPath = $src',
    '}',
    '',
    '# 6. Clear inherited PORTABLE_EXECUTABLE_* and Electron env vars so the new portable .exe initializes cleanly',
    'foreach ($varName in @("PORTABLE_EXECUTABLE_FILE", "PORTABLE_EXECUTABLE_DIR", "PORTABLE_EXECUTABLE_APP_FILENAME", "ELECTRON_RUN_AS_NODE")) {',
    '  Remove-Item -Path ("Env:" + $varName) -ErrorAction SilentlyContinue',
    '  [System.Environment]::SetEnvironmentVariable($varName, $null, "Process")',
    '}',
    'Write-UpdateLog "Cleared inherited PORTABLE_EXECUTABLE_* environment variables"',
    '',
    '# 7. Re-verify SHA-256 right before launch and start updated executable',
    '$launched = $false',
    '$launchedFromSrc = $false',
    'if ($launchPath -and (Test-Path -LiteralPath $launchPath)) {',
    '  if (Test-ExeSha256 -FilePath $launchPath) {',
    '    $launched = Invoke-LaunchPortableExe -ExePath $launchPath',
    '    if ($launched -and ($launchPath -ieq $src)) {',
    '      $launchedFromSrc = $true',
    '    }',
    '  }',
    '}',
    'if (-not $launched -and ($launchPath -ine $src) -and (Test-Path -LiteralPath $src)) {',
    '  if (Test-ExeSha256 -FilePath $src) {',
    '    Write-UpdateLog "Primary launch failed for $launchPath; retrying directly from staged source: $src"',
    '    $launched = Invoke-LaunchPortableExe -ExePath $src',
    '    if ($launched) {',
    '      $launchedFromSrc = $true',
    '    }',
    '  }',
    '}',
    '',
    '# 8. Only remove $src after a non-source target was successfully launched',
    'if ($launched -and (-not $launchedFromSrc) -and ($launchPath -ine $src)) {',
    '  try {',
    '    Remove-Item -LiteralPath $src -Force -ErrorAction Stop',
    '    Write-UpdateLog "Removed staged source file: $src"',
    '  } catch {',
    '    Write-UpdateLog "Non-fatal: failed to remove staged source file: $($_.Exception.Message)"',
    '  }',
    '} elseif (-not $launched) {',
    '  Write-UpdateLog "ERROR: All launch attempts failed; staged file preserved at $src"',
    '}',
    '',
    'Write-UpdateLog "=== Portable Update End (Launched=$launched) ==="',
    'Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue',
    '',
  ].join('\r\n');
}

export class AppUpdater extends EventEmitter {
  private state: UpdateState;
  private configuredRepo: string;
  private readonly defaultRepo: string;
  private isDownloading = false;
  private isChecking = false;
  private isInstalling = false;
  private activeCheckPromise: Promise<UpdateState> | null = null;
  private checksumAssetUrl: string | undefined;
  private downloadedFileSha256: string | undefined;
  private repoGen = 0;

  constructor(initialConfiguredRepo = '') {
    super();

    const electronApp = getElectronApp();
    const pkg = readLauncherPackageJson();
    const currentVersion =
      (electronApp?.getVersion ? electronApp.getVersion() : pkg.version) || '1.0.0';
    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE?.trim());

    this.defaultRepo = normalizeGitHubRepo(pkg.nohesiUpdateRepo || '') || '';
    this.configuredRepo = normalizeGitHubRepo(initialConfiguredRepo || '') || '';
    const effectiveRepo = this.configuredRepo || this.defaultRepo;

    this.state = {
      status: effectiveRepo ? 'idle' : 'not-configured',
      repo: effectiveRepo,
      currentVersion,
      downloadPercent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      isPortable,
    };

    this.pruneOldUpdateFiles();
  }

  private pruneOldUpdateFiles(): void {
    if (this.isDownloading || this.isInstalling) {
      return;
    }
    try {
      const updatesDir = getPrivateUpdatesDir();
      if (!fs.existsSync(updatesDir)) return;
      const now = Date.now();
      const maxAgeMs = 24 * 60 * 60 * 1000;
      const activeDownloadedPath = this.state.downloadedFilePath
        ? path.resolve(this.state.downloadedFilePath).toLowerCase()
        : '';
      const entries = fs.readdirSync(updatesDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const fullPath = path.join(updatesDir, entry.name);
        const resolvedLower = path.resolve(fullPath).toLowerCase();
        if (activeDownloadedPath && resolvedLower === activeDownloadedPath) {
          continue;
        }
        const lower = entry.name.toLowerCase();
        try {
          const st = fs.statSync(fullPath);
          if (lower === 'portable-update.log') {
            if (st.size > MAX_PORTABLE_LOG_BYTES) {
              fs.truncateSync(fullPath, 0);
            }
            continue;
          }
          if (lower.endsWith('.exe')) {
            // Preserve ready-to-install updates for versions newer than the currently running version
            const verMatch = entry.name.match(/(\d+\.\d+\.\d+)/);
            if (verMatch?.[1] && compareSemver(verMatch[1], this.state.currentVersion) > 0) {
              continue;
            }
          }
          if (
            (lower.endsWith('.tmp') || lower.endsWith('.ps1') || lower.endsWith('.exe')) &&
            now - st.mtimeMs > maxAgeMs
          ) {
            fs.unlinkSync(fullPath);
          }
        } catch {
          // Ignore individual file errors during startup hygiene
        }
      }
    } catch {
      // Non-fatal startup hygiene
    }
  }

  public getState(): UpdateState {
    return { ...this.state };
  }

  public getDefaultRepo(): string {
    return this.defaultRepo;
  }

  private updateState(patch: Partial<UpdateState>): UpdateState {
    this.state = {
      ...this.state,
      ...patch,
    };
    this.emit('stateChanged', this.getState());
    return this.getState();
  }

  public setRepo(input: string): SetUpdateRepoResult {
    if (this.isDownloading || this.isInstalling) {
      return {
        ok: false,
        repo: this.state.repo,
        error:
          'Não é possível alterar o repositório de atualizações enquanto uma atualização está a transferir ou a instalar.',
      };
    }

    const trimmed = String(input ?? '').trim();

    if (!trimmed) {
      this.repoGen += 1;
      this.configuredRepo = '';
      this.checksumAssetUrl = undefined;
      this.downloadedFileSha256 = undefined;
      const effective = this.defaultRepo;
      this.updateState({
        repo: effective,
        status: effective ? 'idle' : 'not-configured',
        latestVersion: undefined,
        releaseNotes: undefined,
        releaseUrl: undefined,
        assetName: undefined,
        assetSize: undefined,
        downloadUrl: undefined,
        downloadedFilePath: undefined,
        downloadPercent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        error: undefined,
      });
      return { ok: true, repo: '' };
    }

    const normalized = normalizeGitHubRepo(trimmed);
    if (!normalized) {
      return {
        ok: false,
        repo: this.state.repo,
        error:
          'Repositório inválido. Usa o formato utilizador/repositorio ou https://github.com/utilizador/repositorio.',
      };
    }

    this.repoGen += 1;
    this.configuredRepo = normalized;
    this.checksumAssetUrl = undefined;
    this.downloadedFileSha256 = undefined;
    this.updateState({
      repo: normalized,
      status: 'idle',
      latestVersion: undefined,
      releaseNotes: undefined,
      releaseUrl: undefined,
      assetName: undefined,
      assetSize: undefined,
      downloadUrl: undefined,
      downloadedFilePath: undefined,
      downloadPercent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      error: undefined,
    });
    return { ok: true, repo: normalized };
  }

  public async checkForUpdates(repoInput?: string): Promise<UpdateState> {
    if (this.isDownloading) {
      return this.getState();
    }
    if (this.isChecking && this.activeCheckPromise) {
      return this.activeCheckPromise;
    }

    const rawCandidate =
      (typeof repoInput === 'string' && repoInput.trim()) ||
      this.configuredRepo ||
      this.defaultRepo ||
      '';

    if (!rawCandidate) {
      return this.updateState({
        status: 'not-configured',
        repo: '',
        error: undefined,
        checkedAt: Date.now(),
      });
    }

    const normalized = normalizeGitHubRepo(rawCandidate);
    if (!normalized) {
      return this.updateState({
        status: 'error',
        error:
          'Repositório GitHub inválido. Usa utilizador/repositorio ou https://github.com/utilizador/repositorio.',
        checkedAt: Date.now(),
      });
    }

    this.isChecking = true;
    this.updateState({
      status: 'checking',
      repo: normalized,
      error: undefined,
    });

    const apiUrl = `https://api.github.com/repos/${normalized}/releases/latest`;

    const runCheck = (async (): Promise<UpdateState> => {
      try {
        const release = await fetchJson<GitHubReleaseResponse>(apiUrl);
        const rawTag = String(release.tag_name ?? '').trim();
        if (!/^v?\d+\.\d+\.\d+/i.test(rawTag)) {
          return this.updateState({
            status: 'up-to-date',
            repo: normalized,
            latestVersion: this.state.currentVersion,
            error: undefined,
            checkedAt: Date.now(),
          });
        }
        const latestVersion = rawTag.replace(/^v/i, '') || this.state.currentVersion;
        const assets: ReleaseAsset[] = Array.isArray(release.assets)
          ? release.assets
              .filter(
                (a): a is { name: string; browser_download_url: string; size?: number } =>
                  Boolean(
                    a && typeof a.name === 'string' && typeof a.browser_download_url === 'string'
                  )
              )
              .map((a) => ({
                name: a.name,
                browser_download_url: a.browser_download_url,
                size: typeof a.size === 'number' ? a.size : undefined,
              }))
          : [];

        const checksumAsset = assets.find((a) => a.name.toLowerCase() === 'sha256sums.txt');
        let safeReleaseUrl: string | undefined;
        if (typeof release.html_url === 'string') {
          try {
            const parsedHtml = validateTrustedGitHubHttpsUrl(release.html_url);
            safeReleaseUrl = parsedHtml.toString();
          } catch {
            safeReleaseUrl = undefined;
          }
        }

        const cmp = compareSemver(latestVersion, this.state.currentVersion);
        if (cmp > 0) {
          const chosenAsset = selectReleaseAsset(assets, this.state.isPortable);
          if (chosenAsset) {
            this.checksumAssetUrl = checksumAsset?.browser_download_url || undefined;
            this.downloadedFileSha256 = undefined;
            return this.updateState({
              status: 'available',
              repo: normalized,
              latestVersion,
              releaseNotes: typeof release.body === 'string' ? release.body.trim() : '',
              releaseUrl: safeReleaseUrl,
              assetName: chosenAsset.name,
              assetSize: chosenAsset.size ?? 0,
              downloadUrl: chosenAsset.browser_download_url,
              downloadedFilePath: undefined,
              downloadPercent: 0,
              downloadedBytes: 0,
              totalBytes: chosenAsset.size ?? 0,
              error: undefined,
              checkedAt: Date.now(),
            });
          }

          // Newer tag exists, but Windows .exe build asset hasn't been uploaded yet (e.g. CI still building)
          this.checksumAssetUrl = undefined;
          this.downloadedFileSha256 = undefined;
          return this.updateState({
            status: 'error',
            repo: normalized,
            latestVersion,
            releaseNotes: typeof release.body === 'string' ? release.body.trim() : '',
            releaseUrl: safeReleaseUrl,
            assetName: undefined,
            assetSize: undefined,
            downloadUrl: undefined,
            downloadedFilePath: undefined,
            downloadPercent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            error: `A versão v${latestVersion} já foi publicada no GitHub, mas o ficheiro .exe ainda está a ser compilado. Tenta novamente dentro de 2–3 minutos.`,
            checkedAt: Date.now(),
          });
        }

        this.checksumAssetUrl = undefined;
        this.downloadedFileSha256 = undefined;
        return this.updateState({
          status: 'up-to-date',
          repo: normalized,
          latestVersion,
          releaseNotes: typeof release.body === 'string' ? release.body.trim() : undefined,
          releaseUrl: safeReleaseUrl,
          assetName: undefined,
          assetSize: undefined,
          downloadUrl: undefined,
          downloadedFilePath: undefined,
          downloadPercent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          error: undefined,
          checkedAt: Date.now(),
        });
      } catch (err) {
        if (err instanceof HttpStatusError && err.statusCode === 404) {
          return this.updateState({
            status: 'up-to-date',
            repo: normalized,
            latestVersion: this.state.currentVersion,
            error: undefined,
            checkedAt: Date.now(),
          });
        }

        const errorMsg = err instanceof Error ? err.message : String(err);
        return this.updateState({
          status: 'error',
          repo: normalized,
          error: errorMsg,
          checkedAt: Date.now(),
        });
      } finally {
        this.isChecking = false;
        this.activeCheckPromise = null;
      }
    })();

    this.activeCheckPromise = runCheck;
    return runCheck;
  }

  public async downloadUpdate(): Promise<ActionResult> {
    if (this.isDownloading) {
      return { ok: false, error: 'Já existe uma transferência de atualização em curso.' };
    }

    if (
      this.state.status === 'ready' &&
      this.state.downloadedFilePath &&
      fs.existsSync(this.state.downloadedFilePath)
    ) {
      return { ok: true };
    }

    const downloadUrl = this.state.downloadUrl;
    const assetName = this.state.assetName;
    if (!downloadUrl || !assetName) {
      return { ok: false, error: 'Nenhuma atualização disponível para transferir.' };
    }

    // Snapshot checksum URL & repo generation so concurrent state mutations cannot bypass SHA-256 verification
    const checksumUrl = this.checksumAssetUrl;
    const startRepoGen = this.repoGen;
    const targetRepo = this.state.repo;
    const isOfficialRepo =
      Boolean(this.defaultRepo) &&
      targetRepo.toLowerCase() === this.defaultRepo.toLowerCase();

    if (isOfficialRepo && !checksumUrl) {
      const errMsg =
        'A release oficial não inclui o manifesto SHA256SUMS.txt — atualização bloqueada por segurança.';
      this.updateState({ status: 'error', error: errMsg });
      return { ok: false, error: errMsg };
    }

    this.isDownloading = true;
    const updatesDir = getPrivateUpdatesDir();
    const safeAssetName = sanitizeUpdateAssetName(assetName);
    const finalPath = path.join(updatesDir, safeAssetName);
    const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.tmp`;

    try {
      fs.mkdirSync(updatesDir, { recursive: true });
      safeUnlink(tmpPath);

      const fallbackSize = this.state.assetSize ?? 0;
      this.updateState({
        status: 'downloading',
        downloadPercent: 0,
        downloadedBytes: 0,
        totalBytes: fallbackSize,
        downloadedFilePath: undefined,
        error: undefined,
      });

      let lastEmitAt = 0;
      let lastPercent = -1;

      const { downloadedBytes, expectedBytes } = await downloadFileWithRedirects(
        downloadUrl,
        tmpPath,
        fallbackSize,
        (downloaded, total) => {
          const now = Date.now();
          const percent = total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 0;
          if (now - lastEmitAt >= 80 || percent !== lastPercent) {
            lastEmitAt = now;
            lastPercent = percent;
            this.updateState({
              status: 'downloading',
              downloadPercent: percent,
              downloadedBytes: downloaded,
              totalBytes: total,
            });
          }
        }
      );

      if (this.repoGen !== startRepoGen) {
        throw new Error('O repositório de atualizações mudou durante a transferência.');
      }

      if (downloadedBytes < MIN_VALID_EXE_BYTES) {
        throw new Error('O ficheiro de atualização transferido parece incompleto ou corrompido.');
      }
      if (expectedBytes > 0 && downloadedBytes !== expectedBytes) {
        throw new Error(
          `Transferência incompleta (${downloadedBytes} de ${expectedBytes} bytes recebidos).`
        );
      }

      const actualSha256 = await computeFileSha256(tmpPath);

      if (checksumUrl) {
        const manifestText = await fetchText(checksumUrl, 'text/plain');
        const checksums = parseSha256Sums(manifestText);
        const expectedSha256 =
          checksums.get(path.basename(assetName).toLowerCase()) ||
          checksums.get(safeAssetName.toLowerCase());

        if (!expectedSha256) {
          throw new Error(
            `O manifesto SHA256SUMS.txt da release não contém o hash esperado para ${path.basename(assetName)}.`
          );
        }
        if (!hashesEqual(actualSha256, expectedSha256)) {
          throw new Error(
            `Falha na verificação de integridade SHA-256 da atualização! O ficheiro pode estar corrompido ou adulterado (esperado ${expectedSha256.slice(0, 12)}..., obtido ${actualSha256.slice(0, 12)}...).`
          );
        }
      }

      if (this.repoGen !== startRepoGen) {
        throw new Error('O repositório de atualizações mudou durante a transferência.');
      }

      safeUnlink(finalPath);
      fs.renameSync(tmpPath, finalPath);
      this.downloadedFileSha256 = actualSha256;

      this.updateState({
        status: 'ready',
        downloadPercent: 100,
        downloadedBytes,
        totalBytes: downloadedBytes,
        downloadedFilePath: finalPath,
        error: undefined,
      });

      return { ok: true };
    } catch (err) {
      safeUnlink(tmpPath);
      this.downloadedFileSha256 = undefined;
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.updateState({
        status: 'error',
        error: errorMsg,
      });
      return { ok: false, error: errorMsg };
    } finally {
      this.isDownloading = false;
    }
  }

  public async installUpdateAndRestart(): Promise<ActionResult> {
    if (this.isInstalling) {
      return { ok: true };
    }

    const filePath = this.state.downloadedFilePath;
    if (this.state.status !== 'ready' || !filePath || !fs.existsSync(filePath)) {
      return {
        ok: false,
        error: 'O ficheiro de atualização ainda não foi transferido.',
      };
    }

    this.isInstalling = true;

    // Re-verify SHA-256 right before spawning to protect against TOCTOU file tampering
    if (this.downloadedFileSha256) {
      try {
        const currentSha256 = await computeFileSha256(filePath);
        if (!hashesEqual(currentSha256, this.downloadedFileSha256)) {
          safeUnlink(filePath);
          const errMsg =
            'O ficheiro de atualização foi alterado após a transferência (SHA-256 divergente). Transferência cancelada por segurança.';
          this.updateState({
            status: 'error',
            downloadedFilePath: undefined,
            error: errMsg,
          });
          this.isInstalling = false;
          return { ok: false, error: errMsg };
        }
      } catch (err) {
        const errMsg = `Não foi possível verificar a integridade da atualização: ${
          err instanceof Error ? err.message : String(err)
        }`;
        this.updateState({ status: 'error', error: errMsg });
        this.isInstalling = false;
        return { ok: false, error: errMsg };
      }
    }

    const electronApp = getElectronApp();
    const portableTargetRaw = process.env.PORTABLE_EXECUTABLE_FILE?.trim();
    const portableTarget = portableTargetRaw ? path.resolve(portableTargetRaw) : '';
    const updatesDir = getPrivateUpdatesDir();
    fs.mkdirSync(updatesDir, { recursive: true });
    const cleanEnv = buildCleanChildEnv();

    try {
      if (this.state.isPortable && portableTarget) {
        const scriptPath = path.join(updatesDir, `apply-portable-update-${Date.now()}.ps1`);
        const logFilePath = path.join(updatesDir, 'portable-update.log');
        const assetName = sanitizeUpdateAssetName(this.state.assetName || path.basename(filePath));
        const psScript = buildPortableUpdatePowerShellScript(
          process.pid,
          filePath,
          portableTarget,
          assetName,
          {
            parentPid: process.ppid,
            logFilePath,
            expectedSha256: this.downloadedFileSha256,
          }
        );

        // Write UTF-8 with BOM so Windows PowerShell 5.1 always decodes consistently
        fs.writeFileSync(scriptPath, `\uFEFF${psScript}`, 'utf-8');

        const psArgs = [
          '-NoProfile',
          '-NonInteractive',
          '-WindowStyle',
          'Hidden',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          scriptPath,
        ];

        const psExe = resolvePowerShellExe();
        await spawnDetachedAndVerify(psExe, psArgs, {
          cwd: updatesDir,
          env: cleanEnv,
          windowsHide: true,
        });
      } else {
        const installerCwd = fs.existsSync(updatesDir) ? updatesDir : path.dirname(filePath);
        await spawnDetachedAndVerify(filePath, [], {
          cwd: installerCwd,
          env: cleanEnv,
          windowsHide: false,
        });
      }

      if (electronApp?.quit) {
        setTimeout(() => {
          try {
            electronApp.releaseSingleInstanceLock?.();
          } catch {
            // ignore
          }
          electronApp.quit();
          setTimeout(() => {
            electronApp.exit(0);
          }, 2500);
        }, 400);
      }

      return { ok: true };
    } catch (err) {
      this.isInstalling = false;
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.updateState({
        status: 'error',
        error: `Falha ao iniciar instalação da atualização: ${errorMsg}`,
      });
      return { ok: false, error: errorMsg };
    }
  }
}
