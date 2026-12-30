<template>
  <div ref="rootRef" class="nhc-root">
    <div class="nhc-plate">
      <!-- Top Segmented LED RPM Rev-Bar + Continuous 144fps+ Smooth Rev Ribbon -->
      <div class="nhc-rpm-section">
        <div ref="ledStripRef" class="nhc-led-strip">
          <span
            v-for="idx in SEGMENT_INDICES"
            :key="idx"
            class="nhc-led zone-base"
          ></span>
        </div>
        <div class="nhc-rpm-ribbon-track">
          <div ref="rpmRibbonRef" class="nhc-rpm-ribbon-fill"></div>
        </div>
        <div class="nhc-rpm-scale">
          <div class="nhc-ticks">
            <span v-for="t in rpmTicks" :key="t">{{ t }}</span>
          </div>
          <span class="nhc-rpm-readout"><span ref="rpmValRef">0</span> <em>RPM</em></span>
        </div>
      </div>

      <!-- Main Digital Cluster Row: Gear + Speed + Vertical Pedals -->
      <div class="nhc-main-row">
        <div ref="gearBoxRef" class="nhc-gear-box">
          <span class="nhc-gear-lbl">GEAR</span>
          <span ref="gearValRef" class="nhc-gear-val">N</span>
        </div>

        <div class="nhc-speed-block">
          <span ref="speedValRef" class="nhc-speed-val">0</span>
          <span class="nhc-speed-unit">{{ speedUnitLabel }}</span>
        </div>

        <div class="nhc-pedals">
          <div class="nhc-pedal-col">
            <div class="nhc-pedal-track">
              <div ref="brakeFillRef" class="nhc-pedal-fill nhc-fill-brk"></div>
            </div>
            <span class="nhc-pedal-lbl">B</span>
          </div>
          <div class="nhc-pedal-col">
            <div class="nhc-pedal-track">
              <div ref="throttleFillRef" class="nhc-pedal-fill nhc-fill-thr"></div>
            </div>
            <span class="nhc-pedal-lbl">T</span>
          </div>
        </div>
      </div>

      <!-- Conditional Slim Turbo Boost Telemetry (Turbo cars only) -->
      <div v-if="hasTurbo" class="nhc-turbo-row">
        <span class="nhc-turbo-lbl">BOOST</span>
        <div class="nhc-turbo-track">
          <div ref="turboFillRef" class="nhc-turbo-fill"></div>
        </div>
        <span class="nhc-turbo-val"><span ref="turboValRef">+0.00</span> <em>BAR</em></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { useStreams } from "@/services/events"

const { api, events } = useBridge()

const SEGMENT_COUNT = 28
const SEGMENT_INDICES = Array.from({ length: SEGMENT_COUNT }, (_, i) => i + 1)
const PSI_PER_BAR = 14.5038
const METRIC_SPEED_MULT = 3.6
const IMPERIAL_SPEED_MULT = 2.23694
const HIGHSPEED_METRIC = 200
const HIGHSPEED_IMPERIAL = 124

// Minimal reactive state — ONLY updates on car switch or unit change (structural DOM changes)
const hasTurbo = ref(false)
const rpmTicks = ref([0, 1, 2, 3, 4, 5, 6, 7, 8])
const speedUnitLabel = ref("KM/H")

// Speed unit state (metric KM/H vs imperial MPH)
let isImperial = false
let speedMultiplier = METRIC_SPEED_MULT
let lastRawSpeedMs = 0

// Direct DOM refs — driven natively at 144–240+ FPS inside rAF (zero Vue overhead)
const rootRef = ref(null)
const ledStripRef = ref(null)
const rpmRibbonRef = ref(null)
const rpmValRef = ref(null)
const gearBoxRef = ref(null)
const gearValRef = ref(null)
const speedValRef = ref(null)
const brakeFillRef = ref(null)
const throttleFillRef = ref(null)
const turboFillRef = ref(null)
const turboValRef = ref(null)

