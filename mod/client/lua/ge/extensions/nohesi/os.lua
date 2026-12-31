-- NoHesi OS v4.3.0 - BeamNG.drive Client GE Lua Backend
-- Powers the native Vue NoHesi Main Menu & Fullscreen In-Game Hub (F9),
-- 1-Click BeamMP Direct Connect, Solo Highway Launcher, Quick Garage,
-- Car Actions, Environment/Time Presets, and Auto NoHesi HUD Layout.

local M = {}

local C = {
  LOG_TAG = "nohesi_os",
  LAST_SERVER_PATH = "settings/nohesi_last_server.json",
  DEFAULT_IP = "127.0.0.1",
  DEFAULT_PORT = 30814,
  DEFAULT_NAME = "NoHesi Server",
  FALLBACK_PREVIEW = "/ui/images/appDefault.png",
  EXCLUDED_VEHICLE_KEYS = {
    simple_traffic = true,
    unicycle = true,
    common = true,
    props = true,
    traffic = true,
  },
  EXCLUDED_VEHICLE_TYPES = {
    prop = true,
    trailer = true,
    auxiliary = true,
    simpletraffic = true,
    traffic = true,
    unicycle = true,
    boat = true,
    aircraft = true,
    plane = true,
    helicopter = true,
    static = true,
    unknown_prop = true,
    rail = true,
    train = true,
  },
  JDM_KEYS = {
    bx = true,
    sunburst2 = true,
    sunburst = true,
    covet = true,
    pessima = true,
    midsize = true,
    miramar = true,
  },
  JDM_BRANDS = {
    nissan = true,
    toyota = true,
    honda = true,
    mazda = true,
    subaru = true,
    mitsubishi = true,
    lexus = true,
    acura = true,
    infiniti = true,
    datsun = true,
    suzuki = true,
    daihatsu = true,
    isuzu = true,
    scion = true,
    mitsuoka = true,
    autozam = true,
    efini = true,
    eunos = true,
    nismo = true,
    spoon = true,
    mugen = true,
    tommykaira = true,
    mazdaspeed = true,
    ralliart = true,
    trd = true,
    ibishu = true,
    hirochi = true,
    autron = true,
  },
  JDM_MODEL_TOKENS = {
    skyline = true,
    silvia = true,
    supra = true,
    chaser = true,
    trueno = true,
    levin = true,
    ae86 = true,
    jzx90 = true,
    jzx100 = true,
    rx7 = true,
    rx8 = true,
    miata = true,
    mx5 = true,
    civic = true,
    nsx = true,
    s2000 = true,
    impreza = true,
    wrx = true,
    fairlady = true,
    celica = true,
    soarer = true,
    aristo = true,
    altezza = true,
    stagea = true,
    cressida = true,
    integra = true,
    prelude = true,
    lancer = true,
    ["3000gt"] = true,
    eclipse = true,
    ["180sx"] = true,
    ["240sx"] = true,
    ["300zx"] = true,
    ["350z"] = true,
    ["370z"] = true,
    gt86 = true,
    gr86 = true,
    brz = true,
    lfa = true,
  },
  JDM_MOD_CHASSIS_TOKENS = {
    s13 = true,
    s14 = true,
    s15 = true,
    r31 = true,
    r32 = true,
    r33 = true,
    r34 = true,
    r35 = true,
    bnr32 = true,
    bnr33 = true,
    bnr34 = true,
    er34 = true,
    rps13 = true,
    jza80 = true,
    a80 = true,
    a90 = true,
    fd3s = true,
    fc3s = true,
    ek9 = true,
    eg6 = true,
    dc2 = true,
    dc5 = true,
    ap1 = true,
    ap2 = true,
    gc8 = true,
    gdb = true,
    grb = true,
    z31 = true,
    z32 = true,
    z33 = true,
    z34 = true,
    rz34 = true,
    evo = true,
    evo6 = true,
    evo7 = true,
    evo8 = true,
    evo9 = true,
    evo10 = true,
    evox = true,
    gtr = true,
    jdm = true,
    mark2 = true,
    markii = true,
    cresta = true,
    laurel = true,
    c33 = true,
    c34 = true,
    c35 = true,
    cefiro = true,
    a31 = true,
    st205 = true,
    mr2 = true,
    sw20 = true,
    aw11 = true,
    sti = true,
    typer = true,
    nsxr = true,
    hakosuka = true,
    kenmeri = true,
    ["240z"] = true,
    ["280z"] = true,
    s30 = true,
    s130 = true,
    kpgc10 = true,
  },
  SPORT_KEYS = {
    scintilla = true,
    bolide = true,
    etkc = true,
    sbr = true,
    bastion = true,
    etk800 = true,
    vivace = true,
    moonhawk = true,
    barstow = true,
    etki = true,
  },
  HIGHWAY_PICKS = {
    etkc = true,
    scintilla = true,
    bx = true,
    sunburst2 = true,
    sunburst = true,
    bastion = true,
    etk800 = true,
    sbr = true,
    bolide = true,
    vivace = true,
    etki = true,
    pessima = true,
    midsize = true,
    covet = true,
  },
  NON_SPORT_KEYS = {
    pigeon = true,
    wigeon = true,
    burnside = true,
    nine = true,
    wendover = true,
    piccolina = true,
    autobello = true,
    stambecco = true,
    midtruck = true,
    hopper = true,
    wydra = true,
    utv = true,
    atv = true,
    aurata = true,
    bluebuck = true,
    citybus = true,
    lansdale = true,
    roamer = true,
    racetruck = true,
    rockbouncer = true,
  },
  HIGHWAY_PRIORITY = {
    west_coast_usa = 2,
    italy = 3,
    hirochi_raceway = 4,
  },
  ENV_PRESETS = {
    midnight = { time = 0.5, play = false, cloudCover = 0.4, fogDensity = 1.5 },
    sunset = { time = 0.245, play = false, cloudCover = 0.85, fogDensity = 2.5 },
    day = { time = 0.0, play = false, cloudCover = 0.25, fogDensity = 0.5 },
    rain = { time = 0.48, play = false, cloudCover = 2.4, fogDensity = 8.0 },
  },
  BEAMMP_ROUTES = {
    ["beammp"] = "menu.beammp",
    ["beammp-servers"] = "menu.beammp.servers",
    ["beammp-login"] = "menu.beammp.login",
    ["beammp-direct"] = "menu.beammp.direct",
  },
}

local S = {
  useVanillaMenu = false,
  vueRoutesReady = false,
  pendingRedirectToMain = false,
  redirectRetries = 0,
  redirectDelay = 0,
  pendingNavigateToPlay = false,
  playNavRetries = 0,
  playNavDelay = 0,
  pendingHudReapply = false,
  hudReapplyDelay = 0,
  userOverrodeHudLayout = false,
  pauseRouteActive = false,
  optionsReturnRoute = "",
  allowVanillaOptions = false,
  radialRegistered = false,
  pendingRadialRegister = false,
  vehicleCatalogCache = nil,
  lastServerLoaded = false,
  lastServer = {
    ip = C.DEFAULT_IP,
    port = C.DEFAULT_PORT,
    name = C.DEFAULT_NAME,
  },
}

-- ============================================================================
-- Internal Helpers
-- ============================================================================

local function logInfo(msg)
  if type(log) == "function" then
    log("I", C.LOG_TAG, tostring(msg))
  end
end

local function logWarn(msg)
  if type(log) == "function" then
    log("W", C.LOG_TAG, tostring(msg))
  end
end

local function trim(val)
  if type(val) ~= "string" then
    return ""
  end
  return (val:gsub("^%s+", ""):gsub("%s+$", ""))
end

local function isFinite(n)
  return type(n) == "number" and n == n and n ~= math.huge and n ~= -math.huge
end

local function stripControlChars(val)
  if type(val) ~= "string" then
    return ""
  end
  return (val:gsub("[%z\1-\31\127]", ""))
end

local function getMissionFile()
  if type(getMissionFilename) == "function" then
    local ok, fn = pcall(getMissionFilename)
    if ok and type(fn) == "string" then
      return fn
    end
  end
  return ""
end

local function isInMission()
  return getMissionFile() ~= ""
end

local function isUnicycleVehicle(veh)
  if not veh or type(veh.getJBeamFilename) ~= "function" then
    return false
  end
  local ok, jbeam = pcall(veh.getJBeamFilename, veh)
  return ok and type(jbeam) == "string" and jbeam:lower() == "unicycle"
end

local function isVulkanActive()
  if type(extensions) == "table" and type(rawget(extensions, "nohesi_perf")) == "table" then
    local perf = rawget(extensions, "nohesi_perf")
    if type(perf.isVulkanAdapter) == "function" then
      local ok, isVk = pcall(perf.isVulkanAdapter)
      if ok and isVk == true then
        return true
      end
    end
    if type(perf.getState) == "function" then
      local ok, st = pcall(perf.getState, true)
      if ok and type(st) == "table" and type(st.hardware) == "table" and type(st.hardware.adapterType) == "string" then
        local low = st.hardware.adapterType:lower()
        if low ~= "" and low ~= "unknown" then
          return (low:find("vulkan", 1, true) ~= nil) or (low == "vk")
        end
      end
    end
  end
  if Engine and Engine.Render and type(Engine.Render.getAdapterType) == "function" then
    local ok, adapter = pcall(Engine.Render.getAdapterType)
    if ok and type(adapter) == "string" and adapter ~= "" and adapter:lower() ~= "unknown" then
      local low = adapter:lower()
      return (low:find("vulkan", 1, true) ~= nil) or (low == "vk")
    end
  end
  if type(settings) == "table" and type(settings.getValue) == "function" then
    local ok, adapter = pcall(settings.getValue, "GraphicAdapterType")
    if ok and type(adapter) == "string" and adapter ~= "" then
      local low = adapter:lower()
      return (low:find("vulkan", 1, true) ~= nil) or (low == "vk")
    end
  end
  return false
end

local function getCurrentRouteName()
  if type(extensions) == "table" and extensions.ui_router and type(extensions.ui_router.getCurrent) == "function" then
    local ok, cur = pcall(extensions.ui_router.getCurrent)
    if ok and type(cur) == "table" then
      if type(cur.resolved) == "table" and type(cur.resolved.name) == "string" then
        return cur.resolved.name
      end
      if type(cur.name) == "string" then
        return cur.name
      end
    end
  end
  return ""
end

local function navigateRoute(routeName, params)
  local target = trim(routeName)
  if target == "" then
    return false, nil
  end
  if type(extensions) == "table" and extensions.ui_router and type(extensions.ui_router.navigate) == "function" then
    local ok, res = pcall(extensions.ui_router.navigate, target, type(params) == "table" and params or {})
    if not ok then
      logWarn("ui_router.navigate('" .. target .. "') failed: " .. tostring(res))
      return false, res
    end
    if type(res) == "table" and res.result == false then
      return false, res
    end
    return true, res
  end
  return false, nil
end

local function setPauseRoute(routeName)
  if type(extensions) == "table" and extensions.ui_menuManager and type(extensions.ui_menuManager.setPauseRoute) == "function" then
    local ok, err = pcall(extensions.ui_menuManager.setPauseRoute, routeName)
    if ok then
      S.pauseRouteActive = (type(routeName) == "string" and routeName ~= "")
      return true
    else
      logWarn("ui_menuManager.setPauseRoute(" .. tostring(routeName) .. ") failed: " .. tostring(err))
    end
  end
  if routeName == nil or routeName == "" then
    S.pauseRouteActive = false
  end
  return false
end

local function clearMissionPauseRoute()
  setPauseRoute(nil)
  S.pauseRouteActive = false
end

local function isStuckMenuRoute(routeName)
  return routeName == "nohesiMain"
    or routeName == "menu"
    or routeName == "nohesiOptions"
    or routeName == ""
end

local function clearPendingPlayNav()
  S.pendingNavigateToPlay = false
  S.playNavRetries = 0
  S.playNavDelay = 0
end

local function ensureGameplayRoute()
  if not isInMission() or not S.vueRoutesReady then
    return false
  end

  setPauseRoute("nohesiOS")

  local route = getCurrentRouteName()
  if isStuckMenuRoute(route) then
    if type(extensions) == "table" and extensions.ui_router and type(extensions.ui_router.navigate) == "function" then
      local okNav, res = pcall(extensions.ui_router.navigate, "play", {})
      local blocked = okNav
        and type(res) == "table"
        and res.result == false
        and res.reason == "active_navigation_not_cancellable"
      local failed = (not okNav) or (type(res) == "table" and res.result == false)
      local afterRoute = getCurrentRouteName()
      if blocked or failed or afterRoute ~= "play" then
        S.pendingNavigateToPlay = true
        S.playNavRetries = 0
        S.playNavDelay = 0.12
        return false
      end
      clearPendingPlayNav()
      logInfo("Transitioned gameplay route from '" .. tostring(route) .. "' -> 'play'.")
      return true
    else
      S.pendingNavigateToPlay = true
      S.playNavRetries = 0
      S.playNavDelay = 0.12
      return false
    end
  end

  clearPendingPlayNav()
  return true
