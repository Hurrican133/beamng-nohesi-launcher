import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { nohesiGamepadNav } from "./nohesiBridge.js"
import { playUiConfirm, playUiHover } from "./uiSfx.js"

const FOCUS_CLASS = "nh-gp-focus"
const FOCUS_INSET_CLASS = "nh-gp-focus-inset"
const MOUSE_WAKE_DELTA_PX = 8
const DROPDOWN_SELECTOR = '.nh-dropdown-menu, .nho-dropdown-menu, [role="listbox"]'
const MODAL_SELECTOR = '[role="dialog"], [data-gp-modal]'
const DEFAULT_SCOPE_SELECTOR = ".nh-gp-scope"

const FOCUSABLE_SELECTOR = [
  "button:not(:disabled)",
  'input[type="range"]:not(:disabled)',
  'input[type="text"]:not(:disabled)',
  '[role="tab"]:not([aria-disabled="true"])',
  '[role="radio"]:not([aria-disabled="true"])',
  '[role="switch"]:not(:disabled):not([aria-disabled="true"])',
  '[data-gp-focusable]:not([aria-disabled="true"])',
].join(", ")

export const inputMode = ref("keyboard")
export const isGamepadActive = computed(() => inputMode.value !== "keyboard")
export const gamepadDevice = computed(() =>
  inputMode.value === "keyboard" ? null : inputMode.value,
)

let isRebinding = false
const tabHandlers = new Map()
const activeInstances = new Set()

let globalListenersAttached = false
let lastMouseX = null
let lastMouseY = null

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
  if (
    s.includes("g29") ||
    s.includes("g920") ||
    s.includes("g923") ||
    s.includes("driving") ||
    s.includes("logitech") ||
    s.includes("thrustmaster") ||
    s.includes("fanatec") ||
    s.includes("moza") ||
    s.includes("simagic") ||
    s.includes("t300") ||
    s.includes("t150") ||
    s.includes("t248") ||
    s.includes("csl") ||
    s.includes("wheel")
  ) {
    return "g29"
  }
  return "dualsense"
}

