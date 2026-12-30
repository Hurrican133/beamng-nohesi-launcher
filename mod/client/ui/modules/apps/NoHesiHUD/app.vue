<template>
  <div
    class="nhp-root"
    :class="{ 'is-paused': !state.active, 'has-drawer': !!ui.drawer }"
  >
    <!-- Frameless Floating Motorsport Score Telemetry -->
    <div class="nhp-stage">
      <div class="nhp-score-row">
        <div class="nhp-side-stat nhp-side-left">
          <span class="nhp-stat-lbl">MELHOR</span>
          <span class="nhp-stat-val">{{ formatNumber(state.bestScore) }}</span>
        </div>

        <div class="nhp-hero-center">
          <span class="nhp-score-num">{{ formatNumber(state.score) }}</span>
          <span class="nhp-mult-tag" :class="multTierClass">{{ formatMult(state.multiplier) }}</span>
        </div>

        <div class="nhp-side-stat nhp-side-right">
          <span class="nhp-stat-lbl">PASSES</span>
          <span class="nhp-stat-val">{{ state.nearMisses }}</span>
        </div>
      </div>

      <!-- Razor-Thin Centered Combo Decay Bar -->
      <div class="nhp-combo-track">
        <div
          class="nhp-combo-fill"
          :class="multTierClass"
          :style="{ width: state.comboPct + '%' }"
        ></div>
      </div>

      <!-- Active Driving State Flags (Only when active!) -->
      <div v-if="state.isWrongWay || state.isSpeedDemon || !state.active" class="nhp-flags-row">
        <span v-if="!state.active" class="nhp-flag flag-muted">PAUSADO</span>
        <span v-if="state.isWrongWay" class="nhp-flag flag-warn">CONTRA-MÃO</span>
        <span v-if="state.isSpeedDemon" class="nhp-flag flag-crimson">SPEED DEMON</span>
      </div>

      <!-- Discreet Hover-Only Controls Strip (Zero clutter while driving!) -->
      <div class="nhp-hover-controls">
        <span class="nhp-hover-meta">
          <template v-if="state.perf.fps > 0">{{ state.perf.fps }} FPS</template>
          <template v-if="state.perf.boostTier > 0"> · BOOST N{{ state.perf.boostTier }}</template>
          <template v-if="state.trafficActive"> · {{ state.trafficCount }} TRÁFEGO</template>
        </span>
        <div class="nhp-hover-btns">
          <button
            type="button"
            class="nhp-micro-btn"
            :class="{ 'is-open': ui.drawer === 'lb' }"
            @click="toggleDrawer('lb')"
          >
            Ranking
          </button>
          <button
            type="button"
            class="nhp-micro-btn"
            :class="{ 'is-open': ui.drawer === 'menu' }"
            @click="toggleDrawer('menu')"
          >
            Controlo
          </button>
          <button
            type="button"
            class="nhp-micro-btn is-primary"
            @click="openHub"
          >
            NoHesi OS
          </button>
        </div>
      </div>
    </div>

    <!-- Clean Floating Event Callouts & Rival Delta (Hidden when a drawer is open) -->
    <div v-if="!ui.drawer" class="nhp-below-stack">
      <div v-if="toast.visible" class="nhp-callout" :class="'kind-' + toast.kind">
        <span class="nhp-callout-label">{{ toast.label }}</span>
        <span v-if="toast.points > 0" class="nhp-callout-pts">+{{ formatNumber(toast.points) }}</span>
      </div>
      <div v-if="state.rivalDelta && state.rivalDelta.gap > 0" class="nhp-rival-line">
        A <strong>{{ formatNumber(state.rivalDelta.gap) }}</strong> pts de <strong>{{ state.rivalDelta.targetName }}</strong>
      </div>
    </div>

    <!-- Collapsible Drawer 1: Top 5 Leaderboard -->
    <div v-if="ui.drawer === 'lb'" class="nhp-drawer">
      <div class="nhp-drawer-head">
        <span>TOP 5 RANKING</span>
        <span>{{ state.isMultiplayer ? "ONLINE" : "SOLO" }} · SLOT #{{ state.spawnSlot + 1 }}</span>
      </div>
      <div v-if="topLeaderboard.length > 0" class="nhp-lb-list">
        <div v-for="(entry, idx) in topLeaderboard" :key="idx" class="nhp-lb-row">
          <div class="nhp-lb-left">
            <span class="nhp-lb-rank">{{ idx + 1 }}</span>
            <span class="nhp-lb-name">{{ entry.name }}</span>
          </div>
          <div class="nhp-lb-right">
            <span class="nhp-lb-nm">{{ entry.nearMisses || 0 }} NM</span>
            <span class="nhp-lb-mult">{{ formatMult(entry.multiplier) }}</span>
            <span class="nhp-lb-score">{{ formatNumber(entry.bestScore || entry.score) }}</span>
          </div>
        </div>
      </div>
      <div v-else class="nhp-empty-lb">
        <div><span>NEAR MISS</span><strong>{{ state.nearMisses }}</strong></div>
        <div><span>CLOSE CALL</span><strong>{{ state.closeCalls }}</strong></div>
        <div><span>TRÁFEGO</span><strong>{{ state.trafficActive ? state.trafficCount : "OFF" }}</strong></div>
        <div><span>VEL. MÍN</span><strong>{{ state.minScoreSpeedKmh }} km/h</strong></div>
      </div>
    </div>

    <!-- Collapsible Drawer 2: Painel Rápido Carbono -->
    <div v-if="ui.drawer === 'menu'" class="nhp-drawer">
      <div class="nhp-menu-grid">
        <div class="nhp-menu-row">
          <span class="nhp-row-tag">PRESET</span>
          <button
            v-for="p in presets"
            :key="p.id"
            type="button"
            class="nhp-btn nhp-btn-flex"
            :class="{ 'is-active': state.presetId === p.id }"
            @click="applyPreset(p.id)"
          >
            {{ p.label }}
          </button>
        </div>

        <div class="nhp-menu-row">
          <span class="nhp-row-tag">TRÁFEGO</span>
          <div class="nhp-stepper">
            <button type="button" class="nhp-step-btn" @click="adjustTrafficCount(-2)">-</button>
            <span class="nhp-stepper-val">{{ state.configuredTrafficCount }} car</span>
            <button type="button" class="nhp-step-btn" @click="adjustTrafficCount(2)">+</button>
          </div>
          <div class="nhp-stepper">
            <button type="button" class="nhp-step-btn" @click="adjustTrafficSpeed(-10)">-</button>
            <span class="nhp-stepper-val">{{ state.trafficSpeedKmh }} kmh</span>
            <button type="button" class="nhp-step-btn" @click="adjustTrafficSpeed(10)">+</button>
          </div>
          <button type="button" class="nhp-btn is-active nhp-btn-flex" @click="spawnTraffic">Gerar</button>
          <button type="button" class="nhp-btn is-danger" @click="clearTraffic">Limpar</button>
          <button type="button" class="nhp-btn" @click="resetRun">Reset</button>
        </div>

        <div class="nhp-menu-row">
          <span class="nhp-row-tag">SPAWNS</span>
          <div class="nhp-spawn-picker">
            <button
              type="button"
              class="nhp-step-btn"
              :disabled="state.spawnZones.length <= 1"
              title="Spawn anterior"
              @click="cycleHudSpawn(-1)"
            >
              ‹
            </button>
            <button
              type="button"
              class="nhp-spawn-trigger"
              :class="{ 'is-open': ui.spawnMenuOpen }"
              :disabled="state.spawnZones.length === 0"
              @click="ui.spawnMenuOpen = !ui.spawnMenuOpen"
            >
              <span class="nhp-spawn-label">{{ selectedHudSpawnName }}</span>
              <span class="nhp-spawn-caret">▾</span>
            </button>
            <button
              type="button"
              class="nhp-step-btn"
              :disabled="state.spawnZones.length <= 1"
              title="Próximo spawn"
              @click="cycleHudSpawn(1)"
            >
              ›
            </button>

            <div v-if="ui.spawnMenuOpen && state.spawnZones.length > 0" class="nhp-spawn-menu">
              <button
                v-for="z in state.spawnZones"
                :key="z.id"
                type="button"
                class="nhp-spawn-opt"
                :class="{ 'is-active': ui.selectedSpawnId === z.id }"
                @click="selectHudSpawn(z.id)"
              >
                {{ z.name }}
              </button>
            </div>
          </div>
          <button type="button" class="nhp-btn" @click="teleportToSpawn">Ir</button>
          <input
            v-model="ui.newSpawnName"
            type="text"
            class="nhp-input"
            placeholder="Nome spawn..."
            maxlength="32"
            @focus="setTyping(true)"
            @blur="setTyping(false)"
          />
          <button type="button" class="nhp-btn" @click="saveCurrentSpawn">Guardar</button>
          <button type="button" class="nhp-btn" @click="respawnStarterCar">Carro</button>
        </div>

        <div class="nhp-menu-row">
          <span class="nhp-row-tag">PERF PC</span>
          <button
            type="button"
            class="nhp-btn"
            :class="{ 'is-active': state.perf.adaptiveFpsEnabled }"
            @click="toggleAdaptiveFps"
          >
            Auto-FPS: {{ state.perf.adaptiveFpsEnabled ? "ON" : "OFF" }}
          </button>
          <button
            v-for="c in trafficCaps"
            :key="c.val"
            type="button"
            class="nhp-btn"
            :class="{ 'is-active': state.perf.localMaxTraffic === c.val }"
            @click="setLocalTrafficCap(c.val)"
          >
            {{ c.label }}
          </button>
          <button type="button" class="nhp-btn is-danger nhp-btn-flex" @click="restoreOriginalGraphics">Restaurar</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive } from "vue"
