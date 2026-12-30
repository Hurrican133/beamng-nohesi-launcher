import NoHesiMainMenu from "./views/NoHesiMainMenu.vue"
import NoHesiOS from "./views/NoHesiOS.vue"
import NoHesiOptions from "./views/NoHesiOptions.vue"
import {
  ROUTE_SOURCE_ID,
  NOHESI_MAIN_ROUTE,
  NOHESI_HUB_ROUTE,
  NOHESI_OPTIONS_ROUTE,
} from "./shared/constants.js"

export { ROUTE_SOURCE_ID, NOHESI_MAIN_ROUTE, NOHESI_HUB_ROUTE, NOHESI_OPTIONS_ROUTE }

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
  {
    path: "/nohesi-options",
    name: NOHESI_OPTIONS_ROUTE,
    component: NoHesiOptions,
    meta: {
      infoBar: { visible: false, showSysInfo: false },
      topBar: { visible: false },
      uiApps: { shown: false },
      uiNav: false,
      luaRoute: {
        title: "Opções NoHesi OS",
        backTarget: "nohesiMain",
      },
    },
  },
]
