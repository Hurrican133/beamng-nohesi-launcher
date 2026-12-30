import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ChevronRight,
  Compass,
  ExternalLink,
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
  UserPlus,
  Users,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  getInviteMethodTone,
  resolveMapDisplayName,
  useAppStore,
} from '../store/useAppStore';
import { StatusBadge } from '../components/StatusBadge';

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

export const HomeScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const networkStatus = useAppStore((s) => s.networkStatus);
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

  const mapName = resolveMapDisplayName(config.nohesiSettings);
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
  const inviteAddress = networkStatus.bestAddress || `${serverState.lanAddress || '127.0.0.1'}:${activePort}`;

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
    const list: Array<{ id: string; text: string; target: 'setup' | 'settings'; action: string }> = [];
    if (!detection.beamngInstallDir.found) {
      list.push({
        id: 'beamng',
        text: 'Instalação do BeamNG.drive não detetada',
        target: 'setup',
        action: 'Configurar em Setup',
      });
    }
    if (!detection.beamngUserDir.found) {
      list.push({
        id: 'beamngUser',
        text: 'Pasta de Utilizador BeamNG em falta',
        target: 'setup',
        action: 'Configurar em Setup',
      });
    }
    if (!detection.beammpLauncherExe.found) {
      list.push({
        id: 'launcher',
        text: 'BeamMP-Launcher.exe em falta',
        target: 'setup',
        action: 'Configurar em Setup',
      });
    }
    if (!detection.beammpServerExe.found) {
      list.push({
        id: 'server',
        text: 'BeamMP-Server.exe em falta (instala com 1 clique em Setup)',
        target: 'setup',
        action: 'Instalar em Setup',
      });
    }
    if (!config.serverConfig.authKey.trim()) {
      list.push({
        id: 'authkey',
        text: 'BeamMP AuthKey vazia (necessária apenas para alojar servidor)',
        target: 'settings',
        action: 'Definir AuthKey',
      });
    }
    return list;
  }, [detection, config.serverConfig.authKey]);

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
    <div className="mx-auto flex h-full max-w-[1320px] flex-col gap-5 overflow-y-auto px-6 py-5">
      {/* Hero Telemetry Header */}
      <section className="relative overflow-hidden rounded-2xl border border-[#242C3D] bg-gradient-to-r from-[#12161F] via-[#151B27] to-[#12161F] p-5 shadow-xl shadow-black/40">
        <div className="pointer-events-none absolute -top-20 -right-12 h-56 w-56 rounded-full bg-[#00E5FF]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-44 w-44 rounded-full bg-[#FF2E55]/10 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-2 py-0.5 text-[10px] font-bold tracking-widest text-[#00E5FF] uppercase">
                <Zap className="h-3 w-3" />
                NoHesi Cockpit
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
              />
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-50">
              Cortar Tráfego. <span className="text-[#00E5FF]">Sem Hesitar.</span>
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Aloja o teu servidor BeamMP com tráfego IA local, entra no servidor de um amigo ou
              treina em Modo Solo com telemetria Near-Miss.
            </p>
          </div>

          {/* Live Telemetry Readout Pills */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[#242C3D] bg-[#0B0D12]/80 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <MapPin className="h-3 w-3 text-[#00E5FF]" />
                Mapa Atual
              </div>
              <div className="mt-1 truncate text-xs font-bold text-slate-100">{mapName}</div>
            </div>

            <div className="rounded-xl border border-[#242C3D] bg-[#0B0D12]/80 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <Car className="h-3 w-3 text-[#FF2E55]" />
                Tráfego IA
              </div>
              <div className="telemetry-num mt-1 text-xs font-bold text-slate-100">
                {config.nohesiSettings.trafficCount} carros{' '}
                <span className="text-slate-400">@{config.nohesiSettings.trafficSpeedKmh} km/h</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#242C3D] bg-[#0B0D12]/80 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <Users className="h-3 w-3 text-emerald-400" />
                Jogadores
              </div>
              <div className="telemetry-num mt-1 text-xs font-bold text-slate-100">
                {serverState.players.length}{' '}
                <span className="text-slate-400">/ {config.serverConfig.maxPlayers}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Primary Interactive Mode Cards */}
      <section className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Card 1: Criar Sala & Convidar Amigos */}
        <article
          className={`panel-card flex flex-col justify-between rounded-2xl p-5 transition-colors ${
            isServerRunning
              ? 'border-emerald-500/45 shadow-lg shadow-emerald-500/10'
              : 'hover:border-[#00E5FF]/40'
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                  isServerRunning
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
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
                    className="inline-flex items-center gap-1 rounded-full border border-[#242C3D] bg-[#191F2C] px-2 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF]"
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
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-3 text-xs font-extrabold text-[#0B0D12] shadow-lg shadow-[#00E5FF]/25 transition-all hover:bg-[#33ECFF] disabled:cursor-not-allowed disabled:opacity-50"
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
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                      <span className="truncate">{config.serverConfig.name}</span>
                    </div>
                    <div className="telemetry-num text-[10px] text-emerald-200/75">
                      Porta {activePort} · {serverState.players.length}/{config.serverConfig.maxPlayers} jog.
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
                  ? 'border-[#00E5FF]/45 bg-[#0B0D12]/95 shadow-md shadow-[#00E5FF]/10'
                  : 'border-[#242C3D] bg-[#0B0D12]/80'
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

              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#242C3D] bg-[#12161F] px-2.5 py-2">
                <div className="telemetry-num selectable truncate text-xs font-bold text-slate-100">
                  {inviteAddress}
                </div>
                <button
                  type="button"
                  onClick={() => refreshNetworkStatus()}
                  title="Atualizar deteção de rede (UPnP / VPN)"
                  className="rounded p-1 text-slate-400 transition-colors hover:bg-[#191F2C] hover:text-[#00E5FF]"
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
                      ? 'bg-emerald-400 text-[#0B0D12] shadow-lg shadow-emerald-400/20 hover:bg-emerald-300'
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
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#242C3D] bg-[#191F2C] px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Entrar no Jogo (BeamMP)</span>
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
                        className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#242C3D] bg-[#191F2C] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
                      >
                        <span>Instalar Radmin VPN (Mais Fácil)</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </button>

                      <button
                        type="button"
                        disabled={firewallBusy}
                        onClick={() => openFirewall()}
                        className={`sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                          networkStatus.firewallRuleAdded
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                            : 'border-[#242C3D] bg-[#191F2C] text-slate-300 hover:border-amber-400/45 hover:text-amber-200'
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
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#242C3D] bg-[#12161F]/90 px-2.5 py-1.5">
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
        <article className="panel-card flex flex-col justify-between rounded-2xl p-5 transition-colors hover:border-[#00E5FF]/40">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#FF2E55]/35 bg-[#FF2E55]/12 text-[#FF5C7A]">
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
                  className="telemetry-num sm:col-span-3 rounded-lg border border-[#242C3D] bg-[#0B0D12] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
                <input
                  type="text"
                  value={friendLabel}
                  onChange={(e) => setFriendLabel(e.target.value)}
                  placeholder="Nome (opcional)"
                  className="sm:col-span-2 rounded-lg border border-[#242C3D] bg-[#0B0D12] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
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
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF2E55] px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-[#FF2E55]/20 transition-all hover:bg-[#ff476a] disabled:opacity-50"
              >
                <Globe className="h-4 w-4" />
                <span>Copiar IP &amp; Abrir BeamMP</span>
              </button>
            </form>

            {/* Micro-guide matching BeamNG v0.41 Portuguese menus */}
            <div className="mt-3 rounded-lg border border-[#242C3D] bg-[#0B0D12]/70 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
              <span className="font-semibold text-[#00E5FF]">No BeamNG:</span>{' '}
              <span className="font-medium text-slate-200">
                Mais... → Multiplayer → Direct Connect → Cola e clica Connect
              </span>
            </div>
          </div>

          {/* Recent / Favorite Friend Servers */}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              <span>Servidores Recentes & Favoritos</span>
              <span className="telemetry-num text-slate-500">{sortedRecent.length}</span>
            </div>

            {sortedRecent.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#242C3D] bg-[#0B0D12]/50 px-3 py-4 text-center text-[11px] text-slate-500">
                Ainda sem servidores guardados. Introduz um IP acima para guardar automaticamente.
              </div>
            ) : (
              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {sortedRecent.map((srv) => (
                  <div
                    key={srv.id}
                    className="group flex items-center justify-between gap-2 rounded-lg border border-[#242C3D] bg-[#0B0D12]/80 px-2.5 py-2 transition-colors hover:border-[#00E5FF]/40"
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
                            : 'text-slate-500 hover:bg-[#191F2C] hover:text-amber-300'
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
        <article className="panel-card flex flex-col justify-between rounded-2xl p-5 transition-colors hover:border-[#00E5FF]/40">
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

            <h2 className="mt-4 text-base font-bold text-slate-50">Modo Solo (Treino)</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Sincroniza automaticamente o <code className="text-slate-300">NoHesi.zip</code> para a
              pasta de mods do BeamNG e abre o jogo diretamente para treinar combos.
            </p>

            <div className="mt-4 space-y-2 rounded-xl border border-[#242C3D] bg-[#0B0D12]/80 p-3 text-xs">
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
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <button
              type="button"
              disabled={isBusy.launchingGame}
              onClick={() => launchSolo()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-300 transition-all hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Gauge className="h-4 w-4" />
              <span>
                {isBusy.launchingGame ? 'A preparar BeamNG...' : 'Sincronizar & Jogar Solo'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#242C3D] bg-[#191F2C]/80 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
            >
              <span>Ajustar Tráfego & Regras</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </article>
      </section>

      {/* Bottom Guided Onboarding & Readiness Strip */}
      {showOnboarding ? (
        <section className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/10 via-[#12161F] to-[#12161F] p-4 shadow-lg shadow-black/25">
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
                  ? 'border-emerald-500/30 bg-emerald-500/6'
                  : 'border-amber-400/35 bg-[#0B0D12]/80'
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-2.5 py-1.5 text-[11px] font-bold text-[#0B0D12] transition-colors hover:bg-[#33ECFF] disabled:opacity-50"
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
                    <span>Abrir Setup & Mod</span>
                  </button>
                </div>
              )}
            </div>

            {/* Step 2: Sincronizar Mod */}
            <div
              className={`flex flex-col justify-between rounded-xl border p-3 ${
                modReady
                  ? 'border-emerald-500/30 bg-emerald-500/6'
                  : 'border-[#242C3D] bg-[#0B0D12]/80'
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
                    : 'Instala automaticamente o HUD, pontuação Near-Miss e tráfego no jogo e servidor.'}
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
                  ? 'border-emerald-500/30 bg-emerald-500/6'
                  : 'border-[#242C3D] bg-[#0B0D12]/80'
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
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/6 px-4 py-2.5 text-xs text-emerald-300">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="font-medium">
              Sistema pronto: BeamNG, BeamMP Cliente/Servidor e AuthKey configurados.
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
