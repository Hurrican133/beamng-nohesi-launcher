<template>
  <div class="nh-scrim" @click.self="closeHub">
    <div ref="shellRef" class="nh-shell" role="dialog" aria-label="NoHesi OS">
      <!-- Top Motorsport Telemetry Accent Line (GPU sweep on open & primary tab switch) -->
      <div :key="tabSweepKey" class="nh-top-sweep nh-shell-sweep" aria-hidden="true" />

      <!-- 56px Header Bar (Unified Launcher v6.4 Rhythm) -->
      <header class="nh-header">
        <div class="nh-header-left">
          <div class="nh-brand">
            <span class="nh-brand-bar" aria-hidden="true" />
            <span class="nh-brand-wordmark">NOHESI</span>
            <span class="nh-brand-version nh-num">v6.5.0</span>
          </div>

          <span class="nh-header-sep" aria-hidden="true" />

          <span v-if="inputMode !== 'keyboard'" class="nh-gp-bumper" aria-hidden="true">
            {{ inputMode === "g29" ? "L1/Patilha" : "L1" }}
          </span>

          <nav ref="tabsNavRef" class="nh-tabs" role="tablist" aria-label="Navegação NoHesi OS">
            <button
              v-for="tab in PRIMARY_TABS"
              :key="tab.id"
              :ref="el => setTabBtnRef(tab.id, el)"
              type="button"
              role="tab"
              :aria-selected="primaryTab === tab.id"
              class="nh-tab-btn"
              :class="{ 'is-active': primaryTab === tab.id }"
              @click="selectPrimaryTab(tab.id)"
            >
              <span>{{ tab.label }}</span>
            </button>
            <span
              class="nh-tab-indicator"
              :class="{ 'is-visible': tabIndicator.visible, 'is-animated': tabIndicator.animated }"
              :style="tabIndicatorStyle"
              aria-hidden="true"
            />
          </nav>

          <span v-if="inputMode !== 'keyboard'" class="nh-gp-bumper" aria-hidden="true">
            {{ inputMode === "g29" ? "R1/Patilha" : "R1" }}
          </span>
        </div>

        <div class="nh-header-right">
          <button type="button" class="nh-resume-btn" @click="closeHub">
            <span>Retomar</span>
            <kbd>{{ inputMode === "keyboard" ? "ESC" : "○" }}</kbd>
          </button>
        </div>
      </header>

      <!-- Flush 44px Sub-Tab Bar (Inside Sessão & Definições only) -->
      <div v-if="activeSubTabs.length > 0" class="nh-subbar">
        <div class="nh-subbar-inner">
          <div class="nh-sub-nav-group">
            <span v-if="inputMode !== 'keyboard'" class="nh-sub-gp-badge" aria-hidden="true">
              {{ inputMode === "g29" ? "−" : "L2" }}
            </span>

            <div
              class="nh-sub-seg"
              role="tablist"
              :aria-label="primaryTab === 'session' ? 'Secções de Sessão' : 'Secções de Definições'"
            >
              <div
                class="nh-sub-seg-grid"
                :style="{ gridTemplateColumns: `repeat(${activeSubTabs.length}, minmax(0, 1fr))` }"
              >
                <span
                  class="nh-sub-seg-thumb"
                  :style="subTabThumbStyle"
                  aria-hidden="true"
                />
                <button
                  v-for="sub in activeSubTabs"
                  :key="sub.id"
                  type="button"
                  role="tab"
                  :aria-selected="activeSubTab === sub.id"
                  class="nh-sub-seg-btn"
                  :class="{ 'is-active': activeSubTab === sub.id }"
                  @click="selectSubTab(sub.id)"
                >
                  <span>{{ sub.label }}</span>
                </button>
              </div>
            </div>

            <span v-if="inputMode !== 'keyboard'" class="nh-sub-gp-badge" aria-hidden="true">
              {{ inputMode === "g29" ? "+" : "R2" }}
            </span>
          </div>

          <span v-if="inputMode !== 'keyboard'" class="nh-sub-gp-caption" aria-hidden="true">
            <kbd>{{ inputMode === "g29" ? "− / +" : "L2 / R2" }}</kbd>
            Alternar secção
          </span>
        </div>
      </div>

      <!-- Main Workspace Stage (Scoped for Gamepad D-Pad so focus never wanders into footer) -->
      <main
        class="nh-stage nh-gp-scope"
        :class="{
          'is-map-stage': activeLeafTab === 'map',
          'is-garage-stage': activeLeafTab === 'garage',
          'is-form-stage': isFormTab,
        }"
      >
        <KeepAlive include="GarageTab">
          <GarageTab
            v-if="activeLeafTab === 'garage'"
            key="garage"
            ref="garageTabRef"
            @toast="onTabToast"
            @close="closeHub"
          />
        </KeepAlive>

        <NoHesiMap
          v-if="activeLeafTab === 'map'"
          key="map"
          :embedded="true"
          :can-save-spawn="canSaveSpawn"
          @close="closeHub"
        />

        <div v-else-if="isFormTab" class="nh-form-container">
          <WorldTab
            v-if="activeLeafTab === 'world'"
            key="world"
            :nohesi="nohesi"
            :env="env"
            :is-multiplayer="nohesi.isMultiplayer"
            @toast="onTabToast"
            @patch-nohesi="patchNoHesi"
            @lock-field="setFieldLock"
            @update-env="updateEnv"
            @close="closeHub"
          />
          <RaceToolsTab
            v-else-if="activeLeafTab === 'race'"
            key="race"
            :nohesi="nohesi"
            @toast="onTabToast"
          />
          <VideoTab
            v-else-if="activeLeafTab === 'video'"
            key="video"
            :nohesi="nohesi"
            @toast="onTabToast"
            @patch-nohesi="patchNoHesi"
            @lock-field="setFieldLock"
          />
          <HudMirrorsTab
            v-else-if="activeLeafTab === 'hud'"
            key="hud"
            :nohesi="nohesi"
            @toast="onTabToast"
            @patch-nohesi="patchNoHesi"
          />
          <div v-else-if="activeLeafTab === 'controls'" key="controls" class="nh-controls-host">
            <ControlsPanel
              @status="p => onTabToast({ text: p?.msg, kind: p?.kind })"
              @open-vanilla="openVanillaOptions"
            />
          </div>
          <AudioGameTab
            v-else-if="activeLeafTab === 'audio'"
            key="audio"
            :active="activeLeafTab === 'audio'"
            @toast="onTabToast"
          />
        </div>
      </main>

      <!-- Clean 40px StatusFooter (#090B0E) -->
      <footer class="nh-footer">
        <div class="nh-footer-left">
          <div class="nh-footer-status nh-num">
            <span class="nh-live-dot" aria-hidden="true" />
            <span>{{ nohesi.perf.fps || "--" }} FPS</span>
            <span class="nh-dot-sep">·</span>
            <span>Tráfego {{ nohesi.trafficActive ? nohesi.trafficCount : "OFF" }}</span>
            <span class="nh-dot-sep">·</span>
            <span>{{ currentPresetLabel }}</span>
            <span class="nh-dot-sep">·</span>
            <span :class="{ 'nh-mp-tag': nohesi.isMultiplayer }">
              {{ nohesi.isMultiplayer ? "MP" : "Solo" }}
            </span>
          </div>

          <!-- Inline DualSense / G29 Compact Prompt Strip -->
          <div v-if="inputMode !== 'keyboard'" class="nh-gp-inline" aria-hidden="true">
            <span class="nh-footer-vsep" />
            <span class="nh-gp-device">
              <span class="nh-gp-device-dot" />
              {{ inputMode === "g29" ? "G29" : "DualSense" }}
            </span>
            <span class="nh-gp-chip"><kbd>D-Pad</kbd> Nav</span>
            <span class="nh-gp-chip"><kbd>✕</kbd> OK</span>
            <span class="nh-gp-chip"><kbd>○</kbd> Voltar</span>
            <span class="nh-gp-chip">
              <kbd>{{ inputMode === "g29" ? "Patilhas" : "L1/R1" }}</kbd> Abas
            </span>
            <span v-if="activeSubTabs.length > 0" class="nh-gp-chip">
              <kbd>{{ inputMode === "g29" ? "−/+" : "L2/R2" }}</kbd> Sub
            </span>
          </div>
        </div>

        <div class="nh-footer-actions">
          <button
            type="button"
            class="nh-foot-btn"
            title="Abrir menu de pausa clássico do BeamNG"
            @click="openVanillaPause"
          >
            Pausa Clássica
          </button>
          <button
            type="button"
            class="nh-foot-btn"
            :class="{ 'is-confirm-danger': confirmExitArmed }"
            :title="
              confirmExitArmed
                ? 'Clica novamente para sair para o Menu Principal'
                : 'Voltar ao Menu Principal (requer confirmação)'
            "
            @click="handleMainMenuClick"
          >
            {{ confirmExitArmed ? "Confirmar Saída?" : "Menu Principal" }}
          </button>
        </div>
      </footer>

      <!-- Subtle Action Toast -->
      <Transition name="nh-toast-pop">
        <div v-if="toast.visible" class="nh-toast" :class="'toast-' + toast.kind" role="status">
          {{ toast.text }}
        </div>
      </Transition>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { clearLoadingContext, setLoadingContext } from "../shared/loadingContext.js"
import { nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"
import { inputMode, useGamepadNav } from "../shared/useGamepadNav.js"
import { playUiBack, playUiConfirm, playUiOpen, playUiTab } from "../shared/uiSfx.js"
import NoHesiMap from "./NoHesiMap.vue"
import GarageTab from "../tabs/GarageTab.vue"
import WorldTab from "../tabs/WorldTab.vue"
import RaceToolsTab from "../tabs/RaceToolsTab.vue"
import VideoTab from "../tabs/VideoTab.vue"
import HudMirrorsTab from "../tabs/HudMirrorsTab.vue"
import ControlsPanel from "../components/ControlsPanel.vue"
import AudioGameTab from "../tabs/AudioGameTab.vue"

const { events } = useBridge()

const NOHESI_UPDATE_THROTTLE_MS = 400
const STATIC_TABS = new Set(["map", "garage", "controls", "audio"])
const EXIT_CONFIRM_TIMEOUT_MS = 3500

const PRIMARY_TABS = [
  { id: "map", label: "Mapa" },
  { id: "garage", label: "Garagem" },
  { id: "session", label: "Sessão" },
  { id: "settings", label: "Definições" },
]

const SUB_TABS = {
  session: [
    { id: "world", label: "Mundo & Tráfego" },
    { id: "race", label: "Corrida & Ferramentas" },
  ],
  settings: [
    { id: "video", label: "Vídeo & FPS" },
    { id: "hud", label: "HUD & Espelhos" },
    { id: "controls", label: "Controlos & Volante" },
    { id: "audio", label: "Áudio & Jogo" },
  ],
}

const TAB_ROUTE_MAP = {
  map: { primary: "map" },
  garage: { primary: "garage" },
  session: { primary: "session" },
  world: { primary: "session", sub: "world" },
  race: { primary: "session", sub: "race" },
  settings: { primary: "settings" },
  video: { primary: "settings", sub: "video" },
  hud: { primary: "settings", sub: "hud" },
  controls: { primary: "settings", sub: "controls" },
  audio: { primary: "settings", sub: "audio" },
}

const PRESET_LABELS = {
  chill_cruise: "Chill Cruise",
  nohesi_classic: "NoHesi Classic",
  insane_traffic: "Insane Traffic",
  wrong_way_chaos: "Wrong-Way Chaos",
}

const primaryTab = ref("map")
const sessionSubTab = ref("world")
const settingsSubTab = ref("video")
const tabSweepKey = ref(0)
const shellRef = ref(null)
const isHubOpen = ref(true)
const garageTabRef = ref(null)
const tabsNavRef = ref(null)
const tabBtnRefs = new Map()
const tabIndicator = ref({ x: 0, w: 0, visible: false, animated: false })
const confirmExitArmed = ref(false)

let tabIndicatorRaf = null
let tabsResizeObserver = null
let confirmExitTimer = null
let lastSyncedLuaTab = ""

const activeSubTabs = computed(() => SUB_TABS[primaryTab.value] || [])

const activeSubTab = computed(() => {
  if (primaryTab.value === "session") return sessionSubTab.value
  if (primaryTab.value === "settings") return settingsSubTab.value
  return ""
})

const activeSubIndex = computed(() => {
  const subs = activeSubTabs.value
  if (!subs.length) return 0
  const idx = subs.findIndex(s => s.id === activeSubTab.value)
  return idx >= 0 ? idx : 0
})

const activeLeafTab = computed(() => {
  if (primaryTab.value === "session") return sessionSubTab.value
  if (primaryTab.value === "settings") return settingsSubTab.value
  return primaryTab.value
})

const isFormTab = computed(() => activeLeafTab.value !== "map" && activeLeafTab.value !== "garage")

const tabIndicatorStyle = computed(() => ({
  transform: `translate3d(${tabIndicator.value.x}px, 0, 0) scaleX(${tabIndicator.value.w})`,
}))

const subTabThumbStyle = computed(() => {
  const count = Math.max(1, activeSubTabs.value.length)
  return {
    width: `${100 / count}%`,
    transform: `translate3d(${activeSubIndex.value * 100}%, 0, 0)`,
  }
})

function setTabBtnRef(tabId, el) {
  if (el) {
    tabBtnRefs.set(tabId, el)
  } else {
    tabBtnRefs.delete(tabId)
  }
}

function updateTabIndicator(enableTransition = true) {
  const btn = tabBtnRefs.get(primaryTab.value)
  if (!btn) return
  const x = btn.offsetLeft
  const w = btn.offsetWidth
  if (w <= 0) return
  tabIndicator.value = {
    x,
    w,
    visible: true,
    animated: enableTransition && tabIndicator.value.visible,
  }
}

function scheduleTabIndicator(enableTransition = true) {
  if (tabIndicatorRaf !== null) {
    cancelAnimationFrame(tabIndicatorRaf)
  }
  tabIndicatorRaf = requestAnimationFrame(() => {
    tabIndicatorRaf = null
    updateTabIndicator(enableTransition)
  })
}

function onWindowResize() {
  scheduleTabIndicator(false)
}

// Live NoHesi state (paused while browsing static tabs)
const nohesi = ref({
  active: true,
  score: 0,
  bestScore: 0,
  multiplier: 1.0,
  speedKmh: 0,
  minScoreSpeedKmh: 80,
  nearMisses: 0,
  closeCalls: 0,
  trafficActive: false,
  trafficCount: 0,
  configuredTrafficCount: 12,
  trafficSpeedKmh: 110,
  trafficAiStyle: "highway_flow",
  modernTrafficFleet: true,
  trafficSignalsAndLights: true,
  trafficPoliceEnabled: false,
  presetId: "nohesi_classic",
  activeSpawnZoneId: "default",
  isMultiplayer: false,
  isAdmin: true,
  isHost: true,
  isTrafficHost: true,
  sharedTraffic: false,
  spawnZones: [],
  leaderboard: [],
  onlinePlayers: [],
  duel: {
    active: false,
    remainingSec: 0,
    durationSec: 120,
    leaderName: "",
    leaderScore: 0,
    winnerName: "",
    winnerScore: 0,
  },
  speedTraps: [],
  mirror: null,
  perf: {
    fps: 0,
    boostTier: 0,
    perfProfile: "auto",
    resolvedProfile: "balanced_70",
    adaptiveFpsEnabled: true,
    targetFps: 70,
    localMaxTraffic: 0,
    effectiveTrafficCap: 0,
    hasBackup: false,
    hardware: {
      gpuName: "",
      gpuMemoryMB: 0,
      cpuCores: 0,
      ramGB: 0,
      adapterType: "",
      vramAvailableMB: 0,
      recommendedProfile: "",
    },
  },
})

const env = ref({
  hour24: 0,
  play: false,
  time: 0.5,
})

const toast = ref({ visible: false, kind: "info", text: "" })

const fieldLocks = {
  trafficAiStyle: false,
  modernTrafficFleet: false,
  trafficSignalsAndLights: false,
  trafficPoliceEnabled: false,
  perfProfile: false,
  targetFps: false,
  adaptiveFpsEnabled: false,
  localMaxTraffic: false,
}

let toastTimer = null
let noHesiThrottleTimer = null
let lastNoHesiUpdateAt = 0
let pendingNoHesiPayload = null
let latestRawPayload = null
let closingHub = false

const currentPresetLabel = computed(() => PRESET_LABELS[nohesi.value.presetId] || nohesi.value.presetId)

const canSaveSpawn = computed(() => {
  if (!nohesi.value.isMultiplayer) return true
  return Boolean(nohesi.value.isAdmin || nohesi.value.isHost)
})

function showToast(text, kind = "info") {
  if (!text) return
  toast.value = { visible: true, kind, text }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value.visible = false
    toastTimer = null
  }, 2400)
}

