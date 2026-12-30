import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Cpu,
  ExternalLink,
  FolderArchive,
  Gauge,
  Globe,
  KeyRound,
  Loader2,
  MapPin,
  Play,
  Radio,
  RefreshCw,
  Router,
  Server,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Terminal,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  getInviteMethodTone,
  resolveMapDisplayName,
  useAppStore,
} from '../store/useAppStore';
import { HERO_BANNER } from '../assets/banners';
import {
  BUILTIN_MAPS,
  detectActivePreset,
  getGameplayPreset,
  getGfxBackendLabel,
  getGfxBackendShortLabel,
  getPerfProfileShortLabel,
  getStarterVehicleLabel,
  STARTER_VEHICLES,
} from '../constants/presets';
import { StatusBadge } from '../components/StatusBadge';
import { GameplayPresetBar } from '../components/GameplayPresetBar';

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

export const HomeScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const networkStatus = useAppStore((s) => s.networkStatus);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const importingMap = useAppStore((s) => s.importingMap);
  const savingPerf = useAppStore((s) => s.savingPerf);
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
  const saveLocalPerformance = useAppStore((s) => s.saveLocalPerformance);
  const importMapZip = useAppStore((s) => s.importMapZip);
  const autoInstallShutoko = useAppStore((s) => s.autoInstallShutoko);
  const cancelMapInstall = useAppStore((s) => s.cancelMapInstall);
  const addRecentServer = useAppStore((s) => s.addRecentServer);
  const removeRecentServer = useAppStore((s) => s.removeRecentServer);
  const toggleFavoriteServer = useAppStore((s) => s.toggleFavoriteServer);
  const refreshNetworkStatus = useAppStore((s) => s.refreshNetworkStatus);
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const copyFriendInvite = useAppStore((s) => s.copyFriendInvite);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const addToast = useAppStore((s) => s.addToast);

  const [friendAddress, setFriendAddress] = useState('');
  const [friendLabel, setFriendLabel] = useState('');
  const [extractedNotice, setExtractedNotice] = useState<string | null>(null);

  const mapName = resolveMapDisplayName(config.nohesiSettings, installedMaps);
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

  const topScore = useMemo(() => {
    if (serverState.leaderboard.length === 0) return 0;
    return serverState.leaderboard.reduce(
      (max, entry) => Math.max(max, entry.bestScore, entry.score),
      0
    );
  }, [serverState.leaderboard]);

  const isServerRunning = serverState.status === 'running' || serverState.status === 'starting';
  const activePort = serverState.port || config.serverConfig.port;
  const inviteTone = getInviteMethodTone(networkStatus.bestMethod);
  const inviteMethodLabel =
    networkStatus.bestMethodLabel ||
    (networkStatus.bestMethod === 'upnp-public'
      ? 'Internet Direta (UPnP)'
      : networkStatus.bestMethod === 'radmin'
        ? 'Radmin VPN'
        : networkStatus.bestMethod === 'tailscale'
          ? 'Tailscale VPN'
          : networkStatus.bestMethod === 'zerotier'
            ? 'ZeroTier VPN'
            : 'Apenas Rede Local (LAN)');
  const inviteAddress =
    networkStatus.bestAddress || `${serverState.lanAddress || '127.0.0.1'}:${activePort}`;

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
  const showOnboarding = !pathsReady || !modReady || !authKeyReady;
  const onlyServerMissing =
    detection.beamngInstallDir.found &&
    detection.beamngUserDir.found &&
    detection.beammpLauncherExe.found &&
    !detection.beammpServerExe.found;

  const missingAlerts = useMemo(() => {
    const list: Array<{ id: string; text: string }> = [];
    if (!detection.beamngInstallDir.found) list.push({ id: 'beamng', text: 'BeamNG' });
    if (!detection.beamngUserDir.found) list.push({ id: 'beamngUser', text: 'Pasta Utilizador' });
    if (!detection.beammpLauncherExe.found) list.push({ id: 'launcher', text: 'BeamMP Client' });
    if (!detection.beammpServerExe.found) list.push({ id: 'server', text: 'BeamMP Server' });
    if (!config.serverConfig.authKey.trim()) list.push({ id: 'authkey', text: 'AuthKey' });
    return list;
  }, [detection, config.serverConfig.authKey]);

  const isKnownStarterModel = STARTER_VEHICLES.some(
    (v) => v.model === config.nohesiSettings.starterVehicleModel
  );
  const starterSelectValue = !config.nohesiSettings.starterVehicleEnabled
    ? '__off__'
    : config.nohesiSettings.starterVehicleModel || 'etkc';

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
    <div className="screen-enter mx-auto flex h-full max-w-[1340px] flex-col gap-4 overflow-y-auto px-6 py-4">
      {/* 1. Cinematic Night Highway Hero (~165px) */}
      <section className="relative min-h-[164px] shrink-0 overflow-hidden rounded-2xl border border-slate-400/20 bg-[#0A0D14] shadow-2xl shadow-black/60">
        <img
          src={HERO_BANNER}
          alt="NoHesi Night Highway"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-75"
        />
        {/* High-contrast legibility scrim */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07090E]/96 via-[#0A0D14]/82 to-[#07090E]/45" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090E]/90 via-transparent to-transparent" />
        {/* Animated highway light trail */}
        <div className="speed-line-bar pointer-events-none absolute right-0 bottom-0 left-0 h-[2px]" />

        <div className="relative flex flex-col justify-between gap-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-2.5 py-0.5 text-[10px] font-extrabold tracking-widest text-[#00E5FF] uppercase backdrop-blur-md">
                  <Zap className="h-3 w-3" />
                  NOHESI v2.0 · NIGHT HIGHWAY
                </span>
                <StatusBadge
                  label={
                    serverState.status === 'running'
                      ? 'Servidor Online'
                      : serverState.status === 'starting'
                        ? 'A Iniciar...'
                        : 'Servidor Offline'
                  }
                  tone={
                    serverState.status === 'running'
                      ? 'emerald'
                      : serverState.status === 'starting'
                        ? 'amber'
                        : 'slate'
                  }
                  pulse={serverState.status === 'running' || serverState.status === 'starting'}
                  size="xs"
                  onClick={() => setActiveTab('console')}
                  title="Abrir Consola do Servidor"
                />
              </div>

              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white drop-shadow-sm">
                Cortar Tráfego.{' '}
                <span className="bg-gradient-to-r from-[#00E5FF] via-[#A855F7] to-[#FF2E55] bg-clip-text text-transparent">
                  Sem Hesitar.
                </span>
              </h1>
              <p className="mt-0.5 max-w-2xl text-xs text-slate-300/90">
                Escolhe o mapa e o preset abaixo, cria a tua sala com UPnP automático ou entra na
                autoestrada com amigos em segundos.
              </p>
            </div>
          </div>

          {/* 4-Tile Live Session Stats Strip */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3 py-2 backdrop-blur-md">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <MapPin className="h-3 w-3 text-[#00E5FF]" />
                <span>Mapa Ativo</span>
              </div>
              <div className="mt-0.5 truncate text-xs font-bold text-slate-100">{mapName}</div>
            </div>

            <div className="rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3 py-2 backdrop-blur-md">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <Car className="h-3 w-3 text-[#A855F7]" />
                <span>Tráfego & Preset</span>
              </div>
              <div className="telemetry-num mt-0.5 truncate text-xs font-bold text-slate-100">
                {config.nohesiSettings.trafficCount}x @{config.nohesiSettings.trafficSpeedKmh}km/h{' '}
                <span className="text-[#00E5FF]">
                  · {activePreset ? activePreset.shortLabel : 'Custom'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3 py-2 backdrop-blur-md">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                {topScore > 0 ? (
                  <Trophy className="h-3 w-3 text-amber-400" />
                ) : (
                  <Users className="h-3 w-3 text-emerald-400" />
                )}
                <span>Jogadores / Recorde</span>
              </div>
              <div className="telemetry-num mt-0.5 truncate text-xs font-bold text-slate-100">
                {serverState.players.length}/{config.serverConfig.maxPlayers} jog.
                {topScore > 0 && (
                  <span className="text-amber-300">
                    {' '}
                    · {Math.round(topScore).toLocaleString('pt-PT')} pts
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3 py-2 backdrop-blur-md">
              <div className="flex items-center justify-between gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <Wifi
                    className={`h-3 w-3 ${
                      inviteTone === 'emerald'
                        ? 'text-emerald-400'
                        : inviteTone === 'cyan'
                          ? 'text-[#00E5FF]'
                          : 'text-amber-400'
                    }`}
                  />
                  <span>Rede / Convite</span>
                </span>
              </div>
              <div className="telemetry-num mt-0.5 truncate text-xs font-bold text-slate-100">
                {inviteMethodLabel}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick Highway Setup Deck */}
      <section className="glass-card shrink-0 space-y-3.5 rounded-2xl p-4">
        {/* 4 Visual Map Banner Cards */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              Escolher Autoestrada / Mapa
            </span>
            <span className="text-[10px] text-slate-500">
              West Coast · Itália · Circuito · Shutoko Tokyo C1 (.zip)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
            {BUILTIN_MAPS.map((map) => {
              const isSelected = config.nohesiSettings.mapId === map.id;
              const isShutokoCard = map.id === 'custom';
              const showShutokoActive = isShutokoCard && !shutokoInstalled && isShutokoActive;

              const ringClass =
                map.accent === 'cyan'
                  ? 'border-[#00E5FF] glow-cyan'
                  : map.accent === 'amber'
                    ? 'border-amber-400 shadow-[0_0_22px_-6px_rgba(245,158,11,0.45)]'
                    : map.accent === 'crimson'
                      ? 'border-[#FF2E55] glow-crimson'
                      : 'border-[#A855F7] glow-violet';

              const handleMapCardActivate = () => {
                if (isShutokoCard) {
                  if (shutokoInstalled) {
                    void selectMapPreset('custom', shutokoInstalled.levelPath);
                  } else if (isShutokoBrowsingHub || !isShutokoActive) {
                    void autoInstallShutoko();
                  }
                } else {
                  void selectMapPreset(map.id);
                }
              };

              const shutokoStageLabel =
                mapInstallState.status === 'downloading'
                  ? 'A Descarregar'
                  : mapInstallState.status === 'installing'
                    ? 'A Instalar'
                    : mapInstallState.status === 'resolving-url'
                      ? 'A Ligar...'
                      : 'A Procurar...';

              const mbProgress = formatDownloadedMb(
                mapInstallState.downloadedBytes,
                mapInstallState.totalBytes
              );

              const shutokoSyncLabel = shutokoInstalled
                ? shutokoInstalled.inServerClient && shutokoInstalled.inBeamngMods
                  ? 'Servidor + Solo OK'
                  : shutokoInstalled.inServerClient
                    ? 'Servidor OK'
                    : shutokoInstalled.inBeamngMods
                      ? 'Solo OK'
                      : shutokoInstalled.zipName
                : '';

              return (
                <div
                  key={map.id}
                  onClick={handleMapCardActivate}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleMapCardActivate();
                    }
                  }}
                  className={`group relative flex min-h-[124px] cursor-pointer flex-col justify-between overflow-hidden rounded-xl border p-3 text-left transition-all ${
                    isSelected || showShutokoActive
                      ? ringClass
                      : 'border-slate-400/15 hover:border-slate-300/35'
                  }`}
                >
                  <img
                    src={map.banner}
                    alt={map.label}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090E]/96 via-[#07090E]/62 to-[#07090E]/30" />

                  {/* Top Row Badges */}
                  <div className="relative flex items-center justify-between gap-1.5">
                    {isShutokoCard && shutokoInstalled ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/25 px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-emerald-200 uppercase shadow-[0_0_14px_-2px_rgba(16,185,129,0.75)] backdrop-blur-md">
                        <CheckCircle2 className="h-2.5 w-2.5 text-emerald-300" />
                        <span>{shutokoInstalled.isShutoko ? 'Shutoko Pronto' : 'Mapa Pronto'}</span>
                      </span>
                    ) : isShutokoCard && isShutokoBrowsingHub ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00E5FF]/65 bg-gradient-to-r from-[#A855F7]/35 to-[#00E5FF]/25 px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-[#F3E8FF] uppercase shadow-[0_0_14px_-2px_rgba(0,229,255,0.65)] backdrop-blur-md">
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00E5FF] opacity-80" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#C084FC]" />
                        </span>
                        <span>Centro de Mapas</span>
                      </span>
                    ) : isShutokoCard && isShutokoWatching ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A855F7]/70 bg-[#A855F7]/30 px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-[#F3E8FF] uppercase shadow-[0_0_14px_-2px_rgba(168,85,247,0.75)] backdrop-blur-md">
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C084FC] opacity-80" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#E9D5FF]" />
                        </span>
                        <span>Auto-Watch</span>
                      </span>
                    ) : isShutokoCard && isShutokoBusy ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#A855F7]/70 bg-[#A855F7]/30 px-2 py-0.5 text-[9px] font-extrabold tracking-wider text-[#F3E8FF] uppercase backdrop-blur-md">
                        <Loader2 className="h-2.5 w-2.5 animate-spin text-[#00E5FF]" />
                        <span>{shutokoStageLabel}</span>
                      </span>
                    ) : (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[9px] font-extrabold tracking-wider uppercase backdrop-blur-md ${
                          map.accent === 'cyan'
                            ? 'border-[#00E5FF]/45 bg-[#00E5FF]/20 text-[#00E5FF]'
                            : map.accent === 'amber'
                              ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                              : map.accent === 'crimson'
                                ? 'border-[#FF2E55]/45 bg-[#FF2E55]/20 text-[#FF8CA0]'
                                : 'border-[#A855F7]/45 bg-[#A855F7]/25 text-[#E9D5FF]'
                        }`}
                      >
                        {map.badge}
                      </span>
                    )}

                    <div className="flex items-center gap-1">
                      {isShutokoCard && shutokoInstalled && (
                        <button
                          type="button"
                          disabled={importingMap}
                          onClick={(e) => {
                            e.stopPropagation();
                            void importMapZip();
                          }}
                          title="Importar outro ficheiro .zip de mapa"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300/25 bg-[#07090E]/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-200 backdrop-blur-md transition-colors hover:border-[#A855F7] hover:text-[#C084FC]"
                        >
                          {importingMap ? (
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          ) : (
                            <FolderArchive className="h-2.5 w-2.5" />
                          )}
                          <span>.zip</span>
                        </button>
                      )}
                      {isShutokoCard && !shutokoInstalled && isShutokoBusy && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void cancelMapInstall();
                          }}
                          title="Cancelar instalação do Shutoko"
                          className="inline-flex items-center gap-1 rounded-md border border-[#FF2E55]/45 bg-[#07090E]/85 px-1.5 py-0.5 text-[9px] font-bold text-[#FF8CA0] backdrop-blur-md transition-colors hover:bg-[#FF2E55]/25"
                        >
                          <X className="h-2.5 w-2.5" />
                          <span>Cancelar</span>
                        </button>
                      )}
                      {isSelected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#00E5FF] text-[#07090E] shadow-md shadow-[#00E5FF]/50">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom Title / Shutoko Auto-Install States */}
                  <div className="relative mt-2">
                    {isShutokoCard && !shutokoInstalled && isShutokoBusy ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11px] font-extrabold text-white drop-shadow">
                            {mapInstallState.status === 'downloading'
                              ? 'A transferir Shutoko...'
                              : mapInstallState.status === 'installing'
                                ? 'A instalar Shutoko...'
                                : mapInstallState.message || 'A preparar Shutoko...'}
                          </span>
                          {mapInstallState.status === 'downloading' && (
                            <span className="telemetry-num shrink-0 text-[10px] font-bold text-[#00E5FF]">
                              {Math.round(mapInstallState.percent)}%
                            </span>
                          )}
                        </div>

                        {/* Glowing violet-to-cyan progress bar */}
                        <div className="h-2 w-full overflow-hidden rounded-full border border-[#A855F7]/40 bg-[#07090E]/90">
                          {mapInstallState.status === 'downloading' &&
                          mapInstallState.totalBytes > 0 ? (
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#A855F7] via-[#C084FC] to-[#00E5FF] shadow-[0_0_12px_rgba(0,229,255,0.7)] transition-all duration-200"
                              style={{
                                width: `${Math.max(4, Math.min(100, mapInstallState.percent))}%`,
                              }}
                            />
                          ) : (
                            <div className="speed-line-bar h-full w-full opacity-95" />
                          )}
                        </div>

                        <div className="telemetry-num truncate text-[10px] text-slate-300/90">
                          {mapInstallState.status === 'downloading' && mbProgress
                            ? mbProgress
                            : mapInstallState.message || 'A verificar Transferências e links...'}
                        </div>
                      </div>
                    ) : isShutokoCard && !shutokoInstalled && isShutokoBrowsingHub ? (
                      <div className="space-y-1.5 rounded-lg border border-[#A855F7]/55 bg-gradient-to-r from-[#A855F7]/20 via-[#07090E]/90 to-[#00E5FF]/15 p-2 shadow-[0_0_16px_-4px_rgba(0,229,255,0.45)] backdrop-blur-md">
                        <div className="flex items-center gap-1.5">
                          <span className="relative flex h-2 w-2 shrink-0">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00E5FF] opacity-80" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#C084FC]" />
                          </span>
                          <span className="truncate text-[11px] font-extrabold text-white drop-shadow">
                            Centro de Mapas aberto
                          </span>
                        </div>
                        <div className="line-clamp-2 text-[10px] leading-snug text-slate-200/90">
                          Clica no download na janela — instala sozinho no Servidor + BeamNG!
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void autoInstallShutoko();
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#00E5FF]/55 bg-gradient-to-r from-[#A855F7]/40 to-[#00E5FF]/30 px-2 py-1 text-[10px] font-bold text-white backdrop-blur-md transition-all hover:brightness-115"
                          >
                            <Globe className="h-2.5 w-2.5 shrink-0 text-[#00E5FF]" />
                            <span className="truncate">Mostrar Janela</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void cancelMapInstall();
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#FF2E55]/45 bg-[#FF2E55]/15 px-2 py-1 text-[10px] font-bold text-[#FF8CA0] backdrop-blur-md transition-colors hover:bg-[#FF2E55]/25"
                          >
                            <X className="h-2.5 w-2.5" />
                            <span>Cancelar</span>
                          </button>
                        </div>
                      </div>
                    ) : isShutokoCard && !shutokoInstalled && isShutokoWatching ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#C084FC] shadow-[0_0_10px_rgba(168,85,247,0.9)]" />
                          <span className="truncate text-[11px] font-extrabold text-[#F3E8FF] drop-shadow">
                            A aguardar download em Transferências...
                          </span>
                        </div>
                        <div className="truncate text-[10px] text-slate-300/90">
                          Mal termine no browser, instala sozinho!
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            disabled={importingMap}
                            onClick={(e) => {
                              e.stopPropagation();
                              void importMapZip();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300/25 bg-[#07090E]/85 px-2 py-1 text-[10px] font-semibold text-slate-200 backdrop-blur-md transition-colors hover:border-[#00E5FF]/60 hover:text-[#00E5FF] disabled:opacity-50"
                          >
                            {importingMap ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            ) : (
                              <FolderArchive className="h-2.5 w-2.5" />
                            )}
                            <span>Escolher .zip</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void cancelMapInstall();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#FF2E55]/45 bg-[#FF2E55]/15 px-2 py-1 text-[10px] font-bold text-[#FF8CA0] backdrop-blur-md transition-colors hover:bg-[#FF2E55]/25"
                          >
                            <X className="h-2.5 w-2.5" />
                            <span>Cancelar</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="truncate text-xs font-extrabold text-white drop-shadow">
                          {isShutokoCard && shutokoInstalled ? shutokoInstalled.title : map.label}
                        </div>
                        <div className="flex items-center gap-1.5 truncate text-[10px] text-slate-300/90">
                          {isShutokoCard && shutokoInstalled ? (
                            <>
                              <span className="truncate font-semibold text-emerald-300">
                                {shutokoSyncLabel}
                              </span>
                              <span className="text-slate-500">·</span>
                              <span className="telemetry-num truncate text-slate-400">
                                {shutokoInstalled.zipName}
                              </span>
                            </>
                          ) : isShutokoCard ? (
                            <span className="truncate text-[#E9D5FF]/90">
                              Abre dentro do Launcher · Sem sair da app
                            </span>
                          ) : (
                            <span className="truncate">{map.subtitle}</span>
                          )}
                        </div>

                        {isShutokoCard &&
                          !shutokoInstalled &&
                          mapInstallState.status === 'error' &&
                          mapInstallState.error && (
                            <div
                              title={mapInstallState.error}
                              className="mt-1 truncate text-[10px] font-medium text-[#FF8CA0]"
                            >
                              {mapInstallState.error}
                            </div>
                          )}

                        {isShutokoCard && !shutokoInstalled && (
                          <div className="mt-2 flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={importingMap}
                              onClick={(e) => {
                                e.stopPropagation();
                                void autoInstallShutoko();
                              }}
                              title="Abre o Centro de Mapas integrado dentro do Launcher (zero Chrome/Edge) e instala o Shutoko automaticamente"
                              className="cta-shimmer inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#A855F7] to-[#7E22CE] px-2.5 py-1.5 text-[10px] font-extrabold text-white shadow-md shadow-[#A855F7]/35 transition-all hover:brightness-110 disabled:opacity-50"
                            >
                              <Sparkles className="h-3 w-3 shrink-0" />
                              <span className="truncate">Instalar Shutoko (1 Clique)</span>
                            </button>

                            <button
                              type="button"
                              disabled={importingMap}
                              onClick={(e) => {
                                e.stopPropagation();
                                void importMapZip();
                              }}
                              title="Escolher ficheiro .zip do Shutoko manualmente"
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300/25 bg-[#07090E]/85 px-2 py-1.5 text-[10px] font-bold text-slate-200 backdrop-blur-md transition-colors hover:border-[#00E5FF]/55 hover:text-[#00E5FF] disabled:opacity-50"
                            >
                              {importingMap ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <FolderArchive className="h-3 w-3" />
                              )}
                              <span>.zip</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4-Pill 1-Click Gameplay Preset Bar */}
        <GameplayPresetBar
          activePresetId={activePresetId}
          onSelect={(presetId) => {
            void applyGameplayPreset(presetId);
          }}
          disabled={isBusy.saving}
          compact
        />

        {/* Compact Quick Bar: Starter Vehicle + Vulkan + Auto-FPS */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3 py-2">
          {/* Starter Vehicle Quick Dropdown */}
          <div className="flex min-w-[230px] flex-1 items-center gap-2">
            <Car className="h-4 w-4 shrink-0 text-[#00E5FF]" />
            <label
              htmlFor="home-starter-car"
              className="shrink-0 text-[11px] font-semibold text-slate-300"
            >
              Carro Inicial da Sala:
            </label>
            <select
              id="home-starter-car"
              value={starterSelectValue}
              onChange={(e) => handleStarterSelectChange(e.target.value)}
              className="max-w-[230px] flex-1 cursor-pointer rounded-lg border border-slate-400/20 bg-[#101521] px-2.5 py-1 text-xs font-semibold text-slate-100 outline-none focus:border-[#00E5FF]"
            >
              <option value="__off__">Desativado (Carro livre)</option>
              {STARTER_VEHICLES.map((veh) => (
                <option key={veh.model} value={veh.model}>
                  {veh.label} ({veh.tag})
                </option>
              ))}
              {config.nohesiSettings.starterVehicleEnabled && !isKnownStarterModel && (
                <option value={config.nohesiSettings.starterVehicleModel}>
                  {getStarterVehicleLabel(config.nohesiSettings.starterVehicleModel)}
                </option>
              )}
            </select>
          </div>

          {/* Local Performance Quick Pills (Renderer & Auto-FPS) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingPerf}
              onClick={() => {
                const order = ['auto', 'd3d12', 'vulkan', 'dx11'] as const;
                const current = localPerf.gfxBackend || (localPerf.useVulkan ? 'vulkan' : 'auto');
                const idx = order.indexOf(current);
                const next = order[(idx + 1) % order.length];
                void saveLocalPerformance({ gfxBackend: next, useVulkan: next === 'vulkan' });
              }}
              title="Alternar Motor Gráfico (Auto / DirectX 12 / Vulkan / DirectX 11)"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all disabled:opacity-50 ${
                localPerf.gfxBackend === 'vulkan' || localPerf.gfxBackend === 'd3d12'
                  ? 'border-[#A855F7]/70 bg-[#A855F7]/20 text-[#E9D5FF] shadow-sm shadow-[#A855F7]/25'
                  : 'border-slate-400/20 bg-[#101521] text-slate-300 hover:border-[#A855F7]/45 hover:text-[#C084FC]'
              }`}
            >
              <Zap
                className={`h-3.5 w-3.5 ${
                  localPerf.gfxBackend === 'vulkan' || localPerf.gfxBackend === 'd3d12'
                    ? 'text-[#C084FC]'
                    : 'text-slate-400'
                }`}
              />
              <span>
                Motor: {getGfxBackendShortLabel(localPerf.gfxBackend, localPerf.useVulkan)}
              </span>
            </button>

            <button
              type="button"
              disabled={savingPerf}
              onClick={() =>
                saveLocalPerformance({ adaptiveFpsEnabled: !localPerf.adaptiveFpsEnabled })
              }
              title="Modo Adaptativo de FPS para o teu PC (nunca afeta amigos)"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all disabled:opacity-50 ${
                localPerf.adaptiveFpsEnabled
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-400/20 bg-[#101521] text-slate-400 hover:border-emerald-500/40 hover:text-emerald-300'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>
                {getPerfProfileShortLabel(localPerf.perfProfile)} ·{' '}
                {localPerf.adaptiveFpsEnabled ? `${localPerf.targetFps} FPS` : 'Fixo'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-400/15 bg-[#101521]/80 px-2 py-1.5 text-[11px] font-medium text-slate-400 transition-colors hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
              title="Abrir todas as definições de Performance & Mapas"
            >
              <span>Mais</span>
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. Three Glassmorphic Primary Interactive Mode Cards */}
      <section className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Card 1: Criar Sala & Convidar Amigos */}
        <article
          className={`glass-card relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 transition-all ${
            isServerRunning
              ? 'border-emerald-500/55 animate-border-glow-emerald'
              : 'hover:border-[#00E5FF]/45'
          }`}
        >
          <div
            className={`pointer-events-none absolute top-0 right-0 left-0 h-[2px] ${
              isServerRunning
                ? 'bg-gradient-to-r from-emerald-400 via-[#00E5FF] to-emerald-400'
                : 'bg-gradient-to-r from-transparent via-[#00E5FF]/75 to-transparent'
            }`}
          />

          <div>
            <div className="flex items-start justify-between gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                  isServerRunning
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-400'
                    : 'border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]'
                }`}
              >
                <Server className="h-5 w-5" />
              </div>
              <div className="flex items-center gap-1.5">
                <StatusBadge
                  label={isServerRunning ? 'Sala Online' : '1-Clique'}
                  tone={isServerRunning ? 'emerald' : 'cyan'}
                  size="xs"
                  pulse={isServerRunning}
                />
                {isServerRunning && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('console')}
                    title="Abrir Consola & Ranking"
                    className="inline-flex items-center gap-1 rounded-full border border-slate-400/20 bg-[#171E2F] px-2 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF]"
                  >
                    <Terminal className="h-3 w-3" />
                    <span>Consola</span>
                  </button>
                )}
              </div>
            </div>

            <h2 className="mt-3.5 text-base font-bold text-slate-50">
              Criar Sala &amp; Convidar Amigos
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Cria a sala com 1 clique — o mod sincroniza e a porta abre automaticamente via UPnP.
            </p>

            {/* Primary 1-Click Start / Active Status */}
            <div className="mt-3.5">
              {!isServerRunning ? (
                <button
                  type="button"
                  disabled={isBusy.serverAction}
                  onClick={() => startServer(false)}
                  className="cta-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#22D3EE] px-4 py-3 text-xs font-extrabold text-[#07090E] shadow-lg shadow-[#00E5FF]/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBusy.serverAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Radio className="h-4 w-4" />
                  )}
                  <span>
                    {isBusy.serverAction ? 'A criar sala NoHesi...' : 'Criar Sala NoHesi'}
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                      <span className="truncate">{config.serverConfig.name}</span>
                    </div>
                    <div className="telemetry-num text-[10px] text-emerald-200/75">
                      Porta {activePort} · {serverState.players.length}/
                      {config.serverConfig.maxPlayers} jog.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy.serverAction}
                    onClick={() => stopServer()}
                    title="Parar servidor"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#FF2E55]/45 bg-[#FF2E55]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#FF5C7A] transition-colors hover:bg-[#FF2E55]/25 disabled:opacity-50"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>Parar</span>
                  </button>
                </div>
              )}
            </div>

            {/* Convidar Amigo Box */}
            <div
              className={`mt-3.5 rounded-xl border p-3 transition-all ${
                isServerRunning
                  ? 'border-[#00E5FF]/45 bg-[#07090E]/90 shadow-md shadow-[#00E5FF]/10'
                  : 'border-slate-400/15 bg-[#07090E]/75'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Convidar Amigo
                </span>
                <StatusBadge
                  label={upnpBusy ? 'A abrir UPnP...' : inviteMethodLabel}
                  tone={upnpBusy ? 'cyan' : inviteTone}
                  pulse={upnpBusy || (isServerRunning && inviteTone !== 'amber')}
                  size="xs"
                />
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#101521] px-2.5 py-2">
                <div className="telemetry-num selectable truncate text-xs font-bold text-slate-100">
                  {inviteAddress}
                </div>
                <button
                  type="button"
                  onClick={() => refreshNetworkStatus()}
                  title="Atualizar deteção de rede (UPnP / VPN)"
                  className="rounded p-1 text-slate-400 transition-colors hover:bg-[#171E2F] hover:text-[#00E5FF]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${upnpBusy ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="mt-2.5 space-y-2">
                <button
                  type="button"
                  onClick={() => copyFriendInvite()}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all ${
                    isServerRunning
                      ? 'cta-shimmer bg-emerald-400 text-[#07090E] shadow-lg shadow-emerald-400/20 hover:bg-emerald-300'
                      : 'border border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25'
                  }`}
                >
                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Copiar Convite para o Colega (Discord/WhatsApp)</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy.launchingGame}
                  onClick={() => launchBeamMP(`127.0.0.1:${activePort}`)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-400/20 bg-[#171E2F]/90 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>
                    Entrar no Jogo (BeamMP ·{' '}
                    {getGfxBackendShortLabel(localPerf.gfxBackend, localPerf.useVulkan)})
                  </span>
                </button>
              </div>

              {/* Compact helper if only LAN is detected */}
              {networkStatus.bestMethod === 'lan' ? (
                <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/8 p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
                    <Wifi className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>Queres que o teu colega entre de fora de casa?</span>
                  </div>

                  <div className="mt-2 space-y-1.5">
                    <button
                      type="button"
                      disabled={upnpBusy}
                      onClick={() => setupUpnp(false)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/14 px-2.5 py-1.5 text-[11px] font-bold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/24 disabled:opacity-50"
                    >
                      {upnpBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Router className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {upnpBusy
                          ? 'A abrir porta no router...'
                          : 'Abrir Porta Automaticamente (UPnP)'}
                      </span>
                    </button>

                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
                      <button
                        type="button"
                        onClick={() => openExternalUrl('https://www.radmin-vpn.com/')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-400/20 bg-[#171E2F] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF] sm:col-span-3"
                      >
                        <span>Instalar Radmin VPN (Mais Fácil)</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </button>

                      <button
                        type="button"
                        disabled={firewallBusy}
                        onClick={() => openFirewall()}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 sm:col-span-2 ${
                          networkStatus.firewallRuleAdded
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                            : 'border-slate-400/20 bg-[#171E2F] text-slate-300 hover:border-amber-400/45 hover:text-amber-200'
                        }`}
                      >
                        {firewallBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3 w-3 shrink-0" />
                        )}
                        <span>
                          {networkStatus.firewallRuleAdded ? 'Firewall OK' : 'Liberar Firewall'}
                        </span>
                      </button>
                    </div>

                    <p className="text-[10px] leading-snug text-amber-100/75">
                      Entrem na mesma sala do Radmin VPN e o IP aparece aqui sozinho!
                    </p>
                  </div>
                </div>
              ) : (
                !networkStatus.firewallRuleAdded && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#101521]/90 px-2.5 py-1.5">
                    <span className="text-[10px] text-slate-400">
                      Colega não consegue ligar?
                    </span>
                    <button
                      type="button"
                      disabled={firewallBusy}
                      onClick={() => openFirewall()}
                      className="inline-flex items-center gap-1 rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-2 py-1 text-[10px] font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/22 disabled:opacity-50"
                    >
                      {firewallBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3 w-3" />
                      )}
                      <span>Liberar Firewall</span>
                    </button>
                  </div>
                )
              )}
            </div>
          </div>
        </article>

        {/* Card 2: Entrar na Sala do Amigo (Join Friend) */}
        <article className="glass-card relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 transition-colors hover:border-[#FF2E55]/45">
          <div className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-gradient-to-r from-transparent via-[#FF2E55]/80 to-transparent" />

          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#FF2E55]/40 bg-[#FF2E55]/15 text-[#FF5C7A]">
                <UserPlus className="h-5 w-5" />
              </div>
              <StatusBadge label="Direct Connect" tone="crimson" size="xs" />
            </div>

            <h2 className="mt-3.5 text-base font-bold text-slate-50">Entrar na Sala do Amigo</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Cola a mensagem inteira do convite (Discord/WhatsApp) ou o IP:Porta — o endereço é
              extraído sozinho!
            </p>

            {/* Reassurance Badge */}
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>O tráfego e o Mod NoHesi arrancam sozinhos ao entrar!</span>
            </div>

            <form onSubmit={handleJoinFriend} className="mt-3.5 space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                <input
                  type="text"
                  value={friendAddress}
                  onPaste={handleAddressPaste}
                  onChange={(e) => handleAddressChange(e.target.value)}
                  placeholder="Cola o convite ou IP:Porta..."
                  className="telemetry-num rounded-lg border border-slate-400/20 bg-[#07090E]/90 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF] sm:col-span-3"
                />
                <input
                  type="text"
                  value={friendLabel}
                  onChange={(e) => setFriendLabel(e.target.value)}
                  placeholder="Nome (opcional)"
                  className="rounded-lg border border-slate-400/20 bg-[#07090E]/90 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF] sm:col-span-2"
                />
              </div>

              {extractedNotice && (
                <div className="flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#00E5FF]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="telemetry-num truncate">{extractedNotice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy.launchingGame}
                className="cta-shimmer flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF2E55] to-[#E11D48] px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-[#FF2E55]/25 transition-all hover:brightness-110 disabled:opacity-50"
              >
                <Globe className="h-4 w-4" />
                <span>Copiar IP &amp; Abrir BeamMP</span>
              </button>
            </form>

            {/* Micro-guide matching BeamNG v0.41 Portuguese menus */}
            <div className="mt-3 rounded-lg border border-slate-400/15 bg-[#07090E]/75 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
              <span className="font-semibold text-[#00E5FF]">No BeamNG:</span>{' '}
              <span className="font-medium text-slate-200">
                Mais... → Multiplayer → Direct Connect → Cola e clica Connect
              </span>
            </div>
          </div>

          {/* Recent / Favorite Friend Servers */}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              <span>Servidores Recentes &amp; Favoritos</span>
              <span className="telemetry-num text-slate-500">{sortedRecent.length}</span>
            </div>

            {sortedRecent.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-400/20 bg-[#07090E]/55 px-3 py-4 text-center text-[11px] text-slate-500">
                Ainda sem servidores guardados. Introduz um IP acima para guardar automaticamente.
              </div>
            ) : (
              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {sortedRecent.map((srv) => (
                  <div
                    key={srv.id}
                    className="group flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#07090E]/80 px-2.5 py-2 transition-colors hover:border-[#00E5FF]/45"
                  >
                    <button
                      type="button"
                      onClick={() => handleQuickJoinRecent(srv.address, srv.name)}
                      className="min-w-0 flex-1 text-left"
                      title="Copiar IP e abrir BeamMP"
                    >
                      <div className="truncate text-xs font-semibold text-slate-200 group-hover:text-[#00E5FF]">
                        {srv.name}
                      </div>
                      <div className="telemetry-num truncate text-[11px] text-slate-500">
                        {srv.address}
                      </div>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleFavoriteServer(srv.id)}
                        title={srv.favorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
                        className={`rounded p-1 transition-colors ${
                          srv.favorite
                            ? 'text-amber-400 hover:bg-amber-500/15'
                            : 'text-slate-500 hover:bg-[#171E2F] hover:text-amber-300'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${srv.favorite ? 'fill-amber-400' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecentServer(srv.id)}
                        title="Remover da lista"
                        className="rounded p-1 text-slate-500 transition-colors hover:bg-[#FF2E55]/15 hover:text-[#FF5C7A]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Card 3: Modo Solo (Treino) */}
        <article className="glass-card relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 transition-colors hover:border-emerald-400/45">
          <div className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/80 to-transparent" />

          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/12 text-emerald-400">
                <Compass className="h-5 w-5" />
              </div>
              <StatusBadge
                label={modStatus.beamngSoloZip.exists ? 'Mod Pronto' : 'Sincroniza Auto'}
                tone={modStatus.beamngSoloZip.exists ? 'emerald' : 'amber'}
                size="xs"
              />
            </div>

            <h2 className="mt-3.5 text-base font-bold text-slate-50">Modo Solo (Treino)</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Sincroniza automaticamente o <code className="text-slate-300">NoHesi.zip</code> para a
              pasta de mods do BeamNG e abre o jogo diretamente para treinar combos.
            </p>

            <div className="mt-4 space-y-2 rounded-xl border border-slate-400/15 bg-[#07090E]/75 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Vel. Mínima Pontuação</span>
                <span className="telemetry-num font-semibold text-slate-100">
                  {config.nohesiSettings.minScoreSpeedKmh} km/h
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Near-Miss / Close-Call</span>
                <span className="telemetry-num font-semibold text-[#00E5FF]">
                  {config.nohesiSettings.nearMissDistanceM.toFixed(1)}m /{' '}
                  {config.nohesiSettings.closeCallDistanceM.toFixed(1)}m
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Decay do Combo</span>
                <span className="telemetry-num font-semibold text-slate-100">
                  {config.nohesiSettings.multiplierDecaySec.toFixed(1)}s
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Colisão Reseta Combo</span>
                <span
                  className={`font-semibold ${
                    config.nohesiSettings.crashResetsCombo ? 'text-[#FF5C7A]' : 'text-emerald-400'
                  }`}
                >
                  {config.nohesiSettings.crashResetsCombo ? 'Sim' : 'Não'}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-400/10 pt-2">
                <span className="text-slate-400">Motor Gráfico Local</span>
                <span
                  className={`telemetry-num font-semibold ${
                    localPerf.gfxBackend === 'vulkan' || localPerf.gfxBackend === 'd3d12'
                      ? 'text-[#C084FC]'
                      : 'text-slate-200'
                  }`}
                >
                  {getGfxBackendLabel(localPerf.gfxBackend, localPerf.useVulkan)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <button
              type="button"
              disabled={isBusy.launchingGame}
              onClick={() => launchSolo()}
              className="cta-shimmer flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/18 px-4 py-2.5 text-xs font-bold text-emerald-300 shadow-lg shadow-emerald-500/15 transition-all hover:bg-emerald-500/28 disabled:opacity-50"
            >
              <Gauge className="h-4 w-4" />
              <span>
                {isBusy.launchingGame ? 'A preparar BeamNG...' : 'Sincronizar & Jogar Solo'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#171E2F]/80 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
            >
              <span>Ajustar Tráfego, Carros &amp; FPS</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </article>
      </section>

      {/* 4. Upgraded Glass Onboarding / System Ready Strip */}
      {showOnboarding ? (
        <section className="glass-card rounded-2xl border-amber-500/35 bg-gradient-to-r from-amber-500/10 via-[#101521]/85 to-[#101521]/85 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="text-xs font-bold text-amber-100">
                Guia Rápido de Primeira Execução — 3 Passos Simples
              </span>
            </div>
            {missingAlerts.length > 0 && (
              <span className="text-[11px] text-amber-200/80">
                {missingAlerts.length} pendência{missingAlerts.length > 1 ? 's' : ''} por concluir
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {/* Step 1: Caminhos & BeamMP */}
            <div
              className={`flex flex-col justify-between rounded-xl border p-3 ${
                pathsReady
                  ? 'border-emerald-500/30 bg-emerald-500/8'
                  : 'border-amber-400/35 bg-[#07090E]/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        pathsReady
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-[#00E5FF]/20 text-[#00E5FF]'
                      }`}
                    >
                      1
                    </span>
                    <span className="text-xs font-bold text-slate-100">
                      Configurar Caminhos / BeamMP
                    </span>
                  </div>
                  {pathsReady && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {pathsReady
                    ? 'BeamNG.drive, BeamMP Client e BeamMP-Server detetados.'
                    : onlyServerMissing
                      ? 'Falta apenas o BeamMP-Server.exe — instala automaticamente com 1 clique!'
                      : 'Deteta o BeamNG/BeamMP e instala o BeamMP-Server automaticamente em Setup.'}
                </p>
              </div>

              {!pathsReady && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {onlyServerMissing && (
                    <button
                      type="button"
                      disabled={isBusy.downloadingBeamMP}
                      onClick={() => downloadBeamMPServer()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-2.5 py-1.5 text-[11px] font-bold text-[#07090E] transition-colors hover:bg-[#33ECFF] disabled:opacity-50"
                    >
                      {isBusy.downloadingBeamMP ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isBusy.downloadingBeamMP ? 'A instalar...' : 'Instalar BeamMP (1 Clique)'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('setup')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/30"
                  >
                    <Wrench className="h-3 w-3" />
                    <span>Abrir Setup &amp; Mod</span>
                  </button>
                </div>
              )}
            </div>

            {/* Step 2: Sincronizar Mod */}
            <div
              className={`flex flex-col justify-between rounded-xl border p-3 ${
                modReady
                  ? 'border-emerald-500/30 bg-emerald-500/8'
                  : 'border-slate-400/15 bg-[#07090E]/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        modReady
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-[#00E5FF]/20 text-[#00E5FF]'
                      }`}
                    >
                      2
                    </span>
                    <span className="text-xs font-bold text-slate-100">Sincronizar Mod NoHesi</span>
                  </div>
                  {modReady && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {modReady
                    ? 'NoHesi.zip e plugin do servidor prontos e sincronizados.'
                    : 'Instala automaticamente o HUD, Speedo, pontuação Near-Miss e tráfego no jogo e servidor.'}
                </p>
              </div>

              {!modReady && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    disabled={isBusy.syncing}
                    onClick={() => syncMod()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/45 bg-[#00E5FF]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/25 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${isBusy.syncing ? 'animate-spin' : ''}`} />
                    <span>{isBusy.syncing ? 'A sincronizar...' : 'Sincronizar Mod (1 Clique)'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Step 3: Jogar! */}
            <div
              className={`flex flex-col justify-between rounded-xl border p-3 ${
                pathsReady && modReady && authKeyReady
                  ? 'border-emerald-500/30 bg-emerald-500/8'
                  : 'border-slate-400/15 bg-[#07090E]/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        pathsReady && modReady
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-[#FF2E55]/20 text-[#FF5C7A]'
                      }`}
                    >
                      3
                    </span>
                    <span className="text-xs font-bold text-slate-100">Jogar!</span>
                  </div>
                  {pathsReady && modReady && authKeyReady && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  )}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {!authKeyReady
                    ? 'Já podes jogar em Modo Solo ou Entrar em Amigo! Para fazer Host, cola a AuthKey gratuita.'
                    : 'Escolhe Host Servidor, Entrar em Amigo ou Modo Solo acima e acelera!'}
                </p>
              </div>

              {!authKeyReady && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/22"
                  >
                    <KeyRound className="h-3 w-3" />
                    <span>Configurar AuthKey</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl border-emerald-500/30 bg-emerald-500/[0.07] px-4 py-2.5 text-xs text-emerald-300">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/80" />
            <span className="font-medium">
              Sistema pronto: BeamNG, BeamMP Cliente/Servidor, Mod v2.0 e AuthKey configurados.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300/90 hover:text-emerald-200"
          >
            <span>Ver detalhes em Setup</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </section>
      )}
    </div>
  );
};
