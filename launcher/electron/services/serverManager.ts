import { ChildProcess, execFile, spawn } from 'child_process';
import crypto from 'crypto';
import dgram from 'dgram';
import { EventEmitter } from 'events';
import fs from 'fs';
import net from 'net';
import path from 'path';
import type {
  ActionResult,
  BonusEventKind,
  LeaderboardEntry,
  LogEntry,
  NearMissEvent,
  NoHesiSettings,
  PersistedAppConfig,
  PlayerInfo,
  ServerConfig,
  ServerState,
} from '../../src/types/ipc';
import { DEFAULT_SERVER_CONFIG, resolveMapPathFromSettings } from '../store';
import {
  getSystemRoot,
  isWindowsProcessRunningAsync,
  resolveSystem32Tool,
} from './detector';
import { syncModAll } from './modSync';

const MAX_LOG_ENTRIES = 500;
const MAX_OUTPUT_BUFFER_BYTES = 64 * 1024; // 64 KB cap per output stream buffer
const ANSI_REGEX = /\u001b\[[0-9;]*m/g;
const CHAT_TAG_REGEX = /\[CHAT\]/i;
const AUTHENTICATED_EVENT_LINE_RE =
  /^((?:\[[^\]]*\]\s*)*)\[NOHESI_EVENT:([A-Fa-f0-9]{16,64})\](.*)$/;
const LEGACY_EVENT_LINE_RE = /^((?:\[[^\]]*\]\s*)*)\[NOHESI_EVENT\](.*)$/;

const VALID_BONUS_EVENT_KINDS = new Set<BonusEventKind>([
  'near_miss',
  'close_call',
  'wrong_way',
  'thread_needle',
  'speed_demon',
  'speed_trap',
  'tandem',
]);

const BONUS_EVENT_LABELS: Record<BonusEventKind, string> = {
  near_miss: 'NEAR MISS',
  close_call: 'CLOSE CALL',
  wrong_way: 'WRONG WAY',
  thread_needle: 'THREAD THE NEEDLE',
  speed_demon: 'SPEED DEMON',
  speed_trap: 'SPEED TRAP',
  tandem: 'TANDEM',
};

export type ParsedServerLine =
  | { kind: 'players'; players: PlayerInfo[] }
  | { kind: 'leaderboard'; entries: LeaderboardEntry[] }
  | {
      kind: 'near_miss';
      event: Omit<NearMissEvent, 'id' | 'ts'>;
    }
  | {
      kind: 'speed_trap_record';
      trapId: string;
      trapName: string;
      holder: string;
      speedKmh: number;
      vehicle: string;
    }
  | {
      kind: 'duel_start';
      durationSec: number;
      startedBy: string;
    }
  | {
      kind: 'duel_end';
      winnerName: string;
      winnerScore: number;
    }
  | {
      kind: 'room_env';
      presetId?: string;
      hour24?: number;
      play?: boolean;
      setBy: string;
    }
  | { kind: 'server_ready' }
  | { kind: 'player_join'; name: string }
  | { kind: 'player_leave'; name: string };

