<template>
  <div ref="rootRef" class="nhc-root">
    <!-- Frameless Floating Mini 2D Animated G-Meter (58x58px, pure GPU translate3d @ 144fps+) -->
    <div class="nhc-gmeter" aria-hidden="true">
      <div class="nhc-g-dial">
        <svg class="nhc-g-svg" viewBox="0 0 58 58" width="58" height="58">
          <circle cx="29" cy="29" r="24" class="nhc-g-bg" />
          <circle cx="29" cy="29" r="16" class="nhc-g-ring" />
          <circle cx="29" cy="29" r="8" class="nhc-g-ring" />
          <line x1="29" y1="5" x2="29" y2="53" class="nhc-g-axis" />
          <line x1="5" y1="29" x2="53" y2="29" class="nhc-g-axis" />
        </svg>
        <span ref="gDotRef" class="nhc-g-dot"></span>
      </div>
      <span ref="gValRef" class="nhc-g-val">0.0G</span>
    </div>

    <div class="nhc-cluster">
      <!-- Top Progressive Rising Taper 32-LED RPM Strip + Micro Italic Readout -->
      <div class="nhc-rpm-section">
        <div class="nhc-rpm-meta">
          <span class="nhc-rpm-readout"><span ref="rpmValRef">0</span> <em>RPM</em></span>
        </div>
        <div ref="ledStripRef" class="nhc-led-strip">
          <span
            v-for="seg in SEGMENT_ITEMS"
            :key="seg.idx"
            class="nhc-led zone-base"
            :style="{ height: seg.heightPx }"
          ></span>
        </div>
        <div class="nhc-rpm-ribbon-track">
          <div ref="rpmRibbonRef" class="nhc-rpm-ribbon-fill zone-base"></div>
        </div>
      </div>

      <!-- Center Hero Row: Slanted Gear Badge + Optimal SHIFT Badge + Massive Italic Speed + Vertical Pedals -->
      <div class="nhc-main-row">
        <div ref="gearBoxRef" class="nhc-gear-badge gear-neutral">
          <span ref="gearBgRef" class="nhc-gear-bg"></span>
          <span class="nhc-gear-cap">GEAR</span>
          <span ref="gearValRef" class="nhc-gear-val">N</span>
          <span ref="shiftBadgeRef" class="nhc-shift-badge">SHIFT</span>
        </div>

        <div class="nhc-speed-block">
          <span ref="speedValRef" class="nhc-speed-val">0</span>
          <div class="nhc-speed-unit-col">
            <span class="nhc-unit-accent"></span>
            <span class="nhc-speed-unit">{{ speedUnitLabel }}</span>
          </div>
        </div>

        <div class="nhc-pedals">
          <div ref="clutchColRef" class="nhc-pedal-col nhc-pedal-clutch is-idle">
            <div class="nhc-pedal-track">
              <div ref="clutchFillRef" class="nhc-pedal-fill nhc-fill-clt"></div>
            </div>
            <span class="nhc-pedal-lbl">C</span>
          </div>
          <div ref="brakeColRef" class="nhc-pedal-col nhc-pedal-brake">
            <div class="nhc-pedal-track">
              <div ref="brakeFillRef" class="nhc-pedal-fill nhc-fill-brk"></div>
            </div>
            <span class="nhc-pedal-lbl">B</span>
          </div>
          <div ref="throttleColRef" class="nhc-pedal-col nhc-pedal-throttle">
            <div class="nhc-pedal-track">
              <div ref="throttleFillRef" class="nhc-pedal-fill nhc-fill-thr"></div>
            </div>
            <span class="nhc-pedal-lbl">T</span>
          </div>
        </div>
      </div>

      <!-- Bottom Live Vehicle Telemetry Strip (Zero New Streams) -->
      <div class="nhc-telem-row">
        <span ref="sigLeftRef" class="nhc-sig nhc-sig-left">◀</span>
        <div class="nhc-ind-group">
          <span ref="indAbsRef" class="nhc-ind ind-amber">ABS</span>
          <span ref="indTcsRef" class="nhc-ind ind-amber">TCS</span>
          <span ref="indEscRef" class="nhc-ind ind-amber">ESC</span>
          <span ref="indHbRef" class="nhc-ind ind-crimson">HB</span>
          <span ref="indLightRef" class="nhc-ind ind-light">LIGHT</span>
        </div>
        <span ref="sigRightRef" class="nhc-sig nhc-sig-right">▶</span>
      </div>

      <!-- Conditional Skewed Turbo Boost Strip + Direct-DOM BOV / OVERBOOST Flash Pill -->
      <div v-if="hasTurbo" class="nhc-turbo-row">
        <div class="nhc-turbo-head">
          <span ref="turboLblRef" class="nhc-turbo-lbl">BOOST</span>
          <span ref="boostFlashRef" class="nhc-boost-pill"></span>
        </div>
        <div class="nhc-turbo-track">
          <div ref="turboFillRef" class="nhc-turbo-fill"></div>
        </div>
        <span ref="turboReadoutRef" class="nhc-turbo-val"><span ref="turboValRef">+0.00</span> <em>BAR</em></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { useStreams } from "@/services/events"

const { api, events } = useBridge()

const SEGMENT_COUNT = 32
const LED_MIN_HEIGHT_PX = 6
const LED_MAX_HEIGHT_PX = 15
const SEGMENT_ITEMS = Array.from({ length: SEGMENT_COUNT }, (_, i) => ({
  idx: i + 1,
  heightPx: (LED_MIN_HEIGHT_PX + ((LED_MAX_HEIGHT_PX - LED_MIN_HEIGHT_PX) * i) / (SEGMENT_COUNT - 1)).toFixed(2) + "px"
}))

const PSI_PER_BAR = 14.5038
const KPA_PER_BAR = 100.0
const GRAVITY_MS2 = 9.81
const G_METER_MAX_G = 1.5
const G_METER_RADIUS_PX = 24
const G_METER_HIGH_G = 0.85
const SHIFT_RPM_RATIO = 0.91
const OVERBOOST_RATIO = 0.85
const BOV_FLASH_MS = 380
const BOV_FALLBACK_WINDOW_MS = 180
const BOV_RECENT_WINDOW_MS = 450
const BOV_COOLDOWN_MS = 450
const BOV_HIST_LEN = 16
const METRIC_SPEED_MULT = 3.6
const IMPERIAL_SPEED_MULT = 2.23694
const HIGHSPEED_METRIC = 200
const HIGHSPEED_IMPERIAL = 124

// Minimal reactive state — ONLY updates on car swap or unit switch (structural DOM changes)
const HUD_SCALE_STORAGE_KEY = "nohesi_hud_scale"
const HUD_LAYOUT_STORAGE_KEY = "nohesi_hud_layout_v3"
const HUD_SCALE_MIN = 0.50
const HUD_SCALE_MAX = 2.00
const HUD_DEF_SPEEDO = { x: 89, y: 86, scale: 1.0 }
const VIEWPORT_EDGE_PAD = 10
const SPEEDO_BASE_W = 412
const SPEEDO_BASE_H = 158

function parseHudScale(raw) {
  const v = (raw && typeof raw === "object") ? raw.scale : raw
  const n = Number(v)
  if (!Number.isFinite(n)) return 1.0
  return clamp(n, HUD_SCALE_MIN, HUD_SCALE_MAX)
}

function normalizePercentLayout(raw) {
  if (!raw || typeof raw !== "object") return { ...HUD_DEF_SPEEDO }
  const x = Number(raw.x)
  const y = Number(raw.y)
  return {
    x: Number.isFinite(x) ? clamp(Math.round(x * 10) / 10, 2, 98) : HUD_DEF_SPEEDO.x,
    y: Number.isFinite(y) ? clamp(Math.round(y * 10) / 10, 2, 98) : HUD_DEF_SPEEDO.y,
    scale: parseHudScale(raw.scale ?? HUD_DEF_SPEEDO.scale),
  }
}

