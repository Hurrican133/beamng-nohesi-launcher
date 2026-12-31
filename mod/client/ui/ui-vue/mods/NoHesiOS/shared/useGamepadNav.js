import { nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { nohesiGamepadNav } from "./nohesiBridge.js"
import { playUiBack, playUiConfirm, playUiHover } from "./uiSfx.js"

const FOCUS_CLASS = "nh-gp-focus"
const LUA_FALLBACK_SILENCE_MS = 600
const HOLD_INITIAL_DELAY_MS = 360
const HOLD_REPEAT_INTERVAL_MS = 110
const STICK_DEADZONE = 0.55
const TRIGGER_THRESHOLD = 0.65
const MOUSE_WAKE_DELTA_PX = 8

const FOCUSABLE_SELECTOR = [
  "button:not(:disabled)",
  'input[type="range"]:not(:disabled)',
  'input[type="text"]:not(:disabled)',
  '[role="tab"]:not([aria-disabled="true"])',
  '[role="radio"]:not([aria-disabled="true"])',
  '[data-gp-focusable]:not([aria-disabled="true"])',
].join(", ")

const REPEATABLE_ACTIONS = new Set(["up", "down", "left", "right", "zoom_in", "zoom_out"])

export const inputMode = ref("keyboard")

let isRebinding = false
const tabHandlers = new Map()
const activeInstances = new Set()

let globalListenersAttached = false
let lastMouseX = null
let lastMouseY = null
let lastLuaEventAt = 0

function computeAnyOpen() {
  for (const inst of activeInstances) {
    if (inst.getIsOpen()) return true
  }
  return false
}

function syncLuaUiState() {
  const open = computeAnyOpen()
  try {
    const res = nohesiGamepadNav.setUiState(open, isRebinding)
    if (res && typeof res.catch === "function") {
      res.catch(() => {})
    }
  } catch (err) {
    // ignore bridge errors during startup/teardown
  }
}

function clearAllFocusRings() {
  for (const inst of activeInstances) {
    inst.clearFocus()
  }
}

function onGlobalMouseMove(event) {
  if (inputMode.value === "keyboard") {
    lastMouseX = event.clientX
    lastMouseY = event.clientY
    return
  }
  if (lastMouseX === null || lastMouseY === null) {
    lastMouseX = event.clientX
    lastMouseY = event.clientY
    return
  }
  const dx = event.clientX - lastMouseX
  const dy = event.clientY - lastMouseY
  if (dx * dx + dy * dy > MOUSE_WAKE_DELTA_PX * MOUSE_WAKE_DELTA_PX) {
    lastMouseX = event.clientX
    lastMouseY = event.clientY
    inputMode.value = "keyboard"
    clearAllFocusRings()
  }
}

function onGlobalKeyDown(event) {
  if (event && event.isTrusted === false) return
  if (inputMode.value !== "keyboard") {
    inputMode.value = "keyboard"
    clearAllFocusRings()
  }
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === "undefined") return
  globalListenersAttached = true
  window.addEventListener("mousemove", onGlobalMouseMove, { passive: true })
  window.addEventListener("keydown", onGlobalKeyDown, { passive: true })
}

function detachGlobalListenersIfIdle() {
  if (!globalListenersAttached || activeInstances.size > 0 || typeof window === "undefined") return
  globalListenersAttached = false
  lastMouseX = null
  lastMouseY = null
  window.removeEventListener("mousemove", onGlobalMouseMove)
  window.removeEventListener("keydown", onGlobalKeyDown)
}

export function setGamepadRebinding(active) {
  const next = Boolean(active)
  if (isRebinding === next) return
  isRebinding = next
  syncLuaUiState()
}

export function registerTabNavHandler(tabId, handler) {
  const key = String(tabId || "")
  if (!key || typeof handler !== "function") {
    return () => {}
  }
  let list = tabHandlers.get(key)
  if (!list) {
    list = new Set()
    tabHandlers.set(key, list)
  }
  list.add(handler)
  return () => {
    const existing = tabHandlers.get(key)
    if (!existing) return
    existing.delete(handler)
    if (existing.size === 0) {
      tabHandlers.delete(key)
    }
  }
}