import { useBridge } from "@/bridge"

const { api, events } = useBridge()

let toastTimer = null
let initTimer = null
let lastEventKey = null
let lastServerZoneId = ""

const state = reactive({
  active: true,
  score: 0,
  bestScore: 0,
  multiplier: 1.0,
  comboTimer: 0,
  comboDuration: 5.0,
  comboRatio: 0,
  comboPct: 0,
  speedKmh: 0,
  minScoreSpeedKmh: 80,
  nearMisses: 0,
  closeCalls: 0,
  isWrongWay: false,
  isSpeedDemon: false,
  trafficActive: false,
  trafficCount: 0,
  configuredTrafficCount: 12,
  trafficSpeedKmh: 110,
  presetId: "nohesi_classic",
  starterVehicleEnabled: true,
  starterVehicleModel: "etkc",
  spawnSlot: 0,
  spawnZones: [],
  activeSpawnZoneId: "default",
  isMultiplayer: false,
  lastEvent: null,
  leaderboard: [],
  rivalDelta: null,
  perf: {
    fps: 0,
    boostTier: 0,
    adaptiveFpsEnabled: true,
    targetFps: 40,
    localMaxTraffic: 0,
    forceSimpleTraffic: false,
    lightHudMode: false,
    hasBackup: false,
  },
  statusMessage: "",
})

