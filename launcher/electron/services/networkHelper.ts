import { execFile } from 'child_process';
import dgram from 'dgram';
import { EventEmitter } from 'events';
import fs from 'fs';
import http from 'http';
import https from 'https';
import net from 'net';
import os from 'os';
import path from 'path';
import type {
  ActionResult,
  InviteMethod,
  NetworkDiagnosticResult,
  NetworkStatus,
  VpnInterface,
} from '../../src/types/ipc';
import { getSystemRoot, resolveSystem32Tool } from './detector';

const VPN_ADAPTER_REGEX = /radmin|tailscale|zerotier|hamachi/i;
const VIRTUAL_LOW_PRIORITY_ADAPTER_REGEX =
  /vethernet|wsl|docker|vmware|virtualbox|hyper-v|loopback|vboxnet/i;
const TAILSCALE_TUNNEL_ADAPTER_REGEX =
  /tailscale|wintun|wireguard|\btun\d*\b|\butun\d*\b|tunnel/i;

function isTailscaleCgnatIp(ip: string): boolean {
  const match = ip.match(/^100\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (!match) return false;
  const secondOctet = Number(match[1]);
  return secondOctet >= 64 && secondOctet <= 127;
}

export function getLocalLanIp(): string {
  const interfaces = os.networkInterfaces();
  let bestIp = '';
  let bestRank = -3;

  for (const [adapterName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const iface of entries) {
      const family = String(iface.family);
      if ((family !== 'IPv4' && family !== '4') || iface.internal) continue;
      const ip = String(iface.address ?? '').trim();
      if (!ip || ip.startsWith('169.254.')) continue;

      let rank = 0;
      if (
        VPN_ADAPTER_REGEX.test(adapterName) ||
        ip.startsWith('26.') ||
        ip.startsWith('25.') ||
        isTailscaleCgnatIp(ip)
      ) {
        rank = -2;
      } else if (VIRTUAL_LOW_PRIORITY_ADAPTER_REGEX.test(adapterName)) {
        rank = -1;
      } else if (ip.startsWith('192.168.')) {
        rank = 3;
      } else if (ip.startsWith('10.')) {
        rank = 2;
      } else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) {
        rank = 1;
      }

      if (rank > bestRank) {
        bestRank = rank;
        bestIp = ip;
      }
    }
  }

  return bestIp || '127.0.0.1';
}

const SSDP_ADDRESS = '239.255.255.250';
const SSDP_PORT = 1900;
const SSDP_TIMEOUT_MS = 3000;
const HTTP_TIMEOUT_MS = 3000;
const MAX_HTTP_RESPONSE_BYTES = 256 * 1024; // 256 KB cap on UPnP/SOAP HTTP responses
const UPNP_DESCRIPTION = 'BeamNG NoHesi Server';
const ALLOWED_UPNP_SERVICE_TYPE_RE =
  /^urn:schemas-upnp-org:service:WAN(IP|PPP)Connection:[12]$/i;
const ALLOWED_UPNP_WAN_IP_RE = /^urn:schemas-upnp-org:service:WANIPConnection:[12]$/i;
const ALLOWED_UPNP_WAN_PPP_RE = /^urn:schemas-upnp-org:service:WANPPPConnection:[12]$/i;
const ALLOWED_SOAP_ACTION_RE = /^[A-Za-z0-9]+$/;

const SSDP_SEARCH_TARGETS = [
  'urn:schemas-upnp-org:device:InternetGatewayDevice:1',
  'urn:schemas-upnp-org:service:WANIPConnection:1',
  'urn:schemas-upnp-org:device:InternetGatewayDevice:2',
  'urn:schemas-upnp-org:service:WANPPPConnection:1',
];

export interface BestInviteTarget {
  bestIp: string;
  bestAddress: string;
  bestMethod: InviteMethod;
  bestMethodLabel: string;
}

export interface UpnpControlService {
  controlUrl: string;
  serviceType: string;
}

export interface UpnpMapResult {
  ok: boolean;
  publicIp: string;
  message: string;
}

interface ActiveUpnpMapping {
  port: number;
  controlUrl: string;
  serviceType: string;
}

const activeUpnpMappings = new Map<number, ActiveUpnpMapping>();

function normalizePort(port: number): number {
  const numeric = Math.round(Number(port) || 30814);
  return Math.max(1024, Math.min(65535, numeric));
}

function isIpv4Address(ip: string): boolean {
  const parts = String(ip ?? '').trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

function isRfc1918PrivateIpv4(ip: string): boolean {
  if (!isIpv4Address(ip)) return false;
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  return false;
}

function isAllowedUpnpLanUrl(urlStr: string): boolean {
  if (typeof urlStr !== 'string' || !urlStr.trim()) return false;
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return isRfc1918PrivateIpv4(parsed.hostname);
  } catch {
    return false;
  }
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  if (!isIpv4Address(ip)) return true;
  if (ip === '0.0.0.0') return true;
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('127.')) return true;
  if (ip.startsWith('169.254.')) return true;
  if (ip.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  return false;
}

