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
          <span ref="bestScoreRef" class="nhp-stat-val">0</span>
        </div>

        <div class="nhp-hero-center">
          <span ref="scoreNumRef" class="nhp-score-num">0</span>
          <span ref="multTagRef" class="nhp-mult-tag" :class="multTierClass">{{ formatMult(state.multiplier) }}</span>
        </div>

        <div class="nhp-side-stat nhp-side-right">
          <span class="nhp-stat-lbl">PASSES</span>
          <span class="nhp-stat-val">{{ state.nearMisses }}</span>
        </div>
      </div>

      <!-- Razor-Thin Centered GPU-Composited 144fps+ Combo Decay Bar -->
      <div class="nhp-combo-track">
        <div
          ref="comboFillRef"
          class="nhp-combo-fill"
          :class="multTierClass"
        ></div>
      </div>

      <!-- Active Driving State Flags (Only when active!) -->
      <div v-if="state.isWrongWay || state.isSpeedDemon || !state.active" class="nhp-flags-row">
        <span v-if="!state.active" class="nhp-flag flag-muted">PAUSADO</span>
        <span v-if="state.isWrongWay" class="nhp-flag flag-warn">CONTRA-MÃO</span>
        <span v-if="state.isSpeedDemon" class="nhp-flag flag-crimson">SPEED DEMON</span>
      </div>

      <!-- Discreet Hover-Only Controls Strip (Pure GPU opacity + translate3d reveal, zero layout shift) -->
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
      <Transition name="nhp-callout-tr">
        <div v-if="toast.visible" class="nhp-callout-wrap">
          <div ref="calloutRef" class="nhp-callout" :class="'kind-' + toast.kind">
            <span class="nhp-callout-label">{{ toast.label }}</span>
            <span v-if="toast.points > 0" class="nhp-callout-pts">+{{ formatNumber(toast.points) }}</span>
          </div>
        </div>
      </Transition>
      <div v-if="state.rivalDelta && state.rivalDelta.gap > 0" class="nhp-rival-line">
        A <strong>{{ formatNumber(state.rivalDelta.gap) }}</strong> pts de <strong>{{ state.rivalDelta.targetName }}</strong>
      </div>
    </div>

    <!-- Collapsible Drawers: Top 5 Leaderboard / Painel Rápido Carbono -->
    <Transition name="nhp-drawer-tr" mode="out-in">
      <div v-if="ui.drawer === 'lb'" key="lb" class="nhp-drawer">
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

      <div v-else-if="ui.drawer === 'menu'" key="menu" class="nhp-drawer">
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
            <div ref="spawnPickerRef" class="nhp-spawn-picker" @click.stop>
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
              @keydown.escape.stop.prevent="onSpawnInputEscape"
              @keydown.enter.prevent="onSpawnInputEnter"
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
    </Transition>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from "vue"
import { useBridge } from "@/bridge"

const { api, events } = useBridge()

// Direct DOM refs driven natively at 144–240+ FPS inside rAF
const scoreNumRef = ref(null)
const bestScoreRef = ref(null)
const multTagRef = ref(null)
const comboFillRef = ref(null)
const calloutRef = ref(null)
const spawnPickerRef = ref(null)

let toastTimer = null
let initTimer = null
let lastEventKey = null
let lastServerZoneId = ""

// Plain non-reactive 144fps+ animation state (zero per-frame Vue overhead)
let rafId = 0
let lastFrameTs = 0

let targetScore = 0
let displayedScore = 0
let lastRenderedScore = -1

let targetBestScore = 0
let displayedBestScore = 0
let lastRenderedBest = -1

let lastMultiplier = 1.0

let comboRatio = 0
let comboTarget = 0
let comboDuration = 5.0
let comboRefilling = false
let isHudPaused = false
let lastRenderedCombo = -1

// GPU spring micro-punch states (scale3d, zero layout shift)
let scoreScale = 1.0
let scoreScaleVel = 0.0
let scoreSpringActive = false

let multScale = 1.0
let multScaleVel = 0.0
let multSpringActive = false

let toastScale = 1.0
let toastScaleVel = 0.0
let toastSpringActive = false