const ui = reactive({
  drawer: null,
  selectedSpawnId: "default",
  spawnMenuOpen: false,
  newSpawnName: "",
})

const toast = reactive({
  visible: false,
  kind: "info",
  label: "",
  points: 0,
})

const presets = [
  { id: "chill_cruise", label: "Chill" },
  { id: "nohesi_classic", label: "Classic" },
  { id: "insane_traffic", label: "Insano" },
  { id: "wrong_way_chaos", label: "Chaos" },
]

const trafficCaps = [
  { val: 0, label: "Auto" },
  { val: 6, label: "6" },
  { val: 8, label: "8" },
  { val: 12, label: "12" },
]

const topLeaderboard = computed(() => state.leaderboard.slice(0, 5))

const selectedHudSpawnName = computed(() => {
  const found = state.spawnZones.find((z) => z.id === ui.selectedSpawnId)
  if (found && found.name) return found.name
  if (state.spawnZones.length > 0 && state.spawnZones[0].name) return state.spawnZones[0].name
  return "Default"
})

function selectHudSpawn(id) {
  ui.selectedSpawnId = id || "default"
  ui.spawnMenuOpen = false
}

function cycleHudSpawn(delta) {
  const list = state.spawnZones
  if (!list || list.length <= 1) return
  const curIdx = Math.max(0, list.findIndex((z) => z.id === ui.selectedSpawnId))
  const nextIdx = (curIdx + delta + list.length) % list.length
  ui.selectedSpawnId = list[nextIdx].id || "default"
}

const multTierClass = computed(() => {
  const m = Number(state.multiplier) || 1.0
  if (m >= 8.0) return "tier-max"
  if (m >= 5.5) return "tier-crimson"
  if (m >= 3.0) return "tier-amber"
  return "tier-base"
})

