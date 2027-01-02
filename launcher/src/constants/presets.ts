import type {
  FeaturedCarPackId,
  GameplayPresetId,
  GfxBackend,
  LocalPerformanceSettings,
  NoHesiSettings,
  PerfProfileId,
  TrafficAiStyle,
} from '../types/ipc';
import { MAP_BANNERS } from '../assets/banners';

export type PresetAccent = 'emerald' | 'cyan' | 'violet' | 'crimson';

export interface GameplayPresetValues {
  trafficCount: number;
  trafficSpeedKmh: number;
  trafficRisk: number;
  trafficAiMode: 'traffic' | 'random';
  trafficAiStyle: TrafficAiStyle;
  minScoreSpeedKmh: number;
  nearMissDistanceM: number;
  closeCallDistanceM: number;
  multiplierDecaySec: number;
  crashResetsCombo: boolean;
  autoSpawnTraffic: boolean;
  smartTrafficVariance: boolean;
  smartTrafficRecycle: boolean;
  simpleTrafficVehicles: boolean;
}

export interface GameplayPresetDef {
  id: GameplayPresetId;
  label: string;
  shortLabel: string;
  tag: string;
  description: string;
  accent: PresetAccent;
  values: GameplayPresetValues;
}

export const GAMEPLAY_PRESETS: GameplayPresetDef[] = [
  {
    id: 'chill_cruise',
    label: 'Chill Cruise',
    shortLabel: 'Chill',
    tag: 'Relaxado',
    description: 'Fluxo fluido, menos densidade e colisão não perde combo.',
    accent: 'emerald',
    values: {
      trafficCount: 8,
      trafficSpeedKmh: 90,
      trafficRisk: 0.35,
      trafficAiMode: 'traffic',
      trafficAiStyle: 'realistic',
      minScoreSpeedKmh: 60,
      nearMissDistanceM: 3.2,
      closeCallDistanceM: 2.0,
      multiplierDecaySec: 8.0,
      crashResetsCombo: false,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
      simpleTrafficVehicles: true,
    },
  },
  {
    id: 'nohesi_classic',
    label: 'NoHesi Classic',
    shortLabel: 'Classic',
    tag: 'Recomendado',
    description: 'Equilíbrio oficial Assetto Corsa NoHesi para autoestrada.',
    accent: 'cyan',
    values: {
      trafficCount: 12,
      trafficSpeedKmh: 110,
      trafficRisk: 0.6,
      trafficAiMode: 'traffic',
      trafficAiStyle: 'highway_flow',
      minScoreSpeedKmh: 80,
      nearMissDistanceM: 2.6,
      closeCallDistanceM: 1.6,
      multiplierDecaySec: 5.0,
      crashResetsCombo: true,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
      simpleTrafficVehicles: true,
    },
  },
  {
    id: 'insane_traffic',
    label: 'Tráfego Insano',
    shortLabel: 'Insano',
    tag: 'Denso',
    description: 'Autoestrada lotada a 135 km/h — cortes cirúrgicos sem margem.',
    accent: 'violet',
    values: {
      trafficCount: 18,
      trafficSpeedKmh: 135,
      trafficRisk: 0.8,
      trafficAiMode: 'traffic',
      trafficAiStyle: 'highway_flow',
      minScoreSpeedKmh: 110,
      nearMissDistanceM: 2.2,
      closeCallDistanceM: 1.3,
      multiplierDecaySec: 4.0,
      crashResetsCombo: true,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
      simpleTrafficVehicles: true,
    },
  },
  {
    id: 'wrong_way_chaos',
    label: 'Wrong-Way Chaos',
    shortLabel: 'Chaos',
    tag: 'Extremo',
    description: '20 carros a 150 km/h em modo agressivo — adrenalina máxima.',
    accent: 'crimson',
    values: {
      trafficCount: 20,
      trafficSpeedKmh: 150,
      trafficRisk: 0.95,
      trafficAiMode: 'traffic',
      trafficAiStyle: 'aggressive',
      minScoreSpeedKmh: 120,
      nearMissDistanceM: 2.0,
      closeCallDistanceM: 1.2,
      multiplierDecaySec: 3.5,
      crashResetsCombo: true,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
      simpleTrafficVehicles: true,
    },
  },
];

