import { createApp } from "vue"
import { useBridge } from "@/bridge"
import {
  ROUTE_SOURCE_ID,
  NOHESI_MAIN_ROUTE,
} from "./shared/constants.js"
import { nohesiOs } from "./shared/nohesiBridge.js"
import { installNoHesiGlobalTheme, uninstallNoHesiGlobalTheme } from "./shared/nohesiTheme.js"
import { clearLoadingContext } from "./shared/loadingContext.js"
import { closeUiSfx } from "./shared/uiSfx.js"
import { routeRecords } from "./routes.js"
import NoHesiLoadingOverlay from "./views/NoHesiLoadingOverlay.vue"

const { lua, events } = useBridge()

const MOD_ROOT = "/ui/ui-vue/mods/NoHesiOS"
const PAUSE_TAB_ID = "nohesi"
const LOADING_HOST_ID = "nohesi-loading-host"
const LOADING_COVER_CLASS = "nh-loading-cover"
const LOADING_COVER_STYLE_ID = "nohesi-loading-cover-style"

let removeAfterEach = null
let bootTimers = []
let loadStartedAt = 0
let menuBounceRetryTimer = null
let redirectingToMain = false
let redirectingToOptions = false
let loadingApp = null
let loadingHost = null

function releaseBootCover() {
  if (typeof window === "undefined") return
  window.__nohesiBootReleased = true
  try {
    window.dispatchEvent(new Event("nohesi-boot-release"))
  } catch (_) {}
}

function unmountLoadingOverlay() {
  if (loadingApp) {
    try {
      loadingApp.unmount()
    } catch (err) {
      // ignore unmount error
    }
    loadingApp = null
  }

  if (loadingHost && loadingHost.parentNode) {
    loadingHost.parentNode.removeChild(loadingHost)
  }
  loadingHost = null

  if (typeof document !== "undefined") {
    const staleHost = document.getElementById(LOADING_HOST_ID)
    if (staleHost && staleHost.parentNode) {
      staleHost.parentNode.removeChild(staleHost)
    }
    if (document.body) {
      document.body.classList.remove(LOADING_COVER_CLASS)
    }
    const styleEl = document.getElementById(LOADING_COVER_STYLE_ID)
    if (styleEl && styleEl.parentNode) {
      styleEl.parentNode.removeChild(styleEl)
    }
  }

  if (typeof window !== "undefined" && window.__nohesiLoadingCleanup === unmountLoadingOverlay) {
    delete window.__nohesiLoadingCleanup
  }
}

function mountLoadingOverlay() {
  if (typeof document === "undefined" || !document.body) return

  if (typeof window !== "undefined" && typeof window.__nohesiLoadingCleanup === "function") {
    try {
      window.__nohesiLoadingCleanup()
    } catch (err) {
      // ignore stale cleanup error
    }
  }

  unmountLoadingOverlay()

  try {
    const host = document.createElement("div")
    host.id = LOADING_HOST_ID
    document.body.appendChild(host)

    const app = createApp(NoHesiLoadingOverlay)
    app.mount(host)

    loadingHost = host
    loadingApp = app

    if (typeof window !== "undefined") {
      window.__nohesiLoadingCleanup = unmountLoadingOverlay
    }
  } catch (err) {
    console.warn("[NoHesiOS] Loading overlay mount skipped:", err)
    unmountLoadingOverlay()
  }
}

function clearBootTimers() {
  for (const id of bootTimers) {
    clearTimeout(id)
  }
  bootTimers = []
  if (menuBounceRetryTimer !== null) {
    clearTimeout(menuBounceRetryTimer)
    menuBounceRetryTimer = null
  }
}

function addNoHesiMainMenuButton(addButton) {
  addButton({
    title: "NoHesi",
    iconId: "AIRace",
    action: NOHESI_MAIN_ROUTE,
  })
}

function toLuaRoutes(records) {
  return records.map(record => ({
    name: record.name,
    path: record.path,
    meta: record.meta,
    ...(record.children ? { children: toLuaRoutes(record.children) } : {}),
  }))
}

async function registerRoutes() {
  window.bngRoutes.add([{ path: ROUTE_SOURCE_ID, routes: routeRecords }])
  const result = await lua.extensions.ui_router_routeManager.registerModRoutes(
    ROUTE_SOURCE_ID,
    toLuaRoutes(routeRecords),
  )
  if (!result?.success) {
    window.bngRoutes.remove([ROUTE_SOURCE_ID])
    console.error("[NoHesiOS] Failed to register routes", result?.errors)
  }
  return result
}

async function unregisterRoutes() {
  window.bngRoutes.remove([ROUTE_SOURCE_ID])
  try {
    await lua.extensions.ui_router_routeManager.unregisterModRoutes(
      ROUTE_SOURCE_ID,
      { fallbackRoute: "menu" },
    )
  } catch (err) {
    // ignore cleanup error
  }
}

function getRouter() {
  if (typeof window !== "undefined" && window.vueRouter) {
    return window.vueRouter
  }
  return null
}

async function maybeAutoOpenNoHesiMain(routeName) {
  if (redirectingToMain) return false
  const router = getRouter()
  const activeName = routeName || router?.currentRoute?.value?.name || ""
  if (activeName !== "menu" && activeName !== "" && activeName !== "unknown") return false

  redirectingToMain = true
  try {
    const shouldOpen = await nohesiOs.shouldAutoOpenNoHesiMain()
    if (!shouldOpen) {
      clearBootTimers()
      releaseBootCover()
      return false
    }

    const navRes = await lua.extensions.ui_router.navigate(NOHESI_MAIN_ROUTE, {})
    if (navRes?.result !== false) {
      if (loadStartedAt > 0 && Date.now() - loadStartedAt >= 2500) {
        clearBootTimers()
      }
      return true
    }
    return false
  } catch (err) {
    return false
  } finally {
    redirectingToMain = false
  }
}

