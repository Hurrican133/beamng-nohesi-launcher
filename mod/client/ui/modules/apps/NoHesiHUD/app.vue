<template>
  <div class="nh2-root" :class="{ 'is-paused': !state.active }">
    <div class="nh2-bar">
      <div class="nh2-top-strip">
        <div class="nh2-badges-left">
          <span class="nh2-brand"><span class="nh2-dot"></span>NOHESI</span>
          <span class="nh2-pill nh2-pill-mode">{{ state.isMultiplayer ? "MP" : "SOLO" }}</span>
          <span v-if="state.isWrongWay" class="nh2-pill nh2-pill-wrongway">WRONG WAY</span>
          <span v-if="state.isSpeedDemon" class="nh2-pill nh2-pill-demon">SPEED DEMON</span>
          <span v-if="state.perf.boostTier === 1" class="nh2-pill nh2-pill-boost1">BOOST N1</span>
          <span v-if="state.perf.boostTier >= 2" class="nh2-pill nh2-pill-boost2">BOOST N2</span>
          <span v-if="state.perf.fps > 0" class="nh2-pill nh2-pill-fps">{{ state.perf.fps }} FPS</span>
        </div>
        <div class="nh2-drawer-toggles">
          <button type="button" class="nh2-toggle-pill is-hub" @click="openHub">HUB (F9)</button>
          <button type="button" class="nh2-toggle-pill" :class="{ 'is-open': ui.drawer === 'lb' }" @click="toggleDrawer('lb')">LB</button>
          <button type="button" class="nh2-toggle-pill" :class="{ 'is-open': ui.drawer === 'menu' }" @click="toggleDrawer('menu')">MENU</button>
        </div>
      </div>

      <div class="nh2-core-row">
        <div class="nh2-meta-col">
          <span class="nh2-meta-item">BEST<strong>{{ formatNumber(state.bestScore) }}</strong></span>
          <span class="nh2-meta-item">PASSES<strong>{{ state.nearMisses }} NM</strong></span>
        </div>

        <div class="nh2-score-center">
          <span class="nh2-score-val">{{ formatNumber(state.score) }}</span>
          <span class="nh2-mult-pill" :class="multTierClass">{{ formatMult(state.multiplier) }}</span>
        </div>

        <div class="nh2-speed-col">
          <span
            class="nh2-speed-num"
            :class="{
              'is-demon': state.speedKmh >= 200,
              'is-active': state.speedKmh >= state.minScoreSpeedKmh && state.speedKmh < 200,
            }"
          >{{ state.speedKmh }}</span>
          <span class="nh2-speed-unit">KM/H</span>
        </div>
      </div>

      <div class="nh2-combo-track">
        <div class="nh2-combo-fill" :style="{ width: state.comboPct + '%' }"></div>
      </div>
    </div>

    <div v-if="!ui.drawer" class="nh2-below-stack">
      <div v-if="toast.visible" class="nh2-popup" :class="'kind-' + toast.kind">
        <span>{{ toast.label }}</span>
        <span v-if="toast.points > 0"> +{{ formatNumber(toast.points) }}</span>
      </div>
      <div v-if="state.rivalDelta && state.rivalDelta.gap > 0" class="nh2-rival-pill">
        A <strong>{{ formatNumber(state.rivalDelta.gap) }} pts</strong> de passar <strong>{{ state.rivalDelta.targetName }}</strong>!
      </div>
    </div>

    <div v-if="ui.drawer === 'lb'" class="nh2-drawer">
      <div class="nh2-lb-head">
        <span>TOP 5 LEADERBOARD</span>
        <span>TRÁFEGO: {{ state.trafficActive ? state.trafficCount : "OFF" }} · SLOT #{{ state.spawnSlot + 1 }}</span>
      </div>
      <div v-if="topLeaderboard.length > 0">
        <div v-for="(entry, idx) in topLeaderboard" :key="idx" class="nh2-lb-row">
          <div class="nh2-lb-left">
            <span class="nh2-lb-rank">#{{ idx + 1 }}</span>
            <span class="nh2-lb-name">{{ entry.name }}</span>
          </div>
          <div class="nh2-lb-right">
            <span class="nh2-lb-nm">{{ entry.nearMisses || 0 }} NM</span>
            <span class="nh2-lb-mult">{{ formatMult(entry.multiplier) }}</span>
            <span class="nh2-lb-score">{{ formatNumber(entry.bestScore || entry.score) }}</span>
          </div>
        </div>
      </div>
      <div v-else class="nh2-empty-lb">
        <div><span>NEAR MISS</span><strong>{{ state.nearMisses }}</strong></div>
        <div><span>CLOSE CALL</span><strong>{{ state.closeCalls }}</strong></div>
        <div><span>TRÁFEGO</span><strong>{{ state.trafficActive ? state.trafficCount : "OFF" }}</strong></div>
        <div><span>VEL. MIN</span><strong>{{ state.minScoreSpeedKmh }} km/h</strong></div>
      </div>
    </div>

    <div v-if="ui.drawer === 'menu'" class="nh2-drawer">
      <div class="nh2-menu-grid">
        <div class="nh2-menu-row">
          <span class="nh2-row-tag">PRESET</span>
          <button
            v-for="p in presets"
            :key="p.id"
            type="button"
            class="nh2-btn nh2-btn-flex"
            :class="{ 'is-active': state.presetId === p.id }"
            @click="applyPreset(p.id)"
          >
            {{ p.label }}
          </button>
        </div>

        <div class="nh2-menu-row">
          <span class="nh2-row-tag">TRÁFEGO</span>
          <div class="nh2-stepper">
            <button type="button" class="nh2-step-btn" @click="adjustTrafficCount(-2)">-</button>
            <span class="nh2-stepper-val">{{ state.configuredTrafficCount }} car</span>
            <button type="button" class="nh2-step-btn" @click="adjustTrafficCount(2)">+</button>
          </div>
          <div class="nh2-stepper">
            <button type="button" class="nh2-step-btn" @click="adjustTrafficSpeed(-10)">-</button>
            <span class="nh2-stepper-val">{{ state.trafficSpeedKmh }} kmh</span>
            <button type="button" class="nh2-step-btn" @click="adjustTrafficSpeed(10)">+</button>
          </div>
          <button type="button" class="nh2-btn is-active nh2-btn-flex" @click="spawnTraffic">Tráfego</button>
          <button type="button" class="nh2-btn is-danger" @click="clearTraffic">Limpar</button>
          <button type="button" class="nh2-btn" @click="resetRun">Reset</button>
        </div>

        <div class="nh2-menu-row">
          <span class="nh2-row-tag">SPAWNS</span>
          <select v-model="ui.selectedSpawnId" class="nh2-select">
            <option v-for="z in state.spawnZones" :key="z.id" :value="z.id">{{ z.name }}</option>
            <option v-if="state.spawnZones.length === 0" value="default">Default</option>
          </select>
          <button type="button" class="nh2-btn is-violet" @click="teleportToSpawn">Teleportar</button>
          <input
            v-model="ui.newSpawnName"
            type="text"
            class="nh2-input"
            placeholder="Nome spawn..."
            maxlength="32"
            @focus="setTyping(true)"
            @blur="setTyping(false)"
          />
          <button type="button" class="nh2-btn" @click="saveCurrentSpawn">Guardar Aqui</button>
          <button type="button" class="nh2-btn is-active" title="Carregar carro da sala" @click="respawnStarterCar">Carro da Sala</button>
        </div>

        <div class="nh2-menu-row">
          <span class="nh2-row-tag">PERF PC</span>
          <button
            type="button"
            class="nh2-btn"
            :class="{ 'is-emerald': state.perf.adaptiveFpsEnabled }"
            @click="toggleAdaptiveFps"
          >
            Auto-FPS: {{ state.perf.adaptiveFpsEnabled ? "ON" : "OFF" }}
          </button>
          <button
            v-for="c in trafficCaps"
            :key="c.val"
            type="button"
            class="nh2-btn"
            :class="{ 'is-active': state.perf.localMaxTraffic === c.val }"
            @click="setLocalTrafficCap(c.val)"
          >
            {{ c.label }}
          </button>
          <button type="button" class="nh2-btn is-danger nh2-btn-flex" @click="restoreOriginalGraphics">Restaurar Gráficos</button>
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
let isTyping = false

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