// Plain non-reactive telemetry targets (updated by StreamsManager at ~30–60Hz)
let targetRpm = 0
let targetSpeed = 0
let targetThrottle = 0
let targetBrake = 0
let targetBoostBar = 0
let targetBoostRatio = 0
let targetMaxRpm = 8000
let targetRedline = 7000
let targetRedlineRatio = 0.87
let targetGear = "N"

// Plain non-reactive animated values (interpolated at 144–240+ FPS in rAF)
let animRpm = 0
let animSpeed = 0
let animThrottle = 0
let animBrake = 0
let animBoostBar = 0
let animBoostRatio = 0

// Gear shift pop spring state
let gearScale = 1.0
let gearScaleVel = 0.0
let gearAnimating = false

// Smooth redline shift pulse phase
let redlinePulsePhase = 0.0
let wasRedlinePulsing = false

// Cached DOM state to skip redundant writes
let ledEls = []
let lastMaxK = 8
let lastRedIdx = -1
let lastWarnIdx = -1
let lastLitCount = 0
let lastRibbonRatio = -1
let lastRibbonZone = "zone-base"
let lastSpeedInt = -1
let lastRpmInt = -1
let lastGear = "N"
let lastRedline = false
let lastHighspeed = false
let lastBrakeTransform = -1
let lastThrottleTransform = -1
let lastBoostTransform = -1
let lastBoostText = ""
let lastOverboost = false

let rafId = 0
let lastFrameTs = 0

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