function decodeXmlEntities(raw: string): string {
  return String(raw ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Pure testable helper: scans an `os.networkInterfaces()` map for common gaming/mesh
 * VPN adapters (Radmin VPN, Tailscale, ZeroTier, Hamachi).
 */
export function detectVpnInterfaces(
  networkInterfacesObj: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces()
): VpnInterface[] {
  const detected: VpnInterface[] = [];
  const seen = new Set<string>();

  if (!networkInterfacesObj || typeof networkInterfacesObj !== 'object') {
    return detected;
  }

  const addUnique = (entry: VpnInterface): void => {
    const key = `${entry.provider}:${entry.ip}`;
    if (seen.has(key)) return;
    seen.add(key);
    detected.push(entry);
  };

  for (const [name, entries] of Object.entries(networkInterfacesObj)) {
    if (!Array.isArray(entries)) continue;
    for (const iface of entries) {
      if (!iface || iface.internal) continue;
      const family = String(iface.family);
      if (family !== 'IPv4' && family !== '4') continue;
      const ip = String(iface.address ?? '').trim();
      if (!isIpv4Address(ip) || ip.startsWith('169.254.')) continue;

      // Match explicit adapter names first so custom subnets resolve accurately
      if (/radmin/i.test(name)) {
        addUnique({ provider: 'radmin', label: 'Radmin VPN', ip });
        continue;
      }
      if (/tailscale/i.test(name)) {
        addUnique({ provider: 'tailscale', label: 'Tailscale VPN', ip });
        continue;
      }
      if (/zerotier/i.test(name)) {
        addUnique({ provider: 'zerotier', label: 'ZeroTier VPN', ip });
        continue;
      }
      if (/hamachi/i.test(name)) {
        addUnique({ provider: 'hamachi', label: 'Hamachi VPN', ip });
        continue;
      }

      // Fallback to well-known VPN IP ranges (require tunnel/Wintun adapter for 100.64/10 to avoid ISP CGNAT false positives)
      if (ip.startsWith('26.')) {
        addUnique({ provider: 'radmin', label: 'Radmin VPN', ip });
      } else if (isTailscaleCgnatIp(ip) && TAILSCALE_TUNNEL_ADAPTER_REGEX.test(name)) {
        addUnique({ provider: 'tailscale', label: 'Tailscale VPN', ip });
      } else if (ip.startsWith('25.')) {
        addUnique({ provider: 'hamachi', label: 'Hamachi VPN', ip });
      }
    }
  }

  return detected;
}

/**
 * Pure testable helper: selects the best invite address and human-readable method label.
 * If a valid `preferredMethod` is provided and currently available, returns that exact target.
 * Otherwise uses CGNAT-safe priority: Radmin VPN -> Tailscale -> ZeroTier -> UPnP Public -> LAN.
 */
export function pickBestInviteTarget(
  lanIp: string,
  publicIp: string,
  upnpMapped: boolean,
  vpnInterfaces: VpnInterface[],
  port: number,
  preferredMethod?: InviteMethod
): BestInviteTarget {
  const safePort = normalizePort(port);
  const cleanPublic = String(publicIp ?? '').trim();
  const cleanLan = String(lanIp ?? '').trim() || '127.0.0.1';
  const vpns = Array.isArray(vpnInterfaces) ? vpnInterfaces : [];

  const radmin = vpns.find((v) => v.provider === 'radmin' && String(v.ip ?? '').trim());
  const tailscale = vpns.find((v) => v.provider === 'tailscale' && String(v.ip ?? '').trim());
  const zerotier = vpns.find((v) => v.provider === 'zerotier' && String(v.ip ?? '').trim());
  const hamachi = vpns.find((v) => v.provider === 'hamachi' && String(v.ip ?? '').trim());

  const radminTarget: BestInviteTarget | undefined = radmin
    ? (() => {
        const ip = String(radmin.ip).trim();
        return {
          bestIp: ip,
          bestAddress: `${ip}:${safePort}`,
          bestMethod: 'radmin',
          bestMethodLabel: 'Radmin VPN',
        };
      })()
    : undefined;

  const tailscaleTarget: BestInviteTarget | undefined = tailscale
    ? (() => {
        const ip = String(tailscale.ip).trim();
        return {
          bestIp: ip,
          bestAddress: `${ip}:${safePort}`,
          bestMethod: 'tailscale',
          bestMethodLabel: 'Tailscale VPN',
        };
      })()
    : undefined;

  const zerotierTarget: BestInviteTarget | undefined = zerotier
    ? (() => {
        const ip = String(zerotier.ip).trim();
        return {
          bestIp: ip,
          bestAddress: `${ip}:${safePort}`,
          bestMethod: 'zerotier',
          bestMethodLabel: 'ZeroTier VPN',
        };
      })()
    : undefined;

  const hamachiTarget: BestInviteTarget | undefined = hamachi
    ? (() => {
        const ip = String(hamachi.ip).trim();
        return {
          bestIp: ip,
          bestAddress: `${ip}:${safePort}`,
          bestMethod: 'hamachi',
          bestMethodLabel: 'Hamachi VPN',
        };
      })()
    : undefined;

  const upnpTarget: BestInviteTarget | undefined =
    upnpMapped && cleanPublic
      ? {
          bestIp: cleanPublic,
          bestAddress: `${cleanPublic}:${safePort}`,
          bestMethod: 'upnp-public',
          bestMethodLabel: 'Internet Direta (UPnP)',
        }
      : undefined;

  const lanTarget: BestInviteTarget = {
    bestIp: cleanLan,
    bestAddress: `${cleanLan}:${safePort}`,
    bestMethod: 'lan',
    bestMethodLabel: 'Rede Local (LAN)',
  };

  if (preferredMethod) {
    switch (preferredMethod) {
      case 'radmin':
        if (radminTarget) return radminTarget;
        break;
      case 'tailscale':
        if (tailscaleTarget) return tailscaleTarget;
        break;
      case 'zerotier':
        if (zerotierTarget) return zerotierTarget;
        break;
      case 'hamachi':
        if (hamachiTarget) return hamachiTarget;
        break;
      case 'upnp-public':
        if (upnpTarget) return upnpTarget;
        break;
      case 'lan':
        return lanTarget;
      default:
        break;
    }
  }

  return (
    radminTarget ??
    tailscaleTarget ??
    zerotierTarget ??
    hamachiTarget ??
    upnpTarget ??
    lanTarget
  );
}

/**
 * Pure testable helper: formats a clean Portuguese Discord/WhatsApp invite message
 * containing the server name, exact `IP:Porta`, connection type, launcher link, and
 * 1-line instructions for joining via the Launcher.
 */
export function buildFriendInviteMessage(
  serverName: string,
  address: string,
  methodLabel: string,
  repo?: string
): string {
  const cleanName = String(serverName ?? '').trim() || 'NoHesi Traffic Server';
  const cleanAddress = String(address ?? '').trim();
  const cleanMethod = String(methodLabel ?? '').trim();
  const cleanRepo = String(repo ?? '')
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const lines = [
    `🏎️ Entra no meu servidor BeamNG NoHesi!`,
    `Sala: ${cleanName}`,
    cleanMethod ? `Endereço: ${cleanAddress} (${cleanMethod})` : `Endereço: ${cleanAddress}`,
    `No Launcher: Entrar em Amigo -> cola esta mensagem!`,
  ];

  if (cleanRepo) {
    lines.push(`Download do Launcher: https://github.com/${cleanRepo}/releases/latest`);
  }

  return lines.join('\n');
}

/**
 * Pure testable helper: extracts the UPnP WANIPConnection / WANPPPConnection control URL
 * from an IGD device description XML document.
 */
export function parseUpnpServiceFromXml(
  xml: string,
  locationUrl: string
): UpnpControlService | null {
  if (!xml || !locationUrl || !isAllowedUpnpLanUrl(locationUrl)) return null;

  const urlBaseMatch = xml.match(/<URLBase[^>]*>([^<]+)<\/URLBase>/i);
  const rawBaseUrl = urlBaseMatch?.[1] ? decodeXmlEntities(urlBaseMatch[1].trim()) : undefined;
  const baseUrl = rawBaseUrl && isAllowedUpnpLanUrl(rawBaseUrl) ? rawBaseUrl : locationUrl;

  const serviceBlocks = xml.match(/<service\b[^>]*>[\s\S]*?<\/service>/gi) || [];
  let fallbackPpp: UpnpControlService | null = null;

  for (const block of serviceBlocks) {
    const typeMatch = block.match(/<serviceType[^>]*>([^<]+)<\/serviceType>/i);
    const controlMatch = block.match(/<controlURL[^>]*>([^<]+)<\/controlURL>/i);
    if (!typeMatch?.[1] || !controlMatch?.[1]) continue;

    const serviceType = typeMatch[1].trim();
    if (!ALLOWED_UPNP_SERVICE_TYPE_RE.test(serviceType)) {
      continue;
    }

    const rawControlUrl = decodeXmlEntities(controlMatch[1].trim());

    let resolvedUrl: string;
    try {
      resolvedUrl = new URL(rawControlUrl, baseUrl).toString();
    } catch {
      continue;
    }

    if (!isAllowedUpnpLanUrl(resolvedUrl)) {
      continue;
    }

    if (ALLOWED_UPNP_WAN_IP_RE.test(serviceType)) {
      return { controlUrl: resolvedUrl, serviceType };
    }
    if (!fallbackPpp && ALLOWED_UPNP_WAN_PPP_RE.test(serviceType)) {
      fallbackPpp = { controlUrl: resolvedUrl, serviceType };
    }
  }

  return fallbackPpp;
}

interface HttpGetOptions {
  timeoutMs?: number;
  lanOnly?: boolean;
  httpsOnly?: boolean;
  maxBytes?: number;
}

function httpGetText(urlStr: string, options: HttpGetOptions = {}, depth = 0): Promise<string> {
  const timeoutMs = options.timeoutMs ?? HTTP_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? MAX_HTTP_RESPONSE_BYTES;

  return new Promise((resolve, reject) => {
    if (depth > 3) {
      reject(new Error('Demasiados redirecionamentos.'));
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch (err) {
      reject(err);
      return;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      reject(new Error('Protocolo HTTP/HTTPS inválido.'));
      return;
    }
    if (options.httpsOnly && parsed.protocol !== 'https:') {
      reject(new Error('Apenas HTTPS é permitido para este pedido.'));
      return;
    }
    if (options.lanOnly && !isAllowedUpnpLanUrl(parsed.toString())) {
      reject(new Error('Endereço UPnP fora da rede privada LAN (RFC1918).'));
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

    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(
      parsed,
      {
        timeout: timeoutMs,
        headers: {
          'User-Agent': 'BeamNG-NoHesi-Launcher',
          Connection: 'close',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, urlStr).toString();
          } catch (err) {
            finishReject(err instanceof Error ? err : new Error(String(err)));
            return;
          }
          httpGetText(nextUrl, options, depth + 1).then(finishResolve, finishReject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          finishReject(new Error(`HTTP ${status}`));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          totalBytes += chunk.length;
          if (totalBytes > maxBytes) {
            res.destroy();
            req.destroy();
            finishReject(new Error('Resposta HTTP excedeu o limite máximo permitido (256 KB).'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('aborted', () => {
          finishReject(new Error('Resposta HTTP interrompida.'));
        });
        res.on('end', () => finishResolve(Buffer.concat(chunks).toString('utf-8')));
        res.on('error', (err) => finishReject(err));
      }
    );

    req.on('timeout', () => req.destroy(new Error('Timeout HTTP')));
    req.on('error', (err) => finishReject(err));
  });
}

function sendSoapRequest(
  controlUrl: string,
  serviceType: string,
  action: string,
  innerXml: string,
  timeoutMs = HTTP_TIMEOUT_MS
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    if (!isAllowedUpnpLanUrl(controlUrl)) {
      reject(new Error('URL de controlo UPnP fora da rede privada LAN (RFC1918).'));
      return;
    }
    if (!ALLOWED_UPNP_SERVICE_TYPE_RE.test(serviceType)) {
      reject(new Error('Tipo de serviço UPnP não autorizado.'));
      return;
    }
    if (!ALLOWED_SOAP_ACTION_RE.test(action)) {
      reject(new Error('Ação SOAP UPnP inválida.'));
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(controlUrl);
    } catch (err) {
      reject(err);
      return;
    }

    const envelope = [
      '<?xml version="1.0"?>',
      '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">',
      '<s:Body>',
      `<u:${action} xmlns:u="${serviceType}">`,
      innerXml,
      `</u:${action}>`,
      '</s:Body>',
      '</s:Envelope>',
    ].join('');

    const payloadBuffer = Buffer.from(envelope, 'utf-8');
    const client = parsed.protocol === 'https:' ? https : http;

    let settled = false;
    const finishResolve = (val: { statusCode: number; body: string }) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const req = client.request(
      parsed,
      {
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'text/xml; charset="utf-8"',
          'Content-Length': String(payloadBuffer.length),
          SOAPAction: `"${serviceType}#${action}"`,
          Connection: 'close',
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          totalBytes += chunk.length;
          if (totalBytes > MAX_HTTP_RESPONSE_BYTES) {
            res.destroy();
            req.destroy();
            finishReject(
              new Error('Resposta SOAP UPnP excedeu o limite máximo permitido (256 KB).')
            );
            return;
          }
          chunks.push(chunk);
        });
        res.on('aborted', () => {
          finishReject(new Error('Resposta SOAP UPnP interrompida.'));
        });
        res.on('end', () => {
          finishResolve({
            statusCode: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf-8'),
          });
        });
        res.on('error', (err) => finishReject(err));
      }
    );

    req.on('timeout', () => req.destroy(new Error('Timeout SOAP UPnP')));
    req.on('error', (err) => finishReject(err));
    req.write(payloadBuffer);
    req.end();
  });
}

function discoverUpnpLocations(
  timeoutMs = SSDP_TIMEOUT_MS,
  localLanIp?: string
): Promise<string[]> {
  return new Promise((resolve) => {
    const locations = new Set<string>();
    let finished = false;
    let hardTimer: NodeJS.Timeout | null = null;
    let earlyTimer: NodeJS.Timeout | null = null;
    let retryTimer: NodeJS.Timeout | null = null;

    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

    const done = () => {
      if (finished) return;
      finished = true;
      if (hardTimer) clearTimeout(hardTimer);
      if (earlyTimer) clearTimeout(earlyTimer);
      if (retryTimer) clearTimeout(retryTimer);
      try {
        socket.close();
      } catch {
        // ignore close errors
      }
      resolve(Array.from(locations));
    };

    const sendSearchBurst = () => {
      for (const st of SSDP_SEARCH_TARGETS) {
        const msg = Buffer.from(
          [
            'M-SEARCH * HTTP/1.1',
            `HOST: ${SSDP_ADDRESS}:${SSDP_PORT}`,
            'MAN: "ssdp:discover"',
            'MX: 2',
            `ST: ${st}`,
            '',
            '',
          ].join('\r\n'),
          'utf-8'
        );
        try {
          socket.send(msg, 0, msg.length, SSDP_PORT, SSDP_ADDRESS);
        } catch {
          // ignore send errors on restricted sockets
        }
      }
    };

    socket.on('error', () => {
      done();
    });

    socket.on('message', (buf) => {
      const text = buf.toString('utf-8');
      const locMatch = text.match(/^location:\s*(.+)$/im);
      if (locMatch?.[1]) {
        const url = locMatch[1].trim();
        if (isAllowedUpnpLanUrl(url)) {
          locations.add(url);
          const isIgdResponse =
            /^(?:st|usn):.*(?:InternetGatewayDevice|WANIPConnection|WANPPPConnection)/im.test(
              text
            );
          if (isIgdResponse && !earlyTimer) {
            earlyTimer = setTimeout(done, 750);
          }
        }
      }
    });

    hardTimer = setTimeout(done, timeoutMs);

    try {
      socket.bind(0, () => {
        if (localLanIp && isRfc1918PrivateIpv4(localLanIp)) {
          try {
            socket.setMulticastInterface(localLanIp);
          } catch {
            // Fall back to default OS multicast routing if interface bind fails
          }
        }
        sendSearchBurst();
        retryTimer = setTimeout(() => {
          if (!finished && locations.size === 0) {
            sendSearchBurst();
          }
        }, 500);
      });
    } catch {
      done();
    }
  });
}

async function discoverUpnpService(localLanIp?: string): Promise<UpnpControlService | null> {
  const locations = await discoverUpnpLocations(SSDP_TIMEOUT_MS, localLanIp);
  for (const location of locations) {
    if (!isAllowedUpnpLanUrl(location)) continue;
    try {
      const xml = await httpGetText(location, {
        timeoutMs: HTTP_TIMEOUT_MS,
        lanOnly: true,
        maxBytes: MAX_HTTP_RESPONSE_BYTES,
      });
      const service = parseUpnpServiceFromXml(xml, location);
      if (service) {
        return service;
      }
    } catch {
      // Try next discovered gateway
    }
  }
  return null;
}

async function addSinglePortMapping(
  service: UpnpControlService,
  port: number,
  internalIp: string,
  protocol: 'TCP' | 'UDP'
): Promise<{ ok: boolean; errorDetail?: string }> {
  const leaseCandidates = [0, 3600];
  let lastError = '';

  for (const leaseDuration of leaseCandidates) {
    const innerXml = [
      '<NewRemoteHost></NewRemoteHost>',
      `<NewExternalPort>${port}</NewExternalPort>`,
      `<NewProtocol>${protocol}</NewProtocol>`,
      `<NewInternalPort>${port}</NewInternalPort>`,
      `<NewInternalClient>${internalIp}</NewInternalClient>`,
      '<NewEnabled>1</NewEnabled>',
      `<NewPortMappingDescription>${UPNP_DESCRIPTION}</NewPortMappingDescription>`,
      `<NewLeaseDuration>${leaseDuration}</NewLeaseDuration>`,
    ].join('');

    try {
      const res = await sendSoapRequest(
        service.controlUrl,
        service.serviceType,
        'AddPortMapping',
        innerXml,
        HTTP_TIMEOUT_MS
      );
      if (res.statusCode >= 200 && res.statusCode < 300) {
        return { ok: true };
      }
      const errMatch = res.body.match(/<errorDescription[^>]*>([^<]+)<\/errorDescription>/i);
      lastError = errMatch?.[1]?.trim() || `HTTP ${res.statusCode}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return { ok: false, errorDetail: lastError };
}

async function deleteSinglePortMapping(
  service: UpnpControlService,
  port: number,
  protocol: 'TCP' | 'UDP'
): Promise<void> {
  const innerXml = [
    '<NewRemoteHost></NewRemoteHost>',
    `<NewExternalPort>${port}</NewExternalPort>`,
    `<NewProtocol>${protocol}</NewProtocol>`,
  ].join('');

  try {
    await sendSoapRequest(
      service.controlUrl,
      service.serviceType,
      'DeletePortMapping',
      innerXml,
      2000
    );
  } catch {
    // Best-effort cleanup
  }
}

async function fetchExternalIpFromUpnp(service: UpnpControlService): Promise<string> {
  try {
    const res = await sendSoapRequest(
      service.controlUrl,
      service.serviceType,
      'GetExternalIPAddress',
      '',
      HTTP_TIMEOUT_MS
    );
    if (res.statusCode >= 200 && res.statusCode < 300) {
      const match = res.body.match(/<NewExternalIPAddress[^>]*>([^<]+)<\/NewExternalIPAddress>/i);
      const ip = match?.[1]?.trim() || '';
      if (isIpv4Address(ip) && ip !== '0.0.0.0') {
        return ip;
      }
    }
  } catch {
    // Fallback below
  }
  return '';
}

async function fetchPublicIpFallback(): Promise<string> {
  try {
    const raw = (
      await httpGetText('https://api.ipify.org?format=text', {
        timeoutMs: HTTP_TIMEOUT_MS,
        httpsOnly: true,
        maxBytes: 4096,
      })
    ).trim();
    if (isIpv4Address(raw) && raw !== '0.0.0.0') {
      return raw;
    }
  } catch {
    // Offline or blocked
  }
  return '';
}

/**
 * Pure-Node zero-dependency UPnP IGD port mapper.
 * Maps both TCP and UDP on `port` to `internalIp`, and fetches the external public IP.
 * Never throws unhandled errors.
 */
export async function mapPortUpnp(port: number, internalIp?: string): Promise<UpnpMapResult> {
  const safePort = normalizePort(port);
  const targetInternalIp = (internalIp || getLocalLanIp()).trim();

  if (!isIpv4Address(targetInternalIp) || targetInternalIp === '127.0.0.1') {
    return {
      ok: false,
      publicIp: '',
      message: 'Nenhum IP de rede local (LAN) válido foi encontrado para configurar UPnP.',
    };
  }

  try {
    const service = await discoverUpnpService(targetInternalIp);
    if (!service) {
      return {
        ok: false,
        publicIp: '',
        message:
          'Router não respondeu ao UPnP (pode estar desativado). Usa Radmin VPN ou Tailscale para jogar à distância!',
      };
    }

    const tcpRes = await addSinglePortMapping(service, safePort, targetInternalIp, 'TCP');
    const udpRes = await addSinglePortMapping(service, safePort, targetInternalIp, 'UDP');

    if (!tcpRes.ok && !udpRes.ok) {
      const detail = tcpRes.errorDetail || udpRes.errorDetail || 'recusado pelo router';
      return {
        ok: false,
        publicIp: '',
        message: `Router recusou abrir a porta ${safePort} via UPnP (${detail}). Usa Radmin VPN ou Tailscale!`,
      };
    }

    activeUpnpMappings.set(safePort, {
      port: safePort,
      controlUrl: service.controlUrl,
      serviceType: service.serviceType,
    });

    let publicIp = await fetchExternalIpFromUpnp(service);
    if (!publicIp || isPrivateOrReservedIpv4(publicIp)) {
      const fallbackIp = await fetchPublicIpFallback();
      if (fallbackIp) {
        publicIp = fallbackIp;
      }
    }

    const mappedProto =
      tcpRes.ok && udpRes.ok ? 'TCP/UDP' : tcpRes.ok ? 'TCP' : 'UDP';

    if (!publicIp) {
      return {
        ok: true,
        publicIp: '',
        message: `Porta ${safePort} (${mappedProto}) aberta no router via UPnP, mas não foi possível detetar o IP público.`,
      };
    }

    return {
      ok: true,
      publicIp,
      message: `Porta ${safePort} (${mappedProto}) aberta automaticamente no router via UPnP.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      publicIp: '',
      message: `Falha ao configurar UPnP: ${msg}`,
    };
  }
}

/**
 * Cleanly removes a previously mapped UPnP TCP/UDP port mapping (best-effort).
 * Never throws unhandled errors.
 */
export async function unmapPortUpnp(port?: number): Promise<ActionResult> {
  try {
    const entries: ActiveUpnpMapping[] = [];
    if (typeof port === 'number') {
      const safePort = normalizePort(port);
      const existing = activeUpnpMappings.get(safePort);
      if (existing) {
        entries.push(existing);
        activeUpnpMappings.delete(safePort);
      }
    } else {
      for (const mapping of activeUpnpMappings.values()) {
        entries.push(mapping);
      }
      activeUpnpMappings.clear();
    }

    if (entries.length === 0) {
      return { ok: true };
    }

    await Promise.all(
      entries.flatMap((entry) => {
        const service: UpnpControlService = {
          controlUrl: entry.controlUrl,
          serviceType: entry.serviceType,
        };
        return [
          deleteSinglePortMapping(service, entry.port, 'TCP'),
          deleteSinglePortMapping(service, entry.port, 'UDP'),
        ];
      })
    );

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function validateFirewallExePath(exePath: string | undefined): string | null {
  if (typeof exePath !== 'string') return null;
  const trimmed = exePath.trim();
  if (!trimmed) return null;
  if (/[\x00-\x1f"\r\n]/.test(trimmed)) return null;
  if (/^(\\\\|\/\/)/.test(trimmed)) return null;

  const resolved = path.resolve(trimmed);
  // Restrict firewall application whitelisting strictly to verified BeamMP-Server.exe
  if (path.basename(resolved).toLowerCase() !== 'beammp-server.exe') {
    return null;
  }

  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) return null;
    return resolved;
  } catch {
    return null;
  }
}

/**
 * 1-click Windows Firewall helper: spawns an elevated PowerShell prompt (UAC)
 * using absolute System32 tool paths and `cwd: SystemRoot` to add/update inbound
 * TCP & UDP allow rules for `port` (and optionally verified `BeamMP-Server.exe`).
 */
export function openWindowsFirewallPort(
  port: number,
  exePath?: string
): Promise<ActionResult> {
  if (process.platform !== 'win32') {
    return Promise.resolve({
      ok: false,
      error: 'A configuração automática da Firewall só está disponível no Windows.',
    });
  }

  const safePort = normalizePort(port);
  const validatedExe = validateFirewallExePath(exePath);
  const sysRoot = getSystemRoot();
  const psExe = resolveSystem32Tool('powershell.exe');
  const netshExe = resolveSystem32Tool('netsh.exe');

  const netshB64 = Buffer.from(netshExe, 'utf8').toString('base64');
  const psB64 = Buffer.from(psExe, 'utf8').toString('base64');
  const sysRootB64 = Buffer.from(sysRoot, 'utf8').toString('base64');

  const innerLines = [
    `$ErrorActionPreference = 'Continue'`,
    `$netshExe = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${netshB64}'))`,
    `& $netshExe advfirewall firewall delete rule 'name=BeamNG NoHesi Server TCP' | Out-Null`,
    `& $netshExe advfirewall firewall delete rule 'name=BeamNG NoHesi Server UDP' | Out-Null`,
    `& $netshExe advfirewall firewall add rule 'name=BeamNG NoHesi Server TCP' dir=in action=allow protocol=TCP localport=${safePort} profile=any | Out-Null`,
    `$rcTcp = $LASTEXITCODE`,
    `& $netshExe advfirewall firewall add rule 'name=BeamNG NoHesi Server UDP' dir=in action=allow protocol=UDP localport=${safePort} profile=any | Out-Null`,
    `$rcUdp = $LASTEXITCODE`,
    `$rcApp = 0`,
  ];

  if (validatedExe) {
    const exeB64 = Buffer.from(validatedExe, 'utf8').toString('base64');
    innerLines.push(
      `$exePath = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${exeB64}'))`,
      `& $netshExe advfirewall firewall delete rule 'name=BeamNG NoHesi Server App' | Out-Null`,
      `& $netshExe advfirewall firewall add rule 'name=BeamNG NoHesi Server App' dir=in action=allow "program=$exePath" profile=private,domain,public | Out-Null`,
      `$rcApp = $LASTEXITCODE`
    );
  }

  innerLines.push(
    `if ($rcTcp -ne 0 -or $rcUdp -ne 0 -or $rcApp -ne 0) { exit 1 } else { exit 0 }`
  );

  const innerScript = innerLines.join('; ');
  const encodedInner = Buffer.from(innerScript, 'utf16le').toString('base64');

  const outerCommand = [
    `$ErrorActionPreference = 'Stop'`,
    `$psExe = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${psB64}'))`,
    `$sysRoot = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${sysRootB64}'))`,
    `try {`,
    `  $p = Start-Process -FilePath $psExe -WorkingDirectory $sysRoot -Verb RunAs -WindowStyle Hidden -PassThru -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${encodedInner}')`,
    `  $p.WaitForExit()`,
    `  exit $p.ExitCode`,
    `} catch {`,
    `  Write-Error $_.Exception.Message`,
    `  exit 2`,
    `}`,
  ].join('; ');

  return new Promise<ActionResult>((resolve) => {
    execFile(
      psExe,
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', outerCommand],
      { cwd: sysRoot, windowsHide: true, timeout: 60_000 },
      (err, _stdout, stderr) => {
        if (!err) {
          resolve({ ok: true });
          return;
        }
        const detail = `${stderr || ''} ${err.message || ''}`;
        if (/canceled by the user|cancelad|1223/i.test(detail)) {
          resolve({
            ok: false,
            error: 'Permissão de administrador (UAC) cancelada pelo utilizador.',
          });
          return;
        }
        resolve({
          ok: false,
          error: `Não foi possível adicionar as regras da Firewall do Windows (${err.message}).`,
        });
      }
    );
  });
}

function probeTcpPort(host: string, port: number, timeoutMs = 1200): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // Ignore socket destroy errors
      }
      resolve(ok);
    };

    const socket = net.createConnection({ host, port });
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

function checkSingleNetshFirewallRule(ruleName: string, safePort: number): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const netshExe = resolveSystem32Tool('netsh.exe');
      execFile(
        netshExe,
        ['advfirewall', 'firewall', 'show', 'rule', `name=${ruleName}`],
        { cwd: getSystemRoot(), timeout: 3000, windowsHide: true },
        (err, stdout) => {
          if (err) {
            resolve(false);
            return;
          }
          const out = String(stdout ?? '');
          if (!out.trim() || /no rules match|nenhuma regra/i.test(out)) {
            resolve(false);
            return;
          }

          // Split into individual rule blocks (handles multiple rules sharing a name)
          const ruleBlocks = out
            .split(/(?=^(?:Rule Name|Nome da Regra|Nombre de regla|Nom de la r[èe]gle|Regelname)\s*:)/im)
            .map((b) => b.trim())
            .filter(Boolean);
          const blocksToCheck = ruleBlocks.length > 0 ? ruleBlocks : [out];

          const disabledRe =
            /^(?:Enabled|Ativada|Habilitado|Activ[ée]|Aktiviert)\s*:\s*(?:No|N[aã]o|False|Non|Nein)\b/im;
          const directionRe =
            /^(?:Direction|Dire[çc][ãa]o|Direcci[óo]n|Richtung)\s*:\s*(.+)$/im;
          const allowDirectionValRe = /^(?:In|Entrada|Entrante|Eingehend)\b/i;
          const actionRe = /^(?:Action|A[çc][ãa]o|Acci[óo]n|Aktion)\s*:\s*(.+)$/im;
          const allowActionValRe = /^(?:Allow|Permitir|Autoriser|Zulassen)\b/i;
          const portRe = new RegExp(`(?:^|[:,\\s])${safePort}(?:$|[,\\s\\r\\n])`);

          const matchedAllowRule = blocksToCheck.some((block) => {
            if (!block.toLowerCase().includes(ruleName.toLowerCase())) {
              return false;
            }
            if (disabledRe.test(block)) {
              return false;
            }
            const dirMatch = block.match(directionRe);
            if (!dirMatch || !allowDirectionValRe.test(dirMatch[1].trim())) {
              return false;
            }
            const actionMatch = block.match(actionRe);
            if (!actionMatch || !allowActionValRe.test(actionMatch[1].trim())) {
              return false;
            }
            return portRe.test(block);
          });

          resolve(matchedAllowRule);
        }
      );
    } catch {
      resolve(false);
    }
  });
}

