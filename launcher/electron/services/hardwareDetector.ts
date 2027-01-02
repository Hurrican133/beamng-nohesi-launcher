import { execFile } from 'child_process';
import os from 'os';
import type {
  DisplayMonitorInfo,
  GfxBackend,
  HardwareInfo,
  PerfProfileId,
} from '../../src/types/ipc';
import { getSystemRoot, resolveSystem32Tool } from './detector';

interface RawWmiGpu {
  name?: string;
  adapterRam?: number;
  pnpDeviceId?: string;
  status?: string;
}

interface RawRegGpu {
  driverDesc?: string;
  qwMemorySize?: number;
  memorySize?: number;
  matchingDeviceId?: string;
}

interface RawDisplayScreen {
  deviceName?: string;
  primary?: boolean;
  width?: number;
  height?: number;
}

interface RawPowerShellHardware {
  cpuCores?: number;
  cpuName?: string;
  gpus?: RawWmiGpu[];
  regGpus?: RawRegGpu[];
  displays?: RawDisplayScreen[];
}

const VIRTUAL_GPU_REGEX =
  /microsoft basic|remote desktop|rdp|citrix|vmware|virtualbox|parsec|spacedesk|indirect display|meta virtual|usb display|hyper-v/i;

const INTEGRATED_GPU_REGEX =
  /intel\(r\)\s*(uhd|hd|iris)|intel\s+(uhd|hd|iris)|amd\s+radeon\(tm\)\s+graphics$|radeon\s+vega\s+\d+|radeon\(tm\)\s+vega\s+\d+/i;

const DISCRETE_GPU_REGEX =
  /nvidia|geforce|\brtx\b|\bgtx\b|quadro|titan|radeon\s+(rx|pro|vii|r9|r7|r5|hd)|firepro|intel\(r\)\s+arc|intel\s+arc/i;

const POWERSHELL_TIMEOUT_MS = 10_000;

let cachedHardwareInfo: HardwareInfo | null = null;
let inFlightDetection: Promise<HardwareInfo> | null = null;

export function classifyHardware(
  cpuCores: number,
  ramGB: number,
  gpuVramMB: number,
  gpuName = ''
): {
  recommendedProfile: Exclude<PerfProfileId, 'auto'>;
  recommendedBackend: Exclude<GfxBackend, 'auto'>;
  recommendedTrafficCap: number;
} {
  const isNvidiaRtx6GbPlus = /\brtx\b/i.test(gpuName) && gpuVramMB >= 6000;

  // <= 4.6 GB VRAM (e.g. GTX 1650 4 GB): BeamNG v0.41 enforces a 5.50 GB VRAM minimum for D3D12.
  // Use DirectX 11 + ultra_fps (Basic Lighting + Bilinear render scale) to prevent invisible meshes/roads & hit 75-100+ FPS.
  if (gpuVramMB > 0 && gpuVramMB <= 4600) {
    return {
      recommendedProfile: 'ultra_fps',
      recommendedBackend: 'dx11',
      recommendedTrafficCap: cpuCores <= 6 ? 3 : 4,
    };
  }

  // 4.6 - 5.6 GB VRAM (still below BeamNG v0.41's 5.50 GB D3D12 minimum): balanced_70 + DirectX 11
  if (gpuVramMB > 0 && gpuVramMB < 5600) {
    return {
      recommendedProfile: 'balanced_70',
      recommendedBackend: 'dx11',
      recommendedTrafficCap: cpuCores <= 6 ? 5 : 6,
    };
  }

  // <= 6.5 GB VRAM (meets 5.50 GB D3D12 minimum) or <= 12 GB system RAM: balanced_70 + D3D12
  if ((gpuVramMB > 0 && gpuVramMB <= 6500) || (ramGB > 0 && ramGB <= 12)) {
    const useD3d12 = isNvidiaRtx6GbPlus || gpuVramMB === 0 || (ramGB > 0 && ramGB <= 12);
    return {
      recommendedProfile: 'balanced_70',
      recommendedBackend: useD3d12 ? 'd3d12' : 'vulkan',
      recommendedTrafficCap: cpuCores <= 6 ? 6 : 8,
    };
  }

  // High-tier (>= 8 GB VRAM & > 12 GB RAM, e.g. RTX 3070 8 GB + 16 GB RAM).
  // If WMI GPU detection failed (gpuVramMB === 0), fall back to 'd3d12' (with -gfxfallback to dx11 if <5.5 GB).
  return {
    recommendedProfile: 'quality',
    recommendedBackend: gpuVramMB === 0 || isNvidiaRtx6GbPlus ? 'd3d12' : 'vulkan',
    recommendedTrafficCap: 0,
  };
}