async function maybeInterceptOptions(routeName) {
  if (redirectingToOptions) return false
  if (routeName !== "options" && routeName !== "pause.options") return false

  redirectingToOptions = true
  try {
    const shouldIntercept = await nohesiOs.shouldInterceptVanillaOptions()
    if (!shouldIntercept) return false
    const navRes = await nohesiOs.openOptions()
    return navRes !== false && navRes?.result !== false
  } catch (err) {
    return false
  } finally {
    redirectingToOptions = false
  }
}

function onNoHesiOsReady(payload) {
  if (payload?.shouldAutoOpen === false) return
  maybeAutoOpenNoHesiMain()
}

function clearGlobalVehicleCache() {
  if (typeof window !== "undefined") {
    window.__nohesiVehicleCacheV3 = null
  }
}

async function registerPauseMenuTab() {
  try {
    await lua.extensions.ui_pause_actions.registerModTab({
      id: PAUSE_TAB_ID,
      label: "NoHesi",
      icon: "AIRace",
    })
    await lua.extensions.ui_pause_actions.registerModButton({
      id: "nohesi-pause-quick-controls",
      tabId: PAUSE_TAB_ID,
      label: "Controlo Rápido",
      icon: "carChase01",
      componentName: `${MOD_ROOT}/cards/NoHesiPauseQuickCard.vue`,
    })
    await lua.extensions.ui_pause_actions.registerModButton({
      id: "nohesi-pause-open-hub",
      tabId: PAUSE_TAB_ID,
      label: "Abrir NoHesi OS (ESC / F9)",
      icon: "AIRace",
      componentName: `${MOD_ROOT}/cards/NoHesiPauseOpenHub.vue`,
    })
  } catch (err) {
    console.warn("[NoHesiOS] Pause tab registration skipped:", err)
  }
}

async function unregisterPauseMenuTab() {
  try {
    await lua.extensions.ui_pause_actions.unregisterModTab(PAUSE_TAB_ID)
  } catch (err) {
    // ignore cleanup error
  }
}

export async function onLoad() {
  loadStartedAt = Date.now()
  installNoHesiGlobalTheme()
  mountLoadingOverlay()

  const routeResult = await registerRoutes()
  if (!routeResult?.success) {
    releaseBootCover()
    uninstallNoHesiGlobalTheme()
    unmountLoadingOverlay()
    return
  }

  // Notify Lua immediately before pause tab registration so boot redirect / ESC hook starts with zero delay
  nohesiOs.onVueRoutesRegistered().catch(() => {})

  events.on("MainMenuButtons", addNoHesiMainMenuButton)
  events.emit("BroadcastMainMenuButtons")
  events.on("NoHesiOsReady", onNoHesiOsReady)
  events.on("NoHesiVehicleCatalogInvalidated", clearGlobalVehicleCache)
  events.on("onBeamMPServerLeave", clearLoadingContext)

  const router = getRouter()
  if (router && typeof router.afterEach === "function") {
    removeAfterEach = router.afterEach((to) => {
      if (to?.name === NOHESI_MAIN_ROUTE) {
        clearLoadingContext()
        // Release #ui-boot cover right after Vue paints nohesiMain, and keep lightweight boot-guard active up to 2.5s..4s
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => releaseBootCover())
        } else {
          releaseBootCover()
        }
        if (loadStartedAt > 0 && Date.now() - loadStartedAt >= 2500) {
          clearBootTimers()
        }
        return
      }
      if (to?.name === "menu") {
        clearLoadingContext()
        // Always check Lua shouldAutoOpenNoHesiMain() even when bouncing from nohesiMain -> menu
        // (e.g. BeamNG core_gamestate late "show main menu (true)" at ~19s); Lua returns false ONLY when user clicked Menu Clássico.
        if (redirectingToMain) {
          if (menuBounceRetryTimer !== null) clearTimeout(menuBounceRetryTimer)
          menuBounceRetryTimer = setTimeout(() => {
            menuBounceRetryTimer = null
            maybeAutoOpenNoHesiMain()
          }, 120)
        } else {
          maybeAutoOpenNoHesiMain(to.name)
        }
      } else if (to?.name === "options" || to?.name === "pause.options") {
        maybeInterceptOptions(to.name)
      } else if (to?.name && to.name !== "unknown") {
        releaseBootCover()
      }
    })

    maybeAutoOpenNoHesiMain(router.currentRoute?.value?.name)
    for (const delay of [200, 750, 1800, 2800, 4000]) {
      bootTimers.push(setTimeout(() => {
        maybeAutoOpenNoHesiMain()
      }, delay))
    }
  } else {
    releaseBootCover()
  }

  await registerPauseMenuTab()
}

export async function onUnload() {
  releaseBootCover()
  clearLoadingContext()
  closeUiSfx()
  uninstallNoHesiGlobalTheme()
  unmountLoadingOverlay()
  clearBootTimers()
  if (typeof removeAfterEach === "function") {
    removeAfterEach()
    removeAfterEach = null
  }

  events.off("onBeamMPServerLeave", clearLoadingContext)
  events.off("NoHesiVehicleCatalogInvalidated", clearGlobalVehicleCache)
  events.off("NoHesiOsReady", onNoHesiOsReady)
  events.off("MainMenuButtons", addNoHesiMainMenuButton)
  events.emit("BroadcastMainMenuButtons")
  clearGlobalVehicleCache()

  await nohesiOs.onVueRoutesUnregistered().catch(() => {})
  await unregisterPauseMenuTab()
  await unregisterRoutes()
}
