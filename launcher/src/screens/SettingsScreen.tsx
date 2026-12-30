import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  Check,
  CheckCircle2,
  Cpu,
  Download,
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
  Package,
  RefreshCw,
  RotateCcw,
  Router,
  Save,
  Server,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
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
  GAMEPLAY_PRESETS,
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

type SettingsTabId = 'performance' | 'traffic' | 'maps' | 'server';

interface SettingsTabDef {
  id: SettingsTabId;
  label: string;
  Icon: React.FC<{ className?: string }>;
}

const SETTINGS_TABS: SettingsTabDef[] = [
  { id: 'performance', label: 'Performance & PC', Icon: Cpu },
  { id: 'traffic', label: 'Tráfego & Regras', Icon: Gauge },
  { id: 'maps', label: 'Mapas & Carro', Icon: Map },
  { id: 'server', label: 'Servidor BeamMP', Icon: Server },
];

function parseAdminPlayersInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[,;\n]+/)) {
    const cleaned = part.trim().slice(0, 48);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 16) break;
  }
  return result;
}

function formatAdminPlayersInput(list?: string[]): string {
  return Array.isArray(list) ? list.join(', ') : '';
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

function formatSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
}

function formatVehicleDisplayName(brand: string, name: string, fallbackKey = ''): string {
  const cleanBrand = (brand || '').trim();
  const cleanName = (name || '').trim() || fallbackKey;
  if (cleanBrand && !cleanName.toLowerCase().startsWith(cleanBrand.toLowerCase())) {
    return `${cleanBrand} ${cleanName}`;
  }
  return cleanName;
}

function renderPresetIcon(id: GameplayPresetId, className: string) {
  switch (id) {
    case 'chill_cruise':
      return <Shield className={className} />;
    case 'nohesi_classic':
      return <Gauge className={className} />;
    case 'insane_traffic':
      return <Zap className={className} />;
    case 'wrong_way_chaos':
      return <Flame className={className} />;
  }
}

interface ToggleSwitchProps {
  checked: boolean;
  disabled?: boolean;
  danger?: boolean;
  onChange: () => void;
  ariaLabel?: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  disabled = false,
  danger = false,
  onChange,
  ariaLabel,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={onChange}
    className={`relative h-5 w-10 shrink-0 cursor-pointer rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
      checked
        ? danger
          ? 'border-[#E11D48] bg-[#E11D48]'
          : 'border-white bg-white'
        : 'border-white/[0.14] bg-[#141821]'
    }`}
  >
    <span
      className={`block h-3.5 w-3.5 rounded-full transition-transform ${
        checked
          ? danger
            ? 'translate-x-5 bg-white'
            : 'translate-x-5 bg-[#090B0E]'
          : 'translate-x-0.5 bg-[#94A3B8]'
      }`}
    />
  </button>
);

