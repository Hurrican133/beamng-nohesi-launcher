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
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { resolveMapDisplayName, useAppStore } from '../store/useAppStore';
import { MAP_BANNERS } from '../assets/banners';
import { FEATURED_CAR_PACKS, STARTER_VEHICLES } from '../constants/presets';
import type { FeaturedCarPackId } from '../types/ipc';

const CAR_PACK_BADGE_META: Record<FeaturedCarPackId, { label: string; className: string }> = {
  japan_jdm: {
    label: 'JDM',
    className: 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FB7185]',
  },
  audi_pack: {
    label: 'Audi',
    className: 'border-sky-400/35 bg-sky-400/10 text-sky-300',
  },
  bmw_pack: {
    label: 'BMW',
    className: 'border-blue-400/35 bg-blue-400/10 text-blue-300',
  },
};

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

export const ContentScreen: React.FC = () => {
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

  const [refreshingAll, setRefreshingAll] = useState(false);
  const [importingCarPack, setImportingCarPack] = useState(false);
  const [showOfficialCarList, setShowOfficialCarList] = useState(false);
  const [updatingServerCars, setUpdatingServerCars] = useState(false);
  const [confirmRemoveOfficial, setConfirmRemoveOfficial] = useState(false);
  const [removingOfficial, setRemovingOfficial] = useState(false);
  const [removingMapZip, setRemovingMapZip] = useState<string | null>(null);
  const [confirmRemoveMapZip, setConfirmRemoveMapZip] = useState<string | null>(null);
  const [removingCarPackZip, setRemovingCarPackZip] = useState<string | null>(null);
  const [confirmRemoveZip, setConfirmRemoveZip] = useState<string | null>(null);
  const [showAllCarPacks, setShowAllCarPacks] = useState(false);
  const [showCustomUrl, setShowCustomUrl] = useState(false);
  const [shutokoUrlDraft, setShutokoUrlDraft] = useState<string>(config.shutokoDownloadUrl || '');
  const [customModelInput, setCustomModelInput] = useState<string>(
    config.nohesiSettings.starterVehicleModel || 'etkc'
  );
  const [customConfigInput, setCustomConfigInput] = useState<string>(
    config.nohesiSettings.starterVehicleConfig || ''
  );

  const confirmRemoveMapTimerRef = useRef<number | null>(null);
  const confirmRemoveTimerRef = useRef<number | null>(null);
  const lastSyncedUrlRef = useRef<string>(config.shutokoDownloadUrl || '');

  useEffect(() => {
    return () => {
      if (confirmRemoveMapTimerRef.current !== null) {
        window.clearTimeout(confirmRemoveMapTimerRef.current);
      }
      if (confirmRemoveTimerRef.current !== null) {
        window.clearTimeout(confirmRemoveTimerRef.current);
      }
    };
  }, []);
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

  const activeMapDisplay = resolveMapDisplayName(config.nohesiSettings, installedMaps);

  const shutokoMap = useMemo(
    () => installedMaps.find((m) => m.isShutoko) || null,
    [installedMaps]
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
  const shutokoMbProgress = formatDownloadedMb(
    mapInstallState.downloadedBytes,
    mapInstallState.totalBytes
  );

  const isCarPackBusy =
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing';
  const isCarPackBrowsingHub = carPackInstallState.status === 'browsing-hub';
  const showCarPackProgress =
    isCarPackBusy ||
    isCarPackBrowsingHub ||
    carPackInstallState.status === 'error';
  const carPackMbProgress = formatDownloadedMb(
    carPackInstallState.downloadedBytes,
    carPackInstallState.totalBytes
  );

  const totalCarPackVehicles = useMemo(
    () =>
      installedCarPacks.reduce(
        (sum, pack) => sum + Math.max(pack.vehicleCount || 0, pack.vehicles?.length || 0),
        0
      ),
    [installedCarPacks]
  );

  const visibleCarPacks = showAllCarPacks ? installedCarPacks : installedCarPacks.slice(0, 6);

  const carPackStarterVehicles = useMemo(() => {
    const seen = new Set<string>();
    const result: Array<{ key: string; label: string }> = [];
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
        });
      }
    }
    return result;
  }, [installedCarPacks]);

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

  const handleRequestRemoveMap = (zipName: string) => {
    setConfirmRemoveMapZip(zipName);
    if (confirmRemoveMapTimerRef.current !== null) {
      window.clearTimeout(confirmRemoveMapTimerRef.current);
    }
    confirmRemoveMapTimerRef.current = window.setTimeout(() => {
      setConfirmRemoveMapZip(null);
      confirmRemoveMapTimerRef.current = null;
    }, 4500);
  };

  const handleCancelRemoveMapConfirm = () => {
    setConfirmRemoveMapZip(null);
    if (confirmRemoveMapTimerRef.current !== null) {
      window.clearTimeout(confirmRemoveMapTimerRef.current);
      confirmRemoveMapTimerRef.current = null;
    }
  };

  const handleRemoveMap = async (zipName: string) => {
    handleCancelRemoveMapConfirm();
    setRemovingMapZip(zipName);
    try {
      await removeMap(zipName);
    } finally {
      setRemovingMapZip(null);
    }
  };

  const handleRequestRemoveCarPack = (zipName: string) => {
    setConfirmRemoveZip(zipName);
    if (confirmRemoveTimerRef.current !== null) {
      window.clearTimeout(confirmRemoveTimerRef.current);
    }
    confirmRemoveTimerRef.current = window.setTimeout(() => {
      setConfirmRemoveZip(null);
      confirmRemoveTimerRef.current = null;
    }, 4500);
  };

  const handleCancelRemoveConfirm = () => {
    setConfirmRemoveZip(null);
    if (confirmRemoveTimerRef.current !== null) {
      window.clearTimeout(confirmRemoveTimerRef.current);
      confirmRemoveTimerRef.current = null;
    }
  };

  const handleRemoveCarPack = async (zipName: string) => {
    handleCancelRemoveConfirm();
    setRemovingCarPackZip(zipName);
    try {
      await removeCarPack(zipName);
    } finally {
      setRemovingCarPackZip(null);
    }
  };

  const handleApplyCustomStarter = (e: React.FormEvent) => {
    e.preventDefault();
    const model = customModelInput.trim() || 'etkc';
    void setStarterVehicle(model, customConfigInput.trim(), true);
  };

  const starterEnabled = config.nohesiSettings.starterVehicleEnabled;
  const activeStarterModel = (config.nohesiSettings.starterVehicleModel || 'etkc')
    .trim()
    .toLowerCase();

  return (
    <div className="screen-enter flex flex-1 flex-col gap-6 pb-6">
      {/* Studio Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="h-3 w-[2px] bg-[#E11D48]" />
            <span className="text-[10px] font-semibold tracking-[0.16em] text-[#94A3B8] uppercase">
              CONTENT MANAGER · NOHESI STUDIO
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#F4F6F8]">
            Conteúdo · Mapas &amp; Car Packs
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Instala mapas custom (Shutoko C1) e Car Packs JDM &amp; Euro sincronizados entre o teu
            BeamNG e o Servidor BeamMP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="telemetry-num inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0D1117] px-3 py-1.5 text-[11px] font-medium text-[#CBD5E1]">
            <span className="text-[#94A3B8]">Mapa Ativo:</span>
            <span className="font-semibold text-[#F4F6F8]">{activeMapDisplay}</span>
          </div>

          <button
            type="button"
            disabled={refreshingAll}
            onClick={() => void handleRefreshAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131923] px-3 py-1.5 text-xs font-medium text-[#F4F6F8] transition-colors hover:border-white/[0.2] hover:bg-[#1A202C] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#94A3B8] ${refreshingAll ? 'animate-spin' : ''}`} />
            <span>Re-analisar</span>
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* SECÇÃO 1 — MAPAS & SHUTOKO C1                                     */}
      {/* ================================================================= */}
      <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Map className="h-4 w-4 text-[#E11D48]" />
            <h2 className="text-xs font-bold tracking-[0.12em] text-[#F4F6F8] uppercase">
              Mapas &amp; Shutoko C1
            </h2>
            <span className="telemetry-num rounded bg-[#131923] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
              {installedMaps.length} custom
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowCustomUrl((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8] transition-colors hover:text-[#F4F6F8]"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Link Direto HTTPS</span>
            {config.shutokoDownloadUrl && (
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            )}
            {showCustomUrl ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Featured Shutoko C1 Card */}
        <div className="relative overflow-hidden rounded-xl border border-white/[0.09] bg-[#07090D] p-5">
          <img
            src={MAP_BANNERS.custom}
            alt="Shutoko Expressway C1"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(7,9,13,0.97) 0%, rgba(7,9,13,0.88) 58%, rgba(7,9,13,0.65) 100%)',
            }}
          />

          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-[#F4F6F8]">
                  Shutoko Expressway C1 · Wangan
                </span>
                <span className="rounded border border-[#E11D48]/35 bg-[#E11D48]/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#FB7185] uppercase">
                  Destaque
                </span>
                {shutokoMap ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                    <span>Instalado</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#131923] px-2.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#8292A8]" />
                    <span>Não instalado</span>
                  </span>
                )}
              </div>

              <p className="max-w-2xl text-xs leading-relaxed text-[#94A3B8]">
                Autoestrada icónica de Tóquio para cortes a alta velocidade. Abre o Centro de Mapas
                integrado ou importa diretamente o ficheiro{' '}
                <code className="telemetry-num text-[#F4F6F8]">.zip</code> — o Launcher instala em{' '}
                <strong className="text-[#F4F6F8]">BeamNG Mods</strong> e no{' '}
                <strong className="text-[#F4F6F8]">Servidor BeamMP</strong> automaticamente.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {isShutokoBrowsingHub ? (
                <button
                  type="button"
                  onClick={() => void openMapHub()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0]"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Mostrar Janela</span>
                </button>
              ) : shutokoMap ? (
                <button
                  type="button"
                  disabled={isShutokoBusy || importingMap}
                  onClick={() => void openMapHub()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:opacity-50"
                >
                  {isShutokoBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Globe className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isShutokoBusy
                      ? mapInstallState.status === 'downloading'
                        ? `A transferir (${Math.round(mapInstallState.percent)}%)...`
                        : 'A instalar...'
                      : 'Centro de Mapas'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isShutokoBusy || importingMap}
                  onClick={() => void autoInstallShutoko()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0] disabled:opacity-50"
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
                        : 'A instalar...'
                      : 'Instalar Shutoko C1'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={importingMap || isShutokoBusy}
                onClick={() => void importMapZip()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3.5 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.25] hover:bg-[#1A202C] disabled:opacity-50"
              >
                {importingMap ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderArchive className="h-3.5 w-3.5 text-[#94A3B8]" />
                )}
                <span>{importingMap ? 'A importar...' : 'Importar .zip'}</span>
              </button>

              {(isShutokoBusy || isShutokoBrowsingHub || isShutokoWatching) && (
                <button
                  type="button"
                  onClick={() => void cancelMapInstall()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/10 px-3 py-2 text-xs font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Shutoko Install Status Bar */}
          {showShutokoProgress && (
            <div
              className={`relative mt-4 rounded-lg border p-3.5 ${
                mapInstallState.status === 'error'
                  ? 'border-[#E11D48]/40 bg-[#E11D48]/10'
                  : 'border-white/[0.1] bg-[#0D1117]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold text-[#F4F6F8]">
                  {mapInstallState.status === 'error' ? (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#E11D48]" />
                  ) : isShutokoBrowsingHub ? (
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#10B981]" />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#F4F6F8]" />
                  )}
                  <span
                    className={`truncate ${
                      mapInstallState.status === 'error' ? 'text-[#FDA4AF]' : 'text-[#F4F6F8]'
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
                  <span className="telemetry-num shrink-0 font-bold text-[#F4F6F8]">
                    {Math.round(mapInstallState.percent)}%
                    {shutokoMbProgress ? ` · ${shutokoMbProgress}` : ''}
                  </span>
                )}

                {mapInstallState.status === 'error' && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void autoInstallShutoko()}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Tentar Novamente</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissMapInstallError()}
                      aria-label="Fechar aviso de erro do Shutoko"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#131923] px-2.5 py-1 text-[11px] font-semibold text-[#CBD5E1] transition-colors hover:border-white/[0.25] hover:text-white"
                    >
                      <X className="h-3 w-3" />
                      <span>Fechar</span>
                    </button>
                  </div>
                )}
              </div>

              {mapInstallState.status !== 'error' && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      mapInstallState.status === 'downloading' && mapInstallState.totalBytes > 0
                        ? 'bg-white'
                        : isShutokoBrowsingHub
                          ? 'w-1/4 animate-pulse bg-[#10B981]/80'
                          : 'w-2/5 animate-pulse bg-white'
                    }`}
                    style={
                      mapInstallState.status === 'downloading' && mapInstallState.totalBytes > 0
                        ? { width: `${Math.max(4, Math.min(100, mapInstallState.percent))}%` }
                        : undefined
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Optional Collapsible Direct HTTPS URL Form */}
        {showCustomUrl && (
          <form
            onSubmit={handleSaveShutokoUrl}
            className="rounded-lg border border-white/[0.08] bg-[#07090D] p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Link2 className="h-3.5 w-3.5 text-[#94A3B8]" />
              <label
                htmlFor="content-shutoko-url"
                className="text-xs font-bold text-[#F4F6F8]"
              >
                Link Direto HTTPS do Shutoko (Opcional)
              </label>
              {config.shutokoDownloadUrl && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                  Configurado
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-[#94A3B8]">
              Define um URL direto para o .zip do Shutoko (ex: GitHub Releases) para transferência
              em 1 clique dentro do Launcher.
            </p>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                id="content-shutoko-url"
                type="text"
                inputMode="url"
                value={shutokoUrlDraft}
                onChange={(e) => setShutokoUrlDraft(e.target.value)}
                placeholder="https://github.com/teu-user/repo/releases/download/maps/shutoko.zip"
                className="telemetry-num flex-1 rounded-lg border border-white/[0.08] bg-[#0D1117] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
              />
              <button
                type="submit"
                disabled={savingShutokoUrl}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#131923] px-3.5 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.22] disabled:opacity-45"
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
        )}

        {/* Installed Custom Maps Grid */}
        {installedMaps.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/[0.1] bg-[#07090D] px-4 py-5 text-center text-xs text-[#94A3B8]">
            Nenhum mapa custom detetado em{' '}
            <code className="telemetry-num text-[#F4F6F8]">BeamNG/mods</code> ou{' '}
            <code className="telemetry-num text-[#F4F6F8]">Resources/Client</code>. Clica em{' '}
            <strong className="text-[#F4F6F8]">Instalar Shutoko C1</strong> ou{' '}
            <strong className="text-[#F4F6F8]">Importar .zip</strong> acima.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {installedMaps.map((m) => {
              const isSelected =
                config.nohesiSettings.mapId === 'custom' &&
                config.nohesiSettings.customMapPath.trim().toLowerCase() ===
                  m.levelPath.toLowerCase();
              const spawnCount = Array.isArray(m.spawnPoints) ? m.spawnPoints.length : 0;

              return (
                <div
                  key={m.levelPath}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-white/35 bg-[#131923]'
                      : 'border-white/[0.08] bg-[#07090D] hover:border-white/[0.18]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-[#F4F6F8]">
                            {m.title}
                          </span>
                          {m.isShutoko && (
                            <span className="rounded border border-[#E11D48]/35 bg-[#E11D48]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#FB7185]">
                              Shutoko
                            </span>
                          )}
                        </div>
                        <div className="telemetry-num mt-0.5 truncate text-[11px] text-[#8292A8]">
                          {m.zipName}
                        </div>
                      </div>

                      <span className="telemetry-num inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.08] bg-[#131923] px-2 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                        <MapPin className="h-3 w-3 text-[#94A3B8]" />
                        <span>
                          {spawnCount} {spawnCount === 1 ? 'spawn' : 'spawns'}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          m.inBeamngMods ? 'text-[#10B981]' : 'text-[#F59E0B]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            m.inBeamngMods ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                          }`}
                        />
                        <span>{m.inBeamngMods ? 'Mods OK' : 'Sem Mods'}</span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          m.inServerClient ? 'text-[#10B981]' : 'text-[#F59E0B]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            m.inServerClient ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                          }`}
                        />
                        <span>{m.inServerClient ? 'Servidor BeamMP OK' : 'Sem Servidor'}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                    <span className="telemetry-num truncate text-[10px] text-[#8292A8]">
                      {m.levelPath}
                    </span>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {confirmRemoveMapZip === m.zipName && removingMapZip !== m.zipName ? (
                        <>
                          <button
                            type="button"
                            disabled={removingMapZip !== null || isShutokoBusy}
                            onClick={() => void handleRemoveMap(m.zipName)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48] bg-[#E11D48] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Confirmar?</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelRemoveMapConfirm}
                            aria-label="Cancelar remoção do mapa"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#131923] text-[#94A3B8] transition-colors hover:border-white/[0.25] hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={removingMapZip !== null || isShutokoBusy}
                          onClick={() => handleRequestRemoveMap(m.zipName)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {removingMapZip === m.zipName ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>{removingMapZip === m.zipName ? 'A remover...' : 'Remover'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void selectMapPreset('custom', m.levelPath)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
                          isSelected
                            ? 'border border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                            : 'bg-white text-[#07090D] hover:bg-[#E2E8F0]'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Mapa Ativo</span>
                          </>
                        ) : (
                          <span>Usar este Mapa</span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* SECÇÃO 2 — CAR PACKS (JDM & EURO)                                 */}
      {/* ================================================================= */}
      <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Package className="h-4 w-4 text-[#E11D48]" />
            <h2 className="text-xs font-bold tracking-[0.12em] text-[#F4F6F8] uppercase">
              Car Packs · JDM &amp; Euro
            </h2>
            <span className="telemetry-num rounded bg-[#131923] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
              {installedCarPacks.length} {installedCarPacks.length === 1 ? 'pack' : 'packs'} ·{' '}
              {totalCarPackVehicles} {totalCarPackVehicles === 1 ? 'carro' : 'carros'}
            </span>
            <span
              title="Os Car Packs aparecem apenas na Garagem. O tráfego IA continua leve para manter FPS altos."
              className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/25 bg-[#10B981]/[0.07] px-2 py-0.5 text-[10px] font-semibold text-[#10B981]"
            >
              <ShieldCheck className="h-3 w-3 shrink-0" />
              <span>FPS-Safe (Só na Garagem)</span>
            </span>
          </div>

          <button
            type="button"
            disabled={importingCarPack || isCarPackBusy}
            onClick={() => void handleBrowseImportCarPack()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.25] hover:bg-[#1A202C] disabled:opacity-50"
          >
            {importingCarPack ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FolderArchive className="h-3.5 w-3.5 text-[#94A3B8]" />
            )}
            <span>{importingCarPack ? 'A importar...' : 'Importar .zip / .rar / .7z'}</span>
          </button>
        </div>

        {/* Official NoHesi Car Pack Auto-Sync Hero Card */}
        {officialCarPackState.totalCount > 0 && (() => {
          const op = officialCarPackState;
          const isBusyOfficial =
            op.status === 'checking' || op.status === 'downloading' || op.status === 'installing';
          const isUpToDate = op.status === 'up-to-date';
          const isPaused = op.status === 'paused';
          const totalConfigs = op.items.reduce((acc, it) => acc + it.configCount, 0);
          const speedLabel = formatSpeed(op.speedBytesPerSec);

          return (
            <div className="rounded-xl border border-white/[0.12] bg-[#07090D] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E11D48]/40 bg-[#E11D48]/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#FB7185] uppercase">
                      <Sparkles className="h-3 w-3" />
                      <span>Pack Oficial NoHesi</span>
                    </span>
                    <span
                      className={`telemetry-num inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        isUpToDate
                          ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                          : isBusyOfficial
                            ? 'border-white/25 bg-white/10 text-white'
                            : 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isUpToDate
                            ? 'bg-[#10B981]'
                            : isBusyOfficial
                              ? 'animate-pulse bg-white'
                              : 'bg-amber-400'
                        }`}
                      />
                      <span>
                        {op.installedCount}/{op.totalCount} carros · {formatSizeGbOrMb(op.totalBytes)}
                      </span>
                    </span>
                    <span className="telemetry-num text-[11px] text-[#8292A8]">
                      {totalConfigs} variantes · SHA-256 · Só baixa 1 vez
                    </span>
                  </div>

                  <p className="text-xs text-[#94A3B8]">
                    Vem incluído automaticamente com o NoHesi (BMW, Audi &amp; JDM) em{' '}
                    <strong className="text-[#F4F6F8]">BeamNG Mods</strong> +{' '}
                    <strong className="text-[#F4F6F8]">Servidor BeamMP</strong> — sem baixar carro a carro.
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {/* Auto-Sync Toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={op.autoSyncEnabled}
                    onClick={() => void setAutoSyncOfficialCarPack(!op.autoSyncEnabled)}
                    title="Sincronizar automaticamente os carros oficiais ao abrir o Launcher (desliga para poupar disco)"
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      op.autoSyncEnabled
                        ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
                        : 'border-white/[0.1] bg-[#131923] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        op.autoSyncEnabled ? 'bg-[#10B981]' : 'bg-[#64748B]'
                      }`}
                    />
                    <span>Auto-Sync: {op.autoSyncEnabled ? 'ON' : 'OFF'}</span>
                  </button>

                  {isBusyOfficial ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void pauseOfficialCarPack()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.15] bg-[#131923] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E2634]"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pausar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void cancelOfficialCarPack()}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-2.5 py-1.5 text-xs font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancelar</span>
                      </button>
                    </>
                  ) : !isUpToDate ? (
                    <button
                      type="button"
                      onClick={() => void syncOfficialCarPack(false)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0]"
                    >
                      {isPaused ? <Play className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                      <span>
                        {isPaused
                          ? 'Retomar Pack Oficial'
                          : op.installedCount > 0
                            ? `Completar Pack (${op.totalCount - op.installedCount})`
                            : `Instalar Pack (${op.totalCount} carros)`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void refreshOfficialCarPack()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1.5 text-xs font-semibold text-[#10B981] transition-colors hover:bg-[#10B981]/20"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Sincronizado</span>
                    </button>
                  )}

                  {op.installedCount > 0 && !isBusyOfficial && (
                    confirmRemoveOfficial ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={removingOfficial}
                          onClick={async () => {
                            setRemovingOfficial(true);
                            try {
                              await removeAllOfficialCars();
                            } finally {
                              setRemovingOfficial(false);
                              setConfirmRemoveOfficial(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#E11D48] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#BE123C] disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>{removingOfficial ? 'A remover...' : 'Confirmar?'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveOfficial(false)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#131923] text-[#94A3B8] hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveOfficial(true)}
                        title="Remover carros oficiais para libertar espaço em disco"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#131923] px-2.5 py-1.5 text-[11px] font-semibold text-[#94A3B8] transition-colors hover:border-[#E11D48]/40 hover:text-[#FB7185]"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Limpar</span>
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Live Progress / Error Bar */}
              {(isBusyOfficial || isPaused || op.status === 'error') && (
                <div
                  className={`mt-3 rounded-lg border p-3 ${
                    op.status === 'error'
                      ? 'border-[#E11D48]/40 bg-[#E11D48]/10'
                      : 'border-white/[0.08] bg-[#0D1117]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold text-[#F4F6F8]">
                      {op.status === 'error' ? (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#E11D48]" />
                      ) : isBusyOfficial ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-white" />
                      ) : (
                        <Pause className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      )}
                      <span className={`truncate ${op.status === 'error' ? 'text-[#FDA4AF]' : ''}`}>
                        {op.status === 'error' ? op.error || op.message : op.message}
                      </span>
                    </div>
                    <span className="telemetry-num shrink-0 font-bold text-[#F4F6F8]">
                      {Math.round(op.percent)}% · {formatSizeGbOrMb(op.downloadedBytes)} /{' '}
                      {formatSizeGbOrMb(op.totalBytes)}
                      {speedLabel ? ` · ${speedLabel}` : ''}
                    </span>
                  </div>
                  {op.status !== 'error' && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-200"
                        style={{ width: `${Math.max(2, Math.min(100, op.percent))}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Fast Server Car Selection Bar (Speeds up BeamMP joins without deleting Solo/Cache cars) */}
              <div className="mt-3 rounded-lg border border-white/[0.07] bg-[#0D1117] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold text-[#CBD5E1]">
                    Carros ativos na sala BeamMP{' '}
                    <span className="telemetry-num text-[#94A3B8]">
                      ({op.serverEnabledCount}/{op.totalCount} ·{' '}
                      {formatSizeGbOrMb(op.serverEnabledBytes)})
                    </span>
                  </div>
                  <span className="text-[10px] text-[#8292A8]">
                    Menos GB na sala = entrada muito mais rápida (todos os 22 ficam guardados no Solo e cache)
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'fast_8', label: 'Rápido · 8 Favoritos (~1,3 GB)' },
                      { id: 'audi_jdm', label: 'Audi + JDM · 17 (~2,2 GB)' },
                      { id: 'bmw_jdm', label: 'BMW + JDM · 10 (~3,1 GB)' },
                      { id: 'full_22', label: 'Pack Completo · 22 (4,6 GB)' },
                    ] as const
                  ).map((preset) => {
                    const active = op.serverPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isBusyOfficial || updatingServerCars}
                        onClick={async () => {
                          setUpdatingServerCars(true);
                          try {
                            await applyOfficialCarServerPreset(preset.id);
                          } finally {
                            setUpdatingServerCars(false);
                          }
                        }}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                          active
                            ? 'border-white bg-white text-[#07090D]'
                            : 'border-white/[0.1] bg-[#131923] text-[#CBD5E1] hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  {op.serverPreset === 'custom' && (
                    <span className="rounded-md border border-[#E11D48]/35 bg-[#E11D48]/10 px-2 py-1 text-[10px] font-bold text-[#FB7185]">
                      Personalizado
                    </span>
                  )}
                </div>
              </div>

              {/* Expandable Official Car Checklist */}
              <div className="mt-3 border-t border-white/[0.06] pt-2.5">
                <button
                  type="button"
                  onClick={() => setShowOfficialCarList((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#94A3B8] transition-colors hover:text-white"
                >
                  {showOfficialCarList ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {showOfficialCarList
                      ? 'Ocultar lista de carros oficiais'
                      : `Escolher carros individualmente (${op.serverEnabledCount}/${op.totalCount} ativos na sala)`}
                  </span>
                </button>

                {showOfficialCarList && (
                  <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                    {op.items.map((car) => {
                      const isCurrent = isBusyOfficial && op.currentCarId === car.id;
                      return (
                        <div
                          key={car.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${
                            isCurrent
                              ? 'border-white/30 bg-[#131923]'
                              : car.enabledOnServer
                                ? 'border-white/[0.09] bg-[#0D1117]'
                                : 'border-white/[0.04] bg-[#090C11] opacity-75'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  car.category === 'jdm'
                                    ? 'bg-[#E11D48]/15 text-[#FB7185]'
                                    : 'bg-sky-500/15 text-sky-300'
                                }`}
                              >
                                {car.category === 'jdm' ? 'JDM' : 'EURO'}
                              </span>
                              <span className="truncate font-semibold text-[#F4F6F8]">
                                {car.title}
                              </span>
                              {car.isHeavy && (
                                <span
                                  title="Ficheiro grande (>400 MB) — desativar na sala acelera bastante a entrada no servidor"
                                  className="shrink-0 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-bold text-amber-300"
                                >
                                  Pesado
                                </span>
                              )}
                            </div>
                            <div className="telemetry-num mt-0.5 text-[10px] text-[#8292A8]">
                              {formatSizeMb(car.sizeBytes)} · {car.configCount} configs ·{' '}
                              <span
                                className={
                                  car.installed
                                    ? 'text-[#10B981]'
                                    : isCurrent
                                      ? 'text-white'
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

                          <button
                            type="button"
                            disabled={isBusyOfficial || updatingServerCars}
                            title={
                              car.enabledOnServer
                                ? 'Desativar este carro no Servidor BeamMP (mantém em Solo e cache)'
                                : 'Ativar este carro no Servidor BeamMP'
                            }
                            onClick={async () => {
                              setUpdatingServerCars(true);
                              try {
                                const currentIds = op.items
                                  .filter((c) => c.enabledOnServer)
                                  .map((c) => c.id);
                                const nextIds = car.enabledOnServer
                                  ? currentIds.filter((id) => id !== car.id)
                                  : [...currentIds, car.id];
                                await setServerOfficialCars(nextIds);
                              } finally {
                                setUpdatingServerCars(false);
                              }
                            }}
                            className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold transition-colors disabled:opacity-50 ${
                              car.enabledOnServer
                                ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981]/20'
                                : 'border-white/[0.1] bg-[#131923] text-[#94A3B8] hover:border-white/25 hover:text-white'
                            }`}
                          >
                            {car.enabledOnServer ? 'Sala ON' : 'Sala OFF'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* 3-Card Official Featured Catalog Grid */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {FEATURED_CAR_PACKS.map((pack) => {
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
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                  isActivePack
                    ? 'border-white/30 bg-[#131923]'
                    : 'border-white/[0.09] bg-[#07090D] hover:border-white/[0.18]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#F4F6F8]">
                        {pack.title}
                      </div>
                      <span
                        className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
                          pack.id === 'japan_jdm'
                            ? 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FB7185]'
                            : 'border-white/[0.12] bg-[#131923] text-[#CBD5E1]'
                        }`}
                      >
                        {pack.badge}
                      </span>
                    </div>

                    {isInstalled ? (
                      <span
                        title={`${matchedPacks.length} pack(s) · ${matchedCarCount} carro(s)`}
                        className="telemetry-num inline-flex shrink-0 items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                        <span>Instalado · {matchedCarCount || matchedPacks.length}</span>
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[0.08] bg-[#131923] px-2 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#8292A8]" />
                        <span>Disponível</span>
                      </span>
                    )}
                  </div>

                  <p
                    title={pack.models}
                    className="truncate text-[11px] text-[#94A3B8]"
                  >
                    {pack.models}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isCarPackBusy || importingCarPack}
                  onClick={() =>
                    void openCarPackHub({
                      packId: pack.id,
                      url: pack.url,
                      title: pack.title,
                    })
                  }
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                    isActivePack || !isInstalled
                      ? 'bg-white text-[#07090D] hover:bg-[#E2E8F0]'
                      : 'border border-white/[0.12] bg-[#131923] text-[#F4F6F8] hover:border-white/[0.25] hover:bg-[#1A202C]'
                  }`}
                >
                  {isDownloadingThis || isInstallingThis ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isBrowsingThis ? (
                    <Globe className="h-3.5 w-3.5" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isDownloadingThis
                      ? `A transferir ${Math.round(carPackInstallState.percent)}%`
                      : isInstallingThis
                        ? 'A instalar...'
                        : isBrowsingThis
                          ? 'Mostrar Janela'
                          : 'Instalar via Modland'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Shared Live Car Pack Install Progress / Error Bar */}
        {showCarPackProgress && (
          <div
            className={`rounded-lg border p-3.5 ${
              carPackInstallState.status === 'error'
                ? 'border-[#E11D48]/40 bg-[#E11D48]/10'
                : 'border-white/[0.1] bg-[#07090D]'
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
                {carPackInstallState.activePackTitle && (
                  <span className="shrink-0 rounded border border-white/[0.12] bg-[#131923] px-1.5 py-0.5 text-[10px] font-bold text-[#F4F6F8]">
                    {carPackInstallState.activePackTitle}
                  </span>
                )}
                <span
                  className={`truncate ${
                    carPackInstallState.status === 'error' ? 'text-[#FDA4AF]' : 'text-[#F4F6F8]'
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
                    <span className="telemetry-num text-xs font-bold text-[#F4F6F8]">
                      {Math.round(carPackInstallState.percent)}%
                      {carPackMbProgress ? ` · ${carPackMbProgress}` : ''}
                    </span>
                  )}

                {carPackInstallState.status === 'error' ? (
                  <>
                    <button
                      type="button"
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
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#07090D] transition-colors hover:bg-[#E2E8F0]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Tentar Novamente</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissCarPackInstallError()}
                      aria-label="Fechar aviso de erro do Car Pack"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#131923] px-2.5 py-1 text-[11px] font-semibold text-[#CBD5E1] transition-colors hover:border-white/[0.25] hover:text-white"
                    >
                      <X className="h-3 w-3" />
                      <span>Fechar</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => void cancelCarPackInstall()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48]/45 bg-[#E11D48]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancelar</span>
                  </button>
                )}
              </div>
            </div>

            {carPackInstallState.status !== 'error' && (
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#131923]">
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

        {/* Scalable Installed Car Packs Grid */}
        {installedCarPacks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/[0.1] bg-[#07090D] px-4 py-5 text-center text-xs text-[#94A3B8]">
            Nenhum Car Pack instalado ainda. Escolhe um dos packs oficiais acima ou importa um{' '}
            <code className="telemetry-num text-[#F4F6F8]">.zip / .rar / .7z</code> de carros.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              {visibleCarPacks.map((pack) => {
                const isRemovingThis = removingCarPackZip === pack.zipName;
                const sampleVehicles = (pack.vehicles || []).slice(0, 4);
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
                  <div
                    key={pack.id || pack.zipName}
                    className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#07090D] p-3.5 transition-colors hover:border-white/[0.16]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-[#F4F6F8]">
                          {pack.title}
                        </span>
                        {matchedIds.map((tagId) => {
                          const meta = CAR_PACK_BADGE_META[tagId];
                          if (!meta) return null;
                          return (
                            <span
                              key={tagId}
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                          );
                        })}
                        <span className="telemetry-num rounded border border-white/[0.08] bg-[#131923] px-1.5 py-0.5 text-[10px] font-semibold text-[#F4F6F8]">
                          {totalPackCars} {totalPackCars === 1 ? 'carro' : 'carros'}
                        </span>
                        <span className="telemetry-num text-[11px] text-[#8292A8]">
                          {formatSizeMb(pack.sizeBytes)}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${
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
                          className={`inline-flex items-center gap-1.5 font-medium ${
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

                        <span className="telemetry-num truncate text-[10px] text-[#8292A8]">
                          {pack.zipName}
                        </span>
                      </div>

                      {sampleVehicles.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {sampleVehicles.map((veh) => (
                            <span
                              key={`${pack.zipName}-${veh.key}`}
                              className="rounded-md border border-white/[0.08] bg-[#131923] px-1.5 py-0.5 text-[10px] font-medium text-[#CBD5E1]"
                            >
                              {formatVehicleDisplayName(veh.brand, veh.name, veh.key)}
                            </span>
                          ))}
                          {extraVehicles > 0 && (
                            <span className="telemetry-num rounded-md border border-white/[0.08] bg-[#131923] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                              +{extraVehicles}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {confirmRemoveZip === pack.zipName && !isRemovingThis ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={removingCarPackZip !== null || isCarPackBusy}
                          onClick={() => void handleRemoveCarPack(pack.zipName)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E11D48] bg-[#E11D48] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Confirmar?</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelRemoveConfirm}
                          aria-label="Cancelar remoção do Car Pack"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#131923] text-[#94A3B8] transition-colors hover:border-white/[0.25] hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={removingCarPackZip !== null || isCarPackBusy}
                        onClick={() => handleRequestRemoveCarPack(pack.zipName)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FB7185] transition-colors hover:bg-[#E11D48]/20 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {isRemovingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>{isRemovingThis ? 'A remover...' : 'Remover'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {installedCarPacks.length > 6 && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllCarPacks((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#131923] px-3.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-white/[0.25] hover:text-white"
                >
                  {showAllCarPacks ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>Mostrar menos</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>Ver todos ({installedCarPacks.length})</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* SECÇÃO 3 — CARRO INICIAL DA SALA                                  */}
      {/* ================================================================= */}
      <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0D1117] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Car className="h-4 w-4 text-[#E11D48]" />
              <h2 className="text-xs font-bold tracking-[0.12em] text-[#F4F6F8] uppercase">
                Carro Inicial da Sala
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  starterEnabled
                    ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                    : 'border-white/[0.08] bg-[#131923] text-[#8292A8]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    starterEnabled ? 'bg-[#10B981]' : 'bg-[#8292A8]'
                  }`}
                />
                <span>{starterEnabled ? 'Ativo' : 'Carro Livre'}</span>
              </span>
            </div>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Define o carro em que todos os jogadores arrancam ao entrar na sala (troca livre na
              Garagem ou com <code className="telemetry-num text-[#F4F6F8]">/car</code>).
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={starterEnabled}
            aria-label="Ativar ou desativar carro inicial automático da sala"
            onClick={() =>
              void setStarterVehicle(
                config.nohesiSettings.starterVehicleModel || 'etkc',
                config.nohesiSettings.starterVehicleConfig,
                !starterEnabled
              )
            }
            className={`relative h-5 w-10 shrink-0 cursor-pointer rounded-full border transition-colors ${
              starterEnabled
                ? 'border-white bg-white'
                : 'border-white/[0.14] bg-[#131923]'
            }`}
          >
            <span
              className={`block h-3.5 w-3.5 rounded-full transition-transform ${
                starterEnabled ? 'translate-x-5 bg-[#07090D]' : 'translate-x-0.5 bg-[#94A3B8]'
              }`}
            />
          </button>
        </div>

        <div
          inert={!starterEnabled}
          aria-disabled={!starterEnabled}
          className={`space-y-4 transition-opacity ${
            starterEnabled ? 'opacity-100' : 'pointer-events-none opacity-40'
          }`}
        >
          {/* Official Highway Picks */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {STARTER_VEHICLES.map((veh) => {
              const selected = starterEnabled && activeStarterModel === veh.model;
              return (
                <button
                  key={veh.model}
                  type="button"
                  disabled={!starterEnabled}
                  onClick={() => void setStarterVehicle(veh.model, veh.defaultConfig, true)}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-white/45 bg-[#131923]'
                      : 'border-white/[0.08] bg-[#07090D] hover:border-white/[0.18] hover:bg-[#131923]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-bold text-[#F4F6F8]">
                        {veh.label}
                      </span>
                      <span className="telemetry-num rounded border border-white/[0.08] bg-[#131923] px-1.5 py-0.5 text-[9px] font-bold text-[#94A3B8]">
                        {veh.tag}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                      {veh.subtitle}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="telemetry-num text-[10px] text-[#8292A8]">{veh.model}</span>
                    {selected && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#07090D]">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Installed Car Pack Vehicles */}
          {carPackStarterVehicles.length > 0 && (
            <div className="rounded-lg border border-white/[0.08] bg-[#07090D] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package className="h-3.5 w-3.5 text-[#E11D48]" />
                  <span className="text-[11px] font-bold tracking-wider text-[#F4F6F8] uppercase">
                    Carros dos Car Packs Instalados
                  </span>
                  <span className="telemetry-num rounded bg-[#131923] px-1.5 py-0.5 text-[10px] font-semibold text-[#94A3B8]">
                    {carPackStarterVehicles.length}
                  </span>
                </div>
                <span className="text-[11px] text-[#8292A8]">
                  1 clique para definir como carro inicial
                </span>
              </div>

              <div className="mt-2.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {carPackStarterVehicles.map((veh) => {
                  const selected = starterEnabled && activeStarterModel === veh.key.toLowerCase();
                  return (
                    <button
                      key={veh.key}
                      type="button"
                      disabled={!starterEnabled}
                      onClick={() => void setStarterVehicle(veh.key, '', true)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-white bg-white text-[#07090D]'
                          : 'border-white/[0.08] bg-[#131923] text-[#F4F6F8] hover:border-white/[0.22] hover:bg-[#191E2A]'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3 shrink-0 stroke-[3]" />}
                      <span>{veh.label}</span>
                      <span
                        className={`telemetry-num text-[10px] ${
                          selected ? 'text-[#07090D]/70' : 'text-[#8292A8]'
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

          {/* Custom Model ID Form */}
          <form
            onSubmit={handleApplyCustomStarter}
            className="grid grid-cols-1 items-end gap-3 rounded-lg border border-white/[0.08] bg-[#07090D] p-3.5 md:grid-cols-12"
          >
            <div className="md:col-span-5">
              <label
                htmlFor="content-starter-model"
                className="mb-1.5 block text-[11px] font-semibold text-[#94A3B8]"
              >
                ID do Modelo BeamNG (ou Mod Custom)
              </label>
              <input
                id="content-starter-model"
                type="text"
                disabled={!starterEnabled}
                value={customModelInput}
                onChange={(e) => setCustomModelInput(e.target.value)}
                placeholder="ex: etkc, scintilla, bx, s15..."
                className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#0D1117] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
              />
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="content-starter-config"
                className="mb-1.5 block text-[11px] font-semibold text-[#94A3B8]"
              >
                Configuração / Trim (.pc opcional)
              </label>
              <input
                id="content-starter-config"
                type="text"
                disabled={!starterEnabled}
                value={customConfigInput}
                onChange={(e) => setCustomConfigInput(e.target.value)}
                placeholder="Deixa vazio para versão padrão"
                className="telemetry-num w-full rounded-lg border border-white/[0.08] bg-[#0D1117] px-3 py-2 text-xs text-[#F4F6F8] placeholder-[#8292A8] outline-none focus:border-white/30"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={!starterEnabled}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#131923] px-3 py-2 text-xs font-semibold text-[#F4F6F8] transition-colors hover:border-white/[0.25] hover:bg-[#1B212D] disabled:cursor-not-allowed"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Aplicar</span>
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};
