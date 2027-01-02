import { type ChildProcess, execFile, spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import type {
  ActionResult,
  GfxBackend,
  HardwareInfo,
  LaunchBeamMPResult,
  LocalPerformanceSettings,
  PerfProfileId,
  PersistedAppConfig,
} from '../../src/types/ipc';
import { normalizeLocalPerformance } from '../store';
import {
  applyBeamngDisplayMonitor,
  applyPreLaunchPerfProfile,
  resolveGfxBackend,
} from './beamngPerfConfig';
import {
  getSystemRoot,
  isWindowsProcessRunningAsync,
  isWindowsProcessRunningSync,
  resolveSystem32Tool,
} from './detector';
import { detectHardware } from './hardwareDetector';
import { ensureAllNoHesiModsActiveInBeamngDb, syncModAll } from './modSync';
import { getLocalLanIp } from './networkHelper';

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

/**
 * Returns the best non-internal LAN IPv4 address (unified with `networkHelper.ts`),
 * falling back to `127.0.0.1`.
 */
export function getLanIp(): string {
  return getLocalLanIp();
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
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random()
    .toString(16)
    .slice(2, 8)}.tmp`;

  try {
    fs.mkdirSync(settingsDir, { recursive: true });
    fs.writeFileSync(tmpPath, payload, 'utf-8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore temp cleanup failure
    }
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
  hwInfo: HardwareInfo,
  perfProfile?: PerfProfileId
): string[] {
  const resolved = resolveGfxBackend(backend, hwInfo, perfProfile);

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
let isLaunching = false;

/**
 * Cleans up any pending delayed BeamNG launch timers when the Electron app quits.
 */
export function cleanupGameLauncher(): void {
  if (pendingDirectGameTimer) {
    clearTimeout(pendingDirectGameTimer);
    pendingDirectGameTimer = null;
    isLaunching = false;
  }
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
  return isWindowsProcessRunningSync(imageName);
}

/**
 * Non-blocking async process check via `%SystemRoot%\System32\tasklist.exe`.
 */
export function isProcessRunningAsync(
  imageName: 'BeamNG.drive.x64.exe' | 'BeamMP-Launcher.exe'
): Promise<boolean> {
  if (process.platform !== 'win32' || !ALLOWED_PROCESS_NAMES.has(imageName)) {
    return Promise.resolve(false);
  }
  return isWindowsProcessRunningAsync(imageName);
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
    const taskkillPath = resolveSystem32Tool('taskkill.exe');
    spawnSync(taskkillPath, ['/IM', 'BeamMP-Launcher.exe', '/T', '/F'], {
      cwd: getSystemRoot(),
      windowsHide: true,
      stdio: 'ignore',
      timeout: PROCESS_TOOL_TIMEOUT_MS,
    });
  } catch {
    // Ignore errors (e.g. process already exited)
  }
}

export function killStaleBeamMPLaunchersAsync(): Promise<void> {
  if (process.platform !== 'win32') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const taskkillPath = resolveSystem32Tool('taskkill.exe');
      execFile(
        taskkillPath,
        ['/IM', 'BeamMP-Launcher.exe', '/T', '/F'],
        {
          cwd: getSystemRoot(),
          windowsHide: true,
          timeout: PROCESS_TOOL_TIMEOUT_MS,
        },
        () => resolve()
      );
    } catch {
      resolve();
    }
  });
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
    const taskkillPath = resolveSystem32Tool('taskkill.exe');
    spawnSync(taskkillPath, ['/PID', String(pid), '/T', '/F'], {
      cwd: getSystemRoot(),
      windowsHide: true,
      stdio: 'ignore',
      timeout: PROCESS_TOOL_TIMEOUT_MS,
    });
  } catch {
    // Ignore errors (e.g. process already exited)
  }
}

export function killProcessByPidAsync(pid: number): Promise<void> {
  if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const taskkillPath = resolveSystem32Tool('taskkill.exe');
      execFile(
        taskkillPath,
        ['/PID', String(pid), '/T', '/F'],
        {
          cwd: getSystemRoot(),
          windowsHide: true,
          timeout: PROCESS_TOOL_TIMEOUT_MS,
        },
        () => resolve()
      );
    } catch {
      resolve();
    }
  });
}

/**
 * Polls asynchronously every 150ms until `imageName` is no longer running (or `maxWaitMs` elapses)
 * so its listening sockets (e.g. BeamMP TCP port 4444) are fully released without stalling the main thread.
 */
export async function waitForProcessToExit(
  imageName: 'BeamMP-Launcher.exe',
  maxWaitMs = 2000
): Promise<void> {
  if (process.platform !== 'win32') {
    return;
  }

  const deadline = Date.now() + Math.max(0, maxWaitMs);
  while (await isProcessRunningAsync(imageName)) {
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
  if (isLaunching) {
    return {
      ok: false,
      copiedToClipboard: false,
      error: 'O jogo já está a ser iniciado. Aguarda um momento.',
    };
  }

  isLaunching = true;
  let deferUnlock = false;
  let copiedToClipboard = false;
  try {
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
    const resolvedBackend =
      localPerf && hwInfo
        ? resolveGfxBackend(localPerf.gfxBackend, hwInfo, localPerf.perfProfile)
        : undefined;

    if (
      (localPerf?.gfxBackend === 'vulkan' || localPerf?.gfxBackend === 'd3d12') &&
      resolvedBackend === 'dx11'
    ) {
      console.warn(
        `[gameLauncher] 4 GB VRAM GPU in ultra_fps mode: overriding ${localPerf.gfxBackend} -> DirectX 11 (below BeamNG v0.41's 5.50 GB D3D12 floor) to prevent vanishing meshes/roads & boost FPS.`
      );
    }

    if (beamngUserDir && localPerf) {
      writeLocalPerfFile(beamngUserDir, localPerf);
      if (localPerf.preOptimizeBeforeLaunch !== false && hwInfo) {
        const perfRes = applyPreLaunchPerfProfile(
          beamngUserDir,
          localPerf,
          hwInfo,
          resolvedBackend
        );
        if (!perfRes.ok) {
          console.warn(
            '[gameLauncher] applyPreLaunchPerfProfile failed before BeamMP launch:',
            perfRes.error || 'unknown error'
          );
        }
      }
      const monitorRes = applyBeamngDisplayMonitor(
        beamngUserDir,
        localPerf.displayMonitor ?? '',
        hwInfo
      );
      if (!monitorRes.ok) {
        console.warn(
          '[gameLauncher] applyBeamngDisplayMonitor failed before BeamMP launch:',
          monitorRes.error || 'unknown error'
        );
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

    if (path.basename(exe).toLowerCase() !== 'beammp-launcher.exe') {
      return {
        ok: false,
        copiedToClipboard,
        error: 'Caminho inválido: seleciona o executável oficial BeamMP-Launcher.exe.',
      };
    }

    const directGameExe = beamngInstallDir
      ? path.join(beamngInstallDir, 'Bin64', 'BeamNG.drive.x64.exe')
      : '';
    const gfxArgs =
      localPerf && hwInfo
        ? resolveGfxLaunchArgs(localPerf.gfxBackend, hwInfo, localPerf.perfProfile)
        : [];
    const shouldLaunchDirectGfx = Boolean(
      gfxArgs.length > 0 && directGameExe && fs.existsSync(directGameExe)
    );

    const [beamngRunning, beammpRunning] = await Promise.all([
      isProcessRunningAsync('BeamNG.drive.x64.exe'),
      isProcessRunningAsync('BeamMP-Launcher.exe'),
    ]);

    if (beamngRunning) {
      cleanupGameLauncher();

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

    cleanupGameLauncher();

    if (beammpRunning) {
      console.log(
        '[gameLauncher] Stale BeamMP-Launcher.exe detected with BeamNG closed; terminating before launch.'
      );
      await killStaleBeamMPLaunchersAsync();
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

      deferUnlock = true;
      pendingDirectGameTimer = setTimeout(() => {
        pendingDirectGameTimer = null;
        void (async () => {
          try {
            if (await isProcessRunningAsync('BeamNG.drive.x64.exe')) {
              return;
            }
            const gameChild = spawn(directGameExe, gfxArgs, {
              cwd: beamngInstallDir,
              detached: true,
              stdio: 'ignore',
              windowsHide: false,
            });
            attachSpawnErrorHandler(gameChild, 'BeamNG.drive.x64.exe (direct GFX)');
            gameChild.once('error', () => {
              void (async () => {
                if (
                  launcherPid &&
                  !launcherExited &&
                  !(await isProcessRunningAsync('BeamNG.drive.x64.exe'))
                ) {
                  await killProcessByPidAsync(launcherPid);
                }
              })();
            });
            gameChild.once('exit', () => {
              if (!launcherPid || launcherExited) {
                return;
              }
              const cleanupTimer = setTimeout(() => {
                void (async () => {
                  if (
                    !launcherExited &&
                    !(await isProcessRunningAsync('BeamNG.drive.x64.exe')) &&
                    (await isProcessRunningAsync('BeamMP-Launcher.exe'))
                  ) {
                    await killProcessByPidAsync(launcherPid);
                  }
                })();
              }, 1500);
              cleanupTimer.unref();
            });
            gameChild.unref();
          } catch (err) {
            console.error(
              '[gameLauncher] Delayed BeamNG direct GFX spawn failed:',
              err instanceof Error ? err.message : String(err)
            );
            if (
              launcherPid &&
              !launcherExited &&
              !(await isProcessRunningAsync('BeamNG.drive.x64.exe'))
            ) {
              await killProcessByPidAsync(launcherPid);
            }
          } finally {
            isLaunching = false;
          }
        })();
      }, 1500);
      pendingDirectGameTimer.unref();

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
  } finally {
    if (!deferUnlock) {
      isLaunching = false;
    }
  }
}

export async function launchSolo(config: PersistedAppConfig): Promise<ActionResult> {
  if (isLaunching) {
    return {
      ok: false,
      error: 'O jogo já está a ser iniciado. Aguarda um momento.',
    };
  }

  isLaunching = true;
  try {
    if (await isProcessRunningAsync('BeamNG.drive.x64.exe')) {
      return {
        ok: false,
        error:
          'O BeamNG.drive já está aberto. Fecha a instância atual antes de iniciar o Modo Solo.',
      };
    }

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
    const resolvedBackend = resolveGfxBackend(localPerf.gfxBackend, hwInfo, localPerf.perfProfile);

    if (
      (localPerf.gfxBackend === 'vulkan' || localPerf.gfxBackend === 'd3d12') &&
      resolvedBackend === 'dx11'
    ) {
      console.warn(
        `[gameLauncher] 4 GB VRAM GPU in ultra_fps mode: overriding ${localPerf.gfxBackend} -> DirectX 11 (below BeamNG v0.41's 5.50 GB D3D12 floor) to prevent vanishing meshes/roads & boost FPS.`
      );
    }

    if (config.paths.beamngUserDir) {
      writeLocalPerfFile(config.paths.beamngUserDir, localPerf);
      if (localPerf.preOptimizeBeforeLaunch !== false) {
        const perfRes = applyPreLaunchPerfProfile(
          config.paths.beamngUserDir,
          localPerf,
          hwInfo,
          resolvedBackend
        );
        if (!perfRes.ok) {
          console.warn(
            '[gameLauncher] applyPreLaunchPerfProfile failed before Solo launch:',
            perfRes.error || 'unknown error'
          );
        }
      }
      const monitorRes = applyBeamngDisplayMonitor(
        config.paths.beamngUserDir,
        localPerf.displayMonitor ?? '',
        hwInfo
      );
      if (!monitorRes.ok) {
        console.warn(
          '[gameLauncher] applyBeamngDisplayMonitor failed before Solo launch:',
          monitorRes.error || 'unknown error'
        );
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

    // Re-enable NoHesi.zip + Shutoko C1 + ALL installed custom maps & Car Packs in mods/db.json
    // so previous BeamMP sessions never leave C1 or JDM Car Packs disabled in Solo!
    if (config.paths.beamngUserDir) {
      ensureAllNoHesiModsActiveInBeamngDb(config.paths.beamngUserDir);
    }

    const launchArgs = resolveGfxLaunchArgs(localPerf.gfxBackend, hwInfo, localPerf.perfProfile);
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
  } finally {
    isLaunching = false;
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