export const SettingsScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const installedCarPacks = useAppStore((s) => s.installedCarPacks);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const networkStatus = useAppStore((s) => s.networkStatus);
  const upnpBusy = useAppStore((s) => s.upnpBusy);
  const firewallBusy = useAppStore((s) => s.firewallBusy);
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
  const refreshInstalledCarPacks = useAppStore((s) => s.refreshInstalledCarPacks);
  const openCarPackHub = useAppStore((s) => s.openCarPackHub);
  const browseAndImportCarPack = useAppStore((s) => s.browseAndImportCarPack);
  const removeCarPack = useAppStore((s) => s.removeCarPack);
  const cancelCarPackInstall = useAppStore((s) => s.cancelCarPackInstall);
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const addToast = useAppStore((s) => s.addToast);

  const [activeTab, setActiveTab] = useState<SettingsTabId>('performance');
  const [nohesiDraft, setNohesiDraft] = useState<NoHesiSettings>(config.nohesiSettings);
  const [serverDraft, setServerDraft] = useState<ServerConfig>(config.serverConfig);
  const [perfDraft, setPerfDraft] = useState<LocalPerformanceSettings>(config.localPerformance);
  const [shutokoUrlDraft, setShutokoUrlDraft] = useState<string>(config.shutokoDownloadUrl || '');
  const [adminPlayersText, setAdminPlayersText] = useState<string>(() =>
    formatAdminPlayersInput(config.nohesiSettings.adminPlayers)
  );
  const [showAuthKey, setShowAuthKey] = useState(false);

  const lastSyncedNohesiRef = useRef<string>(JSON.stringify(config.nohesiSettings));
  const lastSyncedServerRef = useRef<string>(JSON.stringify(config.serverConfig));
  const lastSyncedPerfRef = useRef<string>(JSON.stringify(config.localPerformance));
  const lastSyncedShutokoUrlRef = useRef<string>(config.shutokoDownloadUrl || '');

  const nohesiDraftRef = useRef(nohesiDraft);
  nohesiDraftRef.current = nohesiDraft;
  const serverDraftRef = useRef(serverDraft);
  serverDraftRef.current = serverDraft;
  const perfDraftRef = useRef(perfDraft);
  perfDraftRef.current = perfDraft;
  const shutokoUrlDraftRef = useRef(shutokoUrlDraft);
  shutokoUrlDraftRef.current = shutokoUrlDraft;

  const [hardwareInfo, setHardwareInfo] = useState<HardwareInfo | null>(null);
  const [loadingHardware, setLoadingHardware] = useState(false);
  const [backupStatus, setBackupStatus] = useState<PerfBackupStatus | null>(null);
  const [applyingPreLaunch, setApplyingPreLaunch] = useState(false);
  const [restoringGraphics, setRestoringGraphics] = useState(false);
  const [importingCarPack, setImportingCarPack] = useState(false);
  const [refreshingCarPacks, setRefreshingCarPacks] = useState(false);
  const [removingCarPackZip, setRemovingCarPackZip] = useState<string | null>(null);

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

  useEffect(() => {
    const serialized = JSON.stringify(config.nohesiSettings);
    if (serialized === lastSyncedNohesiRef.current) return;
    const isDraftDirty = JSON.stringify(nohesiDraftRef.current) !== lastSyncedNohesiRef.current;
    lastSyncedNohesiRef.current = serialized;
    if (!isDraftDirty) {
      setNohesiDraft(config.nohesiSettings);
      setAdminPlayersText(formatAdminPlayersInput(config.nohesiSettings.adminPlayers));
    }
  }, [config.nohesiSettings]);

  useEffect(() => {
    const serialized = JSON.stringify(config.serverConfig);
    if (serialized === lastSyncedServerRef.current) return;
    const isDraftDirty = JSON.stringify(serverDraftRef.current) !== lastSyncedServerRef.current;
    lastSyncedServerRef.current = serialized;
    if (!isDraftDirty) {
      setServerDraft(config.serverConfig);
    }
  }, [config.serverConfig]);

  useEffect(() => {
    const serialized = JSON.stringify(config.localPerformance);
    if (serialized === lastSyncedPerfRef.current) return;
    const isDraftDirty = JSON.stringify(perfDraftRef.current) !== lastSyncedPerfRef.current;
    lastSyncedPerfRef.current = serialized;
    if (!isDraftDirty) {
      setPerfDraft(config.localPerformance);
    }
  }, [config.localPerformance]);

  useEffect(() => {
    const nextUrl = config.shutokoDownloadUrl || '';
    if (nextUrl === lastSyncedShutokoUrlRef.current) return;
    const isDraftDirty = shutokoUrlDraftRef.current !== lastSyncedShutokoUrlRef.current;
    lastSyncedShutokoUrlRef.current = nextUrl;
    if (!isDraftDirty) {
      setShutokoUrlDraft(nextUrl);
    }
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

  const isCarPackBusy =
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing';
  const isCarPackBrowsingHub = carPackInstallState.status === 'browsing-hub';
  const showCarPackProgress =
    isCarPackBrowsingHub ||
    isCarPackBusy ||
    carPackInstallState.status === 'error';
  const carPackMbProgress = formatDownloadedMb(
    carPackInstallState.downloadedBytes,
    carPackInstallState.totalBytes
  );

  const carPackSummary = useMemo(() => {
    const japanPacks = installedCarPacks.filter((p) => p.isJapanCarPack);
    const hasJapan = japanPacks.length > 0;
    const hasAny = installedCarPacks.length > 0;
    const targetPacks = hasJapan ? japanPacks : installedCarPacks;
    const vehicleCount = targetPacks.reduce(
      (acc, pack) => acc + Math.max(pack.vehicleCount || 0, pack.vehicles?.length || 0),
      0
    );
    return { hasJapan, hasAny, vehicleCount };
  }, [installedCarPacks]);

  const carPackStarterVehicles = useMemo(() => {
    const seen = new Set<string>();
    const result: Array<{ key: string; label: string }> = [];
    for (const pack of installedCarPacks) {
      for (const veh of pack.vehicles || []) {
        const key = (veh.key || '').trim();
        if (!key) continue;
        const normKey = key.toLowerCase();
        if (seen.has(normKey)) continue;
        seen.add(normKey);
        result.push({
          key,
          label: formatVehicleDisplayName(veh.brand, veh.name, key),
        });
      }
    }
    return result;
  }, [installedCarPacks]);

  const handleRefreshCarPacks = async () => {
    setRefreshingCarPacks(true);
    try {
      await refreshInstalledCarPacks();
    } finally {
      setRefreshingCarPacks(false);
    }
  };

  const handleBrowseImportCarPack = async () => {
    setImportingCarPack(true);
    try {
      await browseAndImportCarPack();
    } finally {
      setImportingCarPack(false);
    }
  };

  const handleRemoveCarPack = async (zipName: string) => {
    setRemovingCarPackZip(zipName);
    try {
      await removeCarPack(zipName);
    } finally {
      setRemovingCarPackZip(null);
    }
  };

  const handleSaveShutokoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveShutokoDownloadUrl(shutokoUrlDraft);
    if (res.ok) {
      const latestUrl = useAppStore.getState().config.shutokoDownloadUrl || '';
      lastSyncedShutokoUrlRef.current = latestUrl;
      setShutokoUrlDraft(latestUrl);
    }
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
    const ok = await saveLocalPerformance(next);
    if (ok) {
      const latestPerf = useAppStore.getState().config.localPerformance;
      lastSyncedPerfRef.current = JSON.stringify(latestPerf);
      setPerfDraft(latestPerf);
    }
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
            message:
              'Nenhuma redução gráfica necessária — o BeamNG mantém as definições originais.',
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
    lastSyncedNohesiRef.current = JSON.stringify(config.nohesiSettings);
    lastSyncedServerRef.current = JSON.stringify(config.serverConfig);
    lastSyncedPerfRef.current = JSON.stringify(config.localPerformance);
    setNohesiDraft(config.nohesiSettings);
    setServerDraft(config.serverConfig);
    setPerfDraft(config.localPerformance);
    setAdminPlayersText(formatAdminPlayersInput(config.nohesiSettings.adminPlayers));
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
      adminPlayers: parseAdminPlayersInput(adminPlayersText),
    };
    const cleanedServer: ServerConfig = {
      ...serverDraft,
      port: Math.min(65535, Math.max(1024, Number(serverDraft.port) || 30814)),
      maxPlayers: Math.min(64, Math.max(1, Number(serverDraft.maxPlayers) || 10)),
      maxCars: Math.min(100, Math.max(1, Number(serverDraft.maxCars) || 20)),
    };
    if (isPerfDirty) {
      const perfOk = await saveLocalPerformance(perfDraft);
      if (perfOk) {
        const latestPerf = useAppStore.getState().config.localPerformance;
        lastSyncedPerfRef.current = JSON.stringify(latestPerf);
        setPerfDraft(latestPerf);
      }
    }
    const ok = await saveAllSettings(cleanedServer, cleanedNoHesi, syncAfter);
    if (ok) {
      const latestConfig = useAppStore.getState().config;
      lastSyncedNohesiRef.current = JSON.stringify(latestConfig.nohesiSettings);
      lastSyncedServerRef.current = JSON.stringify(latestConfig.serverConfig);
      setNohesiDraft(latestConfig.nohesiSettings);
      setServerDraft(latestConfig.serverConfig);
      setAdminPlayersText(formatAdminPlayersInput(latestConfig.nohesiSettings.adminPlayers));
    }
  };

  return (
    <div className="screen-enter flex flex-1 flex-col gap-5">
      {/* Header + 4-Tab Bar + Persistent Save CTA */}
      <header className="sticky -top-5 z-10 -mx-1 border-b border-white/[0.08] bg-[#090B0E] px-1 pt-1 pb-4">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-[#F4F6F8]">
                  Definições
                </h1>
                {(isDirty || isPerfDirty) && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#F59E0B]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                    <span>Alterações por guardar</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Otimização de hardware, regras de tráfego NoHesi, mapas Shutoko e identidade do
                servidor BeamMP.
              </p>
            </div>

            {/* Persistent Top-Right Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {(isDirty || isPerfDirty) && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3 py-2 text-xs font-medium text-[#94A3B8] transition-colors hover:border-white/[0.16] hover:text-[#F4F6F8]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Repor</span>
                </button>
              )}

              <button
                type="button"
                disabled={isBusy.saving || isBusy.syncing}
                onClick={() => handleSave(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3.5 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] hover:bg-[#191E2A] disabled:opacity-45"
              >
                <Save className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Guardar</span>
              </button>

              <button
                type="button"
                disabled={isBusy.saving || isBusy.syncing}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0] disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy.syncing ? 'animate-spin' : ''}`} />
                <span>{isBusy.syncing ? 'A sincronizar...' : 'Guardar & Sincronizar'}</span>
              </button>
            </div>
          </div>

          {/* 4-Tab Horizontal Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav
              aria-label="Secções de Definições"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0F1218] p-1"
            >
              {SETTINGS_TABS.map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#141821] text-[#F4F6F8] ring-1 ring-white/[0.14]'
                        : 'text-[#94A3B8] hover:text-[#F4F6F8]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${isActive ? 'text-[#E11D48]' : 'text-[#64748B]'}`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            {savingPerf && activeTab === 'performance' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8]">
                <Loader2 className="h-3 w-3 animate-spin text-[#F4F6F8]" />
                <span>A guardar otimização local...</span>
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Active Tab Body */}
      <div className="space-y-5 pb-4">
          {/* ================================================================= */}
          {/* TAB 1: PERFORMANCE & PC (DEFAULT)                                 */}
          {/* ================================================================= */}
          {activeTab === 'performance' && (
            <>
              {/* Hardware Auto-Detect Card */}
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#141821] text-[#F4F6F8]">
                      <Monitor className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
                          Hardware Detetado · Local (Só no Teu PC)
                        </span>
                        {hardwareInfo && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                            <span>
                              Recomendado: {getPerfProfileLabel(hardwareInfo.recommendedProfile)} ·{' '}
                              {getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}
                            </span>
                          </span>
                        )}
                      </div>

                      {hardwareInfo ? (
                        <div className="telemetry-num mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-[#F4F6F8]">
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
                          <span className="text-[#64748B]">/</span>
                          <span className="text-[#94A3B8]">
                            {hardwareInfo.cpuCores}C · {hardwareInfo.cpuThreads}T
                          </span>
                          <span className="text-[#64748B]">/</span>
                          <span className="text-[#94A3B8]">{hardwareInfo.ramGB} GB RAM</span>
                        </div>
                      ) : (
                        <p className="mt-1.5 text-xs text-[#94A3B8]">
                          {loadingHardware
                            ? 'A ler GPU, VRAM, CPU e RAM do sistema...'
                            : 'Deteção automática ativa ao executar no Launcher Electron.'}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {backupStatus?.hasBackup && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#F59E0B]">
                        <HardDrive className="h-3.5 w-3.5" />
                        <span>
                          Backup ativo
                          {backupStatus.activeProfile
                            ? ` (${getPerfProfileLabel(backupStatus.activeProfile)})`
                            : ''}
                        </span>
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={loadingHardware}
                      onClick={() => void loadPerfDiagnostics()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3 py-1.5 text-xs font-medium text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 text-[#94A3B8] ${loadingHardware ? 'animate-spin' : ''}`}
                      />
                      <span>Re-detetar PC</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* 4 Performance Profile Cards */}
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                      Perfil de Performance
                    </h2>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      Ajusta os gráficos do BeamNG localmente para manter fluidez na Shutoko C1 e
                      autoestradas sem afetar outros jogadores.
                    </p>
                  </div>

                  {perfDraft.perfProfile === 'auto' && hardwareInfo && (
                    <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#090B0E] px-2.5 py-1 text-[11px] font-medium text-[#F4F6F8]">
                      Auto → {getPerfProfileLabel(hardwareInfo.recommendedProfile)}
                    </span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {PERF_PROFILES.map((prof) => {
                    const selected = (perfDraft.perfProfile || 'auto') === prof.id;
                    const isHwRecommended =
                      prof.id !== 'auto' && hardwareInfo?.recommendedProfile === prof.id;

                    return (
                      <button
                        key={prof.id}
                        type="button"
                        disabled={savingPerf}
                        onClick={() =>
                          void handleUpdatePerfImmediate({ perfProfile: prof.id as PerfProfileId })
                        }
                        className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors disabled:opacity-55 ${
                          selected
                            ? 'border-white/40 bg-[#141821]'
                            : 'border-white/[0.08] bg-[#090B0E] hover:border-white/[0.16] hover:bg-[#141821]/60'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${
                                isHwRecommended
                                  ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                                  : selected
                                    ? 'border-[#E11D48]/40 bg-[#E11D48]/10 text-[#FB7185]'
                                    : 'border-white/[0.08] bg-[#141821] text-[#94A3B8]'
                              }`}
                            >
                              {isHwRecommended ? 'Ideal p/ teu PC' : prof.badge}
                            </span>

                            {selected && (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#090B0E]">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </div>

                          <div className="mt-3 text-sm font-bold text-[#F4F6F8]">{prof.title}</div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                            {prof.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2-Column Tuning Grid: FPS & Renderer | Pre-Optimize & Local Caps */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Left: Target FPS + Renderer + Adaptive FPS */}
                <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        Alvo de FPS
                      </span>
                      <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#090B0E] px-2 py-0.5 text-xs font-semibold text-[#F4F6F8]">
                        {perfDraft.targetFps} FPS
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">
                      Patamar de fluidez que o otimizador adaptativo mantém em tempo real.
                    </p>
                    <div className="mt-3 grid grid-cols-4 gap-2">
                      {TARGET_FPS_OPTIONS.map((fpsVal) => {
                        const active = perfDraft.targetFps === fpsVal;
                        return (
                          <button
                            key={fpsVal}
                            type="button"
                            disabled={savingPerf}
                            onClick={() => void handleUpdatePerfImmediate({ targetFps: fpsVal })}
                            className={`telemetry-num rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                              active
                                ? 'border-white bg-white text-[#090B0E]'
                                : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                            }`}
                          >
                            {fpsVal} FPS
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/[0.08] pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        <Zap className="h-3.5 w-3.5 text-[#E11D48]" />
                        <span>Motor Gráfico (Renderer)</span>
                      </div>
                      <span className="telemetry-num text-[11px] font-medium text-[#94A3B8]">
                        {perfDraft.gfxBackend === 'auto' && hardwareInfo
                          ? `Auto → ${getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}`
                          : getGfxBackendShortLabel(perfDraft.gfxBackend, perfDraft.useVulkan)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">
                      DirectX 12 e Vulkan ativam Texture Streaming + FSR 3 no BeamNG v0.41 (DX12 é
                      o mais seguro em GPUs de 4 GB VRAM).
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                              active
                                ? 'border-white/40 bg-[#141821] text-[#F4F6F8]'
                                : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                            }`}
                          >
                            <span className="text-xs font-semibold">{bk.label}</span>
                            <span className="telemetry-num shrink-0 text-[10px] text-[#64748B]">
                              {bk.id === 'auto' ? 'Auto' : bk.flagHint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Monitor Selector (Fixes Multi-Monitor Wrong-Screen Launch) */}
                  <div className="border-t border-white/[0.08] pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        <Monitor className="h-3.5 w-3.5 text-[#E11D48]" />
                        <span>Monitor do Jogo</span>
                      </div>
                      <span className="telemetry-num text-[11px] font-medium text-[#94A3B8]">
                        {!perfDraft.displayMonitor
                          ? 'Auto (do jogo)'
                          : perfDraft.displayMonitor === 'primary'
                            ? 'Monitor Principal'
                            : perfDraft.displayMonitor.replace('//./', '')}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">
                      Escolhe em que ecrã o BeamNG abre (útil se o jogo abrir no 2.º monitor).
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingPerf}
                        onClick={() => void handleUpdatePerfImmediate({ displayMonitor: '' })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          !perfDraft.displayMonitor
                            ? 'border-white bg-white text-[#090B0E]'
                            : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                        }`}
                      >
                        Auto (do jogo)
                      </button>

                      <button
                        type="button"
                        disabled={savingPerf}
                        onClick={() =>
                          void handleUpdatePerfImmediate({ displayMonitor: 'primary' })
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          perfDraft.displayMonitor === 'primary'
                            ? 'border-white bg-white text-[#090B0E]'
                            : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                        }`}
                      >
                        Monitor Principal
                      </button>

                      {(hardwareInfo?.displays || []).map((disp) => {
                        const active = perfDraft.displayMonitor === disp.id;
                        return (
                          <button
                            key={disp.id}
                            type="button"
                            disabled={savingPerf}
                            onClick={() =>
                              void handleUpdatePerfImmediate({ displayMonitor: disp.id })
                            }
                            className={`telemetry-num rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-white bg-white text-[#090B0E]'
                                : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                            }`}
                          >
                            {disp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-3">
                    <div>
                      <div className="text-xs font-semibold text-[#F4F6F8]">
                        Modo Adaptativo Automático de FPS
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                        Ajusta alcance de visão, sombras e FSR 3 em tempo real se o FPS ou VRAM
                        caírem.
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={perfDraft.adaptiveFpsEnabled}
                      disabled={savingPerf}
                      ariaLabel="Modo Adaptativo Automático de FPS"
                      onChange={() =>
                        void handleUpdatePerfImmediate({
                          adaptiveFpsEnabled: !perfDraft.adaptiveFpsEnabled,
                        })
                      }
                    />
                  </div>
                </section>

                {/* Right: Pre-Optimize + Backup/Restore + Local Traffic Cap + Toggles */}
                <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                  <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F6F8]">
                          <Sliders className="h-3.5 w-3.5 text-[#E11D48]" />
                          <span>Pré-otimizar gráficos do BeamNG antes de abrir</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                          Aplica texturas, iluminação Low + FSR 3 e cache sem freeze ao iniciar o
                          jogo, com backup 100% reversível.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={perfDraft.preOptimizeBeforeLaunch !== false}
                        disabled={savingPerf}
                        ariaLabel="Pré-otimizar gráficos antes de abrir"
                        onChange={() =>
                          void handleUpdatePerfImmediate({
                            preOptimizeBeforeLaunch: !(perfDraft.preOptimizeBeforeLaunch !== false),
                          })
                        }
                      />
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3.5">
                      <button
                        type="button"
                        disabled={applyingPreLaunch || restoringGraphics}
                        onClick={() => void handleApplyPreLaunchNow()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0] disabled:opacity-45"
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
                        disabled={
                          restoringGraphics || applyingPreLaunch || !backupStatus?.hasBackup
                        }
                        onClick={() => void handleRestoreGraphicsBackup()}
                        title={
                          backupStatus?.hasBackup
                            ? 'Repor settings.json e cloud/settings.json originais do BeamNG'
                            : 'Nenhum backup gráfico ativo — os teus gráficos estão originais'
                        }
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          backupStatus?.hasBackup
                            ? 'border-[#E11D48]/45 bg-[#E11D48]/10 text-[#FB7185] hover:bg-[#E11D48]/20'
                            : 'border-white/[0.08] bg-[#141821] text-[#64748B]'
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

                  {/* Local Traffic Cap */}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        Limite Local de Tráfego
                      </span>
                      <span className="telemetry-num text-[11px] font-medium text-[#94A3B8]">
                        {perfDraft.localMaxTraffic === 0
                          ? hardwareInfo && hardwareInfo.recommendedTrafficCap > 0
                            ? `Auto (${hardwareInfo.recommendedTrafficCap} recomendado)`
                            : `Auto (Sala: ${nohesiDraft.trafficCount})`
                          : `Máx ${perfDraft.localMaxTraffic} carros`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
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
                            className={`telemetry-num rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                              active
                                ? 'border-white bg-white text-[#090B0E]'
                                : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                            }`}
                          >
                            {opt.value === 0 ? 'Auto' : opt.value}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-3">
                      <div>
                        <div className="text-xs font-semibold text-[#F4F6F8]">
                          Forçar Simple Traffic (Local)
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                          Carros de tráfego simplificados apenas no teu PC (+15–30% FPS).
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={perfDraft.forceSimpleTraffic}
                        disabled={savingPerf}
                        ariaLabel="Forçar Simple Traffic Local"
                        onChange={() =>
                          void handleUpdatePerfImmediate({
                            forceSimpleTraffic: !perfDraft.forceSimpleTraffic,
                          })
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-3">
                      <div>
                        <div className="text-xs font-semibold text-[#F4F6F8]">HUD Leve (10 Hz)</div>
                        <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                          Atualiza o HUD a 10 Hz em vez de 15 Hz para reduzir carga na UI CEF.
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={perfDraft.lightHudMode}
                        disabled={savingPerf}
                        ariaLabel="HUD Leve 10 Hz"
                        onChange={() =>
                          void handleUpdatePerfImmediate({ lightHudMode: !perfDraft.lightHudMode })
                        }
                      />
                    </div>
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ================================================================= */}
          {/* TAB 2: TRÁFEGO & REGRAS                                           */}
          {/* ================================================================= */}
          {activeTab === 'traffic' && (
            <>
              {/* 1-Click Gameplay Presets */}
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                      Presets de Gameplay (1-Clique)
                    </h2>
                    {draftPresetId === 'custom' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#F59E0B]">
                        <Sliders className="h-2.5 w-2.5" />
                        <span>Personalizado</span>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#64748B]">
                    Aplica densidade, velocidade, risco IA e regras de combo instantaneamente
                  </span>
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {GAMEPLAY_PRESETS.map((preset) => {
                    const isActive = draftPresetId === preset.id;
                    const isExtreme = preset.id === 'wrong_way_chaos';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPresetToDraft(preset.id)}
                        title={preset.description}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                          isActive
                            ? isExtreme
                              ? 'border-[#E11D48]/60 bg-[#141821]'
                              : 'border-white/40 bg-[#141821]'
                            : 'border-white/[0.08] bg-[#090B0E] hover:border-white/[0.16] hover:bg-[#141821]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {renderPresetIcon(
                              preset.id,
                              `h-3.5 w-3.5 shrink-0 ${
                                isActive
                                  ? isExtreme
                                    ? 'text-[#E11D48]'
                                    : 'text-[#F4F6F8]'
                                  : 'text-[#64748B]'
                              }`
                            )}
                            <span className="truncate text-xs font-bold text-[#F4F6F8]">
                              {preset.label}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold tracking-wider uppercase ${
                              isExtreme
                                ? 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FB7185]'
                                : isActive
                                  ? 'border-white/25 bg-white/10 text-[#F4F6F8]'
                                  : 'border-white/[0.08] bg-[#141821] text-[#94A3B8]'
                            }`}
                          >
                            {preset.tag}
                          </span>
                        </div>

                        <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[#94A3B8]">
                          {preset.description}
                        </p>

                        <div className="telemetry-num mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[10px] text-[#64748B]">
                          <span>
                            {preset.values.trafficCount} carros · {preset.values.trafficSpeedKmh}{' '}
                            km/h
                          </span>
                          <span>
                            {preset.values.trafficAiStyle === 'aggressive'
                              ? 'Agressivo'
                              : preset.values.trafficAiStyle === 'highway_flow'
                                ? 'Autoestrada'
                                : 'Realista'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2-Column Traffic AI + Scoring Rules */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Trânsito AI Inteligente */}
                <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#F4F6F8]" />
                    <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                      Trânsito AI Inteligente
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Cada cliente gera o tráfego localmente com faixas rápidas/lentas e reciclagem
                    contínua.
                  </p>

                  <div className="mt-5 space-y-5">
                    {/* Traffic Count */}
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F6F8]">Densidade de Tráfego</span>
                        <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#090B0E] px-2 py-0.5 font-bold text-[#F4F6F8]">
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
                        className="nohesi-slider w-full accent-white"
                      />
                      <div className="telemetry-num mt-1 flex justify-between text-[10px] text-[#64748B]">
                        <span>2 (Leve)</span>
                        <span>12 (Classic)</span>
                        <span>24 (Extremo)</span>
                      </div>
                    </div>

                    {/* Traffic Target Speed */}
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F6F8]">
                          Velocidade Alvo do Tráfego
                        </span>
                        <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#090B0E] px-2 py-0.5 font-bold text-[#F4F6F8]">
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
                          setNohesiDraft((p) => ({
                            ...p,
                            trafficSpeedKmh: Number(e.target.value),
                          }))
                        }
                        className="nohesi-slider w-full accent-white"
                      />
                      <div className="telemetry-num mt-1 flex justify-between text-[10px] text-[#64748B]">
                        <span>60 km/h</span>
                        <span>110 km/h</span>
                        <span>180 km/h</span>
                      </div>
                    </div>

                    {/* AI Risk */}
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F6F8]">
                          Agressividade / Risco IA
                        </span>
                        <span className="telemetry-num rounded-md border border-[#E11D48]/35 bg-[#E11D48]/10 px-2 py-0.5 font-bold text-[#FB7185]">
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
                        className="nohesi-slider w-full accent-[#E11D48]"
                      />
                      <div className="telemetry-num mt-1 flex justify-between text-[10px] text-[#64748B]">
                        <span>0.10 (Calmo)</span>
                        <span>0.60 (Classic)</span>
                        <span>1.00 (Caótico)</span>
                      </div>
                    </div>

                    {/* AI Mode */}
                    <div>
                      <div className="mb-2 text-xs font-semibold text-[#F4F6F8]">
                        Modo de Comportamento IA
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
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
                              className={`rounded-lg border p-3 text-left transition-colors ${
                                active
                                  ? 'border-white/40 bg-[#141821] text-[#F4F6F8]'
                                  : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:border-white/[0.16]'
                              }`}
                            >
                              <div className="text-xs font-bold text-[#F4F6F8]">{opt.title}</div>
                              <div className="mt-0.5 text-[11px] text-[#94A3B8]">{opt.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Smart AI Toggles */}
                    <div className="space-y-2 border-t border-white/[0.08] pt-4">
                      {[
                        {
                          key: 'autoSpawnTraffic' as const,
                          title: 'Gerar tráfego automaticamente ao entrar',
                          desc: 'Arranca o tráfego e o NoHesi sozinhos para toda a sala.',
                        },
                        {
                          key: 'smartTrafficVariance' as const,
                          title: 'Velocidades variadas por faixa',
                          desc: 'Divide a IA entre carros lentos, cruzeiro e rápidos.',
                        },
                        {
                          key: 'smartTrafficRecycle' as const,
                          title: 'Reciclagem contínua de tráfego',
                          desc: 'Reposiciona automaticamente carros presos ou muito atrás.',
                        },
                        {
                          key: 'simpleTrafficVehicles' as const,
                          title: 'Simple Traffic na Sala (Global)',
                          desc: 'Modelos simplificados para toda a sala (mais leve no CPU).',
                        },
                      ].map((item) => {
                        const checked = Boolean(nohesiDraft[item.key]);
                        return (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-2.5"
                          >
                            <div>
                              <div className="text-xs font-semibold text-[#F4F6F8]">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[#94A3B8]">{item.desc}</div>
                            </div>
                            <ToggleSwitch
                              checked={checked}
                              ariaLabel={item.title}
                              onChange={() =>
                                setNohesiDraft((p) => ({ ...p, [item.key]: !p[item.key] }))
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Regras de Pontuação NoHesi */}
                <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-[#E11D48]" />
                    <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                      Regras de Pontuação NoHesi
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Define velocidade mínima, proximidade de corte e penalização de colisão.
                  </p>

                  <div className="mt-5 space-y-5">
                    {/* Min Score Speed */}
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F6F8]">
                          Velocidade Mínima para Pontuar
                        </span>
                        <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#090B0E] px-2 py-0.5 font-bold text-[#F4F6F8]">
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
                          setNohesiDraft((p) => ({
                            ...p,
                            minScoreSpeedKmh: Number(e.target.value),
                          }))
                        }
                        className="nohesi-slider w-full accent-white"
                      />
                    </div>

                    {/* Near Miss Distance */}
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F6F8]">Distância Near-Miss</span>
                        <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#090B0E] px-2 py-0.5 font-bold text-[#F4F6F8]">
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
                        className="nohesi-slider w-full accent-white"
                      />
                    </div>

                    {/* Close Call Distance */}
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F6F8]">
                          Distância Close-Call (Bónus)
                        </span>
                        <span className="telemetry-num rounded-md border border-[#E11D48]/35 bg-[#E11D48]/10 px-2 py-0.5 font-bold text-[#FB7185]">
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
                        className="nohesi-slider w-full accent-[#E11D48]"
                      />
                    </div>

                    {/* Combo Decay */}
                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F6F8]">
                          Tempo de Decay do Combo
                        </span>
                        <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#090B0E] px-2 py-0.5 font-bold text-[#F4F6F8]">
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
                        className="nohesi-slider w-full accent-white"
                      />
                    </div>

                    {/* Crash Resets Combo Toggle */}
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-3">
                      <div>
                        <div className="text-xs font-semibold text-[#F4F6F8]">
                          Colisão reseta combo
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                          Se bateres num carro ou rail, o multiplicador volta a x1.0.
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={nohesiDraft.crashResetsCombo}
                        danger
                        ariaLabel="Colisão reseta combo"
                        onChange={() =>
                          setNohesiDraft((p) => ({
                            ...p,
                            crashResetsCombo: !p.crashResetsCombo,
                          }))
                        }
                      />
                    </div>

                    {/* Active Bonus Mechanics Summary */}
                    <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#94A3B8]">
                        <Gauge className="h-3.5 w-3.5 text-[#E11D48]" />
                        <span>Multiplicadores ativos na pista</span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                        <span className="rounded-md border border-white/[0.08] bg-[#141821] px-2 py-1 text-[#F4F6F8]">
                          Near Miss
                        </span>
                        <span className="rounded-md border border-[#E11D48]/35 bg-[#E11D48]/10 px-2 py-1 text-[#FB7185]">
                          Close Call
                        </span>
                        <span className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-1 text-[#F59E0B]">
                          Wrong-Way
                        </span>
                        <span className="rounded-md border border-white/[0.08] bg-[#141821] px-2 py-1 text-[#94A3B8]">
                          Thread the Needle
                        </span>
                        <span className="rounded-md border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-1 text-[#10B981]">
                          Speed Demon (+200 km/h)
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ================================================================= */}
          {/* TAB 3: MAPAS & CARRO                                              */}
          {/* ================================================================= */}
          {activeTab === 'maps' && (
            <>
              {/* Starter Car Selector */}
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-[#F4F6F8]" />
                      <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        Carro Inicial da Sala
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          nohesiDraft.starterVehicleEnabled
                            ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                            : 'border-white/[0.08] bg-[#141821] text-[#64748B]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            nohesiDraft.starterVehicleEnabled ? 'bg-[#10B981]' : 'bg-[#64748B]'
                          }`}
                        />
                        <span>{nohesiDraft.starterVehicleEnabled ? 'Ativo' : 'Desativado'}</span>
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Coloca automaticamente os jogadores num desportivo pronto para cortar tráfego
                      ao entrar (troca livre no jogo ou com{' '}
                      <code className="telemetry-num text-[#F4F6F8]">/car</code>).
                    </p>
                  </div>

                  <ToggleSwitch
                    checked={nohesiDraft.starterVehicleEnabled}
                    ariaLabel="Ativar carro inicial da sala"
                    onChange={() =>
                      setNohesiDraft((p) => ({
                        ...p,
                        starterVehicleEnabled: !p.starterVehicleEnabled,
                      }))
                    }
                  />
                </div>

                <div
                  className={`mt-4 space-y-4 transition-opacity ${
                    nohesiDraft.starterVehicleEnabled
                      ? 'opacity-100'
                      : 'pointer-events-none opacity-40'
                  }`}
                >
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
                          className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors ${
                            selected
                              ? 'border-white/40 bg-[#141821]'
                              : 'border-white/[0.08] bg-[#090B0E] hover:border-white/[0.16] hover:bg-[#141821]/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-xs font-bold text-[#F4F6F8]">
                                {veh.label}
                              </span>
                              <span className="telemetry-num rounded border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[9px] font-bold text-[#94A3B8]">
                                {veh.tag}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                              {veh.subtitle}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="telemetry-num text-[10px] text-[#64748B]">
                              {veh.model}
                            </span>
                            {selected && (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#090B0E]">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Installed Car Packs Starter Vehicles */}
                  {carPackStarterVehicles.length > 0 && (
                    <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Package className="h-3.5 w-3.5 text-[#E11D48]" />
                          <span className="text-[11px] font-bold tracking-wider text-[#F4F6F8] uppercase">
                            Carros dos Car Packs Instalados
                          </span>
                          <span className="telemetry-num rounded bg-[#141821] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                            {carPackStarterVehicles.length}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#64748B]">
                          Clica para definir como carro inicial da sala
                        </span>
                      </div>

                      <div className="mt-2.5 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                        {carPackStarterVehicles.map((veh) => {
                          const selected =
                            nohesiDraft.starterVehicleModel.trim().toLowerCase() ===
                            veh.key.toLowerCase();
                          return (
                            <button
                              key={veh.key}
                              type="button"
                              onClick={() =>
                                setNohesiDraft((prev) => ({
                                  ...prev,
                                  starterVehicleEnabled: true,
                                  starterVehicleModel: veh.key,
                                  starterVehicleConfig: '',
                                }))
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                selected
                                  ? 'border-white bg-white text-[#090B0E]'
                                  : 'border-white/[0.08] bg-[#141821] text-[#F4F6F8] hover:border-white/[0.2] hover:bg-[#191E2A]'
                              }`}
                            >
                              {selected && <Check className="h-3 w-3 shrink-0 stroke-[3]" />}
                              <span>{veh.label}</span>
                              <span
                                className={`telemetry-num text-[10px] ${
                                  selected ? 'text-[#090B0E]/70' : 'text-[#64748B]'
                                }`}
                              >
                                {veh.key}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Custom Mod Vehicle Inputs */}
                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-white/[0.08] bg-[#090B0E] p-3.5 md:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold text-[#94A3B8]">
                        ID do Modelo BeamNG (ou Mod Custom)
                      </label>
                      <input
                        type="text"
                        value={nohesiDraft.starterVehicleModel}
                        onChange={(e) =>
                          setNohesiDraft((p) => ({ ...p, starterVehicleModel: e.target.value }))
                        }
                        placeholder="ex: etkc, scintilla, bx, sunburst2..."
                        className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#0F1218] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold text-[#94A3B8]">
                        Configuração / Trim (.pc opcional)
                      </label>
                      <input
                        type="text"
                        value={nohesiDraft.starterVehicleConfig}
                        onChange={(e) =>
                          setNohesiDraft((p) => ({ ...p, starterVehicleConfig: e.target.value }))
                        }
                        placeholder="Deixa vazio para usar a versão padrão do carro"
                        className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#0F1218] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Shutoko C1 Map Hub & Map Selector */}
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Map className="h-4 w-4 text-[#E11D48]" />
                      <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        Shutoko C1 Map Hub &amp; Mapas da Sala
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Seleciona uma autoestrada oficial do BeamNG ou instala o Shutoko C1 pela
                      janela integrada do Launcher (ou importa um{' '}
                      <code className="telemetry-num text-[#F4F6F8]">.zip</code> manualmente).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isShutokoBrowsingHub ? (
                      <>
                        <span className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#141821] px-3 py-2 text-xs font-semibold text-[#F4F6F8]">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
                          <span>Centro de Mapas aberto</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => autoInstallShutoko()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0]"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          <span>Mostrar Janela</span>
                        </button>
                      </>
                    ) : isShutokoWatching ? (
                      <span className="inline-flex items-center gap-2 rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-2 text-xs font-semibold text-[#F59E0B]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#F59E0B]" />
                        <span>A vigiar Transferências...</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isShutokoBusy || importingMap}
                        onClick={() => autoInstallShutoko()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0] disabled:opacity-50"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/10 px-3 py-2 text-xs font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancelar</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={importingMap || isShutokoBusy}
                      onClick={() => importMapZip()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
                    >
                      {importingMap ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderArchive className="h-3.5 w-3.5 text-[#94A3B8]" />
                      )}
                      <span>{importingMap ? 'A importar...' : 'Importar .zip'}</span>
                    </button>
                  </div>
                </div>

                {/* Live Shutoko Auto-Install Progress / Hub / Watcher / Error Banner */}
                {(isShutokoBusy ||
                  isShutokoBrowsingHub ||
                  isShutokoWatching ||
                  (mapInstallState.status === 'error' && mapInstallState.error)) && (
                  <div
                    className={`mt-4 rounded-xl border p-3.5 ${
                      mapInstallState.status === 'error'
                        ? 'border-[#E11D48]/40 bg-[#E11D48]/10'
                        : 'border-white/[0.12] bg-[#090B0E]'
                    }`}
                  >
                    {isShutokoBusy ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 font-semibold text-[#F4F6F8]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F4F6F8]" />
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
                            <span className="telemetry-num font-bold text-[#F4F6F8]">
                              {Math.round(mapInstallState.percent)}%
                              {shutokoMbProgress ? ` · ${shutokoMbProgress}` : ''}
                            </span>
                          )}
                        </div>

                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#141821]">
                          <div
                            className={`h-full rounded-full bg-white transition-all duration-200 ${
                              mapInstallState.status === 'downloading' &&
                              mapInstallState.totalBytes > 0
                                ? ''
                                : 'w-1/3 animate-pulse'
                            }`}
                            style={
                              mapInstallState.status === 'downloading' &&
                              mapInstallState.totalBytes > 0
                                ? {
                                    width: `${Math.max(4, Math.min(100, mapInstallState.percent))}%`,
                                  }
                                : undefined
                            }
                          />
                        </div>
                      </div>
                    ) : isShutokoBrowsingHub ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs font-bold text-[#F4F6F8]">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
                            <span>Centro de Mapas aberto dentro do Launcher</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                            Clica no download na janela integrada — o Launcher interceta o{' '}
                            <code className="telemetry-num text-[#F4F6F8]">.zip</code> e instala
                            automaticamente no Servidor e no BeamNG.
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => autoInstallShutoko()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0]"
                          >
                            <Globe className="h-3.5 w-3.5" />
                            <span>Mostrar Janela</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelMapInstall()}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Cancelar</span>
                          </button>
                        </div>
                      </div>
                    ) : isShutokoWatching ? (
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold text-[#F4F6F8]">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[#F59E0B]" />
                          <span>A aguardar download em Transferências...</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                          Mal o <code className="telemetry-num text-[#F4F6F8]">.zip</code> do
                          Shutoko termine, o Launcher importa e seleciona o mapa automaticamente.
                          {mapInstallState.watchDir ? (
                            <span className="telemetry-num ml-1.5 text-[#64748B]">
                              ({mapInstallState.watchDir})
                            </span>
                          ) : null}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#FDA4AF]">
                        <span>{mapInstallState.error}</span>
                        <button
                          type="button"
                          onClick={() => autoInstallShutoko()}
                          className="rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/15 px-2.5 py-1 text-[11px] font-bold text-[#F4F6F8] transition-colors hover:bg-[#E11D48]/25"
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
                        className={`group relative flex min-h-[126px] flex-col justify-between overflow-hidden rounded-xl border p-3.5 text-left transition-colors ${
                          selected
                            ? 'border-white/55'
                            : 'border-white/[0.08] hover:border-white/[0.22]'
                        }`}
                      >
                        <img
                          src={preset.banner}
                          alt={preset.label}
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0E] via-[#090B0E]/70 to-[#090B0E]/25" />

                        <div className="relative flex items-center justify-between gap-2">
                          {isCustom && detectedShutokoMap ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#10B981]/40 bg-[#090B0E]/90 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#10B981] uppercase">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>
                                {detectedShutokoMap.isShutoko ? 'Shutoko Pronto' : 'Mapa Pronto'}
                              </span>
                            </span>
                          ) : (
                            <span className="rounded-md border border-white/[0.14] bg-[#090B0E]/85 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#F4F6F8] uppercase">
                              {preset.badge}
                            </span>
                          )}

                          {selected && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#090B0E]">
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                          )}
                        </div>

                        <div className="relative mt-4">
                          <div className="text-sm font-bold text-[#F4F6F8]">{preset.label}</div>
                          <div className="mt-0.5 text-[11px] text-[#94A3B8]">{preset.subtitle}</div>
                          <div className="telemetry-num mt-1.5 truncate text-[10px] text-[#64748B]">
                            {isCustom
                              ? nohesiDraft.customMapPath || preset.mapPath
                              : preset.mapPath}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Spawn Zone Selector */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#090B0E] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <MapPin className="h-4 w-4 shrink-0 text-[#E11D48]" />
                    <div>
                      <div className="text-xs font-semibold text-[#F4F6F8]">
                        Zona de Spawn Inicial da Sala
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        Guarda novos pontos de encontro dentro do jogo com{' '}
                        <code className="telemetry-num text-[#F4F6F8]">/setspawn</code> ou no HUD.
                      </div>
                    </div>
                  </div>

                  <select
                    value={nohesiDraft.activeSpawnZoneId || 'default'}
                    onChange={(e) =>
                      setNohesiDraft((prev) => ({ ...prev, activeSpawnZoneId: e.target.value }))
                    }
                    className="min-w-[230px] cursor-pointer rounded-lg border border-white/[0.08] bg-[#141821] px-3 py-1.5 text-xs font-medium text-[#F4F6F8] outline-none focus:border-white/30"
                  >
                    {spawnZoneOptions.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.label} — {zone.hint}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Detected Custom Maps + Custom Path */}
                <div className="mt-4 rounded-lg border border-white/[0.08] bg-[#090B0E] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderArchive className="h-4 w-4 text-[#94A3B8]" />
                      <span className="text-xs font-bold text-[#F4F6F8]">
                        Mapas Custom Detetados (.zip)
                      </span>
                      <span className="telemetry-num rounded bg-[#141821] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
                        {installedMaps.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => refreshInstalledMaps()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#141821] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8] transition-colors hover:border-white/[0.16] hover:text-[#F4F6F8]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Re-analisar pastas</span>
                    </button>
                  </div>

                  {installedMaps.length === 0 ? (
                    <p className="mt-2.5 text-[11px] leading-relaxed text-[#94A3B8]">
                      Nenhum mapa custom detetado em{' '}
                      <code className="telemetry-num text-[#F4F6F8]">Resources/Client</code> ou{' '}
                      <code className="telemetry-num text-[#F4F6F8]">BeamNG/mods</code>. Clica em{' '}
                      <strong className="text-[#F4F6F8]">Instalar Shutoko Automaticamente</strong>{' '}
                      acima ou importa um ficheiro{' '}
                      <code className="telemetry-num text-[#F4F6F8]">.zip</code>.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {installedMaps.map((m) => {
                        const isCurrent =
                          nohesiDraft.mapId === 'custom' &&
                          nohesiDraft.customMapPath.trim().toLowerCase() ===
                            m.levelPath.toLowerCase();
                        return (
                          <div
                            key={m.levelPath}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                              isCurrent
                                ? 'border-white/30 bg-[#141821]'
                                : 'border-white/[0.08] bg-[#0F1218] hover:border-white/[0.16]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-bold text-[#F4F6F8]">
                                  {m.title}
                                </span>
                                {m.isShutoko && (
                                  <span className="rounded border border-[#E11D48]/35 bg-[#E11D48]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#FB7185]">
                                    Shutoko
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                    m.inServerClient ? 'text-[#10B981]' : 'text-[#F59E0B]'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      m.inServerClient ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                                    }`}
                                  />
                                  <span>{m.inServerClient ? 'Servidor OK' : 'Sem Servidor'}</span>
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                    m.inBeamngMods ? 'text-[#10B981]' : 'text-[#F59E0B]'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      m.inBeamngMods ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                                    }`}
                                  />
                                  <span>{m.inBeamngMods ? 'Solo OK' : 'Sem Solo'}</span>
                                </span>
                              </div>
                              <div className="telemetry-num mt-0.5 truncate text-[10px] text-[#64748B]">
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
                              className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                isCurrent
                                  ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                                  : 'border-white/[0.08] bg-[#141821] text-[#F4F6F8] hover:border-white/[0.18]'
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

                  {/* Custom Map Path Input */}
                  <div className="mt-3.5 border-t border-white/[0.08] pt-3.5">
                    <label className="block text-xs font-semibold text-[#F4F6F8]">
                      Caminho do Mapa Custom (formato BeamMP)
                    </label>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      Exemplo:{' '}
                      <code className="telemetry-num text-[#F4F6F8]">
                        /levels/shutoko_revival_project/info.json
                      </code>{' '}
                      ou{' '}
                      <code className="telemetry-num text-[#F4F6F8]">/levels/c1_shuto/info.json</code>
                    </p>
                    <input
                      type="text"
                      value={nohesiDraft.customMapPath}
                      onChange={(e) =>
                        setNohesiDraft((prev) => ({
                          ...prev,
                          mapId: e.target.value.trim() ? 'custom' : prev.mapId,
                          customMapPath: e.target.value,
                        }))
                      }
                      placeholder="/levels/nome_mapa/info.json"
                      className="telemetry-num mt-2 w-full rounded-lg border border-white/[0.08] bg-[#0F1218] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                    />
                  </div>
                </div>

                {/* Direct Auto-Download URL for Shutoko */}
                <form
                  onSubmit={handleSaveShutokoUrl}
                  className="mt-4 rounded-lg border border-white/[0.08] bg-[#090B0E] p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Link2 className="h-4 w-4 shrink-0 text-[#94A3B8]" />
                    <label
                      htmlFor="shutoko-direct-url"
                      className="text-xs font-bold text-[#F4F6F8]"
                    >
                      Link Direto Automático do Shutoko (Opcional)
                    </label>
                    {config.shutokoDownloadUrl && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                        <span>Configurado</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                    Link direto HTTPS para o .zip (ou release &apos;maps&apos; no teu GitHub) para
                    transferência em 1 clique dentro do Launcher.
                  </p>
                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="shutoko-direct-url"
                      type="text"
                      inputMode="url"
                      value={shutokoUrlDraft}
                      onChange={(e) => setShutokoUrlDraft(e.target.value)}
                      placeholder="https://github.com/teu-user/repo/releases/download/maps/shutoko.zip"
                      className="telemetry-num flex-1 rounded-lg border border-white/[0.08] bg-[#0F1218] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                    />
                    <button
                      type="submit"
                      disabled={savingShutokoUrl}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3.5 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-45"
                    >
                      {savingShutokoUrl ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5 text-[#94A3B8]" />
                      )}
                      <span>{savingShutokoUrl ? 'A guardar...' : 'Guardar Link'}</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Car Packs (Mods de Carros) */}
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-[#E11D48]" />
                      <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        Car Packs (Mods de Carros)
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Adiciona packs de carros JDM e comunitários ao BeamNG e sincroniza
                      automaticamente com o teu Servidor BeamMP.
                    </p>
                  </div>
                </div>

                {/* Featured Card: Japan Car Pack (JDM) */}
                <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#090B0E] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#F4F6F8]">
                          Japan Car Pack (JDM)
                        </span>
                        <span className="rounded-md border border-[#E11D48]/35 bg-[#E11D48]/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#FB7185] uppercase">
                          JDM
                        </span>
                        {carPackSummary.hasAny ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                            <span className="telemetry-num">
                              {carPackSummary.vehicleCount > 0
                                ? `Instalado · ${carPackSummary.vehicleCount} ${
                                    carPackSummary.vehicleCount === 1 ? 'carro' : 'carros'
                                  }`
                                : 'Instalado'}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141821] px-2.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#64748B]" />
                            <span>Não instalado</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Abre a página da Modland diretamente dentro do Launcher (
                        <code className="telemetry-num text-[#CBD5E1]">
                          modland.net/beamng.drive-mods/cars/japan-car-pack-3.html
                        </code>
                        ) e instala automaticamente o{' '}
                        <code className="telemetry-num text-[#F4F6F8]">.zip</code> em{' '}
                        <strong className="text-[#F4F6F8]">BeamNG Mods</strong> +{' '}
                        <strong className="text-[#F4F6F8]">Servidor BeamMP</strong> (para que os
                        teus amigos transfiram automaticamente ao entrar na sala).
                      </p>

                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/25 bg-[#10B981]/[0.07] px-2.5 py-1 text-[11px] font-medium text-[#10B981]">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Só na Garagem (JDM &amp; Mods) · Tráfego IA continua leve para manter FPS
                          altos
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isCarPackBusy || importingCarPack}
                        onClick={() => void openCarPackHub()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-[#090B0E] transition-colors hover:bg-[#E2E8F0] disabled:opacity-50"
                      >
                        {isCarPackBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isCarPackBrowsingHub ? (
                          <Globe className="h-3.5 w-3.5" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isCarPackBusy
                            ? carPackInstallState.status === 'downloading'
                              ? `A transferir (${Math.round(carPackInstallState.percent)}%)...`
                              : 'A instalar...'
                            : isCarPackBrowsingHub
                              ? 'Mostrar Janela'
                              : carPackSummary.hasAny
                                ? 'Reinstalar / Adicionar'
                                : 'Instalar Japan Car Pack'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={importingCarPack || isCarPackBusy}
                        onClick={() => void handleBrowseImportCarPack()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
                      >
                        {importingCarPack ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FolderArchive className="h-3.5 w-3.5 text-[#94A3B8]" />
                        )}
                        <span>{importingCarPack ? 'A importar...' : 'Importar .zip'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={refreshingCarPacks}
                        onClick={() => void handleRefreshCarPacks()}
                        title="Re-analisar Car Packs instalados"
                        aria-label="Re-analisar Car Packs instalados"
                        className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-white/[0.08] bg-[#141821] text-[#94A3B8] transition-colors hover:border-white/[0.18] hover:text-[#F4F6F8] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${refreshingCarPacks ? 'animate-spin' : ''}`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Live Car Pack Install Progress Bar */}
                  {showCarPackProgress && (
                    <div
                      className={`mt-4 rounded-xl border p-3.5 ${
                        carPackInstallState.status === 'error'
                          ? 'border-[#E11D48]/40 bg-[#E11D48]/10'
                          : 'border-white/[0.12] bg-[#141821]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold text-[#F4F6F8]">
                          {carPackInstallState.status === 'error' ? (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[#E11D48]" />
                          ) : isCarPackBrowsingHub ? (
                            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#10B981]" />
                          ) : (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#F4F6F8]" />
                          )}
                          <span
                            className={`truncate ${
                              carPackInstallState.status === 'error'
                                ? 'text-[#FDA4AF]'
                                : 'text-[#F4F6F8]'
                            }`}
                          >
                            {carPackInstallState.status === 'error'
                              ? carPackInstallState.error ||
                                carPackInstallState.message ||
                                'Erro ao instalar o Car Pack.'
                              : carPackInstallState.message ||
                                (isCarPackBrowsingHub
                                  ? 'Hub Modland aberto — clica no download para instalar automaticamente.'
                                  : carPackInstallState.status === 'downloading'
                                    ? 'A transferir Car Pack...'
                                    : 'A instalar Car Pack em BeamNG Mods e Servidor BeamMP...')}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          {(carPackInstallState.status === 'downloading' ||
                            carPackInstallState.downloadedBytes > 0) && (
                            <span className="telemetry-num text-xs font-bold text-[#F4F6F8]">
                              {Math.round(carPackInstallState.percent)}%
                              {carPackMbProgress ? ` · ${carPackMbProgress}` : ''}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void cancelCarPackInstall()}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Cancelar</span>
                          </button>
                        </div>
                      </div>

                      {carPackInstallState.status !== 'error' && (
                        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#090B0E]">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              carPackInstallState.status === 'downloading' &&
                              carPackInstallState.totalBytes > 0
                                ? 'bg-white'
                                : isCarPackBrowsingHub
                                  ? 'w-1/4 animate-pulse bg-[#10B981]/80'
                                  : 'w-2/5 animate-pulse bg-white'
                            }`}
                            style={
                              carPackInstallState.status === 'downloading' &&
                              carPackInstallState.totalBytes > 0
                                ? {
                                    width: `${Math.max(
                                      4,
                                      Math.min(100, carPackInstallState.percent)
                                    )}%`,
                                  }
                                : undefined
                            }
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Installed Car Packs List */}
                <div className="mt-4 rounded-lg border border-white/[0.08] bg-[#090B0E] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderArchive className="h-4 w-4 text-[#94A3B8]" />
                      <span className="text-xs font-bold text-[#F4F6F8]">
                        Car Packs Instalados (.zip)
                      </span>
                      <span className="telemetry-num rounded bg-[#141821] px-1.5 py-0.5 text-[10px] text-[#94A3B8]">
                        {installedCarPacks.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={refreshingCarPacks}
                      onClick={() => void handleRefreshCarPacks()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#141821] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8] transition-colors hover:border-white/[0.16] hover:text-[#F4F6F8] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${refreshingCarPacks ? 'animate-spin' : ''}`}
                      />
                      <span>Re-analisar pastas</span>
                    </button>
                  </div>

                  {installedCarPacks.length === 0 ? (
                    <p className="mt-2.5 text-[11px] leading-relaxed text-[#94A3B8]">
                      Nenhum Car Pack detetado em{' '}
                      <code className="telemetry-num text-[#F4F6F8]">BeamNG/mods</code> ou{' '}
                      <code className="telemetry-num text-[#F4F6F8]">Resources/Client</code>. Clica
                      em <strong className="text-[#F4F6F8]">Instalar Japan Car Pack</strong> acima
                      ou importa qualquer ficheiro{' '}
                      <code className="telemetry-num text-[#F4F6F8]">.zip</code> de carros.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {installedCarPacks.map((pack) => {
                        const isRemovingThis = removingCarPackZip === pack.zipName;
                        const sampleVehicles = (pack.vehicles || []).slice(0, 5);
                        const totalPackCars = Math.max(
                          pack.vehicleCount || 0,
                          pack.vehicles?.length || 0
                        );
                        const extraVehicles = Math.max(0, totalPackCars - sampleVehicles.length);

                        return (
                          <div
                            key={pack.id || pack.zipName}
                            className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0F1218] p-3.5 transition-colors hover:border-white/[0.16]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-bold text-[#F4F6F8]">
                                  {pack.title}
                                </span>
                                {pack.isJapanCarPack && (
                                  <span className="rounded border border-[#E11D48]/35 bg-[#E11D48]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#FB7185]">
                                    Japan Pack
                                  </span>
                                )}
                                <span className="telemetry-num rounded border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[10px] font-semibold text-[#F4F6F8]">
                                  {totalPackCars} {totalPackCars === 1 ? 'carro' : 'carros'}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                    pack.inBeamngMods ? 'text-[#10B981]' : 'text-[#F59E0B]'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      pack.inBeamngMods ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                                    }`}
                                  />
                                  <span>Mods</span>
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                    pack.inServerClient ? 'text-[#10B981]' : 'text-[#F59E0B]'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      pack.inServerClient ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                                    }`}
                                  />
                                  <span>Servidor BeamMP</span>
                                </span>
                              </div>

                              <div className="telemetry-num mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#64748B]">
                                <span className="truncate">{pack.zipName}</span>
                                <span>·</span>
                                <span>{formatSizeMb(pack.sizeBytes)}</span>
                              </div>

                              {sampleVehicles.length > 0 && (
                                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                  {sampleVehicles.map((veh) => (
                                    <span
                                      key={`${pack.zipName}-${veh.key}`}
                                      className="rounded-md border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1]"
                                    >
                                      {formatVehicleDisplayName(veh.brand, veh.name, veh.key)}
                                    </span>
                                  ))}
                                  {extraVehicles > 0 && (
                                    <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                                      +{extraVehicles}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={removingCarPackZip !== null || isCarPackBusy}
                              onClick={() => void handleRemoveCarPack(pack.zipName)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {isRemovingThis ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span>{isRemovingThis ? 'A remover...' : 'Remover'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {/* ================================================================= */}
          {/* TAB 4: SERVIDOR BEAMMP                                            */}
          {/* ================================================================= */}
          {activeTab === 'server' && (
            <>
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-[#E11D48]" />
                  <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                    Identidade do Servidor BeamMP
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Estes parâmetros são escritos automaticamente em{' '}
                  <code className="telemetry-num text-[#F4F6F8]">ServerConfig.toml</code> ao
                  iniciar a sala.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]">
                      Nome da Sala
                    </label>
                    <input
                      type="text"
                      value={serverDraft.name}
                      onChange={(e) => setServerDraft((p) => ({ ...p, name: e.target.value }))}
                      placeholder="NoHesi PT · Autoestrada"
                      className="w-full rounded-lg border border-white/[0.08] bg-[#090B0E] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]">
                      Descrição
                    </label>
                    <input
                      type="text"
                      value={serverDraft.description}
                      onChange={(e) =>
                        setServerDraft((p) => ({ ...p, description: e.target.value }))
                      }
                      placeholder="Tráfego denso & Leaderboard NoHesi"
                      className="w-full rounded-lg border border-white/[0.08] bg-[#090B0E] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                    />
                  </div>

                  {/* Port / MaxPlayers / MaxCars */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]">
                        Porta
                      </label>
                      <input
                        type="number"
                        min={1024}
                        max={65535}
                        value={serverDraft.port}
                        onChange={(e) =>
                          setServerDraft((p) => ({ ...p, port: Number(e.target.value) }))
                        }
                        className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#090B0E] px-3 py-2 text-xs text-[#F4F6F8] outline-none focus:border-white/30"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]">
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
                        className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#090B0E] px-3 py-2 text-xs text-[#F4F6F8] outline-none focus:border-white/30"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]">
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
                        className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#090B0E] px-3 py-2 text-xs text-[#F4F6F8] outline-none focus:border-white/30"
                      />
                    </div>
                  </div>

                  {/* Private / Public + Debug Toggles */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-2.5">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F6F8]">
                          <Shield className="h-3.5 w-3.5 text-[#94A3B8]" />
                          <span>{serverDraft.isPrivate ? 'Privado' : 'Público'}</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#64748B]">
                          {serverDraft.isPrivate ? 'Só Direct Connect' : 'Listado no BeamMP'}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={serverDraft.isPrivate}
                        ariaLabel="Servidor Privado"
                        onChange={() =>
                          setServerDraft((p) => ({ ...p, isPrivate: !p.isPrivate }))
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3.5 py-2.5">
                      <div>
                        <div className="text-xs font-bold text-[#F4F6F8]">
                          Debug: {serverDraft.debug ? 'ON' : 'OFF'}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#64748B]">
                          Logs de diagnóstico
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={serverDraft.debug}
                        ariaLabel="Logs Debug"
                        onChange={() => setServerDraft((p) => ({ ...p, debug: !p.debug }))}
                      />
                    </div>
                  </div>

                  {/* AuthKey */}
                  <div className="md:col-span-2">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F6F8]">
                        <KeyRound className="h-3.5 w-3.5 text-[#E11D48]" />
                        <span>BeamMP AuthKey (Keymaster)</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            serverDraft.authKey.trim()
                              ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                              : 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              serverDraft.authKey.trim() ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                            }`}
                          />
                          <span>{serverDraft.authKey.trim() ? 'Definida' : 'Em falta'}</span>
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => openExternalUrl('https://keymaster.beammp.com/')}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#94A3B8] transition-colors hover:text-[#F4F6F8]"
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
                        className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#090B0E] py-2 pr-10 pl-3 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAuthKey((v) => !v)}
                        aria-label={showAuthKey ? 'Ocultar AuthKey' : 'Mostrar AuthKey'}
                        className="absolute right-2 rounded p-1 text-[#94A3B8] transition-colors hover:bg-[#141821] hover:text-[#F4F6F8]"
                      >
                        {showAuthKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Admins da Sala (Spawns) */}
                  <div className="md:col-span-2">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="server-admin-players"
                        className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F6F8]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                        <span>Admins da Sala (Spawns)</span>
                        <span className="rounded-full border border-white/[0.1] bg-[#141821] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                          Opcional
                        </span>
                        {(nohesiDraft.adminPlayers?.length ?? 0) > 0 && (
                          <span className="telemetry-num rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                            {nohesiDraft.adminPlayers?.length} / 16
                          </span>
                        )}
                      </label>
                      <span className="text-[11px] text-[#64748B]">
                        Separados por vírgula (ex: HostNick, Amigo1)
                      </span>
                    </div>

                    <input
                      id="server-admin-players"
                      type="text"
                      value={adminPlayersText}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setAdminPlayersText(raw);
                        setNohesiDraft((p) => ({
                          ...p,
                          adminPlayers: parseAdminPlayersInput(raw),
                        }));
                      }}
                      placeholder="Nomes BeamMP autorizados para /setspawn e guardar spawns (vazio = só consola/host)"
                      className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#090B0E] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#64748B] outline-none focus:border-white/30"
                    />
                    <p className="mt-1 text-[11px] text-[#94A3B8]">
                      Jogadores nesta lista podem usar{' '}
                      <code className="telemetry-num text-[#F4F6F8]">/setspawn</code> e guardar
                      novas zonas de encontro no servidor.
                    </p>
                  </div>
                </div>
              </section>

              {/* Rede & UPnP Card */}
              <section className="rounded-xl border border-white/[0.08] bg-[#0F1218] p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Router className="h-4 w-4 text-[#F4F6F8]" />
                      <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                        Porta UPnP &amp; Firewall do Windows
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          networkStatus.upnpStatus === 'mapped'
                            ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                            : 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            networkStatus.upnpStatus === 'mapped'
                              ? 'bg-[#10B981]'
                              : 'bg-[#F59E0B]'
                          }`}
                        />
                        <span>{networkStatus.bestMethodLabel || 'Rede Local (LAN)'}</span>
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Endereço ativo:{' '}
                      <span className="telemetry-num font-semibold text-[#F4F6F8]">
                        {networkStatus.bestAddress}
                      </span>
                      {networkStatus.upnpMessage ? ` · ${networkStatus.upnpMessage}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={upnpBusy}
                      onClick={() => setupUpnp(false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
                    >
                      {upnpBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Router className="h-3.5 w-3.5 text-[#94A3B8]" />
                      )}
                      <span>
                        {upnpBusy
                          ? 'A abrir UPnP...'
                          : networkStatus.upnpStatus === 'mapped'
                            ? 'UPnP Ativo (Re-testar)'
                            : 'Abrir Porta (UPnP)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={firewallBusy}
                      onClick={() => openFirewall()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#141821] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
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
                  </div>
                </div>
              </section>
            </>
          )}
      </div>
    </div>
  );
};