function formatNumber(num) {
  const n = Math.floor(Number(num) || 0)
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function formatMult(m) {
  let val = Number(m)
  if (!Number.isFinite(val) || val < 1) val = 1.0
  return "×" + val.toFixed(1)
}

function escapeLuaStr(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "")
    .replace(/\n/g, " ")
}

function normalizeList(raw) {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === "object") return Object.values(raw)
  return []
}

function setTyping(active) {
  api.engineLua(`if setCEFTyping then setCEFTyping(${active ? "true" : "false"}) end`)
}

function runLua(expr) {
  api.engineLua(`if extensions.nohesi_main then ${expr} end`)
}

function showToast(ev) {
  if (!ev || !ev.label) return
  toast.kind = ev.kind || "info"
  toast.label = ev.label
  toast.points = Math.floor(Number(ev.points) || 0)
  toast.visible = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.visible = false
    toastTimer = null
  }, 2200)
}

function toggleDrawer(name) {
  if (ui.drawer === "menu") setTyping(false)
  ui.spawnMenuOpen = false
  ui.drawer = ui.drawer === name ? null : name
}

function openHub() {
  setTyping(false)
  api.engineLua("if extensions.nohesi_os and extensions.nohesi_os.openHub then extensions.nohesi_os.openHub() end")
}

function applyPreset(presetId) {
  runLua(`extensions.nohesi_main.applyPreset("${escapeLuaStr(presetId)}")`)
}

function adjustTrafficCount(delta) {
  runLua(`extensions.nohesi_main.adjustTrafficCount(${parseInt(delta, 10) || 0})`)
}

function adjustTrafficSpeed(delta) {
  runLua(`extensions.nohesi_main.adjustTrafficSpeed(${parseInt(delta, 10) || 0})`)
}

function spawnTraffic() {
  runLua("extensions.nohesi_main.spawnTraffic()")
}

function clearTraffic() {
  runLua("extensions.nohesi_main.clearTraffic()")
}

function resetRun() {
  runLua("extensions.nohesi_main.resetRun()")
}

function teleportToSpawn() {
  const id = ui.selectedSpawnId || state.activeSpawnZoneId || "default"
  runLua(`extensions.nohesi_main.teleportToSpawn("${escapeLuaStr(id)}")`)
}

function saveCurrentSpawn() {
  const name = String(ui.newSpawnName || "").trim()
  runLua(`extensions.nohesi_main.saveCurrentSpawn("${escapeLuaStr(name)}")`)
  ui.newSpawnName = ""
}

function respawnStarterCar() {
  runLua("extensions.nohesi_main.respawnStarterCar()")
}

function toggleAdaptiveFps() {
  runLua("extensions.nohesi_main.toggleAdaptiveFps()")
}

function setLocalTrafficCap(capVal) {
  runLua(`extensions.nohesi_main.setLocalTrafficCap(${parseInt(capVal, 10) || 0})`)
}

