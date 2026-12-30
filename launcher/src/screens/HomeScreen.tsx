import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  FolderArchive,
  Globe,
  KeyRound,
  Loader2,
  Play,
  Radio,
  RefreshCw,
  Router,
  Share2,
  ShieldCheck,
  Square,
  Star,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { resolveMapDisplayName, useAppStore } from '../store/useAppStore';
import type { InviteMethod } from '../types/ipc';
import { HERO_BANNER, MAP_BANNERS, type MapBannerKey } from '../assets/banners';
import {
  BUILTIN_MAPS,
  detectActivePreset,
  getGameplayPreset,
  getGfxBackendShortLabel,
  getPerfProfileShortLabel,
  getStarterVehicleLabel,
  STARTER_VEHICLES,
} from '../constants/presets';
import { CopyField } from '../components/CopyField';
import { GameplayPresetBar } from '../components/GameplayPresetBar';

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

const IPV4_PORT_RE = /\b(?:\d{1,3}\.){3}\d{1,3}:\d{2,5}\b/;
const HOST_PORT_RE = /\b(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}:\d{2,5}\b/;

function extractAddressFromText(raw: string): string | null {
  const ipMatch = raw.match(IPV4_PORT_RE);
  if (ipMatch) return ipMatch[0];

  const strippedUrls = raw.replace(/https?:\/\/\S+/gi, ' ');
  const hostMatch = strippedUrls.match(HOST_PORT_RE);
  if (hostMatch) return hostMatch[0];

  return null;
}

