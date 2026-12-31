<template>
  <div class="nh-scrim" @click.self="closeHub">
    <div ref="shellRef" class="nh-shell" role="dialog" aria-label="NoHesi OS">
      <!-- Top Motorsport Telemetry Accent Line (GPU sweep on open & tab change) -->
      <div :key="tabSweepKey" class="nh-top-sweep" aria-hidden="true" />
      <!-- Minimalist Header (56px) -->
      <header class="nh-header">
        <div class="nh-header-left">
          <div class="nh-brand">
            <span class="nh-brand-bar" aria-hidden="true" />
            <span class="nh-brand-wordmark">NOHESI</span>
          </div>

          <span class="nh-header-sep" aria-hidden="true" />

          <span v-if="inputMode !== 'keyboard'" class="nh-gp-bumper" aria-hidden="true">
            {{ inputMode === "g29" ? "L1/Patilha" : "L1" }}
          </span>

          <nav ref="tabsNavRef" class="nh-tabs" aria-label="Navegação NoHesi OS">
            <button
              v-for="tab in TABS"
              :key="tab.id"
              :ref="el => setTabBtnRef(tab.id, el)"
              type="button"
              role="tab"
              :aria-selected="activeTab === tab.id"
              class="nh-tab-btn"
              :class="{ 'is-active': activeTab === tab.id }"
              @click="selectTab(tab.id)"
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

      <!-- Main Body Stage (only active tab mounted via v-if) -->
      <main class="nh-stage">
        <Transition :name="tabTransitionName" mode="out-in">
          <NoHesiMap
            v-if="activeTab === 'map'"
            key="map"
            :embedded="true"
            @close="closeHub"
          />
          <GarageTab
            v-else-if="activeTab === 'garage'"
            key="garage"
            ref="garageTabRef"
            @toast="onTabToast"
            @close="closeHub"
          />
          <WorldTab
            v-else-if="activeTab === 'world'"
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
          <HudMirrorsTab
            v-else-if="activeTab === 'hud'"
            key="hud"
            :nohesi="nohesi"
            @toast="onTabToast"
            @patch-nohesi="patchNoHesi"
          />
          <VideoTab
            v-else-if="activeTab === 'video'"
            key="video"
            :nohesi="nohesi"
            @toast="onTabToast"
            @patch-nohesi="patchNoHesi"
            @lock-field="setFieldLock"
          />
          <div v-else-if="activeTab === 'controls'" key="controls" class="nh-scroll-wrap">
            <ControlsPanel
              @status="p => onTabToast({ text: p?.msg, kind: p?.kind })"
              @open-vanilla="openVanillaOptions"
            />
          </div>
          <RaceToolsTab
            v-else-if="activeTab === 'race'"
            key="race"
            :nohesi="nohesi"
            @toast="onTabToast"
          />
        </Transition>
      </main>

      <!-- Minimalist Footer (44px) -->
      <footer class="nh-footer">
        <div class="nh-footer-status nh-num">
          <span class="nh-live-dot" aria-hidden="true" />
          <span>{{ nohesi.perf.fps || "--" }} FPS</span>
          <span class="nh-dot-sep">·</span>
          <span>Tráfego: {{ nohesi.trafficActive ? nohesi.trafficCount : "OFF" }}</span>
          <span class="nh-dot-sep">·</span>
          <span>{{ currentPresetLabel }}</span>
          <template v-if="nohesi.isMultiplayer">
            <span class="nh-dot-sep">·</span>
            <span>Multiplayer</span>
          </template>
        </div>

        <div class="nh-footer-actions">
          <button
            type="button"
            class="nh-foot-btn nh-sfx-btn"
            :class="{ 'is-muted': !uiSfxEnabled }"
            title="Ativar ou silenciar micro-cliques sonoros dos menus NoHesi OS"
            @click="onToggleUiSfx"
          >
            {{ uiSfxEnabled ? "Som UI: ON" : "Som UI: OFF" }}
          </button>
          <button type="button" class="nh-foot-btn" @click="openBeamngOptions">
            Opções
          </button>
          <button
            type="button"
            class="nh-foot-btn"
            title="Abrir menu de pausa clássico do BeamNG (Controlos, HUD, Replay, Peças)"
            @click="openVanillaPause"
          >
            Pausa Clássica
          </button>
          <button type="button" class="nh-foot-btn" @click="openMainMenu">
            Menu Principal
          </button>
        </div>
      </footer>

      <!-- Auto-detected DualSense / G29 Prompt Bar -->
      <div v-if="inputMode !== 'keyboard'" class="nh-gp-bar" aria-hidden="true">
        <span class="nh-gp-device">
          <span class="nh-gp-device-dot" />
          {{ inputMode === "g29" ? "Logitech G29" : "DualSense" }}
        </span>
        <div class="nh-gp-hints">
          <span><kbd>D-Pad</kbd> Navegar</span>
          <span class="nh-dot-sep">·</span>
          <span><kbd>✕</kbd> Confirmar</span>
          <span class="nh-dot-sep">·</span>
          <span><kbd>○</kbd> Voltar</span>
          <span class="nh-dot-sep">·</span>
          <span><kbd>{{ inputMode === "g29" ? "L1/R1 · Patilhas" : "L1/R1" }}</kbd> Abas</span>
        </div>
      </div>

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
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"
import { inputMode, useGamepadNav } from "../shared/useGamepadNav.js"
import { playUiBack, playUiConfirm, playUiOpen, playUiTab, toggleUiSfx, uiSfxEnabled } from "../shared/uiSfx.js"
import NoHesiMap from "./NoHesiMap.vue"
import GarageTab from "../tabs/GarageTab.vue"
import WorldTab from "../tabs/WorldTab.vue"
import HudMirrorsTab from "../tabs/HudMirrorsTab.vue"
import VideoTab from "../tabs/VideoTab.vue"
import RaceToolsTab from "../tabs/RaceToolsTab.vue"
import ControlsPanel from "../components/ControlsPanel.vue"

