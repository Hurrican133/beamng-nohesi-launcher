// Reactive loading screen context shared between NoHesiMainMenu, NoHesiOS,
// index.js, and the standalone NoHesiLoadingOverlay Vue app.
// Persists to window.__nohesiLoadingCtx and broadcasts CustomEvent('nohesi-loading-context')
// so separate Vue app mounts always stay synchronized.

import { ref } from "vue"

export const BANNER_BASE = "/ui/ui-vue/mods/NoHesiOS/assets/banners"
export const LOADING_CONTEXT_EVENT = "nohesi-loading-context"

export const MAP_BANNERS = Object.freeze({
  hero: `${BANNER_BASE}/hero-night-highway.jpg`,
  shutoko: `${BANNER_BASE}/map-custom-shutoko.jpg`,
  west_coast_usa: `${BANNER_BASE}/map-west-coast.jpg`,
  italy: `${BANNER_BASE}/map-italy.jpg`,
  hirochi_raceway: `${BANNER_BASE}/map-hirochi.jpg`,
})

const SHUTOKO_RE = /shutoko|shuto|tokyo|wangan|tatsumi|\bsrp\b|(?:^|[\/_\-\s])c1(?:$|[\/_\-\s.])/
const WEST_COAST_RE = /west[_\-\s]?coast|wcusa/
const ITALY_RE = /\bitaly\b|italia/
const HIROCHI_RE = /hirochi/

export function resolveMapBanner(levelKeyOrPath) {
  const raw = String(levelKeyOrPath || "").trim().toLowerCase()
  if (!raw) return MAP_BANNERS.hero
  if (SHUTOKO_RE.test(raw)) return MAP_BANNERS.shutoko
  if (WEST_COAST_RE.test(raw)) return MAP_BANNERS.west_coast_usa
  if (ITALY_RE.test(raw)) return MAP_BANNERS.italy
  if (HIROCHI_RE.test(raw)) return MAP_BANNERS.hirochi_raceway
  return MAP_BANNERS.hero
}

function createDefaultContext() {
  return {
    levelKey: "",
    mapName: "",
    spawnName: "",
    mode: "",
    targetLabel: "",
    bannerUrl: MAP_BANNERS.hero,
    updatedAt: 0,
  }
}

function normalizeContext(raw) {
  const base = createDefaultContext()
  if (!raw || typeof raw !== "object") return base
  const levelKey = typeof raw.levelKey === "string" ? raw.levelKey.trim() : ""
  const mapName = typeof raw.mapName === "string" ? raw.mapName.trim() : ""
  const spawnName = typeof raw.spawnName === "string" ? raw.spawnName.trim() : ""
  const mode = typeof raw.mode === "string" ? raw.mode.trim().toLowerCase() : ""
  const targetLabel = typeof raw.targetLabel === "string" ? raw.targetLabel.trim() : ""
  const explicitBanner = typeof raw.bannerUrl === "string" ? raw.bannerUrl.trim() : ""
  const bannerUrl = explicitBanner || resolveMapBanner(levelKey || mapName)
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0
  return {
    levelKey,
    mapName,
    spawnName,
    mode,
    targetLabel,
    bannerUrl,
    updatedAt,
  }
}

function readWindowContext() {
  if (typeof window === "undefined") return null
  const stored = window.__nohesiLoadingCtx
  if (!stored || typeof stored !== "object") return null
  return normalizeContext(stored)
}

const contextRef = ref(readWindowContext() || createDefaultContext())
let isDispatchingLocal = false

function syncFromExternalEvent(evt) {
  if (isDispatchingLocal) return
  const detail = evt?.detail
  if (!detail || typeof detail !== "object") {
    contextRef.value = createDefaultContext()
    return
  }
  const normalized = normalizeContext(detail)
  if (normalized.updatedAt >= (contextRef.value.updatedAt || 0) || normalized.updatedAt === 0) {
    contextRef.value = normalized
  }
}

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener(LOADING_CONTEXT_EVENT, syncFromExternalEvent)
}

function emitContextUpdate(snapshot) {
  if (typeof window === "undefined") return
  isDispatchingLocal = true
  try {
    window.dispatchEvent(
      new CustomEvent(LOADING_CONTEXT_EVENT, {
        detail: { ...snapshot },
      }),
    )
  } catch (err) {
    // ignore event dispatch errors during teardown
  } finally {
    isDispatchingLocal = false
  }
}

export function setLoadingContext(patch) {
  if (!patch || typeof patch !== "object") {
    return getLoadingContext()
  }

  const stored = readWindowContext()
  const current =
    stored && stored.updatedAt > (contextRef.value.updatedAt || 0)
      ? stored
      : contextRef.value

  const nextMode =
    patch.mode !== undefined ? String(patch.mode || "").trim().toLowerCase() : current.mode
  const modeChanged =
    patch.mode !== undefined && Boolean(current.mode) && nextMode !== current.mode

  const seed = patch.reset === true || modeChanged ? createDefaultContext() : { ...current }

  const nextLevelKey =
    patch.levelKey !== undefined ? String(patch.levelKey || "").trim() : seed.levelKey
  const nextMapName =
    patch.mapName !== undefined ? String(patch.mapName || "").trim() : seed.mapName
  const nextSpawnName =
    patch.spawnName !== undefined ? String(patch.spawnName || "").trim() : seed.spawnName
  const nextTargetLabel =
    patch.targetLabel !== undefined ? String(patch.targetLabel || "").trim() : seed.targetLabel

  let nextBannerUrl = seed.bannerUrl
  if (typeof patch.bannerUrl === "string" && patch.bannerUrl.trim()) {
    nextBannerUrl = patch.bannerUrl.trim()
  } else if (
    patch.levelKey !== undefined ||
    patch.mapName !== undefined ||
    patch.reset === true ||
    modeChanged
  ) {
    nextBannerUrl = resolveMapBanner(nextLevelKey || nextMapName)
  } else if (!nextBannerUrl) {
    nextBannerUrl = resolveMapBanner(nextLevelKey || nextMapName)
  }

  const next = {
    levelKey: nextLevelKey,
    mapName: nextMapName,
    spawnName: nextSpawnName,
    mode: nextMode,
    targetLabel: nextTargetLabel,
    bannerUrl: nextBannerUrl,
    updatedAt: Date.now(),
  }

  contextRef.value = next
  if (typeof window !== "undefined") {
    window.__nohesiLoadingCtx = { ...next }
  }
  emitContextUpdate(next)
  return { ...next }
}

export function getLoadingContext() {
  const stored = readWindowContext()
  if (stored && stored.updatedAt > (contextRef.value.updatedAt || 0)) {
    contextRef.value = stored
  }
  return { ...contextRef.value }
}

export function clearLoadingContext() {
  const reset = createDefaultContext()
  contextRef.value = reset
  if (typeof window !== "undefined") {
    window.__nohesiLoadingCtx = null
  }
  emitContextUpdate(reset)
  return { ...reset }
}

export function useLoadingContext() {
  const stored = readWindowContext()
  if (stored && stored.updatedAt > (contextRef.value.updatedAt || 0)) {
    contextRef.value = stored
  }
  return contextRef
}