function readHudLayout() {
  try {
    const raw = window.localStorage?.getItem(HUD_LAYOUT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object" && parsed.speedo) {
        return normalizePercentLayout(parsed.speedo)
      }
    }
  } catch (_) {}
  return { ...HUD_DEF_SPEEDO }
}

const hudLayout = ref(readHudLayout())
const hasTurbo = ref(false)
const speedUnitLabel = ref("KM/H")

let cachedAppHost = null

function findAppHost(root) {
  if (!root) return null
  if (cachedAppHost && cachedAppHost.isConnected && cachedAppHost.contains(root)) {
    return cachedAppHost
  }
  const vw = window.innerWidth || 1920
  const vh = window.innerHeight || 1080
  let el = root
  let fallbackAbs = null
  while (el && el.parentElement && el.parentElement !== document.body && el.parentElement !== document.documentElement) {
    const p = el.parentElement
    const pRect = p.getBoundingClientRect?.()
    if (pRect && pRect.width >= vw * 0.85 && pRect.height >= vh * 0.85) {
      cachedAppHost = el
      return el
    }
    const cs = window.getComputedStyle?.(el)
    if (cs && cs.position === "absolute") {
      fallbackAbs = el
    }
    el = p
  }
  if (fallbackAbs) {
    cachedAppHost = fallbackAbs
  }
  return fallbackAbs
}

let layoutRetryTimers = []
let hostStyleObserver = null
let observedHost = null
let observerDebounceTimer = null
let resizeDebounceTimer = null
let isApplyingOuterLayout = false

function clearLayoutRetryTimers() {
  for (const id of layoutRetryTimers) clearTimeout(id)
  layoutRetryTimers = []
}

function disconnectHostObserver() {
  if (observerDebounceTimer !== null) {
    clearTimeout(observerDebounceTimer)
    observerDebounceTimer = null
  }
  if (hostStyleObserver) {
    hostStyleObserver.disconnect()
    hostStyleObserver = null
  }
  observedHost = null
}

function ensureHostObserver(host) {
  if (typeof MutationObserver !== "function" || !host) return
  if (observedHost === host && hostStyleObserver) return
  disconnectHostObserver()
  observedHost = host
  hostStyleObserver = new MutationObserver(() => {
    if (isApplyingOuterLayout) return
    if (observerDebounceTimer !== null) return
    observerDebounceTimer = setTimeout(() => {
      observerDebounceTimer = null
      if (!observedHost || !observedHost.isConnected) return
      applyOuterLayout(hudLayout.value)
    }, 60)
  })
  hostStyleObserver.observe(host, { attributes: true, attributeFilter: ["style"] })
}

function applyOuterLayout(layout) {
  const root = rootRef.value
  if (!root) return
  const l = layout || hudLayout.value
  const host = findAppHost(root)
  if (!host || !host.style) {
    root.style.transformOrigin = "left top"
    root.style.transform = `scale(${l.scale})`
    return
  }

  let node = root
  while (node && node !== host) {
    if (node.style && node.style.overflow !== "visible") {
      node.style.overflow = "visible"
    }
    node = node.parentElement
  }

  const vw = Math.max(320, window.innerWidth || 1920)
  const vh = Math.max(240, window.innerHeight || 1080)
  const rawW = Math.max(host.offsetWidth || 0, root.scrollWidth || 0, SPEEDO_BASE_W)
  const rawH = Math.max(host.offsetHeight || 0, root.scrollHeight || 0, SPEEDO_BASE_H)
  const scaledW = rawW * l.scale
  const scaledH = rawH * l.scale
  const maxLeft = Math.max(VIEWPORT_EDGE_PAD, vw - scaledW - VIEWPORT_EDGE_PAD)
  const maxTop = Math.max(VIEWPORT_EDGE_PAD, vh - scaledH - VIEWPORT_EDGE_PAD)
  const leftPx = Math.round(clamp((l.x / 100) * vw - scaledW * 0.5, VIEWPORT_EDGE_PAD, maxLeft))
  const topPx = Math.round(clamp((l.y / 100) * vh - scaledH * 0.5, VIEWPORT_EDGE_PAD, maxTop))

  const targetLeft = `${leftPx}px`
  const targetTop = `${topPx}px`
  const targetTransform = `scale(${l.scale})`

  ensureHostObserver(host)

  if (
    host.style.position === "absolute" &&
    host.style.left === targetLeft &&
    host.style.top === targetTop &&
    host.style.right === "auto" &&
    host.style.bottom === "auto" &&
    host.style.margin === "0px" &&
    host.style.overflow === "visible" &&
    host.style.zIndex === "25" &&
    host.style.transformOrigin === "left top" &&
    host.style.transform === targetTransform
  ) {
    return
  }

  isApplyingOuterLayout = true
  try {
    host.style.position = "absolute"
    host.style.left = targetLeft
    host.style.top = targetTop
    host.style.right = "auto"
    host.style.bottom = "auto"
    host.style.margin = "0px"
    host.style.overflow = "visible"
    host.style.zIndex = "25"
    host.style.transformOrigin = "left top"
    host.style.transform = targetTransform
    if (hostStyleObserver) hostStyleObserver.takeRecords()
  } finally {
    isApplyingOuterLayout = false
  }
}

function onWindowResize() {
  if (resizeDebounceTimer !== null) return
  resizeDebounceTimer = setTimeout(() => {
    resizeDebounceTimer = null
    applyOuterLayout(hudLayout.value)
  }, 50)
}

function onUiAppsChanged() {
  cachedAppHost = null
  disconnectHostObserver()
  hudLayout.value = readHudLayout()
  applyOuterLayout(hudLayout.value)
  clearLayoutRetryTimers()
  layoutRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyOuterLayout(hudLayout.value), ms))
}

function onHudLayoutEvent(ev) {
  const w = ev?.detail?.speedo
  hudLayout.value = w && typeof w === "object" ? normalizePercentLayout(w) : readHudLayout()
  applyOuterLayout(hudLayout.value)
}

function onHudScaleEvent(ev) {
  hudLayout.value = { ...hudLayout.value, scale: parseHudScale(ev?.detail) }
  applyOuterLayout(hudLayout.value)
}

function onHudScaleStorage(ev) {
  if (ev && ev.key && ev.key !== HUD_SCALE_STORAGE_KEY && ev.key !== HUD_LAYOUT_STORAGE_KEY) return
  hudLayout.value = readHudLayout()
  applyOuterLayout(hudLayout.value)
  clearLayoutRetryTimers()
  layoutRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyOuterLayout(hudLayout.value), ms))
}

// Speed unit state (metric KM/H vs imperial MPH)
let isImperial = false
let speedMultiplier = METRIC_SPEED_MULT
let lastRawSpeedMs = 0

// Direct DOM refs — driven natively at 144–240+ FPS inside rAF (zero per-frame Vue reactivity)
const rootRef = ref(null)
const gDotRef = ref(null)
const gValRef = ref(null)
const ledStripRef = ref(null)
const rpmRibbonRef = ref(null)
const rpmValRef = ref(null)
const gearBoxRef = ref(null)
const gearBgRef = ref(null)
const gearValRef = ref(null)
const shiftBadgeRef = ref(null)
const speedValRef = ref(null)
const clutchColRef = ref(null)
const clutchFillRef = ref(null)
const brakeColRef = ref(null)
const brakeFillRef = ref(null)
const throttleColRef = ref(null)
const throttleFillRef = ref(null)
const sigLeftRef = ref(null)
const sigRightRef = ref(null)
const indAbsRef = ref(null)
const indTcsRef = ref(null)
const indEscRef = ref(null)
const indHbRef = ref(null)
const indLightRef = ref(null)
const turboLblRef = ref(null)
const boostFlashRef = ref(null)
const turboFillRef = ref(null)
const turboValRef = ref(null)
const turboReadoutRef = ref(null)