const { events } = useBridge()

const NOHESI_UPDATE_THROTTLE_MS = 400
const STATIC_TABS = new Set(["map", "garage", "video", "controls"])

const TABS = [
  { id: "map", label: "Mapa" },
  { id: "garage", label: "Garagem" },
  { id: "world", label: "Mundo" },
  { id: "hud", label: "HUD & Espelhos" },
  { id: "video", label: "Vídeo" },
  { id: "controls", label: "Controlos" },
  { id: "race", label: "Corrida" },
]

const VALID_TAB_IDS = new Set(TABS.map(t => t.id))

const PRESET_LABELS = {
  chill_cruise: "Chill Cruise",
  nohesi_classic: "NoHesi Classic",
  insane_traffic: "Insane Traffic",
  wrong_way_chaos: "Wrong-Way Chaos",
}

const activeTab = ref("map")
const tabDirection = ref("next")
const tabSweepKey = ref(0)
const tabTransitionName = computed(() => (tabDirection.value === "prev" ? "nh-tab-prev" : "nh-tab-next"))
const shellRef = ref(null)
const isHubOpen = ref(true)
const garageTabRef = ref(null)
const tabsNavRef = ref(null)
const tabBtnRefs = new Map()
const tabIndicator = ref({ x: 0, w: 0, visible: false, animated: false })
let tabIndicatorRaf = null

const tabIndicatorStyle = computed(() => ({
  transform: `translate3d(${tabIndicator.value.x}px, 0, 0) scaleX(${tabIndicator.value.w})`,
}))

function setTabBtnRef(tabId, el) {
  if (el) {
    tabBtnRefs.set(tabId, el)
  } else {
    tabBtnRefs.delete(tabId)
  }
}

function updateTabIndicator(enableTransition = true) {
  const btn = tabBtnRefs.get(activeTab.value)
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
}

let toastTimer = null
let noHesiThrottleTimer = null
let lastNoHesiUpdateAt = 0
let pendingNoHesiPayload = null
let latestRawPayload = null
let closingHub = false