const state = reactive({
  active: true,
  multiplier: 1.0,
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
    targetFps: 70,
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

function clamp(val, minVal, maxVal) {
  if (!Number.isFinite(val)) return minVal
  if (val < minVal) return minVal
  if (val > maxVal) return maxVal
  return val
}

function formatNumber(num) {
  const n = Math.floor(Number(num) || 0)
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function formatMult(m) {
  let val = Number(m)
  if (!Number.isFinite(val) || val < 1) val = 1.0
  return "×" + val.toFixed(1)
}

function serializeLuaStr(str) {
  const s = String(str ?? "")
  if (typeof api?.serializeToLua === "function") {
    return api.serializeToLua(s)
  }
  const escaped = s
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\x00-\x1f\x7f]/g, ch => "\\" + String(ch.charCodeAt(0)).padStart(3, "0"))
  return `"${escaped}"`
}

function normalizeList(raw) {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === "object") return Object.values(raw)
  return []
}

function setTyping(active) {
  if (typeof api?.engineLua !== "function") return
  api.engineLua(`if setCEFTyping then setCEFTyping(${active ? "true" : "false"}) end`)
}

function callMainMethod(methodName, serializedArgs = "") {
  if (typeof api?.engineLua !== "function") return
  const fnKey = serializeLuaStr(methodName)
  api.engineLua(
    `if type(extensions) == "table" and type(extensions.nohesi_main) == "table" and type(extensions.nohesi_main[${fnKey}]) == "function" then extensions.nohesi_main[${fnKey}](${serializedArgs}) end`
  )
}

function onSpawnInputEscape(event) {
  event?.target?.blur?.()
  setTyping(false)
}

function onSpawnInputEnter(event) {
  saveCurrentSpawn()
  event?.target?.blur?.()
  setTyping(false)
}

function onOutsideClick(event) {
  if (!ui.spawnMenuOpen) return
  if (spawnPickerRef.value && spawnPickerRef.value.contains(event?.target)) return
  ui.spawnMenuOpen = false
}

function showToast(ev) {
  if (!ev || !ev.label) return
  const wasVisible = toast.visible
  toast.kind = ev.kind || "info"
  toast.label = ev.label
  toast.points = Math.floor(Number(ev.points) || 0)
  toast.visible = true
  // Instant crisp GPU re-pop when a new callout replaces an active toast
  if (wasVisible) {
    toastScale = 1.085
    toastScaleVel = 0.0
    toastSpringActive = true
  }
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
  if (typeof api?.engineLua !== "function") return
  api.engineLua(
    `if type(extensions) == "table" and type(extensions.nohesi_os) == "table" and type(extensions.nohesi_os.openHub) == "function" then extensions.nohesi_os.openHub() end`
  )
}

function applyPreset(presetId) {
  callMainMethod("applyPreset", serializeLuaStr(presetId))
}

function adjustTrafficCount(delta) {
  callMainMethod("adjustTrafficCount", String(parseInt(delta, 10) || 0))
}

function adjustTrafficSpeed(delta) {
  callMainMethod("adjustTrafficSpeed", String(parseInt(delta, 10) || 0))
}

function spawnTraffic() {
  callMainMethod("spawnTraffic")
}

function clearTraffic() {
  callMainMethod("clearTraffic")
}

function resetRun() {
  callMainMethod("resetRun")
}

function teleportToSpawn() {
  const id = ui.selectedSpawnId || state.activeSpawnZoneId || "default"
  callMainMethod("teleportToSpawn", serializeLuaStr(id))
}

function saveCurrentSpawn() {
  const name = String(ui.newSpawnName || "").trim()
  callMainMethod("saveCurrentSpawn", serializeLuaStr(name))
  ui.newSpawnName = ""
}

function respawnStarterCar() {
  callMainMethod("respawnStarterCar")
}

function toggleAdaptiveFps() {
  callMainMethod("toggleAdaptiveFps")
}

function setLocalTrafficCap(capVal) {
  callMainMethod("setLocalTrafficCap", String(parseInt(capVal, 10) || 0))
}

function restoreOriginalGraphics() {
  callMainMethod("restoreOriginalGraphics")
}