// Plain non-reactive telemetry targets (updated by StreamsManager at ~30–60Hz)
let targetRpm = 0
let targetSpeed = 0
let targetThrottle = 0
let targetBrake = 0
let targetClutch = 0
let targetBoostBar = 0
let targetBoostRatio = 0
let targetMaxRpm = 8000
let targetRedline = 6960
let targetRedlineRatio = 0.87
let targetGear = "N"
let targetGx = 0
let targetGy = 0

// Plain non-reactive indicator targets (from existing electrics stream)
let targetSigLeft = false
let targetSigRight = false
let targetAbs = false
let targetTcs = false
let targetEsc = false
let targetHb = false
let targetLightMode = 0 // 0 = off, 1 = lowbeam, 2 = highbeam

// Zero-allocation BOV ring buffer & edge-detection state
const bovHistBoost = new Float32Array(BOV_HIST_LEN)
const bovHistTs = new Float64Array(BOV_HIST_LEN)
let bovHistIdx = 0
let prevBovEngaged = 0
let bovFlashUntilTs = 0
let lastBovTriggerTs = 0

// Plain non-reactive animated values (interpolated at 144–240+ FPS in rAF)
let animRpm = 0
let animSpeed = 0
let animThrottle = 0
let animBrake = 0
let animClutch = 0
let animBoostBar = 0
let animBoostRatio = 0
let animGx = 0
let animGy = 0

// Gear shift pop spring state
let gearScale = 1.0
let gearScaleVel = 0.0
let gearAnimating = false

// Smooth redline shift pulse phase
let redlinePulsePhase = 0.0
let wasRedlinePulsing = false

// Cached DOM state to skip redundant writes
let ledEls = []
let lastRedIdx = -1
let lastWarnIdx = -1
let lastLitCount = 0
let lastRibbonRatio = -1
let lastRibbonZone = "zone-base"
let lastSpeedInt = -1
let lastRpmInt = -1
let lastGear = ""
let lastGearKind = "gear-neutral"
let lastGearWide = false
let lastRedline = false
let lastHighspeed = false
let lastClutchTransform = -1
let lastBrakeTransform = -1
let lastThrottleTransform = -1
let lastClutchIdle = true
let lastBrakeActive = false
let lastThrottleActive = false
let lastBoostTransform = -1
let lastBoostText = ""
let lastOverboost = false
let lastBoostTagMode = 0 // 0 = none, 1 = BOV, 2 = OVERBOOST
let lastShiftActive = false
let lastGPosX = 999
let lastGPosY = 999
let lastGText = ""
let lastGHigh = false
let lastSigLeft = false
let lastSigRight = false
let lastAbs = false
let lastTcs = false
let lastEsc = false
let lastHb = false
let lastLightMode = 0

const RAF_INTERVAL_NORMAL_MS = 16 // ~60 Hz
const RAF_INTERVAL_LIGHT_MS = 50  // ~20 Hz when lightHudMode active
let rafId = 0
let lastFrameTs = 0
let isLightHudMode = false

function safeNum(val, fallback) {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback
}

function clamp(val, minVal, maxVal) {
  if (!Number.isFinite(val)) return minVal
  if (val < minVal) return minVal
  if (val > maxVal) return maxVal
  return val
}

function formatThousands(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function isFlagActive(val) {
  if (val === true) return true
  return typeof val === "number" && Number.isFinite(val) && val > 0.5
}

function getGearKind(gearStr) {
  if (!gearStr || gearStr === "N" || gearStr === "P") return "gear-neutral"
  if (gearStr.charAt(0) === "R") return "gear-reverse"
  return "gear-active"
}

function isForwardShiftGear(gearStr) {
  if (!gearStr) return false
  return /^(?:[MS])?[1-8]$/.test(gearStr)
}

function applyUnitLength(rawUnit) {
  if (typeof rawUnit !== "string" || !rawUnit.trim()) return
  const nextImperial = rawUnit.trim().toLowerCase() === "imperial"
  if (nextImperial === isImperial) return
  isImperial = nextImperial
  speedMultiplier = isImperial ? IMPERIAL_SPEED_MULT : METRIC_SPEED_MULT
  speedUnitLabel.value = isImperial ? "MPH" : "KM/H"
  targetSpeed = lastRawSpeedMs * speedMultiplier
  animSpeed = targetSpeed
  lastSpeedInt = -1
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return
  if (data.perf && typeof data.perf === "object" && data.perf.lightHudMode !== undefined) {
    isLightHudMode = Boolean(data.perf.lightHudMode)
  } else if (data.lightHudMode !== undefined) {
    isLightHudMode = Boolean(data.lightHudMode)
  }
  const unit = data.unitLength || data.uiUnitLength
  if (typeof unit === "string" && unit) {
    applyUnitLength(unit)
  }
}

function onSettingsChanged(data) {
  if (!data || typeof data !== "object") return
  const unit = data?.values?.uiUnitLength ?? data?.uiUnitLength
  if (typeof unit === "string" && unit) {
    applyUnitLength(unit)
  }
}

function formatGear(electrics, engineInfo) {
  let raw = null
  if (electrics && electrics.gear !== undefined && electrics.gear !== null && electrics.gear !== "") {
    raw = electrics.gear
  } else if (engineInfo && engineInfo[5] !== undefined && engineInfo[5] !== null && engineInfo[5] !== "") {
    raw = engineInfo[5]
  }

  if (raw !== null) {
    if (typeof raw === "number" && Number.isFinite(raw)) {
      if (raw < 0) return "R"
      if (raw === 0) return "N"
      return String(Math.floor(raw))
    }
    const str = String(raw).trim().toUpperCase()
    if (str === "-1") return "R"
    if (str === "0") return "N"
    if (str !== "") return str.slice(0, 2)
  }

  let idx = safeNum(electrics && electrics.gearIndex, NaN)
  if (!Number.isFinite(idx) && engineInfo) {
    idx = safeNum(engineInfo[16], 0)
  }
  if (!Number.isFinite(idx)) return "N"
  if (idx < 0) return "R"
  if (idx === 0) return "N"
  return String(Math.floor(idx))
}

function computeZoneIndices(redlineRatio) {
  // Default 0.87 maps cleanly to: 0–72% white (1..23), 72–87% amber (24..27), 87–100% crimson (28..32)
  // so segment 28 lights & pulses crimson right as redline (0.87) engages, adapting per vehicle.
  const redIdx = Math.max(22, Math.min(SEGMENT_COUNT - 2, Math.round(redlineRatio * SEGMENT_COUNT)))
  const warnRatio = Math.max(0.56, redlineRatio - 0.15)
  const warnIdx = Math.max(16, Math.min(redIdx - 3, Math.round(warnRatio * SEGMENT_COUNT) + 1))
  return { redIdx, warnIdx }
}

function syncLedZones(redIdx, warnIdx) {
  if (ledEls.length !== SEGMENT_COUNT) return
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const segNum = i + 1
    const el = ledEls[i]
    const isLit = segNum <= lastLitCount
    let zone = "zone-base"
    if (segNum >= redIdx) zone = "zone-red"
    else if (segNum >= warnIdx) zone = "zone-amber"
    el.className = isLit ? `nhc-led ${zone} is-lit` : `nhc-led ${zone}`
    el.style.opacity = ""
  }
  lastRedIdx = redIdx
  lastWarnIdx = warnIdx
}