const currentPresetLabel = computed(() => PRESET_LABELS[nohesi.value.presetId] || nohesi.value.presetId)

function showToast(text, kind = "info") {
  toast.value = { visible: true, kind, text }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value.visible = false
    toastTimer = null
  }, 2400)
}

function onTabToast(payload) {
  if (!payload || !payload.text) return
  showToast(payload.text, payload.kind || "info")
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
    } else if (k in state) {
      state[k] = v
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

  const forceLists = options.forceLists === true
  if (data.spawnZones !== undefined && (forceLists || activeTab.value === "world")) {
    state.spawnZones = toLuaArray(data.spawnZones)
  }
  if (data.onlinePlayers !== undefined && (forceLists || activeTab.value === "world")) {
    state.onlinePlayers = toLuaArray(data.onlinePlayers)
  }
  if (data.leaderboard !== undefined && (forceLists || activeTab.value === "race")) {
    state.leaderboard = toLuaArray(data.leaderboard)
  }
  if (data.speedTraps !== undefined && (forceLists || activeTab.value === "race")) {
    state.speedTraps = data.speedTraps
  }
  if (data.duel && typeof data.duel === "object" && (forceLists || activeTab.value === "race")) {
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
  if (data.mirror && typeof data.mirror === "object" && (forceLists || activeTab.value === "hud")) {
    state.mirror = data.mirror
  }

  if (data.perf && typeof data.perf === "object") {
    state.perf.fps = Math.floor(Number(data.perf.fps) || 0)
    state.perf.boostTier = Math.floor(Number(data.perf.boostTier) || 0)
    if (!fieldLocks.perfProfile && typeof data.perf.perfProfile === "string" && data.perf.perfProfile) {
      state.perf.perfProfile = data.perf.perfProfile
    }
    if (typeof data.perf.resolvedProfile === "string" && data.perf.resolvedProfile) {
      state.perf.resolvedProfile = data.perf.resolvedProfile
    }
    state.perf.adaptiveFpsEnabled = data.perf.adaptiveFpsEnabled !== false
    if (!fieldLocks.targetFps && Number.isFinite(Number(data.perf.targetFps)) && Number(data.perf.targetFps) > 0) {
      state.perf.targetFps = Math.floor(Number(data.perf.targetFps))
    }
    state.perf.localMaxTraffic = Math.floor(Number(data.perf.localMaxTraffic) || 0)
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
  if (STATIC_TABS.has(activeTab.value)) {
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
      if (!pendingNoHesiPayload || STATIC_TABS.has(activeTab.value)) return
      const payload = pendingNoHesiPayload
      pendingNoHesiPayload = null
      lastNoHesiUpdateAt = Date.now()
      applyNoHesiPayload(payload)
    }, NOHESI_UPDATE_THROTTLE_MS - elapsed)
  }
}

function selectTab(tabId, { silent = false } = {}) {
  if (!VALID_TAB_IDS.has(tabId)) return
  const prevIdx = TABS.findIndex(t => t.id === activeTab.value)
  const nextIdx = TABS.findIndex(t => t.id === tabId)
  if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) {
    tabDirection.value = nextIdx > prevIdx ? "next" : "prev"
    tabSweepKey.value += 1
    if (!silent) playUiTab()
  }
  setCEFTyping(false)
  activeTab.value = tabId
  if (typeof nohesiOs.setActiveHubTab === "function") {
    nohesiOs.setActiveHubTab(tabId).catch(() => {})
  }
  nextTick(() => updateTabIndicator(true))
  if (!STATIC_TABS.has(tabId) && latestRawPayload) {
    lastNoHesiUpdateAt = Date.now()
    applyNoHesiPayload(latestRawPayload, { forceLists: true })
  }
}

function onToggleUiSfx() {
  const enabled = toggleUiSfx()
  showToast(enabled ? "Som tátil dos menus ativado." : "Som tátil dos menus silenciado.", "info")
}

