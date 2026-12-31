<template>
  <div ref="rootEl" class="nht-root">
    <div ref="pillEl" class="nht-pill">
      <!-- FPS + Frametime Group -->
      <div class="nht-group">
        <span ref="fpsDotEl" class="nht-dot tier-good"></span>
        <span ref="fpsValEl" class="nht-val">--</span>
        <span class="nht-label">FPS</span>
        <span ref="fpsFtEl" class="nht-ft"></span>
      </div>

      <span class="nht-divider"></span>

      <!-- Ping / Solo Group -->
      <div class="nht-group">
        <span ref="pingDotEl" class="nht-dot tier-solo"></span>
        <span v-show="isOnline" class="nht-ping-online">
          <span ref="pingValEl" class="nht-val">0</span><span class="nht-ms">ms</span>
        </span>
        <span v-show="!isOnline" class="nht-solo">SOLO</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"

const { events } = useBridge()

const pillEl = ref(null)
const fpsDotEl = ref(null)
const fpsValEl = ref(null)
const fpsFtEl = ref(null)
const pingDotEl = ref(null)
const pingValEl = ref(null)

const rootEl = ref(null)
const HUD_SCALE_STORAGE_KEY = "nohesi_hud_scale"
const HUD_LAYOUT_STORAGE_KEY = "nohesi_hud_layout_v2"
const HUD_SCALE_MIN = 0.50
const HUD_SCALE_MAX = 2.00
const HUD_DEF_TELEMETRY = { x: 80, y: 4, scale: 1.0 }

const isOnline = ref(false)

function parseHudScale(raw) {
  const v = (raw && typeof raw === "object") ? raw.scale : raw
  const n = Number(v)
  if (!Number.isFinite(n)) return 1.0
  return clamp(n, HUD_SCALE_MIN, HUD_SCALE_MAX)
}

function normalizePercentLayout(raw) {
  if (!raw || typeof raw !== "object") return { ...HUD_DEF_TELEMETRY }
  const x = Number(raw.x)
  const y = Number(raw.y)
  return {
    x: Number.isFinite(x) ? clamp(Math.round(x * 10) / 10, 2, 98) : HUD_DEF_TELEMETRY.x,
    y: Number.isFinite(y) ? clamp(Math.round(y * 10) / 10, 2, 98) : HUD_DEF_TELEMETRY.y,
    scale: parseHudScale(raw.scale ?? HUD_DEF_TELEMETRY.scale),
  }
}

function readHudLayout() {
  try {
    const raw = window.localStorage?.getItem(HUD_LAYOUT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object" && parsed.telemetry) {
        return normalizePercentLayout(parsed.telemetry)
      }
    }
  } catch (_) {}
  return { ...HUD_DEF_TELEMETRY }
}

const hudLayout = ref(readHudLayout())

let cachedAppHost = null
let lastAppliedSig = ""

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
  return fallbackAbs
}

let layoutRetryTimers = []
function clearLayoutRetryTimers() {
  for (const id of layoutRetryTimers) clearTimeout(id)
  layoutRetryTimers = []
}

function applyOuterLayout(layout) {
  const root = rootEl.value
  if (!root) return
  const l = layout || hudLayout.value
  const host = findAppHost(root)
  if (!host || !host.style) {
    root.style.transformOrigin = "center center"
    root.style.transform = `scale(${l.scale})`
    return
  }
  let node = root
  while (node && node !== host) {
    if (node.style) node.style.overflow = "visible"
    node = node.parentElement
  }
  host.style.position = "absolute"
  host.style.left = `${l.x}%`
  host.style.top = `${l.y}%`
  host.style.right = "auto"
  host.style.bottom = "auto"
  host.style.margin = "0"
  host.style.overflow = "visible"
  host.style.zIndex = "30"
  host.style.transformOrigin = "center center"
  host.style.transform = `translate3d(-50%, -50%, 0) scale(${l.scale})`
  lastAppliedSig = `${l.x}|${l.y}|${l.scale}`
}