function finiteNumber(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function finiteRounded(raw: unknown, fallback = 0): number {
  return Math.round(finiteNumber(raw, fallback));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokensEqualConstantTime(a: string, b: string): boolean {
  const bufA = Buffer.from(a.toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function writeFileAtomicSync(targetPath: string, content: string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${Math.random()
    .toString(16)
    .slice(2, 8)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf-8');
    fs.renameSync(tmpPath, targetPath);
  } finally {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore temp cleanup failure
    }
  }
}

function escapeTomlString(value: string): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
}

/**
 * Pure testable helper: scrubs non-empty AuthKey occurrences case-insensitively from server logs.
 */
export function scrubAuthKeyFromLine(line: string, authKey: string): string {
  const secret = (authKey || '').trim();
  if (!secret || !line) return line;
  const re = new RegExp(escapeRegExp(secret), 'gi');
  return line.replace(re, '[REDACTED]');
}

/**
 * Pure testable helper: generates BeamMP `ServerConfig.toml` following the verified `[General]` schema.
 */
export function generateServerConfigToml(cfg: ServerConfig, nohesi: NoHesiSettings): string {
  const mapPath = resolveMapPathFromSettings(nohesi, cfg.map);
  const port = Math.max(1024, Math.min(65535, Math.round(Number(cfg.port) || 30814)));
  const maxPlayers = Math.max(1, Math.min(100, Math.round(Number(cfg.maxPlayers) || 10)));
  const rawUserMaxCars = finiteRounded(cfg.maxCars, DEFAULT_SERVER_CONFIG.maxCars);
  const userMaxCars = Math.max(
    1,
    Math.min(200, rawUserMaxCars === 0 ? DEFAULT_SERVER_CONFIG.maxCars : rawUserMaxCars)
  );
  const sharedTrafficCars = Math.min(16, Math.max(0, finiteRounded(nohesi?.trafficCount, 0)));
  const trafficHeadroom = sharedTrafficCars > 0 ? Math.max(16, sharedTrafficCars + 4) : 0;
  const maxCars = Math.max(1, Math.min(200, Math.max(userMaxCars, trafficHeadroom)));
  const cleanAuthKey = (cfg.authKey || '').trim();

  const lines = [
    '# Generated by BeamNG NoHesi Launcher',
    '[General]',
    `AuthKey = "${escapeTomlString(cleanAuthKey)}"`,
    `Debug = ${Boolean(cfg.debug)}`,
    `Description = "${escapeTomlString(cfg.description)}"`,
    'LogChat = true',
    `Map = "${escapeTomlString(mapPath)}"`,
    `MaxCars = ${maxCars}`,
    `MaxPlayers = ${maxPlayers}`,
    `Name = "${escapeTomlString(cfg.name || 'NoHesi Server')}"`,
    `Port = ${port}`,
    `Private = ${Boolean(cfg.isPrivate)}`,
    'ResourceFolder = "Resources"',
    'Tags = "freeroam,nohesi"',
    '',
  ];

  return lines.join('\n');
}

function extractAuthenticatedEventJson(
  line: string,
  expectedIpcToken?: string
): string | null {
  if (CHAT_TAG_REGEX.test(line)) {
    return null;
  }

  const token = (expectedIpcToken || '').trim();
  if (token) {
    const authMatch = line.match(AUTHENTICATED_EVENT_LINE_RE);
    if (!authMatch) return null;
    const prefix = authMatch[1] || '';
    if (CHAT_TAG_REGEX.test(prefix)) return null;
    const receivedToken = authMatch[2];
    if (!tokensEqualConstantTime(receivedToken, token)) {
      return null;
    }
    return authMatch[3].trim();
  }

  const legacyMatch = line.match(LEGACY_EVENT_LINE_RE);
  if (!legacyMatch) return null;
  const prefix = legacyMatch[1] || '';
  if (CHAT_TAG_REGEX.test(prefix)) return null;
  return legacyMatch[2].trim();
}

/**
 * Pure testable helper: parses structured `[NOHESI_EVENT:<token>]{...}` JSON output from
 * `mod/server/main.lua` as well as standard BeamMP-Server console lines.
 * Strictly ignores `[CHAT]` lines for BOTH structured events and join/leave fallback regexes.
 */
export function parseServerLine(
  rawLine: string,
  expectedIpcToken?: string
): ParsedServerLine | null {
  const line = rawLine.replace(ANSI_REGEX, '').trim();
  if (!line) return null;

  // Never parse structured events or join/leave fallback regexes from player chat lines
  if (CHAT_TAG_REGEX.test(line)) {
    return null;
  }

  const jsonPart = extractAuthenticatedEventJson(line, expectedIpcToken);
  if (jsonPart !== null) {
    try {
      const payload = JSON.parse(jsonPart) as Record<string, unknown>;
      if (payload.type === 'players' && payload.players && typeof payload.players === 'object') {
        const rawPlayers = Array.isArray(payload.players)
          ? payload.players
          : Object.values(payload.players as Record<string, unknown>);
        const players: PlayerInfo[] = rawPlayers
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .map((p, idx) => ({
            id:
              typeof p.id === 'number' && Number.isFinite(p.id)
                ? Math.round(p.id)
                : idx,
            name: String(p.name ?? `Player ${idx}`),
          }));
        return { kind: 'players', players };
      }

      if (payload.type === 'leaderboard' && payload.entries && typeof payload.entries === 'object') {
        const rawEntries = Array.isArray(payload.entries)
          ? payload.entries
          : Object.values(payload.entries as Record<string, unknown>);
        const entries: LeaderboardEntry[] = rawEntries
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .map((e, idx) => ({
            id:
              typeof e.id === 'number' && Number.isFinite(e.id)
                ? Math.round(e.id)
                : idx,
            name: String(e.name ?? `Player ${idx}`),
            score: finiteRounded(e.score, 0),
            bestScore: finiteRounded(e.bestScore, 0),
            multiplier: finiteNumber(e.multiplier, 1),
            nearMisses: finiteRounded(e.nearMisses, 0),
            speedKmh: finiteRounded(e.speedKmh, 0),
          }));
        return { kind: 'leaderboard', entries };
      }

      if (payload.type === 'near_miss') {
        const rawKind = typeof payload.kind === 'string' ? payload.kind.trim() : '';
        const eventKind: BonusEventKind = VALID_BONUS_EVENT_KINDS.has(
          rawKind as BonusEventKind
        )
          ? (rawKind as BonusEventKind)
          : 'near_miss';
        return {
          kind: 'near_miss',
          event: {
            playerName: String(payload.playerName ?? 'Unknown'),
            kind: eventKind,
            points: finiteRounded(payload.points, 0),
            multiplier: finiteNumber(payload.multiplier, 1),
            speedKmh: finiteRounded(payload.speedKmh, 0),
          },
        };
      }

      if (payload.type === 'speed_trap_record') {
        return {
          kind: 'speed_trap_record',
          trapId: String(payload.trapId ?? ''),
          trapName: String(payload.trapName ?? payload.trapId ?? 'Radar'),
          holder: String(payload.holder ?? 'Unknown'),
          speedKmh: finiteRounded(payload.speedKmh, 0),
          vehicle: String(payload.vehicle ?? ''),
        };
      }

      if (payload.type === 'duel_start') {
        return {
          kind: 'duel_start',
          durationSec: finiteRounded(payload.durationSec, 0),
          startedBy: String(payload.startedBy ?? 'Host'),
        };
      }

      if (payload.type === 'duel_end') {
        return {
          kind: 'duel_end',
          winnerName: String(payload.winnerName ?? ''),
          winnerScore: finiteRounded(payload.winnerScore, 0),
        };
      }

      if (payload.type === 'room_env') {
        const rawHour = Number(payload.hour24);
        return {
          kind: 'room_env',
          presetId: typeof payload.presetId === 'string' ? payload.presetId : undefined,
          hour24: Number.isFinite(rawHour) ? rawHour : undefined,
          play: typeof payload.play === 'boolean' ? payload.play : undefined,
          setBy: String(payload.setBy ?? 'Host'),
        };
      }
    } catch {
      return null;
    }
    return null;
  }

  if (
    /ALL SYSTEMS STARTED SUCCESSFULLY/i.test(line) ||
    /ALL SYSTEMS READY/i.test(line) ||
    /Server started/i.test(line) ||
    /Listening on\s+/i.test(line) ||
    /Authenticated with BeamMP/i.test(line)
  ) {
    return { kind: 'server_ready' };
  }

  const IGNORED_SYSTEM_PLAYER_NAMES_RE =
    /^(?:server|client|new client|connection|vehicle data network|vehicle event network)$/i;

  // BeamMP-Server v3.9.3 join format: `[INFO] PlayerName : Connected`
  const v39JoinMatch =
    line.match(/(?:\[INFO\]|\])\s*([A-Za-z0-9_\-. ]{2,32}?)\s*:\s*Connected\b/i) ||
    line.match(/^([A-Za-z0-9_\-. ]{2,32}?)\s*:\s*Connected\b/i);
  if (v39JoinMatch?.[1]) {
    const name = v39JoinMatch[1].trim();
    if (name && !IGNORED_SYSTEM_PLAYER_NAMES_RE.test(name)) {
      return { kind: 'player_join', name };
    }
  }

  // Fallback BeamMP-Server join logs (never matched on [CHAT] lines)
  const joinMatch =
    line.match(
      /(?:\[INFO\]|\])\s*([A-Za-z0-9_\-. ]{2,32}?)\s+(?:has joined the server|has joined|joined the server|connected)\b/i
    ) ||
    line.match(
      /^([A-Za-z0-9_\-. ]{2,32}?)\s+(?:has joined the server|has joined|joined the server|connected)\b/i
    );
  if (joinMatch?.[1]) {
    const name = joinMatch[1].trim();
    if (name && !IGNORED_SYSTEM_PLAYER_NAMES_RE.test(name)) {
      return { kind: 'player_join', name };
    }
  }

  // BeamMP-Server v3.9.3 leave format: `[INFO] PlayerName Connection Terminated`
  const v39LeaveMatch =
    line.match(/(?:\[INFO\]|\])\s*([A-Za-z0-9_\-. ]{2,32}?)\s+Connection Terminated\b/i) ||
    line.match(/^([A-Za-z0-9_\-. ]{2,32}?)\s+Connection Terminated\b/i);
  if (v39LeaveMatch?.[1]) {
    const name = v39LeaveMatch[1].trim();
    if (name && !IGNORED_SYSTEM_PLAYER_NAMES_RE.test(name)) {
      return { kind: 'player_leave', name };
    }
  }

  const leaveMatch =
    line.match(
      /(?:\[INFO\]|\])\s*([A-Za-z0-9_\-. ]{2,32}?)\s+(?:has left the server|has left|left the server|disconnected)\b/i
    ) ||
    line.match(
      /^([A-Za-z0-9_\-. ]{2,32}?)\s+(?:has left the server|has left|left the server|disconnected)\b/i
    );
  if (leaveMatch?.[1]) {
    const name = leaveMatch[1].trim();
    if (name && !IGNORED_SYSTEM_PLAYER_NAMES_RE.test(name)) {
      return { kind: 'player_leave', name };
    }
  }

  return null;
}