const multTierClass = computed(() => {
  const m = Number(state.multiplier) || 1.0
  if (m >= 8.0) return "tier-crimson"
  if (m >= 6.0) return "tier-gold"
  if (m >= 3.0) return "tier-violet"
  return "tier-cyan"
})

function formatNumber(num) {
  const n = Math.floor(Number(num) || 0)
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function formatMult(m) {
  let val = Number(m)
  if (!Number.isFinite(val) || val < 1) val = 1.0
  return "x" + val.toFixed(1)
}

function escapeLuaStr(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "")
    .replace(/\n/g, " ")
}

function runLua(expr) {
  api.engineLua(`if extensions.nohesi_main then ${expr} end`)
}

function setTyping(active) {
  isTyping = !!active
  api.engineLua("if setCEFTyping then setCEFTyping(" + (active ? "true" : "false") + ") end")
}

function normalizeList(val) {
  if (Array.isArray(val)) return val
  if (val && typeof val === "object") return Object.values(val)
  return []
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
  }, 2300)
}

function toggleDrawer(name) {
  if (isTyping) setTyping(false)
  ui.drawer = ui.drawer === name ? null : name
}

function openHub() {
  if (isTyping) setTyping(false)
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

  state.spawnZones = normalizeList(data.spawnZones)

  if (state.activeSpawnZoneId && state.activeSpawnZoneId !== lastServerZoneId) {
    lastServerZoneId = state.activeSpawnZoneId
    ui.selectedSpawnId = state.activeSpawnZoneId
  }

  state.leaderboard = normalizeList(data.leaderboard)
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
  setTyping(false)
  events.off("NoHesiUpdate", onNoHesiUpdate)
  if (toastTimer) clearTimeout(toastTimer)
  if (initTimer) clearTimeout(initTimer)
})
</script>

