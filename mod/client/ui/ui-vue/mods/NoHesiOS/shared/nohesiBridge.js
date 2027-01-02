import { useBridge } from "@/bridge"

const DEFAULT_TIMEOUT_MS = 6000
const HEAVY_TIMEOUT_MS = 15000

function getBridge() {
  return useBridge()
}

function serializeArg(api, value) {
  if (value === undefined || value === null) return "nil"
  if (typeof value === "number" && !Number.isFinite(value)) return "nil"
  if (typeof api?.serializeToLua === "function") {
    return api.serializeToLua(value)
  }
  if (typeof value === "boolean") return value ? "true" : "false"
  if (typeof value === "number") return String(value)
  if (typeof value === "string") {
    const escaped = value
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/[\x00-\x1f\x7f]/g, ch => "\\" + String(ch.charCodeAt(0)).padStart(3, "0"))
    return `"${escaped}"`
  }
  if (Array.isArray(value)) {
    return `{${value.map(v => serializeArg(api, v)).join(",")}}`
  }
  if (typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `[${serializeArg(api, k)}]=${serializeArg(api, v)}`)
    return `{${entries.join(",")}}`
  }
  return "nil"
}

export function toLuaArray(val) {
  return Array.isArray(val) ? val : []
}

export function setCEFTyping(active) {
  const flag = Boolean(active)
  try {
    const bridge = getBridge()
    if (typeof bridge?.lua?.setCEFTyping === "function") {
      const res = bridge.lua.setCEFTyping(flag)
      if (res && typeof res.catch === "function") {
        res.catch(() => {})
      }
      return
    }
    if (typeof bridge?.api?.engineLua === "function") {
      bridge.api.engineLua(`if setCEFTyping then setCEFTyping(${flag ? "true" : "false"}) end`)
    }
  } catch (err) {
    // ignore CEF typing errors
  }
}

function callLuaExtension(extensionName, methodName, args = [], timeoutMs = DEFAULT_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let api
    try {
      api = getBridge()?.api
    } catch (err) {
      reject(err)
      return
    }

    if (!api || typeof api.engineLua !== "function") {
      reject(new Error(`[NoHesiBridge] BeamNG bridge API unavailable for ${extensionName}.${methodName}`))
      return
    }

    const extLit = serializeArg(api, extensionName)
    const methodLit = serializeArg(api, methodName)
    const missingExtErr = serializeArg(api, `Extension not loaded: ${extensionName}`)
    const missingMethodErr = serializeArg(api, `Method not found: ${extensionName}.${methodName}`)
    const serializedArgs = args.map(arg => serializeArg(api, arg)).join(", ")
    const pcallArgs = serializedArgs ? `, ${serializedArgs}` : ""

    const expr =
      `(function() ` +
      `local _ext = (type(extensions) == "table" and extensions[${extLit}]) or _G[${extLit}]; ` +
      `if type(_ext) ~= "table" then return { ok = false, error = ${missingExtErr} } end; ` +
      `local _fn = _ext[${methodLit}]; ` +
      `if type(_fn) ~= "function" then return { ok = false, error = ${missingMethodErr} } end; ` +
      `local _ok, _val, _err = pcall(_fn${pcallArgs}); ` +
      `if not _ok then return { ok = false, error = tostring(_val) } end; ` +
      `if (_val == false or _val == nil) and _err ~= nil then return { ok = true, value = { ok = false, error = tostring(_err) } } end; ` +
      `return { ok = true, value = _val } ` +
      `end)()`

    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      reject(new Error(`[NoHesiBridge] Timeout (${timeoutMs}ms) calling ${extensionName}.${methodName}`))
    }, timeoutMs)

    try {
      api.engineLua(expr, result => {
        if (settled) return
        settled = true
        clearTimeout(timer)

        if (!result || typeof result !== "object") {
          reject(new Error(`[NoHesiBridge] Invalid response calling ${extensionName}.${methodName}`))
          return
        }
        if (result.ok !== true) {
          reject(new Error(result.error || `[NoHesiBridge] Lua call failed: ${extensionName}.${methodName}`))
          return
        }
        resolve(result.value)
      })
    } catch (err) {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        reject(err)
      }
    }
  })
}