function isTcpPortBusy(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    let settled = false;
    const done = (busy: boolean) => {
      if (settled) return;
      settled = true;
      try {
        server.close();
      } catch {
        // ignore
      }
      resolve(busy);
    };
    server.once('error', (err: NodeJS.ErrnoException) => {
      done(err?.code === 'EADDRINUSE');
    });
    server.once('listening', () => {
      server.close(() => done(false));
    });
    try {
      server.listen({ port, host: '0.0.0.0', exclusive: true });
    } catch {
      done(false);
    }
  });
}

function isUdpPortBusy(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = dgram.createSocket('udp4');
    let settled = false;
    const done = (busy: boolean) => {
      if (settled) return;
      settled = true;
      try {
        sock.close();
      } catch {
        // ignore
      }
      resolve(busy);
    };
    sock.once('error', (err: NodeJS.ErrnoException) => {
      done(err?.code === 'EADDRINUSE');
    });
    sock.once('listening', () => {
      sock.close(() => done(false));
    });
    try {
      sock.bind({ port, address: '0.0.0.0', exclusive: true });
    } catch {
      done(false);
    }
  });
}

async function isServerPortInUse(port: number): Promise<boolean> {
  const safePort = Math.max(1024, Math.min(65535, Math.round(Number(port) || 30814)));
  const [tcpBusy, udpBusy] = await Promise.all([
    isTcpPortBusy(safePort),
    isUdpPortBusy(safePort),
  ]);
  return tcpBusy || udpBusy;
}