function buildTicks(maxK) {
  const step = maxK > 10 ? 2 : 1
  const out = []
  for (let k = 0; k <= maxK; k += step) {
    out.push(k)
  }
  if (out[out.length - 1] !== maxK) out.push(maxK)
  return out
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
  if (!lastFrameTs) lastFrameTs = ts
  const dt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000))
  lastFrameTs = ts

  // Framerate-independent exponential smoothing (silky at 144Hz / 180Hz / 240Hz+)
  const aRpm = 1 - Math.exp(-28 * dt)
  const aSpd = 1 - Math.exp(-22 * dt)
  const aPed = 1 - Math.exp(-32 * dt)
  const aBst = 1 - Math.exp(-18 * dt)

  const rpmDiff = targetRpm - animRpm
  animRpm = Math.abs(rpmDiff) < 0.5 ? targetRpm : animRpm + rpmDiff * aRpm

  const spdDiff = targetSpeed - animSpeed
  animSpeed = Math.abs(spdDiff) < 0.04 ? targetSpeed : animSpeed + spdDiff * aSpd

  const thrDiff = targetThrottle - animThrottle
  animThrottle = Math.abs(thrDiff) < 0.0004 ? targetThrottle : animThrottle + thrDiff * aPed

  const brkDiff = targetBrake - animBrake
  animBrake = Math.abs(brkDiff) < 0.0004 ? targetBrake : animBrake + brkDiff * aPed

  const bstRatioDiff = targetBoostRatio - animBoostRatio
  animBoostRatio = Math.abs(bstRatioDiff) < 0.0004 ? targetBoostRatio : animBoostRatio + bstRatioDiff * aBst

  const bstBarDiff = targetBoostBar - animBoostBar
  animBoostBar = Math.abs(bstBarDiff) < 0.001 ? targetBoostBar : animBoostBar + bstBarDiff * aBst

  // Compute LED zone thresholds (only touch DOM classes if car redline ratio changed)
  const redIdx = Math.max(20, Math.min(SEGMENT_COUNT - 2, Math.round(targetRedlineRatio * SEGMENT_COUNT)))
  const warnIdx = Math.max(14, redIdx - 4)
  if (redIdx !== lastRedIdx || warnIdx !== lastWarnIdx) {
    syncLedZones(redIdx, warnIdx)
  }

  // Normalized RPM ratio & redline detection
  const rpmRatio = clamp(animRpm / Math.max(1000, targetMaxRpm), 0, 1)
  const isRedline = animRpm >= targetRedline && targetMaxRpm > 0
  const warnRatio = (warnIdx - 1) / SEGMENT_COUNT

  // 1. Update 28-segment LED RPM bar via direct classList.toggle (changed range only)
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

  if (isRedline) {
    wasRedlinePulsing = true
    redlinePulsePhase += dt * 26.0
    const wave = 0.5 + 0.5 * Math.cos(redlinePulsePhase)
    const ledAlpha = (0.46 + 0.54 * wave).toFixed(3)
    const redStart = Math.max(0, redIdx - 1)
    for (let i = redStart; i < litCount; i++) {
      if (ledEls[i]) ledEls[i].style.opacity = ledAlpha
    }
    if (ribbonEl) {
      ribbonEl.style.opacity = (0.64 + 0.36 * wave).toFixed(3)
    }
  } else if (wasRedlinePulsing) {
    wasRedlinePulsing = false
    redlinePulsePhase = 0.0
    const redStart = Math.max(0, redIdx - 1)
    for (let i = redStart; i < SEGMENT_COUNT; i++) {
      if (ledEls[i]) ledEls[i].style.opacity = ""
    }
    if (ribbonEl) ribbonEl.style.opacity = ""
  }

  // 4. Gear readout + crisp GPU spring pop (scale 1.12 -> 1.0) on gear change
  if (targetGear !== lastGear) {
    lastGear = targetGear
    if (gearValRef.value) gearValRef.value.textContent = targetGear
    gearScale = 1.12
    gearScaleVel = 0.0
    gearAnimating = true
  }

  if (gearAnimating && gearBoxRef.value) {
    const steps = dt > 0.016 ? 2 : 1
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

  // 6. Pedals (B / T) via GPU-composited scaleY (ZERO height reflow)
  if (brakeFillRef.value && Math.abs(animBrake - lastBrakeTransform) > 0.0004) {
    brakeFillRef.value.style.transform = `scale3d(1, ${animBrake.toFixed(4)}, 1)`
    lastBrakeTransform = animBrake
  }

  if (throttleFillRef.value && Math.abs(animThrottle - lastThrottleTransform) > 0.0004) {
    throttleFillRef.value.style.transform = `scale3d(1, ${animThrottle.toFixed(4)}, 1)`
    lastThrottleTransform = animThrottle
  }

  // 7. Conditional Turbo Boost bar via GPU-composited scaleX (ZERO width reflow)
  if (hasTurbo.value && turboFillRef.value) {
    if (Math.abs(animBoostRatio - lastBoostTransform) > 0.0004) {
      turboFillRef.value.style.transform = `scale3d(${animBoostRatio.toFixed(4)}, 1, 1)`
      lastBoostTransform = animBoostRatio
    }
    const overboost = animBoostRatio >= 0.82
    if (overboost !== lastOverboost) {
      lastOverboost = overboost
      turboFillRef.value.classList.toggle("is-overboost", overboost)
    }
    const boostTxt = (animBoostBar >= 0 ? "+" : "") + animBoostBar.toFixed(2)
    if (boostTxt !== lastBoostText && turboValRef.value) {
      lastBoostText = boostTxt
      turboValRef.value.textContent = boostTxt
    }
  }

  rafId = requestAnimationFrame(renderFrame)
}

