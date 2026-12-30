import { type ChildProcess, spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  ActionResult,
  GfxBackend,
  HardwareInfo,
  LaunchBeamMPResult,
  LocalPerformanceSettings,
  PersistedAppConfig,
} from '../../src/types/ipc';
import { normalizeLocalPerformance } from '../store';
import { applyBeamngDisplayMonitor, applyPreLaunchPerfProfile } from './beamngPerfConfig';
import { detectHardware } from './hardwareDetector';
import { syncModAll } from './modSync';

function getElectronModule(): typeof import('electron') | null {
  try {
    // Lazy require so pure helpers remain testable outside Electron runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('electron') as typeof import('electron');
  } catch {
    return null;
  }
}

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'beammp.com',
  'www.beammp.com',
  'keymaster.beammp.com',
  'docs.beammp.com',
  'wiki.beammp.com',
  'beamng.com',
  'www.beamng.com',
  'github.com',
  'www.github.com',
  'radmin-vpn.com',
  'www.radmin-vpn.com',
  'tailscale.com',
  'www.tailscale.com',
]);

const VPN_ADAPTER_REGEX = /radmin|tailscale|zerotier|hamachi/i;

function rankIpv4(ip: string, adapterName = ''): number {
  if (VPN_ADAPTER_REGEX.test(adapterName)) return -1;
  if (ip.startsWith('192.168.')) return 3;
  if (ip.startsWith('10.')) return 2;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 1;
  return 0;
}

/**
 * Returns the best non-internal LAN IPv4 address (preferring private RFC1918 ranges
 * on non-VPN adapters), falling back to `127.0.0.1`.
 */
export function getLanIp(): string {
  const interfaces = os.networkInterfaces();
  let bestIp = '';
  let bestRank = -2;

  for (const [adapterName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      if (iface.address.startsWith('169.254.')) continue; // Skip link-local APIPA
      const rank = rankIpv4(iface.address, adapterName);
      if (rank > bestRank) {
        bestRank = rank;
        bestIp = iface.address;
      }
    }
  }

  return bestIp || '127.0.0.1';
}

/**
 * Writes per-player local performance settings to `<BeamNGUserDir>/settings/nohesi_local_perf.json`
 * so the in-game `nohesi_perf.lua` optimizer reads this PC's local preferences without
 * affecting other multiplayer participants.
 */