const FLOAT_EPSILON = 0.02;

function approxEq(a: number, b: number): boolean {
  return Math.abs(a - b) <= FLOAT_EPSILON;
}

export function detectActivePreset(
  settings: Partial<NoHesiSettings>
): GameplayPresetId | 'custom' {
  for (const preset of GAMEPLAY_PRESETS) {
    const v = preset.values;
    const match =
      settings.trafficCount === v.trafficCount &&
      settings.trafficSpeedKmh === v.trafficSpeedKmh &&
      approxEq(settings.trafficRisk ?? -1, v.trafficRisk) &&
      settings.trafficAiMode === v.trafficAiMode &&
      (settings.trafficAiStyle ?? DEFAULT_NOHESI_SETTINGS.trafficAiStyle) === v.trafficAiStyle &&
      settings.minScoreSpeedKmh === v.minScoreSpeedKmh &&
      approxEq(settings.nearMissDistanceM ?? -1, v.nearMissDistanceM) &&
      approxEq(settings.closeCallDistanceM ?? -1, v.closeCallDistanceM) &&
      approxEq(settings.multiplierDecaySec ?? -1, v.multiplierDecaySec) &&
      Boolean(settings.crashResetsCombo) === v.crashResetsCombo &&
      (settings.autoSpawnTraffic ?? true) === v.autoSpawnTraffic &&
      (settings.smartTrafficVariance ?? true) === v.smartTrafficVariance &&
      (settings.smartTrafficRecycle ?? true) === v.smartTrafficRecycle &&
      (settings.simpleTrafficVehicles ?? true) === v.simpleTrafficVehicles;

    if (match) return preset.id;
  }
  return 'custom';
}

export function getGameplayPreset(
  id?: GameplayPresetId | 'custom'
): GameplayPresetDef | undefined {
  if (!id || id === 'custom') return undefined;
  return GAMEPLAY_PRESETS.find((p) => p.id === id);
}

export interface StarterVehicleDef {
  model: string;
  label: string;
  subtitle: string;
  tag: string;
  accent: 'cyan' | 'crimson' | 'violet' | 'amber' | 'emerald';
  defaultConfig: string;
}

export const STARTER_VEHICLES: StarterVehicleDef[] = [
  {
    model: 'etkc',
    label: 'ETK K-Series',
    subtitle: 'Coupe GT Alemão · Recomendado',
    tag: 'GT',
    accent: 'cyan',
    defaultConfig: '',
  },
  {
    model: 'scintilla',
    label: 'Civetta Scintilla',
    subtitle: 'Supercarro V10',
    tag: 'V10',
    accent: 'crimson',
    defaultConfig: '',
  },
  {
    model: 'bx',
    label: 'Ibishu BX-Series',
    subtitle: 'JDM Clássico Shutoko',
    tag: 'JDM',
    accent: 'violet',
    defaultConfig: '',
  },
  {
    model: 'sunburst2',
    label: 'Hirochi Sunburst',
    subtitle: 'Desportivo AWD',
    tag: 'AWD',
    accent: 'amber',
    defaultConfig: '',
  },
  {
    model: 'bastion',
    label: 'Bruckell Bastion',
    subtitle: 'Muscle Sedan V8',
    tag: 'V8',
    accent: 'crimson',
    defaultConfig: '',
  },
  {
    model: 'etk800',
    label: 'ETK 800-Series',
    subtitle: 'Touring / Autobahn',
    tag: 'Autobahn',
    accent: 'emerald',
    defaultConfig: '',
  },
];

export function getStarterVehicleLabel(model: string): string {
  const clean = model.trim().toLowerCase();
  const found = STARTER_VEHICLES.find((v) => v.model === clean);
  if (found) return found.label;
  return model.trim() ? `Mod (${model.trim()})` : 'ETK K-Series';
}

export interface BuiltinMapDef {
  id: 'west_coast_usa' | 'italy' | 'hirochi_raceway' | 'custom';
  label: string;
  subtitle: string;
  mapPath: string;
  badge: string;
  accent: 'cyan' | 'amber' | 'crimson' | 'violet';
  banner: string;
}