<style scoped>
.nh2-root {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-family: 'Segoe UI', Roboto, Arial, sans-serif;
  color: #EDF3FF;
  user-select: none;
  background: transparent;
  pointer-events: none;
  overflow: visible;
}

@keyframes nh2PulseWarn {
  0%, 100% { box-shadow: 0 0 8px rgba(245, 158, 11, 0.45); opacity: 1; }
  50% { box-shadow: 0 0 18px rgba(255, 46, 85, 0.85); opacity: 0.82; }
}

@keyframes nh2CrimsonGlow {
  0%, 100% {
    box-shadow: 0 0 14px rgba(255, 46, 85, 0.55), inset 0 0 10px rgba(255, 46, 85, 0.25);
    transform: scale(1.03);
  }
  50% {
    box-shadow: 0 0 24px rgba(255, 46, 85, 0.92), inset 0 0 16px rgba(255, 46, 85, 0.4);
    transform: scale(1.07);
  }
}

@keyframes nh2PopupIn {
  0% { transform: translateY(-6px) scale(0.92); opacity: 0; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}

.nh2-bar {
  width: 100%;
  flex-shrink: 0;
  box-sizing: border-box;
  pointer-events: auto;
  border-radius: 11px;
  background: linear-gradient(180deg, rgba(8, 11, 18, 0.88) 0%, rgba(12, 16, 26, 0.84) 100%);
  border: 1px solid rgba(0, 229, 255, 0.28);
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.62), 0 0 18px rgba(168, 85, 247, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  overflow: hidden;
  position: relative;
}

.nh2-root.is-paused .nh2-bar {
  border-color: rgba(245, 158, 11, 0.5);
}

.nh2-top-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 10px 3px 10px;
  background: rgba(255, 255, 255, 0.025);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  gap: 6px;
}

.nh2-badges-left {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
}

.nh2-brand {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 1.5px;
  color: #00E5FF;
  text-shadow: 0 0 10px rgba(0, 229, 255, 0.55);
}

.nh2-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #00E5FF;
  box-shadow: 0 0 8px #00E5FF;
}

.nh2-root.is-paused .nh2-dot {
  background: #F59E0B;
  box-shadow: 0 0 8px #F59E0B;
}

