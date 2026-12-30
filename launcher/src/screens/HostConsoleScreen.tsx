import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  Crosshair,
  Eraser,
  ExternalLink,
  Flame,
  Gamepad2,
  Gauge,
  Info,
  Loader2,
  Play,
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
import type { BonusEventKind, LogEntry } from '../types/ipc';
import {
  getInviteMethodTone,
  resolveMapDisplayName,
  useAppStore,
} from '../store/useAppStore';
import {
  BONUS_EVENT_META,
  detectActivePreset,
  getGameplayPreset,
} from '../constants/presets';
import { CopyField } from '../components/CopyField';
import { StatusBadge, type BadgeTone } from '../components/StatusBadge';

type StreamFilter = 'all' | 'stdout' | 'stderr' | 'system';
type RightPaneTab = 'leaderboard' | 'players' | 'nearmiss';

const STATUS_META: Record<
  'stopped' | 'starting' | 'running' | 'error',
  { label: string; tone: BadgeTone; pulse: boolean }
> = {
  stopped: { label: 'Parado', tone: 'slate', pulse: false },
  starting: { label: 'A Iniciar...', tone: 'amber', pulse: true },
  running: { label: 'Online', tone: 'emerald', pulse: true },
  error: { label: 'Erro', tone: 'crimson', pulse: false },
};

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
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
      return <Gauge className={className} />;
    case 'near_miss':
    default:
      return <Zap className={className} />;
  }
}