end

local function normalizePreviewUrl(raw)
  local chosen = ""
  if type(raw) == "string" then
    chosen = trim(raw)
  elseif type(raw) == "table" then
    for i = 1, #raw do
      if type(raw[i]) == "string" and trim(raw[i]) ~= "" then
        chosen = trim(raw[i])
        break
      end
    end
    if chosen == "" then
      for _, v in pairs(raw) do
        if type(v) == "string" and trim(v) ~= "" then
          chosen = trim(v)
          break
        end
      end
    end
  end

  if chosen == "" then
    return C.FALLBACK_PREVIEW
  end

  chosen = chosen:gsub("\\", "/")
  -- Restrict strictly to local "/" paths: block external schemes (http/https/data/javascript/etc.), protocol-relative "//", control chars, and traversal ".."
  if chosen:find("[%z\1-\31\127]")
    or chosen:find("^[%a][%w%+%-%.]*:")
    or chosen:sub(1, 2) == "//"
    or chosen:find("%.%.", 1, true)
  then
    return C.FALLBACK_PREVIEW
  end
  if chosen:sub(1, 1) ~= "/" then
    chosen = "/" .. chosen
  end
  return chosen
end

local function prettifySlug(raw)
  local s = trim(tostring(raw or ""))
  if s == "" then
    return ""
  end
  s = s:gsub("^spawn_", ""):gsub("^sp_", ""):gsub("[_%-]+", " "):gsub("%s+", " ")
  s = trim(s)
  if s == "" then
    return tostring(raw)
  end
  return (s:gsub("(%a)([%w']*)", function(a, b)
    return a:upper() .. b:lower()
  end))
end

local function resolveTranslatedText(raw, fallback)
  local s = trim(tostring(raw or ""))
  if s == "" then
    return fallback or ""
  end
  if type(translateLanguage) == "function" and (s:find("^levels%.") or s:find("^ui%.") or s:find("^missions%.")) then
    local ok, translated = pcall(translateLanguage, s, s)
    if ok and type(translated) == "string" and trim(translated) ~= "" and translated ~= s then
      return translated
    end
  end
  return s
end

local function ensureLastServerLoaded()
  if S.lastServerLoaded then
    return
  end
  S.lastServerLoaded = true

  if type(jsonReadFile) == "function" then
    local ok, loaded = pcall(jsonReadFile, C.LAST_SERVER_PATH)
    if ok and type(loaded) == "table" then
      local ip = trim(loaded.ip)
      local port = math.floor(tonumber(loaded.port) or C.DEFAULT_PORT)
      local name = trim(loaded.name)
      if ip ~= "" then
        S.lastServer.ip = ip
      end
      if port >= 1 and port <= 65535 then
        S.lastServer.port = port
      end
      if name ~= "" then
        S.lastServer.name = name
      end
    end
  end
end

local function persistLastServer(ip, port, name)
  S.lastServer.ip = ip
  S.lastServer.port = port
  S.lastServer.name = name
  S.lastServerLoaded = true

  if type(jsonWriteFile) == "function" then
    pcall(jsonWriteFile, C.LAST_SERVER_PATH, {
      ip = ip,
      port = port,
      name = name,
    }, true)
  end
end

local function getBeamMPNet()
  if type(MPCoreNetwork) == "table" then
    return MPCoreNetwork
  end
  if type(extensions) == "table" and type(extensions.MPCoreNetwork) == "table" then
    return extensions.MPCoreNetwork
  end
  return nil
end

local function probeBoolField(tbl, keys)
  if type(tbl) ~= "table" then
    return nil
  end
  for i = 1, #keys do
    local v = tbl[keys[i]]
    if type(v) == "boolean" then
      return v
    elseif type(v) == "function" then
      local ok, res = pcall(v)
      if ok and type(res) == "boolean" then
        return res
      end
    end
  end
  return nil
end

local function isShutokoMatch(levelLower, titleLower)
  if levelLower:find("shuto", 1, true)
    or levelLower:find("tokyo", 1, true)
    or levelLower:find("wangan", 1, true)
    or levelLower:find("srp", 1, true)
    or titleLower:find("shuto", 1, true)
    or titleLower:find("tokyo", 1, true)
    or titleLower:find("wangan", 1, true)
    or titleLower:find("srp", 1, true)
  then
    return true
  end

  if levelLower == "c1"
    or levelLower:find("_c1", 1, true)
    or levelLower:find("c1_", 1, true)
    or levelLower:find("-c1", 1, true)
    or levelLower:find("c1-", 1, true)
    or titleLower == "c1"
    or titleLower:find(" c1", 1, true)
    or titleLower:find("c1 ", 1, true)
  then
    return true
  end

  return false
end

local function isExcludedVehicleTypeString(lowType)
  if lowType == "" then
    return false
  end
  if C.EXCLUDED_VEHICLE_TYPES[lowType]
    or lowType:find("prop", 1, true)
    or lowType:find("trailer", 1, true)
    or lowType:find("auxiliary", 1, true)
    or lowType:find("traffic", 1, true)
    or lowType:find("unicycle", 1, true)
  then
    return true
  end
  return false
end

local function isDriveableVehicleModel(keyLower, model)
  if type(model) ~= "table" then
    return false
  end

  local lk = type(keyLower) == "string" and keyLower or ""
  if lk == "" or C.EXCLUDED_VEHICLE_KEYS[lk] then
    return false
  end

  local rawType = type(model.Type) == "string" and trim(model.Type) or ""
  if rawType ~= "" then
    if isExcludedVehicleTypeString(rawType:lower()) then
      return false
    end
    return true
  end

  -- Omitted/empty Type: allow driveable mods unless aggregates.Type exclusively marks a non-vehicle
  local aggType = type(model.aggregates) == "table" and model.aggregates.Type or nil
  if type(aggType) == "table" then
    local hasAny = false
    local hasDriveable = false
    for k, v in pairs(aggType) do
      if v then
        hasAny = true
        local lt = trim(tostring(k)):lower()
        if lt ~= "" and not isExcludedVehicleTypeString(lt) then
          hasDriveable = true
          break
        end
      end
    end
    if hasAny and not hasDriveable then
      return false
    end
  end

  return true
end

local function isJapaneseVehicle(keyLower, brandLower, countryLower, nameLower, isMod)
  local lk = type(keyLower) == "string" and keyLower or ""
  if lk ~= "" and C.JDM_KEYS[lk] then
    return true
  end

  local country = type(countryLower) == "string" and countryLower or ""
  if country ~= "" then
    if country == "jp" or country == "jpn" or country:find("japan", 1, true) then
      return true
    end
  end

  local brand = type(brandLower) == "string" and brandLower or ""
  if brand ~= "" then
    if C.JDM_BRANDS[brand] then
      return true
    end
    local brandCompact = brand:gsub("[%s_%-%./']+", "")
    if brandCompact ~= "" and C.JDM_BRANDS[brandCompact] then
      return true
    end
    for tok in brand:gmatch("[%a%d]+") do
      if C.JDM_BRANDS[tok] then
        return true
      end
    end
  end

  local modFlag = (isMod == true)
  local name = type(nameLower) == "string" and nameLower or ""
  if name ~= "" then
    local nameNorm = name:gsub("%-", "")
    for tok in nameNorm:gmatch("[%a%d]+") do
      if C.JDM_BRANDS[tok]
        or C.JDM_MODEL_TOKENS[tok]
        or (modFlag and C.JDM_MOD_CHASSIS_TOKENS[tok])
      then
        return true
      end
    end
  end

  if lk ~= "" then
    for tok in lk:gmatch("[%a%d]+") do
      if C.JDM_BRANDS[tok]
        or C.JDM_MODEL_TOKENS[tok]
        or (modFlag and C.JDM_MOD_CHASSIS_TOKENS[tok])
      then
        return true
      end
    end
    if modFlag and lk:find("-", 1, true) then
      local lkNoHyphen = lk:gsub("%-", "")
      for tok in lkNoHyphen:gmatch("[%a%d]+") do
        if C.JDM_MODEL_TOKENS[tok] or C.JDM_MOD_CHASSIS_TOKENS[tok] then
          return true
        end
      end
    end
  end

  return false
end

local function hasSportBodyStyle(model)
  if type(model) ~= "table" then
    return false
  end

  local rawStyle = model["Body Style"]
  if type(rawStyle) == "string" then
    local low = rawStyle:lower()
    if low:find("sport", 1, true) or low:find("coupe", 1, true) or low:find("supercar", 1, true) then
      return true
    end
  end

  local agg = type(model.aggregates) == "table" and model.aggregates["Body Style"] or nil
  if type(agg) == "table" then
    for k, v in pairs(agg) do
      if v then
        local low = tostring(k):lower()
        if low:find("sport", 1, true) or low:find("coupe", 1, true) or low:find("supercar", 1, true) then
          return true
        end
      end
    end
  end

  return false
end

local function getCoreLevels()
  if type(core_levels) == "table" then
    return core_levels
  end
  if type(extensions) == "table" and type(extensions.core_levels) == "table" then
    return extensions.core_levels
  end
  return nil
end

local function getCoreVehicles()
  if type(core_vehicles) == "table" then
    return core_vehicles
  end
  if type(extensions) == "table" and type(extensions.core_vehicles) == "table" then
    return extensions.core_vehicles
  end
  return nil
end

local function getCoreEnvironment()
  if type(core_environment) == "table" then
    return core_environment
  end
  if type(extensions) == "table" and type(extensions.core_environment) == "table" then
    return extensions.core_environment
  end
  return nil
end

-- ============================================================================
-- 1. Navigation & Main Menu Replacement
-- ============================================================================

function M.openMainMenu()
  S.useVanillaMenu = false
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  clearPendingPlayNav()

  if isInMission() then
    local onUnloaded = function()
      S.useVanillaMenu = false
      clearPendingPlayNav()
      if S.vueRoutesReady then
        local navOk, navRes = navigateRoute("nohesiMain", {})
        if not navOk and type(navRes) == "table" and navRes.reason == "active_navigation_not_cancellable" then
          S.pendingRedirectToMain = true
          S.redirectRetries = 0
          S.redirectDelay = 0.12
        end
      end
    end

    if type(returnToMainMenu) == "function" then
      local ok, err = pcall(returnToMainMenu, onUnloaded)
      if ok then
        return true
      end
      logWarn("returnToMainMenu() failed: " .. tostring(err))
    elseif type(endActiveGameMode) == "function" then
      local ok, err = pcall(endActiveGameMode, onUnloaded)
      if ok then
        return true
      end
      logWarn("endActiveGameMode() failed: " .. tostring(err))
    end
  end

  return (navigateRoute("nohesiMain", {}))
end

function M.openVanillaMenu()
  S.useVanillaMenu = true
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  clearPendingPlayNav()

  if isInMission() then
    local onUnloaded = function()
      S.useVanillaMenu = true
      clearMissionPauseRoute()
      clearPendingPlayNav()
      navigateRoute("menu", {})
    end

    if type(returnToMainMenu) == "function" then
      local ok, err = pcall(returnToMainMenu, onUnloaded)
      if ok then
        return true
      end
      logWarn("returnToMainMenu() in openVanillaMenu failed: " .. tostring(err))
    elseif type(endActiveGameMode) == "function" then
      local ok, err = pcall(endActiveGameMode, onUnloaded)
      if ok then
        return true
      end
      logWarn("endActiveGameMode() in openVanillaMenu failed: " .. tostring(err))
    end
  end

  clearMissionPauseRoute()
  return (navigateRoute("menu", {}))
end

function M.openVanillaPause()
  return (navigateRoute("pause", {}))
end

function M.toggleHub()
  local route = getCurrentRouteName()
  if isInMission() then
    if route == "nohesiOS" then
      return (navigateRoute("play", {}))
    end
    return (navigateRoute("nohesiOS", {}))
  else
    if route == "nohesiMain" then
      return M.openVanillaMenu()
    end
    return M.openMainMenu()
  end
end

function M.openHub()
  if isInMission() then
    return (navigateRoute("nohesiOS", {}))
  end
  return M.openMainMenu()
end

function M.closeHub()
  if isInMission() then
    return (navigateRoute("play", {}))
  end
  S.useVanillaMenu = true
  S.pendingRedirectToMain = false
  return (navigateRoute("menu", {}))
end

function M.shouldAutoOpenNoHesiMain()
  return (not S.useVanillaMenu) and (not isInMission())
end

