import NoHesiMainMenu from "./views/NoHesiMainMenu.vue"
import NoHesiOS from "./views/NoHesiOS.vue"

export const ROUTE_SOURCE_ID = "NoHesiOS.routes"
export const NOHESI_MAIN_ROUTE = "nohesiMain"
export const NOHESI_HUB_ROUTE = "nohesiOS"

export const routeRecords = [
  {
    path: "/menu/nohesi",
    name: NOHESI_MAIN_ROUTE,
    component: NoHesiMainMenu,
    meta: {
      infoBar: { visible: false, showSysInfo: false },
      topBar: { visible: false },
      uiApps: { shown: false },
      uiNav: false,
      luaRoute: {
        title: "NoHesi Main Menu",
        backTarget: "menu",
      },
    },
  },
  {
    path: "/nohesi-os",
    name: NOHESI_HUB_ROUTE,
    component: NoHesiOS,
    meta: {
      infoBar: { visible: false, showSysInfo: false },
      topBar: { visible: false },
      uiApps: { shown: false },
      uiNav: false,
      luaRoute: {
        title: "NoHesi OS",
        backTarget: "play",
      },
    },
  },
]
