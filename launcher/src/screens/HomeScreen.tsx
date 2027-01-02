import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ClipboardPaste,
  Compass,
  Cpu,
  Gauge,
  Globe,
  KeyRound,
  Loader2,
  Package,
  Play,
  Radio,
  Square,
  Star,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import { resolveMapDisplayName, useAppStore } from '../store/useAppStore';
import { HERO_BANNER, MAP_BANNERS, type MapBannerKey } from '../assets/banners';
import {
  BUILTIN_MAPS,
  detectActivePreset,
  getGameplayPreset,
  getGfxBackendShortLabel,
  getPerfProfileShortLabel,
  getStarterVehicleLabel,
  STARTER_VEHICLES,
} from '../constants/presets';
import {
  ActionButton,
  NoHesiModal,
  NoHesiSegmented,
  StatusDot,
  type SegmentedOption,
} from '../components/ui';

type LaunchMode = 'host' | 'join' | 'solo';

const HOME_MAP_ORDER: ReadonlyArray<'custom' | 'west_coast_usa' | 'italy' | 'hirochi_raceway'> = [
  'custom',
  'west_coast_usa',
  'italy',
  'hirochi_raceway',
];

const MAP_SHORT_LABELS: Record<'custom' | 'west_coast_usa' | 'italy' | 'hirochi_raceway', string> =
  {
    custom: 'Shutoko C1',
    west_coast_usa: 'West Coast',
    italy: 'Italy',
    hirochi_raceway: 'Hirochi',
  };

const BACKDROP_KEYS: ReadonlyArray<MapBannerKey> = [
  'custom',
  'west_coast_usa',
  'italy',
  'hirochi_raceway',
];

const IPV4_PORT_RE = /(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3}):(\d+)(?!\d)/g;
const HOST_PORT_RE = /\b((?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,63}|localhost):(\d+)(?!\d)/g;
const IPV4_ONLY_RE = /(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.:])/g;
const HOST_ONLY_RE =
  /^(?:(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}|localhost)$/;

function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
  }
  return true;
}