function M.onVueRoutesRegistered()
  S.vueRoutesReady = true
  S.redirectRetries = 0
  S.redirectDelay = 0

  if isInMission() then
    setPauseRoute("nohesiOS")
  else
    clearMissionPauseRoute()
    if getCurrentRouteName() == "menu" and M.shouldAutoOpenNoHesiMain() then
      S.pendingRedirectToMain = true
      S.redirectRetries = 0
      S.redirectDelay = 0
    end
  end

  local shouldAuto = M.shouldAutoOpenNoHesiMain()
  logInfo("Vue routes registered (inMission=" .. tostring(isInMission()) .. ", shouldAutoOpen=" .. tostring(shouldAuto) .. ").")
  return {
    ok = true,
    shouldAutoOpen = shouldAuto,
  }
end

function M.onVueRoutesUnregistered()
  S.vueRoutesReady = false
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  clearPendingPlayNav()
  clearMissionPauseRoute()
  logInfo("Vue routes unregistered.")
  return { ok = true }
end

function M.openOptions()
  local cur = getCurrentRouteName()
  if cur ~= "" and cur ~= "nohesiOptions" and cur ~= "options" and cur ~= "pause.options" then
    S.optionsReturnRoute = cur
  elseif isInMission() then
    S.optionsReturnRoute = "nohesiOS"
  else
    S.optionsReturnRoute = "nohesiMain"
  end
  S.allowVanillaOptions = false
  return (navigateRoute("nohesiOptions", {}))
end

function M.closeOptions()
  local target = trim(S.optionsReturnRoute)
  S.optionsReturnRoute = ""
  if target == "" or target == "nohesiOptions" or target == "options" or target == "pause.options" then
    target = isInMission() and "nohesiOS" or "nohesiMain"
  end
  if isInMission() and (target == "nohesiMain" or target == "menu") then
    target = "nohesiOS"
  elseif not isInMission() and (target == "nohesiOS" or target == "play" or target == "pause") then
    target = "nohesiMain"
  end
  return (navigateRoute(target, {}))
end

function M.openVanillaOptions()
  S.allowVanillaOptions = true
  if type(extensions) == "table" and extensions.ui_menuManager and type(extensions.ui_menuManager.MenuOpenModule) == "function" then
    local ok, res = pcall(extensions.ui_menuManager.MenuOpenModule, "options")
    if ok and res ~= false then
      return true
    end
  end
  return navigateRoute(isInMission() and "pause.options" or "options")
end

function M.shouldInterceptVanillaOptions()
  return (not S.allowVanillaOptions) and S.vueRoutesReady
end

function M.openBeamngOptions()
  if S.vueRoutesReady then
    return M.openOptions()
  end
  return M.openVanillaOptions()
end

local BEAMNG_MENU_ALLOWLIST = {
  parts = true,
  controls = true,
  hudApps = true,
  photomode = true,
  replay = true,
  bigmap = true,
  mods = true,
  options = true,
  vanillaOptions = true,
  vanillaPause = true,
  vanillaMenu = true,
}

function M.openBeamNGMenu(menuId)
  local id = trim(stripControlChars(tostring(menuId or "")))
  if not BEAMNG_MENU_ALLOWLIST[id] then
    logWarn("Blocked unknown menuId in openBeamNGMenu: " .. tostring(id))
    return false
  end

  local mm = (type(extensions) == "table" and type(extensions.ui_menuManager) == "table") and extensions.ui_menuManager or nil

  if id == "parts" then
    if mm and type(mm.MenuOpenModule) == "function" then
      local ok, res = pcall(mm.MenuOpenModule, "vehicleconfig")
      if ok and res ~= false then return true end
    end
    return (navigateRoute("menu.vehicleconfig.parts", {}))
  elseif id == "controls" then
    S.allowVanillaOptions = true
    if isInMission() then
      if navigateRoute("pause.options.category", { category = "controls" }) then
        return true
      end
    else
      if navigateRoute("options", { category = "controls" }) then
        return true
      end
      if navigateRoute("options.category", { category = "controls" }) then
        return true
      end
    end
    if mm and type(mm.MenuOpenModule) == "function" then
      local ok, res = pcall(mm.MenuOpenModule, "options")
      if ok and res ~= false then return true end
    end
    return (navigateRoute(isInMission() and "pause.options" or "options", {}))
  elseif id == "hudApps" then
    if mm and type(mm.MenuOpenModule) == "function" then
      local ok, res = pcall(mm.MenuOpenModule, "appedit")
      if ok and res ~= false then return true end
    end
    return (navigateRoute("pause.hudApps", {}))
  elseif id == "photomode" then
    return (navigateRoute("photomode", {}))
  elseif id == "replay" then
    return (navigateRoute("pause.replay", {}))
  elseif id == "bigmap" then
    local bm = freeroam_bigMapMode or (type(extensions) == "table" and extensions.freeroam_bigMapMode or nil)
    if bm and type(bm.enterBigMap) == "function" then
      local ok = pcall(bm.enterBigMap)
      if ok then return true end
    end
    return (navigateRoute("bigmap", {}))
  elseif id == "mods" then
    local okLocal = navigateRoute("menu.mods.local", {})
    if okLocal then return true end
    return (navigateRoute("menu.mods", {}))
  elseif id == "options" then
    return M.openOptions()
  elseif id == "vanillaOptions" then
    return M.openVanillaOptions()
  elseif id == "vanillaPause" then
    return M.openVanillaPause()
  elseif id == "vanillaMenu" then
    return M.openVanillaMenu()
  end

  return false
end

local ALLOWED_BEAMMP_DESTINATIONS = {
  ["menu.beammp"] = true,
  ["menu.beammp.servers"] = true,
  ["menu.beammp.login"] = true,
  ["menu.beammp.direct"] = true,
}

function M.openBeamMPMenu(target)
  local route = trim(stripControlChars(tostring(target or "")))
  if route == "" then
    route = "menu.beammp"
  elseif C.BEAMMP_ROUTES[route] then
    route = C.BEAMMP_ROUTES[route]
  elseif not ALLOWED_BEAMMP_DESTINATIONS[route] then
    logWarn("Blocked non-BeamMP route in openBeamMPMenu: " .. tostring(route))
    return false
  end
  return (navigateRoute(route))
end

function M.cancelMultiplayerJoin()
  local cancelled = false
  local mpNet = getBeamMPNet()
  if mpNet then
    if type(mpNet.rejectModDownload) == "function" then
      local ok, res = pcall(mpNet.rejectModDownload)
      if ok and res ~= false then
        cancelled = true
      end
    end
    if type(mpNet.leaveServer) == "function" then
      local ok, res = pcall(mpNet.leaveServer, false)
      if ok and res ~= false then
        cancelled = true
      end
    end
    if not cancelled and type(mpNet.disconnectFromServer) == "function" then
      local ok, res = pcall(mpNet.disconnectFromServer)
      if ok and res ~= false then
        cancelled = true
      end
    end
    if not cancelled and type(mpNet.resetSession) == "function" then
      local ok, res = pcall(mpNet.resetSession)
      if ok and res ~= false then
        cancelled = true
      end
    end
    if not cancelled and type(mpNet.quitMP) == "function" then
      local ok, res = pcall(mpNet.quitMP)
      if ok and res ~= false then
        cancelled = true
      end
    end
  end

  if not cancelled and type(MPGameNetwork) == "table" then
    if type(MPGameNetwork.disconnectFromServer) == "function" then
      local ok, res = pcall(MPGameNetwork.disconnectFromServer)
      if ok and res ~= false then
        cancelled = true
      end
    elseif type(MPGameNetwork.resetSession) == "function" then
      local ok, res = pcall(MPGameNetwork.resetSession)
      if ok and res ~= false then
        cancelled = true
      end
    end
  end

  if not cancelled
    and type(extensions) == "table"
    and type(extensions.multiplayer_sessionManager) == "table"
    and type(extensions.multiplayer_sessionManager.cancelJoiningSession) == "function"
  then
    local ok, res = pcall(extensions.multiplayer_sessionManager.cancelJoiningSession)
    if ok and res ~= false then
      cancelled = true
    end
  end

  if cancelled then
    clearPendingPlayNav()
    S.useVanillaMenu = false
    logInfo("Cancelled multiplayer join session.")
    return { ok = true }
  end

  return {
    ok = false,
    error = "Não foi possível cancelar a ligação multiplayer.",
  }
end

function M.quitGame()
  if Lua and type(Lua.requestQuit) == "function" then
    local ok = pcall(function() Lua:requestQuit() end)
    if ok then
      return true
    end
  end
  if type(quit) == "function" then
    pcall(quit)
    return true
  end
  return false
end

-- ============================================================================
-- 2. 1-Click BeamMP Direct Connect & Clipboard
-- ============================================================================

local function probeBeamMPConnectionFlags(mpNet)
  local launcherConnected = false
  local loggedIn = false

  if mpNet ~= nil then
    local lc = probeBoolField(mpNet, {
      "isLauncherConnected",
      "launcherConnected",
      "isConnectedToLauncher",
      "launcherReady",
    })
    if lc ~= nil then
      launcherConnected = lc
    elseif type(mpNet.getLauncherConnectionStatus) == "function" then
      local ok, st = pcall(mpNet.getLauncherConnectionStatus)
      if ok then
        launcherConnected = (st == true or st == 1 or st == "connected")
      end
    end

    local li = probeBoolField(mpNet, {
      "isLoggedIn",
      "loggedIn",
      "isAuthenticated",
      "authenticated",
    })
    if li ~= nil then
      loggedIn = li
    elseif type(MPConfig) == "table" then
      local cfgAuth = probeBoolField(MPConfig, { "isLoggedIn", "loggedIn", "isAuthenticated" })
      if cfgAuth ~= nil then
        loggedIn = cfgAuth
      elseif type(MPConfig.getNickname) == "function" then
        local okN, nick = pcall(MPConfig.getNickname)
        if okN and type(nick) == "string" and trim(nick) ~= "" and nick:lower() ~= "guest" then
          loggedIn = true
        end
      end
    end
  end

  return launcherConnected, loggedIn
end

function M.getBeamMPStatus()
  ensureLastServerLoaded()
  local mpNet = getBeamMPNet()
  local available = (mpNet ~= nil)
  local launcherConnected, loggedIn = probeBeamMPConnectionFlags(mpNet)

  return {
    available = available,
    launcherConnected = launcherConnected,
    loggedIn = loggedIn,
    lastIp = S.lastServer.ip,
    lastPort = S.lastServer.port,
    lastName = S.lastServer.name,
  }
end

function M.getBeamMPJoinState()
  local mpNet = getBeamMPNet()
  local available = (mpNet ~= nil)
  local launcherConnected, loggedIn = probeBeamMPConnectionFlags(mpNet)

  local isMpSession = false
  local isGoingMpSession = false
  if available then
    if type(mpNet.isMPSession) == "function" then
      local okMp, resMp = pcall(mpNet.isMPSession)
      isMpSession = (okMp and resMp == true)
    end
    if type(mpNet.isGoingMPSession) == "function" then
      local okGoing, resGoing = pcall(mpNet.isGoingMPSession)
      isGoingMpSession = (okGoing and resGoing == true)
    end
  end

  return {
    available = available,
    launcherConnected = launcherConnected,
    loggedIn = loggedIn,
    isMpSession = isMpSession,
    isGoingMpSession = isGoingMpSession,
    inMission = isInMission(),
  }
end

function M.getClipboardText()
  if type(getClipboard) == "function" then
    local ok, txt = pcall(getClipboard)
    if ok and type(txt) == "string" then
      return txt
    end
  end
  return ""
end