export function writeLocalPerfFile(
  beamngUserDir: string,
  perf: LocalPerformanceSettings
): boolean {
  const userDir = (beamngUserDir || '').trim();
  if (!userDir) {
    return false;
  }

  const normalized = normalizeLocalPerformance(perf);
  const settingsDir = path.join(userDir, 'settings');
  const filePath = path.join(settingsDir, 'nohesi_local_perf.json');
  const payload = JSON.stringify(normalized, null, 2) + '\n';

  try {
    fs.mkdirSync(settingsDir, { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, payload, 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    try {
      fs.mkdirSync(settingsDir, { recursive: true });
      fs.writeFileSync(filePath, payload, 'utf-8');
      return true;
    } catch {
      return false;
    }
  }
}

export function resolveGfxLaunchArgs(
  backend: GfxBackend | undefined,
  hwInfo: HardwareInfo
): string[] {
  const resolved: Exclude<GfxBackend, 'auto'> =
    backend === 'd3d12' || backend === 'vulkan' || backend === 'dx11'
      ? backend
      : hwInfo.recommendedBackend;

  if (resolved === 'vulkan') {
    return ['-gfx', 'vk'];
  }
  if (resolved === 'dx11') {
    return ['-gfx', 'dx11'];
  }
  return ['-gfx', 'd3d12', '-gfxfallback'];
}

const PROCESS_TOOL_TIMEOUT_MS = 5000;

export type ManagedProcessName = 'BeamNG.drive.x64.exe' | 'BeamMP-Launcher.exe';

const ALLOWED_PROCESS_NAMES: ReadonlySet<string> = new Set<ManagedProcessName>([
  'BeamNG.drive.x64.exe',
  'BeamMP-Launcher.exe',
]);

let pendingDirectGameTimer: NodeJS.Timeout | null = null;

function getSystem32ToolPath(toolName: 'tasklist.exe' | 'taskkill.exe'): string {
  const systemRoot = (process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows').trim();
  return path.join(systemRoot, 'System32', toolName);
}

/**
 * Checks whether a known BeamNG / BeamMP Windows process is currently running
 * via `%SystemRoot%\System32\tasklist.exe` directly (no shell).
 */
export function isProcessRunning(
  imageName: 'BeamNG.drive.x64.exe' | 'BeamMP-Launcher.exe'
): boolean {
  if (process.platform !== 'win32' || !ALLOWED_PROCESS_NAMES.has(imageName)) {
    return false;
  }

  try {
    const tasklistPath = getSystem32ToolPath('tasklist.exe');
    const result = spawnSync(
      tasklistPath,
      ['/FI', `IMAGENAME eq ${imageName}`, '/NH', '/FO', 'CSV'],
      {
        encoding: 'utf8',
        windowsHide: true,
        timeout: PROCESS_TOOL_TIMEOUT_MS,
      }
    );

    if (result.error || result.status !== 0 || typeof result.stdout !== 'string') {
      return false;
    }

    const targetLower = imageName.toLowerCase();
    const lines = result.stdout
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
  } catch {
    return false;
  }
}

/**
 * Force-terminates any stale `BeamMP-Launcher.exe` process trees via
 * `%SystemRoot%\System32\taskkill.exe` so TCP port 4444 is freed cleanly.
 */
export function killStaleBeamMPLaunchers(): void {
  if (process.platform !== 'win32') {
    return;
  }

  try {
    const taskkillPath = getSystem32ToolPath('taskkill.exe');
    spawnSync(taskkillPath, ['/IM', 'BeamMP-Launcher.exe', '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
      timeout: PROCESS_TOOL_TIMEOUT_MS,
    });
  } catch {
    // Ignore errors (e.g. process already exited)
  }
}

/**
 * Force-terminates a specific Windows process tree by PID via
 * `%SystemRoot%\System32\taskkill.exe`.
 */
export function killProcessByPid(pid: number): void {
  if (process.platform !== 'win32') {
    return;
  }
  if (!Number.isInteger(pid) || pid <= 0) {
    return;
  }

  try {
    const taskkillPath = getSystem32ToolPath('taskkill.exe');
    spawnSync(taskkillPath, ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
      timeout: PROCESS_TOOL_TIMEOUT_MS,
    });
  } catch {
    // Ignore errors (e.g. process already exited)
  }
}

/**
 * Polls every 150ms until `imageName` is no longer running (or `maxWaitMs` elapses)
 * so its listening sockets (e.g. BeamMP TCP port 4444) are fully released.
 */
export async function waitForProcessToExit(
  imageName: 'BeamMP-Launcher.exe',
  maxWaitMs = 2000
): Promise<void> {
  if (process.platform !== 'win32') {
    return;
  }

  const deadline = Date.now() + Math.max(0, maxWaitMs);
  while (isProcessRunning(imageName)) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, Math.min(150, remaining)));
  }
}

function attachSpawnErrorHandler(child: ChildProcess, label: string): void {
  child.on('error', (err) => {
    console.error(`[gameLauncher] Failed to spawn ${label}:`, err.message);
  });
}

function isUncPath(p: string): boolean {
  return /^\\\\/.test(p) || /^\/\//.test(p) || /^\\\\\?\\UNC\\/i.test(p);
}

