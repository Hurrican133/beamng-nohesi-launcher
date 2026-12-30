import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  CloudDownload,
  Download,
  ExternalLink,
  FolderOpen,
  FolderSearch,
  HardDrive,
  KeyRound,
  Loader2,
  PackageCheck,
  RefreshCw,
  RotateCw,
  Router,
  ScanSearch,
  Server,
  Share2,
  ShieldCheck,
  Sparkles,
  Wifi,
  XCircle,
} from 'lucide-react';
import type { AppPaths, UpdateStatus } from '../types/ipc';
import { getInviteMethodTone, useAppStore } from '../store/useAppStore';
import { StatusBadge, type BadgeTone } from '../components/StatusBadge';

interface PathCardDef {
  field: keyof AppPaths;
  title: string;
  description: string;
  kind: 'file' | 'folder';
  dialogTitle: string;
}

const PATH_CARDS: PathCardDef[] = [
  {
    field: 'beamngInstallDir',
    title: 'BeamNG.drive (Instalação)',
    description:
      'Pasta raiz onde se encontra o BeamNG.drive.exe (ex: Steam/steamapps/common/BeamNG.drive).',
    kind: 'folder',
    dialogTitle: 'Selecionar pasta de instalação do BeamNG.drive',
  },
  {
    field: 'beamngUserDir',
    title: 'Pasta de Utilizador BeamNG',
    description:
      'Pasta de perfil com a subpasta mods/ (ex: %LOCALAPPDATA%\\BeamNG.drive\\0.41).',
    kind: 'folder',
    dialogTitle: 'Selecionar Pasta de Utilizador do BeamNG.drive',
  },
  {
    field: 'beammpLauncherExe',
    title: 'BeamMP-Launcher.exe',
    description: 'Executável cliente utilizado para ligar a servidores multiplayer BeamMP.',
    kind: 'file',
    dialogTitle: 'Selecionar BeamMP-Launcher.exe',
  },
  {
    field: 'beammpServerExe',
    title: 'BeamMP-Server.exe',
    description: 'Executável do servidor dedicado para alojar sessões NoHesi com amigos.',
    kind: 'file',
    dialogTitle: 'Selecionar BeamMP-Server.exe',
  },
];