function M.connectBeamMP(ip, port, name)
  ensureLastServerLoaded()

  local cleanIp = trim(stripControlChars(tostring(ip or "")))
  local lowIp = cleanIp:lower()
  if lowIp:sub(1, 9) == "beammp://" then
    cleanIp = cleanIp:sub(10)
  elseif lowIp:sub(1, 8) == "https://" then
    cleanIp = cleanIp:sub(9)
  elseif lowIp:sub(1, 7) == "http://" then
    cleanIp = cleanIp:sub(8)
  end
  cleanIp = trim(cleanIp:gsub("/.*$", ""))

  local embeddedPort = nil
  local ipv6Host, ipv6Port = cleanIp:match("^%[([%x:]+)%]:(%d+)$")
  if ipv6Host and ipv6Port then
    cleanIp = ipv6Host
    embeddedPort = ipv6Port
  else
    local ipv6Only = cleanIp:match("^%[([%x:]+)%]$")
    if ipv6Only then
      cleanIp = ipv6Only
    else
      local hostOnly, portOnly = cleanIp:match("^([^:%s]+):(%d+)$")
      if hostOnly and portOnly then
        cleanIp = hostOnly
        embeddedPort = portOnly
      end
    end
  end

  if embeddedPort and (port == nil or trim(tostring(port)) == "") then
    port = embeddedPort
  end

  if cleanIp == ""
    or #cleanIp > 253
    or cleanIp:find("[%s%z\1-\31\127]")
    or not cleanIp:match("^[%w%.%-%:]+$")
  then
    return {
      ok = false,
      error = "Insere um endereço IP ou domínio válido.",
    }
  end

  local portNum = C.DEFAULT_PORT
  if port ~= nil and trim(tostring(port)) ~= "" then
    local rawPort = tonumber(port)
    if not isFinite(rawPort) or rawPort < 1 or rawPort > 65535 then
      return {
        ok = false,
        error = "Porta inválida (1-65535).",
      }
    end
    portNum = math.floor(rawPort)
  end

  local srvName = trim(stripControlChars(tostring(name or ""))):sub(1, 64)
  if srvName == "" then
    srvName = C.DEFAULT_NAME
  end

  local mpNet = getBeamMPNet()
  if mpNet and type(mpNet.connectToServer) == "function" then
    S.useVanillaMenu = false
    if (not isInMission()) and type(mpNet.isGoingMPSession) == "function" then
      local okGoing, isGoing = pcall(mpNet.isGoingMPSession)
      if okGoing and isGoing == true and type(mpNet.leaveServer) == "function" then
        logInfo("Clearing stale BeamMP half-open session before direct connect.")
        pcall(mpNet.leaveServer, false)
      end
    end
    local ok, res = pcall(mpNet.connectToServer, cleanIp, portNum, srvName, true)
    if ok and res ~= false then
      persistLastServer(cleanIp, portNum, srvName)
      logInfo("BeamMP direct connect -> " .. cleanIp .. ":" .. tostring(portNum))
      return { ok = true, ip = cleanIp, port = portNum, name = srvName }
    end
    local errMsg = (not ok) and tostring(res) or "Ligação recusada pelo BeamMP."
    logWarn("MPCoreNetwork.connectToServer failed: " .. errMsg)
    return {
      ok = false,
      error = "Falha ao ligar ao servidor BeamMP: " .. errMsg,
    }
  end

  return {
    ok = false,
    error = "BeamMP não detetado — inicia o jogo pelo BeamMP-Launcher.",
  }
end

function M.approveModDownload()
  local mpNet = getBeamMPNet()
  if mpNet and type(mpNet.approveModDownload) == "function" then
    local ok, err = pcall(mpNet.approveModDownload)
    if ok then
      logInfo("Approved BeamMP server mod download.")
      return { ok = true }
    end
    logWarn("MPCoreNetwork.approveModDownload failed: " .. tostring(err))
    return { ok = false, error = tostring(err) }
  end
  return {
    ok = false,
    error = "BeamMP approveModDownload indisponível.",
  }
end

-- ============================================================================
-- 3. 1-Click Solo Level Catalog & Launch
-- ============================================================================

function M.getLevelCatalog()
  local cl = getCoreLevels()
  if not cl or type(cl.getList) ~= "function" then
    return {}
  end

  local ok, rawList = pcall(cl.getList)
  if not ok or type(rawList) ~= "table" then
    return {}
  end

  local catalog = {}
  local seen = {}

  for _, lvl in pairs(rawList) do
    if type(lvl) == "table" and not lvl.isAuxiliary and not lvl.hidden then
      local levelName = trim(tostring(lvl.levelName or ""))
      if levelName == "" and type(lvl.fullfilename) == "string" then
        levelName = trim(lvl.fullfilename:match("^/?levels/([^/]+)/") or "")
      end

      if levelName ~= "" and not seen[levelName:lower()] then
        seen[levelName:lower()] = true

        local title = resolveTranslatedText(lvl.title, prettifySlug(levelName))
        if title == "" then
          title = prettifySlug(levelName)
        end

        local lnLow = levelName:lower()
        local tlLow = title:lower()
        local isShutoko = isShutokoMatch(lnLow, tlLow)
        local priority = 50
        local isHighway = false

        if isShutoko then
          priority = 1
          isHighway = true
        elseif C.HIGHWAY_PRIORITY[lnLow] then
          priority = C.HIGHWAY_PRIORITY[lnLow]
          isHighway = true
        end

        local spawnPoints = {}
        if type(lvl.spawnPoints) == "table" then
          for i = 1, #lvl.spawnPoints do
            local sp = lvl.spawnPoints[i]
            if type(sp) == "table" then
              local objName = trim(tostring(sp.objectname or ""))
              if objName ~= "" then
                local spTitle = resolveTranslatedText(sp.translationId or sp.title, prettifySlug(objName))
                if spTitle == "" then
                  spTitle = prettifySlug(objName)
                end
                spawnPoints[#spawnPoints + 1] = {
                  objectname = objName,
                  title = spTitle,
                }
              end
            end
          end
        end

        catalog[#catalog + 1] = {
          levelName = levelName,
          title = title,
          preview = normalizePreviewUrl(lvl.previews or lvl.preview),
          isHighway = isHighway,
          isShutoko = isShutoko,
          priority = priority,
          spawnPoints = spawnPoints,
        }
      end
    end
  end

  table.sort(catalog, function(a, b)
    if a.priority ~= b.priority then
      return a.priority < b.priority
    end
    return a.title:lower() < b.title:lower()
  end)

  return catalog
end