export function callNoHesiOs(method, ...args) {
  return callLuaExtension("nohesi_os", method, args, DEFAULT_TIMEOUT_MS)
}

export function callNoHesiMain(method, ...args) {
  return callLuaExtension("nohesi_main", method, args, DEFAULT_TIMEOUT_MS)
}

export function callNoHesiMirror(method, ...args) {
  return callLuaExtension("nohesi_mirror", method, args, DEFAULT_TIMEOUT_MS)
}

export function callNoHesiBarriers(method, ...args) {
  return callLuaExtension("nohesi_barriers", method, args, DEFAULT_TIMEOUT_MS)
}

export function callNoHesiGamepadNav(method, ...args) {
  return callLuaExtension("nohesi_gamepad_nav", method, args, DEFAULT_TIMEOUT_MS)
}

export const nohesiOs = {
  onVueRoutesRegistered: () => callNoHesiOs("onVueRoutesRegistered"),
  onVueRoutesUnregistered: () => callNoHesiOs("onVueRoutesUnregistered"),
  shouldAutoOpenNoHesiMain: () => callNoHesiOs("shouldAutoOpenNoHesiMain"),
  openMainMenu: () => callNoHesiOs("openMainMenu"),
  openVanillaMenu: () => callNoHesiOs("openVanillaMenu"),
  openVanillaPause: () => callNoHesiOs("openVanillaPause"),
  openHub: () => callNoHesiOs("openHub"),
  closeHub: () => callNoHesiOs("closeHub"),
  consumePendingHubTab: () => callNoHesiOs("consumePendingHubTab"),
  setActiveHubTab: tab => callNoHesiOs("setActiveHubTab", String(tab || "")),
  openOptions: () => callNoHesiOs("openOptions"),
  closeOptions: () => callNoHesiOs("closeOptions"),
  openVanillaOptions: () => callNoHesiOs("openVanillaOptions"),
  shouldInterceptVanillaOptions: () => callNoHesiOs("shouldInterceptVanillaOptions"),
  openBeamngOptions: () => callNoHesiOs("openBeamngOptions"),
  getOptionsSnapshot: () => callLuaExtension("nohesi_os", "getOptionsSnapshot", [], HEAVY_TIMEOUT_MS),
  setOptionValue: (key, value) => callNoHesiOs("setOptionValue", key, value),
  getFfbSnapshot: () => callNoHesiOs("getFfbSnapshot"),
  setFfbConfig: (devname, patch) =>
    callLuaExtension("nohesi_os", "setFfbConfig", [String(devname || ""), patch || {}], HEAVY_TIMEOUT_MS),
  getControlsSnapshot: () => callNoHesiOs("getControlsSnapshot"),
  setRawInputForwarding: enabled => callNoHesiOs("setRawInputForwarding", Boolean(enabled)),
  setAxisCalibration: (devname, action, control, patch) =>
    callLuaExtension(
      "nohesi_os",
      "setAxisCalibration",
      [String(devname || ""), String(action || ""), String(control || ""), patch || {}],
      HEAVY_TIMEOUT_MS,
    ),
  bindControlAction: (devname, action, control, replaceExisting = true) =>
    callLuaExtension(
      "nohesi_os",
      "bindControlAction",
      [String(devname || ""), String(action || ""), String(control || ""), Boolean(replaceExisting)],
      HEAVY_TIMEOUT_MS,
    ),
  unbindControlAction: (devname, action, control) =>
    callLuaExtension(
      "nohesi_os",
      "unbindControlAction",
      [String(devname || ""), String(action || ""), String(control || "")],
      HEAVY_TIMEOUT_MS,
    ),
  resetDeviceControls: (devname = "") =>
    callLuaExtension("nohesi_os", "resetDeviceControls", [String(devname || "")], HEAVY_TIMEOUT_MS),
  applyDisplaySettings: (mode, resolution, refreshRate, vsync, displayDriver = "") =>
    callLuaExtension(
      "nohesi_os",
      "applyDisplaySettings",
      [mode, resolution, refreshRate, vsync, displayDriver],
      HEAVY_TIMEOUT_MS,
    ),
  openBeamMPMenu: (target = "") => callNoHesiOs("openBeamMPMenu", target),
  openBeamNGMenu: menuId => callNoHesiOs("openBeamNGMenu", String(menuId || "")),
  quitGame: () => callNoHesiOs("quitGame"),
  getBeamMPStatus: () => callNoHesiOs("getBeamMPStatus"),
  getBeamMPJoinState: () => callNoHesiOs("getBeamMPJoinState"),
  getClipboardText: () => callNoHesiOs("getClipboardText"),
  connectBeamMP: (ip, port, name = "NoHesi Server") => callNoHesiOs("connectBeamMP", ip, port, name),
  cancelMultiplayerJoin: () => callNoHesiOs("cancelMultiplayerJoin"),
  getLevelCatalog: () => callLuaExtension("nohesi_os", "getLevelCatalog", [], HEAVY_TIMEOUT_MS),
  startSolo: (levelName, spawnPointName = "", starterModel = "etkc") =>
    callLuaExtension("nohesi_os", "startSolo", [levelName, spawnPointName, starterModel], HEAVY_TIMEOUT_MS),
  getVehicleCatalog: (forceRefresh = false) =>
    callLuaExtension("nohesi_os", "getVehicleCatalog", [Boolean(forceRefresh)], HEAVY_TIMEOUT_MS),
  getVehicleConfigs: modelKey => callLuaExtension("nohesi_os", "getVehicleConfigs", [modelKey], HEAVY_TIMEOUT_MS),
  spawnVehicle: (modelKey, configKey = "") =>
    callLuaExtension("nohesi_os", "spawnVehicle", [modelKey, configKey], HEAVY_TIMEOUT_MS),
  repairInPlace: () => callNoHesiOs("repairInPlace"),
  recoverToRoad: () => callNoHesiOs("recoverToRoad"),
  setLights: mode => callNoHesiOs("setLights", mode),
  toggleHazards: () => callNoHesiOs("toggleHazards"),
  getEnvironmentState: () => callNoHesiOs("getEnvironmentState"),
  applyEnvironmentPreset: presetId => callNoHesiOs("applyEnvironmentPreset", presetId),
  setTimeHour: (hour24, play = false) => callNoHesiOs("setTimeHour", hour24, Boolean(play)),
  applyNoHesiLayout: () => callNoHesiOs("applyNoHesiLayout"),
  resetAudioEngine: () => callLuaExtension("nohesi_os", "resetAudioEngine", [], HEAVY_TIMEOUT_MS),
  getHubSnapshot: () => callNoHesiOs("getHubSnapshot"),
  teleportToSpawn: zoneId => callNoHesiMain("teleportToSpawn", zoneId),
}

