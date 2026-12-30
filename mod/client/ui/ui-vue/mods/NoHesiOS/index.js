import { useBridge } from "@/bridge"
import { ROUTE_SOURCE_ID, NOHESI_MAIN_ROUTE, routeRecords } from "./routes.js"

const { lua, events } = useBridge()

let removeAfterEach = null
let bootRedirectTimer = null
let redirectingToMain = false

function addNoHesiMainMenuButton(addButton) {
  addButton({
    title: "NoHesi",
    iconId: "raceFlag",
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
  await lua.extensions.ui_router_routeManager.unregisterModRoutes(
    ROUTE_SOURCE_ID,
    { fallbackRoute: "menu" },
  )
}

function getRouter() {
  if (typeof window !== "undefined" && window.vueRouter) {
    return window.vueRouter
  }
  return null
}

async function maybeAutoOpenNoHesiMain(routeName) {
  if (redirectingToMain) return
  if (routeName !== "menu") return

  redirectingToMain = true
  try {
    const shouldOpen = await lua.extensions.nohesi_os.shouldAutoOpenNoHesiMain()
    if (shouldOpen) {
      await lua.extensions.ui_router.navigate(NOHESI_MAIN_ROUTE)
    }
  } catch (err) {
    // nohesi_os Lua extension may still be initializing during early boot
  } finally {
    redirectingToMain = false
  }
}

export async function onLoad() {
  const routeResult = await registerRoutes()
  if (routeResult?.success) {
    events.on("MainMenuButtons", addNoHesiMainMenuButton)
    events.emit("BroadcastMainMenuButtons")

    const router = getRouter()
    if (router && typeof router.afterEach === "function") {
      removeAfterEach = router.afterEach(to => {
        if (to?.name === "menu") {
          maybeAutoOpenNoHesiMain(to.name)
        }
      })

      const currentName = router.currentRoute?.value?.name
      if (currentName === "menu") {
        maybeAutoOpenNoHesiMain(currentName)
        bootRedirectTimer = setTimeout(() => {
          bootRedirectTimer = null
          const activeName = router.currentRoute?.value?.name
          if (activeName === "menu") {
            maybeAutoOpenNoHesiMain(activeName)
          }
        }, 450)
      }
    }
  }
}

export async function onUnload() {
  if (bootRedirectTimer) {
    clearTimeout(bootRedirectTimer)
    bootRedirectTimer = null
  }
  if (typeof removeAfterEach === "function") {
    removeAfterEach()
    removeAfterEach = null
  }

  events.off("MainMenuButtons", addNoHesiMainMenuButton)
  events.emit("BroadcastMainMenuButtons")

  await unregisterRoutes()
}
