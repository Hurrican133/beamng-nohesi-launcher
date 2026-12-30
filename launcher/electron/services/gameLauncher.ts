import { spawn } from 'child_process';
import { clipboard, shell } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  ActionResult,
  LaunchBeamMPResult,
  PersistedAppConfig,
} from '../../src/types/ipc';
import { syncModAll } from './modSync';

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'beammp.com',
  'www.beammp.com',
  'keymaster.beammp.com',
  'docs.beammp.com',
  'wiki.beammp.com',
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

export function launchBeamMP(
  beammpLauncherExe: string,
  connectAddress?: string
): LaunchBeamMPResult {
  let copiedToClipboard = false;
  const trimmedAddress = connectAddress?.trim();

  if (trimmedAddress) {
    try {
      clipboard.writeText(trimmedAddress);
      copiedToClipboard = true;
    } catch {
      copiedToClipboard = false;
    }
  }

  const exe = (beammpLauncherExe || '').trim();
  if (!exe || !fs.existsSync(exe)) {
    return {
      ok: false,
      copiedToClipboard,
      error:
        'BeamMP-Launcher.exe não encontrado. Configura o caminho no separador Setup & Mod.',
    };
  }

  try {
    const child = spawn(exe, [], {
      cwd: path.dirname(exe),
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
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

export function launchSolo(config: PersistedAppConfig): ActionResult {
  const installDir = (config.paths.beamngInstallDir || '').trim();
  if (!installDir || !fs.existsSync(installDir)) {
    return {
      ok: false,
      error:
        'Pasta de instalação do BeamNG.drive não encontrada. Configura o caminho em Setup & Mod.',
    };
  }

  const exeCandidates = [
    path.join(installDir, 'BeamNG.drive.exe'),
    path.join(installDir, 'Bin64', 'BeamNG.drive.x64.exe'),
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
    const child = spawn(gameExe, [], {
      cwd: installDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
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
    await shell.openExternal(parsed.toString());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function openLocalPath(targetPath: string): Promise<ActionResult> {
  const trimmed = (targetPath || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Caminho vazio.' };
  }
  if (!fs.existsSync(trimmed)) {
    return { ok: false, error: `Caminho não encontrado: ${trimmed}` };
  }

  try {
    const stat = fs.statSync(trimmed);
    if (stat.isDirectory()) {
      const errMsg = await shell.openPath(trimmed);
      return errMsg ? { ok: false, error: errMsg } : { ok: true };
    }
    shell.showItemInFolder(trimmed);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
