import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FolderArchive,
  Globe,
  Link2,
  Loader2,
  Map,
  MapPin,
  Package,
  Pause,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  resolveMapDisplayName,
  useAppStore,
  type ContentSubTab,
} from '../store/useAppStore';
import { MAP_BANNERS } from '../assets/banners';
import {
  BUILTIN_MAPS,
  FEATURED_CAR_PACKS,
  STARTER_VEHICLES,
  getStarterVehicleLabel,
} from '../constants/presets';
import {
  ActionButton,
  ConfirmAction,
  NoHesiCard,
  NoHesiCollapsible,
  NoHesiSegmented,
  SearchInput,
  StatusDot,
  ToggleSwitch,
  type SegmentedOption,
  type StatusDotTone,
} from '../components/ui';
import type {
  FeaturedCarPackId,
  OfficialCarItemStatus,
  OfficialCarServerPresetId,
} from '../types/ipc';

type OfficialCategoryFilter = 'all' | 'jdm' | 'bmw' | 'audi' | 'euro';

const CAR_PACK_BADGE_META: Record<FeaturedCarPackId, { label: string; className: string }> = {
  japan_jdm: {
    label: 'JDM',
    className: 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FDA4AF]',
  },
  audi_pack: {
    label: 'AUDI',
    className: 'border-white/[0.14] bg-[#151A24] text-[#F4F6F8]',
  },
  bmw_pack: {
    label: 'BMW',
    className: 'border-white/[0.14] bg-[#151A24] text-[#F4F6F8]',
  },
};

const OFFICIAL_SERVER_PRESETS: ReadonlyArray<{
  id: Exclude<OfficialCarServerPresetId, 'custom'>;
  label: string;
  meta: string;
}> = [
  { id: 'fast_8', label: 'Rápido 8', meta: '~1,3 GB' },
  { id: 'audi_jdm', label: 'Audi + JDM', meta: '17 · ~2,2 GB' },
  { id: 'bmw_jdm', label: 'BMW + JDM', meta: '10 · ~3,1 GB' },
  { id: 'full_22', label: 'Completo 22', meta: '4,6 GB' },
];

const BUILTIN_BASE_MAPS = BUILTIN_MAPS.filter((m) => m.id !== 'custom');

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

function formatSizeGbOrMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return formatSizeMb(bytes);
}

function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '';
  const mbps = bytesPerSec / (1024 * 1024);
  return `${mbps >= 10 ? mbps.toFixed(1) : mbps.toFixed(2)} MB/s`;
}

function formatVehicleDisplayName(brand: string, name: string, fallbackKey = ''): string {
  const cleanBrand = (brand || '').trim();
  const cleanName = (name || '').trim() || fallbackKey;
  if (cleanBrand && !cleanName.toLowerCase().startsWith(cleanBrand.toLowerCase())) {
    return `${cleanBrand} ${cleanName}`;
  }
  return cleanName;
}

function classifyOfficialCar(car: OfficialCarItemStatus): Exclude<OfficialCategoryFilter, 'all'> {
  if (car.category === 'jdm') return 'jdm';
  const haystack = `${car.brand} ${car.title}`.toLowerCase();
  if (haystack.includes('bmw')) return 'bmw';
  if (haystack.includes('audi')) return 'audi';
  return 'euro';
}

function getOfficialCarBadge(car: OfficialCarItemStatus): { label: string; className: string } {
  const kind = classifyOfficialCar(car);
  if (kind === 'jdm') {
    return {
      label: 'JDM',
      className: 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FDA4AF]',
    };
  }
  if (kind === 'bmw') {
    return {
      label: 'BMW',
      className: 'border-white/[0.14] bg-[#151A24] text-[#F4F6F8]',
    };
  }
  if (kind === 'audi') {
    return {
      label: 'AUDI',
      className: 'border-white/[0.14] bg-[#151A24] text-[#CBD5E1]',
    };
  }
  return {
    label: 'EURO',
    className: 'border-white/[0.12] bg-[#151A24] text-[#CBD5E1]',
  };
}

function getStarterTagBadgeClass(accent: 'emerald' | 'neutral' | 'amber' | 'crimson'): string {
  switch (accent) {
    case 'crimson':
      return 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FDA4AF]';
    case 'emerald':
      return 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]';
    case 'amber':
      return 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]';
    default:
      return 'border-white/[0.12] bg-[#151A24] text-[#CBD5E1]';
  }
}

function useDownloadSpeed(active: boolean, downloadedBytes: number): number {
  const [speedBps, setSpeedBps] = useState(0);
  const sampleRef = useRef<{ bytes: number; ts: number } | null>(null);

  useEffect(() => {
    if (!active || downloadedBytes <= 0) {
      sampleRef.current = null;
      setSpeedBps(0);
      return;
    }

    const now = Date.now();
    const prev = sampleRef.current;
    if (!prev) {
      sampleRef.current = { bytes: downloadedBytes, ts: now };
      return;
    }

    const dtSec = (now - prev.ts) / 1000;
    const dBytes = downloadedBytes - prev.bytes;
    if (dBytes > 0 && dtSec >= 0.35) {
      const instant = dBytes / dtSec;
      setSpeedBps((old) => (old > 0 ? old * 0.6 + instant * 0.4 : instant));
      sampleRef.current = { bytes: downloadedBytes, ts: now };
    } else if (dBytes < 0) {
      sampleRef.current = { bytes: downloadedBytes, ts: now };
      setSpeedBps(0);
    }
  }, [active, downloadedBytes]);

  return speedBps;
}