function M.startSolo(levelName, spawnPointName, starterModel)
  local lvl = trim(stripControlChars(tostring(levelName or "")))
  if lvl == "" or #lvl > 64 or not lvl:match("^[%w_%-]+$") then
    return { ok = false, error = "Mapa inválido." }
  end

  local starter = trim(stripControlChars(tostring(starterModel or "")))
  if starter ~= "" and (#starter > 64 or not starter:match("^[%w_%-]+$")) then
    return { ok = false, error = "Modelo de veículo inicial inválido." }
  end

  local sp = trim(stripControlChars(tostring(spawnPointName or ""))):sub(1, 96)
  local spArg = (sp ~= "" and sp or nil)

  local function applyStarterOnSuccess()
    if starter ~= "" and type(extensions) == "table" and extensions.nohesi_main then
      if type(extensions.nohesi_main.setStarterVehicleModel) == "function" then
        pcall(extensions.nohesi_main.setStarterVehicleModel, starter)
      end
    end
  end

  S.useVanillaMenu = false
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  S.pendingNavigateToPlay = true
  S.playNavRetries = 0
  S.playNavDelay = 0.05

  local fr = freeroam_freeroam or (type(extensions) == "table" and extensions.freeroam_freeroam or nil)
  if not fr and type(extensions) == "table" and type(extensions.load) == "function" then
    pcall(extensions.load, "freeroam_freeroam")
    fr = freeroam_freeroam or extensions.freeroam_freeroam
  end

  if fr and type(fr.startFreeroamByName) == "function" then
    local ok, res = pcall(fr.startFreeroamByName, lvl, spArg)
    if ok and res ~= false then
      applyStarterOnSuccess()
      logInfo("Starting solo freeroam: " .. lvl .. (spArg and (" @ " .. spArg) or ""))
      return { ok = true }
    end
    clearPendingPlayNav()
    local errMsg = (not ok) and tostring(res) or ("Não foi possível iniciar o mapa '" .. lvl .. "'.")
    logWarn("freeroam_freeroam.startFreeroamByName failed: " .. errMsg)
    return { ok = false, error = errMsg }
  end

  local cl = getCoreLevels()
  if cl and type(cl.startLevel) == "function" then
    local ok, res = pcall(cl.startLevel, "/levels/" .. lvl .. "/info.json")
    if ok and res ~= false then
      applyStarterOnSuccess()
      return { ok = true }
    end
    clearPendingPlayNav()
    local errMsg = (not ok) and tostring(res) or ("Não foi possível carregar o nível '" .. lvl .. "'.")
    return { ok = false, error = errMsg }
  end

  clearPendingPlayNav()
  return { ok = false, error = "Sistema de lançamento freeroam indisponível." }
end

-- ============================================================================
-- 4. Garagem Rápida (core_vehicles)
-- ============================================================================

function M.getVehicleCatalog(forceRefresh)
  if forceRefresh == true then
    S.vehicleCatalogCache = nil
  elseif type(S.vehicleCatalogCache) == "table" and #S.vehicleCatalogCache > 0 then
    return S.vehicleCatalogCache
  end

  local cv = getCoreVehicles()
  if not cv or type(cv.getModelList) ~= "function" then
    return {}
  end

  if forceRefresh == true and type(cv.clearCache) == "function" then
    pcall(cv.clearCache)
  end

  local ok, list = pcall(cv.getModelList, true)
  if not ok or type(list) ~= "table" or type(list.models) ~= "table" then
    return {}
  end

  local out = {}
  local seen = {}

  for mapKey, m in pairs(list.models) do
    if type(m) == "table" then
      local key = trim(tostring(m.key or mapKey or ""))
      local lk = key:lower()
      if key ~= "" and not seen[lk] and isDriveableVehicleModel(lk, m) then
        seen[lk] = true

        local name = trim(tostring(m.Name or key))
        local brand = trim(tostring(m.Brand or ""))
        local country = trim(tostring(m.Country or ""))
        local vehicleType = trim(type(m.Type) == "string" and m.Type or "")
        if vehicleType == "" then
          vehicleType = "Car"
        end
        local lowType = vehicleType:lower()

        local srcAgg = type(m.aggregates) == "table" and m.aggregates.Source or nil
        local isMod = (m.Source == "Mod")
          or (type(m.Source) == "string" and m.Source ~= "" and m.Source ~= "BeamNG - Official")
          or (type(srcAgg) == "table" and not srcAgg["BeamNG - Official"])
          or (m.modID ~= nil)
          or (lowType == "automation")
          or (lowType == "mod")

        local category = "other"
        if C.SPORT_KEYS[lk] then
          category = "sport"
        elseif (not C.NON_SPORT_KEYS[lk]) and isJapaneseVehicle(lk, brand:lower(), country:lower(), name:lower(), isMod == true) then
          category = "jdm"
        elseif lowType ~= "truck" and not C.NON_SPORT_KEYS[lk] and (lowType == "sports car" or lowType == "coupe" or hasSportBodyStyle(m)) then
          category = "sport"
        end

        out[#out + 1] = {
          key = key,
          name = name,
          brand = brand,
          country = country,
          type = vehicleType,
          preview = normalizePreviewUrl(m.preview),
          isMod = isMod == true,
          isHighwayPick = (C.HIGHWAY_PICKS[lk] == true),
          category = category,
          defaultPc = trim(tostring(m.default_pc or "")),
        }
      end
    end
  end

  table.sort(out, function(a, b)
    if a.isHighwayPick ~= b.isHighwayPick then
      return a.isHighwayPick
    end
    local la = (a.brand ~= "" and (a.brand .. " " .. a.name) or a.name):lower()
    local lb = (b.brand ~= "" and (b.brand .. " " .. b.name) or b.name):lower()
    if la ~= lb then
      return la < lb
    end
    return a.key:lower() < b.key:lower()
  end)

  if #out > 0 then
    S.vehicleCatalogCache = out
  end
  return out
end

local CONFIG_TYPE_MAP = {
  factory = "Factory",
  custom = "Custom",
  police = "Police",
  service = "Service",
  race = "Race",
  rally = "Rally",
  drift = "Drift",
  powerglow = "Powerglow",
  drag = "Drag",
  offroad = "Off-Road",
  ["off-road"] = "Off-Road",
  stunt = "Stunt",
  track = "Track",
}

local function extractPositiveInt(raw)
  local n = nil
  if type(raw) == "number" then
    n = raw
  elseif type(raw) == "string" then
    local s = trim(raw)
    if s ~= "" then
      n = tonumber(s) or tonumber(s:match("^(%d+%.?%d*)"))
    end
  end
  if isFinite(n) and n > 0 then
    return math.floor(n + 0.5)
  end
  return 0
end

local function extractSingleAggregateString(cfg, fieldKey)
  local agg = type(cfg) == "table" and type(cfg.aggregates) == "table" and cfg.aggregates[fieldKey] or nil
  if type(agg) == "string" then
    return trim(agg)
  end
  if type(agg) ~= "table" then
    return ""
  end

  local found = nil
  for k, v in pairs(agg) do
    if v then
      local candidate = nil
      if type(k) == "number" and type(v) == "string" then
        candidate = trim(v)
      elseif type(k) == "string" then
        candidate = trim(k)
      end
      if candidate and candidate ~= "" then
        if found ~= nil and found ~= candidate then
          return ""
        end
        found = candidate
      end
    end
  end
  return found or ""
end

local function extractConfigPower(cfg)
  if type(cfg) ~= "table" then
    return 0
  end

  -- Direct BeamNG v0.41 field (already mechanical BHP/HP)
  local p = extractPositiveInt(cfg.Power)
  if p > 0 then
    return p
  end
  p = extractPositiveInt(cfg.power)
  if p > 0 then
    return p
  end

  -- Fallback to cfg.aggregates.Power (number or { min, max } range)
  local agg = type(cfg.aggregates) == "table" and (cfg.aggregates.Power or cfg.aggregates.power) or nil
  if type(agg) == "table" then
    p = extractPositiveInt(agg.max)
    if p <= 0 then
      p = extractPositiveInt(agg.min)
    end
    if p > 0 then
      return p
    end
  elseif agg ~= nil then
    p = extractPositiveInt(agg)
    if p > 0 then
      return p
    end
  end

  -- Fallback to Performance Data.power.propulsionPowerCombined (Watts -> BHP)
  local perf = cfg["Performance Data"]
  if type(perf) == "table" and type(perf.power) == "table" then
    local watts = tonumber(perf.power.propulsionPowerCombined)
    if isFinite(watts) and watts > 0 then
      return math.floor((watts / 745.699872) + 0.5)
    end
  end

  return 0
end

local function extractConfigWeight(cfg)
  if type(cfg) ~= "table" then
    return 0
  end

  -- Direct BeamNG v0.41 field (kg)
  local w = extractPositiveInt(cfg.Weight)
  if w > 0 then
    return w
  end
  w = extractPositiveInt(cfg.weight)
  if w > 0 then
    return w
  end

  -- Fallback to Performance Data.weight (kg)
  local perf = cfg["Performance Data"]
  if type(perf) == "table" then
    w = extractPositiveInt(perf.weight)
    if w > 0 then
      return w
    end
  end

  -- Fallback to cfg.aggregates.Weight (number or { min, max } range)
  local agg = type(cfg.aggregates) == "table" and (cfg.aggregates.Weight or cfg.aggregates.weight) or nil
  if type(agg) == "table" then
    local mn = extractPositiveInt(agg.min)
    local mx = extractPositiveInt(agg.max)
    if mn > 0 and (mx <= 0 or mn == mx) then
      return mn
    elseif mx > 0 then
      return mx
    end
  elseif agg ~= nil then
    w = extractPositiveInt(agg)
    if w > 0 then
      return w
    end
  end

  return 0
end

local function normalizeConfigDrivetrain(cfg)
  if type(cfg) ~= "table" then
    return ""
  end

  local raw = ""
  if type(cfg.Drivetrain) == "string" then
    raw = trim(cfg.Drivetrain)
  elseif type(cfg.drivetrain) == "string" then
    raw = trim(cfg.drivetrain)
  end
  if raw == "" then
    raw = extractSingleAggregateString(cfg, "Drivetrain")
  end
  if raw == "" then
    return ""
  end

  local low = stripControlChars(raw):lower()
  if low == "awd" or low:find("awd", 1, true) or low:find("all%-wheel") or low:find("all wheel", 1, true) then
    return "AWD"
  elseif low == "4wd" or low == "4x4" or low:find("4wd", 1, true) or low:find("4x4", 1, true) or low:find("four%-wheel") or low:find("four wheel", 1, true) then
    return "4WD"
  elseif low == "rwd" or low:find("rwd", 1, true) or low:find("rear", 1, true) then
    return "RWD"
  elseif low == "fwd" or low:find("fwd", 1, true) or low:find("front", 1, true) then
    return "FWD"
  elseif low == "4x2" or low == "2wd" then
    local perf = cfg["Performance Data"]
    if type(perf) == "table" and type(perf.powertrainLayout) == "table" then
      local pf = tonumber(perf.powertrainLayout.poweredWheelsFront) or 0
      local pr = tonumber(perf.powertrainLayout.poweredWheelsRear) or 0
      if pf > 0 and pr <= 0 then
        return "FWD"
      end
    end
    return "RWD"
  elseif low:match("^%d+x%d+$") then
    return low
  end

  return ""
end

local function normalizeConfigTransmission(cfg)
  if type(cfg) ~= "table" then
    return ""
  end

  local raw = ""
  if type(cfg.Transmission) == "string" then
    raw = trim(cfg.Transmission)
  elseif type(cfg.transmission) == "string" then
    raw = trim(cfg.transmission)
  end
  if raw == "" then
    raw = extractSingleAggregateString(cfg, "Transmission")
  end

  local low = stripControlChars(raw):lower()
  if low ~= "" and low ~= "other" and low ~= "unknown" and low ~= "none" then
    if low == "dct" or low:find("dct", 1, true) or low:find("dual%-clutch") or low:find("dual clutch", 1, true) or low == "dsg" or low == "pdk" then
      return "DCT"
    elseif low == "cvt" or low:find("cvt", 1, true) or low:find("continuously variable", 1, true) then
      return "CVT"
    elseif low == "seq" or low:find("sequential", 1, true) then
      return "Seq"
    elseif low == "ev" or low:find("electric", 1, true) or low:find("single%-speed") or low:find("single speed", 1, true) or low:find("direct drive", 1, true) then
      return "EV"
    elseif low == "manual" or low == "mt" or low:find("manual", 1, true) or low:find("stick", 1, true) then
      return "Manual"
    elseif low == "auto" or low == "at" or low:find("auto", 1, true) then
      return "Auto"
    end
  end

  -- BeamNG v0.41 EV configs (e.g. e-Vivace, eSBR) use Transmission="Other" + Propulsion="Electric"
  local prop = ""
  if type(cfg.Propulsion) == "string" then
    prop = trim(cfg.Propulsion)
  elseif type(cfg.propulsion) == "string" then
    prop = trim(cfg.propulsion)
  end
  if prop == "" then
    prop = extractSingleAggregateString(cfg, "Propulsion")
  end
  if prop ~= "" and prop:lower():find("electric", 1, true) then
    return "EV"
  end

  return ""
end

local function normalizeConfigType(cfg)
  if type(cfg) ~= "table" then
    return ""
  end

  local raw = ""
  if type(cfg["Config Type"]) == "string" then
    raw = trim(cfg["Config Type"])
  elseif type(cfg.configType) == "string" then
    raw = trim(cfg.configType)
  end
  if raw == "" then
    raw = extractSingleAggregateString(cfg, "Config Type")
  end
  if raw == "" and cfg.Source == "Custom" then
    return "Custom"
  end
  if raw == "" then
    return ""
  end

  local clean = trim(stripControlChars(raw))
  if clean == "" then
    return ""
  end
  local low = clean:lower()
  if low == "unknown" or low == "none" or low == "other" then
    return ""
  end
  if CONFIG_TYPE_MAP[low] then
    return CONFIG_TYPE_MAP[low]
  end
  if #clean > 24 then
    clean = clean:sub(1, 24)
  end
  return clean:sub(1, 1):upper() .. clean:sub(2)
end

function M.getVehicleConfigs(modelKey)
  local key = trim(tostring(modelKey or ""))
  if key == "" then
    return {}
  end

  local cv = getCoreVehicles()
  if not cv or type(cv.getModel) ~= "function" then
    return {}
  end

  local ok, modelData = pcall(cv.getModel, key)
  if not ok or type(modelData) ~= "table" or type(modelData.configs) ~= "table" then
    return {}
  end

  local out = {}
  for cfgKey, cfg in pairs(modelData.configs) do
    if type(cfg) == "table" then
      local ck = trim(tostring(cfg.key or cfgKey or ""))
      if ck ~= "" then
        local cname = trim(tostring(cfg.Configuration or cfg.Name or ck))
        out[#out + 1] = {
          key = ck,
          name = cname,
          preview = normalizePreviewUrl(cfg.preview),
          isDefault = cfg.is_default_config == true,
          power = extractConfigPower(cfg),
          drivetrain = normalizeConfigDrivetrain(cfg),
          transmission = normalizeConfigTransmission(cfg),
          configType = normalizeConfigType(cfg),
          weight = extractConfigWeight(cfg),
        }
      end
    end
  end

  table.sort(out, function(a, b)
    if a.isDefault ~= b.isDefault then
      return a.isDefault
    end
    return a.name:lower() < b.name:lower()
  end)

  return out
end

local function resolveGarageSpawnPose()
  -- 1) Prefer nohesi_main active spawn zone transform (includes formation slot offset & map default)
  if type(extensions) == "table"
    and type(extensions.nohesi_main) == "table"
    and type(extensions.nohesi_main.getActiveSpawnTransform) == "function"
  then
    local okT, sPos, sRot = pcall(extensions.nohesi_main.getActiveSpawnTransform)
    if okT and sPos ~= nil then
      local resolvedRot = sRot
      if resolvedRot == nil and type(quat) == "function" then
        resolvedRot = quat(0, 0, 0, 1)
      end
      return sPos, resolvedRot
    end
  end

  -- 2) Fallback: resolve directly from scene SpawnSpheres so fresh BeamMP spawns never fall into (0, 0, 0) void
  if type(scenetree) ~= "table" or type(vec3) ~= "function" or type(quat) ~= "function" then
    return nil, nil
  end

  local function extractSpherePose(sp)
    if not sp then
      return nil, nil, 0
    end
    local okPos, rawPos = pcall(function() return sp:getPosition() end)
    if not okPos or not rawPos then
      return nil, nil, 0
    end
    local okV, basePos = pcall(vec3, rawPos)
    if not okV or not basePos then
      return nil, nil, 0
    end
    local okLen, len = pcall(function() return basePos:length() end)
    local posLen = (okLen and isFinite(len)) and len or 0

    local okRot, rawRot = pcall(function() return sp:getRotation() end)
    local baseRot = nil
    if okRot and rawRot then
      local okQ, q = pcall(quat, rawRot)
      if okQ and q then
        baseRot = q
      end
    end
    if not baseRot then
      baseRot = quat(0, 0, 0, 1)
    end
    return basePos, baseRot, posLen
  end

  local curLevel = ""
  if type(getCurrentLevelIdentifier) == "function" then
    local okLvl, lvl = pcall(getCurrentLevelIdentifier)
    if okLvl and type(lvl) == "string" then
      curLevel = lvl:lower()
    end
  end
  if curLevel == "" then
    curLevel = (getMissionFile():lower():match("^/?levels/([^/]+)/") or "")
  end

  local fallbackOriginPos, fallbackOriginRot = nil, nil
  if type(scenetree.findObject) == "function" then
    local preferredSpheres = (curLevel == "c1") and { "spawn_parking", "spawn_default" } or { "spawn_default" }
    for i = 1, #preferredSpheres do
      local okDef, defObj = pcall(scenetree.findObject, preferredSpheres[i])
      if okDef and defObj then
        local p, r, len = extractSpherePose(defObj)
        if p then
          local elevated = p + vec3(0, 0, 0.35)
          if len > 1.0 then
            return elevated, r
          end
          if not fallbackOriginPos then
            fallbackOriginPos, fallbackOriginRot = elevated, r
          end
        end
      end
    end
  end

  if type(scenetree.findClassObjects) == "function" and type(scenetree.findObject) == "function" then
    local okList, names = pcall(scenetree.findClassObjects, "SpawnSphere")
    if okList and type(names) == "table" then
      local garagePos, garageRot = nil, nil
      for i = 1, #names do
        local objName = names[i]
        if type(objName) == "string" and objName ~= "" then
          local okObj, sp = pcall(scenetree.findObject, objName)
          if okObj and sp then
            local p, r, len = extractSpherePose(sp)
            if p and len > 1.0 then
              local elevated = p + vec3(0, 0, 0.35)
              local lowName = objName:lower()
              if lowName == "spawn_garage" or lowName:find("garage", 1, true) then
                if not garagePos then
                  garagePos, garageRot = elevated, r
                end
              else
                return elevated, r
              end
            end
          end
        end
      end
      if garagePos then
        return garagePos, garageRot
      end
    end
  end

  if fallbackOriginPos then
    return fallbackOriginPos, fallbackOriginRot
  end
  return nil, nil
end

local function notifyStarterApplied()
  if type(extensions) == "table"
    and type(extensions.nohesi_main) == "table"
    and type(extensions.nohesi_main.markStarterApplied) == "function"
  then
    pcall(extensions.nohesi_main.markStarterApplied)
  end
end