function onTabToast(payload, kindArg = "info") {
  if (!payload) return
  if (typeof payload === "string") {
    showToast(payload, kindArg || "info")
    return
  }
  if (typeof payload === "object" && payload.text) {
    showToast(payload.text, payload.kind || kindArg || "info")
  }
}

function setFieldLock(payload) {
  if (!payload || typeof payload.field !== "string") return
  if (payload.field in fieldLocks) {
    fieldLocks[payload.field] = !!payload.locked
  }
}

function patchNoHesi(patch) {
  if (!patch || typeof patch !== "object") return
  const state = nohesi.value
  for (const [k, v] of Object.entries(patch)) {
    if (k === "perf" && v && typeof v === "object") {
      Object.assign(state.perf, v)
      if (latestRawPayload && typeof latestRawPayload === "object") {
        if (!latestRawPayload.perf || typeof latestRawPayload.perf !== "object") {
          latestRawPayload.perf = {}
        }
        Object.assign(latestRawPayload.perf, v)
      }
    } else if (k in state) {
      state[k] = v
      if (latestRawPayload && typeof latestRawPayload === "object") {
        latestRawPayload[k] = v
      }
    }
  }
}

function updateEnv(patch) {
  if (!patch || typeof patch !== "object") return
  if (Number.isFinite(Number(patch.hour24))) env.value.hour24 = Number(patch.hour24)
  if (typeof patch.play === "boolean") env.value.play = patch.play
  if (Number.isFinite(Number(patch.time))) env.value.time = Number(patch.time)
}