export const ContentScreen: React.FC = () => {
  const contentSubTab = useAppStore((s) => s.contentSubTab);
  const setContentSubTab = useAppStore((s) => s.setContentSubTab);

  const config = useAppStore((s) => s.config);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const installedCarPacks = useAppStore((s) => s.installedCarPacks);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const officialCarPackState = useAppStore((s) => s.officialCarPackState);
  const importingMap = useAppStore((s) => s.importingMap);
  const savingShutokoUrl = useAppStore((s) => s.savingShutokoUrl);

  const selectMapPreset = useAppStore((s) => s.selectMapPreset);
  const setStarterVehicle = useAppStore((s) => s.setStarterVehicle);
  const autoInstallShutoko = useAppStore((s) => s.autoInstallShutoko);
  const openMapHub = useAppStore((s) => s.openMapHub);
  const importMapZip = useAppStore((s) => s.importMapZip);
  const removeMap = useAppStore((s) => s.removeMap);
  const cancelMapInstall = useAppStore((s) => s.cancelMapInstall);
  const dismissMapInstallError = useAppStore((s) => s.dismissMapInstallError);
  const saveShutokoDownloadUrl = useAppStore((s) => s.saveShutokoDownloadUrl);
  const refreshInstalledMaps = useAppStore((s) => s.refreshInstalledMaps);
  const openCarPackHub = useAppStore((s) => s.openCarPackHub);
  const browseAndImportCarPack = useAppStore((s) => s.browseAndImportCarPack);
  const removeCarPack = useAppStore((s) => s.removeCarPack);
  const cancelCarPackInstall = useAppStore((s) => s.cancelCarPackInstall);
  const dismissCarPackInstallError = useAppStore((s) => s.dismissCarPackInstallError);
  const refreshInstalledCarPacks = useAppStore((s) => s.refreshInstalledCarPacks);
  const refreshOfficialCarPack = useAppStore((s) => s.refreshOfficialCarPack);
  const syncOfficialCarPack = useAppStore((s) => s.syncOfficialCarPack);
  const pauseOfficialCarPack = useAppStore((s) => s.pauseOfficialCarPack);
  const cancelOfficialCarPack = useAppStore((s) => s.cancelOfficialCarPack);
  const setAutoSyncOfficialCarPack = useAppStore((s) => s.setAutoSyncOfficialCarPack);
  const setServerOfficialCars = useAppStore((s) => s.setServerOfficialCars);
  const applyOfficialCarServerPreset = useAppStore((s) => s.applyOfficialCarServerPreset);
  const removeAllOfficialCars = useAppStore((s) => s.removeAllOfficialCars);

  const [searchByTab, setSearchByTab] = useState<Record<ContentSubTab, string>>({
    maps: '',
    cars: '',
    starter: '',
  });
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [importingCarPack, setImportingCarPack] = useState(false);
  const [showOfficialCarList, setShowOfficialCarList] = useState(false);
  const [officialCategoryFilter, setOfficialCategoryFilter] =
    useState<OfficialCategoryFilter>('all');
  const [updatingServerCars, setUpdatingServerCars] = useState(false);
  const [removingOfficial, setRemovingOfficial] = useState(false);
  const [removingMapZip, setRemovingMapZip] = useState<string | null>(null);
  const [removingCarPackZip, setRemovingCarPackZip] = useState<string | null>(null);
  const [showAllCarPacks, setShowAllCarPacks] = useState(false);
  const [shutokoUrlDraft, setShutokoUrlDraft] = useState<string>(config.shutokoDownloadUrl || '');
  const [customModelInput, setCustomModelInput] = useState<string>(
    config.nohesiSettings.starterVehicleModel || 'etkc'
  );
  const [customConfigInput, setCustomConfigInput] = useState<string>(
    config.nohesiSettings.starterVehicleConfig || ''
  );

  const lastSyncedUrlRef = useRef<string>(config.shutokoDownloadUrl || '');

  useEffect(() => {
    const nextUrl = config.shutokoDownloadUrl || '';
    if (nextUrl !== lastSyncedUrlRef.current) {
      lastSyncedUrlRef.current = nextUrl;
      setShutokoUrlDraft(nextUrl);
    }
  }, [config.shutokoDownloadUrl]);

  useEffect(() => {
    setCustomModelInput(config.nohesiSettings.starterVehicleModel || 'etkc');
    setCustomConfigInput(config.nohesiSettings.starterVehicleConfig || '');
  }, [
    config.nohesiSettings.starterVehicleModel,
    config.nohesiSettings.starterVehicleConfig,
  ]);

  const activeSearch = searchByTab[contentSubTab];
  const normalizedSearch = activeSearch.trim().toLowerCase();

  const updateCurrentSearch = (value: string) => {
    setSearchByTab((prev) => ({ ...prev, [contentSubTab]: value }));
  };

  const activeMapDisplay = resolveMapDisplayName(config.nohesiSettings, installedMaps);

  const shutokoMap = useMemo(
    () => installedMaps.find((m) => m.isShutoko) || null,
    [installedMaps]
  );

  const isShutokoActive = Boolean(
    shutokoMap &&
      config.nohesiSettings.mapId === 'custom' &&
      config.nohesiSettings.customMapPath.trim().toLowerCase() ===
        shutokoMap.levelPath.toLowerCase()
  );

  const isShutokoBusy =
    mapInstallState.status === 'scanning-downloads' ||
    mapInstallState.status === 'resolving-url' ||
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing';
  const isShutokoBrowsingHub = mapInstallState.status === 'browsing-hub';
  const isShutokoWatching = mapInstallState.status === 'watching-downloads';
  const showShutokoProgress =
    isShutokoBusy ||
    isShutokoBrowsingHub ||
    isShutokoWatching ||
    (mapInstallState.status === 'error' && Boolean(mapInstallState.error));

  const shutokoSpeedBps = useDownloadSpeed(
    mapInstallState.status === 'downloading',
    mapInstallState.downloadedBytes
  );
  const shutokoMbProgress = formatDownloadedMb(
    mapInstallState.downloadedBytes,
    mapInstallState.totalBytes
  );
  const shutokoSpeedLabel = formatSpeed(shutokoSpeedBps);

  const isCarPackBusy =
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing';
  const isCarPackBrowsingHub = carPackInstallState.status === 'browsing-hub';
  const showCarPackProgress =
    isCarPackBusy ||
    isCarPackBrowsingHub ||
    carPackInstallState.status === 'error';
  const carPackSpeedBps = useDownloadSpeed(
    carPackInstallState.status === 'downloading',
    carPackInstallState.downloadedBytes
  );
  const carPackMbProgress = formatDownloadedMb(
    carPackInstallState.downloadedBytes,
    carPackInstallState.totalBytes
  );
  const carPackSpeedLabel = formatSpeed(carPackSpeedBps);

  const totalCarPackVehicles = useMemo(
    () =>
      installedCarPacks.reduce(
        (sum, pack) => sum + Math.max(pack.vehicleCount || 0, pack.vehicles?.length || 0),
        0
      ),
    [installedCarPacks]
  );

  const carPackStarterVehicles = useMemo(() => {
    const seen = new Set<string>();
    const result: Array<{ key: string; label: string; packTitle: string }> = [];
    for (const pack of installedCarPacks) {
      for (const veh of pack.vehicles || []) {
        const key = (veh.key || '').trim();
        if (!key) continue;
        const norm = key.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        result.push({
          key,
          label: formatVehicleDisplayName(veh.brand, veh.name, key),
          packTitle: pack.title,
        });
      }
    }
    return result;
  }, [installedCarPacks]);

  const starterEnabled = config.nohesiSettings.starterVehicleEnabled;
  const activeStarterModelRaw = (config.nohesiSettings.starterVehicleModel || 'etkc').trim();
  const activeStarterModel = activeStarterModelRaw.toLowerCase();
  const activeStarterConfig = (config.nohesiSettings.starterVehicleConfig || '').trim();

  const resolvedStarterLabel = useMemo(() => {
    if (!starterEnabled) return 'Carro Livre';
    const fromPack = carPackStarterVehicles.find(
      (v) => v.key.toLowerCase() === activeStarterModel
    );
    if (fromPack) return fromPack.label;
    return getStarterVehicleLabel(activeStarterModelRaw);
  }, [starterEnabled, carPackStarterVehicles, activeStarterModel, activeStarterModelRaw]);

  // Contextual Search Filters
  const filteredBuiltinMaps = useMemo(() => {
    if (contentSubTab !== 'maps' || !normalizedSearch) return BUILTIN_BASE_MAPS;
    return BUILTIN_BASE_MAPS.filter((m) =>
      `${m.label} ${m.subtitle} ${m.badge} ${m.id}`.toLowerCase().includes(normalizedSearch)
    );
  }, [contentSubTab, normalizedSearch]);

  const filteredCustomMaps = useMemo(() => {
    if (contentSubTab !== 'maps' || !normalizedSearch) return installedMaps;
    return installedMaps.filter((m) =>
      `${m.title} ${m.zipName} ${m.levelPath} ${m.id}`
        .toLowerCase()
        .includes(normalizedSearch)
    );
  }, [contentSubTab, normalizedSearch, installedMaps]);

  const filteredOfficialCars = useMemo(() => {
    const items = officialCarPackState.items;
    return items.filter((car) => {
      if (officialCategoryFilter !== 'all' && classifyOfficialCar(car) !== officialCategoryFilter) {
        return false;
      }
      if (contentSubTab === 'cars' && normalizedSearch) {
        const hay = `${car.title} ${car.brand} ${car.category} ${car.vehicleDir} ${car.zipName}`.toLowerCase();
        return hay.includes(normalizedSearch);
      }
      return true;
    });
  }, [officialCarPackState.items, officialCategoryFilter, contentSubTab, normalizedSearch]);

  const availableOfficialCategories = useMemo(() => {
    const counts: Record<OfficialCategoryFilter, number> = {
      all: officialCarPackState.items.length,
      jdm: 0,
      bmw: 0,
      audi: 0,
      euro: 0,
    };
    for (const item of officialCarPackState.items) {
      counts[classifyOfficialCar(item)] += 1;
    }
    return counts;
  }, [officialCarPackState.items]);

  // Auto-open official car selector when searching specifically for cars that match official items
  useEffect(() => {
    if (
      contentSubTab === 'cars' &&
      normalizedSearch.length >= 2 &&
      officialCarPackState.items.length > 0 &&
      filteredOfficialCars.length > 0 &&
      filteredOfficialCars.length < officialCarPackState.items.length
    ) {
      setShowOfficialCarList(true);
    }
  }, [
    contentSubTab,
    normalizedSearch,
    officialCarPackState.items.length,
    filteredOfficialCars.length,
  ]);

  const filteredFeaturedCarPacks = useMemo(() => {
    if (contentSubTab !== 'cars' || !normalizedSearch) return FEATURED_CAR_PACKS;
    return FEATURED_CAR_PACKS.filter((pack) =>
      `${pack.title} ${pack.badge} ${pack.models}`.toLowerCase().includes(normalizedSearch)
    );
  }, [contentSubTab, normalizedSearch]);

  const filteredInstalledCarPacks = useMemo(() => {
    if (contentSubTab !== 'cars' || !normalizedSearch) return installedCarPacks;
    return installedCarPacks.filter((pack) => {
      const vehiclesText = (pack.vehicles || [])
        .map((v) => `${v.brand} ${v.name} ${v.key}`)
        .join(' ');
      return `${pack.title} ${pack.zipName} ${vehiclesText}`
        .toLowerCase()
        .includes(normalizedSearch);
    });
  }, [contentSubTab, normalizedSearch, installedCarPacks]);

  const visibleCarPacks =
    showAllCarPacks || (contentSubTab === 'cars' && normalizedSearch.length > 0)
      ? filteredInstalledCarPacks
      : filteredInstalledCarPacks.slice(0, 6);

  const filteredStarterBaseVehicles = useMemo(() => {
    if (contentSubTab !== 'starter' || !normalizedSearch) return STARTER_VEHICLES;
    return STARTER_VEHICLES.filter((v) =>
      `${v.label} ${v.subtitle} ${v.tag} ${v.model}`.toLowerCase().includes(normalizedSearch)
    );
  }, [contentSubTab, normalizedSearch]);

  const filteredStarterPackVehicles = useMemo(() => {
    if (contentSubTab !== 'starter' || !normalizedSearch) return carPackStarterVehicles;
    return carPackStarterVehicles.filter((v) =>
      `${v.label} ${v.key} ${v.packTitle}`.toLowerCase().includes(normalizedSearch)
    );
  }, [contentSubTab, normalizedSearch, carPackStarterVehicles]);

  // Sub-Tab Segmented Options
  const subTabOptions = useMemo<ReadonlyArray<SegmentedOption<ContentSubTab>>>(() => {
    const carsBadge =
      officialCarPackState.totalCount > 0
        ? `${officialCarPackState.installedCount}/${officialCarPackState.totalCount}`
        : installedCarPacks.length > 0
          ? installedCarPacks.length
          : undefined;

    return [
      {
        value: 'maps',
        label: 'Mapas',
        icon: <Map className="h-3.5 w-3.5" />,
        badge: installedMaps.length > 0 ? installedMaps.length : undefined,
      },
      {
        value: 'cars',
        label: 'Carros',
        icon: <Package className="h-3.5 w-3.5" />,
        badge: carsBadge,
      },
      {
        value: 'starter',
        label: 'Carro Inicial',
        icon: <Car className="h-3.5 w-3.5" />,
      },
    ];
  }, [
    installedMaps.length,
    officialCarPackState.totalCount,
    officialCarPackState.installedCount,
    installedCarPacks.length,
  ]);

  const searchPlaceholder =
    contentSubTab === 'maps'
      ? 'Filtrar mapas...'
      : contentSubTab === 'cars'
        ? 'Filtrar carros e packs...'
        : 'Filtrar veículos iniciais...';

  // Handlers
  const handleRefreshAll = async () => {
    if (refreshingAll) return;
    setRefreshingAll(true);
    try {
      await Promise.all([
        refreshInstalledMaps(),
        refreshInstalledCarPacks(),
        refreshOfficialCarPack(),
      ]);
    } finally {
      setRefreshingAll(false);
    }
  };

  const handleSaveShutokoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveShutokoDownloadUrl(shutokoUrlDraft);
    if (res.ok) {
      const latestUrl = useAppStore.getState().config.shutokoDownloadUrl || '';
      lastSyncedUrlRef.current = latestUrl;
      setShutokoUrlDraft(latestUrl);
    }
  };

  const handleBrowseImportCarPack = async () => {
    if (importingCarPack || isCarPackBusy) return;
    setImportingCarPack(true);
    try {
      await browseAndImportCarPack();
    } finally {
      setImportingCarPack(false);
    }
  };

  const handleRemoveMap = async (zipName: string) => {
    setRemovingMapZip(zipName);
    try {
      await removeMap(zipName);
    } finally {
      setRemovingMapZip(null);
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

  const handleRemoveOfficialPack = async () => {
    setRemovingOfficial(true);
    try {
      await removeAllOfficialCars();
    } finally {
      setRemovingOfficial(false);
    }
  };

  const handleApplyServerPreset = async (
    presetId: Exclude<OfficialCarServerPresetId, 'custom'>
  ) => {
    setUpdatingServerCars(true);
    try {
      await applyOfficialCarServerPreset(presetId);
    } finally {
      setUpdatingServerCars(false);
    }
  };

  const handleToggleOfficialServerCar = async (carId: string, currentlyEnabled: boolean) => {
    setUpdatingServerCars(true);
    try {
      const currentIds = officialCarPackState.items
        .filter((c) => c.enabledOnServer)
        .map((c) => c.id);
      const nextIds = currentlyEnabled
        ? currentIds.filter((id) => id !== carId)
        : [...currentIds, carId];
      await setServerOfficialCars(nextIds);
    } finally {
      setUpdatingServerCars(false);
    }
  };

  const handleApplyCustomStarter = (e: React.FormEvent) => {
    e.preventDefault();
    const model = customModelInput.trim() || 'etkc';
    void setStarterVehicle(model, customConfigInput.trim(), true);
  };

  const shutokoStatusDot: StatusDotTone =
    mapInstallState.status === 'error'
      ? 'error'
      : isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching
        ? 'warning'
        : shutokoMap
          ? 'online'
          : 'idle';

  const op = officialCarPackState;
  const isBusyOfficial =
    op.status === 'checking' || op.status === 'downloading' || op.status === 'installing';
  const isUpToDateOfficial = op.status === 'up-to-date';
  const isPausedOfficial = op.status === 'paused';
  const officialTotalConfigs = useMemo(
    () => op.items.reduce((acc, it) => acc + it.configCount, 0),
    [op.items]
  );
  const officialSpeedLabel = formatSpeed(op.speedBytesPerSec);

  return (
    <div className="screen-enter flex h-full w-full flex-col overflow-hidden bg-[#090B0E]">
      {/* ================================================================= */}
      {/* 1. FIXED TOP BAR (GARAGETAB ARCHETYPE)                            */}
      {/* ================================================================= */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#090B0E] px-6 pt-5 pb-4">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <div className="shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-[2px] rounded-[1px] bg-[#E11D48]" />
              <span className="nh-kicker">GARAGEM &amp; CONTEÚDO</span>
            </div>
            <h1 className="mt-0.5 text-[17px] leading-tight font-bold tracking-tight text-[#FFFFFF]">
              Conteúdo
            </h1>
          </div>

          <span aria-hidden="true" className="hidden h-7 w-px bg-white/[0.07] sm:block" />

          <NoHesiSegmented<ContentSubTab>
            options={subTabOptions}
            value={contentSubTab}
            onChange={setContentSubTab}
            size="sm"
            fullWidth={false}
            ariaLabel="Secções de Conteúdo"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SearchInput
            value={activeSearch}
            onChange={updateCurrentSearch}
            placeholder={searchPlaceholder}
            ariaLabel={searchPlaceholder}
            className="w-[195px] lg:w-[230px] xl:w-[265px]"
          />

          <ActionButton
            variant="ghost"
            size="md"
            disabled={refreshingAll}
            onClick={() => void handleRefreshAll()}
            icon={
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingAll ? 'animate-spin' : ''}`}
              />
            }
          >
            Re-analisar
          </ActionButton>
        </div>
      </header>

      {/* ================================================================= */}
      {/* 2. SCROLLABLE WORKSPACE                                           */}
      {/* ================================================================= */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {/* --------------------------------------------------------------- */}
        {/* SUB-TAB 1 — MAPAS                                               */}
        {/* --------------------------------------------------------------- */}
        {contentSubTab === 'maps' && (
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5">
            {/* Shutoko Revival Project C1 Featured Hero Card */}
            <NoHesiCard padding="none" className="overflow-hidden">
              <div className="relative h-[120px] w-full overflow-hidden bg-[#090B0E]">
                <img
                  src={MAP_BANNERS.custom}
                  alt="Shutoko Revival Project C1"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-50"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, #0F1218 0%, rgba(15,18,24,0.92) 38%, rgba(15,18,24,0.58) 72%, rgba(15,18,24,0.85) 100%)',
                  }}
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(9,11,14,0.12) 0%, rgba(15,18,24,0.75) 100%)',
                  }}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 left-0 w-[3px] bg-[#E11D48]"
                />

                <div className="relative z-10 flex h-full items-center justify-between gap-4 px-5">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="nh-kicker !text-[#CBD5E1]">
                        SHUTOKO REVIVAL PROJECT · DESTAQUE
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          shutokoMap
                            ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                            : isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching
                              ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]'
                              : 'border-white/[0.12] bg-[#141821] text-[#94A3B8]'
                        }`}
                      >
                        <StatusDot
                          status={shutokoStatusDot}
                          pulse={isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching}
                        />
                        <span>
                          {shutokoMap
                            ? 'Instalado'
                            : isShutokoBusy
                              ? 'A instalar'
                              : isShutokoBrowsingHub || isShutokoWatching
                                ? 'A aguardar'
                                : 'Não instalado'}
                        </span>
                      </span>
                      {isShutokoActive && (
                        <span className="rounded-[4px] bg-[#FFFFFF] px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wider text-[#090B0E] uppercase">
                          Ativo
                        </span>
                      )}
                    </div>

                    <h2 className="truncate text-[17px] leading-tight font-bold tracking-tight text-[#FFFFFF]">
                      Shutoko Expressway C1 · Wangan
                    </h2>

                    <p className="max-w-2xl truncate text-[12px] text-[#94A3B8]">
                      Autoestrada icónica de Tóquio instalada automaticamente em BeamNG Mods e
                      Servidor BeamMP.
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isShutokoBrowsingHub ? (
                      <ActionButton
                        variant="primary"
                        size="sm"
                        icon={<Globe className="h-3.5 w-3.5" />}
                        onClick={() => void openMapHub()}
                      >
                        Mostrar Janela
                      </ActionButton>
                    ) : shutokoMap ? (
                      isShutokoActive ? (
                        <ActionButton
                          variant="secondary"
                          size="sm"
                          icon={<Globe className="h-3.5 w-3.5" />}
                          onClick={() => void openMapHub()}
                        >
                          Centro de Mapas
                        </ActionButton>
                      ) : (
                        <ActionButton
                          variant="primary"
                          size="sm"
                          disabled={isShutokoBusy || importingMap}
                          icon={<Check className="h-3.5 w-3.5" />}
                          onClick={() => void selectMapPreset('custom', shutokoMap.levelPath)}
                        >
                          Usar Shutoko C1
                        </ActionButton>
                      )
                    ) : (
                      <ActionButton
                        variant="primary"
                        size="sm"
                        loading={isShutokoBusy}
                        disabled={importingMap}
                        icon={<Sparkles className="h-3.5 w-3.5" />}
                        onClick={() => void autoInstallShutoko()}
                      >
                        {isShutokoBusy
                          ? mapInstallState.status === 'downloading'
                            ? `A transferir (${Math.round(mapInstallState.percent)}%)`
                            : 'A instalar...'
                          : 'Instalar Shutoko C1'}
                      </ActionButton>
                    )}

                    {(isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching) && (
                      <ActionButton
                        variant="danger"
                        size="sm"
                        icon={<X className="h-3.5 w-3.5" />}
                        onClick={() => void cancelMapInstall()}
                      >
                        Cancelar
                      </ActionButton>
                    )}
                  </div>
                </div>
              </div>

              {/* Live Shutoko Install Progress / Error Strip */}
              {showShutokoProgress && (
                <div
                  className={`border-t px-5 py-3 ${
                    mapInstallState.status === 'error'
                      ? 'border-[#E11D48]/35 bg-[#E11D48]/10'
                      : 'border-white/[0.08] bg-[#0B0E13]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
                      {mapInstallState.status === 'error' ? (
                        <StatusDot status="error" size="md" />
                      ) : isShutokoBrowsingHub ? (
                        <StatusDot status="online" pulse size="md" />
                      ) : (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#FFFFFF]" />
                      )}
                      <span
                        className={`truncate ${
                          mapInstallState.status === 'error'
                            ? 'text-[#FDA4AF]'
                            : 'text-[#F4F6F8]'
                        }`}
                      >
                        {mapInstallState.status === 'error'
                          ? mapInstallState.error || 'Erro ao instalar Shutoko C1.'
                          : isShutokoBrowsingHub
                            ? 'Centro de Mapas aberto — inicia o download na janela para instalar automaticamente.'
                            : isShutokoWatching
                              ? `A aguardar ficheiro .zip em Transferências${
                                  mapInstallState.watchDir ? ` (${mapInstallState.watchDir})` : ''
                                }...`
                              : mapInstallState.message ||
                                (mapInstallState.status === 'downloading'
                                  ? 'A transferir Shutoko C1...'
                                  : 'A instalar mapa em Mods + Servidor BeamMP...')}
                      </span>
                    </div>

                    {mapInstallState.status === 'downloading' && (
                      <span className="telemetry-num shrink-0 text-[11.5px] font-bold text-[#F4F6F8]">
                        {Math.round(mapInstallState.percent)}%
                        {shutokoMbProgress ? ` · ${shutokoMbProgress}` : ''}
                        {shutokoSpeedLabel ? ` · ${shutokoSpeedLabel}` : ''}
                      </span>
                    )}

                    {mapInstallState.status === 'error' && (
                      <div className="flex shrink-0 items-center gap-2">
                        <ActionButton
                          variant="primary"
                          size="xs"
                          icon={<RefreshCw className="h-3 w-3" />}
                          onClick={() => void autoInstallShutoko()}
                        >
                          Tentar Novamente
                        </ActionButton>
                        <ActionButton
                          variant="secondary"
                          size="xs"
                          icon={<X className="h-3 w-3" />}
                          onClick={() => dismissMapInstallError()}
                        >
                          Fechar
                        </ActionButton>
                      </div>
                    )}
                  </div>

                  {mapInstallState.status !== 'error' && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#151A24]">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          mapInstallState.status === 'downloading' &&
                          mapInstallState.totalBytes > 0
                            ? 'bg-[#FFFFFF]'
                            : isShutokoBrowsingHub
                              ? 'w-1/4 animate-pulse bg-[#10B981]'
                              : 'w-2/5 animate-pulse bg-[#FFFFFF]'
                        }`}
                        style={
                          mapInstallState.status === 'downloading' &&
                          mapInstallState.totalBytes > 0
                            ? {
                                width: `${Math.max(
                                  4,
                                  Math.min(100, mapInstallState.percent)
                                )}%`,
                              }
                            : undefined
                        }
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Direct HTTPS URL & Map Hub Collapsible */}
              <div className="border-t border-white/[0.07] p-3">
                <NoHesiCollapsible
                  title="URL HTTPS Direto & Hub"
                  icon={<Link2 className="h-3.5 w-3.5" />}
                  badge={config.shutokoDownloadUrl ? 'URL Ativo' : undefined}
                  summary="Configura um link direto .zip (ex: GitHub Releases) ou abre o Centro de Mapas integrado."
                  actionLabelClosed="Configurar"
                  actionLabelOpen="Ocultar"
                  className="border-white/[0.06] bg-[#0B0E13]"
                >
                  <form onSubmit={handleSaveShutokoUrl} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="content-shutoko-url" className="nh-label">
                        Link Direto HTTPS do Shutoko (.zip)
                      </label>
                      {config.shutokoDownloadUrl && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#34D399]">
                          <StatusDot status="online" />
                          <span>Configurado</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="content-shutoko-url"
                        type="text"
                        inputMode="url"
                        value={shutokoUrlDraft}
                        onChange={(e) => setShutokoUrlDraft(e.target.value)}
                        placeholder="https://github.com/teu-user/repo/releases/download/maps/shutoko.zip"
                        className="telemetry-num h-9 flex-1 rounded-[7px] border border-white/[0.10] bg-[#0F1218] px-3 text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.34]"
                      />
                      <ActionButton
                        type="submit"
                        variant="secondary"
                        size="md"
                        loading={savingShutokoUrl}
                        icon={<Save className="h-3.5 w-3.5" />}
                      >
                        {savingShutokoUrl ? 'A guardar...' : 'Guardar Link'}
                      </ActionButton>
                      <ActionButton
                        variant="ghost"
                        size="md"
                        icon={<Globe className="h-3.5 w-3.5" />}
                        onClick={() => void openMapHub()}
                      >
                        Centro de Mapas
                      </ActionButton>
                    </div>
                  </form>
                </NoHesiCollapsible>
              </div>
            </NoHesiCard>

            {/* Mapas Disponíveis Grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="nh-kicker">MAPAS DISPONÍVEIS</span>
                  <span className="telemetry-num rounded-[4px] border border-white/[0.08] bg-[#131720] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                    {filteredBuiltinMaps.length + filteredCustomMaps.length}
                  </span>
                  {installedMaps.length > 0 && (
                    <span className="telemetry-num text-[11px] text-[#64748B]">
                      · {installedMaps.length} custom
                    </span>
                  )}
                </div>

                {normalizedSearch && (
                  <button
                    type="button"
                    onClick={() => updateCurrentSearch('')}
                    className="text-[11px] font-semibold text-[#94A3B8] transition-colors hover:text-[#FFFFFF]"
                  >
                    Limpar filtro
                  </button>
                )}
              </div>

              {filteredBuiltinMaps.length === 0 && filteredCustomMaps.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-white/[0.10] bg-[#0F1218] px-4 py-8 text-center">
                  <p className="text-[12.5px] font-semibold text-[#CBD5E1]">
                    Nenhum mapa corresponde a &ldquo;{activeSearch}&rdquo;.
                  </p>
                  <div className="mt-3 flex justify-center">
                    <ActionButton
                      variant="secondary"
                      size="xs"
                      onClick={() => updateCurrentSearch('')}
                    >
                      Mostrar todos os mapas
                    </ActionButton>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  {/* Builtin Maps */}
                  {filteredBuiltinMaps.map((m) => {
                    const isSelected = config.nohesiSettings.mapId === m.id;
                    return (
                      <article
                        key={m.id}
                        className={`group relative flex flex-col overflow-hidden rounded-[10px] border transition-[border-color,background-color] duration-150 ${
                          isSelected
                            ? 'border-[#FFFFFF] bg-[#131720]'
                            : 'border-white/[0.08] bg-[#0F1218] hover:border-white/[0.24] hover:bg-[#131720]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 right-0 left-0 z-20 h-[2px] bg-[#E11D48] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                        />

                        <button
                          type="button"
                          onClick={() => void selectMapPreset(m.id)}
                          className="relative h-[108px] w-full overflow-hidden bg-[#090B0E] text-left"
                        >
                          <img
                            src={m.banner}
                            alt={m.label}
                            className="h-full w-full object-cover object-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
                          />
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(180deg, rgba(9,11,14,0.16) 0%, rgba(9,11,14,0.30) 45%, rgba(15,18,24,0.96) 100%)',
                            }}
                          />

                          <div className="absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between gap-2">
                            <span className="rounded-[4px] border border-white/[0.14] bg-[#090B0E]/85 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-[#CBD5E1] uppercase">
                              {m.badge}
                            </span>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#FFFFFF] px-2 py-0.5 text-[9.5px] font-extrabold tracking-wider text-[#090B0E] uppercase">
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                                <span>Ativo</span>
                              </span>
                            )}
                          </div>

                          <div className="absolute right-3 bottom-2 left-3 z-10">
                            <h3 className="truncate text-[13.5px] font-bold tracking-tight text-[#FFFFFF]">
                              {m.label}
                            </h3>
                          </div>
                        </button>

                        <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                          <div className="space-y-1">
                            <p className="truncate text-[11.5px] text-[#94A3B8]">{m.subtitle}</p>
                            <div className="telemetry-num truncate text-[10px] text-[#64748B]">
                              Oficial BeamNG · {m.id}
                            </div>
                          </div>

                          <div className="flex min-h-[28px] items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-[#34D399]">
                              <StatusDot status="online" />
                              <span>Base</span>
                            </span>

                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#34D399]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Selecionado</span>
                              </span>
                            ) : (
                              <ActionButton
                                variant="primary"
                                size="xs"
                                onClick={() => void selectMapPreset(m.id)}
                              >
                                Usar Mapa
                              </ActionButton>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  {/* Installed Custom Maps */}
                  {filteredCustomMaps.map((m) => {
                    const isSelected =
                      config.nohesiSettings.mapId === 'custom' &&
                      config.nohesiSettings.customMapPath.trim().toLowerCase() ===
                        m.levelPath.toLowerCase();
                    const spawnCount = Array.isArray(m.spawnPoints) ? m.spawnPoints.length : 0;
                    const isRemovingThis = removingMapZip === m.zipName;

                    return (
                      <article
                        key={m.levelPath}
                        className={`group relative flex flex-col overflow-hidden rounded-[10px] border transition-[border-color,background-color] duration-150 ${
                          isSelected
                            ? 'border-[#FFFFFF] bg-[#131720]'
                            : 'border-white/[0.08] bg-[#0F1218] hover:border-white/[0.24] hover:bg-[#131720]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 right-0 left-0 z-20 h-[2px] bg-[#E11D48] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                        />

                        <button
                          type="button"
                          onClick={() => void selectMapPreset('custom', m.levelPath)}
                          className="relative h-[108px] w-full overflow-hidden bg-[#090B0E] text-left"
                        >
                          <img
                            src={MAP_BANNERS.custom}
                            alt={m.title}
                            className="h-full w-full object-cover object-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
                          />
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(180deg, rgba(9,11,14,0.18) 0%, rgba(9,11,14,0.34) 45%, rgba(15,18,24,0.96) 100%)',
                            }}
                          />

                          <div className="absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between gap-2">
                            <span
                              className={`rounded-[4px] border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase ${
                                m.isShutoko
                                  ? 'border-[#E11D48]/45 bg-[#090B0E]/90 text-[#FDA4AF]'
                                  : 'border-white/[0.14] bg-[#090B0E]/85 text-[#CBD5E1]'
                              }`}
                            >
                              {m.isShutoko ? 'Shutoko' : 'Custom'}
                            </span>

                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#FFFFFF] px-2 py-0.5 text-[9.5px] font-extrabold tracking-wider text-[#090B0E] uppercase">
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                                <span>Ativo</span>
                              </span>
                            ) : (
                              <span className="telemetry-num inline-flex items-center gap-1 rounded-[4px] border border-white/[0.12] bg-[#090B0E]/85 px-1.5 py-0.5 text-[9.5px] font-semibold text-[#CBD5E1]">
                                <MapPin className="h-2.5 w-2.5 text-[#94A3B8]" />
                                <span>{spawnCount}</span>
                              </span>
                            )}
                          </div>

                          <div className="absolute right-3 bottom-2 left-3 z-10">
                            <h3 className="truncate text-[13.5px] font-bold tracking-tight text-[#FFFFFF]">
                              {m.title}
                            </h3>
                          </div>
                        </button>

                        <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-3 text-[10.5px]">
                              <span
                                className={`inline-flex items-center gap-1.5 font-medium ${
                                  m.inBeamngMods ? 'text-[#34D399]' : 'text-[#FBBF24]'
                                }`}
                              >
                                <StatusDot status={m.inBeamngMods ? 'online' : 'warning'} />
                                <span>{m.inBeamngMods ? 'Mods OK' : 'Sem Mods'}</span>
                              </span>

                              <span
                                className={`inline-flex items-center gap-1.5 font-medium ${
                                  m.inServerClient ? 'text-[#34D399]' : 'text-[#FBBF24]'
                                }`}
                              >
                                <StatusDot status={m.inServerClient ? 'online' : 'warning'} />
                                <span>{m.inServerClient ? 'BeamMP OK' : 'Sem Sala'}</span>
                              </span>
                            </div>

                            <div
                              title={m.levelPath}
                              className="telemetry-num truncate text-[10px] text-[#64748B]"
                            >
                              {m.zipName}
                            </div>
                          </div>

                          <div className="flex min-h-[28px] items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                            <ConfirmAction
                              label={isRemovingThis ? 'A remover...' : 'Remover'}
                              confirmLabel="Confirmar?"
                              variant="danger"
                              size="xs"
                              icon={<Trash2 className="h-3 w-3" />}
                              loading={isRemovingThis}
                              disabled={
                                (removingMapZip !== null && !isRemovingThis) || isShutokoBusy
                              }
                              onConfirm={() => handleRemoveMap(m.zipName)}
                            />

                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#34D399]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Selecionado</span>
                              </span>
                            ) : (
                              <ActionButton
                                variant="primary"
                                size="xs"
                                onClick={() => void selectMapPreset('custom', m.levelPath)}
                              >
                                Usar Mapa
                              </ActionButton>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {installedMaps.length === 0 && !normalizedSearch && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dashed border-white/[0.10] bg-[#0F1218] px-4 py-3 text-[11.5px] text-[#94A3B8]">
                  <span>
                    Nenhum mapa custom detetado em{' '}
                    <code className="telemetry-num text-[#F4F6F8]">BeamNG/mods</code> ou{' '}
                    <code className="telemetry-num text-[#F4F6F8]">Resources/Client</code>.
                  </span>
                  <ActionButton
                    variant="secondary"
                    size="xs"
                    loading={importingMap}
                    disabled={isShutokoBusy}
                    icon={<FolderArchive className="h-3 w-3" />}
                    onClick={() => void importMapZip()}
                  >
                    Importar .zip
                  </ActionButton>
                </div>
              )}
            </section>
          </div>
        )}

        {/* --------------------------------------------------------------- */}
        {/* SUB-TAB 2 — CARROS (PACK OFICIAL + COMUNIDADE)                  */}
        {/* --------------------------------------------------------------- */}
        {contentSubTab === 'cars' && (
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5">
            {/* Pack Oficial NoHesi (22 Carros · Auto-Sync) */}
            {op.totalCount > 0 ? (
              <NoHesiCard
                kicker="PACK OFICIAL NOHESI · AUTO-SYNC"
                title={`Pack Oficial NoHesi (${op.totalCount} Carros)`}
                subtitle="BMW, Audi & JDM sincronizados em BeamNG Mods + Servidor BeamMP — verificação SHA-256."
                headerRight={
                  <div className="flex flex-wrap items-center gap-2">
                    {isBusyOfficial ? (
                      <>
                        <ActionButton
                          variant="secondary"
                          size="sm"
                          icon={<Pause className="h-3.5 w-3.5" />}
                          onClick={() => void pauseOfficialCarPack()}
                        >
                          Pausar
                        </ActionButton>
                        <ActionButton
                          variant="danger"
                          size="sm"
                          icon={<X className="h-3.5 w-3.5" />}
                          onClick={() => void cancelOfficialCarPack()}
                        >
                          Cancelar
                        </ActionButton>
                      </>
                    ) : !isUpToDateOfficial ? (
                      <ActionButton
                        variant="primary"
                        size="sm"
                        icon={
                          isPausedOfficial ? (
                            <Play className="h-3.5 w-3.5" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => void syncOfficialCarPack(false)}
                      >
                        {isPausedOfficial
                          ? 'Retomar'
                          : op.installedCount > 0
                            ? `Sincronizar (${op.totalCount - op.installedCount})`
                            : 'Sincronizar'}
                      </ActionButton>
                    ) : (
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        icon={<CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />}
                        onClick={() => void refreshOfficialCarPack()}
                      >
                        Sincronizado
                      </ActionButton>
                    )}

                    {op.installedCount > 0 && !isBusyOfficial && (
                      <ConfirmAction
                        label="Remover Pack"
                        confirmLabel="Confirmar?"
                        variant="danger"
                        size="sm"
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                        loading={removingOfficial}
                        onConfirm={handleRemoveOfficialPack}
                      />
                    )}
                  </div>
                }
                bodyClassName="space-y-3.5"
              >
                {/* Compact Telemetry Strip + Auto-Sync Toggle */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-white/[0.08] bg-[#0B0E13] px-3.5 py-2.5 lg:col-span-7">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`telemetry-num inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          isUpToDateOfficial
                            ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                            : isBusyOfficial
                              ? 'border-white/[0.22] bg-[#151A24] text-[#FFFFFF]'
                              : 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FBBF24]'
                        }`}
                      >
                        <StatusDot
                          status={
                            isUpToDateOfficial
                              ? 'online'
                              : isBusyOfficial
                                ? 'warning'
                                : op.status === 'error'
                                  ? 'error'
                                  : 'warning'
                          }
                          pulse={isBusyOfficial}
                        />
                        <span>
                          {op.installedCount}/{op.totalCount} instalados
                        </span>
                      </span>

                      <span className="telemetry-num text-[11.5px] font-semibold text-[#CBD5E1]">
                        {formatSizeGbOrMb(op.installedBytes)} / {formatSizeGbOrMb(op.totalBytes)}
                      </span>

                      <span className="telemetry-num text-[11px] text-[#64748B]">
                        · {officialTotalConfigs} variantes
                      </span>
                    </div>

                    <span
                      title="Os carros do pack aparecem apenas na Garagem. O tráfego IA continua leve para manter FPS altos."
                      className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#34D399]"
                    >
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      <span>FPS-Safe</span>
                    </span>
                  </div>

                  <div className="lg:col-span-5">
                    <ToggleSwitch
                      checked={op.autoSyncEnabled}
                      onChange={(next) => void setAutoSyncOfficialCarPack(next)}
                      label="Auto-Sync ao iniciar"
                      description="Sincroniza automaticamente no arranque."
                      className="h-full"
                    />
                  </div>
                </div>

                {/* Live Sync Progress / Error Strip */}
                {(isBusyOfficial || isPausedOfficial || op.status === 'error') && (
                  <div
                    className={`rounded-[8px] border p-3 ${
                      op.status === 'error'
                        ? 'border-[#E11D48]/35 bg-[#E11D48]/10'
                        : 'border-white/[0.08] bg-[#0B0E13]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold text-[#F4F6F8]">
                        {op.status === 'error' ? (
                          <StatusDot status="error" size="md" />
                        ) : isBusyOfficial ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#FFFFFF]" />
                        ) : (
                          <Pause className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
                        )}
                        <span
                          className={`truncate ${
                            op.status === 'error' ? 'text-[#FDA4AF]' : 'text-[#F4F6F8]'
                          }`}
                        >
                          {op.status === 'error' ? op.error || op.message : op.message}
                        </span>
                      </div>

                      <span className="telemetry-num shrink-0 text-[11.5px] font-bold text-[#F4F6F8]">
                        {Math.round(op.percent)}% · {formatSizeGbOrMb(op.downloadedBytes)} /{' '}
                        {formatSizeGbOrMb(op.totalBytes)}
                        {officialSpeedLabel ? ` · ${officialSpeedLabel}` : ''}
                      </span>
                    </div>

                    {op.status !== 'error' && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#151A24]">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            isPausedOfficial ? 'bg-[#F59E0B]' : 'bg-[#FFFFFF]'
                          }`}
                          style={{ width: `${Math.max(2, Math.min(100, op.percent))}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* 4-Pill Preset do Servidor Bar */}
                <div className="rounded-[8px] border border-white/[0.07] bg-[#0B0E13] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="nh-label">PRESET DO SERVIDOR</span>
                      <span className="telemetry-num rounded-[4px] border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[10.5px] font-semibold text-[#F4F6F8]">
                        {op.serverEnabledCount}/{op.totalCount} ativos ·{' '}
                        {formatSizeGbOrMb(op.serverEnabledBytes)}
                      </span>
                      {op.serverPreset === 'custom' && (
                        <span className="rounded-[4px] border border-[#E11D48]/35 bg-[#E11D48]/10 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-[#FDA4AF] uppercase">
                          Personalizado
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#64748B]">
                      Menos GB na sala = entrada mais rápida (os {op.totalCount} ficam no Solo)
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {OFFICIAL_SERVER_PRESETS.map((preset) => {
                      const active = op.serverPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={isBusyOfficial || updatingServerCars}
                          onClick={() => void handleApplyServerPreset(preset.id)}
                          className={`flex items-center justify-between gap-2 rounded-[7px] border px-3 py-2 text-left transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
                            active
                              ? 'border-[#FFFFFF] bg-[#FFFFFF] text-[#090B0E]'
                              : 'border-white/[0.08] bg-[#141821] text-[#F4F6F8] hover:border-white/[0.22] hover:bg-[#1A2130]'
                          }`}
                        >
                          <span className="truncate text-[12px] font-bold">{preset.label}</span>
                          <span
                            className={`telemetry-num shrink-0 text-[10.5px] font-semibold ${
                              active ? 'text-[#334155]' : 'text-[#94A3B8]'
                            }`}
                          >
                            {preset.meta}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Collapsible Individual 22-Car Selector */}
                <NoHesiCollapsible
                  title={`Selecionar Carros do Servidor (${op.totalCount} veículos)`}
                  icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                  badge={`${op.serverEnabledCount}/${op.totalCount}`}
                  summary={`${op.serverEnabledCount} ativos na sala BeamMP · ${formatSizeGbOrMb(op.serverEnabledBytes)} de peso de transferência`}
                  open={showOfficialCarList}
                  onOpenChange={setShowOfficialCarList}
                  actionLabelClosed="Selecionar"
                  actionLabelOpen="Ocultar"
                  className="bg-[#0B0E13]"
                >
                  <div className="space-y-3">
                    {/* Category Filter Pills */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'all', label: 'Todos' },
                            { id: 'jdm', label: 'JDM' },
                            { id: 'bmw', label: 'BMW' },
                            { id: 'audi', label: 'Audi' },
                            { id: 'euro', label: 'Euro' },
                          ] as const
                        )
                          .filter((f) => f.id === 'all' || availableOfficialCategories[f.id] > 0)
                          .map((cat) => {
                            const active = officialCategoryFilter === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setOfficialCategoryFilter(cat.id)}
                                className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  active
                                    ? 'border-[#FFFFFF] bg-[#FFFFFF] text-[#090B0E]'
                                    : 'border-white/[0.08] bg-[#141821] text-[#94A3B8] hover:border-white/[0.2] hover:text-[#F4F6F8]'
                                }`}
                              >
                                <span>{cat.label}</span>
                                <span
                                  className={`telemetry-num text-[10px] ${
                                    active ? 'text-[#334155]' : 'text-[#64748B]'
                                  }`}
                                >
                                  {availableOfficialCategories[cat.id]}
                                </span>
                              </button>
                            );
                          })}
                      </div>

                      <span className="telemetry-num text-[11px] text-[#64748B]">
                        {filteredOfficialCars.length} de {op.totalCount} veículos
                      </span>
                    </div>

                    {filteredOfficialCars.length === 0 ? (
                      <div className="rounded-[8px] border border-dashed border-white/[0.08] bg-[#0F1218] py-4 text-center text-[11.5px] text-[#94A3B8]">
                        Nenhum carro oficial encontrado para este filtro.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {filteredOfficialCars.map((car) => {
                          const isCurrent = isBusyOfficial && op.currentCarId === car.id;
                          const badge = getOfficialCarBadge(car);
                          const dotTone: StatusDotTone = car.installed
                            ? 'online'
                            : isCurrent
                              ? 'warning'
                              : 'idle';

                          return (
                            <div
                              key={car.id}
                              className={`flex items-center justify-between gap-2.5 rounded-[8px] border px-3 py-2 transition-colors ${
                                isCurrent
                                  ? 'border-white/[0.28] bg-[#141821]'
                                  : car.enabledOnServer
                                    ? 'border-white/[0.09] bg-[#0F1218]'
                                    : 'border-white/[0.05] bg-[#0B0E13] opacity-75'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <StatusDot status={dotTone} pulse={isCurrent} />
                                  <span
                                    className={`shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[9px] leading-none font-bold uppercase ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                  <span className="truncate text-[12px] font-semibold text-[#F4F6F8]">
                                    {car.title}
                                  </span>
                                  {car.isHeavy && (
                                    <span
                                      title="Ficheiro grande (>400 MB) — desativar na sala acelera a entrada"
                                      className="shrink-0 rounded-[4px] border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-1 py-0.5 text-[9px] leading-none font-bold text-[#FBBF24]"
                                    >
                                      Pesado
                                    </span>
                                  )}
                                </div>

                                <div className="telemetry-num mt-1 text-[10px] text-[#8292A8]">
                                  {formatSizeMb(car.sizeBytes)} · {car.configCount} cfg ·{' '}
                                  <span
                                    className={
                                      car.installed
                                        ? 'text-[#34D399]'
                                        : isCurrent
                                          ? 'text-[#FFFFFF]'
                                          : 'text-[#64748B]'
                                    }
                                  >
                                    {car.installed
                                      ? 'Pronto'
                                      : isCurrent
                                        ? `${Math.round(op.currentCarPercent ?? 0)}%`
                                        : car.partialBytes > 0
                                          ? `${Math.round((car.partialBytes / car.sizeBytes) * 100)}%`
                                          : 'Pendente'}
                                  </span>
                                </div>
                              </div>

                              <ToggleSwitch
                                checked={car.enabledOnServer}
                                disabled={isBusyOfficial || updatingServerCars}
                                ariaLabel={
                                  car.enabledOnServer
                                    ? `Desativar ${car.title} na sala`
                                    : `Ativar ${car.title} na sala`
                                }
                                onChange={() =>
                                  void handleToggleOfficialServerCar(car.id, car.enabledOnServer)
                                }
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </NoHesiCollapsible>
              </NoHesiCard>
            ) : (
              <NoHesiCard padding="sm" surface="default">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <StatusDot status="idle" size="md" />
                    <div>
                      <div className="text-[12.5px] font-bold text-[#F4F6F8]">
                        Pack Oficial NoHesi (22 Carros · Auto-Sync)
                      </div>
                      <p className="text-[11px] text-[#94A3B8]">
                        Catálogo sincronizado automaticamente na aplicação Desktop.
                      </p>
                    </div>
                  </div>

                  <ActionButton
                    variant="secondary"
                    size="xs"
                    icon={<RefreshCw className="h-3 w-3" />}
                    onClick={() => void refreshOfficialCarPack()}
                  >
                    Verificar Catálogo
                  </ActionButton>
                </div>
              </NoHesiCard>
            )}

            {/* Packs Adicionais & Comunidade */}
            <NoHesiCard
              kicker="MODLAND & COMUNIDADE"
              title="Packs Adicionais & Comunidade"
              subtitle="Instala Car Packs via Modland ou importa arquivos .zip / .rar / .7z diretamente na Garagem."
              headerRight={
                <div className="flex items-center gap-2">
                  <span className="telemetry-num rounded-[5px] border border-white/[0.08] bg-[#141821] px-2 py-1 text-[10.5px] font-semibold text-[#CBD5E1]">
                    {installedCarPacks.length}{' '}
                    {installedCarPacks.length === 1 ? 'pack' : 'packs'} · {totalCarPackVehicles}{' '}
                    {totalCarPackVehicles === 1 ? 'carro' : 'carros'}
                  </span>
                </div>
              }
              bodyClassName="space-y-4"
            >
              {/* Compact Horizontal Strip: 3 Modland Featured Hubs */}
              {filteredFeaturedCarPacks.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {filteredFeaturedCarPacks.map((pack) => {
                  const matchedPacks = installedCarPacks.filter(
                    (p) =>
                      p.matchedPackIds?.includes(pack.id) ||
                      (pack.id === 'japan_jdm' && p.isJapanCarPack)
                  );
                  const isInstalled = matchedPacks.length > 0;
                  const matchedCarCount = matchedPacks.reduce(
                    (sum, p) => sum + Math.max(p.vehicleCount || 0, p.vehicles?.length || 0),
                    0
                  );
                  const isActivePack =
                    carPackInstallState.activePackId === pack.id &&
                    (isCarPackBusy || isCarPackBrowsingHub);
                  const isDownloadingThis =
                    isActivePack && carPackInstallState.status === 'downloading';
                  const isInstallingThis =
                    isActivePack && carPackInstallState.status === 'installing';
                  const isBrowsingThis = isActivePack && isCarPackBrowsingHub;

                  return (
                    <div
                      key={pack.id}
                      className={`flex flex-col justify-between gap-3 rounded-[8px] border p-3.5 transition-colors ${
                        isActivePack
                          ? 'border-[#FFFFFF]/40 bg-[#141821]'
                          : 'border-white/[0.08] bg-[#0B0E13] hover:border-white/[0.20] hover:bg-[#131720]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-bold text-[#F4F6F8]">
                              {pack.title}
                            </div>
                            <span
                              className={`mt-1 inline-block rounded-[4px] border px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
                                pack.id === 'japan_jdm'
                                  ? 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FDA4AF]'
                                  : 'border-white/[0.14] bg-[#151A24] text-[#CBD5E1]'
                              }`}
                            >
                              {pack.badge}
                            </span>
                          </div>

                          <span
                            title={
                              isInstalled
                                ? `${matchedPacks.length} pack(s) · ${matchedCarCount} carro(s)`
                                : 'Disponível no Hub Modland'
                            }
                            className={`telemetry-num inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              isInstalled
                                ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                                : 'border-white/[0.08] bg-[#141821] text-[#94A3B8]'
                            }`}
                          >
                            <StatusDot status={isInstalled ? 'online' : 'idle'} />
                            <span>
                              {isInstalled
                                ? `Instalado · ${matchedCarCount || matchedPacks.length}`
                                : 'Hub'}
                            </span>
                          </span>
                        </div>

                        <p title={pack.models} className="truncate text-[11px] text-[#8292A8]">
                          {pack.models}
                        </p>
                      </div>

                      <ActionButton
                        variant={isActivePack || !isInstalled ? 'primary' : 'secondary'}
                        size="xs"
                        fullWidth
                        disabled={isCarPackBusy || importingCarPack}
                        loading={isDownloadingThis || isInstallingThis}
                        icon={
                          isBrowsingThis ? (
                            <Globe className="h-3 w-3" />
                          ) : (
                            <Download className="h-3 w-3" />
                          )
                        }
                        onClick={() =>
                          void openCarPackHub({
                            packId: pack.id,
                            url: pack.url,
                            title: pack.title,
                          })
                        }
                      >
                        {isDownloadingThis
                          ? `A transferir ${Math.round(carPackInstallState.percent)}%`
                          : isInstallingThis
                            ? 'A instalar...'
                            : isBrowsingThis
                              ? 'Mostrar Janela'
                              : isInstalled
                                ? 'Abrir no Modland'
                                : 'Instalar via Modland'}
                      </ActionButton>
                    </div>
                  );
                })}
                </div>
              )}

              {/* Active Car Pack Install Progress / Error Strip */}
              {showCarPackProgress && (
                <div
                  className={`rounded-[8px] border p-3.5 ${
                    carPackInstallState.status === 'error'
                      ? 'border-[#E11D48]/35 bg-[#E11D48]/10'
                      : 'border-white/[0.10] bg-[#0B0E13]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
                      {carPackInstallState.status === 'error' ? (
                        <StatusDot status="error" size="md" />
                      ) : isCarPackBrowsingHub ? (
                        <StatusDot status="online" pulse size="md" />
                      ) : (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#FFFFFF]" />
                      )}

                      {carPackInstallState.activePackTitle && (
                        <span className="shrink-0 rounded-[4px] border border-white/[0.12] bg-[#151A24] px-1.5 py-0.5 text-[10px] font-bold text-[#F4F6F8]">
                          {carPackInstallState.activePackTitle}
                        </span>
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
                              ? 'Modland aberto no Launcher — inicia o download na janela para instalar automaticamente.'
                              : carPackInstallState.status === 'downloading'
                                ? 'A transferir Car Pack...'
                                : 'A instalar Car Pack em Mods + Servidor BeamMP...')}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {(carPackInstallState.status === 'downloading' ||
                        carPackInstallState.downloadedBytes > 0) &&
                        carPackInstallState.status !== 'error' && (
                          <span className="telemetry-num text-[11.5px] font-bold text-[#F4F6F8]">
                            {Math.round(carPackInstallState.percent)}%
                            {carPackMbProgress ? ` · ${carPackMbProgress}` : ''}
                            {carPackSpeedLabel ? ` · ${carPackSpeedLabel}` : ''}
                          </span>
                        )}

                      {carPackInstallState.status === 'error' ? (
                        <>
                          <ActionButton
                            variant="primary"
                            size="xs"
                            icon={<RefreshCw className="h-3 w-3" />}
                            onClick={() =>
                              void openCarPackHub(
                                carPackInstallState.activePackUrl ||
                                  carPackInstallState.activePackId ||
                                  carPackInstallState.activePackTitle
                                  ? {
                                      packId: carPackInstallState.activePackId,
                                      url: carPackInstallState.activePackUrl,
                                      title: carPackInstallState.activePackTitle,
                                    }
                                  : undefined
                              )
                            }
                          >
                            Tentar Novamente
                          </ActionButton>
                          <ActionButton
                            variant="secondary"
                            size="xs"
                            icon={<X className="h-3 w-3" />}
                            onClick={() => dismissCarPackInstallError()}
                          >
                            Fechar
                          </ActionButton>
                        </>
                      ) : (
                        <ActionButton
                          variant="danger"
                          size="xs"
                          icon={<X className="h-3 w-3" />}
                          onClick={() => void cancelCarPackInstall()}
                        >
                          Cancelar
                        </ActionButton>
                      )}
                    </div>
                  </div>

                  {carPackInstallState.status !== 'error' && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#151A24]">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          carPackInstallState.status === 'downloading' &&
                          carPackInstallState.totalBytes > 0
                            ? 'bg-[#FFFFFF]'
                            : isCarPackBrowsingHub
                              ? 'w-1/4 animate-pulse bg-[#10B981]'
                              : 'w-2/5 animate-pulse bg-[#FFFFFF]'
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

              {/* Installed Car Packs Grid */}
              {installedCarPacks.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-dashed border-white/[0.10] bg-[#0B0E13] px-4 py-5 text-[12px] text-[#94A3B8]">
                  <span>
                    Nenhum Car Pack adicional instalado. Escolhe um hub Modland acima ou importa um
                    ficheiro <code className="telemetry-num text-[#F4F6F8]">.zip / .rar / .7z</code>.
                  </span>
                  <ActionButton
                    variant="secondary"
                    size="xs"
                    loading={importingCarPack}
                    disabled={isCarPackBusy}
                    icon={<FolderArchive className="h-3 w-3" />}
                    onClick={() => void handleBrowseImportCarPack()}
                  >
                    Importar Arquivo
                  </ActionButton>
                </div>
              ) : filteredInstalledCarPacks.length === 0 ? (
                <div className="rounded-[8px] border border-dashed border-white/[0.10] bg-[#0B0E13] px-4 py-6 text-center text-[12px] text-[#94A3B8]">
                  Nenhum pack instalado corresponde a &ldquo;{activeSearch}&rdquo;.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                    {visibleCarPacks.map((pack) => {
                      const isRemovingThis = removingCarPackZip === pack.zipName;
                      const sampleVehicles = (pack.vehicles || []).slice(0, 3);
                      const totalPackCars = Math.max(
                        pack.vehicleCount || 0,
                        pack.vehicles?.length || 0
                      );
                      const extraVehicles = Math.max(0, totalPackCars - sampleVehicles.length);
                      const matchedIds: FeaturedCarPackId[] =
                        pack.matchedPackIds && pack.matchedPackIds.length > 0
                          ? pack.matchedPackIds
                          : pack.isJapanCarPack
                            ? ['japan_jdm']
                            : [];

                      return (
                        <article
                          key={pack.id || pack.zipName}
                          className="flex flex-col justify-between gap-2.5 rounded-[8px] border border-white/[0.08] bg-[#0B0E13] p-3 transition-colors hover:border-white/[0.18]"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-[13px] font-bold text-[#F4F6F8]">
                                    {pack.title}
                                  </span>
                                  {matchedIds.map((tagId) => {
                                    const meta = CAR_PACK_BADGE_META[tagId];
                                    if (!meta) return null;
                                    return (
                                      <span
                                        key={tagId}
                                        className={`rounded-[4px] border px-1.5 py-0.5 text-[9px] leading-none font-bold uppercase ${meta.className}`}
                                      >
                                        {meta.label}
                                      </span>
                                    );
                                  })}
                                </div>
                                <div className="telemetry-num mt-1 truncate text-[10px] text-[#64748B]">
                                  {pack.zipName}
                                </div>
                              </div>

                              <span className="telemetry-num shrink-0 rounded-[4px] border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                                {formatSizeMb(pack.sizeBytes)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[10.5px]">
                              <span className="telemetry-num font-semibold text-[#F4F6F8]">
                                {totalPackCars} {totalPackCars === 1 ? 'carro' : 'carros'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  pack.inBeamngMods ? 'text-[#34D399]' : 'text-[#FBBF24]'
                                }`}
                              >
                                <StatusDot status={pack.inBeamngMods ? 'online' : 'warning'} />
                                <span>Mods</span>
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  pack.inServerClient ? 'text-[#34D399]' : 'text-[#FBBF24]'
                                }`}
                              >
                                <StatusDot status={pack.inServerClient ? 'online' : 'warning'} />
                                <span>BeamMP</span>
                              </span>
                            </div>

                            {sampleVehicles.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                {sampleVehicles.map((veh) => (
                                  <span
                                    key={`${pack.zipName}-${veh.key}`}
                                    className="max-w-[140px] truncate rounded-[4px] border border-white/[0.07] bg-[#141821] px-1.5 py-0.5 text-[10px] font-medium text-[#CBD5E1]"
                                  >
                                    {formatVehicleDisplayName(veh.brand, veh.name, veh.key)}
                                  </span>
                                ))}
                                {extraVehicles > 0 && (
                                  <span className="telemetry-num rounded-[4px] border border-white/[0.07] bg-[#141821] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                                    +{extraVehicles}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex min-h-[28px] items-center justify-end border-t border-white/[0.06] pt-2">
                            <ConfirmAction
                              label={isRemovingThis ? 'A remover...' : 'Remover'}
                              confirmLabel="Confirmar?"
                              variant="danger"
                              size="xs"
                              icon={<Trash2 className="h-3 w-3" />}
                              loading={isRemovingThis}
                              disabled={
                                (removingCarPackZip !== null && !isRemovingThis) || isCarPackBusy
                              }
                              onConfirm={() => handleRemoveCarPack(pack.zipName)}
                            />
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {filteredInstalledCarPacks.length > 6 && !normalizedSearch && (
                    <div className="flex justify-center pt-1">
                      <ActionButton
                        variant="secondary"
                        size="xs"
                        icon={
                          showAllCarPacks ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => setShowAllCarPacks((prev) => !prev)}
                      >
                        {showAllCarPacks
                          ? 'Mostrar menos'
                          : `Ver todos (${filteredInstalledCarPacks.length})`}
                      </ActionButton>
                    </div>
                  )}
                </div>
              )}
            </NoHesiCard>
          </div>
        )}

        {/* --------------------------------------------------------------- */}
        {/* SUB-TAB 3 — CARRO INICIAL                                       */}
        {/* --------------------------------------------------------------- */}
        {contentSubTab === 'starter' && (
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5">
            {/* Top Toggle & Active Summary Card */}
            <NoHesiCard padding="sm">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <ToggleSwitch
                    checked={starterEnabled}
                    onChange={(next) =>
                      void setStarterVehicle(
                        config.nohesiSettings.starterVehicleModel || 'etkc',
                        config.nohesiSettings.starterVehicleConfig,
                        next
                      )
                    }
                    label="Forçar Carro Inicial ao Entrar"
                    description="Todos os jogadores arrancam neste veículo ao entrar na sala (troca livre na Garagem ou com /car)."
                  />
                </div>

                <div className="flex shrink-0 items-center justify-between gap-3 rounded-[8px] border border-white/[0.08] bg-[#0B0E13] px-3.5 py-2.5 lg:min-w-[260px]">
                  <div className="min-w-0">
                    <span className="nh-kicker">VEÍCULO ATIVO</span>
                    <div className="mt-0.5 flex items-center gap-2">
                      <StatusDot status={starterEnabled ? 'online' : 'idle'} />
                      <span className="truncate text-[13px] font-bold text-[#FFFFFF]">
                        {resolvedStarterLabel}
                      </span>
                    </div>
                  </div>
                  {starterEnabled && (
                    <span className="telemetry-num shrink-0 rounded-[5px] border border-white/[0.10] bg-[#141821] px-2 py-0.5 text-[10.5px] font-semibold text-[#CBD5E1]">
                      {activeStarterModelRaw}
                      {activeStarterConfig ? ` · ${activeStarterConfig}` : ''}
                    </span>
                  )}
                </div>
              </div>
            </NoHesiCard>

            <div
              inert={!starterEnabled}
              aria-disabled={!starterEnabled}
              className={`flex flex-col gap-5 transition-opacity ${
                starterEnabled ? 'opacity-100' : 'pointer-events-none opacity-45'
              }`}
            >
              {/* Modelos Base BeamNG */}
              <NoHesiCard
                kicker="SELEÇÃO OFICIAL BEAMNG"
                title="Modelos Base BeamNG"
                subtitle="Veículos nativos instantâneos com 0 MB extra de transferência para os amigos."
                headerRight={
                  <span className="telemetry-num rounded-[5px] border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[10.5px] font-semibold text-[#94A3B8]">
                    {filteredStarterBaseVehicles.length} modelos
                  </span>
                }
              >
                {filteredStarterBaseVehicles.length === 0 ? (
                  <div className="rounded-[8px] border border-dashed border-white/[0.08] bg-[#0B0E13] py-5 text-center text-[12px] text-[#94A3B8]">
                    Nenhum modelo base corresponde a &ldquo;{activeSearch}&rdquo;.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredStarterBaseVehicles.map((veh) => {
                      const selected = starterEnabled && activeStarterModel === veh.model;
                      return (
                        <button
                          key={veh.model}
                          type="button"
                          disabled={!starterEnabled}
                          onClick={() => void setStarterVehicle(veh.model, veh.defaultConfig, true)}
                          className={`group flex items-center justify-between gap-3 rounded-[8px] border p-3.5 text-left transition-[border-color,background-color] duration-150 active:scale-[0.99] ${
                            selected
                              ? 'border-[#FFFFFF] bg-[#141821]'
                              : 'border-white/[0.08] bg-[#0B0E13] hover:border-white/[0.24] hover:bg-[#141821]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[13px] font-bold text-[#F4F6F8]">
                                {veh.label}
                              </span>
                              <span
                                className={`telemetry-num shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[9px] leading-none font-bold uppercase ${getStarterTagBadgeClass(
                                  veh.accent
                                )}`}
                              >
                                {veh.tag}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-[11px] text-[#94A3B8]">
                              {veh.subtitle}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="telemetry-num text-[10.5px] text-[#64748B]">
                              {veh.model}
                            </span>
                            {selected && (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFFFFF] text-[#090B0E]">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </NoHesiCard>

              {/* Carros dos Packs Instalados */}
              <NoHesiCard
                kicker="GARAGEM CUSTOM"
                title="Carros dos Packs Instalados"
                subtitle="Seleciona qualquer veículo detetado nos teus Car Packs com 1 clique."
                headerRight={
                  <span className="telemetry-num rounded-[5px] border border-white/[0.08] bg-[#141821] px-2 py-0.5 text-[10.5px] font-semibold text-[#CBD5E1]">
                    {filteredStarterPackVehicles.length}{' '}
                    {filteredStarterPackVehicles.length === 1 ? 'veículo' : 'veículos'}
                  </span>
                }
              >
                {carPackStarterVehicles.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-dashed border-white/[0.10] bg-[#0B0E13] px-4 py-5 text-[12px] text-[#94A3B8]">
                    <span>
                      Ainda não tens veículos de Car Packs instalados. Instala o Pack Oficial ou um
                      Car Pack na aba Carros.
                    </span>
                    <ActionButton
                      variant="secondary"
                      size="xs"
                      icon={<Package className="h-3 w-3" />}
                      onClick={() => setContentSubTab('cars')}
                    >
                      Ir para Carros
                    </ActionButton>
                  </div>
                ) : filteredStarterPackVehicles.length === 0 ? (
                  <div className="rounded-[8px] border border-dashed border-white/[0.08] bg-[#0B0E13] py-5 text-center text-[12px] text-[#94A3B8]">
                    Nenhum veículo dos packs corresponde a &ldquo;{activeSearch}&rdquo;.
                  </div>
                ) : (
                  <div className="grid max-h-[260px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredStarterPackVehicles.map((veh) => {
                      const selected =
                        starterEnabled && activeStarterModel === veh.key.toLowerCase();
                      return (
                        <button
                          key={veh.key}
                          type="button"
                          disabled={!starterEnabled}
                          onClick={() => void setStarterVehicle(veh.key, '', true)}
                          className={`flex items-center justify-between gap-2.5 rounded-[7px] border px-3 py-2 text-left transition-colors ${
                            selected
                              ? 'border-[#FFFFFF] bg-[#141821]'
                              : 'border-white/[0.08] bg-[#0B0E13] hover:border-white/[0.22] hover:bg-[#141821]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12px] font-semibold text-[#F4F6F8]">
                              {veh.label}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span className="max-w-[140px] truncate rounded-[4px] border border-white/[0.07] bg-[#151A24] px-1.5 py-0.5 text-[9.5px] font-medium text-[#94A3B8]">
                                {veh.packTitle}
                              </span>
                              <span className="telemetry-num truncate text-[10px] text-[#64748B]">
                                {veh.key}
                              </span>
                            </div>
                          </div>

                          {selected && (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFFFFF] text-[#090B0E]">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </NoHesiCard>

              {/* Modelo & Config Manual (Avançado) */}
              <NoHesiCollapsible
                title="Modelo & Config Manual (Avançado)"
                icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                summary={`Modelo: ${activeStarterModelRaw}${
                  activeStarterConfig ? ` · Config: ${activeStarterConfig}` : ' · Versão padrão'
                }`}
                disabled={!starterEnabled}
                actionLabelClosed="Avançado"
                actionLabelOpen="Ocultar"
              >
                <form
                  onSubmit={handleApplyCustomStarter}
                  className="grid grid-cols-1 items-end gap-3 md:grid-cols-12"
                >
                  <div className="md:col-span-5">
                    <label htmlFor="content-starter-model" className="nh-label mb-1.5">
                      ID do Modelo BeamNG (ou Mod Custom)
                    </label>
                    <input
                      id="content-starter-model"
                      type="text"
                      disabled={!starterEnabled}
                      value={customModelInput}
                      onChange={(e) => setCustomModelInput(e.target.value)}
                      placeholder="ex: etkc, scintilla, bx, s15..."
                      className="telemetry-num h-9 w-full rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.34]"
                    />
                  </div>

                  <div className="md:col-span-5">
                    <label htmlFor="content-starter-config" className="nh-label mb-1.5">
                      Configuração / Trim (.pc opcional)
                    </label>
                    <input
                      id="content-starter-config"
                      type="text"
                      disabled={!starterEnabled}
                      value={customConfigInput}
                      onChange={(e) => setCustomConfigInput(e.target.value)}
                      placeholder="Deixa vazio para versão padrão"
                      className="telemetry-num h-9 w-full rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.34]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <ActionButton
                      type="submit"
                      variant="primary"
                      size="md"
                      fullWidth
                      disabled={!starterEnabled}
                      icon={<Check className="h-3.5 w-3.5" />}
                    >
                      Aplicar
                    </ActionButton>
                  </div>
                </form>
              </NoHesiCollapsible>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* 3. SLIM BOTTOM DOCK (GARAGETAB SIGNATURE)                         */}
      {/* ================================================================= */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-4 border-t border-white/[0.08] bg-[#0B0E13] px-6 select-none">
        <div className="flex min-w-0 items-center gap-2.5 text-[11.5px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 text-[#64748B]">Mapa:</span>
            <span className="truncate font-semibold text-[#F4F6F8]">{activeMapDisplay}</span>
          </div>

          <span aria-hidden="true" className="shrink-0 text-[#334155]">
            ·
          </span>

          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 text-[#64748B]">Carro Inicial:</span>
            <span
              className={`truncate font-semibold ${
                starterEnabled ? 'text-[#F4F6F8]' : 'text-[#94A3B8]'
              }`}
            >
              {resolvedStarterLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {contentSubTab === 'maps' && (
            <>
              <ActionButton
                variant="secondary"
                size="xs"
                loading={importingMap}
                disabled={isShutokoBusy}
                icon={<FolderArchive className="h-3.5 w-3.5" />}
                onClick={() => void importMapZip()}
              >
                {importingMap ? 'A importar...' : 'Importar ZIP / 7z'}
              </ActionButton>
              <ActionButton
                variant="ghost"
                size="xs"
                icon={<Globe className="h-3.5 w-3.5" />}
                onClick={() => void openMapHub()}
              >
                Abrir Hub
              </ActionButton>
            </>
          )}

          {contentSubTab === 'cars' && (
            <>
              <ActionButton
                variant="secondary"
                size="xs"
                loading={importingCarPack}
                disabled={isCarPackBusy}
                icon={<FolderArchive className="h-3.5 w-3.5" />}
                onClick={() => void handleBrowseImportCarPack()}
              >
                {importingCarPack ? 'A importar...' : 'Importar ZIP / 7z'}
              </ActionButton>
              <ActionButton
                variant="ghost"
                size="xs"
                icon={<Globe className="h-3.5 w-3.5" />}
                onClick={() => void openCarPackHub()}
              >
                Abrir Hub
              </ActionButton>
            </>
          )}

          {contentSubTab === 'starter' && (
            <>
              <ActionButton
                variant="secondary"
                size="xs"
                icon={<Package className="h-3.5 w-3.5" />}
                onClick={() => setContentSubTab('cars')}
              >
                Gerir Car Packs
              </ActionButton>
              <ActionButton
                variant="ghost"
                size="xs"
                icon={<Map className="h-3.5 w-3.5" />}
                onClick={() => setContentSubTab('maps')}
              >
                Ver Mapas
              </ActionButton>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
