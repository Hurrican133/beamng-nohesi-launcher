import type {
  BonusEventKind,
  GameplayPresetId,
  LocalPerformanceSettings,
  NoHesiSettings,
} from '../types/ipc';
import { MAP_BANNERS } from '../assets/banners';

export const SHUTOKO_OFFICIAL_URL =
  'https://www.beamng.com/threads/tokyos-shuto-expressway-metropolitan-expressway.61259/';

export type PresetAccent = 'emerald' | 'cyan' | 'violet' | 'crimson';

export interface GameplayPresetValues {
  trafficCount: number;
  trafficSpeedKmh: number;
  trafficRisk: number;
  trafficAiMode: 'traffic' | 'random';
  minScoreSpeedKmh: number;
  nearMissDistanceM: number;
  closeCallDistanceM: number;
  multiplierDecaySec: number;
  crashResetsCombo: boolean;
  autoSpawnTraffic: boolean;
  smartTrafficVariance: boolean;
  smartTrafficRecycle: boolean;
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
      minScoreSpeedKmh: 60,
      nearMissDistanceM: 3.2,
      closeCallDistanceM: 2.0,
      multiplierDecaySec: 8.0,
      crashResetsCombo: false,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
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
      minScoreSpeedKmh: 80,
      nearMissDistanceM: 2.6,
      closeCallDistanceM: 1.6,
      multiplierDecaySec: 5.0,
      crashResetsCombo: true,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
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
      minScoreSpeedKmh: 110,
      nearMissDistanceM: 2.2,
      closeCallDistanceM: 1.3,
      multiplierDecaySec: 4.0,
      crashResetsCombo: true,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
    },
  },
  {
    id: 'wrong_way_chaos',
    label: 'Wrong-Way Chaos',
    shortLabel: 'Chaos',
    tag: 'Extremo',
    description: '20 carros a 150 km/h em modo aleatório — adrenalina máxima.',
    accent: 'crimson',
    values: {
      trafficCount: 20,
      trafficSpeedKmh: 150,
      trafficRisk: 0.95,
      trafficAiMode: 'random',
      minScoreSpeedKmh: 120,
      nearMissDistanceM: 2.0,
      closeCallDistanceM: 1.2,
      multiplierDecaySec: 3.5,
      crashResetsCombo: true,
      autoSpawnTraffic: true,
      smartTrafficVariance: true,
      smartTrafficRecycle: true,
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
      settings.minScoreSpeedKmh === v.minScoreSpeedKmh &&
      approxEq(settings.nearMissDistanceM ?? -1, v.nearMissDistanceM) &&
      approxEq(settings.closeCallDistanceM ?? -1, v.closeCallDistanceM) &&
      approxEq(settings.multiplierDecaySec ?? -1, v.multiplierDecaySec) &&
      Boolean(settings.crashResetsCombo) === v.crashResetsCombo &&
      (settings.autoSpawnTraffic ?? true) === v.autoSpawnTraffic &&
      (settings.smartTrafficVariance ?? true) === v.smartTrafficVariance &&
      (settings.smartTrafficRecycle ?? true) === v.smartTrafficRecycle;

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

export interface SpawnZonePreset {
  id: string;
  label: string;
  hint: string;
}

export interface BuiltinMapDef {
  id: 'west_coast_usa' | 'italy' | 'hirochi_raceway' | 'custom';
  label: string;
  subtitle: string;
  mapPath: string;
  badge: string;
  accent: 'cyan' | 'amber' | 'crimson' | 'violet';
  banner: string;
  spawnZones: SpawnZonePreset[];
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
    spawnZones: [
      { id: 'default', label: 'Autoestrada Belasco (Default)', hint: 'Spawn oficial na autoestrada' },
      { id: 'belasco_city', label: 'Belasco City', hint: 'Acesso ao centro de Belasco' },
      { id: 'belasco_industrial', label: 'Zona Industrial', hint: 'Docas e zona industrial' },
    ],
  },
  {
    id: 'italy',
    label: 'Italy',
    subtitle: 'Autoestrada Costeira & Túneis',
    mapPath: '/levels/italy/info.json',
    badge: 'Costeira',
    accent: 'amber',
    banner: MAP_BANNERS.italy,
    spawnZones: [
      { id: 'default', label: 'Autostrada / Aeroporto (Default)', hint: 'Spawn oficial na reta' },
      { id: 'italy_port', label: 'Porto Norte', hint: 'Autoestrada costeira junto ao porto' },
      { id: 'italy_town', label: 'Cidade Norte', hint: 'Saída da cidade para a autoestrada' },
    ],
  },
  {
    id: 'hirochi_raceway',
    label: 'Hirochi Raceway',
    subtitle: 'Circuito Rápido & Treino',
    mapPath: '/levels/hirochi_raceway/info.json',
    badge: 'Pista',
    accent: 'crimson',
    banner: MAP_BANNERS.hirochi_raceway,
    spawnZones: [
      { id: 'default', label: 'Reta Principal (Default)', hint: 'Spawn oficial na meta' },
      { id: 'hirochi_paddock', label: 'Paddock', hint: 'Zona de boxes e paddock' },
    ],
  },
  {
    id: 'custom',
    label: 'Shutoko / Mapa Custom',
    subtitle: 'Tóquio C1 · Wangan · .zip',
    mapPath: '/levels/shutoko_revival_project/info.json',
    badge: 'Shutoko / Mod',
    accent: 'violet',
    banner: MAP_BANNERS.custom,
    spawnZones: [
      { id: 'default', label: 'Padrão do Mapa', hint: 'Spawn definido no info.json' },
      { id: 'tatsumi_pa', label: 'Tatsumi PA', hint: 'Área de serviço clássica C1/Bayshore' },
      { id: 'shibaura_pa', label: 'Shibaura PA', hint: 'Entrada direta para o C1 Loop' },
      { id: 'daikoku_pa', label: 'Daikoku PA', hint: 'Encontro noturno Wangan' },
    ],
  },
];

export function getSpawnZonesForMap(mapId: string): SpawnZonePreset[] {
  const found = BUILTIN_MAPS.find((m) => m.id === mapId);
  return found ? found.spawnZones : BUILTIN_MAPS[3].spawnZones;
}

export const LOCAL_TRAFFIC_CAP_OPTIONS = [
  { value: 0, label: 'Usar da Sala' },
  { value: 6, label: '6 carros' },
  { value: 8, label: '8 carros' },
  { value: 10, label: '10 carros' },
  { value: 12, label: '12 carros' },
  { value: 16, label: '16 carros' },
] as const;

export const BONUS_EVENT_META: Record<
  BonusEventKind,
  {
    label: string;
    cardClass: string;
    badgeClass: string;
    pointsClass: string;
  }
> = {
  near_miss: {
    label: 'Near Miss',
    cardClass: 'border-[#00E5FF]/35 bg-[#00E5FF]/[0.07]',
    badgeClass: 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]',
    pointsClass: 'text-[#00E5FF]',
  },
  close_call: {
    label: 'Close Call!',
    cardClass: 'border-[#FF2E55]/45 bg-[#FF2E55]/[0.09]',
    badgeClass: 'border-[#FF2E55]/45 bg-[#FF2E55]/18 text-[#FF5C7A]',
    pointsClass: 'text-[#FF5C7A]',
  },
  wrong_way: {
    label: 'Wrong-Way',
    cardClass: 'border-amber-400/45 bg-amber-500/[0.09]',
    badgeClass: 'border-amber-400/45 bg-amber-500/18 text-amber-300',
    pointsClass: 'text-amber-300',
  },
  thread_needle: {
    label: 'Thread the Needle',
    cardClass: 'border-[#A855F7]/45 bg-[#A855F7]/[0.10]',
    badgeClass: 'border-[#A855F7]/45 bg-[#A855F7]/20 text-[#C084FC]',
    pointsClass: 'text-[#C084FC]',
  },
  speed_demon: {
    label: 'Speed Demon',
    cardClass:
      'border-[#00E5FF]/45 bg-gradient-to-r from-[#00E5FF]/[0.10] via-[#A855F7]/[0.11] to-[#FF2E55]/[0.08]',
    badgeClass:
      'border-[#A855F7]/50 bg-gradient-to-r from-[#00E5FF]/20 to-[#A855F7]/25 text-cyan-200',
    pointsClass: 'text-emerald-300',
  },
};

export const DEFAULT_NOHESI_SETTINGS: NoHesiSettings = {
  presetId: 'nohesi_classic',
  mapId: 'west_coast_usa',
  customMapPath: '',
  trafficCount: 12,
  trafficSpeedKmh: 110,
  trafficRisk: 0.6,
  trafficAiMode: 'traffic',
  minScoreSpeedKmh: 80,
  nearMissDistanceM: 2.6,
  closeCallDistanceM: 1.6,
  multiplierDecaySec: 5.0,
  crashResetsCombo: true,
  autoSpawnTraffic: true,
  smartTrafficVariance: true,
  smartTrafficRecycle: true,
  simpleTrafficVehicles: false,
  starterVehicleEnabled: true,
  starterVehicleModel: 'etkc',
  starterVehicleConfig: '',
  activeSpawnZoneId: 'default',
};

export const DEFAULT_LOCAL_PERFORMANCE: LocalPerformanceSettings = {
  useVulkan: false,
  adaptiveFpsEnabled: true,
  targetFps: 40,
  localMaxTraffic: 0,
  forceSimpleTraffic: false,
  lightHudMode: false,
};