function applyNoHesiPayload(data, options = {}) {
  if (!data || typeof data !== "object") return

  const state = nohesi.value
  state.active = data.active !== false
  state.score = Math.floor(Number(data.score) || 0)
  state.bestScore = Math.floor(Number(data.bestScore) || 0)
  state.multiplier = Number.isFinite(Number(data.multiplier)) ? Number(data.multiplier) : 1.0
  state.speedKmh = Math.floor(Number(data.speedKmh) || 0)
  state.minScoreSpeedKmh = Math.floor(Number(data.minScoreSpeedKmh) || 80)
  state.nearMisses = Math.floor(Number(data.nearMisses) || 0)
  state.closeCalls = Math.floor(Number(data.closeCalls) || 0)
  state.trafficActive = !!data.trafficActive
  state.trafficCount = Math.floor(Number(data.trafficCount) || 0)
  state.configuredTrafficCount = Math.floor(Number(data.configuredTrafficCount) || 12)
  state.trafficSpeedKmh = Math.floor(Number(data.trafficSpeedKmh) || 110)

  if (!fieldLocks.trafficAiStyle && typeof data.trafficAiStyle === "string" && data.trafficAiStyle) {
    state.trafficAiStyle = data.trafficAiStyle
  }
  if (!fieldLocks.modernTrafficFleet && data.modernTrafficFleet !== undefined) {
    state.modernTrafficFleet = data.modernTrafficFleet !== false
  }
  if (!fieldLocks.trafficSignalsAndLights && data.trafficSignalsAndLights !== undefined) {
    state.trafficSignalsAndLights = data.trafficSignalsAndLights !== false
  }
  if (!fieldLocks.trafficPoliceEnabled && data.trafficPoliceEnabled !== undefined) {
    state.trafficPoliceEnabled = !!data.trafficPoliceEnabled
  }

  state.presetId = data.presetId || "nohesi_classic"
  state.activeSpawnZoneId = data.activeSpawnZoneId || "default"
  state.isMultiplayer = !!data.isMultiplayer
  state.isAdmin = data.isMultiplayer ? data.isAdmin === true : data.isAdmin !== false
  state.isHost = data.isMultiplayer ? data.isHost === true : data.isHost !== false
  state.isTrafficHost = data.isMultiplayer
    ? (data.isTrafficHost === true || data.isHost === true)
    : data.isTrafficHost !== false
  state.sharedTraffic = data.sharedTraffic === true || !!data.isMultiplayer

  const forceLists = options.forceLists === true
  const curLeaf = activeLeafTab.value
  if (data.spawnZones !== undefined && (forceLists || curLeaf === "world")) {
    state.spawnZones = toLuaArray(data.spawnZones)
  }
  if (data.onlinePlayers !== undefined && (forceLists || curLeaf === "world")) {
    state.onlinePlayers = toLuaArray(data.onlinePlayers)
  }
  if (data.leaderboard !== undefined && (forceLists || curLeaf === "race")) {
    state.leaderboard = toLuaArray(data.leaderboard)
  }
  if (data.speedTraps !== undefined && (forceLists || curLeaf === "race")) {
    state.speedTraps = data.speedTraps
  }
  if (data.duel && typeof data.duel === "object" && (forceLists || curLeaf === "race")) {
    state.duel = {
      active: !!data.duel.active,
      remainingSec: Math.floor(Number(data.duel.remainingSec) || 0),
      durationSec: Math.floor(Number(data.duel.durationSec) || 120),
      leaderName: typeof data.duel.leaderName === "string" ? data.duel.leaderName : "",
      leaderScore: Math.floor(Number(data.duel.leaderScore) || 0),
      winnerName: typeof data.duel.winnerName === "string" ? data.duel.winnerName : "",
      winnerScore: Math.floor(Number(data.duel.winnerScore) || 0),
    }
  }
  if (data.mirror && typeof data.mirror === "object" && (forceLists || curLeaf === "hud")) {
    state.mirror = data.mirror
  }

  if (data.perf && typeof data.perf === "object") {
    state.perf.fps = Math.floor(Number(data.perf.fps) || 0)
    state.perf.boostTier = Math.floor(Number(data.perf.boostTier) || 0)
    if (!fieldLocks.perfProfile && typeof data.perf.perfProfile === "string" && data.perf.perfProfile) {
      state.perf.perfProfile = data.perf.perfProfile
    }
    if (!fieldLocks.perfProfile && typeof data.perf.resolvedProfile === "string" && data.perf.resolvedProfile) {
      state.perf.resolvedProfile = data.perf.resolvedProfile
    }
    if (!fieldLocks.adaptiveFpsEnabled) {
      state.perf.adaptiveFpsEnabled = data.perf.adaptiveFpsEnabled !== false
    }
    if (!fieldLocks.targetFps && Number.isFinite(Number(data.perf.targetFps)) && Number(data.perf.targetFps) > 0) {
      state.perf.targetFps = Math.floor(Number(data.perf.targetFps))
    }
    if (!fieldLocks.localMaxTraffic && data.perf.localMaxTraffic !== undefined) {
      state.perf.localMaxTraffic = Math.floor(Number(data.perf.localMaxTraffic) || 0)
    }
    state.perf.effectiveTrafficCap = Math.floor(Number(data.perf.effectiveTrafficCap) || 0)
    state.perf.hasBackup = !!data.perf.hasBackup
    if (data.perf.hardware && typeof data.perf.hardware === "object") {
      const hw = data.perf.hardware
      state.perf.hardware = {
        gpuName: typeof hw.gpuName === "string" ? hw.gpuName : "",
        gpuMemoryMB: Math.floor(Number(hw.gpuMemoryMB) || 0),
        cpuCores: Math.floor(Number(hw.cpuCores) || 0),
        ramGB: Math.floor(Number(hw.ramGB) || 0),
        adapterType: typeof hw.adapterType === "string" ? hw.adapterType : "",
        vramAvailableMB: Math.floor(Number(hw.vramAvailableMB) || 0),
        recommendedProfile: typeof hw.recommendedProfile === "string" ? hw.recommendedProfile : "",
      }
    }
  }
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return
  latestRawPayload = data

  // Pause reactive updates on static tabs for zero Vue diffing overhead
  if (STATIC_TABS.has(activeLeafTab.value)) {
    pendingNoHesiPayload = null
    if (noHesiThrottleTimer) {
      clearTimeout(noHesiThrottleTimer)
      noHesiThrottleTimer = null
    }
    return
  }

  const now = Date.now()
  const elapsed = now - lastNoHesiUpdateAt
  if (elapsed >= NOHESI_UPDATE_THROTTLE_MS) {
    lastNoHesiUpdateAt = now
    pendingNoHesiPayload = null
    if (noHesiThrottleTimer) {
      clearTimeout(noHesiThrottleTimer)
      noHesiThrottleTimer = null
    }
    applyNoHesiPayload(data)
    return
  }

  pendingNoHesiPayload = data
  if (!noHesiThrottleTimer) {
    noHesiThrottleTimer = setTimeout(() => {
      noHesiThrottleTimer = null
      if (!pendingNoHesiPayload || STATIC_TABS.has(activeLeafTab.value)) return
      const payload = pendingNoHesiPayload
      pendingNoHesiPayload = null
      lastNoHesiUpdateAt = Date.now()
      applyNoHesiPayload(payload)
    }, NOHESI_UPDATE_THROTTLE_MS - elapsed)
  }
}