// Native 144–240+ FPS animation loop (zero Vue reactivity cost per frame)
function renderHudFrame(now) {
  const ts = typeof now === "number" && Number.isFinite(now) ? now : performance.now()
  if (!lastFrameTs) lastFrameTs = ts
  const dt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000))
  lastFrameTs = ts

  // 1. Silky Rolling Score Counter (exponential ease k=16)
  const scoreDiff = targetScore - displayedScore
  if (Math.abs(scoreDiff) <= 0.5) {
    displayedScore = targetScore
  } else {
    displayedScore += scoreDiff * (1 - Math.exp(-16 * dt))
  }
  const intScore = Math.round(displayedScore)
  if (intScore !== lastRenderedScore) {
    lastRenderedScore = intScore
    if (scoreNumRef.value) scoreNumRef.value.textContent = formatNumber(intScore)
  }

  // Rolling PB counter in lockstep when beating Best Score
  const bestDiff = targetBestScore - displayedBestScore
  if (Math.abs(bestDiff) <= 0.5) {
    displayedBestScore = targetBestScore
  } else {
    displayedBestScore += bestDiff * (1 - Math.exp(-16 * dt))
  }
  const intBest = Math.round(displayedBestScore)
  if (intBest !== lastRenderedBest) {
    lastRenderedBest = intBest
    if (bestScoreRef.value) bestScoreRef.value.textContent = formatNumber(intBest)
  }

  // 2. True 144–240 FPS Continuous Combo Decay Bar (GPU scaleX, zero width mutation)
  if (!isHudPaused) {
    if (comboRefilling) {
      comboRatio += (comboTarget - comboRatio) * (1 - Math.exp(-26 * dt))
      if (Math.abs(comboTarget - comboRatio) < 0.004) {
        comboRatio = comboTarget
        comboRefilling = false
      }
    } else if (comboRatio > 0) {
      comboRatio = Math.max(0, comboRatio - dt / Math.max(0.5, comboDuration))
    }
  }
  const clampedCombo = clamp(comboRatio, 0, 1)
  if (comboFillRef.value && (Math.abs(clampedCombo - lastRenderedCombo) > 0.0002 || (clampedCombo === 0 && lastRenderedCombo !== 0))) {
    comboFillRef.value.style.transform = `scale3d(${clampedCombo.toFixed(4)}, 1, 1)`
    lastRenderedCombo = clampedCombo
  }

  // 3. GPU Impact Spring Micro-Punch on Score (scale3d, zero layout shift)
  if (scoreSpringActive && scoreNumRef.value) {
    const steps = dt > 0.016 ? 2 : 1
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      const accel = -420.0 * (scoreScale - 1.0) - 24.0 * scoreScaleVel
      scoreScaleVel += accel * h
      scoreScale += scoreScaleVel * h
    }
    scoreScale = clamp(scoreScale, 0.97, 1.14)
    if (Math.abs(scoreScale - 1.0) < 0.0004 && Math.abs(scoreScaleVel) < 0.005) {
      scoreScale = 1.0
      scoreScaleVel = 0.0
      scoreSpringActive = false
      scoreNumRef.value.style.transform = "scale3d(1, 1, 1)"
    } else {
      const sc = scoreScale.toFixed(4)
      scoreNumRef.value.style.transform = `scale3d(${sc}, ${sc}, 1)`
    }
  }

  // 4. GPU Impact Spring Micro-Punch on Multiplier Badge (preserves skewX(-10deg))
  if (multSpringActive && multTagRef.value) {
    const steps = dt > 0.016 ? 2 : 1
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      const accel = -380.0 * (multScale - 1.0) - 20.0 * multScaleVel
      multScaleVel += accel * h
      multScale += multScaleVel * h
    }
    multScale = clamp(multScale, 0.95, 1.24)
    if (Math.abs(multScale - 1.0) < 0.0004 && Math.abs(multScaleVel) < 0.005) {
      multScale = 1.0
      multScaleVel = 0.0
      multSpringActive = false
      multTagRef.value.style.transform = "skewX(-10deg) scale3d(1, 1, 1)"
    } else {
      const ms = multScale.toFixed(4)
      multTagRef.value.style.transform = `skewX(-10deg) scale3d(${ms}, ${ms}, 1)`
    }
  }

  // 5. GPU Micro-Pop on Consecutive Callout Toast Replacement
  if (toastSpringActive) {
    if (!calloutRef.value) {
      toastScale = 1.0
      toastScaleVel = 0.0
      toastSpringActive = false
    } else {
      const steps = dt > 0.016 ? 2 : 1
      const h = dt / steps
      for (let s = 0; s < steps; s++) {
        const accel = -420.0 * (toastScale - 1.0) - 24.0 * toastScaleVel
        toastScaleVel += accel * h
        toastScale += toastScaleVel * h
      }
      toastScale = clamp(toastScale, 0.97, 1.12)
      if (Math.abs(toastScale - 1.0) < 0.0004 && Math.abs(toastScaleVel) < 0.005) {
        toastScale = 1.0
        toastScaleVel = 0.0
        toastSpringActive = false
        calloutRef.value.style.transform = "scale3d(1, 1, 1)"
      } else {
        const ts = toastScale.toFixed(4)
        calloutRef.value.style.transform = `scale3d(${ts}, ${ts}, 1)`
      }
    }
  }

  rafId = requestAnimationFrame(renderHudFrame)
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return

  const isActive = data.active !== false
  state.active = isActive
  isHudPaused = !isActive

  // Score rolling target + instant snap on reset/crash + GPU micro-punch on gain
  const nextScore = Math.max(0, Math.floor(Number(data.score) || 0))
  if (nextScore === 0 || nextScore < targetScore) {
    targetScore = nextScore
    displayedScore = nextScore
    scoreScale = 1.0
    scoreScaleVel = 0.0
    scoreSpringActive = false
    if (scoreNumRef.value) scoreNumRef.value.style.transform = "scale3d(1, 1, 1)"
  } else if (nextScore > targetScore) {
    const delta = nextScore - targetScore
    targetScore = nextScore
    if (delta >= 220) {
      scoreScale = Math.max(scoreScale, 1.085)
      scoreScaleVel = Math.max(scoreScaleVel, 0.25)
      scoreSpringActive = true
    } else if (delta >= 35) {
      scoreScale = Math.max(scoreScale, 1.036)
      scoreSpringActive = true
    } else if (!scoreSpringActive) {
      scoreScale = 1.016
      scoreSpringActive = true
    }
  }

  // Best score rolling target (instant snap if reset/lower)
  const nextBest = Math.max(0, Math.floor(Number(data.bestScore) || 0))
  if (nextBest < targetBestScore || displayedBestScore === 0) {
    targetBestScore = nextBest
    displayedBestScore = nextBest
  } else {
    targetBestScore = nextBest
  }

  // Multiplier badge + GPU spring punch whenever multiplier climbs
  const nextMult = Number.isFinite(Number(data.multiplier)) ? Number(data.multiplier) : 1.0
  if (nextMult > lastMultiplier + 0.04) {
    multScale = Math.max(multScale, 1.16)
    multScaleVel = Math.max(multScaleVel, 0.35)
    multSpringActive = true
  }
  lastMultiplier = nextMult
  state.multiplier = nextMult

  // Continuous 144fps+ combo decay bar resync (zero visual stutter)
  const incomingDuration = Math.max(0.5, Number(data.comboDuration) || 5.0)
  comboDuration = incomingDuration

  const rawRatio = Number(data.comboRatio)
  const rawTimer = Number(data.comboTimer)
  let incomingRatio = 0
  if (Number.isFinite(rawRatio)) {
    incomingRatio = clamp(rawRatio, 0, 1)
  } else if (Number.isFinite(rawTimer) && incomingDuration > 0) {
    incomingRatio = clamp(rawTimer / incomingDuration, 0, 1)
  } else {
    incomingRatio = clamp((Number(data.comboPct) || 0) / 100, 0, 1)
  }

  if (incomingRatio <= 0.001) {
    comboRatio = 0
    comboTarget = 0
    comboRefilling = false
  } else if (incomingRatio > comboRatio + 0.03) {
    comboTarget = incomingRatio
    comboRefilling = true
  } else if (!comboRefilling) {
    // Gentle drift correction toward Lua's authoritative timer without visible jumps
    comboRatio = clamp(comboRatio + (incomingRatio - comboRatio) * 0.35, 0, 1)
  } else {
    comboTarget = incomingRatio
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
    state.perf.targetFps = Math.floor(Number(data.perf.targetFps) || 70)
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
  window.addEventListener("click", onOutsideClick)
  lastFrameTs = 0
  rafId = requestAnimationFrame(renderHudFrame)
  initTimer = setTimeout(() => {
    callMainMethod("requestState")
  }, 150)
})