function stepTab(delta) {
  const idx = TABS.findIndex(t => t.id === activeTab.value)
  const baseIdx = idx >= 0 ? idx : 0
  const nextIdx = (baseIdx + delta + TABS.length) % TABS.length
  selectTab(TABS[nextIdx].id)
}

function handleGamepadBack() {
  if (activeTab.value === "garage" && garageTabRef.value?.handleBackspace?.()) {
    return
  }
  closeHub()
}

function handleToggleMap() {
  selectTab("map")
}

useGamepadNav({
  rootRef: shellRef,
  activeTabRef: activeTab,
  isOpenRef: isHubOpen,
  onTabStep: stepTab,
  onBack: handleGamepadBack,
  onToggleMap: handleToggleMap,
})

function onSetTab(data) {
  const tabId = typeof data === "string" ? data : data?.tab
  if (tabId && VALID_TAB_IDS.has(tabId)) {
    selectTab(tabId)
  }
}

async function syncInitialHubTab() {
  try {
    if (typeof nohesiOs.consumePendingHubTab === "function") {
      const pending = await nohesiOs.consumePendingHubTab()
      const pendingId = typeof pending === "string" ? pending : pending?.tab
      if (pendingId && VALID_TAB_IDS.has(pendingId)) {
        selectTab(pendingId)
        return
      }
    }
  } catch (err) {
    // ignore
  }
  if (typeof nohesiOs.setActiveHubTab === "function") {
    nohesiOs.setActiveHubTab(activeTab.value).catch(() => {})
  }
}

async function closeHub() {
  if (closingHub) return
  closingHub = true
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
  setCEFTyping(false)
  try {
    await nohesiOs.openVanillaPause()
  } catch (err) {
    showToast("Não foi possível abrir a Pausa Clássica.", "error")
  }
}

async function openMainMenu() {
  setCEFTyping(false)
  try {
    await nohesiOs.openMainMenu()
  } catch (err) {
    // ignore
  }
}

async function openBeamngOptions() {
  setCEFTyping(false)
  try {
    await nohesiOs.openBeamngOptions()
  } catch (err) {
    // ignore
  }
}

