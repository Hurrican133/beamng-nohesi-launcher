import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardPaste,
  Compass,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Flame,
  FolderArchive,
  Gauge,
  Globe,
  KeyRound,
  Loader2,
  Package,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Router,
  Share2,
  Shield,
  ShieldCheck,
  Sliders,
  Square,
  Star,
  Terminal,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import { resolveMapDisplayName, useAppStore } from '../store/useAppStore';
import type { GameplayPresetId, InviteMethod } from '../types/ipc';
import { HERO_BANNER, MAP_BANNERS, type MapBannerKey } from '../assets/banners';
import {
  BUILTIN_MAPS,
  detectActivePreset,
  GAMEPLAY_PRESETS,
  getGameplayPreset,
  getPerfProfileShortLabel,
  getStarterVehicleLabel,
  STARTER_VEHICLES,
} from '../constants/presets';

type DockMode = 'host' | 'join' | 'solo';

interface InviteOption {
  method: InviteMethod;
  label: string;
  address: string;
}

const INVITE_VPN_PROVIDERS: ReadonlyArray<{
  provider: 'radmin' | 'tailscale' | 'zerotier';
  label: string;
}> = [
  { provider: 'radmin', label: 'Radmin VPN' },
  { provider: 'tailscale', label: 'Tailscale' },
  { provider: 'zerotier', label: 'ZeroTier' },
];

const IPV4_PORT_RE = /(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3}):(\d+)(?!\d)/g;
const HOST_PORT_RE = /\b((?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,63}|localhost):(\d+)(?!\d)/g;
const IPV4_ONLY_RE = /(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.:])/g;
const HOST_ONLY_RE = /^(?:(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}|localhost)$/;

function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
  }
  return true;
}