useStreams(["electrics", "engineInfo"], streams => {
  if (!streams || typeof streams !== "object") return

  const e = streams.electrics && typeof streams.electrics === "object" ? streams.electrics : null
  const eng = Array.isArray(streams.engineInfo) ? streams.engineInfo : null
  if (!e && !eng) return

  let rawMaxRpm = eng ? safeNum(eng[1], NaN) : NaN
  if (!Number.isFinite(rawMaxRpm) || rawMaxRpm < 1500) {
    rawMaxRpm = e ? safeNum(e.maxrpm, NaN) : NaN
  }
  const maxRpm = clamp(Number.isFinite(rawMaxRpm) ? rawMaxRpm : 8000, 2000, 18000)

  const rawShiftUp = eng ? safeNum(eng[2], NaN) : NaN
  const redline = Number.isFinite(rawShiftUp) && rawShiftUp > 1000 && rawShiftUp < maxRpm
    ? rawShiftUp
    : Math.round(maxRpm * 0.86)

  let rawRpm = e ? safeNum(e.rpmTacho, NaN) : NaN
  if (!Number.isFinite(rawRpm) && e) rawRpm = safeNum(e.rpm, NaN)
  if (!Number.isFinite(rawRpm) && eng) rawRpm = safeNum(eng[4], 0)
  const rpm = clamp(Number.isFinite(rawRpm) ? rawRpm : 0, 0, maxRpm * 1.04)

  let rawSpeedMs = e ? safeNum(e.wheelspeed, NaN) : NaN
  if (!Number.isFinite(rawSpeedMs) && e) rawSpeedMs = safeNum(e.airspeed, NaN)
  if (!Number.isFinite(rawSpeedMs) && eng) rawSpeedMs = safeNum(eng[10], 0)
  lastRawSpeedMs = Math.abs(Number.isFinite(rawSpeedMs) ? rawSpeedMs : 0)
  const displaySpeed = lastRawSpeedMs * speedMultiplier

  const rawBoostPsi = e ? safeNum(e.turboBoost, NaN) : NaN
  const rawMaxPsi = e ? safeNum(e.boostMax, NaN) : NaN
  const turboPresent = (Number.isFinite(rawMaxPsi) && rawMaxPsi > 1.0)
    || (Number.isFinite(rawBoostPsi) && rawBoostPsi > 0.15)

  let boostBar = 0
  let boostRatio = 0
  if (turboPresent) {
    boostBar = Number.isFinite(rawBoostPsi) ? rawBoostPsi / PSI_PER_BAR : 0
    const maxBar = Number.isFinite(rawMaxPsi) && rawMaxPsi > 2 ? rawMaxPsi / PSI_PER_BAR : 2.0
    boostRatio = clamp(Math.max(0, boostBar) / Math.max(0.5, maxBar), 0, 1)
  }

  // Write ONLY plain JS targets (zero Vue reactivity cost on telemetry ticks)
  targetMaxRpm = maxRpm
  targetRedline = redline
  targetRedlineRatio = clamp(redline / maxRpm, 0.72, 0.94)
  targetRpm = rpm
  targetSpeed = displaySpeed
  targetThrottle = clamp(e ? safeNum(e.throttle, 0) : 0, 0, 1)
  targetBrake = clamp(e ? safeNum(e.brake, 0) : 0, 0, 1)
  targetBoostBar = boostBar
  targetBoostRatio = boostRatio
  targetGear = formatGear(e, eng)

  // Infrequent structural updates only (car swap)
  const maxK = Math.max(4, Math.min(18, Math.round(maxRpm / 1000)))
  if (maxK !== lastMaxK) {
    lastMaxK = maxK
    rpmTicks.value = buildTicks(maxK)
  }

  if (turboPresent !== hasTurbo.value) {
    hasTurbo.value = turboPresent
    lastBoostTransform = -1
    lastBoostText = ""
    lastOverboost = false
  }
})

onMounted(() => {
  if (ledStripRef.value) {
    ledEls = Array.from(ledStripRef.value.children)
  }
  const redIdx = Math.max(20, Math.min(SEGMENT_COUNT - 2, Math.round(targetRedlineRatio * SEGMENT_COUNT)))
  const warnIdx = Math.max(14, redIdx - 4)
  syncLedZones(redIdx, warnIdx)

  events.on("NoHesiUpdate", onNoHesiUpdate)
  events.on("SettingsChanged", onSettingsChanged)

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
  events.off("NoHesiUpdate", onNoHesiUpdate)
  events.off("SettingsChanged", onSettingsChanged)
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
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  color: #F4F6F8;
  user-select: none;
  pointer-events: none;
  contain: layout style paint;
}

.nhc-plate {
  width: 100%;
  box-sizing: border-box;
  padding: 11px 14px 10px 14px;
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(11, 13, 18, 0.86) 0%, rgba(8, 10, 14, 0.92) 100%);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-left: 2px solid rgba(255, 255, 255, 0.22);
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.14s ease;
}

.nhc-root.is-redline .nhc-plate {
  border-left-color: #E11D48;
  border-color: rgba(225, 29, 72, 0.45);
}