async function checkWindowsFirewallRulePresent(port: number): Promise<boolean> {
  if (process.platform !== 'win32') {
    return false;
  }
  const safePort = normalizePort(port);
  const [tcpOk, udpOk] = await Promise.all([
    checkSingleNetshFirewallRule('BeamNG NoHesi Server TCP', safePort),
    checkSingleNetshFirewallRule('BeamNG NoHesi Server UDP', safePort),
  ]);
  return tcpOk && udpOk;
}

export interface DiagnoseNetworkOptions {
  publicIp?: string;
  upnpMapped?: boolean;
  firewallRuleAdded?: boolean;
}

/**
 * 1-click local network diagnostic: resolves the active invite target, probes the local
 * TCP port (1200ms timeout) with 127.0.0.1 fallback, verifies Windows Firewall rule
 * presence, and checks active VPN interfaces.
 */
export async function diagnoseNetwork(
  port: number,
  preferredMethod?: InviteMethod,
  options: DiagnoseNetworkOptions = {}
): Promise<NetworkDiagnosticResult> {
  const safePort = normalizePort(port);
  const lanIp = getLocalLanIp();
  const vpnInterfaces = detectVpnInterfaces();
  const publicIp = String(options.publicIp ?? '').trim();
  const upnpMapped = Boolean(options.upnpMapped && publicIp);

  const target = pickBestInviteTarget(
    lanIp,
    publicIp,
    upnpMapped,
    vpnInterfaces,
    safePort,
    preferredMethod
  );

  const vpnActive = vpnInterfaces.length > 0;

  const probeServerListening = async (): Promise<boolean> => {
    const primaryHost = target.bestIp || '127.0.0.1';
    const primaryOk = await probeTcpPort(primaryHost, safePort, 1200);
    if (primaryOk) return true;
    if (primaryHost !== '127.0.0.1') {
      return probeTcpPort('127.0.0.1', safePort, 1200);
    }
    return false;
  };

  const [serverListening, firewallAllowed] = await Promise.all([
    probeServerListening(),
    options.firewallRuleAdded ? Promise.resolve(true) : checkWindowsFirewallRulePresent(safePort),
  ]);

  const ok = serverListening && firewallAllowed;
  const vpnSummaryLabel = vpnInterfaces[0]?.label || 'VPN';

  let summary: string;
  if (ok) {
    if (vpnActive) {
      summary = `Tudo pronto · Porta ${safePort} aberta · ${vpnSummaryLabel} ativo`;
    } else if (target.bestMethod === 'upnp-public') {
      summary = `Tudo pronto · Porta ${safePort} aberta · UPnP ativo`;
    } else {
      summary = `Tudo pronto · Porta ${safePort} aberta · ${target.bestMethodLabel}`;
    }
  } else if (!serverListening && !firewallAllowed) {
    summary = `Servidor parado na porta ${safePort} e Firewall do Windows por abrir`;
  } else if (!serverListening) {
    summary = `Servidor parado — inicia o servidor para escutar na porta ${safePort}`;
  } else {
    summary = `Servidor ativo na porta ${safePort}, mas a Firewall do Windows precisa de ser aberta`;
  }

  const details: string[] = [
    `Endereço ativo: ${target.bestAddress} (${target.bestMethodLabel})`,
    serverListening
      ? `Servidor BeamMP: a escutar na porta ${safePort} (TCP OK)`
      : `Servidor BeamMP: sem resposta na porta ${safePort} (inicia o servidor primeiro)`,
    firewallAllowed
      ? `Firewall do Windows: regras TCP e UDP ativas na porta ${safePort}`
      : `Firewall do Windows: regras TCP/UDP para a porta ${safePort} não encontradas — clica em Abrir Firewall`,
    vpnActive
      ? `VPN ativa: ${vpnInterfaces.map((v) => `${v.label} (${v.ip})`).join(', ')}`
      : 'VPN: nenhuma interface detetada (Radmin VPN / Tailscale / ZeroTier)',
  ];

  return {
    ok,
    port: safePort,
    checkedAddress: target.bestAddress,
    methodLabel: target.bestMethodLabel,
    serverListening,
    firewallAllowed,
    vpnActive,
    summary,
    details,
  };
}