function normalizeDevice(rawDevice) {
  const s = String(rawDevice || "").toLowerCase()
  if (s.includes("g29") || s.includes("driving") || s.includes("logitech") || s.includes("wheel")) {
    return "g29"
  }
  return "dualsense"
}

function isElementVisible(el) {
  if (!el || !el.isConnected) return false
  if (el.closest && el.closest('[aria-hidden="true"]')) return false
  const rect = el.getBoundingClientRect()
  if (rect.width <= 1 || rect.height <= 1) return false
  const style = window.getComputedStyle(el)
  if (style.display === "none" || style.visibility === "hidden" || style.pointerEvents === "none") {
    return false
  }
  if (el.offsetParent === null && style.position !== "fixed") {
    return false
  }
  return true
}

function getFocusableElements(root) {
  if (!root || typeof root.querySelectorAll !== "function") return []
  const nodes = root.querySelectorAll(FOCUSABLE_SELECTOR)
  const result = []
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i]
    if (isElementVisible(el)) {
      result.push(el)
    }
  }
  return result
}

function pickInitialFocusElement(root) {
  if (!root) return null
  const stage = root.querySelector(".nh-stage, main")
  if (stage) {
    const stageEls = getFocusableElements(stage)
    if (stageEls.length > 0) return stageEls[0]
  }
  const all = getFocusableElements(root)
  return all.length > 0 ? all[0] : null
}

function findNextSpatialElement(currentEl, direction, candidates) {
  if (!currentEl || candidates.length === 0) return null
  const cur = currentEl.getBoundingClientRect()
  const cx = cur.left + cur.width * 0.5
  const cy = cur.top + cur.height * 0.5

  let bestAligned = null
  let bestAlignedScore = Infinity
  let bestFallback = null
  let bestFallbackScore = Infinity

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i]
    if (cand === currentEl) continue
    const r = cand.getBoundingClientRect()
    const nx = r.left + r.width * 0.5
    const ny = r.top + r.height * 0.5

    let dp = 0
    let ds = 0
    let crossOverlap = false

    if (direction === "right") {
      dp = nx - cx
      ds = Math.abs(ny - cy)
      crossOverlap = r.bottom > cur.top + 2 && r.top < cur.bottom - 2
    } else if (direction === "left") {
      dp = cx - nx
      ds = Math.abs(ny - cy)
      crossOverlap = r.bottom > cur.top + 2 && r.top < cur.bottom - 2
    } else if (direction === "down") {
      dp = ny - cy
      ds = Math.abs(nx - cx)
      crossOverlap = r.right > cur.left + 2 && r.left < cur.right - 2
    } else if (direction === "up") {
      dp = cy - ny
      ds = Math.abs(nx - cx)
      crossOverlap = r.right > cur.left + 2 && r.left < cur.right - 2
    }

    if (dp <= 4) continue

    const isAligned = crossOverlap || ds <= dp * 1.45
    if (isAligned) {
      const score = dp + ds * (crossOverlap ? 0.35 : 1.15)
      if (score < bestAlignedScore) {
        bestAlignedScore = score
        bestAligned = cand
      }
    } else {
      const score = dp + ds * 2.8
      if (score < bestFallbackScore) {
        bestFallbackScore = score
        bestFallback = cand
      }
    }
  }

  return bestAligned || bestFallback
}

function adjustRangeInput(el, direction, repeatCount = 0) {
  const min = Number.isFinite(parseFloat(el.min)) ? parseFloat(el.min) : 0
  const max = Number.isFinite(parseFloat(el.max)) ? parseFloat(el.max) : 100
  const span = max - min
  if (span <= 0) return

  const parsedStep = parseFloat(el.step)
  const baseStep = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : span * 0.05
  const accel = repeatCount > 6 && span / baseStep >= 20 ? 2 : 1
  const delta = (direction === "right" ? 1 : -1) * baseStep * accel

  const current = Number.isFinite(parseFloat(el.value)) ? parseFloat(el.value) : min
  let nextVal = Math.max(min, Math.min(max, current + delta))

  const stepStr = String(baseStep)
  const decIdx = stepStr.indexOf(".")
  if (decIdx >= 0) {
    const decimals = Math.min(6, stepStr.length - decIdx - 1)
    nextVal = Number(nextVal.toFixed(decimals))
  } else {
    nextVal = Math.round(nextVal)
  }

  el.value = String(nextVal)
  el.dispatchEvent(new Event("input", { bubbles: true }))
  el.dispatchEvent(new Event("change", { bubbles: true }))
}

