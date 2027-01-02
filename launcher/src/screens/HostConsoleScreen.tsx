import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  Check,
  Clock,
  Copy,
  Crosshair,
  Eraser,
  ExternalLink,
  Flame,
  Gamepad2,
  Gauge,
  Loader2,
  Map,
  Play,
  RotateCw,
  Router,
  Send,
  Share2,
  ShieldCheck,
  Sliders,
  Square,
  Terminal,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { BonusEventKind, LogEntry } from '../types/ipc';
import { resolveMapDisplayName, useAppStore } from '../store/useAppStore';
import { detectActivePreset, getGameplayPreset } from '../constants/presets';

type StreamFilter = 'all' | 'stdout' | 'stderr' | 'system';
type RightPaneTab = 'leaderboard' | 'players' | 'nearmiss';

const STATUS_META: Record<
  'stopped' | 'starting' | 'running' | 'error',
  { label: string; dotClass: string; badgeClass: string; pulse: boolean }
> = {
  stopped: {
    label: 'Offline',
    dotClass: 'bg-[#8292A8]',
    badgeClass: 'border-white/[0.08] bg-[#131923] text-[#94A3B8]',
    pulse: false,
  },
  starting: {
    label: 'A Iniciar...',
    dotClass: 'bg-[#F59E0B]',
    badgeClass: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]',
    pulse: true,
  },
  running: {
    label: 'Online',
    dotClass: 'bg-[#10B981]',
    badgeClass: 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]',
    pulse: true,
  },
  error: {
    label: 'Erro',
    dotClass: 'bg-[#E11D48]',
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
    badgeClass: 'border-white/[0.12] bg-[#131923] text-[#F4F6F8]',
    pointsClass: 'text-[#F4F6F8]',
  },
  close_call: {
    label: 'Close Call',
    badgeClass: 'border-[#E11D48]/40 bg-[#E11D48]/10 text-[#FB7185]',
    pointsClass: 'text-[#FB7185]',
  },
  wrong_way: {
    label: 'Wrong-Way',
    badgeClass: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]',
    pointsClass: 'text-[#F59E0B]',
  },
  thread_needle: {
    label: 'Thread the Needle',
    badgeClass: 'border-white/[0.16] bg-[#131923] text-[#CBD5E1]',
    pointsClass: 'text-[#F4F6F8]',
  },
  speed_demon: {
    label: 'Speed Demon',
    badgeClass: 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]',
    pointsClass: 'text-[#10B981]',
  },
  speed_trap: {
    label: 'Speed Trap',
    badgeClass: 'border-cyan-400/35 bg-cyan-500/10 text-cyan-300',
    pointsClass: 'text-cyan-300',
  },
  tandem: {
    label: 'Tandem',
    badgeClass: 'border-violet-400/35 bg-violet-500/10 text-violet-300',
    pointsClass: 'text-violet-300',
  },
};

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
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const copyFriendInvite = useAppStore((s) => s.copyFriendInvite);
  const copyToClipboard = useAppStore((s) => s.copyToClipboard);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);

  const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [command, setCommand] = useState('');
  const [rightTab, setRightTab] = useState<RightPaneTab>('leaderboard');
  const [copiedIp, setCopiedIp] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const copiedIpTimerRef = useRef<number | null>(null);
  const copiedLogsTimerRef = useRef<number | null>(null);

  const isRunning = serverState.status === 'running' || serverState.status === 'starting';

  useEffect(() => {
    return () => {
      if (copiedIpTimerRef.current !== null) {
        window.clearTimeout(copiedIpTimerRef.current);
      }
      if (copiedLogsTimerRef.current !== null) {
        window.clearTimeout(copiedLogsTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (serverState.status !== 'running' || !serverState.startedAt) return;
    setNowTs(Date.now());
    const timer = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [serverState.status, serverState.startedAt]);

  const filteredLogs = useMemo(() => {
    if (streamFilter === 'all') return logs;
    return logs.filter((entry) => entry.stream === streamFilter);
  }, [logs, streamFilter]);

  const sortedLeaderboard = useMemo(() => {
    return [...serverState.leaderboard].sort(
      (a, b) => b.bestScore - a.bestScore || b.score - a.score
    );
  }, [serverState.leaderboard]);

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

  const activePort = serverState.port || config.serverConfig.port;
  const bestEndpoint =
    networkStatus.bestAddress || `${serverState.lanAddress || '127.0.0.1'}:${activePort}`;
  const localEndpoint = `127.0.0.1:${activePort}`;
  const meta = STATUS_META[serverState.status];
  const mapName = resolveMapDisplayName(config.nohesiSettings, installedMaps);
  const activePreset = getGameplayPreset(detectActivePreset(config.nohesiSettings));
  const uptimeLabel =
    serverState.status === 'running' ? formatUptime(serverState.startedAt, nowTs) : '--:--:--';

  const handleCopyEndpoint = async () => {
    await copyToClipboard(bestEndpoint, 'Endereço da Sala');
    setCopiedIp(true);
    if (copiedIpTimerRef.current !== null) {
      window.clearTimeout(copiedIpTimerRef.current);
    }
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
    if (copiedLogsTimerRef.current !== null) {
      window.clearTimeout(copiedLogsTimerRef.current);
    }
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

  const getLogLineClass = (entry: LogEntry): string => {
    if (/\[NoHesi Anti-Cheat\]/i.test(entry.line)) {
      return 'font-semibold text-[#FBBF24]';
    }
    if (entry.stream === 'stderr' || /\[ERROR\]|\[ERRO\]/i.test(entry.line)) {
      return 'text-[#FB7185]';
    }
    if (entry.stream === 'system') return 'text-[#F4F6F8]';
    if (/\[NOHESI_EVENT\]|SPEED DEMON|THREAD THE NEEDLE/i.test(entry.line)) {
      return 'text-[#F59E0B]';
    }
    if (/\[NoHesi\]/i.test(entry.line)) return 'text-[#CBD5E1]';
    if (/\[Rede\]|UPnP/i.test(entry.line)) return 'text-[#10B981]';
    return 'text-[#94A3B8]';
  };

  return (
    <div className="screen-enter flex min-h-0 flex-1 flex-col gap-4 lg:overflow-hidden">
      {/* Compact Top Telemetry & Server Control Header */}
      <header className="shrink-0 rounded-xl border border-white/[0.08] bg-[#0D1117] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Status Dot + Room Name + IP Copy */}
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${meta.badgeClass}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${meta.dotClass} ${
                  meta.pulse ? 'animate-pulse' : ''
                }`}
              />
              <span>{meta.label}</span>
            </span>

            <h1 className="truncate text-sm font-bold tracking-tight text-[#F4F6F8]">
              {config.serverConfig.name || 'Sala BeamMP NoHesi'}
            </h1>

            {serverState.pid && (
              <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 text-[11px] text-[#8292A8]">
                PID {serverState.pid}
              </span>
            )}

            <button
              type="button"
              onClick={handleCopyEndpoint}
              title="Copiar IP e porta da sala"
              className="telemetry-num inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#07090D] px-2.5 py-1 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.2]"
            >
              <span>{bestEndpoint}</span>
              {copiedIp ? (
                <Check className="h-3.5 w-3.5 text-[#10B981]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#8292A8]" />
              )}
            </button>
          </div>

          {/* Right: Crisp Primary & Secondary Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRunning || isBusy.serverAction}
              onClick={() => startServer(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Iniciar Sala</span>
            </button>

            <button
              type="button"
              disabled={!isRunning || isBusy.serverAction}
              onClick={() => stopServer()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/10 px-3.5 py-1.5 text-xs font-bold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Parar Sala</span>
            </button>

            <button
              type="button"
              disabled={!isRunning || isBusy.serverAction}
              onClick={() => restartServer()}
              title="Reiniciar Servidor"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-2.5 py-1.5 text-xs font-semibold text-[#94A3B8] transition-colors hover:border-white/[0.18] hover:text-[#F4F6F8] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCw className={`h-3.5 w-3.5 ${isBusy.serverAction ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">Reiniciar</span>
            </button>

            <div className="mx-0.5 hidden h-5 w-px bg-white/[0.08] sm:block" />

            <button
              type="button"
              disabled={isBusy.launchingGame}
              onClick={() => launchBeamMP(localEndpoint)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] hover:bg-[#19212E] disabled:opacity-50"
            >
              <Gamepad2 className="h-3.5 w-3.5 text-[#94A3B8]" />
              <span>Entrar no Jogo</span>
            </button>

            <button
              type="button"
              disabled={filteredLogs.length === 0}
              onClick={() => void handleCopyLogs()}
              title="Copiar logs filtrados para relatório de erro"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                copiedLogs
                  ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                  : 'border-white/[0.08] bg-[#131923] text-[#94A3B8] hover:border-white/[0.18] hover:text-[#F4F6F8]'
              }`}
            >
              {copiedLogs ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLogs ? 'Copiados' : 'Copiar Logs'}</span>
            </button>

            <button
              type="button"
              onClick={clearLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#94A3B8] transition-colors hover:border-white/[0.18] hover:text-[#F4F6F8]"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Limpar Logs</span>
            </button>
          </div>
        </div>

        {/* Compact Network & Invite Action Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                networkStatus.bestMethod === 'upnp-public'
                  ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                  : networkStatus.bestMethod !== 'lan'
                    ? 'border-white/[0.14] bg-[#131923] text-[#F4F6F8]'
                    : 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  networkStatus.bestMethod === 'upnp-public'
                    ? 'bg-[#10B981]'
                    : networkStatus.bestMethod !== 'lan'
                      ? 'bg-white'
                      : 'bg-[#F59E0B]'
                }`}
              />
              <span>{networkStatus.bestMethodLabel || 'Rede Local (LAN)'}</span>
            </span>

            <span>
              Localhost:{' '}
              <button
                type="button"
                onClick={() => copyToClipboard(localEndpoint, 'Localhost')}
                className="telemetry-num font-semibold text-[#F4F6F8] hover:underline"
              >
                {localEndpoint}
              </button>
            </span>

            {networkStatus.bestMethod === 'lan' && (
              <button
                type="button"
                onClick={() => openExternalUrl('https://www.radmin-vpn.com/')}
                className="inline-flex items-center gap-1 font-medium text-[#94A3B8] hover:text-[#F4F6F8]"
              >
                <span>· Radmin VPN</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => copyFriendInvite()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-2.5 py-1 text-[11px] font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18]"
            >
              <Share2 className="h-3 w-3 text-[#94A3B8]" />
              <span>Copiar Convite</span>
            </button>

            <button
              type="button"
              disabled={upnpBusy}
              onClick={() => setupUpnp(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-2.5 py-1 text-[11px] font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
            >
              {upnpBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Router
                  className={`h-3 w-3 ${
                    networkStatus.upnpStatus === 'mapped' ? 'text-[#10B981]' : 'text-[#94A3B8]'
                  }`}
                />
              )}
              <span>
                {upnpBusy
                  ? 'UPnP...'
                  : networkStatus.upnpStatus === 'mapped'
                    ? 'UPnP Ativo'
                    : 'Abrir UPnP'}
              </span>
            </button>

            <button
              type="button"
              disabled={firewallBusy}
              onClick={() => openFirewall()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-2.5 py-1 text-[11px] font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
            >
              {firewallBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ShieldCheck
                  className={`h-3 w-3 ${
                    networkStatus.firewallRuleAdded ? 'text-[#10B981]' : 'text-[#94A3B8]'
                  }`}
                />
              )}
              <span>{networkStatus.firewallRuleAdded ? 'Firewall OK' : 'Firewall'}</span>
            </button>
          </div>
        </div>

        {modStatus.pendingServerRestart && isRunning && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FCD34D]">
            <div className="flex min-w-0 items-center gap-2 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
              <span>
                Reinicia o servidor para aplicar alterações pendentes no Mod NoHesi e na configuração.
              </span>
            </div>
            <button
              type="button"
              disabled={isBusy.serverAction}
              onClick={() => void restartServer()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#F59E0B] px-2.5 py-1 text-[11px] font-bold text-[#07090D] transition-colors hover:bg-[#FBBF24] disabled:opacity-50"
            >
              <RotateCw className={`h-3 w-3 ${isBusy.serverAction ? 'animate-spin' : ''}`} />
              <span>Reiniciar Agora</span>
            </button>
          </div>
        )}

        {serverState.errorMessage && (
          <div className="mt-3 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#FDA4AF]">
            {serverState.errorMessage}
          </div>
        )}
      </header>

      {/* Main 2-Column Telemetry & Terminal Grid */}
      <section className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12 lg:overflow-hidden">
        {/* Left 8 Cols: Crisp #07090D Monospace Log Terminal */}
        <div className="flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#07090D] lg:col-span-8 lg:min-h-0">
          {/* Terminal Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0D1117] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#E11D48]" />
              <span className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                Consola BeamMP-Server
              </span>
              <span className="telemetry-num rounded bg-[#131923] px-2 py-0.5 text-[10px] text-[#94A3B8]">
                {filteredLogs.length} linhas
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'stdout', 'stderr', 'system'] as StreamFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStreamFilter(f)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    streamFilter === f
                      ? 'border-white/30 bg-[#131923] text-[#F4F6F8]'
                      : 'border-white/[0.08] bg-[#07090D] text-[#8292A8] hover:text-[#F4F6F8]'
                  }`}
                >
                  {f === 'all' ? 'Todos' : f}
                </button>
              ))}

              <div className="mx-1 h-4 w-px bg-white/[0.08]" />

              <button
                type="button"
                onClick={() => setAutoScroll((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  autoScroll
                    ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                    : 'border-white/[0.08] bg-[#07090D] text-[#8292A8] hover:text-[#F4F6F8]'
                }`}
                title={
                  autoScroll
                    ? 'Auto-scroll ativo (sobe na lista para pausar)'
                    : 'Auto-scroll pausado — clica para voltar ao fim'
                }
              >
                <ArrowDownToLine className="h-3 w-3" />
                <span>Auto-scroll</span>
              </button>
            </div>
          </div>

          {/* Monospace Log Stream */}
          <div
            ref={logBoxRef}
            onScroll={handleLogScroll}
            className="telemetry-num selectable min-h-0 flex-1 overflow-y-auto bg-[#07090D] p-3.5 text-[12px] leading-relaxed"
          >
            {filteredLogs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-[#8292A8]">
                <Terminal className="mb-2 h-6 w-6 opacity-40" />
                <p className="text-xs text-[#94A3B8]">Sem registos na consola.</p>
                <p className="mt-1 text-[11px] text-[#8292A8]">
                  Clica em <span className="font-semibold text-[#F4F6F8]">Iniciar Sala</span> para
                  arrancar o BeamMP-Server.exe.
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {filteredLogs.map((entry) => {
                  const isAntiCheat = /\[NoHesi Anti-Cheat\]/i.test(entry.line);
                  return (
                    <div
                      key={entry.id}
                      className={`flex gap-2.5 rounded px-1.5 py-0.5 ${
                        isAntiCheat
                          ? 'border-l-2 border-[#F59E0B] bg-[#F59E0B]/[0.09] hover:bg-[#F59E0B]/[0.14]'
                          : 'hover:bg-[#131923]/60'
                      }`}
                    >
                      <span className="shrink-0 text-[#8292A8]">{formatTime(entry.ts)}</span>
                      <span
                        className={`w-12 shrink-0 text-[10px] leading-5 font-semibold uppercase ${
                          isAntiCheat
                            ? 'text-[#F59E0B]'
                            : entry.stream === 'stderr'
                              ? 'text-[#E11D48]'
                              : entry.stream === 'system'
                                ? 'text-[#F4F6F8]'
                                : 'text-[#8292A8]'
                        }`}
                      >
                        {isAntiCheat ? 'shield' : entry.stream}
                      </span>
                      <span
                        className={`min-w-0 flex-1 break-words whitespace-pre-wrap ${getLogLineClass(entry)}`}
                      >
                        {entry.line}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Stdin Command Input */}
          <form
            onSubmit={handleSendCmd}
            className="flex shrink-0 items-center gap-2 border-t border-white/[0.08] bg-[#0D1117] px-3.5 py-2.5"
          >
            <span className="telemetry-num pl-1 text-xs font-bold text-[#E11D48]">&gt;</span>
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder={
                isRunning
                  ? 'Enviar comando para stdin do servidor (ex: help, say Olá)...'
                  : 'Inicia a sala para enviar comandos...'
              }
              disabled={!isRunning}
              className="telemetry-num flex-1 bg-transparent text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!isRunning || !command.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5 text-[#94A3B8]" />
              <span>Enviar</span>
            </button>
          </form>
        </div>

        {/* Right 4 Cols: Quick Room Stats + Live Top Players Leaderboard */}
        <div className="flex min-h-[340px] flex-1 flex-col gap-4 lg:col-span-4 lg:min-h-0 lg:overflow-hidden">
          {/* Quick Room Stats Card */}
          <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#0D1117] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-[#94A3B8] uppercase">
                Telemetria da Sala
              </span>
              <span className="telemetry-num text-[11px] text-[#8292A8]">
                Porta {activePort}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-white/[0.06] bg-[#07090D] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#8292A8] uppercase">
                  <Clock className="h-3 w-3" />
                  <span>Uptime</span>
                </div>
                <div className="telemetry-num mt-1 text-sm font-bold text-[#F4F6F8]">
                  {uptimeLabel}
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.06] bg-[#07090D] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#8292A8] uppercase">
                  <Users className="h-3 w-3" />
                  <span>Jogadores</span>
                </div>
                <div className="telemetry-num mt-1 text-sm font-bold text-[#F4F6F8]">
                  {serverState.players.length}{' '}
                  <span className="text-xs font-normal text-[#8292A8]">
                    / {config.serverConfig.maxPlayers}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.06] bg-[#07090D] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#8292A8] uppercase">
                  <Map className="h-3 w-3" />
                  <span>Mapa Ativo</span>
                </div>
                <div className="mt-1 truncate text-xs font-bold text-[#F4F6F8]" title={mapName}>
                  {mapName}
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.06] bg-[#07090D] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#8292A8] uppercase">
                  <Sliders className="h-3 w-3" />
                  <span>Preset</span>
                </div>
                <div className="mt-1 truncate text-xs font-bold text-[#F4F6F8]">
                  {activePreset ? activePreset.shortLabel : 'Custom'}
                </div>
              </div>
            </div>
          </div>

          {/* Live Top Players Leaderboard / Players / Feed */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1117]">
            <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-white/[0.08] bg-[#07090D] p-1.5">
              <button
                type="button"
                onClick={() => setRightTab('leaderboard')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  rightTab === 'leaderboard'
                    ? 'bg-[#131923] text-[#F4F6F8] ring-1 ring-white/[0.12]'
                    : 'text-[#8292A8] hover:text-[#F4F6F8]'
                }`}
              >
                <Trophy
                  className={`h-3.5 w-3.5 shrink-0 ${
                    rightTab === 'leaderboard' ? 'text-[#E11D48]' : 'text-[#8292A8]'
                  }`}
                />
                <span>Ranking</span>
              </button>

              <button
                type="button"
                onClick={() => setRightTab('players')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  rightTab === 'players'
                    ? 'bg-[#131923] text-[#F4F6F8] ring-1 ring-white/[0.12]'
                    : 'text-[#8292A8] hover:text-[#F4F6F8]'
                }`}
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span>Pilotos</span>
                <span className="telemetry-num text-[10px] opacity-80">
                  ({serverState.players.length})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRightTab('nearmiss')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  rightTab === 'nearmiss'
                    ? 'bg-[#131923] text-[#F4F6F8] ring-1 ring-white/[0.12]'
                    : 'text-[#8292A8] hover:text-[#F4F6F8]'
                }`}
              >
                <Flame
                  className={`h-3.5 w-3.5 shrink-0 ${
                    rightTab === 'nearmiss' ? 'text-[#E11D48]' : 'text-[#8292A8]'
                  }`}
                />
                <span>Feed</span>
                <span className="telemetry-num text-[10px] opacity-80">
                  ({nearMissFeed.length})
                </span>
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {rightTab === 'leaderboard' && (
                <div className="space-y-2">
                  {sortedLeaderboard.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center text-[#8292A8]">
                      <Trophy className="mb-2 h-6 w-6 opacity-35" />
                      <div className="text-xs font-medium text-[#94A3B8]">
                        Sem pontuações ainda
                      </div>
                      <p className="mt-1 max-w-[220px] text-[11px] text-[#8292A8]">
                        Assim que os pilotos fizerem Near-Miss na autoestrada, o ranking aparece em
                        tempo real.
                      </p>
                    </div>
                  ) : (
                    sortedLeaderboard.map((entry, index) => {
                      const rank = index + 1;
                      const rankClass =
                        rank === 1
                          ? 'border-white/30 bg-white text-[#07090D]'
                          : rank === 2
                            ? 'border-white/[0.16] bg-[#131923] text-[#F4F6F8]'
                            : rank === 3
                              ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]'
                              : 'border-white/[0.08] bg-[#131923] text-[#8292A8]';

                      return (
                        <div
                          key={entry.id}
                          className="rounded-lg border border-white/[0.08] bg-[#07090D] p-3 transition-colors hover:border-white/[0.16]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`telemetry-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold ${rankClass}`}
                              >
                                {rank}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-xs font-bold text-[#F4F6F8]">
                                  {entry.name}
                                </div>
                                <div className="telemetry-num text-[10px] text-[#8292A8]">
                                  {entry.nearMisses} cortes · atual {formatScore(entry.score)}
                                </div>
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="telemetry-num text-sm font-bold text-[#F4F6F8]">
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
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {rightTab === 'players' && (
                <div className="space-y-2">
                  {serverState.players.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center text-[#8292A8]">
                      <Users className="mb-2 h-6 w-6 opacity-35" />
                      <div className="text-xs font-medium text-[#94A3B8]">
                        Nenhum piloto conectado
                      </div>
                      <p className="mt-1 text-[11px] text-[#8292A8]">
                        Partilha o endereço <span className="telemetry-num">{bestEndpoint}</span>.
                      </p>
                    </div>
                  ) : (
                    serverState.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                          <span className="text-xs font-semibold text-[#F4F6F8]">{p.name}</span>
                        </div>
                        <span className="telemetry-num rounded border border-white/[0.08] bg-[#131923] px-2 py-0.5 text-[10px] text-[#94A3B8]">
                          ID #{p.id}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {rightTab === 'nearmiss' && (
                <div className="space-y-2">
                  {nearMissFeed.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center text-[#8292A8]">
                      <Activity className="mb-2 h-6 w-6 opacity-35" />
                      <div className="text-xs font-medium text-[#94A3B8]">
                        Feed Near-Miss em espera
                      </div>
                      <p className="mt-1 max-w-[220px] text-[11px] text-[#8292A8]">
                        Near Miss, Close Call, Wrong-Way, Thread the Needle, Speed Demon, Speed Trap
                        e Tandem aparecem aqui ao vivo.
                      </p>
                    </div>
                  ) : (
                    nearMissFeed.map((ev) => {
                      const kind: BonusEventKind =
                        ev.kind in BONUS_STYLES ? ev.kind : 'near_miss';
                      const style = BONUS_STYLES[kind];
                      return (
                        <div
                          key={ev.id}
                          className="rounded-lg border border-white/[0.08] bg-[#07090D] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${style.badgeClass}`}
                            >
                              {renderBonusIcon(kind, 'h-3 w-3')}
                              <span>{style.label}</span>
                            </span>
                            <span className="telemetry-num text-[10px] text-[#8292A8]">
                              {formatTime(ev.ts)}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-baseline justify-between gap-2">
                            <span className="truncate text-xs font-bold text-[#F4F6F8]">
                              {ev.playerName}
                            </span>
                            <span
                              className={`telemetry-num shrink-0 text-xs font-bold ${style.pointsClass}`}
                            >
                              +{formatScore(ev.points)} pts
                            </span>
                          </div>
                          <div className="telemetry-num mt-0.5 flex items-center justify-between text-[11px] text-[#8292A8]">
                            <span>Combo x{ev.multiplier.toFixed(1)}</span>
                            <span>{Math.round(ev.speedKmh)} km/h</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
