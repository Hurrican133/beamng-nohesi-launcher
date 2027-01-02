import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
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
  Search,
  Server,
  Shield,
  ShieldCheck,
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
    desc: 'Respeita faixas, distâncias e travagens naturais.',
  },
  {
    value: 'highway_flow',
    title: 'Autoestrada',
    desc: 'Fluxo contínuo em faixas rápidas e lentas (NoHesi).',
  },
  {
    value: 'aggressive',
    title: 'Agressivo',
    desc: 'Mudanças de faixa rápidas e menos margem de erro.',
  },
];

const RENDERER_SHORT_PILLS: Record<GfxBackend, string> = {
  auto: 'Auto',
  d3d12: 'DX12',
  vulkan: 'Vulkan',
  dx11: 'DX11',
};

const QUICK_SEARCH_SUGGESTIONS = ['FPS', 'Vulkan', 'Polícia', 'AuthKey', 'Porta', 'Combo'];

function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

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
  id?: string;
  checked: boolean;
  disabled?: boolean;
  danger?: boolean;
  onChange: () => void;
  ariaLabel?: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  id,
  checked,
  disabled = false,
  danger = false,
  onChange,
  ariaLabel,
}) => (
  <button
    id={id}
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

interface SettingRowProps {
  label: string;
  description: React.ReactNode;
  htmlFor?: string;
  badge?: React.ReactNode;
  metaRight?: React.ReactNode;
  stacked?: boolean;
  children: React.ReactNode;
}

const SettingRow: React.FC<SettingRowProps> = ({
  label,
  description,
  htmlFor,
  badge,
  metaRight,
  stacked = false,
  children,
}) => {
  const titleNode = htmlFor ? (
    <label
      htmlFor={htmlFor}
      className="cursor-pointer text-[13px] font-medium text-white"
    >
      {label}
    </label>
  ) : (
    <span className="text-[13px] font-medium text-white">{label}</span>
  );

  if (stacked) {
    return (
      <div className="space-y-3 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {titleNode}
              {badge}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#8292A8]">{description}</p>
          </div>
          {metaRight && <div className="shrink-0">{metaRight}</div>}
        </div>
        <div>{children}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {titleNode}
          {badge}
        </div>
        <p className="mt-0.5 text-xs leading-relaxed text-[#8292A8]">{description}</p>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">{children}</div>
    </div>
  );
};

interface SliderControlProps {
  id: string;
  ariaLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  displayValue: string;
  crimson?: boolean;
  onChange: (value: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  id,
  ariaLabel,
  min,
  max,
  step,
  value,
  displayValue,
  crimson = false,
  onChange,
}) => (
  <div className="flex w-full items-center gap-3 sm:w-[276px] md:w-[308px]">
    <input
      id={id}
      type="range"
      aria-label={ariaLabel}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`nohesi-slider flex-1 ${crimson ? 'crimson' : ''}`}
    />
    <span
      className={`telemetry-num min-w-[76px] shrink-0 rounded-md border px-2.5 py-1 text-center text-xs font-semibold ${
        crimson
          ? 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FB7185]'
          : 'border-white/[0.08] bg-[#07090D] text-[#F4F6F8]'
      }`}
    >
      {displayValue}
    </span>
  </div>
);

interface AdvancedDisclosureProps {
  id: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const AdvancedDisclosure: React.FC<AdvancedDisclosureProps> = ({
  id,
  count,
  open,
  onToggle,
  children,
}) => {
  const triggerId = `${id}-trigger`;
  const panelId = `${id}-panel`;

  return (
    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1117]">
      <button
        id={triggerId}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#131923]/65"
      >
        <div className="flex items-center gap-2.5">
          <Sliders className="h-3.5 w-3.5 text-[#8292A8]" />
          <span className="text-[13px] font-medium text-[#F4F6F8]">Definições Avançadas</span>
          <span className="telemetry-num rounded-full border border-white/[0.08] bg-[#131923] px-2 py-0.5 text-[11px] font-medium text-[#8292A8]">
            {count} {count === 1 ? 'opção' : 'opções'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#8292A8]">
          <span>{open ? 'Ocultar' : 'Mostrar'}</span>
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-180 text-[#F4F6F8]' : ''}`}
          />
        </div>
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={triggerId}
          className="border-t border-white/[0.06]"
        >
          {children}
        </div>
      )}
    </section>
  );
};

interface SettingEntry {
  id: string;
  tab: SettingsSubTab;
  tier: 'essential' | 'advanced';
  subGroup?: 'traffic_ai' | 'scoring';
  title: string;
  description: string;
  keywords: string;
  render: (showAdvancedBadge: boolean) => React.ReactNode;
}

const AdvancedSearchBadge: React.FC = () => (
  <span className="rounded-md border border-white/[0.08] bg-[#131923] px-1.5 py-0.5 text-[10px] font-medium text-[#8292A8]">
    Avançado
  </span>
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

  const [searchQuery, setSearchQuery] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState<Record<SettingsSubTab, boolean>>({
    performance: false,
    traffic: false,
    server: false,
  });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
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
      port: Math.min(
        65535,
        Math.max(1024, Math.round(Number.isFinite(parsedPort) ? parsedPort : 30814))
      ),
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

  const currentBackend: GfxBackend =
    perfDraft.gfxBackend || (perfDraft.useVulkan ? 'vulkan' : 'auto');

  const selectedAiStyleDef =
    TRAFFIC_AI_STYLES.find((s) => s.value === nohesiDraft.trafficAiStyle) ?? TRAFFIC_AI_STYLES[1];

  const hardwareCompactSummary = hardwareInfo
    ? `${hardwareInfo.gpuName}${
        hardwareInfo.gpuVramMB > 0
          ? ` (${
              hardwareInfo.gpuVramMB >= 1024
                ? `${Math.round(hardwareInfo.gpuVramMB / 1024)} GB VRAM`
                : `${hardwareInfo.gpuVramMB} MB VRAM`
            })`
          : ''
      } · ${hardwareInfo.cpuCores}C/${hardwareInfo.cpuThreads}T · ${hardwareInfo.ramGB} GB RAM`
    : loadingHardware
      ? 'A detetar GPU, VRAM, CPU e RAM do sistema...'
      : 'Deteção automática ativa ao executar no Launcher Electron.';

  // Declarative catalog of all settings across all 3 tabs — powers both clean tab views & instant cross-tab search
  const settingEntries: SettingEntry[] = [
    // =========================================================================
    // TAB 1: PERFORMANCE & PC — ESSENCIAL
    // =========================================================================
    {
      id: 'perf-hardware',
      tab: 'performance',
      tier: 'essential',
      title: 'Hardware Detetado (PC Local)',
      description: hardwareCompactSummary,
      keywords: 'hardware pc gpu vram cpu ram detetar re-detetar backup restaurar graficos',
      render: () => (
        <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#131923] text-[#F4F6F8]">
              <Monitor className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold tracking-wider text-[#8292A8] uppercase">
                  PC Local
                </span>
                {hardwareInfo && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                    <span>
                      Recomendado: {getPerfProfileLabel(hardwareInfo.recommendedProfile)} ·{' '}
                      {getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}
                    </span>
                  </span>
                )}
                {backupStatus?.hasBackup && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2 py-0.5 text-[10px] font-medium text-[#F59E0B]">
                    <HardDrive className="h-3 w-3" />
                    <span>
                      Backup ativo
                      {backupStatus.activeProfile
                        ? ` (${getPerfProfileLabel(backupStatus.activeProfile)})`
                        : ''}
                    </span>
                  </span>
                )}
              </div>
              <p className="telemetry-num mt-1 truncate text-xs font-medium text-[#F4F6F8]">
                {hardwareCompactSummary}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {backupStatus?.hasBackup && (
              <button
                type="button"
                disabled={restoringGraphics || applyingPreLaunch}
                onClick={() => void handleRestoreGraphicsBackup()}
                title="Repor settings.json e cloud/settings.json originais do BeamNG"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3 py-1.5 text-xs font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20 disabled:opacity-45"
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
            )}

            <button
              type="button"
              disabled={loadingHardware}
              onClick={() => void loadPerfDiagnostics()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-medium text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#8292A8] ${loadingHardware ? 'animate-spin' : ''}`}
              />
              <span>Re-detetar PC</span>
            </button>
          </div>
        </div>
      ),
    },
    {
      id: 'perf-profile',
      tab: 'performance',
      tier: 'essential',
      title: 'Perfil de Performance',
      description:
        'Otimiza gráficos localmente para Shutoko C1 e autoestradas sem afetar outros jogadores.',
      keywords: 'perfil performance qualidade equilibrado 70 fps ultra auto graficos gtx 1650 fsr',
      render: () => (
        <SettingRow
          stacked
          label="Perfil de Performance"
          description="Otimiza gráficos localmente para Shutoko C1 e autoestradas sem afetar outros jogadores."
          metaRight={
            perfDraft.perfProfile === 'auto' && hardwareInfo ? (
              <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2.5 py-1 text-[11px] font-medium text-[#F4F6F8]">
                Auto → {getPerfProfileLabel(hardwareInfo.recommendedProfile)}
              </span>
            ) : undefined
          }
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {PERF_PROFILES.map((prof) => {
              const selected = (perfDraft.perfProfile || 'auto') === prof.id;
              const isHwRecommended =
                prof.id !== 'auto' && hardwareInfo?.recommendedProfile === prof.id;

              return (
                <button
                  key={prof.id}
                  type="button"
                  disabled={savingPerf}
                  aria-pressed={selected}
                  onClick={() =>
                    void handleUpdatePerfImmediate({ perfProfile: prof.id as PerfProfileId })
                  }
                  className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors disabled:opacity-55 ${
                    selected
                      ? 'border-white/40 bg-[#131923]'
                      : 'border-white/[0.08] bg-[#07090D] hover:border-white/[0.16] hover:bg-[#131923]/55'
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
                              : 'border-white/[0.08] bg-[#131923] text-[#8292A8]'
                        }`}
                      >
                        {isHwRecommended ? 'Ideal p/ teu PC' : prof.badge}
                      </span>

                      {selected && (
                        <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white text-[#07090D]">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 text-[13px] font-semibold text-[#F4F6F8]">
                      {prof.title}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#8292A8]">
                      {prof.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'perf-target-fps',
      tab: 'performance',
      tier: 'essential',
      title: 'Alvo de FPS',
      description: 'Patamar de fluidez que o otimizador adaptativo mantém em tempo real.',
      keywords: 'fps alvo framerate frames 60 70 90 120 fluidez desempenho',
      render: () => (
        <SettingRow
          label="Alvo de FPS"
          description="Patamar de fluidez que o otimizador adaptativo mantém em tempo real."
        >
          <div
            role="group"
            aria-label="Alvo de FPS"
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#07090D] p-1"
          >
            {TARGET_FPS_OPTIONS.map((fpsVal) => {
              const active = perfDraft.targetFps === fpsVal;
              return (
                <button
                  key={fpsVal}
                  type="button"
                  disabled={savingPerf}
                  aria-pressed={active}
                  onClick={() => void handleUpdatePerfImmediate({ targetFps: fpsVal })}
                  className={`telemetry-num rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-white text-[#07090D]'
                      : 'text-[#8292A8] hover:text-[#F4F6F8]'
                  }`}
                >
                  {fpsVal}
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'perf-monitor',
      tab: 'performance',
      tier: 'essential',
      title: 'Monitor do Jogo',
      description: 'Escolhe em que ecrã o BeamNG abre (útil com múltiplos monitores).',
      keywords: 'monitor ecra display screen segundo monitor principal resolucao',
      render: () => (
        <SettingRow
          label="Monitor do Jogo"
          description="Escolhe em que ecrã o BeamNG abre (útil com múltiplos monitores)."
        >
          <div
            role="group"
            aria-label="Monitor do Jogo"
            className="flex flex-wrap items-center justify-end gap-1.5 sm:max-w-[440px]"
          >
            <button
              type="button"
              disabled={savingPerf}
              aria-pressed={!perfDraft.displayMonitor}
              onClick={() => void handleUpdatePerfImmediate({ displayMonitor: '' })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                !perfDraft.displayMonitor
                  ? 'border-white bg-white text-[#07090D]'
                  : 'border-white/[0.08] bg-[#07090D] text-[#8292A8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
              }`}
            >
              Auto
            </button>

            <button
              type="button"
              disabled={savingPerf}
              aria-pressed={perfDraft.displayMonitor === 'primary'}
              onClick={() => void handleUpdatePerfImmediate({ displayMonitor: 'primary' })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                perfDraft.displayMonitor === 'primary'
                  ? 'border-white bg-white text-[#07090D]'
                  : 'border-white/[0.08] bg-[#07090D] text-[#8292A8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
              }`}
            >
              Principal
            </button>

            {(hardwareInfo?.displays || []).map((disp) => {
              const active = perfDraft.displayMonitor === disp.id;
              return (
                <button
                  key={disp.id}
                  type="button"
                  disabled={savingPerf}
                  aria-pressed={active}
                  onClick={() => void handleUpdatePerfImmediate({ displayMonitor: disp.id })}
                  className={`telemetry-num rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'border-white bg-white text-[#07090D]'
                      : 'border-white/[0.08] bg-[#07090D] text-[#8292A8] hover:border-white/[0.16] hover:text-[#F4F6F8]'
                  }`}
                >
                  {disp.label}
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'perf-adaptive-fps',
      tab: 'performance',
      tier: 'essential',
      title: 'Modo Adaptativo Automático de FPS',
      description: 'Ajusta alcance de visão, sombras e FSR 3 automaticamente se FPS ou VRAM caírem.',
      keywords: 'adaptativo automatico fps vram sombras fsr visao dinamico',
      render: () => (
        <SettingRow
          htmlFor="setting-perf-adaptive"
          label="Modo Adaptativo Automático de FPS"
          description="Ajusta alcance de visão, sombras e FSR 3 automaticamente se FPS ou VRAM caírem."
        >
          <ToggleSwitch
            id="setting-perf-adaptive"
            checked={perfDraft.adaptiveFpsEnabled}
            disabled={savingPerf}
            ariaLabel="Modo Adaptativo Automático de FPS"
            onChange={() =>
              void handleUpdatePerfImmediate({
                adaptiveFpsEnabled: !perfDraft.adaptiveFpsEnabled,
              })
            }
          />
        </SettingRow>
      ),
    },

    // =========================================================================
    // TAB 1: PERFORMANCE & PC — AVANÇADO (5 OPÇÕES)
    // =========================================================================
    {
      id: 'perf-renderer',
      tab: 'performance',
      tier: 'advanced',
      title: 'Motor Gráfico (Renderer)',
      description: 'Auto escolhe DirectX 11 em GPUs ≤4 GB (mínimo D3D12 no BeamNG v0.41 é 5.5 GB) e DirectX 12 em 6 GB+.',
      keywords: 'motor grafico renderer directx dx12 d3d12 vulkan dx11 api vram texture streaming fsr',
      render: (showAdvancedBadge) => (
        <SettingRow
          label="Motor Gráfico (Renderer)"
          description="Auto escolhe DirectX 11 em GPUs ≤4 GB (mínimo D3D12 no BeamNG v0.41 é 5.5 GB) e DirectX 12 em 6 GB+."
          badge={
            <>
              {showAdvancedBadge && <AdvancedSearchBadge />}
              <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 text-[10px] font-medium text-[#8292A8]">
                {currentBackend === 'auto' && hardwareInfo
                  ? `Auto → ${getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}`
                  : getGfxBackendShortLabel(currentBackend, perfDraft.useVulkan)}
              </span>
            </>
          }
        >
          <div
            role="group"
            aria-label="Motor Gráfico (Renderer)"
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#07090D] p-1"
          >
            {GFX_BACKENDS.map((bk) => {
              const active = currentBackend === bk.id;
              return (
                <button
                  key={bk.id}
                  type="button"
                  disabled={savingPerf}
                  aria-pressed={active}
                  title={`${bk.label} (${bk.flagHint})`}
                  onClick={() =>
                    void handleUpdatePerfImmediate({
                      gfxBackend: bk.id,
                      useVulkan: bk.id === 'vulkan',
                    })
                  }
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-white text-[#07090D]'
                      : 'text-[#8292A8] hover:text-[#F4F6F8]'
                  }`}
                >
                  {RENDERER_SHORT_PILLS[bk.id]}
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'perf-pre-optimize',
      tab: 'performance',
      tier: 'advanced',
      title: 'Pré-otimizar gráficos antes de abrir',
      description: 'Aplica perfil gráfico e FSR 3 antes de lançar o BeamNG, com backup 100% reversível.',
      keywords: 'pre-otimizar preotimizar graficos abrir aplicar perfil agora restaurar backup settings json',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-perf-preopt"
          label="Pré-otimizar gráficos antes de abrir"
          description="Aplica perfil gráfico e FSR 3 antes de lançar o BeamNG, com backup 100% reversível."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={applyingPreLaunch || restoringGraphics}
              onClick={() => void handleApplyPreLaunchNow()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.24] hover:bg-[#192130] disabled:opacity-45"
            >
              {applyingPreLaunch ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#E11D48]" />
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
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                backupStatus?.hasBackup
                  ? 'border-[#E11D48]/40 bg-[#E11D48]/10 text-[#FB7185] hover:bg-[#E11D48]/20'
                  : 'border-white/[0.08] bg-[#07090D] text-[#8292A8]'
              }`}
            >
              {restoringGraphics ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span>{restoringGraphics ? 'A restaurar...' : 'Restaurar Originais'}</span>
            </button>

            <div className="pl-1">
              <ToggleSwitch
                id="setting-perf-preopt"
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
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'perf-local-traffic-cap',
      tab: 'performance',
      tier: 'advanced',
      title: 'Limite Local de Tráfego',
      description: 'Limita carros IA no teu CPU sem reduzir o tráfego na sala dos teus amigos.',
      keywords: 'limite local trafego cap carros cpu maximo 6 8 12 auto',
      render: (showAdvancedBadge) => (
        <SettingRow
          label="Limite Local de Tráfego"
          description="Limita carros IA no teu CPU sem reduzir o tráfego na sala dos teus amigos."
          badge={
            <>
              {showAdvancedBadge && <AdvancedSearchBadge />}
              <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#07090D] px-2 py-0.5 text-[10px] font-medium text-[#8292A8]">
                {perfDraft.localMaxTraffic === 0
                  ? hardwareInfo && hardwareInfo.recommendedTrafficCap > 0
                    ? `Auto (${hardwareInfo.recommendedTrafficCap} rec.)`
                    : `Auto (Sala: ${nohesiDraft.trafficCount})`
                  : `Máx. ${perfDraft.localMaxTraffic} carros`}
              </span>
            </>
          }
        >
          <div
            role="group"
            aria-label="Limite Local de Tráfego"
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#07090D] p-1"
          >
            {LOCAL_TRAFFIC_CAP_OPTIONS.map((opt) => {
              const active = perfDraft.localMaxTraffic === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={savingPerf}
                  aria-pressed={active}
                  onClick={() => void handleUpdatePerfImmediate({ localMaxTraffic: opt.value })}
                  className={`telemetry-num rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-white text-[#07090D]'
                      : 'text-[#8292A8] hover:text-[#F4F6F8]'
                  }`}
                >
                  {opt.value === 0 ? 'Auto' : opt.value}
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'perf-simple-traffic',
      tab: 'performance',
      tier: 'advanced',
      title: 'Forçar Simple Traffic (Local)',
      description: 'Usa modelos simplificados de tráfego apenas no teu PC (+15–30% FPS).',
      keywords: 'simple traffic local simplificado carros fps desempenho cpu',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-perf-simple-traffic"
          label="Forçar Simple Traffic (Local)"
          description="Usa modelos simplificados de tráfego apenas no teu PC (+15–30% FPS)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-perf-simple-traffic"
            checked={perfDraft.forceSimpleTraffic}
            disabled={savingPerf}
            ariaLabel="Forçar Simple Traffic (Local)"
            onChange={() =>
              void handleUpdatePerfImmediate({
                forceSimpleTraffic: !perfDraft.forceSimpleTraffic,
              })
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'perf-light-hud',
      tab: 'performance',
      tier: 'advanced',
      title: 'HUD Leve (10 Hz)',
      description: 'Atualiza o HUD a 10 Hz em vez de 15 Hz para reduzir carga na UI CEF.',
      keywords: 'hud leve 10 hz cef ui performance interface',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-perf-light-hud"
          label="HUD Leve (10 Hz)"
          description="Atualiza o HUD a 10 Hz em vez de 15 Hz para reduzir carga na UI CEF."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-perf-light-hud"
            checked={perfDraft.lightHudMode}
            disabled={savingPerf}
            ariaLabel="HUD Leve (10 Hz)"
            onChange={() =>
              void handleUpdatePerfImmediate({ lightHudMode: !perfDraft.lightHudMode })
            }
          />
        </SettingRow>
      ),
    },

    // =========================================================================
    // TAB 2: TRÁFEGO & REGRAS — ESSENCIAL
    // =========================================================================
    {
      id: 'traffic-presets',
      tab: 'traffic',
      tier: 'essential',
      title: 'Presets de Gameplay',
      description: 'Aplica densidade, velocidade, risco IA e regras de combo num clique.',
      keywords: 'presets gameplay chill cruise nohesi classic trafego insano wrong-way chaos personalizado',
      render: () => (
        <SettingRow
          stacked
          label="Presets de Gameplay"
          description="Aplica densidade, velocidade, risco IA e regras de combo num clique."
          badge={
            draftPresetId === 'custom' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#F59E0B]">
                <Sliders className="h-2.5 w-2.5" />
                <span>Personalizado</span>
              </span>
            ) : undefined
          }
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {GAMEPLAY_PRESETS.map((preset) => {
              const isActive = draftPresetId === preset.id;
              const isExtreme = preset.id === 'wrong_way_chaos';
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleApplyPresetToDraft(preset.id)}
                  title={preset.description}
                  className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors ${
                    isActive
                      ? isExtreme
                        ? 'border-[#E11D48]/60 bg-[#131923]'
                        : 'border-white/40 bg-[#131923]'
                      : 'border-white/[0.08] bg-[#07090D] hover:border-white/[0.16] hover:bg-[#131923]/55'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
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
                        <span className="truncate text-[13px] font-semibold text-[#F4F6F8]">
                          {preset.label}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold tracking-wider uppercase ${
                          isExtreme
                            ? 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FB7185]'
                            : isActive
                              ? 'border-white/25 bg-white/10 text-[#F4F6F8]'
                              : 'border-white/[0.08] bg-[#131923] text-[#8292A8]'
                        }`}
                      >
                        {preset.tag}
                      </span>
                    </div>

                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-[#8292A8]">
                      {preset.description}
                    </p>
                  </div>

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
        </SettingRow>
      ),
    },
    {
      id: 'traffic-density',
      tab: 'traffic',
      tier: 'essential',
      title: 'Densidade de Tráfego',
      description: 'Número de veículos IA ativos na autoestrada (2 leve · 12 classic · 24 extremo).',
      keywords: 'densidade trafego carros quantidade ia veiculos',
      render: () => (
        <SettingRow
          htmlFor="setting-traffic-count"
          label="Densidade de Tráfego"
          description="Número de veículos IA ativos na autoestrada (2 leve · 12 classic · 24 extremo)."
        >
          <SliderControl
            id="setting-traffic-count"
            ariaLabel="Densidade de Tráfego"
            min={2}
            max={24}
            step={1}
            value={nohesiDraft.trafficCount}
            displayValue={`${nohesiDraft.trafficCount} carros`}
            onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficCount: val }))}
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-speed',
      tab: 'traffic',
      tier: 'essential',
      title: 'Velocidade Alvo do Tráfego',
      description: 'Velocidade média de cruzeiro dos carros IA (60–180 km/h).',
      keywords: 'velocidade alvo trafego kmh cruzeiro rapido lento',
      render: () => (
        <SettingRow
          htmlFor="setting-traffic-speed"
          label="Velocidade Alvo do Tráfego"
          description="Velocidade média de cruzeiro dos carros IA (60–180 km/h)."
        >
          <SliderControl
            id="setting-traffic-speed"
            ariaLabel="Velocidade Alvo do Tráfego"
            min={60}
            max={180}
            step={5}
            value={nohesiDraft.trafficSpeedKmh}
            displayValue={`${nohesiDraft.trafficSpeedKmh} km/h`}
            onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficSpeedKmh: val }))}
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-ai-style',
      tab: 'traffic',
      tier: 'essential',
      title: 'Estilo de Condução IA',
      description: selectedAiStyleDef.desc,
      keywords: 'estilo conducao ia realista autoestrada agressivo faixas fluxo',
      render: () => (
        <SettingRow
          label="Estilo de Condução IA"
          description={selectedAiStyleDef.desc}
        >
          <div
            role="group"
            aria-label="Estilo de Condução IA"
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#07090D] p-1"
          >
            {TRAFFIC_AI_STYLES.map((opt) => {
              const active = nohesiDraft.trafficAiStyle === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  title={opt.desc}
                  onClick={() => setNohesiDraft((p) => ({ ...p, trafficAiStyle: opt.value }))}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#07090D]'
                      : 'text-[#8292A8] hover:text-[#F4F6F8]'
                  }`}
                >
                  {opt.title}
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'traffic-modern-fleet',
      tab: 'traffic',
      tier: 'essential',
      title: 'Frota Moderna de Tráfego',
      description: 'Prioriza carros modernos e limpos (sem camiões lentos ou sucata).',
      keywords: 'frota moderna trafego carros limpos camioes sucata',
      render: () => (
        <SettingRow
          htmlFor="setting-traffic-modern"
          label="Frota Moderna de Tráfego"
          description="Prioriza carros modernos e limpos (sem camiões lentos ou sucata)."
        >
          <ToggleSwitch
            id="setting-traffic-modern"
            checked={Boolean(nohesiDraft.modernTrafficFleet)}
            ariaLabel="Frota Moderna de Tráfego"
            onChange={() =>
              setNohesiDraft((p) => ({ ...p, modernTrafficFleet: !p.modernTrafficFleet }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-police',
      tab: 'traffic',
      tier: 'essential',
      title: 'Polícia IA no Tráfego',
      description: 'Adiciona patrulhas policiais que perseguem excessos de velocidade.',
      keywords: 'policia ia trafego patrulhas perseguicao sirene',
      render: () => (
        <SettingRow
          htmlFor="setting-traffic-police"
          label="Polícia IA no Tráfego"
          description="Adiciona patrulhas policiais que perseguem excessos de velocidade."
        >
          <ToggleSwitch
            id="setting-traffic-police"
            checked={Boolean(nohesiDraft.trafficPoliceEnabled)}
            ariaLabel="Polícia IA no Tráfego"
            onChange={() =>
              setNohesiDraft((p) => ({ ...p, trafficPoliceEnabled: !p.trafficPoliceEnabled }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-crash-resets-combo',
      tab: 'traffic',
      tier: 'essential',
      title: 'Colisão reseta combo',
      description: 'Se bateres num carro ou rail, o multiplicador volta a x1.0.',
      keywords: 'colisao reseta combo multiplicador acidente bater pontuacao crash',
      render: () => (
        <SettingRow
          htmlFor="setting-crash-resets-combo"
          label="Colisão reseta combo"
          description="Se bateres num carro ou rail, o multiplicador volta a x1.0."
        >
          <ToggleSwitch
            id="setting-crash-resets-combo"
            checked={nohesiDraft.crashResetsCombo}
            danger
            ariaLabel="Colisão reseta combo"
            onChange={() =>
              setNohesiDraft((p) => ({ ...p, crashResetsCombo: !p.crashResetsCombo }))
            }
          />
        </SettingRow>
      ),
    },

    // =========================================================================
    // TAB 2: TRÁFEGO & REGRAS — AVANÇADO (11 OPÇÕES)
    // =========================================================================
    {
      id: 'traffic-ai-risk',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'traffic_ai',
      title: 'Agressividade / Risco IA',
      description: 'Define quão arriscadas são as manobras dos veículos IA (0.10 calmo · 1.00 caótico).',
      keywords: 'agressividade risco ia caotico calmo ultrapassagem',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-traffic-risk"
          label="Agressividade / Risco IA"
          description="Define quão arriscadas são as manobras dos veículos IA (0.10 calmo · 1.00 caótico)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <SliderControl
            id="setting-traffic-risk"
            ariaLabel="Agressividade / Risco IA"
            min={0.1}
            max={1.0}
            step={0.05}
            value={nohesiDraft.trafficRisk}
            displayValue={nohesiDraft.trafficRisk.toFixed(2)}
            crimson
            onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficRisk: val }))}
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-ai-mode',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'traffic_ai',
      title: 'Modo de Comportamento IA',
      description:
        nohesiDraft.trafficAiMode === 'traffic'
          ? 'Segue faixas e fluxo realista de autoestrada.'
          : 'Movimento imprevisível e caótico nas faixas.',
      keywords: 'modo comportamento ia traffic faixas random chaos',
      render: (showAdvancedBadge) => (
        <SettingRow
          label="Modo de Comportamento IA"
          description={
            nohesiDraft.trafficAiMode === 'traffic'
              ? 'Segue faixas e fluxo realista de autoestrada.'
              : 'Movimento imprevisível e caótico nas faixas.'
          }
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <div
            role="group"
            aria-label="Modo de Comportamento IA"
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#07090D] p-1"
          >
            {(
              [
                { value: 'traffic', label: 'Traffic (Faixas)' },
                { value: 'random', label: 'Random (Chaos)' },
              ] as const
            ).map((opt) => {
              const active = nohesiDraft.trafficAiMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setNohesiDraft((p) => ({ ...p, trafficAiMode: opt.value }))}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#07090D]'
                      : 'text-[#8292A8] hover:text-[#F4F6F8]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'traffic-signals-lights',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'traffic_ai',
      title: 'Piscas, Faróis & Sinais Realistas',
      description: 'IA liga faróis, usa piscas ao mudar de faixa e respeita sinais.',
      keywords: 'piscas farois sinais realistas luzes transito ia',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-traffic-signals"
          label="Piscas, Faróis & Sinais Realistas"
          description="IA liga faróis, usa piscas ao mudar de faixa e respeita sinais."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-traffic-signals"
            checked={Boolean(nohesiDraft.trafficSignalsAndLights)}
            ariaLabel="Piscas, Faróis & Sinais Realistas"
            onChange={() =>
              setNohesiDraft((p) => ({
                ...p,
                trafficSignalsAndLights: !p.trafficSignalsAndLights,
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-auto-spawn',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'traffic_ai',
      title: 'Gerar tráfego automaticamente',
      description: 'Arranca o tráfego e o NoHesi sozinhos ao entrar na sala.',
      keywords: 'gerar trafego automaticamente spawn entrar auto',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-traffic-autospawn"
          label="Gerar tráfego automaticamente"
          description="Arranca o tráfego e o NoHesi sozinhos ao entrar na sala."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-traffic-autospawn"
            checked={Boolean(nohesiDraft.autoSpawnTraffic)}
            ariaLabel="Gerar tráfego automaticamente"
            onChange={() =>
              setNohesiDraft((p) => ({ ...p, autoSpawnTraffic: !p.autoSpawnTraffic }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-variance',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'traffic_ai',
      title: 'Velocidades variadas por faixa',
      description: 'Divide a IA entre carros lentos, cruzeiro e faixas rápidas.',
      keywords: 'velocidades variadas faixa lentos rapidos variancia smart',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-traffic-variance"
          label="Velocidades variadas por faixa"
          description="Divide a IA entre carros lentos, cruzeiro e faixas rápidas."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-traffic-variance"
            checked={Boolean(nohesiDraft.smartTrafficVariance)}
            ariaLabel="Velocidades variadas por faixa"
            onChange={() =>
              setNohesiDraft((p) => ({ ...p, smartTrafficVariance: !p.smartTrafficVariance }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-recycle',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'traffic_ai',
      title: 'Reciclagem contínua de tráfego',
      description: 'Reposiciona automaticamente carros presos ou muito atrás.',
      keywords: 'reciclagem continua trafego reposicionar presos atras smart',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-traffic-recycle"
          label="Reciclagem contínua de tráfego"
          description="Reposiciona automaticamente carros presos ou muito atrás."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-traffic-recycle"
            checked={Boolean(nohesiDraft.smartTrafficRecycle)}
            ariaLabel="Reciclagem contínua de tráfego"
            onChange={() =>
              setNohesiDraft((p) => ({ ...p, smartTrafficRecycle: !p.smartTrafficRecycle }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'traffic-simple-global',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'traffic_ai',
      title: 'Simple Traffic na Sala (Global)',
      description: 'Modelos simplificados para toda a sala (mais leve no CPU de todos).',
      keywords: 'simple traffic sala global simplificados cpu leve',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-traffic-simple-global"
          label="Simple Traffic na Sala (Global)"
          description="Modelos simplificados para toda a sala (mais leve no CPU de todos)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-traffic-simple-global"
            checked={Boolean(nohesiDraft.simpleTrafficVehicles)}
            ariaLabel="Simple Traffic na Sala (Global)"
            onChange={() =>
              setNohesiDraft((p) => ({
                ...p,
                simpleTrafficVehicles: !p.simpleTrafficVehicles,
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'scoring-min-speed',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'scoring',
      title: 'Velocidade Mínima para Pontuar',
      description: 'Velocidade mínima para acumular pontos e combos NoHesi (40–160 km/h).',
      keywords: 'velocidade minima pontuar score pontos kmh regras calibracao',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-min-score-speed"
          label="Velocidade Mínima para Pontuar"
          description="Velocidade mínima para acumular pontos e combos NoHesi (40–160 km/h)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <SliderControl
            id="setting-min-score-speed"
            ariaLabel="Velocidade Mínima para Pontuar"
            min={40}
            max={160}
            step={5}
            value={nohesiDraft.minScoreSpeedKmh}
            displayValue={`${nohesiDraft.minScoreSpeedKmh} km/h`}
            onChange={(val) => setNohesiDraft((p) => ({ ...p, minScoreSpeedKmh: val }))}
          />
        </SettingRow>
      ),
    },
    {
      id: 'scoring-near-miss',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'scoring',
      title: 'Distância Near-Miss',
      description: 'Distância máxima de passagem rente para contar Near-Miss (1.5–5.0 m).',
      keywords: 'distancia near-miss nearmiss corte rente pontuacao metros',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-near-miss"
          label="Distância Near-Miss"
          description="Distância máxima de passagem rente para contar Near-Miss (1.5–5.0 m)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <SliderControl
            id="setting-near-miss"
            ariaLabel="Distância Near-Miss"
            min={1.5}
            max={5.0}
            step={0.1}
            value={nohesiDraft.nearMissDistanceM}
            displayValue={`${nohesiDraft.nearMissDistanceM.toFixed(1)} m`}
            onChange={(val) =>
              setNohesiDraft((p) => ({
                ...p,
                nearMissDistanceM: val,
                closeCallDistanceM: Math.min(
                  p.closeCallDistanceM,
                  Number((val - 0.3).toFixed(1))
                ),
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'scoring-close-call',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'scoring',
      title: 'Distância Close-Call (Bónus)',
      description: 'Margem ultra-curta que ativa bónus Close-Call extra (0.8–3.5 m).',
      keywords: 'distancia close-call closecall bonus corte extremo pontuacao metros',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-close-call"
          label="Distância Close-Call (Bónus)"
          description="Margem ultra-curta que ativa bónus Close-Call extra (0.8–3.5 m)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <SliderControl
            id="setting-close-call"
            ariaLabel="Distância Close-Call"
            min={0.8}
            max={3.5}
            step={0.1}
            value={nohesiDraft.closeCallDistanceM}
            displayValue={`${nohesiDraft.closeCallDistanceM.toFixed(1)} m`}
            crimson
            onChange={(val) =>
              setNohesiDraft((p) => ({
                ...p,
                closeCallDistanceM: val,
                nearMissDistanceM: Math.max(
                  p.nearMissDistanceM,
                  Number((val + 0.3).toFixed(1))
                ),
              }))
            }
          />
        </SettingRow>
      ),
    },
    {
      id: 'scoring-combo-decay',
      tab: 'traffic',
      tier: 'advanced',
      subGroup: 'scoring',
      title: 'Tempo de Decay do Combo',
      description: 'Segundos sem cortes antes de o multiplicador começar a descer (2–15 seg).',
      keywords: 'tempo decay combo multiplicador segundos pontuacao',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-combo-decay"
          label="Tempo de Decay do Combo"
          description="Segundos sem cortes antes de o multiplicador começar a descer (2–15 seg)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <SliderControl
            id="setting-combo-decay"
            ariaLabel="Tempo de Decay do Combo"
            min={2}
            max={15}
            step={0.5}
            value={nohesiDraft.multiplierDecaySec}
            displayValue={`${nohesiDraft.multiplierDecaySec.toFixed(1)} seg`}
            onChange={(val) => setNohesiDraft((p) => ({ ...p, multiplierDecaySec: val }))}
          />
        </SettingRow>
      ),
    },

    // =========================================================================
    // TAB 3: SERVIDOR BEAMMP — ESSENCIAL
    // =========================================================================
    {
      id: 'server-name',
      tab: 'server',
      tier: 'essential',
      title: 'Nome da Sala',
      description: 'Nome visível no BeamMP e gravado em ServerConfig.toml.',
      keywords: 'nome sala servidor titulo beammp serverconfig',
      render: () => (
        <SettingRow
          htmlFor="settings-server-name"
          label="Nome da Sala"
          description="Nome visível no BeamMP e gravado em ServerConfig.toml."
        >
          <input
            id="settings-server-name"
            type="text"
            value={serverDraft.name}
            onChange={(e) => setServerDraft((p) => ({ ...p, name: e.target.value }))}
            placeholder="NoHesi PT · Autoestrada"
            className="w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30 sm:w-[290px] md:w-[340px]"
          />
        </SettingRow>
      ),
    },
    {
      id: 'server-authkey',
      tab: 'server',
      tier: 'essential',
      title: 'BeamMP AuthKey (Keymaster)',
      description: 'Chave obrigatória para iniciar o servidor BeamMP (oculta automaticamente em 15s).',
      keywords: 'authkey keymaster chave autenticacao beammp servidor token',
      render: () => (
        <SettingRow
          htmlFor="settings-server-authkey"
          label="BeamMP AuthKey (Keymaster)"
          description={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Oculta automaticamente após 15s.</span>
              <button
                type="button"
                onClick={() => openExternalUrl('https://keymaster.beammp.com/')}
                className="inline-flex items-center gap-1 font-medium text-[#94A3B8] transition-colors hover:text-[#F4F6F8]"
              >
                <KeyRound className="h-3 w-3 text-[#E11D48]" />
                <span>Obter chave no Keymaster</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            </span>
          }
          badge={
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
          }
        >
          <div
            ref={authKeyGroupRef}
            onBlur={(e) => {
              if (!authKeyGroupRef.current?.contains(e.relatedTarget as Node | null)) {
                setShowAuthKey(false);
              }
            }}
            className="relative flex w-full items-center sm:w-[290px] md:w-[340px]"
          >
            <input
              id="settings-server-authkey"
              type={showAuthKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={serverDraft.authKey}
              onChange={(e) => setServerDraft((p) => ({ ...p, authKey: e.target.value }))}
              placeholder="Cola aqui a AuthKey do Keymaster"
              className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] py-2 pr-9 pl-3 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
            />
            <button
              type="button"
              onClick={() => setShowAuthKey((v) => !v)}
              aria-label={showAuthKey ? 'Ocultar AuthKey' : 'Mostrar AuthKey'}
              className="absolute right-1.5 rounded p-1 text-[#8292A8] transition-colors hover:bg-[#131923] hover:text-[#F4F6F8]"
            >
              {showAuthKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'server-visibility',
      tab: 'server',
      tier: 'essential',
      title: 'Visibilidade',
      description: serverDraft.isPrivate
        ? 'Privado — apenas acessível por Direct Connect (IP:Porta).'
        : 'Público — listado na lista pública de servidores BeamMP.',
      keywords: 'visibilidade privado publico direct connect listado sala',
      render: () => (
        <SettingRow
          label="Visibilidade"
          description={
            serverDraft.isPrivate
              ? 'Privado — apenas acessível por Direct Connect (IP:Porta).'
              : 'Público — listado na lista pública de servidores BeamMP.'
          }
        >
          <div
            role="group"
            aria-label="Visibilidade do Servidor"
            className="inline-flex rounded-lg border border-white/[0.08] bg-[#07090D] p-1"
          >
            <button
              type="button"
              aria-pressed={serverDraft.isPrivate}
              onClick={() => setServerDraft((p) => ({ ...p, isPrivate: true }))}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                serverDraft.isPrivate
                  ? 'bg-white text-[#07090D]'
                  : 'text-[#8292A8] hover:text-[#F4F6F8]'
              }`}
            >
              Privado
            </button>
            <button
              type="button"
              aria-pressed={!serverDraft.isPrivate}
              onClick={() => setServerDraft((p) => ({ ...p, isPrivate: false }))}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                !serverDraft.isPrivate
                  ? 'bg-white text-[#07090D]'
                  : 'text-[#8292A8] hover:text-[#F4F6F8]'
              }`}
            >
              Público
            </button>
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'server-max-players',
      tab: 'server',
      tier: 'essential',
      title: 'Máx. Jogadores',
      description: 'Número máximo de jogadores simultâneos na sala (1–64).',
      keywords: 'max jogadores slots players limite sala',
      render: () => (
        <SettingRow
          htmlFor="settings-server-maxplayers"
          label="Máx. Jogadores"
          description="Número máximo de jogadores simultâneos na sala (1–64)."
        >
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
              const num = raw === '' ? config.serverConfig.maxPlayers || 10 : Number(raw);
              const clamped = Math.min(
                64,
                Math.max(1, Math.round(Number.isFinite(num) ? num : 10))
              );
              setMaxPlayersText(String(clamped));
              setServerDraft((p) => ({ ...p, maxPlayers: clamped }));
            }}
            className="telemetry-num w-28 rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-right text-xs font-semibold text-[#F4F6F8] outline-none focus:border-white/30"
          />
        </SettingRow>
      ),
    },
    {
      id: 'server-network-upnp-firewall',
      tab: 'server',
      tier: 'essential',
      title: 'Rede, UPnP & Firewall',
      description: `Endereço ativo: ${networkStatus.bestAddress}${
        networkStatus.upnpMessage ? ` · ${networkStatus.upnpMessage}` : ''
      }`,
      keywords: 'rede upnp firewall porta abrir liberar windows ip lan router nat',
      render: () => (
        <SettingRow
          label="Rede, UPnP & Firewall"
          description={
            <>
              Endereço ativo:{' '}
              <span className="telemetry-num font-medium text-[#F4F6F8]">
                {networkStatus.bestAddress}
              </span>
              {networkStatus.upnpMessage ? ` · ${networkStatus.upnpMessage}` : ''}
            </>
          }
          badge={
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
          }
        >
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={upnpBusy}
              onClick={() => setupUpnp(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
            >
              {upnpBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Router className="h-3.5 w-3.5 text-[#8292A8]" />
              )}
              <span>
                {upnpBusy
                  ? 'A abrir UPnP...'
                  : networkStatus.upnpStatus === 'mapped'
                    ? 'UPnP Ativo (Re-testar)'
                    : 'Abrir Porta UPnP'}
              </span>
            </button>

            <button
              type="button"
              disabled={firewallBusy}
              onClick={() => openFirewall()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] disabled:opacity-50"
            >
              {firewallBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck
                  className={`h-3.5 w-3.5 ${
                    networkStatus.firewallRuleAdded ? 'text-[#10B981]' : 'text-[#8292A8]'
                  }`}
                />
              )}
              <span>
                {networkStatus.firewallRuleAdded ? 'Firewall Liberada' : 'Liberar Firewall'}
              </span>
            </button>
          </div>
        </SettingRow>
      ),
    },

    // =========================================================================
    // TAB 3: SERVIDOR BEAMMP — AVANÇADO (5 OPÇÕES)
    // =========================================================================
    {
      id: 'server-description',
      tab: 'server',
      tier: 'advanced',
      title: 'Descrição da Sala',
      description: 'Subtítulo mostrado no browser de servidores BeamMP.',
      keywords: 'descricao sala subtitulo servidor beammp',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="settings-server-description"
          label="Descrição da Sala"
          description="Subtítulo mostrado no browser de servidores BeamMP."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <input
            id="settings-server-description"
            type="text"
            value={serverDraft.description}
            onChange={(e) => setServerDraft((p) => ({ ...p, description: e.target.value }))}
            placeholder="Tráfego denso & Leaderboard NoHesi"
            className="w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30 sm:w-[290px] md:w-[340px]"
          />
        </SettingRow>
      ),
    },
    {
      id: 'server-port',
      tab: 'server',
      tier: 'advanced',
      title: 'Porta TCP/UDP',
      description: 'Porta de rede do servidor BeamMP (padrão 30814 · intervalo 1024–65535).',
      keywords: 'porta tcp udp port 30814 rede conexao',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="settings-server-port"
          label="Porta TCP/UDP"
          description="Porta de rede do servidor BeamMP (padrão 30814 · intervalo 1024–65535)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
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
            className="telemetry-num w-28 rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-right text-xs font-semibold text-[#F4F6F8] outline-none focus:border-white/30"
          />
        </SettingRow>
      ),
    },
    {
      id: 'server-max-cars',
      tab: 'server',
      tier: 'advanced',
      title: 'Máx. Carros por Jogador',
      description: 'Limite de veículos por jogador na sala (1–100; mantém 20+ para tráfego).',
      keywords: 'max carros jogador veiculos limite sala',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="settings-server-maxcars"
          label="Máx. Carros por Jogador"
          description="Limite de veículos por jogador na sala (1–100; mantém 20+ para tráfego)."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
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
            className="telemetry-num w-28 rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-right text-xs font-semibold text-[#F4F6F8] outline-none focus:border-white/30"
          />
        </SettingRow>
      ),
    },
    {
      id: 'server-debug',
      tab: 'server',
      tier: 'advanced',
      title: 'Modo Debug',
      description: 'Ativa logs detalhados de diagnóstico na consola do servidor BeamMP.',
      keywords: 'modo debug logs diagnostico consola servidor',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="setting-server-debug"
          label="Modo Debug"
          description="Ativa logs detalhados de diagnóstico na consola do servidor BeamMP."
          badge={showAdvancedBadge ? <AdvancedSearchBadge /> : undefined}
        >
          <ToggleSwitch
            id="setting-server-debug"
            checked={serverDraft.debug}
            ariaLabel="Modo Debug"
            onChange={() => setServerDraft((p) => ({ ...p, debug: !p.debug }))}
          />
        </SettingRow>
      ),
    },
    {
      id: 'server-admins',
      tab: 'server',
      tier: 'advanced',
      title: 'Admins da Sala (Spawns & Barreiras)',
      description:
        'Nomes BeamMP separados por vírgula autorizados para /setspawn, spawns e barreiras (vazio = só host).',
      keywords: 'admins sala spawns barreiras setspawn host permissoes jogadores moderador',
      render: (showAdvancedBadge) => (
        <SettingRow
          htmlFor="server-admin-players"
          label="Admins da Sala (Spawns & Barreiras)"
          description="Nomes BeamMP separados por vírgula autorizados para /setspawn, spawns e barreiras (vazio = só host)."
          badge={
            <>
              {showAdvancedBadge && <AdvancedSearchBadge />}
              {(nohesiDraft.adminPlayers?.length ?? 0) > 0 && (
                <span className="telemetry-num rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                  {nohesiDraft.adminPlayers?.length} / 16
                </span>
              )}
            </>
          }
        >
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
            placeholder="HostNick, Amigo1"
            className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#07090D] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30 sm:w-[290px] md:w-[340px]"
          />
        </SettingRow>
      ),
    },
  ];

  const normalizedQuery = normalizeSearchText(searchQuery);
  const isSearching = normalizedQuery.length > 0;
  const searchTokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];

  const searchResultsByTab = SETTINGS_TABS.map((tabDef) => {
    if (!isSearching) return { tabDef, items: [] as SettingEntry[] };
    const tabNorm = normalizeSearchText(tabDef.label);
    const items = settingEntries.filter((entry) => {
      if (entry.tab !== tabDef.id) return false;
      const haystack = normalizeSearchText(
        `${entry.title} ${entry.description} ${entry.keywords} ${tabNorm}`
      );
      return searchTokens.every((token) => haystack.includes(token));
    });
    return { tabDef, items };
  }).filter((group) => group.items.length > 0);

  const totalSearchMatches = searchResultsByTab.reduce((sum, g) => sum + g.items.length, 0);

  const toggleAdvanced = (tab: SettingsSubTab) => {
    setAdvancedOpen((prev) => ({ ...prev, [tab]: !prev[tab] }));
  };

  const renderTabContent = (tab: SettingsSubTab) => {
    const essentialItems = settingEntries.filter((e) => e.tab === tab && e.tier === 'essential');
    const advancedItems = settingEntries.filter((e) => e.tab === tab && e.tier === 'advanced');

    if (tab === 'performance') {
      const hardwareEntry = essentialItems.find((e) => e.id === 'perf-hardware');
      const otherEssential = essentialItems.filter((e) => e.id !== 'perf-hardware');

      return (
        <div className="space-y-4">
          {hardwareEntry && (
            <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1117]">
              {hardwareEntry.render(false)}
            </section>
          )}

          <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1117] divide-y divide-white/[0.06]">
            {otherEssential.map((entry) => (
              <React.Fragment key={entry.id}>{entry.render(false)}</React.Fragment>
            ))}
          </section>

          <AdvancedDisclosure
            id="settings-advanced-performance"
            count={advancedItems.length}
            open={advancedOpen.performance}
            onToggle={() => toggleAdvanced('performance')}
          >
            <div className="divide-y divide-white/[0.06]">
              {advancedItems.map((entry) => (
                <React.Fragment key={entry.id}>{entry.render(false)}</React.Fragment>
              ))}
            </div>
          </AdvancedDisclosure>
        </div>
      );
    }

    if (tab === 'traffic') {
      const trafficAiAdvanced = advancedItems.filter((e) => e.subGroup === 'traffic_ai');
      const scoringAdvanced = advancedItems.filter((e) => e.subGroup === 'scoring');

      return (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1117] divide-y divide-white/[0.06]">
            {essentialItems.map((entry) => (
              <React.Fragment key={entry.id}>{entry.render(false)}</React.Fragment>
            ))}
          </section>

          <AdvancedDisclosure
            id="settings-advanced-traffic"
            count={advancedItems.length}
            open={advancedOpen.traffic}
            onToggle={() => toggleAdvanced('traffic')}
          >
            <div>
              <div className="border-b border-white/[0.06] bg-[#07090D]/55 px-5 py-2 text-[11px] font-semibold tracking-wider text-[#8292A8] uppercase">
                Comportamento &amp; IA do Tráfego
              </div>
              <div className="divide-y divide-white/[0.06]">
                {trafficAiAdvanced.map((entry) => (
                  <React.Fragment key={entry.id}>{entry.render(false)}</React.Fragment>
                ))}
              </div>

              <div className="border-y border-white/[0.06] bg-[#07090D]/55 px-5 py-2 text-[11px] font-semibold tracking-wider text-[#8292A8] uppercase">
                Calibração de Pontuação NoHesi
              </div>
              <div className="divide-y divide-white/[0.06]">
                {scoringAdvanced.map((entry) => (
                  <React.Fragment key={entry.id}>{entry.render(false)}</React.Fragment>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#07090D]/40 px-5 py-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8292A8]">
                  <Gauge className="h-3.5 w-3.5 text-[#E11D48]" />
                  <span>Multiplicadores ativos na pista</span>
                </span>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  <span className="rounded-md border border-white/[0.08] bg-[#131923] px-2 py-0.5 text-[#F4F6F8]">
                    Near Miss
                  </span>
                  <span className="rounded-md border border-[#E11D48]/35 bg-[#E11D48]/10 px-2 py-0.5 text-[#FB7185]">
                    Close Call
                  </span>
                  <span className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-0.5 text-[#F59E0B]">
                    Wrong-Way
                  </span>
                  <span className="rounded-md border border-white/[0.08] bg-[#131923] px-2 py-0.5 text-[#94A3B8]">
                    Thread the Needle
                  </span>
                  <span className="rounded-md border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-0.5 text-[#10B981]">
                    Speed Demon (+200 km/h)
                  </span>
                </div>
              </div>
            </div>
          </AdvancedDisclosure>
        </div>
      );
    }

    // Tab 3: Server
    return (
      <div className="space-y-4">
        <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1117] divide-y divide-white/[0.06]">
          {essentialItems.map((entry) => (
            <React.Fragment key={entry.id}>{entry.render(false)}</React.Fragment>
          ))}
        </section>

        <AdvancedDisclosure
          id="settings-advanced-server"
          count={advancedItems.length}
          open={advancedOpen.server}
          onToggle={() => toggleAdvanced('server')}
        >
          <div className="divide-y divide-white/[0.06]">
            {advancedItems.map((entry) => (
              <React.Fragment key={entry.id}>{entry.render(false)}</React.Fragment>
            ))}
          </div>
        </AdvancedDisclosure>
      </div>
    );
  };

  return (
    <div className="screen-enter flex flex-1 flex-col gap-5">
      {/* Sticky Header + Tabs + Instant Search + Persistent Actions */}
      <header className="sticky top-0 z-10 -mx-1 -mt-6 border-b border-white/[0.08] bg-[#07090D] px-1 pt-5 pb-3.5">
        <div className="space-y-3">
          {/* Row 1: Title, Dirty Badge & Save Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <h1 className="text-lg font-bold tracking-tight text-[#F4F6F8]">Definições</h1>
              {(isDirty || isPerfDirty) && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#F59E0B]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                  <span>Alterações por guardar</span>
                </span>
              )}
              {savingPerf && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8292A8]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#F4F6F8]" />
                  <span>A guardar local...</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(isDirty || isPerfDirty) && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:border-white/[0.16] hover:text-[#F4F6F8]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Repor</span>
                </button>
              )}

              <button
                type="button"
                disabled={isBusy.saving || isBusy.syncing}
                onClick={() => handleSave(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3.5 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.18] hover:bg-[#192130] disabled:opacity-45"
              >
                <Save className="h-3.5 w-3.5 text-[#8292A8]" />
                <span>Guardar</span>
              </button>

              <button
                type="button"
                disabled={isBusy.saving || isBusy.syncing}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy.syncing ? 'animate-spin' : ''}`} />
                <span>{isBusy.syncing ? 'A sincronizar...' : 'Guardar & Sincronizar'}</span>
              </button>
            </div>
          </div>

          {/* Row 2: 3 Tabs + Instant Cross-Tab Search + Mapas & Car Packs Link */}
          <div className="flex flex-wrap items-center gap-2.5">
            <nav
              role="tablist"
              aria-label="Secções de Definições"
              className="inline-flex shrink-0 gap-1 rounded-lg border border-white/[0.08] bg-[#0D1117] p-1"
            >
              {SETTINGS_TABS.map(({ id, label, Icon }) => {
                const isActive = !isSearching && activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      if (searchQuery) setSearchQuery('');
                      setActiveTab(id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#131923] text-[#F4F6F8] ring-1 ring-white/[0.14]'
                        : 'text-[#8292A8] hover:text-[#F4F6F8]'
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

            {/* Instant Search across all 3 tabs */}
            <div className="relative flex min-w-[210px] flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#8292A8]" />
              <input
                ref={searchInputRef}
                id="settings-instant-search"
                type="text"
                role="searchbox"
                aria-label="Pesquisar definições"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    setSearchQuery('');
                  }
                }}
                placeholder="Pesquisar definição (ex: FPS, AuthKey, polícia, porta, Vulkan)..."
                className="w-full rounded-lg border border-white/[0.08] bg-[#0D1117] py-1.5 pr-8 pl-8.5 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none transition-colors focus:border-white/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Limpar pesquisa"
                  className="absolute right-1.5 rounded p-1 text-[#8292A8] transition-colors hover:bg-[#131923] hover:text-[#F4F6F8]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTabGlobal('content')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0D1117] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:border-white/[0.2] hover:text-[#F4F6F8]"
            >
              <Layers className="h-3.5 w-3.5 text-[#E11D48]" />
              <span>Mapas &amp; Car Packs</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Instant Search Results OR Active Tab */}
      <div className="pb-6">
        {isSearching ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#8292A8]">
                <span className="telemetry-num font-semibold text-[#F4F6F8]">
                  {totalSearchMatches}
                </span>{' '}
                {totalSearchMatches === 1 ? 'definição encontrada' : 'definições encontradas'} para{' '}
                <span className="font-medium text-[#F4F6F8]">&ldquo;{searchQuery.trim()}&rdquo;</span>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#8292A8] transition-colors hover:bg-[#131923] hover:text-[#F4F6F8]"
              >
                <X className="h-3 w-3" />
                <span>Limpar pesquisa</span>
              </button>
            </div>

            {searchResultsByTab.length === 0 ? (
              <section className="rounded-xl border border-white/[0.08] bg-[#0D1117] px-6 py-10 text-center">
                <Search className="mx-auto h-6 w-6 text-[#8292A8]" />
                <p className="mt-3 text-sm font-medium text-[#F4F6F8]">
                  Nenhuma definição corresponde a &ldquo;{searchQuery.trim()}&rdquo;
                </p>
                <p className="mt-1 text-xs text-[#8292A8]">
                  Experimenta pesquisar por palavras-chave como FPS, Vulkan, polícia, AuthKey ou
                  porta.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                  {QUICK_SEARCH_SUGGESTIONS.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setSearchQuery(term)}
                      className="rounded-lg border border-white/[0.08] bg-[#131923] px-2.5 py-1 text-xs font-medium text-[#94A3B8] transition-colors hover:border-white/[0.18] hover:text-[#F4F6F8]"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              searchResultsByTab.map(({ tabDef, items }) => {
                const TabIcon = tabDef.Icon;
                return (
                  <div key={tabDef.id} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <TabIcon className="h-3.5 w-3.5 text-[#E11D48]" />
                        <span className="text-[11px] font-semibold tracking-wider text-[#8292A8] uppercase">
                          {tabDef.label}
                        </span>
                        <span className="telemetry-num text-[11px] text-[#8292A8]">
                          · {items.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setActiveTab(tabDef.id);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8292A8] transition-colors hover:text-[#F4F6F8]"
                      >
                        <span>Abrir separador</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1117] divide-y divide-white/[0.06]">
                      {items.map((entry) => (
                        <React.Fragment key={entry.id}>
                          {entry.render(entry.tier === 'advanced')}
                        </React.Fragment>
                      ))}
                    </section>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          renderTabContent(activeTab)
        )}
      </div>
    </div>
  );
};