function decodeHatAxis(value) {
  if (!Number.isFinite(value) || value > 1.05 || value < -1.05) return null
  if (value <= -0.85) return "up"
  if (value >= -0.6 && value <= -0.25) return "right"
  if (value >= -0.05 && value <= 0.35) return "down"
  if (value >= 0.5 && value <= 0.9) return "left"
  return null
}

function pollGamepadSnapshot(gp) {
  const device = normalizeDevice(gp.id)
  const buttons = gp.buttons || []
  const axes = gp.axes || []
  const pressed = (idx, threshold = 0.5) => {
    const b = buttons[idx]
    if (!b) return false
    return Boolean(b.pressed || (typeof b.value === "number" && b.value > threshold))
  }

  const actions = new Map()
  const add = (action, alt = null) => {
    if (!actions.has(action)) actions.set(action, alt)
  }

  const isStandard = gp.mapping === "standard"

  if (device === "g29" && !isStandard) {
    if (pressed(0)) add("confirm")
    if (pressed(1)) add("action_x")
    if (pressed(2)) add("back")
    if (pressed(3)) add("action_y")
    if (pressed(4)) add("tab_next")
    if (pressed(5)) add("tab_prev")
    if (pressed(6)) add("tab_next", "zoom_in")
    if (pressed(7)) add("tab_prev", "zoom_out")
    if (pressed(8)) add("toggle_map")
    if (pressed(9)) add("toggle_menu")
    if (pressed(19) || pressed(21)) add("zoom_in")
    if (pressed(20) || pressed(22)) add("zoom_out")
    if (pressed(23)) add("confirm")

    if (pressed(12)) add("up")
    if (pressed(13)) add("down")
    if (pressed(14)) add("left")
    if (pressed(15)) add("right")

    if (axes.length > 9) {
      const hatDir = decodeHatAxis(axes[9])
      if (hatDir) add(hatDir)
    }
  } else {
    if (pressed(0)) add("confirm")
    if (pressed(1)) add("back")
    if (pressed(2)) add("action_x")
    if (pressed(3)) add("action_y")
    if (pressed(4)) add("tab_prev")
    if (pressed(5)) add("tab_next")
    if (pressed(6, TRIGGER_THRESHOLD)) add("zoom_out")
    if (pressed(7, TRIGGER_THRESHOLD)) add("zoom_in")
    if (pressed(8)) add("toggle_map")
    if (pressed(9)) add("toggle_menu")
    if (pressed(12)) add("up")
    if (pressed(13)) add("down")
    if (pressed(14)) add("left")
    if (pressed(15)) add("right")

    const ax = Number(axes[0]) || 0
    const ay = Number(axes[1]) || 0
    if (ax < -STICK_DEADZONE) add("left")
    else if (ax > STICK_DEADZONE) add("right")
    if (ay < -STICK_DEADZONE) add("up")
    else if (ay > STICK_DEADZONE) add("down")
  }

  return { device, actions }
}

