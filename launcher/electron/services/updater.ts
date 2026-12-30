import { spawn } from 'child_process';
import crypto from 'crypto';
import { EventEmitter } from 'events';
import fs from 'fs';
import https from 'https';
import os from 'os';
import path from 'path';
import type { ActionResult, SetUpdateRepoResult, UpdateState } from '../../src/types/ipc';

const USER_AGENT = 'BeamNG-NoHesi-Launcher';
const MAX_REDIRECTS = 10;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_TEXT_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB
const MIN_VALID_EXE_BYTES = 50 * 1024;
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

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': USER_AGENT,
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
            reject(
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
          ).then(resolve, reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Falha ao transferir atualização (HTTP ${status}).`));
          return;
        }

        const headerLen = Number.parseInt(String(res.headers['content-length'] ?? '0'), 10);
        const totalBytes =
          Number.isFinite(headerLen) && headerLen > 0 ? headerLen : fallbackTotalBytes;

        let downloadedBytes = 0;
        let settled = false;
        const fileStream = fs.createWriteStream(tmpDestPath);

        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          fileStream.destroy();
          res.destroy();
          reject(err);
        };

        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          downloadedBytes += chunk.length;
          onChunk(downloadedBytes, totalBytes);
        });

        res.on('aborted', () => {
          fail(new Error('Transferência interrompida inesperadamente pelo servidor.'));
        });

        res.on('error', (err) => fail(new Error(`Erro durante a transferência: ${err.message}`)));
        fileStream.on('error', (err) =>
          fail(new Error(`Erro ao gravar ficheiro em disco: ${err.message}`))
        );

        fileStream.on('finish', () => {
          if (settled) return;
          settled = true;
          fileStream.close(() => {
            resolve({
              downloadedBytes,
              expectedBytes: Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0,
            });
          });
        });

        res.pipe(fileStream);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido durante a transferência da atualização.'));
    });
    req.on('error', (err) => {
      reject(new Error(`Falha de rede durante a transferência: ${err.message}`));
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

export function buildPortableUpdatePowerShellScript(
  pid: number,
  sourceExe: string,
  targetExe: string,
  versionedAssetName: string
): string {
  const safeAssetName = sanitizeUpdateAssetName(versionedAssetName);
  const versionedPath = path.join(path.dirname(targetExe), safeAssetName);

  const srcB64 = Buffer.from(sourceExe, 'utf8').toString('base64');
  const dstB64 = Buffer.from(targetExe, 'utf8').toString('base64');
  const fallbackDstB64 = Buffer.from(versionedPath, 'utf8').toString('base64');

  return [
    '$ErrorActionPreference = "SilentlyContinue"',
    `$targetPid = ${Math.max(1, Math.floor(pid))}`,
    `$src = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${srcB64}'))`,
    `$dst = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${dstB64}'))`,
    `$fallbackDst = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${fallbackDstB64}'))`,
    '',
    '# 1. Wait cleanly for Electron PID to exit (max ~10s, then force-stop to avoid hanging)',
    'for ($i = 0; $i -lt 25; $i++) {',
    '  $p = Get-Process -Id $targetPid -ErrorAction SilentlyContinue',
    '  if (-not $p) { break }',
    '  if ($i -eq 15) { Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue }',
    '  Start-Sleep -Milliseconds 400',
    '}',
    '',
    '# Give NSIS portable wrapper a moment to release lock on the outer .exe',
    'Start-Sleep -Milliseconds 1200',
    '',
    '# 2. Try replacing the original portable .exe in-place',
    '$launchPath = $null',
    'for ($attempt = 0; $attempt -lt 15; $attempt++) {',
    '  try {',
    '    Copy-Item -LiteralPath $src -Destination $dst -Force -ErrorAction Stop',
    '    $launchPath = $dst',
    '    break',
    '  } catch {',
    '    Start-Sleep -Milliseconds 500',
    '  }',
    '}',
    '',
    '# 3. Fallback if original .exe remained locked: place new versioned .exe beside it',
    'if (-not $launchPath) {',
    '  try {',
    '    Copy-Item -LiteralPath $src -Destination $fallbackDst -Force -ErrorAction Stop',
    '    $launchPath = $fallbackDst',
    '  } catch {',
    '    $launchPath = $src',
    '  }',
    '}',
    '',
    'if ($launchPath -ne $src) {',
    '  Remove-Item -LiteralPath $src -Force -ErrorAction SilentlyContinue',
    '}',
    '',
    'if ($launchPath -and (Test-Path -LiteralPath $launchPath)) {',
    '  Start-Process -FilePath $launchPath',
    '}',
    '',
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
  private activeCheckPromise: Promise<UpdateState> | null = null;
  private checksumAssetUrl: string | undefined;
  private downloadedFileSha256: string | undefined;

  constructor(initialConfiguredRepo = '') {
    super();

    const electronApp = getElectronApp();
    const pkg = readLauncherPackageJson();
    const currentVersion =
      (electronApp?.getVersion ? electronApp.getVersion() : pkg.version) || '1.0.0';
    const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);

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
    const trimmed = String(input ?? '').trim();

    if (!trimmed) {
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

    this.isDownloading = true;
    const updatesDir = getPrivateUpdatesDir();
    const safeAssetName = sanitizeUpdateAssetName(assetName);
    const finalPath = path.join(updatesDir, safeAssetName);
    const tmpPath = `${finalPath}.tmp`;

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

      if (downloadedBytes < MIN_VALID_EXE_BYTES) {
        throw new Error('O ficheiro de atualização transferido parece incompleto ou corrompido.');
      }
      if (expectedBytes > 0 && downloadedBytes !== expectedBytes) {
        throw new Error(
          `Transferência incompleta (${downloadedBytes} de ${expectedBytes} bytes recebidos).`
        );
      }

      const actualSha256 = await computeFileSha256(tmpPath);

      if (this.checksumAssetUrl) {
        const manifestText = await fetchText(this.checksumAssetUrl, 'text/plain');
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
    const filePath = this.state.downloadedFilePath;
    if (this.state.status !== 'ready' || !filePath || !fs.existsSync(filePath)) {
      return {
        ok: false,
        error: 'O ficheiro de atualização ainda não foi transferido.',
      };
    }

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
          return { ok: false, error: errMsg };
        }
      } catch (err) {
        const errMsg = `Não foi possível verificar a integridade da atualização: ${
          err instanceof Error ? err.message : String(err)
        }`;
        this.updateState({ status: 'error', error: errMsg });
        return { ok: false, error: errMsg };
      }
    }

    const electronApp = getElectronApp();
    const portableTarget = process.env.PORTABLE_EXECUTABLE_FILE;

    try {
      if (this.state.isPortable && portableTarget) {
        const updatesDir = getPrivateUpdatesDir();
        fs.mkdirSync(updatesDir, { recursive: true });
        const scriptPath = path.join(updatesDir, `apply-portable-update-${Date.now()}.ps1`);
        const assetName = sanitizeUpdateAssetName(this.state.assetName || path.basename(filePath));
        const psScript = buildPortableUpdatePowerShellScript(
          process.pid,
          filePath,
          portableTarget,
          assetName
        );

        fs.writeFileSync(scriptPath, psScript, 'utf-8');

        const child = spawn(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-WindowStyle',
            'Hidden',
            '-ExecutionPolicy',
            'Bypass',
            '-File',
            scriptPath,
          ],
          {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          }
        );
        child.on('error', (spawnErr) => {
          this.updateState({
            status: 'error',
            error: `Falha ao iniciar o script de atualização portátil: ${spawnErr.message}`,
          });
        });
        child.unref();
      } else {
        const child = spawn(filePath, [], {
          detached: true,
          stdio: 'ignore',
        });
        child.on('error', (spawnErr) => {
          this.updateState({
            status: 'error',
            error: `Falha ao iniciar o instalador da atualização: ${spawnErr.message}`,
          });
        });
        child.unref();
      }

      if (electronApp?.quit) {
        setTimeout(() => {
          electronApp.quit();
          setTimeout(() => {
            electronApp.exit(0);
          }, 1200);
        }, 150);
      }

      return { ok: true };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.updateState({
        status: 'error',
        error: `Falha ao iniciar instalação da atualização: ${errorMsg}`,
      });
      return { ok: false, error: errorMsg };
    }
  }
}