const OFFICIAL_DOWNLOADS = [
  {
    title: 'BeamMP Client (Launcher)',
    description: 'Necessário para entrar em servidores multiplayer BeamMP com o mod NoHesi.',
    url: 'https://beammp.com/',
    cta: 'Abrir beammp.com',
    Icon: Download,
  },
  {
    title: 'BeamMP Server (Windows)',
    description: 'Binário oficial BeamMP-Server.exe para alojar o teu próprio servidor NoHesi.',
    url: 'https://github.com/BeamMP/BeamMP-Server/releases',
    cta: 'Transferir Server',
    Icon: Server,
  },
  {
    title: 'BeamMP Keymaster',
    description: 'Cria gratuitamente a tua AuthKey obrigatória para o servidor arrancar.',
    url: 'https://keymaster.beammp.com/',
    cta: 'Abrir Keymaster',
    Icon: KeyRound,
  },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSyncTime(ts?: number): string {
  if (!ts) return 'Nunca sincronizado';
  return new Date(ts).toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getUpdateStatusBadge(
  status: UpdateStatus,
  latestVersion?: string
): { label: string; tone: BadgeTone; pulse?: boolean } {
  switch (status) {
    case 'checking':
      return { label: 'A verificar...', tone: 'cyan', pulse: true };
    case 'up-to-date':
      return { label: 'Atualizado', tone: 'emerald' };
    case 'available':
      return {
        label: latestVersion ? `v${latestVersion} disponível` : 'Atualização disponível',
        tone: 'cyan',
        pulse: true,
      };
    case 'downloading':
      return { label: 'A transferir...', tone: 'violet', pulse: true };
    case 'ready':
      return { label: 'Pronta a instalar', tone: 'emerald', pulse: true };
    case 'error':
      return { label: 'Erro ao verificar', tone: 'crimson' };
    case 'not-configured':
      return { label: 'Não configurado', tone: 'slate' };
    default:
      return { label: 'Pronto', tone: 'slate' };
  }
}

export const SetupScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const modStatus = useAppStore((s) => s.modStatus);
  const networkStatus = useAppStore((s) => s.networkStatus);
  const upnpBusy = useAppStore((s) => s.upnpBusy);
  const firewallBusy = useAppStore((s) => s.firewallBusy);
  const isBusy = useAppStore((s) => s.isBusy);
  const beammpDownloadProgress = useAppStore((s) => s.beammpDownloadProgress);
  const updateState = useAppStore((s) => s.updateState);

  const autoDetectPaths = useAppStore((s) => s.autoDetectPaths);
  const browseAndSetPath = useAppStore((s) => s.browseAndSetPath);
  const downloadBeamMPServer = useAppStore((s) => s.downloadBeamMPServer);
  const syncMod = useAppStore((s) => s.syncMod);
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const copyFriendInvite = useAppStore((s) => s.copyFriendInvite);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const openLocalPath = useAppStore((s) => s.openLocalPath);
  const setUpdateRepo = useAppStore((s) => s.setUpdateRepo);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);
  const downloadUpdate = useAppStore((s) => s.downloadUpdate);
  const installUpdateAndRestart = useAppStore((s) => s.installUpdateAndRestart);

  const [repoInput, setRepoInput] = useState(config.updateRepo || updateState.repo || '');
  const [savingRepo, setSavingRepo] = useState(false);

  useEffect(() => {
    setRepoInput(config.updateRepo || updateState.repo || '');
  }, [config.updateRepo, updateState.repo]);

  const handleSaveAndCheckUpdates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRepo(true);
    try {
      const res = await setUpdateRepo(repoInput);
      if (res.ok) {
        setRepoInput(res.repo);
        if (res.repo) {
          await checkForUpdates(false);
        }
      }
    } finally {
      setSavingRepo(false);
    }
  };

  const updateBadge = getUpdateStatusBadge(updateState.status, updateState.latestVersion);
  const foundCount = Object.values(detection).filter((item) => item.found).length;

  const deployTargets = [
    {
      label: 'Resources/Client/NoHesi.zip',
      desc: 'Mod entregue automaticamente aos clientes que entram no teu servidor BeamMP.',
      target: modStatus.serverClientZip,
    },
    {
      label: 'Resources/Server/NoHesi/',
      desc: 'Plugin Lua do servidor (leaderboard, eventos Near-Miss, spawns e sincronização).',
      target: modStatus.serverPlugin,
    },
    {
      label: 'BeamNG/mods/NoHesi.zip',
      desc: 'Cópia local para jogar em Modo Solo (Treino) diretamente no BeamNG.drive.',
      target: modStatus.beamngSoloZip,
    },
  ];

  return (
    <div className="screen-enter h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto max-w-[1200px] space-y-5 pb-6">
        {/* Header with Auto-Detect */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-slate-50">
                Setup &amp; Deploy do Mod
              </h1>
              <StatusBadge
                label={`${foundCount}/4 Detetados`}
                tone={foundCount === 4 ? 'emerald' : 'amber'}
                size="xs"
              />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Verifica os caminhos locais do BeamNG.drive e BeamMP e compila/sincroniza o mod
              NoHesi v2.0 com um clique.
            </p>
          </div>

          <button
            type="button"
            disabled={isBusy.detecting}
            onClick={() => autoDetectPaths()}
            className="cta-shimmer inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#38BDF8] px-4 py-2.5 text-xs font-bold text-[#07090E] shadow-lg shadow-[#00E5FF]/25 transition-all hover:brightness-110 disabled:opacity-50"
          >
            <ScanSearch className={`h-4 w-4 ${isBusy.detecting ? 'animate-pulse' : ''}`} />
            <span>{isBusy.detecting ? 'A analisar discos...' : 'Auto-Detetar Caminhos'}</span>
          </button>
        </div>

        {/* 4 Path Cards */}
        <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {PATH_CARDS.map((card) => {
            const status = detection[card.field];
            const currentVal = config.paths[card.field] || status.path;

            return (
              <article
                key={card.field}
                className={`glass-card flex flex-col justify-between rounded-2xl p-4 transition-colors ${
                  status.found
                    ? 'hover:border-emerald-500/40'
                    : 'border-amber-500/35 hover:border-amber-400/55'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HardDrive
                        className={`h-4 w-4 ${
                          status.found ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      />
                      <h2 className="text-sm font-bold text-slate-100">{card.title}</h2>
                    </div>

                    <StatusBadge
                      label={status.found ? 'Detetado' : 'Em falta'}
                      tone={status.found ? 'emerald' : 'crimson'}
                      size="xs"
                    />
                  </div>

                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                    {card.description}
                  </p>

                  <div className="mt-3 rounded-xl border border-slate-400/15 bg-[#07090E]/85 px-3 py-2">
                    <div className="telemetry-num selectable break-all text-[11px] text-slate-200">
                      {currentVal || 'Nenhum caminho configurado'}
                    </div>
                    {status.detail && (
                      <div className="mt-0.5 text-[10px] text-slate-500">{status.detail}</div>
                    )}
                  </div>

                  {card.field === 'beammpServerExe' &&
                    (isBusy.downloadingBeamMP || beammpDownloadProgress) && (
                      <div className="mt-3 rounded-xl border border-slate-400/15 bg-[#07090E]/90 p-3">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`truncate font-semibold ${
                              beammpDownloadProgress?.stage === 'error'
                                ? 'text-[#FF5C7A]'
                                : beammpDownloadProgress?.stage === 'done'
                                  ? 'text-emerald-400'
                                  : 'text-[#00E5FF]'
                            }`}
                          >
                            {beammpDownloadProgress?.message || 'A preparar transferência...'}
                          </span>
                          <span className="telemetry-num shrink-0 font-bold text-slate-200">
                            {beammpDownloadProgress?.stage === 'resolving'
                              ? '...'
                              : `${beammpDownloadProgress?.percent ?? 0}%`}
                          </span>
                        </div>

                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#171E2F]">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              beammpDownloadProgress?.stage === 'error'
                                ? 'bg-[#FF2E55]'
                                : beammpDownloadProgress?.stage === 'done'
                                  ? 'bg-emerald-400'
                                  : beammpDownloadProgress?.stage === 'resolving'
                                    ? 'w-1/3 animate-pulse bg-gradient-to-r from-[#00E5FF] to-[#A855F7]'
                                    : 'bg-gradient-to-r from-[#00E5FF] via-[#A855F7] to-[#FF2E55]'
                            }`}
                            style={
                              beammpDownloadProgress?.stage === 'resolving'
                                ? undefined
                                : {
                                    width: `${Math.max(0, Math.min(100, beammpDownloadProgress?.percent ?? 0))}%`,
                                  }
                            }
                          />
                        </div>

                        {beammpDownloadProgress &&
                          (beammpDownloadProgress.downloadedBytes > 0 ||
                            beammpDownloadProgress.totalBytes > 0) && (
                            <div className="telemetry-num mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                              <span>
                                {formatBytes(beammpDownloadProgress.downloadedBytes)}
                                {beammpDownloadProgress.totalBytes > 0
                                  ? ` / ${formatBytes(beammpDownloadProgress.totalBytes)}`
                                  : ''}
                              </span>
                              <span>GitHub Oficial · BeamMP/BeamMP-Server</span>
                            </div>
                          )}
                      </div>
                    )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  {card.field === 'beammpServerExe' && (
                    <button
                      type="button"
                      disabled={isBusy.downloadingBeamMP}
                      onClick={() => downloadBeamMPServer()}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all disabled:opacity-50 ${
                        status.found
                          ? 'border border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/22'
                          : 'cta-shimmer bg-[#00E5FF] text-[#07090E] shadow-md shadow-[#00E5FF]/20 hover:bg-[#33ECFF]'
                      }`}
                    >
                      {isBusy.downloadingBeamMP ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isBusy.downloadingBeamMP
                          ? 'A transferir...'
                          : status.found
                            ? 'Atualizar (1 Clique)'
                            : 'Instalar Automaticamente (1 Clique)'}
                      </span>
                    </button>
                  )}

                  {status.found && currentVal && (
                    <button
                      type="button"
                      onClick={() => openLocalPath(currentVal)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/20 bg-[#171E2F] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Abrir</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={card.field === 'beammpServerExe' && isBusy.downloadingBeamMP}
                    onClick={() => browseAndSetPath(card.field, card.kind, card.dialogTitle)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/22 disabled:opacity-50"
                  >
                    <FolderSearch className="h-3.5 w-3.5" />
                    <span>Procurar...</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* Rede & Firewall Quick Action Strip */}
        <section className="glass-card rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Wifi className="h-4 w-4 text-[#00E5FF]" />
                <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                  Rede &amp; Firewall
                </h2>
                <StatusBadge
                  label={networkStatus.bestMethodLabel || 'Apenas Rede Local (LAN)'}
                  tone={getInviteMethodTone(networkStatus.bestMethod)}
                  size="xs"
                />
                <span className="telemetry-num rounded-md border border-slate-400/20 bg-[#07090E] px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                  {networkStatus.bestAddress}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {networkStatus.upnpMessage
                  ? networkStatus.upnpMessage
                  : 'Testa a abertura automática da porta (UPnP) e autoriza o BeamMP-Server na Firewall do Windows com 1 clique.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={upnpBusy}
                onClick={() => setupUpnp(false)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                  networkStatus.upnpStatus === 'mapped'
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/22'
                    : 'border-[#00E5FF]/45 bg-[#00E5FF]/14 text-[#00E5FF] hover:bg-[#00E5FF]/24'
                }`}
              >
                {upnpBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Router className="h-3.5 w-3.5" />
                )}
                <span>
                  {upnpBusy
                    ? 'A testar UPnP...'
                    : networkStatus.upnpStatus === 'mapped'
                      ? 'UPnP Ativo (Re-testar)'
                      : 'Testar / Abrir Porta (UPnP)'}
                </span>
              </button>

              <button
                type="button"
                disabled={firewallBusy}
                onClick={() => openFirewall()}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                  networkStatus.firewallRuleAdded
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/22'
                    : 'border-slate-400/20 bg-[#171E2F] text-slate-100 hover:border-amber-400/45 hover:text-amber-200'
                }`}
              >
                {firewallBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>
                  {networkStatus.firewallRuleAdded
                    ? 'Firewall Liberada'
                    : 'Liberar Firewall do Windows'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => copyFriendInvite()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#171E2F] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Copiar Convite</span>
              </button>

              {networkStatus.bestMethod === 'lan' && (
                <button
                  type="button"
                  onClick={() => openExternalUrl('https://www.radmin-vpn.com/')}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-400/20 bg-[#07090E] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
                >
                  <span>Radmin VPN</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Mod Deployment Panel */}
        <section className="glass-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-[#00E5FF]" />
                <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                  Deploy do Mod NoHesi
                </h2>
                <StatusBadge
                  label={modStatus.inSync ? 'Sincronizado' : 'Por Sincronizar'}
                  tone={modStatus.inSync ? 'emerald' : 'amber'}
                  size="xs"
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Empacota o cliente Lua + HUD + Speedo NoHesi v2.0 em{' '}
                <code className="text-slate-300">NoHesi.zip</code> com a tua configuração atual e
                instala o plugin do servidor.
              </p>
            </div>

            <button
              type="button"
              disabled={isBusy.syncing}
              onClick={() => syncMod()}
              className="cta-shimmer inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] via-[#38BDF8] to-[#A855F7] px-4 py-2.5 text-xs font-bold text-[#07090E] shadow-lg shadow-[#00E5FF]/25 transition-all hover:brightness-110 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isBusy.syncing ? 'animate-spin' : ''}`} />
              <span>
                {isBusy.syncing ? 'A compilar & sincronizar...' : 'Compilar & Sincronizar Mod'}
              </span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
            {deployTargets.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-400/15 bg-[#07090E]/80 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="telemetry-num truncate text-xs font-bold text-slate-100">
                    {item.label}
                  </span>
                  {item.target.exists ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{item.desc}</p>
                <div className="telemetry-num mt-2 truncate text-[10px] text-slate-500">
                  {item.target.path || 'Caminho de destino ainda não configurado'}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Última sincronização:{' '}
              <span className="telemetry-num text-slate-300">
                {formatSyncTime(modStatus.lastSyncedAt || config.lastModSyncAt)}
              </span>
            </span>
            <span>Cópia de segurança gerada também em dist-mod/NoHesi.zip</span>
          </div>
        </section>

        {/* Auto-Updates Card (GitHub Releases) */}
        <section className="glass-card rounded-2xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CloudDownload className="h-4 w-4 text-[#00E5FF]" />
                <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                  Atualizações Automáticas (GitHub Releases)
                </h2>
                <StatusBadge
                  label={`v${updateState.currentVersion || '2.0.0'}`}
                  tone="violet"
                  size="xs"
                />
                <StatusBadge
                  label={updateState.isPortable ? 'Portátil' : 'Instalador'}
                  tone="slate"
                  size="xs"
                />
                <StatusBadge
                  label={updateBadge.label}
                  tone={updateBadge.tone}
                  pulse={updateBadge.pulse}
                  size="xs"
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Liga o teu repositório GitHub para o Launcher verificar e instalar automaticamente
                novas versões (Setup e Portátil) assim que forem publicadas.
              </p>
            </div>

            {updateState.status === 'available' && (
              <button
                type="button"
                onClick={() => downloadUpdate()}
                className="cta-shimmer inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#38BDF8] px-4 py-2 text-xs font-bold text-[#07090E] shadow-lg shadow-[#00E5FF]/20 transition-all hover:brightness-110"
              >
                <ArrowDownToLine className="h-4 w-4" />
                <span>Descarregar v{updateState.latestVersion}</span>
              </button>
            )}

            {updateState.status === 'ready' && (
              <button
                type="button"
                onClick={() => installUpdateAndRestart()}
                className="cta-shimmer inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-[#07090E] shadow-lg shadow-emerald-400/20 transition-all hover:bg-emerald-300"
              >
                <RotateCw className="h-4 w-4" />
                <span>Instalar &amp; Reiniciar</span>
              </button>
            )}
          </div>

          <form
            onSubmit={handleSaveAndCheckUpdates}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="utilizador/repositorio ou https://github.com/utilizador/repositorio"
                className="telemetry-num w-full rounded-xl border border-slate-400/20 bg-[#07090E]/90 px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none transition-colors focus:border-[#00E5FF]/60"
              />
            </div>

            <button
              type="submit"
              disabled={
                savingRepo ||
                updateState.status === 'checking' ||
                updateState.status === 'downloading'
              }
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/45 bg-[#00E5FF]/14 px-4 py-2.5 text-xs font-bold text-[#00E5FF] transition-all hover:bg-[#00E5FF]/24 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingRepo || updateState.status === 'checking' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>
                {updateState.status === 'checking' ? 'A verificar...' : 'Guardar & Verificar'}
              </span>
            </button>
          </form>

          {updateState.status === 'downloading' && (
            <div className="mt-3 rounded-xl border border-slate-400/15 bg-[#07090E]/90 p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate font-semibold text-[#00E5FF]">
                  A transferir {updateState.assetName || 'atualização'}...
                </span>
                <span className="telemetry-num font-bold text-slate-200">
                  {updateState.downloadPercent}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#171E2F]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] via-[#A855F7] to-[#FF2E55] transition-all duration-150"
                  style={{ width: `${Math.max(2, Math.min(100, updateState.downloadPercent))}%` }}
                />
              </div>
              {updateState.totalBytes > 0 && (
                <div className="telemetry-num mt-1.5 text-[10px] text-slate-400">
                  {formatBytes(updateState.downloadedBytes)} / {formatBytes(updateState.totalBytes)}
                </div>
              )}
            </div>
          )}

          {updateState.status === 'error' && updateState.error && (
            <div className="mt-3 rounded-xl border border-[#FF2E55]/35 bg-[#FF2E55]/10 px-3.5 py-2.5 text-xs text-[#FF8CA0]">
              {updateState.error}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              Os teus amigos recebem automaticamente um aviso no topo do Launcher sempre que
              publicares uma nova versão com{' '}
              <code className="text-slate-300">Publicar Atualizacao.bat</code> (funciona em versão
              Instalada e Portátil).
            </span>
            {updateState.checkedAt && (
              <span className="telemetry-num shrink-0 text-[10px] text-slate-500">
                Verificado: {formatSyncTime(updateState.checkedAt)}
              </span>
            )}
          </div>
        </section>

        {/* Official Downloads */}
        <section className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-[#FF2E55]" />
            <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
              Downloads Oficiais
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Ligações oficiais caso ainda não tenhas o cliente BeamMP, o servidor dedicado ou a tua
            AuthKey.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {OFFICIAL_DOWNLOADS.map(({ title, description, url, cta, Icon }) => (
              <div
                key={title}
                className="flex flex-col justify-between rounded-xl border border-slate-400/15 bg-[#07090E]/80 p-4 transition-colors hover:border-[#00E5FF]/45"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-400/20 bg-[#171E2F] text-[#00E5FF]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-xs font-bold text-slate-100">{title}</h3>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => openExternalUrl(url)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-400/20 bg-[#171E2F] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
                >
                  <span>{cta}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
