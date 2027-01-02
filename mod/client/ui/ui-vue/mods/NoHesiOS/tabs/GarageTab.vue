<template>
  <section class="nh-panel nh-garage-panel">
    <Transition name="nh-showroom-tr" mode="out-in">
      <!-- VIEW A: CAR MODELS CATALOG -->
      <div v-if="!selectedCar" key="catalog" class="nh-garage-view">
        <div class="nh-garage-toolbar">
          <div class="nh-search-wrap">
            <svg
              class="nh-search-icon"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
            </svg>
            <input
              v-model="garageSearch"
              type="text"
              placeholder="Pesquisar modelo ou marca..."
              autocomplete="off"
              spellcheck="false"
              @focus="setCEFTyping(true)"
              @blur="setCEFTyping(false)"
            />
            <button
              v-if="garageSearch"
              type="button"
              class="nh-search-clear"
              aria-label="Limpar pesquisa"
              @click="garageSearch = ''"
            >
              ×
            </button>
          </div>

          <div class="nh-filter-group nh-gp-clipped" role="tablist" aria-label="Filtros da garagem">
            <button
              v-for="cat in GARAGE_CATEGORIES"
              :key="cat.id"
              type="button"
              role="tab"
              :aria-selected="garageCategory === cat.id"
              class="nh-filter-pill"
              :class="{ 'is-active': garageCategory === cat.id }"
              @click="setGarageCategory(cat.id)"
            >
              {{ cat.label }}
            </button>
          </div>

          <span v-if="vehiclesLoaded" class="nh-catalog-count nh-num" title="Modelos visíveis neste filtro">
            {{ filteredVehicles.length }} modelos
          </span>

          <button
            type="button"
            class="nh-refresh-btn"
            :disabled="loadingVehicles"
            title="Atualizar lista de veículos"
            @click="loadVehicles(true)"
          >
            {{ loadingVehicles ? "A atualizar..." : "Atualizar" }}
          </button>
        </div>

        <div class="nh-garage-scroll nh-gp-clipped">
          <div v-if="loadingVehicles && vehicles.length === 0" class="nh-empty-box">
            A carregar catálogo de veículos...
          </div>

          <div v-else-if="filteredVehicles.length === 0" class="nh-empty-box">
            <template v-if="garageCategory === 'mods' && !garageSearch.trim()">
              Nenhum mod de carro instalado ainda. Para adicionar veículos, instala Car Packs (JDM, Audi, BMW) no separador Conteúdo do Launcher e reinicia o jogo/sala.
            </template>
            <template v-else>
              Nenhum veículo encontrado para este filtro.
            </template>
          </div>

          <template v-else>
            <div class="nh-car-grid">
              <button
                v-for="car in displayedVehicles"
                :key="car.key"
                type="button"
                class="nh-car-card"
                data-gp-inset
                @click="openCarConfigs(car)"
              >
                <div class="nh-car-thumb">
                  <img
                    :src="car.preview || FALLBACK_IMG"
                    :alt="car.name"
                    loading="lazy"
                    decoding="async"
                    @error="onImgError"
                  />
                  <span v-if="car.isMod" class="nh-car-mod-badge" aria-hidden="true">MOD</span>
                </div>
                <div class="nh-car-meta">
                  <span class="nh-car-brand">
                    {{ car.brand || "BeamNG" }}{{ car.isMod ? " · Mod" : "" }}
                  </span>
                  <strong class="nh-car-name">{{ car.name }}</strong>
                </div>
              </button>
            </div>

            <div v-if="remainingVehiclesCount > 0" class="nh-load-more-wrap">
              <button type="button" class="nh-load-more-btn" @click="showMoreVehicles">
                Mostrar mais veículos (+{{ remainingVehiclesCount }})
              </button>
            </div>
          </template>
        </div>
      </div>

      <!-- VIEW B: DEDICATED MODEL VARIANTS SHOWROOM (FULL-WIDTH) -->
      <div v-else key="showroom" class="nh-garage-view">
        <div class="nh-showroom-bar">
          <div class="nh-showroom-left">
            <button
              type="button"
              class="nh-back-btn"
              title="Voltar ao catálogo de modelos (Backspace)"
              @click="closeCarDrawer"
            >
              <span class="nh-back-arrow" aria-hidden="true">←</span>
              <span>Voltar</span>
            </button>

            <span class="nh-showroom-sep" aria-hidden="true" />

            <div class="nh-showroom-identity">
              <span class="nh-showroom-brand">
                {{ selectedCar.brand || "Veículo" }}{{ selectedCar.isMod ? " · Mod" : "" }}
              </span>
              <h2 class="nh-showroom-name" :title="selectedCar.name">
                {{ selectedCar.name }}
              </h2>
            </div>

            <span class="nh-variant-count nh-num" title="Variantes visíveis / total">
              {{ loadingConfigs ? "..." : `${filteredConfigs.length} / ${carConfigs.length}` }}
            </span>

            <div
              v-if="showroomPowerSummary"
              :key="`${selectedCar.key}-${showroomPowerSummary.max}`"
              class="nh-showroom-power"
              :title="`Potência das variantes: ${showroomPowerSummary.label}`"
            >
              <span class="nh-showroom-power-label nh-num">{{ showroomPowerSummary.label }}</span>
              <span class="nh-power-track nh-power-track-head" aria-hidden="true">
                <span
                  class="nh-power-fill"
                  :style="{ '--nh-pwr': showroomPowerSummary.ratio }"
                />
              </span>
            </div>
          </div>

          <div class="nh-search-wrap nh-variant-search">
            <svg
              class="nh-search-icon"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
            </svg>
            <input
              v-model="variantSearch"
              type="text"
              placeholder="Pesquisar variante (ex: Drift, Race, GT, Manual)..."
              autocomplete="off"
              spellcheck="false"
              @focus="setCEFTyping(true)"
              @blur="setCEFTyping(false)"
            />
            <button
              v-if="variantSearch"
              type="button"
              class="nh-search-clear"
              aria-label="Limpar pesquisa de variantes"
              @click="variantSearch = ''"
            >
              ×
            </button>
          </div>

          <button
            type="button"
            class="nh-primary-btn nh-showroom-cta"
            :disabled="spawningVehicle"
            @click="spawnVehicle(selectedCar.key, selectedCar.defaultPc || '')"
          >
            {{ spawningVehicle ? "A carregar..." : "Conduzir Padrão" }}
          </button>
        </div>

        <div class="nh-variant-scroll nh-gp-clipped">
          <div v-if="loadingConfigs" class="nh-empty-box">
            A carregar variantes de {{ selectedCar.name }}...
          </div>

          <div v-else-if="carConfigs.length === 0" class="nh-empty-box">
            Sem variantes adicionais. Usa "Conduzir Padrão" acima para entrar na estrada.
          </div>

          <div v-else-if="filteredConfigs.length === 0" class="nh-empty-box">
            Nenhuma variante encontrada para "{{ variantSearch.trim() }}".
          </div>

          <template v-else>
            <div class="nh-variant-grid">
              <button
                v-for="item in displayedConfigItems"
                :key="item.cfg.key"
                type="button"
                class="nh-variant-card"
                data-gp-inset
                :disabled="spawningVehicle"
                @click="spawnVehicle(selectedCar.key, item.cfg.key)"
              >
                <div class="nh-variant-thumb">
                  <img
                    :src="item.cfg.preview || selectedCar.preview || FALLBACK_IMG"
                    :alt="item.cfg.name"
                    loading="lazy"
                    decoding="async"
                    @error="onImgError"
                  />

                  <div
                    v-if="item.cfg.isDefault || item.isCustom || item.isPolice"
                    class="nh-variant-badges"
                    aria-hidden="true"
                  >
                    <span v-if="item.cfg.isDefault" class="nh-vbadge is-default">PADRÃO</span>
                    <span v-if="item.isCustom" class="nh-vbadge is-custom">CUSTOM</span>
                    <span v-if="item.isPolice" class="nh-vbadge is-police">POLÍCIA</span>
                  </div>

                  <span class="nh-variant-hover-pill" aria-hidden="true">Conduzir</span>
                </div>

                <div class="nh-variant-meta">
                  <strong class="nh-variant-name" :title="item.cfg.name">
                    {{ item.cfg.name }}
                  </strong>
                  <span v-if="item.specs" class="nh-variant-specs nh-num" :title="item.specs">
                    {{ item.specs }}
                  </span>
                  <span v-if="item.power > 0" class="nh-power-track" aria-hidden="true">
                    <span
                      class="nh-power-fill"
                      :style="{ '--nh-pwr': item.powerRatio }"
                    />
                  </span>
                </div>
              </button>
            </div>

            <div v-if="remainingConfigsCount > 0" class="nh-load-more-wrap">
              <button type="button" class="nh-load-more-btn" @click="showMoreConfigs">
                Mostrar mais variantes (+{{ remainingConfigsCount }})
              </button>
            </div>
          </template>
        </div>
      </div>
    </Transition>

    <!-- Bottom Quick-Service & Tuning Dock -->
    <div class="nh-garage-dock">
      <div class="nh-dock-group">
        <button
          type="button"
          class="nh-dock-btn nh-dock-btn-tuning"
          :disabled="openingParts"
          title="Abrir configurador nativo de motor, turbo, suspensão, jantes e pintura (Ctrl+W)"
          @click="openPartsTuning"
        >
          <svg
            class="nh-dock-icon"
            viewBox="0 0 24 24"
            width="13"
            height="13"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
          <span>{{ openingParts ? "A abrir..." : "Tuning & Peças" }}</span>
        </button>

        <span class="nh-dock-divider" aria-hidden="true" />

        <button type="button" class="nh-dock-btn" @click="repairInPlace">Reparar</button>
        <button type="button" class="nh-dock-btn" @click="recoverToRoad">Voltar à Estrada</button>
        <button type="button" class="nh-dock-btn" @click="respawnStarterCar">Carro da Sala</button>
      </div>

      <span class="nh-dock-divider" aria-hidden="true" />

      <div class="nh-dock-group nh-dock-right">
        <div class="nh-lights-control">
          <span class="nh-dock-label">Faróis</span>
          <div class="nh-seg-group nh-gp-clipped">
            <button
              type="button"
              class="nh-seg-btn"
              :class="{ 'is-active': lightMode === 0 }"
              @click="setLights(0)"
            >
              Off
            </button>
            <button
              type="button"
              class="nh-seg-btn"
              :class="{ 'is-active': lightMode === 1 }"
              @click="setLights(1)"
            >
              Médios
            </button>
            <button
              type="button"
              class="nh-seg-btn"
              :class="{ 'is-active': lightMode === 2 }"
              @click="setLights(2)"
            >
              Máximos
            </button>
          </div>
        </div>

        <button
          type="button"
          class="nh-dock-btn"
          title="Alternar 4 piscas de emergência"
          @click="toggleHazards"
        >
          4 Piscas
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { nohesiMain, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

defineOptions({ name: "GarageTab" })

const emit = defineEmits(["toast", "close"])

const bridge = useBridge()
const events = bridge?.events

const FALLBACK_IMG = "/ui/images/appDefault.png"
const PAGE_SIZE = 30
const INITIAL_VISIBLE_CARS = PAGE_SIZE
const VEHICLES_PAGE_STEP = PAGE_SIZE
const INITIAL_VISIBLE_CONFIGS = 36
const CONFIGS_PAGE_STEP = 36
const VEHICLE_CACHE_VERSION = 3

const HIGHWAY_FALLBACK_KEYS = new Set([
  "etkc",
  "scintilla",
  "bx",
  "sunburst2",
  "sunburst",
  "bastion",
  "etk800",
  "sbr",
  "bolide",
  "vivace",
  "etki",
  "pessima",
  "midsize",
  "covet",
])

const GARAGE_CATEGORIES = [
  { id: "highway", label: "Autoestrada" },
  { id: "sport", label: "Desportivos" },
  { id: "jdm", label: "JDM" },
  { id: "euro", label: "Euro" },
  { id: "mods", label: "Mods" },
  { id: "all", label: "Todos" },
]

const fallbackVehicleCache = {
  version: VEHICLE_CACHE_VERSION,
  loaded: false,
  vehicles: [],
  configs: Object.create(null),
}

function getVehicleCache() {
  if (typeof window !== "undefined") {
    const existing = window.__nohesiVehicleCacheV3
    if (!existing || typeof existing !== "object" || existing.version !== VEHICLE_CACHE_VERSION) {
      window.__nohesiVehicleCacheV3 = {
        version: VEHICLE_CACHE_VERSION,
        loaded: false,
        vehicles: [],
        configs: Object.create(null),
      }
    }
    if (!window.__nohesiVehicleCacheV3.configs || typeof window.__nohesiVehicleCacheV3.configs !== "object") {
      window.__nohesiVehicleCacheV3.configs = Object.create(null)
    }
    return window.__nohesiVehicleCacheV3
  }
  return fallbackVehicleCache
}

const initialCache = getVehicleCache()

const vehicles = ref(initialCache.loaded ? initialCache.vehicles : [])
const vehiclesLoaded = ref(initialCache.loaded && initialCache.vehicles.length > 0)
const loadingVehicles = ref(false)
const garageSearch = ref("")
const garageCategory = ref("highway")
const visibleCarLimit = ref(INITIAL_VISIBLE_CARS)

const selectedCar = ref(null)
const carConfigs = ref([])
const variantSearch = ref("")
const visibleConfigLimit = ref(INITIAL_VISIBLE_CONFIGS)
const loadingConfigs = ref(false)
const spawningVehicle = ref(false)
const openingParts = ref(false)
const lightMode = ref(1)
let isMounted = false
let isActiveTab = false
let pendingInvalidatedReload = false

function clearVehicleCache() {
  if (typeof window !== "undefined") {
    window.__nohesiVehicleCacheV3 = null
  }
  fallbackVehicleCache.loaded = false
  fallbackVehicleCache.vehicles = []
  fallbackVehicleCache.configs = Object.create(null)
}

function onVehicleCatalogInvalidated() {
  clearVehicleCache()
  vehiclesLoaded.value = false
  closeCarDrawer()
  if (!isMounted) return
  if (!isActiveTab || loadingVehicles.value) {
    pendingInvalidatedReload = true
    return
  }
  loadVehicles(true, true)
}

function isHighwayCar(car) {
  if (!car) return false
  if (car.isHighwayPick === true || car.isMod === true) return true
  if (car.isHighwayPick === false) return false
  return HIGHWAY_FALLBACK_KEYS.has(String(car.key || "").toLowerCase())
}

const filteredVehicles = computed(() => {
  const q = garageSearch.value.trim().toLowerCase()
  const cat = garageCategory.value
  return vehicles.value.filter(car => {
    if (cat === "highway" && !isHighwayCar(car)) return false
    if (cat === "sport" && String(car.category || "").toLowerCase() !== "sport") return false
    if (cat === "jdm" && !(car.isJdm === true || String(car.category || "").toLowerCase() === "jdm")) return false
    if (cat === "euro" && !(car.isEuro === true || String(car.category || "").toLowerCase() === "euro")) return false
    if (cat === "mods" && !car.isMod) return false
    if (q) {
      const hay = `${car.name || ""} ${car.brand || ""} ${car.key || ""}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

const displayedVehicles = computed(() => filteredVehicles.value.slice(0, visibleCarLimit.value))

const remainingVehiclesCount = computed(() =>
  Math.max(0, filteredVehicles.value.length - displayedVehicles.value.length),
)

function isCustomConfig(cfg) {
  return String(cfg?.configType || "").trim().toLowerCase() === "custom"
}

function isPoliceConfig(cfg) {
  return String(cfg?.configType || "").trim().toLowerCase() === "police"
}

function formatVariantSpecs(cfg) {
  if (!cfg || typeof cfg !== "object") return ""
  const parts = []
  const power = Number(cfg.power)
  if (Number.isFinite(power) && power > 0) parts.push(`${Math.round(power)} cv`)
  const drivetrain = String(cfg.drivetrain || "").trim()
  if (drivetrain) parts.push(drivetrain)
  const transmission = String(cfg.transmission || "").trim()
  if (transmission) parts.push(transmission)
  return parts.join(" · ")
}

const filteredConfigs = computed(() => {
  const q = variantSearch.value.trim().toLowerCase()
  if (!q) return carConfigs.value
  return carConfigs.value.filter(cfg => {
    const powerLabel = Number(cfg?.power) > 0 ? `${Math.round(Number(cfg.power))} cv` : ""
    const hay = `${cfg.name || ""} ${cfg.key || ""} ${cfg.drivetrain || ""} ${cfg.transmission || ""} ${cfg.configType || ""} ${powerLabel}`.toLowerCase()
    return hay.includes(q)
  })
})

const showroomPowerBounds = computed(() => {
  let min = Infinity
  let max = 0
  for (let i = 0; i < carConfigs.value.length; i++) {
    const p = Number(carConfigs.value[i]?.power)
    if (Number.isFinite(p) && p > 0) {
      if (p < min) min = p
      if (p > max) max = p
    }
  }
  return {
    min: Number.isFinite(min) ? Math.round(min) : 0,
    max: Math.round(max),
  }
})

const showroomPowerScale = computed(() => Math.max(550, showroomPowerBounds.value.max || 0))

const showroomPowerSummary = computed(() => {
  const { min, max } = showroomPowerBounds.value
  if (max <= 0) return null
  const label = min > 0 && min !== max ? `${min}–${max} cv` : `${max} cv`
  const ratio = Math.min(1, Math.max(0.14, max / Math.max(1000, max)))
  return { min, max, label, ratio: Number(ratio.toFixed(3)) }
})

const displayedConfigItems = computed(() => {
  const scale = showroomPowerScale.value
  return filteredConfigs.value.slice(0, visibleConfigLimit.value).map(cfg => {
    const rawPower = Number(cfg?.power)
    const power = Number.isFinite(rawPower) && rawPower > 0 ? Math.round(rawPower) : 0
    const powerRatio = power > 0 ? Number(Math.min(1, Math.max(0.1, power / scale)).toFixed(3)) : 0
    return {
      cfg,
      specs: formatVariantSpecs(cfg),
      power,
      powerRatio,
      isCustom: isCustomConfig(cfg),
      isPolice: isPoliceConfig(cfg),
    }
  })
})

const remainingConfigsCount = computed(() =>
  Math.max(0, filteredConfigs.value.length - displayedConfigItems.value.length),
)

watch(garageSearch, () => {
  visibleCarLimit.value = INITIAL_VISIBLE_CARS
})

watch(variantSearch, () => {
  visibleConfigLimit.value = INITIAL_VISIBLE_CONFIGS
})

function setGarageCategory(catId) {
  garageCategory.value = catId
  visibleCarLimit.value = INITIAL_VISIBLE_CARS
}

function showMoreVehicles() {
  visibleCarLimit.value += VEHICLES_PAGE_STEP
}

function showMoreConfigs() {
  visibleConfigLimit.value += CONFIGS_PAGE_STEP
}

function onImgError(event) {
  const img = event?.currentTarget
  if (!img || img.dataset.fallbackApplied === "1") return
  img.dataset.fallbackApplied = "1"
  img.src = FALLBACK_IMG
}

async function loadVehicles(forceRefresh = false, silent = false) {
  const cache = getVehicleCache()
  if (!forceRefresh && cache.loaded && cache.vehicles.length > 0) {
    vehicles.value = cache.vehicles
    vehiclesLoaded.value = true
    return
  }

  if (loadingVehicles.value) return
  loadingVehicles.value = true
  try {
    const list = await nohesiOs.getVehicleCatalog(forceRefresh)
    const normalized = toLuaArray(list)
    const activeCache = getVehicleCache()
    if (normalized.length > 0) {
      activeCache.vehicles = normalized
      activeCache.loaded = true
    } else if (forceRefresh) {
      activeCache.vehicles = []
      activeCache.loaded = false
    }
    if (forceRefresh) {
      activeCache.configs = Object.create(null)
      closeCarDrawer()
    }
    vehicles.value = normalized
    vehiclesLoaded.value = normalized.length > 0
    if (forceRefresh && !silent) {
      emit("toast", { text: `Garagem atualizada (${normalized.length} veículos).`, kind: "info" })
    }
  } catch (err) {
    if (!getVehicleCache().loaded) vehicles.value = []
    if (forceRefresh && !silent) {
      emit("toast", { text: "Não foi possível atualizar a garagem.", kind: "error" })
    }
  } finally {
    loadingVehicles.value = false
    if (pendingInvalidatedReload && isMounted && isActiveTab) {
      pendingInvalidatedReload = false
      loadVehicles(true, true)
    }
  }
}

function closeCarDrawer() {
  setCEFTyping(false)
  selectedCar.value = null
  carConfigs.value = []
  variantSearch.value = ""
  visibleConfigLimit.value = INITIAL_VISIBLE_CONFIGS
  loadingConfigs.value = false
}

function handleBackspace() {
  if (!selectedCar.value) return false
  closeCarDrawer()
  return true
}

async function openCarConfigs(car) {
  if (!car) return
  setCEFTyping(false)
  selectedCar.value = car
  variantSearch.value = ""
  visibleConfigLimit.value = INITIAL_VISIBLE_CONFIGS

  const cache = getVehicleCache()
  const cachedConfigs = cache.configs[car.key]
  if (Array.isArray(cachedConfigs)) {
    carConfigs.value = cachedConfigs
    loadingConfigs.value = false
    return
  }

  carConfigs.value = []
  loadingConfigs.value = true
  const targetKey = car.key
  try {
    const list = await nohesiOs.getVehicleConfigs(targetKey)
    const normalized = toLuaArray(list)
    cache.configs[targetKey] = normalized
    if (selectedCar.value?.key === targetKey) {
      carConfigs.value = normalized
    }
  } catch (err) {
    if (selectedCar.value?.key === targetKey) {
      carConfigs.value = []
    }
  } finally {
    if (selectedCar.value?.key === targetKey) {
      loadingConfigs.value = false
    }
  }
}

async function spawnVehicle(modelKey, configKey) {
  if (spawningVehicle.value) return
  spawningVehicle.value = true
  try {
    const res = await nohesiOs.spawnVehicle(modelKey, configKey || "")
    if (res !== false && (!res || res.ok !== false)) {
      emit("close")
    } else {
      emit("toast", { text: res?.error || "Não foi possível trocar de veículo.", kind: "error" })
    }
  } catch (err) {
    emit("toast", { text: err?.message || "Não foi possível trocar de veículo.", kind: "error" })
  } finally {
    spawningVehicle.value = false
  }
}

async function openPartsTuning() {
  if (openingParts.value) return
  setCEFTyping(false)
  openingParts.value = true
  try {
    const res = await nohesiOs.openBeamNGMenu("parts")
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível abrir Tuning & Peças.", kind: "error" })
    }
  } catch (err) {
    emit("toast", { text: "Não foi possível abrir Tuning & Peças.", kind: "error" })
  } finally {
    openingParts.value = false
  }
}

async function respawnStarterCar() {
  try {
    const res = await nohesiMain.respawnStarterCar()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível restaurar o carro da sala.", kind: "error" })
      return
    }
    emit("toast", { text: "Carro da sala restaurado.", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível restaurar o carro da sala.", kind: "error" })
  }
}

async function repairInPlace() {
  try {
    const res = await nohesiOs.repairInPlace()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível reparar o veículo.", kind: "error" })
      return
    }
    emit("toast", { text: "Veículo reparado.", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível reparar o veículo.", kind: "error" })
  }
}

async function recoverToRoad() {
  try {
    const res = await nohesiOs.recoverToRoad()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível recuperar o veículo.", kind: "error" })
      return
    }
    emit("toast", { text: "Recuperado para a estrada.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível recuperar o veículo.", kind: "error" })
  }
}

async function setLights(mode) {
  const prev = lightMode.value
  lightMode.value = mode
  const labels = ["Faróis desligados", "Médios ligados", "Máximos ligados"]
  try {
    const res = await nohesiOs.setLights(mode)
    if (res === false || res?.ok === false) {
      lightMode.value = prev
      emit("toast", { text: "Não foi possível alterar os faróis.", kind: "error" })
      return
    }
    emit("toast", { text: labels[mode] || "Faróis atualizados.", kind: "info" })
  } catch (err) {
    lightMode.value = prev
    emit("toast", { text: "Não foi possível alterar os faróis.", kind: "error" })
  }
}

async function toggleHazards() {
  try {
    const res = await nohesiOs.toggleHazards()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível alternar os piscas.", kind: "error" })
      return
    }
    emit("toast", { text: "4 piscas alternados.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível alternar os piscas.", kind: "error" })
  }
}

onMounted(() => {
  isMounted = true
  isActiveTab = true
  events?.on?.("NoHesiVehicleCatalogInvalidated", onVehicleCatalogInvalidated)
  if (!vehiclesLoaded.value) {
    loadVehicles(false)
  }
})

onActivated(() => {
  isActiveTab = true
  if (pendingInvalidatedReload) {
    pendingInvalidatedReload = false
    loadVehicles(true, true)
  } else if (!vehiclesLoaded.value && !loadingVehicles.value) {
    loadVehicles(false)
  }
})

onDeactivated(() => {
  isActiveTab = false
  setCEFTyping(false)
})

onUnmounted(() => {
  isMounted = false
  isActiveTab = false
  pendingInvalidatedReload = false
  events?.off?.("NoHesiVehicleCatalogInvalidated", onVehicleCatalogInvalidated)
  setCEFTyping(false)
})

defineExpose({ handleBackspace })
</script>

<style scoped>
.nh-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nh-garage-view {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nh-showroom-tr-enter-active,
.nh-showroom-tr-leave-active {
  transition: opacity 0.14s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), transform 0.16s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-showroom-tr-enter-from {
  opacity: 0;
  transform: translate3d(0, 8px, 0) scale(0.992);
}

.nh-showroom-tr-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0) scale(0.992);
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-primary-btn {
  padding: 0 15px;
  height: 36px;
  border-radius: 7px;
  border: 1px solid var(--nh-cta, #ffffff);
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  flex-shrink: 0;
  transform: translate3d(0, 0, 0);
  transition: transform 0.12s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.nh-primary-btn:hover:not(:disabled) {
  background: var(--nh-cta-hover, #e2e8f0);
  border-color: var(--nh-cta-hover, #e2e8f0);
}

.nh-primary-btn:active:not(:disabled) {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-primary-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.nh-garage-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.nh-search-wrap {
  position: relative;
  flex: 1;
  min-width: 200px;
  display: flex;
  align-items: center;
}

.nh-search-icon {
  position: absolute;
  left: 11px;
  color: var(--nh-text-kicker, #64748b);
  pointer-events: none;
}

.nh-search-wrap input {
  width: 100%;
  height: 36px;
  padding: 0 32px 0 34px;
  border-radius: 7px;
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  background: var(--nh-card, #0f1218);
  color: var(--nh-text-primary, #f4f6f8);
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.12s ease, background-color 0.12s ease;
}

.nh-search-wrap input::placeholder {
  color: var(--nh-text-kicker, #64748b);
}

.nh-search-wrap input:focus {
  border-color: rgba(255, 255, 255, 0.36);
  background: var(--nh-elevated, #141821);
}

.nh-search-clear {
  position: absolute;
  right: 7px;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition: color 0.12s ease, background-color 0.12s ease, transform 0.1s ease;
}

.nh-search-clear:hover {
  color: var(--nh-text-heading, #ffffff);
  background: rgba(255, 255, 255, 0.08);
}

.nh-search-clear:active {
  transform: scale(0.92);
}

.nh-filter-group {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 7px;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  gap: 2px;
  flex-shrink: 0;
}

.nh-filter-pill {
  border: none;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 12px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 5px;
  cursor: pointer;
  transition: color 0.14s ease, background-color 0.14s ease, transform 0.1s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-filter-pill:hover {
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-filter-pill:active {
  transform: scale(0.97);
}

.nh-filter-pill.is-active {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  font-weight: 700;
}

.nh-catalog-count {
  padding: 0 10px;
  height: 36px;
  border-radius: 7px;
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  background: var(--nh-card, #0f1218);
  color: var(--nh-text-muted, #94a3b8);
  font-size: 11.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  flex-shrink: 0;
}

.nh-refresh-btn {
  height: 36px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  background: var(--nh-card, #0f1218);
  color: var(--nh-text-secondary, #cbd5e1);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease, transform 0.1s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-refresh-btn:hover:not(:disabled) {
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: var(--nh-text-heading, #ffffff);
  background: var(--nh-elevated, #141821);
}

.nh-refresh-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.nh-refresh-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-garage-scroll,
.nh-variant-scroll {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding: 2px 4px 2px 0;
}

.nh-car-grid,
.nh-variant-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(225px, 1fr));
  gap: 12px;
}

.nh-car-card,
.nh-variant-card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 0;
  text-align: left;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  contain: layout style paint;
  content-visibility: auto;
  contain-intrinsic-size: 240px 180px;
  transform: translate3d(0, 0, 0);
  transition: transform 0.18s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), border-color 0.16s ease, background-color 0.16s ease;
}

.nh-car-card::after,
.nh-variant-card::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--nh-crimson, #e11d48);
  transform: scaleX(0);
  transform-origin: left center;
  opacity: 0;
  pointer-events: none;
  z-index: 3;
  transition: transform 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), opacity 0.16s ease;
}

.nh-car-card:hover,
.nh-variant-card:hover:not(:disabled),
.nh-car-card:focus-visible,
.nh-variant-card:focus-visible {
  border-color: rgba(255, 255, 255, 0.34);
  background: var(--nh-elevated, #141821);
  transform: translate3d(0, -2px, 0);
  outline: none;
}

.nh-car-card:hover::after,
.nh-variant-card:hover:not(:disabled)::after,
.nh-car-card:focus-visible::after,
.nh-variant-card:focus-visible::after {
  transform: scaleX(1);
  opacity: 1;
}

.nh-car-card:active,
.nh-variant-card:active:not(:disabled) {
  transform: translate3d(0, 0, 0) scale(0.975);
  transition-duration: 0.08s;
}

.nh-variant-card:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-car-thumb,
.nh-variant-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: var(--nh-floor, #090b0e);
  overflow: hidden;
}

.nh-car-thumb img,
.nh-variant-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transform: scale(1);
  transition: transform 0.28s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-car-thumb::before,
.nh-variant-thumb::before {
  content: "";
  position: absolute;
  inset: 0;
  width: 55%;
  background: linear-gradient(105deg, transparent 20%, rgba(255, 255, 255, 0.14) 50%, transparent 80%);
  transform: translate3d(-140%, 0, 0) skewX(-20deg);
  pointer-events: none;
  z-index: 2;
  transition: transform 0.52s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-car-card:hover .nh-car-thumb::before,
.nh-variant-card:hover:not(:disabled) .nh-variant-thumb::before {
  transform: translate3d(240%, 0, 0) skewX(-20deg);
}

.nh-car-card:hover .nh-car-thumb img,
.nh-variant-card:hover:not(:disabled) .nh-variant-thumb img,
.nh-car-card:focus-visible .nh-car-thumb img,
.nh-variant-card:focus-visible .nh-variant-thumb img {
  transform: scale(1.06);
}

.nh-car-mod-badge {
  position: absolute;
  top: 7px;
  right: 7px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.09em;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 4px;
  background: rgba(9, 11, 14, 0.88);
  color: var(--nh-text-primary, #f4f6f8);
  border: 1px solid rgba(255, 255, 255, 0.22);
  pointer-events: none;
}

.nh-car-meta,
.nh-variant-meta {
  padding: 10px 11px 11px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-car-brand,
.nh-showroom-brand {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--nh-text-kicker, #64748b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-car-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--nh-text-primary, #f4f6f8);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-load-more-wrap {
  display: flex;
  justify-content: center;
  padding: 14px 0 4px;
}

.nh-load-more-btn {
  padding: 8px 20px;
  border-radius: 7px;
  border: 1px solid var(--nh-border-strong, rgba(255, 255, 255, 0.14));
  background: var(--nh-card, #0f1218);
  color: var(--nh-text-primary, #f4f6f8);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.1s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-load-more-btn:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: var(--nh-elevated, #141821);
}

.nh-load-more-btn:active {
  transform: scale(0.97);
}

.nh-showroom-bar {
  min-height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nh-showroom-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 0 1 auto;
  max-width: 54%;
}

.nh-back-btn {
  height: 36px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  background: var(--nh-card, #0f1218);
  color: var(--nh-text-secondary, #cbd5e1);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease, transform 0.1s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-back-arrow {
  display: inline-block;
  transform: translate3d(0, 0, 0);
  transition: transform 0.16s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-back-btn:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: var(--nh-elevated, #141821);
  color: var(--nh-text-heading, #ffffff);
}

.nh-back-btn:hover .nh-back-arrow {
  transform: translate3d(-3px, 0, 0);
}

.nh-back-btn:active {
  transform: scale(0.97);
}

.nh-showroom-sep {
  width: 1px;
  height: 22px;
  background: var(--nh-border, rgba(255, 255, 255, 0.08));
  flex-shrink: 0;
}

.nh-showroom-identity {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.nh-showroom-name {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
  color: var(--nh-text-heading, #ffffff);
  letter-spacing: -0.01em;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-variant-count {
  padding: 4px 8px;
  border-radius: 5px;
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  background: var(--nh-card, #0f1218);
  color: var(--nh-text-secondary, #cbd5e1);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}

.nh-showroom-power {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 84px;
  flex-shrink: 0;
  padding: 4px 8px;
  border-radius: 5px;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nh-showroom-power-label {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
  line-height: 1;
  white-space: nowrap;
}

.nh-power-track {
  display: block;
  width: 100%;
  height: 3px;
  margin-top: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.nh-power-track-head {
  margin-top: 0;
}

.nh-power-fill {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: var(--nh-crimson, #e11d48);
  transform-origin: left center;
  transform: scaleX(var(--nh-pwr, 0.5));
  opacity: 0.9;
  animation: nh-power-glide 0.42s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)) both;
  transition: opacity 0.16s ease;
}

.nh-variant-card:hover:not(:disabled) .nh-power-fill {
  opacity: 1;
}

@keyframes nh-power-glide {
  from {
    transform: scaleX(0);
    opacity: 0.3;
  }
  to {
    transform: scaleX(var(--nh-pwr, 0.5));
    opacity: 0.9;
  }
}

.nh-variant-search {
  flex: 1 1 220px;
  min-width: 180px;
}

.nh-variant-badges {
  position: absolute;
  top: 7px;
  left: 7px;
  display: flex;
  align-items: center;
  gap: 4px;
  pointer-events: none;
}

.nh-vbadge {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.09em;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 4px;
  text-transform: uppercase;
}

.nh-vbadge.is-default {
  background: var(--nh-crimson, #e11d48);
  color: #ffffff;
}

.nh-vbadge.is-custom {
  background: rgba(9, 11, 14, 0.9);
  color: var(--nh-text-primary, #f4f6f8);
  border: 1px solid rgba(255, 255, 255, 0.24);
}

.nh-vbadge.is-police {
  background: rgba(9, 11, 14, 0.92);
  color: #fda4af;
  border: 1px solid rgba(225, 29, 72, 0.65);
}

.nh-variant-hover-pill {
  position: absolute;
  top: 7px;
  right: 7px;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1;
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  opacity: 0;
  transform: translate3d(0, -4px, 0);
  pointer-events: none;
  transition: opacity 0.16s ease, transform 0.18s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-variant-card:hover:not(:disabled) .nh-variant-hover-pill,
.nh-variant-card:focus-visible .nh-variant-hover-pill {
  opacity: 1;
  transform: translate3d(0, 0, 0);
}

.nh-variant-name {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
  line-height: 1.25;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.nh-variant-specs {
  font-size: 11px;
  font-weight: 600;
  color: var(--nh-text-muted, #94a3b8);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Bottom Quick-Service & Tuning Dock */
.nh-garage-dock {
  flex-shrink: 0;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.nh-dock-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.nh-dock-right {
  gap: 10px;
}

.nh-dock-divider {
  width: 1px;
  height: 20px;
  background: var(--nh-border, rgba(255, 255, 255, 0.08));
  flex-shrink: 0;
}

.nh-dock-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  background: var(--nh-elevated, #141821);
  color: var(--nh-text-secondary, #cbd5e1);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease, transform 0.1s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-dock-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.32);
  background: var(--nh-hover, #1a2130);
  color: var(--nh-text-heading, #ffffff);
}

.nh-dock-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.nh-dock-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-dock-btn-tuning {
  border-color: rgba(225, 29, 72, 0.42);
  border-left: 2.5px solid var(--nh-crimson, #e11d48);
  background: rgba(225, 29, 72, 0.12);
  color: var(--nh-text-heading, #ffffff);
  font-weight: 700;
}

.nh-dock-btn-tuning:hover:not(:disabled) {
  border-color: var(--nh-crimson, #e11d48);
  background: rgba(225, 29, 72, 0.22);
  color: #ffffff;
}

.nh-dock-icon {
  color: var(--nh-crimson, #e11d48);
  flex-shrink: 0;
}

.nh-lights-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nh-dock-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--nh-text-kicker, #64748b);
}

.nh-seg-group {
  display: inline-flex;
  padding: 2px;
  border-radius: 6px;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  gap: 2px;
}

.nh-seg-btn {
  border: none;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 10px;
  border-radius: 4px;
  cursor: pointer;
  transition: color 0.14s ease, background-color 0.14s ease, transform 0.1s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-seg-btn:hover {
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-seg-btn:active {
  transform: scale(0.96);
}

.nh-seg-btn.is-active {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  font-weight: 700;
}

.nh-empty-box {
  padding: 48px 20px;
  text-align: center;
  border-radius: 8px;
  border: 1px dashed var(--nh-border-default, rgba(255, 255, 255, 0.1));
  background: var(--nh-card, #0f1218);
  color: var(--nh-text-muted, #94a3b8);
  font-size: 13px;
}

.nh-garage-scroll::-webkit-scrollbar,
.nh-variant-scroll::-webkit-scrollbar {
  width: 6px;
}

.nh-garage-scroll::-webkit-scrollbar-track,
.nh-variant-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.nh-garage-scroll::-webkit-scrollbar-thumb,
.nh-variant-scroll::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.14);
  border-radius: 999px;
}
</style>