function syncLuaActiveHubTab(leafId, force = false) {
  const id = String(leafId || "")
  if (!id) return
  if (!force && lastSyncedLuaTab === id) return
  lastSyncedLuaTab = id
  if (typeof nohesiOs.setActiveHubTab === "function") {
    nohesiOs.setActiveHubTab(id).catch(() => {})
  }
}

function disarmExitConfirm() {
  confirmExitArmed.value = false
  if (confirmExitTimer) {
    clearTimeout(confirmExitTimer)
    confirmExitTimer = null
  }
}

function resolveTabTarget(rawId) {
  const key = String(rawId || "").trim().toLowerCase()
  return TAB_ROUTE_MAP[key] || null
}

function selectTab(tabId, { silent = false } = {}) {
  const target = resolveTabTarget(tabId)
  if (!target) return

  const prevPrimary = primaryTab.value
  const prevLeaf = activeLeafTab.value

  primaryTab.value = target.primary
  if (target.primary === "session" && target.sub) {
    sessionSubTab.value = target.sub
  } else if (target.primary === "settings" && target.sub) {
    settingsSubTab.value = target.sub
  }

  const nextLeaf = activeLeafTab.value
  if (prevPrimary !== target.primary) {
    tabSweepKey.value += 1
  }
  if (prevLeaf !== nextLeaf && !silent) {
    playUiTab()
  }

  setCEFTyping(false)
  disarmExitConfirm()
  syncLuaActiveHubTab(nextLeaf)
  nextTick(() => updateTabIndicator(true))

  if (!STATIC_TABS.has(nextLeaf) && latestRawPayload) {
    lastNoHesiUpdateAt = Date.now()
    applyNoHesiPayload(latestRawPayload, { forceLists: true })
  }
}