function isValidPort(portStr: string): boolean {
  if (!/^\d{1,5}$/.test(portStr)) return false;
  const port = Number(portStr);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isValidHostname(host: string): boolean {
  return host.length <= 253 && HOST_ONLY_RE.test(host);
}

function extractAddressFromText(raw: string): string | null {
  for (const match of raw.matchAll(IPV4_PORT_RE)) {
    const [, ip, port] = match;
    if (isValidIpv4(ip) && isValidPort(port)) {
      return `${ip}:${port}`;
    }
  }

  const strippedUrls = raw.replace(/https?:\/\/\S+/gi, ' ');
  for (const match of strippedUrls.matchAll(HOST_PORT_RE)) {
    const [, host, port] = match;
    if (isValidHostname(host) && isValidPort(port)) {
      return `${host}:${port}`;
    }
  }

  for (const match of strippedUrls.matchAll(IPV4_ONLY_RE)) {
    const [, ip] = match;
    if (isValidIpv4(ip)) {
      return `${ip}:30814`;
    }
  }

  return null;
}

function parseAndValidateTargetAddress(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const extracted = extractAddressFromText(trimmed);
  if (extracted) return extracted;

  if (/[\s\r\n\x00-\x1f\x7f]/.test(trimmed)) {
    return null;
  }

  const colonIdx = trimmed.lastIndexOf(':');
  if (colonIdx > 0 && trimmed.indexOf(':') === colonIdx) {
    const host = trimmed.slice(0, colonIdx);
    const port = trimmed.slice(colonIdx + 1);
    if ((isValidIpv4(host) || isValidHostname(host)) && isValidPort(port)) {
      return `${host}:${port}`;
    }
    return null;
  }

  if (isValidIpv4(trimmed) || isValidHostname(trimmed)) {
    return `${trimmed}:30814`;
  }

  return null;
}

function formatCarPackVehicleLabel(v: { key: string; name: string; brand: string }): string {
  const name = v.name || v.key;
  return v.brand && !name.toLowerCase().startsWith(v.brand.toLowerCase())
    ? `${v.brand} ${name}`
    : name;
}

function formatBackendCompact(backend?: string, useVulkan?: boolean): string {
  const short = getGfxBackendShortLabel(backend, useVulkan);
  if (short === 'DirectX 11') return 'DX11';
  if (short === 'DirectX 12') return 'DX12';
  return short;
}

export const HomeScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const detection = useAppStore((s) => s.detection);
  const serverState = useAppStore((s) => s.serverState);
  const installedMaps = useAppStore((s) => s.installedMaps);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const installedCarPacks = useAppStore((s) => s.installedCarPacks);
  const officialCarPackState = useAppStore((s) => s.officialCarPackState);
  const isBusy = useAppStore((s) => s.isBusy);

  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openSettingsTab = useAppStore((s) => s.openSettingsTab);
  const openContent = useAppStore((s) => s.openContent);
  const startServer = useAppStore((s) => s.startServer);
  const stopServer = useAppStore((s) => s.stopServer);
  const launchBeamMP = useAppStore((s) => s.launchBeamMP);
  const launchSolo = useAppStore((s) => s.launchSolo);
  const selectMapPreset = useAppStore((s) => s.selectMapPreset);
  const addRecentServer = useAppStore((s) => s.addRecentServer);
  const removeRecentServer = useAppStore((s) => s.removeRecentServer);
  const toggleFavoriteServer = useAppStore((s) => s.toggleFavoriteServer);
  const addToast = useAppStore((s) => s.addToast);

  const [mode, setMode] = useState<LaunchMode>('host');
  const [friendAddress, setFriendAddress] = useState('');
  const [extractedNotice, setExtractedNotice] = useState<string | null>(null);
  const [recentModalOpen, setRecentModalOpen] = useState(false);

  const isServerRunning = serverState.status === 'running' || serverState.status === 'starting';
  const prevServerRunningRef = useRef(isServerRunning);

  useEffect(() => {
    if (isServerRunning && !prevServerRunningRef.current) {
      setMode('host');
    }
    prevServerRunningRef.current = isServerRunning;
  }, [isServerRunning]);

  const mapName = resolveMapDisplayName(config.nohesiSettings, installedMaps);
  const activeMapId = config.nohesiSettings.mapId;
  const hasKnownBanner = activeMapId in MAP_BANNERS;
  const activePresetId = detectActivePreset(config.nohesiSettings);
  const activePreset = getGameplayPreset(activePresetId);
  const localPerf = config.localPerformance;

  const shutokoInstalled = useMemo(
    () => installedMaps.find((m) => m.isShutoko) || null,
    [installedMaps]
  );

  const activeCustomMap = useMemo(() => {
    if (config.nohesiSettings.mapId !== 'custom') return null;
    const target = config.nohesiSettings.customMapPath.trim().toLowerCase();
    if (!target) return null;
    return installedMaps.find((m) => m.levelPath.toLowerCase() === target) || null;
  }, [config.nohesiSettings.mapId, config.nohesiSettings.customMapPath, installedMaps]);

  const activeMapSubtitle = useMemo(() => {
    if (activeMapId === 'custom') {
      if (activeCustomMap?.isShutoko || shutokoInstalled) {
        return 'Autoestrada elevada de Tóquio · Alta velocidade & cortes noturnos';
      }
      return 'Mapa customizado BeamNG · Autoestrada C1 & Wangan';
    }
    const builtin = BUILTIN_MAPS.find((m) => m.id === activeMapId);
    return builtin?.subtitle || 'Autoestrada de alta densidade com telemetria em tempo real';
  }, [activeMapId, activeCustomMap, shutokoInstalled]);

  const isShutokoInstalling =
    mapInstallState.status === 'scanning-downloads' ||
    mapInstallState.status === 'resolving-url' ||
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing' ||
    mapInstallState.status === 'browsing-hub' ||
    mapInstallState.status === 'watching-downloads';

  const uniqueCarPackVehicles = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ key: string; name: string; brand: string }> = [];
    for (const pack of installedCarPacks) {
      for (const veh of pack.vehicles || []) {
        const key = (veh.key || '').trim();
        if (!key) continue;
        const normKey = key.toLowerCase();
        if (seen.has(normKey)) continue;
        seen.add(normKey);
        list.push({
          key,
          name: (veh.name || key).trim(),
          brand: (veh.brand || '').trim(),
        });
      }
    }
    return list;
  }, [installedCarPacks]);

  const starterLabel = useMemo(() => {
    if (!config.nohesiSettings.starterVehicleEnabled) return 'Carro Livre';
    const builtinDef = STARTER_VEHICLES.find(
      (v) => v.model === config.nohesiSettings.starterVehicleModel
    );
    if (builtinDef) return builtinDef.label;
    const target = config.nohesiSettings.starterVehicleModel.trim().toLowerCase();
    const matched = uniqueCarPackVehicles.find((v) => v.key.toLowerCase() === target);
    if (matched) return formatCarPackVehicleLabel(matched);
    return getStarterVehicleLabel(config.nohesiSettings.starterVehicleModel);
  }, [
    config.nohesiSettings.starterVehicleEnabled,
    config.nohesiSettings.starterVehicleModel,
    uniqueCarPackVehicles,
  ]);

  const backendCompact = formatBackendCompact(localPerf.gfxBackend, localPerf.useVulkan);
  const perfCompact =
    localPerf.perfProfile === 'auto'
      ? `${localPerf.targetFps || 70}+ FPS`
      : getPerfProfileShortLabel(localPerf.perfProfile);
  const perfSummaryLabel = `${backendCompact} · ${perfCompact}`;

  const carPackSummary = useMemo(() => {
    if (officialCarPackState.totalCount > 0) {
      const { installedCount, totalCount, status, percent } = officialCarPackState;
      if (status === 'downloading' || status === 'installing') {
        return {
          label: `${installedCount}/${totalCount} (${Math.round(percent)}%)`,
          dot: 'online' as const,
          pulse: true,
        };
      }
      if (status === 'up-to-date' || installedCount >= totalCount) {
        return {
          label: `${installedCount}/${totalCount} Carros`,
          dot: 'online' as const,
          pulse: false,
        };
      }
      return {
        label: `${installedCount}/${totalCount} Carros`,
        dot: 'warning' as const,
        pulse: false,
      };
    }
    if (installedCarPacks.length > 0) {
      return {
        label: `${installedCarPacks.length} ${installedCarPacks.length === 1 ? 'Pack' : 'Packs'}`,
        dot: 'online' as const,
        pulse: false,
      };
    }
    return {
      label: 'Pack Oficial',
      dot: 'idle' as const,
      pulse: false,
    };
  }, [officialCarPackState, installedCarPacks.length]);

  const activePort = serverState.port || config.serverConfig.port || 30814;
  const hasAuthKey = Boolean(config.serverConfig.authKey.trim());
  const hasServerExe = detection.beammpServerExe.found;

  const sortedRecent = useMemo(() => {
    return [...config.recentServers].sort((a, b) => {
      if (Boolean(a.favorite) !== Boolean(b.favorite)) {
        return a.favorite ? -1 : 1;
      }
      return b.lastUsedAt - a.lastUsedAt;
    });
  }, [config.recentServers]);

  const orderedMaps = useMemo(
    () =>
      HOME_MAP_ORDER.map((id) => BUILTIN_MAPS.find((m) => m.id === id)).filter(
        (m): m is (typeof BUILTIN_MAPS)[number] => Boolean(m)
      ),
    []
  );

  const modeOptions = useMemo<ReadonlyArray<SegmentedOption<LaunchMode>>>(
    () => [
      {
        value: 'host',
        label: 'Criar Sala',
        icon: isServerRunning ? <StatusDot status="online" size="sm" /> : undefined,
      },
      { value: 'join', label: 'Entrar' },
      { value: 'solo', label: 'Solo' },
    ],
    [isServerRunning]
  );

  const handleHostPrimary = async () => {
    if (isServerRunning) {
      await launchBeamMP(`127.0.0.1:${activePort}`);
      return;
    }
    const started = await startServer(false);
    if (started) {
      await launchBeamMP(`127.0.0.1:${activePort}`);
    }
  };

  const handleAddressPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    const extracted = extractAddressFromText(pasted);
    if (extracted) {
      e.preventDefault();
      setFriendAddress(extracted);
      setExtractedNotice(pasted.trim() !== extracted ? `IP extraído: ${extracted}` : null);
      return;
    }
    if (/[\r\n]/.test(pasted)) {
      e.preventDefault();
      addToast({
        kind: 'warning',
        title: 'Nenhum IP:Porta encontrado no texto colado',
        message: 'Copia o IP (ex: 26.114.82.19:30814) ou a mensagem de convite completa.',
      });
      return;
    }
    setExtractedNotice(null);
  };

  const handleAddressChange = (val: string) => {
    if (val.includes('\n') || val.trim().includes(' ')) {
      const extracted = extractAddressFromText(val);
      if (extracted) {
        setFriendAddress(extracted);
        setExtractedNotice(`IP extraído: ${extracted}`);
        return;
      }
    }
    setFriendAddress(val);
    if (extractedNotice && val.trim() !== extractedNotice.replace('IP extraído: ', '')) {
      setExtractedNotice(null);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = window.nohesi?.util?.readClipboard
        ? await window.nohesi.util.readClipboard()
        : await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        addToast({
          kind: 'warning',
          title: 'Área de transferência vazia',
          message: 'Copia primeiro o convite ou IP:Porta do teu amigo.',
        });
        return;
      }
      const validated = parseAndValidateTargetAddress(text);
      if (validated) {
        setFriendAddress(validated);
        setExtractedNotice(text.trim() !== validated ? `IP extraído: ${validated}` : null);
      } else {
        addToast({
          kind: 'warning',
          title: 'Nenhum IP:Porta válido na área de transferência',
          message: 'Copia um endereço válido (ex: 26.114.82.19:30814) ou convite do amigo.',
        });
      }
    } catch {
      addToast({
        kind: 'warning',
        title: 'Cola diretamente no campo',
        message: 'Usa Ctrl+V no campo de IP:Porta.',
      });
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = friendAddress.trim();
    if (!raw) {
      addToast({
        kind: 'warning',
        title: 'Cola o convite ou indica IP:Porta',
        message: 'Podes colar a mensagem inteira do Discord/WhatsApp ou ex: 26.114.82.19:30814',
      });
      return;
    }
    const normalized = parseAndValidateTargetAddress(raw);
    if (!normalized) {
      addToast({
        kind: 'warning',
        title: 'Endereço IP:Porta inválido',
        message: 'Indica um IPv4 ou domínio válido (ex: 26.114.82.19:30814).',
      });
      return;
    }
    if (normalized !== raw) {
      setFriendAddress(normalized);
      setExtractedNotice(`IP extraído: ${normalized}`);
    }
    await addRecentServer(normalized, normalized);
    await launchBeamMP(normalized);
  };

  const handleQuickJoinRecent = async (address: string, name: string) => {
    if (isBusy.launchingGame) return;
    setFriendAddress(address);
    setExtractedNotice(null);
    setRecentModalOpen(false);
    await addRecentServer(name, address);
    await launchBeamMP(address);
  };

  const handleFillRecent = (address: string) => {
    setFriendAddress(address);
    setExtractedNotice(null);
    setRecentModalOpen(false);
  };

  return (
    <div className="screen-enter relative h-full w-full overflow-hidden bg-[#090B0E]">
      {/* Full-Bleed Dynamic Map Backdrop with GPU Opacity Crossfade */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src={HERO_BANNER}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            hasKnownBanner ? 'opacity-0' : 'opacity-100'
          }`}
        />
        {BACKDROP_KEYS.map((key) => (
          <img
            key={key}
            src={MAP_BANNERS[key]}
            alt=""
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              activeMapId === key ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}

        {/* Exact NoHesiMainMenu Dual Directional Scrim (zero blur) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(9,11,14,0.42) 0%, rgba(9,11,14,0.12) 28%, rgba(9,11,14,0.22) 65%, rgba(9,11,14,0.82) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, #090B0E 0%, rgba(9,11,14,0.86) 34%, rgba(9,11,14,0.40) 68%, rgba(9,11,14,0.72) 100%)',
          }}
        />
      </div>

      {/* Main Viewport-Locked Editorial Stage */}
      <div className="relative z-10 mx-auto flex h-full w-full max-w-[1360px] items-stretch justify-between gap-5 px-6 py-5 lg:gap-6 lg:px-7 lg:py-6 xl:gap-8 xl:px-8 xl:py-7">
        {/* Left Editorial Column */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          {/* Top/Mid Editorial Title & 1-Line Telemetry Strip */}
          <div className="my-auto max-w-[660px] space-y-3.5 py-2">
            <div className="inline-flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-3.5 w-[3px] shrink-0 rounded-[1px] bg-[#E11D48]"
              />
              <span className="text-[10.5px] font-bold tracking-[0.18em] text-[#CBD5E1] uppercase">
                AUTOESTRADA MULTIPLAYER · NOHESI OS
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="truncate text-[32px] leading-[1.08] font-black tracking-[-0.025em] text-[#FFFFFF] xl:text-[38px]">
                {mapName}
              </h1>
              <p className="truncate text-[13px] font-medium text-[#CBD5E1]">
                {activeMapSubtitle}
              </p>
            </div>

            {/* Single Compact 1-Line Clickable Telemetry Summary Strip */}
            <div
              role="navigation"
              aria-label="Resumo rápido da sessão"
              className="inline-flex max-w-full items-center divide-x divide-white/[0.08] overflow-hidden rounded-[8px] border border-white/[0.10] bg-[#0D1016]"
            >
              <button
                type="button"
                onClick={() => openSettingsTab('traffic')}
                title="Abrir Definições de Tráfego & Presets"
                className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#F4F6F8] whitespace-nowrap transition-colors hover:bg-[#161C28] hover:text-[#FFFFFF]"
              >
                <Gauge className="h-3 w-3 shrink-0 text-[#E11D48]" />
                <span className="truncate">
                  {activePreset ? activePreset.shortLabel : 'Custom'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => openContent('starter')}
                title="Alterar Carro Inicial em Conteúdo"
                className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] whitespace-nowrap transition-colors hover:bg-[#161C28] hover:text-[#FFFFFF]"
              >
                <Car className="h-3 w-3 shrink-0 text-[#94A3B8]" />
                <span className="max-w-[118px] truncate">{starterLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => openSettingsTab('performance')}
                title="Abrir Definições de Performance & Motor Gráfico"
                className="telemetry-num inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] whitespace-nowrap transition-colors hover:bg-[#161C28] hover:text-[#FFFFFF]"
              >
                <Cpu className="h-3 w-3 shrink-0 text-[#94A3B8]" />
                <span className="truncate">{perfSummaryLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => openContent('cars')}
                title="Gerir Pack Oficial & Car Packs em Conteúdo"
                className="telemetry-num inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] whitespace-nowrap transition-colors hover:bg-[#161C28] hover:text-[#FFFFFF]"
              >
                <StatusDot status={carPackSummary.dot} pulse={carPackSummary.pulse} />
                <Package className="h-3 w-3 shrink-0 text-[#94A3B8]" />
                <span className="truncate">{carPackSummary.label}</span>
              </button>
            </div>
          </div>

          {/* Bottom-Left 4-Map Thumbnail Strip */}
          <div className="shrink-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="nh-kicker text-[#94A3B8]">MAPA DA SESSÃO</span>
              <button
                type="button"
                onClick={() => openContent('maps')}
                className="text-[11px] font-semibold text-[#94A3B8] transition-colors hover:text-[#FFFFFF]"
              >
                Gerir Mapas →
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2.5 xl:gap-3">
              {orderedMaps.map((map) => {
                const isSelected = activeMapId === map.id;
                const isShutokoCard = map.id === 'custom';
                const displayCustomMap = isShutokoCard
                  ? isSelected && activeCustomMap && !activeCustomMap.isShutoko
                    ? activeCustomMap
                    : shutokoInstalled
                  : null;
                const isMissingShutoko = isShutokoCard && !displayCustomMap;
                const label = isShutokoCard
                  ? displayCustomMap
                    ? displayCustomMap.isShutoko
                      ? 'Shutoko C1'
                      : displayCustomMap.title
                    : 'Shutoko C1'
                  : MAP_SHORT_LABELS[map.id];
                const tooltip = isShutokoCard
                  ? displayCustomMap
                    ? displayCustomMap.title
                    : 'Shutoko C1 não instalado — clica para instalar em Conteúdo'
                  : map.label;

                const handleMapClick = () => {
                  if (isShutokoCard) {
                    if (displayCustomMap) {
                      void selectMapPreset('custom', displayCustomMap.levelPath);
                    } else if (activeCustomMap) {
                      void selectMapPreset('custom', activeCustomMap.levelPath);
                    } else {
                      openContent('maps');
                    }
                    return;
                  }
                  void selectMapPreset(map.id);
                };

                return (
                  <button
                    key={map.id}
                    type="button"
                    disabled={isBusy.saving}
                    onClick={handleMapClick}
                    title={tooltip}
                    className={`group relative h-[84px] w-full overflow-hidden rounded-[8px] border bg-[#0F1218] text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-65 xl:h-[96px] ${
                      isSelected
                        ? 'border-[#FFFFFF]'
                        : 'border-white/[0.10] hover:border-white/[0.34]'
                    }`}
                  >
                    <img
                      src={map.banner}
                      alt={label}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0E] via-[#090B0E]/40 to-transparent" />

                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[#E11D48]"
                      />
                    )}

                    {isMissingShutoko && (
                      <span
                        title={
                          isShutokoInstalling
                            ? 'A instalar Shutoko C1...'
                            : 'Shutoko C1 ainda não instalado'
                        }
                        className="absolute top-2 right-2 inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#F59E0B]/40 bg-[#090B0E]"
                      >
                        {isShutokoInstalling ? (
                          <Loader2 className="h-2.5 w-2.5 animate-spin text-[#F59E0B]" />
                        ) : (
                          <StatusDot status="warning" size="sm" />
                        )}
                      </span>
                    )}

                    <div className="absolute inset-x-0 bottom-0 px-2.5 pb-2">
                      <div className="truncate text-[11.5px] leading-tight font-bold text-[#FFFFFF] xl:text-[12px]">
                        {label}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Floating Launch Card */}
        <aside className="my-auto flex w-[360px] shrink-0 flex-col gap-4 rounded-[12px] border border-white/[0.12] bg-[#0D1016] p-5 lg:w-[388px]">
          <div className="flex items-center justify-between gap-2">
            <span className="nh-kicker">CENTRO DE LANÇAMENTO</span>
            {mode !== 'host' && isServerRunning ? (
              <button
                type="button"
                onClick={() => setActiveTab('console')}
                className="telemetry-num inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-0.5 text-[10.5px] font-semibold text-[#34D399] transition-colors hover:bg-[#10B981]/20"
              >
                <StatusDot status="online" size="sm" />
                <span>Sala Online · {serverState.players.length}</span>
              </button>
            ) : (
              <span className="telemetry-num text-[10.5px] font-semibold text-[#64748B]">
                :{activePort}
              </span>
            )}
          </div>

          <NoHesiSegmented<LaunchMode>
            options={modeOptions}
            value={mode}
            onChange={setMode}
            variant="white"
            size="md"
            ariaLabel="Modo de jogo"
          />

          {/* Mode: Criar Sala */}
          {mode === 'host' && (
            <div className="flex flex-col gap-3.5">
              <div className="rounded-[8px] border border-white/[0.08] bg-[#0B0E13] px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-bold text-[#FFFFFF]">
                    {config.serverConfig.name || 'Sala BeamMP NoHesi'}
                  </span>
                  <span className="telemetry-num shrink-0 text-[11px] font-semibold text-[#94A3B8]">
                    {config.serverConfig.maxPlayers} slots
                  </span>
                </div>
                <div className="telemetry-num mt-1 truncate text-[11px] text-[#94A3B8]">
                  {mapName} · {config.nohesiSettings.trafficCount} carros @{' '}
                  {config.nohesiSettings.trafficSpeedKmh} km/h
                </div>

                {isServerRunning && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5">
                    <span className="telemetry-num inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#34D399]">
                      <StatusDot
                        status={serverState.status === 'running' ? 'online' : 'warning'}
                        pulse={serverState.status === 'starting'}
                      />
                      <span>
                        {serverState.status === 'running'
                          ? `Online · ${serverState.players.length} jog.`
                          : 'A iniciar servidor...'}
                      </span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      <ActionButton
                        variant="ghost"
                        size="xs"
                        icon={<Terminal className="h-3 w-3" />}
                        onClick={() => setActiveTab('console')}
                      >
                        Abrir Sala
                      </ActionButton>
                      <ActionButton
                        variant="danger"
                        size="xs"
                        disabled={isBusy.serverAction}
                        icon={<Square className="h-2.5 w-2.5 fill-current" />}
                        onClick={() => void stopServer()}
                        title="Parar servidor"
                        aria-label="Parar servidor"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 1-Line Inline Readiness Notice (ONLY if AuthKey empty or Server exe missing) */}
              {!hasAuthKey ? (
                <div className="flex items-center justify-between gap-2 rounded-r-[6px] border border-white/[0.08] border-l-2 border-l-[#F59E0B] bg-[#F59E0B]/[0.08] px-3 py-2 text-[11.5px]">
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-[#FDE68A]">
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                    <span className="truncate">AuthKey em falta para criar sala</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => openSettingsTab('server')}
                    className="shrink-0 font-bold text-[#FBBF24] underline-offset-2 hover:text-[#FFFFFF] hover:underline"
                  >
                    Configurar →
                  </button>
                </div>
              ) : !hasServerExe ? (
                <div className="flex items-center justify-between gap-2 rounded-r-[6px] border border-white/[0.08] border-l-2 border-l-[#F59E0B] bg-[#F59E0B]/[0.08] px-3 py-2 text-[11.5px]">
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-[#FDE68A]">
                    <Wrench className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                    <span className="truncate">BeamMP-Server.exe em falta</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => openSettingsTab('setup')}
                    className="shrink-0 font-bold text-[#FBBF24] underline-offset-2 hover:text-[#FFFFFF] hover:underline"
                  >
                    Setup →
                  </button>
                </div>
              ) : serverState.status === 'error' ? (
                <div className="flex items-center justify-between gap-2 rounded-r-[6px] border border-white/[0.08] border-l-2 border-l-[#E11D48] bg-[#E11D48]/[0.09] px-3 py-2 text-[11.5px]">
                  <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-medium text-[#FECDD3]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
                    <span className="truncate">
                      {serverState.errorMessage || 'Erro ao arrancar o servidor'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('console')}
                    className="shrink-0 font-bold text-[#FDA4AF] hover:text-[#FFFFFF]"
                  >
                    Ver Sala →
                  </button>
                </div>
              ) : null}

              <ActionButton
                variant="primary"
                size="lg"
                fullWidth
                loading={isBusy.serverAction || isBusy.launchingGame}
                icon={
                  isServerRunning ? (
                    <Play className="h-4 w-4 fill-current" />
                  ) : (
                    <Radio className="h-4 w-4" />
                  )
                }
                rightMeta={isServerRunning ? 'Online' : `:${activePort}`}
                onClick={() => void handleHostPrimary()}
              >
                {isServerRunning ? 'ENTRAR NA MINHA SALA' : 'CRIAR SALA & JOGAR'}
              </ActionButton>

              {!isServerRunning && (
                <div className="flex items-center justify-center gap-3 text-[11px] text-[#94A3B8]">
                  <button
                    type="button"
                    disabled={isBusy.serverAction}
                    onClick={() => void startServer(false)}
                    className="font-medium transition-colors hover:text-[#FFFFFF] disabled:opacity-45"
                  >
                    Só iniciar servidor
                  </button>
                  <span aria-hidden="true" className="text-[#475569]">
                    ·
                  </span>
                  <button
                    type="button"
                    disabled={isBusy.launchingGame}
                    onClick={() => void launchBeamMP()}
                    className="font-medium transition-colors hover:text-[#FFFFFF] disabled:opacity-45"
                  >
                    Abrir BeamMP
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mode: Entrar */}
          {mode === 'join' && (
            <form onSubmit={(e) => void handleJoinSubmit(e)} className="flex flex-col gap-3">
              <div className="space-y-1.5">
                <label htmlFor="home-join-address" className="nh-label">
                  ENDEREÇO IP:PORTA OU CONVITE
                </label>
                <input
                  id="home-join-address"
                  type="text"
                  value={friendAddress}
                  onPaste={handleAddressPaste}
                  onChange={(e) => handleAddressChange(e.target.value)}
                  placeholder="26.114.82.19:30814"
                  autoComplete="off"
                  spellCheck={false}
                  className="telemetry-num h-10 w-full rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 text-[12.5px] font-medium text-[#FFFFFF] placeholder-[#64748B] outline-none transition-colors focus:border-white/[0.34]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ActionButton
                  variant="secondary"
                  size="sm"
                  fullWidth
                  icon={<ClipboardPaste className="h-3.5 w-3.5" />}
                  onClick={() => void handlePasteFromClipboard()}
                >
                  Colar Convite
                </ActionButton>

                <ActionButton
                  variant="ghost"
                  size="sm"
                  fullWidth
                  icon={<Star className="h-3.5 w-3.5" />}
                  rightMeta={sortedRecent.length > 0 ? sortedRecent.length : undefined}
                  onClick={() => setRecentModalOpen(true)}
                >
                  Recentes &amp; Fav.
                </ActionButton>
              </div>

              {extractedNotice && (
                <div className="flex items-center gap-1.5 rounded-[6px] border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#34D399]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="telemetry-num truncate">{extractedNotice}</span>
                </div>
              )}

              <ActionButton
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={isBusy.launchingGame}
                icon={<Globe className="h-4 w-4" />}
                rightMeta="BeamMP"
              >
                ENTRAR NO SERVIDOR
              </ActionButton>
            </form>
          )}

          {/* Mode: Solo */}
          {mode === 'solo' && (
            <div className="flex flex-col gap-3.5">
              <div className="rounded-[8px] border border-white/[0.08] bg-[#0B0E13] px-3.5 py-3">
                <p className="text-[12px] leading-relaxed text-[#CBD5E1]">
                  Lança o BeamNG.drive diretamente com o NoHesi OS sincronizado e a otimização de
                  tráfego local aplicada.
                </p>
                <div className="telemetry-num mt-2 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[11px] text-[#94A3B8]">
                  <span className="truncate">{mapName}</span>
                  <span className="shrink-0">{perfSummaryLabel}</span>
                </div>
              </div>

              <ActionButton
                variant="primary"
                size="lg"
                fullWidth
                loading={isBusy.launchingGame}
                icon={<Compass className="h-4 w-4" />}
                rightMeta="Offline"
                onClick={() => void launchSolo()}
              >
                {isBusy.launchingGame ? 'A PREPARAR BEAMNG...' : 'CONDUZIR A SOLO'}
              </ActionButton>
            </div>
          )}
        </aside>
      </div>

      {/* Recentes & Favoritos Modal */}
      <NoHesiModal
        open={recentModalOpen}
        onClose={() => setRecentModalOpen(false)}
        kicker="LIGAÇÃO DIRETA"
        title="Recentes & Favoritos"
        subtitle="Seleciona uma sala guardada para preencher o endereço ou entrar imediatamente."
        maxWidth="md"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <span className="telemetry-num text-[11px] text-[#64748B]">
              {sortedRecent.length}{' '}
              {sortedRecent.length === 1 ? 'servidor guardado' : 'servidores guardados'}
            </span>
            <ActionButton
              variant="secondary"
              size="sm"
              onClick={() => setRecentModalOpen(false)}
            >
              Fechar
            </ActionButton>
          </div>
        }
      >
        {sortedRecent.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Globe className="mb-2.5 h-6 w-6 text-[#64748B]" />
            <p className="text-[12.5px] font-semibold text-[#F4F6F8]">
              Sem servidores recentes ainda
            </p>
            <p className="mt-1 max-w-[300px] text-[11.5px] text-[#94A3B8]">
              Sempre que entrares num servidor por IP ou convite, ele fica guardado aqui para acesso
              em 1 clique.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {sortedRecent.map((srv) => (
              <div
                key={srv.id}
                className="flex items-center justify-between gap-3 rounded-[8px] border border-white/[0.08] bg-[#10141C] px-3 py-2.5 transition-colors hover:border-white/[0.18]"
              >
                <button
                  type="button"
                  onClick={() => void toggleFavoriteServer(srv.id)}
                  title={srv.favorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
                  aria-label={
                    srv.favorite
                      ? `Remover ${srv.name} dos favoritos`
                      : `Marcar ${srv.name} como favorito`
                  }
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border transition-colors ${
                    srv.favorite
                      ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]'
                      : 'border-white/[0.08] bg-[#0B0E13] text-[#64748B] hover:border-white/[0.20] hover:text-[#FBBF24]'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${srv.favorite ? 'fill-[#F59E0B]' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => handleFillRecent(srv.address)}
                  title="Preencher no campo IP:Porta"
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-[12.5px] font-bold text-[#F4F6F8]">{srv.name}</div>
                  <div className="telemetry-num truncate text-[11px] text-[#94A3B8]">
                    {srv.address}
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <ActionButton
                    variant="ghost"
                    size="xs"
                    onClick={() => handleFillRecent(srv.address)}
                  >
                    Preencher
                  </ActionButton>
                  <ActionButton
                    variant="primary"
                    size="xs"
                    disabled={isBusy.launchingGame}
                    onClick={() => void handleQuickJoinRecent(srv.address, srv.name)}
                  >
                    Entrar
                  </ActionButton>
                  <button
                    type="button"
                    onClick={() => void removeRecentServer(srv.id)}
                    title="Remover da lista"
                    aria-label={`Remover ${srv.name} da lista`}
                    className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-white/[0.08] bg-[#0B0E13] text-[#64748B] transition-colors hover:border-[#E11D48]/45 hover:bg-[#E11D48]/10 hover:text-[#FB7185]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </NoHesiModal>
    </div>
  );
};