export const BUILTIN_MAPS: BuiltinMapDef[] = [
  {
    id: 'west_coast_usa',
    label: 'West Coast USA',
    subtitle: 'Autoestrada Belasco + Cidade',
    mapPath: '/levels/west_coast_usa/info.json',
    badge: 'Recomendado',
    accent: 'cyan',
    banner: MAP_BANNERS.west_coast_usa,
  },
  {
    id: 'italy',
    label: 'Italy',
    subtitle: 'Autoestrada Costeira & Túneis',
    mapPath: '/levels/italy/info.json',
    badge: 'Costeira',
    accent: 'amber',
    banner: MAP_BANNERS.italy,
  },
  {
    id: 'hirochi_raceway',
    label: 'Hirochi Raceway',
    subtitle: 'Circuito Rápido & Treino',
    mapPath: '/levels/hirochi_raceway/info.json',
    badge: 'Pista',
    accent: 'crimson',
    banner: MAP_BANNERS.hirochi_raceway,
  },
  {
    id: 'custom',
    label: 'Shutoko / Mapa Custom',
    subtitle: 'Tóquio C1 · Wangan · .zip',
    mapPath: '/levels/shutoko_revival_project/info.json',
    badge: 'Shutoko / Mod',
    accent: 'violet',
    banner: MAP_BANNERS.custom,
  },
];

export interface FeaturedCarPackDef {
  id: FeaturedCarPackId;
  title: string;
  badge: string;
  models: string;
  url: string;
}

export const FEATURED_CAR_PACKS: FeaturedCarPackDef[] = [
  {
    id: 'japan_jdm',
    title: 'Japan Car Pack',
    badge: 'JDM',
    models: 'Skyline · Supra · RX-7 · Silvia · 300ZX · Miata',
    url: 'https://www.modland.net/beamng.drive-mods/cars/japan-car-pack-3.html',
  },
  {
    id: 'audi_pack',
    title: 'Audi Car Pack',
    badge: 'EURO · 10 CARROS',
    models: 'RS6 · RS7 · R8 · RS3 · A4/A6/A8 · TT',
    url: 'https://www.modland.net/beamng.drive-mods/cars/audi-car-pack-10-cars-2.html',
  },
  {
    id: 'bmw_pack',
    title: 'BMW Car Pack',
    badge: 'EURO',
    models: 'M3 E30/E46/G80 · M4 G82 · M5 E60/F10/G90 · M2',
    url: 'https://www.modland.net/beamng.drive-mods/cars/bmw-car-pack-11.html',
  },
];

export const LOCAL_TRAFFIC_CAP_OPTIONS = [
  { value: 0, label: 'Auto' },
  { value: 6, label: '6 carros' },
  { value: 8, label: '8 carros' },
  { value: 12, label: '12 carros' },
] as const;

export const TARGET_FPS_OPTIONS = [60, 70, 90, 120] as const;

export interface PerfProfileDef {
  id: PerfProfileId;
  title: string;
  shortLabel: string;
  badge: string;
  description: string;
  accent: 'cyan' | 'emerald' | 'violet' | 'amber';
}

export const PERF_PROFILES: PerfProfileDef[] = [
  {
    id: 'auto',
    title: 'Auto (Recomendado)',
    shortLabel: 'Auto',
    badge: 'Inteligente',
    description:
      'Deteta automaticamente o PC (ex: ativa 70+ FPS na GTX 1650 e mantém Qualidade num PC forte).',
    accent: 'cyan',
  },
  {
    id: 'quality',
    title: 'Qualidade',
    shortLabel: 'Qualidade',
    badge: 'Original',
    description: 'Gráficos originais do BeamNG sem cortes (PCs fortes).',
    accent: 'emerald',
  },
  {
    id: 'balanced_70',
    title: '70+ FPS Equilibrado',
    shortLabel: '70+ FPS',
    badge: '6 GB VRAM / 12 GB RAM',
    description:
      'Equilíbrio para GPUs médias: iluminação dinâmica, malhas íntegras, DLSS/FSR 3 em 6 GB+ e tráfego leve.',
    accent: 'violet',
  },
  {
    id: 'ultra_fps',
    title: 'Ultra FPS',
    shortLabel: 'Ultra FPS',
    badge: 'GTX 1650 · 75–100+ FPS',
    description:
      'Otimizado para 4 GB VRAM (GTX 1650): DirectX 11, Basic Lighting + escala 72%, sem bugs de carros/ruas.',
    accent: 'amber',
  },
];