function M.spawnVehicle(modelKey, configKey)
  local model = trim(tostring(modelKey or ""))
  if model == "" then
    return { ok = false, error = "Modelo de veículo inválido." }
  end

  local cv = getCoreVehicles()
  if not cv then
    return { ok = false, error = "core_vehicles indisponível." }
  end

  local cfg = trim(tostring(configKey or ""))
  local opts = {
    config = (cfg ~= "" and cfg or nil),
    keepOtherVehRotation = true,
  }

  local veh = (be and type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
  local canReplace = false
  local isWalking = false
  local walkPos, walkRot = nil, nil

  if veh then
    if isUnicycleVehicle(veh) then
      isWalking = true
      canReplace = false
      local okP, rawP = pcall(function() return veh:getPosition() end)
      local okR, rawR = pcall(function() return veh:getRotation() end)
      if okP and rawP and type(vec3) == "function" then
        walkPos = vec3(rawP) + vec3(0, 0, 0.35)
        if okR and rawR and type(quat) == "function" then
          walkRot = quat(rawR)
        end
      end
    else
      canReplace = true
      if type(MPVehicleGE) == "table" and type(MPVehicleGE.isOwn) == "function" then
        local okId, vehId = pcall(function() return veh:getID() end)
        if okId and vehId ~= nil then
          local okOwn, own = pcall(MPVehicleGE.isOwn, vehId)
          if okOwn and own == false then
            canReplace = false
          end
        end
      end
    end
  end

  if canReplace and type(cv.replaceVehicle) == "function" then
    local ok, res = pcall(cv.replaceVehicle, model, opts)
    if ok and res ~= false then
      notifyStarterApplied()
      return { ok = true }
    end
    local errMsg = (not ok) and tostring(res) or ("Não foi possível substituir pelo veículo '" .. model .. "'.")
    logWarn("core_vehicles.replaceVehicle failed: " .. errMsg)
    return { ok = false, error = errMsg }
  elseif type(cv.spawnNewVehicle) == "function" then
    if isWalking then
      local walkExt = gameplay_walk or (type(extensions) == "table" and extensions.gameplay_walk or nil)
      if walkExt and type(walkExt.setWalkingMode) == "function" then
        pcall(walkExt.setWalkingMode, false, nil, nil, true)
      end
      if walkPos ~= nil then
        opts.pos = walkPos
        if walkRot ~= nil then
          opts.rot = walkRot
          opts.keepOtherVehRotation = nil
        end
      else
        local sPos, sRot = resolveGarageSpawnPose()
        if sPos ~= nil then
          opts.pos = sPos
          if sRot ~= nil then
            opts.rot = sRot
            opts.keepOtherVehRotation = nil
          end
        end
      end
      opts.autoEnterVehicle = true
      logInfo("Garage spawnNewVehicle '" .. model .. "' exiting walking mode.")
    elseif not canReplace then
      local sPos, sRot = resolveGarageSpawnPose()
      if sPos ~= nil then
        opts.pos = sPos
        if sRot ~= nil then
          opts.rot = sRot
          opts.keepOtherVehRotation = nil
        end
        logInfo("Garage spawnNewVehicle '" .. model .. "' using resolved highway spawn pose.")
      end
      opts.autoEnterVehicle = true
    end
    local ok, res = pcall(cv.spawnNewVehicle, model, opts)
    if ok and res ~= false then
      notifyStarterApplied()
      return { ok = true }
    end
    local errMsg = (not ok) and tostring(res) or ("Não foi possível fazer spawn do veículo '" .. model .. "'.")
    logWarn("core_vehicles.spawnNewVehicle failed: " .. errMsg)
    return { ok = false, error = errMsg }
  end

  return { ok = false, error = "Função de spawn de veículo indisponível." }
end

-- ============================================================================
-- 5. Quick Car Actions
-- ============================================================================

function M.repairInPlace()
  local v = (be and type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
  if not v then
    return false
  end
  pcall(function() v:queueLuaCommand("obj:requestReset(RESET_PHYSICS)") end)
  pcall(function() v:resetBrokenFlexMesh() end)
  return true
end

function M.recoverToRoad()
  local spMod = spawn or (type(extensions) == "table" and extensions.spawn or nil)
  if spMod and type(spMod.teleportToLastRoad) == "function" then
    local ok = pcall(spMod.teleportToLastRoad)
    if ok then
      return true
    end
  end
  if type(resetGameplay) == "function" then
    pcall(resetGameplay, 0)
    return true
  end
  return false
end

function M.setLights(mode)
  local v = (be and type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
  if not v then
    return false
  end
  local raw = tonumber(mode)
  if not isFinite(raw) then
    return false
  end
  local m = math.floor(raw)
  if m < 0 then m = 0 elseif m > 2 then m = 2 end
  pcall(function() v:queueLuaCommand("electrics.setLightsState(" .. tostring(m) .. ")") end)
  return true
end

function M.toggleHazards()
  local v = (be and type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
  if not v then
    return false
  end
  pcall(function() v:queueLuaCommand("electrics.toggle_warn_signal()") end)
  return true
end

-- ============================================================================
-- 6. Ambiente & Hora (core_environment: 0.0 = 12:00, 0.5 = 00:00)
-- ============================================================================

function M.getEnvironmentState()
  local env = getCoreEnvironment()
  local t = 0.0
  local play = false

  if env and type(env.getTimeOfDay) == "function" then
    local ok, tod = pcall(env.getTimeOfDay)
    if ok and type(tod) == "table" then
      t = tonumber(tod.time) or 0.0
      play = (tod.play == true)
    end
  end

  local hour24 = math.floor((((t + 0.5) % 1.0) * 24.0) * 100 + 0.5) / 100
  return {
    hour24 = hour24,
    play = play,
    time = t,
  }
end

function M.applyEnvironmentPreset(presetId)
  local env = getCoreEnvironment()
  local preset = C.ENV_PRESETS[tostring(presetId or "")]
  if not env or not preset then
    return M.getEnvironmentState()
  end

  local stateTbl = {
    time = preset.time,
    play = preset.play,
    cloudCover = preset.cloudCover,
    fogDensity = preset.fogDensity,
  }

  if type(env.setState) == "function" then
    pcall(env.setState, stateTbl, 1.15)
  elseif type(env.setTimeOfDay) == "function" then
    pcall(env.setTimeOfDay, { time = preset.time, play = preset.play })
  end

  if type(env.setPrecipitation) == "function" then
    if presetId == "rain" then
      pcall(env.setPrecipitation, 1500)
    else
      pcall(env.setPrecipitation, 0)
    end
  end

  local targetHour24 = math.floor((((preset.time + 0.5) % 1.0) * 24.0) * 100 + 0.5) / 100
  return {
    hour24 = targetHour24,
    play = preset.play == true,
    time = preset.time,
  }
end

function M.setTimeHour(hour24, play)
  local env = getCoreEnvironment()
  if not env or type(env.setTimeOfDay) ~= "function" then
    return M.getEnvironmentState()
  end

  local h = tonumber(hour24)
  if not isFinite(h) then
    return M.getEnvironmentState()
  end
  local t = ((h / 24.0) - 0.5) % 1.0
  pcall(env.setTimeOfDay, { time = t, play = (play == true) })
  return M.getEnvironmentState()
end

-- ============================================================================
-- 7. Auto-Activate NoHesi HUD Layout & Combined Hub Snapshot
-- ============================================================================

function M.applyNoHesiLayout()
  S.userOverrodeHudLayout = false
  local applied = false

  -- ALWAYS trigger appContainer:loadLayoutByType first so Vue appLayoutsStore keeps usedLayoutKey synced
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    local ok = pcall(guihooks.trigger, "appContainer:loadLayoutByType", "nohesi")
    if ok then
      applied = true
    end
  end

  -- Fall back to ui_appLayouts.setUsedLayout ONLY if guihooks is unavailable
  if not applied and type(extensions) == "table" and extensions.ui_appLayouts then
    local layoutsExt = extensions.ui_appLayouts
    local targetFilename = nil
    if type(layoutsExt.getAvailableLayouts) == "function" then
      local okList, list = pcall(layoutsExt.getAvailableLayouts)
      if okList and type(list) == "table" then
        for i = 1, #list do
          local lay = list[i]
          if type(lay) == "table" and (lay.type == "nohesi" or (type(lay.filename) == "string" and lay.filename:lower():find("nohesi", 1, true))) then
            targetFilename = lay.filename
            break
          end
        end
      end
    end

    if type(layoutsExt.setUsedLayout) == "function" then
      local ok, res = pcall(layoutsExt.setUsedLayout, targetFilename or "nohesi")
      if ok and res ~= nil then
        applied = true
      else
        local ok2, res2 = pcall(layoutsExt.setUsedLayout, "nohesi")
        if ok2 and res2 ~= nil then
          applied = true
        end
      end
    end
  end

  return applied
end

function M.getHubSnapshot()
  local nohesiData = {}
  if type(extensions) == "table" and type(extensions.nohesi_main) == "table" then
    if type(extensions.nohesi_main.getHudSnapshot) == "function" then
      local ok, snap = pcall(extensions.nohesi_main.getHudSnapshot)
      if ok and type(snap) == "table" then
        nohesiData = snap
      end
    elseif type(extensions.nohesi_main.getState) == "function" then
      local ok, st = pcall(extensions.nohesi_main.getState)
      if ok and type(st) == "table" then
        nohesiData = st
      end
    end
  end

  local mission = getMissionFile()
  return {
    inMission = (mission ~= ""),
    mission = mission,
    nohesi = nohesiData,
    env = M.getEnvironmentState(),
    beammp = M.getBeamMPStatus(),
  }
end

-- ============================================================================
-- 7. Native NoHesi Options Backend (Real BeamNG v0.41 settings API)
-- ============================================================================

local UPSCALING_LEGACY_MAP = {
  performance = 0.588,
  balanced = 0.667,
  quality = 0.75,
}

local OPTION_SCHEMAS = {
  GraphicDisplayDriver = { kind = "display" },
  GraphicDisplayModes = { kind = "enum", values = { Fullscreen = true, Borderless = true, Window = true } },
  GraphicDisplayResolutions = { kind = "resolution" },
  GraphicDisplayRefreshRates = { kind = "number", min = 24, max = 500, int = true },
  vsync = { kind = "boolean" },
  FPSLimiter = { kind = "number", min = 20, max = 500, int = true },
  FPSLimiterEnabled = { kind = "boolean" },
  GraphicOverallQuality = { kind = "enum", values = { Lowest = true, Low = true, Normal = true, High = true, Ultra = true, Custom = true } },
  GraphicAntialiasType = { kind = "enum", values = { off = true, none = true, fxaa = true, smaa = true, taa = true, fsr3 = true, dlss = true, xess = true } },
  GraphicUpscalingQuality = { kind = "upscaling", min = 0.3, max = 1.0 },
  GraphicUpscalingSharpness = { kind = "number", min = 0.0, max = 1.0 },
  GraphicMeshQuality = { kind = "enum", values = { Lowest = true, Low = true, Normal = true, High = true } },
  GraphicTextureQuality = { kind = "enum", values = { Lowest = true, Low = true, Normal = true, High = true } },
  GraphicLightingQuality = { kind = "enum", values = { Lowest = true, Low = true, Normal = true, High = true } },
  GraphicShadowsQuality = { kind = "enum", values = { Disabled = true, Lowest = true, Partial = true, All = true } },
  GraphicDynReflectionQuality = { kind = "enum", values = { Disabled = true, Low = true, Medium = true, High = true } },
  GraphicGrassDensity = { kind = "number", min = 0.0, max = 1.0 },
  PostFXSSAOGeneralEnabled = { kind = "boolean" },
  PostFXSSAOGeneralQuality = { kind = "enum", values = { Off = true, Low = true, Normal = true, High = true } },
  PostFXMotionBlurEnabled = { kind = "boolean" },
  PostFXDOFGeneralEnabled = { kind = "boolean" },
  AudioMasterVol = { kind = "number", min = 0.0, max = 1.5 },
  AudioPowerVol = { kind = "number", min = 0.0, max = 1.5 },
  AudioForcedInductionVol = { kind = "number", min = 0.0, max = 1.5 },
  AudioEnvironmentVol = { kind = "number", min = 0.0, max = 1.5 },
  AudioUiVol = { kind = "number", min = 0.0, max = 1.5 },
  AudioMusicVol = { kind = "number", min = 0.0, max = 1.5 },
  AudioCollisionVol = { kind = "number", min = 0.0, max = 1.5 },
  AudioEnableStereoHeadphones = { kind = "boolean" },
  uiUnitLength = { kind = "enum", values = { metric = true, imperial = true } },
  defaultGearboxBehavior = { kind = "enum", values = { arcade = true, realistic = true } },
  absBehavior = { kind = "enum", values = { realistic = true, arcade = true, off = true } },
  escBehavior = { kind = "enum", values = { realistic = true, arcade = true, off = true } },
  smartRecovery = { kind = "boolean" },
  showMissionMarkers = { kind = "boolean" },
  enableDragRaceInFreeroam = { kind = "boolean" },
  enableDriftInFreeroam = { kind = "boolean" },
  enableGasStationsInFreeroam = { kind = "boolean" },
  minimapMode = { kind = "enum", values = { circle = true, rect = true, square = true, off = true, north = true, rotated = true, dynamic = true, static = true } },
}

local VULKAN_BLOCKED_OPTION_KEYS = {
  GraphicAntialiasType = true,
  GraphicUpscalingQuality = true,
  GraphicShadowsQuality = true,
  GraphicMeshQuality = true,
}

local function extractGraphicModes(optKey)
  local list = {}
  local gfx = (type(extensions) == "table" and extensions.core_settings_graphic) or core_settings_graphic
  if type(gfx) == "table" and type(gfx.buildOptionHelpers) == "function" then
    local ok, opts = pcall(gfx.buildOptionHelpers)
    if ok and type(opts) == "table" and type(opts[optKey]) == "table" and type(opts[optKey].getModes) == "function" then
      local okM, modes = pcall(opts[optKey].getModes)
      if okM and type(modes) == "table" and type(modes.keys) == "table" then
        for i = 1, #modes.keys do
          local k = modes.keys[i]
          local v = (type(modes.values) == "table" and modes.values[i]) or tostring(k)
          list[#list + 1] = { key = tostring(k), label = tostring(v) }
        end
      end
    end
  end
  return list
end

local function parseValidDisplayDriver(raw)
  local s = trim(stripControlChars(tostring(raw or "")))
  if s == "" or #s > 128 then
    return nil
  end
  local liveDisplays = extractGraphicModes("GraphicDisplayDriver")
  if #liveDisplays > 0 then
    for i = 1, #liveDisplays do
      if liveDisplays[i].key == s then
        return liveDisplays[i].key
      end
    end
    local sNorm = s:gsub("\\", "/"):lower()
    for i = 1, #liveDisplays do
      if liveDisplays[i].key:gsub("\\", "/"):lower() == sNorm then
        return liveDisplays[i].key
      end
    end
    return nil
  end
  if s:match("^[%w%._/\\%-%s%(%)%,%:]+$") then
    return s
  end
  return nil
end

local function parseValidResolution(raw)
  local s = trim(stripControlChars(tostring(raw or "")))
  local wStr, hStr = s:match("^(%d+)%s+(%d+)$")
  if not wStr or not hStr then
    return nil
  end
  local w = tonumber(wStr)
  local h = tonumber(hStr)
  if not isFinite(w) or not isFinite(h) or w < 640 or w > 15360 or h < 480 or h > 8640 then
    return nil
  end
  return string.format("%d %d", math.floor(w), math.floor(h))
end

local function normalizeUpscalingValue(raw, fallback)
  if type(raw) == "string" then
    local mapped = UPSCALING_LEGACY_MAP[trim(raw):lower()]
    if mapped then
      return mapped
    end
  end
  local n = tonumber(raw)
  if isFinite(n) and n >= 0.3 and n <= 1.0 then
    return n
  end
  return fallback
end

local function validateOptionValue(key, rawValue)
  local schema = OPTION_SCHEMAS[key]
  if not schema then
    return false, nil, "Definição não permitida: " .. tostring(key)
  end

  if schema.kind == "boolean" then
    if type(rawValue) ~= "boolean" then
      return false, nil, "Valor booleano inválido para " .. key
    end
    return true, rawValue, nil
  elseif schema.kind == "enum" then
    if type(rawValue) ~= "string" then
      return false, nil, "Valor inválido para " .. key
    end
    local clean = trim(stripControlChars(rawValue))
    if not schema.values[clean] then
      return false, nil, "Valor não suportado para " .. key .. ": " .. clean
    end
    return true, clean, nil
  elseif schema.kind == "number" then
    local n = tonumber(rawValue)
    if not isFinite(n) or n < schema.min or n > schema.max then
      return false, nil, "Valor numérico fora dos limites para " .. key
    end
    if schema.int then
      n = math.floor(n + 0.5)
    end
    return true, n, nil
  elseif schema.kind == "upscaling" then
    local n = normalizeUpscalingValue(rawValue, nil)
    if not isFinite(n) then
      return false, nil, "Qualidade de upscaling inválida (esperado 0.588 / 0.667 / 0.75)"
    end
    return true, n, nil
  elseif schema.kind == "resolution" then
    local res = parseValidResolution(rawValue)
    if not res then
      return false, nil, "Resolução inválida (formato esperado: '1920 1080')"
    end
    return true, res, nil
  elseif schema.kind == "display" then
    local disp = parseValidDisplayDriver(rawValue)
    if not disp then
      return false, nil, "Identificador de monitor inválido"
    end
    return true, disp, nil
  end

  return false, nil, "Esquema desconhecido para " .. key
end

local function safeGetSetting(key, fallback)
  if type(settings) == "table" and type(settings.getValue) == "function" then
    local ok, val = pcall(settings.getValue, key)
    if ok and val ~= nil then
      return val
    end
  end
  return fallback
end

local function safeGetFiniteNumberSetting(key, fallback, minVal, maxVal)
  local n = tonumber(safeGetSetting(key, fallback))
  if not isFinite(n) then
    return fallback
  end
  if minVal and n < minVal then n = minVal end
  if maxVal and n > maxVal then n = maxVal end
  return n
end

function M.getOptionsSnapshot()
  local displays = extractGraphicModes("GraphicDisplayDriver")
  local resolutions = extractGraphicModes("GraphicDisplayResolutions")
  local refreshRates = extractGraphicModes("GraphicDisplayRefreshRates")

  local rawShadows = tostring(safeGetSetting("GraphicShadowsQuality", "Partial"))
  if rawShadows == "None" then rawShadows = "Disabled" end

  local rawRefl = tostring(safeGetSetting("GraphicDynReflectionQuality", "Low"))
  if rawRefl == "Off" then rawRefl = "Disabled" end

  local rawDisplay = tostring(safeGetSetting("GraphicDisplayDriver", ""))
  if rawDisplay ~= "" and #displays > 0 then
    local matchedKey = nil
    for i = 1, #displays do
      if displays[i].key == rawDisplay then
        matchedKey = displays[i].key
        break
      end
    end
    if not matchedKey then
      local rawNorm = rawDisplay:gsub("\\", "/"):lower()
      for i = 1, #displays do
        if displays[i].key:gsub("\\", "/"):lower() == rawNorm then
          matchedKey = displays[i].key
          break
        end
      end
    end
    if matchedKey then
      rawDisplay = matchedKey
    end
  elseif rawDisplay == "" and #displays > 0 then
    rawDisplay = displays[1].key
  end

  local values = {
    GraphicDisplayDriver = rawDisplay,
    GraphicDisplayModes = tostring(safeGetSetting("GraphicDisplayModes", "Fullscreen")),
    GraphicDisplayResolutions = tostring(safeGetSetting("GraphicDisplayResolutions", "1920 1080")),
    GraphicDisplayRefreshRates = tostring(safeGetSetting("GraphicDisplayRefreshRates", "60")),
    vsync = safeGetSetting("vsync", false) == true,
    FPSLimiterEnabled = safeGetSetting("FPSLimiterEnabled", false) == true,
    FPSLimiter = safeGetFiniteNumberSetting("FPSLimiter", 120, 20, 500),
    GraphicOverallQuality = tostring(safeGetSetting("GraphicOverallQuality", "Custom")),
    GraphicAntialiasType = tostring(safeGetSetting("GraphicAntialiasType", "smaa")),
    GraphicUpscalingQuality = normalizeUpscalingValue(safeGetSetting("GraphicUpscalingQuality", 0.667), 0.667),
    GraphicMeshQuality = tostring(safeGetSetting("GraphicMeshQuality", "Normal")),
    GraphicTextureQuality = tostring(safeGetSetting("GraphicTextureQuality", "Normal")),
    GraphicLightingQuality = tostring(safeGetSetting("GraphicLightingQuality", "Normal")),
    GraphicShadowsQuality = rawShadows,
    GraphicDynReflectionQuality = rawRefl,
    GraphicGrassDensity = safeGetFiniteNumberSetting("GraphicGrassDensity", 0.5, 0.0, 1.0),
    PostFXSSAOGeneralEnabled = safeGetSetting("PostFXSSAOGeneralEnabled", false) == true,
    PostFXMotionBlurEnabled = safeGetSetting("PostFXMotionBlurEnabled", false) == true,
    AudioMasterVol = safeGetFiniteNumberSetting("AudioMasterVol", 1.0, 0.0, 1.5),
    AudioPowerVol = safeGetFiniteNumberSetting("AudioPowerVol", 0.85, 0.0, 1.5),
    AudioForcedInductionVol = safeGetFiniteNumberSetting("AudioForcedInductionVol", 0.85, 0.0, 1.5),
    AudioEnvironmentVol = safeGetFiniteNumberSetting("AudioEnvironmentVol", 0.8, 0.0, 1.5),
    AudioUiVol = safeGetFiniteNumberSetting("AudioUiVol", 0.8, 0.0, 1.5),
    AudioMusicVol = safeGetFiniteNumberSetting("AudioMusicVol", 0.6, 0.0, 1.5),
    AudioCollisionVol = safeGetFiniteNumberSetting("AudioCollisionVol", 0.85, 0.0, 1.5),
    AudioEnableStereoHeadphones = safeGetSetting("AudioEnableStereoHeadphones", false) == true,
    uiUnitLength = tostring(safeGetSetting("uiUnitLength", "metric")),
    defaultGearboxBehavior = tostring(safeGetSetting("defaultGearboxBehavior", "arcade")),
    absBehavior = tostring(safeGetSetting("absBehavior", "realistic")),
    escBehavior = tostring(safeGetSetting("escBehavior", "realistic")),
    smartRecovery = safeGetSetting("smartRecovery", true) == true,
    showMissionMarkers = safeGetSetting("showMissionMarkers", true) == true,
    enableDragRaceInFreeroam = safeGetSetting("enableDragRaceInFreeroam", true) == true,
    enableDriftInFreeroam = safeGetSetting("enableDriftInFreeroam", true) == true,
    enableGasStationsInFreeroam = safeGetSetting("enableGasStationsInFreeroam", true) == true,
    minimapMode = tostring(safeGetSetting("minimapMode", "circle")),
  }

  local perfData = {}
  if type(extensions) == "table" and type(extensions.nohesi_main) == "table" and type(extensions.nohesi_main.getHudSnapshot) == "function" then
    local okSnap, snap = pcall(extensions.nohesi_main.getHudSnapshot)
    if okSnap and type(snap) == "table" and type(snap.perf) == "table" then
      perfData = snap.perf
    end
  end
  local activeProfile = perfData.perfProfile or perfData.profile or "auto"
  perfData.perfProfile = activeProfile
  perfData.profile = activeProfile

  return {
    inMission = isInMission(),
    values = values,
    displays = displays,
    resolutions = resolutions,
    refreshRates = refreshRates,
    perf = perfData,
    beammp = M.getBeamMPStatus(),
  }
end

function M.setOptionValue(key, value)
  local k = trim(stripControlChars(tostring(key or "")))
  local valid, normalizedVal, valErr = validateOptionValue(k, value)
  if not valid then
    return { ok = false, error = valErr }
  end
  if isInMission() and VULKAN_BLOCKED_OPTION_KEYS[k] and isVulkanActive() then
    return {
      ok = false,
      error = "Em Vulkan, altera esta definição no Menu Principal para evitar crash na GPU.",
    }
  end
  if type(settings) ~= "table" or type(settings.setValue) ~= "function" then
    return { ok = false, error = "API settings indisponível." }
  end
  local ok, err = pcall(settings.setValue, k, normalizedVal)
  if not ok then
    return { ok = false, error = tostring(err) }
  end
  if type(settings.save) == "function" then
    pcall(settings.save)
  end
  return { ok = true, key = k, value = normalizedVal }
end

function M.applyDisplaySettings(mode, resolution, refreshRate, vsync, displayDriver)
  if type(settings) ~= "table" then
    return { ok = false, error = "API settings indisponível." }
  end
  local state = {}
  local hasAny = false

  if displayDriver ~= nil and trim(tostring(displayDriver)) ~= "" then
    local okD, valD, errD = validateOptionValue("GraphicDisplayDriver", displayDriver)
    if not okD then
      return { ok = false, error = errD }
    end
    state.GraphicDisplayDriver = valD
    hasAny = true
  end

  if mode ~= nil and trim(tostring(mode)) ~= "" then
    local okM, valM, errM = validateOptionValue("GraphicDisplayModes", mode)
    if not okM then
      return { ok = false, error = errM }
    end
    state.GraphicDisplayModes = valM
    hasAny = true
  end

  if resolution ~= nil and trim(tostring(resolution)) ~= "" then
    local okR, valR, errR = validateOptionValue("GraphicDisplayResolutions", resolution)
    if not okR then
      return { ok = false, error = errR }
    end
    state.GraphicDisplayResolutions = valR
    hasAny = true
  end

  if refreshRate ~= nil and trim(tostring(refreshRate)) ~= "" then
    local okF, valF, errF = validateOptionValue("GraphicDisplayRefreshRates", refreshRate)
    if not okF then
      return { ok = false, error = errF }
    end
    state.GraphicDisplayRefreshRates = valF
    hasAny = true
  end

  if vsync ~= nil then
    if type(vsync) ~= "boolean" then
      return { ok = false, error = "Valor vsync inválido." }
    end
    state.vsync = vsync
    hasAny = true
  end

  if not hasAny then
    return { ok = false, error = "Nenhuma definição de ecrã válida fornecida." }
  end

  if type(settings.setState) == "function" then
    local ok, err = pcall(settings.setState, state)
    if not ok then
      return { ok = false, error = tostring(err) }
    end
  else
    for k, v in pairs(state) do
      pcall(settings.setValue, k, v)
    end
  end
  if type(settings.save) == "function" then
    pcall(settings.save)
  end
  return { ok = true }
end

-- ============================================================================
-- 8. Native NoHesi OS Actions inside BeamNG Radial Menu (core_quickAccess)
-- ============================================================================

local function registerNoHesiRadialEntries()
  if S.radialRegistered then
    return
  end
  local qa = (type(extensions) == "table" and extensions.core_quickAccess) or core_quickAccess
  if type(qa) ~= "table" or type(qa.addEntry) ~= "function" then
    return
  end

  local okRoot = pcall(qa.addEntry, {
    level = "/root/sandbox/",
    title = "NoHesi OS",
    icon = "AIRace",
    ["goto"] = "/nohesi/",
    desc = "Atalhos rápidos do NoHesi OS (Hub, Opções, Tráfego, Ambiente)",
    uniqueID = "nohesi_radial_root",
  })

  if okRoot then
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Abrir NoHesi OS (F9)",
      icon = "AIRace",
      uniqueID = "nohesi_radial_hub",
      onSelect = function()
        if qa.setEnabled then pcall(qa.setEnabled, false) end
        M.openHub()
        return {}
      end,
    })
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Opções NoHesi",
      icon = "cog",
      uniqueID = "nohesi_radial_options",
      onSelect = function()
        if qa.setEnabled then pcall(qa.setEnabled, false) end
        M.openOptions()
        return {}
      end,
    })
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Carro da Sala",
      icon = "carChase01",
      uniqueID = "nohesi_radial_starter_car",
      onSelect = function()
        if extensions.nohesi_main and type(extensions.nohesi_main.respawnStarterCar) == "function" then
          pcall(extensions.nohesi_main.respawnStarterCar)
        end
        return { "hide" }
      end,
    })
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Gerar Tráfego IA",
      icon = "traffic",
      uniqueID = "nohesi_radial_spawn_traffic",
      onSelect = function()
        if extensions.nohesi_main and type(extensions.nohesi_main.spawnTraffic) == "function" then
          pcall(extensions.nohesi_main.spawnTraffic)
        end
        return { "hide" }
      end,
    })
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Limpar Tráfego",
      icon = "trashBin1",
      uniqueID = "nohesi_radial_clear_traffic",
      onSelect = function()
        if extensions.nohesi_main and type(extensions.nohesi_main.clearTraffic) == "function" then
          pcall(extensions.nohesi_main.clearTraffic)
        end
        return { "hide" }
      end,
    })
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Noite (Meia-Noite)",
      icon = "moon",
      uniqueID = "nohesi_radial_env_midnight",
      onSelect = function()
        M.applyEnvironmentPreset("midnight")
        return { "hide" }
      end,
    })
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Pôr do Sol",
      icon = "sunset",
      uniqueID = "nohesi_radial_env_sunset",
      onSelect = function()
        M.applyEnvironmentPreset("sunset")
        return { "hide" }
      end,
    })
    pcall(qa.addEntry, {
      level = "/nohesi/",
      title = "Dia Limpo",
      icon = "sun",
      uniqueID = "nohesi_radial_env_day",
      onSelect = function()
        M.applyEnvironmentPreset("day")
        return { "hide" }
      end,
    })
    S.radialRegistered = true
    logInfo("Registered NoHesi OS quick entries in BeamNG Radial Menu.")
  end