.nh2-pill {
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.6px;
  padding: 1px 5px;
  border-radius: 4px;
  text-transform: uppercase;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.nh2-pill-mode {
  background: rgba(0, 229, 255, 0.14);
  border: 1px solid rgba(0, 229, 255, 0.35);
  color: #8CF5FF;
}

.nh2-pill-fps {
  background: rgba(148, 163, 184, 0.12);
  border: 1px solid rgba(148, 163, 184, 0.25);
  color: #CBD5E1;
  font-family: Consolas, 'Courier New', monospace;
}

.nh2-pill-boost1 {
  background: rgba(16, 185, 129, 0.18);
  border: 1px solid rgba(16, 185, 129, 0.6);
  color: #6EE7B7;
}

.nh2-pill-boost2 {
  background: rgba(245, 158, 11, 0.2);
  border: 1px solid rgba(245, 158, 11, 0.65);
  color: #FDE68A;
}

.nh2-pill-wrongway {
  background: rgba(245, 158, 11, 0.25);
  border: 1px solid #F59E0B;
  color: #FEF3C7;
  animation: nh2PulseWarn 0.85s ease-in-out infinite;
}

.nh2-pill-demon {
  background: linear-gradient(90deg, rgba(168, 85, 247, 0.35), rgba(255, 46, 85, 0.35));
  border: 1px solid rgba(255, 46, 85, 0.85);
  color: #FFE4EC;
  box-shadow: 0 0 10px rgba(168, 85, 247, 0.5);
}

.nh2-drawer-toggles {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.nh2-toggle-pill {
  height: 18px;
  padding: 0 7px;
  border-radius: 4px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(18, 24, 38, 0.85);
  color: #B8C7E0;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.7px;
  cursor: pointer;
  transition: all 0.14s ease;
}

.nh2-toggle-pill:hover {
  border-color: rgba(0, 229, 255, 0.65);
  color: #FFFFFF;
}

.nh2-toggle-pill.is-open {
  background: rgba(0, 229, 255, 0.2);
  border-color: #00E5FF;
  color: #00E5FF;
  box-shadow: 0 0 8px rgba(0, 229, 255, 0.3);
}

.nh2-toggle-pill.is-hub {
  background: linear-gradient(135deg, rgba(0, 229, 255, 0.28) 0%, rgba(168, 85, 247, 0.36) 100%);
  border-color: rgba(0, 229, 255, 0.85);
  color: #FFFFFF;
  text-shadow: 0 0 8px rgba(0, 229, 255, 0.8);
  box-shadow: 0 0 12px rgba(0, 229, 255, 0.38), 0 0 16px rgba(168, 85, 247, 0.28);
}

.nh2-toggle-pill.is-hub:hover {
  background: linear-gradient(135deg, rgba(0, 229, 255, 0.45) 0%, rgba(168, 85, 247, 0.52) 100%);
  border-color: #00E5FF;
  color: #FFFFFF;
  box-shadow: 0 0 16px rgba(0, 229, 255, 0.65), 0 0 22px rgba(168, 85, 247, 0.45);
}

.nh2-core-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 12px 6px 12px;
  gap: 10px;
}

.nh2-meta-col {
  display: flex;
  flex-direction: column;
  min-width: 96px;
  gap: 2px;
  font-variant-numeric: tabular-nums;
}

.nh2-meta-item {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.6px;
  color: #7E8FA9;
  text-transform: uppercase;
}

.nh2-meta-item strong {
  color: #E2ECFF;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 11px;
  margin-left: 4px;
}

.nh2-score-center {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}

.nh2-score-val {
  font-size: 32px;
  line-height: 1;
  font-weight: 900;
  letter-spacing: -0.5px;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  text-shadow: 0 0 18px rgba(0, 229, 255, 0.32);
}

.nh2-mult-pill {
  padding: 4px 11px;
  border-radius: 8px;
  font-size: 19px;
  line-height: 1.05;
  font-weight: 900;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  transition: all 0.16s ease;
}

.nh2-mult-pill.tier-cyan {
  color: #00E5FF;
  background: rgba(0, 229, 255, 0.13);
  border: 1px solid rgba(0, 229, 255, 0.6);
  box-shadow: 0 0 12px rgba(0, 229, 255, 0.25);
}

.nh2-mult-pill.tier-violet {
  color: #C084FC;
  background: rgba(168, 85, 247, 0.18);
  border: 1px solid rgba(168, 85, 247, 0.75);
  box-shadow: 0 0 15px rgba(168, 85, 247, 0.38);
}

.nh2-mult-pill.tier-gold {
  color: #FCD34D;
  background: rgba(251, 191, 36, 0.18);
  border: 1px solid rgba(251, 191, 36, 0.8);
  box-shadow: 0 0 16px rgba(251, 191, 36, 0.42);
}

.nh2-mult-pill.tier-crimson {
  color: #FF4772;
  background: rgba(255, 46, 85, 0.22);
  border: 1px solid #FF2E55;
  animation: nh2CrimsonGlow 1.0s ease-in-out infinite;
}

.nh2-speed-col {
  min-width: 84px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.nh2-speed-num {
  font-size: 22px;
  line-height: 1;
  font-weight: 900;
  font-family: Consolas, 'Courier New', monospace;
  color: #E2E8F0;
}

.nh2-speed-num.is-active {
  color: #00E5FF;
  text-shadow: 0 0 10px rgba(0, 229, 255, 0.45);
}

.nh2-speed-num.is-demon {
  color: #FF4772;
  text-shadow: 0 0 14px rgba(255, 46, 85, 0.65);
}

.nh2-speed-unit {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.9px;
  color: #7E8FA9;
  display: block;
}

.nh2-combo-track {
  width: 100%;
  height: 4px;
  background: rgba(255, 255, 255, 0.07);
  overflow: hidden;
}

.nh2-combo-fill {
  height: 100%;
  background: linear-gradient(90deg, #00E5FF 0%, #A855F7 55%, #FF2E55 100%);
  box-shadow: 0 0 10px rgba(0, 229, 255, 0.65);
  transition: width 0.08s linear;
}

.nh2-below-stack {
  margin-top: 5px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
}

.nh2-popup {
  padding: 4px 14px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 1px;
  text-transform: uppercase;
  white-space: nowrap;
  animation: nh2PopupIn 0.16s ease-out;
  font-variant-numeric: tabular-nums;
}

.nh2-popup.kind-near_miss {
  background: rgba(0, 229, 255, 0.22);
  border: 1px solid #00E5FF;
  color: #E0FCFF;
  box-shadow: 0 0 16px rgba(0, 229, 255, 0.45);
}

.nh2-popup.kind-close_call {
  background: rgba(255, 46, 85, 0.26);
  border: 1px solid #FF2E55;
  color: #FFE4EB;
  box-shadow: 0 0 18px rgba(255, 46, 85, 0.55);
}

.nh2-popup.kind-wrong_way {
  background: rgba(245, 158, 11, 0.28);
  border: 1px solid #F59E0B;
  color: #FEF3C7;
  box-shadow: 0 0 18px rgba(245, 158, 11, 0.55);
}

.nh2-popup.kind-thread_needle {
  background: rgba(168, 85, 247, 0.3);
  border: 1px solid #C084FC;
  color: #F5EBFF;
  box-shadow: 0 0 20px rgba(168, 85, 247, 0.65);
}

.nh2-popup.kind-speed_demon {
  background: linear-gradient(90deg, rgba(0, 229, 255, 0.28), rgba(168, 85, 247, 0.34));
  border: 1px solid #00E5FF;
  color: #FFFFFF;
  box-shadow: 0 0 20px rgba(0, 229, 255, 0.55);
}

.nh2-popup.kind-crash {
  background: rgba(239, 68, 68, 0.32);
  border: 1px solid #EF4444;
  color: #FEE2E2;
  box-shadow: 0 0 18px rgba(239, 68, 68, 0.6);
}

.nh2-popup.kind-info {
  background: rgba(15, 23, 42, 0.88);
  border: 1px solid rgba(148, 163, 184, 0.45);
  color: #E2E8F0;
}

.nh2-rival-pill {
  padding: 2px 12px;
  border-radius: 999px;
  background: rgba(8, 11, 18, 0.78);
  border: 1px solid rgba(168, 85, 247, 0.42);
  font-size: 10px;
  font-weight: 700;
  color: #DDD6FE;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.nh2-rival-pill strong {
  color: #00E5FF;
}

.nh2-drawer {
  width: 100%;
  flex-shrink: 0;
  box-sizing: border-box;
  margin-top: 5px;
  padding: 7px 10px;
  border-radius: 10px;
  pointer-events: auto;
  background: rgba(8, 11, 18, 0.90);
  border: 1px solid rgba(168, 85, 247, 0.34);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.65);
}

.nh2-lb-head {
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.9px;
  text-transform: uppercase;
  color: #7E8FA9;
  margin-bottom: 4px;
  padding-bottom: 3px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.nh2-lb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}

.nh2-lb-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.nh2-lb-rank {
  width: 18px;
  font-weight: 900;
  color: #00E5FF;
  font-family: Consolas, 'Courier New', monospace;
}

.nh2-lb-name {
  color: #E2ECFF;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 240px;
}

.nh2-lb-right {
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: Consolas, 'Courier New', monospace;
}

.nh2-lb-nm { color: #94A3B8; font-size: 10px; }
.nh2-lb-mult { color: #FCD34D; font-size: 10px; font-weight: 700; }
.nh2-lb-score { color: #FFFFFF; font-weight: 800; }

.nh2-empty-lb {
  display: flex;
  justify-content: space-around;
  padding: 6px 0;
  font-size: 10px;
  color: #94A3B8;
}

.nh2-empty-lb strong {
  display: block;
  font-size: 14px;
  color: #FFFFFF;
  font-family: Consolas, 'Courier New', monospace;
  text-align: center;
}

.nh2-menu-grid {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.nh2-menu-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
}

.nh2-row-tag {
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: #7E8FA9;
  min-width: 50px;
  flex-shrink: 0;
}

.nh2-btn {
  height: 22px;
  padding: 0 7px;
  border-radius: 5px;
  border: 1px solid rgba(71, 85, 105, 0.7);
  background: rgba(20, 27, 42, 0.92);
  color: #D8E4FA;
  font-size: 9.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.12s ease;
}

.nh2-btn:hover {
  border-color: rgba(0, 229, 255, 0.7);
  background: rgba(0, 229, 255, 0.16);
  color: #FFFFFF;
}

.nh2-btn.is-active {
  border-color: #00E5FF;
  background: rgba(0, 229, 255, 0.22);
  color: #00E5FF;
  box-shadow: 0 0 8px rgba(0, 229, 255, 0.25);
}

.nh2-btn.is-violet {
  border-color: rgba(168, 85, 247, 0.65);
  color: #D8B4FE;
}

.nh2-btn.is-emerald {
  border-color: rgba(16, 185, 129, 0.65);
  background: rgba(16, 185, 129, 0.16);
  color: #6EE7B7;
}

.nh2-btn.is-danger {
  border-color: rgba(255, 46, 85, 0.55);
  color: #FDA4AF;
}

.nh2-btn.is-danger:hover {
  background: rgba(255, 46, 85, 0.22);
  border-color: #FF2E55;
  color: #FFFFFF;
}

.nh2-btn-flex { flex: 1; }

.nh2-stepper {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: rgba(12, 16, 26, 0.9);
  border: 1px solid rgba(71, 85, 105, 0.55);
  border-radius: 5px;
  padding: 1px 3px;
}

.nh2-stepper-val {
  font-family: Consolas, 'Courier New', monospace;
  font-size: 10px;
  font-weight: 800;
  color: #FFFFFF;
  min-width: 44px;
  text-align: center;
}

.nh2-step-btn {
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 3px;
  border: 1px solid rgba(100, 116, 139, 0.5);
  background: rgba(30, 41, 59, 0.9);
  color: #E2E8F0;
  font-size: 11px;
  font-weight: 900;
  line-height: 1;
  cursor: pointer;
}

.nh2-step-btn:hover {
  border-color: #00E5FF;
  color: #00E5FF;
}

.nh2-select,
.nh2-input {
  height: 22px;
  box-sizing: border-box;
  border-radius: 5px;
  border: 1px solid rgba(71, 85, 105, 0.7);
  background: rgba(12, 16, 26, 0.95);
  color: #E2ECFF;
  font-size: 9.5px;
  padding: 0 5px;
  outline: none;
}

.nh2-select {
  flex: 1.2;
  min-width: 115px;
  max-width: 170px;
}

.nh2-input {
  width: 82px;
}

.nh2-select:focus,
.nh2-input:focus {
  border-color: #00E5FF;
}
</style>