function isElementVisible(el) {
  if (!el || !el.isConnected) return false
  if (el.closest && (el.closest('[aria-hidden="true"]') || el.closest("[data-gp-ignore]"))) {
    return false
  }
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

function getActiveDropdown(root) {
  if (!root || typeof root.querySelectorAll !== "function") return null
  const menus = root.querySelectorAll(DROPDOWN_SELECTOR)
  for (let i = menus.length - 1; i >= 0; i--) {
    const menu = menus[i]
    if (isElementVisible(menu)) {
      const items = getFocusableElements(menu)
      if (items.length > 0) {
        return { menu, items }
      }
    }
  }
  return null
}

function getActiveModal(root) {
  if (!root || typeof root.querySelectorAll !== "function") return null
  const modals = root.querySelectorAll(MODAL_SELECTOR)
  for (let i = modals.length - 1; i >= 0; i--) {
    const modal = modals[i]
    if (isElementVisible(modal)) {
      const items = getFocusableElements(modal)
      if (items.length > 0) {
        return { modal, items }
      }
    }
  }
  return null
}

function resolveScopeContainers(root, focusScopeSelector) {
  if (!root || typeof root.querySelectorAll !== "function") return []
  if (focusScopeSelector === null || focusScopeSelector === false) return [root]
  const selector =
    typeof focusScopeSelector === "string" && focusScopeSelector.trim()
      ? focusScopeSelector.trim()
      : DEFAULT_SCOPE_SELECTOR

  try {
    const matched = Array.from(root.querySelectorAll(selector))
    if (matched.length > 0) {
      const visibleScopes = []
      for (let i = 0; i < matched.length; i++) {
        const node = matched[i]
        if (!isElementVisible(node)) continue
        const items = getFocusableElements(node)
        if (items.length > 0) {
          visibleScopes.push(node)
        }
      }
      if (visibleScopes.length > 0) {
        return visibleScopes
      }
    }
  } catch (err) {
    // invalid selector -> fall back to root
  }

  return [root]
}

function getScopedFocusableElements(root, focusScopeSelector) {
  if (!root) return []
  const activeModal = getActiveModal(root)
  if (activeModal) {
    return activeModal.items
  }

  const containers = resolveScopeContainers(root, focusScopeSelector)
  if (containers.length === 1) {
    return getFocusableElements(containers[0])
  }

  const seen = new Set()
  const result = []
  for (let i = 0; i < containers.length; i++) {
    const items = getFocusableElements(containers[i])
    for (let j = 0; j < items.length; j++) {
      const el = items[j]
      if (!seen.has(el)) {
        seen.add(el)
        result.push(el)
      }
    }
  }
  return result
}

function isInsideActiveScope(el, root, focusScopeSelector) {
  if (!el || !root || !root.contains(el)) return false
  const activeModal = getActiveModal(root)
  if (activeModal) {
    return activeModal.modal.contains(el)
  }
  const containers = resolveScopeContainers(root, focusScopeSelector)
  for (let i = 0; i < containers.length; i++) {
    if (containers[i].contains(el)) return true
  }
  return false
}

function pickPreferredDropdownItem(items) {
  if (!items || items.length === 0) return null
  for (let i = 0; i < items.length; i++) {
    const el = items[i]
    if (
      el.classList?.contains("is-selected") ||
      el.classList?.contains("is-active") ||
      el.getAttribute?.("aria-selected") === "true"
    ) {
      return el
    }
  }
  return items[0]
}

function pickInitialFocusElement(root, focusScopeSelector) {
  if (!root) return null

  const activeModal = getActiveModal(root)
  if (activeModal) {
    const explicit = activeModal.modal.querySelector("[data-gp-initial]")
    if (explicit && isElementVisible(explicit)) return explicit
    return activeModal.items[0] || null
  }

  const containers = resolveScopeContainers(root, focusScopeSelector)

  for (let i = 0; i < containers.length; i++) {
    const explicit = containers[i].querySelector("[data-gp-initial]")
    if (explicit && isElementVisible(explicit)) return explicit
  }

  for (let i = 0; i < containers.length; i++) {
    const stage = containers[i].querySelector(".nh-stage, .nh-main-stage, .nho-body, main")
    if (stage && isElementVisible(stage)) {
      const stageEls = getFocusableElements(stage)
      if (stageEls.length > 0) return stageEls[0]
    }
  }

  const all = getScopedFocusableElements(root, focusScopeSelector)
  return all.length > 0 ? all[0] : null
}

function shouldUseInsetFocus(el) {
  if (!el || !el.isConnected) return false
  if (el.tagName === "INPUT" && el.type === "range") return false
  if (el.hasAttribute && el.hasAttribute("data-gp-inset")) return true
  if (el.closest && el.closest("[data-gp-inset], .nh-gp-clipped")) return true

  try {
    const ownStyle = window.getComputedStyle(el)
    if (
      ownStyle.overflow === "hidden" ||
      ownStyle.overflow === "clip" ||
      ownStyle.overflowX === "hidden" ||
      ownStyle.overflowY === "hidden"
    ) {
      return true
    }

    const rect = el.getBoundingClientRect()
    let parent = el.parentElement
    for (let depth = 0; depth < 2 && parent; depth++, parent = parent.parentElement) {
      const ps = window.getComputedStyle(parent)
      const clips =
        ps.overflow === "hidden" ||
        ps.overflow === "clip" ||
        ps.overflowX === "hidden" ||
        ps.overflowX === "clip" ||
        ps.overflowY === "hidden" ||
        ps.overflowY === "clip"
      if (clips) {
        const pr = parent.getBoundingClientRect()
        if (
          rect.left - pr.left < 4 ||
          pr.right - rect.right < 4 ||
          rect.top - pr.top < 4 ||
          pr.bottom - rect.bottom < 4
        ) {
          return true
        }
      }
    }
  } catch (err) {
    // ignore computed style errors
  }

  return false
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

export function useGamepadNav(options = {}) {
  const {
    rootRef = null,
    activeTabRef = null,
    isOpenRef = null,
    onTabStep = null,
    onSubTabPrev = null,
    onSubTabNext = null,
    onBack = null,
    onToggleMap = null,
    onActionX = null,
    onActionY = null,
    focusScopeSelector = DEFAULT_SCOPE_SELECTOR,
  } = options

  let events = null
  let focusedEl = null
  let focusResetRaf = null

  function getIsOpen() {
    if (!isOpenRef) return true
    return Boolean(typeof isOpenRef === "function" ? isOpenRef() : isOpenRef.value)
  }

  function clearFocus() {
    if (focusedEl && focusedEl.classList) {
      focusedEl.classList.remove(FOCUS_CLASS, FOCUS_INSET_CLASS)
    }
    focusedEl = null
  }

  function applyFocusClasses(el) {
    if (!el || !el.classList || inputMode.value === "keyboard") return
    el.classList.add(FOCUS_CLASS)
    if (shouldUseInsetFocus(el)) {
      el.classList.add(FOCUS_INSET_CLASS)
    } else {
      el.classList.remove(FOCUS_INSET_CLASS)
    }
  }

  function setFocus(el) {
    if (!el || !el.isConnected) return
    if (focusedEl && focusedEl !== el && focusedEl.classList) {
      focusedEl.classList.remove(FOCUS_CLASS, FOCUS_INSET_CLASS)
    }
    focusedEl = el
    applyFocusClasses(focusedEl)
    try {
      focusedEl.scrollIntoView({ block: "nearest", inline: "nearest" })
    } catch (err) {
      // ignore scroll errors in detached nodes
    }
  }

  function ensureFocus() {
    const root = rootRef?.value
    if (!root) return null
    const activeDropdown = getActiveDropdown(root)
    if (activeDropdown) {
      if (focusedEl && activeDropdown.menu.contains(focusedEl) && isElementVisible(focusedEl)) {
        applyFocusClasses(focusedEl)
        return focusedEl
      }
      clearFocus()
      const pick = pickPreferredDropdownItem(activeDropdown.items)
      if (pick) setFocus(pick)
      return focusedEl
    }
    if (
      focusedEl &&
      isElementVisible(focusedEl) &&
      isInsideActiveScope(focusedEl, root, focusScopeSelector)
    ) {
      applyFocusClasses(focusedEl)
      return focusedEl
    }
    clearFocus()
    const initial = pickInitialFocusElement(root, focusScopeSelector)
    if (initial) setFocus(initial)
    return focusedEl
  }

  function focusActiveTab() {
    if (focusResetRaf !== null) {
      cancelAnimationFrame(focusResetRaf)
      focusResetRaf = null
    }
    if (!getIsOpen() || inputMode.value === "keyboard") {
      clearFocus()
      return null
    }
    const root = rootRef?.value
    if (!root) return null
    clearFocus()
    const activeDropdown = getActiveDropdown(root)
    const initial = activeDropdown
      ? pickPreferredDropdownItem(activeDropdown.items)
      : pickInitialFocusElement(root, focusScopeSelector)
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
        focusActiveTab()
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

    if (action === "toggle_menu") {
      // Lua owns toggle_menu directly; do not double-fire onBack
      return
    }

    if (action === "tab_prev" || action === "tab_next") {
      if (typeof onTabStep === "function") {
        onTabStep(action === "tab_next" ? 1 : -1)
        scheduleFocusIntoActiveTab()
      }
      return
    }

    if (action === "zoom_out") {
      if (repeatCount === 0 && typeof onSubTabPrev === "function") {
        const handled = onSubTabPrev(evt)
        if (handled !== false) {
          scheduleFocusIntoActiveTab()
        }
      }
      return
    }

    if (action === "zoom_in") {
      if (repeatCount === 0 && typeof onSubTabNext === "function") {
        const handled = onSubTabNext(evt)
        if (handled !== false) {
          scheduleFocusIntoActiveTab()
        }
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

    if (action === "back") {
      const active = document.activeElement
      if (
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
      const root = rootRef?.value
      if (!root) return

      const activeDropdown = getActiveDropdown(root)
      if (activeDropdown) {
        if (!focusedEl || !activeDropdown.menu.contains(focusedEl) || !isElementVisible(focusedEl)) {
          const pick = pickPreferredDropdownItem(activeDropdown.items)
          if (pick) {
            setFocus(pick)
            playUiHover()
          }
          return
        }
        const nextEl = findNextSpatialElement(focusedEl, action, activeDropdown.items)
        if (nextEl) {
          setFocus(nextEl)
          playUiHover()
        }
        return
      }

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

      const candidates = getScopedFocusableElements(root, focusScopeSelector)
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
        nextTick(() => {
          if (!getIsOpen() || inputMode.value === "keyboard") return
          const root = rootRef?.value
          const dd = getActiveDropdown(root)
          if (dd && (!focusedEl || !dd.menu.contains(focusedEl))) {
            const pick = pickPreferredDropdownItem(dd.items)
            if (pick) setFocus(pick)
            return
          }
          const modal = getActiveModal(root)
          if (modal && (!focusedEl || !modal.modal.contains(focusedEl))) {
            const pick = pickInitialFocusElement(root, focusScopeSelector)
            if (pick) setFocus(pick)
          }
        })
      }
    }
  }

  function onLuaNavEvent(payload) {
    dispatchNavEvent(payload)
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
  })

  onUnmounted(() => {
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
    clearFocus()
    activeInstances.delete(instance)
    detachGlobalListenersIfIdle()
    syncLuaUiState()
  })

  return {
    inputMode,
    isGamepadActive,
    gamepadDevice,
    clearFocus,
    ensureFocus,
    scheduleFocusIntoActiveTab,
    focusActiveTab,
  }
}
