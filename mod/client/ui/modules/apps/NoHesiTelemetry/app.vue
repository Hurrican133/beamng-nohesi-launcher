<template>
  <div class="nht-root">
    <div ref="plateEl" class="nht-plate">
      <!-- FPS Telemetry Cell -->
      <div class="nht-cell">
        <div class="nht-head">
          <span class="nht-label">FPS</span>
          <span ref="fpsDotEl" class="nht-dot tier-good"></span>
        </div>
        <div class="nht-val-row">
          <span ref="fpsValEl" class="nht-value">--</span>
          <span ref="fpsFtEl" class="nht-sub"></span>
        </div>
        <div class="nht-bar-track">
          <div ref="fpsBarEl" class="nht-bar-fill tier-good"></div>
        </div>
      </div>

      <div class="nht-divider"></div>

      <!-- Ping / Connection Telemetry Cell -->
      <div class="nht-cell">
        <div class="nht-head">
          <span class="nht-label">PING</span>
          <span ref="pingDotEl" class="nht-dot tier-solo"></span>
        </div>
        <div class="nht-val-row">
          <div v-show="isOnline" class="nht-ping-online">
            <span ref="pingValEl" class="nht-value">0</span>
            <span class="nht-unit">ms</span>
          </div>
          <span v-show="!isOnline" class="nht-solo-badge">SOLO</span>
        </div>
        <div class="nht-bar-track">
          <div ref="pingBarEl" class="nht-bar-fill tier-solo"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"

const { api, events } = useBridge()

const plateEl = ref(null)
const fpsDotEl = ref(null)
const fpsValEl = ref(null)
const fpsFtEl = ref(null)
const fpsBarEl = ref(null)
const pingDotEl = ref(null)
const pingValEl = ref(null)
const pingBarEl = ref(null)

const isOnline = ref(false)

const TIER_CLASSES = ["tier-good", "tier-warn", "tier-crit", "tier-solo"]
const ACCENT_CLASSES = ["accent-warn", "accent-crit"]

// Non-reactive animation state (zero Vue virtual DOM churn at 144–240Hz)
let rafId = 0
let initTimer = null
let mounted = false
let lastFrameTs = 0

let hasLuaFps = false
let uiFpsEma = 0
let targetFps = 0
let targetFrameTimeMs = 0
let displayFps = 0
let displayFrameTimeMs = 0
let displayFpsBar = 0

let mpActive = false
let targetPingMs = -1
let displayPingMs = 0
let displayPingBar = 0.28

let lastFpsText = ""
let lastFtText = ""
let lastPingText = ""
let lastFpsTier = "tier-good"
let lastPingTier = "tier-solo"
let lastAccent = ""
let lastFpsBarScale = -1
let lastPingBarScale = -1

function clamp(val, minVal, maxVal) {
  if (!Number.isFinite(val)) return minVal
  if (val < minVal) return minVal
  if (val > maxVal) return maxVal
  return val
}

function readFiniteNumber(val) {
  if (val === null || val === undefined || val === "") return NaN
  const n = Number(val)
  return Number.isFinite(n) ? n : NaN
}

function setTierClass(el, nextTier, prevTier) {
  if (!el || nextTier === prevTier) return
  for (let i = 0; i < TIER_CLASSES.length; i++) {
    el.classList.remove(TIER_CLASSES[i])
  }
  el.classList.add(nextTier)
}

function getFpsTier(fps) {
  if (fps <= 0) return "tier-solo"
  if (fps >= 70) return "tier-good"
  if (fps >= 45) return "tier-warn"
  return "tier-crit"
}

function getPingTier(online, pingMs) {
  if (!online || pingMs < 0) return "tier-solo"
  if (pingMs < 60) return "tier-good"
  if (pingMs <= 120) return "tier-warn"
  return "tier-crit"
}