function selectPrimaryTab(primaryId) {
  selectTab(primaryId)
}

function selectSubTab(subId) {
  selectTab(subId)
}

function stepPrimaryTab(delta) {
  const idx = PRIMARY_TABS.findIndex(t => t.id === primaryTab.value)
  const baseIdx = idx >= 0 ? idx : 0
  const nextIdx = (baseIdx + delta + PRIMARY_TABS.length) % PRIMARY_TABS.length
  selectPrimaryTab(PRIMARY_TABS[nextIdx].id)
}

function stepSubTab(delta) {
  const subs = activeSubTabs.value
  if (!subs || subs.length < 2) return false
  const idx = subs.findIndex(s => s.id === activeSubTab.value)
  const baseIdx = idx >= 0 ? idx : 0
  const nextIdx = (baseIdx + delta + subs.length) % subs.length
  selectSubTab(subs[nextIdx].id)
  return true
}

function handleGamepadBack() {
  if (activeLeafTab.value === "garage" && garageTabRef.value?.handleBackspace?.()) {
    return
  }
  closeHub()
}

function handleToggleMap() {
  if (activeLeafTab.value === "map") {
    closeHub()
    return
  }
  selectTab("map")
}

useGamepadNav({
  rootRef: shellRef,
  activeTabRef: activeLeafTab,
  isOpenRef: isHubOpen,
  onTabStep: stepPrimaryTab,
  onSubTabPrev: () => stepSubTab(-1),
  onSubTabNext: () => stepSubTab(1),
  onBack: handleGamepadBack,
  onToggleMap: handleToggleMap,
})