/* Top Segmented LED RPM Bar + Continuous Smooth Rev Ribbon */
.nhc-rpm-section {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.nhc-led-strip {
  display: grid;
  grid-template-columns: repeat(28, 1fr);
  gap: 2px;
  height: 10px;
  padding: 0 2px;
}

.nhc-led {
  height: 100%;
  border-radius: 1px;
  transform: skewX(-14deg) translateZ(0);
  background: rgba(255, 255, 255, 0.08);
  will-change: opacity;
}

.nhc-led.zone-red {
  background: rgba(225, 29, 72, 0.18);
}

.nhc-led.is-lit.zone-base {
  background: #F4F6F8;
}

.nhc-led.is-lit.zone-amber {
  background: #F59E0B;
}

.nhc-led.is-lit.zone-red {
  background: #E11D48;
}

.nhc-rpm-ribbon-track {
  width: 100%;
  height: 2px;
  border-radius: 1px;
  background: rgba(255, 255, 255, 0.07);
  overflow: hidden;
  contain: layout style paint;
}

.nhc-rpm-ribbon-fill {
  width: 100%;
  height: 100%;
  border-radius: 1px;
  background: #FFFFFF;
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

.nhc-rpm-scale {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 1px;
}

.nhc-ticks {
  flex: 1;
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  font-weight: 600;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #64748B;
}

.nhc-rpm-readout {
  font-size: 10px;
  font-weight: 700;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #94A3B8;
  white-space: nowrap;
}

.nhc-rpm-readout em {
  font-style: normal;
  font-size: 8px;
  letter-spacing: 0.08em;
  color: #64748B;
}

/* Main Telemetry Row */
.nhc-main-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nhc-gear-box {
  width: 52px;
  height: 54px;
  border-radius: 6px;
  background: #141821;
  border: 1px solid rgba(255, 255, 255, 0.12);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transform: scale3d(1, 1, 1);
  will-change: transform;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.nhc-gear-box.is-shift {
  background: #E11D48;
  border-color: #FB7185;
}

.nhc-gear-lbl {
  font-size: 7.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #64748B;
  line-height: 1;
  margin-bottom: 2px;
}

.nhc-gear-box.is-shift .nhc-gear-lbl {
  color: rgba(255, 255, 255, 0.85);
}

.nhc-gear-val {
  font-size: 30px;
  line-height: 1;
  font-weight: 900;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
}

.nhc-speed-block {
  flex: 1;
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  padding-right: 4px;
}

.nhc-speed-val {
  font-size: 52px;
  line-height: 0.9;
  font-weight: 800;
  letter-spacing: -2px;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
}

.nhc-root.is-highspeed .nhc-speed-val {
  color: #F8FAFC;
}

.nhc-speed-unit {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748B;
}

/* Vertical GT7-Style Pedal Bars (100% GPU-Composited scaleY) */
.nhc-pedals {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding-left: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nhc-pedal-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.nhc-pedal-track {
  width: 6px;
  height: 44px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.09);
  overflow: hidden;
  contain: layout style paint;
}

.nhc-pedal-fill {
  width: 100%;
  height: 100%;
  border-radius: 2px;
  transform-origin: bottom center;
  transform: scale3d(1, 0, 1);
  will-change: transform;
}

.nhc-fill-brk {
  background: #E11D48;
}

.nhc-fill-thr {
  background: #22C55E;
}

.nhc-pedal-lbl {
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #64748B;
  line-height: 1;
}

/* Conditional Slim Turbo Strip (100% GPU-Composited scaleX) */
.nhc-turbo-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.nhc-turbo-lbl {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #64748B;
  flex-shrink: 0;
}

.nhc-turbo-track {
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.09);
  overflow: hidden;
  contain: layout style paint;
}

.nhc-turbo-fill {
  width: 100%;
  height: 100%;
  background: #E2E8F0;
  transform-origin: left center;
  transform: scale3d(0, 1, 1);
  will-change: transform;
  transition: background-color 0.12s ease;
}

.nhc-turbo-fill.is-overboost {
  background: #E11D48;
}

.nhc-turbo-val {
  font-size: 10px;
  font-weight: 700;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #CBD5E1;
  min-width: 58px;
  text-align: right;
}

.nhc-turbo-val em {
  font-style: normal;
  font-size: 8px;
  color: #64748B;
}
</style>
