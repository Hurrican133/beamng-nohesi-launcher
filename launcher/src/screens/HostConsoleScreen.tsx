import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Eraser,
  ExternalLink,
  Flame,
  Gamepad2,
  Gauge,
  Play,
  RefreshCw,
  RotateCw,
  Router,
  Send,
  Share2,
  ShieldCheck,
  Square,
  Terminal,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { BonusEventKind, InviteMethod, LogEntry } from '../types/ipc';
import { resolveMapDisplayName, useAppStore } from '../store/useAppStore';
import { detectActivePreset, getGameplayPreset } from '../constants/presets';
import {
  ActionButton,
  NoHesiCard,
  NoHesiCollapsible,
  NoHesiSegmented,
  StatusDot,
  type SegmentedOption,
  type StatusDotTone,
} from '../components/ui';

type ConsoleFilter = 'all' | 'errors' | 'warnings' | 'game';
type TelemetryTab = 'leaderboard' | 'players' | 'nearmiss';

interface MethodOption {
  method: InviteMethod;
  label: string;
  address: string;
  isLan?: boolean;
}

const VPN_METHOD_LABELS: Record<'radmin' | 'tailscale' | 'zerotier' | 'hamachi', string> = {
  radmin: 'Radmin VPN',
  tailscale: 'Tailscale',
  zerotier: 'ZeroTier',
  hamachi: 'Hamachi',
};

const SERVER_STATUS_META: Record<
  'stopped' | 'starting' | 'running' | 'error',
  { label: string; dot: StatusDotTone; badgeClass: string; pulse: boolean }
> = {
  stopped: {
    label: 'Offline',
    dot: 'idle',
    badgeClass: 'border-white/[0.08] bg-[#141821] text-[#94A3B8]',
    pulse: false,
  },
  starting: {
    label: 'A Iniciar...',
    dot: 'warning',
    badgeClass: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]',
    pulse: true,
  },
  running: {
    label: 'Online',
    dot: 'online',
    badgeClass: 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]',
    pulse: false,
  },
  error: {
    label: 'Erro',
    dot: 'error',
    badgeClass: 'border-[#E11D48]/40 bg-[#E11D48]/10 text-[#FB7185]',
    pulse: false,
  },
};

const BONUS_STYLES: Record<
  BonusEventKind,
  { label: string; badgeClass: string; pointsClass: string }
> = {
  near_miss: {
    label: 'Near Miss',
    badgeClass: 'border-white/[0.14] bg-[#141821] text-[#F4F6F8]',
    pointsClass: 'text-[#F4F6F8]',
  },
  close_call: {
    label: 'Close Call',
    badgeClass: 'border-[#E11D48]/40 bg-[#E11D48]/10 text-[#FB7185]',
    pointsClass: 'text-[#FB7185]',
  },
  wrong_way: {
    label: 'Wrong-Way',
    badgeClass: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]',
    pointsClass: 'text-[#FBBF24]',
  },
  thread_needle: {
    label: 'Thread Needle',
    badgeClass: 'border-white/[0.22] bg-[#161C28] text-[#FFFFFF]',
    pointsClass: 'text-[#FFFFFF]',
  },
  speed_demon: {
    label: 'Speed Demon',
    badgeClass: 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]',
    pointsClass: 'text-[#34D399]',
  },
  speed_trap: {
    label: 'Speed Trap',
    badgeClass: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]',
    pointsClass: 'text-[#FBBF24]',
  },
  tandem: {
    label: 'Tandem',
    badgeClass: 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]',
    pointsClass: 'text-[#34D399]',
  },
};