watch(activeLeafTab, nextLeaf => {
  syncLuaActiveHubTab(nextLeaf)
})

watch(inputMode, () => {
  nextTick(() => scheduleTabIndicator(false))
})

function onSetTab(data) {
  const tabId = typeof data === "string" ? data : data?.tab
  if (tabId && resolveTabTarget(tabId)) {
    selectTab(tabId)
  }
}

async function syncInitialHubTab() {
  try {
    if (typeof nohesiOs.consumePendingHubTab === "function") {
      const pending = await nohesiOs.consumePendingHubTab()
      const pendingId = typeof pending === "string" ? pending : pending?.tab
      if (pendingId && resolveTabTarget(pendingId)) {
        selectTab(pendingId, { silent: true })
        return
      }
    }
  } catch (err) {
    // ignore
  }
  syncLuaActiveHubTab(activeLeafTab.value, true)
}

async function closeHub() {
  if (closingHub) return
  closingHub = true
  disarmExitConfirm()
  playUiBack()
  isHubOpen.value = false
  setCEFTyping(false)
  try {
    await nohesiOs.closeHub()
  } catch (err) {
    // ignore
  } finally {
    closingHub = false
  }
}

async function openVanillaPause() {
  disarmExitConfirm()
  setCEFTyping(false)
  try {
    await nohesiOs.openVanillaPause()
  } catch (err) {
    showToast("Não foi possível abrir a Pausa Clássica.", "error")
  }
}

function handleMainMenuClick() {
  if (!confirmExitArmed.value) {
    confirmExitArmed.value = true
    playUiConfirm()
    if (confirmExitTimer) clearTimeout(confirmExitTimer)
    confirmExitTimer = setTimeout(() => {
      confirmExitArmed.value = false
      confirmExitTimer = null
    }, EXIT_CONFIRM_TIMEOUT_MS)
    return
  }
  disarmExitConfirm()
  openMainMenu()
}

async function openMainMenu() {
  setCEFTyping(false)
  setLoadingContext({ mode: "menu" })
  try {
    await nohesiOs.openMainMenu()
  } catch (err) {
    // ignore
  }
}

async function openVanillaOptions() {
  disarmExitConfirm()
  setCEFTyping(false)
  try {
    await nohesiOs.openVanillaOptions()
  } catch (err) {
    showToast("Não foi possível abrir o painel clássico.", "error")
  }
}

async function loadSnapshot() {
  try {
    const snap = await nohesiOs.getHubSnapshot()
    if (snap && typeof snap === "object") {
      if (snap.nohesi) {
        latestRawPayload = snap.nohesi
        applyNoHesiPayload(snap.nohesi, { forceLists: true })
      }
      if (snap.env && typeof snap.env === "object") {
        updateEnv(snap.env)
      }
    }
  } catch (err) {
    // ignore
  }
}

