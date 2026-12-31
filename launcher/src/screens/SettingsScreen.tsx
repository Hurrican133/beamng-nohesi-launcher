import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  HardDrive,
  KeyRound,
  Layers,
  Loader2,
  Monitor,
  RefreshCw,
  RotateCcw,
  Router,
  Save,
  Server,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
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
  TrafficAiStyle,
} from '../types/ipc';
import { useAppStore, type SettingsSubTab } from '../store/useAppStore';
import {
  detectActivePreset,
  GAMEPLAY_PRESETS,
  getGameplayPreset,
  getGfxBackendShortLabel,
  getPerfProfileLabel,
  GFX_BACKENDS,
  LOCAL_TRAFFIC_CAP_OPTIONS,
  PERF_PROFILES,
  TARGET_FPS_OPTIONS,
} from '../constants/presets';

interface SettingsTabDef {
  id: SettingsSubTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}

const SETTINGS_TABS: SettingsTabDef[] = [
  { id: 'performance', label: 'Performance & PC', Icon: Cpu },
  { id: 'traffic', label: 'Tráfego & Regras', Icon: Gauge },
  { id: 'server', label: 'Servidor BeamMP', Icon: Server },
];

const TRAFFIC_AI_STYLES: ReadonlyArray<{
  value: TrafficAiStyle;
  title: string;
  desc: string;
}> = [
  {
    value: 'realistic',
    title: 'Realista',
    desc: 'Respeita faixas, distâncias e travagens naturais',
  },
  {
    value: 'highway_flow',
    title: 'Autoestrada',
    desc: 'Fluxo contínuo em faixas rápidas e lentas (NoHesi)',
  },
  {
    value: 'aggressive',
    title: 'Agressivo',
    desc: 'Mudanças de faixa rápidas e menos margem de erro',
  },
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
        : 'border-white/[0.14] bg-[#131923]'
    }`}
  >
    <span
      className={`block h-3.5 w-3.5 rounded-full transition-transform ${
        checked
          ? danger
            ? 'translate-x-5 bg-white'
            : 'translate-x-5 bg-[#07090D]'
          : 'translate-x-0.5 bg-[#94A3B8]'
      }`}
    />
  </button>
);

export const SettingsScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const networkStatus = useAppStore((s) => s.networkStatus);
  const upnpBusy = useAppStore((s) => s.upnpBusy);
  const firewallBusy = useAppStore((s) => s.firewallBusy);
  const savingPerf = useAppStore((s) => s.savingPerf);
  const isBusy = useAppStore((s) => s.isBusy);

  const activeTab = useAppStore((s) => s.settingsSubTab);
  const setActiveTab = useAppStore((s) => s.setSettingsSubTab);
  const setActiveTabGlobal = useAppStore((s) => s.setActiveTab);
  const saveAllSettings = useAppStore((s) => s.saveAllSettings);
  const saveLocalPerformance = useAppStore((s) => s.saveLocalPerformance);
  const setupUpnp = useAppStore((s) => s.setupUpnp);
  const openFirewall = useAppStore((s) => s.openFirewall);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const addToast = useAppStore((s) => s.addToast);

  const [nohesiDraft, setNohesiDraft] = useState<NoHesiSettings>(config.nohesiSettings);
  const [serverDraft, setServerDraft] = useState<ServerConfig>(config.serverConfig);
  const [perfDraft, setPerfDraft] = useState<LocalPerformanceSettings>(config.localPerformance);
  const [portText, setPortText] = useState<string>(String(config.serverConfig.port));
  const [maxPlayersText, setMaxPlayersText] = useState<string>(
    String(config.serverConfig.maxPlayers)
  );
  const [maxCarsText, setMaxCarsText] = useState<string>(String(config.serverConfig.maxCars));
  const [adminPlayersText, setAdminPlayersText] = useState<string>(() =>
    formatAdminPlayersInput(config.nohesiSettings.adminPlayers)
  );
  const [showAuthKey, setShowAuthKey] = useState(false);

  const authKeyGroupRef = useRef<HTMLDivElement | null>(null);
  const lastSyncedNohesiRef = useRef<string>(JSON.stringify(config.nohesiSettings));
  const lastSyncedServerRef = useRef<string>(JSON.stringify(config.serverConfig));
  const lastSyncedPerfRef = useRef<string>(JSON.stringify(config.localPerformance));

  const nohesiDraftRef = useRef(nohesiDraft);
  nohesiDraftRef.current = nohesiDraft;
  const serverDraftRef = useRef(serverDraft);
  serverDraftRef.current = serverDraft;
  const perfDraftRef = useRef(perfDraft);
  perfDraftRef.current = perfDraft;

  useEffect(() => {
    if (!showAuthKey) return;
    const timer = window.setTimeout(() => {
      setShowAuthKey(false);
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [showAuthKey]);

  const [hardwareInfo, setHardwareInfo] = useState<HardwareInfo | null>(null);
  const [loadingHardware, setLoadingHardware] = useState(false);
  const [backupStatus, setBackupStatus] = useState<PerfBackupStatus | null>(null);
  const [applyingPreLaunch, setApplyingPreLaunch] = useState(false);
  const [restoringGraphics, setRestoringGraphics] = useState(false);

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
    } else {
      // Keep non-Settings fields fresh even while user has unsaved edits on SettingsScreen
      setNohesiDraft((prev) => ({
        ...prev,
        mapId: config.nohesiSettings.mapId,
        customMapPath: config.nohesiSettings.customMapPath,
        starterVehicleEnabled: config.nohesiSettings.starterVehicleEnabled,
        starterVehicleModel: config.nohesiSettings.starterVehicleModel,
        starterVehicleConfig: config.nohesiSettings.starterVehicleConfig,
        activeSpawnZoneId: config.nohesiSettings.activeSpawnZoneId,
      }));
    }
  }, [config.nohesiSettings]);

  useEffect(() => {
    const serialized = JSON.stringify(config.serverConfig);
    if (serialized === lastSyncedServerRef.current) return;
    const isDraftDirty = JSON.stringify(serverDraftRef.current) !== lastSyncedServerRef.current;
    lastSyncedServerRef.current = serialized;
    if (!isDraftDirty) {
      setServerDraft(config.serverConfig);
      setPortText(String(config.serverConfig.port));
      setMaxPlayersText(String(config.serverConfig.maxPlayers));
      setMaxCarsText(String(config.serverConfig.maxCars));
    } else {
      setServerDraft((prev) => ({
        ...prev,
        map: config.serverConfig.map,
      }));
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

  const draftPresetId = useMemo(() => detectActivePreset(nohesiDraft), [nohesiDraft]);

  const isDirty =
    JSON.stringify(nohesiDraft) !== JSON.stringify(config.nohesiSettings) ||
    JSON.stringify(serverDraft) !== JSON.stringify(config.serverConfig) ||
    portText !== String(config.serverConfig.port) ||
    maxPlayersText !== String(config.serverConfig.maxPlayers) ||
    maxCarsText !== String(config.serverConfig.maxCars);

  const isPerfDirty =
    JSON.stringify(perfDraft) !== JSON.stringify(config.localPerformance);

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
    setPortText(String(config.serverConfig.port));
    setMaxPlayersText(String(config.serverConfig.maxPlayers));
    setMaxCarsText(String(config.serverConfig.maxCars));
    setAdminPlayersText(formatAdminPlayersInput(config.nohesiSettings.adminPlayers));
  };

  const handleSave = async (syncAfter: boolean) => {
    const liveNoHesi = useAppStore.getState().config.nohesiSettings;
    const normalizedNearMiss = Math.max(
      nohesiDraft.nearMissDistanceM,
      nohesiDraft.closeCallDistanceM + 0.3
    );
    const cleanedNoHesi: NoHesiSettings = {
      ...nohesiDraft,
      // Never overwrite non-Settings fields (map / starter vehicle / spawn) from stale draft
      mapId: liveNoHesi.mapId,
      customMapPath: liveNoHesi.customMapPath,
      starterVehicleEnabled: liveNoHesi.starterVehicleEnabled,
      starterVehicleModel: liveNoHesi.starterVehicleModel.trim() || 'etkc',
      starterVehicleConfig: liveNoHesi.starterVehicleConfig.trim(),
      activeSpawnZoneId: liveNoHesi.activeSpawnZoneId || 'default',
      nearMissDistanceM: Number(normalizedNearMiss.toFixed(1)),
      presetId: detectActivePreset(nohesiDraft),
      adminPlayers: parseAdminPlayersInput(adminPlayersText),
    };
    const parsedPort = portText.trim() === '' ? serverDraft.port : Number(portText);
    const parsedMaxPlayers =
      maxPlayersText.trim() === '' ? serverDraft.maxPlayers : Number(maxPlayersText);
    const parsedMaxCars = maxCarsText.trim() === '' ? serverDraft.maxCars : Number(maxCarsText);
    const cleanedServer: ServerConfig = {
      ...serverDraft,
      port: Math.min(65535, Math.max(1024, Math.round(Number.isFinite(parsedPort) ? parsedPort : 30814))),
      maxPlayers: Math.min(
        64,
        Math.max(1, Math.round(Number.isFinite(parsedMaxPlayers) ? parsedMaxPlayers : 10))
      ),
      maxCars: Math.min(
        100,
        Math.max(1, Math.round(Number.isFinite(parsedMaxCars) ? parsedMaxCars : 20))
      ),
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
      setPortText(String(latestConfig.serverConfig.port));
      setMaxPlayersText(String(latestConfig.serverConfig.maxPlayers));
      setMaxCarsText(String(latestConfig.serverConfig.maxCars));
      setAdminPlayersText(formatAdminPlayersInput(latestConfig.nohesiSettings.adminPlayers));
    }
  };

  return (
    <div className="screen-enter flex flex-1 flex-col gap-5">
      {/* Header + 3-Tab Bar + Persistent Save CTA */}
      <header className="sticky top-0 z-10 -mx-1 -mt-6 border-b border-white/[0.08] bg-[#07090D] px-1 pt-5 pb-4">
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
                Otimização de hardware, regras de tráfego NoHesi e identidade do servidor BeamMP.
              </p>
            </div>

            {/* Persistent Top-Right Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {(isDirty || isPerfDirty) && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-2 text-xs font-medium text-[#94A3B8] transition-colors hover:border-white/[0.16] hover:text-[#F4F6F8]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Repor</span>
                </button>
              )}

              <button
                type="button"
                disabled={isBusy.saving || isBusy.syncing}
                onClick={() => handleSave(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3.5 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] hover:bg-[#191E2A] disabled:opacity-45"
              >
                <Save className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Guardar</span>
              </button>

              <button
                type="button"
                disabled={isBusy.saving || isBusy.syncing}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy.syncing ? 'animate-spin' : ''}`} />
                <span>{isBusy.syncing ? 'A sincronizar...' : 'Guardar & Sincronizar'}</span>
              </button>
            </div>
          </div>

          {/* Streamlined 3-Tab Horizontal Bar + Conteúdo Quick Link */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav
              aria-label="Secções de Definições"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-[#0D1117] p-1"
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
                        ? 'bg-[#131923] text-[#F4F6F8] ring-1 ring-white/[0.14]'
                        : 'text-[#94A3B8] hover:text-[#F4F6F8]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${isActive ? 'text-[#E11D48]' : 'text-[#8292A8]'}`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-3">
              {savingPerf && activeTab === 'performance' && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#F4F6F8]" />
                  <span>A guardar otimização local...</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setActiveTabGlobal('content')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0D1117] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:border-white/[0.2] hover:text-[#F4F6F8]"
              >
                <Layers className="h-3.5 w-3.5 text-[#E11D48]" />
                <span>Mapas &amp; Car Packs</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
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
            <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#131923] text-[#F4F6F8]">
                    <Monitor className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold tracking-wider text-[#8292A8] uppercase">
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
                        <span className="text-[#8292A8]">/</span>
                        <span className="text-[#94A3B8]">
                          {hardwareInfo.cpuCores}C · {hardwareInfo.cpuThreads}T
                        </span>
                        <span className="text-[#8292A8]">/</span>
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-medium text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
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
            <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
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
                  <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2.5 py-1 text-[11px] font-medium text-[#F4F6F8]">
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
                          ? 'border-white/40 bg-[#131923]'
                          : 'border-white/[0.08] bg-[#07090D] hover:border-white/[0.16] hover:bg-[#131923]/60'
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
                                  : 'border-white/[0.08] bg-[#131923] text-[#94A3B8]'
                            }`}
                          >
                            {isHwRecommended ? 'Ideal p/ teu PC' : prof.badge}
                          </span>

                          {selected && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#07090D]">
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
              {/* Left: Target FPS + Renderer + Monitor + Adaptive FPS */}
              <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                      Alvo de FPS
                    </span>
                    <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 text-xs font-semibold text-[#F4F6F8]">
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
                              ? 'border-white bg-white text-[#07090D]'
                              : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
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
                    DirectX 12 e Vulkan ativam Texture Streaming + FSR 3 no BeamNG v0.41 (DX12 é o
                    mais seguro em GPUs de 4 GB VRAM).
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
                              ? 'border-white/40 bg-[#131923] text-[#F4F6F8]'
                              : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                          }`}
                        >
                          <span className="text-xs font-semibold">{bk.label}</span>
                          <span className="telemetry-num shrink-0 text-[10px] text-[#8292A8]">
                            {bk.id === 'auto' ? 'Auto' : bk.flagHint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Monitor Selector */}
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
                          ? 'border-white bg-white text-[#07090D]'
                          : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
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
                          ? 'border-white bg-white text-[#07090D]'
                          : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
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
                              ? 'border-white bg-white text-[#07090D]'
                              : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                          }`}
                        >
                          {disp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-3">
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
              <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
                <div className="rounded-lg border border-white/[0.08] bg-[#07090D] p-4">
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
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:opacity-45"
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
                          : 'border-white/[0.08] bg-[#131923] text-[#8292A8]'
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
                              ? 'border-white bg-white text-[#07090D]'
                              : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                          }`}
                        >
                          {opt.value === 0 ? 'Auto' : opt.value}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-3">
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

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-3">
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
            <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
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
                <span className="text-[11px] text-[#8292A8]">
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
                            ? 'border-[#E11D48]/60 bg-[#131923]'
                            : 'border-white/40 bg-[#131923]'
                          : 'border-white/[0.08] bg-[#07090D] hover:border-white/[0.16] hover:bg-[#131923]/60'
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
                                : 'text-[#8292A8]'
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
                                : 'border-white/[0.08] bg-[#131923] text-[#94A3B8]'
                          }`}
                        >
                          {preset.tag}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[#94A3B8]">
                        {preset.description}
                      </p>

                      <div className="telemetry-num mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[10px] text-[#8292A8]">
                        <span>
                          {preset.values.trafficCount} carros · {preset.values.trafficSpeedKmh} km/h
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
              <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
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
                      <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 font-bold text-[#F4F6F8]">
                        {nohesiDraft.trafficCount} carros
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Densidade de Tráfego"
                      min={2}
                      max={24}
                      step={1}
                      value={nohesiDraft.trafficCount}
                      onChange={(e) =>
                        setNohesiDraft((p) => ({ ...p, trafficCount: Number(e.target.value) }))
                      }
                      className="nohesi-slider w-full"
                    />
                    <div className="telemetry-num mt-1 flex justify-between text-[10px] text-[#8292A8]">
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
                      <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 font-bold text-[#F4F6F8]">
                        {nohesiDraft.trafficSpeedKmh} km/h
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Velocidade Alvo do Tráfego"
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
                      className="nohesi-slider w-full"
                    />
                    <div className="telemetry-num mt-1 flex justify-between text-[10px] text-[#8292A8]">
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
                      aria-label="Agressividade ou Risco IA"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={nohesiDraft.trafficRisk}
                      onChange={(e) =>
                        setNohesiDraft((p) => ({ ...p, trafficRisk: Number(e.target.value) }))
                      }
                      className="nohesi-slider crimson w-full"
                    />
                    <div className="telemetry-num mt-1 flex justify-between text-[10px] text-[#8292A8]">
                      <span>0.10 (Calmo)</span>
                      <span>0.60 (Classic)</span>
                      <span>1.00 (Caótico)</span>
                    </div>
                  </div>

                  {/* AI Style */}
                  <div>
                    <div className="mb-2 text-xs font-semibold text-[#F4F6F8]">
                      Estilo de Condução IA
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {TRAFFIC_AI_STYLES.map((opt) => {
                        const active = nohesiDraft.trafficAiStyle === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setNohesiDraft((p) => ({ ...p, trafficAiStyle: opt.value }))
                            }
                            className={`rounded-lg border p-2.5 text-left transition-colors ${
                              active
                                ? 'border-white/40 bg-[#131923] text-[#F4F6F8]'
                                : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16]'
                            }`}
                          >
                            <div className="text-xs font-bold text-[#F4F6F8]">{opt.title}</div>
                            <div className="mt-0.5 text-[10px] leading-snug text-[#94A3B8]">
                              {opt.desc}
                            </div>
                          </button>
                        );
                      })}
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
                                ? 'border-white/40 bg-[#131923] text-[#F4F6F8]'
                                : 'border-white/[0.08] bg-[#07090D] text-[#94A3B8] hover:border-white/[0.16]'
                            }`}
                          >
                            <div className="text-xs font-bold text-[#F4F6F8]">{opt.title}</div>
                            <div className="mt-0.5 text-[11px] text-[#94A3B8]">{opt.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fleet, Signals, Police & Smart AI Toggles */}
                  <div className="space-y-2 border-t border-white/[0.08] pt-4">
                    {[
                      {
                        key: 'modernTrafficFleet' as const,
                        title: 'Frota Moderna de Tráfego',
                        desc: 'Prioriza carros modernos e limpos (sem camiões lentos ou sucata).',
                      },
                      {
                        key: 'trafficSignalsAndLights' as const,
                        title: 'Piscas, Faróis & Sinais Realistas',
                        desc: 'IA liga faróis, piscas ao mudar de faixa e respeita sinais.',
                      },
                      {
                        key: 'trafficPoliceEnabled' as const,
                        title: 'Polícia IA no Tráfego',
                        desc: 'Adiciona patrulhas policiais que perseguem excessos de velocidade.',
                      },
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
                          className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-2.5"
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
              <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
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
                      <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 font-bold text-[#F4F6F8]">
                        {nohesiDraft.minScoreSpeedKmh} km/h
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Velocidade Mínima para Pontuar"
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
                      className="nohesi-slider w-full"
                    />
                  </div>

                  {/* Near Miss Distance */}
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F4F6F8]">Distância Near-Miss</span>
                      <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 font-bold text-[#F4F6F8]">
                        {nohesiDraft.nearMissDistanceM.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Distância Near-Miss"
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
                      className="nohesi-slider w-full"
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
                      aria-label="Distância Close-Call"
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
                      className="nohesi-slider crimson w-full"
                    />
                  </div>

                  {/* Combo Decay */}
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F4F6F8]">
                        Tempo de Decay do Combo
                      </span>
                      <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 font-bold text-[#F4F6F8]">
                        {nohesiDraft.multiplierDecaySec.toFixed(1)} seg
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Tempo de Decay do Combo"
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
                      className="nohesi-slider w-full"
                    />
                  </div>

                  {/* Crash Resets Combo Toggle */}
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-3">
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
                  <div className="rounded-lg border border-white/[0.08] bg-[#07090D] p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#94A3B8]">
                      <Gauge className="h-3.5 w-3.5 text-[#E11D48]" />
                      <span>Multiplicadores ativos na pista</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                      <span className="rounded-md border border-white/[0.08] bg-[#131923] px-2 py-1 text-[#F4F6F8]">
                        Near Miss
                      </span>
                      <span className="rounded-md border border-[#E11D48]/35 bg-[#E11D48]/10 px-2 py-1 text-[#FB7185]">
                        Close Call
                      </span>
                      <span className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-1 text-[#F59E0B]">
                        Wrong-Way
                      </span>
                      <span className="rounded-md border border-white/[0.08] bg-[#131923] px-2 py-1 text-[#94A3B8]">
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
        {/* TAB 3: SERVIDOR BEAMMP                                            */}
        {/* ================================================================= */}
        {activeTab === 'server' && (
          <>
            <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#E11D48]" />
                <h2 className="text-xs font-bold tracking-wider text-[#F4F6F8] uppercase">
                  Identidade do Servidor BeamMP
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Estes parâmetros são escritos automaticamente em{' '}
                <code className="telemetry-num text-[#F4F6F8]">ServerConfig.toml</code> ao iniciar a
                sala.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-server-name"
                    className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]"
                  >
                    Nome da Sala
                  </label>
                  <input
                    id="settings-server-name"
                    type="text"
                    value={serverDraft.name}
                    onChange={(e) => setServerDraft((p) => ({ ...p, name: e.target.value }))}
                    placeholder="NoHesi PT · Autoestrada"
                    className="w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-server-description"
                    className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]"
                  >
                    Descrição
                  </label>
                  <input
                    id="settings-server-description"
                    type="text"
                    value={serverDraft.description}
                    onChange={(e) =>
                      setServerDraft((p) => ({ ...p, description: e.target.value }))
                    }
                    placeholder="Tráfego denso & Leaderboard NoHesi"
                    className="w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
                  />
                </div>

                {/* Port / MaxPlayers / MaxCars */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="settings-server-port"
                      className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]"
                    >
                      Porta
                    </label>
                    <input
                      id="settings-server-port"
                      type="number"
                      min={1024}
                      max={65535}
                      value={portText}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setPortText(raw);
                        if (raw.trim() !== '') {
                          const num = Number(raw);
                          if (Number.isFinite(num)) {
                            setServerDraft((p) => ({ ...p, port: Math.round(num) }));
                          }
                        }
                      }}
                      onBlur={() => {
                        const raw = portText.trim();
                        const num = raw === '' ? config.serverConfig.port || 30814 : Number(raw);
                        const clamped = Math.min(
                          65535,
                          Math.max(1024, Math.round(Number.isFinite(num) ? num : 30814))
                        );
                        setPortText(String(clamped));
                        setServerDraft((p) => ({ ...p, port: clamped }));
                      }}
                      className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] outline-none focus:border-white/30"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-server-maxplayers"
                      className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]"
                    >
                      Max Jogadores
                    </label>
                    <input
                      id="settings-server-maxplayers"
                      type="number"
                      min={1}
                      max={64}
                      value={maxPlayersText}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setMaxPlayersText(raw);
                        if (raw.trim() !== '') {
                          const num = Number(raw);
                          if (Number.isFinite(num)) {
                            setServerDraft((p) => ({ ...p, maxPlayers: Math.round(num) }));
                          }
                        }
                      }}
                      onBlur={() => {
                        const raw = maxPlayersText.trim();
                        const num =
                          raw === '' ? config.serverConfig.maxPlayers || 10 : Number(raw);
                        const clamped = Math.min(
                          64,
                          Math.max(1, Math.round(Number.isFinite(num) ? num : 10))
                        );
                        setMaxPlayersText(String(clamped));
                        setServerDraft((p) => ({ ...p, maxPlayers: clamped }));
                      }}
                      className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] outline-none focus:border-white/30"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-server-maxcars"
                      className="mb-1.5 block text-xs font-semibold text-[#F4F6F8]"
                    >
                      Max Carros
                    </label>
                    <input
                      id="settings-server-maxcars"
                      type="number"
                      min={1}
                      max={100}
                      value={maxCarsText}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setMaxCarsText(raw);
                        if (raw.trim() !== '') {
                          const num = Number(raw);
                          if (Number.isFinite(num)) {
                            setServerDraft((p) => ({ ...p, maxCars: Math.round(num) }));
                          }
                        }
                      }}
                      onBlur={() => {
                        const raw = maxCarsText.trim();
                        const num = raw === '' ? config.serverConfig.maxCars || 20 : Number(raw);
                        const clamped = Math.min(
                          100,
                          Math.max(1, Math.round(Number.isFinite(num) ? num : 20))
                        );
                        setMaxCarsText(String(clamped));
                        setServerDraft((p) => ({ ...p, maxCars: clamped }));
                      }}
                      className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] outline-none focus:border-white/30"
                    />
                  </div>
                </div>

                {/* Private / Public + Debug Toggles */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-2.5">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F6F8]">
                        <Shield className="h-3.5 w-3.5 text-[#94A3B8]" />
                        <span>{serverDraft.isPrivate ? 'Privado' : 'Público'}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#8292A8]">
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

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#07090D] px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-[#F4F6F8]">
                        Debug: {serverDraft.debug ? 'ON' : 'OFF'}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#8292A8]">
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
                    <label
                      htmlFor="settings-server-authkey"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F6F8]"
                    >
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

                  <div
                    ref={authKeyGroupRef}
                    onBlur={(e) => {
                      if (!authKeyGroupRef.current?.contains(e.relatedTarget as Node | null)) {
                        setShowAuthKey(false);
                      }
                    }}
                    className="relative flex items-center"
                  >
                    <input
                      id="settings-server-authkey"
                      type={showAuthKey ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      value={serverDraft.authKey}
                      onChange={(e) => setServerDraft((p) => ({ ...p, authKey: e.target.value }))}
                      placeholder="Cola aqui a tua AuthKey gerada em keymaster.beammp.com"
                      className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] py-2 pr-10 pl-3 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthKey((v) => !v)}
                      aria-label={showAuthKey ? 'Ocultar AuthKey' : 'Mostrar AuthKey'}
                      className="absolute right-2 rounded p-1 text-[#94A3B8] transition-colors hover:bg-[#131923] hover:text-[#F4F6F8]"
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
                      <span className="rounded-full border border-white/[0.1] bg-[#131923] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                        Opcional
                      </span>
                      {(nohesiDraft.adminPlayers?.length ?? 0) > 0 && (
                        <span className="telemetry-num rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                          {nohesiDraft.adminPlayers?.length} / 16
                        </span>
                      )}
                    </label>
                    <span className="text-[11px] text-[#8292A8]">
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
                    className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
                  />
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    Jogadores nesta lista podem usar{' '}
                    <code className="telemetry-num text-[#F4F6F8]">/setspawn</code> e guardar novas
                    zonas de encontro no servidor.
                  </p>
                </div>
              </div>
            </section>

            {/* Rede & UPnP Card */}
            <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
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
                          networkStatus.upnpStatus === 'mapped' ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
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
                      {networkStatus.firewallRuleAdded ? 'Firewall Liberada' : 'Liberar Firewall'}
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