function updatePlateAccent(fpsTier, pingTier) {
  let nextAccent = ""
  if (fpsTier === "tier-crit" || pingTier === "tier-crit") {
    nextAccent = "accent-crit"
  } else if (fpsTier === "tier-warn" || pingTier === "tier-warn") {
    nextAccent = "accent-warn"
  }

  if (nextAccent === lastAccent) return
  lastAccent = nextAccent

  const plate = plateEl.value
  if (!plate) return
  for (let i = 0; i < ACCENT_CLASSES.length; i++) {
    plate.classList.remove(ACCENT_CLASSES[i])
  }
  if (nextAccent) {
    plate.classList.add(nextAccent)
  }
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return

  const perf = data.perf && typeof data.perf === "object" ? data.perf : null

  let incomingFps = readFiniteNumber(data.fps)
  if (!Number.isFinite(incomingFps) || incomingFps <= 0) {
    incomingFps = perf ? readFiniteNumber(perf.fps) : NaN
  }

  if (Number.isFinite(incomingFps) && incomingFps > 0) {
    targetFps = clamp(incomingFps, 1, 999)
    if (!hasLuaFps) {
      hasLuaFps = true
      if (displayFps <= 0) displayFps = targetFps
    }
  }

  let incomingFt = readFiniteNumber(data.frameTimeMs)
  if (!Number.isFinite(incomingFt) || incomingFt <= 0) {
    incomingFt = perf ? readFiniteNumber(perf.frameTimeMs) : NaN
  }
  if (Number.isFinite(incomingFt) && incomingFt > 0) {
    targetFrameTimeMs = clamp(incomingFt, 0.5, 500)
  } else if (hasLuaFps && targetFps > 0) {
    targetFrameTimeMs = 1000 / targetFps
  }

  const nextMp = Boolean(data.isMultiplayer)
  let incomingPing = readFiniteNumber(data.pingMs)
  if (!Number.isFinite(incomingPing) && perf) {
    incomingPing = readFiniteNumber(perf.pingMs)
  }

  mpActive = nextMp
  targetPingMs = Number.isFinite(incomingPing) ? incomingPing : -1

  const nextOnline = mpActive && targetPingMs >= 0
  if (nextOnline !== isOnline.value) {
    isOnline.value = nextOnline
    if (nextOnline) {
      displayPingMs = targetPingMs
    }
  }
}

function tick(now) {
  if (!mounted) return

  const ts = typeof now === "number" && Number.isFinite(now) ? now : performance.now()
  const rawDtMs = lastFrameTs > 0 ? ts - lastFrameTs : 16.667
  lastFrameTs = ts

  const dt = clamp(rawDtMs / 1000, 0.0005, 0.05)
  const alpha = 1 - Math.exp(-14 * dt)

  // Fallback local UI FPS estimate until first real Lua render FPS arrives
  if (!hasLuaFps && rawDtMs >= 1.5 && rawDtMs <= 250) {
    const instFps = clamp(1000 / rawDtMs, 5, 480)
    uiFpsEma = uiFpsEma > 0 ? uiFpsEma + (instFps - uiFpsEma) * (1 - Math.exp(-6 * dt)) : instFps
    targetFps = uiFpsEma
    targetFrameTimeMs = 1000 / uiFpsEma
  }

  // Smooth FPS & frametime interpolation
  if (targetFps > 0) {
    if (displayFps <= 0) {
      displayFps = targetFps
    } else {
      displayFps += (targetFps - displayFps) * alpha
    }
  }

  if (targetFrameTimeMs > 0) {
    if (displayFrameTimeMs <= 0) {
      displayFrameTimeMs = targetFrameTimeMs
    } else {
      displayFrameTimeMs += (targetFrameTimeMs - displayFrameTimeMs) * alpha
    }
  }

  // Compute FPS + frametime stability target scale (0.04..1.0)
  let targetFpsBar = 0
  if (displayFps > 0) {
    const baseRatio = clamp(displayFps / 144, 0.04, 1)
    let stability = 1
    if (targetFrameTimeMs > 0) {
      const idealFt = 1000 / Math.max(1, displayFps)
      if (targetFrameTimeMs > idealFt * 1.2) {
        stability = clamp(idealFt / targetFrameTimeMs, 0.55, 1)
      }
    }
    targetFpsBar = clamp(baseRatio * stability, 0.04, 1)
  }
  displayFpsBar += (targetFpsBar - displayFpsBar) * alpha

  // Smooth Ping interpolation
  const onlineNow = mpActive && targetPingMs >= 0
  let targetPingBar = 0.28
  if (onlineNow) {
    displayPingMs += (targetPingMs - displayPingMs) * alpha
    targetPingBar = clamp(1 - displayPingMs / 180, 0.1, 1)
  }
  displayPingBar += (targetPingBar - displayPingBar) * alpha

  // Direct DOM updates (no Vue re-renders)
  const roundedFps = displayFps > 0 ? Math.round(displayFps) : 0
  const nextFpsText = roundedFps > 0 ? String(roundedFps) : "--"
  if (nextFpsText !== lastFpsText && fpsValEl.value) {
    lastFpsText = nextFpsText
    fpsValEl.value.textContent = nextFpsText
  }

  const nextFtText = displayFrameTimeMs > 0
    ? (displayFrameTimeMs >= 99.5 ? `${Math.round(displayFrameTimeMs)}ms` : `${displayFrameTimeMs.toFixed(1)}ms`)
    : ""
  if (nextFtText !== lastFtText && fpsFtEl.value) {
    lastFtText = nextFtText
    fpsFtEl.value.textContent = nextFtText
  }

  if (onlineNow) {
    const roundedPing = Math.max(0, Math.round(displayPingMs))
    const nextPingText = String(roundedPing)
    if (nextPingText !== lastPingText && pingValEl.value) {
      lastPingText = nextPingText
      pingValEl.value.textContent = nextPingText
    }
  }

  const nextFpsTier = getFpsTier(roundedFps)
  if (nextFpsTier !== lastFpsTier) {
    setTierClass(fpsDotEl.value, nextFpsTier, lastFpsTier)
    setTierClass(fpsBarEl.value, nextFpsTier, lastFpsTier)
    lastFpsTier = nextFpsTier
  }

  const nextPingTier = getPingTier(onlineNow, onlineNow ? displayPingMs : -1)
  if (nextPingTier !== lastPingTier) {
    setTierClass(pingDotEl.value, nextPingTier, lastPingTier)
    setTierClass(pingBarEl.value, nextPingTier, lastPingTier)
    lastPingTier = nextPingTier
  }

  updatePlateAccent(lastFpsTier, lastPingTier)

  if (fpsBarEl.value && Math.abs(displayFpsBar - lastFpsBarScale) > 0.0004) {
    lastFpsBarScale = displayFpsBar
    fpsBarEl.value.style.transform = `scale3d(${displayFpsBar.toFixed(4)}, 1, 1)`
  }
  if (pingBarEl.value && Math.abs(displayPingBar - lastPingBarScale) > 0.0004) {
    lastPingBarScale = displayPingBar
    pingBarEl.value.style.transform = `scale3d(${displayPingBar.toFixed(4)}, 1, 1)`
  }

  rafId = requestAnimationFrame(tick)
}