end

-- ============================================================================
-- Lifecycle Hooks (Router, Mission, GameState & Deferred Update Loop)
-- ============================================================================

function M.onAfterRouteChange(entry)
  if type(entry) ~= "table" then
    return
  end

  local toName = ""
  if type(entry.resolved) == "table" and type(entry.resolved.name) == "string" then
    toName = entry.resolved.name
  elseif type(entry.name) == "string" then
    toName = entry.name
  end

  local fromName = ""
  if type(entry.fromRoute) == "table" and type(entry.fromRoute.name) == "string" then
    fromName = entry.fromRoute.name
  elseif type(entry.origin) == "table" and type(entry.origin.route) == "string" then
    fromName = entry.origin.route
  end

  if toName == "nohesiMain" then
    S.useVanillaMenu = false
    S.allowVanillaOptions = false
    S.pendingRedirectToMain = false
    S.redirectRetries = 0
    S.redirectDelay = 0
    return
  end

  if toName == "nohesiOS" or toName == "play" or toName == "pause" then
    S.allowVanillaOptions = false
    if toName ~= "pause" then
      clearPendingPlayNav()
    end
  end

  if toName == "menu" then
    if fromName == "nohesiMain" then
      -- Infinite-loop guard: stay on vanilla menu when leaving nohesiMain intentionally
      S.useVanillaMenu = true
      S.pendingRedirectToMain = false
      S.redirectRetries = 0
      S.redirectDelay = 0
    elseif M.shouldAutoOpenNoHesiMain() then
      S.pendingRedirectToMain = true
      S.redirectRetries = 0
      S.redirectDelay = 0
    end
  elseif toName ~= "" then
    S.pendingRedirectToMain = false
    S.redirectRetries = 0
    S.redirectDelay = 0
  end