/**
 * Stateful network coordinator used by Electron main process to expose live VPN,
 * UPnP, firewall, and friend-invite status to the renderer.
 */
export class NetworkHelper extends EventEmitter {
  private port: number;
  private publicIp = '';
  private upnpStatus: NetworkStatus['upnpStatus'] = 'idle';
  private upnpMessage = '';
  private firewallRuleAdded = false;
  private firewallRulePort: number | null = null;
  private mappedPort: number | null = null;
  private activeUpnpPromise: Promise<NetworkStatus> | null = null;
  private upnpRunGen = 0;

  constructor(initialPort = 30814) {
    super();
    this.port = normalizePort(initialPort);
  }

  public getStatus(portOverride?: number): NetworkStatus {
    const effectivePort =
      typeof portOverride === 'number' ? normalizePort(portOverride) : this.port;
    const lanIp = getLocalLanIp();
    const vpnInterfaces = detectVpnInterfaces();
    const upnpMapped = this.upnpStatus === 'mapped' && Boolean(this.publicIp);

    const best = pickBestInviteTarget(
      lanIp,
      this.publicIp,
      upnpMapped,
      vpnInterfaces,
      effectivePort
    );

    return {
      port: effectivePort,
      lanIp,
      publicIp: this.publicIp,
      upnpStatus: this.upnpStatus,
      upnpMessage: this.upnpMessage,
      vpnInterfaces,
      bestIp: best.bestIp,
      bestAddress: best.bestAddress,
      bestMethod: best.bestMethod,
      bestMethodLabel: best.bestMethodLabel,
      firewallRuleAdded: this.firewallRuleAdded,
    };
  }