function buildSummary(
  gpuName: string,
  gpuVramMB: number,
  cpuCores: number,
  cpuThreads: number,
  ramGB: number
): string {
  const vramText =
    gpuVramMB >= 1024
      ? `${(gpuVramMB / 1024).toFixed(gpuVramMB % 1024 === 0 ? 0 : 1)} GB VRAM`
      : gpuVramMB > 0
        ? `${gpuVramMB} MB VRAM`
        : 'VRAM desconhecida';
  return `${gpuName} (${vramText}) · ${cpuCores}C/${cpuThreads}T · ${ramGB} GB RAM`;
}

function normalizeName(value: string | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function extractPciVenDev(id: string | undefined): string {
  if (!id) return '';
  const match = /VEN_([0-9A-F]{4})&DEV_([0-9A-F]{4})/i.exec(id);
  return match ? `${match[1].toUpperCase()}_${match[2].toUpperCase()}` : '';
}

function resolveVramMB(wmiGpu: RawWmiGpu, regGpus: RawRegGpu[]): number {
  const wmiName = normalizeName(wmiGpu.name);
  const wmiPci = extractPciVenDev(wmiGpu.pnpDeviceId);

  let matchedReg: RawRegGpu | undefined;

  if (wmiPci) {
    matchedReg = regGpus.find(
      (r) => extractPciVenDev(r.matchingDeviceId) === wmiPci && (r.qwMemorySize || r.memorySize)
    );
  }

  if (!matchedReg && wmiName) {
    matchedReg = regGpus.find((r) => {
      const regName = normalizeName(r.driverDesc);
      return regName && (regName === wmiName || regName.includes(wmiName) || wmiName.includes(regName));
    });
  }

  const regBytes =
    matchedReg && typeof matchedReg.qwMemorySize === 'number' && matchedReg.qwMemorySize > 0
      ? matchedReg.qwMemorySize
      : matchedReg && typeof matchedReg.memorySize === 'number' && matchedReg.memorySize > 0
        ? matchedReg.memorySize
        : 0;

  if (regBytes > 0) {
    return Math.round(regBytes / (1024 * 1024));
  }

  if (typeof wmiGpu.adapterRam === 'number' && wmiGpu.adapterRam > 0) {
    const mb = Math.round(wmiGpu.adapterRam / (1024 * 1024));
    // WMI 32-bit AdapterRAM caps 4 GB cards at 4095 MB (0xFFF00000)
    return mb === 4095 ? 4096 : mb;
  }

  return 0;
}

function scoreGpuCandidate(name: string, vramMB: number): number {
  const trimmed = name.trim();
  if (!trimmed) return -1000;
  if (VIRTUAL_GPU_REGEX.test(trimmed)) return -500;

  let score = 0;
  if (DISCRETE_GPU_REGEX.test(trimmed) && !INTEGRATED_GPU_REGEX.test(trimmed)) {
    score += 1000;
  } else if (!INTEGRATED_GPU_REGEX.test(trimmed)) {
    score += 300;
  } else {
    score += 50;
  }

  // Tie-break by VRAM (clamped so it doesn't override discrete vs integrated)
  score += Math.min(400, Math.round(vramMB / 64));
  return score;
}

function pickBestGpu(
  wmiGpus: RawWmiGpu[],
  regGpus: RawRegGpu[]
): { gpuName: string; gpuVramMB: number } {
  const candidates: Array<{ name: string; vramMB: number; score: number }> = [];

  for (const wmiGpu of wmiGpus) {
    const name = (wmiGpu.name || '').trim();
    if (!name) continue;
    const vramMB = resolveVramMB(wmiGpu, regGpus);
    candidates.push({
      name,
      vramMB,
      score: scoreGpuCandidate(name, vramMB),
    });
  }

  if (candidates.length === 0) {
    for (const reg of regGpus) {
      const name = (reg.driverDesc || '').trim();
      if (!name) continue;
      const bytes =
        (typeof reg.qwMemorySize === 'number' && reg.qwMemorySize > 0
          ? reg.qwMemorySize
          : typeof reg.memorySize === 'number' && reg.memorySize > 0
            ? reg.memorySize
            : 0);
      const vramMB = bytes > 0 ? Math.round(bytes / (1024 * 1024)) : 0;
      candidates.push({
        name,
        vramMB,
        score: scoreGpuCandidate(name, vramMB),
      });
    }
  }

  if (candidates.length === 0) {
    return { gpuName: 'GPU Desconhecida', gpuVramMB: 0 };
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    gpuName: candidates[0].name,
    gpuVramMB: candidates[0].vramMB,
  };
}

function buildPowerShellScript(): string {
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    'function Convert-ToInt64([object]$val) {',
    '  if ($null -eq $val) { return 0 }',
    '  if ($val -is [byte[]]) {',
    '    if ($val.Length -ge 8) { return [BitConverter]::ToInt64($val, 0) }',
    '    if ($val.Length -ge 4) { return [int64][BitConverter]::ToUInt32($val, 0) }',
    '    return 0',
    '  }',
    '  try { return [int64]$val } catch { return 0 }',
    '}',
    '$cpuCores = 0',
    '$cpuName = ""',
    'foreach ($c in ([wmisearcher]"SELECT Name, NumberOfCores FROM Win32_Processor").Get()) {',
    '  if ($c["NumberOfCores"]) { $cpuCores += [int]$c["NumberOfCores"] }',
    '  if (-not $cpuName -and $c["Name"]) { $cpuName = [string]$c["Name"] }',
    '}',
    '$gpuList = @()',
    'foreach ($g in ([wmisearcher]"SELECT Name, AdapterRAM, PNPDeviceID, Status FROM Win32_VideoController").Get()) {',
    '  $gpuList += [PSCustomObject]@{',
    '    name = [string]$g["Name"]',
    '    adapterRam = (Convert-ToInt64 $g["AdapterRAM"])',
    '    pnpDeviceId = [string]$g["PNPDeviceID"]',
    '    status = [string]$g["Status"]',
    '  }',
    '}',
    '$regList = @()',
    '$regPaths = Get-ChildItem -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*"',
    'foreach ($item in $regPaths) {',
    '  $props = Get-ItemProperty -Path $item.PSPath',
    '  if ($props -and $props.DriverDesc) {',
    '    $regList += [PSCustomObject]@{',
    '      driverDesc = [string]$props.DriverDesc',
    '      qwMemorySize = (Convert-ToInt64 $props."HardwareInformation.qwMemorySize")',
    '      memorySize = (Convert-ToInt64 $props."HardwareInformation.MemorySize")',
    '      matchingDeviceId = [string]$props.MatchingDeviceId',
    '    }',
    '  }',
    '}',
    '$displayList = @()',
    'try {',
    '  Add-Type -AssemblyName System.Windows.Forms',
    '  foreach ($s in [System.Windows.Forms.Screen]::AllScreens) {',
    '    $displayList += [PSCustomObject]@{',
    '      deviceName = [string]$s.DeviceName',
    '      primary = [bool]$s.Primary',
    '      width = [int]$s.Bounds.Width',
    '      height = [int]$s.Bounds.Height',
    '    }',
    '  }',
    '} catch {}',
    '$out = [PSCustomObject]@{',
    '  cpuCores = $cpuCores',
    '  cpuName = $cpuName',
    '  gpus = $gpuList',
    '  regGpus = $regList',
    '  displays = $displayList',
    '}',
    '$out | ConvertTo-Json -Compress -Depth 4',
  ].join('\n');
}