end

function M.onGameStateUpdate(gs)
  if isInMission()
    and type(gs) == "table"
    and (gs.appLayout == "freeroam" or gs.appLayout == "beammp")
    and not S.userOverrodeHudLayout
  then
    S.pendingHudReapply = true
    S.hudReapplyDelay = 0.15
  end
end

function M.onClientStartMission()
  S.useVanillaMenu = false
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  S.userOverrodeHudLayout = false

  if S.vueRoutesReady then
    setPauseRoute("nohesiOS")
  end
end

local function invalidateVehicleCatalog(clearCoreCache)
  S.vehicleCatalogCache = nil
  if clearCoreCache then
    local cv = getCoreVehicles()
    if cv and type(cv.clearCache) == "function" then
      pcall(cv.clearCache)
    end
  end
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiVehicleCatalogInvalidated", {})
  end
end

function M.onModActivated()
  invalidateVehicleCatalog(true)
end

function M.onModDeactivated()
  invalidateVehicleCatalog(true)
end

function M.onClientEndMission()
  invalidateVehicleCatalog(false)
  clearMissionPauseRoute()
  clearPendingPlayNav()
  S.pendingHudReapply = false
  S.hudReapplyDelay = 0
end

function M.onLoadingScreenFadeout()
  if isInMission() then
    if S.vueRoutesReady then
      setPauseRoute("nohesiOS")
    end
    ensureGameplayRoute()
  end
end

function M.onWorldReadyState(readyState)
  if readyState == 2 then
    S.useVanillaMenu = false
    S.pendingRedirectToMain = false
    S.redirectRetries = 0
    S.redirectDelay = 0
    S.userOverrodeHudLayout = false

    if S.vueRoutesReady then
      setPauseRoute("nohesiOS")
    end
    ensureGameplayRoute()
    registerNoHesiRadialEntries()
  elseif readyState == 0 then
    clearMissionPauseRoute()
    clearPendingPlayNav()
    S.pendingHudReapply = false
    S.hudReapplyDelay = 0
  end
end

function M.onUpdate(dtReal)
  local dt = (type(dtReal) == "number" and dtReal > 0) and math.min(dtReal, 0.25) or 0

  -- 0. Lazy radial menu registration once core_quickAccess is already loaded (avoids slow boot load)
  if S.pendingRadialRegister and not S.radialRegistered then
    local qa = (type(extensions) == "table" and rawget(extensions, "core_quickAccess")) or rawget(_G, "core_quickAccess")
    if type(qa) == "table" and type(qa.addEntry) == "function" then
      S.pendingRadialRegister = false
      registerNoHesiRadialEntries()
    end
  end

  -- 1. Deferred redirect to "nohesiMain" (race-free cooperative handoff + bounded poll retries)
  if S.pendingRedirectToMain then
    if S.redirectDelay > 0 then
      S.redirectDelay = math.max(0, S.redirectDelay - dt)
    elseif S.vueRoutesReady
      and type(extensions) == "table"
      and extensions.ui_router_routeManager
      and type(extensions.ui_router_routeManager.getRoute) == "function"
    then
      local okRoute, routeDef = pcall(extensions.ui_router_routeManager.getRoute, "nohesiMain")
      if okRoute and routeDef ~= nil then
        if getCurrentRouteName() == "menu" and M.shouldAutoOpenNoHesiMain() then
          if extensions.ui_router and type(extensions.ui_router.navigate) == "function" then
            local okNav, res = pcall(extensions.ui_router.navigate, "nohesiMain", {})
            if okNav
              and type(res) == "table"
              and res.result == false
              and res.reason == "active_navigation_not_cancellable"
              and S.redirectRetries < 12
            then
              S.redirectRetries = S.redirectRetries + 1
              S.redirectDelay = 0.15
              S.pendingRedirectToMain = true
            else
              S.pendingRedirectToMain = false
              S.redirectRetries = 0
              S.redirectDelay = 0
            end
          else
            S.pendingRedirectToMain = false
            S.redirectRetries = 0
            S.redirectDelay = 0
          end
        else
          S.pendingRedirectToMain = false
          S.redirectRetries = 0
          S.redirectDelay = 0
        end
      else
        S.redirectRetries = S.redirectRetries + 1
        if S.redirectRetries >= 24 then
          S.pendingRedirectToMain = false
          S.redirectRetries = 0
          S.redirectDelay = 0
          logWarn("Aborted pendingRedirectToMain after 24 polls (nohesiMain route unavailable).")
        else
          S.redirectDelay = 0.25
        end
      end
    else
      S.redirectRetries = S.redirectRetries + 1
      if S.redirectRetries >= 24 then
        S.pendingRedirectToMain = false
        S.redirectRetries = 0
        S.redirectDelay = 0
      else
        S.redirectDelay = 0.25
      end
    end
  end

  -- 2. Deferred HUD layout re-apply after GameStateUpdate ("freeroam" / "beammp")
  if S.pendingHudReapply then
    if S.hudReapplyDelay > 0 then
      S.hudReapplyDelay = math.max(0, S.hudReapplyDelay - dt)
    else
      S.pendingHudReapply = false
      if isInMission() and not S.userOverrodeHudLayout then
        M.applyNoHesiLayout()
      end
    end
  end

  -- 3. Deferred transition to "play" while in-mission (prevents router staying stuck on menu routes)
  if S.pendingNavigateToPlay then
    if isInMission() and S.vueRoutesReady then
      if S.playNavDelay > 0 then
        S.playNavDelay = math.max(0, S.playNavDelay - dt)
      else
        local route = getCurrentRouteName()
        if route == "play" or route == "nohesiOS" then
          clearPendingPlayNav()
        elseif isStuckMenuRoute(route) then
          if S.playNavRetries < 16
            and type(extensions) == "table"
            and extensions.ui_router
            and type(extensions.ui_router.navigate) == "function"
          then
            local okNav, res = pcall(extensions.ui_router.navigate, "play", {})
            local afterRoute = getCurrentRouteName()
            if okNav and not (type(res) == "table" and res.result == false) and afterRoute == "play" then
              clearPendingPlayNav()
            else
              S.playNavRetries = S.playNavRetries + 1
              if S.playNavRetries >= 16 then
                clearPendingPlayNav()
              else
                S.playNavDelay = 0.15
                S.pendingNavigateToPlay = true
              end
            end
          else
            clearPendingPlayNav()
          end
        else
          clearPendingPlayNav()
        end
      end
    end
  end
end

function M.onExtensionLoaded()
  -- Defer core_quickAccess radial registration & last-server disk read so boot stays < 2ms
  local qaAlreadyLoaded = (type(extensions) == "table" and rawget(extensions, "core_quickAccess") ~= nil)
    or rawget(_G, "core_quickAccess") ~= nil
  if qaAlreadyLoaded then
    registerNoHesiRadialEntries()
  else
    S.pendingRadialRegister = true
  end

  -- Support hot Lua reload (Ctrl+L) while Vue routes are already registered without forcing lazy module loads
  local rm = (type(extensions) == "table") and rawget(extensions, "ui_router_routeManager") or nil
  if type(rm) == "table" and type(rm.RuntimeRoutes) == "table" and rm.RuntimeRoutes["nohesiMain"] ~= nil then
    S.vueRoutesReady = true
    if isInMission() then
      setPauseRoute("nohesiOS")
    end
  end
  logInfo("NoHesi OS v4.3.0 GE Lua backend loaded.")
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiOsReady", {
      shouldAutoOpen = M.shouldAutoOpenNoHesiMain(),
    })
  end
end

function M.onExtensionUnloaded()
  clearMissionPauseRoute()
  S.pendingRedirectToMain = false
  S.pendingRadialRegister = false
  clearPendingPlayNav()
  S.pendingHudReapply = false
  logInfo("NoHesi OS v4.3.0 GE Lua backend unloaded.")
end

return M