  private emitStatus(): NetworkStatus {
    const status = this.getStatus();
    this.emit('statusChanged', status);
    return status;
  }

  public setPort(port: number): NetworkStatus {
    const nextPort = normalizePort(port);
    if (nextPort !== this.port) {
      this.upnpRunGen += 1;
      this.activeUpnpPromise = null;
      this.firewallRuleAdded = false;
      this.firewallRulePort = null;
      if (this.mappedPort !== null && this.mappedPort !== nextPort) {
        const oldPort = this.mappedPort;
        this.mappedPort = null;
        this.upnpStatus = 'idle';
        this.upnpMessage = '';
        void unmapPortUpnp(oldPort);
      } else if (this.upnpStatus === 'mapping') {
        this.upnpStatus = 'idle';
        this.upnpMessage = '';
      }
      this.port = nextPort;
      void this.probeFirewallStatus(nextPort);
    }
    return this.emitStatus();
  }

  /**
   * Asynchronously probes Windows Firewall rules for the active server port
   * and emits a status update if rule presence changed.
   */
  public async probeFirewallStatus(portOverride?: number): Promise<boolean> {
    const targetPort =
      typeof portOverride === 'number' ? normalizePort(portOverride) : this.port;
    try {
      const allowed = await checkWindowsFirewallRulePresent(targetPort);
      if (targetPort !== this.port) {
        return allowed;
      }
      if (allowed !== this.firewallRuleAdded || (allowed && this.firewallRulePort !== targetPort)) {
        this.firewallRuleAdded = allowed;
        this.firewallRulePort = allowed ? targetPort : null;
        this.emitStatus();
      }
      return allowed;
    } catch {
      return false;
    }
  }