onMounted(() => {
  mounted = true
  events.on("NoHesiUpdate", onNoHesiUpdate)
  rafId = requestAnimationFrame(tick)

  initTimer = setTimeout(() => {
    if (api && typeof api.engineLua === "function") {
      api.engineLua("if extensions.nohesi_main and extensions.nohesi_main.requestState then extensions.nohesi_main.requestState() end")
    }
  }, 150)
})

onUnmounted(() => {
  mounted = false
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (initTimer) {
    clearTimeout(initTimer)
    initTimer = null
  }
  events.off("NoHesiUpdate", onNoHesiUpdate)
})
</script>

<style scoped>
.nht-root {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: stretch;
  justify-content: stretch;
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  color: #F4F6F8;
  user-select: none;
  pointer-events: none;
  contain: layout style paint;
}

.nht-plate {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(9, 11, 14, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-left: 2px solid rgba(255, 255, 255, 0.24);
  display: flex;
  align-items: stretch;
  gap: 9px;
  contain: layout style paint;
  transition: border-left-color 0.16s ease, border-color 0.16s ease;
}

.nht-plate.accent-warn {
  border-left-color: #F59E0B;
}

.nht-plate.accent-crit {
  border-color: rgba(225, 29, 72, 0.36);
  border-left-color: #E11D48;
}

.nht-cell {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.nht-divider {
  width: 1px;
  align-self: stretch;
  margin: 1px 0;
  background: rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nht-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  line-height: 1;
}

.nht-label {
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.15em;
  color: #64748B;
  line-height: 1;
}

.nht-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #64748B;
  transition: background-color 0.16s ease;
}

.nht-dot.tier-good {
  background: #22C55E;
}

.nht-dot.tier-warn {
  background: #F59E0B;
}

.nht-dot.tier-crit {
  background: #E11D48;
}

.nht-dot.tier-solo {
  background: #64748B;
}

.nht-val-row {
  height: 20px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px;
  overflow: hidden;
}

.nht-ping-online {
  display: flex;
  align-items: baseline;
  gap: 3px;
  min-width: 0;
}

.nht-value {
  font-size: 18px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: -0.4px;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
}

.nht-unit {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #64748B;
  line-height: 1;
}

.nht-sub {
  font-size: 8.5px;
  font-weight: 600;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #64748B;
  line-height: 1;
  white-space: nowrap;
}

.nht-solo-badge {
  align-self: center;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 7px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  line-height: 1.1;
  color: #94A3B8;
}

.nht-bar-track {
  width: 100%;
  height: 2px;
  border-radius: 1px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.nht-bar-fill {
  width: 100%;
  height: 100%;
  border-radius: 1px;
  transform-origin: left center;
  transform: scale3d(0, 1, 1);
  will-change: transform;
  background: #64748B;
  transition: background-color 0.16s ease;
}

.nht-bar-fill.tier-good {
  background: #22C55E;
}

.nht-bar-fill.tier-warn {
  background: #F59E0B;
}

.nht-bar-fill.tier-crit {
  background: #E11D48;
}

.nht-bar-fill.tier-solo {
  background: rgba(148, 163, 184, 0.35);
}
</style>