export function useGamepadNav(options = {}) {
  const {
    rootRef = null,
    activeTabRef = null,
    isOpenRef = null,
    onTabStep = null,
    onBack = null,
    onToggleMap = null,
    onActionX = null,
    onActionY = null,
  } = options

  let events = null
  let focusedEl = null
  let rafId = null
  let focusResetRaf = null
  const holdState = new Map()

  function getIsOpen() {
    if (!isOpenRef) return true
    return Boolean(typeof isOpenRef === "function" ? isOpenRef() : isOpenRef.value)
  }

  function clearFocus() {
    if (focusedEl && focusedEl.classList) {
      focusedEl.classList.remove(FOCUS_CLASS)
    }
    focusedEl = null
  }

  function setFocus(el) {
    if (!el || !el.isConnected) return
    if (focusedEl && focusedEl !== el && focusedEl.classList) {
      focusedEl.classList.remove(FOCUS_CLASS)
    }
    focusedEl = el
    if (inputMode.value !== "keyboard") {
      focusedEl.classList.add(FOCUS_CLASS)
    }
    try {
      focusedEl.scrollIntoView({ block: "nearest", inline: "nearest" })
    } catch (err) {
      // ignore scroll errors in detached nodes
    }
  }

  function ensureFocus() {
    const root = rootRef?.value
    if (!root) return null
    if (focusedEl && root.contains(focusedEl) && isElementVisible(focusedEl)) {
      if (inputMode.value !== "keyboard") {
        focusedEl.classList.add(FOCUS_CLASS)
      }
      return focusedEl
    }
    clearFocus()
    const initial = pickInitialFocusElement(root)
    if (initial) setFocus(initial)
    return focusedEl
  }

  function scheduleFocusIntoActiveTab() {
    if (focusResetRaf !== null) {
      cancelAnimationFrame(focusResetRaf)
      focusResetRaf = null
    }
    clearFocus()
    nextTick(() => {
      focusResetRaf = requestAnimationFrame(() => {
        focusResetRaf = null
        if (!getIsOpen() || inputMode.value === "keyboard") return
        const root = rootRef?.value
        if (!root) return
        const initial = pickInitialFocusElement(root)
        if (initial) setFocus(initial)
      })
    })
  }

  function dispatchNavEvent(rawEvt) {
    if (!rawEvt || typeof rawEvt !== "object") return
    if (isRebinding || !getIsOpen()) return

    const action = String(rawEvt.action || "")
    if (!action) return

    const device = normalizeDevice(rawEvt.device)
    const alt = rawEvt.alt ? String(rawEvt.alt) : null
    const repeatCount = Number.isFinite(Number(rawEvt.repeatCount)) ? Number(rawEvt.repeatCount) : 0

    if (inputMode.value !== device) {
      inputMode.value = device
    }

    const evt = { action, alt, device, repeatCount }

    const currentTab = activeTabRef ? String(activeTabRef.value || "") : ""
    if (currentTab && tabHandlers.has(currentTab)) {
      const handlers = tabHandlers.get(currentTab)
      for (const fn of handlers) {
        try {
          if (fn(evt) === true) return
        } catch (err) {
          // ignore handler errors
        }
      }
    }

    if (action === "tab_prev" || action === "tab_next") {
      if (typeof onTabStep === "function") {
        onTabStep(action === "tab_next" ? 1 : -1)
        scheduleFocusIntoActiveTab()
      }
      return
    }

    if (action === "toggle_map") {
      if (typeof onToggleMap === "function") {
        onToggleMap()
        scheduleFocusIntoActiveTab()
      }
      return
    }

    if (action === "back" || action === "toggle_menu") {
      const active = document.activeElement
      if (
        action === "back" &&
        active &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA") &&
        active.type !== "range"
      ) {
        active.blur()
        return
      }
      if (typeof onBack === "function") {
        onBack()
      }
      return
    }

    if (action === "action_x") {
      if (typeof onActionX === "function") onActionX(evt)
      return
    }

    if (action === "action_y") {
      if (typeof onActionY === "function") onActionY(evt)
      return
    }

    if (action === "up" || action === "down" || action === "left" || action === "right") {
      const cur = ensureFocus()
      if (!cur) return

      if (
        (action === "left" || action === "right") &&
        cur.tagName === "INPUT" &&
        cur.type === "range"
      ) {
        adjustRangeInput(cur, action, repeatCount)
        playUiHover()
        return
      }

      const root = rootRef?.value
      if (!root) return
      const candidates = getFocusableElements(root)
      const nextEl = findNextSpatialElement(cur, action, candidates)
      if (nextEl) {
        setFocus(nextEl)
        playUiHover()
      }
      return
    }

    if (action === "confirm") {
      const cur = ensureFocus()
      if (!cur) return
      playUiConfirm()
      const tag = String(cur.tagName || "").toUpperCase()
      if ((tag === "INPUT" && cur.type !== "range") || tag === "TEXTAREA") {
        cur.focus()
      } else if (typeof cur.click === "function") {
        cur.click()
      }
    }
  }

  function onLuaNavEvent(payload) {
    lastLuaEventAt = performance.now()
    dispatchNavEvent(payload)
  }

  function pollFallbackTick(now) {
    rafId = requestAnimationFrame(pollFallbackTick)
    if (isRebinding || !getIsOpen()) {
      holdState.clear()
      return
    }
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") {
      return
    }

    const luaActiveRecently = now - lastLuaEventAt < LUA_FALLBACK_SILENCE_MS
    let pads
    try {
      pads = navigator.getGamepads()
    } catch (err) {
      return
    }
    if (!pads) return

    const seenKeys = new Set()

    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i]
      if (!gp || !gp.connected) continue
      const { device, actions } = pollGamepadSnapshot(gp)

      for (const [action, alt] of actions.entries()) {
        const key = `${gp.index}:${action}`
        seenKeys.add(key)

        const prev = holdState.get(key)
        if (!prev) {
          holdState.set(key, { pressedAt: now, lastEmitAt: now, repeatCount: 0 })
          if (!luaActiveRecently) {
            dispatchNavEvent({ action, alt, device, repeatCount: 0 })
          }
        } else if (REPEATABLE_ACTIONS.has(action)) {
          const heldMs = now - prev.pressedAt
          const sinceEmit = now - prev.lastEmitAt
          const threshold = prev.repeatCount === 0 ? HOLD_INITIAL_DELAY_MS : HOLD_REPEAT_INTERVAL_MS
          if (heldMs >= HOLD_INITIAL_DELAY_MS && sinceEmit >= threshold) {
            prev.lastEmitAt = now
            prev.repeatCount += 1
            if (!luaActiveRecently) {
              dispatchNavEvent({ action, alt, device, repeatCount: prev.repeatCount })
            }
          }
        }
      }
    }

    for (const key of holdState.keys()) {
      if (!seenKeys.has(key)) {
        holdState.delete(key)
      }
    }
  }

  const instance = { getIsOpen, clearFocus }

  let stopOpenWatch = null
  let stopTabWatch = null

  onMounted(() => {
    activeInstances.add(instance)
    attachGlobalListeners()
    syncLuaUiState()

    try {
      events = useBridge()?.events || null
      if (events && typeof events.on === "function") {
        events.on("NoHesiGamepadNav", onLuaNavEvent)
      }
    } catch (err) {
      events = null
    }

    if (isOpenRef && typeof isOpenRef === "object" && "value" in isOpenRef) {
      stopOpenWatch = watch(isOpenRef, open => {
        if (!open) clearFocus()
        syncLuaUiState()
      })
    }

    if (activeTabRef && typeof activeTabRef === "object" && "value" in activeTabRef) {
      stopTabWatch = watch(activeTabRef, () => {
        if (inputMode.value !== "keyboard") {
          scheduleFocusIntoActiveTab()
        } else {
          clearFocus()
        }
      })
    }

    // Native Lua gamepad_nav.lua drives DualSense & G29 via onRawInputChanged
    // with zero CEF main-thread navigator.getGamepads() polling overhead.
  })

  onUnmounted(() => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    if (focusResetRaf !== null) {
      cancelAnimationFrame(focusResetRaf)
      focusResetRaf = null
    }
    if (stopOpenWatch) {
      stopOpenWatch()
      stopOpenWatch = null
    }
    if (stopTabWatch) {
      stopTabWatch()
      stopTabWatch = null
    }
    if (events && typeof events.off === "function") {
      try {
        events.off("NoHesiGamepadNav", onLuaNavEvent)
      } catch (err) {
        // ignore
      }
    }
    holdState.clear()
    clearFocus()
    activeInstances.delete(instance)
    detachGlobalListenersIfIdle()
    syncLuaUiState()
  })

  return {
    inputMode,
    clearFocus,
    ensureFocus,
    scheduleFocusIntoActiveTab,
  }
}