export const nohesiMain = {
  applyPreset: presetId => callNoHesiMain("applyPreset", presetId),
  adjustTrafficCount: delta => callNoHesiMain("adjustTrafficCount", delta),
  adjustTrafficSpeed: delta => callNoHesiMain("adjustTrafficSpeed", delta),
  spawnTraffic: () => callLuaExtension("nohesi_main", "spawnTraffic", [], HEAVY_TIMEOUT_MS),
  clearTraffic: () => callNoHesiMain("clearTraffic"),
  resetRun: () => callNoHesiMain("resetRun"),
  teleportToSpawn: zoneId => callNoHesiMain("teleportToSpawn", zoneId),
  saveCurrentSpawn: name => callNoHesiMain("saveCurrentSpawn", name),
  respawnStarterCar: () => callLuaExtension("nohesi_main", "respawnStarterCar", [], HEAVY_TIMEOUT_MS),
  toggleAdaptiveFps: () => callNoHesiMain("toggleAdaptiveFps"),
  setLocalTrafficCap: n => callNoHesiMain("setLocalTrafficCap", n),
  setLocalMaxTraffic: n =>
    callLuaExtension("nohesi_main", "setLocalTrafficCap", [Math.floor(Number(n) || 0)], HEAVY_TIMEOUT_MS),
  restoreOriginalGraphics: () => callNoHesiMain("restoreOriginalGraphics"),
  setPerfProfile: profileId =>
    callLuaExtension("nohesi_main", "setPerfProfile", [String(profileId || "auto")], HEAVY_TIMEOUT_MS),
  setTargetFps: fps => callNoHesiMain("setTargetFps", Math.floor(Number(fps) || 70)),
  setTrafficAiStyle: style => callNoHesiMain("setTrafficAiStyle", style),
  setModernTrafficFleet: enabled =>
    callLuaExtension("nohesi_main", "setModernTrafficFleet", [!!enabled], HEAVY_TIMEOUT_MS),
  setTrafficSignalsAndLights: enabled =>
    callNoHesiMain("setTrafficSignalsAndLights", !!enabled),
  setTrafficPolice: enabled =>
    callLuaExtension("nohesi_main", "setTrafficPolice", [!!enabled], HEAVY_TIMEOUT_MS),
  teleportToPlayer: targetVehId =>
    callLuaExtension("nohesi_main", "teleportToPlayer", [Number(targetVehId)], HEAVY_TIMEOUT_MS),
  startDuel: (minutes = 2) => callNoHesiMain("startDuel", Number(minutes) || 2),
  stopDuel: () => callNoHesiMain("stopDuel"),
  syncRoomEnvironment: payload => callNoHesiMain("syncRoomEnvironment", payload || {}),
  getOnlinePlayers: () => callNoHesiMain("getOnlinePlayers"),
}