function renderFrame(now) {
  const ts = typeof now === "number" && Number.isFinite(now) ? now : performance.now()
  if (lastFrameTs > 0) {
    const minInterval = isLightHudMode ? RAF_INTERVAL_LIGHT_MS : RAF_INTERVAL_NORMAL_MS
    if (ts - lastFrameTs < minInterval - 0.5) {
      rafId = requestAnimationFrame(renderFrame)
      return
    }
  }
  const dt = lastFrameTs > 0 ? Math.min(0.1, Math.max(0, (ts - lastFrameTs) / 1000)) : 0.016
  lastFrameTs = ts

  // Framerate-independent exponential smoothing (silky at 144Hz / 180Hz / 240Hz+)
  const aRpm = 1 - Math.exp(-28 * dt)
  const aSpd = 1 - Math.exp(-22 * dt)
  const aPed = 1 - Math.exp(-32 * dt)
  const aBst = 1 - Math.exp(-18 * dt)
  const aG = 1 - Math.exp(-24 * dt)

  const rpmDiff = targetRpm - animRpm
  animRpm = Math.abs(rpmDiff) < 0.5 ? targetRpm : animRpm + rpmDiff * aRpm

  const spdDiff = targetSpeed - animSpeed
  animSpeed = Math.abs(spdDiff) < 0.04 ? targetSpeed : animSpeed + spdDiff * aSpd

  const thrDiff = targetThrottle - animThrottle
  animThrottle = Math.abs(thrDiff) < 0.0004 ? targetThrottle : animThrottle + thrDiff * aPed

  const brkDiff = targetBrake - animBrake
  animBrake = Math.abs(brkDiff) < 0.0004 ? targetBrake : animBrake + brkDiff * aPed

  const cltDiff = targetClutch - animClutch
  animClutch = Math.abs(cltDiff) < 0.0004 ? targetClutch : animClutch + cltDiff * aPed

  const bstRatioDiff = targetBoostRatio - animBoostRatio
  animBoostRatio = Math.abs(bstRatioDiff) < 0.0004 ? targetBoostRatio : animBoostRatio + bstRatioDiff * aBst

  const bstBarDiff = targetBoostBar - animBoostBar
  animBoostBar = Math.abs(bstBarDiff) < 0.001 ? targetBoostBar : animBoostBar + bstBarDiff * aBst

  const gxDiff = targetGx - animGx
  animGx = Math.abs(gxDiff) < 0.001 ? targetGx : animGx + gxDiff * aG

  const gyDiff = targetGy - animGy
  animGy = Math.abs(gyDiff) < 0.001 ? targetGy : animGy + gyDiff * aG

  // Compute LED zone thresholds (only touch DOM classes if car redline ratio changed)
  const { redIdx, warnIdx } = computeZoneIndices(targetRedlineRatio)
  if (redIdx !== lastRedIdx || warnIdx !== lastWarnIdx) {
    syncLedZones(redIdx, warnIdx)
  }

  // Normalized RPM ratio & redline detection
  const rpmRatio = clamp(animRpm / Math.max(1000, targetMaxRpm), 0, 1)
  const isRedline = animRpm >= targetRedline && targetMaxRpm > 0
  const warnRatio = (warnIdx - 1) / SEGMENT_COUNT

  // 1. Update 32-segment progressive rising LED RPM bar via direct classList.toggle
  const litCount = rpmRatio <= 0.01 ? 0 : Math.max(1, Math.min(SEGMENT_COUNT, Math.round(rpmRatio * SEGMENT_COUNT)))
  if (litCount !== lastLitCount && ledEls.length === SEGMENT_COUNT) {
    const start = Math.min(litCount, lastLitCount)
    const end = Math.max(litCount, lastLitCount)
    for (let i = start; i < end; i++) {
      const lit = i < litCount
      ledEls[i].classList.toggle("is-lit", lit)
      if (!lit) ledEls[i].style.opacity = ""
    }
    lastLitCount = litCount
  }

  // 2. Update continuous under-LED smooth rev ribbon via GPU scale3d
  const ribbonEl = rpmRibbonRef.value
  if (ribbonEl) {
    if (Math.abs(rpmRatio - lastRibbonRatio) > 0.0002) {
      ribbonEl.style.transform = `scale3d(${rpmRatio.toFixed(4)}, 1, 1)`
      lastRibbonRatio = rpmRatio
    }
    const nextRibbonZone = isRedline ? "zone-red" : rpmRatio >= warnRatio ? "zone-amber" : "zone-base"
    if (nextRibbonZone !== lastRibbonZone) {
      ribbonEl.classList.remove("zone-base", "zone-amber", "zone-red")
      ribbonEl.classList.add(nextRibbonZone)
      lastRibbonZone = nextRibbonZone
    }
  }

  // 3. Smooth 144Hz+ Redline Shift Pulse (GPU opacity only — zero box-shadow thrash)
  if (isRedline !== lastRedline) {
    lastRedline = isRedline
    if (rootRef.value) rootRef.value.classList.toggle("is-redline", isRedline)
    if (gearBoxRef.value) gearBoxRef.value.classList.toggle("is-shift", isRedline)
  }

  const gearBgEl = gearBgRef.value
  if (isRedline) {
    wasRedlinePulsing = true
    redlinePulsePhase += dt * 26.0
    const wave = 0.5 + 0.5 * Math.cos(redlinePulsePhase)
    const ledAlpha = (0.44 + 0.56 * wave).toFixed(3)
    const redStart = Math.max(0, redIdx - 1)
    for (let i = redStart; i < litCount; i++) {
      if (ledEls[i]) ledEls[i].style.opacity = ledAlpha
    }
    if (ribbonEl) {
      ribbonEl.style.opacity = (0.62 + 0.38 * wave).toFixed(3)
    }
    if (gearBgEl) {
      gearBgEl.style.opacity = (0.58 + 0.42 * wave).toFixed(3)
    }
  } else if (wasRedlinePulsing) {
    wasRedlinePulsing = false
    redlinePulsePhase = 0.0
    const redStart = Math.max(0, redIdx - 1)
    for (let i = redStart; i < SEGMENT_COUNT; i++) {
      if (ledEls[i]) ledEls[i].style.opacity = ""
    }
    if (ribbonEl) ribbonEl.style.opacity = ""
    if (gearBgEl) gearBgEl.style.opacity = ""
  }

  // 3b. Optimal SHIFT Flash Indicator (rpmRatio >= 0.91 on forward gear 1..8)
  const shiftActive = rpmRatio >= SHIFT_RPM_RATIO && targetMaxRpm > 0 && isForwardShiftGear(targetGear)
  if (shiftActive !== lastShiftActive) {
    lastShiftActive = shiftActive
    if (shiftBadgeRef.value) shiftBadgeRef.value.classList.toggle("is-active", shiftActive)
  }

  // 4. Oversized Gear readout + accent color state + crisp GPU spring pop (1.12 -> 1.0)
  if (targetGear !== lastGear) {
    const hadPrevious = lastGear !== ""
    lastGear = targetGear
    if (gearValRef.value) gearValRef.value.textContent = targetGear

    const gearEl = gearBoxRef.value
    if (gearEl) {
      const nextKind = getGearKind(targetGear)
      if (nextKind !== lastGearKind) {
        gearEl.classList.remove("gear-active", "gear-reverse", "gear-neutral")
        gearEl.classList.add(nextKind)
        lastGearKind = nextKind
      }
      const nextWide = targetGear.length > 1
      if (nextWide !== lastGearWide) {
        gearEl.classList.toggle("is-wide", nextWide)
        lastGearWide = nextWide
      }
    }

    if (hadPrevious) {
      gearScale = 1.12
      gearScaleVel = 0.0
      gearAnimating = true
    }
  }

  if (gearAnimating && gearBoxRef.value) {
    const steps = Math.min(6, Math.max(1, Math.ceil(dt / 0.016)))
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      const accel = -380.0 * (gearScale - 1.0) - 24.0 * gearScaleVel
      gearScaleVel += accel * h
      gearScale += gearScaleVel * h
    }
    gearScale = clamp(gearScale, 0.96, 1.15)
    if (Math.abs(gearScale - 1.0) < 0.0005 && Math.abs(gearScaleVel) < 0.005) {
      gearScale = 1.0
      gearScaleVel = 0.0
      gearAnimating = false
      gearBoxRef.value.style.transform = "scale3d(1, 1, 1)"
    } else {
      const sc = gearScale.toFixed(4)
      gearBoxRef.value.style.transform = `scale3d(${sc}, ${sc}, 1)`
    }
  }

  // 5. Digital Speed & RPM text via direct textContent (only when integer changes)
  const speedInt = Math.round(animSpeed)
  if (speedInt !== lastSpeedInt) {
    lastSpeedInt = speedInt
    if (speedValRef.value) speedValRef.value.textContent = String(speedInt)
    const highspeed = speedInt >= (isImperial ? HIGHSPEED_IMPERIAL : HIGHSPEED_METRIC)
    if (highspeed !== lastHighspeed) {
      lastHighspeed = highspeed
      if (rootRef.value) rootRef.value.classList.toggle("is-highspeed", highspeed)
    }
  }

  const rpmInt = Math.round(animRpm)
  if (rpmInt !== lastRpmInt) {
    lastRpmInt = rpmInt
    if (rpmValRef.value) rpmValRef.value.textContent = formatThousands(rpmInt)
  }

  // 6. Pedals (C / B / T) via GPU-composited scaleY (ZERO height reflow)
  if (clutchFillRef.value && Math.abs(animClutch - lastClutchTransform) > 0.0004) {
    clutchFillRef.value.style.transform = `scale3d(1, ${animClutch.toFixed(4)}, 1)`
    lastClutchTransform = animClutch
  }
  const clutchIdle = animClutch <= 0.015
  if (clutchIdle !== lastClutchIdle) {
    lastClutchIdle = clutchIdle
    if (clutchColRef.value) clutchColRef.value.classList.toggle("is-idle", clutchIdle)
  }

  if (brakeFillRef.value && Math.abs(animBrake - lastBrakeTransform) > 0.0004) {
    brakeFillRef.value.style.transform = `scale3d(1, ${animBrake.toFixed(4)}, 1)`
    lastBrakeTransform = animBrake
  }
  const brakeActive = animBrake > 0.02
  if (brakeActive !== lastBrakeActive) {
    lastBrakeActive = brakeActive
    if (brakeColRef.value) brakeColRef.value.classList.toggle("is-active", brakeActive)
  }

  if (throttleFillRef.value && Math.abs(animThrottle - lastThrottleTransform) > 0.0004) {
    throttleFillRef.value.style.transform = `scale3d(1, ${animThrottle.toFixed(4)}, 1)`
    lastThrottleTransform = animThrottle
  }
  const throttleActive = animThrottle > 0.02
  if (throttleActive !== lastThrottleActive) {
    lastThrottleActive = throttleActive
    if (throttleColRef.value) throttleColRef.value.classList.toggle("is-active", throttleActive)
  }

  // 7. Live Vehicle Telemetry Indicators (dirty-checked direct classList toggles)
  if (targetSigLeft !== lastSigLeft) {
    lastSigLeft = targetSigLeft
    if (sigLeftRef.value) sigLeftRef.value.classList.toggle("is-on", targetSigLeft)
  }
  if (targetSigRight !== lastSigRight) {
    lastSigRight = targetSigRight
    if (sigRightRef.value) sigRightRef.value.classList.toggle("is-on", targetSigRight)
  }
  if (targetAbs !== lastAbs) {
    lastAbs = targetAbs
    if (indAbsRef.value) indAbsRef.value.classList.toggle("is-on", targetAbs)
  }
  if (targetTcs !== lastTcs) {
    lastTcs = targetTcs
    if (indTcsRef.value) indTcsRef.value.classList.toggle("is-on", targetTcs)
  }
  if (targetEsc !== lastEsc) {
    lastEsc = targetEsc
    if (indEscRef.value) indEscRef.value.classList.toggle("is-on", targetEsc)
  }
  if (targetHb !== lastHb) {
    lastHb = targetHb
    if (indHbRef.value) indHbRef.value.classList.toggle("is-on", targetHb)
  }
  if (targetLightMode !== lastLightMode) {
    lastLightMode = targetLightMode
    if (indLightRef.value) {
      indLightRef.value.classList.toggle("is-low", targetLightMode === 1)
      indLightRef.value.classList.toggle("is-high", targetLightMode === 2)
    }
  }

  // 8. Conditional Turbo Boost bar + BOV / OVERBOOST Direct-DOM Flash Pill
  if (hasTurbo.value && turboFillRef.value) {
    if (Math.abs(animBoostRatio - lastBoostTransform) > 0.0004) {
      turboFillRef.value.style.transform = `scale3d(${animBoostRatio.toFixed(4)}, 1, 1)`
      lastBoostTransform = animBoostRatio
    }
    const overboost = animBoostRatio >= OVERBOOST_RATIO
    if (overboost !== lastOverboost) {
      lastOverboost = overboost
      turboFillRef.value.classList.toggle("is-overboost", overboost)
      if (turboReadoutRef.value) turboReadoutRef.value.classList.toggle("is-overboost", overboost)
    }

    const bovFlashing = ts < bovFlashUntilTs
    const nextBoostTagMode = bovFlashing ? 1 : overboost ? 2 : 0
    if (nextBoostTagMode !== lastBoostTagMode) {
      lastBoostTagMode = nextBoostTagMode
      const flashEl = boostFlashRef.value
      const lblEl = turboLblRef.value
      if (flashEl) {
        if (nextBoostTagMode === 1) {
          flashEl.textContent = "BOV"
          flashEl.className = "nhc-boost-pill is-bov"
        } else if (nextBoostTagMode === 2) {
          flashEl.textContent = "OVERBOOST"
          flashEl.className = "nhc-boost-pill is-overboost"
        } else {
          flashEl.textContent = ""
          flashEl.className = "nhc-boost-pill"
        }
      }
      if (lblEl) {
        lblEl.classList.toggle("is-hidden", nextBoostTagMode !== 0)
      }
    }

    const displayBar = Math.abs(animBoostBar) < 0.005 ? 0 : animBoostBar
    const boostTxt = (displayBar >= 0 ? "+" : "") + displayBar.toFixed(2)
    if (boostTxt !== lastBoostText && turboValRef.value) {
      lastBoostText = boostTxt
      turboValRef.value.textContent = boostTxt
    }
  }

  // 9. Mini 2D Animated G-Meter (100% GPU translate3d @ 144fps+, verified v0.41 signs)
  const totalG = Math.hypot(animGx, animGy)
  let dispGx = animGx
  let dispGy = animGy
  if (totalG > G_METER_MAX_G) {
    const scale = G_METER_MAX_G / totalG
    dispGx *= scale
    dispGy *= scale
  }
  const gPx = (dispGx / G_METER_MAX_G) * G_METER_RADIUS_PX
  const gPy = (-dispGy / G_METER_MAX_G) * G_METER_RADIUS_PX
  if (gDotRef.value && (Math.abs(gPx - lastGPosX) > 0.05 || Math.abs(gPy - lastGPosY) > 0.05)) {
    lastGPosX = gPx
    lastGPosY = gPy
    gDotRef.value.style.transform = `translate3d(${gPx.toFixed(2)}px, ${gPy.toFixed(2)}px, 0)`
  }
  const isHighG = totalG > G_METER_HIGH_G
  if (isHighG !== lastGHigh) {
    lastGHigh = isHighG
    if (gDotRef.value) gDotRef.value.classList.toggle("is-high-g", isHighG)
    if (gValRef.value) gValRef.value.classList.toggle("is-high-g", isHighG)
  }
  const gDisplayVal = totalG < 0.04 ? 0 : totalG
  const gTxt = gDisplayVal.toFixed(1) + "G"
  if (gTxt !== lastGText && gValRef.value) {
    lastGText = gTxt
    gValRef.value.textContent = gTxt
  }

  rafId = requestAnimationFrame(renderFrame)
}

