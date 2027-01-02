import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CloudDownload,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  FolderOpen,
  FolderSearch,
  Gauge,
  HardDrive,
  KeyRound,
  Loader2,
  Monitor,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  ScanSearch,
  Search,
  Server,
  Shield,
  Sliders,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  AppPaths,
  GameplayPresetId,
  GfxBackend,
  HardwareInfo,
  LocalPerformanceSettings,
  NoHesiSettings,
  PerfBackupStatus,
  PerfProfileId,
  ServerConfig,
  TrafficAiStyle,
  UpdateStatus,
} from '../types/ipc';
import { useAppStore, type SettingsSubTab } from '../store/useAppStore';
import {
  detectActivePreset,
  GAMEPLAY_PRESETS,
  getGameplayPreset,
  getGfxBackendShortLabel,
  getPerfProfileLabel,
  GFX_BACKENDS,
  PERF_PROFILES,
  TARGET_FPS_OPTIONS,
} from '../constants/presets';
import {
  ActionButton,
  ConfirmAction,
  CustomDropdown,
  NoHesiCard,
  NoHesiCollapsible,
  NoHesiSegmented,
  SearchInput,
  SliderField,
  StatusDot,
  StepperField,
  ToggleSwitch,
  type DropdownOption,
  type SegmentedOption,
  type StatusDotTone,
} from '../components/ui';

/* -------------------------------------------------------------------------- */
/*                                  Constants                                 */
/* -------------------------------------------------------------------------- */

const PRESET_DISPLAY_LABELS: Record<GameplayPresetId, string> = {
  chill_cruise: 'Passeio Chill',
  nohesi_classic: 'NoHesi Clássico',
  insane_traffic: 'Tráfego Insano',
  wrong_way_chaos: 'Caos Contramão',
};

const TRAFFIC_AI_STYLE_OPTIONS: ReadonlyArray<{
  value: TrafficAiStyle;
  label: string;
  description: string;
}> = [
  {
    value: 'realistic',
    label: 'Realista',
    description: 'Respeita faixas, distâncias de segurança e travagens naturais.',
  },
  {
    value: 'highway_flow',
    label: 'Fluido',
    description: 'Fluxo contínuo em faixas rápidas e lentas (estilo NoHesi).',
  },
  {
    value: 'aggressive',
    label: 'Agressivo',
    description: 'Mudanças de faixa rápidas e menos margem de erro.',
  },
];

const TRAFFIC_AI_MODE_OPTIONS: ReadonlyArray<SegmentedOption<'traffic' | 'random'>> = [
  {
    value: 'traffic',
    label: 'Normal',
    title: 'Segue faixas e sentido de fluxo realista de autoestrada',
  },
  {
    value: 'random',
    label: 'Contramão / Caos',
    title: 'Movimento imprevisível nas faixas com tráfego caótico',
  },
];

const GFX_BACKEND_ORDER: ReadonlyArray<{
  value: GfxBackend;
  label: string;
  hint: string;
}> = [
  { value: 'auto', label: 'Auto', hint: 'DX11 ≤4 GB VRAM · DX12 6 GB+' },
  { value: 'dx11', label: 'DX11', hint: 'DirectX 11 (-gfx dx11 · estável 4 GB)' },
  { value: 'd3d12', label: 'DX12', hint: 'DirectX 12 (-gfx d3d12 · 6 GB+)' },
  { value: 'vulkan', label: 'Vulkan', hint: 'Vulkan (-gfx vk · 6 GB+)' },
];

interface PathCardDef {
  field: keyof AppPaths;
  title: string;
  hint: string;
  required: boolean;
  kind: 'file' | 'folder';
  dialogTitle: string;
  downloadUrl?: string;
}

const SETUP_PATH_CARDS: ReadonlyArray<PathCardDef> = [
  {
    field: 'beamngInstallDir',
    title: 'BeamNG.drive',
    hint: 'Pasta de instalação onde se encontra o BeamNG.drive.exe.',
    required: true,
    kind: 'folder',
    dialogTitle: 'Selecionar pasta de instalação do BeamNG.drive',
  },
  {
    field: 'beamngUserDir',
    title: 'Pasta Utilizador BeamNG',
    hint: 'Perfil local com a subpasta mods/ (ex: %LOCALAPPDATA%\\BeamNG.drive\\0.41).',
    required: true,
    kind: 'folder',
    dialogTitle: 'Selecionar Pasta de Utilizador do BeamNG.drive',
  },
  {
    field: 'beammpLauncherExe',
    title: 'BeamMP-Launcher.exe',
    hint: 'Executável cliente necessário para entrar em servidores multiplayer.',
    required: false,
    kind: 'file',
    dialogTitle: 'Selecionar BeamMP-Launcher.exe',
    downloadUrl: 'https://beammp.com/',
  },
  {
    field: 'beammpServerExe',
    title: 'BeamMP-Server.exe',
    hint: 'Servidor dedicado para alojar sessões NoHesi com tráfego sincronizado.',
    required: false,
    kind: 'file',
    dialogTitle: 'Selecionar BeamMP-Server.exe',
  },
];

const OFFICIAL_LINKS = [
  {
    label: 'BeamMP Client',
    url: 'https://beammp.com/',
    Icon: Download,
  },
  {
    label: 'BeamMP Server',
    url: 'https://github.com/BeamMP/BeamMP-Server/releases',
    Icon: Server,
  },
  {
    label: 'Keymaster',
    url: 'https://keymaster.beammp.com/',
    Icon: KeyRound,
  },
] as const;

const SUBTAB_META: ReadonlyArray<{
  id: SettingsSubTab;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'performance', label: 'Performance', Icon: Cpu },
  { id: 'traffic', label: 'Tráfego & Regras', Icon: Gauge },
  { id: 'server', label: 'Servidor', Icon: Server },
  { id: 'setup', label: 'Caminhos & Setup', Icon: HardDrive },
];

const QUICK_SEARCH_TERMS = [
  'FPS',
  'Vulkan',
  'Polícia',
  'AuthKey',
  'Porta',
  'BeamMP',
  'Mod Sync',
  'GitHub',
] as const;

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimestamp(ts?: number): string {
  if (!ts) return 'Nunca';
  return new Date(ts).toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function normalizeAdminList(list?: string[]): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const cleaned = String(raw ?? '').trim().slice(0, 48);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= 16) break;
  }
  return out;
}