function restoreOriginalGraphics() {
  runLua("extensions.nohesi_main.restoreOriginalGraphics()")
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return

  state.active = data.active !== false
  state.score = Math.floor(Number(data.score) || 0)
  state.bestScore = Math.floor(Number(data.bestScore) || 0)
  state.multiplier = Number.isFinite(Number(data.multiplier)) ? Number(data.multiplier) : 1.0
  state.comboTimer = Number(data.comboTimer) || 0
  state.comboDuration = Number(data.comboDuration) || 5.0

  const ratio = Number(data.comboRatio)
  if (Number.isFinite(ratio)) {
    state.comboRatio = Math.max(0, Math.min(1, ratio))
    state.comboPct = Math.round(state.comboRatio * 100)
  } else {
    state.comboPct = Math.max(0, Math.min(100, Number(data.comboPct) || 0))
    state.comboRatio = state.comboPct / 100
  }

  state.speedKmh = Math.floor(Number(data.speedKmh) || 0)
  state.minScoreSpeedKmh = Math.floor(Number(data.minScoreSpeedKmh) || 80)
  state.nearMisses = Math.floor(Number(data.nearMisses) || 0)
  state.closeCalls = Math.floor(Number(data.closeCalls) || 0)
  state.isWrongWay = !!data.isWrongWay
  state.isSpeedDemon = !!data.isSpeedDemon
  state.trafficActive = !!data.trafficActive
  state.trafficCount = Math.floor(Number(data.trafficCount) || 0)
  state.configuredTrafficCount = Math.floor(Number(data.configuredTrafficCount) || 12)
  state.trafficSpeedKmh = Math.floor(Number(data.trafficSpeedKmh) || 110)
  state.presetId = data.presetId || "nohesi_classic"
  state.starterVehicleEnabled = data.starterVehicleEnabled !== false
  state.starterVehicleModel = data.starterVehicleModel || "etkc"
  state.spawnSlot = Math.floor(Number(data.spawnSlot) || 0)
  state.activeSpawnZoneId = data.activeSpawnZoneId || "default"
  state.isMultiplayer = !!data.isMultiplayer
  state.statusMessage = data.statusMessage || ""

  if (data.spawnZones !== undefined) {
    state.spawnZones = normalizeList(data.spawnZones)
  }

  if (state.activeSpawnZoneId && state.activeSpawnZoneId !== lastServerZoneId) {
    lastServerZoneId = state.activeSpawnZoneId
    ui.selectedSpawnId = state.activeSpawnZoneId
  }

  if (data.leaderboard !== undefined) {
    state.leaderboard = normalizeList(data.leaderboard)
  }

  state.rivalDelta = data.rivalDelta && typeof data.rivalDelta === "object" && data.rivalDelta.targetName
    ? data.rivalDelta
    : null

  if (data.perf && typeof data.perf === "object") {
    state.perf.fps = Math.floor(Number(data.perf.fps) || 0)
    state.perf.boostTier = Math.floor(Number(data.perf.boostTier) || 0)
    state.perf.adaptiveFpsEnabled = data.perf.adaptiveFpsEnabled !== false
    state.perf.targetFps = Math.floor(Number(data.perf.targetFps) || 40)
    state.perf.localMaxTraffic = Math.floor(Number(data.perf.localMaxTraffic) || 0)
    state.perf.forceSimpleTraffic = !!data.perf.forceSimpleTraffic
    state.perf.lightHudMode = !!data.perf.lightHudMode
    state.perf.hasBackup = !!data.perf.hasBackup
  }

  if (data.lastEvent && typeof data.lastEvent === "object") {
    const evKey = typeof data.lastEvent.seq === "number"
      ? `seq:${data.lastEvent.seq}`
      : typeof data.lastEvent.ts === "number" ? `ts:${data.lastEvent.ts}` : null
    if (evKey !== null && evKey !== lastEventKey) {
      lastEventKey = evKey
      state.lastEvent = data.lastEvent
      showToast(data.lastEvent)
    }
  }
}

onMounted(() => {
  events.on("NoHesiUpdate", onNoHesiUpdate)
  initTimer = setTimeout(() => {
    runLua("extensions.nohesi_main.requestState()")
  }, 150)
})

onUnmounted(() => {
  events.off("NoHesiUpdate", onNoHesiUpdate)
  setTyping(false)
  if (toastTimer) clearTimeout(toastTimer)
  if (initTimer) clearTimeout(initTimer)
})
</script>

<style scoped>
.nhp-root {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  color: #F4F6F8;
  user-select: none;
  background: transparent;
  pointer-events: none;
  overflow: visible;
}

@keyframes nhpCalloutIn {
  0% { transform: translateY(-4px); opacity: 0; }
  100% { transform: translateY(0); opacity: 1; }
}

/* Frameless Floating Motorsport Score Stage */
.nhp-stage {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 18px 6px 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  background: linear-gradient(
    90deg,
    rgba(9, 11, 14, 0) 0%,
    rgba(9, 11, 14, 0.72) 18%,
    rgba(9, 11, 14, 0.72) 82%,
    rgba(9, 11, 14, 0) 100%
  );
  pointer-events: auto;
  flex-shrink: 0;
}

.nhp-score-row {
  width: 100%;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 14px;
}

.nhp-side-stat {
  display: flex;
  flex-direction: column;
  gap: 1px;
  font-variant-numeric: tabular-nums;
}

.nhp-side-left {
  align-items: flex-end;
  text-align: right;
  padding-right: 4px;
}

.nhp-side-right {
  align-items: flex-start;
  text-align: left;
  padding-left: 4px;
}

.nhp-stat-lbl {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: rgba(203, 213, 225, 0.65);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
}

.nhp-stat-val {
  font-size: 14px;
  font-weight: 700;
  font-family: Consolas, 'Courier New', monospace;
  color: #E2E8F0;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
}

.nhp-hero-center {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.nhp-score-num {
  font-size: 40px;
  line-height: 0.95;
  font-weight: 900;
  letter-spacing: -1px;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.9);
}