useStreams(["electrics", "engineInfo", "forcedInductionInfo"], streams => {
  if (!streams || typeof streams !== "object") return

  const e = streams.electrics && typeof streams.electrics === "object" ? streams.electrics : null
  const eng = Array.isArray(streams.engineInfo) ? streams.engineInfo : null
  const fi = streams.forcedInductionInfo && typeof streams.forcedInductionInfo === "object"
    ? streams.forcedInductionInfo
    : null
  if (!e && !eng && !fi) return

  let rawMaxRpm = eng ? safeNum(eng[1], NaN) : NaN
  if (!Number.isFinite(rawMaxRpm) || rawMaxRpm < 1500) {
    rawMaxRpm = e ? safeNum(e.maxrpm, NaN) : NaN
  }
  const maxRpm = clamp(Number.isFinite(rawMaxRpm) ? rawMaxRpm : 8000, 2000, 18000)

  const rawShiftUp = eng ? safeNum(eng[2], NaN) : NaN
  const redline = Number.isFinite(rawShiftUp) && rawShiftUp > 1000 && rawShiftUp < maxRpm
    ? rawShiftUp
    : Math.round(maxRpm * 0.87)

  let rawRpm = e ? safeNum(e.rpmTacho, NaN) : NaN
  if (!Number.isFinite(rawRpm) && e) rawRpm = safeNum(e.rpm, NaN)
  if (!Number.isFinite(rawRpm) && eng) rawRpm = safeNum(eng[4], 0)
  const rpm = clamp(Number.isFinite(rawRpm) ? rawRpm : 0, 0, maxRpm * 1.04)

  let rawSpeedMs = e ? safeNum(e.wheelspeed, NaN) : NaN
  if (!Number.isFinite(rawSpeedMs) && e) rawSpeedMs = safeNum(e.airspeed, NaN)
  if (!Number.isFinite(rawSpeedMs) && eng) rawSpeedMs = safeNum(eng[10], 0)
  lastRawSpeedMs = Math.abs(Number.isFinite(rawSpeedMs) ? rawSpeedMs : 0)
  const displaySpeed = lastRawSpeedMs * speedMultiplier

  const throttleVal = clamp(e ? safeNum(e.throttle, 0) : 0, 0, 1)

  let rawBoostPsi = e ? safeNum(e.turboBoost, NaN) : NaN
  if (!Number.isFinite(rawBoostPsi) && e) rawBoostPsi = safeNum(e.boost, NaN)
  const rawMaxPsi = e ? safeNum(e.boostMax, NaN) : NaN
  const fiBoostKpa = fi ? safeNum(fi.boost, NaN) : NaN
  const fiMaxKpa = fi ? safeNum(fi.maxBoost, NaN) : NaN

  const turboPresent = (Number.isFinite(rawMaxPsi) && rawMaxPsi > 1.0)
    || (Number.isFinite(rawBoostPsi) && rawBoostPsi > 0.15)
    || (Number.isFinite(fiMaxKpa) && fiMaxKpa > 10.0)
    || (Number.isFinite(fiBoostKpa) && fiBoostKpa > 5.0)

  let boostBar = 0
  let boostRatio = 0
  if (turboPresent) {
    if (Number.isFinite(rawBoostPsi)) {
      boostBar = rawBoostPsi / PSI_PER_BAR
    } else if (Number.isFinite(fiBoostKpa)) {
      boostBar = fiBoostKpa / KPA_PER_BAR
    }
    let maxBar = 2.0
    if (Number.isFinite(rawMaxPsi) && rawMaxPsi > 2) {
      maxBar = rawMaxPsi / PSI_PER_BAR
    } else if (Number.isFinite(fiMaxKpa) && fiMaxKpa > 15) {
      maxBar = fiMaxKpa / KPA_PER_BAR
    }
    boostRatio = clamp(Math.max(0, boostBar) / Math.max(0.5, maxBar), 0, 1)

    // BOV / flutter detection (zero allocation circular history)
    const nowTs = performance.now()
    bovHistBoost[bovHistIdx] = boostBar
    bovHistTs[bovHistIdx] = nowTs
    bovHistIdx = (bovHistIdx + 1) % BOV_HIST_LEN

    let peak180 = -99
    let peakRecent = -99
    for (let i = 0; i < BOV_HIST_LEN; i++) {
      const sampleTs = bovHistTs[i]
      if (sampleTs <= 0) continue
      const age = nowTs - sampleTs
      const sampleBar = bovHistBoost[i]
      if (age <= BOV_FALLBACK_WINDOW_MS && sampleBar > peak180) peak180 = sampleBar
      if (age <= BOV_RECENT_WINDOW_MS && sampleBar > peakRecent) peakRecent = sampleBar
    }

    const curBov = fi && safeNum(fi.bovEngaged, 0) >= 0.5 ? 1 : 0
    const primaryTrigger = curBov === 1 && prevBovEngaged === 0 && peakRecent >= 0.25
    const fallbackTrigger = curBov === 0
      && throttleVal < 0.25
      && peak180 >= 0.45
      && (peak180 - boostBar) >= 0.28
      && (nowTs - lastBovTriggerTs) >= BOV_COOLDOWN_MS

    if (primaryTrigger || fallbackTrigger) {
      bovFlashUntilTs = nowTs + BOV_FLASH_MS
      lastBovTriggerTs = nowTs
    }
    prevBovEngaged = curBov
  } else {
    prevBovEngaged = 0
  }

  // Write ONLY plain JS targets (zero Vue reactivity cost on telemetry ticks)
  targetMaxRpm = maxRpm
  targetRedline = redline
  targetRedlineRatio = clamp(redline / maxRpm, 0.72, 0.94)
  targetRpm = rpm
  targetSpeed = displaySpeed
  targetThrottle = throttleVal
  targetBrake = clamp(e ? safeNum(e.brake, 0) : 0, 0, 1)
  targetClutch = clamp(e ? safeNum(e.clutch, safeNum(e.clutch_input, 0)) : 0, 0, 1)
  targetBoostBar = boostBar
  targetBoostRatio = boostRatio
  targetGear = formatGear(e, eng)

  // G-force targets from electrics.accXSmooth / accYSmooth (m/s^2 -> G)
  if (e) {
    targetGx = clamp(safeNum(e.accXSmooth, 0) / GRAVITY_MS2, -G_METER_MAX_G, G_METER_MAX_G)
    targetGy = clamp(safeNum(e.accYSmooth, 0) / GRAVITY_MS2, -G_METER_MAX_G, G_METER_MAX_G)
  } else {
    targetGx = 0
    targetGy = 0
  }

  // Live electrics indicators (already in electrics stream — zero extra perf cost)
  if (e) {
    const hazardOn = isFlagActive(e.hazard)
    targetSigLeft = isFlagActive(e.signal_L) || hazardOn
    targetSigRight = isFlagActive(e.signal_R) || hazardOn
    targetAbs = isFlagActive(e.abs) || isFlagActive(e.absActive)
    targetTcs = isFlagActive(e.tcs) || isFlagActive(e.tcsActive)
    targetEsc = isFlagActive(e.esc) || isFlagActive(e.escActive)
    const rawHbLight = safeNum(e.parkingbrakelight, NaN)
    targetHb = Number.isFinite(rawHbLight) ? rawHbLight > 0.5 : safeNum(e.parkingbrake, 0) > 0.5
    if (isFlagActive(e.highbeam)) {
      targetLightMode = 2
    } else if (isFlagActive(e.lowbeam)) {
      targetLightMode = 1
    } else {
      targetLightMode = 0
    }
  } else {
    targetSigLeft = false
    targetSigRight = false
    targetAbs = false
    targetTcs = false
    targetEsc = false
    targetHb = false
    targetLightMode = 0
  }

  // Infrequent structural update only (car swap to/from turbo vehicle)
  if (turboPresent !== hasTurbo.value) {
    hasTurbo.value = turboPresent
    lastBoostTransform = -1
    lastBoostText = ""
    lastOverboost = false
    lastBoostTagMode = 0
    bovFlashUntilTs = 0
    prevBovEngaged = 0
    bovHistTs.fill(0)
    setTimeout(() => applyOuterLayout(hudLayout.value), 50)
  }
})