onUnmounted(() => {
  events.off("NoHesiUpdate", onNoHesiUpdate)
  window.removeEventListener("click", onOutsideClick)
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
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

/* Frameless Floating Motorsport Score Stage */
.nhp-stage {
  position: relative;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 18px 8px 18px;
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
  display: inline-block;
  font-size: 40px;
  line-height: 0.95;
  font-weight: 900;
  letter-spacing: -1px;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.9);
  transform-origin: center center;
  transform: scale3d(1, 1, 1);
  will-change: transform;
}

.nhp-root.is-paused .nhp-score-num {
  opacity: 0.55;
}

/* Crisp Skewed Motorsport Multiplier Badge */
.nhp-mult-tag {
  display: inline-block;
  padding: 3px 9px;
  border-radius: 3px;
  transform-origin: center center;
  transform: skewX(-10deg) scale3d(1, 1, 1);
  will-change: transform;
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

/* Razor-Thin Centered 144fps+ GPU-Composited Combo Bar */
.nhp-combo-track {
  width: 280px;
  height: 3px;
  margin-top: 7px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
  contain: layout style paint;
}

.nhp-combo-fill {
  width: 100%;
  height: 100%;
  background: #F8FAFC;
  transform-origin: center center;
  transform: scale3d(0, 1, 1);
  will-change: transform;
  transition: background-color 0.14s ease;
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

/* Hover-Only Discreet Controls Strip (100% GPU opacity + translate3d, ZERO max-height reflow) */
.nhp-hover-controls {
  position: absolute;
  top: 100%;
  left: 50%;
  width: calc(100% - 36px);
  max-width: 440px;
  padding: 4px 10px 5px 10px;
  box-sizing: border-box;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 0 0 6px 6px;
  background: linear-gradient(
    90deg,
    rgba(9, 11, 14, 0.25) 0%,
    rgba(9, 11, 14, 0.86) 16%,
    rgba(9, 11, 14, 0.86) 84%,
    rgba(9, 11, 14, 0.25) 100%
  );
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  opacity: 0;
  transform: translate3d(-50%, -6px, 0);
  pointer-events: none;
  will-change: opacity, transform;
  transition: opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1), transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 20;
}

.nhp-root:hover .nhp-hover-controls,
.nhp-root.has-drawer .nhp-hover-controls {
  opacity: 1;
  transform: translate3d(-50%, 0, 0);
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

/* Floating Callouts & Rival Line (GPU-composited slide on hover + spring entrance/exit) */
.nhp-below-stack {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  pointer-events: none;
  transform: translate3d(0, 0, 0);
  will-change: transform;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.nhp-root:hover .nhp-below-stack {
  transform: translate3d(0, 30px, 0);
}

.nhp-callout-wrap {
  display: flex;
  justify-content: center;
  will-change: transform, opacity;
}

.nhp-callout-tr-enter-active {
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease-out;
}

.nhp-callout-tr-leave-active {
  transition: transform 0.18s cubic-bezier(0.4, 0, 1, 1), opacity 0.15s ease-in;
}

.nhp-callout-tr-enter-from {
  opacity: 0;
  transform: translate3d(0, -10px, 0) scale3d(0.92, 0.92, 1);
}

.nhp-callout-tr-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0) scale3d(0.95, 0.95, 1);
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
  transform: scale3d(1, 1, 1);
  will-change: transform;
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

/* Carbon Minimalista Drawers (GPU-composited entrance/exit) */
.nhp-drawer {
  width: 100%;
  box-sizing: border-box;
  margin-top: 34px;
  padding: 9px 12px;
  border-radius: 8px;
  pointer-events: auto;
  background: rgba(13, 16, 21, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.1);
  flex-shrink: 0;
  will-change: transform, opacity;
}

.nhp-drawer-tr-enter-active {
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease-out;
}

.nhp-drawer-tr-leave-active {
  transition: transform 0.14s cubic-bezier(0.4, 0, 1, 1), opacity 0.12s ease-in;
}

.nhp-drawer-tr-enter-from,
.nhp-drawer-tr-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0);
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