function onKeyDown(event) {
  const target = event.target
  const tag = String(target?.tagName || "").toUpperCase()
  const isTypingTarget =
    tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || !!target?.isContentEditable

  if (event.key === "Backspace" && !isTypingTarget) {
    if (activeLeafTab.value === "garage" && garageTabRef.value?.handleBackspace?.()) {
      event.preventDefault()
    }
    return
  }

  if (event.key !== "Escape") return
  if (isTypingTarget) {
    event.preventDefault()
    target?.blur?.()
    setCEFTyping(false)
    return
  }
  event.preventDefault()
  closeHub()
}

onMounted(() => {
  clearLoadingContext()
  playUiOpen()
  events.on("NoHesiUpdate", onNoHesiUpdate)
  events.on("NoHesiSetTab", onSetTab)
  window.addEventListener("keydown", onKeyDown)
  window.addEventListener("resize", onWindowResize)
  if (typeof ResizeObserver !== "undefined" && tabsNavRef.value) {
    tabsResizeObserver = new ResizeObserver(() => scheduleTabIndicator(false))
    tabsResizeObserver.observe(tabsNavRef.value)
  }
  nextTick(() => {
    updateTabIndicator(false)
    scheduleTabIndicator(false)
  })
  syncInitialHubTab()
  loadSnapshot()
})

onUnmounted(() => {
  events.off("NoHesiUpdate", onNoHesiUpdate)
  events.off("NoHesiSetTab", onSetTab)
  window.removeEventListener("keydown", onKeyDown)
  window.removeEventListener("resize", onWindowResize)
  if (tabsResizeObserver) {
    tabsResizeObserver.disconnect()
    tabsResizeObserver = null
  }
  if (tabIndicatorRaf !== null) {
    cancelAnimationFrame(tabIndicatorRaf)
    tabIndicatorRaf = null
  }
  tabBtnRefs.clear()
  disarmExitConfirm()
  setCEFTyping(false)
  if (toastTimer) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  if (noHesiThrottleTimer) {
    clearTimeout(noHesiThrottleTimer)
    noHesiThrottleTimer = null
  }
})
</script>

<style scoped>
.nh-scrim {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(7, 9, 12, 0.84);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: clamp(14px, 2.2vh, 28px);
  pointer-events: all;
  user-select: none;
  box-sizing: border-box;
  animation: nh-scrim-in 140ms ease-out both;
}

.nh-scrim * {
  box-sizing: border-box;
}

.nh-scrim :deep(*::-webkit-scrollbar) {
  width: 5px;
  height: 5px;
}

.nh-scrim :deep(*::-webkit-scrollbar-track) {
  background: rgba(255, 255, 255, 0.03);
  border-radius: 999px;
}

.nh-scrim :deep(*::-webkit-scrollbar-thumb) {
  background: rgba(148, 163, 184, 0.28);
  border-radius: 999px;
}

.nh-scrim :deep(*::-webkit-scrollbar-thumb:hover) {
  background: rgba(225, 29, 72, 0.65);
}