  public hasActiveUpnpMapping(): boolean {
    return (
      this.mappedPort !== null ||
      this.upnpStatus === 'mapping' ||
      activeUpnpMappings.size > 0
    );
  }

  public async setupUpnp(portOverride?: number): Promise<NetworkStatus> {
    const requestedPort =
      typeof portOverride === 'number' ? normalizePort(portOverride) : this.port;

    if (this.activeUpnpPromise && requestedPort === this.port) {
      return this.activeUpnpPromise;
    }

    if (requestedPort !== this.port) {
      if (this.mappedPort !== null && this.mappedPort !== requestedPort) {
        const oldPort = this.mappedPort;
        this.mappedPort = null;
        void unmapPortUpnp(oldPort);
      }
      this.port = requestedPort;
    }

    const runGen = ++this.upnpRunGen;
    const targetPort = this.port;
    const lanIp = getLocalLanIp();

    this.upnpStatus = 'mapping';
    this.upnpMessage = `A tentar abrir porta ${targetPort} automaticamente no router (UPnP)...`;
    this.emitStatus();

    const run = (async (): Promise<NetworkStatus> => {
      try {
        const res = await mapPortUpnp(targetPort, lanIp);

        // If teardownUpnp() or a newer setupUpnp()/setPort() invalidated this run,
        // immediately unmap any late-completing port mapping instead of leaving it orphaned.
        if (runGen !== this.upnpRunGen) {
          if (res.ok) {
            await unmapPortUpnp(targetPort);
          }
          return this.getStatus();
        }

        if (res.ok && res.publicIp) {
          this.upnpStatus = 'mapped';
          this.publicIp = res.publicIp;
          this.upnpMessage = res.message;
          this.mappedPort = targetPort;
        } else {
          this.upnpStatus = 'failed';
          if (res.publicIp) {
            this.publicIp = res.publicIp;
          }
          this.upnpMessage = res.message;
          this.mappedPort = res.ok ? targetPort : null;
        }
        return this.emitStatus();
      } finally {
        if (runGen === this.upnpRunGen) {
          this.activeUpnpPromise = null;
        }
      }
    })();

    this.activeUpnpPromise = run;
    return run;
  }

