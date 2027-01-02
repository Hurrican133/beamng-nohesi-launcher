import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  CloudDownload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderArchive,
  FolderOpen,
  FolderSearch,
  Globe,
  HardDrive,
  KeyRound,
  Loader2,
  Map,
  PackageCheck,
  RefreshCw,
  RotateCw,
  Router,
  Save,
  ScanSearch,
  Server,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type { AppPaths, UpdateStatus } from '../types/ipc';
import { useAppStore } from '../store/useAppStore';

interface PathCardDef {
  field: keyof AppPaths;
  title: string;
  description: string;
  kind: 'file' | 'folder';
  dialogTitle: string;
  downloadUrl?: string;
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
    title: 'BeamNG.drive (Pasta de Utilizador)',
    description:
      'Pasta de perfil com a subpasta mods/ (ex: %LOCALAPPDATA%\\BeamNG.drive\\0.41).',
    kind: 'folder',
    dialogTitle: 'Selecionar Pasta de Utilizador do BeamNG.drive',
  },
  {
    field: 'beammpLauncherExe',
    title: 'BeamMP Launcher',
    description: 'Executável cliente BeamMP-Launcher.exe para entrar em salas multiplayer.',
    kind: 'file',
    dialogTitle: 'Selecionar BeamMP-Launcher.exe',
    downloadUrl: 'https://beammp.com/',
  },
  {
    field: 'beammpServerExe',
    title: 'BeamMP-Server.exe',
    description: 'Servidor dedicado para alojar sessões NoHesi com tráfego e leaderboard.',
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
    description: 'Binário oficial BeamMP-Server.exe para alojar o teu servidor dedicado.',
    url: 'https://github.com/BeamMP/BeamMP-Server/releases',
    cta: 'Transferir Server',
    Icon: Server,
  },
  {
    title: 'BeamMP Keymaster',
    description: 'Gera gratuitamente a tua AuthKey obrigatória para o servidor arrancar.',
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

function getUpdateStatusMeta(
  status: UpdateStatus,
  latestVersion?: string
): { label: string; dotClass: string; badgeClass: string; pulse?: boolean } {
  switch (status) {
    case 'checking':
      return {
        label: 'A verificar...',
        dotClass: 'bg-white',
        badgeClass: 'border-white/[0.14] bg-[#131923] text-[#F4F6F8]',
        pulse: true,
      };
    case 'up-to-date':
      return {
        label: 'Atualizado',
        dotClass: 'bg-[#10B981]',
        badgeClass: 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]',
      };
    case 'available':
      return {
        label: latestVersion ? `v${latestVersion} disponível` : 'Atualização disponível',
        dotClass: 'bg-[#F59E0B]',
        badgeClass: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]',
        pulse: true,
      };
    case 'downloading':
      return {
        label: 'A transferir...',
        dotClass: 'bg-white',
        badgeClass: 'border-white/[0.14] bg-[#131923] text-[#F4F6F8]',
        pulse: true,
      };
    case 'ready':
      return {
        label: 'Pronta a instalar',
        dotClass: 'bg-[#10B981]',
        badgeClass: 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]',
        pulse: true,
      };
    case 'error':
      return {
        label: 'Erro ao verificar',
        dotClass: 'bg-[#E11D48]',
        badgeClass: 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FB7185]',
      };
    case 'not-configured':
      return {
        label: 'Não configurado',
        dotClass: 'bg-[#8292A8]',
        badgeClass: 'border-white/[0.08] bg-[#131923] text-[#94A3B8]',
      };
    default:
      return {
        label: 'Pronto',
        dotClass: 'bg-[#8292A8]',
        badgeClass: 'border-white/[0.08] bg-[#131923] text-[#94A3B8]',
      };
  }
}

interface StatusPillProps {
  ready: boolean;
  readyLabel: string;
  pendingLabel: string;
}