.nhp-root.is-paused .nhp-score-num {
  opacity: 0.55;
}

/* Crisp Skewed Motorsport Multiplier Badge */
.nhp-mult-tag {
  padding: 3px 9px;
  border-radius: 3px;
  transform: skewX(-10deg);
  font-size: 17px;
  line-height: 1.05;
  font-weight: 900;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.nhp-mult-tag.tier-base {
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #FFFFFF;
}

.nhp-mult-tag.tier-amber {
  background: #F59E0B;
  border: 1px solid #FCD34D;
  color: #090B0E;
}

.nhp-mult-tag.tier-crimson {
  background: #E11D48;
  border: 1px solid #FB7185;
  color: #FFFFFF;
}

.nhp-mult-tag.tier-max {
  background: #FFFFFF;
  border: 1px solid #FFFFFF;
  color: #E11D48;
}

/* Razor-Thin Centered Combo Bar */
.nhp-combo-track {
  width: 280px;
  height: 3px;
  margin-top: 7px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.nhp-combo-fill {
  height: 100%;
  background: #F8FAFC;
  transition: width 0.08s linear, background-color 0.14s ease;
}

.nhp-combo-fill.tier-amber {
  background: #F59E0B;
}

.nhp-combo-fill.tier-crimson,
.nhp-combo-fill.tier-max {
  background: #E11D48;
}

/* Active Flags */
.nhp-flags-row {
  margin-top: 5px;
  display: flex;
  gap: 6px;
}

.nhp-flag {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.14em;
  padding: 2px 8px;
  border-radius: 2px;
  text-transform: uppercase;
}

.nhp-flag.flag-warn {
  background: #F59E0B;
  color: #090B0E;
}

.nhp-flag.flag-crimson {
  background: #E11D48;
  color: #FFFFFF;
}

.nhp-flag.flag-muted {
  background: rgba(15, 18, 24, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #94A3B8;
}

/* Hover-Only Discreet Controls Strip */
.nhp-hover-controls {
  width: 100%;
  max-width: 440px;
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  opacity: 0;
  max-height: 0;
  overflow: hidden;
  pointer-events: none;
  transition: opacity 0.16s ease, max-height 0.16s ease;
}

.nhp-root:hover .nhp-hover-controls,
.nhp-root.has-drawer .nhp-hover-controls {
  opacity: 1;
  max-height: 30px;
  pointer-events: auto;
}

.nhp-hover-meta {
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.08em;
  font-family: Consolas, 'Courier New', monospace;
  color: #94A3B8;
  white-space: nowrap;
}

.nhp-hover-btns {
  display: flex;
  align-items: center;
  gap: 5px;
}

.nhp-micro-btn {
  height: 20px;
  padding: 0 8px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(15, 18, 24, 0.9);
  color: #CBD5E1;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.nhp-micro-btn:hover {
  border-color: rgba(255, 255, 255, 0.45);
  color: #FFFFFF;
}

.nhp-micro-btn.is-open {
  background: #1E2430;
  border-color: #FFFFFF;
  color: #FFFFFF;
}

.nhp-micro-btn.is-primary {
  background: #FFFFFF;
  border-color: #FFFFFF;
  color: #090B0E;
}

.nhp-micro-btn.is-primary:hover {
  background: #E2E8F0;
}

/* Floating Callouts & Rival Line */
.nhp-below-stack {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  pointer-events: none;
}

.nhp-callout {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  border-radius: 3px;
  background: rgba(9, 11, 14, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-left: 3px solid #F8FAFC;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
  animation: nhpCalloutIn 0.14s ease-out;
}

.nhp-callout.kind-close_call,
.nhp-callout.kind-crash,
.nhp-callout.kind-speed_demon {
  border-left-color: #E11D48;
}

.nhp-callout.kind-wrong_way {
  border-left-color: #F59E0B;
}

.nhp-callout-label {
  color: #F8FAFC;
}

.nhp-callout-pts {
  font-family: Consolas, 'Courier New', monospace;
  color: #CBD5E1;
}

.nhp-callout.kind-close_call .nhp-callout-pts,
.nhp-callout.kind-speed_demon .nhp-callout-pts {
  color: #FB7185;
}

.nhp-rival-line {
  font-size: 10px;
  font-weight: 600;
  color: #CBD5E1;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
  font-variant-numeric: tabular-nums;
}

.nhp-rival-line strong {
  color: #FFFFFF;
}

/* Carbon Minimalista Drawers */
.nhp-drawer {
  width: 100%;
  box-sizing: border-box;
  margin-top: 6px;
  padding: 9px 12px;
  border-radius: 8px;
  pointer-events: auto;
  background: rgba(13, 16, 21, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.1);
  flex-shrink: 0;
}

.nhp-drawer-head {
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748B;
  margin-bottom: 6px;
  padding-bottom: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}

.nhp-lb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  line-height: 1.65;
  font-variant-numeric: tabular-nums;
}

.nhp-lb-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.nhp-lb-rank {
  width: 16px;
  font-weight: 800;
  color: #94A3B8;
  font-family: Consolas, 'Courier New', monospace;
}

.nhp-lb-name {
  color: #F4F6F8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
}

.nhp-lb-right {
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: Consolas, 'Courier New', monospace;
}

.nhp-lb-nm { color: #64748B; font-size: 10px; }
.nhp-lb-mult { color: #CBD5E1; font-size: 10px; font-weight: 700; }
.nhp-lb-score { color: #FFFFFF; font-weight: 800; }

.nhp-empty-lb {
  display: flex;
  justify-content: space-around;
  padding: 6px 0;
  font-size: 9.5px;
  letter-spacing: 0.08em;
  color: #64748B;
}

.nhp-empty-lb strong {
  display: block;
  font-size: 14px;
  color: #FFFFFF;
  font-family: Consolas, 'Courier New', monospace;
  text-align: center;
  margin-top: 2px;
}

.nhp-menu-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nhp-menu-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
}

.nhp-row-tag {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #64748B;
  min-width: 52px;
  flex-shrink: 0;
}

.nhp-btn {
  height: 22px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #141821;
  color: #CBD5E1;
  font-size: 9.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.nhp-btn:hover {
  border-color: rgba(255, 255, 255, 0.35);
  color: #FFFFFF;
}

.nhp-btn.is-active {
  background: #FFFFFF;
  border-color: #FFFFFF;
  color: #090B0E;
}

.nhp-btn.is-danger {
  border-color: rgba(225, 29, 72, 0.45);
  color: #FDA4AF;
}

.nhp-btn.is-danger:hover {
  background: #E11D48;
  border-color: #E11D48;
  color: #FFFFFF;
}

.nhp-btn-flex { flex: 1; }

.nhp-stepper {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: #090B0E;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  padding: 1px 3px;
}

.nhp-stepper-val {
  font-family: Consolas, 'Courier New', monospace;
  font-size: 10px;
  font-weight: 700;
  color: #F4F6F8;
  min-width: 44px;
  text-align: center;
}

.nhp-step-btn {
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #141821;
  color: #E2E8F0;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
}

.nhp-step-btn:hover {
  border-color: rgba(255, 255, 255, 0.45);
  color: #FFFFFF;
}

.nhp-spawn-picker {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 1.2;
  min-width: 130px;
  max-width: 190px;
}

.nhp-spawn-trigger {
  flex: 1;
  min-width: 0;
  height: 22px;
  padding: 0 6px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #090B0E;
  color: #F4F6F8;
  font-size: 9.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  cursor: pointer;
  outline: none;
}

.nhp-spawn-trigger:hover:not(:disabled),
.nhp-spawn-trigger.is-open {
  border-color: rgba(255, 255, 255, 0.4);
}

.nhp-spawn-label {
  flex: 1;
  min-width: 0;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nhp-spawn-caret {
  color: #94A3B8;
  flex-shrink: 0;
}

.nhp-spawn-menu {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  max-height: 150px;
  overflow-y: auto;
  padding: 3px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #0D1016;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.72);
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 90;
}

.nhp-spawn-opt {
  width: 100%;
  padding: 5px 7px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #CBD5E1;
  font-size: 9.5px;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.nhp-spawn-opt:hover {
  background: #171C26;
  color: #FFFFFF;
}

.nhp-spawn-opt.is-active {
  background: #FFFFFF;
  color: #090B0E;
}

.nhp-input {
  height: 22px;
  box-sizing: border-box;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #090B0E;
  color: #F4F6F8;
  font-size: 9.5px;
  padding: 0 6px;
  outline: none;
  width: 82px;
}

.nhp-input:focus {
  border-color: rgba(255, 255, 255, 0.45);
}
</style>