onMounted(() => {
  hudLayout.value = readHudLayout()
  applyOuterLayout(hudLayout.value)
  clearLayoutRetryTimers()
  layoutRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyOuterLayout(hudLayout.value), ms))
  window.addEventListener("nohesi-hud-layout", onHudLayoutEvent)
  window.addEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.addEventListener("storage", onHudScaleStorage)
  window.addEventListener("resize", onWindowResize)
  if (ledStripRef.value) {
    ledEls = Array.from(ledStripRef.value.children)
  }
  const { redIdx, warnIdx } = computeZoneIndices(targetRedlineRatio)
  syncLedZones(redIdx, warnIdx)

  events.on("NoHesiUpdate", onNoHesiUpdate)
  events.on("SettingsChanged", onSettingsChanged)
  events.on("UiAppsChanged", onUiAppsChanged)
  events.on("UiAppLayoutsChanged", onUiAppsChanged)

  if (typeof api?.engineLua === "function") {
    try {
      api.engineLua('settings and settings.getValue and settings.getValue("uiUnitLength") or "metric"', val => {
        if (typeof val === "string") applyUnitLength(val)
      })
    } catch (err) {
      // ignore initial unit query failure
    }
  }

  lastFrameTs = 0
  rafId = requestAnimationFrame(renderFrame)
})