async function openVanillaOptions() {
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
    if (activeTab.value === "garage" && garageTabRef.value?.handleBackspace?.()) {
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
  playUiOpen()
  events.on("NoHesiUpdate", onNoHesiUpdate)
  events.on("NoHesiSetTab", onSetTab)
  window.addEventListener("keydown", onKeyDown)
  window.addEventListener("resize", onWindowResize)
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
  if (tabIndicatorRaf !== null) {
    cancelAnimationFrame(tabIndicatorRaf)
    tabIndicatorRaf = null
  }
  tabBtnRefs.clear()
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
  background: rgba(7, 9, 12, 0.86);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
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
  width: min(1180px, 93vw);
  height: min(760px, 85vh);
  background: #0d1015;
  border: 1px solid rgba(255, 255, 255, 0.11);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #f4f6f8;
  font-family: "Segoe UI", "Inter", Roboto, Arial, sans-serif;
  animation: nh-shell-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both;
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
    transform: scale(0.985) translate3d(0, 6px, 0);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-header {
  height: 56px;
  flex-shrink: 0;
  background: #0b0e13;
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
  gap: 9px;
  flex-shrink: 0;
}

.nh-top-sweep {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 4;
  pointer-events: none;
  background: linear-gradient(90deg, rgba(225, 29, 72, 0) 0%, #e11d48 50%, rgba(255, 255, 255, 0.7) 100%);
  transform-origin: left center;
  animation: nh-top-sweep-in 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes nh-top-sweep-in {
  0% {
    opacity: 0.95;
    transform: scaleX(0);
  }
  65% {
    opacity: 0.85;
    transform: scaleX(1);
  }
  100% {
    opacity: 0.25;
    transform: scaleX(1);
  }
}

.nh-brand-bar {
  width: 2px;
  height: 18px;
  background: #e11d48;
  border-radius: 1px;
  animation: nh-brand-breathe 3.2s ease-in-out infinite;
}

@keyframes nh-brand-breathe {
  0%, 100% {
    opacity: 0.78;
    transform: scaleY(0.92);
  }
  50% {
    opacity: 1;
    transform: scaleY(1.06);
  }
}

.nh-brand-wordmark {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: #f4f6f8;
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
  color: #94a3b8;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.01em;
  padding: 0 12px;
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
  background: #e11d48;
  transform-origin: 0 50%;
  pointer-events: none;
  opacity: 0;
  will-change: transform;
}

.nh-tab-indicator.is-visible {
  opacity: 1;
}

.nh-tab-indicator.is-animated {
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease;
}

.nh-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-resume-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #090b0e;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-resume-btn:hover {
  background: #e2e8f0;
  border-color: #e2e8f0;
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

.nh-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 16px 20px 14px;
}

.nh-scroll-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}

/* Directional Tab Stage Transitions (144 FPS GPU-composited) */
.nh-tab-next-enter-active,
.nh-tab-prev-enter-active {
  transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 170ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-tab-next-leave-active,
.nh-tab-prev-leave-active {
  transition: opacity 105ms ease-in, transform 105ms ease-in;
}

.nh-tab-next-enter-from {
  opacity: 0;
  transform: translate3d(16px, 0, 0);
}

.nh-tab-next-leave-to {
  opacity: 0;
  transform: translate3d(-12px, 0, 0);
}

.nh-tab-prev-enter-from {
  opacity: 0;
  transform: translate3d(-16px, 0, 0);
}

.nh-tab-prev-leave-to {
  opacity: 0;
  transform: translate3d(12px, 0, 0);
}

/* Global AAA Motorsport Micro-Polish for All 7 Tabs (GPU-only, 0 FPS impact) */
.nh-shell :deep(.nh-card) {
  position: relative;
  transition: border-color 160ms ease, background-color 160ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-shell :deep(.nh-card:hover) {
  border-color: rgba(255, 255, 255, 0.16);
}

.nh-shell :deep(.nh-card-head h3) {
  letter-spacing: -0.01em;
}

.nh-shell :deep(button) {
  transition: transform 110ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms ease, background-color 140ms ease, color 140ms ease, opacity 140ms ease;
}

.nh-shell :deep(button:active:not(:disabled)) {
  transform: scale(0.975);
}

.nh-foot-btn.nh-sfx-btn.is-muted {
  color: #64748b;
  border-color: rgba(255, 255, 255, 0.05);
}

.nh-footer {
  height: 44px;
  flex-shrink: 0;
  background: #090b0e;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.nh-footer-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-live-dot {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10b981;
  flex-shrink: 0;
}

.nh-live-dot::after {
  content: "";
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  background: #10b981;
  opacity: 0;
  pointer-events: none;
  animation: nh-pulse-dot 2.1s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

@keyframes nh-pulse-dot {
  0% {
    opacity: 0.55;
    transform: scale(0.55);
  }
  70% {
    opacity: 0;
    transform: scale(1.65);
  }
  100% {
    opacity: 0;
    transform: scale(1.65);
  }
}

.nh-dot-sep {
  color: #334155;
}

.nh-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-foot-btn {
  padding: 5px 11px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: transparent;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 600;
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

.nh-toast {
  position: absolute;
  left: 50%;
  bottom: 56px;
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
}

.nh-toast-pop-enter-active {
  transition: opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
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
  border-left-color: #10b981;
}

.nh-toast.toast-warn {
  border-left-color: #f59e0b;
}

.nh-toast.toast-error {
  border-left-color: #e11d48;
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

.nh-gp-bar {
  height: 28px;
  flex-shrink: 0;
  background: #07090c;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 11px;
  color: #94a3b8;
}

.nh-gp-device {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: #f4f6f8;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.nh-gp-device-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #e11d48;
}

.nh-gp-hints {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.nh-gp-hints kbd {
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.07);
  color: #f4f6f8;
  margin-right: 3px;
}

.nh-shell :deep(.nh-gp-focus) {
  outline: 2px solid #e11d48;
  outline-offset: 2px;
  border-color: rgba(255, 255, 255, 0.72) !important;
}
</style>