function formatDownloadedMb(downloadedBytes: number, totalBytes: number): string {
  const dlMb = downloadedBytes / (1024 * 1024);
  if (totalBytes > 0) {
    const totMb = totalBytes / (1024 * 1024);
    return `${dlMb.toFixed(dlMb >= 100 ? 0 : 1)} / ${totMb.toFixed(totMb >= 100 ? 0 : 1)} MB`;
  }
  if (downloadedBytes > 0) {
    return `${dlMb.toFixed(1)} MB`;
  }
  return '';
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

export const HomeScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const networkStatus = useAppStore((s) => s.networkStatus);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const installedCarPacks = useAppStore((s) => s.installedCarPacks);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const importingMap = useAppStore((s) => s.importingMap);
  const upnpBusy = useAppStore((s) => s.upnpBusy);
  const firewallBusy = useAppStore((s) => s.firewallBusy);
  const isBusy = useAppStore((s) => s.isBusy);

  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const startServer = useAppStore((s) => s.startServer);
  const stopServer = useAppStore((s) => s.stopServer);
  const launchBeamMP = useAppStore((s) => s.launchBeamMP);
  const launchSolo = useAppStore((s) => s.launchSolo);
  const syncMod = useAppStore((s) => s.syncMod);
  const downloadBeamMPServer = useAppStore((s) => s.downloadBeamMPServer);
  const applyGameplayPreset = useAppStore((s) => s.applyGameplayPreset);
  const selectMapPreset = useAppStore((s) => s.selectMapPreset);
  const setStarterVehicle = useAppStore((s) => s.setStarterVehicle);
  const importMapZip = useAppStore((s) => s.importMapZip);
  const autoInstallShutoko = useAppStore((s) => s.autoInstallShutoko);
  const cancelMapInstall = useAppStore((s) => s.cancelMapInstall);
  const openCarPackHub = useAppStore((s) => s.openCarPackHub);
  const browseAndImportCarPack = useAppStore((s) => s.browseAndImportCarPack);
  const cancelCarPackInstall = useAppStore((s) => s.cancelCarPackInstall);
  const addRecentServer = useAppStore((s) => s.addRecentServer);
  const removeRecentServer = useAppStore((s) => s.removeRecentServer);
  const toggleFavoriteServer = useAppStore((s) => s.toggleFavoriteServer);
  const refreshNetworkStatus = useAppStore((s) => s.refreshNetworkStatus);
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const copyFriendInvite = useAppStore((s) => s.copyFriendInvite);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const addToast = useAppStore((s) => s.addToast);

  const [dockMode, setDockMode] = useState<DockMode>('host');
  const [selectedInviteMethod, setSelectedInviteMethod] = useState<InviteMethod | null>(null);
  const [mapHubOpen, setMapHubOpen] = useState(false);
  const [importingCarPack, setImportingCarPack] = useState(false);
  const [friendAddress, setFriendAddress] = useState('');
  const [friendLabel, setFriendLabel] = useState('');
  const [extractedNotice, setExtractedNotice] = useState<string | null>(null);

  const isServerRunning = serverState.status === 'running' || serverState.status === 'starting';
  const prevServerRunningRef = useRef(isServerRunning);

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
    () => installedMaps.find((m) => m.isShutoko) || installedMaps[0] || null,
    [installedMaps]
  );

  const isShutokoBusy =
    mapInstallState.status === 'scanning-downloads' ||
    mapInstallState.status === 'resolving-url' ||
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing';
  const isShutokoBrowsingHub = mapInstallState.status === 'browsing-hub';
  const isShutokoWatching = mapInstallState.status === 'watching-downloads';
  const isShutokoActive = isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching;

  const totalCarPackVehicles = useMemo(
    () => installedCarPacks.reduce((sum, pack) => sum + (pack.vehicleCount || 0), 0),
    [installedCarPacks]
  );
  const hasJapanPack = installedCarPacks.some((p) => p.isJapanCarPack);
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
  const isCarPackBusy =
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing';
  const isCarPackBrowsing = carPackInstallState.status === 'browsing-hub';
  const showCarPackStatusBar =
    isCarPackBusy || isCarPackBrowsing || carPackInstallState.status === 'error';
  const carPackMbProgress = formatDownloadedMb(
    carPackInstallState.downloadedBytes,
    carPackInstallState.totalBytes
  );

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
  const authKeyReady = Boolean(config.serverConfig.authKey.trim());
  const modReady = modStatus.inSync;
  const onlyServerMissing =
    detection.beamngInstallDir.found &&
    detection.beamngUserDir.found &&
    detection.beammpLauncherExe.found &&
    !detection.beammpServerExe.found;
  const shutokoSelectedNotInstalled =
    config.nohesiSettings.mapId === 'custom' && !shutokoInstalled;

  const missingLabels = useMemo(() => {
    const items: string[] = [];
    if (!detection.beamngInstallDir.found) items.push('BeamNG.drive');
    if (!detection.beamngUserDir.found) items.push('Pasta de Utilizador');
    if (!detection.beammpLauncherExe.found) items.push('BeamMP Client');
    if (!detection.beammpServerExe.found) items.push('BeamMP Server');
    if (!modReady) items.push('Mod NoHesi por sincronizar');
    if (!authKeyReady) items.push('AuthKey do Servidor');
    if (shutokoSelectedNotInstalled) items.push('Mapa Shutoko C1 não instalado');
    return items;
  }, [detection, modReady, authKeyReady, shutokoSelectedNotInstalled]);

  const hasMissingRequirements = missingLabels.length > 0;

  const isBuiltinStarterModel = STARTER_VEHICLES.some(
    (v) => v.model === config.nohesiSettings.starterVehicleModel
  );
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
    ? matchedCarPackVehicle
      ? formatCarPackVehicleLabel(matchedCarPackVehicle)
      : getStarterVehicleLabel(config.nohesiSettings.starterVehicleModel)
    : 'Carro Livre';

  const perfSummaryLabel = `${getPerfProfileShortLabel(localPerf.perfProfile)} · ${
    localPerf.adaptiveFpsEnabled ? `${localPerf.targetFps}+ FPS` : 'FPS Fixo'
  } · ${getGfxBackendShortLabel(localPerf.gfxBackend, localPerf.useVulkan)}`;

  const mbProgress = formatDownloadedMb(
    mapInstallState.downloadedBytes,
    mapInstallState.totalBytes
  );

  const shutokoSyncLabel = shutokoInstalled
    ? shutokoInstalled.inServerClient && shutokoInstalled.inBeamngMods
      ? 'Servidor + Solo sincronizados'
      : shutokoInstalled.inServerClient
        ? 'Instalado no Servidor'
        : shutokoInstalled.inBeamngMods
          ? 'Instalado em Solo'
          : shutokoInstalled.zipName
    : '';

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

  const handleBrowseImportCarPack = async () => {
    if (importingCarPack || isCarPackBusy) return;
    setImportingCarPack(true);
    try {
      await browseAndImportCarPack();
    } finally {
      setImportingCarPack(false);
    }
  };

  const handleAddressPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    const extracted = extractAddressFromText(pasted);
    if (extracted && pasted.trim() !== extracted) {
      e.preventDefault();
      setFriendAddress(extracted);
      setExtractedNotice(`IP extraído do convite: ${extracted}`);
    } else {
      setExtractedNotice(null);
    }
  };

  const handleAddressChange = (val: string) => {
    if (val.includes('\n') || val.trim().includes(' ')) {
      const extracted = extractAddressFromText(val);
      if (extracted) {
        setFriendAddress(extracted);
        setExtractedNotice(`IP extraído do convite: ${extracted}`);
        return;
      }
    }
    setFriendAddress(val);
    if (extractedNotice && val.trim() !== extractedNotice.replace('IP extraído do convite: ', '')) {
      setExtractedNotice(null);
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
    const extracted = extractAddressFromText(raw) || raw;
    if (extracted !== raw) {
      setFriendAddress(extracted);
      setExtractedNotice(`IP extraído do convite: ${extracted}`);
    }
    const normalized = extracted.includes(':') ? extracted : `${extracted}:30814`;
    await addRecentServer(friendLabel.trim() || normalized, normalized);
    await launchBeamMP(normalized);
  };

  const handleQuickJoinRecent = async (address: string, name: string) => {
    setFriendAddress(address);
    setFriendLabel(name);
    await addRecentServer(name, address);
    await launchBeamMP(address);
  };

  return (
    <div className="screen-enter flex flex-col gap-5 pb-4">
      {/* 1. Cinematic Dynamic Hero Header */}
      <section className="relative flex min-h-[156px] shrink-0 flex-col justify-between overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1218] px-6 py-5">
        <img
          src={heroBannerSrc}
          alt={mapName}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(9,11,14,0.96) 0%, rgba(9,11,14,0.82) 48%, rgba(9,11,14,0.35) 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(9,11,14,0.12) 0%, rgba(9,11,14,0.58) 100%)',
          }}
        />

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <span className="h-3 w-[2px] shrink-0 bg-[#E11D48]" />
              <span className="text-[11px] font-semibold tracking-[0.16em] text-slate-300 uppercase">
                NOHESI · SESSÃO ATIVA
              </span>
            </div>

            <h1 className="truncate text-2xl font-bold tracking-tight text-[#F4F6F8] sm:text-[26px]">
              {mapName}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div
              title={
                serverState.status === 'error'
                  ? serverState.errorMessage || 'Erro ao iniciar ou executar o servidor BeamMP.'
                  : undefined
              }
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
                serverState.status === 'error'
                  ? 'border-[#E11D48]/45 bg-[#E11D48]/15 text-[#FDA4AF]'
                  : 'border-white/10 bg-[#090B0E]/85 text-[#F4F6F8]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  serverState.status === 'running'
                    ? 'bg-[#10B981]'
                    : serverState.status === 'starting'
                      ? 'animate-pulse bg-[#F59E0B]'
                      : serverState.status === 'error'
                        ? 'bg-[#F43F5E]'
                        : 'bg-[#10B981]'
                }`}
              />
              <span className="telemetry-num">
                {serverState.status === 'running'
                  ? `Servidor Online · ${serverState.players.length}/${config.serverConfig.maxPlayers} jog.`
                  : serverState.status === 'starting'
                    ? 'A Iniciar Servidor...'
                    : serverState.status === 'error'
                      ? 'Erro no Servidor'
                      : 'Pronto a Arrancar'}
              </span>
            </div>

            {(isServerRunning || serverState.status === 'error') && (
              <button
                type="button"
                onClick={() => setActiveTab('console')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#090B0E]/80 px-3 py-1.5 text-xs font-medium text-[#F4F6F8] transition-colors hover:border-white/30 hover:bg-[#141821]"
              >
                <Terminal className="h-3.5 w-3.5 text-slate-300" />
                <span>Abrir Consola</span>
              </button>
            )}
          </div>
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
          <span className="font-medium text-[#F4F6F8]">
            {activePreset ? activePreset.label : 'Personalizado'}
          </span>
          <span className="text-slate-600">·</span>
          <span className="telemetry-num">
            {localPerf.localMaxTraffic > 0 &&
            localPerf.localMaxTraffic < config.nohesiSettings.trafficCount
              ? `${localPerf.localMaxTraffic} carros (máx. PC)`
              : `${config.nohesiSettings.trafficCount} carros`}
          </span>
          <span className="text-slate-600">·</span>
          <span className="telemetry-num">{config.nohesiSettings.trafficSpeedKmh} km/h</span>
          <span className="text-slate-600">·</span>
          <span>{starterDisplayLabel}</span>
        </div>
      </section>

      {/* 2. Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols) — Configuração da Sessão */}
        <div className="space-y-4 lg:col-span-7">
          {/* Section 1: Escolher Mapa */}
          <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                ESCOLHER MAPA
              </span>

              <button
                type="button"
                onClick={() => setMapHubOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141821] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
              >
                {isShutokoActive ? (
                  <Loader2 className="h-3 w-3 animate-spin text-slate-300" />
                ) : (
                  <FolderArchive className="h-3 w-3 text-slate-400" />
                )}
                <span>
                  {shutokoInstalled ? 'Gerir / Instalar Shutoko C1' : 'Instalar Shutoko C1'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {BUILTIN_MAPS.map((map) => {
                const isSelected = config.nohesiSettings.mapId === map.id;
                const isShutokoCard = map.id === 'custom';
                const cardTitle =
                  isShutokoCard && shutokoInstalled
                    ? shutokoInstalled.title
                    : isShutokoCard
                      ? 'Shutoko C1'
                      : map.label;

                const statusText = isShutokoCard
                  ? shutokoInstalled
                    ? 'Pronto'
                    : isShutokoActive
                      ? 'A instalar...'
                      : 'Instalar'
                  : 'Pronto';

                const handleMapClick = () => {
                  if (isShutokoCard) {
                    if (shutokoInstalled) {
                      void selectMapPreset('custom', shutokoInstalled.levelPath);
                    } else {
                      setMapHubOpen(true);
                    }
                    return;
                  }
                  void selectMapPreset(map.id);
                };

                return (
                  <button
                    key={map.id}
                    type="button"
                    onClick={handleMapClick}
                    className={`group relative aspect-video w-full overflow-hidden rounded-lg border bg-[#090B0E] text-left transition-colors ${
                      isSelected
                        ? 'border-white'
                        : 'border-white/[0.08] hover:border-white/25'
                    }`}
                  >
                    <img
                      src={map.banner}
                      alt={cardTitle}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(9,11,14,0.06) 0%, rgba(9,11,14,0.42) 50%, rgba(9,11,14,0.95) 100%)',
                      }}
                    />

                    <div className="absolute inset-x-0 bottom-0 p-2.5">
                      <div className="truncate text-xs font-semibold text-[#F4F6F8]">
                        {cardTitle}
                      </div>
                      <div
                        className={`mt-0.5 text-[10px] font-medium ${
                          isShutokoCard && !shutokoInstalled
                            ? 'text-amber-400'
                            : isSelected
                              ? 'text-slate-200'
                              : 'text-slate-400'
                        }`}
                      >
                        {statusText}
                      </div>
                    </div>

                    {isSelected && (
                      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[#E11D48]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Inline Shutoko Install / Map Hub Status Strip (only visible while active or on error) */}
            {(isShutokoActive || (mapInstallState.status === 'error' && !shutokoInstalled)) && (
              <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-2.5">
                {isShutokoBusy && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2 text-[#F4F6F8]">
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-300" />
                        <span className="truncate font-medium">
                          {mapInstallState.status === 'downloading'
                            ? 'A transferir Shutoko C1...'
                            : mapInstallState.status === 'installing'
                              ? 'A instalar Shutoko C1...'
                              : mapInstallState.message || 'A preparar Shutoko C1...'}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {mapInstallState.status === 'downloading' && (
                          <span className="telemetry-num text-[11px] text-slate-300">
                            {Math.round(mapInstallState.percent)}%
                            {mbProgress ? ` · ${mbProgress}` : ''}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void cancelMapInstall()}
                          className="text-[11px] font-medium text-slate-400 transition-colors hover:text-[#F43F5E]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141821]">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-200"
                        style={{
                          width:
                            mapInstallState.status === 'downloading' &&
                            mapInstallState.totalBytes > 0
                              ? `${Math.max(4, Math.min(100, mapInstallState.percent))}%`
                              : '35%',
                        }}
                      />
                    </div>
                  </div>
                )}

                {isShutokoBrowsingHub && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2 text-slate-200">
                      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#10B981]" />
                      <span className="truncate">
                        Centro de Mapas aberto — inicia o download na janela para instalar
                        automaticamente.
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void autoInstallShutoko()}
                        className="rounded-md border border-white/15 bg-[#141821] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:border-white/30"
                      >
                        Mostrar Janela
                      </button>
                      <button
                        type="button"
                        onClick={() => void cancelMapInstall()}
                        className="text-[11px] font-medium text-slate-400 transition-colors hover:text-[#F43F5E]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {isShutokoWatching && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2 text-slate-200">
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-300" />
                      <span className="truncate">
                        A aguardar ficheiro .zip em Transferências para instalar automaticamente...
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={importingMap}
                        onClick={() => void importMapZip()}
                        className="rounded-md border border-white/15 bg-[#141821] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:border-white/30 disabled:opacity-50"
                      >
                        Escolher .zip
                      </button>
                      <button
                        type="button"
                        onClick={() => void cancelMapInstall()}
                        className="text-[11px] font-medium text-slate-400 transition-colors hover:text-[#F43F5E]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {mapInstallState.status === 'error' && !shutokoInstalled && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="truncate text-amber-300">
                      {mapInstallState.error || 'Não foi possível concluir a instalação do Shutoko.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMapHubOpen(true)}
                      className="shrink-0 text-[11px] font-medium text-white underline-offset-2 hover:underline"
                    >
                      Gerir Shutoko
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Section 2: Tráfego & Intensidade */}
          <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                MODO DE TRÁFEGO
              </span>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition-colors hover:text-white"
              >
                <span>Personalizar</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <GameplayPresetBar
              activePresetId={activePresetId}
              onSelect={(presetId) => {
                void applyGameplayPreset(presetId);
              }}
              disabled={isBusy.saving}
              compact
            />
          </section>

          {/* Section 3: Carro & Otimização Local */}
          <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-4">
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-12">
              {/* Carro Inicial da Sala */}
              <div className="sm:col-span-6">
                <label
                  htmlFor="home-starter-car"
                  className="mb-1.5 block text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase"
                >
                  CARRO INICIAL DA SALA
                </label>
                <select
                  id="home-starter-car"
                  value={starterSelectValue}
                  onChange={(e) => handleStarterSelectChange(e.target.value)}
                  className="w-full cursor-pointer rounded-lg border border-white/10 bg-[#141821] px-3 py-2 text-xs font-medium text-[#F4F6F8] outline-none transition-colors hover:border-white/20 focus:border-white/40"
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

              {/* Performance PC */}
              <div className="sm:col-span-6">
                <div className="mb-1.5 text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                  PERFORMANCE PC
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#141821] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#F4F6F8]">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="telemetry-num truncate" title={perfSummaryLabel}>
                      {perfSummaryLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:text-white"
                  >
                    <span>Configurar</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Car Packs · Japan JDM Quick Strip */}
            <div className="mt-3.5 border-t border-white/[0.07] pt-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-[200px] flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-[2px] shrink-0 bg-[#E11D48]" />
                    <span className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                      CAR PACKS · JAPAN JDM
                    </span>
                  </div>

                  {installedCarPacks.length > 0 ? (
                    <div className="flex items-center gap-2 text-xs text-slate-200">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                      <span className="telemetry-num leading-snug">
                        {installedCarPacks.length} pack
                        {installedCarPacks.length > 1 ? 's' : ''} · {totalCarPackVehicles} carros
                        (Mods + Servidor)
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 text-[11px] leading-snug text-slate-400">
                      <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                      <span>
                        Não instalado · abre o Modland no Launcher (só na Garagem, FPS intactos)
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isCarPackBusy || importingCarPack}
                    onClick={() => void openCarPackHub()}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      !hasJapanPack || isCarPackBrowsing
                        ? 'bg-white text-[#090B0E] hover:bg-slate-200'
                        : 'border border-white/15 bg-[#141821] text-[#F4F6F8] hover:border-white/30 hover:bg-[#1B212D]'
                    }`}
                  >
                    {isCarPackBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : isCarPackBrowsing ? (
                      <Globe className="h-3 w-3" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    <span>
                      {isCarPackBrowsing
                        ? 'Mostrar Janela'
                        : hasJapanPack
                          ? 'Adicionar Pack'
                          : 'Instalar Japan Pack'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isCarPackBusy || importingCarPack}
                    onClick={() => void handleBrowseImportCarPack()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141821] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {importingCarPack ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FolderArchive className="h-3 w-3 text-slate-400" />
                    )}
                    <span>Importar .zip</span>
                  </button>

                  {installedCarPacks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="inline-flex items-center gap-0.5 px-1 text-[11px] font-medium text-slate-400 transition-colors hover:text-white"
                    >
                      <span>Gerir</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {showCarPackStatusBar && (
                <div
                  className={`mt-3 rounded-lg border px-3.5 py-2.5 ${
                    carPackInstallState.status === 'error'
                      ? 'border-[#E11D48]/35 bg-[#E11D48]/[0.08]'
                      : 'border-white/[0.08] bg-[#090B0E]'
                  }`}
                >
                  {isCarPackBusy && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2 text-[#F4F6F8]">
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-300" />
                          <span className="truncate font-medium">
                            {carPackInstallState.message ||
                              (carPackInstallState.status === 'downloading'
                                ? 'A transferir Car Pack...'
                                : 'A instalar Car Pack em Mods + Servidor...')}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          {carPackInstallState.status === 'downloading' && (
                            <span className="telemetry-num text-[11px] text-slate-300">
                              {Math.round(carPackInstallState.percent)}%
                              {carPackMbProgress ? ` · ${carPackMbProgress}` : ''}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void cancelCarPackInstall()}
                            className="text-[11px] font-medium text-slate-400 transition-colors hover:text-[#F43F5E]"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141821]">
                        <div
                          className={`h-full rounded-full bg-white transition-all duration-200 ${
                            carPackInstallState.status === 'downloading' &&
                            carPackInstallState.totalBytes > 0
                              ? ''
                              : 'animate-pulse'
                          }`}
                          style={{
                            width:
                              carPackInstallState.status === 'downloading' &&
                              carPackInstallState.totalBytes > 0
                                ? `${Math.max(4, Math.min(100, carPackInstallState.percent))}%`
                                : '35%',
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {isCarPackBrowsing && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2 text-slate-200">
                        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#10B981]" />
                        <span className="truncate">
                          {carPackInstallState.message ||
                            'Modland aberto no Launcher — inicia o download na janela para instalar automaticamente.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void cancelCarPackInstall()}
                        className="shrink-0 text-[11px] font-medium text-slate-400 transition-colors hover:text-[#F43F5E]"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}

                  {carPackInstallState.status === 'error' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2 text-[#FDA4AF]">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#E11D48]" />
                        <span className="truncate">
                          {carPackInstallState.error ||
                            carPackInstallState.message ||
                            'Não foi possível concluir a instalação do Car Pack.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void cancelCarPackInstall()}
                        className="shrink-0 text-[11px] font-medium text-slate-300 transition-colors hover:text-white"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols) — Painel de Arranque (Focused Mode Dock) */}
        <aside className="rounded-xl border border-white/[0.09] bg-[#0F1218] p-5 lg:col-span-5">
          {/* 3-Tab Segmented Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.07] bg-[#090B0E] p-1">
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
                  className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs transition-colors ${
                    active
                      ? 'bg-white font-bold text-[#090B0E]'
                      : 'font-medium text-[#94A3B8] hover:text-white'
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

          {/* TAB 1: HOST (Criar Sala & Convidar Amigos) */}
          {dockMode === 'host' && (
            <div className="mt-4 space-y-4">
              <p className="text-xs leading-relaxed text-slate-400">
                Cria a sala com 1 clique — o mod sincroniza e a rede configura-se automaticamente.
              </p>

              {/* Primary CTA Block */}
              {!isServerRunning ? (
                <button
                  type="button"
                  disabled={isBusy.serverAction}
                  onClick={() => void startServer(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-bold tracking-wide text-[#090B0E] uppercase transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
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
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#090B0E] px-3 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                      <span className="truncate font-semibold text-[#F4F6F8]">
                        {config.serverConfig.name}
                      </span>
                    </div>
                    <span className="telemetry-num shrink-0 text-[11px] text-slate-400">
                      :{activePort} · {serverState.players.length}/{config.serverConfig.maxPlayers}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy.launchingGame}
                    onClick={() => void launchBeamMP(`127.0.0.1:${activePort}`)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-bold tracking-wide text-[#090B0E] uppercase transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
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
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E11D48]/50 bg-[#E11D48]/10 px-4 py-2.5 text-xs font-bold tracking-wide text-[#F43F5E] uppercase transition-colors hover:bg-[#E11D48]/20 disabled:opacity-50"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>PARAR SERVIDOR</span>
                  </button>
                </div>
              )}

              {/* Convidar Amigo Block */}
              <div className="space-y-2.5 rounded-lg border border-white/[0.07] bg-[#090B0E] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0 text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                    CONVIDAR AMIGO
                  </span>

                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-flex min-w-0 items-center gap-1.5 rounded border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          activeInviteMethod === 'lan' ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
                        }`}
                      />
                      <span className="truncate">
                        {upnpBusy ? 'A abrir UPnP...' : activeInviteLabel}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void refreshNetworkStatus()}
                      title="Atualizar deteção de rede (UPnP / VPN)"
                      className="shrink-0 rounded p-1 text-slate-400 transition-colors hover:bg-[#141821] hover:text-white"
                    >
                      <RefreshCw className={`h-3 w-3 ${upnpBusy ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {inviteOptions.length > 1 && (
                  <div
                    role="tablist"
                    aria-label="Escolher método de ligação para convite"
                    className="flex items-center gap-1 rounded-lg border border-white/[0.07] bg-[#0F1218] p-1"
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
                          onClick={() => setSelectedInviteMethod(opt.method)}
                          className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition-colors ${
                            isSelected
                              ? 'bg-white font-bold text-[#090B0E]'
                              : 'font-medium text-slate-400 hover:bg-[#141821] hover:text-white'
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

                <CopyField
                  value={activeInviteAddress}
                  toastLabel={`IP da Sala (${activeInviteLabel})`}
                  compact
                  accent="slate"
                />

                <button
                  type="button"
                  onClick={() => void copyFriendInvite(activeInviteMethod)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#141821] px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1B212D]"
                >
                  <Share2 className="h-3.5 w-3.5 text-slate-300" />
                  <span>Copiar Convite (Discord / WhatsApp)</span>
                </button>

                {activeInviteMethod === 'lan' && (
                  <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                    <p className="text-[11px] leading-snug text-slate-400">
                      Apenas IP Local detetado. Para jogar fora de casa ativa UPnP ou usa Radmin
                      VPN:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={upnpBusy}
                        onClick={() => void setupUpnp(false)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#141821] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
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
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#141821] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
                      >
                        <span>Radmin VPN</span>
                        <ExternalLink className="h-3 w-3 text-slate-400" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Secondary BeamMP launch when stopped */}
              {!isServerRunning && (
                <button
                  type="button"
                  disabled={isBusy.launchingGame}
                  onClick={() => void launchBeamMP(`127.0.0.1:${activePort}`)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#141821] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1B212D] hover:text-white disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-current text-slate-300" />
                  <span>Entrar no Jogo (BeamMP)</span>
                </button>
              )}

              {/* Discreet Firewall Action */}
              <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px]">
                <span className="text-slate-500">Problemas de ligação?</span>
                <button
                  type="button"
                  disabled={firewallBusy}
                  onClick={() => void openFirewall()}
                  className="inline-flex items-center gap-1.5 font-medium text-slate-300 transition-colors hover:text-white disabled:opacity-50"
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
            </div>
          )}

          {/* TAB 2: JOIN (Entrar na Sala do Amigo) */}
          {dockMode === 'join' && (
            <div className="mt-4 space-y-4">
              <p className="text-xs leading-relaxed text-slate-400">
                Cola o convite do Discord/WhatsApp ou o IP:Porta — o endereço é extraído
                automaticamente.
              </p>

              <form onSubmit={handleJoinFriend} className="space-y-2.5">
                <div className="space-y-2">
                  <input
                    type="text"
                    value={friendAddress}
                    onPaste={handleAddressPaste}
                    onChange={(e) => handleAddressChange(e.target.value)}
                    placeholder="Cola o convite ou IP:Porta..."
                    className="telemetry-num w-full rounded-lg border border-white/10 bg-[#090B0E] px-3 py-2.5 text-xs text-[#F4F6F8] placeholder-slate-500 outline-none transition-colors focus:border-white/35"
                  />
                  <input
                    type="text"
                    value={friendLabel}
                    onChange={(e) => setFriendLabel(e.target.value)}
                    placeholder="Nome da sala (opcional)"
                    className="w-full rounded-lg border border-white/10 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F6F8] placeholder-slate-500 outline-none transition-colors focus:border-white/35"
                  />
                </div>

                {extractedNotice && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="telemetry-num truncate">{extractedNotice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isBusy.launchingGame}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-bold tracking-wide text-[#090B0E] uppercase transition-colors hover:bg-slate-200 disabled:opacity-50"
                >
                  {isBusy.launchingGame ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Globe className="h-4 w-4" />
                  )}
                  <span>COPIAR IP &amp; ABRIR BEAMMP</span>
                </button>
              </form>

              <div className="rounded-lg border border-white/[0.06] bg-[#090B0E] px-3 py-2 text-[11px] text-slate-400">
                <span className="font-medium text-slate-300">No BeamNG:</span> Mais... → Multiplayer
                → Direct Connect → Cola e clica Connect
              </div>

              {/* Recentes & Favoritos */}
              <div className="space-y-2 border-t border-white/[0.06] pt-3">
                <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                  <span>RECENTES &amp; FAVORITOS</span>
                  <span className="telemetry-num text-slate-500">{sortedRecent.length}</span>
                </div>

                {sortedRecent.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/10 bg-[#090B0E] px-3 py-4 text-center text-[11px] text-slate-500">
                    Sem servidores guardados. Liga-te a um IP acima para guardar automaticamente.
                  </div>
                ) : (
                  <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                    {sortedRecent.map((srv) => (
                      <div
                        key={srv.id}
                        className="group flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#090B0E] px-3 py-2 transition-colors hover:border-white/20"
                      >
                        <button
                          type="button"
                          onClick={() => void handleQuickJoinRecent(srv.address, srv.name)}
                          className="min-w-0 flex-1 text-left"
                          title="Copiar IP e abrir BeamMP"
                        >
                          <div className="truncate text-xs font-medium text-[#F4F6F8] group-hover:text-white">
                            {srv.name}
                          </div>
                          <div className="telemetry-num truncate text-[11px] text-slate-500">
                            {srv.address}
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleFavoriteServer(srv.id)}
                            title={srv.favorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
                            className={`rounded p-1 transition-colors ${
                              srv.favorite
                                ? 'text-amber-400 hover:bg-[#141821]'
                                : 'text-slate-500 hover:bg-[#141821] hover:text-amber-300'
                            }`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${srv.favorite ? 'fill-amber-400' : ''}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeRecentServer(srv.id)}
                            title="Remover da lista"
                            className="rounded p-1 text-slate-500 transition-colors hover:bg-[#141821] hover:text-[#F43F5E]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SOLO (Modo Solo / Treino) */}
          {dockMode === 'solo' && (
            <div className="mt-4 space-y-4">
              <p className="text-xs leading-relaxed text-slate-400">
                Sincroniza automaticamente o mod NoHesi para a pasta de mods e inicia o BeamNG para
                treino local.
              </p>

              {/* 4-Row Minimalist Spec Table */}
              <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.07] bg-[#090B0E] text-xs">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="text-slate-400">Mapa</span>
                  <span className="truncate font-medium text-[#F4F6F8]">{mapName}</span>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="text-slate-400">Tráfego</span>
                  <span className="telemetry-num font-medium text-[#F4F6F8]">
                    {localPerf.localMaxTraffic > 0 &&
                    localPerf.localMaxTraffic < config.nohesiSettings.trafficCount
                      ? `${localPerf.localMaxTraffic} carros (máx. PC)`
                      : `${config.nohesiSettings.trafficCount} carros`}{' '}
                    · {config.nohesiSettings.trafficSpeedKmh} km/h
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="text-slate-400">Carro Inicial</span>
                  <span className="truncate font-medium text-[#F4F6F8]">
                    {starterDisplayLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="text-slate-400">Motor Gráfico / Perfil</span>
                  <span className="telemetry-num truncate font-medium text-[#F4F6F8]">
                    {getPerfProfileShortLabel(localPerf.perfProfile)} · {localPerf.targetFps} FPS ·{' '}
                    {getGfxBackendShortLabel(localPerf.gfxBackend, localPerf.useVulkan)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={isBusy.launchingGame}
                onClick={() => void launchSolo()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-xs font-bold tracking-wide text-[#090B0E] uppercase transition-colors hover:bg-slate-200 disabled:opacity-50"
              >
                {isBusy.launchingGame ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Compass className="h-4 w-4" />
                )}
                <span>
                  {isBusy.launchingGame ? 'A PREPARAR BEAMNG...' : 'SINCRONIZAR & JOGAR SOLO'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-transparent px-4 py-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-[#141821] hover:text-white"
              >
                <span>Ajustar Tráfego, Carros &amp; FPS</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* 3. Conditional Compact Alert Bar (ONLY when something is missing) */}
      {hasMissingRequirements && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span className="truncate font-medium text-amber-100">
              Pendente: <span className="text-amber-300/90">{missingLabels.join(' · ')}</span>
            </span>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onlyServerMissing && (
              <button
                type="button"
                disabled={isBusy.downloadingBeamMP}
                onClick={() => void downloadBeamMPServer()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-[#090B0E] transition-colors hover:bg-slate-200 disabled:opacity-50"
              >
                {isBusy.downloadingBeamMP ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Download className="h-3 w-3" />
                )}
                <span>{isBusy.downloadingBeamMP ? 'A instalar...' : 'Instalar BeamMP Server'}</span>
              </button>
            )}

            {!pathsReady && !onlyServerMissing && (
              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${isBusy.syncing ? 'animate-spin' : ''}`} />
                <span>{isBusy.syncing ? 'A sincronizar...' : 'Sincronizar Mod'}</span>
              </button>
            )}

            {!authKeyReady && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25"
              >
                <KeyRound className="h-3 w-3" />
                <span>Configurar AuthKey</span>
              </button>
            )}

            {shutokoSelectedNotInstalled && (
              <button
                type="button"
                onClick={() => setMapHubOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25"
              >
                <FolderArchive className="h-3 w-3" />
                <span>Instalar Shutoko C1</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Integrated Shutoko C1 Map Hub & Manage Modal */}
      {mapHubOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setMapHubOpen(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl border border-white/10 bg-[#0F1218] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-[2px] bg-[#E11D48]" />
                  <span className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                    CENTRO DE MAPAS INTEGRADO
                  </span>
                </div>
                <h2 className="mt-1 text-base font-bold text-[#F4F6F8]">
                  Shutoko C1 / Mapas Custom
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setMapHubOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-[#141821] hover:text-white"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {shutokoInstalled ? (
              <div className="space-y-2 rounded-lg border border-white/[0.07] bg-[#090B0E] p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                    <span className="truncate font-semibold text-[#F4F6F8]">
                      {shutokoInstalled.title}
                    </span>
                  </div>
                  <span className="shrink-0 text-[10px] font-medium text-[#10B981]">Pronto</span>
                </div>
                <div className="telemetry-num truncate text-[11px] text-slate-400">
                  {shutokoSyncLabel} · {shutokoInstalled.zipName}
                </div>
                {config.nohesiSettings.mapId !== 'custom' && (
                  <button
                    type="button"
                    onClick={() => {
                      void selectMapPreset('custom', shutokoInstalled.levelPath);
                      setMapHubOpen(false);
                    }}
                    className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#090B0E] transition-colors hover:bg-slate-200"
                  >
                    <span>Ativar este mapa agora</span>
                  </button>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-white/[0.07] bg-[#090B0E] p-3.5 text-xs leading-relaxed text-slate-400">
                O Centro de Mapas abre dentro do próprio Launcher e instala automaticamente o{' '}
                <span className="text-slate-200">.zip</span> do Shutoko C1 no Servidor BeamMP e no
                Modo Solo.
              </p>
            )}

            {isShutokoBusy && (
              <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#090B0E] p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-[#F4F6F8]">
                    {mapInstallState.status === 'downloading'
                      ? 'A transferir Shutoko C1...'
                      : mapInstallState.status === 'installing'
                        ? 'A instalar Shutoko C1...'
                        : mapInstallState.message || 'A preparar instalação...'}
                  </span>
                  {mapInstallState.status === 'downloading' && (
                    <span className="telemetry-num shrink-0 text-[11px] text-slate-300">
                      {Math.round(mapInstallState.percent)}%
                    </span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141821]">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-200"
                    style={{
                      width:
                        mapInstallState.status === 'downloading' && mapInstallState.totalBytes > 0
                          ? `${Math.max(4, Math.min(100, mapInstallState.percent))}%`
                          : '35%',
                    }}
                  />
                </div>
                {mbProgress && (
                  <div className="telemetry-num text-[11px] text-slate-400">{mbProgress}</div>
                )}
              </div>
            )}

            {mapInstallState.status === 'error' && mapInstallState.error && (
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-xs text-amber-200">
                {mapInstallState.error}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                disabled={importingMap || isShutokoBusy}
                onClick={() => {
                  void autoInstallShutoko();
                  setMapHubOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-bold tracking-wide text-[#090B0E] uppercase transition-colors hover:bg-slate-200 disabled:opacity-50"
              >
                <Globe className="h-4 w-4" />
                <span>
                  {isShutokoBrowsingHub
                    ? 'MOSTRAR JANELA DO CENTRO DE MAPAS'
                    : 'ABRIR CENTRO DE MAPAS (1 CLIQUE)'}
                </span>
              </button>

              <button
                type="button"
                disabled={importingMap}
                onClick={() => {
                  void importMapZip();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#141821] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1B212D] disabled:opacity-50"
              >
                {importingMap ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderArchive className="h-3.5 w-3.5 text-slate-300" />
                )}
                <span>Importar ficheiro .zip manualmente</span>
              </button>

              {isShutokoActive && (
                <button
                  type="button"
                  onClick={() => void cancelMapInstall()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-4 py-2 text-xs font-semibold text-[#F43F5E] transition-colors hover:bg-[#E11D48]/20"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar Instalação</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