function isValidPort(portStr: string): boolean {
  if (!/^\d{1,5}$/.test(portStr)) return false;
  const port = Number(portStr);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isValidHostname(host: string): boolean {
  return host.length <= 253 && HOST_ONLY_RE.test(host);
}

function extractAddressFromText(raw: string): string | null {
  for (const match of raw.matchAll(IPV4_PORT_RE)) {
    const [, ip, port] = match;
    if (isValidIpv4(ip) && isValidPort(port)) {
      return `${ip}:${port}`;
    }
  }

  const strippedUrls = raw.replace(/https?:\/\/\S+/gi, ' ');
  for (const match of strippedUrls.matchAll(HOST_PORT_RE)) {
    const [, host, port] = match;
    if (isValidHostname(host) && isValidPort(port)) {
      return `${host}:${port}`;
    }
  }

  for (const match of strippedUrls.matchAll(IPV4_ONLY_RE)) {
    const [, ip] = match;
    if (isValidIpv4(ip)) {
      return `${ip}:30814`;
    }
  }

  return null;
}

function parseAndValidateTargetAddress(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const extracted = extractAddressFromText(trimmed);
  if (extracted) return extracted;

  // Reject multiline text, whitespace, or control chars
  if (/[\s\r\n\x00-\x1f\x7f]/.test(trimmed)) {
    return null;
  }

  const colonIdx = trimmed.lastIndexOf(':');
  if (colonIdx > 0 && trimmed.indexOf(':') === colonIdx) {
    const host = trimmed.slice(0, colonIdx);
    const port = trimmed.slice(colonIdx + 1);
    if ((isValidIpv4(host) || isValidHostname(host)) && isValidPort(port)) {
      return `${host}:${port}`;
    }
    return null;
  }

  if (isValidIpv4(trimmed) || isValidHostname(trimmed)) {
    return `${trimmed}:30814`;
  }

  return null;
}

function formatCarPackVehicleLabel(v: { key: string; name: string; brand: string }): string {
  const name = v.name || v.key;
  return v.brand && !name.toLowerCase().startsWith(v.brand.toLowerCase())
    ? `${v.brand} ${name}`
    : name;
}

function resolveHeroBanner(mapId: string): string {
  if (mapId in MAP_BANNERS) {
    return MAP_BANNERS[mapId as MapBannerKey] || HERO_BANNER;
  }
  return HERO_BANNER;
}

function renderPresetIcon(id: GameplayPresetId, className: string) {
  switch (id) {
    case 'chill_cruise':
      return <Shield className={className} />;
    case 'nohesi_classic':
      return <Gauge className={className} />;
    case 'insane_traffic':
      return <Zap className={className} />;
    case 'wrong_way_chaos':
      return <Flame className={className} />;
  }
}

export const HomeScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const networkStatus = useAppStore((s) => s.networkStatus);
  const networkDiagnostic = useAppStore((s) => s.networkDiagnostic);
  const diagnosingNetwork = useAppStore((s) => s.diagnosingNetwork);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const installedCarPacks = useAppStore((s) => s.installedCarPacks);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const officialCarPackState = useAppStore((s) => s.officialCarPackState);
  const syncOfficialCarPack = useAppStore((s) => s.syncOfficialCarPack);
  const pauseOfficialCarPack = useAppStore((s) => s.pauseOfficialCarPack);
  const upnpBusy = useAppStore((s) => s.upnpBusy);
  const firewallBusy = useAppStore((s) => s.firewallBusy);
  const isBusy = useAppStore((s) => s.isBusy);

  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openSettingsTab = useAppStore((s) => s.openSettingsTab);
  const startServer = useAppStore((s) => s.startServer);
  const stopServer = useAppStore((s) => s.stopServer);
  const launchBeamMP = useAppStore((s) => s.launchBeamMP);
  const launchSolo = useAppStore((s) => s.launchSolo);
  const syncMod = useAppStore((s) => s.syncMod);
  const downloadBeamMPServer = useAppStore((s) => s.downloadBeamMPServer);
  const applyGameplayPreset = useAppStore((s) => s.applyGameplayPreset);
  const selectMapPreset = useAppStore((s) => s.selectMapPreset);
  const setStarterVehicle = useAppStore((s) => s.setStarterVehicle);
  const addRecentServer = useAppStore((s) => s.addRecentServer);
  const removeRecentServer = useAppStore((s) => s.removeRecentServer);
  const toggleFavoriteServer = useAppStore((s) => s.toggleFavoriteServer);
  const refreshNetworkStatus = useAppStore((s) => s.refreshNetworkStatus);
  const diagnoseNetwork = useAppStore((s) => s.diagnoseNetwork);
  const clearNetworkDiagnostic = useAppStore((s) => s.clearNetworkDiagnostic);
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const copyFriendInvite = useAppStore((s) => s.copyFriendInvite);
  const copyToClipboard = useAppStore((s) => s.copyToClipboard);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const addToast = useAppStore((s) => s.addToast);

  const [dockMode, setDockMode] = useState<DockMode>('host');
  const [selectedInviteMethod, setSelectedInviteMethod] = useState<InviteMethod | null>(null);
  const [friendAddress, setFriendAddress] = useState('');
  const [extractedNotice, setExtractedNotice] = useState<string | null>(null);
  const [showRecentList, setShowRecentList] = useState(false);
  const [ipCopied, setIpCopied] = useState(false);

  const ipCopiedTimerRef = useRef<number | null>(null);
  const isServerRunning = serverState.status === 'running' || serverState.status === 'starting';
  const prevServerRunningRef = useRef(isServerRunning);

  useEffect(() => {
    return () => {
      if (ipCopiedTimerRef.current !== null) {
        window.clearTimeout(ipCopiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isServerRunning && !prevServerRunningRef.current) {
      setDockMode('host');
    }
    prevServerRunningRef.current = isServerRunning;
  }, [isServerRunning]);

  const mapName = resolveMapDisplayName(config.nohesiSettings, installedMaps);
  const heroBannerSrc = resolveHeroBanner(config.nohesiSettings.mapId);
  const activePresetId = detectActivePreset(config.nohesiSettings);
  const activePreset = getGameplayPreset(activePresetId);
  const localPerf = config.localPerformance;

  const shutokoInstalled = useMemo(
    () => installedMaps.find((m) => m.isShutoko) || null,
    [installedMaps]
  );

  const activeCustomMap = useMemo(() => {
    if (config.nohesiSettings.mapId !== 'custom') return null;
    const target = config.nohesiSettings.customMapPath.trim().toLowerCase();
    if (!target) return null;
    return installedMaps.find((m) => m.levelPath.toLowerCase() === target) || null;
  }, [config.nohesiSettings.mapId, config.nohesiSettings.customMapPath, installedMaps]);

  const isShutokoActive =
    mapInstallState.status === 'scanning-downloads' ||
    mapInstallState.status === 'resolving-url' ||
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing' ||
    mapInstallState.status === 'browsing-hub' ||
    mapInstallState.status === 'watching-downloads';

  const isCarPackActive =
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing' ||
    carPackInstallState.status === 'browsing-hub';

  const totalCarPackVehicles = useMemo(
    () =>
      installedCarPacks.reduce(
        (sum, pack) => sum + Math.max(pack.vehicleCount || 0, pack.vehicles?.length || 0),
        0
      ),
    [installedCarPacks]
  );

  const uniqueCarPackVehicles = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ key: string; name: string; brand: string }> = [];
    for (const pack of installedCarPacks) {
      for (const veh of pack.vehicles || []) {
        const key = (veh.key || '').trim();
        if (!key) continue;
        const normKey = key.toLowerCase();
        if (seen.has(normKey)) continue;
        seen.add(normKey);
        list.push({
          key,
          name: (veh.name || key).trim(),
          brand: (veh.brand || '').trim(),
        });
      }
    }
    return list;
  }, [installedCarPacks]);

  const activePort = serverState.port || config.serverConfig.port;
  const invitePort = config.serverConfig.port || networkStatus.port || activePort || 30814;

  const inviteOptions = useMemo<InviteOption[]>(() => {
    const options: InviteOption[] = [];
    const vpns = Array.isArray(networkStatus.vpnInterfaces) ? networkStatus.vpnInterfaces : [];

    for (const { provider, label } of INVITE_VPN_PROVIDERS) {
      const matched = vpns.find((v) => v.provider === provider && Boolean(v.ip?.trim()));
      if (matched) {
        options.push({
          method: provider,
          label,
          address: `${matched.ip.trim()}:${invitePort}`,
        });
      }
    }

    const cleanPublicIp = (networkStatus.publicIp || '').trim();
    if (networkStatus.upnpStatus === 'mapped' && cleanPublicIp) {
      options.push({
        method: 'upnp-public',
        label: 'UPnP Público',
        address: `${cleanPublicIp}:${invitePort}`,
      });
    }

    return options;
  }, [networkStatus.vpnInterfaces, networkStatus.upnpStatus, networkStatus.publicIp, invitePort]);

  useEffect(() => {
    if (
      selectedInviteMethod &&
      !inviteOptions.some((opt) => opt.method === selectedInviteMethod)
    ) {
      setSelectedInviteMethod(null);
    }
  }, [inviteOptions, selectedInviteMethod]);

  const activeInviteOption = useMemo<InviteOption | null>(() => {
    if (selectedInviteMethod) {
      const chosen = inviteOptions.find((opt) => opt.method === selectedInviteMethod);
      if (chosen) return chosen;
    }
    return (
      inviteOptions.find((opt) => opt.method === networkStatus.bestMethod) ||
      inviteOptions[0] ||
      null
    );
  }, [inviteOptions, selectedInviteMethod, networkStatus.bestMethod]);

  const activeInviteMethod: InviteMethod = activeInviteOption?.method ?? networkStatus.bestMethod;
  const activeInviteLabel =
    activeInviteOption?.label || networkStatus.bestMethodLabel || 'IP Local';
  const activeInviteAddress =
    activeInviteOption?.address ||
    networkStatus.bestAddress ||
    `${serverState.lanAddress || '127.0.0.1'}:${invitePort}`;

  const sortedRecent = useMemo(() => {
    return [...config.recentServers].sort((a, b) => {
      if (Boolean(a.favorite) !== Boolean(b.favorite)) {
        return a.favorite ? -1 : 1;
      }
      return b.lastUsedAt - a.lastUsedAt;
    });
  }, [config.recentServers]);

  const pathsReady =
    detection.beamngInstallDir.found &&
    detection.beamngUserDir.found &&
    detection.beammpLauncherExe.found &&
    detection.beammpServerExe.found;
  const hasAuthKey = Boolean(config.serverConfig.authKey.trim());
  const modReady = modStatus.inSync;
  const onlyServerMissing =
    detection.beamngInstallDir.found &&
    detection.beamngUserDir.found &&
    detection.beammpLauncherExe.found &&
    !detection.beammpServerExe.found;
  const shutokoSelectedNotInstalled =
    config.nohesiSettings.mapId === 'custom' && !activeCustomMap && !shutokoInstalled;
  const isReadyToLaunch =
    pathsReady && hasAuthKey && modReady && !shutokoSelectedNotInstalled;

  const otherMissingLabels = useMemo(() => {
    const items: string[] = [];
    if (!detection.beamngInstallDir.found) items.push('BeamNG.drive');
    if (!detection.beamngUserDir.found) items.push('Pasta de Utilizador');
    if (!detection.beammpLauncherExe.found) items.push('BeamMP Client');
    if (!detection.beammpServerExe.found) items.push('BeamMP Server');
    if (!modReady) items.push('Mod NoHesi por sincronizar');
    if (shutokoSelectedNotInstalled) items.push('Mapa Shutoko C1 não instalado');
    return items;
  }, [detection, modReady, shutokoSelectedNotInstalled]);

  const builtinStarterDef = STARTER_VEHICLES.find(
    (v) => v.model === config.nohesiSettings.starterVehicleModel
  );
  const isBuiltinStarterModel = Boolean(builtinStarterDef);

  const matchedCarPackVehicle = useMemo(() => {
    if (isBuiltinStarterModel) return null;
    const target = config.nohesiSettings.starterVehicleModel.trim().toLowerCase();
    if (!target) return null;
    return uniqueCarPackVehicles.find((v) => v.key.toLowerCase() === target) || null;
  }, [isBuiltinStarterModel, uniqueCarPackVehicles, config.nohesiSettings.starterVehicleModel]);

  const isKnownStarterModel = isBuiltinStarterModel || Boolean(matchedCarPackVehicle);
  const starterSelectValue = !config.nohesiSettings.starterVehicleEnabled
    ? '__off__'
    : matchedCarPackVehicle?.key || config.nohesiSettings.starterVehicleModel || 'etkc';

  const starterDisplayLabel = config.nohesiSettings.starterVehicleEnabled
    ? builtinStarterDef
      ? `${builtinStarterDef.label} (${builtinStarterDef.tag})`
      : matchedCarPackVehicle
        ? formatCarPackVehicleLabel(matchedCarPackVehicle)
        : getStarterVehicleLabel(config.nohesiSettings.starterVehicleModel)
    : 'Carro Livre';

  const effectiveTrafficLabel =
    localPerf.localMaxTraffic > 0 && localPerf.localMaxTraffic < config.nohesiSettings.trafficCount
      ? `${localPerf.localMaxTraffic} carros (máx. PC)`
      : `${config.nohesiSettings.trafficCount} carros`;

  const perfReadableLabel = `${getPerfProfileShortLabel(localPerf.perfProfile)} · ${
    localPerf.adaptiveFpsEnabled ? `${localPerf.targetFps}+ FPS` : 'FPS Fixo'
  }`;

  const carPacksReadableLabel =
    installedCarPacks.length > 0
      ? `${installedCarPacks.length} ${installedCarPacks.length === 1 ? 'pack' : 'packs'} · ${totalCarPackVehicles} ${totalCarPackVehicles === 1 ? 'carro' : 'carros'}`
      : 'Instalar JDM, Audi & BMW';

  const handleStarterSelectChange = (val: string) => {
    if (val === '__off__') {
      void setStarterVehicle(
        config.nohesiSettings.starterVehicleModel || 'etkc',
        config.nohesiSettings.starterVehicleConfig,
        false
      );
      return;
    }
    void setStarterVehicle(val, '', true);
  };

  const handleDiagnoseNetwork = async () => {
    if (diagnosingNetwork) return;
    await diagnoseNetwork(activeInviteMethod);
  };

  const handleSelectInviteMethod = (method: InviteMethod) => {
    if (selectedInviteMethod !== method) {
      setSelectedInviteMethod(method);
      clearNetworkDiagnostic();
    }
  };

  const handleCopyAddress = async () => {
    if (!activeInviteAddress) return;
    await copyToClipboard(activeInviteAddress, `IP da Sala (${activeInviteLabel})`);
    setIpCopied(true);
    if (ipCopiedTimerRef.current !== null) {
      window.clearTimeout(ipCopiedTimerRef.current);
    }
    ipCopiedTimerRef.current = window.setTimeout(() => {
      setIpCopied(false);
      ipCopiedTimerRef.current = null;
    }, 1800);
  };

  const handleAddressPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    const extracted = extractAddressFromText(pasted);
    if (extracted) {
      e.preventDefault();
      setFriendAddress(extracted);
      setExtractedNotice(pasted.trim() !== extracted ? `IP extraído: ${extracted}` : null);
      return;
    }
    if (/[\r\n]/.test(pasted)) {
      e.preventDefault();
      addToast({
        kind: 'warning',
        title: 'Nenhum IP:Porta encontrado no texto colado',
        message: 'Copia o IP (ex: 26.114.82.19:30814) ou a mensagem de convite completa.',
      });
      return;
    }
    setExtractedNotice(null);
  };

  const handleAddressChange = (val: string) => {
    if (val.includes('\n') || val.trim().includes(' ')) {
      const extracted = extractAddressFromText(val);
      if (extracted) {
        setFriendAddress(extracted);
        setExtractedNotice(`IP extraído: ${extracted}`);
        return;
      }
    }
    setFriendAddress(val);
    if (extractedNotice && val.trim() !== extractedNotice.replace('IP extraído: ', '')) {
      setExtractedNotice(null);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = window.nohesi?.util?.readClipboard
        ? await window.nohesi.util.readClipboard()
        : await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        addToast({
          kind: 'warning',
          title: 'Área de transferência vazia',
          message: 'Copia primeiro o convite ou IP:Porta do teu amigo.',
        });
        return;
      }
      const validated = parseAndValidateTargetAddress(text);
      if (validated) {
        setFriendAddress(validated);
        setExtractedNotice(text.trim() !== validated ? `IP extraído: ${validated}` : null);
      } else {
        addToast({
          kind: 'warning',
          title: 'Nenhum IP:Porta válido na área de transferência',
          message: 'Copia um endereço válido (ex: 26.114.82.19:30814) ou convite do amigo.',
        });
      }
    } catch {
      addToast({
        kind: 'warning',
        title: 'Cola diretamente no campo',
        message: 'Usa Ctrl+V no campo de IP:Porta.',
      });
    }
  };

  const handleJoinFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = friendAddress.trim();
    if (!raw) {
      addToast({
        kind: 'warning',
        title: 'Cola o convite ou indica IP:Porta',
        message: 'Podes colar a mensagem inteira do Discord/WhatsApp ou ex: 26.114.82.19:30814',
      });
      return;
    }
    const normalized = parseAndValidateTargetAddress(raw);
    if (!normalized) {
      addToast({
        kind: 'warning',
        title: 'Endereço IP:Porta inválido',
        message: 'Indica um IPv4 ou domínio válido (ex: 26.114.82.19:30814).',
      });
      return;
    }
    if (normalized !== raw) {
      setFriendAddress(normalized);
      setExtractedNotice(`IP extraído: ${normalized}`);
    }
    await addRecentServer(normalized, normalized);
    await launchBeamMP(normalized);
  };

  const handleQuickJoinRecent = async (address: string, name: string) => {
    if (isBusy.launchingGame) return;
    setFriendAddress(address);
    setShowRecentList(false);
    await addRecentServer(name, address);
    await launchBeamMP(address);
  };

  return (
    <div className="screen-enter flex w-full flex-col bg-[#07090D] pb-8">
      {/* =====================================================================
          1. TOP HALF — Edge-to-Edge Full-Bleed Cinematic Hero Stage
         ===================================================================== */}
      <section className="relative min-h-[232px] w-full overflow-hidden border-b border-white/[0.08] bg-[#07090D]">
        {/* Full-bleed Map Artwork */}
        <img
          src={heroBannerSrc}
          alt={mapName}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Multi-stop Obsidian Vignette */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090D] via-[#07090D]/65 to-[#07090D]/25" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07090D]/90 via-[#07090D]/45 to-transparent" />

        {/* Hero Foreground Container aligned with Command Deck */}
        <div className="relative z-10 mx-auto flex min-h-[232px] w-full max-w-[1320px] flex-col justify-between">
          {/* Top Bar Inside Hero */}
          <div className="flex flex-wrap items-center justify-between gap-4 px-8 pt-5">
            {/* Left: Eyebrow Label */}
            <div className="inline-flex items-center gap-2.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#E11D48]" />
              <span className="text-[11px] font-bold tracking-[0.18em] text-slate-200 uppercase">
                NOHESI · SESSÃO ATIVA
              </span>
            </div>

            {/* Right: Live Server Status Pill + Console Shortcut */}
            <div className="flex items-center gap-2.5">
              <div
                title={
                  serverState.status === 'error'
                    ? serverState.errorMessage || 'Erro ao iniciar ou executar o servidor BeamMP.'
                    : serverState.status === 'stopped' && !isReadyToLaunch
                      ? `Pendente: ${[
                          ...(!hasAuthKey ? ['AuthKey em falta'] : []),
                          ...otherMissingLabels,
                        ].join(' · ')}`
                      : undefined
                }
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                  serverState.status === 'error'
                    ? 'border-[#E11D48]/50 bg-[#0D1117] text-[#FDA4AF]'
                    : serverState.status === 'starting' ||
                        (serverState.status === 'stopped' && !isReadyToLaunch)
                      ? 'border-amber-500/40 bg-[#0D1117] text-amber-300'
                      : 'border-[#10B981]/35 bg-[#0D1117] text-[#10B981]'
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    serverState.status === 'running'
                      ? 'bg-[#10B981]'
                      : serverState.status === 'starting'
                        ? 'animate-pulse bg-amber-400'
                        : serverState.status === 'error'
                          ? 'bg-[#E11D48]'
                          : isReadyToLaunch
                            ? 'bg-[#10B981]'
                            : 'bg-amber-400'
                  }`}
                />
                <span className="telemetry-num whitespace-nowrap">
                  {serverState.status === 'running'
                    ? `Servidor Online · ${serverState.players.length}/${config.serverConfig.maxPlayers} jog.`
                    : serverState.status === 'starting'
                      ? 'A Iniciar Servidor...'
                      : serverState.status === 'error'
                        ? 'Erro no Servidor'
                        : isReadyToLaunch
                          ? 'Pronto a Arrancar'
                          : 'Configuração Pendente'}
                </span>
              </div>

              {(isServerRunning || serverState.status === 'error') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('console')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0D1117] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:border-white/30 hover:bg-[#131923]"
                >
                  <Terminal className="h-3.5 w-3.5 text-slate-300" />
                  <span>Abrir Consola</span>
                </button>
              )}
            </div>
          </div>

          {/* Bottom Bar Inside Hero */}
          <div className="flex flex-wrap items-end justify-between gap-8 px-8 pt-7 pb-6 lg:flex-nowrap">
            {/* Left: Huge Display Title + Readable Spec Chips */}
            <div className="min-w-0 flex-1 space-y-3.5">
              <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
                {mapName}
              </h1>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#0D1117] px-2.5 py-1 text-xs font-semibold text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48]" />
                  <span>{activePreset ? activePreset.label : 'Personalizado'}</span>
                </span>

                <span className="telemetry-num inline-flex items-center rounded-md border border-white/[0.10] bg-[#0D1117] px-2.5 py-1 text-xs font-medium text-slate-200">
                  {effectiveTrafficLabel} · {config.nohesiSettings.trafficSpeedKmh} km/h
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#0D1117] px-2.5 py-1 text-xs font-medium text-slate-200">
                  <Car className="h-3.5 w-3.5 text-slate-400" />
                  <span>{starterDisplayLabel}</span>
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#0D1117] px-2.5 py-1 text-xs font-medium text-slate-200">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      activeInviteMethod === 'lan' ? 'bg-amber-400' : 'bg-[#10B981]'
                    }`}
                  />
                  <span>{activeInviteLabel}</span>
                </span>
              </div>
            </div>

            {/* Right: Integrated Launch Console (380px) */}
            <div className="w-full shrink-0 space-y-2.5 rounded-xl border border-white/[0.10] bg-[#0D1117]/95 p-3 lg:w-[380px]">
              {/* 3-Way Mode Segmented Bar */}
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-[#07090D] p-1">
                {(
                  [
                    { id: 'host', label: 'Criar Sala' },
                    { id: 'join', label: 'Entrar' },
                    { id: 'solo', label: 'Modo Solo' },
                  ] as const
                ).map((tab) => {
                  const active = dockMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDockMode(tab.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs transition-colors ${
                        active
                          ? 'bg-white font-bold text-[#07090D]'
                          : 'font-medium text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.id === 'host' && isServerRunning && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                      )}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Mode: Criar Sala */}
              {dockMode === 'host' && (
                <div className="space-y-2">
                  {!isServerRunning ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy.serverAction}
                        onClick={() => void startServer(false)}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-extrabold tracking-wider text-[#07090D] uppercase transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy.serverAction ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Radio className="h-4 w-4" />
                        )}
                        <span>
                          {isBusy.serverAction ? 'A CRIAR SALA NOHESI...' : 'CRIAR SALA NOHESI'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy.launchingGame}
                        onClick={() => void launchBeamMP()}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-2 text-[11px] font-semibold text-slate-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>Abrir BeamMP sem iniciar servidor</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isBusy.launchingGame}
                        onClick={() => void launchBeamMP(`127.0.0.1:${activePort}`)}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-extrabold tracking-wider text-[#07090D] uppercase transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy.launchingGame ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Play className="h-4 w-4 fill-current" />
                        )}
                        <span>ENTRAR NO JOGO (BEAMMP)</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy.serverAction}
                        onClick={() => void stopServer()}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E11D48]/55 bg-[#E11D48]/10 px-4 py-2 text-xs font-bold tracking-wider text-[#FDA4AF] uppercase transition-colors hover:bg-[#E11D48]/20 disabled:opacity-50"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>PARAR SERVIDOR</span>
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Mode: Entrar (Direct Connect) */}
              {dockMode === 'join' && (
                <form onSubmit={handleJoinFriend} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={friendAddress}
                      onPaste={handleAddressPaste}
                      onChange={(e) => handleAddressChange(e.target.value)}
                      placeholder="IP:Porta ou convite do amigo..."
                      className="telemetry-num min-w-0 flex-1 rounded-lg border border-white/[0.10] bg-[#07090D] px-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition-colors focus:border-white/35"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePasteFromClipboard()}
                      title="Colar IP ou convite da área de transferência"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#131923] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5 text-slate-400" />
                      <span>Colar</span>
                    </button>
                  </div>

                  {extractedNotice && (
                    <div className="flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="telemetry-num">{extractedNotice}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isBusy.launchingGame}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-extrabold tracking-wider text-[#07090D] uppercase transition-colors hover:bg-slate-200 disabled:opacity-50"
                  >
                    {isBusy.launchingGame ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Globe className="h-4 w-4" />
                    )}
                    <span>ENTRAR NA SALA</span>
                  </button>

                  {sortedRecent.length > 0 && (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowRecentList((prev) => !prev)}
                        className="flex w-full items-center justify-between text-[11px] font-medium text-slate-400 transition-colors hover:text-white"
                      >
                        <span>Recentes &amp; Favoritos ({sortedRecent.length})</span>
                        <span>{showRecentList ? 'Ocultar' : 'Mostrar'}</span>
                      </button>

                      {showRecentList && (
                        <div className="mt-2 max-h-32 space-y-1 overflow-y-auto pr-0.5">
                          {sortedRecent.map((srv) => (
                            <div
                              key={srv.id}
                              className="flex items-center justify-between gap-2 rounded-md border border-white/[0.08] bg-[#07090D] px-2.5 py-1.5"
                            >
                              <button
                                type="button"
                                disabled={isBusy.launchingGame}
                                onClick={() => void handleQuickJoinRecent(srv.address, srv.name)}
                                className="min-w-0 flex-1 text-left disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <div className="truncate text-[11px] font-semibold text-white">
                                  {srv.name}
                                </div>
                                <div className="telemetry-num truncate text-[10px] text-slate-400">
                                  {srv.address}
                                </div>
                              </button>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void toggleFavoriteServer(srv.id)}
                                  title={
                                    srv.favorite ? 'Remover dos favoritos' : 'Marcar como favorito'
                                  }
                                  aria-label={
                                    srv.favorite
                                      ? `Remover ${srv.name} dos favoritos`
                                      : `Marcar ${srv.name} como favorito`
                                  }
                                  className={`rounded p-1 transition-colors ${
                                    srv.favorite
                                      ? 'text-amber-400 hover:bg-[#131923]'
                                      : 'text-[#8292A8] hover:bg-[#131923] hover:text-amber-300'
                                  }`}
                                >
                                  <Star
                                    className={`h-3 w-3 ${srv.favorite ? 'fill-amber-400' : ''}`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeRecentServer(srv.id)}
                                  title="Remover da lista"
                                  aria-label={`Remover ${srv.name} da lista`}
                                  className="rounded p-1 text-[#8292A8] transition-colors hover:bg-[#131923] hover:text-[#E11D48]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </form>
              )}

              {/* Mode: Modo Solo */}
              {dockMode === 'solo' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={isBusy.launchingGame}
                    onClick={() => void launchSolo()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-extrabold tracking-wider text-[#07090D] uppercase transition-colors hover:bg-slate-200 disabled:opacity-50"
                  >
                    {isBusy.launchingGame ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Compass className="h-4 w-4" />
                    )}
                    <span>
                      {isBusy.launchingGame ? 'A PREPARAR BEAMNG...' : 'INICIAR MODO SOLO'}
                    </span>
                  </button>

                  <p className="text-center text-[11px] text-slate-400">
                    Sincroniza o mod NoHesi automaticamente e inicia o treino local.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. BOTTOM HALF — Clean Open 2-Row Command Deck
         ===================================================================== */}
      <div className="mx-auto w-full max-w-[1320px] space-y-6 px-8 py-6">
        {/* AuthKey Warning Banner (if !hasAuthKey and in Criar Sala) */}
        {!hasAuthKey && dockMode === 'host' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-2.5">
            <div className="flex items-center gap-2.5 text-xs text-amber-100">
              <KeyRound className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong className="font-semibold text-white">AuthKey em falta:</strong> necessária
                para criar e hospedar a tua sala BeamMP.
              </span>
            </div>

            <button
              type="button"
              onClick={() => openSettingsTab('server')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#07090D] transition-colors hover:bg-amber-300"
            >
              <span>Configurar AuthKey</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Secondary Pending Requirements Banner (only if non-AuthKey items are missing) */}
        {otherMissingLabels.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0D1117] px-4 py-2.5">
            <div className="flex items-center gap-2.5 text-xs text-slate-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong className="font-semibold text-white">Pendente:</strong>{' '}
                {otherMissingLabels.join(' · ')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onlyServerMissing && (
                <button
                  type="button"
                  disabled={isBusy.downloadingBeamMP}
                  onClick={() => void downloadBeamMPServer()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-[#07090D] transition-colors hover:bg-slate-200 disabled:opacity-50"
                >
                  {isBusy.downloadingBeamMP ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                  <span>
                    {isBusy.downloadingBeamMP ? 'A instalar...' : 'Instalar BeamMP Server'}
                  </span>
                </button>
              )}

              {!pathsReady && !onlyServerMissing && (
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-white/25"
                >
                  <Wrench className="h-3 w-3" />
                  <span>Abrir Setup</span>
                </button>
              )}

              {!modReady && (
                <button
                  type="button"
                  disabled={isBusy.syncing}
                  onClick={() => void syncMod()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-white/25 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${isBusy.syncing ? 'animate-spin' : ''}`} />
                  <span>{isBusy.syncing ? 'A sincronizar...' : 'Sincronizar Mod'}</span>
                </button>
              )}

              {shutokoSelectedNotInstalled && (
                <button
                  type="button"
                  onClick={() => setActiveTab('content')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-white/25"
                >
                  <FolderArchive className="h-3 w-3" />
                  <span>Instalar Shutoko C1</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Official Car Pack Live Auto-Sync Banner (only shown while syncing/paused/pending) */}
        {officialCarPackState.totalCount > 0 &&
          officialCarPackState.status !== 'up-to-date' &&
          (officialCarPackState.status === 'downloading' ||
            officialCarPackState.status === 'installing' ||
            officialCarPackState.status === 'checking' ||
            officialCarPackState.status === 'paused' ||
            officialCarPackState.status === 'error' ||
            officialCarPackState.autoSyncEnabled) && (
            <div className="rounded-xl border border-white/[0.1] bg-[#0D1117] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs">
                  {officialCarPackState.status === 'downloading' ||
                  officialCarPackState.status === 'installing' ||
                  officialCarPackState.status === 'checking' ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#E11D48]" />
                  ) : (
                    <Package className="h-4 w-4 shrink-0 text-[#E11D48]" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">
                      Pack Oficial NoHesi ({officialCarPackState.installedCount}/
                      {officialCarPackState.totalCount} carros)
                      {officialCarPackState.currentCarTitle &&
                      (officialCarPackState.status === 'downloading' ||
                        officialCarPackState.status === 'installing')
                        ? ` · ${officialCarPackState.currentCarTitle}`
                        : ''}
                    </div>
                    <div className="telemetry-num truncate text-[11px] text-slate-400">
                      {officialCarPackState.status === 'error'
                        ? officialCarPackState.error || officialCarPackState.message
                        : officialCarPackState.message}
                      {officialCarPackState.speedBytesPerSec > 0
                        ? ` · ${(officialCarPackState.speedBytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="telemetry-num text-xs font-bold text-white">
                    {Math.round(officialCarPackState.percent)}%
                  </span>
                  {officialCarPackState.status === 'downloading' ||
                  officialCarPackState.status === 'installing' ||
                  officialCarPackState.status === 'checking' ? (
                    <button
                      type="button"
                      onClick={() => void pauseOfficialCarPack()}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#131923] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:border-white/25"
                    >
                      <Pause className="h-3 w-3" />
                      <span>Pausar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void syncOfficialCarPack(false)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#07090D] hover:bg-slate-200"
                    >
                      <Download className="h-3 w-3" />
                      <span>
                        {officialCarPackState.status === 'paused' ? 'Retomar' : 'Sincronizar'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('content')}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#07090D] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-white/25 hover:text-white"
                  >
                    <span>Detalhes</span>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {(officialCarPackState.status === 'downloading' ||
                officialCarPackState.status === 'installing' ||
                officialCarPackState.status === 'paused') && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
                  <div
                    className="h-full rounded-full bg-[#E11D48] transition-all duration-200"
                    style={{
                      width: `${Math.max(2, Math.min(100, officialCarPackState.percent))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}

        {/* ===================================================================
            ROW 1 — Mapas (4 Wide 16:9 Panoramic Visual Tiles)
           =================================================================== */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[11px] font-bold tracking-[0.16em] text-slate-400 uppercase">
              MAPAS DISPONÍVEIS
            </h2>

            <button
              type="button"
              onClick={() => setActiveTab('content')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 transition-colors hover:text-white"
            >
              {(isShutokoActive || isCarPackActive) && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
              )}
              <span>Gerir Mapas &amp; Car Packs</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BUILTIN_MAPS.map((map) => {
              const isSelected = config.nohesiSettings.mapId === map.id;
              const isShutokoCard = map.id === 'custom';
              const displayCustomMap = isShutokoCard
                ? isSelected && activeCustomMap && !activeCustomMap.isShutoko
                  ? activeCustomMap
                  : shutokoInstalled
                : null;
              const cardTitle = isShutokoCard
                ? displayCustomMap
                  ? displayCustomMap.title
                  : 'C1 Tokyo Expressway'
                : map.label;

              const isReady = !isShutokoCard || Boolean(displayCustomMap);
              const statusText = isShutokoCard
                ? displayCustomMap
                  ? 'Pronto'
                  : isShutokoActive
                    ? 'A instalar...'
                    : 'Instalar'
                : 'Pronto';

              const handleMapClick = () => {
                if (isShutokoCard) {
                  if (displayCustomMap) {
                    void selectMapPreset('custom', displayCustomMap.levelPath);
                  } else if (activeCustomMap) {
                    void selectMapPreset('custom', activeCustomMap.levelPath);
                  } else {
                    setActiveTab('content');
                  }
                  return;
                }
                void selectMapPreset(map.id);
              };

              return (
                <button
                  key={map.id}
                  type="button"
                  disabled={isBusy.saving}
                  onClick={handleMapClick}
                  title={cardTitle}
                  className={`group relative h-[116px] w-full overflow-hidden rounded-xl border bg-[#0D1117] text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                    isSelected
                      ? 'border-white ring-1 ring-white'
                      : 'border-white/[0.08] hover:border-white/30'
                  }`}
                >
                  {/* Panoramic Artwork */}
                  <img
                    src={map.banner}
                    alt={cardTitle}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                  />

                  {/* Crisp Readability Gradient */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090D] via-[#07090D]/55 to-transparent" />

                  {/* Sharp 2px Crimson Top Accent on Selected Map */}
                  {isSelected && (
                    <span className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#E11D48]" />
                  )}

                  {/* Top-Right Status Badge */}
                  <div className="absolute top-2.5 right-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isReady
                          ? 'border-[#10B981]/35 bg-[#07090D]/90 text-[#10B981]'
                          : 'border-amber-500/40 bg-[#07090D]/90 text-amber-400'
                      }`}
                    >
                      {isShutokoCard && isShutokoActive && (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      )}
                      <span>{statusText}</span>
                    </span>
                  </div>

                  {/* Bottom Map Name clamped cleanly so it never overlaps top badge */}
                  <div className="absolute inset-x-0 bottom-0 p-3.5">
                    <div className="line-clamp-2 text-sm font-bold leading-tight text-white">
                      {cardTitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ===================================================================
            ROW 2 — Responsive Studio Grid (stacked/2-col @ 1024px, 5+3+4 @ xl)
           =================================================================== */}
        <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-12">
          {/* COL 1 (xl:col-span-5) — Modo de Tráfego */}
          <section className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0D1117] p-5 md:col-span-2 xl:col-span-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[11px] font-bold tracking-[0.16em] text-slate-400 uppercase">
                  MODO DE TRÁFEGO
                </h2>
                {activePresetId === 'custom' && (
                  <span className="inline-flex items-center gap-1 rounded border border-white/[0.12] bg-[#131923] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                    <Sliders className="h-2.5 w-2.5 text-[#E11D48]" />
                    <span>Personalizado</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => openSettingsTab('traffic')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 transition-colors hover:text-white"
              >
                <span>Personalizar</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-2">
              {GAMEPLAY_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isBusy.saving}
                    onClick={() => void applyGameplayPreset(preset.id)}
                    title={preset.description}
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-lg border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      isActive
                        ? 'border-white/80 bg-[#131923] text-white'
                        : 'border-white/[0.08] bg-[#07090D] text-slate-300 hover:border-white/25 hover:bg-[#131923]'
                    }`}
                  >
                    {isActive && (
                      <span className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#E11D48]" />
                    )}

                    <div className="flex items-center gap-2">
                      {renderPresetIcon(
                        preset.id,
                        `h-4 w-4 shrink-0 transition-colors ${
                          isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-300'
                        }`
                      )}
                      <span className="text-[13px] font-bold leading-snug text-white">
                        {preset.label}
                      </span>
                    </div>

                    <div
                      className={`telemetry-num mt-2 text-xs font-medium ${
                        isActive ? 'text-slate-200' : 'text-slate-400'
                      }`}
                    >
                      {preset.values.trafficCount} carros · {preset.values.trafficSpeedKmh} km/h
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* COL 2 (xl:col-span-3) — Sessão & Garagem */}
          <section className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0D1117] p-5 xl:col-span-3">
            <h2 className="mb-3.5 text-[11px] font-bold tracking-[0.16em] text-slate-400 uppercase">
              SESSÃO &amp; GARAGEM
            </h2>

            <div className="flex flex-1 flex-col justify-between gap-3">
              {/* 1. Carro Inicial da Sala */}
              <div>
                <label
                  htmlFor="home-starter-car"
                  className="mb-1.5 block text-[11px] font-semibold text-slate-400"
                >
                  Carro Inicial da Sala
                </label>
                <select
                  id="home-starter-car"
                  value={starterSelectValue}
                  onChange={(e) => handleStarterSelectChange(e.target.value)}
                  className="w-full cursor-pointer rounded-lg border border-white/[0.10] bg-[#131923] px-3 py-2.5 text-xs font-semibold text-white outline-none transition-colors hover:border-white/25 focus:border-white/40"
                >
                  <option value="__off__">Desativado (Carro livre)</option>
                  {STARTER_VEHICLES.map((veh) => (
                    <option key={veh.model} value={veh.model}>
                      {veh.label} ({veh.tag})
                    </option>
                  ))}
                  {uniqueCarPackVehicles.length > 0 && (
                    <optgroup label="Car Packs Instalados">
                      {uniqueCarPackVehicles.map((v) => (
                        <option key={v.key} value={v.key}>
                          {formatCarPackVehicleLabel(v)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {config.nohesiSettings.starterVehicleEnabled && !isKnownStarterModel && (
                    <option value={config.nohesiSettings.starterVehicleModel}>
                      {getStarterVehicleLabel(config.nohesiSettings.starterVehicleModel)}
                    </option>
                  )}
                </select>
              </div>

              {/* 2. Performance PC Quick Button */}
              <button
                type="button"
                onClick={() => openSettingsTab('performance')}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#131923] px-3.5 py-2.5 text-left transition-colors hover:border-white/25"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-slate-400 uppercase">
                    <Cpu className="h-3 w-3 shrink-0 text-slate-400" />
                    <span>Performance PC</span>
                  </div>
                  <div className="telemetry-num truncate text-xs font-semibold text-white">
                    {perfReadableLabel}
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#8292A8]" />
              </button>

              {/* 3. Car Packs Quick Button */}
              <button
                type="button"
                onClick={() => setActiveTab('content')}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#131923] px-3.5 py-2.5 text-left transition-colors hover:border-white/25"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-slate-400 uppercase">
                    {installedCarPacks.length > 0 ? (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                    ) : (
                      <Package className="h-3 w-3 shrink-0 text-slate-400" />
                    )}
                    <span>Car Packs</span>
                  </div>
                  <div className="telemetry-num truncate text-xs font-semibold text-white">
                    {carPacksReadableLabel}
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#8292A8]" />
              </button>
            </div>
          </section>

          {/* COL 3 (xl:col-span-4) — Convidar Amigo & Rede */}
          <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0D1117] p-5 xl:col-span-4">
            <div className="min-w-0 space-y-3">
              {/* Header + Active Network Pill + Refresh */}
              <div className="flex items-center justify-between gap-2">
                <h2 className="shrink-0 text-[11px] font-bold tracking-[0.16em] text-slate-400 uppercase">
                  CONVIDAR AMIGO
                </h2>

                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    title={upnpBusy ? 'A abrir UPnP...' : activeInviteLabel}
                    className="inline-flex min-w-0 items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#131923] px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        activeInviteMethod === 'lan' ? 'bg-amber-400' : 'bg-[#10B981]'
                      }`}
                    />
                    <span className="min-w-0 truncate">
                      {upnpBusy ? 'A abrir UPnP...' : activeInviteLabel}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={() => void refreshNetworkStatus()}
                    title="Atualizar deteção de rede (UPnP / VPN)"
                    aria-label="Atualizar deteção de rede"
                    className="shrink-0 rounded-md border border-white/[0.08] bg-[#131923] p-1.5 text-slate-400 transition-colors hover:border-white/25 hover:text-white"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${upnpBusy ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Radmin VPN / UPnP Público 2-Way Switcher */}
              {inviteOptions.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Escolher método de ligação para convite"
                  className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#07090D] p-1"
                >
                  {inviteOptions.map((opt) => {
                    const isSelected = activeInviteMethod === opt.method;
                    return (
                      <button
                        key={opt.method}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        title={`${opt.label} · ${opt.address}`}
                        onClick={() => handleSelectInviteMethod(opt.method)}
                        className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                          isSelected
                            ? 'bg-white font-bold text-[#07090D]'
                            : 'font-medium text-slate-400 hover:bg-[#131923] hover:text-white'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            isSelected ? 'bg-[#10B981]' : 'bg-slate-600'
                          }`}
                        />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Copyable IP:PORT Bar */}
              <div className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2">
                <span
                  title={activeInviteAddress}
                  className="telemetry-num selectable min-w-0 flex-1 truncate text-xs font-semibold text-white"
                >
                  {activeInviteAddress}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyAddress()}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    ipCopied
                      ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                      : 'border-white/[0.10] bg-[#131923] text-white hover:border-white/25'
                  }`}
                >
                  {ipCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{ipCopied ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>

              {/* Action Buttons: Copiar Convite + Testar Rede */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void copyFriendInvite(activeInviteMethod)}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#131923] px-3 py-2 text-xs font-semibold text-white transition-colors hover:border-white/25"
                >
                  <Share2 className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  <span>Copiar Convite</span>
                </button>

                <button
                  type="button"
                  disabled={diagnosingNetwork}
                  onClick={() => void handleDiagnoseNetwork()}
                  title="Verificar porta do servidor, Firewall e VPN/UPnP"
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#131923] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
                >
                  {diagnosingNetwork ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Activity className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  )}
                  <span>Testar Rede</span>
                </button>
              </div>

              {/* Inline Network Diagnostic Result */}
              {networkDiagnostic && (
                <div
                  className={`rounded-lg border px-3 py-2.5 text-[11px] ${
                    networkDiagnostic.ok
                      ? 'border-[#10B981]/35 bg-[#10B981]/[0.08] text-emerald-200'
                      : 'border-amber-500/35 bg-amber-500/[0.08] text-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {networkDiagnostic.ok ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-semibold leading-snug">{networkDiagnostic.summary}</div>
                      {networkDiagnostic.details.length > 0 && (
                        <ul className="space-y-0.5 text-[10px] leading-snug opacity-90">
                          {networkDiagnostic.details.slice(0, 3).map((line, idx) => (
                            <li key={idx}>· {line}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* LAN Fallback Quick Actions (UPnP / Radmin VPN) */}
              {activeInviteMethod === 'lan' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={upnpBusy}
                    onClick={() => void setupUpnp(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#07090D] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
                  >
                    {upnpBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Router className="h-3 w-3 text-slate-400" />
                    )}
                    <span>Abrir UPnP</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void openExternalUrl('https://www.radmin-vpn.com/')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#07090D] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
                  >
                    <span>Radmin VPN</span>
                    <ExternalLink className="h-3 w-3 text-slate-400" />
                  </button>
                </div>
              )}
            </div>

            {/* Discreet Footer Link: Liberar Firewall */}
            <div className="flex items-center justify-between border-t border-white/[0.08] pt-2.5 text-[11px]">
              <span className="text-[#8292A8]">Problemas de ligação?</span>
              <button
                type="button"
                disabled={firewallBusy}
                onClick={() => void openFirewall()}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-300 transition-colors hover:text-white disabled:opacity-50"
              >
                {firewallBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ShieldCheck
                    className={`h-3.5 w-3.5 ${
                      networkStatus.firewallRuleAdded ? 'text-[#10B981]' : 'text-slate-400'
                    }`}
                  />
                )}
                <span>
                  {networkStatus.firewallRuleAdded ? 'Firewall Liberada' : 'Liberar Firewall'}
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