export async function launchBeamMP(
  configOrExe: PersistedAppConfig | string,
  connectAddress?: string
): Promise<LaunchBeamMPResult> {
  let copiedToClipboard = false;
  const trimmedAddress = connectAddress?.trim();

  if (trimmedAddress) {
    try {
      const electron = getElectronModule();
      if (electron?.clipboard) {
        electron.clipboard.writeText(trimmedAddress);
        copiedToClipboard = true;
      }
    } catch {
      copiedToClipboard = false;
    }
  }

  const isConfig = typeof configOrExe !== 'string';
  const exe = (
    isConfig ? configOrExe.paths?.beammpLauncherExe || '' : configOrExe || ''
  ).trim();
  const beamngUserDir = isConfig ? (configOrExe.paths?.beamngUserDir || '').trim() : '';
  const beamngInstallDir = isConfig ? (configOrExe.paths?.beamngInstallDir || '').trim() : '';
  const localPerf = isConfig ? normalizeLocalPerformance(configOrExe.localPerformance) : null;

  const hwInfo = isConfig ? await detectHardware() : null;

  if (beamngUserDir && localPerf) {
    writeLocalPerfFile(beamngUserDir, localPerf);
    if (localPerf.preOptimizeBeforeLaunch !== false && hwInfo) {
      applyPreLaunchPerfProfile(beamngUserDir, localPerf, hwInfo);
    }
    if (localPerf.displayMonitor) {
      applyBeamngDisplayMonitor(beamngUserDir, localPerf.displayMonitor, hwInfo);
    }
  }

  if (!exe || !fs.existsSync(exe)) {
    return {
      ok: false,
      copiedToClipboard,
      error:
        'BeamMP-Launcher.exe não encontrado. Configura o caminho no separador Setup & Mod.',
    };
  }

  const directGameExe = beamngInstallDir
    ? path.join(beamngInstallDir, 'Bin64', 'BeamNG.drive.x64.exe')
    : '';
  const gfxArgs =
    localPerf && hwInfo ? resolveGfxLaunchArgs(localPerf.gfxBackend, hwInfo) : [];
  const shouldLaunchDirectGfx = Boolean(
    gfxArgs.length > 0 && directGameExe && fs.existsSync(directGameExe)
  );

  try {
    const beamngRunning = isProcessRunning('BeamNG.drive.x64.exe');
    const beammpRunning = isProcessRunning('BeamMP-Launcher.exe');

    if (beamngRunning) {
      if (pendingDirectGameTimer) {
        clearTimeout(pendingDirectGameTimer);
        pendingDirectGameTimer = null;
      }

      if (beammpRunning) {
        console.log(
          '[gameLauncher] BeamNG.drive.x64.exe and BeamMP-Launcher.exe are already running; skipping duplicate spawn.'
        );
        return { ok: true, copiedToClipboard };
      }

      console.log(
        '[gameLauncher] BeamNG.drive.x64.exe is already running; spawning BeamMP-Launcher.exe --no-launch only.'
      );
      const launcherOnlyChild = spawn(exe, ['--no-launch'], {
        cwd: path.dirname(exe),
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      attachSpawnErrorHandler(launcherOnlyChild, 'BeamMP-Launcher.exe (--no-launch)');
      launcherOnlyChild.unref();
      return { ok: true, copiedToClipboard };
    }

    if (pendingDirectGameTimer) {
      clearTimeout(pendingDirectGameTimer);
      pendingDirectGameTimer = null;
    }

    if (beammpRunning) {
      console.log(
        '[gameLauncher] Stale BeamMP-Launcher.exe detected with BeamNG closed; terminating before launch.'
      );
      killStaleBeamMPLaunchers();
      await waitForProcessToExit('BeamMP-Launcher.exe', 2000);
    }

    if (shouldLaunchDirectGfx) {
      const launcherChild = spawn(exe, ['--no-launch'], {
        cwd: path.dirname(exe),
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      attachSpawnErrorHandler(launcherChild, 'BeamMP-Launcher.exe (--no-launch)');
      const launcherPid = launcherChild.pid;
      let launcherExited = false;
      launcherChild.once('exit', () => {
        launcherExited = true;
      });
      launcherChild.unref();

      pendingDirectGameTimer = setTimeout(() => {
        pendingDirectGameTimer = null;
        if (isProcessRunning('BeamNG.drive.x64.exe')) {
          return;
        }
        try {
          const gameChild = spawn(directGameExe, gfxArgs, {
            cwd: beamngInstallDir,
            detached: true,
            stdio: 'ignore',
            windowsHide: false,
          });
          attachSpawnErrorHandler(gameChild, 'BeamNG.drive.x64.exe (direct GFX)');
          gameChild.once('error', () => {
            if (launcherPid && !launcherExited && !isProcessRunning('BeamNG.drive.x64.exe')) {
              killProcessByPid(launcherPid);
            }
          });
          gameChild.once('exit', () => {
            if (!launcherPid || launcherExited) {
              return;
            }
            const cleanupTimer = setTimeout(() => {
              if (
                !launcherExited &&
                !isProcessRunning('BeamNG.drive.x64.exe') &&
                isProcessRunning('BeamMP-Launcher.exe')
              ) {
                killProcessByPid(launcherPid);
              }
            }, 1500);
            cleanupTimer.unref();
          });
          gameChild.unref();
        } catch (err) {
          console.error(
            '[gameLauncher] Delayed BeamNG direct GFX spawn failed:',
            err instanceof Error ? err.message : String(err)
          );
          if (launcherPid && !launcherExited && !isProcessRunning('BeamNG.drive.x64.exe')) {
            killProcessByPid(launcherPid);
          }
        }
      }, 1500);

      return { ok: true, copiedToClipboard };
    }

    const child = spawn(exe, [], {
      cwd: path.dirname(exe),
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    attachSpawnErrorHandler(child, 'BeamMP-Launcher.exe');
    child.unref();
    return { ok: true, copiedToClipboard };
  } catch (err) {
    return {
      ok: false,
      copiedToClipboard,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function launchSolo(config: PersistedAppConfig): Promise<ActionResult> {
  const installDir = (config.paths.beamngInstallDir || '').trim();
  if (!installDir || !fs.existsSync(installDir)) {
    return {
      ok: false,
      error:
        'Pasta de instalação do BeamNG.drive não encontrada. Configura o caminho em Setup & Mod.',
    };
  }

  const localPerf = normalizeLocalPerformance(config.localPerformance);
  const hwInfo = await detectHardware();

  if (config.paths.beamngUserDir) {
    writeLocalPerfFile(config.paths.beamngUserDir, localPerf);
    if (localPerf.preOptimizeBeforeLaunch !== false) {
      applyPreLaunchPerfProfile(config.paths.beamngUserDir, localPerf, hwInfo);
    }
    if (localPerf.displayMonitor) {
      applyBeamngDisplayMonitor(config.paths.beamngUserDir, localPerf.displayMonitor, hwInfo);
    }
  }

  const exeCandidates = [
    path.join(installDir, 'Bin64', 'BeamNG.drive.x64.exe'),
    path.join(installDir, 'BeamNG.drive.exe'),
  ];
  const gameExe = exeCandidates.find((p) => fs.existsSync(p));
  if (!gameExe) {
    return {
      ok: false,
      error: `BeamNG.drive.exe não encontrado dentro de: ${installDir}`,
    };
  }

  // Ensure NoHesi.zip is synced to BeamNG user mods folder before launching
  const syncRes = syncModAll(config.paths, config.nohesiSettings);
  if (!syncRes.ok) {
    return {
      ok: false,
      error: syncRes.error || 'Falha ao sincronizar NoHesi.zip antes de iniciar o jogo.',
    };
  }

  try {
    const launchArgs = resolveGfxLaunchArgs(localPerf.gfxBackend, hwInfo);
    const child = spawn(gameExe, launchArgs, {
      cwd: installDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    attachSpawnErrorHandler(child, path.basename(gameExe));
    child.unref();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function openExternalUrl(rawUrl: string): Promise<ActionResult> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Apenas links HTTPS são permitidos.' };
    }
    if (!ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())) {
      return { ok: false, error: `Domínio não autorizado: ${parsed.hostname}` };
    }
    const electron = getElectronModule();
    if (!electron?.shell) {
      return { ok: false, error: 'Electron shell indisponível.' };
    }
    await electron.shell.openExternal(parsed.toString());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function openLocalPath(targetPath: string): Promise<ActionResult> {
  if (typeof targetPath !== 'string') {
    return { ok: false, error: 'Caminho inválido.' };
  }
  const trimmed = targetPath.trim();
  if (!trimmed) {
    return { ok: false, error: 'Caminho vazio.' };
  }
  if (isUncPath(trimmed)) {
    return { ok: false, error: 'Caminhos UNC de rede não são permitidos.' };
  }
  if (!fs.existsSync(trimmed)) {
    return { ok: false, error: `Caminho não encontrado: ${trimmed}` };
  }

  try {
    const electron = getElectronModule();
    if (!electron?.shell) {
      return { ok: false, error: 'Electron shell indisponível.' };
    }
    const stat = fs.statSync(trimmed);
    if (stat.isDirectory()) {
      const errMsg = await electron.shell.openPath(trimmed);
      return errMsg ? { ok: false, error: errMsg } : { ok: true };
    }
    electron.shell.showItemInFolder(trimmed);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