export const HostConsoleScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const installedMaps = useAppStore((s) => s.installedMaps);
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
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);

  const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [command, setCommand] = useState('');
  const [rightTab, setRightTab] = useState<RightPaneTab>('leaderboard');

  const terminalEndRef = useRef<HTMLDivElement | null>(null);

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
    if (autoScroll) {
      terminalEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [filteredLogs, autoScroll]);

  const activePort = serverState.port || config.serverConfig.port;
  const bestEndpoint =
    networkStatus.bestAddress || `${serverState.lanAddress || '127.0.0.1'}:${activePort}`;
  const localEndpoint = `127.0.0.1:${activePort}`;
  const inviteTone = getInviteMethodTone(networkStatus.bestMethod);
  const isRunning = serverState.status === 'running' || serverState.status === 'starting';
  const meta = STATUS_META[serverState.status];
  const mapName = resolveMapDisplayName(config.nohesiSettings, installedMaps);
  const activePreset = getGameplayPreset(detectActivePreset(config.nohesiSettings));

  const handleSendCmd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    const ok = await sendServerCommand(command);
    if (ok) setCommand('');
  };

  const getLogLineClass = (entry: LogEntry): string => {
    if (entry.stream === 'stderr' || /\[ERROR\]|\[ERRO\]/i.test(entry.line)) {
      return 'text-[#FF5C7A]';
    }
    if (entry.stream === 'system') return 'text-[#00E5FF]';
    if (/\[NOHESI_EVENT\]|SPEED DEMON|THREAD THE NEEDLE/i.test(entry.line)) {
      return 'text-[#C084FC]';
    }
    if (/\[NoHesi\]/i.test(entry.line)) return 'text-cyan-200';
    if (/\[Rede\]|UPnP/i.test(entry.line)) return 'text-emerald-300';
    return 'text-slate-200';
  };

  return (
    <div className="screen-enter flex h-full flex-col gap-3.5 overflow-hidden px-6 py-4">
      {/* Top Glassmorphic Control & Network Bar */}
      <section className="glass-card shrink-0 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge label={meta.label} tone={meta.tone} pulse={meta.pulse} />

            {serverState.pid && (
              <span className="telemetry-num rounded-md border border-slate-400/20 bg-[#07090E]/90 px-2 py-1 text-[11px] text-slate-400">
                PID {serverState.pid}
              </span>
            )}

            <span className="hidden rounded-md border border-slate-400/15 bg-[#07090E]/75 px-2 py-1 text-[11px] font-medium text-slate-300 xl:inline-block">
              {mapName} · {activePreset ? activePreset.shortLabel : 'Custom'}
            </span>

            <div className="mx-1 hidden h-5 w-px bg-slate-400/20 sm:block" />

            <button
              type="button"
              disabled={isRunning || isBusy.serverAction}
              onClick={() => startServer(false)}
              className="cta-shimmer inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-1.5 text-xs font-bold text-[#07090E] transition-all hover:bg-[#33ECFF] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Iniciar</span>
            </button>

            <button
              type="button"
              disabled={!isRunning || isBusy.serverAction}
              onClick={() => stopServer()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF2E55]/45 bg-[#FF2E55]/15 px-3.5 py-1.5 text-xs font-bold text-[#FF5C7A] transition-all hover:bg-[#FF2E55]/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Parar</span>
            </button>

            <button
              type="button"
              disabled={!isRunning || isBusy.serverAction}
              onClick={() => restartServer()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/20 bg-[#171E2F] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCw className={`h-3.5 w-3.5 ${isBusy.serverAction ? 'animate-spin' : ''}`} />
              <span>Reiniciar</span>
            </button>
          </div>

          {/* Quick Host Connection Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyFriendInvite()}
              className="cta-shimmer inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-bold text-[#07090E] shadow-md shadow-emerald-400/20 transition-all hover:bg-emerald-300"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Copiar Convite</span>
            </button>

            <button
              type="button"
              disabled={upnpBusy}
              onClick={() => setupUpnp(false)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                networkStatus.upnpStatus === 'mapped'
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-[#00E5FF]/40 bg-[#00E5FF]/12 text-[#00E5FF] hover:bg-[#00E5FF]/22'
              }`}
            >
              {upnpBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Router className="h-3.5 w-3.5" />
              )}
              <span>
                {upnpBusy
                  ? 'A abrir UPnP...'
                  : networkStatus.upnpStatus === 'mapped'
                    ? 'UPnP Ativo'
                    : 'Abrir Porta (UPnP)'}
              </span>
            </button>

            <button
              type="button"
              disabled={firewallBusy}
              onClick={() => openFirewall()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                networkStatus.firewallRuleAdded
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-slate-400/20 bg-[#171E2F] text-slate-200 hover:border-amber-400/45 hover:text-amber-200'
              }`}
            >
              {firewallBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>
                {networkStatus.firewallRuleAdded ? 'Firewall Liberada' : 'Liberar Firewall'}
              </span>
            </button>

            <button
              type="button"
              disabled={isBusy.launchingGame}
              onClick={() => launchBeamMP(localEndpoint)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/20 bg-[#171E2F] px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF] disabled:opacity-50"
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Abrir BeamMP</span>
            </button>
          </div>
        </div>

        {/* Smart Connection Address + Localhost Row */}
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-12">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-400/15 bg-[#07090E]/85 px-3 py-2 md:col-span-7">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Endereço para Amigos
                </span>
                <StatusBadge
                  label={networkStatus.bestMethodLabel || 'Apenas Rede Local (LAN)'}
                  tone={inviteTone}
                  pulse={isRunning && inviteTone !== 'amber'}
                  size="xs"
                />
              </div>
              <div className="telemetry-num selectable mt-0.5 truncate text-xs font-bold text-[#00E5FF]">
                {bestEndpoint}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyFriendInvite()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-2.5 py-1 text-[11px] font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/22"
            >
              <Share2 className="h-3 w-3" />
              <span>Copiar Convite</span>
            </button>
          </div>

          <div className="md:col-span-5">
            <CopyField
              label="Localhost (Tu próprio)"
              value={localEndpoint}
              toastLabel="Localhost"
              compact
              accent="slate"
            />
          </div>
        </div>

        {serverState.errorMessage && (
          <div className="mt-3 rounded-lg border border-[#FF2E55]/40 bg-[#FF2E55]/10 px-3 py-2 text-xs text-[#FF8CA0]">
            {serverState.errorMessage}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#07090E]/70 px-3 py-1.5 text-[11px] text-slate-400">
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
            {networkStatus.bestMethod === 'upnp-public' ? (
              <span>
                <strong className="text-emerald-300">Ligação Direta pronta!</strong> Clica em{' '}
                <strong className="text-slate-200">Copiar Convite</strong> e envia ao teu colega no
                Discord/WhatsApp.
              </span>
            ) : networkStatus.bestMethod !== 'lan' ? (
              <span>
                <strong className="text-[#00E5FF]">{networkStatus.bestMethodLabel} detetado!</strong>{' '}
                Certifica-te que o teu colega está na mesma sala VPN e envia o convite acima.
              </span>
            ) : (
              <span>
                Só rede local detetada. Tenta{' '}
                <strong className="text-[#00E5FF]">Abrir Porta (UPnP)</strong> acima ou usa{' '}
                <strong className="text-slate-200">Radmin VPN</strong> (sem mexer no router).
              </span>
            )}
          </div>

          {networkStatus.bestMethod === 'lan' && (
            <button
              type="button"
              onClick={() => openExternalUrl('https://www.radmin-vpn.com/')}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#00E5FF] hover:underline"
            >
              <span>Instalar Radmin VPN</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
        </div>
      </section>

      {/* Main Split Workspace: 65% Terminal / 35% Telemetry & Leaderboard */}
      <section className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left 65% (8 cols): Live Terminal */}
        <div className="glass-card flex min-h-0 flex-col overflow-hidden rounded-2xl lg:col-span-8">
          {/* Terminal Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 bg-[#0A0D14]/90 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#00E5FF]" />
              <span className="text-xs font-bold tracking-wide text-slate-200 uppercase">
                Consola BeamMP-Server
              </span>
              <span className="telemetry-num rounded bg-[#171E2F] px-1.5 py-0.5 text-[10px] text-slate-400">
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
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-slate-400/15 bg-[#07090E] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f === 'all' ? 'Todos' : f}
                </button>
              ))}

              <div className="mx-1 h-4 w-px bg-slate-400/20" />

              <button
                type="button"
                onClick={() => setAutoScroll((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  autoScroll
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                    : 'border-slate-400/15 bg-[#07090E] text-slate-400 hover:text-slate-200'
                }`}
                title="Rolar automaticamente para a última linha"
              >
                <ArrowDownToLine className="h-3 w-3" />
                <span>Auto-scroll</span>
              </button>

              <button
                type="button"
                onClick={clearLogs}
                className="inline-flex items-center gap-1 rounded-md border border-slate-400/15 bg-[#07090E] px-2 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:border-[#FF2E55]/40 hover:text-[#FF5C7A]"
                title="Limpar consola"
              >
                <Eraser className="h-3 w-3" />
                <span>Limpar</span>
              </button>
            </div>
          </div>

          {/* Terminal Log Stream */}
          <div className="telemetry-num selectable min-h-0 flex-1 overflow-y-auto bg-[#06080D] p-3 text-[12px] leading-relaxed">
            {filteredLogs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
                <Terminal className="mb-2 h-6 w-6 opacity-40" />
                <p className="text-xs">Sem registos na consola.</p>
                <p className="mt-1 text-[11px] text-slate-600">
                  Clica em <span className="text-[#00E5FF]">Iniciar</span> para arrancar o
                  BeamMP-Server.exe.
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {filteredLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex gap-2 rounded px-1.5 py-0.5 hover:bg-[#101521]/75"
                  >
                    <span className="shrink-0 text-slate-600">{formatTime(entry.ts)}</span>
                    <span
                      className={`w-12 shrink-0 text-[10px] leading-5 font-semibold uppercase ${
                        entry.stream === 'stderr'
                          ? 'text-[#FF2E55]'
                          : entry.stream === 'system'
                            ? 'text-[#00E5FF]'
                            : 'text-slate-500'
                      }`}
                    >
                      {entry.stream}
                    </span>
                    <span className={`break-all whitespace-pre-wrap ${getLogLineClass(entry)}`}>
                      {entry.line}
                    </span>
                  </div>
                ))}
                <div ref={terminalEndRef} />
              </div>
            )}
          </div>

          {/* Stdin Command Input */}
          <form
            onSubmit={handleSendCmd}
            className="flex items-center gap-2 border-t border-slate-400/15 bg-[#0A0D14]/90 p-2.5"
          >
            <span className="telemetry-num pl-1 text-xs font-bold text-[#00E5FF]">&gt;</span>
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder={
                isRunning
                  ? 'Enviar comando para stdin do servidor (ex: help, say Olá)...'
                  : 'Inicia o servidor para enviar comandos...'
              }
              disabled={!isRunning}
              className="telemetry-num flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!isRunning || !command.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/22 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Enviar</span>
            </button>
          </form>
        </div>

        {/* Right 35% (4 cols): Leaderboard / Players / 5-Kind Near-Miss & Combo Feed */}
        <div className="glass-card flex min-h-0 flex-col overflow-hidden rounded-2xl lg:col-span-4">
          {/* Pane Tabs */}
          <div className="grid grid-cols-3 gap-1 border-b border-slate-400/15 bg-[#0A0D14]/90 p-1.5">
            <button
              type="button"
              onClick={() => setRightTab('leaderboard')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-semibold transition-colors ${
                rightTab === 'leaderboard'
                  ? 'bg-[#171E2F] text-[#00E5FF] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Ranking</span>
            </button>

            <button
              type="button"
              onClick={() => setRightTab('players')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-semibold transition-colors ${
                rightTab === 'players'
                  ? 'bg-[#171E2F] text-[#00E5FF] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Jogadores ({serverState.players.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setRightTab('nearmiss')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-semibold transition-colors ${
                rightTab === 'nearmiss'
                  ? 'bg-[#171E2F] text-[#C084FC] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Feed ({nearMissFeed.length})</span>
            </button>
          </div>

          {/* Tab Body */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {rightTab === 'leaderboard' && (
              <div className="space-y-2">
                {sortedLeaderboard.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
                    <Trophy className="mb-2 h-7 w-7 opacity-35" />
                    <div className="text-xs font-medium text-slate-400">
                      Sem pontuações ainda
                    </div>
                    <p className="mt-1 max-w-[220px] text-[11px] text-slate-500">
                      Assim que os jogadores fizerem Near-Miss na autoestrada, o ranking aparece
                      aqui em tempo real.
                    </p>
                  </div>
                ) : (
                  sortedLeaderboard.map((entry, index) => {
                    const rank = index + 1;
                    const rankColor =
                      rank === 1
                        ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                        : rank === 2
                          ? 'border-slate-300/40 bg-slate-300/10 text-slate-200'
                          : rank === 3
                            ? 'border-orange-500/40 bg-orange-500/15 text-orange-300'
                            : 'border-slate-400/20 bg-[#101521] text-slate-400';

                    return (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-slate-400/15 bg-[#07090E]/80 p-3 transition-colors hover:border-[#00E5FF]/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`telemetry-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold ${rankColor}`}
                            >
                              #{rank}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-slate-100">
                                {entry.name}
                              </div>
                              <div className="telemetry-num text-[10px] text-slate-400">
                                {entry.nearMisses} cortes · atual {formatScore(entry.score)}
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="telemetry-num text-sm font-extrabold text-[#00E5FF]">
                              {formatScore(entry.bestScore)}
                            </div>
                            <div className="telemetry-num text-[10px] text-slate-400">
                              <span className="font-semibold text-[#C084FC]">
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
                  <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
                    <Users className="mb-2 h-7 w-7 opacity-35" />
                    <div className="text-xs font-medium text-slate-400">
                      Nenhum jogador conectado
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Partilha o endereço <span className="telemetry-num">{bestEndpoint}</span>.
                    </p>
                  </div>
                ) : (
                  serverState.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-slate-400/15 bg-[#07090E]/80 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/70" />
                        <span className="text-xs font-semibold text-slate-100">{p.name}</span>
                      </div>
                      <span className="telemetry-num rounded border border-slate-400/20 bg-[#101521] px-2 py-0.5 text-[10px] text-slate-400">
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
                  <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
                    <Activity className="mb-2 h-7 w-7 opacity-35" />
                    <div className="text-xs font-medium text-slate-400">
                      Feed Near-Miss &amp; Combos em espera
                    </div>
                    <p className="mt-1 max-w-[230px] text-[11px] text-slate-500">
                      Near Miss, Close Call, Wrong-Way, Thread the Needle e Speed Demon aparecerão
                      aqui ao vivo.
                    </p>
                  </div>
                ) : (
                  nearMissFeed.map((ev) => {
                    const kind: BonusEventKind =
                      ev.kind in BONUS_EVENT_META ? ev.kind : 'near_miss';
                    const style = BONUS_EVENT_META[kind];
                    return (
                      <div
                        key={ev.id}
                        className={`rounded-xl border p-2.5 transition-all ${style.cardClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase ${style.badgeClass}`}
                          >
                            {renderBonusIcon(kind, 'h-3 w-3')}
                            <span>{style.label}</span>
                          </span>
                          <span className="telemetry-num text-[10px] text-slate-500">
                            {formatTime(ev.ts)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <span className="truncate text-xs font-bold text-slate-100">
                            {ev.playerName}
                          </span>
                          <span
                            className={`telemetry-num shrink-0 text-xs font-extrabold ${style.pointsClass}`}
                          >
                            +{formatScore(ev.points)} pts
                          </span>
                        </div>
                        <div className="telemetry-num mt-0.5 flex items-center justify-between text-[11px] text-slate-400">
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
      </section>
    </div>
  );
};