function onHudLayoutEvent(ev) {
  const w = ev?.detail?.telemetry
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

const TIER_CLASSES = ["tier-good", "tier-warn", "tier-crit", "tier-solo"]
const ACCENT_CLASSES = ["accent-warn", "accent-crit"]

// Non-reactive animation state (zero Vue virtual DOM churn at 144-240Hz)
let rafId = 0
let mounted = false
let lastFrameTs = 0

let hasLuaFps = false
let uiFpsEma = 0
let targetFps = 0
let targetFrameTimeMs = 0
let displayFps = 0
let displayFrameTimeMs = 0

let mpActive = false
let targetPingMs = -1
let displayPingMs = 0

let lastFpsText = ""
let lastFtText = ""
let lastPingText = ""
let lastFpsTier = "tier-good"
let lastPingTier = "tier-solo"
let lastAccent = ""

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

function updatePillAccent(fpsTier, pingTier) {
  let nextAccent = ""
  if (fpsTier === "tier-crit" || pingTier === "tier-crit") {
    nextAccent = "accent-crit"
  } else if (fpsTier === "tier-warn" || pingTier === "tier-warn") {
    nextAccent = "accent-warn"
  }

  if (nextAccent === lastAccent) return
  lastAccent = nextAccent

  const pill = pillEl.value
  if (!pill) return
  for (let i = 0; i < ACCENT_CLASSES.length; i++) {
    pill.classList.remove(ACCENT_CLASSES[i])
  }
  if (nextAccent) {
    pill.classList.add(nextAccent)
  }
}

function onNoHesiUpdate(data) {
  if (!cachedAppHost || lastAppliedSig !== `${hudLayout.value.x}|${hudLayout.value.y}|${hudLayout.value.scale}`) {
    hudLayout.value = readHudLayout()
    applyOuterLayout(hudLayout.value)
  }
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

  // Fallback local UI FPS EMA until first Lua render FPS arrives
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

  // Smooth Ping interpolation
  const onlineNow = mpActive && targetPingMs >= 0
  if (onlineNow) {
    displayPingMs += (targetPingMs - displayPingMs) * alpha
  }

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
    lastFpsTier = nextFpsTier
  }

  const nextPingTier = getPingTier(onlineNow, onlineNow ? displayPingMs : -1)
  if (nextPingTier !== lastPingTier) {
    setTierClass(pingDotEl.value, nextPingTier, lastPingTier)
    lastPingTier = nextPingTier
  }

  updatePillAccent(lastFpsTier, lastPingTier)

  rafId = requestAnimationFrame(tick)
}

onMounted(() => {
  mounted = true
  hudLayout.value = readHudLayout()
  applyOuterLayout(hudLayout.value)
  clearLayoutRetryTimers()
  layoutRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyOuterLayout(hudLayout.value), ms))
  window.addEventListener("nohesi-hud-layout", onHudLayoutEvent)
  window.addEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.addEventListener("storage", onHudScaleStorage)
  events.on("NoHesiUpdate", onNoHesiUpdate)
  rafId = requestAnimationFrame(tick)
})

onUnmounted(() => {
  mounted = false
  clearLayoutRetryTimers()
  window.removeEventListener("nohesi-hud-layout", onHudLayoutEvent)
  window.removeEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.removeEventListener("storage", onHudScaleStorage)
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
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
  align-items: center;
  justify-content: center;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  color: #F4F6F8;
  user-select: none;
  pointer-events: none;
  overflow: visible;
}

.nht-pill {
  height: 26px;
  max-width: 100%;
  box-sizing: border-box;
  padding: 0 9px;
  border-radius: 6px;
  background: rgba(7, 9, 13, 0.56);
  border: 1px solid rgba(255, 255, 255, 0.10);
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 7px;
  white-space: nowrap;
  overflow: hidden;
  transition: border-color 0.16s ease;
}

.nht-pill.accent-warn {
  border-color: rgba(245, 158, 11, 0.28);
}

.nht-pill.accent-crit {
  border-color: rgba(225, 29, 72, 0.42);
}

.nht-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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
  background: #10B981;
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

.nht-val {
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  color: #FFFFFF;
  letter-spacing: -0.01em;
}

.nht-label {
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
  line-height: 1;
  color: rgba(148, 163, 184, 0.72);
}

.nht-ft {
  margin-left: 2px;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  color: rgba(148, 163, 184, 0.68);
}

.nht-ft:empty {
  display: none;
}

.nht-divider {
  width: 1px;
  height: 12px;
  background: rgba(255, 255, 255, 0.14);
  flex-shrink: 0;
}

.nht-ping-online {
  display: inline-flex;
  align-items: baseline;
  line-height: 1;
}

.nht-ms {
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  color: rgba(203, 213, 225, 0.82);
}

.nht-solo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 5px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
  line-height: 1;
  color: rgba(148, 163, 184, 0.86);
}
</style>