function queryWindowsHardware(): Promise<RawPowerShellHardware | null> {
  if (process.platform !== 'win32') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const psExe = resolveSystem32Tool('powershell.exe');
      execFile(
        psExe,
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', buildPowerShellScript()],
        {
          cwd: getSystemRoot(),
          timeout: POWERSHELL_TIMEOUT_MS,
          windowsHide: true,
          maxBuffer: 512 * 1024,
        },
        (err, stdout) => {
          if (err || !stdout) {
            resolve(null);
            return;
          }
          const trimmed = stdout.trim();
          const jsonStart = trimmed.indexOf('{');
          if (jsonStart < 0) {
            resolve(null);
            return;
          }
          try {
            const parsed = JSON.parse(trimmed.slice(jsonStart)) as RawPowerShellHardware;
            resolve(parsed && typeof parsed === 'object' ? parsed : null);
          } catch {
            resolve(null);
          }
        }
      );
    } catch {
      resolve(null);
    }
  });
}

function normalizeDisplays(rawDisplays: RawDisplayScreen[]): DisplayMonitorInfo[] {
  const seen = new Set<string>();
  const out: DisplayMonitorInfo[] = [];

  for (const item of rawDisplays) {
    if (!item || typeof item.deviceName !== 'string') continue;
    const id = item.deviceName.trim().replace(/\\/g, '/');
    if (!/^\/\/\.\/DISPLAY\d+$/i.test(id)) continue;
    const upperId = id.toUpperCase();
    if (seen.has(upperId)) continue;
    seen.add(upperId);

    const numMatch = /DISPLAY(\d+)/i.exec(upperId);
    const num = numMatch ? numMatch[1] : String(out.length + 1);
    const w = typeof item.width === 'number' && Number.isFinite(item.width) && item.width > 0 ? Math.round(item.width) : 0;
    const h = typeof item.height === 'number' && Number.isFinite(item.height) && item.height > 0 ? Math.round(item.height) : 0;
    const resText = w > 0 && h > 0 ? ` · ${w}×${h}` : '';
    const primary = Boolean(item.primary);

    out.push({
      id: upperId,
      label: `Monitor ${num}${resText}${primary ? ' (Principal)' : ''}`,
      width: w,
      height: h,
      primary,
    });
  }

  out.sort((a, b) => {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });

  return out;
}

