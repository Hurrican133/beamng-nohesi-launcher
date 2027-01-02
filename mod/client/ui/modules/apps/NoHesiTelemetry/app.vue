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
const HUD_LAYOUT_STORAGE_KEY = "nohesi_hud_layout_v3"
const HUD_SCALE_MIN = 0.50
const HUD_SCALE_MAX = 2.00
const HUD_DEF_TELEMETRY = { x: 24, y: 3.5, scale: 1.0 }
const VIEWPORT_EDGE_PAD = 10
const TELEMETRY_BASE_W = 216
const TELEMETRY_BASE_H = 28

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
  const root = rootEl.value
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
  const rawW = Math.max(host.offsetWidth || 0, root.scrollWidth || 0, TELEMETRY_BASE_W)
  const rawH = Math.max(host.offsetHeight || 0, root.scrollHeight || 0, TELEMETRY_BASE_H)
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
    host.style.zIndex === "30" &&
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
    host.style.zIndex = "30"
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
const SMOOTH_ALPHA = 0.35

// Event-driven direct DOM state (zero rAF spin between NoHesiUpdate ticks)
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

function renderTelemetryDom() {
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

  const onlineNow = mpActive && targetPingMs >= 0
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
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return

  const perf = data.perf && typeof data.perf === "object" ? data.perf : null

  let incomingFps = readFiniteNumber(data.fps)
  if (!Number.isFinite(incomingFps) || incomingFps <= 0) {
    incomingFps = perf ? readFiniteNumber(perf.fps) : NaN
  }

  let clampedFps = 0
  if (Number.isFinite(incomingFps) && incomingFps > 0) {
    clampedFps = clamp(incomingFps, 1, 999)
    displayFps = displayFps <= 0
      ? clampedFps
      : displayFps + (clampedFps - displayFps) * SMOOTH_ALPHA
  }

  let incomingFt = readFiniteNumber(data.frameTimeMs)
  if (!Number.isFinite(incomingFt) || incomingFt <= 0) {
    incomingFt = perf ? readFiniteNumber(perf.frameTimeMs) : NaN
  }
  if (Number.isFinite(incomingFt) && incomingFt > 0) {
    const clampedFt = clamp(incomingFt, 0.5, 500)
    displayFrameTimeMs = displayFrameTimeMs <= 0
      ? clampedFt
      : displayFrameTimeMs + (clampedFt - displayFrameTimeMs) * SMOOTH_ALPHA
  } else if (clampedFps > 0) {
    const derivedFt = clamp(1000 / clampedFps, 0.5, 500)
    displayFrameTimeMs = displayFrameTimeMs <= 0
      ? derivedFt
      : displayFrameTimeMs + (derivedFt - displayFrameTimeMs) * SMOOTH_ALPHA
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
  } else if (nextOnline) {
    displayPingMs = displayPingMs <= 0
      ? targetPingMs
      : displayPingMs + (targetPingMs - displayPingMs) * SMOOTH_ALPHA
  }

  renderTelemetryDom()
}

onMounted(() => {
  hudLayout.value = readHudLayout()
  applyOuterLayout(hudLayout.value)
  clearLayoutRetryTimers()
  layoutRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyOuterLayout(hudLayout.value), ms))
  window.addEventListener("nohesi-hud-layout", onHudLayoutEvent)
  window.addEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.addEventListener("storage", onHudScaleStorage)
  window.addEventListener("resize", onWindowResize)
  events.on("NoHesiUpdate", onNoHesiUpdate)
  events.on("UiAppsChanged", onUiAppsChanged)
  events.on("UiAppLayoutsChanged", onUiAppsChanged)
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
  events.off("UiAppsChanged", onUiAppsChanged)
  events.off("UiAppLayoutsChanged", onUiAppsChanged)
  cachedAppHost = null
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