.nh-shell {
  position: relative;
  width: min(2360px, 95vw);
  height: min(1160px, 92vh);
  background: var(--nh-floor, #090b0e);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--nh-text-primary, #f4f6f8);
  font-family: var(--nh-font, "Inter", "Segoe UI", Roboto, system-ui, Arial, sans-serif);
  animation: nh-shell-in 160ms var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

@keyframes nh-scrim-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes nh-shell-in {
  from {
    opacity: 0;
    transform: scale(0.988) translate3d(0, 6px, 0);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-shell-sweep {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 6;
}

/* 56px Header Bar (Exact Launcher v6.4 Rhythm) */
.nh-header {
  height: 56px;
  flex-shrink: 0;
  background: var(--nh-well, #0b0e13);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.nh-header-left {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 100%;
  min-width: 0;
}

.nh-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.nh-brand-bar {
  width: 3px;
  height: 18px;
  background: var(--nh-crimson, #e11d48);
  border-radius: 1px;
  flex-shrink: 0;
}

.nh-brand-wordmark {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: #f4f6f8;
  text-transform: uppercase;
}

.nh-brand-version {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--nh-text-kicker, #64748b);
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.nh-header-sep {
  width: 1px;
  height: 20px;
  background: rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nh-tabs {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 4px;
  height: 100%;
}

.nh-tab-btn {
  position: relative;
  border: none;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.01em;
  padding: 0 14px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  transition: color 140ms ease, transform 110ms ease;
}

.nh-tab-btn:hover {
  color: #f4f6f8;
}

.nh-tab-btn:active {
  transform: scale(0.97);
}

.nh-tab-btn.is-active {
  color: #ffffff;
}

.nh-tab-indicator {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 1px;
  height: 2px;
  background: var(--nh-crimson, #e11d48);
  transform-origin: 0 50%;
  pointer-events: none;
  opacity: 0;
  will-change: transform;
}

.nh-tab-indicator.is-visible {
  opacity: 1;
}

.nh-tab-indicator.is-animated {
  transition: transform 200ms var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), opacity 140ms ease;
}

.nh-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.nh-resume-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 14px;
  border-radius: 6px;
  border: 1px solid var(--nh-cta, #ffffff);
  background: var(--nh-cta, #ffffff);
  color: #090b0e;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, transform 110ms ease;
}

.nh-resume-btn:hover {
  background: var(--nh-cta-hover, #e2e8f0);
  border-color: var(--nh-cta-hover, #e2e8f0);
}

.nh-resume-btn:active {
  transform: scale(0.97);
}

.nh-resume-btn kbd {
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(9, 11, 14, 0.12);
  color: #334155;
}

/* Flush 44px Sub-Tab Bar (Sessão & Definições) */
.nh-subbar {
  height: 44px;
  flex-shrink: 0;
  background: var(--nh-well, #0b0e13);
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  padding: 0 22px;
  display: flex;
  align-items: center;
}

.nh-subbar-inner {
  width: 100%;
  max-width: 1480px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-sub-nav-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.nh-sub-seg {
  display: inline-block;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: var(--nh-well-deep, #0b0e14);
  padding: 3px;
}

.nh-sub-seg-grid {
  position: relative;
  display: grid;
}

.nh-sub-seg-thumb {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  border-radius: 5px;
  background: #ffffff;
  pointer-events: none;
  will-change: transform;
  transition: transform 220ms var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-sub-seg-btn {
  position: relative;
  z-index: 1;
  height: 28px;
  padding: 0 14px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  white-space: nowrap;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: color 140ms ease;
}

.nh-sub-seg-btn:hover {
  color: #f4f6f8;
}

.nh-sub-seg-btn.is-active {
  color: #090b0e;
  font-weight: 700;
}

.nh-sub-gp-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.07);
  color: #e2e8f0;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  white-space: nowrap;
  flex-shrink: 0;
}

.nh-sub-gp-caption {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #64748b;
  white-space: nowrap;
  flex-shrink: 0;
}

.nh-sub-gp-caption kbd {
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #cbd5e1;
}

/* Main Stage with Width Discipline */
.nh-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--nh-floor, #090b0e);
}

.nh-stage.is-map-stage {
  padding: 0;
}

.nh-stage.is-garage-stage {
  padding: 16px 22px;
}

.nh-stage.is-form-stage {
  padding: 16px 22px 14px;
}

.nh-form-container {
  width: 100%;
  max-width: 1480px;
  margin: 0 auto;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.nh-controls-host {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  padding-right: 2px;
}

/* Clean 40px StatusFooter (#090B0E) */
.nh-footer {
  height: 40px;
  flex-shrink: 0;
  background: var(--nh-floor, #090b0e);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.nh-footer-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  overflow: hidden;
}

.nh-footer-status {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  color: var(--nh-text-muted, #94a3b8);
  white-space: nowrap;
  flex-shrink: 0;
}

.nh-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--nh-emerald, #10b981);
  flex-shrink: 0;
}

.nh-dot-sep {
  color: #334155;
}

.nh-mp-tag {
  color: #34d399;
  font-weight: 700;
}

.nh-footer-vsep {
  width: 1px;
  height: 14px;
  background: rgba(255, 255, 255, 0.1);
  flex-shrink: 0;
}

.nh-gp-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 10.5px;
  color: #94a3b8;
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
}

.nh-gp-device {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 700;
  color: #f4f6f8;
  letter-spacing: 0.03em;
  flex-shrink: 0;
}

.nh-gp-device-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--nh-crimson, #e11d48);
}

.nh-gp-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #94a3b8;
  flex-shrink: 0;
}

.nh-gp-chip kbd {
  font-family: inherit;
  font-size: 9.5px;
  font-weight: 700;
  padding: 1px 4px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.07);
  color: #f4f6f8;
}

.nh-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-foot-btn {
  height: 28px;
  padding: 0 11px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-foot-btn:hover {
  border-color: rgba(255, 255, 255, 0.26);
  background: rgba(255, 255, 255, 0.04);
  color: #f4f6f8;
}

.nh-foot-btn:active {
  transform: scale(0.97);
}

.nh-foot-btn.is-confirm-danger {
  border-color: rgba(225, 29, 72, 0.65);
  background: rgba(225, 29, 72, 0.18);
  color: #fecdd3;
  font-weight: 700;
}

.nh-foot-btn.is-confirm-danger:hover {
  border-color: #e11d48;
  background: rgba(225, 29, 72, 0.28);
  color: #ffffff;
}

.nh-gp-bumper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  white-space: nowrap;
  flex-shrink: 0;
}

.nh-toast {
  position: absolute;
  left: 50%;
  bottom: 52px;
  transform: translate3d(-50%, 0, 0);
  padding: 8px 14px;
  border-radius: 7px;
  background: #151a22;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-left: 3px solid #ffffff;
  color: #f4f6f8;
  font-size: 12px;
  font-weight: 600;
  pointer-events: none;
  z-index: 20;
}

.nh-toast-pop-enter-active {
  transition: opacity 160ms var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)),
    transform 160ms var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-toast-pop-leave-active {
  transition: opacity 120ms ease-in, transform 120ms ease-in;
}

.nh-toast-pop-enter-from,
.nh-toast-pop-leave-to {
  opacity: 0;
  transform: translate3d(-50%, 10px, 0) scale(0.96);
}

.nh-toast.toast-success {
  border-left-color: var(--nh-emerald, #10b981);
}

.nh-toast.toast-warn {
  border-left-color: var(--nh-amber, #f59e0b);
}

.nh-toast.toast-error {
  border-left-color: var(--nh-crimson, #e11d48);
}

.nh-shell :deep(.nh-gp-focus) {
  outline: 2px solid #e11d48;
  outline-offset: 2px;
  border-color: rgba(255, 255, 255, 0.72) !important;
}

.nh-shell :deep(.nh-gp-focus.nh-gp-focus-inset) {
  outline: 2px solid #e11d48;
  outline-offset: -2px;
}
</style>