export interface GfxBackendDef {
  id: GfxBackend;
  label: string;
  shortLabel: string;
  flagHint: string;
}

export const GFX_BACKENDS: GfxBackendDef[] = [
  { id: 'auto', label: 'Auto', shortLabel: 'Auto', flagHint: 'Auto (DX11 ≤4GB / DX12 6GB+)' },
  {
    id: 'd3d12',
    label: 'DirectX 12 (6 GB+ VRAM)',
    shortLabel: 'DirectX 12',
    flagHint: '-gfx d3d12',
  },
  { id: 'vulkan', label: 'Vulkan (6 GB+ VRAM)', shortLabel: 'Vulkan', flagHint: '-gfx vk' },
  {
    id: 'dx11',
    label: 'DirectX 11 (Estável 4 GB)',
    shortLabel: 'DirectX 11',
    flagHint: '-gfx dx11',
  },
];

export function getPerfProfileLabel(id?: PerfProfileId | string | null): string {
  const found = PERF_PROFILES.find((p) => p.id === id);
  return found ? found.title : 'Auto (Recomendado)';
}

export function getPerfProfileShortLabel(id?: PerfProfileId | string | null): string {
  const found = PERF_PROFILES.find((p) => p.id === id);
  return found ? found.shortLabel : 'Auto';
}

export function getGfxBackendLabel(backend?: GfxBackend | string | null, useVulkan?: boolean): string {
  const resolved: GfxBackend =
    backend === 'd3d12' || backend === 'vulkan' || backend === 'dx11' || backend === 'auto'
      ? backend
      : useVulkan
        ? 'vulkan'
        : 'auto';
  const found = GFX_BACKENDS.find((b) => b.id === resolved);
  return found ? found.label : 'Auto';
}

export function getGfxBackendShortLabel(
  backend?: GfxBackend | string | null,
  useVulkan?: boolean
): string {
  const resolved: GfxBackend =
    backend === 'd3d12' || backend === 'vulkan' || backend === 'dx11' || backend === 'auto'
      ? backend
      : useVulkan
        ? 'vulkan'
        : 'auto';
  const found = GFX_BACKENDS.find((b) => b.id === resolved);
  return found ? found.shortLabel : 'Auto';
}

export const DEFAULT_NOHESI_SETTINGS: NoHesiSettings = {
  presetId: 'nohesi_classic',
  mapId: 'west_coast_usa',
  customMapPath: '',
  trafficCount: 12,
  trafficSpeedKmh: 110,
  trafficRisk: 0.6,
  trafficAiMode: 'traffic',
  trafficAiStyle: 'highway_flow',
  modernTrafficFleet: true,
  trafficSignalsAndLights: true,
  trafficPoliceEnabled: false,
  minScoreSpeedKmh: 80,
  nearMissDistanceM: 2.6,
  closeCallDistanceM: 1.6,
  multiplierDecaySec: 5.0,
  crashResetsCombo: true,
  autoSpawnTraffic: true,
  smartTrafficVariance: true,
  smartTrafficRecycle: true,
  simpleTrafficVehicles: true,
  starterVehicleEnabled: true,
  starterVehicleModel: 'etkc',
  starterVehicleConfig: '',
  activeSpawnZoneId: 'default',
  adminPlayers: [],
};

export const DEFAULT_LOCAL_PERFORMANCE: LocalPerformanceSettings = {
  useVulkan: false,
  adaptiveFpsEnabled: true,
  targetFps: 70,
  localMaxTraffic: 0,
  forceSimpleTraffic: false,
  lightHudMode: false,
  perfProfile: 'auto',
  gfxBackend: 'auto',
  preOptimizeBeforeLaunch: true,
  displayMonitor: '',
};