const StatusPill: React.FC<StatusPillProps> = ({ ready, readyLabel, pendingLabel }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
      ready
        ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
        : 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]'
    }`}
  >
    <span className={`h-1.5 w-1.5 rounded-full ${ready ? 'bg-[#10B981]' : 'bg-[#F59E0B]'}`} />
    <span>{ready ? readyLabel : pendingLabel}</span>
  </span>
);

export const SetupScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const modStatus = useAppStore((s) => s.modStatus);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const importingMap = useAppStore((s) => s.importingMap);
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
  const saveAllSettings = useAppStore((s) => s.saveAllSettings);
  const autoInstallShutoko = useAppStore((s) => s.autoInstallShutoko);
  const openMapHub = useAppStore((s) => s.openMapHub);
  const removeMap = useAppStore((s) => s.removeMap);
  const cancelMapInstall = useAppStore((s) => s.cancelMapInstall);
  const importMapZip = useAppStore((s) => s.importMapZip);
  const restartServer = useAppStore((s) => s.restartServer);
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
  const [authKeyDraft, setAuthKeyDraft] = useState(config.serverConfig.authKey || '');
  const [showAuthKey, setShowAuthKey] = useState(false);
  const [startingDownload, setStartingDownload] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [removingShutoko, setRemovingShutoko] = useState(false);
  const [confirmRemoveShutoko, setConfirmRemoveShutoko] = useState(false);

  const authKeyGroupRef = useRef<HTMLDivElement | null>(null);
  const confirmRemoveShutokoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (confirmRemoveShutokoTimerRef.current !== null) {
        window.clearTimeout(confirmRemoveShutokoTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setRepoInput(config.updateRepo || updateState.repo || '');
  }, [config.updateRepo, updateState.repo]);

  useEffect(() => {
    setAuthKeyDraft(config.serverConfig.authKey || '');
  }, [config.serverConfig.authKey]);

  useEffect(() => {
    if (!showAuthKey) return;
    const timer = window.setTimeout(() => {
      setShowAuthKey(false);
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [showAuthKey]);

  useEffect(() => {
    if (updateState.status !== 'available') {
      setStartingDownload(false);
    }
    if (updateState.status !== 'ready') {
      setInstallingUpdate(false);
    }
  }, [updateState.status]);

  const handleSaveAuthKey = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAllSettings(
      { ...config.serverConfig, authKey: authKeyDraft.trim() },
      config.nohesiSettings,
      false
    );
  };

  const handleSaveAndCheckUpdates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRepo(true);
    try {
      const res = await setUpdateRepo(repoInput);
      if (res.ok) {
        const liveRepo = useAppStore.getState().updateState.repo;
        setRepoInput(res.repo || liveRepo);
        if (liveRepo) {
          await checkForUpdates(false);
        }
      }
    } finally {
      setSavingRepo(false);
    }
  };

  const handleDownloadUpdate = async () => {
    if (startingDownload || updateState.status === 'downloading') return;
    setStartingDownload(true);
    try {
      await downloadUpdate();
    } finally {
      setStartingDownload(false);
    }
  };

  const handleRequestRemoveShutoko = () => {
    setConfirmRemoveShutoko(true);
    if (confirmRemoveShutokoTimerRef.current !== null) {
      window.clearTimeout(confirmRemoveShutokoTimerRef.current);
    }
    confirmRemoveShutokoTimerRef.current = window.setTimeout(() => {
      setConfirmRemoveShutoko(false);
      confirmRemoveShutokoTimerRef.current = null;
    }, 4500);
  };

  const handleCancelRemoveShutoko = () => {
    setConfirmRemoveShutoko(false);
    if (confirmRemoveShutokoTimerRef.current !== null) {
      window.clearTimeout(confirmRemoveShutokoTimerRef.current);
      confirmRemoveShutokoTimerRef.current = null;
    }
  };

  const handleConfirmRemoveShutoko = async () => {
    if (!detectedShutoko || removingShutoko) return;
    handleCancelRemoveShutoko();
    setRemovingShutoko(true);
    try {
      await removeMap(detectedShutoko.zipName);
    } finally {
      setRemovingShutoko(false);
    }
  };

  const handleInstallAndRestart = async () => {
    if (installingUpdate) return;
    setInstallingUpdate(true);
    try {
      const ok = await installUpdateAndRestart();
      if (!ok || !window.nohesi) {
        setInstallingUpdate(false);
      }
    } catch {
      setInstallingUpdate(false);
    }
  };

  const updateMeta = getUpdateStatusMeta(updateState.status, updateState.latestVersion);
  const detectedShutoko = useMemo(
    () => installedMaps.find((m) => m.isShutoko) || null,
    [installedMaps]
  );

  const hasBeamNG = detection.beamngInstallDir.found && detection.beamngUserDir.found;
  const hasLauncher = detection.beammpLauncherExe.found;
  const hasServer = detection.beammpServerExe.found;
  const hasAuthKey = Boolean(config.serverConfig.authKey.trim());
  const hasModSync = modStatus.inSync;
  const hasShutoko = Boolean(detectedShutoko);

  const checklistCompleted = [
    hasBeamNG,
    hasLauncher,
    hasServer,
    hasAuthKey,
    hasModSync,
    hasShutoko,
  ].filter(Boolean).length;

  const isShutokoBusy =
    mapInstallState.status === 'scanning-downloads' ||
    mapInstallState.status === 'resolving-url' ||
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing';
  const isShutokoBrowsingHub = mapInstallState.status === 'browsing-hub';
  const isShutokoWatching = mapInstallState.status === 'watching-downloads';

  const deployTargets = [
    {
      label: 'Resources/Client/NoHesi.zip',
      desc: 'Mod entregue aos clientes que entram no servidor BeamMP.',
      target: modStatus.serverClientZip,
    },
    {
      label: 'Resources/Server/NoHesi/',
      desc: 'Plugin Lua do servidor (leaderboard, Near-Miss, spawns).',
      target: modStatus.serverPlugin,
    },
    {
      label: 'BeamNG/mods/NoHesi.zip',
      desc: 'Cópia local para jogar em Modo Solo diretamente no BeamNG.drive.',
      target: modStatus.beamngSoloZip,
    },
  ];

  const authKeyDirty = authKeyDraft.trim() !== (config.serverConfig.authKey || '').trim();

  return (
    <div className="screen-enter space-y-5 pb-4">
      {/* Clean Summary Header */}
        <header className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-[#F4F6F8]">
                  Estado da Instalação
                </h1>
                <StatusPill
                  ready={checklistCompleted === 6}
                  readyLabel="6/6 Tudo Pronto"
                  pendingLabel={`${checklistCompleted}/6 Componentes Prontos`}
                />
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Verifica os executáveis do BeamNG.drive e BeamMP, AuthKey, sincronização do Mod
                NoHesi e mapa Shutoko C1.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy.syncing}
                onClick={() => syncMod()}
                className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#131923] px-4 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] hover:bg-[#191E2A] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#94A3B8] ${isBusy.syncing ? 'animate-spin' : ''}`}
                />
                <span>{isBusy.syncing ? 'A sincronizar...' : 'Sincronizar Mod'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy.detecting}
                onClick={() => autoDetectPaths()}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:opacity-50"
              >
                <ScanSearch className={`h-3.5 w-3.5 ${isBusy.detecting ? 'animate-pulse' : ''}`} />
                <span>{isBusy.detecting ? 'A analisar discos...' : 'Auto-Detetar Tudo'}</span>
              </button>
            </div>
          </div>

          {/* Minimal Readiness Bar */}
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                checklistCompleted === 6 ? 'bg-[#10B981]' : 'bg-white'
              }`}
              style={{ width: `${Math.round((checklistCompleted / 6) * 100)}%` }}
            />
          </div>
        </header>

        {/* Core Component Path Cards: BeamNG.drive, BeamMP Launcher, BeamMP-Server.exe */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {PATH_CARDS.map((card) => {
            const status = detection[card.field];
            const currentVal = config.paths[card.field] || status.path;

            return (
              <article
                key={card.field}
                className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0D1117] p-4 transition-colors hover:border-white/[0.14]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HardDrive className="h-4 w-4 text-[#94A3B8]" />
                      <h2 className="text-sm font-bold text-[#F4F6F8]">{card.title}</h2>
                    </div>

                    <StatusPill
                      ready={status.found}
                      readyLabel="Detetado"
                      pendingLabel="Em falta"
                    />
                  </div>

                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">
                    {card.description}
                  </p>

                  <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2">
                    <div
                      title={currentVal || undefined}
                      className="telemetry-num selectable truncate text-[11px] text-[#F4F6F8]"
                    >
                      {currentVal || 'Nenhum caminho configurado'}
                    </div>
                    {status.detail && (
                      <div className="mt-0.5 truncate text-[10px] text-[#8292A8]">
                        {status.detail}
                      </div>
                    )}
                  </div>

                  {card.field === 'beammpServerExe' &&
                    (isBusy.downloadingBeamMP || beammpDownloadProgress) && (
                      <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#07090D] p-3">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`truncate font-semibold ${
                              beammpDownloadProgress?.stage === 'error'
                                ? 'text-[#FB7185]'
                                : beammpDownloadProgress?.stage === 'done'
                                  ? 'text-[#10B981]'
                                  : 'text-[#F4F6F8]'
                            }`}
                          >
                            {beammpDownloadProgress?.message || 'A preparar transferência...'}
                          </span>
                          <span className="telemetry-num shrink-0 font-bold text-[#F4F6F8]">
                            {beammpDownloadProgress?.stage === 'resolving'
                              ? '...'
                              : `${beammpDownloadProgress?.percent ?? 0}%`}
                          </span>
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              beammpDownloadProgress?.stage === 'error'
                                ? 'bg-[#E11D48]'
                                : beammpDownloadProgress?.stage === 'done'
                                  ? 'bg-[#10B981]'
                                  : beammpDownloadProgress?.stage === 'resolving'
                                    ? 'w-1/3 animate-pulse bg-white'
                                    : 'bg-white'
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
                            <div className="telemetry-num mt-1.5 flex items-center justify-between text-[10px] text-[#8292A8]">
                              <span>
                                {formatBytes(beammpDownloadProgress.downloadedBytes)}
                                {beammpDownloadProgress.totalBytes > 0
                                  ? ` / ${formatBytes(beammpDownloadProgress.totalBytes)}`
                                  : ''}
                              </span>
                              <span>GitHub Oficial · BeamMP-Server</span>
                            </div>
                          )}
                      </div>
                    )}
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
                  {card.field === 'beammpServerExe' && (
                    <button
                      type="button"
                      disabled={isBusy.downloadingBeamMP}
                      onClick={() => downloadBeamMPServer()}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                        status.found
                          ? 'border border-white/[0.08] bg-[#131923] text-[#F4F6F8] hover:border-white/[0.18]'
                          : 'bg-white text-[#07090D] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {isBusy.downloadingBeamMP ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isBusy.downloadingBeamMP
                          ? 'A transferir...'
                          : status.found
                            ? 'Atualizar (1 Clique)'
                            : 'Instalar 1-Clique'}
                      </span>
                    </button>
                  )}

                  {card.downloadUrl && !status.found && (
                    <button
                      type="button"
                      onClick={() => openExternalUrl(card.downloadUrl!)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18]"
                    >
                      <span>Descarregar</span>
                      <ExternalLink className="h-3 w-3 text-[#94A3B8]" />
                    </button>
                  )}

                  {status.found && currentVal && (
                    <button
                      type="button"
                      onClick={() => openLocalPath(currentVal)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:border-white/[0.18] hover:text-[#F4F6F8]"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Abrir</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={card.field === 'beammpServerExe' && isBusy.downloadingBeamMP}
                    onClick={() => browseAndSetPath(card.field, card.kind, card.dialogTitle)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
                  >
                    <FolderSearch className="h-3.5 w-3.5 text-[#94A3B8]" />
                    <span>Procurar...</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* BeamMP AuthKey & Mapa Shutoko C1 Aligned Row */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* BeamMP AuthKey Card */}
          <form
            onSubmit={handleSaveAuthKey}
            className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0D1117] p-5"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#E11D48]" />
                  <h2 className="text-sm font-bold text-[#F4F6F8]">BeamMP AuthKey</h2>
                </div>
                <StatusPill ready={hasAuthKey} readyLabel="Configurada" pendingLabel="Em falta" />
              </div>

              <p className="mt-1.5 text-xs text-[#94A3B8]">
                Chave gratuita do BeamMP Keymaster obrigatória para iniciar o teu servidor dedicado.
              </p>

              <div
                ref={authKeyGroupRef}
                onBlur={(e) => {
                  if (!authKeyGroupRef.current?.contains(e.relatedTarget as Node | null)) {
                    setShowAuthKey(false);
                  }
                }}
                className="relative mt-3 flex items-center"
              >
                <input
                  id="setup-authkey"
                  aria-label="BeamMP AuthKey"
                  type={showAuthKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={authKeyDraft}
                  onChange={(e) => setAuthKeyDraft(e.target.value)}
                  placeholder="Cola aqui a tua AuthKey do Keymaster..."
                  className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] py-2 pr-10 pl-3 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthKey((v) => !v)}
                  aria-label={showAuthKey ? 'Ocultar AuthKey' : 'Mostrar AuthKey'}
                  className="absolute right-2 rounded p-1 text-[#94A3B8] hover:bg-[#131923] hover:text-[#F4F6F8]"
                >
                  {showAuthKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openExternalUrl('https://keymaster.beammp.com/')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#94A3B8] transition-colors hover:text-[#F4F6F8]"
              >
                <span>Obter chave no Keymaster</span>
                <ExternalLink className="h-3 w-3" />
              </button>

              <button
                type="submit"
                disabled={!authKeyDirty || isBusy.saving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Guardar AuthKey</span>
              </button>
            </div>
          </form>

          {/* Mapa Shutoko C1 Card */}
          <article className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Map className="h-4 w-4 text-[#E11D48]" />
                  <h2 className="text-sm font-bold text-[#F4F6F8]">Mapa Shutoko C1</h2>
                </div>
                <StatusPill ready={hasShutoko} readyLabel="Instalado" pendingLabel="Por instalar" />
              </div>

              <p className="mt-1.5 text-xs text-[#94A3B8]">
                Autoestrada de Tóquio C1 / Wangan — instala pela janela integrada ou importa um{' '}
                <code className="telemetry-num text-[#F4F6F8]">.zip</code>.
              </p>

              <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2">
                {detectedShutoko ? (
                  <>
                    <div className="text-xs font-semibold text-[#F4F6F8]">
                      {detectedShutoko.title}
                    </div>
                    <div className="telemetry-num mt-0.5 truncate text-[10px] text-[#8292A8]">
                      {detectedShutoko.levelPath} · {detectedShutoko.zipName}
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] text-[#8292A8]">
                    Nenhum mapa Shutoko (.zip) detetado em Resources/Client ou BeamNG/mods.
                  </div>
                )}
              </div>

              {(isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching) && (
                <div className="mt-2.5 rounded-lg border border-white/[0.08] bg-[#07090D] p-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-semibold text-[#F4F6F8]">
                      {isShutokoBrowsingHub
                        ? 'Centro de Mapas aberto no Launcher'
                        : isShutokoWatching
                          ? 'A aguardar .zip em Transferências...'
                          : mapInstallState.message || 'A transferir Shutoko...'}
                    </span>
                    {mapInstallState.status === 'downloading' && (
                      <span className="telemetry-num font-bold text-[#F4F6F8]">
                        {Math.round(mapInstallState.percent)}%
                      </span>
                    )}
                  </div>
                  {isShutokoBusy && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-200"
                        style={{
                          width: `${Math.max(8, Math.min(100, mapInstallState.percent || 25))}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
              {(isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching) && (
                <button
                  type="button"
                  onClick={() => cancelMapInstall()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/10 px-2.5 py-1.5 text-xs font-semibold text-[#FB7185] hover:bg-[#E11D48]/20"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar</span>
                </button>
              )}

              {detectedShutoko && (
                confirmRemoveShutoko && !removingShutoko ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isShutokoBusy}
                      onClick={() => void handleConfirmRemoveShutoko()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48] bg-[#E11D48] px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#BE123C] disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Confirmar?</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelRemoveShutoko}
                      aria-label="Cancelar remoção do Shutoko"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#131923] text-[#94A3B8] transition-colors hover:border-white/[0.25] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={removingShutoko || isShutokoBusy}
                    onClick={handleRequestRemoveShutoko}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-2.5 py-1.5 text-xs font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20 disabled:opacity-50"
                  >
                    {removingShutoko ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>{removingShutoko ? 'A remover...' : 'Remover'}</span>
                  </button>
                )
              )}

              <button
                type="button"
                disabled={importingMap || isShutokoBusy}
                onClick={() => importMapZip()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
              >
                {importingMap ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderArchive className="h-3.5 w-3.5 text-[#94A3B8]" />
                )}
                <span>Importar .zip</span>
              </button>

              <button
                type="button"
                disabled={isShutokoBusy || importingMap}
                onClick={() =>
                  isShutokoBrowsingHub || hasShutoko ? void openMapHub() : void autoInstallShutoko()
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                  hasShutoko
                    ? 'border border-white/[0.08] bg-[#131923] text-[#F4F6F8] hover:border-white/[0.18]'
                    : 'bg-white text-[#07090D] hover:bg-[#E2E8F0]'
                }`}
              >
                {isShutokoBrowsingHub || hasShutoko ? (
                  <Globe className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {isShutokoBrowsingHub
                    ? 'Mostrar Janela'
                    : hasShutoko
                      ? 'Reinstalar / Centro de Mapas'
                      : 'Instalar Shutoko'}
                </span>
              </button>
            </div>
          </article>
        </section>

        {/* Mod NoHesi Sync Card */}
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <PackageCheck className="h-4 w-4 text-[#F4F6F8]" />
                <h2 className="text-sm font-bold text-[#F4F6F8]">Mod NoHesi Sync</h2>
                <StatusPill
                  ready={modStatus.inSync}
                  readyLabel="Sincronizado"
                  pendingLabel="Por sincronizar"
                />
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Empacota o cliente Lua + HUD + Speedo em{' '}
                <code className="telemetry-num text-[#F4F6F8]">NoHesi.zip</code> e instala o plugin
                no servidor BeamMP e no Modo Solo.
              </p>
            </div>

            <button
              type="button"
              disabled={isBusy.syncing}
              onClick={() => syncMod()}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy.syncing ? 'animate-spin' : ''}`} />
              <span>
                {isBusy.syncing ? 'A compilar & sincronizar...' : 'Compilar & Sincronizar Mod'}
              </span>
            </button>
          </div>

          {modStatus.pendingServerRestart && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#FCD34D]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                <span>
                  Reinicia o servidor para aplicar alterações — o BeamMP-Server está em execução e as
                  alterações pendentes serão sincronizadas ao reiniciar.
                </span>
              </div>
              <button
                type="button"
                disabled={isBusy.serverAction}
                onClick={() => void restartServer()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-1.5 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#FBBF24] disabled:opacity-50"
              >
                <RotateCw className={`h-3.5 w-3.5 ${isBusy.serverAction ? 'animate-spin' : ''}`} />
                <span>Reiniciar Servidor</span>
              </button>
            </div>
          )}

          {!modStatus.inSync && !modStatus.pendingServerRestart && modStatus.outOfSyncReason && (
            <div className="mt-3 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/[0.07] px-3 py-2 text-[11px] font-medium text-[#FCD34D]">
              {modStatus.outOfSyncReason}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
            {deployTargets.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-white/[0.08] bg-[#07090D] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="telemetry-num truncate text-xs font-bold text-[#F4F6F8]">
                    {item.label}
                  </span>
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      item.target.exists ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                    }`}
                  />
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">{item.desc}</p>
                <div className="telemetry-num mt-2 truncate text-[10px] text-[#8292A8]">
                  {item.target.path || 'Caminho de destino ainda não configurado'}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8292A8]">
            <span>
              Última sincronização:{' '}
              <span className="telemetry-num text-[#94A3B8]">
                {formatSyncTime(modStatus.lastSyncedAt || config.lastModSyncAt)}
              </span>
            </span>
            <span>Cópia de segurança gerada em dist-mod/NoHesi.zip</span>
          </div>
        </section>

        {/* Rede & Firewall Strip */}
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Wifi className="h-4 w-4 text-[#94A3B8]" />
                <h2 className="text-sm font-bold text-[#F4F6F8]">Rede &amp; Firewall</h2>
                <StatusPill
                  ready={networkStatus.bestMethod !== 'lan'}
                  readyLabel={networkStatus.bestMethodLabel}
                  pendingLabel={networkStatus.bestMethodLabel || 'Rede Local (LAN)'}
                />
                <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 text-[11px] font-semibold text-[#F4F6F8]">
                  {networkStatus.bestAddress}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                {networkStatus.upnpMessage
                  ? networkStatus.upnpMessage
                  : 'Testa a abertura automática da porta (UPnP) e autoriza o BeamMP-Server na Firewall do Windows.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={upnpBusy}
                onClick={() => setupUpnp(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
              >
                {upnpBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Router
                    className={`h-3.5 w-3.5 ${
                      networkStatus.upnpStatus === 'mapped' ? 'text-[#10B981]' : 'text-[#94A3B8]'
                    }`}
                  />
                )}
                <span>
                  {upnpBusy
                    ? 'A testar UPnP...'
                    : networkStatus.upnpStatus === 'mapped'
                      ? 'UPnP Ativo (Re-testar)'
                      : 'Abrir Porta (UPnP)'}
                </span>
              </button>

              <button
                type="button"
                disabled={firewallBusy}
                onClick={() => openFirewall()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
              >
                {firewallBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck
                    className={`h-3.5 w-3.5 ${
                      networkStatus.firewallRuleAdded ? 'text-[#10B981]' : 'text-[#94A3B8]'
                    }`}
                  />
                )}
                <span>
                  {networkStatus.firewallRuleAdded
                    ? 'Firewall Liberada'
                    : 'Liberar Firewall'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => copyFriendInvite()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18]"
              >
                <Share2 className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Copiar Convite</span>
              </button>

              {networkStatus.bestMethod === 'lan' && (
                <button
                  type="button"
                  onClick={() => openExternalUrl('https://www.radmin-vpn.com/')}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs font-semibold text-[#94A3B8] transition-colors hover:border-white/[0.18] hover:text-[#F4F6F8]"
                >
                  <span>Radmin VPN</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Atualizações Automáticas */}
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CloudDownload className="h-4 w-4 text-[#94A3B8]" />
                <h2 className="text-sm font-bold text-[#F4F6F8]">Atualizações Automáticas</h2>
                <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#131923] px-2 py-0.5 text-[10px] font-semibold text-[#F4F6F8]">
                  {updateState.currentVersion ? `v${updateState.currentVersion}` : 'Launcher'}
                </span>
                <span className="rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                  {updateState.isPortable ? 'Portátil' : 'Instalador'}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${updateMeta.badgeClass}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${updateMeta.dotClass} ${
                      updateMeta.pulse ? 'animate-pulse' : ''
                    }`}
                  />
                  <span>{updateMeta.label}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Repositório GitHub Releases para verificação e instalação automática de novas
                versões do Launcher.
              </p>
            </div>

            {updateState.status === 'available' && (
              <button
                type="button"
                disabled={startingDownload}
                onClick={() => void handleDownloadUpdate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {startingDownload ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                )}
                <span>
                  {startingDownload
                    ? 'A iniciar...'
                    : `Descarregar v${updateState.latestVersion}`}
                </span>
              </button>
            )}

            {updateState.status === 'ready' && (
              <button
                type="button"
                disabled={installingUpdate}
                onClick={() => void handleInstallAndRestart()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {installingUpdate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCw className="h-3.5 w-3.5" />
                )}
                <span>{installingUpdate ? 'A reiniciar...' : 'Instalar & Reiniciar'}</span>
              </button>
            )}
          </div>

          <form
            onSubmit={handleSaveAndCheckUpdates}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="utilizador/repositorio ou https://github.com/utilizador/repositorio"
              className="telemetry-num flex-1 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
            />

            <button
              type="submit"
              disabled={
                savingRepo ||
                updateState.status === 'checking' ||
                updateState.status === 'downloading'
              }
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-[#131923] px-4 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingRepo || updateState.status === 'checking' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#94A3B8]" />
              )}
              <span>
                {updateState.status === 'checking' ? 'A verificar...' : 'Guardar & Verificar'}
              </span>
            </button>
          </form>

          {updateState.status === 'downloading' && (
            <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#07090D] p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate font-semibold text-[#F4F6F8]">
                  A transferir {updateState.assetName || 'atualização'}...
                </span>
                <span className="telemetry-num font-bold text-[#F4F6F8]">
                  {updateState.downloadPercent}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
                <div
                  className="h-full rounded-full bg-white transition-all duration-150"
                  style={{ width: `${Math.max(2, Math.min(100, updateState.downloadPercent))}%` }}
                />
              </div>
              {updateState.totalBytes > 0 && (
                <div className="telemetry-num mt-1.5 text-[10px] text-[#8292A8]">
                  {formatBytes(updateState.downloadedBytes)} / {formatBytes(updateState.totalBytes)}
                </div>
              )}
            </div>
          )}

          {updateState.status === 'error' && updateState.error && (
            <div className="mt-3 rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]">
              {updateState.error}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8292A8]">
            <span>
              Suporta atualização automática para versões Instalada e Portátil via{' '}
              <code className="telemetry-num text-[#94A3B8]">Publicar Atualizacao.bat</code>.
            </span>
            {updateState.checkedAt && (
              <span className="telemetry-num shrink-0 text-[10px] text-[#8292A8]">
                Verificado: {formatSyncTime(updateState.checkedAt)}
              </span>
            )}
          </div>
        </section>

        {/* Official Downloads */}
        <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-[#E11D48]" />
            <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
              Ligações Oficiais
            </h2>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-3">
            {OFFICIAL_DOWNLOADS.map(({ title, description, url, cta, Icon }) => (
              <div
                key={title}
                className="flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#07090D] p-4"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#131923] text-[#F4F6F8]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-xs font-bold text-[#F4F6F8]">{title}</h3>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[#94A3B8]">{description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => openExternalUrl(url)}
                  className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18]"
                >
                  <span>{cta}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#94A3B8]" />
                </button>
              </div>
            ))}
          </div>
        </section>
    </div>
  );
};
