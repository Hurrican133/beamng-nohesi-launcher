import React, { useEffect, useMemo, useState } from 'react';
import {
  Car,
  Check,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  FolderArchive,
  Gauge,
  Globe,
  HardDrive,
  KeyRound,
  Link2,
  Loader2,
  Map,
  MapPin,
  Monitor,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
  Sliders,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type {
  GameplayPresetId,
  GfxBackend,
  HardwareInfo,
  LocalPerformanceSettings,
  NoHesiSettings,
  PerfBackupStatus,
  PerfProfileId,
  ServerConfig,
} from '../types/ipc';
import { useAppStore } from '../store/useAppStore';
import {
  BUILTIN_MAPS,
  detectActivePreset,
  getGameplayPreset,
  getGfxBackendShortLabel,
  getPerfProfileLabel,
  getSpawnZonesForMap,
  GFX_BACKENDS,
  LOCAL_TRAFFIC_CAP_OPTIONS,
  PERF_PROFILES,
  STARTER_VEHICLES,
  TARGET_FPS_OPTIONS,
} from '../constants/presets';
import { GameplayPresetBar } from '../components/GameplayPresetBar';
import { StatusBadge } from '../components/StatusBadge';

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

export const SettingsScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const importingMap = useAppStore((s) => s.importingMap);
  const savingShutokoUrl = useAppStore((s) => s.savingShutokoUrl);
  const savingPerf = useAppStore((s) => s.savingPerf);
  const isBusy = useAppStore((s) => s.isBusy);

  const saveAllSettings = useAppStore((s) => s.saveAllSettings);
  const saveLocalPerformance = useAppStore((s) => s.saveLocalPerformance);
  const importMapZip = useAppStore((s) => s.importMapZip);
  const autoInstallShutoko = useAppStore((s) => s.autoInstallShutoko);
  const cancelMapInstall = useAppStore((s) => s.cancelMapInstall);
  const saveShutokoDownloadUrl = useAppStore((s) => s.saveShutokoDownloadUrl);
  const refreshInstalledMaps = useAppStore((s) => s.refreshInstalledMaps);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const addToast = useAppStore((s) => s.addToast);

  const [nohesiDraft, setNohesiDraft] = useState<NoHesiSettings>(config.nohesiSettings);
  const [serverDraft, setServerDraft] = useState<ServerConfig>(config.serverConfig);
  const [perfDraft, setPerfDraft] = useState<LocalPerformanceSettings>(config.localPerformance);
  const [shutokoUrlDraft, setShutokoUrlDraft] = useState<string>(config.shutokoDownloadUrl || '');
  const [showAuthKey, setShowAuthKey] = useState(false);

  const [hardwareInfo, setHardwareInfo] = useState<HardwareInfo | null>(null);
  const [loadingHardware, setLoadingHardware] = useState(false);
  const [backupStatus, setBackupStatus] = useState<PerfBackupStatus | null>(null);
  const [applyingPreLaunch, setApplyingPreLaunch] = useState(false);
  const [restoringGraphics, setRestoringGraphics] = useState(false);

  // Detect hardware & graphics backup status on mount
  const loadPerfDiagnostics = async () => {
    const perfApi = window.nohesiApi ?? window.nohesi?.perf;
    if (!perfApi) return;
    setLoadingHardware(true);
    try {
      const [hw, status] = await Promise.all([
        typeof perfApi.detectHardware === 'function'
          ? perfApi.detectHardware().catch(() => null)
          : Promise.resolve(null),
        typeof perfApi.getPerfBackupStatus === 'function'
          ? perfApi.getPerfBackupStatus().catch(() => null)
          : Promise.resolve(null),
      ]);
      if (hw) setHardwareInfo(hw);
      if (status) setBackupStatus(status);
    } finally {
      setLoadingHardware(false);
    }
  };

  useEffect(() => {
    void loadPerfDiagnostics();
  }, []);

  // Sync draft when persisted config updates from Electron init/save/import
  useEffect(() => {
    setNohesiDraft(config.nohesiSettings);
    setServerDraft(config.serverConfig);
  }, [config.nohesiSettings, config.serverConfig]);

  useEffect(() => {
    setPerfDraft(config.localPerformance);
  }, [config.localPerformance]);

  useEffect(() => {
    setShutokoUrlDraft(config.shutokoDownloadUrl || '');
  }, [config.shutokoDownloadUrl]);

  const isShutokoBusy =
    mapInstallState.status === 'scanning-downloads' ||
    mapInstallState.status === 'resolving-url' ||
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing';
  const isShutokoBrowsingHub = mapInstallState.status === 'browsing-hub';
  const isShutokoWatching = mapInstallState.status === 'watching-downloads';
  const shutokoMbProgress = formatDownloadedMb(
    mapInstallState.downloadedBytes,
    mapInstallState.totalBytes
  );
  const detectedShutokoMap = useMemo(
    () => installedMaps.find((m) => m.isShutoko) || installedMaps[0] || null,
    [installedMaps]
  );

  const handleSaveShutokoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveShutokoDownloadUrl(shutokoUrlDraft);
  };

  const draftPresetId = useMemo(() => detectActivePreset(nohesiDraft), [nohesiDraft]);

  const isDirty =
    JSON.stringify(nohesiDraft) !== JSON.stringify(config.nohesiSettings) ||
    JSON.stringify(serverDraft) !== JSON.stringify(config.serverConfig);

  const isPerfDirty =
    JSON.stringify(perfDraft) !== JSON.stringify(config.localPerformance);

  const matchedInstalledMap = useMemo(() => {
    if (nohesiDraft.mapId !== 'custom') return null;
    const target = nohesiDraft.customMapPath.trim().toLowerCase();
    return (
      installedMaps.find((m) => m.levelPath.toLowerCase() === target) ||
      installedMaps.find((m) => m.isShutoko) ||
      null
    );
  }, [installedMaps, nohesiDraft.mapId, nohesiDraft.customMapPath]);

  const spawnZoneOptions = useMemo(() => {
    const baseZones = getSpawnZonesForMap(nohesiDraft.mapId);
    if (!matchedInstalledMap || matchedInstalledMap.spawnPoints.length === 0) {
      return baseZones;
    }
    const existingIds = new Set(baseZones.map((z) => z.id));
    const discovered = matchedInstalledMap.spawnPoints
      .filter((sp) => sp.objectname && !existingIds.has(sp.objectname))
      .map((sp) => ({
        id: sp.objectname,
        label: sp.title || sp.objectname,
        hint: 'Detetado no .zip do mapa',
      }));
    return [...baseZones, ...discovered];
  }, [nohesiDraft.mapId, matchedInstalledMap]);

  const handleApplyPresetToDraft = (presetId: GameplayPresetId) => {
    const preset = getGameplayPreset(presetId);
    if (!preset) return;
    setNohesiDraft((prev) => ({
      ...prev,
      ...preset.values,
      presetId: preset.id,
    }));
  };

  const handleUpdatePerfImmediate = async (patch: Partial<LocalPerformanceSettings>) => {
    let nextBackend: GfxBackend = patch.gfxBackend ?? perfDraft.gfxBackend ?? 'auto';
    let nextUseVulkan = patch.useVulkan ?? perfDraft.useVulkan;
    if (patch.gfxBackend !== undefined) {
      nextUseVulkan = patch.gfxBackend === 'vulkan';
    } else if (patch.useVulkan !== undefined) {
      nextBackend = patch.useVulkan ? 'vulkan' : 'auto';
    }
    const next: LocalPerformanceSettings = {
      ...perfDraft,
      ...patch,
      gfxBackend: nextBackend,
      useVulkan: nextUseVulkan,
    };
    setPerfDraft(next);
    await saveLocalPerformance(next);
  };

  const handleApplyPreLaunchNow = async () => {
    const perfApi = window.nohesiApi ?? window.nohesi?.perf;
    if (!perfApi || typeof perfApi.applyPreLaunchPerf !== 'function') {
      addToast({
        kind: 'info',
        title: 'Disponível na app Electron',
        message: 'A pré-otimização de ficheiros do BeamNG requer o Launcher instalado.',
      });
      return;
    }

    setApplyingPreLaunch(true);
    try {
      if (isPerfDirty) {
        await saveLocalPerformance(perfDraft);
      }
      const res = await perfApi.applyPreLaunchPerf();
      const status =
        typeof perfApi.getPerfBackupStatus === 'function'
          ? await perfApi.getPerfBackupStatus().catch(() => null)
          : null;
      if (status) setBackupStatus(status);

      if (res.ok) {
        if (res.applied) {
          addToast({
            kind: 'success',
            title: `Perfil aplicado: ${getPerfProfileLabel(res.resolvedProfile)}`,
            message:
              'Gráficos do BeamNG pré-otimizados com backup de segurança criado automaticamente.',
          });
        } else {
          addToast({
            kind: 'info',
            title: `Perfil ${getPerfProfileLabel(res.resolvedProfile)} ativo`,
            message: 'Nenhuma redução gráfica necessária — o BeamNG mantém as definições originais.',
          });
        }
      } else {
        addToast({
          kind: 'error',
          title: 'Não foi possível aplicar o perfil',
          message: res.error || 'Verifica o caminho da pasta de utilizador do BeamNG em Setup.',
        });
      }
    } catch (err) {
      addToast({
        kind: 'error',
        title: 'Erro ao pré-otimizar gráficos',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setApplyingPreLaunch(false);
    }
  };

  const handleRestoreGraphicsBackup = async () => {
    const perfApi = window.nohesiApi ?? window.nohesi?.perf;
    if (!perfApi || typeof perfApi.restoreGraphicsBackup !== 'function') {
      addToast({
        kind: 'info',
        title: 'Disponível na app Electron',
        message: 'O restauro de backup do BeamNG requer o Launcher instalado.',
      });
      return;
    }

    setRestoringGraphics(true);
    try {
      const res = await perfApi.restoreGraphicsBackup();
      const status =
        typeof perfApi.getPerfBackupStatus === 'function'
          ? await perfApi.getPerfBackupStatus().catch(() => null)
          : null;
      if (status) setBackupStatus(status);

      if (res.ok && res.restored) {
        addToast({
          kind: 'success',
          title: 'Gráficos originais restaurados!',
          message: 'settings.json e cloud/settings.json repostos a partir do backup pristine.',
        });
      } else if (res.ok) {
        addToast({
          kind: 'info',
          title: 'Sem backup pendente',
          message: 'Os teus gráficos do BeamNG já estão no estado original.',
        });
      } else {
        addToast({
          kind: 'error',
          title: 'Erro ao restaurar gráficos',
          message: res.error || 'Não foi possível restaurar o backup.',
        });
      }
    } catch (err) {
      addToast({
        kind: 'error',
        title: 'Erro ao restaurar backup',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setRestoringGraphics(false);
    }
  };

  const handleReset = () => {
    setNohesiDraft(config.nohesiSettings);
    setServerDraft(config.serverConfig);
    setPerfDraft(config.localPerformance);
  };

  const handleSave = async (syncAfter: boolean) => {
    const normalizedNearMiss = Math.max(
      nohesiDraft.nearMissDistanceM,
      nohesiDraft.closeCallDistanceM + 0.3
    );
    const cleanedNoHesi: NoHesiSettings = {
      ...nohesiDraft,
      nearMissDistanceM: Number(normalizedNearMiss.toFixed(1)),
      presetId: detectActivePreset(nohesiDraft),
      starterVehicleModel: nohesiDraft.starterVehicleModel.trim() || 'etkc',
      starterVehicleConfig: nohesiDraft.starterVehicleConfig.trim(),
      activeSpawnZoneId: nohesiDraft.activeSpawnZoneId || 'default',
    };
    const cleanedServer: ServerConfig = {
      ...serverDraft,
      port: Math.min(65535, Math.max(1024, Number(serverDraft.port) || 30814)),
      maxPlayers: Math.min(64, Math.max(1, Number(serverDraft.maxPlayers) || 10)),
      maxCars: Math.min(100, Math.max(1, Number(serverDraft.maxCars) || 20)),
    };
    if (isPerfDirty) {
      await saveLocalPerformance(perfDraft);
    }
    await saveAllSettings(cleanedServer, cleanedNoHesi, syncAfter);
  };

  return (
    <div className="screen-enter flex h-full flex-col overflow-hidden">
      {/* Scrollable Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[1200px] space-y-5 pb-6">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-50">
                Definições NoHesi &amp; Servidor
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Configura presets 1-clique, mapas Shutoko (.zip), carro inicial da sala, IA
                inteligente e otimizações locais de FPS/Vulkan.
              </p>
            </div>

            {isDirty && (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/12 px-3 py-1 text-[11px] font-semibold text-amber-300">
                Alterações da sala por guardar
              </span>
            )}
          </div>

          {/* Synchronized 1-Click Preset Bar */}
          <section className="glass-card rounded-2xl p-4">
            <GameplayPresetBar
              activePresetId={draftPresetId}
              onSelect={handleApplyPresetToDraft}
            />
          </section>

          {/* Section 1: Mapas & Importador Shutoko (.zip) */}
          <section className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Map className="h-4 w-4 text-[#00E5FF]" />
                  <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                    Mapas &amp; Importador Shutoko (.zip)
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Escolhe uma autoestrada oficial do BeamNG ou instala o Shutoko pela janela
                  integrada dentro do Launcher (sem precisar de browser externo) — ou importa um{' '}
                  <code className="text-[#C084FC]">.zip</code> manualmente (copiado automaticamente
                  para o Servidor e Modo Solo).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isShutokoBrowsingHub ? (
                  <>
                    <span className="inline-flex items-center gap-2 rounded-xl border border-[#A855F7]/65 bg-gradient-to-r from-[#A855F7]/25 to-[#00E5FF]/15 px-3 py-2 text-xs font-bold text-[#F3E8FF] shadow-md shadow-[#A855F7]/25">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00E5FF] opacity-80" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#C084FC]" />
                      </span>
                      <span>Centro de Mapas aberto</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => autoInstallShutoko()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/55 bg-gradient-to-r from-[#A855F7]/30 to-[#00E5FF]/25 px-3 py-2 text-xs font-bold text-white shadow-md shadow-[#00E5FF]/20 transition-all hover:brightness-115"
                    >
                      <Globe className="h-3.5 w-3.5 text-[#00E5FF]" />
                      <span>Mostrar Janela</span>
                    </button>
                  </>
                ) : isShutokoWatching ? (
                  <span className="inline-flex items-center gap-2 rounded-xl border border-[#A855F7]/65 bg-[#A855F7]/20 px-3 py-2 text-xs font-bold text-[#F3E8FF] shadow-md shadow-[#A855F7]/25">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C084FC] opacity-80" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#E9D5FF]" />
                    </span>
                    <span>A vigiar Transferências...</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isShutokoBusy || importingMap}
                    onClick={() => autoInstallShutoko()}
                    title="Abre o Centro de Mapas integrado dentro do Launcher (sem browser externo) e instala o Shutoko automaticamente"
                    className="cta-shimmer inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] via-[#9333EA] to-[#00E5FF]/90 px-3.5 py-2 text-xs font-extrabold text-white shadow-lg shadow-[#A855F7]/30 transition-all hover:brightness-110 disabled:opacity-55"
                  >
                    {isShutokoBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isShutokoBusy
                        ? mapInstallState.status === 'downloading'
                          ? `A transferir (${Math.round(mapInstallState.percent)}%)...`
                          : 'A instalar Shutoko...'
                        : 'Instalar Shutoko Automaticamente'}
                    </span>
                  </button>
                )}

                {(isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching) && (
                  <button
                    type="button"
                    onClick={() => cancelMapInstall()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF2E55]/45 bg-[#FF2E55]/15 px-3 py-2 text-xs font-bold text-[#FF8CA0] transition-colors hover:bg-[#FF2E55]/25"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancelar</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={importingMap || isShutokoBusy}
                  onClick={() => importMapZip()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#171E2F] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF] disabled:opacity-50"
                >
                  {importingMap ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FolderArchive className="h-3.5 w-3.5" />
                  )}
                  <span>{importingMap ? 'A importar...' : 'Importar outro .zip'}</span>
                </button>
              </div>
            </div>

            {/* Live Shutoko Auto-Install Progress / Hub / Watcher Banner */}
            {(isShutokoBusy ||
              isShutokoBrowsingHub ||
              isShutokoWatching ||
              (mapInstallState.status === 'error' && mapInstallState.error)) && (
              <div
                className={`mt-3.5 rounded-xl border p-3.5 ${
                  mapInstallState.status === 'error'
                    ? 'border-[#FF2E55]/45 bg-[#FF2E55]/10'
                    : 'border-[#A855F7]/50 bg-gradient-to-r from-[#A855F7]/15 via-[#101521]/90 to-[#00E5FF]/10'
                }`}
              >
                {isShutokoBusy ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-100">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00E5FF]" />
                        <span>
                          {mapInstallState.message ||
                            (mapInstallState.status === 'downloading'
                              ? 'A transferir Shutoko Expressway...'
                              : mapInstallState.status === 'installing'
                                ? 'A instalar mapa no Servidor e BeamNG...'
                                : 'A verificar Transferências e links...')}
                        </span>
                      </div>
                      {mapInstallState.status === 'downloading' && (
                        <span className="telemetry-num font-bold text-[#00E5FF]">
                          {Math.round(mapInstallState.percent)}%
                          {shutokoMbProgress ? ` · ${shutokoMbProgress}` : ''}
                        </span>
                      )}
                    </div>

                    <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#A855F7]/35 bg-[#07090E]/90">
                      {mapInstallState.status === 'downloading' &&
                      mapInstallState.totalBytes > 0 ? (
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#A855F7] via-[#C084FC] to-[#00E5FF] shadow-[0_0_14px_rgba(0,229,255,0.65)] transition-all duration-200"
                          style={{
                            width: `${Math.max(4, Math.min(100, mapInstallState.percent))}%`,
                          }}
                        />
                      ) : (
                        <div className="speed-line-bar h-full w-full opacity-95" />
                      )}
                    </div>
                  </div>
                ) : isShutokoBrowsingHub ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <span className="relative flex h-2.5 w-2.5 shrink-0">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00E5FF] opacity-80" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#C084FC]" />
                        </span>
                        <span>Centro de Mapas aberto dentro do Launcher</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-300">
                        Clica no download na janela integrada (sem abrir Chrome/Edge) — o Launcher
                        interceta o <code className="text-[#00E5FF]">.zip</code> e instala sozinho
                        no Servidor e no BeamNG!
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => autoInstallShutoko()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/55 bg-gradient-to-r from-[#A855F7]/35 to-[#00E5FF]/25 px-3 py-1.5 text-[11px] font-bold text-white transition-all hover:brightness-115"
                      >
                        <Globe className="h-3.5 w-3.5 text-[#00E5FF]" />
                        <span>Mostrar Janela</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelMapInstall()}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FF2E55]/45 bg-[#FF2E55]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#FF8CA0] transition-colors hover:bg-[#FF2E55]/25"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancelar</span>
                      </button>
                    </div>
                  </div>
                ) : isShutokoWatching ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#F3E8FF]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#C084FC] shadow-[0_0_10px_rgba(168,85,247,0.9)]" />
                        <span>A aguardar download em Transferências...</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-300">
                        Mal o <code className="text-[#00E5FF]">.zip</code> do Shutoko termine no
                        browser, o Launcher importa e seleciona o mapa sozinho!
                        {mapInstallState.watchDir ? (
                          <span className="telemetry-num ml-1.5 text-slate-400">
                            ({mapInstallState.watchDir})
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#FF8CA0]">
                    <span>{mapInstallState.error}</span>
                    <button
                      type="button"
                      onClick={() => autoInstallShutoko()}
                      className="rounded-lg border border-[#FF2E55]/45 bg-[#FF2E55]/15 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#FF2E55]/30"
                    >
                      Tentar novamente
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4 Visual Map Banner Cards */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {BUILTIN_MAPS.map((preset) => {
                const selected = nohesiDraft.mapId === preset.id;
                const isCustom = preset.id === 'custom';
                const ringClass =
                  preset.accent === 'cyan'
                    ? 'border-[#00E5FF] glow-cyan'
                    : preset.accent === 'amber'
                      ? 'border-amber-400 shadow-[0_0_22px_-6px_rgba(245,158,11,0.4)]'
                      : preset.accent === 'crimson'
                        ? 'border-[#FF2E55] glow-crimson'
                        : 'border-[#A855F7] glow-violet';

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setNohesiDraft((prev) => ({
                        ...prev,
                        mapId: preset.id,
                        customMapPath:
                          isCustom && !prev.customMapPath.trim() && detectedShutokoMap
                            ? detectedShutokoMap.levelPath
                            : prev.customMapPath,
                        activeSpawnZoneId: 'default',
                      }))
                    }
                    className={`group relative flex min-h-[120px] flex-col justify-between overflow-hidden rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? ringClass
                        : 'border-slate-400/15 hover:border-slate-300/35'
                    }`}
                  >
                    <img
                      src={preset.banner}
                      alt={preset.label}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090E]/95 via-[#07090E]/60 to-[#07090E]/25" />

                    <div className="relative flex items-center justify-between gap-2">
                      {isCustom && detectedShutokoMap ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/25 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-emerald-200 uppercase shadow-[0_0_14px_-2px_rgba(16,185,129,0.7)] backdrop-blur-md">
                          <CheckCircle2 className="h-3 w-3 text-emerald-300" />
                          <span>
                            {detectedShutokoMap.isShutoko ? 'Shutoko Pronto' : 'Mapa Pronto'}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase backdrop-blur-md ${
                            preset.accent === 'cyan'
                              ? 'border-[#00E5FF]/40 bg-[#00E5FF]/20 text-[#00E5FF]'
                              : preset.accent === 'crimson'
                                ? 'border-[#FF2E55]/45 bg-[#FF2E55]/20 text-[#FF8CA0]'
                                : preset.accent === 'amber'
                                  ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                                  : 'border-[#A855F7]/45 bg-[#A855F7]/25 text-[#E9D5FF]'
                          }`}
                        >
                          {preset.badge}
                        </span>
                      )}

                      {selected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#00E5FF] text-[#07090E] shadow-md shadow-[#00E5FF]/50">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <div className="relative mt-4">
                      <div className="text-sm font-extrabold text-white">{preset.label}</div>
                      <div className="mt-0.5 text-[11px] text-slate-300">{preset.subtitle}</div>
                      <div className="telemetry-num mt-1.5 truncate text-[10px] text-slate-400">
                        {isCustom ? nohesiDraft.customMapPath || preset.mapPath : preset.mapPath}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Spawn Zone Selector */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                <div>
                  <div className="text-xs font-bold text-slate-100">
                    Zona de Spawn Inicial da Sala
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Podes também guardar novos pontos de encontro dentro do jogo com{' '}
                    <code className="text-[#00E5FF]">/setspawn</code> ou no HUD.
                  </div>
                </div>
              </div>

              <select
                value={nohesiDraft.activeSpawnZoneId || 'default'}
                onChange={(e) =>
                  setNohesiDraft((prev) => ({ ...prev, activeSpawnZoneId: e.target.value }))
                }
                className="min-w-[220px] cursor-pointer rounded-lg border border-slate-400/20 bg-[#101521] px-3 py-1.5 text-xs font-semibold text-slate-100 outline-none focus:border-[#00E5FF]"
              >
                {spawnZoneOptions.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.label} — {zone.hint}
                  </option>
                ))}
              </select>
            </div>

            {/* Detected Custom Maps List (.zip) */}
            <div className="mt-4 rounded-xl border border-slate-400/15 bg-[#07090E]/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderArchive className="h-4 w-4 text-[#C084FC]" />
                  <span className="text-xs font-bold text-slate-100">
                    Mapas Custom Detetados (.zip)
                  </span>
                  <span className="telemetry-num rounded bg-[#171E2F] px-1.5 py-0.5 text-[10px] text-slate-300">
                    {installedMaps.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => refreshInstalledMaps()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-400/15 bg-[#101521] px-2 py-1 text-[10px] font-semibold text-slate-300 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Re-analisar pastas</span>
                </button>
              </div>

              {installedMaps.length === 0 ? (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  Nenhum mapa custom detetado em{' '}
                  <code className="text-slate-300">Resources/Client</code> ou{' '}
                  <code className="text-slate-300">BeamNG/mods</code>. Clica em{' '}
                  <strong className="text-[#C084FC]">Instalar Shutoko Automaticamente</strong> acima
                  para abrir a janela integrada no Launcher (sem browser externo) ou importa um
                  ficheiro <code className="text-[#C084FC]">.zip</code> manualmente.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {installedMaps.map((m) => {
                    const isCurrent =
                      nohesiDraft.mapId === 'custom' &&
                      nohesiDraft.customMapPath.trim().toLowerCase() ===
                        m.levelPath.toLowerCase();
                    return (
                      <div
                        key={m.levelPath}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                          isCurrent
                            ? 'border-[#A855F7]/65 bg-[#A855F7]/12'
                            : 'border-slate-400/15 bg-[#101521]/85 hover:border-slate-300/30'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-slate-100">
                              {m.title}
                            </span>
                            {m.isShutoko && (
                              <StatusBadge label="Shutoko" tone="violet" size="xs" />
                            )}
                            <StatusBadge
                              label={m.inServerClient ? 'Servidor OK' : 'Sem Servidor'}
                              tone={m.inServerClient ? 'emerald' : 'amber'}
                              size="xs"
                            />
                            <StatusBadge
                              label={m.inBeamngMods ? 'Solo OK' : 'Sem Solo'}
                              tone={m.inBeamngMods ? 'emerald' : 'amber'}
                              size="xs"
                            />
                          </div>
                          <div className="telemetry-num mt-0.5 truncate text-[10px] text-slate-400">
                            {m.levelPath} · {m.zipName}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setNohesiDraft((prev) => ({
                              ...prev,
                              mapId: 'custom',
                              customMapPath: m.levelPath,
                              activeSpawnZoneId: 'default',
                            }))
                          }
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                            isCurrent
                              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                              : 'border-[#A855F7]/45 bg-[#A855F7]/15 text-[#E9D5FF] hover:bg-[#A855F7]/25'
                          }`}
                        >
                          {isCurrent ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Selecionado</span>
                            </>
                          ) : (
                            <span>Usar este Mapa</span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {nohesiDraft.mapId === 'custom' && (
                <div className="mt-3 border-t border-slate-400/15 pt-3">
                  <label className="block text-xs font-semibold text-slate-200">
                    Caminho do Mapa Custom (formato BeamMP)
                  </label>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Exemplo:{' '}
                    <code className="text-[#00E5FF]">
                      /levels/shutoko_revival_project/info.json
                    </code>{' '}
                    ou <code className="text-[#00E5FF]">/levels/c1_shuto/info.json</code>
                  </p>
                  <input
                    type="text"
                    value={nohesiDraft.customMapPath}
                    onChange={(e) =>
                      setNohesiDraft((prev) => ({ ...prev, customMapPath: e.target.value }))
                    }
                    placeholder="/levels/nome_mapa/info.json"
                    className="telemetry-num mt-2 w-full rounded-lg border border-slate-400/20 bg-[#101521] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              )}
            </div>

            {/* Direct Auto-Download URL for Shutoko (Optional) */}
            <form
              onSubmit={handleSaveShutokoUrl}
              className="mt-4 rounded-xl border border-slate-400/15 bg-[#07090E]/80 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                  <label
                    htmlFor="shutoko-direct-url"
                    className="text-xs font-bold text-slate-100"
                  >
                    Link Direto Automático do Shutoko (Opcional)
                  </label>
                  {config.shutokoDownloadUrl && (
                    <StatusBadge label="Configurado" tone="emerald" size="xs" />
                  )}
                </div>
              </div>

              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Se colocares aqui um link direto HTTPS para o .zip (ou subires o .zip numa release
                &apos;maps&apos; do teu GitHub), tu e os teus amigos descarregam o Shutoko 100%
                dentro do Launcher em 1 clique!
              </p>

              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id="shutoko-direct-url"
                  type="text"
                  inputMode="url"
                  value={shutokoUrlDraft}
                  onChange={(e) => setShutokoUrlDraft(e.target.value)}
                  placeholder="https://github.com/teu-user/repo/releases/download/maps/shutoko.zip"
                  className="telemetry-num flex-1 rounded-lg border border-slate-400/20 bg-[#101521] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#A855F7]"
                />
                <button
                  type="submit"
                  disabled={savingShutokoUrl}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#A855F7]/50 bg-[#A855F7]/20 px-3.5 py-2 text-xs font-bold text-[#E9D5FF] transition-colors hover:bg-[#A855F7]/30 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {savingShutokoUrl ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{savingShutokoUrl ? 'A guardar...' : 'Guardar Link'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Section 2: Carro Inicial da Sala */}
          <section className="glass-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Car className="h-4 w-4 text-[#00E5FF]" />
                  <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                    Carro Inicial da Sala
                  </h2>
                  <StatusBadge
                    label={nohesiDraft.starterVehicleEnabled ? 'Ativo' : 'Desativado'}
                    tone={nohesiDraft.starterVehicleEnabled ? 'cyan' : 'slate'}
                    size="xs"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Coloca automaticamente todos os jogadores num carro desportivo pronto para cortar
                  tráfego ao entrar (podes trocar de carro livremente depois ou usar{' '}
                  <code className="text-[#00E5FF]">/car</code>).
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={nohesiDraft.starterVehicleEnabled}
                onClick={() =>
                  setNohesiDraft((p) => ({
                    ...p,
                    starterVehicleEnabled: !p.starterVehicleEnabled,
                  }))
                }
                className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                  nohesiDraft.starterVehicleEnabled
                    ? 'border-[#00E5FF] bg-[#00E5FF]'
                    : 'border-slate-400/25 bg-[#171E2F]'
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-[#07090E] transition-transform ${
                    nohesiDraft.starterVehicleEnabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div
              className={`mt-4 space-y-4 transition-opacity ${
                nohesiDraft.starterVehicleEnabled ? 'opacity-100' : 'pointer-events-none opacity-45'
              }`}
            >
              {/* 6 Visual Car Preset Pills */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {STARTER_VEHICLES.map((veh) => {
                  const selected =
                    nohesiDraft.starterVehicleModel.trim().toLowerCase() === veh.model;
                  return (
                    <button
                      key={veh.model}
                      type="button"
                      onClick={() =>
                        setNohesiDraft((prev) => ({
                          ...prev,
                          starterVehicleEnabled: true,
                          starterVehicleModel: veh.model,
                          starterVehicleConfig: veh.defaultConfig,
                        }))
                      }
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-[#00E5FF] bg-gradient-to-r from-[#00E5FF]/15 via-[#101521] to-[#A855F7]/10 glow-cyan'
                          : 'border-slate-400/15 bg-[#07090E]/75 hover:border-slate-300/35 hover:bg-[#171E2F]/55'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-slate-100">
                            {veh.label}
                          </span>
                          <span className="telemetry-num rounded border border-slate-400/20 bg-[#171E2F] px-1.5 py-0.5 text-[9px] font-bold text-slate-300">
                            {veh.tag}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-slate-400">
                          {veh.subtitle}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="telemetry-num text-[10px] text-slate-500">
                          {veh.model}
                        </span>
                        {selected && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#00E5FF] text-[#07090E]">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Optional Custom Mod Vehicle Inputs */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-400/15 bg-[#07090E]/75 p-3.5 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    ID do Modelo BeamNG (ou Mod Custom)
                  </label>
                  <input
                    type="text"
                    value={nohesiDraft.starterVehicleModel}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, starterVehicleModel: e.target.value }))
                    }
                    placeholder="ex: etkc, scintilla, bx, sunburst2..."
                    className="telemetry-num w-full rounded-lg border border-slate-400/20 bg-[#101521] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Configuração / Trim (.pc opcional)
                  </label>
                  <input
                    type="text"
                    value={nohesiDraft.starterVehicleConfig}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, starterVehicleConfig: e.target.value }))
                    }
                    placeholder="Deixa vazio para usar a versão padrão do carro"
                    className="telemetry-num w-full rounded-lg border border-slate-400/20 bg-[#101521] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Section 3 & 4: Trânsito AI Inteligente + Regras de Pontuação */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Trânsito AI Inteligente */}
            <section className="glass-card rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#00E5FF]" />
                <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                  Trânsito AI Inteligente
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Cada cliente gera o tráfego localmente com faixas rápidas/lentas e reciclagem
                contínua para nunca ficares numa autoestrada vazia.
              </p>

              <div className="mt-5 space-y-4">
                {/* Traffic Count */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Densidade de Tráfego</span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.trafficCount} carros
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={24}
                    step={1}
                    value={nohesiDraft.trafficCount}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, trafficCount: Number(e.target.value) }))
                    }
                    className="nohesi-slider"
                  />
                  <div className="telemetry-num mt-1 flex justify-between text-[10px] text-slate-500">
                    <span>2 (Leve)</span>
                    <span>12 (Classic)</span>
                    <span>24 (Extremo)</span>
                  </div>
                </div>

                {/* Traffic Target Speed */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Velocidade Alvo do Tráfego</span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.trafficSpeedKmh} km/h
                    </span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={180}
                    step={5}
                    value={nohesiDraft.trafficSpeedKmh}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, trafficSpeedKmh: Number(e.target.value) }))
                    }
                    className="nohesi-slider"
                  />
                  <div className="telemetry-num mt-1 flex justify-between text-[10px] text-slate-500">
                    <span>60 km/h</span>
                    <span>110 km/h</span>
                    <span>180 km/h</span>
                  </div>
                </div>

                {/* AI Risk */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Agressividade / Risco IA</span>
                    <span className="telemetry-num rounded-md border border-[#FF2E55]/40 bg-[#FF2E55]/12 px-2 py-0.5 font-bold text-[#FF5C7A]">
                      {nohesiDraft.trafficRisk.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.0}
                    step={0.05}
                    value={nohesiDraft.trafficRisk}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, trafficRisk: Number(e.target.value) }))
                    }
                    className="nohesi-slider crimson"
                  />
                  <div className="telemetry-num mt-1 flex justify-between text-[10px] text-slate-500">
                    <span>0.10 (Calmo)</span>
                    <span>0.60 (Classic)</span>
                    <span>1.00 (Caótico)</span>
                  </div>
                </div>

                {/* AI Mode */}
                <div>
                  <div className="mb-2 text-xs font-semibold text-slate-200">
                    Modo de Comportamento IA
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          value: 'traffic',
                          title: 'Traffic (Faixas)',
                          desc: 'Segue faixas e fluxo realista',
                        },
                        {
                          value: 'random',
                          title: 'Random (Chaos)',
                          desc: 'Movimento imprevisível',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = nohesiDraft.trafficAiMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setNohesiDraft((p) => ({ ...p, trafficAiMode: opt.value }))
                          }
                          className={`rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-[#00E5FF] bg-[#00E5FF]/12 text-slate-100'
                              : 'border-slate-400/15 bg-[#07090E]/75 text-slate-400 hover:border-slate-300/30'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Smart AI Toggles */}
                <div className="space-y-2 pt-1">
                  {[
                    {
                      key: 'autoSpawnTraffic' as const,
                      title: 'Gerar tráfego automaticamente ao entrar',
                      desc: 'Arranca o tráfego e o NoHesi sozinhos para ti e para os teus amigos.',
                    },
                    {
                      key: 'smartTrafficVariance' as const,
                      title: 'Velocidades variadas por faixa',
                      desc: 'Divide a IA entre carros lentos, cruzeiro e rápidos (estilo NoHesi real).',
                    },
                    {
                      key: 'smartTrafficRecycle' as const,
                      title: 'Reciclagem contínua de tráfego',
                      desc: 'Reposiciona automaticamente carros presos ou muito atrás de ti.',
                    },
                    {
                      key: 'simpleTrafficVehicles' as const,
                      title: 'Simple Traffic na Sala (Global)',
                      desc: 'Usa modelos simplificados para toda a sala (mais leve no CPU).',
                    },
                  ].map((item) => {
                    const checked = Boolean(nohesiDraft[item.key]);
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3.5 py-2.5 transition-colors hover:border-[#00E5FF]/35"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-100">{item.title}</div>
                          <div className="text-[11px] text-slate-400">{item.desc}</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={() =>
                            setNohesiDraft((p) => ({ ...p, [item.key]: !p[item.key] }))
                          }
                          className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                            checked
                              ? 'border-[#00E5FF] bg-[#00E5FF]'
                              : 'border-slate-400/25 bg-[#171E2F]'
                          }`}
                        >
                          <span
                            className={`block h-4 w-4 rounded-full bg-[#07090E] transition-transform ${
                              checked ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Regras de Pontuação NoHesi */}
            <section className="glass-card rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-[#FF2E55]" />
                <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                  Regras de Pontuação NoHesi
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Define a velocidade mínima e proximidade para Near-Miss, Close-Call, Wrong-Way,
                Thread the Needle e Speed Demon.
              </p>

              <div className="mt-5 space-y-5">
                {/* Min Score Speed */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      Velocidade Mínima para Pontuar
                    </span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.minScoreSpeedKmh} km/h
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={160}
                    step={5}
                    value={nohesiDraft.minScoreSpeedKmh}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, minScoreSpeedKmh: Number(e.target.value) }))
                    }
                    className="nohesi-slider"
                  />
                </div>

                {/* Near Miss Distance */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Distância Near-Miss</span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.nearMissDistanceM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={5.0}
                    step={0.1}
                    value={nohesiDraft.nearMissDistanceM}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setNohesiDraft((p) => ({
                        ...p,
                        nearMissDistanceM: val,
                        closeCallDistanceM: Math.min(
                          p.closeCallDistanceM,
                          Number((val - 0.3).toFixed(1))
                        ),
                      }));
                    }}
                    className="nohesi-slider"
                  />
                </div>

                {/* Close Call Distance */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      Distância Close-Call (Bónus)
                    </span>
                    <span className="telemetry-num rounded-md border border-[#FF2E55]/40 bg-[#FF2E55]/12 px-2 py-0.5 font-bold text-[#FF5C7A]">
                      {nohesiDraft.closeCallDistanceM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={3.5}
                    step={0.1}
                    value={nohesiDraft.closeCallDistanceM}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setNohesiDraft((p) => ({
                        ...p,
                        closeCallDistanceM: val,
                        nearMissDistanceM: Math.max(
                          p.nearMissDistanceM,
                          Number((val + 0.3).toFixed(1))
                        ),
                      }));
                    }}
                    className="nohesi-slider crimson"
                  />
                </div>

                {/* Combo Decay */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Tempo de Decay do Combo</span>
                    <span className="telemetry-num rounded-md border border-slate-400/20 bg-[#07090E] px-2 py-0.5 font-bold text-slate-200">
                      {nohesiDraft.multiplierDecaySec.toFixed(1)} seg
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={15}
                    step={0.5}
                    value={nohesiDraft.multiplierDecaySec}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({
                        ...p,
                        multiplierDecaySec: Number(e.target.value),
                      }))
                    }
                    className="nohesi-slider"
                  />
                </div>

                {/* Crash Resets Combo Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-400/15 bg-[#07090E]/75 px-3.5 py-3 transition-colors hover:border-[#FF2E55]/35">
                  <div>
                    <div className="text-xs font-bold text-slate-100">Colisão reseta combo</div>
                    <div className="text-[11px] text-slate-400">
                      Se bateres num carro ou rail, o multiplicador volta a x1.0.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={nohesiDraft.crashResetsCombo}
                    onClick={() =>
                      setNohesiDraft((p) => ({ ...p, crashResetsCombo: !p.crashResetsCombo }))
                    }
                    className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                      nohesiDraft.crashResetsCombo
                        ? 'border-[#FF2E55] bg-[#FF2E55]'
                        : 'border-slate-400/25 bg-[#171E2F]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                        nohesiDraft.crashResetsCombo ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Bonus Info Card */}
                <div className="rounded-xl border border-[#A855F7]/25 bg-[#A855F7]/[0.06] p-3 text-[11px] text-slate-300">
                  <div className="flex items-center gap-1.5 font-bold text-[#C084FC]">
                    <Gauge className="h-3.5 w-3.5" />
                    <span>Bónus v2.0 ativos automaticamente na pista:</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                    <span className="rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-2 py-0.5 font-semibold text-[#00E5FF]">
                      Near Miss
                    </span>
                    <span className="rounded-full border border-[#FF2E55]/40 bg-[#FF2E55]/14 px-2 py-0.5 font-semibold text-[#FF5C7A]">
                      Close Call
                    </span>
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/14 px-2 py-0.5 font-semibold text-amber-300">
                      Wrong-Way
                    </span>
                    <span className="rounded-full border border-[#A855F7]/40 bg-[#A855F7]/18 px-2 py-0.5 font-semibold text-[#C084FC]">
                      Thread the Needle
                    </span>
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/14 px-2 py-0.5 font-semibold text-emerald-300">
                      Speed Demon (+200 km/h)
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Section 5: Performance & Hardware Auto-Optimization (Local — Só no Teu PC) */}
          <section className="glass-card relative overflow-hidden rounded-2xl border-[#A855F7]/35 p-5">
            <div className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-gradient-to-r from-[#00E5FF] via-[#A855F7] to-emerald-400" />

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Cpu className="h-4 w-4 text-[#C084FC]" />
                  <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                    Performance &amp; Otimização Automática de Hardware
                  </h2>
                  <StatusBadge label="Local · Só no Teu PC" tone="violet" size="xs" />
                  {savingPerf && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00E5FF]">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>A guardar...</span>
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Deteta a tua GPU/VRAM, CPU e RAM para manter 70+ FPS estáveis na Shutoko C1 e
                  autoestradas — aplicado <strong>apenas no teu computador</strong>, com backup
                  automático dos teus gráficos originais.
                </p>
              </div>

              <button
                type="button"
                disabled={loadingHardware}
                onClick={() => void loadPerfDiagnostics()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/20 bg-[#101521] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF] disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${loadingHardware ? 'animate-spin' : ''}`} />
                <span>Re-detetar PC</span>
              </button>
            </div>

            {/* Detected Hardware Banner */}
            <div className="mt-4 rounded-xl border border-[#00E5FF]/30 bg-gradient-to-r from-[#0B111E] via-[#101728] to-[#16122A] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]">
                    <Monitor className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Hardware Detetado
                      </span>
                      {hardwareInfo && (
                        <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          Recomendado: {getPerfProfileLabel(hardwareInfo.recommendedProfile)} ·{' '}
                          {getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}
                        </span>
                      )}
                    </div>

                    {hardwareInfo ? (
                      <div className="telemetry-num mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-slate-100">
                        <span className="truncate">
                          {hardwareInfo.gpuName}
                          {hardwareInfo.gpuVramMB > 0
                            ? ` (${
                                hardwareInfo.gpuVramMB >= 1024
                                  ? `${Math.round(hardwareInfo.gpuVramMB / 1024)} GB VRAM`
                                  : `${hardwareInfo.gpuVramMB} MB VRAM`
                              })`
                            : ''}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-300">
                          {hardwareInfo.cpuCores}C/{hardwareInfo.cpuThreads}T
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-300">{hardwareInfo.ramGB} GB RAM</span>
                      </div>
                    ) : (
                      <div className="mt-1 text-xs text-slate-400">
                        {loadingHardware
                          ? 'A ler GPU, VRAM, CPU e RAM do sistema...'
                          : 'Deteção automática ativa ao abrir no Launcher Electron.'}
                      </div>
                    )}
                  </div>
                </div>

                {backupStatus?.hasBackup && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                    <HardDrive className="h-3.5 w-3.5 text-amber-300" />
                    <span>
                      Backup original guardado
                      {backupStatus.activeProfile
                        ? ` (${getPerfProfileLabel(backupStatus.activeProfile)})`
                        : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 4 Crisp Performance Profile Cards */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-slate-200 uppercase">
                  Perfil de Performance
                </span>
                {perfDraft.perfProfile === 'auto' && hardwareInfo && (
                  <span className="telemetry-num text-[11px] font-semibold text-[#00E5FF]">
                    Auto ativo → {getPerfProfileLabel(hardwareInfo.recommendedProfile)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                {PERF_PROFILES.map((prof) => {
                  const selected = (perfDraft.perfProfile || 'auto') === prof.id;
                  const isHwRecommended =
                    prof.id !== 'auto' && hardwareInfo?.recommendedProfile === prof.id;
                  const activeRing =
                    prof.accent === 'cyan'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/12 glow-cyan'
                      : prof.accent === 'emerald'
                        ? 'border-emerald-400 bg-emerald-500/12 shadow-[0_0_20px_-6px_rgba(16,185,129,0.45)]'
                        : prof.accent === 'violet'
                          ? 'border-[#A855F7] bg-[#A855F7]/14 glow-violet'
                          : 'border-amber-400 bg-amber-500/12 shadow-[0_0_20px_-6px_rgba(245,158,11,0.4)]';
                  const badgeStyle =
                    prof.accent === 'cyan'
                      ? 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : prof.accent === 'emerald'
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : prof.accent === 'violet'
                          ? 'border-[#A855F7]/45 bg-[#A855F7]/20 text-[#E9D5FF]'
                          : 'border-amber-400/45 bg-amber-500/15 text-amber-200';

                  return (
                    <button
                      key={prof.id}
                      type="button"
                      disabled={savingPerf}
                      onClick={() =>
                        void handleUpdatePerfImmediate({ perfProfile: prof.id as PerfProfileId })
                      }
                      className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all disabled:opacity-55 ${
                        selected
                          ? activeRing
                          : 'border-slate-400/15 bg-[#07090E]/80 hover:border-slate-300/35 hover:bg-[#101521]/90'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${badgeStyle}`}
                          >
                            {isHwRecommended ? 'Ideal p/ teu PC' : prof.badge}
                          </span>
                          {selected && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#00E5FF] text-[#07090E]">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="mt-2.5 text-xs font-extrabold text-white">
                          {prof.title}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                          {prof.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Middle Grid: Target FPS + Renderer | Pre-Optimize + Backup Actions */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Left Column: Alvo de FPS + Motor Gráfico + Auto-FPS */}
              <div className="space-y-3">
                {/* Alvo de FPS Pills (60 / 70 / 90 / 120) */}
                <div className="rounded-xl border border-slate-400/15 bg-[#07090E]/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">Alvo de FPS</span>
                    <span className="telemetry-num rounded-md border border-emerald-400/40 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                      {perfDraft.targetFps} FPS
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Define o patamar de fluidez que o otimizador adaptativo mantém em tempo real.
                  </p>
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {TARGET_FPS_OPTIONS.map((fpsVal) => {
                      const active = perfDraft.targetFps === fpsVal;
                      return (
                        <button
                          key={fpsVal}
                          type="button"
                          disabled={savingPerf}
                          onClick={() => void handleUpdatePerfImmediate({ targetFps: fpsVal })}
                          className={`telemetry-num rounded-lg border px-2 py-2 text-xs font-extrabold transition-all ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/18 text-emerald-200 shadow-sm shadow-emerald-500/20'
                              : 'border-slate-400/15 bg-[#101521] text-slate-300 hover:border-slate-300/35 hover:text-white'
                          }`}
                        >
                          {fpsVal} FPS
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Motor Gráfico (Renderer) Selector */}
                <div className="rounded-xl border border-[#A855F7]/30 bg-[#07090E]/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                      <Zap className="h-3.5 w-3.5 text-[#C084FC]" />
                      <span>Motor Gráfico (Renderer)</span>
                    </div>
                    <span className="telemetry-num text-[10px] font-semibold text-[#C084FC]">
                      {perfDraft.gfxBackend === 'auto' && hardwareInfo
                        ? `Auto → ${getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}`
                        : getGfxBackendShortLabel(perfDraft.gfxBackend, perfDraft.useVulkan)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    DirectX 12 e Vulkan ativam Texture Streaming + FSR 3 no BeamNG v0.41 (DX12 é o
                    mais seguro em GPUs de 4 GB VRAM).
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {GFX_BACKENDS.map((bk) => {
                      const currentBackend =
                        perfDraft.gfxBackend || (perfDraft.useVulkan ? 'vulkan' : 'auto');
                      const active = currentBackend === bk.id;
                      return (
                        <button
                          key={bk.id}
                          type="button"
                          disabled={savingPerf}
                          onClick={() =>
                            void handleUpdatePerfImmediate({
                              gfxBackend: bk.id,
                              useVulkan: bk.id === 'vulkan',
                            })
                          }
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-all ${
                            active
                              ? 'border-[#A855F7] bg-[#A855F7]/18 text-white shadow-sm shadow-[#A855F7]/20'
                              : 'border-slate-400/15 bg-[#101521] text-slate-300 hover:border-slate-300/35'
                          }`}
                        >
                          <span className="text-[11px] font-bold">{bk.label}</span>
                          <span className="telemetry-num shrink-0 text-[10px] text-slate-400">
                            {bk.id === 'auto' ? 'Auto' : bk.flagHint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Adaptive FPS Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-400/15 bg-[#07090E]/80 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      Modo Adaptativo Automático de FPS
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Ajusta alcance de visão, sombras e FSR 3 em tempo real se o FPS ou VRAM
                      caírem.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={perfDraft.adaptiveFpsEnabled}
                    disabled={savingPerf}
                    onClick={() =>
                      void handleUpdatePerfImmediate({
                        adaptiveFpsEnabled: !perfDraft.adaptiveFpsEnabled,
                      })
                    }
                    className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                      perfDraft.adaptiveFpsEnabled
                        ? 'border-emerald-400 bg-emerald-500'
                        : 'border-slate-400/25 bg-[#171E2F]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-[#07090E] transition-transform ${
                        perfDraft.adaptiveFpsEnabled ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Right Column: Pre-Optimize + Backup/Restore + Local Traffic Cap + Toggles */}
              <div className="space-y-3">
                {/* Pre-Optimize Before Launch + Action Buttons */}
                <div className="rounded-xl border border-[#00E5FF]/25 bg-[#07090E]/80 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                        <Sliders className="h-3.5 w-3.5 text-[#00E5FF]" />
                        <span>Pré-otimizar gráficos do BeamNG antes de abrir</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Aplica texturas, iluminação Low + FSR 3 e cache sem freeze ao iniciar o jogo
                        (com backup 100% reversível).
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={perfDraft.preOptimizeBeforeLaunch !== false}
                      disabled={savingPerf}
                      onClick={() =>
                        void handleUpdatePerfImmediate({
                          preOptimizeBeforeLaunch: !(perfDraft.preOptimizeBeforeLaunch !== false),
                        })
                      }
                      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                        perfDraft.preOptimizeBeforeLaunch !== false
                          ? 'border-[#00E5FF] bg-[#00E5FF]'
                          : 'border-slate-400/25 bg-[#171E2F]'
                      }`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-[#07090E] transition-transform ${
                          perfDraft.preOptimizeBeforeLaunch !== false
                            ? 'translate-x-5'
                            : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-400/10 pt-3">
                    <button
                      type="button"
                      disabled={applyingPreLaunch || restoringGraphics}
                      onClick={() => void handleApplyPreLaunchNow()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-3 py-2 text-xs font-bold text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/25 disabled:opacity-50"
                    >
                      {applyingPreLaunch ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>{applyingPreLaunch ? 'A aplicar...' : 'Aplicar Perfil Agora'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={restoringGraphics || applyingPreLaunch || !backupStatus?.hasBackup}
                      onClick={() => void handleRestoreGraphicsBackup()}
                      title={
                        backupStatus?.hasBackup
                          ? 'Repor settings.json e cloud/settings.json originais do BeamNG'
                          : 'Nenhum backup gráfico ativo — os teus gráficos estão originais'
                      }
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        backupStatus?.hasBackup
                          ? 'border-[#FF2E55]/55 bg-[#FF2E55]/18 text-[#FF8CA0] hover:bg-[#FF2E55]/28'
                          : 'border-slate-400/20 bg-[#101521] text-slate-400'
                      }`}
                    >
                      {restoringGraphics ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {restoringGraphics ? 'A restaurar...' : 'Restaurar Gráficos Originais'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Local Traffic Cap Selector (Auto / 6 / 8 / 12) */}
                <div className="rounded-xl border border-slate-400/15 bg-[#07090E]/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      Limite Local de Tráfego (Teu PC)
                    </span>
                    <span className="telemetry-num text-[11px] font-semibold text-[#00E5FF]">
                      {perfDraft.localMaxTraffic === 0
                        ? hardwareInfo && hardwareInfo.recommendedTrafficCap > 0
                          ? `Auto (${hardwareInfo.recommendedTrafficCap} recomendado)`
                          : `Auto (Sala: ${nohesiDraft.trafficCount})`
                        : `Máx ${perfDraft.localMaxTraffic} carros`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Limita quantos carros IA o teu CPU gera sem baixar o tráfego na sala dos teus
                    amigos.
                  </p>

                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {LOCAL_TRAFFIC_CAP_OPTIONS.map((opt) => {
                      const active = perfDraft.localMaxTraffic === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={savingPerf}
                          onClick={() =>
                            void handleUpdatePerfImmediate({ localMaxTraffic: opt.value })
                          }
                          className={`telemetry-num rounded-lg border px-2 py-1.5 text-xs font-bold transition-all ${
                            active
                              ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                              : 'border-slate-400/15 bg-[#101521] text-slate-300 hover:border-slate-300/35'
                          }`}
                        >
                          {opt.value === 0 ? 'Auto' : opt.value}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Force Simple Traffic Local + Light HUD Mode */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-400/15 bg-[#07090E]/80 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      Forçar Simple Traffic (Local)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Usa carros de tráfego simplificados apenas no teu PC para ganhar +15–30% FPS.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={perfDraft.forceSimpleTraffic}
                    disabled={savingPerf}
                    onClick={() =>
                      void handleUpdatePerfImmediate({
                        forceSimpleTraffic: !perfDraft.forceSimpleTraffic,
                      })
                    }
                    className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                      perfDraft.forceSimpleTraffic
                        ? 'border-[#00E5FF] bg-[#00E5FF]'
                        : 'border-slate-400/25 bg-[#171E2F]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-[#07090E] transition-transform ${
                        perfDraft.forceSimpleTraffic ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-400/15 bg-[#07090E]/80 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-slate-100">HUD Leve (10 Hz)</div>
                    <div className="text-[11px] text-slate-400">
                      Atualiza o HUD a 10 Hz em vez de 15 Hz para reduzir overhead da UI CEF.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={perfDraft.lightHudMode}
                    disabled={savingPerf}
                    onClick={() =>
                      void handleUpdatePerfImmediate({ lightHudMode: !perfDraft.lightHudMode })
                    }
                    className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                      perfDraft.lightHudMode
                        ? 'border-[#00E5FF] bg-[#00E5FF]'
                        : 'border-slate-400/25 bg-[#171E2F]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-[#07090E] transition-transform ${
                        perfDraft.lightHudMode ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Section 6: Identidade do Servidor BeamMP */}
          <section className="glass-card rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#00E5FF]" />
              <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                Identidade do Servidor BeamMP
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Estes dados são escritos automaticamente em{' '}
              <code className="text-slate-300">ServerConfig.toml</code> quando inicias o servidor.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Nome do Servidor
                </label>
                <input
                  type="text"
                  value={serverDraft.name}
                  onChange={(e) => setServerDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="NoHesi PT · Autoestrada"
                  className="w-full rounded-lg border border-slate-400/20 bg-[#07090E]/90 px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Descrição
                </label>
                <input
                  type="text"
                  value={serverDraft.description}
                  onChange={(e) => setServerDraft((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Tráfego denso & Leaderboard NoHesi"
                  className="w-full rounded-lg border border-slate-400/20 bg-[#07090E]/90 px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                />
              </div>

              {/* Port / MaxPlayers / MaxCars */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">Porta</label>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={serverDraft.port}
                    onChange={(e) =>
                      setServerDraft((p) => ({ ...p, port: Number(e.target.value) }))
                    }
                    className="telemetry-num w-full rounded-lg border border-slate-400/20 bg-[#07090E]/90 px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Max Jogadores
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={serverDraft.maxPlayers}
                    onChange={(e) =>
                      setServerDraft((p) => ({ ...p, maxPlayers: Number(e.target.value) }))
                    }
                    className="telemetry-num w-full rounded-lg border border-slate-400/20 bg-[#07090E]/90 px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Max Carros
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={serverDraft.maxCars}
                    onChange={(e) =>
                      setServerDraft((p) => ({ ...p, maxCars: Number(e.target.value) }))
                    }
                    className="telemetry-num w-full rounded-lg border border-slate-400/20 bg-[#07090E]/90 px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>

              {/* Private / Public + Debug */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setServerDraft((p) => ({ ...p, isPrivate: !p.isPrivate }))}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    serverDraft.isPrivate
                      ? 'border-[#00E5FF]/45 bg-[#00E5FF]/10'
                      : 'border-slate-400/15 bg-[#07090E]/80'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                      <Shield className="h-3.5 w-3.5 text-[#00E5FF]" />
                      <span>{serverDraft.isPrivate ? 'Privado' : 'Público'}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {serverDraft.isPrivate ? 'Só Direct Connect' : 'Listado no BeamMP'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setServerDraft((p) => ({ ...p, debug: !p.debug }))}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    serverDraft.debug
                      ? 'border-amber-500/45 bg-amber-500/10'
                      : 'border-slate-400/15 bg-[#07090E]/80'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      Logs Debug: {serverDraft.debug ? 'ON' : 'OFF'}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      Diagnóstico detalhado
                    </div>
                  </div>
                </button>
              </div>

              {/* AuthKey */}
              <div className="md:col-span-2">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <KeyRound className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>BeamMP AuthKey (Keymaster)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => openExternalUrl('https://keymaster.beammp.com/')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00E5FF] hover:underline"
                  >
                    <span>Obter chave grátis no Keymaster</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                <div className="relative flex items-center">
                  <input
                    type={showAuthKey ? 'text' : 'password'}
                    value={serverDraft.authKey}
                    onChange={(e) => setServerDraft((p) => ({ ...p, authKey: e.target.value }))}
                    placeholder="Cola aqui a tua AuthKey gerada em keymaster.beammp.com"
                    className="telemetry-num w-full rounded-lg border border-slate-400/20 bg-[#07090E]/90 py-2 pr-10 pl-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthKey((v) => !v)}
                    aria-label={showAuthKey ? 'Ocultar AuthKey' : 'Mostrar AuthKey'}
                    className="absolute right-2 rounded p-1 text-slate-400 transition-colors hover:bg-[#171E2F] hover:text-slate-100"
                  >
                    {showAuthKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Sticky Footer Action Bar */}
      <footer className="glass-chrome flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-400/15 px-6 py-3">
        <div className="text-xs text-slate-400">
          {isDirty ? (
            <span className="text-amber-300">
              Tens alterações não guardadas. Guarda e sincroniza para aplicar no jogo e servidor.
            </span>
          ) : (
            <span>Todas as definições da sala estão guardadas.</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {(isDirty || isPerfDirty) && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#171E2F] px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:text-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Repor</span>
            </button>
          )}

          <button
            type="button"
            disabled={isBusy.saving || isBusy.syncing}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#171E2F] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF] disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Guardar</span>
          </button>

          <button
            type="button"
            disabled={isBusy.saving || isBusy.syncing}
            onClick={() => handleSave(true)}
            className="cta-shimmer inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#38BDF8] px-4 py-2 text-xs font-bold text-[#07090E] shadow-lg shadow-[#00E5FF]/25 transition-all hover:brightness-110 disabled:opacity-45"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isBusy.syncing ? 'animate-spin' : ''}`} />
            <span>
              {isBusy.syncing ? 'A sincronizar...' : 'Guardar & Sincronizar Mod'}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
};