onUnmounted(() => {
  clearLayoutRetryTimers()
  disconnectHostObserver()
  if (resizeDebounceTimer !== null) {
    clearTimeout(resizeDebounceTimer)
    resizeDebounceTimer = null
  }
  window.removeEventListener("nohesi-hud-layout", onHudLayoutEvent)
  window.removeEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.removeEventListener("storage", onHudScaleStorage)
  window.removeEventListener("resize", onWindowResize)
  events.off("NoHesiUpdate", onNoHesiUpdate)
  events.off("SettingsChanged", onSettingsChanged)
  events.off("UiAppsChanged", onUiAppsChanged)
  events.off("UiAppLayoutsChanged", onUiAppsChanged)
  cachedAppHost = null
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
})
</script>

<style scoped>
.nhc-root {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 8px;
  background: transparent;
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  color: #FFFFFF;
  user-select: none;
  pointer-events: none;
  overflow: visible;
}

/* Frameless Floating Mini 2D Animated G-Meter (58x58px, zero bulky box) */
.nhc-gmeter {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  width: 62px;
  flex-shrink: 0;
  margin-bottom: 16px;
  background: transparent;
}

.nhc-g-dial {
  position: relative;
  width: 58px;
  height: 58px;
  display: flex;
  align-items: center;
  justify-content: center;
  contain: layout style paint;
}

.nhc-g-svg {
  display: block;
  width: 58px;
  height: 58px;
}

.nhc-g-bg {
  fill: rgba(7, 9, 13, 0.40);
  stroke: rgba(255, 255, 255, 0.14);
  stroke-width: 1;
}

.nhc-g-ring {
  fill: none;
  stroke: rgba(255, 255, 255, 0.16);
  stroke-width: 1;
}

.nhc-g-axis {
  stroke: rgba(255, 255, 255, 0.16);
  stroke-width: 1;
}

.nhc-g-dot {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 7px;
  height: 7px;
  margin: -3.5px 0 0 -3.5px;
  border-radius: 50%;
  background: #FFFFFF;
  transform: translate3d(0, 0, 0);
  will-change: transform;
  transition: background-color 0.08s ease;
}

.nhc-g-dot.is-high-g {
  background: #E11D48;
}

.nhc-g-val {
  font-size: 9.5px;
  line-height: 1;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
  color: #CBD5E1;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.94), 0 1px 2px rgba(0, 0, 0, 0.98);
  white-space: nowrap;
}

.nhc-g-val.is-high-g {
  color: #FB7185;
}

/* Frameless Floating Open Motorsport Cluster — zero boxy dark rectangle, zero hard border */
.nhc-cluster {
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  padding: 5px 11px 6px 11px;
  border-radius: 0 0 10px 0;
  background: linear-gradient(135deg, transparent 15%, rgba(7, 9, 13, 0.42) 100%);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Top Rising Taper 32-LED RPM Strip */
.nhc-rpm-section {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nhc-rpm-meta {
  display: flex;
  justify-content: flex-end;
  align-items: baseline;
  height: 13px;
  padding-right: 1px;
}

.nhc-rpm-readout {
  font-size: 10.5px;
  font-weight: 800;
  font-style: italic;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  line-height: 1;
  color: #E2E8F0;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
  white-space: nowrap;
}

.nhc-rpm-readout em {
  font-style: italic;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #94A3B8;
  margin-left: 1px;
}

.nhc-root.is-redline .nhc-rpm-readout {
  color: #FB7185;
}

.nhc-led-strip {
  display: grid;
  grid-template-columns: repeat(32, 1fr);
  align-items: flex-end;
  gap: 2px;
  height: 15px;
  padding: 0 1px;
}

.nhc-led {
  width: 100%;
  border-radius: 1px;
  box-sizing: border-box;
  transform: skewX(-14deg);
  background: rgba(7, 9, 13, 0.56);
  border-bottom: 1px solid rgba(255, 255, 255, 0.14);
}

.nhc-led.zone-amber {
  background: rgba(24, 17, 6, 0.60);
  border-bottom-color: rgba(245, 158, 11, 0.28);
}

.nhc-led.zone-red {
  background: rgba(36, 8, 15, 0.64);
  border-bottom-color: rgba(225, 29, 72, 0.45);
}

.nhc-led.is-lit.zone-base {
  background: #F8FAFC;
  border-bottom-color: #FFFFFF;
}

.nhc-led.is-lit.zone-amber {
  background: #F59E0B;
  border-bottom-color: #FCD34D;
}

.nhc-led.is-lit.zone-red {
  background: #E11D48;
  border-bottom-color: #FB7185;
}

.nhc-rpm-ribbon-track {
  width: 100%;
  height: 2px;
  border-radius: 1px;
  background: rgba(7, 9, 13, 0.58);
  transform: skewX(-14deg) translateZ(0);
  overflow: hidden;
  contain: layout style paint;
}

.nhc-rpm-ribbon-fill {
  width: 100%;
  height: 100%;
  background: #F8FAFC;
  transform-origin: left center;
  transform: scale3d(0, 1, 1);
  will-change: transform, opacity;
}

.nhc-rpm-ribbon-fill.zone-amber {
  background: #F59E0B;
}

.nhc-rpm-ribbon-fill.zone-red {
  background: #E11D48;
}

/* Main Hero Row: Gear + Massive Italic Speed + Slim Pedals */
.nhc-main-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 56px;
}

/* Oversized Slanted Gear Badge */
.nhc-gear-badge {
  position: relative;
  min-width: 56px;
  height: 54px;
  padding: 2px 10px 2px 11px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transform: scale3d(1, 1, 1);
  will-change: transform;
}

.nhc-gear-bg {
  position: absolute;
  inset: 0;
  transform: skewX(-10deg) translateZ(0);
  background: linear-gradient(90deg, rgba(7, 9, 13, 0.72) 0%, rgba(7, 9, 13, 0.24) 76%, transparent 100%);
  border-left: 3px solid #64748B;
  pointer-events: none;
  z-index: 0;
  will-change: opacity;
  transition: border-color 0.1s ease;
}

.nhc-gear-badge.gear-active .nhc-gear-bg {
  border-left-color: #E11D48;
}

.nhc-gear-badge.gear-reverse .nhc-gear-bg {
  border-left-color: #F59E0B;
}

.nhc-gear-badge.gear-neutral .nhc-gear-bg {
  border-left-color: #64748B;
}

.nhc-gear-badge.is-shift .nhc-gear-bg {
  background: linear-gradient(90deg, rgba(225, 29, 72, 0.88) 0%, rgba(225, 29, 72, 0.34) 78%, transparent 100%);
  border-left-color: #FB7185;
}

.nhc-gear-cap {
  position: relative;
  z-index: 1;
  font-size: 7px;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.16em;
  line-height: 1;
  color: #94A3B8;
  margin-bottom: 1px;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95);
}