const FILTER_OPTIONS: ReadonlyArray<{ id: ConsoleFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'errors', label: 'Erros' },
  { id: 'warnings', label: 'Avisos' },
  { id: 'game', label: 'Jogo' },
];

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatUptime(startedAt?: number, now?: number): string {
  if (!startedAt || !now || now < startedAt) return '--:--:--';
  const totalSec = Math.floor((now - startedAt) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatScore(val: number): string {
  return Math.round(val).toLocaleString('pt-PT');
}

function isAntiCheatEntry(entry: LogEntry): boolean {
  return /\[NoHesi Anti-Cheat\]/i.test(entry.line);
}

function isErrorEntry(entry: LogEntry): boolean {
  return (
    entry.stream === 'stderr' ||
    /\[ERROR\]|\[ERRO\]|\[FATAL\]/i.test(entry.line)
  );
}

function isWarningEntry(entry: LogEntry): boolean {
  return (
    isAntiCheatEntry(entry) ||
    /\[WARN\]|\[WARNING\]|\[AVISO\]/i.test(entry.line)
  );
}

function isGameEntry(entry: LogEntry): boolean {
  if (isErrorEntry(entry)) return false;
  return (
    entry.stream === 'stdout' ||
    /\[NoHesi\]|\[NOHESI_EVENT\]|\[INFO\]/i.test(entry.line)
  );
}

function renderBonusIcon(kind: BonusEventKind, className: string) {
  switch (kind) {
    case 'close_call':
      return <Flame className={className} />;
    case 'wrong_way':
      return <AlertTriangle className={className} />;
    case 'thread_needle':
      return <Crosshair className={className} />;
    case 'speed_demon':
    case 'speed_trap':
      return <Gauge className={className} />;
    case 'tandem':
      return <Users className={className} />;
    case 'near_miss':
    default:
      return <Zap className={className} />;
  }
}

export const HostConsoleScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const modStatus = useAppStore((s) => s.modStatus);
  const serverState = useAppStore((s) => s.serverState);
  const networkStatus = useAppStore((s) => s.networkStatus);
  const networkDiagnostic = useAppStore((s) => s.networkDiagnostic);
  const diagnosingNetwork = useAppStore((s) => s.diagnosingNetwork);
  const upnpBusy = useAppStore((s) => s.upnpBusy);
  const firewallBusy = useAppStore((s) => s.firewallBusy);
  const logs = useAppStore((s) => s.logs);
  const nearMissFeed = useAppStore((s) => s.nearMissFeed);
  const isBusy = useAppStore((s) => s.isBusy);

  const startServer = useAppStore((s) => s.startServer);
  const stopServer = useAppStore((s) => s.stopServer);
  const restartServer = useAppStore((s) => s.restartServer);
  const sendServerCommand = useAppStore((s) => s.sendServerCommand);
  const clearLogs = useAppStore((s) => s.clearLogs);
  const launchBeamMP = useAppStore((s) => s.launchBeamMP);
  const refreshNetworkStatus = useAppStore((s) => s.refreshNetworkStatus);
  const diagnoseNetwork = useAppStore((s) => s.diagnoseNetwork);
  const clearNetworkDiagnostic = useAppStore((s) => s.clearNetworkDiagnostic);
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const copyFriendInvite = useAppStore((s) => s.copyFriendInvite);
  const copyToClipboard = useAppStore((s) => s.copyToClipboard);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);

  const [consoleFilter, setConsoleFilter] = useState<ConsoleFilter>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [command, setCommand] = useState('');
  const [telemetryTab, setTelemetryTab] = useState<TelemetryTab>('leaderboard');
  const [selectedInviteMethod, setSelectedInviteMethod] = useState<InviteMethod | null>(null);
  const [copiedIp, setCopiedIp] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const copiedIpTimerRef = useRef<number | null>(null);
  const copiedInviteTimerRef = useRef<number | null>(null);
  const copiedLogsTimerRef = useRef<number | null>(null);

  const isRunning = serverState.status === 'running' || serverState.status === 'starting';
  const activePort = serverState.port || config.serverConfig.port || 30814;
  const invitePort = config.serverConfig.port || networkStatus.port || activePort;
  const localEndpoint = `127.0.0.1:${activePort}`;

  useEffect(() => {
    return () => {
      if (copiedIpTimerRef.current !== null) window.clearTimeout(copiedIpTimerRef.current);
      if (copiedInviteTimerRef.current !== null) window.clearTimeout(copiedInviteTimerRef.current);
      if (copiedLogsTimerRef.current !== null) window.clearTimeout(copiedLogsTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (serverState.status !== 'running' || !serverState.startedAt) return;
    setNowTs(Date.now());
    const timer = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [serverState.status, serverState.startedAt]);

  // Build available network/invite methods from networkStatus
  const methodOptions = useMemo<MethodOption[]>(() => {
    const options: MethodOption[] = [];
    const vpns = Array.isArray(networkStatus.vpnInterfaces) ? networkStatus.vpnInterfaces : [];

    for (const vpn of vpns) {
      const cleanIp = vpn.ip?.trim();
      if (!cleanIp) continue;
      if (options.some((o) => o.method === vpn.provider)) continue;
      options.push({
        method: vpn.provider,
        label: VPN_METHOD_LABELS[vpn.provider] || vpn.label,
        address: `${cleanIp}:${invitePort}`,
      });
    }

    const cleanPublicIp = (networkStatus.publicIp || '').trim();
    if (networkStatus.upnpStatus === 'mapped' && cleanPublicIp) {
      options.push({
        method: 'upnp-public',
        label: 'UPnP',
        address: `${cleanPublicIp}:${invitePort}`,
      });
    }

    const cleanLanIp = (networkStatus.lanIp || serverState.lanAddress || '').trim();
    if (cleanLanIp) {
      options.push({
        method: 'lan',
        label: 'LAN',
        address: `${cleanLanIp}:${invitePort}`,
        isLan: true,
      });
    }

    return options;
  }, [
    networkStatus.vpnInterfaces,
    networkStatus.upnpStatus,
    networkStatus.publicIp,
    networkStatus.lanIp,
    serverState.lanAddress,
    invitePort,
  ]);

  useEffect(() => {
    if (
      selectedInviteMethod &&
      !methodOptions.some((opt) => opt.method === selectedInviteMethod)
    ) {
      setSelectedInviteMethod(null);
    }
  }, [methodOptions, selectedInviteMethod]);

  const activeMethodOption = useMemo<MethodOption | null>(() => {
    if (selectedInviteMethod) {
      const chosen = methodOptions.find((opt) => opt.method === selectedInviteMethod);
      if (chosen) return chosen;
    }
    return (
      methodOptions.find((opt) => opt.method === networkStatus.bestMethod) ||
      methodOptions[0] ||
      null
    );
  }, [methodOptions, selectedInviteMethod, networkStatus.bestMethod]);

  const activeInviteMethod: InviteMethod =
    activeMethodOption?.method ?? networkStatus.bestMethod;
  const activeInviteLabel =
    activeMethodOption?.label || networkStatus.bestMethodLabel || 'LAN';
  const activeInviteAddress =
    activeMethodOption?.address ||
    networkStatus.bestAddress ||
    `${serverState.lanAddress || '127.0.0.1'}:${invitePort}`;

  const filteredLogs = useMemo(() => {
    switch (consoleFilter) {
      case 'errors':
        return logs.filter(isErrorEntry);
      case 'warnings':
        return logs.filter(isWarningEntry);
      case 'game':
        return logs.filter(isGameEntry);
      case 'all':
      default:
        return logs;
    }
  }, [logs, consoleFilter]);

  const sortedLeaderboard = useMemo(() => {
    return [...serverState.leaderboard].sort(
      (a, b) => b.bestScore - a.bestScore || b.score - a.score
    );
  }, [serverState.leaderboard]);

  const kpis = useMemo(() => {
    let bestScore = 0;
    let bestCombo = 0;
    let totalPasses = 0;

    for (const entry of serverState.leaderboard) {
      if (entry.bestScore > bestScore) bestScore = entry.bestScore;
      if (entry.multiplier > bestCombo) bestCombo = entry.multiplier;
      totalPasses += entry.nearMisses || 0;
    }
    for (const ev of nearMissFeed) {
      if (ev.multiplier > bestCombo) bestCombo = ev.multiplier;
    }
    if (totalPasses === 0 && nearMissFeed.length > 0) {
      totalPasses = nearMissFeed.length;
    }

    return {
      bestScore,
      bestCombo,
      totalPasses,
    };
  }, [serverState.leaderboard, nearMissFeed]);

  const telemetryOptions = useMemo<ReadonlyArray<SegmentedOption<TelemetryTab>>>(
    () => [
      { value: 'leaderboard', label: 'Ranking' },
      {
        value: 'players',
        label: 'Pilotos',
        badge: serverState.players.length > 0 ? serverState.players.length : undefined,
      },
      {
        value: 'nearmiss',
        label: 'Near-Miss',
        badge: nearMissFeed.length > 0 ? nearMissFeed.length : undefined,
      },
    ],
    [serverState.players.length, nearMissFeed.length]
  );

  useEffect(() => {
    if (!autoScroll) return;
    const el = logBoxRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [filteredLogs, autoScroll]);

  const handleLogScroll = () => {
    const el = logBoxRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom <= 28;
    if (!isNearBottom && autoScroll) {
      setAutoScroll(false);
    } else if (isNearBottom && !autoScroll) {
      setAutoScroll(true);
    }
  };

  const handleSelectMethod = (method: InviteMethod) => {
    if (selectedInviteMethod !== method) {
      setSelectedInviteMethod(method);
      clearNetworkDiagnostic();
    }
  };

  const handleCopyInvite = async () => {
    const ok = await copyFriendInvite(activeInviteMethod);
    if (!ok) return;
    setCopiedInvite(true);
    if (copiedInviteTimerRef.current !== null) window.clearTimeout(copiedInviteTimerRef.current);
    copiedInviteTimerRef.current = window.setTimeout(() => {
      setCopiedInvite(false);
      copiedInviteTimerRef.current = null;
    }, 1800);
  };

  const handleCopyEndpoint = async () => {
    await copyToClipboard(activeInviteAddress, `IP da Sala (${activeInviteLabel})`);
    setCopiedIp(true);
    if (copiedIpTimerRef.current !== null) window.clearTimeout(copiedIpTimerRef.current);
    copiedIpTimerRef.current = window.setTimeout(() => {
      setCopiedIp(false);
      copiedIpTimerRef.current = null;
    }, 1800);
  };

  const handleCopyLogs = async () => {
    if (filteredLogs.length === 0) return;
    const formatted = filteredLogs
      .map((entry) => `[${formatTime(entry.ts)}] [${entry.stream.toUpperCase()}] ${entry.line}`)
      .join('\n');
    await copyToClipboard(formatted, 'Logs da Consola');
    setCopiedLogs(true);
    if (copiedLogsTimerRef.current !== null) window.clearTimeout(copiedLogsTimerRef.current);
    copiedLogsTimerRef.current = window.setTimeout(() => {
      setCopiedLogs(false);
      copiedLogsTimerRef.current = null;
    }, 1800);
  };

  const handleSendCmd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    const ok = await sendServerCommand(command);
    if (ok) setCommand('');
  };

  const handleToggleAutoScroll = () => {
    setAutoScroll((prev) => {
      const next = !prev;
      if (next && logBoxRef.current) {
        logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
      }
      return next;
    });
  };

  const meta = SERVER_STATUS_META[serverState.status];
  const mapName = resolveMapDisplayName(config.nohesiSettings, installedMaps);
  const activePreset = getGameplayPreset(detectActivePreset(config.nohesiSettings));
  const uptimeLabel =
    serverState.status === 'running' ? formatUptime(serverState.startedAt, nowTs) : '--:--:--';

  const getLogTag = (entry: LogEntry): { label: string; tagClass: string; textClass: string } => {
    if (isAntiCheatEntry(entry)) {
      return {
        label: 'SHIELD',
        tagClass: 'text-[#FB7185]',
        textClass: 'font-semibold text-[#FECDD3]',
      };
    }
    if (isErrorEntry(entry)) {
      return {
        label: 'ERRO',
        tagClass: 'text-[#E11D48]',
        textClass: 'text-[#FDA4AF]',
      };
    }
    if (isWarningEntry(entry)) {
      return {
        label: 'AVISO',
        tagClass: 'text-[#F59E0B]',
        textClass: 'text-[#FDE68A]',
      };
    }
    if (/\[Rede\]|UPnP/i.test(entry.line)) {
      return {
        label: 'REDE',
        tagClass: 'text-[#10B981]',
        textClass: 'text-[#34D399]',
      };
    }
    if (/\[NOHESI_EVENT\]|SPEED DEMON|THREAD THE NEEDLE/i.test(entry.line)) {
      return {
        label: 'EVENTO',
        tagClass: 'text-[#F59E0B]',
        textClass: 'text-[#FBBF24]',
      };
    }
    if (entry.stream === 'system') {
      return {
        label: 'SYS',
        tagClass: 'text-[#CBD5E1]',
        textClass: 'text-[#F4F6F8]',
      };
    }
    if (/\[NoHesi\]/i.test(entry.line)) {
      return {
        label: 'NOHESI',
        tagClass: 'text-[#34D399]',
        textClass: 'text-[#E2E8F0]',
      };
    }
    return {
      label: 'OUT',
      tagClass: 'text-[#64748B]',
      textClass: 'text-[#94A3B8]',
    };
  };

  return (
    <div className="screen-enter flex h-full w-full gap-4 overflow-hidden bg-[#090B0E] p-5">
      {/* Left Control Rail */}
      <aside className="flex h-full w-[360px] shrink-0 flex-col gap-3 overflow-y-auto pr-1 xl:w-[400px]">
        {/* 1. Controlo da Sala */}
        <NoHesiCard
          kicker="CONTROLO DA SALA"
          title={config.serverConfig.name || 'Sala BeamMP NoHesi'}
          padding="sm"
          delayMs={0}
          headerRight={
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
            >
              <StatusDot status={meta.dot} pulse={meta.pulse} size="sm" />
              <span>{meta.label}</span>
            </span>
          }
          bodyClassName="space-y-3"
        >
          {/* Compact Server Telemetry Well */}
          <div className="flex items-center justify-between gap-2 rounded-[7px] border border-white/[0.08] bg-[#0B0E13] px-3 py-2 text-[11px]">
            <div className="min-w-0 truncate font-medium text-[#CBD5E1]" title={mapName}>
              {mapName}
              <span className="text-[#64748B]">
                {' '}
                · {activePreset ? activePreset.shortLabel : 'Custom'}
              </span>
            </div>
            <div className="telemetry-num flex shrink-0 items-center gap-2 text-[#94A3B8]">
              {serverState.pid && <span>PID {serverState.pid}</span>}
              <span className="font-semibold text-[#F4F6F8]">{uptimeLabel}</span>
            </div>
          </div>

          {modStatus.pendingServerRestart && isRunning && (
            <div className="flex items-center justify-between gap-2 rounded-r-[6px] border border-white/[0.08] border-l-2 border-l-[#F59E0B] bg-[#F59E0B]/[0.08] px-2.5 py-2 text-[11px] text-[#FDE68A]">
              <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                <span className="truncate">Mod alterado — reinicia a sala</span>
              </span>
              <ActionButton
                variant="secondary"
                size="xs"
                loading={isBusy.serverAction}
                onClick={() => void restartServer()}
              >
                Reiniciar
              </ActionButton>
            </div>
          )}

          {serverState.errorMessage && (
            <div className="rounded-r-[6px] border border-white/[0.08] border-l-2 border-l-[#E11D48] bg-[#E11D48]/[0.09] px-2.5 py-2 text-[11px] text-[#FDA4AF]">
              {serverState.errorMessage}
            </div>
          )}

          {/* Primary Pure-White CTA */}
          {!isRunning ? (
            <ActionButton
              variant="primary"
              size="md"
              fullWidth
              loading={isBusy.serverAction}
              icon={<Play className="h-3.5 w-3.5 fill-current" />}
              rightMeta={`:${activePort}`}
              onClick={() => void startServer(false)}
            >
              Iniciar Servidor
            </ActionButton>
          ) : (
            <ActionButton
              variant="primary"
              size="md"
              fullWidth
              loading={isBusy.launchingGame}
              icon={<Gamepad2 className="h-4 w-4" />}
              rightMeta="BeamMP"
              onClick={() => void launchBeamMP(localEndpoint)}
            >
              Entrar na Sala
            </ActionButton>
          )}

          {/* Secondary Row: Reiniciar + Parar */}
          <div className="grid grid-cols-2 gap-2">
            <ActionButton
              variant="secondary"
              size="sm"
              fullWidth
              disabled={!isRunning || isBusy.serverAction}
              icon={
                <RotateCw className={`h-3.5 w-3.5 ${isBusy.serverAction ? 'animate-spin' : ''}`} />
              }
              onClick={() => void restartServer()}
            >
              Reiniciar
            </ActionButton>

            <ActionButton
              variant="danger"
              size="sm"
              fullWidth
              disabled={!isRunning || isBusy.serverAction}
              icon={<Square className="h-3 w-3 fill-current" />}
              onClick={() => void stopServer()}
            >
              Parar
            </ActionButton>
          </div>
        </NoHesiCard>

        {/* 2. Convite & Rede (Single Source of Truth) */}
        <NoHesiCard
          kicker="REDE & CONVITES"
          title="Convite & Rede"
          padding="sm"
          delayMs={40}
          headerRight={
            <button
              type="button"
              onClick={() => void refreshNetworkStatus()}
              title="Atualizar deteção de rede (VPN / UPnP / LAN)"
              aria-label="Atualizar deteção de rede"
              className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-white/[0.08] bg-[#141821] text-[#94A3B8] transition-colors hover:border-white/[0.22] hover:text-[#FFFFFF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${upnpBusy ? 'animate-spin' : ''}`} />
            </button>
          }
          bodyClassName="space-y-2.5"
        >
          {/* Active Invite Address Well */}
          <div className="flex items-center justify-between gap-2 rounded-[7px] border border-white/[0.08] bg-[#0B0E13] px-3 py-2">
            <span
              title={activeInviteAddress}
              className="telemetry-num selectable min-w-0 flex-1 truncate text-[12px] font-semibold text-[#FFFFFF]"
            >
              {activeInviteAddress}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
              <StatusDot
                status={activeInviteMethod === 'lan' ? 'warning' : 'online'}
                size="sm"
              />
              <span>{activeInviteLabel}</span>
            </span>
          </div>

          {/* Primary Pure-White Copiar Convite + Secondary Copiar IP */}
          <div className="grid grid-cols-2 gap-2">
            <ActionButton
              variant="primary"
              size="sm"
              fullWidth
              icon={copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
              onClick={() => void handleCopyInvite()}
            >
              {copiedInvite ? 'Copiado' : 'Copiar Convite'}
            </ActionButton>

            <ActionButton
              variant="secondary"
              size="sm"
              fullWidth
              icon={
                copiedIp ? (
                  <Check className="h-3.5 w-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={() => void handleCopyEndpoint()}
            >
              {copiedIp ? 'IP Copiado' : 'Copiar IP'}
            </ActionButton>
          </div>

          {/* Compact Method Pills + Testar Rede */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {methodOptions.map((opt) => {
                const isSelected = activeInviteMethod === opt.method;
                return (
                  <button
                    key={opt.method}
                    type="button"
                    onClick={() => handleSelectMethod(opt.method)}
                    title={`${opt.label} · ${opt.address}`}
                    className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                      isSelected
                        ? 'border-[#FFFFFF] bg-[#FFFFFF] text-[#090B0E]'
                        : 'border-white/[0.08] bg-[#141821] text-[#94A3B8] hover:border-white/[0.22] hover:text-[#F4F6F8]'
                    }`}
                  >
                    <StatusDot
                      status={opt.isLan ? 'warning' : 'online'}
                      size="sm"
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <ActionButton
              variant="ghost"
              size="xs"
              loading={diagnosingNetwork}
              icon={<Activity className="h-3 w-3" />}
              onClick={() => void diagnoseNetwork(activeInviteMethod)}
              title="Testar porta do servidor, Firewall e VPN/UPnP"
            >
              Testar Rede
            </ActionButton>
          </div>

          {/* Inline Diagnostic Status Line */}
          {networkDiagnostic && (
            <div
              className={`flex items-start gap-2 rounded-r-[6px] border border-white/[0.08] border-l-2 px-2.5 py-2 text-[11px] ${
                networkDiagnostic.ok
                  ? 'border-l-[#10B981] bg-[#10B981]/[0.08] text-[#34D399]'
                  : 'border-l-[#F59E0B] bg-[#F59E0B]/[0.08] text-[#FDE68A]'
              }`}
            >
              {networkDiagnostic.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
              )}
              <span className="min-w-0 flex-1 leading-snug font-medium">
                {networkDiagnostic.summary}
              </span>
            </div>
          )}

          {/* Collapsible Advanced Network Drawer */}
          <NoHesiCollapsible
            title="Rede Avançada (UPnP, Firewall & Radmin)"
            summary={
              networkStatus.upnpStatus === 'mapped' && networkStatus.firewallRuleAdded
                ? 'UPnP ativo · Firewall autorizada'
                : 'UPnP, Firewall Windows, Localhost & Radmin'
            }
            actionLabelClosed="Abrir"
            actionLabelOpen="Fechar"
            bodyClassName="space-y-2.5 px-3 py-3"
          >
            <div className="space-y-1.5">
              <ActionButton
                variant="secondary"
                size="sm"
                fullWidth
                loading={upnpBusy}
                icon={
                  <Router
                    className={`h-3.5 w-3.5 ${
                      networkStatus.upnpStatus === 'mapped' ? 'text-[#10B981]' : 'text-[#94A3B8]'
                    }`}
                  />
                }
                rightMeta={
                  <span
                    className={
                      networkStatus.upnpStatus === 'mapped' ? 'text-[#34D399]' : 'text-[#64748B]'
                    }
                  >
                    {networkStatus.upnpStatus === 'mapped' ? 'Ativo' : 'Auto'}
                  </span>
                }
                onClick={() => void setupUpnp(false)}
              >
                Configurar UPnP
              </ActionButton>

              <ActionButton
                variant="secondary"
                size="sm"
                fullWidth
                loading={firewallBusy}
                icon={
                  <ShieldCheck
                    className={`h-3.5 w-3.5 ${
                      networkStatus.firewallRuleAdded ? 'text-[#10B981]' : 'text-[#94A3B8]'
                    }`}
                  />
                }
                rightMeta={
                  <span
                    className={
                      networkStatus.firewallRuleAdded ? 'text-[#34D399]' : 'text-[#FBBF24]'
                    }
                  >
                    {networkStatus.firewallRuleAdded ? 'OK' : 'UAC'}
                  </span>
                }
                onClick={() => void openFirewall()}
              >
                Abrir Firewall Windows
              </ActionButton>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-white/[0.08] bg-[#0B0E13] px-2.5 py-2 text-[11px]">
              <button
                type="button"
                onClick={() => void copyToClipboard(localEndpoint, 'Localhost')}
                className="telemetry-num inline-flex items-center gap-1.5 font-semibold text-[#F4F6F8] transition-colors hover:text-[#FFFFFF]"
                title="Copiar endereço Localhost para ligação local"
              >
                <Copy className="h-3 w-3 text-[#94A3B8]" />
                <span>Copiar Localhost ({localEndpoint})</span>
              </button>

              <button
                type="button"
                onClick={() => void openExternalUrl('https://www.radmin-vpn.com/')}
                className="inline-flex items-center gap-1 font-semibold text-[#94A3B8] transition-colors hover:text-[#FFFFFF]"
              >
                <span>Radmin VPN</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>

            {networkStatus.upnpMessage && (
              <p className="text-[10.5px] leading-snug text-[#94A3B8]">
                {networkStatus.upnpMessage}
              </p>
            )}

            {networkDiagnostic && networkDiagnostic.details.length > 0 && (
              <div className="space-y-1 rounded-[6px] border border-white/[0.08] bg-[#0B0E13] p-2.5">
                <div className="nh-kicker">DIAGNÓSTICO DETALHADO</div>
                <ul className="telemetry-num space-y-1 pt-1 text-[10.5px] leading-snug text-[#CBD5E1]">
                  {networkDiagnostic.details.map((line, idx) => (
                    <li key={idx} className="break-words">
                      · {line}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </NoHesiCollapsible>
        </NoHesiCard>

        {/* 3. Telemetria & Pilotos */}
        <NoHesiCard
          kicker="SESSÃO AO VIVO"
          title="Telemetria & Pilotos"
          padding="sm"
          delayMs={80}
          bodyClassName="space-y-3"
        >
          {/* Compact 2×2 Tabular KPI Strip */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[7px] border border-white/[0.07] bg-[#0B0E13] px-2.5 py-2">
              <span className="nh-label">PILOTOS</span>
              <div className="telemetry-num mt-1 text-[14px] font-bold text-[#FFFFFF]">
                {serverState.players.length}
                <span className="text-[11px] font-normal text-[#64748B]">
                  /{config.serverConfig.maxPlayers}
                </span>
              </div>
            </div>

            <div className="rounded-[7px] border border-white/[0.07] bg-[#0B0E13] px-2.5 py-2">
              <span className="nh-label">RECORDE</span>
              <div className="telemetry-num mt-1 text-[14px] font-bold text-[#FFFFFF]">
                {formatScore(kpis.bestScore)}
              </div>
            </div>

            <div className="rounded-[7px] border border-white/[0.07] bg-[#0B0E13] px-2.5 py-2">
              <span className="nh-label">MELHOR COMBO</span>
              <div className="telemetry-num mt-1 text-[14px] font-bold text-[#E11D48]">
                x{(kpis.bestCombo > 0 ? kpis.bestCombo : 1).toFixed(1)}
              </div>
            </div>

            <div className="rounded-[7px] border border-white/[0.07] bg-[#0B0E13] px-2.5 py-2">
              <span className="nh-label">PASSES</span>
              <div className="telemetry-num mt-1 text-[14px] font-bold text-[#FFFFFF]">
                {kpis.totalPasses}
              </div>
            </div>
          </div>

          <NoHesiSegmented<TelemetryTab>
            options={telemetryOptions}
            value={telemetryTab}
            onChange={setTelemetryTab}
            variant="white"
            size="sm"
            ariaLabel="Separadores de telemetria"
          />

          <div className="max-h-[240px] space-y-1.5 overflow-y-auto pr-0.5">
            {telemetryTab === 'leaderboard' && (
              <>
                {sortedLeaderboard.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[7px] border border-white/[0.06] bg-[#0B0E13] px-3 py-6 text-center">
                    <Trophy className="mb-1.5 h-5 w-5 text-[#64748B]" />
                    <div className="text-[11.5px] font-semibold text-[#CBD5E1]">
                      Sem pontuações ainda
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-[#64748B]">
                      O ranking atualiza ao vivo assim que começarem os Near-Miss.
                    </p>
                  </div>
                ) : (
                  sortedLeaderboard.map((entry, index) => {
                    const rank = index + 1;
                    const rankClass =
                      rank === 1
                        ? 'border-[#FFFFFF] bg-[#FFFFFF] text-[#090B0E]'
                        : rank === 2
                          ? 'border-white/[0.16] bg-[#161C28] text-[#FFFFFF]'
                          : rank === 3
                            ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FBBF24]'
                            : 'border-white/[0.08] bg-[#141821] text-[#94A3B8]';

                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-[7px] border border-white/[0.08] bg-[#0B0E13] px-2.5 py-2 transition-colors hover:border-white/[0.18]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`telemetry-num flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border text-[11px] font-bold ${rankClass}`}
                          >
                            {rank}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-bold text-[#F4F6F8]">
                              {entry.name}
                            </div>
                            <div className="telemetry-num text-[10px] text-[#8292A8]">
                              {entry.nearMisses} passes · atual {formatScore(entry.score)}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="telemetry-num text-[12.5px] font-bold text-[#FFFFFF]">
                            {formatScore(entry.bestScore)}
                          </div>
                          <div className="telemetry-num text-[10px] text-[#94A3B8]">
                            <span className="font-semibold text-[#E11D48]">
                              x{entry.multiplier.toFixed(1)}
                            </span>{' '}
                            · {Math.round(entry.speedKmh)} km/h
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {telemetryTab === 'players' && (
              <>
                {serverState.players.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[7px] border border-white/[0.06] bg-[#0B0E13] px-3 py-6 text-center">
                    <Users className="mb-1.5 h-5 w-5 text-[#64748B]" />
                    <div className="text-[11.5px] font-semibold text-[#CBD5E1]">
                      Nenhum piloto conectado
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-[#64748B]">
                      Partilha <span className="telemetry-num">{activeInviteAddress}</span> para
                      convidar amigos.
                    </p>
                  </div>
                ) : (
                  serverState.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-[7px] border border-white/[0.08] bg-[#0B0E13] px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <StatusDot status="online" size="sm" />
                        <span className="truncate text-[12px] font-semibold text-[#F4F6F8]">
                          {p.name}
                        </span>
                      </div>
                      <span className="telemetry-num shrink-0 rounded-[4px] border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
                        ID #{p.id}
                      </span>
                    </div>
                  ))
                )}
              </>
            )}

            {telemetryTab === 'nearmiss' && (
              <>
                {nearMissFeed.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[7px] border border-white/[0.06] bg-[#0B0E13] px-3 py-6 text-center">
                    <Activity className="mb-1.5 h-5 w-5 text-[#64748B]" />
                    <div className="text-[11.5px] font-semibold text-[#CBD5E1]">
                      Feed Near-Miss em espera
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-[#64748B]">
                      Cortes, Close Calls, Speed Demons e Tandems aparecem aqui ao vivo.
                    </p>
                  </div>
                ) : (
                  nearMissFeed.map((ev) => {
                    const kind: BonusEventKind = ev.kind in BONUS_STYLES ? ev.kind : 'near_miss';
                    const style = BONUS_STYLES[kind];
                    return (
                      <div
                        key={ev.id}
                        className="rounded-[7px] border border-white/[0.08] bg-[#0B0E13] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${style.badgeClass}`}
                          >
                            {renderBonusIcon(kind, 'h-3 w-3')}
                            <span>{style.label}</span>
                          </span>
                          <span className="telemetry-num text-[10px] text-[#64748B]">
                            {formatTime(ev.ts)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <span className="truncate text-[12px] font-bold text-[#F4F6F8]">
                            {ev.playerName}
                          </span>
                          <span
                            className={`telemetry-num shrink-0 text-[12px] font-bold ${style.pointsClass}`}
                          >
                            +{formatScore(ev.points)} pts
                          </span>
                        </div>
                        <div className="telemetry-num mt-0.5 flex items-center justify-between text-[10.5px] text-[#8292A8]">
                          <span>Combo x{ev.multiplier.toFixed(1)}</span>
                          <span>{Math.round(ev.speedKmh)} km/h</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}
          </div>
        </NoHesiCard>
      </aside>

      {/* Right Live Console */}
      <div className="flex h-full min-w-0 flex-1 flex-col">
        <NoHesiCard
          padding="none"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          bodyClassName="flex min-h-0 flex-1 flex-col"
        >
          {/* Single Compact Terminal Toolbar Inside Card Header */}
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B0E13] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
              <span className="text-[11.5px] font-bold tracking-[0.1em] text-[#F4F6F8] uppercase">
                Consola
              </span>
              <span className="telemetry-num rounded-[4px] border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                {filteredLogs.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Stream Filter Pills */}
              <div
                role="tablist"
                aria-label="Filtrar linhas da consola"
                className="inline-flex items-center gap-0.5 rounded-[6px] border border-white/[0.08] bg-[#090B0E] p-0.5"
              >
                {FILTER_OPTIONS.map((opt) => {
                  const active = consoleFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setConsoleFilter(opt.id)}
                      className={`rounded-[4px] px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#FFFFFF] text-[#090B0E]'
                          : 'text-[#94A3B8] hover:text-[#F4F6F8]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <span aria-hidden="true" className="h-4 w-px bg-white/[0.08]" />

              {/* Auto-Scroll Toggle Chip */}
              <button
                type="button"
                onClick={handleToggleAutoScroll}
                title={
                  autoScroll
                    ? 'Auto-Scroll ativo (desloca para cima para pausar)'
                    : 'Auto-Scroll pausado — clica para voltar ao fim'
                }
                className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[10.5px] font-semibold transition-colors ${
                  autoScroll
                    ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                    : 'border-white/[0.08] bg-[#141821] text-[#94A3B8] hover:border-white/[0.22] hover:text-[#F4F6F8]'
                }`}
              >
                <ArrowDownToLine className="h-3 w-3 shrink-0" />
                <span>Auto-Scroll</span>
              </button>

              {/* Copiar */}
              <ActionButton
                variant="secondary"
                size="xs"
                disabled={filteredLogs.length === 0}
                icon={
                  copiedLogs ? (
                    <Check className="h-3 w-3 text-[#10B981]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )
                }
                onClick={() => void handleCopyLogs()}
                title="Copiar logs visíveis"
              >
                {copiedLogs ? 'Copiado' : 'Copiar'}
              </ActionButton>

              {/* Limpar */}
              <ActionButton
                variant="ghost"
                size="xs"
                disabled={logs.length === 0}
                icon={<Eraser className="h-3 w-3" />}
                onClick={clearLogs}
                title="Limpar consola"
              >
                Limpar
              </ActionButton>
            </div>
          </header>

          {/* Monospace Log Stream */}
          <div
            ref={logBoxRef}
            onScroll={handleLogScroll}
            className="telemetry-num selectable min-h-0 flex-1 overflow-y-auto bg-[#090B0E] p-3.5 text-[12px] leading-relaxed"
          >
            {filteredLogs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Terminal className="mb-2 h-6 w-6 text-[#64748B] opacity-50" />
                <p className="text-[12px] font-semibold text-[#94A3B8]">
                  {logs.length === 0
                    ? 'Sem registos na consola.'
                    : 'Nenhum registo corresponde a este filtro.'}
                </p>
                {logs.length === 0 && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Clica em <span className="font-semibold text-[#F4F6F8]">Iniciar Servidor</span>{' '}
                    para arrancar o BeamMP-Server.exe.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-0.5">
                {filteredLogs.map((entry) => {
                  const antiCheat = isAntiCheatEntry(entry);
                  const tag = getLogTag(entry);
                  return (
                    <div
                      key={entry.id}
                      className={`flex gap-2.5 rounded-[4px] px-2 py-0.5 ${
                        antiCheat
                          ? 'border-l-2 border-[#E11D48] bg-[#E11D48]/[0.10] hover:bg-[#E11D48]/[0.15]'
                          : 'hover:bg-[#141821]/70'
                      }`}
                    >
                      <span className="shrink-0 text-[#64748B]">{formatTime(entry.ts)}</span>
                      <span
                        className={`w-12 shrink-0 text-[10px] leading-5 font-bold uppercase ${tag.tagClass}`}
                      >
                        {tag.label}
                      </span>
                      <span
                        className={`min-w-0 flex-1 break-words whitespace-pre-wrap ${tag.textClass}`}
                      >
                        {entry.line}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom stdin Command Bar */}
          <form
            onSubmit={(e) => void handleSendCmd(e)}
            className="flex shrink-0 items-center gap-2 border-t border-white/[0.08] bg-[#0B0E13] px-3.5 py-2.5"
          >
            <span aria-hidden="true" className="telemetry-num pl-0.5 text-[12px] font-bold text-[#E11D48]">
              &gt;
            </span>
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder={
                isRunning
                  ? 'Comando stdin (help, status, say Olá)...'
                  : 'Inicia o servidor para enviar comandos...'
              }
              disabled={!isRunning}
              autoComplete="off"
              spellCheck={false}
              className="telemetry-num min-w-0 flex-1 bg-transparent text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none disabled:cursor-not-allowed disabled:opacity-45"
            />
            <ActionButton
              type="submit"
              variant="secondary"
              size="sm"
              disabled={!isRunning || !command.trim()}
              icon={<Send className="h-3.5 w-3.5" />}
            >
              Enviar
            </ActionButton>
          </form>
        </NoHesiCard>
      </div>
    </div>
  );
};