function renderPresetIcon(id: GameplayPresetId, className: string): React.ReactNode {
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

function getUpdateBadgeMeta(
  status: UpdateStatus,
  latestVersion?: string
): { label: string; dot: StatusDotTone; pulse?: boolean; textClass: string } {
  switch (status) {
    case 'checking':
      return { label: 'A verificar...', dot: 'idle', pulse: true, textClass: 'text-[#CBD5E1]' };
    case 'up-to-date':
      return { label: 'Atualizado', dot: 'online', textClass: 'text-[#34D399]' };
    case 'available':
      return {
        label: latestVersion ? `v${latestVersion.replace(/^v/i, '')} disponível` : 'Nova versão',
        dot: 'warning',
        pulse: true,
        textClass: 'text-[#FBBF24]',
      };
    case 'downloading':
      return { label: 'A transferir...', dot: 'warning', pulse: true, textClass: 'text-[#F4F6F8]' };
    case 'ready':
      return { label: 'Pronta a instalar', dot: 'online', pulse: true, textClass: 'text-[#34D399]' };
    case 'error':
      return { label: 'Erro ao verificar', dot: 'error', textClass: 'text-[#FB7185]' };
    case 'not-configured':
      return { label: 'Repo não definido', dot: 'idle', textClass: 'text-[#94A3B8]' };
    default:
      return { label: 'Pronto', dot: 'idle', textClass: 'text-[#94A3B8]' };
  }
}

interface SearchEntry {
  id: string;
  tab: SettingsSubTab;
  title: string;
  keywords: string;
  bare?: boolean;
  render: () => React.ReactNode;
}

/* -------------------------------------------------------------------------- */
/*                               SettingsScreen                               */
/* -------------------------------------------------------------------------- */

export const SettingsScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const modStatus = useAppStore((s) => s.modStatus);
  const updateState = useAppStore((s) => s.updateState);
  const beammpDownloadProgress = useAppStore((s) => s.beammpDownloadProgress);
  const savingPerf = useAppStore((s) => s.savingPerf);
  const isBusy = useAppStore((s) => s.isBusy);

  const activeTab = useAppStore((s) => s.settingsSubTab);
  const setActiveTab = useAppStore((s) => s.setSettingsSubTab);

  const saveAllSettings = useAppStore((s) => s.saveAllSettings);
  const saveLocalPerformance = useAppStore((s) => s.saveLocalPerformance);
  const autoDetectPaths = useAppStore((s) => s.autoDetectPaths);
  const browseAndSetPath = useAppStore((s) => s.browseAndSetPath);
  const downloadBeamMPServer = useAppStore((s) => s.downloadBeamMPServer);
  const syncMod = useAppStore((s) => s.syncMod);
  const restartServer = useAppStore((s) => s.restartServer);
  const setUpdateRepo = useAppStore((s) => s.setUpdateRepo);
  const checkForUpdates = useAppStore((s) => s.checkForUpdates);
  const setUpdatePopoverOpen = useAppStore((s) => s.setUpdatePopoverOpen);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);
  const openLocalPath = useAppStore((s) => s.openLocalPath);
  const addToast = useAppStore((s) => s.addToast);

  // Draft state for manual-save tabs (Traffic & Server) + immediate state for Performance
  const [nohesiDraft, setNohesiDraft] = useState<NoHesiSettings>(config.nohesiSettings);
  const [serverDraft, setServerDraft] = useState<ServerConfig>(config.serverConfig);
  const [perfDraft, setPerfDraft] = useState<LocalPerformanceSettings>(config.localPerformance);

  // Local UI states
  const [searchQuery, setSearchQuery] = useState('');
  const [showAuthKey, setShowAuthKey] = useState(false);
  const [adminInput, setAdminInput] = useState('');
  const [repoInput, setRepoInput] = useState(config.updateRepo || updateState.repo || '');
  const [savingRepo, setSavingRepo] = useState(false);

  // Performance hardware & backup diagnostics
  const [hardwareInfo, setHardwareInfo] = useState<HardwareInfo | null>(null);
  const [loadingHardware, setLoadingHardware] = useState(false);
  const [backupStatus, setBackupStatus] = useState<PerfBackupStatus | null>(null);
  const [applyingPreLaunch, setApplyingPreLaunch] = useState(false);
  const [restoringGraphics, setRestoringGraphics] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const authKeyGroupRef = useRef<HTMLDivElement | null>(null);
  const perfSliderTimerRef = useRef<number | null>(null);
  const pendingPerfFlushRef = useRef<LocalPerformanceSettings | null>(null);

  const lastSyncedNohesiRef = useRef<string>(JSON.stringify(config.nohesiSettings));
  const lastSyncedServerRef = useRef<string>(JSON.stringify(config.serverConfig));
  const lastSyncedPerfRef = useRef<string>(JSON.stringify(config.localPerformance));

  const nohesiDraftRef = useRef(nohesiDraft);
  nohesiDraftRef.current = nohesiDraft;
  const serverDraftRef = useRef(serverDraft);
  serverDraftRef.current = serverDraft;
  const perfDraftRef = useRef(perfDraft);
  perfDraftRef.current = perfDraft;

  // Timed 15s auto-hide for AuthKey
  useEffect(() => {
    if (!showAuthKey) return;
    const timer = window.setTimeout(() => {
      setShowAuthKey(false);
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [showAuthKey]);

  // Flush any debounced localMaxTraffic slider save on unmount
  useEffect(() => {
    return () => {
      if (perfSliderTimerRef.current !== null) {
        window.clearTimeout(perfSliderTimerRef.current);
        perfSliderTimerRef.current = null;
      }
      if (pendingPerfFlushRef.current) {
        const pending = pendingPerfFlushRef.current;
        pendingPerfFlushRef.current = null;
        void saveLocalPerformance(pending);
      }
    };
  }, [saveLocalPerformance]);

  // Sync repo input when config/updater updates
  useEffect(() => {
    setRepoInput(config.updateRepo || updateState.repo || '');
  }, [config.updateRepo, updateState.repo]);

  // Load PC hardware & graphics backup status
  const loadPerfDiagnostics = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    void loadPerfDiagnostics();
  }, [loadPerfDiagnostics]);

  // Reconcile store updates without clobbering active user drafts
  useEffect(() => {
    const serialized = JSON.stringify(config.nohesiSettings);
    if (serialized === lastSyncedNohesiRef.current) return;
    const isDraftDirty = JSON.stringify(nohesiDraftRef.current) !== lastSyncedNohesiRef.current;
    lastSyncedNohesiRef.current = serialized;
    if (!isDraftDirty) {
      setNohesiDraft(config.nohesiSettings);
    } else {
      // Always keep fields owned by Home/Content fresh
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

  /* ------------------------------------------------------------------------ */
  /*                             Derived Telemetry                            */
  /* ------------------------------------------------------------------------ */

  const draftPresetId = useMemo(() => detectActivePreset(nohesiDraft), [nohesiDraft]);

  const isTrafficDirty =
    JSON.stringify(nohesiDraft) !== JSON.stringify(config.nohesiSettings);
  const isServerDirty =
    JSON.stringify(serverDraft) !== JSON.stringify(config.serverConfig);
  const hasUnsavedDrafts = isTrafficDirty || isServerDirty;

  const currentBackend: GfxBackend =
    perfDraft.gfxBackend || (perfDraft.useVulkan ? 'vulkan' : 'auto');

  const adminPlayers = useMemo(
    () => normalizeAdminList(nohesiDraft.adminPlayers),
    [nohesiDraft.adminPlayers]
  );

  const pathsFoundCount = useMemo(
    () => Object.values(detection).filter((d) => d.found).length,
    [detection]
  );
  const missingPathsCount = 4 - pathsFoundCount;

  const currentVersionLabel = updateState.currentVersion?.trim()
    ? `v${updateState.currentVersion.trim().replace(/^v/i, '')}`
    : 'v6.4.0';

  const updateMeta = getUpdateBadgeMeta(updateState.status, updateState.latestVersion);

  const hardwareSummary = hardwareInfo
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
      : 'Deteção automática de hardware disponível no Launcher Electron.';

  const activePerfProfileDef =
    PERF_PROFILES.find((p) => p.id === (perfDraft.perfProfile || 'auto')) ?? PERF_PROFILES[0];

  const activeBackendDef =
    GFX_BACKENDS.find((b) => b.id === currentBackend) ?? GFX_BACKENDS[0];

  const selectedAiStyleDef =
    TRAFFIC_AI_STYLE_OPTIONS.find((s) => s.value === nohesiDraft.trafficAiStyle) ??
    TRAFFIC_AI_STYLE_OPTIONS[1];

  const monitorDropdownOptions = useMemo<DropdownOption<string>[]>(() => {
    const opts: DropdownOption<string>[] = [
      {
        value: '',
        label: 'Automático',
        sublabel: 'Usa o ecrã predefinido do BeamNG.drive',
      },
      {
        value: 'primary',
        label: 'Monitor Principal',
        sublabel: 'Força o monitor principal do Windows',
        badge: 'Principal',
      },
    ];

    const seen = new Set<string>(['', 'primary']);
    for (const disp of hardwareInfo?.displays ?? []) {
      if (seen.has(disp.id)) continue;
      seen.add(disp.id);
      opts.push({
        value: disp.id,
        label: disp.label,
        sublabel: disp.primary ? 'Ecrã Principal · Windows' : `Resolução ${disp.width}×${disp.height}`,
        badge: disp.primary ? 'Principal' : `${disp.width}×${disp.height}`,
      });
    }

    const saved = perfDraft.displayMonitor ?? '';
    if (saved && !seen.has(saved)) {
      opts.push({
        value: saved,
        label: saved,
        sublabel: 'Monitor guardado anteriormente',
      });
    }

    return opts;
  }, [hardwareInfo?.displays, perfDraft.displayMonitor]);

  /* ------------------------------------------------------------------------ */
  /*                                 Handlers                                 */
  /* ------------------------------------------------------------------------ */

  const handleUpdatePerfImmediate = useCallback(
    async (patch: Partial<LocalPerformanceSettings>) => {
      if (perfSliderTimerRef.current !== null) {
        window.clearTimeout(perfSliderTimerRef.current);
        perfSliderTimerRef.current = null;
      }
      pendingPerfFlushRef.current = null;

      const base = perfDraftRef.current;
      let nextBackend: GfxBackend = patch.gfxBackend ?? base.gfxBackend ?? 'auto';
      let nextUseVulkan = patch.useVulkan ?? base.useVulkan;
      if (patch.gfxBackend !== undefined) {
        nextUseVulkan = patch.gfxBackend === 'vulkan';
      } else if (patch.useVulkan !== undefined) {
        nextBackend = patch.useVulkan ? 'vulkan' : 'auto';
      }

      const next: LocalPerformanceSettings = {
        ...base,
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
    },
    [saveLocalPerformance]
  );

  const handleLocalTrafficSliderChange = useCallback(
    (rawValue: number) => {
      const prevCap = perfDraftRef.current.localMaxTraffic;
      const snapped =
        rawValue <= 0 ? 0 : rawValue < 4 ? (prevCap === 0 ? 4 : 0) : Math.min(24, Math.round(rawValue));

      const next: LocalPerformanceSettings = {
        ...perfDraftRef.current,
        localMaxTraffic: snapped,
      };
      setPerfDraft(next);
      pendingPerfFlushRef.current = next;

      if (perfSliderTimerRef.current !== null) {
        window.clearTimeout(perfSliderTimerRef.current);
      }
      perfSliderTimerRef.current = window.setTimeout(() => {
        perfSliderTimerRef.current = null;
        const toSave = pendingPerfFlushRef.current;
        pendingPerfFlushRef.current = null;
        if (!toSave) return;
        void saveLocalPerformance(toSave).then((ok) => {
          if (ok) {
            const latestPerf = useAppStore.getState().config.localPerformance;
            lastSyncedPerfRef.current = JSON.stringify(latestPerf);
            setPerfDraft(latestPerf);
          }
        });
      }, 220);
    },
    [saveLocalPerformance]
  );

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
      if (pendingPerfFlushRef.current) {
        if (perfSliderTimerRef.current !== null) {
          window.clearTimeout(perfSliderTimerRef.current);
          perfSliderTimerRef.current = null;
        }
        const pending = pendingPerfFlushRef.current;
        pendingPerfFlushRef.current = null;
        await saveLocalPerformance(pending);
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
            message: 'Gráficos do BeamNG pré-otimizados com backup reversível criado automaticamente.',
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
          message: res.error || 'Verifica a Pasta Utilizador BeamNG em Caminhos & Setup.',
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
          message: 'settings.json e cloud/settings.json repostos a partir do backup original.',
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

  const handleApplyPresetToDraft = (presetId: GameplayPresetId) => {
    const preset = getGameplayPreset(presetId);
    if (!preset) return;
    setNohesiDraft((prev) => ({
      ...prev,
      ...preset.values,
      presetId: preset.id,
    }));
  };

  const handleAddAdminPlayers = () => {
    const parts = adminInput
      .split(/[,;\n]+/)
      .map((s) => s.trim().slice(0, 48))
      .filter(Boolean);
    if (parts.length === 0) return;

    const merged = normalizeAdminList([...adminPlayers, ...parts]);
    setNohesiDraft((prev) => ({ ...prev, adminPlayers: merged }));
    setAdminInput('');
  };

  const handleRemoveAdminPlayer = (nameToRemove: string) => {
    const targetLower = nameToRemove.toLowerCase();
    const next = adminPlayers.filter((n) => n.toLowerCase() !== targetLower);
    setNohesiDraft((prev) => ({ ...prev, adminPlayers: next }));
  };

  const handleDiscardDrafts = () => {
    lastSyncedNohesiRef.current = JSON.stringify(config.nohesiSettings);
    lastSyncedServerRef.current = JSON.stringify(config.serverConfig);
    setNohesiDraft(config.nohesiSettings);
    setServerDraft(config.serverConfig);
    setAdminInput('');
  };

  const handleSaveDrafts = async (syncAfter: boolean) => {
    const liveNoHesi = useAppStore.getState().config.nohesiSettings;
    const normalizedNearMiss = Math.max(
      nohesiDraft.nearMissDistanceM,
      nohesiDraft.closeCallDistanceM + 0.3
    );

    const cleanedNoHesi: NoHesiSettings = {
      ...nohesiDraft,
      mapId: liveNoHesi.mapId,
      customMapPath: liveNoHesi.customMapPath,
      starterVehicleEnabled: liveNoHesi.starterVehicleEnabled,
      starterVehicleModel: liveNoHesi.starterVehicleModel.trim() || 'etkc',
      starterVehicleConfig: liveNoHesi.starterVehicleConfig.trim(),
      activeSpawnZoneId: liveNoHesi.activeSpawnZoneId || 'default',
      nearMissDistanceM: Number(normalizedNearMiss.toFixed(1)),
      presetId: detectActivePreset(nohesiDraft),
      adminPlayers: normalizeAdminList(nohesiDraft.adminPlayers),
    };

    const cleanedServer: ServerConfig = {
      ...serverDraft,
      port: Math.min(65535, Math.max(1024, Math.round(serverDraft.port || 30814))),
      maxPlayers: Math.min(
        Math.max(32, serverDraft.maxPlayers),
        Math.max(1, Math.round(serverDraft.maxPlayers || 10))
      ),
      maxCars: Math.min(
        Math.max(64, serverDraft.maxCars),
        Math.max(1, Math.round(serverDraft.maxCars || 24))
      ),
    };

    const ok = await saveAllSettings(cleanedServer, cleanedNoHesi, syncAfter);
    if (ok) {
      const latestConfig = useAppStore.getState().config;
      lastSyncedNohesiRef.current = JSON.stringify(latestConfig.nohesiSettings);
      lastSyncedServerRef.current = JSON.stringify(latestConfig.serverConfig);
      setNohesiDraft(latestConfig.nohesiSettings);
      setServerDraft(latestConfig.serverConfig);
    }
  };

  const handleSaveUpdateRepo = async (e: React.FormEvent) => {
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

  /* ------------------------------------------------------------------------ */
  /*                         Shared Modular Controls                          */
  /* ------------------------------------------------------------------------ */

  const renderHardwareStrip = () => (
    <div className="nh-card-in flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-white/[0.08] bg-[#0F1218] px-4 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-white/[0.08] bg-[#141821] text-[#F4F6F8]">
          <Monitor className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="nh-kicker">HARDWARE DETETADO</span>
            {hardwareInfo && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#34D399]">
                <StatusDot status="online" />
                <span>
                  Recomendado: {getPerfProfileLabel(hardwareInfo.recommendedProfile)} ·{' '}
                  {getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}
                </span>
              </span>
            )}
            {backupStatus?.hasBackup && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#FBBF24]">
                <StatusDot status="warning" />
                <span>
                  Backup ativo
                  {backupStatus.activeProfile
                    ? ` (${getPerfProfileLabel(backupStatus.activeProfile)})`
                    : ''}
                </span>
              </span>
            )}
            {savingPerf && (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#94A3B8]">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>A guardar...</span>
              </span>
            )}
          </div>
          <p className="telemetry-num mt-1 truncate text-[12px] font-medium text-[#F4F6F8]">
            {hardwareSummary}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {backupStatus?.hasBackup && (
          <ConfirmAction
            label="Restaurar Originais"
            confirmLabel="Restaurar?"
            variant="danger"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            loading={restoringGraphics}
            disabled={applyingPreLaunch}
            onConfirm={handleRestoreGraphicsBackup}
          />
        )}

        <ActionButton
          variant="secondary"
          size="sm"
          loading={loadingHardware}
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void loadPerfDiagnostics()}
        >
          Detetar Hardware
        </ActionButton>
      </div>
    </div>
  );

  const renderPerfProfileControl = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="nh-label">Perfil Performance</span>
        {perfDraft.perfProfile === 'auto' && hardwareInfo && (
          <span className="telemetry-num text-[10.5px] font-semibold text-[#34D399]">
            Auto → {getPerfProfileLabel(hardwareInfo.recommendedProfile)}
          </span>
        )}
      </div>
      <NoHesiSegmented<PerfProfileId>
        ariaLabel="Perfil Performance"
        value={perfDraft.perfProfile || 'auto'}
        disabled={savingPerf}
        onChange={(val) => void handleUpdatePerfImmediate({ perfProfile: val })}
        options={PERF_PROFILES.map((p) => ({
          value: p.id,
          label: p.shortLabel,
          title: `${p.title} — ${p.description}`,
        }))}
      />
      <p className="text-[11px] leading-snug text-[#94A3B8]">{activePerfProfileDef.description}</p>
    </div>
  );

  const renderTargetFpsControl = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="nh-label">Alvo FPS</span>
        <span className="telemetry-num text-[10.5px] font-semibold text-[#CBD5E1]">
          {perfDraft.targetFps} FPS
        </span>
      </div>
      <NoHesiSegmented<string>
        ariaLabel="Alvo FPS"
        value={String(perfDraft.targetFps)}
        disabled={savingPerf}
        onChange={(val) => void handleUpdatePerfImmediate({ targetFps: Number(val) })}
        options={TARGET_FPS_OPTIONS.map((fps) => ({
          value: String(fps),
          label: `${fps}`,
          title: `Manter alvo de ${fps} FPS`,
        }))}
      />
    </div>
  );

  const renderGfxBackendControl = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="nh-label">Motor Gráfico</span>
        <span className="telemetry-num text-[10.5px] font-semibold text-[#94A3B8]">
          {currentBackend === 'auto' && hardwareInfo
            ? `Auto → ${getGfxBackendShortLabel(hardwareInfo.recommendedBackend)}`
            : activeBackendDef.flagHint}
        </span>
      </div>
      <NoHesiSegmented<GfxBackend>
        ariaLabel="Motor Gráfico"
        value={currentBackend}
        disabled={savingPerf}
        onChange={(val) =>
          void handleUpdatePerfImmediate({
            gfxBackend: val,
            useVulkan: val === 'vulkan',
          })
        }
        options={GFX_BACKEND_ORDER.map((bk) => ({
          value: bk.value,
          label: bk.label,
          title: bk.hint,
        }))}
      />
      <p className="text-[11px] leading-snug text-[#94A3B8]">
        DX11 recomendado em GPUs ≤4 GB VRAM; DX12 e Vulkan indicados para 6 GB+ VRAM.
      </p>
    </div>
  );

  const renderMonitorDropdownControl = () => (
    <CustomDropdown
      label="Monitor de Arranque"
      ariaLabel="Monitor de Arranque"
      value={perfDraft.displayMonitor ?? ''}
      disabled={savingPerf}
      options={monitorDropdownOptions}
      onChange={(val) => void handleUpdatePerfImmediate({ displayMonitor: val })}
    />
  );

  const renderAdaptiveFpsToggle = () => (
    <ToggleSwitch
      id="setting-perf-adaptive"
      label="Auto-FPS Adaptativo"
      description="Ajusta alcance de visão, sombras e FSR 3 dinamicamente se FPS ou VRAM caírem."
      checked={perfDraft.adaptiveFpsEnabled}
      disabled={savingPerf}
      onChange={(checked) => void handleUpdatePerfImmediate({ adaptiveFpsEnabled: checked })}
    />
  );

  const renderPreOptimizeToggle = () => (
    <ToggleSwitch
      id="setting-perf-preopt"
      label="Otimizar antes de Abrir o Jogo"
      description="Aplica o perfil gráfico automaticamente com backup reversível antes de abrir o BeamNG."
      checked={perfDraft.preOptimizeBeforeLaunch !== false}
      disabled={savingPerf}
      onChange={(checked) => void handleUpdatePerfImmediate({ preOptimizeBeforeLaunch: checked })}
    />
  );

  const renderLocalMaxTrafficSlider = () => (
    <SliderField
      id="setting-perf-local-cap"
      label="Limite Local de Tráfego"
      description="Limita carros IA apenas no teu PC (0 = Auto / segue o limite da sala)."
      min={0}
      max={24}
      step={1}
      value={perfDraft.localMaxTraffic}
      accent="crimson"
      formatValue={(val) =>
        val <= 0
          ? hardwareInfo && hardwareInfo.recommendedTrafficCap > 0
            ? `Auto (${hardwareInfo.recommendedTrafficCap} rec.)`
            : `Auto (${nohesiDraft.trafficCount})`
          : `${val} carros`
      }
      onChange={handleLocalTrafficSliderChange}
    />
  );

  const renderForceSimpleTrafficToggle = () => (
    <ToggleSwitch
      id="setting-perf-simple-traffic"
      label="Forçar Simple Traffic (Local)"
      description="Usa modelos simplificados apenas no teu PC (+15–30% FPS)."
      checked={perfDraft.forceSimpleTraffic}
      disabled={savingPerf}
      onChange={(checked) => void handleUpdatePerfImmediate({ forceSimpleTraffic: checked })}
    />
  );

  const renderLightHudToggle = () => (
    <ToggleSwitch
      id="setting-perf-light-hud"
      label="HUD Leve (10 Hz)"
      description="Atualiza o HUD a 10 Hz em vez de 15 Hz para poupar CPU e UI CEF."
      checked={perfDraft.lightHudMode}
      disabled={savingPerf}
      onChange={(checked) => void handleUpdatePerfImmediate({ lightHudMode: checked })}
    />
  );

  const renderApplyPreLaunchAction = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-white/[0.08] bg-[#141821] px-3.5 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-semibold text-[#F4F6F8]">
          Aplicar Pré-Otimização Manualmente
        </div>
        <p className="mt-0.5 text-[11px] text-[#94A3B8]">
          Escreve o perfil ativo nos ficheiros do BeamNG agora mesmo (cria backup pristine se não
          existir).
        </p>
      </div>
      <ActionButton
        variant="secondary"
        size="sm"
        loading={applyingPreLaunch}
        disabled={restoringGraphics}
        icon={<Sparkles className="h-3.5 w-3.5 text-[#E11D48]" />}
        onClick={() => void handleApplyPreLaunchNow()}
      >
        Aplicar Otimização Agora
      </ActionButton>
    </div>
  );

  const renderTrafficPresetsGrid = () => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="nh-kicker">PRESETS DE TRÁFEGO &amp; REGRAS</span>
          {draftPresetId === 'custom' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#FBBF24]">
              <Sliders className="h-2.5 w-2.5" />
              <span>Personalizado</span>
            </span>
          )}
        </div>
        <span className="telemetry-num text-[11px] text-[#64748B]">
          {nohesiDraft.trafficCount} carros · {nohesiDraft.trafficSpeedKmh} km/h · Risco{' '}
          {nohesiDraft.trafficRisk.toFixed(2)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {GAMEPLAY_PRESETS.map((preset) => {
          const isActive = draftPresetId === preset.id;
          const displayLabel = PRESET_DISPLAY_LABELS[preset.id];
          const styleShort =
            preset.values.trafficAiStyle === 'aggressive'
              ? 'Agressivo'
              : preset.values.trafficAiStyle === 'highway_flow'
                ? 'Fluido'
                : 'Realista';

          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleApplyPresetToDraft(preset.id)}
              className={`group flex flex-col justify-between rounded-[10px] border bg-[#0F1218] p-3.5 text-left transition-[border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.985] ${
                isActive
                  ? 'border-[#E11D48] bg-[#141821]'
                  : 'border-white/[0.08] hover:border-white/[0.22] hover:bg-[#141821]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {renderPresetIcon(
                      preset.id,
                      `h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#E11D48]' : 'text-[#94A3B8]'}`
                    )}
                    <span className="truncate text-[13px] font-bold text-[#F4F6F8]">
                      {displayLabel}
                    </span>
                  </div>

                  <span
                    className={`shrink-0 rounded-[4px] px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.06em] uppercase ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#090B0E]'
                        : 'border border-white/[0.08] bg-[#141821] text-[#94A3B8]'
                    }`}
                  >
                    {isActive ? 'Ativo' : preset.tag}
                  </span>
                </div>

                <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-[#94A3B8]">
                  {preset.description}
                </p>
              </div>

              <div className="telemetry-num mt-3 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[10.5px] text-[#64748B]">
                <span>
                  {preset.values.trafficCount} carros · {preset.values.trafficSpeedKmh} km/h
                </span>
                <span className={isActive ? 'font-semibold text-[#CBD5E1]' : ''}>
                  {styleShort}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderTrafficCountSlider = () => (
    <SliderField
      id="setting-traffic-count"
      label="Quantidade de Tráfego"
      description="Número de veículos IA ativos na autoestrada (2 leve · 12 clássico · 24 extremo)."
      min={2}
      max={24}
      step={1}
      value={nohesiDraft.trafficCount}
      accent="crimson"
      formatValue={(v) => `${v} carros`}
      onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficCount: val }))}
    />
  );

  const renderTrafficSpeedSlider = () => (
    <SliderField
      id="setting-traffic-speed"
      label="Velocidade Alvo (km/h)"
      description="Velocidade média de cruzeiro dos carros IA na autoestrada (60–180 km/h)."
      min={60}
      max={180}
      step={5}
      unit="km/h"
      value={nohesiDraft.trafficSpeedKmh}
      accent="crimson"
      onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficSpeedKmh: val }))}
    />
  );

  const renderTrafficAiStyleControl = () => (
    <div className="space-y-2">
      <span className="nh-label">Estilo de IA</span>
      <NoHesiSegmented<TrafficAiStyle>
        ariaLabel="Estilo de IA"
        value={nohesiDraft.trafficAiStyle}
        onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficAiStyle: val }))}
        options={TRAFFIC_AI_STYLE_OPTIONS.map((opt) => ({
          value: opt.value,
          label: opt.label,
          title: opt.description,
        }))}
      />
      <p className="text-[11px] leading-snug text-[#94A3B8]">{selectedAiStyleDef.description}</p>
    </div>
  );

  const renderTrafficRiskSlider = () => (
    <SliderField
      id="setting-traffic-risk"
      label="Risco / Ritmo"
      description="Intensidade de ultrapassagens e manobras da IA (0.10 calmo · 1.00 extremo)."
      min={0.1}
      max={1.0}
      step={0.05}
      value={nohesiDraft.trafficRisk}
      accent="crimson"
      formatValue={(v) => v.toFixed(2)}
      onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficRisk: val }))}
    />
  );

  const renderTrafficAiModeControl = () => (
    <div className="space-y-2">
      <span className="nh-label">Modo Tráfego</span>
      <NoHesiSegmented<'traffic' | 'random'>
        ariaLabel="Modo Tráfego"
        value={nohesiDraft.trafficAiMode}
        onChange={(val) => setNohesiDraft((p) => ({ ...p, trafficAiMode: val }))}
        options={TRAFFIC_AI_MODE_OPTIONS}
      />
    </div>
  );

  const renderFleetToggles = {
    modernTrafficFleet: () => (
      <ToggleSwitch
        id="setting-traffic-modern"
        label="Frota Moderna"
        description="Prioriza carros modernos e limpos (sem camiões lentos ou sucata)."
        checked={Boolean(nohesiDraft.modernTrafficFleet)}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, modernTrafficFleet: checked }))}
      />
    ),
    trafficSignalsAndLights: () => (
      <ToggleSwitch
        id="setting-traffic-signals"
        label="Piscas, Faróis & Sinais"
        description="IA liga faróis, usa piscas ao mudar de faixa e respeita sinais."
        checked={Boolean(nohesiDraft.trafficSignalsAndLights)}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, trafficSignalsAndLights: checked }))}
      />
    ),
    trafficPoliceEnabled: () => (
      <ToggleSwitch
        id="setting-traffic-police"
        label="Polícia IA no Tráfego"
        description="Adiciona patrulhas policiais que perseguem excessos de velocidade."
        accent="crimson"
        checked={Boolean(nohesiDraft.trafficPoliceEnabled)}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, trafficPoliceEnabled: checked }))}
      />
    ),
    autoSpawnTraffic: () => (
      <ToggleSwitch
        id="setting-traffic-autospawn"
        label="Gerar Tráfego Automaticamente"
        description="Arranca o tráfego e o NoHesi sozinhos ao entrar na sala."
        checked={Boolean(nohesiDraft.autoSpawnTraffic)}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, autoSpawnTraffic: checked }))}
      />
    ),
    smartTrafficVariance: () => (
      <ToggleSwitch
        id="setting-traffic-variance"
        label="Velocidades Variadas por Faixa"
        description="Divide a IA entre carros lentos, cruzeiro e faixas rápidas."
        checked={Boolean(nohesiDraft.smartTrafficVariance)}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, smartTrafficVariance: checked }))}
      />
    ),
    smartTrafficRecycle: () => (
      <ToggleSwitch
        id="setting-traffic-recycle"
        label="Reciclagem Contínua de Tráfego"
        description="Reposiciona automaticamente carros presos ou muito atrás."
        checked={Boolean(nohesiDraft.smartTrafficRecycle)}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, smartTrafficRecycle: checked }))}
      />
    ),
    simpleTrafficVehicles: () => (
      <ToggleSwitch
        id="setting-traffic-simple-global"
        label="Simple Traffic na Sala (Global)"
        description="Modelos simplificados para toda a sala (mais leve no CPU de todos)."
        checked={Boolean(nohesiDraft.simpleTrafficVehicles)}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, simpleTrafficVehicles: checked }))}
      />
    ),
  };

  const renderScoringControls = {
    minScoreSpeedKmh: () => (
      <SliderField
        id="setting-min-score-speed"
        label="Velocidade Mínima para Pontuar"
        description="Velocidade mínima para acumular pontos e combos NoHesi (40–160 km/h)."
        min={40}
        max={160}
        step={5}
        unit="km/h"
        value={nohesiDraft.minScoreSpeedKmh}
        accent="crimson"
        onChange={(val) => setNohesiDraft((p) => ({ ...p, minScoreSpeedKmh: val }))}
      />
    ),
    nearMissDistanceM: () => (
      <SliderField
        id="setting-near-miss"
        label="Distância Near-Miss"
        description="Margem máxima de passagem rente para registar Near-Miss (1.5–5.0 m)."
        min={1.5}
        max={5.0}
        step={0.1}
        value={nohesiDraft.nearMissDistanceM}
        accent="crimson"
        formatValue={(v) => `${v.toFixed(1)} m`}
        onChange={(val) =>
          setNohesiDraft((p) => ({
            ...p,
            nearMissDistanceM: val,
            closeCallDistanceM: Math.min(p.closeCallDistanceM, Number((val - 0.3).toFixed(1))),
          }))
        }
      />
    ),
    closeCallDistanceM: () => (
      <SliderField
        id="setting-close-call"
        label="Distância Close-Call (Bónus)"
        description="Margem ultra-curta que ativa o bónus Close-Call extra (0.8–3.5 m)."
        min={0.8}
        max={3.5}
        step={0.1}
        value={nohesiDraft.closeCallDistanceM}
        accent="crimson"
        formatValue={(v) => `${v.toFixed(1)} m`}
        onChange={(val) =>
          setNohesiDraft((p) => ({
            ...p,
            closeCallDistanceM: val,
            nearMissDistanceM: Math.max(p.nearMissDistanceM, Number((val + 0.3).toFixed(1))),
          }))
        }
      />
    ),
    multiplierDecaySec: () => (
      <SliderField
        id="setting-combo-decay"
        label="Tempo de Decay do Combo"
        description="Segundos sem cortes antes de o multiplicador começar a descer (2–15 s)."
        min={2}
        max={15}
        step={0.5}
        value={nohesiDraft.multiplierDecaySec}
        accent="crimson"
        formatValue={(v) => `${v.toFixed(1)} s`}
        onChange={(val) => setNohesiDraft((p) => ({ ...p, multiplierDecaySec: val }))}
      />
    ),
    crashResetsCombo: () => (
      <ToggleSwitch
        id="setting-crash-resets-combo"
        label="Colisão Reseta Combo"
        description="Se bateres num carro ou rail, o multiplicador volta imediatamente a x1.0."
        accent="crimson"
        checked={nohesiDraft.crashResetsCombo}
        onChange={(checked) => setNohesiDraft((p) => ({ ...p, crashResetsCombo: checked }))}
      />
    ),
  };

  const renderServerNameInput = () => (
    <div className="space-y-1.5">
      <label htmlFor="settings-server-name" className="nh-label">
        Nome da Sala
      </label>
      <input
        id="settings-server-name"
        type="text"
        value={serverDraft.name}
        onChange={(e) => setServerDraft((p) => ({ ...p, name: e.target.value }))}
        placeholder="NoHesi PT · Autoestrada"
        className="h-9 w-full rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 text-[12.5px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.32]"
      />
    </div>
  );

  const renderServerDescriptionInput = () => (
    <div className="space-y-1.5">
      <label htmlFor="settings-server-description" className="nh-label">
        Descrição
      </label>
      <input
        id="settings-server-description"
        type="text"
        value={serverDraft.description}
        onChange={(e) => setServerDraft((p) => ({ ...p, description: e.target.value }))}
        placeholder="Tráfego denso & Leaderboard NoHesi"
        className="h-9 w-full rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 text-[12.5px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.32]"
      />
    </div>
  );

  const renderAuthKeyControl = () => {
    const hasKey = Boolean(serverDraft.authKey.trim());
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="settings-server-authkey" className="nh-label">
              AuthKey Keymaster
            </label>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                hasKey
                  ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                  : 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]'
              }`}
            >
              <StatusDot status={hasKey ? 'online' : 'warning'} />
              <span>{hasKey ? 'Definida' : 'Em falta'}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => void openExternalUrl('https://keymaster.beammp.com/')}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#94A3B8] transition-colors hover:text-[#FFFFFF]"
          >
            <KeyRound className="h-3 w-3 text-[#E11D48]" />
            <span>Obter Keymaster</span>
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
            placeholder="Cola aqui a AuthKey gratuita do Keymaster"
            className="telemetry-num h-9 w-full rounded-[7px] border border-white/[0.10] bg-[#0B0E13] py-2 pr-10 pl-3 text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.32]"
          />
          <button
            type="button"
            onClick={() => setShowAuthKey((v) => !v)}
            aria-label={showAuthKey ? 'Ocultar AuthKey' : 'Mostrar AuthKey'}
            title={showAuthKey ? 'Ocultar AuthKey' : 'Revelar AuthKey durante 15s'}
            className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded-[5px] text-[#94A3B8] transition-colors hover:bg-[#151A24] hover:text-[#FFFFFF]"
          >
            {showAuthKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>
        <p className="text-[11px] text-[#64748B]">
          Oculta automaticamente após 15s ou ao sair do campo. Obrigatória para alojar sala BeamMP.
        </p>
      </div>
    );
  };

  const renderServerPrivateToggle = () => (
    <ToggleSwitch
      id="setting-server-private"
      label="Sala Privada"
      description={
        serverDraft.isPrivate
          ? 'Apenas acessível por Direct Connect (IP:Porta) ou convite direto.'
          : 'Visível na lista pública de servidores do BeamMP.'
      }
      checked={serverDraft.isPrivate}
      onChange={(checked) => setServerDraft((p) => ({ ...p, isPrivate: checked }))}
    />
  );

  const renderServerPortStepper = () => (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-semibold text-[#F4F6F8]">Porta UDP</div>
        <p className="mt-0.5 text-[11px] text-[#94A3B8]">
          Porta TCP/UDP do servidor BeamMP (padrão 30814 · 1024–65535).
        </p>
      </div>
      <StepperField
        id="settings-server-port"
        ariaLabel="Porta UDP"
        min={1024}
        max={65535}
        step={1}
        value={serverDraft.port}
        onChange={(val) => setServerDraft((p) => ({ ...p, port: val }))}
      />
    </div>
  );

  const renderServerMaxPlayersStepper = () => (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-semibold text-[#F4F6F8]">Máx. Jogadores</div>
        <p className="mt-0.5 text-[11px] text-[#94A3B8]">
          Número máximo de jogadores simultâneos na sala (1–32).
        </p>
      </div>
      <StepperField
        id="settings-server-maxplayers"
        ariaLabel="Máx. Jogadores"
        min={1}
        max={Math.max(32, serverDraft.maxPlayers)}
        step={1}
        value={serverDraft.maxPlayers}
        onChange={(val) => setServerDraft((p) => ({ ...p, maxPlayers: val }))}
      />
    </div>
  );

  const renderServerMaxCarsStepper = () => {
    const recommendedMin = Math.min(64, nohesiDraft.trafficCount + 4);
    const isBelowHeadroom = serverDraft.maxCars < recommendedMin;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-[#F4F6F8]">Máx. Carros</div>
            <p className="mt-0.5 text-[11px] text-[#94A3B8]">
              Limite de veículos na sala (1–64). Tráfego partilhado recomenda{' '}
              <span className="telemetry-num text-[#CBD5E1]">≥ {recommendedMin}</span> (
              {nohesiDraft.trafficCount} IA + 4 de margem).
            </p>
          </div>
          <StepperField
            id="settings-server-maxcars"
            ariaLabel="Máx. Carros"
            min={1}
            max={Math.max(64, serverDraft.maxCars)}
            step={1}
            value={serverDraft.maxCars}
            onChange={(val) => setServerDraft((p) => ({ ...p, maxCars: val }))}
          />
        </div>

        {isBelowHeadroom && (
          <div className="flex items-center justify-between gap-2 rounded-[7px] border border-[#F59E0B]/30 border-l-[3px] border-l-[#F59E0B] bg-[#F59E0B]/10 px-3 py-1.5 text-[11px] text-[#FDE68A]">
            <span>
              Margem curta para {nohesiDraft.trafficCount} carros IA — recomenda-se pelo menos{' '}
              <strong className="telemetry-num">{recommendedMin}</strong>.
            </span>
            <button
              type="button"
              onClick={() => setServerDraft((p) => ({ ...p, maxCars: recommendedMin }))}
              className="shrink-0 font-bold text-[#FFFFFF] underline decoration-white/40 underline-offset-2 hover:decoration-white"
            >
              Ajustar p/ {recommendedMin}
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderAdminPlayersManager = () => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="nh-label">Administradores da Sala</span>
          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
            Nomes BeamMP autorizados a usar /setspawn, spawns e barreiras (vazio = apenas o host).
          </p>
        </div>
        <span className="telemetry-num rounded-[5px] border border-white/[0.08] bg-[#0B0E13] px-2 py-0.5 text-[10.5px] font-semibold text-[#CBD5E1]">
          {adminPlayers.length} / 16
        </span>
      </div>

      <div className="flex items-center gap-2">
        <input
          id="settings-server-admin-input"
          type="text"
          value={adminInput}
          disabled={adminPlayers.length >= 16}
          onChange={(e) => setAdminInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddAdminPlayers();
            }
          }}
          placeholder="Nome do jogador BeamMP (ex: David_PT)..."
          className="telemetry-num h-9 min-w-0 flex-1 rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.32] disabled:opacity-45"
        />
        <ActionButton
          variant="secondary"
          size="md"
          disabled={!adminInput.trim() || adminPlayers.length >= 16}
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={handleAddAdminPlayers}
        >
          Adicionar
        </ActionButton>
      </div>

      {adminPlayers.length === 0 ? (
        <div className="rounded-[7px] border border-white/[0.06] bg-[#0B0E13] px-3 py-2 text-[11px] text-[#64748B]">
          Nenhum administrador extra definido — apenas o host local tem permissões de gestão.
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {adminPlayers.map((playerName) => (
            <span
              key={playerName}
              className="telemetry-num inline-flex items-center gap-1.5 rounded-[6px] border border-white/[0.10] bg-[#141821] py-1 pr-1.5 pl-2.5 text-[11.5px] font-semibold text-[#F4F6F8]"
            >
              <Users className="h-3 w-3 text-[#94A3B8]" />
              <span>{playerName}</span>
              <button
                type="button"
                aria-label={`Remover admin ${playerName}`}
                onClick={() => handleRemoveAdminPlayer(playerName)}
                className="inline-flex h-4 w-4 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#E11D48]/20 hover:text-[#FDA4AF]"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );

  const renderServerDebugToggle = () => (
    <ToggleSwitch
      id="setting-server-debug"
      label="Modo Debug BeamMP"
      description="Ativa logs detalhados de diagnóstico na consola do servidor BeamMP."
      checked={serverDraft.debug}
      onChange={(checked) => setServerDraft((p) => ({ ...p, debug: checked }))}
    />
  );

  const renderSetupReadinessStrip = () => {
    const allReady = pathsFoundCount === 4;
    const pct = Math.round((pathsFoundCount / 4) * 100);

    return (
      <div className="nh-card-in rounded-[10px] border border-white/[0.08] bg-[#0F1218] px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <StatusDot status={allReady ? 'online' : 'warning'} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="telemetry-num text-[13px] font-bold text-[#F4F6F8]">
                  {pathsFoundCount}/4 Caminhos Prontos
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    allReady
                      ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                      : 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]'
                  }`}
                >
                  {allReady
                    ? 'Tudo detetado'
                    : `${missingPathsCount} em falta`}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                Configura os executáveis e pastas locais do BeamNG.drive e BeamMP.
              </p>
            </div>
          </div>

          <ActionButton
            variant="primary"
            size="sm"
            loading={isBusy.detecting}
            icon={<ScanSearch className="h-3.5 w-3.5" />}
            onClick={() => void autoDetectPaths()}
          >
            {isBusy.detecting ? 'A analisar discos...' : 'Auto-Detetar Tudo'}
          </ActionButton>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#141821]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              allReady ? 'bg-[#10B981]' : 'bg-[#FFFFFF]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  const renderSinglePathCard = (card: PathCardDef) => {
    const status = detection[card.field];
    const currentVal = config.paths[card.field] || status.path;
    const isServerCard = card.field === 'beammpServerExe';
    const dotTone: StatusDotTone = status.found
      ? 'online'
      : card.required
        ? 'warning'
        : 'idle';

    return (
      <NoHesiCard
        key={card.field}
        padding="sm"
        surface="default"
        className="flex flex-col justify-between"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <StatusDot status={dotTone} size="md" />
              <h3 className="truncate text-[13px] font-bold text-[#F4F6F8]">{card.title}</h3>
            </div>

            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                status.found
                  ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                  : card.required
                    ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]'
                    : 'border-white/[0.08] bg-[#141821] text-[#94A3B8]'
              }`}
            >
              {status.found ? 'Detetado' : card.required ? 'Obrigatório' : 'Opcional'}
            </span>
          </div>

          <p className="mt-1 text-[11px] leading-snug text-[#94A3B8]">{card.hint}</p>

          <div className="mt-2.5 rounded-[7px] border border-white/[0.08] bg-[#0B0E13] px-2.5 py-2">
            <div
              title={currentVal || undefined}
              className="telemetry-num selectable truncate text-[11px] text-[#CBD5E1]"
            >
              {currentVal || 'Nenhum caminho configurado'}
            </div>
            {status.detail && (
              <div className="mt-0.5 truncate text-[10px] text-[#64748B]">{status.detail}</div>
            )}
          </div>

          {isServerCard && (isBusy.downloadingBeamMP || beammpDownloadProgress) && (
            <div className="mt-2.5 rounded-[7px] border border-white/[0.08] bg-[#0B0E13] p-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={`truncate font-semibold ${
                    beammpDownloadProgress?.stage === 'error'
                      ? 'text-[#FB7185]'
                      : beammpDownloadProgress?.stage === 'done'
                        ? 'text-[#34D399]'
                        : 'text-[#F4F6F8]'
                  }`}
                >
                  {beammpDownloadProgress?.message || 'A transferir BeamMP-Server...'}
                </span>
                <span className="telemetry-num shrink-0 font-bold text-[#FFFFFF]">
                  {beammpDownloadProgress?.stage === 'resolving'
                    ? '...'
                    : `${beammpDownloadProgress?.percent ?? 0}%`}
                </span>
              </div>

              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#141821]">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    beammpDownloadProgress?.stage === 'error'
                      ? 'bg-[#E11D48]'
                      : beammpDownloadProgress?.stage === 'done'
                        ? 'bg-[#10B981]'
                        : 'bg-[#FFFFFF]'
                  }`}
                  style={{
                    width:
                      beammpDownloadProgress?.stage === 'resolving'
                        ? '35%'
                        : `${Math.max(4, Math.min(100, beammpDownloadProgress?.percent ?? 0))}%`,
                  }}
                />
              </div>

              {beammpDownloadProgress &&
                (beammpDownloadProgress.downloadedBytes > 0 ||
                  beammpDownloadProgress.totalBytes > 0) && (
                  <div className="telemetry-num mt-1 flex items-center justify-between text-[10px] text-[#64748B]">
                    <span>
                      {formatBytes(beammpDownloadProgress.downloadedBytes)}
                      {beammpDownloadProgress.totalBytes > 0
                        ? ` / ${formatBytes(beammpDownloadProgress.totalBytes)}`
                        : ''}
                    </span>
                    <span>BeamMP-Server · GitHub Oficial</span>
                  </div>
                )}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5">
          {isServerCard && (
            <ActionButton
              variant={status.found ? 'secondary' : 'primary'}
              size="xs"
              loading={isBusy.downloadingBeamMP}
              icon={<Download className="h-3 w-3" />}
              onClick={() => void downloadBeamMPServer()}
            >
              {isBusy.downloadingBeamMP
                ? 'A transferir...'
                : 'Descarregar BeamMP-Server'}
            </ActionButton>
          )}

          {card.downloadUrl && !status.found && (
            <ActionButton
              variant="ghost"
              size="xs"
              icon={<ExternalLink className="h-3 w-3" />}
              onClick={() => void openExternalUrl(card.downloadUrl!)}
            >
              Descarregar
            </ActionButton>
          )}

          <ActionButton
            variant="ghost"
            size="xs"
            disabled={!currentVal}
            icon={<FolderOpen className="h-3 w-3" />}
            onClick={() => currentVal && void openLocalPath(currentVal)}
          >
            Abrir Pasta
          </ActionButton>

          <ActionButton
            variant="secondary"
            size="xs"
            disabled={isServerCard && isBusy.downloadingBeamMP}
            icon={<FolderSearch className="h-3 w-3" />}
            onClick={() => void browseAndSetPath(card.field, card.kind, card.dialogTitle)}
          >
            Escolher
          </ActionButton>
        </div>
      </NoHesiCard>
    );
  };

  const renderModSyncCard = () => {
    const targets = [
      {
        label: 'Client ZIP',
        shortDest: 'Resources/Client/NoHesi.zip',
        target: modStatus.serverClientZip,
      },
      {
        label: 'Server Plugin',
        shortDest: 'Resources/Server/NoHesi/main.lua',
        target: modStatus.serverPlugin,
      },
      {
        label: 'Solo ZIP',
        shortDest: 'BeamNG/mods/NoHesi.zip',
        target: modStatus.beamngSoloZip,
      },
    ];

    return (
      <NoHesiCard
        kicker="DEPLOY DO MOD"
        title="Sincronização do Mod NoHesi"
        subtitle="Empacota o cliente Lua + HUD + Speedo e instala no servidor e no Modo Solo."
        headerRight={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
              modStatus.inSync
                ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                : 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]'
            }`}
          >
            <StatusDot status={modStatus.inSync ? 'online' : 'warning'} />
            <span>{modStatus.inSync ? 'Sincronizado' : 'Pendente'}</span>
          </span>
        }
        className="flex flex-col justify-between"
        bodyClassName="flex flex-1 flex-col justify-between gap-3"
      >
        <div className="space-y-2.5">
          {modStatus.pendingServerRestart && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border border-[#F59E0B]/35 border-l-[3px] border-l-[#F59E0B] bg-[#F59E0B]/10 px-3 py-2 text-[11px] text-[#FDE68A]">
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                <span className="truncate font-medium">
                  Reinicia a sala para aplicar as novas alterações do mod.
                </span>
              </div>
              <ActionButton
                variant="secondary"
                size="xs"
                loading={isBusy.serverAction}
                icon={<RotateCw className="h-3 w-3" />}
                onClick={() => void restartServer()}
              >
                Reiniciar Sala
              </ActionButton>
            </div>
          )}

          {!modStatus.inSync && !modStatus.pendingServerRestart && modStatus.outOfSyncReason && (
            <div className="rounded-[7px] border border-[#F59E0B]/30 border-l-[3px] border-l-[#F59E0B] bg-[#F59E0B]/[0.08] px-3 py-2 text-[11px] text-[#FDE68A]">
              {modStatus.outOfSyncReason}
            </div>
          )}

          <div className="space-y-2">
            {targets.map(({ label, shortDest, target }) => (
              <div
                key={label}
                title={target.path || 'Caminho ainda não configurado'}
                className="flex items-center justify-between gap-3 rounded-[7px] border border-white/[0.08] bg-[#0B0E13] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <StatusDot status={target.exists ? 'online' : 'warning'} size="md" />
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-[#F4F6F8]">{label}</div>
                    <div className="telemetry-num truncate text-[10.5px] text-[#64748B]">
                      {target.path || shortDest}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[10.5px] font-semibold ${
                    target.exists ? 'text-[#34D399]' : 'text-[#FBBF24]'
                  }`}
                >
                  {target.exists ? 'OK' : 'Em falta'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
          <span className="telemetry-num text-[11px] text-[#64748B]">
            Última sync: {formatTimestamp(modStatus.lastSyncedAt || config.lastModSyncAt)}
          </span>
          <ActionButton
            variant="primary"
            size="sm"
            loading={isBusy.syncing}
            icon={<PackageCheck className="h-3.5 w-3.5" />}
            onClick={() => void syncMod()}
          >
            {isBusy.syncing ? 'A sincronizar...' : 'Sincronizar Mod Agora'}
          </ActionButton>
        </div>
      </NoHesiCard>
    );
  };

  const renderUpdatesAndLinksCard = () => (
    <NoHesiCard
      kicker="LAUNCHER & RECURSOS"
      title="Atualizações & Links Oficiais"
      headerRight={
        <div className="flex items-center gap-1.5">
          <span className="telemetry-num rounded-[5px] border border-white/[0.10] bg-[#141821] px-2 py-0.5 text-[11px] font-bold text-[#F4F6F8]">
            {currentVersionLabel}
          </span>
          <span className="rounded-[5px] border border-white/[0.08] bg-[#0B0E13] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
            {updateState.isPortable ? 'Portátil' : 'Instalador'}
          </span>
        </div>
      }
      className="flex flex-col justify-between"
      bodyClassName="flex flex-1 flex-col justify-between gap-3"
    >
      <div className="space-y-3">
        {/* Live Update Status + Buttons */}
        <div className="rounded-[8px] border border-white/[0.08] bg-[#0B0E13] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StatusDot status={updateMeta.dot} pulse={updateMeta.pulse} size="md" />
              <span className={`text-[12px] font-bold ${updateMeta.textClass}`}>
                {updateMeta.label}
              </span>
            </div>
            {updateState.checkedAt && (
              <span className="telemetry-num text-[10px] text-[#64748B]">
                Verificado: {formatTimestamp(updateState.checkedAt)}
              </span>
            )}
          </div>

          {updateState.status === 'downloading' && (
            <div className="mt-2.5">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="truncate text-[#CBD5E1]">
                  {updateState.assetName || 'A transferir atualização...'}
                </span>
                <span className="telemetry-num font-bold text-[#FFFFFF]">
                  {Math.round(updateState.downloadPercent)}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#141821]">
                <div
                  className="h-full rounded-full bg-[#E11D48] transition-all duration-150"
                  style={{
                    width: `${Math.max(2, Math.min(100, updateState.downloadPercent))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {updateState.status === 'error' && updateState.error && (
            <div className="mt-2 rounded-[6px] border border-[#E11D48]/35 border-l-[3px] border-l-[#E11D48] bg-[#E11D48]/10 px-2.5 py-1.5 text-[11px] text-[#FECDD3]">
              {updateState.error}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ActionButton
              variant="secondary"
              size="sm"
              loading={updateState.status === 'checking'}
              disabled={updateState.status === 'downloading'}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void checkForUpdates(false)}
            >
              Procurar Atualizações
            </ActionButton>

            <ActionButton
              variant={
                updateState.status === 'available' || updateState.status === 'ready'
                  ? 'primary'
                  : 'ghost'
              }
              size="sm"
              icon={<CloudDownload className="h-3.5 w-3.5" />}
              onClick={() => setUpdatePopoverOpen(true)}
            >
              Ver Detalhes
            </ActionButton>
          </div>
        </div>

        {/* Collapsible GitHub Repository Config */}
        <NoHesiCollapsible
          title="Repositório GitHub"
          summary={updateState.repo || config.updateRepo || 'Não configurado'}
          actionLabelClosed="Configurar"
          actionLabelOpen="Ocultar"
        >
          <form onSubmit={handleSaveUpdateRepo} className="space-y-2.5">
            <label htmlFor="settings-update-repo" className="nh-label">
              Repositório GitHub Releases (owner/repo)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="settings-update-repo"
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="utilizador/repositorio"
                className="telemetry-num h-9 min-w-0 flex-1 rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.32]"
              />
              <ActionButton
                type="submit"
                variant="secondary"
                size="md"
                loading={savingRepo}
                disabled={
                  updateState.status === 'checking' || updateState.status === 'downloading'
                }
                icon={<Save className="h-3.5 w-3.5" />}
              >
                Guardar &amp; Verificar
              </ActionButton>
            </div>
          </form>
        </NoHesiCollapsible>
      </div>

      {/* Compact 3-Link Strip */}
      <div className="border-t border-white/[0.07] pt-3">
        <span className="nh-kicker mb-2">LINKS OFICIAIS</span>
        <div className="grid grid-cols-3 gap-2">
          {OFFICIAL_LINKS.map(({ label, url, Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => void openExternalUrl(url)}
              className="flex items-center justify-between gap-1.5 rounded-[7px] border border-white/[0.08] bg-[#141821] px-2.5 py-2 text-left text-[11px] font-semibold text-[#CBD5E1] transition-colors hover:border-white/[0.22] hover:bg-[#1A2130] hover:text-[#FFFFFF] active:scale-[0.98]"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
                <span className="truncate">{label}</span>
              </span>
              <ExternalLink className="h-3 w-3 shrink-0 text-[#64748B]" />
            </button>
          ))}
        </div>
      </div>
    </NoHesiCard>
  );

  /* ------------------------------------------------------------------------ */
  /*                      Cross-Tab Instant Search Index                      */
  /* ------------------------------------------------------------------------ */

  const searchCatalog: SearchEntry[] = [
    // Performance
    {
      id: 'perf-hardware',
      tab: 'performance',
      title: 'Hardware Detetado & Restaurar Originais',
      keywords: 'hardware pc gpu vram cpu ram detetar backup restaurar graficos originais',
      bare: true,
      render: renderHardwareStrip,
    },
    {
      id: 'perf-profile',
      tab: 'performance',
      title: 'Perfil Performance',
      keywords: 'perfil performance auto qualidade 70 fps ultra gtx 1650 fsr graficos',
      render: renderPerfProfileControl,
    },
    {
      id: 'perf-target-fps',
      tab: 'performance',
      title: 'Alvo FPS',
      keywords: 'alvo fps framerate frames 60 70 90 120 fluidez',
      render: renderTargetFpsControl,
    },
    {
      id: 'perf-backend',
      tab: 'performance',
      title: 'Motor Gráfico (DX11 / DX12 / Vulkan)',
      keywords: 'motor grafico renderer dx11 dx12 d3d12 vulkan directx api vram',
      render: renderGfxBackendControl,
    },
    {
      id: 'perf-monitor',
      tab: 'performance',
      title: 'Monitor de Arranque',
      keywords: 'monitor ecra arranque display screen principal segundo monitor',
      render: renderMonitorDropdownControl,
    },
    {
      id: 'perf-adaptive',
      tab: 'performance',
      title: 'Auto-FPS Adaptativo',
      keywords: 'auto fps adaptativo dinamico sombras visao fsr vram',
      render: renderAdaptiveFpsToggle,
    },
    {
      id: 'perf-preopt',
      tab: 'performance',
      title: 'Otimizar antes de Abrir o Jogo',
      keywords: 'otimizar pre-otimizar abrir jogo lancar aplicar backup settings json',
      render: () => (
        <div className="space-y-2.5">
          {renderPreOptimizeToggle()}
          {renderApplyPreLaunchAction()}
        </div>
      ),
    },
    {
      id: 'perf-local-cap',
      tab: 'performance',
      title: 'Limite Local de Tráfego',
      keywords: 'limite local trafego cap carros cpu maximo avancado',
      render: renderLocalMaxTrafficSlider,
    },
    {
      id: 'perf-simple-local',
      tab: 'performance',
      title: 'Forçar Simple Traffic (Local)',
      keywords: 'forcar simple traffic local simplificado carros fps cpu',
      render: renderForceSimpleTrafficToggle,
    },
    {
      id: 'perf-light-hud',
      tab: 'performance',
      title: 'HUD Leve (10 Hz)',
      keywords: 'hud leve 10 hz cef ui performance interface',
      render: renderLightHudToggle,
    },

    // Tráfego & Regras
    {
      id: 'traffic-presets',
      tab: 'traffic',
      title: 'Presets de Tráfego',
      keywords: 'presets passeio chill nohesi classico trafego insano caos contramao wrong way',
      bare: true,
      render: renderTrafficPresetsGrid,
    },
    {
      id: 'traffic-count',
      tab: 'traffic',
      title: 'Quantidade de Tráfego',
      keywords: 'quantidade densidade trafego carros veiculos ia',
      render: renderTrafficCountSlider,
    },
    {
      id: 'traffic-speed',
      tab: 'traffic',
      title: 'Velocidade Alvo (km/h)',
      keywords: 'velocidade alvo trafego kmh cruzeiro rapido lento',
      render: renderTrafficSpeedSlider,
    },
    {
      id: 'traffic-ai-style',
      tab: 'traffic',
      title: 'Estilo de IA',
      keywords: 'estilo ia realista fluido autoestrada agressivo faixas',
      render: renderTrafficAiStyleControl,
    },
    {
      id: 'traffic-risk',
      tab: 'traffic',
      title: 'Risco / Ritmo',
      keywords: 'risco ritmo agressividade ia caotico calmo',
      render: renderTrafficRiskSlider,
    },
    {
      id: 'traffic-ai-mode',
      tab: 'traffic',
      title: 'Modo Tráfego',
      keywords: 'modo trafego normal faixas contramao caos random',
      render: renderTrafficAiModeControl,
    },
    {
      id: 'traffic-modern-fleet',
      tab: 'traffic',
      title: 'Frota Moderna',
      keywords: 'frota moderna trafego carros limpos camioes sucata',
      render: renderFleetToggles.modernTrafficFleet,
    },
    {
      id: 'traffic-signals',
      tab: 'traffic',
      title: 'Piscas, Faróis & Sinais',
      keywords: 'piscas farois sinais luzes transito ia',
      render: renderFleetToggles.trafficSignalsAndLights,
    },
    {
      id: 'traffic-police',
      tab: 'traffic',
      title: 'Polícia IA no Tráfego',
      keywords: 'policia ia patrulha perseguicao sirene multas',
      render: renderFleetToggles.trafficPoliceEnabled,
    },
    {
      id: 'traffic-autospawn',
      tab: 'traffic',
      title: 'Gerar Tráfego Automaticamente',
      keywords: 'gerar trafego automaticamente spawn entrar auto',
      render: renderFleetToggles.autoSpawnTraffic,
    },
    {
      id: 'traffic-variance',
      tab: 'traffic',
      title: 'Velocidades Variadas por Faixa',
      keywords: 'velocidades variadas faixa lentos rapidos variancia smart',
      render: renderFleetToggles.smartTrafficVariance,
    },
    {
      id: 'traffic-recycle',
      tab: 'traffic',
      title: 'Reciclagem Contínua de Tráfego',
      keywords: 'reciclagem continua trafego reposicionar presos smart',
      render: renderFleetToggles.smartTrafficRecycle,
    },
    {
      id: 'traffic-simple-global',
      tab: 'traffic',
      title: 'Simple Traffic na Sala (Global)',
      keywords: 'simple traffic sala global simplificados cpu',
      render: renderFleetToggles.simpleTrafficVehicles,
    },
    {
      id: 'scoring-min-speed',
      tab: 'traffic',
      title: 'Velocidade Mínima para Pontuar',
      keywords: 'velocidade minima pontuar score pontos kmh combo',
      render: renderScoringControls.minScoreSpeedKmh,
    },
    {
      id: 'scoring-near-miss',
      tab: 'traffic',
      title: 'Distância Near-Miss',
      keywords: 'distancia near-miss nearmiss corte rente metros pontuacao',
      render: renderScoringControls.nearMissDistanceM,
    },
    {
      id: 'scoring-close-call',
      tab: 'traffic',
      title: 'Distância Close-Call (Bónus)',
      keywords: 'distancia close-call closecall bonus corte extremo metros',
      render: renderScoringControls.closeCallDistanceM,
    },
    {
      id: 'scoring-decay',
      tab: 'traffic',
      title: 'Tempo de Decay do Combo',
      keywords: 'tempo decay combo multiplicador segundos pontuacao',
      render: renderScoringControls.multiplierDecaySec,
    },
    {
      id: 'scoring-crash-reset',
      tab: 'traffic',
      title: 'Colisão Reseta Combo',
      keywords: 'colisao reseta combo crash bater acidente multiplicador',
      render: renderScoringControls.crashResetsCombo,
    },

    // Servidor
    {
      id: 'server-name',
      tab: 'server',
      title: 'Nome da Sala',
      keywords: 'nome sala servidor titulo beammp serverconfig',
      render: renderServerNameInput,
    },
    {
      id: 'server-description',
      tab: 'server',
      title: 'Descrição da Sala',
      keywords: 'descricao sala subtitulo browser servidor beammp',
      render: renderServerDescriptionInput,
    },
    {
      id: 'server-authkey',
      tab: 'server',
      title: 'AuthKey Keymaster',
      keywords: 'authkey keymaster chave autenticacao token beammp servidor',
      render: renderAuthKeyControl,
    },
    {
      id: 'server-private',
      tab: 'server',
      title: 'Sala Privada / Visibilidade',
      keywords: 'sala privada publico visibilidade direct connect listado',
      render: renderServerPrivateToggle,
    },
    {
      id: 'server-port',
      tab: 'server',
      title: 'Porta UDP',
      keywords: 'porta udp tcp port 30814 rede servidor',
      render: renderServerPortStepper,
    },
    {
      id: 'server-max-players',
      tab: 'server',
      title: 'Máx. Jogadores',
      keywords: 'max jogadores slots players limite sala',
      render: renderServerMaxPlayersStepper,
    },
    {
      id: 'server-max-cars',
      tab: 'server',
      title: 'Máx. Carros',
      keywords: 'max carros veiculos headroom trafego partilhado limite',
      render: renderServerMaxCarsStepper,
    },
    {
      id: 'server-admins',
      tab: 'server',
      title: 'Administradores da Sala',
      keywords: 'administradores admins jogadores spawns barreiras setspawn host permissoes',
      render: renderAdminPlayersManager,
    },
    {
      id: 'server-debug',
      tab: 'server',
      title: 'Modo Debug BeamMP',
      keywords: 'modo debug logs diagnostico consola servidor beammp',
      render: renderServerDebugToggle,
    },

    // Caminhos & Setup
    {
      id: 'setup-readiness',
      tab: 'setup',
      title: 'Auto-Detetar Caminhos',
      keywords: 'auto detetar caminhos setup instalacao beamng discos',
      bare: true,
      render: renderSetupReadinessStrip,
    },
    ...SETUP_PATH_CARDS.map((card) => ({
      id: `setup-path-${card.field}`,
      tab: 'setup' as const,
      title: card.title,
      keywords: `caminho pasta ficheiro ${card.title} ${card.hint} ${
        card.field === 'beammpServerExe' ? 'descarregar download instalar 1 clique' : ''
      }`,
      bare: true,
      render: () => renderSinglePathCard(card),
    })),
    {
      id: 'setup-mod-sync',
      tab: 'setup',
      title: 'Sincronização do Mod NoHesi',
      keywords: 'sincronizacao mod sync nohesi zip client server plugin solo',
      bare: true,
      render: renderModSyncCard,
    },
    {
      id: 'setup-updates',
      tab: 'setup',
      title: 'Atualizações, Repositório GitHub & Links Oficiais',
      keywords: 'atualizacoes updates versao github releases repositorio beammp keymaster links',
      bare: true,
      render: renderUpdatesAndLinksCard,
    },
  ];

  const normalizedQuery = normalizeSearchText(searchQuery);
  const isSearching = normalizedQuery.length > 0;
  const searchTokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];

  const searchResultsByTab = SUBTAB_META.map((tabMeta) => {
    if (!isSearching) return { tabMeta, items: [] as SearchEntry[] };
    const tabNorm = normalizeSearchText(tabMeta.label);
    const items = searchCatalog.filter((entry) => {
      if (entry.tab !== tabMeta.id) return false;
      const haystack = normalizeSearchText(`${entry.title} ${entry.keywords} ${tabNorm}`);
      return searchTokens.every((token) => haystack.includes(token));
    });
    return { tabMeta, items };
  }).filter((group) => group.items.length > 0);

  const totalSearchMatches = searchResultsByTab.reduce((sum, g) => sum + g.items.length, 0);

  /* ------------------------------------------------------------------------ */
  /*                           Collapsible Summaries                          */
  /* ------------------------------------------------------------------------ */

  const perfAdvancedSummary = `Limite local: ${
    perfDraft.localMaxTraffic <= 0 ? 'Auto' : `${perfDraft.localMaxTraffic} carros`
  } · Simple Traffic ${perfDraft.forceSimpleTraffic ? 'ON' : 'OFF'} · HUD Leve ${
    perfDraft.lightHudMode ? 'ON' : 'OFF'
  }`;

  const trafficFleetSummary = `Frota ${
    nohesiDraft.modernTrafficFleet ? 'Moderna' : 'Clássica'
  } · Piscas ${nohesiDraft.trafficSignalsAndLights ? 'ON' : 'OFF'} · Polícia ${
    nohesiDraft.trafficPoliceEnabled ? 'ON' : 'OFF'
  } · Auto-Spawn ${nohesiDraft.autoSpawnTraffic ? 'ON' : 'OFF'}`;

  const scoringSummary = `Min ${nohesiDraft.minScoreSpeedKmh} km/h · Near ${nohesiDraft.nearMissDistanceM.toFixed(
    1
  )}m · Close ${nohesiDraft.closeCallDistanceM.toFixed(
    1
  )}m · Decay ${nohesiDraft.multiplierDecaySec.toFixed(1)}s`;

  const serverAdvancedSummary = `${
    adminPlayers.length === 0
      ? 'Apenas o host é admin'
      : `${adminPlayers.length} ${adminPlayers.length === 1 ? 'admin' : 'admins'}`
  } · Debug ${serverDraft.debug ? 'ON' : 'OFF'}`;

  const dirtyScopeLabel =
    isTrafficDirty && isServerDirty
      ? 'Tráfego & Servidor'
      : isTrafficDirty
        ? 'Tráfego & Regras'
        : 'Servidor';

  /* ------------------------------------------------------------------------ */
  /*                               Sub-Tab Views                              */
  /* ------------------------------------------------------------------------ */

  const renderActiveSubTab = () => {
    switch (activeTab) {
      case 'performance':
        return (
          <div className="space-y-4">
            {renderHardwareStrip()}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <NoHesiCard
                kicker="PERFIL & RENDERER"
                title="Perfil & Motor Gráfico"
                delayMs={25}
                bodyClassName="space-y-4"
              >
                {renderPerfProfileControl()}
                <div className="border-t border-white/[0.07] pt-3.5">{renderTargetFpsControl()}</div>
                <div className="border-t border-white/[0.07] pt-3.5">{renderGfxBackendControl()}</div>
              </NoHesiCard>

              <NoHesiCard
                kicker="ECRÃ & AUTOMAÇÃO"
                title="Ecrã & Automação"
                delayMs={55}
                bodyClassName="space-y-3"
              >
                {renderMonitorDropdownControl()}
                <div className="space-y-2.5 pt-1">
                  {renderAdaptiveFpsToggle()}
                  {renderPreOptimizeToggle()}
                </div>
              </NoHesiCard>
            </div>

            <NoHesiCollapsible
              title="Avançado · Tráfego Local & HUD Leve"
              summary={perfAdvancedSummary}
              icon={<Sliders className="h-3.5 w-3.5" />}
              bodyClassName="space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-[8px] border border-white/[0.08] bg-[#141821] p-3.5">
                  {renderLocalMaxTrafficSlider()}
                </div>
                <div className="space-y-2.5">
                  {renderForceSimpleTrafficToggle()}
                  {renderLightHudToggle()}
                </div>
              </div>
              {renderApplyPreLaunchAction()}
            </NoHesiCollapsible>
          </div>
        );

      case 'traffic':
        return (
          <div className="space-y-4">
            {renderTrafficPresetsGrid()}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <NoHesiCard
                kicker="VOLUME & VELOCIDADE"
                title="Densidade & Velocidade"
                delayMs={25}
                bodyClassName="space-y-5"
              >
                {renderTrafficCountSlider()}
                <div className="border-t border-white/[0.07] pt-4">
                  {renderTrafficSpeedSlider()}
                </div>
              </NoHesiCard>

              <NoHesiCard
                kicker="COMPORTAMENTO IA"
                title="Estilo, Ritmo & Modo"
                delayMs={55}
                bodyClassName="space-y-4"
              >
                {renderTrafficAiStyleControl()}
                <div className="border-t border-white/[0.07] pt-3.5">
                  {renderTrafficRiskSlider()}
                </div>
                <div className="border-t border-white/[0.07] pt-3.5">
                  {renderTrafficAiModeControl()}
                </div>
              </NoHesiCard>
            </div>

            <NoHesiCollapsible
              title="Regras de IA & Frota"
              summary={trafficFleetSummary}
              badge={7}
              icon={<Sliders className="h-3.5 w-3.5" />}
            >
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {renderFleetToggles.modernTrafficFleet()}
                {renderFleetToggles.trafficSignalsAndLights()}
                {renderFleetToggles.trafficPoliceEnabled()}
                {renderFleetToggles.autoSpawnTraffic()}
                {renderFleetToggles.smartTrafficVariance()}
                {renderFleetToggles.smartTrafficRecycle()}
                {renderFleetToggles.simpleTrafficVehicles()}
              </div>
            </NoHesiCollapsible>

            <NoHesiCollapsible
              title="Pontuação Near-Miss & Combo"
              summary={scoringSummary}
              badge={5}
              icon={<Gauge className="h-3.5 w-3.5" />}
              bodyClassName="space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-[8px] border border-white/[0.08] bg-[#141821] p-3.5">
                  {renderScoringControls.minScoreSpeedKmh()}
                </div>
                <div className="rounded-[8px] border border-white/[0.08] bg-[#141821] p-3.5">
                  {renderScoringControls.multiplierDecaySec()}
                </div>
                <div className="rounded-[8px] border border-white/[0.08] bg-[#141821] p-3.5">
                  {renderScoringControls.nearMissDistanceM()}
                </div>
                <div className="rounded-[8px] border border-white/[0.08] bg-[#141821] p-3.5">
                  {renderScoringControls.closeCallDistanceM()}
                </div>
              </div>

              {renderScoringControls.crashResetsCombo()}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                <span className="nh-kicker">BÓNUS ATIVOS EM PISTA</span>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  <span className="rounded-[5px] border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[#F4F6F8]">
                    Near Miss
                  </span>
                  <span className="rounded-[5px] border border-[#E11D48]/35 bg-[#E11D48]/10 px-2 py-0.5 text-[#FDA4AF]">
                    Close Call
                  </span>
                  <span className="rounded-[5px] border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-0.5 text-[#FBBF24]">
                    Wrong-Way
                  </span>
                  <span className="rounded-[5px] border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[#CBD5E1]">
                    Thread the Needle
                  </span>
                  <span className="rounded-[5px] border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-0.5 text-[#34D399]">
                    Speed Demon (+200 km/h)
                  </span>
                </div>
              </div>
            </NoHesiCollapsible>
          </div>
        );

      case 'server':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <NoHesiCard
                kicker="IDENTIDADE & AUTENTICAÇÃO"
                title="Identidade & Acesso"
                delayMs={25}
                bodyClassName="space-y-4"
              >
                {renderServerNameInput()}
                {renderServerDescriptionInput()}
                <div className="border-t border-white/[0.07] pt-3.5">{renderAuthKeyControl()}</div>
                <div className="pt-0.5">{renderServerPrivateToggle()}</div>
              </NoHesiCard>

              <NoHesiCard
                kicker="LIMITES & REDE DO SERVIDOR"
                title="Capacidade & Porta"
                delayMs={55}
                bodyClassName="space-y-4"
              >
                {renderServerPortStepper()}
                <div className="border-t border-white/[0.07] pt-4">
                  {renderServerMaxPlayersStepper()}
                </div>
                <div className="border-t border-white/[0.07] pt-4">
                  {renderServerMaxCarsStepper()}
                </div>
              </NoHesiCard>
            </div>

            <NoHesiCollapsible
              title="Avançado · Administradores & Debug"
              summary={serverAdvancedSummary}
              icon={<Sliders className="h-3.5 w-3.5" />}
              bodyClassName="space-y-4"
            >
              {renderAdminPlayersManager()}
              <div className="border-t border-white/[0.07] pt-3.5">{renderServerDebugToggle()}</div>
            </NoHesiCollapsible>
          </div>
        );

      case 'setup':
        return (
          <div className="space-y-4">
            {renderSetupReadinessStrip()}

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {SETUP_PATH_CARDS.map((card) => renderSinglePathCard(card))}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {renderModSyncCard()}
              {renderUpdatesAndLinksCard()}
            </div>
          </div>
        );
    }
  };

  /* ------------------------------------------------------------------------ */
  /*                               Main Render                                */
  /* ------------------------------------------------------------------------ */

  const subTabOptions: SegmentedOption<SettingsSubTab | ''>[] = [
    {
      value: 'performance',
      label: 'Performance',
      icon: <Cpu className="h-3.5 w-3.5" />,
    },
    {
      value: 'traffic',
      label: 'Tráfego & Regras',
      icon: <Gauge className="h-3.5 w-3.5" />,
    },
    {
      value: 'server',
      label: 'Servidor',
      icon: <Server className="h-3.5 w-3.5" />,
    },
    {
      value: 'setup',
      label: 'Caminhos & Setup',
      icon:
        missingPathsCount > 0 ? (
          <StatusDot status="warning" />
        ) : (
          <HardDrive className="h-3.5 w-3.5" />
        ),
      badge: missingPathsCount > 0 ? missingPathsCount : undefined,
      title:
        missingPathsCount > 0
          ? `${missingPathsCount} ${missingPathsCount === 1 ? 'caminho em falta' : 'caminhos em falta'}`
          : 'Todos os caminhos prontos',
    },
  ];

  return (
    <div className="screen-enter flex h-full w-full flex-col overflow-hidden bg-[#090B0E]">
      {/* Fixed Top Header: Sub-Tabs + Instant Cross-Tab Search + Honest Contextual Save Bar */}
      <header className="shrink-0 border-b border-white/[0.07] bg-[#090B0E] px-6 pt-5 pb-4">
        <div className="mx-auto max-w-[1200px] space-y-3">
          {/* Row 1: 4 Sub-Tabs + Cross-Tab Instant Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <NoHesiSegmented<SettingsSubTab | ''>
              ariaLabel="Secções de Definições"
              fullWidth={false}
              value={isSearching ? '' : activeTab}
              options={subTabOptions}
              onChange={(nextTab) => {
                if (!nextTab) return;
                if (searchQuery) setSearchQuery('');
                setActiveTab(nextTab);
              }}
            />

            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              inputRef={searchInputRef}
              placeholder="Procurar definição..."
              ariaLabel="Procurar definição em todos os separadores"
              className="w-full sm:w-[260px] lg:w-[290px]"
            />
          </div>

          {/* Honest Contextual Save Bar: ONLY rendered when Traffic or Server draft is dirty */}
          {hasUnsavedDrafts && (
            <div
              role="status"
              className="nh-card-in flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#F59E0B]/30 border-l-[3px] border-l-[#F59E0B] bg-[#10141C] px-3.5 py-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <StatusDot status="warning" pulse size="md" />
                <span className="text-[12px] font-bold text-[#F4F6F8]">
                  Alterações por guardar
                </span>
                <span className="rounded-[4px] border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                  {dirtyScopeLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <ActionButton
                  variant="ghost"
                  size="xs"
                  disabled={isBusy.saving || isBusy.syncing}
                  onClick={handleDiscardDrafts}
                >
                  Descartar
                </ActionButton>

                <ActionButton
                  variant="primary"
                  size="xs"
                  loading={isBusy.saving && !isBusy.syncing}
                  disabled={isBusy.syncing}
                  icon={<Save className="h-3.5 w-3.5" />}
                  onClick={() => void handleSaveDrafts(false)}
                >
                  Guardar
                </ActionButton>

                <ActionButton
                  variant="secondary"
                  size="xs"
                  loading={isBusy.syncing}
                  disabled={isBusy.saving}
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => void handleSaveDrafts(true)}
                >
                  Guardar &amp; Sync
                </ActionButton>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Scrollable Workspace */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[1200px] pb-3">
          {isSearching ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[12px] text-[#94A3B8]">
                  <span className="telemetry-num font-bold text-[#F4F6F8]">
                    {totalSearchMatches}
                  </span>{' '}
                  {totalSearchMatches === 1 ? 'definição encontrada' : 'definições encontradas'} para{' '}
                  <span className="font-semibold text-[#F4F6F8]">
                    &ldquo;{searchQuery.trim()}&rdquo;
                  </span>
                </div>

                <ActionButton
                  variant="ghost"
                  size="xs"
                  icon={<X className="h-3 w-3" />}
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                >
                  Limpar pesquisa
                </ActionButton>
              </div>

              {searchResultsByTab.length === 0 ? (
                <NoHesiCard surface="default" className="py-10 text-center">
                  <Search className="mx-auto h-6 w-6 text-[#64748B]" />
                  <p className="mt-3 text-[13.5px] font-bold text-[#F4F6F8]">
                    Nenhuma definição corresponde a &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#94A3B8]">
                    Experimenta pesquisar por termos como FPS, Vulkan, Polícia, AuthKey, Porta ou
                    Mod Sync.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                    {QUICK_SEARCH_TERMS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSearchQuery(term)}
                        className="rounded-[6px] border border-white/[0.08] bg-[#141821] px-2.5 py-1 text-[11.5px] font-semibold text-[#CBD5E1] transition-colors hover:border-white/[0.22] hover:bg-[#1A2130] hover:text-[#FFFFFF]"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </NoHesiCard>
              ) : (
                searchResultsByTab.map(({ tabMeta, items }) => {
                  const TabIcon = tabMeta.Icon;
                  return (
                    <NoHesiCard
                      key={tabMeta.id}
                      surface="alt"
                      title={tabMeta.label}
                      kicker={`${items.length} ${items.length === 1 ? 'RESULTADO' : 'RESULTADOS'}`}
                      headerRight={
                        <ActionButton
                          variant="ghost"
                          size="xs"
                          icon={<TabIcon className="h-3 w-3 text-[#E11D48]" />}
                          rightMeta={<ArrowRight className="h-3 w-3" />}
                          onClick={() => {
                            setSearchQuery('');
                            setActiveTab(tabMeta.id);
                          }}
                        >
                          Abrir separador
                        </ActionButton>
                      }
                      bodyClassName="space-y-3"
                    >
                      {items.map((entry) =>
                        entry.bare ? (
                          <React.Fragment key={entry.id}>{entry.render()}</React.Fragment>
                        ) : (
                          <div
                            key={entry.id}
                            className="rounded-[8px] border border-white/[0.07] bg-[#0F1218] p-3.5"
                          >
                            {entry.render()}
                          </div>
                        )
                      )}
                    </NoHesiCard>
                  );
                })
              )}
            </div>
          ) : (
            renderActiveSubTab()
          )}
        </div>
      </div>
    </div>
  );
};