export class ServerManager extends EventEmitter {
  private proc: ChildProcess | null = null;
  private logs: LogEntry[] = [];
  private nextLogId = 1;
  private nextEventId = 1;
  private stdoutBuffer = '';
  private stderrBuffer = '';
  private readyTimer: NodeJS.Timeout | null = null;
  private stopping = false;
  private activeAuthKey = '';
  private activeIpcToken = '';
  private inFlightTransition: Promise<unknown> = Promise.resolve();

  private state: ServerState = {
    status: 'stopped',
    lanAddress: '127.0.0.1',
    port: 30814,
    players: [],
    leaderboard: [],
  };

  private enqueueTransition<T>(task: () => Promise<T>): Promise<T> {
    const next = this.inFlightTransition.then(task, task);
    this.inFlightTransition = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  public getState(): ServerState {
    return {
      ...this.state,
      players: [...this.state.players],
      leaderboard: [...this.state.leaderboard],
    };
  }

  public getLogs(): LogEntry[] {
    return [...this.logs];
  }

  public setNetworkInfo(lanAddress: string, port: number): void {
    this.state.lanAddress = lanAddress;
    this.state.port = port;
    this.emitState();
  }

  public appendSystemLog(line: string): void {
    if (line && line.trim()) {
      this.pushLog('system', line.trim());
    }
  }

  private emitState(): void {
    this.emit('state', this.getState());
  }

  private pushLog(stream: LogEntry['stream'], line: string): void {
    const safeLine = scrubAuthKeyFromLine(line, this.activeAuthKey);
    const entry: LogEntry = {
      id: this.nextLogId++,
      ts: Date.now(),
      stream,
      line: safeLine,
    };
    this.logs.push(entry);
    if (this.logs.length > MAX_LOG_ENTRIES) {
      this.logs.splice(0, this.logs.length - MAX_LOG_ENTRIES);
    }
    this.emit('log', entry);
  }

  private handleOutputChunk(stream: 'stdout' | 'stderr', chunk: Buffer | string): void {
    const text = typeof chunk === 'string' ? chunk : chunk.toString('utf-8');
    if (stream === 'stdout') {
      this.stdoutBuffer += text;
      const lines = this.stdoutBuffer.split(/\r?\n/);
      this.stdoutBuffer = lines.pop() ?? '';
      if (this.stdoutBuffer.length > MAX_OUTPUT_BUFFER_BYTES) {
        const truncated = this.stdoutBuffer.slice(0, MAX_OUTPUT_BUFFER_BYTES);
        this.stdoutBuffer = '';
        this.processLine(stream, truncated);
      }
      for (const line of lines) {
        this.processLine(stream, line);
      }
    } else {
      this.stderrBuffer += text;
      const lines = this.stderrBuffer.split(/\r?\n/);
      this.stderrBuffer = lines.pop() ?? '';
      if (this.stderrBuffer.length > MAX_OUTPUT_BUFFER_BYTES) {
        const truncated = this.stderrBuffer.slice(0, MAX_OUTPUT_BUFFER_BYTES);
        this.stderrBuffer = '';
        this.processLine(stream, truncated);
      }
      for (const line of lines) {
        this.processLine(stream, line);
      }
    }
  }

  private processLine(stream: 'stdout' | 'stderr', rawLine: string): void {
    const clean = scrubAuthKeyFromLine(rawLine.replace(ANSI_REGEX, ''), this.activeAuthKey);
    const trimmed = clean.trim();
    if (!trimmed) return;

    const isAuthenticEvent =
      extractAuthenticatedEventJson(trimmed, this.activeIpcToken) !== null;
    const parsed = parseServerLine(trimmed, this.activeIpcToken);

    // Suppress ONLY authenticated [NOHESI_EVENT:<token>] JSON protocol lines (never player chat)
    if (isAuthenticEvent) {
      if (parsed?.kind === 'near_miss') {
        const label = BONUS_EVENT_LABELS[parsed.event.kind] || 'NEAR MISS';
        this.pushLog(
          'system',
          `[NoHesi] ${parsed.event.playerName}: ${label} +${parsed.event.points} (x${parsed.event.multiplier.toFixed(1)} @ ${parsed.event.speedKmh} km/h)`
        );
      } else if (parsed?.kind === 'speed_trap_record') {
        const vehText = parsed.vehicle ? ` (${parsed.vehicle})` : '';
        this.pushLog(
          'system',
          `[NoHesi Radar] Novo recorde em ${parsed.trapName}: ${parsed.holder} @ ${parsed.speedKmh} km/h${vehText}`
        );
      } else if (parsed?.kind === 'duel_start') {
        const mins = Math.max(1, Math.round(parsed.durationSec / 60));
        this.pushLog(
          'system',
          `[NoHesi Duelo] ${parsed.startedBy} iniciou um duelo de ${mins} min.`
        );
      } else if (parsed?.kind === 'duel_end') {
        const winnerSummary = parsed.winnerName
          ? `Vencedor: ${parsed.winnerName} (+${parsed.winnerScore} pts)`
          : 'Sem vencedor';
        this.pushLog('system', `[NoHesi Duelo] Duelo terminado — ${winnerSummary}.`);
      } else if (parsed?.kind === 'room_env') {
        const parts: string[] = [];
        if (parsed.presetId) parts.push(`preset=${parsed.presetId}`);
        if (parsed.hour24 !== undefined) parts.push(`hora=${parsed.hour24.toFixed(1)}h`);
        if (parsed.play !== undefined) parts.push(`ciclo=${parsed.play ? 'ON' : 'OFF'}`);
        this.pushLog(
          'system',
          `[NoHesi Ambiente] ${parsed.setBy} sincronizou a sala (${parts.join(', ') || 'atualizado'}).`
        );
      }
    } else {
      this.pushLog(stream, clean);
    }

    if (!parsed) return;

    switch (parsed.kind) {
      case 'server_ready': {
        if (this.state.status === 'starting') {
          this.state.status = 'running';
          this.emitState();
        }
        break;
      }
      case 'players': {
        this.state.players = parsed.players;
        this.emitState();
        break;
      }
      case 'leaderboard': {
        this.state.leaderboard = parsed.entries;
        this.emitState();
        break;
      }
      case 'near_miss': {
        const ev: NearMissEvent = {
          id: this.nextEventId++,
          ts: Date.now(),
          ...parsed.event,
        };
        this.emit('nearMiss', ev);
        break;
      }
      case 'player_join': {
        if (!this.state.players.some((p) => p.name === parsed.name)) {
          const nextId =
            this.state.players.reduce((max, p) => Math.max(max, p.id), -1) + 1;
          this.state.players = [...this.state.players, { id: nextId, name: parsed.name }];
          this.emitState();
        }
        break;
      }
      case 'player_leave': {
        const nextPlayers = this.state.players.filter((p) => p.name !== parsed.name);
        if (nextPlayers.length !== this.state.players.length) {
          this.state.players = nextPlayers;
          this.emitState();
        }
        break;
      }
      case 'speed_trap_record':
      case 'duel_start':
      case 'duel_end':
      case 'room_env':
        // Already logged cleanly to Host Console above
        break;
    }
  }

  public start(config: PersistedAppConfig, lanAddress: string): Promise<ActionResult> {
    return this.enqueueTransition(() => this.startInternal(config, lanAddress));
  }

  private async startInternal(
    config: PersistedAppConfig,
    lanAddress: string
  ): Promise<ActionResult> {
    if (this.proc && !this.proc.killed) {
      return { ok: false, error: 'O servidor já está em execução.' };
    }

    const serverExe = config.paths.beammpServerExe?.trim();
    if (!serverExe || !fs.existsSync(serverExe)) {
      const error =
        'BeamMP-Server.exe não encontrado. Configura o caminho no separador Setup & Mod.';
      this.state = {
        ...this.state,
        status: 'error',
        lanAddress,
        port: config.serverConfig.port,
        errorMessage: error,
      };
      this.pushLog('system', `[ERRO] ${error}`);
      this.emitState();
      return { ok: false, error };
    }

    if (path.basename(serverExe).toLowerCase() !== 'beammp-server.exe') {
      const error =
        'Caminho do servidor inválido: seleciona o executável oficial BeamMP-Server.exe.';
      this.state = {
        ...this.state,
        status: 'error',
        lanAddress,
        port: config.serverConfig.port,
        errorMessage: error,
      };
      this.pushLog('system', `[ERRO] ${error}`);
      this.emitState();
      return { ok: false, error };
    }

    // Guard against spawning a duplicate server if an orphan BeamMP-Server.exe or busy port exists
    const [orphanRunning, portBusy] = await Promise.all([
      isWindowsProcessRunningAsync('BeamMP-Server.exe'),
      isServerPortInUse(config.serverConfig.port),
    ]);
    if (orphanRunning) {
      const error =
        'Já existe um processo BeamMP-Server.exe em execução fora do Launcher. Encerra esse processo antes de iniciar uma nova sala para evitar conflito.';
      this.state = {
        ...this.state,
        status: 'error',
        lanAddress,
        port: config.serverConfig.port,
        errorMessage: error,
      };
      this.pushLog('system', `[ERRO] ${error}`);
      this.emitState();
      return { ok: false, error };
    }
    if (portBusy) {
      const error = `A porta ${config.serverConfig.port} (TCP/UDP) já está ocupada por outro processo. Encerra o processo existente ou altera a porta nas Definições.`;
      this.state = {
        ...this.state,
        status: 'error',
        lanAddress,
        port: config.serverConfig.port,
        errorMessage: error,
      };
      this.pushLog('system', `[ERRO] ${error}`);
      this.emitState();
      return { ok: false, error };
    }

    // Generate per-boot cryptographic IPC nonce so player chat can never forge [NOHESI_EVENT]
    const bootIpcToken = crypto.randomBytes(16).toString('hex');

    // Sync mod files before booting server (injecting per-boot ipcToken into config.json)
    this.pushLog('system', 'A sincronizar Mod NoHesi (Client ZIP + Server Plugin)...');
    const syncRes = syncModAll(config.paths, config.nohesiSettings, {
      ipcToken: bootIpcToken,
      ignoreRunningServer: true,
    });
    if (!syncRes.ok) {
      const error = syncRes.error || 'Falha ao sincronizar o mod NoHesi antes de iniciar.';
      this.pushLog('system', `[ERRO] ${error}`);
      return { ok: false, error };
    }

    const serverDir = path.dirname(serverExe);
    const tomlPath = path.join(serverDir, 'ServerConfig.toml');
    const tomlContent = generateServerConfigToml(config.serverConfig, config.nohesiSettings);

    try {
      writeFileAtomicSync(tomlPath, tomlContent);
      this.pushLog('system', `ServerConfig.toml atualizado em: ${tomlPath}`);
    } catch (err) {
      const error = `Erro ao gravar ServerConfig.toml: ${
        err instanceof Error ? err.message : String(err)
      }`;
      this.pushLog('system', `[ERRO] ${error}`);
      return { ok: false, error };
    }

    this.activeIpcToken = bootIpcToken;
    this.activeAuthKey = (config.serverConfig.authKey || '').trim();
    if (!this.activeAuthKey) {
      this.pushLog(
        'system',
        '[AVISO] AuthKey vazia! O BeamMP-Server precisa de uma AuthKey de keymaster.beammp.com para aceitar jogadores.'
      );
    }

    this.stopping = false;
    this.stdoutBuffer = '';
    this.stderrBuffer = '';

    this.state = {
      status: 'starting',
      pid: undefined,
      startedAt: Date.now(),
      lanAddress,
      port: config.serverConfig.port,
      players: [],
      leaderboard: [],
      errorMessage: undefined,
    };
    this.emitState();

    try {
      const child = spawn(serverExe, [], {
        cwd: serverDir,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      this.proc = child;
      this.state.pid = child.pid;
      this.pushLog(
        'system',
        `BeamMP-Server iniciado (PID ${child.pid ?? '?'}) em ${lanAddress}:${config.serverConfig.port}`
      );
      this.emitState();

      // Transition to running after 2s if the server stays alive and hasn't emitted a ready line yet
      if (this.readyTimer) clearTimeout(this.readyTimer);
      this.readyTimer = setTimeout(() => {
        if (this.proc === child && this.state.status === 'starting') {
          this.state.status = 'running';
          this.emitState();
        }
      }, 2000);

      child.stdout?.on('data', (chunk: Buffer) => {
        if (this.proc !== child) return;
        this.handleOutputChunk('stdout', chunk);
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        if (this.proc !== child) return;
        this.handleOutputChunk('stderr', chunk);
      });

      child.on('error', (err) => {
        if (this.proc !== child) return;
        if (this.readyTimer) {
          clearTimeout(this.readyTimer);
          this.readyTimer = null;
        }
        const msg = `Erro ao iniciar BeamMP-Server.exe: ${err.message}`;
        this.pushLog('system', `[ERRO] ${msg}`);
        this.proc = null;
        this.state = {
          ...this.state,
          status: 'error',
          pid: undefined,
          players: [],
          leaderboard: [],
          errorMessage: msg,
        };
        this.emitState();
      });

      child.on('exit', (code, signal) => {
        if (this.proc !== child) return;
        if (this.readyTimer) {
          clearTimeout(this.readyTimer);
          this.readyTimer = null;
        }
        if (this.stdoutBuffer.trim()) {
          this.processLine('stdout', this.stdoutBuffer);
          this.stdoutBuffer = '';
        }
        if (this.stderrBuffer.trim()) {
          this.processLine('stderr', this.stderrBuffer);
          this.stderrBuffer = '';
        }

        const wasStopping = this.stopping;
        this.proc = null;
        this.stopping = false;

        const unexpectedError = !wasStopping && code !== 0 && code !== null;
        this.pushLog(
          'system',
          `BeamMP-Server terminado (código: ${code ?? 'null'}, sinal: ${signal ?? 'none'}).`
        );

        this.state = {
          ...this.state,
          status: unexpectedError ? 'error' : 'stopped',
          pid: undefined,
          startedAt: undefined,
          players: [],
          leaderboard: [],
          errorMessage: unexpectedError
            ? `Servidor encerrou inesperadamente (código ${code}). Verifica a AuthKey e os logs.`
            : undefined,
        };
        this.emitState();
      });

      return { ok: true };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.state = {
        ...this.state,
        status: 'error',
        pid: undefined,
        errorMessage: error,
      };
      this.pushLog('system', `[ERRO] ${error}`);
      this.emitState();
      return { ok: false, error };
    }
  }

  public stop(): Promise<ActionResult> {
    return this.enqueueTransition(() => this.stopInternal());
  }

  private async stopInternal(): Promise<ActionResult> {
    const child = this.proc;
    if (!child) {
      if (this.state.status !== 'stopped') {
        this.state = {
          ...this.state,
          status: 'stopped',
          pid: undefined,
          startedAt: undefined,
          players: [],
          leaderboard: [],
          errorMessage: undefined,
        };
        this.emitState();
      }
      return { ok: true };
    }

    this.stopping = true;
    const pid = child.pid;
    this.pushLog('system', 'A encerrar BeamMP-Server...');

    return new Promise<ActionResult>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        resolve({ ok: true });
      };

      child.once('exit', finish);

      try {
        if (child.stdin && child.stdin.writable) {
          child.stdin.write('exit\n');
        }
      } catch {
        // Ignore stdin write error; fallback timer will force-terminate
      }

      const clearStaleChildState = () => {
        if (this.proc === child) {
          if (this.readyTimer) {
            clearTimeout(this.readyTimer);
            this.readyTimer = null;
          }
          this.proc = null;
          this.stopping = false;
          this.state = {
            ...this.state,
            status: 'stopped',
            pid: undefined,
            startedAt: undefined,
            players: [],
            leaderboard: [],
            errorMessage: undefined,
          };
          this.emitState();
        }
      };

      const killTimer = setTimeout(() => {
        if (settled) return;
        if (pid) {
          this.pushLog('system', `Timeout ao parar servidor — a forçar taskkill (PID ${pid})...`);
          const taskkillExe = resolveSystem32Tool('taskkill.exe');
          execFile(
            taskkillExe,
            ['/PID', String(pid), '/T', '/F'],
            { cwd: getSystemRoot(), windowsHide: true, timeout: 5000 },
            () => {
              try {
                child.kill('SIGKILL');
              } catch {
                // ignore
              }
              clearStaleChildState();
              finish();
            }
          );
        } else {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
          clearStaleChildState();
          finish();
        }
      }, 3000);
    });
  }

  public restart(config: PersistedAppConfig, lanAddress: string): Promise<ActionResult> {
    return this.enqueueTransition(async () => {
      this.pushLog('system', 'A reiniciar BeamMP-Server...');
      await this.stopInternal();
      return this.startInternal(config, lanAddress);
    });
  }

  public sendCommand(cmd: string): ActionResult {
    const trimmed = (cmd || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Comando vazio.' };
    }
    if (!this.proc || !this.proc.stdin || !this.proc.stdin.writable) {
      return { ok: false, error: 'O servidor não está em execução.' };
    }
    try {
      this.proc.stdin.write(`${trimmed}\n`);
      this.pushLog('system', `> ${trimmed}`);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
}