  public async teardownUpnp(): Promise<void> {
    this.upnpRunGen += 1;
    this.activeUpnpPromise = null;

    const portToUnmap = this.mappedPort;
    this.mappedPort = null;
    if (this.upnpStatus === 'mapped' || this.upnpStatus === 'mapping') {
      this.upnpStatus = 'idle';
      this.upnpMessage = '';
      this.emitStatus();
    }
    if (portToUnmap !== null) {
      await unmapPortUpnp(portToUnmap);
    } else if (activeUpnpMappings.size > 0) {
      await unmapPortUpnp();
    }
  }

  public async openFirewall(portOverride?: number, exePath?: string): Promise<ActionResult> {
    const targetPort =
      typeof portOverride === 'number' ? normalizePort(portOverride) : this.port;
    const res = await openWindowsFirewallPort(targetPort, exePath);
    if (res.ok) {
      this.firewallRuleAdded = true;
      this.firewallRulePort = targetPort;
      this.emitStatus();
    }
    return res;
  }

  public buildInvite(
    serverName: string,
    repo?: string,
    portOverride?: number,
    preferredMethod?: InviteMethod
  ): { ok: boolean; text: string; address: string } {
    const status = this.getStatus(portOverride);
    const upnpMapped = status.upnpStatus === 'mapped' && Boolean(status.publicIp);
    const target = pickBestInviteTarget(
      status.lanIp,
      status.publicIp,
      upnpMapped,
      status.vpnInterfaces,
      status.port,
      preferredMethod
    );
    const text = buildFriendInviteMessage(
      serverName,
      target.bestAddress,
      target.bestMethodLabel,
      repo
    );
    return {
      ok: true,
      text,
      address: target.bestAddress,
    };
  }

  public async diagnose(
    portOverride?: number,
    preferredMethod?: InviteMethod
  ): Promise<NetworkDiagnosticResult> {
    const effectivePort =
      typeof portOverride === 'number' ? normalizePort(portOverride) : this.port;
    const firewallKnownForPort =
      this.firewallRuleAdded && this.firewallRulePort === effectivePort;
    const result = await diagnoseNetwork(effectivePort, preferredMethod, {
      publicIp: this.publicIp,
      upnpMapped: this.upnpStatus === 'mapped' && Boolean(this.publicIp),
      firewallRuleAdded: firewallKnownForPort,
    });
    if (result.firewallAllowed && (!this.firewallRuleAdded || this.firewallRulePort !== effectivePort)) {
      this.firewallRuleAdded = true;
      this.firewallRulePort = effectivePort;
      this.emitStatus();
    } else if (!result.firewallAllowed && this.firewallRuleAdded) {
      this.firewallRuleAdded = false;
      this.firewallRulePort = null;
      this.emitStatus();
    }
    return result;
  }
}