export const nohesiMirror = {
  getState: () => callNoHesiMirror("getState"),
  setEnabled: enabled => callNoHesiMirror("setEnabled", Boolean(enabled)),
  setMode: mode => callNoHesiMirror("setMode", String(mode || "triple")),
  cycleMode: () => callNoHesiMirror("cycleMode"),
  setQuality: quality => callNoHesiMirror("setQuality", String(quality || "normal")),
  setSize: size => callNoHesiMirror("setSize", String(size || "normal")),
  setFov: fov => callNoHesiMirror("setFov", Number(fov) || 80),
  setPosition: position => callNoHesiMirror("setPosition", String(position || "top_center")),
  setMirrorLayout: (slot, x, y, scale) =>
    callNoHesiMirror("setMirrorLayout", String(slot || "center"), Number(x) || 0, Number(y) || 0, Number(scale) || 1),
  resetMirrorLayout: () => callNoHesiMirror("resetMirrorLayout"),
  toggle: () => callNoHesiMirror("toggle"),
}

export const nohesiBarriers = {
  getState: () => callNoHesiBarriers("getState"),
  setLoopEnabled: v => callLuaExtension("nohesi_barriers", "setLoopEnabled", [Boolean(v)], HEAVY_TIMEOUT_MS),
  addCustomBarrierAtPlayer: (label = "") =>
    callLuaExtension("nohesi_barriers", "addCustomBarrierAtPlayer", [String(label || "")], HEAVY_TIMEOUT_MS),
  removeLastCustomBarrier: () => callNoHesiBarriers("removeLastCustomBarrier"),
  clearCustomBarriers: () => callNoHesiBarriers("clearCustomBarriers"),
}

export const nohesiMap = {
  getGeometry: () => callLuaExtension("nohesi_os", "getMapGeometry", [], HEAVY_TIMEOUT_MS),
  getEntities: () => callNoHesiOs("getMapEntities"),
  open: () => callNoHesiOs("openMap"),
  close: () => callNoHesiOs("closeMap"),
  openVanillaBigMap: () => callNoHesiOs("openVanillaBigMap"),
  teleportToWorldPos: (x, y, hintZ) =>
    callLuaExtension(
      "nohesi_os",
      "teleportToWorldPos",
      [Number(x), Number(y), hintZ != null ? Number(hintZ) : null],
      HEAVY_TIMEOUT_MS,
    ),
  setGpsTarget: (x, y, hintZ) =>
    callNoHesiOs("setGpsTarget", Number(x), Number(y), hintZ != null ? Number(hintZ) : null),
  clearGpsTarget: () => callNoHesiOs("clearGpsTarget"),
}

export const nohesiGamepadNav = {
  setUiState: (isOpen, isRebinding = false) =>
    callNoHesiGamepadNav("setUiState", Boolean(isOpen), Boolean(isRebinding)),
}