.nhc-gear-badge.is-shift .nhc-gear-cap {
  color: rgba(255, 255, 255, 0.92);
}

.nhc-gear-val {
  position: relative;
  z-index: 1;
  font-size: 48px;
  line-height: 0.86;
  font-weight: 900;
  font-style: italic;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  padding-right: 3px;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
}

.nhc-gear-badge.is-wide .nhc-gear-val {
  font-size: 36px;
  line-height: 1.05;
}

/* Optimal SHIFT Flash Indicator beside Gear Bracket (Pure GPU opacity pulse) */
.nhc-shift-badge {
  position: absolute;
  left: calc(100% + 4px);
  top: 2px;
  z-index: 3;
  padding: 2px 6px;
  border-radius: 2px;
  background: #E11D48;
  color: #FFFFFF;
  font-size: 8.5px;
  line-height: 1.05;
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
  transform: skewX(-12deg) translateZ(0);
  opacity: 0;
  will-change: opacity;
  pointer-events: none;
  white-space: nowrap;
}

.nhc-shift-badge.is-active {
  opacity: 1;
  animation: nhc-shift-pulse 0.22s ease-in-out infinite alternate;
}

@keyframes nhc-shift-pulse {
  from {
    opacity: 0.35;
  }
  to {
    opacity: 1;
  }
}

/* Massive Italic Digital Speed + Stacked Unit Tag */
.nhc-speed-block {
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 6px;
  padding-right: 4px;
}

.nhc-speed-val {
  font-size: 64px;
  line-height: 0.82;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.05em;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  padding-right: 4px;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
}

.nhc-root.is-highspeed .nhc-speed-val {
  color: #FFF1F2;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.94), 0 1px 2px rgba(0, 0, 0, 0.98), 0 0 10px rgba(225, 29, 72, 0.52);
}

.nhc-speed-unit-col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding-bottom: 2px;
  flex-shrink: 0;
}

.nhc-unit-accent {
  width: 14px;
  height: 2px;
  background: rgba(255, 255, 255, 0.36);
  transform: skewX(-14deg) translateZ(0);
}

.nhc-root.is-highspeed .nhc-unit-accent {
  background: #E11D48;
}

.nhc-speed-unit {
  font-size: 10px;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.08em;
  line-height: 1;
  color: #CBD5E1;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
}

/* Ultra-Slim Vertical Skewed Pedal Trace Bars (C / B / T) */
.nhc-pedals {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  padding-left: 8px;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
  flex-shrink: 0;
}

.nhc-pedal-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  transition: opacity 0.14s ease;
}

.nhc-pedal-clutch.is-idle {
  opacity: 0.26;
}

.nhc-pedal-track {
  width: 5px;
  height: 44px;
  border-radius: 1px;
  background: rgba(7, 9, 13, 0.65);
  transform: skewX(-10deg) translateZ(0);
  overflow: hidden;
  contain: layout style paint;
}

.nhc-pedal-fill {
  width: 100%;
  height: 100%;
  transform-origin: bottom center;
  transform: scale3d(1, 0, 1);
  will-change: transform;
}

.nhc-fill-clt {
  background: #38BDF8;
}

.nhc-fill-brk {
  background: #E11D48;
}

.nhc-fill-thr {
  background: #10B981;
}

.nhc-pedal-lbl {
  font-size: 8px;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.04em;
  line-height: 1;
  color: #94A3B8;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.96);
}

.nhc-pedal-clutch:not(.is-idle) .nhc-pedal-lbl {
  color: #7DD3FC;
}

.nhc-pedal-brake.is-active .nhc-pedal-lbl {
  color: #FB7185;
}

.nhc-pedal-throttle.is-active .nhc-pedal-lbl {
  color: #34D399;
}

/* Bottom Live Vehicle Telemetry Strip */
.nhc-telem-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-top: 4px;
  border-top: 1px solid rgba(255, 255, 255, 0.10);
  min-height: 15px;
}

.nhc-sig {
  font-size: 10px;
  line-height: 1;
  color: rgba(255, 255, 255, 0.18);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.92);
  flex-shrink: 0;
}

.nhc-sig.is-on {
  color: #F59E0B;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.96), 0 0 6px rgba(245, 158, 11, 0.55);
}

.nhc-ind-group {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
}

.nhc-ind {
  font-size: 8.5px;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.08em;
  line-height: 1;
  padding: 2px 4px;
  border-radius: 2px;
  color: #CBD5E1;
  opacity: 0.18;
  transform: skewX(-10deg) translateZ(0);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
  white-space: nowrap;
}

.nhc-ind.ind-amber.is-on {
  opacity: 1;
  color: #F59E0B;
  background: rgba(245, 158, 11, 0.16);
}

.nhc-ind.ind-crimson.is-on {
  opacity: 1;
  color: #E11D48;
  background: rgba(225, 29, 72, 0.18);
}

.nhc-ind.ind-light.is-low {
  opacity: 1;
  color: #FFFFFF;
  background: rgba(255, 255, 255, 0.14);
}

.nhc-ind.ind-light.is-high {
  opacity: 1;
  color: #38BDF8;
  background: rgba(56, 189, 248, 0.18);
}

/* Conditional Slim Skewed Turbo Boost Strip + Direct-DOM BOV / OVERBOOST Flash Pill */
.nhc-turbo-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 14px;
}

.nhc-turbo-head {
  position: relative;
  width: 56px;
  height: 14px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  flex-shrink: 0;
}

.nhc-turbo-lbl {
  font-size: 8px;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.14em;
  color: #94A3B8;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95);
  transition: opacity 0.08s ease;
}

.nhc-turbo-lbl.is-hidden {
  opacity: 0;
}

.nhc-boost-pill {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translate3d(0, -50%, 0) skewX(-12deg);
  padding: 1.5px 5px;
  border-radius: 2px;
  font-size: 7.5px;
  line-height: 1.05;
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  opacity: 0;
  will-change: opacity;
  pointer-events: none;
}

.nhc-boost-pill.is-bov {
  opacity: 1;
  background: #38BDF8;
  color: #07090D;
  text-shadow: none;
  animation: nhc-bov-flash 0.38s ease-out forwards;
}

.nhc-boost-pill.is-overboost {
  opacity: 1;
  background: #E11D48;
  color: #FFFFFF;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  animation: nhc-shift-pulse 0.28s ease-in-out infinite alternate;
}

@keyframes nhc-bov-flash {
  0% {
    opacity: 1;
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0.2;
  }
}

.nhc-turbo-track {
  flex: 1;
  height: 4px;
  border-radius: 1px;
  background: rgba(7, 9, 13, 0.65);
  transform: skewX(-14deg) translateZ(0);
  overflow: hidden;
  contain: layout style paint;
}

.nhc-turbo-fill {
  width: 100%;
  height: 100%;
  background: #F8FAFC;
  transform-origin: left center;
  transform: scale3d(0, 1, 1);
  will-change: transform;
  transition: background-color 0.1s ease;
}

.nhc-turbo-fill.is-overboost {
  background: #E11D48;
}

.nhc-turbo-val {
  font-size: 10.5px;
  font-weight: 800;
  font-style: italic;
  font-variant-numeric: tabular-nums;
  color: #F8FAFC;
  min-width: 64px;
  text-align: right;
  line-height: 1;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
  white-space: nowrap;
}

.nhc-turbo-val.is-overboost {
  color: #FB7185;
}

.nhc-turbo-val em {
  font-style: italic;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #94A3B8;
  margin-left: 1px;
}
</style>