async function runDetection(): Promise<{ info: HardwareInfo; cacheable: boolean }> {
  const cpus = os.cpus();
  const cpuThreads = Math.max(1, cpus.length);
  const osCpuName = (cpus[0]?.model || 'CPU Desconhecido').trim().replace(/\s+/g, ' ');
  const ramGB = Math.max(1, Math.round(os.totalmem() / 1024 ** 3));

  let cpuCores = Math.max(2, Math.floor(cpuThreads / 2));
  let cpuName = osCpuName;
  let gpuName = 'GPU Desconhecida';
  let gpuVramMB = 0;
  let displays: DisplayMonitorInfo[] = [];
  let cacheable = process.platform !== 'win32';

  try {
    const raw = await queryWindowsHardware();
    if (raw) {
      cacheable = true;
      if (typeof raw.cpuCores === 'number' && raw.cpuCores > 0 && raw.cpuCores <= cpuThreads) {
        cpuCores = Math.round(raw.cpuCores);
      }
      if (typeof raw.cpuName === 'string' && raw.cpuName.trim()) {
        cpuName = raw.cpuName.trim().replace(/\s+/g, ' ');
      }
      const wmiGpus = Array.isArray(raw.gpus) ? raw.gpus : raw.gpus ? [raw.gpus] : [];
      const regGpus = Array.isArray(raw.regGpus) ? raw.regGpus : raw.regGpus ? [raw.regGpus] : [];
      const picked = pickBestGpu(wmiGpus, regGpus);
      gpuName = picked.gpuName;
      gpuVramMB = picked.gpuVramMB;

      const rawDisplays = Array.isArray(raw.displays)
        ? raw.displays
        : raw.displays
          ? [raw.displays]
          : [];
      displays = normalizeDisplays(rawDisplays);
    }
  } catch {
    // Never throw — fall back safely to OS CPU/RAM defaults without poisoning cache
    cacheable = false;
  }

  const classification = classifyHardware(cpuCores, ramGB, gpuVramMB, gpuName);

  return {
    cacheable,
    info: {
      cpuName,
      cpuCores,
      cpuThreads,
      ramGB,
      gpuName,
      gpuVramMB,
      recommendedProfile: classification.recommendedProfile,
      recommendedBackend: classification.recommendedBackend,
      recommendedTrafficCap: classification.recommendedTrafficCap,
      summary: buildSummary(gpuName, gpuVramMB, cpuCores, cpuThreads, ramGB),
      displays,
    },
  };
}

export async function detectHardware(forceRefresh = false): Promise<HardwareInfo> {
  if (!forceRefresh && cachedHardwareInfo) {
    return cachedHardwareInfo;
  }

  if (!forceRefresh && inFlightDetection) {
    return inFlightDetection;
  }

  const promise = runDetection()
    .then(({ info, cacheable }) => {
      if (cacheable) {
        cachedHardwareInfo = info;
      }
      return info;
    })
    .finally(() => {
      if (inFlightDetection === promise) {
        inFlightDetection = null;
      }
    });

  inFlightDetection = promise;
  return promise;
}

export function clearHardwareCache(): void {
  cachedHardwareInfo = null;
}
