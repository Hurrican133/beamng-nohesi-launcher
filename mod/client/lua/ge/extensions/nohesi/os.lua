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
    estr34 = true,
    n300zx = true,
    rx7 = true,
    rla_miata = true,
    estjza80 = true,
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
  EURO_KEYS = {
    etkc = true,
    etk800 = true,
    etki = true,
    scintilla = true,
    bolide = true,
    vivace = true,
    tograc = true,
    m135i = true,
    e90sca = true,
    g90bbn = true,
    f90bbn = true,
    g87st = true,
    rs5b9law = true,
    rs4b9 = true,
    a6c7 = true,
    r8 = true,
    rs6c8 = true,
    rs6c7 = true,
    a8 = true,
    rs322 = true,
    tt8s = true,
    rs7_ae = true,
    audirsetrongt = true,
    rxx_a8 = true,
  },
  EURO_BRANDS = {
    audi = true,
    bmw = true,
    mercedes = true,
    mercedesbenz = true,
    amg = true,
    porsche = true,
    volkswagen = true,
    vw = true,
    opel = true,
    alpina = true,
    brabus = true,
    ruf = true,
    etk = true,
    ferrari = true,
    lamborghini = true,
    mclaren = true,
    astonmartin = true,
    maserati = true,
    alfaromeo = true,
    pagani = true,
    bugatti = true,
    volvo = true,
    polestar = true,
    koenigsegg = true,
    peugeot = true,
    renault = true,
    cupra = true,
    skoda = true,
    mini = true,
    jaguar = true,
    lotus = true,
    bentley = true,
    civetta = true,
    cherrier = true,
  },
  EURO_MOD_CHASSIS_TOKENS = {
    -- Audi
    rs2 = true,
    rs3 = true,
    rs4 = true,
    rs5 = true,
    rs6 = true,
    rs7 = true,
    rsq3 = true,
    rsq8 = true,
    ttrs = true,
    sq5 = true,
    sq6 = true,
    sq7 = true,
    sq8 = true,
    r8 = true,
    quattro = true,
    urquattro = true,
    sportquattro = true,
    a3 = true,
    a4 = true,
    a5 = true,
    a6 = true,
    a7 = true,
    a8 = true,
    s3 = true,
    s4 = true,
    s5 = true,
    s6 = true,
    s7 = true,
    s8 = true,
    q5 = true,
    q6 = true,
    q7 = true,
    q8 = true,
    etron = true,
    allroad = true,
    avant = true,
    -- BMW
    e24 = true,
    e28 = true,
    e30 = true,
    e31 = true,
    e32 = true,
    e34 = true,
    e36 = true,
    e38 = true,
    e39 = true,
    e46 = true,
    e60 = true,
    e61 = true,
    e63 = true,
    e64 = true,
    e65 = true,
    e70 = true,
    e71 = true,
    e81 = true,
    e82 = true,
    e87 = true,
    e88 = true,
    e90 = true,
    e91 = true,
    e92 = true,
    e93 = true,
    f10 = true,
    f11 = true,
    f12 = true,
    f13 = true,
    f15 = true,
    f20 = true,
    f21 = true,
    f22 = true,
    m135i = true,
    e90sca = true,
    g90bbn = true,
    f90bbn = true,
    g87st = true,
    f30 = true,
    f31 = true,
    f32 = true,
    f36 = true,
    f80 = true,
    f82 = true,
    f83 = true,
    f85 = true,
    f86 = true,
    f87 = true,
    f90 = true,
    f91 = true,
    f92 = true,
    f95 = true,
    g20 = true,
    g22 = true,
    g26 = true,
    g30 = true,
    g42 = true,
    g80 = true,
    g81 = true,
    g82 = true,
    g83 = true,
    g87 = true,
    g90 = true,
    m1 = true,
    m2 = true,
    m3 = true,
    m4 = true,
    m5 = true,
    m6 = true,
    m8 = true,
    x5m = true,
    x6m = true,
    z3 = true,
    z4 = true,
    z8 = true,
    i8 = true,
    ["325i"] = true,
    ["328i"] = true,
    ["330i"] = true,
    ["335i"] = true,
    ["340i"] = true,
    ["430i"] = true,
    ["440i"] = true,
    ["525i"] = true,
    ["530i"] = true,
    ["535i"] = true,
    ["540i"] = true,
    ["550i"] = true,
    ["650i"] = true,
    ["740i"] = true,
    ["750i"] = true,
    ["840i"] = true,
    ["850i"] = true,
    m340i = true,
    m440i = true,
    m550i = true,
    m850i = true,
    bimmer = true,
    mpower = true,
  },
  EURO_MOD_SUBSTRINGS = {
    "audi",
    "bmw",
    "rs6",
    "rs7",
    "rs3",
    "rs4",
    "rs5",
    "e36",
    "e46",
    "e60",
    "e92",
    "f80",
    "f82",
    "f90",
    "g80",
    "g82",
    "m5f90",
    "porsche",
    "mercedes",
    "amg",
    "ferrari",
    "lamborghini",
    "mclaren",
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
    m135i = true,
    e90sca = true,
    g90bbn = true,
    f90bbn = true,
    g87st = true,
    rs5b9law = true,
    rs4b9 = true,
    a6c7 = true,
    r8 = true,
    rs6c8 = true,
    rs6c7 = true,
    a8 = true,
    rs322 = true,
    tt8s = true,
    rs7_ae = true,
    audirsetrongt = true,
    rxx_a8 = true,
    estr34 = true,
    n300zx = true,
    rx7 = true,
    rla_miata = true,
    estjza80 = true,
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
  HUB_ROUTE = "nohesiOS",
  MAP_ROUTE = "nohesiBigMap",
  MAP_GRID_CELL_M = 100.0,
  MAP_ENTITIES_INTERVAL = 0.25,
  FORBIDDEN_VANILLA_HUD_APPS = {
    tacho2 = true,
    forcedinduction = true,
    simplepowertraincontrol = true,
    damageapp = true,
  },
}

local S = {
  useVanillaMenu = false,
  explicitVanillaMenuRequest = false,
  vueRoutesReady = false,
  routesUnregistering = false,
  pendingRedirectToMain = false,
  redirectRetries = 0,
  redirectDelay = 0,
  pendingNavigateToPlay = false,
  playNavRetries = 0,
  playNavDelay = 0,
  pendingHudReapply = false,
  hudReapplyDelay = 0,
  userOverrodeHudLayout = false,
  lastGameStateAppLayout = nil,
  appliedLayoutMode = nil,
  pauseRouteActive = false,
  optionsReturnRoute = "",
  allowVanillaOptions = false,
  allowVanillaBigMap = false,
  wrappedBigMap = nil,
  pendingHubTab = nil,
  activeHubTab = "map",
  mapGeometryCache = nil,
  mapEdgeGrid = nil,
  mapEntitiesAccum = 0,
  radialRegistered = false,
  pendingRadialRegister = false,
  vehicleCatalogCache = nil,
  lastServerLoaded = false,
  lastServer = {
    ip = C.DEFAULT_IP,
    port = C.DEFAULT_PORT,
    name = C.DEFAULT_NAME,
  },
  mpActivatedMods = {},
  mpActivatedCount = 0,
  mpLastModName = "",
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

local function isEuroVehicle(keyLower, brandLower, countryLower, nameLower, isMod, isJdm)
  if isJdm == true then
    return false
  end

  local lk = type(keyLower) == "string" and keyLower or ""
  if lk ~= "" and C.EURO_KEYS[lk] then
    return true
  end

  local country = type(countryLower) == "string" and countryLower or ""
  if country ~= "" then
    if country == "uk"
      or country == "de"
      or country == "it"
      or country == "fr"
      or country == "se"
      or country == "es"
      or country == "cz"
      or country:find("germany", 1, true)
      or country:find("italy", 1, true)
      or country:find("france", 1, true)
      or country:find("united kingdom", 1, true)
      or country:find("sweden", 1, true)
      or country:find("spain", 1, true)
      or country:find("czech", 1, true)
    then
      return true
    end
  end

  local brand = type(brandLower) == "string" and brandLower or ""
  if brand ~= "" then
    if C.EURO_BRANDS[brand] then
      return true
    end
    local brandCompact = brand:gsub("[%s_%-%./']+", "")
    if brandCompact ~= "" and C.EURO_BRANDS[brandCompact] then
      return true
    end
    for tok in brand:gmatch("[%a%d]+") do
      if C.EURO_BRANDS[tok] then
        return true
      end
    end
  end

  local modFlag = (isMod == true)
  local name = type(nameLower) == "string" and nameLower or ""
  if name ~= "" then
    local nameNorm = name:gsub("%-", "")
    for tok in nameNorm:gmatch("[%a%d]+") do
      if C.EURO_BRANDS[tok]
        or (modFlag and C.EURO_MOD_CHASSIS_TOKENS[tok])
      then
        return true
      end
    end
  end

  if lk ~= "" then
    for tok in lk:gmatch("[%a%d]+") do
      if C.EURO_BRANDS[tok]
        or (modFlag and C.EURO_MOD_CHASSIS_TOKENS[tok])
      then
        return true
      end
    end
    if modFlag and lk:find("-", 1, true) then
      local lkNoHyphen = lk:gsub("%-", "")
      for tok in lkNoHyphen:gmatch("[%a%d]+") do
        if C.EURO_BRANDS[tok] or C.EURO_MOD_CHASSIS_TOKENS[tok] then
          return true
        end
      end
    end
  end

  if modFlag then
    local hay = lk .. " " .. name
    for i = 1, #C.EURO_MOD_SUBSTRINGS do
      if hay:find(C.EURO_MOD_SUBSTRINGS[i], 1, true) then
        return true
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
  S.explicitVanillaMenuRequest = false
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  clearPendingPlayNav()

  if isInMission() then
    local onUnloaded = function()
      S.useVanillaMenu = false
      S.explicitVanillaMenuRequest = false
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
  S.explicitVanillaMenuRequest = true
  S.useVanillaMenu = true
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  clearPendingPlayNav()

  if isInMission() then
    local onUnloaded = function()
      S.explicitVanillaMenuRequest = true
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

function M.toggleNoHesiOSFromGamepad()
  return M.toggleHub()
end

function M.openMapFromGamepad()
  return M.openMap()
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
  S.explicitVanillaMenuRequest = true
  S.useVanillaMenu = true
  S.pendingRedirectToMain = false
  return (navigateRoute("menu", {}))
end

function M.consumePendingHubTab()
  local tab = S.pendingHubTab
  S.pendingHubTab = nil
  return tab
end

function M.setActiveHubTab(tab)
  S.activeHubTab = tostring(tab or "")
  return { ok = true }
end

function M.shouldAutoOpenNoHesiMain()
  return (not S.useVanillaMenu) and (not isInMission())
end

function M.onVueRoutesRegistered()
  S.vueRoutesReady = true
  S.routesUnregistering = false
  S.redirectRetries = 0
  S.redirectDelay = 0

  -- If BeamMP hot-reloaded NoHesi.zip while joining a server, never stay stuck on blank/vanilla menu
  local mpNet = getBeamMPNet()
  if mpNet and type(mpNet.isGoingMPSession) == "function" then
    local okGoing, isGoing = pcall(mpNet.isGoingMPSession)
    if okGoing and isGoing == true then
      S.useVanillaMenu = false
    end
  end

  if isInMission() then
    setPauseRoute("nohesiOS")
    if not S.userOverrodeHudLayout then
      S.appliedLayoutMode = nil
      S.pendingHudReapply = true
      S.hudReapplyDelay = 0.25
    end
  else
    clearMissionPauseRoute()
    local curRoute = getCurrentRouteName()
    if (curRoute == "menu" or curRoute == "" or curRoute == "unknown") and M.shouldAutoOpenNoHesiMain() then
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
  S.routesUnregistering = true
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
  elseif not isInMission() and (target == "nohesiOS" or target == "play" or target == "pause" or target == C.MAP_ROUTE) then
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
  vanillaBigmap = true,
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
    if S.vueRoutesReady and isInMission() then
      return M.openMap()
    end
    return M.openVanillaBigMap()
  elseif id == "vanillaBigmap" then
    return M.openVanillaBigMap()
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
    S.explicitVanillaMenuRequest = false
    S.mpActivatedMods = {}
    S.mpActivatedCount = 0
    S.mpLastModName = ""
    if (not isInMission()) and S.vueRoutesReady then
      local curRoute = getCurrentRouteName()
      if curRoute ~= "nohesiMain" then
        S.pendingRedirectToMain = true
        S.redirectRetries = 0
        S.redirectDelay = 0.05
      end
    end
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

  local totalServerMods = 0
  local copiedMods = 0
  local lastModName = S.mpLastModName or ""
  if isGoingMpSession or isMpSession then
    local mpModMgr = (type(extensions) == "table" and rawget(extensions, "MPModManager")) or rawget(_G, "MPModManager")
    if type(mpModMgr) == "table" and type(mpModMgr.getServerMods) == "function" then
      local okMods, srvMods = pcall(mpModMgr.getServerMods)
      if okMods and type(srvMods) == "table" then
        totalServerMods = #srvMods
      end
    end
    if FS and type(FS.findFiles) == "function" then
      local okFiles, mpFiles = pcall(FS.findFiles, FS, "/mods/multiplayer", "*.zip", 0, false, false)
      if okFiles and type(mpFiles) == "table" then
        for _, fPath in ipairs(mpFiles) do
          local base = tostring(fPath or ""):match("([^/\\]+)$") or ""
          if base ~= "" and base:lower() ~= "beammp.zip" then
            copiedMods = copiedMods + 1
            if lastModName == "" then
              lastModName = base
            end
          end
        end
      end
    end
  end
  local syncedMods = math.max(S.mpActivatedCount or 0, copiedMods)
  if totalServerMods > 0 and syncedMods > totalServerMods then
    syncedMods = totalServerMods
  end

  return {
    available = available,
    launcherConnected = launcherConnected,
    loggedIn = loggedIn,
    isMpSession = isMpSession,
    isGoingMpSession = isGoingMpSession,
    inMission = isInMission(),
    totalServerMods = totalServerMods,
    syncedMods = syncedMods,
    lastModName = lastModName,
  }
end

function M.onModActivated(modData)
  if type(modData) ~= "table" then
    return
  end
  local dirname = tostring(modData.dirname or ""):lower()
  local modname = tostring(modData.modname or ""):lower()
  if dirname ~= "/mods/multiplayer/" and modname:sub(1, 11) ~= "multiplayer" then
    return
  end
  if modname == "multiplayerbeammp" then
    return
  end
  if modname ~= "" and not S.mpActivatedMods[modname] then
    S.mpActivatedMods[modname] = true
    S.mpActivatedCount = (S.mpActivatedCount or 0) + 1
  end
  local fname = tostring(modData.filename or modData.modname or "")
  if fname ~= "" then
    S.mpLastModName = fname
  end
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
    S.explicitVanillaMenuRequest = false
    S.mpActivatedMods = {}
    S.mpActivatedCount = 0
    S.mpLastModName = ""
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
  S.explicitVanillaMenuRequest = false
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

        local brandLow = brand:lower()
        local countryLow = country:lower()
        local nameLow = name:lower()
        local modFlag = (isMod == true)
        local isJdm = (not C.NON_SPORT_KEYS[lk]) and isJapaneseVehicle(lk, brandLow, countryLow, nameLow, modFlag)
        local isEuro = (not C.NON_SPORT_KEYS[lk]) and isEuroVehicle(lk, brandLow, countryLow, nameLow, modFlag, isJdm)

        local category = "other"
        if C.SPORT_KEYS[lk] then
          category = "sport"
        elseif isJdm then
          category = "jdm"
        elseif lowType ~= "truck" and not C.NON_SPORT_KEYS[lk] and (lowType == "sports car" or lowType == "coupe" or hasSportBodyStyle(m)) then
          category = "sport"
        elseif isEuro then
          category = "euro"
        end

        out[#out + 1] = {
          key = key,
          name = name,
          brand = brand,
          country = country,
          type = vehicleType,
          preview = normalizePreviewUrl(m.preview),
          isMod = modFlag,
          isHighwayPick = (C.HIGHWAY_PICKS[lk] == true),
          isJdm = isJdm == true,
          isEuro = isEuro == true,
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
  local mainExt = (type(extensions) == "table" and rawget(extensions, "nohesi_main")) or rawget(_G, "nohesi_main")
  if type(mainExt) == "table" and type(mainExt.resetRunOnRepair) == "function" then
    pcall(mainExt.resetRunOnRepair)
  end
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

local function isBeamMPSession()
  if S.lastGameStateAppLayout == "beammp" then
    return true
  end
  local mpNet = getBeamMPNet()
  if mpNet and type(mpNet.isMPSession) == "function" then
    local ok, inMp = pcall(mpNet.isMPSession)
    if ok then
      return inMp == true
    end
  end
  if type(TriggerServerEvent) == "function" and type(AddEventHandler) == "function" then
    if type(MPGameNetwork) == "table" and type(MPGameNetwork.launcherConnected) == "function" then
      local okC, conn = pcall(MPGameNetwork.launcherConnected)
      if okC and conn == false then
        return false
      end
    end
    return true
  end
  return false
end

local function isLocalMpAdmin()
  if not isBeamMPSession() then
    return true
  end
  local mainExt = (type(extensions) == "table") and rawget(extensions, "nohesi_main") or nil
  if type(mainExt) == "table" then
    if type(mainExt.isAdmin) == "function" then
      local ok, val = pcall(mainExt.isAdmin)
      if ok and type(val) == "boolean" then
        return val
      end
    end
    if type(mainExt.getState) == "function" then
      local ok, st = pcall(mainExt.getState)
      if ok and type(st) == "table" and type(st.isAdmin) == "boolean" then
        return st.isAdmin
      end
    end
  end
  return false
end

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

function M.applyEnvironmentPreset(presetId, fromServerSync)
  if isBeamMPSession() and fromServerSync ~= true and not isLocalMpAdmin() then
    return {
      ok = false,
      hostOnly = true,
      error = "Apenas o Host pode alterar o ambiente da sala.",
    }
  end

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

function M.setTimeHour(hour24, play, fromServerSync)
  if isBeamMPSession() and fromServerSync ~= true and not isLocalMpAdmin() then
    return {
      ok = false,
      hostOnly = true,
      error = "Apenas o Host pode alterar a hora da sala.",
    }
  end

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

local function copyLayoutTable(src)
  if type(src) ~= "table" then
    return src
  end
  local out = {}
  for k, v in pairs(src) do
    if type(v) == "table" then
      out[k] = copyLayoutTable(v)
    else
      out[k] = v
    end
  end
  return out
end

local DEFAULT_NOHESI_LAYOUT_APPS = {
  {
    appName = "noHesiHud",
    appVersion = 8,
    placement = { top = "108px", left = "0", right = "0", margin = "auto", position = "absolute", width = "440px", height = "280px" },
  },
  {
    appName = "noHesiSpeedo",
    appVersion = 7,
    placement = { bottom = "20px", right = "22px", position = "absolute", width = "412px", height = "158px" },
  },
  {
    appName = "noHesiTelemetry",
    appVersion = 2,
    placement = { top = "14px", right = "20px", position = "absolute", width = "216px", height = "28px" },
  },
  {
    appName = "navigation",
    appVersion = 6,
    placement = { bottom = "20px", left = "22px", position = "absolute", width = "248px", height = "248px" },
  },
  {
    appName = "topCenterApps",
    appVersion = 1,
    placement = { top = "396px", left = "0", right = "0", margin = "auto", position = "absolute", width = "700px", height = "140px" },
  },
}

local DEFAULT_BEAMMP_PRESERVED_APPS = {
  beammpchat = {
    appName = "beammpchat",
    placement = { left = "286px", bottom = "14px", width = "480px", height = "160px", position = "absolute" },
  },
  beammpsession = {
    appName = "beammpsession",
    placement = { top = "0px", left = 0, right = 0, margin = "auto", position = "absolute", width = "700px", height = "40px" },
  },
}

local function collectCleanNoHesiBaseApps()
  local baseApps = nil
  local preservedByKey = {}
  local layoutsExt = (type(extensions) == "table") and extensions.ui_appLayouts or nil

  if layoutsExt and type(layoutsExt.getAvailableLayouts) == "function" then
    local okList, list = pcall(layoutsExt.getAvailableLayouts)
    if okList and type(list) == "table" then
      for i = 1, #list do
        local lay = list[i]
        if type(lay) == "table" and type(lay.apps) == "table" then
          local layType = tostring(lay.type or ""):lower()
          local layFn = tostring(lay.filename or ""):lower()
          if not baseApps and (layType == "nohesi" or layFn:find("nohesi", 1, true)) then
            baseApps = lay.apps
          elseif layType == "beammp" or layFn:find("beammp", 1, true) then
            local isUserCustomized = (lay.userFileExists == true)
            for j = 1, #lay.apps do
              local app = lay.apps[j]
              if type(app) == "table" and type(app.appName) == "string" then
                local k = app.appName:lower()
                if (k == "beammpchat" or k == "beammpsession") and (isUserCustomized or k == "beammpsession") then
                  preservedByKey[k] = copyLayoutTable(app)
                end
              end
            end
          end
        end
      end
    end
  end

  if not baseApps and type(jsonReadFile) == "function" then
    local okOrig, orig = pcall(jsonReadFile, "/settings/ui_apps/originalLayouts/default/nohesi.uilayout.json")
    if okOrig and type(orig) == "table" and type(orig.apps) == "table" then
      baseApps = orig.apps
    end
  end

  if type(baseApps) ~= "table" or #baseApps == 0 then
    baseApps = DEFAULT_NOHESI_LAYOUT_APPS
  end

  local apps = {}
  local hasKey = {}
  for i = 1, #baseApps do
    local entry = baseApps[i]
    if type(entry) == "table" and type(entry.appName) == "string" and entry.appName ~= "" then
      local lowName = entry.appName:lower()
      -- Never allow duplicate vanilla gauges (tacho2, forcedInduction, simplePowertrainControl, damageApp)
      if not C.FORBIDDEN_VANILLA_HUD_APPS[lowName] and not hasKey[lowName] then
        apps[#apps + 1] = copyLayoutTable(entry)
        hasKey[lowName] = true
      end
    end
  end

  if #apps == 0 then
    for i = 1, #DEFAULT_NOHESI_LAYOUT_APPS do
      local entry = DEFAULT_NOHESI_LAYOUT_APPS[i]
      apps[#apps + 1] = copyLayoutTable(entry)
      hasKey[entry.appName:lower()] = true
    end
  end

  return apps, hasKey, preservedByKey
end

local function buildSoloNoHesiLayout()
  local apps = collectCleanNoHesiBaseApps()
  return {
    version = 0.75,
    title = "NoHesi",
    type = "nohesi",
    apps = apps,
  }
end

local function buildBeamMPNoHesiLayout()
  local apps, hasKey, preservedByKey = collectCleanNoHesiBaseApps()

  -- Preserve BeamMP-Chat & BeamMP-Session in DOM during BeamMP sessions so their Angular scopes
  -- never throw null-DOM TypeErrors on onBeamMPSetPlayerCount / SettingsChanged broadcasts.
  local mpKeys = { "beammpchat", "beammpsession" }
  for i = 1, #mpKeys do
    local k = mpKeys[i]
    if not hasKey[k] then
      apps[#apps + 1] = copyLayoutTable(preservedByKey[k] or DEFAULT_BEAMMP_PRESERVED_APPS[k])
      hasKey[k] = true
    end
  end

  return {
    version = 0.75,
    title = "NoHesi MP",
    type = "nohesi_mp",
    apps = apps,
  }
end

function M.applyNoHesiLayout(force)
  S.userOverrodeHudLayout = false
  local inBeamMP = isBeamMPSession()
  local targetMode = inBeamMP and "beammp" or "solo"

  -- Avoid redundant teardown/remount if the exact target NoHesi layout is already active
  if not force and S.appliedLayoutMode == targetMode then
    local layoutsExt = (type(extensions) == "table") and extensions.ui_appLayouts or nil
    if layoutsExt and type(layoutsExt.getCurrentLayout) == "function" then
      local okCur, curLay = pcall(layoutsExt.getCurrentLayout)
      if okCur and type(curLay) == "table" then
        local curType = tostring(curLay.type or ""):lower()
        local hasForbidden = false
        if type(curLay.apps) == "table" then
          for i = 1, #curLay.apps do
            local a = curLay.apps[i]
            if type(a) == "table" and type(a.appName) == "string" and C.FORBIDDEN_VANILLA_HUD_APPS[a.appName:lower()] then
              hasForbidden = true
              break
            end
          end
        end
        if (not hasForbidden) and ((inBeamMP and curType == "nohesi_mp") or ((not inBeamMP) and curType == "nohesi")) then
          return true
        end
      end
    end
  end

  local applied = false

  if inBeamMP then
    local mpLayout = buildBeamMPNoHesiLayout()
    local layoutsExt = (type(extensions) == "table") and extensions.ui_appLayouts or nil
    if layoutsExt and type(layoutsExt.setCurrentLayout) == "function" then
      pcall(layoutsExt.setCurrentLayout, mpLayout)
    end
    if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
      local ok = pcall(guihooks.trigger, "appContainer:loadLayoutByObject", mpLayout)
      if ok then
        applied = true
      end
    elseif layoutsExt and type(layoutsExt.setCurrentLayout) == "function" then
      applied = true
    end
    if applied then
      S.appliedLayoutMode = "beammp"
    end
    return applied
  end

  -- Solo: push sanitized NoHesi layout object directly so stale user freeroam/nohesi apps (tacho2, damageApp, etc.) never duplicate
  local soloLayout = buildSoloNoHesiLayout()
  local layoutsExt = (type(extensions) == "table") and extensions.ui_appLayouts or nil
  if layoutsExt and type(layoutsExt.setCurrentLayout) == "function" then
    pcall(layoutsExt.setCurrentLayout, soloLayout)
  end
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    local okObj = pcall(guihooks.trigger, "appContainer:loadLayoutByObject", soloLayout)
    if okObj then
      applied = true
    else
      local okType = pcall(guihooks.trigger, "appContainer:loadLayoutByType", "nohesi")
      if okType then
        applied = true
      end
    end
  elseif layoutsExt and type(layoutsExt.setCurrentLayout) == "function" then
    applied = true
  end

  -- Fall back to ui_appLayouts.setUsedLayout ONLY if guihooks/setCurrentLayout were unavailable
  if not applied and layoutsExt and type(layoutsExt.setUsedLayout) == "function" then
    local ok2, res2 = pcall(layoutsExt.setUsedLayout, "nohesi")
    if ok2 and res2 ~= nil then
      applied = true
    end
  end

  if applied then
    S.appliedLayoutMode = "solo"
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
  GraphicShadowsQuality = { kind = "enum", values = { Disabled = true, Lowest = true, Low = true, Normal = true, High = true, Ultra = true, Partial = true, All = true } },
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
  minimapMode = { kind = "enum", values = { on = true, circle = true, rect = true, square = true, off = true, north = true, rotated = true, dynamic = true, static = true } },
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

local FFB_ALLOWED_FREQS = {
  [0] = true,
  [100] = true,
  [200] = true,
  [250] = true,
  [333] = true,
  [500] = true,
  [1000] = true,
  [2000] = true,
}

local function clampFfbNumber(raw, fallback, minVal, maxVal)
  local n = tonumber(raw)
  if not isFinite(n) then return fallback end
  if minVal and n < minVal then n = minVal end
  if maxVal and n > maxVal then n = maxVal end
  return n
end

local function isSteeringFfbCandidate(devname, devtype, binding)
  if type(binding) ~= "table" or binding.unused == true then return false end
  if binding.action ~= "steering" then return false end
  local dt = tostring(devtype or ""):lower()
  if dt == "keyboard" or dt == "mouse" then return false end
  return true
end

function M.getFfbSnapshot()
  local cib = (type(extensions) == "table" and extensions.core_input_bindings) or _G.core_input_bindings
  if type(cib) ~= "table" or type(cib.bindings) ~= "table" then
    return { available = false, devices = {} }
  end

  local devices = {}
  for _, dev in ipairs(cib.bindings) do
    local contents = type(dev) == "table" and dev.contents or nil
    local devname = type(dev) == "table" and tostring(dev.devname or "") or ""
    if type(contents) == "table" and type(contents.bindings) == "table" and devname ~= "" then
      local devtype = tostring(contents.devicetype or "")
      local chosen = nil
      for _, b in ipairs(contents.bindings) do
        if isSteeringFfbCandidate(devname, devtype, b) then
          if not chosen or (b.isForceEnabled == true and chosen.isForceEnabled ~= true) then
            chosen = b
          end
        end
      end
      if chosen then
        local ffb = type(chosen.ffb) == "table" and chosen.ffb or {}
        local freq = math.floor(clampFfbNumber(ffb.frequency, 0, 0, 2000) + 0.5)
        if not FFB_ALLOWED_FREQS[freq] then freq = 0 end
        local updType = math.floor(clampFfbNumber(ffb.updateType, 0, 0, 1) + 0.5)
        local isWheel = devtype:lower() == "wheel" or devname:lower():find("wheel", 1, true) ~= nil
        local label = trim(tostring(contents.name or ""))
        if label == "" then label = devname end
        table.insert(devices, {
          devname = devname,
          name = label,
          devicetype = devtype,
          control = tostring(chosen.control or ""),
          isWheel = isWheel,
          isForceEnabled = chosen.isForceEnabled == true,
          isForceInverted = chosen.isForceInverted == true,
          forceCoef = math.floor(clampFfbNumber(ffb.forceCoef, 100, 0, 1000) + 0.5),
          smoothing = math.floor(clampFfbNumber(ffb.smoothing, 150, 0, 500) + 0.5),
          lowspeedCoef = ffb.lowspeedCoef ~= false,
          softlockForce = clampFfbNumber(ffb.softlockForce, 0.5, 0.0, 1.0),
          gforceCoef = clampFfbNumber(ffb.gforceCoef, 0.0, 0.0, 0.20),
          frequency = freq,
          updateType = updType,
          angle = math.floor(clampFfbNumber(chosen.angle, 900, 180, 2520) + 0.5),
        })
      end
    end
  end

  table.sort(devices, function(a, b)
    if a.isWheel ~= b.isWheel then return a.isWheel end
    if a.isForceEnabled ~= b.isForceEnabled then return a.isForceEnabled end
    return tostring(a.devname) < tostring(b.devname)
  end)

  return {
    available = true,
    devices = devices,
  }
end

function M.setFfbConfig(devname, patch)
  local targetDev = trim(stripControlChars(tostring(devname or "")))
  if targetDev == "" then
    return { ok = false, error = "Dispositivo de volante inválido." }
  end
  if type(patch) ~= "table" then
    return { ok = false, error = "Parâmetros FFB inválidos." }
  end

  local cib = (type(extensions) == "table" and extensions.core_input_bindings) or _G.core_input_bindings
  if type(cib) ~= "table" or type(cib.bindings) ~= "table" or type(cib.saveBindingsToDisk) ~= "function" then
    return { ok = false, error = "API core_input_bindings indisponível." }
  end

  local matchedDev = nil
  for _, dev in ipairs(cib.bindings) do
    if type(dev) == "table" and tostring(dev.devname or "") == targetDev then
      matchedDev = dev
      break
    end
  end
  if not matchedDev or type(matchedDev.contents) ~= "table" or type(matchedDev.contents.bindings) ~= "table" then
    return { ok = false, error = "Volante não encontrado nos dispositivos ligados." }
  end

  local clonedContents = deepcopy(matchedDev.contents)
  local devtype = tostring(clonedContents.devicetype or "")
  local wantControl = type(patch.control) == "string" and trim(patch.control) or ""
  local targetBinding = nil
  for _, b in ipairs(clonedContents.bindings) do
    if isSteeringFfbCandidate(targetDev, devtype, b) then
      if wantControl ~= "" and tostring(b.control or "") == wantControl then
        targetBinding = b
        break
      end
      if not targetBinding or (b.isForceEnabled == true and targetBinding.isForceEnabled ~= true) then
        targetBinding = b
      end
    end
  end

  if not targetBinding then
    return { ok = false, error = "Nenhuma ligação de direção (steering) encontrada neste dispositivo." }
  end

  if type(targetBinding.ffb) ~= "table" then
    targetBinding.ffb = {}
  end

  if patch.isForceEnabled ~= nil then
    targetBinding.isForceEnabled = patch.isForceEnabled == true
  end
  if patch.isForceInverted ~= nil then
    targetBinding.isForceInverted = patch.isForceInverted == true
  end
  if patch.forceCoef ~= nil then
    targetBinding.ffb.forceCoef = math.floor(clampFfbNumber(patch.forceCoef, 100, 0, 1000) + 0.5)
  end
  if patch.smoothing ~= nil then
    targetBinding.ffb.smoothing = math.floor(clampFfbNumber(patch.smoothing, 150, 0, 500) + 0.5)
  end
  if patch.lowspeedCoef ~= nil then
    targetBinding.ffb.lowspeedCoef = patch.lowspeedCoef == true
  end
  if patch.softlockForce ~= nil then
    targetBinding.ffb.softlockForce = clampFfbNumber(patch.softlockForce, 0.5, 0.0, 1.0)
  end
  if patch.gforceCoef ~= nil then
    targetBinding.ffb.gforceCoef = clampFfbNumber(patch.gforceCoef, 0.0, 0.0, 0.20)
  end
  if patch.frequency ~= nil then
    local freq = math.floor(clampFfbNumber(patch.frequency, 0, 0, 2000) + 0.5)
    targetBinding.ffb.frequency = FFB_ALLOWED_FREQS[freq] and freq or 0
  end
  if patch.updateType ~= nil then
    targetBinding.ffb.updateType = math.floor(clampFfbNumber(patch.updateType, 0, 0, 1) + 0.5)
  end
  if patch.angle ~= nil then
    targetBinding.angle = math.floor(clampFfbNumber(patch.angle, 900, 180, 2520) + 0.5)
  end

  local okSave, errSave = pcall(cib.saveBindingsToDisk, clonedContents)
  if not okSave then
    return { ok = false, error = "Falha ao guardar Force Feedback: " .. tostring(errSave) }
  end

  return {
    ok = true,
    ffb = M.getFfbSnapshot(),
  }
end

local CURATED_CONTROL_ACTIONS = {
  steering = true,
  accelerate = true,
  brake = true,
  clutch = true,
  parkingbrake = true,
  shiftUp = true,
  shiftDown = true,
  toggleShifterMode = true,
  switch_camera_next = true,
  toggleHeadlights = true,
  toggle_left_signal = true,
  toggle_right_signal = true,
  toggle_hazard_signal = true,
  horn = true,
  recover_vehicle = true,
  reset_physics = true,
  pause = true,
  toggleBigMap = true,
  nohesi_toggle_hub = true,
  nohesi_cycle_mirrors = true,
}

function M.setRawInputForwarding(enabled)
  local flag = enabled == true
  if not flag and type(extensions) == "table" then
    local gp = rawget(extensions, "nohesi_gamepad_nav")
    if type(gp) == "table" and type(gp.shouldKeepRawInputForwarding) == "function" then
      local okKeep, keep = pcall(gp.shouldKeepRawInputForwarding)
      if okKeep and keep == true then
        flag = true
      end
    end
  end
  if type(WinInput) == "table" and type(WinInput.setForwardRawEvents) == "function" then
    pcall(WinInput.setForwardRawEvents, flag)
    return { ok = true, enabled = flag }
  end
  if type(Input) == "table" and type(Input.setForwardRawEvents) == "function" then
    pcall(Input.setForwardRawEvents, flag)
    return { ok = true, enabled = flag }
  end
  return { ok = false, error = "API Input.setForwardRawEvents indisponível." }
end

function M.getControlsSnapshot()
  local cib = (type(extensions) == "table" and extensions.core_input_bindings) or _G.core_input_bindings
  if type(cib) ~= "table" or type(cib.bindings) ~= "table" then
    return { available = false, devices = {}, bindings = {} }
  end

  local devices = {}
  local bindingsOut = {}

  for _, dev in ipairs(cib.bindings) do
    local contents = type(dev) == "table" and dev.contents or nil
    local devname = type(dev) == "table" and tostring(dev.devname or "") or ""
    if type(contents) == "table" and devname ~= "" then
      local devtype = tostring(contents.devicetype or "")
      local label = trim(tostring(contents.name or ""))
      if label == "" then label = devname end
      table.insert(devices, {
        devname = devname,
        name = label,
        devicetype = devtype,
        vidpid = tostring(contents.vidpid or ""),
      })
      if type(contents.bindings) == "table" then
        for _, b in ipairs(contents.bindings) do
          if type(b) == "table" and b.unused ~= true and CURATED_CONTROL_ACTIONS[tostring(b.action or "")] then
            table.insert(bindingsOut, {
              devname = devname,
              deviceName = label,
              devicetype = devtype,
              action = tostring(b.action),
              control = tostring(b.control or ""),
              isInverted = b.isInverted == true,
              deadzoneResting = clampFfbNumber(b.deadzoneResting, 0.0, 0.0, 0.45),
              deadzoneEnd = clampFfbNumber(b.deadzoneEnd, 0.0, 0.0, 0.45),
              linearity = clampFfbNumber(b.linearity, 1.0, 0.5, 3.0),
              filterType = math.floor(clampFfbNumber(b.filterType, -1, -1, 3) + 0.5),
              angle = math.floor(clampFfbNumber(b.angle, 0, 0, 2520) + 0.5),
              isForceEnabled = b.isForceEnabled == true,
            })
          end
        end
      end
    end
  end

  return {
    available = true,
    devices = devices,
    bindings = bindingsOut,
  }
end

function M.setAxisCalibration(devname, actionName, controlName, patch)
  local targetDev = trim(stripControlChars(tostring(devname or "")))
  local targetAct = trim(stripControlChars(tostring(actionName or "")))
  local targetCtrl = trim(stripControlChars(tostring(controlName or "")))
  if targetDev == "" or targetAct == "" or type(patch) ~= "table" then
    return { ok = false, error = "Parâmetros de calibração inválidos." }
  end

  local cib = (type(extensions) == "table" and extensions.core_input_bindings) or _G.core_input_bindings
  if type(cib) ~= "table" or type(cib.bindings) ~= "table" or type(cib.saveBindingsToDisk) ~= "function" then
    return { ok = false, error = "API core_input_bindings indisponível." }
  end

  local matchedDev = nil
  for _, dev in ipairs(cib.bindings) do
    if type(dev) == "table" and tostring(dev.devname or "") == targetDev then
      matchedDev = dev
      break
    end
  end
  if not matchedDev or type(matchedDev.contents) ~= "table" or type(matchedDev.contents.bindings) ~= "table" then
    return { ok = false, error = "Dispositivo não encontrado." }
  end

  local cloned = deepcopy(matchedDev.contents)
  local targetB = nil
  for _, b in ipairs(cloned.bindings) do
    if type(b) == "table" and b.unused ~= true and tostring(b.action or "") == targetAct then
      if targetCtrl == "" or tostring(b.control or "") == targetCtrl then
        targetB = b
        break
      end
    end
  end
  if not targetB then
    return { ok = false, error = "Ligação de eixo não encontrada neste dispositivo." }
  end

  if patch.isInverted ~= nil then
    targetB.isInverted = patch.isInverted == true
  end
  if patch.deadzoneResting ~= nil then
    targetB.deadzoneResting = clampFfbNumber(patch.deadzoneResting, 0.0, 0.0, 0.40)
  end
  if patch.deadzoneEnd ~= nil then
    targetB.deadzoneEnd = clampFfbNumber(patch.deadzoneEnd, 0.0, 0.0, 0.40)
  end
  if patch.linearity ~= nil then
    targetB.linearity = clampFfbNumber(patch.linearity, 1.0, 0.5, 3.0)
  end
  if patch.filterType ~= nil then
    targetB.filterType = math.floor(clampFfbNumber(patch.filterType, -1, -1, 3) + 0.5)
  end
  if patch.angle ~= nil then
    targetB.angle = math.floor(clampFfbNumber(patch.angle, 900, 0, 2520) + 0.5)
  end

  local okSave, errSave = pcall(cib.saveBindingsToDisk, cloned)
  if not okSave then
    return { ok = false, error = "Falha ao guardar calibração: " .. tostring(errSave) }
  end
  return { ok = true, controls = M.getControlsSnapshot(), ffb = M.getFfbSnapshot() }
end

function M.bindControlAction(devname, actionName, controlName, replaceExisting)
  local targetDev = trim(stripControlChars(tostring(devname or "")))
  local targetAct = trim(stripControlChars(tostring(actionName or "")))
  local targetCtrl = trim(stripControlChars(tostring(controlName or "")))
  if targetDev == "" or targetAct == "" or targetCtrl == "" then
    return { ok = false, error = "Dispositivo, ação ou controlo inválido." }
  end

  local cib = (type(extensions) == "table" and extensions.core_input_bindings) or _G.core_input_bindings
  if type(cib) ~= "table" or type(cib.bindings) ~= "table" or type(cib.saveBindingsToDisk) ~= "function" then
    return { ok = false, error = "API core_input_bindings indisponível." }
  end

  local matchedDev = nil
  for _, dev in ipairs(cib.bindings) do
    if type(dev) == "table" and tostring(dev.devname or "") == targetDev then
      matchedDev = dev
      break
    end
  end
  if not matchedDev or type(matchedDev.contents) ~= "table" or type(matchedDev.contents.bindings) ~= "table" then
    return { ok = false, error = "Dispositivo não encontrado: " .. targetDev }
  end

  local cloned = deepcopy(matchedDev.contents)
  local preserved = nil
  local newList = {}
  for _, b in ipairs(cloned.bindings) do
    if type(b) == "table" then
      local sameAct = (tostring(b.action or "") == targetAct)
      local sameCtrl = (tostring(b.control or "") == targetCtrl)
      if sameAct and (replaceExisting ~= false or sameCtrl) then
        if not preserved then preserved = deepcopy(b) end
      else
        table.insert(newList, b)
      end
    end
  end

  local entry = preserved or {}
  entry.action = targetAct
  entry.control = targetCtrl
  entry.unused = nil
  table.insert(newList, entry)
  cloned.bindings = newList

  local okSave, errSave = pcall(cib.saveBindingsToDisk, cloned)
  if not okSave then
    return { ok = false, error = "Falha ao guardar atalho: " .. tostring(errSave) }
  end
  return { ok = true, controls = M.getControlsSnapshot(), ffb = M.getFfbSnapshot() }
end

function M.unbindControlAction(devname, actionName, controlName)
  local targetDev = trim(stripControlChars(tostring(devname or "")))
  local targetAct = trim(stripControlChars(tostring(actionName or "")))
  local targetCtrl = trim(stripControlChars(tostring(controlName or "")))
  if targetDev == "" or targetAct == "" or targetCtrl == "" then
    return { ok = false, error = "Parâmetros inválidos para remover ligação." }
  end

  local cib = (type(extensions) == "table" and extensions.core_input_bindings) or _G.core_input_bindings
  if type(cib) ~= "table" or type(cib.bindings) ~= "table" or type(cib.saveBindingsToDisk) ~= "function" then
    return { ok = false, error = "API core_input_bindings indisponível." }
  end

  local matchedDev = nil
  for _, dev in ipairs(cib.bindings) do
    if type(dev) == "table" and tostring(dev.devname or "") == targetDev then
      matchedDev = dev
      break
    end
  end
  if not matchedDev or type(matchedDev.contents) ~= "table" or type(matchedDev.contents.bindings) ~= "table" then
    return { ok = false, error = "Dispositivo não encontrado." }
  end

  local cloned = deepcopy(matchedDev.contents)
  local newList = {}
  local removedAny = false
  for _, b in ipairs(cloned.bindings) do
    if type(b) == "table" and tostring(b.action or "") == targetAct and tostring(b.control or "") == targetCtrl then
      removedAny = true
    else
      table.insert(newList, b)
    end
  end
  if not removedAny then
    return { ok = false, error = "Ligação não encontrada." }
  end
  cloned.bindings = newList

  local okSave, errSave = pcall(cib.saveBindingsToDisk, cloned)
  if not okSave then
    return { ok = false, error = "Falha ao remover ligação: " .. tostring(errSave) }
  end
  return { ok = true, controls = M.getControlsSnapshot(), ffb = M.getFfbSnapshot() }
end

function M.resetDeviceControls(devname)
  local cib = (type(extensions) == "table" and extensions.core_input_bindings) or _G.core_input_bindings
  if type(cib) ~= "table" or type(cib.resetBindings) ~= "function" then
    return { ok = false, error = "API resetBindings indisponível." }
  end
  local target = trim(stripControlChars(tostring(devname or "")))
  local okReset, errReset
  if target ~= "" then
    okReset, errReset = pcall(cib.resetBindings, target)
  else
    okReset, errReset = pcall(cib.resetBindings)
  end
  if not okReset then
    return { ok = false, error = "Falha ao repor controlos: " .. tostring(errReset) }
  end
  return { ok = true, controls = M.getControlsSnapshot(), ffb = M.getFfbSnapshot() }
end

function M.getOptionsSnapshot()
  local displays = extractGraphicModes("GraphicDisplayDriver")
  local resolutions = extractGraphicModes("GraphicDisplayResolutions")
  local refreshRates = extractGraphicModes("GraphicDisplayRefreshRates")

  local rawShadows = tostring(safeGetSetting("GraphicShadowsQuality", "Low"))
  if rawShadows == "None" then rawShadows = "Disabled" end
  if rawShadows == "Partial" then rawShadows = "Low" end
  if rawShadows == "All" then rawShadows = "High" end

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
    ffb = M.getFfbSnapshot(),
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
  if k == "minimapMode" and normalizedVal == "on" then
    normalizedVal = "circle"
  elseif k == "GraphicShadowsQuality" then
    if normalizedVal == "Partial" then normalizedVal = "Low"
    elseif normalizedVal == "All" then normalizedVal = "High" end
  end
  if k == "GraphicAntialiasType" and normalizedVal ~= "off" and normalizedVal ~= "none" then
    pcall(settings.setValue, "GraphicAntialias", 4)
  end
  local ok, err = pcall(settings.setValue, k, normalizedVal)
  if not ok then
    return { ok = false, error = tostring(err) }
  end
  if type(settings.save) == "function" then
    pcall(settings.save)
  end
  if k == "minimapMode" and type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiMinimapVisibility", { hidden = (normalizedVal == "off"), mode = normalizedVal })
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

function M.resetAudioEngine()
  local reloaded = false

  -- 1. Re-create SFX audio provider device via BeamNG's verified core_settings_audio / sfxCreateDevice API
  local audioSettings = (type(extensions) == "table" and rawget(extensions, "core_settings_audio"))
    or rawget(_G, "core_settings_audio")
  if type(audioSettings) == "table" and type(audioSettings.onFirstUpdateSettings) == "function" then
    local ok = pcall(audioSettings.onFirstUpdateSettings)
    if ok then
      reloaded = true
    end
  elseif type(sfxCreateDevice) == "function"
    and type(VariableRegistry) == "table"
    and type(VariableRegistry.get) == "function"
  then
    local okProv, prov = pcall(VariableRegistry.get, "$pref::SFX::providerName")
    if okProv and type(prov) == "string" and prov ~= "" then
      local useHw = true
      if type(Engine) == "table" and type(Engine.Audio) == "table" and type(Engine.Audio.getCanUseHardware) == "function" then
        local okHw, hwVal = pcall(Engine.Audio.getCanUseHardware)
        if okHw and type(hwVal) == "boolean" then
          useHw = hwVal
        end
      end
      local okDev = pcall(sfxCreateDevice, prov, useHw, -1)
      if okDev then
        reloaded = true
      end
    end
  end

  -- 2. Trigger BeamNG's FMOD bank hotloading to recover stuck/corrupted audio channels
  local coreAudio = (type(extensions) == "table" and rawget(extensions, "core_audio"))
    or rawget(_G, "core_audio")
  if type(coreAudio) == "table" and type(coreAudio.triggerBankHotloading) == "function" then
    local ok = pcall(coreAudio.triggerBankHotloading)
    if ok then
      reloaded = true
    end
  end

  -- 3. Notify core_sounds & re-apply master/channel volumes (mirrors core_settings_audio.lua)
  local coreSounds = (type(extensions) == "table" and rawget(extensions, "core_sounds"))
    or rawget(_G, "core_sounds")
  if type(coreSounds) == "table" and type(coreSounds.onSettingsChanged) == "function" then
    pcall(coreSounds.onSettingsChanged)
  end

  local masterVol = safeGetFiniteNumberSetting("AudioMasterVol", 1.0, 0.0, 1.5)
  if type(Engine) == "table" and type(Engine.Audio) == "table" and type(Engine.Audio.setChannelVolume) == "function" then
    local ok = pcall(Engine.Audio.setChannelVolume, "AudioChannelMaster", masterVol)
    if ok then
      reloaded = true
    end
  end

  if type(settings) == "table" and type(settings.setValue) == "function" then
    local okRestore = pcall(settings.setValue, "AudioMasterVol", masterVol)
    if okRestore then
      reloaded = true
    end
  end

  -- 4. Silence any stuck horn on player vehicle
  if be and type(be.getPlayerVehicle) == "function" then
    local okV, veh = pcall(be.getPlayerVehicle, be, 0)
    if okV and veh and type(veh.queueLuaCommand) == "function" then
      pcall(veh.queueLuaCommand, veh, "if electrics and electrics.horn then electrics.horn(false) end")
    end
  end

  logInfo("resetAudioEngine completed (reloaded=" .. tostring(reloaded) .. ").")
  return {
    ok = true,
    reloaded = reloaded,
    message = "Motor de áudio reiniciado.",
  }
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
-- 9. Interactive Vector Map (nohesiBigMap), BigMap Interception, Teleport & GPS
-- ============================================================================

local MapSys = {}

function MapSys.round1(v)
  if not isFinite(v) then return 0 end
  return math.floor(v * 10 + 0.5) / 10
end

function MapSys.round2(v)
  if not isFinite(v) then return 0 end
  return math.floor(v * 100 + 0.5) / 100
end

function MapSys.round3(v)
  if not isFinite(v) then return 0 end
  return math.floor(v * 1000 + 0.5) / 1000
end

function MapSys.getCurrentLevelId()
  if type(getCurrentLevelIdentifier) == "function" then
    local ok, lvl = pcall(getCurrentLevelIdentifier)
    if ok and type(lvl) == "string" and lvl ~= "" then
      return lvl:lower()
    end
  end
  local mf = getMissionFile()
  if mf ~= "" then
    local extracted = mf:gsub("\\", "/"):match("^/?levels/([^/]+)/")
    if extracted and extracted ~= "" then
      return extracted:lower()
    end
  end
  return ""
end

function MapSys.resolveLevelTitle(levelId)
  local lid = tostring(levelId or "")
  local cl = getCoreLevels()
  if cl and type(cl.getList) == "function" and lid ~= "" then
    local ok, rawList = pcall(cl.getList)
    if ok and type(rawList) == "table" then
      for _, lvl in pairs(rawList) do
        if type(lvl) == "table" then
          local ln = trim(tostring(lvl.levelName or "")):lower()
          if ln == "" and type(lvl.fullfilename) == "string" then
            ln = (lvl.fullfilename:gsub("\\", "/"):match("^/?levels/([^/]+)/") or ""):lower()
          end
          if ln == lid then
            local title = resolveTranslatedText(lvl.title, prettifySlug(lid))
            if title ~= "" then
              return title
            end
            break
          end
        end
      end
    end
  end
  return lid ~= "" and prettifySlug(lid) or "Mapa"
end

function MapSys.isC1Level(levelId)
  if levelId == "c1" then
    return true
  end
  if type(extensions) == "table"
    and type(rawget(extensions, "nohesi_barriers")) == "table"
    and type(extensions.nohesi_barriers.isC1Level) == "function"
  then
    local ok, res = pcall(extensions.nohesi_barriers.isC1Level)
    if ok and res == true then
      return true
    end
  end
  return false
end

function MapSys.getBigMapMode()
  local bm = rawget(_G, "freeroam_bigMapMode")
  if type(bm) == "table" then
    return bm
  end
  if type(extensions) == "table" then
    local ext = rawget(extensions, "freeroam_bigMapMode")
    if type(ext) == "table" then
      return ext
    end
  end
  return nil
end

function MapSys.wrapBigMapMode()
  local bm = MapSys.getBigMapMode()
  if type(bm) ~= "table" then
    return false
  end
  if bm._nohesiWrapped == true and S.wrappedBigMap == bm then
    return true
  end

  local origToggle = bm._nohesiOrigToggleBigMap or bm.toggleBigMap
  local origEnter = bm._nohesiOrigEnterBigMap or bm.enterBigMap
  if type(origToggle) ~= "function" or type(origEnter) ~= "function" then
    return false
  end

  bm._nohesiOrigToggleBigMap = origToggle
  bm._nohesiOrigEnterBigMap = origEnter
  bm._nohesiWrapped = true
  S.wrappedBigMap = bm

  bm.toggleBigMap = function(...)
    local isActive = false
    if type(bm.bigMapActive) == "function" then
      local okA, resA = pcall(bm.bigMapActive)
      isActive = (okA and resA == true)
    end
    local isTrans = false
    if not isActive and type(bm.isTransitionActive) == "function" then
      local okT, resT = pcall(bm.isTransitionActive)
      isTrans = (okT and resT == true)
    end
    if isActive or isTrans then
      return origToggle(...)
    end

    if S.vueRoutesReady and isInMission() then
      local route = getCurrentRouteName()
      if route == "play" or route == C.HUB_ROUTE or route == "pause" or route == C.MAP_ROUTE then
        return M.toggleMap()
      end
    end
    return origToggle(...)
  end

  bm.enterBigMap = function(options, ...)
    if S.allowVanillaBigMap then
      return origEnter(options, ...)
    end
    if type(options) == "table" then
      if options.mode == "taxi" or options.missionId ~= nil or options.autoSelectPoiId ~= nil then
        return origEnter(options, ...)
      end
    end
    local career = rawget(_G, "career_career") or (type(extensions) == "table" and rawget(extensions, "career_career") or nil)
    if type(career) == "table" and type(career.isActive) == "function" then
      local okC, isCareer = pcall(career.isActive)
      if okC and isCareer == true then
        return origEnter(options, ...)
      end
    end
    if S.vueRoutesReady and isInMission() then
      return M.openMap()
    end
    return origEnter(options, ...)
  end

  logInfo("Wrapped freeroam_bigMapMode for instant zero-lag NoHesi Interactive Map.")
  return true
end

function MapSys.unwrapBigMapMode()
  local bm = S.wrappedBigMap or MapSys.getBigMapMode()
  if type(bm) == "table" and bm._nohesiWrapped then
    if type(bm._nohesiOrigToggleBigMap) == "function" then
      bm.toggleBigMap = bm._nohesiOrigToggleBigMap
    end
    if type(bm._nohesiOrigEnterBigMap) == "function" then
      bm.enterBigMap = bm._nohesiOrigEnterBigMap
    end
    bm._nohesiOrigToggleBigMap = nil
    bm._nohesiOrigEnterBigMap = nil
    bm._nohesiWrapped = nil
  end
  S.wrappedBigMap = nil
end

function MapSys.invalidateCache()
  S.mapGeometryCache = nil
  S.mapEdgeGrid = nil
end

function MapSys.simplifyPolyline2D(xs, ys, tol)
  local n = #xs
  if n == 0 then
    return {}
  end
  if n <= 2 then
    local out = {}
    for i = 1, n do
      out[#out + 1] = math.floor(xs[i] + 0.5)
      out[#out + 1] = math.floor(ys[i] + 0.5)
    end
    return out
  end

  local tolSq = tol * tol
  local keep = {}
  keep[1] = true
  keep[n] = true

  local stackA = { 1 }
  local stackB = { n }
  local sp = 1

  while sp > 0 do
    local i1 = stackA[sp]
    local i2 = stackB[sp]
    sp = sp - 1

    if i2 > i1 + 1 then
      local ax, ay = xs[i1], ys[i1]
      local bx, by = xs[i2], ys[i2]
      local dx = bx - ax
      local dy = by - ay
      local segLenSq = dx * dx + dy * dy

      local maxDistSq = -1
      local maxIdx = -1

      if segLenSq < 1e-6 then
        for i = i1 + 1, i2 - 1 do
          local ex = xs[i] - ax
          local ey = ys[i] - ay
          local dSq = ex * ex + ey * ey
          if dSq > maxDistSq then
            maxDistSq = dSq
            maxIdx = i
          end
        end
      else
        local invLenSq = 1.0 / segLenSq
        for i = i1 + 1, i2 - 1 do
          local px = xs[i]
          local py = ys[i]
          local t = ((px - ax) * dx + (py - ay) * dy) * invLenSq
          if t < 0 then t = 0 elseif t > 1 then t = 1 end
          local ex = px - (ax + t * dx)
          local ey = py - (ay + t * dy)
          local dSq = ex * ex + ey * ey
          if dSq > maxDistSq then
            maxDistSq = dSq
            maxIdx = i
          end
        end
      end

      if maxIdx > 0 and maxDistSq > tolSq then
        keep[maxIdx] = true
        sp = sp + 1
        stackA[sp] = i1
        stackB[sp] = maxIdx
        sp = sp + 1
        stackA[sp] = maxIdx
        stackB[sp] = i2
      end
    end
  end

  local out = {}
  local lastX, lastY = nil, nil
  for i = 1, n do
    if keep[i] then
      local rx = math.floor(xs[i] + 0.5)
      local ry = math.floor(ys[i] + 0.5)
      if i == 1 or i == n or rx ~= lastX or ry ~= lastY then
        out[#out + 1] = rx
        out[#out + 1] = ry
        lastX, lastY = rx, ry
      end
    end
  end
  return out
end

function MapSys.getPlayerOrCamPosition()
  if be and type(be.getPlayerVehicle) == "function" then
    local okV, veh = pcall(be.getPlayerVehicle, be, 0)
    if okV and veh and type(veh.getPosition) == "function" then
      local okP, pos = pcall(veh.getPosition, veh)
      if okP and pos and isFinite(tonumber(pos.x)) and isFinite(tonumber(pos.y)) then
        return tonumber(pos.x), tonumber(pos.y), tonumber(pos.z) or 0
      end
    end
  end
  local camExt = rawget(_G, "core_camera") or (type(extensions) == "table" and rawget(extensions, "core_camera") or nil)
  if type(camExt) == "table" and type(camExt.getPosition) == "function" then
    local okC, pos = pcall(camExt.getPosition)
    if okC and pos and isFinite(tonumber(pos.x)) and isFinite(tonumber(pos.y)) then
      return tonumber(pos.x), tonumber(pos.y), tonumber(pos.z) or 0
    end
  end
  return nil, nil, nil
end

function MapSys.buildGeometryAndGrid()
  local levelId = MapSys.getCurrentLevelId()
  local levelTitle = MapSys.resolveLevelTitle(levelId)
  local isC1 = MapSys.isC1Level(levelId)

  local mapExt = rawget(_G, "map") or (type(extensions) == "table" and rawget(extensions, "map") or nil)
  local nodes = nil
  if type(mapExt) == "table" and type(mapExt.getMap) == "function" then
    local okM, mapData = pcall(mapExt.getMap)
    if okM and type(mapData) == "table" and type(mapData.nodes) == "table" then
      nodes = mapData.nodes
    end
  end

  if not nodes or next(nodes) == nil then
    local px, py = MapSys.getPlayerOrCamPosition()
    local cx = px or 0
    local cy = py or 0
    return {
      levelId = levelId,
      levelTitle = levelTitle,
      isC1 = isC1,
      bounds = { minX = math.floor(cx - 500), maxX = math.floor(cx + 500), minY = math.floor(cy - 500), maxY = math.floor(cy + 500) },
      polylines = {},
    }, false
  end

  local cellSize = C.MAP_GRID_CELL_M
  local invCell = 1.0 / cellSize
  local cells = {}
  local edges = {}
  local edgeU = {}
  local edgeV = {}
  local edgeStyle = {}
  local adj = {}
  local seenPairs = {}

  local minX, maxX = math.huge, -math.huge
  local minY, maxY = math.huge, -math.huge
  local minZ, maxZ = math.huge, -math.huge

  for nid, node in pairs(nodes) do
    if type(node) == "table" and type(node.links) == "table" then
      for lid, link in pairs(node.links) do
        if type(link) == "table" and link.hiddenInNavi ~= true then
          local driv = tonumber(link.drivability)
          if driv == nil or driv > 0 then
            driv = driv or 1.0
            local inId = (link.inNode ~= nil) and link.inNode or lid
            local outId = (link.outNode ~= nil) and link.outNode or nid
            if inId ~= outId then
              local sa = tostring(inId)
              local sb = tostring(outId)
              local pairKey = (sa < sb) and (sa .. "\0" .. sb) or (sb .. "\0" .. sa)
              if not seenPairs[pairKey] then
                seenPairs[pairKey] = true

                local inNodeObj = nodes[inId]
                local outNodeObj = nodes[outId]
                local p1 = link.inPos or (type(inNodeObj) == "table" and inNodeObj.pos or nil)
                local p2 = link.outPos or (type(outNodeObj) == "table" and outNodeObj.pos or nil)
                if p1 and p2 then
                  local x1, y1, z1 = tonumber(p1.x), tonumber(p1.y), tonumber(p1.z)
                  local x2, y2, z2 = tonumber(p2.x), tonumber(p2.y), tonumber(p2.z)
                  if isFinite(x1) and isFinite(y1) and isFinite(z1)
                    and isFinite(x2) and isFinite(y2) and isFinite(z2)
                  then
                    local dx = x2 - x1
                    local dy = y2 - y1
                    local lenSq = dx * dx + dy * dy
                    if lenSq > 1e-4 then
                      local invLen = 1.0 / math.sqrt(lenSq)
                      local r1 = tonumber(link.inRadius)
                      if not isFinite(r1) or r1 <= 0 then
                        r1 = type(inNodeObj) == "table" and tonumber(inNodeObj.radius) or 3.5
                      end
                      if not isFinite(r1) or r1 <= 0 then r1 = 3.5 end
                      local r2 = tonumber(link.outRadius)
                      if not isFinite(r2) or r2 <= 0 then
                        r2 = type(outNodeObj) == "table" and tonumber(outNodeObj.radius) or 3.5
                      end
                      if not isFinite(r2) or r2 <= 0 then r2 = 3.5 end
                      local widthM = r1 + r2
                      if widthM < 2.0 then widthM = 2.0 elseif widthM > 40.0 then widthM = 40.0 end

                      local oneWay = (link.oneWay == true or link.oneWay == 1)
                      local paved = (driv >= 0.5)
                      local wTier
                      if widthM < 5.5 then
                        wTier = 1
                      elseif widthM < 9.5 then
                        wTier = 2
                      elseif widthM < 15.0 then
                        wTier = 3
                      else
                        wTier = 4
                      end
                      local styleKey = (oneWay and 100 or 0) + (paved and 10 or 0) + wTier

                      local eIdx = #edges + 1
                      edges[eIdx] = {
                        x1 = x1, y1 = y1, z1 = z1,
                        x2 = x2, y2 = y2, z2 = z2,
                        dx = dx, dy = dy, lenSq = lenSq,
                        dirX = dx * invLen, dirY = dy * invLen,
                        oneWay = oneWay,
                        paved = paved,
                        widthM = widthM,
                      }
                      edgeU[eIdx] = inId
                      edgeV[eIdx] = outId
                      edgeStyle[eIdx] = styleKey

                      local au = adj[inId]
                      if not au then au = {}; adj[inId] = au end
                      au[#au + 1] = eIdx

                      local av = adj[outId]
                      if not av then av = {}; adj[outId] = av end
                      av[#av + 1] = eIdx

                      local eMinX = (x1 < x2) and x1 or x2
                      local eMaxX = (x1 > x2) and x1 or x2
                      local eMinY = (y1 < y2) and y1 or y2
                      local eMaxY = (y1 > y2) and y1 or y2
                      local eMinZ = (z1 < z2) and z1 or z2
                      local eMaxZ = (z1 > z2) and z1 or z2

                      if eMinX < minX then minX = eMinX end
                      if eMaxX > maxX then maxX = eMaxX end
                      if eMinY < minY then minY = eMinY end
                      if eMaxY > maxY then maxY = eMaxY end
                      if eMinZ < minZ then minZ = eMinZ end
                      if eMaxZ > maxZ then maxZ = eMaxZ end

                      local cx1 = math.floor(eMinX * invCell)
                      local cx2 = math.floor(eMaxX * invCell)
                      local cy1 = math.floor(eMinY * invCell)
                      local cy2 = math.floor(eMaxY * invCell)
                      for cx = cx1, cx2 do
                        local col = cells[cx]
                        if not col then col = {}; cells[cx] = col end
                        for cy = cy1, cy2 do
                          local bucket = col[cy]
                          if not bucket then bucket = {}; col[cy] = bucket end
                          bucket[#bucket + 1] = eIdx
                        end
                      end
                    end
                  end
                end
              end
            end
          end
        end
      end
    end
  end

  if #edges == 0 then
    local px, py = MapSys.getPlayerOrCamPosition()
    local cx = px or 0
    local cy = py or 0
    return {
      levelId = levelId,
      levelTitle = levelTitle,
      isC1 = isC1,
      bounds = { minX = math.floor(cx - 500), maxX = math.floor(cx + 500), minY = math.floor(cy - 500), maxY = math.floor(cy + 500) },
      polylines = {},
    }, false
  end

  local function isChainNode(nodeId)
    local inc = adj[nodeId]
    return inc ~= nil and #inc == 2 and edgeStyle[inc[1]] == edgeStyle[inc[2]]
  end

  local visited = {}
  local rawChains = {}
  local totalRawVerts = 0

  local function traceChain(startNode, startEdge)
    local e0 = edges[startEdge]
    local xs = {}
    local ys = {}
    local curNode = startNode
    local curEdge = startEdge
    local sumW = 0
    local segCount = 0

    if curNode == edgeU[curEdge] then
      xs[1], ys[1] = e0.x1, e0.y1
    else
      xs[1], ys[1] = e0.x2, e0.y2
    end

    while curEdge ~= nil and not visited[curEdge] do
      visited[curEdge] = true
      local e = edges[curEdge]
      sumW = sumW + e.widthM
      segCount = segCount + 1

      local nextNode
      if curNode == edgeU[curEdge] then
        nextNode = edgeV[curEdge]
        xs[#xs + 1] = e.x2
        ys[#ys + 1] = e.y2
      else
        nextNode = edgeU[curEdge]
        xs[#xs + 1] = e.x1
        ys[#ys + 1] = e.y1
      end

      if not isChainNode(nextNode) then
        break
      end
      local inc = adj[nextNode]
      local nextEdge = (inc[1] == curEdge) and inc[2] or inc[1]
      curNode = nextNode
      curEdge = nextEdge
    end

    if #xs >= 2 then
      totalRawVerts = totalRawVerts + #xs
      rawChains[#rawChains + 1] = {
        xs = xs,
        ys = ys,
        widthM = MapSys.round1(sumW / math.max(1, segCount)),
        oneWay = e0.oneWay,
        paved = e0.paved,
      }
    end
  end

  -- Pass 1: Trace all chains starting from junctions, endpoints, and style transitions
  for nid, inc in pairs(adj) do
    if not isChainNode(nid) then
      for i = 1, #inc do
        local eIdx = inc[i]
        if not visited[eIdx] then
          traceChain(nid, eIdx)
        end
      end
    end
  end

  -- Pass 2: Trace closed degree-2 road loops (e.g., highway rings / roundabouts)
  for eIdx = 1, #edges do
    if not visited[eIdx] then
      traceChain(edgeU[eIdx], eIdx)
    end
  end

  local dpTol = (isC1 or totalRawVerts < 3000) and 8.0 or 12.0
  local polylines = {}
  for i = 1, #rawChains do
    local ch = rawChains[i]
    local pts = MapSys.simplifyPolyline2D(ch.xs, ch.ys, dpTol)
    if #pts >= 4 then
      polylines[#polylines + 1] = {
        widthM = ch.widthM,
        oneWay = ch.oneWay,
        paved = ch.paved,
        pts = pts,
      }
    end
  end

  local geo = {
    levelId = levelId,
    levelTitle = levelTitle,
    isC1 = isC1,
    bounds = {
      minX = math.floor(minX),
      maxX = math.ceil(maxX),
      minY = math.floor(minY),
      maxY = math.ceil(maxY),
    },
    polylines = polylines,
  }

  S.mapGeometryCache = geo
  S.mapEdgeGrid = {
    cellSize = cellSize,
    invCell = invCell,
    cells = cells,
    edges = edges,
    minZ = minZ,
    maxZ = maxZ,
  }

  logInfo(string.format(
    "Built vector map cache for '%s' (%d edges -> %d polylines, tol=%.0fm).",
    tostring(levelId),
    #edges,
    #polylines,
    dpTol
  ))
  return geo, true
end

function MapSys.snapMapPointToRoad(worldX, worldY, hintZ)
  if not S.mapEdgeGrid then
    M.getMapGeometry()
  end

  local refZ = nil
  local hz = tonumber(hintZ)
  if isFinite(hz) then
    refZ = hz
  else
    local _, _, pz = MapSys.getPlayerOrCamPosition()
    if isFinite(pz) then
      refZ = pz
    end
  end

  local grid = S.mapEdgeGrid
  local matched = nil

  if type(grid) == "table" and type(grid.cells) == "table" and type(grid.edges) == "table" then
    local cells = grid.cells
    local edges = grid.edges
    local invCell = grid.invCell

    local function searchRadius(radiusM)
      local radSq = radiusM * radiusM
      local cx1 = math.floor((worldX - radiusM) * invCell)
      local cx2 = math.floor((worldX + radiusM) * invCell)
      local cy1 = math.floor((worldY - radiusM) * invCell)
      local cy2 = math.floor((worldY + radiusM) * invCell)

      local seen = {}
      local hits = {}
      local minDistSq = math.huge
      local closestHit = nil

      for cx = cx1, cx2 do
        local col = cells[cx]
        if col then
          for cy = cy1, cy2 do
            local bucket = col[cy]
            if bucket then
              for i = 1, #bucket do
                local eIdx = bucket[i]
                if not seen[eIdx] then
                  seen[eIdx] = true
                  local e = edges[eIdx]
                  local t = ((worldX - e.x1) * e.dx + (worldY - e.y1) * e.dy) / e.lenSq
                  if t < 0 then t = 0 elseif t > 1 then t = 1 end
                  local px = e.x1 + e.dx * t
                  local py = e.y1 + e.dy * t
                  local ex = worldX - px
                  local ey = worldY - py
                  local dSq = ex * ex + ey * ey
                  if dSq <= radSq then
                    local pz = e.z1 + (e.z2 - e.z1) * t
                    local h = {
                      x = px,
                      y = py,
                      z = pz,
                      dirX = e.dirX,
                      dirY = e.dirY,
                      distSq = dSq,
                    }
                    hits[#hits + 1] = h
                    if dSq < minDistSq then
                      minDistSq = dSq
                      closestHit = h
                    end
                  end
                end
              end
            end
          end
        end
      end

      if not closestHit then
        return nil
      end
      if #hits == 1 then
        return closestHit
      end

      -- Multi-deck disambiguation: inspect edges within 15m XY of the closest projection
      local xyLim = math.min(radiusM, math.max(15.0, math.sqrt(minDistSq) + 15.0))
      local xyLimSq = xyLim * xyLim
      local hasMultiDeck = false
      for i = 1, #hits do
        local h = hits[i]
        if h.distSq <= xyLimSq and math.abs(h.z - closestHit.z) >= 4.0 then
          hasMultiDeck = true
          break
        end
      end
      if not hasMultiDeck then
        return closestHit
      end

      local best = nil
      for i = 1, #hits do
        local h = hits[i]
        if h.distSq <= xyLimSq then
          if not best then
            best = h
          elseif refZ ~= nil then
            local dzH = math.abs(h.z - refZ)
            local dzB = math.abs(best.z - refZ)
            if math.abs(dzH - dzB) < 2.5 then
              if h.distSq < best.distSq then
                best = h
              end
            elseif dzH < dzB then
              best = h
            end
          else
            if math.abs(h.z - best.z) < 2.5 then
              if h.distSq < best.distSq then
                best = h
              end
            elseif h.z > best.z then
              best = h
            end
          end
        end
      end
      return best or closestHit
    end

    matched = searchRadius(60.0) or searchRadius(250.0)
  end

  if matched then
    local hitZ = matched.z
    if be and type(be.getSurfaceHeightBelow) == "function" and type(vec3) == "function" then
      local okS, sz = pcall(be.getSurfaceHeightBelow, be, vec3(matched.x, matched.y, matched.z + 3.0))
      if okS and isFinite(sz) and math.abs(sz - matched.z) <= 6.0 then
        hitZ = sz
      end
    end
    return matched.x, matched.y, hitZ, matched.dirX, matched.dirY, true
  end

  -- Off-road fallback (no navgraph edge within 250m)
  local topZ = (type(grid) == "table" and isFinite(grid.maxZ) and (grid.maxZ + 200.0))
    or (refZ and (refZ + 200.0))
    or 1500.0
  local hitZ = nil

  if type(castRayStatic) == "function" and type(vec3) == "function" then
    local okRay, dist = pcall(castRayStatic, vec3(worldX, worldY, topZ), vec3(0, 0, -1), 2500)
    if okRay and isFinite(dist) and dist > 0 and dist < 2499 then
      hitZ = topZ - dist
    end
  end
  if not isFinite(hitZ) and be and type(be.getSurfaceHeightBelow) == "function" and type(vec3) == "function" then
    local okS, sz = pcall(be.getSurfaceHeightBelow, be, vec3(worldX, worldY, topZ))
    if okS and isFinite(sz) and sz > -1e4 then
      hitZ = sz
    end
  end
  if not isFinite(hitZ) then
    local ct = rawget(_G, "core_terrain") or (type(extensions) == "table" and rawget(extensions, "core_terrain") or nil)
    if type(ct) == "table" and type(ct.getTerrainHeight) == "function" and type(vec3) == "function" then
      local okT, tz = pcall(ct.getTerrainHeight, vec3(worldX, worldY, 0))
      if okT and isFinite(tz) and tz > -1e4 then
        hitZ = tz
      end
    end
  end
  if not isFinite(hitZ) then
    hitZ = refZ or 0
  end

  return worldX, worldY, hitZ, 0, 1, false
end

function M.openMap()
  if not isInMission() then
    return false
  end
  S.allowVanillaBigMap = false
  S.allowVanillaOptions = false
  clearPendingPlayNav()
  S.mapEntitiesAccum = 0
  S.pendingHubTab = "map"
  S.activeHubTab = "map"
  if getCurrentRouteName() == C.HUB_ROUTE then
    if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
      pcall(guihooks.trigger, "NoHesiSetTab", { tab = "map" })
    end
    return true
  end
  return (navigateRoute(C.HUB_ROUTE, {}))
end

function M.closeMap()
  if not isInMission() then
    return false
  end
  S.mapEntitiesAccum = 0
  local curRoute = getCurrentRouteName()
  if curRoute == C.MAP_ROUTE then
    return (navigateRoute("play", {}))
  end
  if curRoute == C.HUB_ROUTE and S.activeHubTab == "map" then
    return M.closeHub()
  end
  return true
end

function M.toggleMap()
  if not isInMission() then
    return false
  end
  local curRoute = getCurrentRouteName()
  if curRoute == C.MAP_ROUTE then
    return M.closeMap()
  end
  if curRoute == C.HUB_ROUTE and S.activeHubTab == "map" then
    return M.closeHub()
  end
  return M.openMap()
end

function M.openVanillaBigMap()
  if not isInMission() then
    return false
  end
  S.allowVanillaBigMap = true
  local bm = MapSys.getBigMapMode()
  if not bm and type(extensions) == "table" and type(extensions.load) == "function" then
    pcall(extensions.load, "freeroam_bigMapMode")
    bm = MapSys.getBigMapMode()
  end
  if type(bm) == "table" then
    local enterFn = bm._nohesiOrigEnterBigMap or bm.enterBigMap
    if type(enterFn) == "function" then
      local ok, err = pcall(enterFn, { ignoreUiStateChange = false })
      if ok then
        return true
      end
      logWarn("openVanillaBigMap enterBigMap failed: " .. tostring(err))
    end
  end
  S.allowVanillaBigMap = false
  return (navigateRoute("bigmap", {}))
end

function M.onDeactivateBigMapCallback()
  S.allowVanillaBigMap = false
end

function M.onNavgraphReloaded()
  MapSys.invalidateCache()
end

function M.getMapGeometry()
  local curLevel = MapSys.getCurrentLevelId()
  if type(S.mapGeometryCache) == "table" and S.mapGeometryCache.levelId == curLevel then
    return S.mapGeometryCache
  end
  local geo = MapSys.buildGeometryAndGrid()
  return geo
end

function M.getMapEntities()
  local player = nil
  local localPid = -1
  if be and type(be.getPlayerVehicleID) == "function" then
    local okId, pid = pcall(be.getPlayerVehicleID, be, 0)
    if okId and type(pid) == "number" then
      localPid = pid
    end
  end

  if be and type(be.getPlayerVehicle) == "function" then
    local okV, veh = pcall(be.getPlayerVehicle, be, 0)
    if okV and veh then
      local okP, pos = pcall(veh.getPosition, veh)
      if okP and pos and isFinite(tonumber(pos.x)) and isFinite(tonumber(pos.y)) then
        local yawRad = 0
        if type(veh.getDirectionVector) == "function" then
          local okD, dir = pcall(veh.getDirectionVector, veh)
          if okD and dir and isFinite(tonumber(dir.x)) and isFinite(tonumber(dir.y)) then
            yawRad = math.atan2(tonumber(dir.y), tonumber(dir.x))
          end
        end
        local spdKmh = 0
        if type(veh.getVelocity) == "function" then
          local okVel, vel = pcall(veh.getVelocity, veh)
          if okVel and vel then
            local vx, vy, vz = tonumber(vel.x) or 0, tonumber(vel.y) or 0, tonumber(vel.z) or 0
            spdKmh = math.floor(math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6 + 0.5)
          end
        end
        player = {
          x = MapSys.round2(tonumber(pos.x)),
          y = MapSys.round2(tonumber(pos.y)),
          z = MapSys.round2(tonumber(pos.z) or 0),
          yawRad = MapSys.round3(yawRad),
          speedKmh = spdKmh,
        }
      end
    end
  end

  if not player then
    local camExt = rawget(_G, "core_camera") or (type(extensions) == "table" and rawget(extensions, "core_camera") or nil)
    if type(camExt) == "table" and type(camExt.getPosition) == "function" then
      local okC, pos = pcall(camExt.getPosition)
      if okC and pos and isFinite(tonumber(pos.x)) and isFinite(tonumber(pos.y)) then
        local yawRad = 0
        if type(camExt.getForward) == "function" then
          local okF, fwd = pcall(camExt.getForward)
          if okF and fwd and isFinite(tonumber(fwd.x)) and isFinite(tonumber(fwd.y)) then
            yawRad = math.atan2(tonumber(fwd.y), tonumber(fwd.x))
          end
        end
        player = {
          x = MapSys.round2(tonumber(pos.x)),
          y = MapSys.round2(tonumber(pos.y)),
          z = MapSys.round2(tonumber(pos.z) or 0),
          yawRad = MapSys.round3(yawRad),
          speedKmh = 0,
        }
      end
    end
  end

  local isMultiplayer = false
  local mainExt = (type(extensions) == "table") and rawget(extensions, "nohesi_main") or nil
  if type(mainExt) == "table" and type(mainExt.getState) == "function" then
    local okSt, st = pcall(mainExt.getState)
    if okSt and type(st) == "table" and st.isMultiplayer == true then
      isMultiplayer = true
    end
  end
  if not isMultiplayer then
    local mpNet = getBeamMPNet()
    if mpNet and type(mpNet.isMPSession) == "function" then
      local okMp, resMp = pcall(mpNet.isMPSession)
      if okMp and resMp == true then
        isMultiplayer = true
      end
    end
  end

  local mapExt = rawget(_G, "map") or (type(extensions) == "table" and rawget(extensions, "map") or nil)
  local mapObjs = (type(mapExt) == "table" and type(mapExt.objects) == "table") and mapExt.objects or nil

  local friends = {}
  local traffic = {}
  local seenTrafficIds = {}

  local function isMapTrafficVehicle(vehObj, vData)
    if type(vData) == "table" then
      local jbm = type(vData.jbeam) == "string" and vData.jbeam:lower() or ""
      if jbm == "simple_traffic" or vData.isTraffic == true or vData.isTraffic == "true" then
        return true
      end
    end
    if vehObj then
      if type(vehObj.getJBeamFilename) == "function" then
        local okJ, jbm = pcall(vehObj.getJBeamFilename, vehObj)
        if okJ and type(jbm) == "string" and jbm:lower() == "simple_traffic" then
          return true
        end
      end
      if type(vehObj.getDynDataFieldbyName) == "function" then
        local okD, dyn = pcall(vehObj.getDynDataFieldbyName, vehObj, "isTraffic", 0)
        if okD and dyn == "true" then
          return true
        end
      end
    end
    return false
  end

  if isMultiplayer and type(MPVehicleGE) == "table" and type(MPVehicleGE.getVehicles) == "function" then
    local okMpV, mpVehs = pcall(MPVehicleGE.getVehicles)
    if okMpV and type(mpVehs) == "table" then
      local seenFriends = {}
      for _, vData in pairs(mpVehs) do
        if type(vData) == "table" then
          local gId = tonumber(vData.gameVehicleID)
          if gId and gId >= 0 and gId ~= localPid and not seenFriends[gId] then
            local vehObj = nil
            if be and type(be.getObjectByID) == "function" then
              local okObj, rawObj = pcall(be.getObjectByID, be, gId)
              if okObj and rawObj then
                vehObj = rawObj
              end
            end

            -- Classify synced simple_traffic / isTraffic vehicles as TRAFFIC (never remote players!)
            if isMapTrafficVehicle(vehObj, vData) then
              if not seenTrafficIds[gId] then
                seenTrafficIds[gId] = true
                local mObj = mapObjs and mapObjs[gId] or nil
                local tx, ty, tz = nil, nil, nil
                if mObj and mObj.pos then
                  tx = tonumber(mObj.pos.x)
                  ty = tonumber(mObj.pos.y)
                  tz = tonumber(mObj.pos.z)
                elseif vehObj and type(vehObj.getPosition) == "function" then
                  local okP, pos = pcall(vehObj.getPosition, vehObj)
                  if okP and pos then
                    tx, ty, tz = tonumber(pos.x), tonumber(pos.y), tonumber(pos.z)
                  end
                end
                if isFinite(tx) and isFinite(ty) then
                  traffic[#traffic + 1] = MapSys.round1(tx)
                  traffic[#traffic + 1] = MapSys.round1(ty)
                  traffic[#traffic + 1] = MapSys.round1(isFinite(tz) and tz or 0)
                end
              end
            else
              local isOwn = false
              if type(MPVehicleGE.isOwn) == "function" then
                local okOwn, own = pcall(MPVehicleGE.isOwn, gId)
                if okOwn and own == true then
                  isOwn = true
                end
              end
              if not isOwn then
                seenFriends[gId] = true
                if not (vehObj and isUnicycleVehicle(vehObj)) then
                  local mObj = mapObjs and mapObjs[gId] or nil
                  local fx, fy, fz = nil, nil, nil
                  local yawRad = 0
                  local spdKmh = 0

                  if mObj and mObj.pos then
                    fx = tonumber(mObj.pos.x)
                    fy = tonumber(mObj.pos.y)
                    fz = tonumber(mObj.pos.z)
                    if mObj.dirVec and isFinite(tonumber(mObj.dirVec.x)) and isFinite(tonumber(mObj.dirVec.y)) then
                      yawRad = math.atan2(tonumber(mObj.dirVec.y), tonumber(mObj.dirVec.x))
                    end
                    if mObj.vel then
                      local vx, vy, vz = tonumber(mObj.vel.x) or 0, tonumber(mObj.vel.y) or 0, tonumber(mObj.vel.z) or 0
                      spdKmh = math.floor(math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6 + 0.5)
                    end
                  elseif vehObj and type(vehObj.getPosition) == "function" then
                    local okP, pos = pcall(vehObj.getPosition, vehObj)
                    if okP and pos then
                      fx, fy, fz = tonumber(pos.x), tonumber(pos.y), tonumber(pos.z)
                    end
                    if type(vehObj.getDirectionVector) == "function" then
                      local okD, dir = pcall(vehObj.getDirectionVector, vehObj)
                      if okD and dir and isFinite(tonumber(dir.x)) and isFinite(tonumber(dir.y)) then
                        yawRad = math.atan2(tonumber(dir.y), tonumber(dir.x))
                      end
                    end
                    if type(vehObj.getVelocity) == "function" then
                      local okVel, vel = pcall(vehObj.getVelocity, vehObj)
                      if okVel and vel then
                        local vx, vy, vz = tonumber(vel.x) or 0, tonumber(vel.y) or 0, tonumber(vel.z) or 0
                        spdKmh = math.floor(math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6 + 0.5)
                      end
                    end
                  end

                  if isFinite(fx) and isFinite(fy) then
                    local pName = (type(vData.ownerName) == "string" and vData.ownerName ~= "")
                      and vData.ownerName
                      or ("Jogador #" .. tostring(gId))
                    friends[#friends + 1] = {
                      vehId = gId,
                      name = pName,
                      x = MapSys.round2(fx),
                      y = MapSys.round2(fy),
                      z = MapSys.round2(isFinite(fz) and fz or 0),
                      yawRad = MapSys.round3(yawRad),
                      speedKmh = spdKmh,
                      model = type(vData.jbeam) == "string" and vData.jbeam or "",
                    }
                  end
                end
              end
            end
          end
        end
      end
    end
  end

  local gt = rawget(_G, "gameplay_traffic") or (type(extensions) == "table" and rawget(extensions, "gameplay_traffic") or nil)
  if type(gt) == "table" and type(gt.getTrafficList) == "function" and mapObjs then
    local okTr, tList = pcall(gt.getTrafficList)
    if okTr and type(tList) == "table" then
      for i = 1, #tList do
        local tid = tList[i]
        if not seenTrafficIds[tid] then
          seenTrafficIds[tid] = true
          local tObj = mapObjs[tid]
          if tObj and tObj.pos then
            local tx, ty, tz = tonumber(tObj.pos.x), tonumber(tObj.pos.y), tonumber(tObj.pos.z)
            if isFinite(tx) and isFinite(ty) then
              traffic[#traffic + 1] = MapSys.round1(tx)
              traffic[#traffic + 1] = MapSys.round1(ty)
              traffic[#traffic + 1] = MapSys.round1(isFinite(tz) and tz or 0)
            end
          end
        end
      end
    end
  end

  local spawns = {}
  if type(mainExt) == "table" and type(mainExt.getMapSpawnZones) == "function" then
    local okSp, spList = pcall(mainExt.getMapSpawnZones)
    if okSp and type(spList) == "table" then
      spawns = spList
    end
  end

  local speedTraps = {}
  if type(mainExt) == "table" and type(mainExt.getMapSpeedTraps) == "function" then
    local okSt, stList = pcall(mainExt.getMapSpeedTraps)
    if okSt and type(stList) == "table" then
      speedTraps = stList
    end
  end

  local barriers = {}
  local levelId = MapSys.getCurrentLevelId()
  local isC1 = MapSys.isC1Level(levelId)
  local loopEnabled = false
  local barExt = (type(extensions) == "table") and rawget(extensions, "nohesi_barriers") or nil
  if type(barExt) == "table" then
    if type(barExt.getMapBarriers) == "function" then
      local okB, bList = pcall(barExt.getMapBarriers)
      if okB and type(bList) == "table" then
        barriers = bList
      end
    end
    if type(barExt.isLoopActive) == "function" then
      local okL, lActive = pcall(barExt.isLoopActive)
      if okL and lActive == true then
        loopEnabled = true
      end
    end
  end

  local gpsTarget = nil
  local gpsPathLength = 0
  local gm = rawget(_G, "core_groundMarkers") or (type(extensions) == "table" and rawget(extensions, "core_groundMarkers") or nil)
  if type(gm) == "table" and type(gm.currentlyHasTarget) == "function" then
    local okHas, hasTarget = pcall(gm.currentlyHasTarget)
    if okHas and hasTarget == true then
      if type(gm.getTargetPos) == "function" then
        local okTp, tp = pcall(gm.getTargetPos)
        if okTp and tp and isFinite(tonumber(tp.x)) and isFinite(tonumber(tp.y)) then
          gpsTarget = {
            x = MapSys.round2(tonumber(tp.x)),
            y = MapSys.round2(tonumber(tp.y)),
            z = MapSys.round2(tonumber(tp.z) or 0),
          }
        end
      end
      if type(gm.getPathLength) == "function" then
        local okLen, pLen = pcall(gm.getPathLength)
        if okLen and isFinite(tonumber(pLen)) then
          gpsPathLength = MapSys.round1(tonumber(pLen))
        end
      end
    end
  end

  return {
    player = player,
    friends = friends,
    traffic = traffic,
    spawns = spawns,
    speedTraps = speedTraps,
    barriers = barriers,
    gpsTarget = gpsTarget,
    gpsPathLength = gpsPathLength,
    isC1 = isC1,
    loopEnabled = loopEnabled,
    isMultiplayer = isMultiplayer,
  }
end

function M.teleportToWorldPos(worldX, worldY, hintZ)
  if not isInMission() then
    return { ok = false, error = "Nenhuma sessão ativa." }
  end
  local wx = tonumber(worldX)
  local wy = tonumber(worldY)
  if not isFinite(wx) or not isFinite(wy) then
    return { ok = false, error = "Coordenadas inválidas." }
  end
  if type(vec3) ~= "function" or type(quat) ~= "function" then
    return { ok = false, error = "Matemática vetorial indisponível." }
  end

  local snapX, snapY, hitZ, dirX, dirY = MapSys.snapMapPointToRoad(wx, wy, hintZ)
  local targetPos = vec3(snapX, snapY, hitZ + 0.4)
  local targetRot = quat(0, 0, 0, 1)
  if type(quatFromDir) == "function" then
    local okQ, q = pcall(quatFromDir, vec3(dirX, dirY, 0), vec3(0, 0, 1))
    if okQ and q then
      targetRot = q
    end
  end

  local veh = (be and type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
  local canTeleportExisting = false
  local isWalking = false

  if veh then
    if isUnicycleVehicle(veh) then
      isWalking = true
    else
      canTeleportExisting = true
      if type(MPVehicleGE) == "table" and type(MPVehicleGE.isOwn) == "function" then
        local okId, vehId = pcall(function() return veh:getID() end)
        if okId and vehId ~= nil then
          local okOwn, own = pcall(MPVehicleGE.isOwn, vehId)
          if okOwn and own == false then
            canTeleportExisting = false
          end
        end
      end
    end
  end

  if canTeleportExisting then
    local spMod = rawget(_G, "spawn") or (type(extensions) == "table" and extensions.spawn or nil)
    if not spMod or type(spMod.safeTeleport) ~= "function" then
      return { ok = false, error = "spawn.safeTeleport indisponível." }
    end
    local okTp, errTp = pcall(spMod.safeTeleport, veh, targetPos, targetRot, false, nil, true, true, true)
    if not okTp then
      logWarn("teleportToWorldPos safeTeleport failed: " .. tostring(errTp))
      return { ok = false, error = tostring(errTp) }
    end
  else
    if isWalking then
      local walkExt = rawget(_G, "gameplay_walk") or (type(extensions) == "table" and rawget(extensions, "gameplay_walk") or nil)
      if type(walkExt) == "table" and type(walkExt.setWalkingMode) == "function" then
        pcall(walkExt.setWalkingMode, false, nil, nil, true)
      end
    end
    local cv = getCoreVehicles()
    if not cv or type(cv.spawnNewVehicle) ~= "function" then
      return { ok = false, error = "core_vehicles.spawnNewVehicle indisponível." }
    end

    local model = "etkc"
    local configKey = nil
    local mainExt = (type(extensions) == "table") and rawget(extensions, "nohesi_main") or nil
    if type(mainExt) == "table" and type(mainExt.getConfig) == "function" then
      local okCfg, mainCfg = pcall(mainExt.getConfig)
      if okCfg and type(mainCfg) == "table" then
        local m = trim(tostring(mainCfg.starterVehicleModel or ""))
        if m ~= "" then
          model = m
        end
        local c = trim(tostring(mainCfg.starterVehicleConfig or ""))
        if c ~= "" then
          configKey = c
        end
      end
    end

    local opts = {
      config = configKey,
      pos = targetPos,
      rot = targetRot,
      autoEnterVehicle = true,
    }
    local okSp, resSp = pcall(cv.spawnNewVehicle, model, opts)
    if not (okSp and resSp) and model ~= "etkc" then
      opts.config = nil
      okSp, resSp = pcall(cv.spawnNewVehicle, "etkc", opts)
    end
    if not (okSp and resSp) then
      logWarn("teleportToWorldPos spawnNewVehicle failed: " .. tostring(resSp))
      return { ok = false, error = tostring(resSp) }
    end
    notifyStarterApplied()
  end

  local mainExt = (type(extensions) == "table") and rawget(extensions, "nohesi_main") or nil
  if type(mainExt) == "table" and type(mainExt.clearCrashCooldownForTeleport) == "function" then
    pcall(mainExt.clearCrashCooldownForTeleport)
  end

  M.closeMap()
  return {
    ok = true,
    x = MapSys.round2(snapX),
    y = MapSys.round2(snapY),
    z = MapSys.round2(hitZ),
  }
end

function M.teleportToSpawn(zoneId)
  local mainExt = (type(extensions) == "table") and rawget(extensions, "nohesi_main") or nil
  if type(mainExt) == "table" and type(mainExt.teleportToSpawn) == "function" then
    local ok, res = pcall(mainExt.teleportToSpawn, zoneId)
    if ok then
      return res
    end
  end
  return false
end

function M.setGpsTarget(worldX, worldY, hintZ)
  if not isInMission() then
    return { ok = false, error = "Nenhuma sessão ativa." }
  end
  local wx = tonumber(worldX)
  local wy = tonumber(worldY)
  if not isFinite(wx) or not isFinite(wy) then
    return { ok = false, error = "Coordenadas inválidas." }
  end
  if type(vec3) ~= "function" then
    return { ok = false, error = "vec3 indisponível." }
  end

  local snapX, snapY, hitZ = MapSys.snapMapPointToRoad(wx, wy, hintZ)
  local gm = rawget(_G, "core_groundMarkers") or (type(extensions) == "table" and rawget(extensions, "core_groundMarkers") or nil)
  if not gm and type(extensions) == "table" and type(extensions.load) == "function" then
    pcall(extensions.load, "core_groundMarkers")
    gm = rawget(_G, "core_groundMarkers") or rawget(extensions, "core_groundMarkers")
  end
  if type(gm) ~= "table" or type(gm.setPath) ~= "function" then
    return { ok = false, error = "core_groundMarkers indisponível." }
  end

  local okSet, errSet = pcall(gm.setPath, vec3(snapX, snapY, hitZ), {
    clearPathOnReachingTarget = true,
    async = true,
  })
  if not okSet then
    logWarn("core_groundMarkers.setPath failed: " .. tostring(errSet))
    return { ok = false, error = tostring(errSet) }
  end

  return {
    ok = true,
    x = MapSys.round2(snapX),
    y = MapSys.round2(snapY),
    z = MapSys.round2(hitZ),
  }
end

function M.clearGpsTarget()
  local gm = rawget(_G, "core_groundMarkers") or (type(extensions) == "table" and rawget(extensions, "core_groundMarkers") or nil)
  if type(gm) == "table" and type(gm.setPath) == "function" then
    pcall(gm.setPath, nil)
  end
  return { ok = true }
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

  if fromName == "bigmap" and toName ~= "bigmap" then
    S.allowVanillaBigMap = false
  end

  if toName == "nohesiMain" then
    S.useVanillaMenu = false
    S.explicitVanillaMenuRequest = false
    S.allowVanillaOptions = false
    S.allowVanillaBigMap = false
    S.pendingRedirectToMain = false
    S.redirectRetries = 0
    S.redirectDelay = 0
    if type(extensions) == "table" then
      local gp = rawget(extensions, "nohesi_gamepad_nav")
      if type(gp) == "table" and type(gp.setUiState) == "function" then
        pcall(gp.setUiState, true, false)
      end
    end
    return
  end

  if toName == "nohesiOS" or toName == "nohesiOptions" or toName == "play" or toName == "pause" or toName == C.MAP_ROUTE then
    if toName ~= "nohesiOptions" then
      S.allowVanillaOptions = false
    end
    if toName == C.MAP_ROUTE then
      S.allowVanillaBigMap = false
      S.mapEntitiesAccum = 0
    end
    if toName ~= "pause" then
      clearPendingPlayNav()
    end
    if type(extensions) == "table" then
      local gp = rawget(extensions, "nohesi_gamepad_nav")
      if type(gp) == "table" and type(gp.setUiState) == "function" then
        local uiOpen = (toName == "nohesiOS" or toName == "nohesiOptions" or toName == C.MAP_ROUTE)
        pcall(gp.setUiState, uiOpen, false)
      end
    end
  end

  if toName == "menu" then
    if type(extensions) == "table" then
      local gp = rawget(extensions, "nohesi_gamepad_nav")
      if type(gp) == "table" and type(gp.setUiState) == "function" then
        pcall(gp.setUiState, false, false)
      end
    end
    -- ONLY stay on vanilla menu if the user explicitly clicked Menu Clássico / closeHub!
    -- Otherwise (e.g. BeamNG's 19s boot `show main menu (true)`), snap right back to nohesiMain!
    if S.explicitVanillaMenuRequest == true then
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
  if type(gs) == "table" and type(gs.appLayout) == "string" then
    S.lastGameStateAppLayout = gs.appLayout
  end
  if isInMission()
    and type(gs) == "table"
    and (gs.appLayout == "freeroam" or gs.appLayout == "beammp")
    and not S.userOverrodeHudLayout
  then
    S.appliedLayoutMode = nil
    S.pendingHudReapply = true
    -- Give BeamMP-Chat Angular $scope.init time to finish before swapping to NoHesi MP layout
    S.hudReapplyDelay = (gs.appLayout == "beammp") and 0.45 or 0.15
  end
end

function M.onClientStartMission()
  S.useVanillaMenu = false
  S.explicitVanillaMenuRequest = false
  S.mpActivatedMods = {}
  S.mpActivatedCount = 0
  S.mpLastModName = ""
  S.allowVanillaBigMap = false
  S.pendingRedirectToMain = false
  S.redirectRetries = 0
  S.redirectDelay = 0
  S.userOverrodeHudLayout = false
  S.appliedLayoutMode = nil
  S.lastGameStateAppLayout = nil
  S.mapEntitiesAccum = 0
  MapSys.invalidateCache()
  MapSys.wrapBigMapMode()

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
  MapSys.invalidateCache()
  clearMissionPauseRoute()
  clearPendingPlayNav()
  S.allowVanillaBigMap = false
  S.mapEntitiesAccum = 0
  S.pendingHudReapply = false
  S.hudReapplyDelay = 0
  S.appliedLayoutMode = nil
  S.lastGameStateAppLayout = nil
  S.radialRegistered = false
  S.pendingRadialRegister = false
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
    S.explicitVanillaMenuRequest = false
    S.allowVanillaBigMap = false
    S.pendingRedirectToMain = false
    S.redirectRetries = 0
    S.redirectDelay = 0
    S.userOverrodeHudLayout = false

    if S.vueRoutesReady then
      setPauseRoute("nohesiOS")
    end
    MapSys.wrapBigMapMode()
    ensureGameplayRoute()
    registerNoHesiRadialEntries()
    if not S.radialRegistered then
      S.pendingRadialRegister = true
    end
  elseif readyState == 0 then
    MapSys.invalidateCache()
    clearMissionPauseRoute()
    clearPendingPlayNav()
    S.allowVanillaBigMap = false
    S.mapEntitiesAccum = 0
    S.pendingHudReapply = false
    S.hudReapplyDelay = 0
    S.appliedLayoutMode = nil
    S.lastGameStateAppLayout = nil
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

  -- 0b. Lazy freeroam_bigMapMode wrap if loaded after mission start
  if S.wrappedBigMap == nil and isInMission() then
    MapSys.wrapBigMapMode()
  end

  -- 0c. 4 Hz Interactive Vector Map live entities push (STRICTLY gated on map route or Hub map tab: zero overhead while driving!)
  local curRoute = (S.vueRoutesReady and isInMission()) and getCurrentRouteName() or ""
  if (curRoute == C.MAP_ROUTE) or (curRoute == C.HUB_ROUTE and S.activeHubTab == "map") then
    S.mapEntitiesAccum = S.mapEntitiesAccum + dt
    if S.mapEntitiesAccum >= C.MAP_ENTITIES_INTERVAL then
      S.mapEntitiesAccum = 0
      if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
        pcall(guihooks.trigger, "NoHesiMapEntities", M.getMapEntities())
      end
    end
  elseif S.mapEntitiesAccum ~= 0 then
    S.mapEntitiesAccum = 0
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
        local curRoute = getCurrentRouteName()
        if (curRoute == "menu" or curRoute == "" or curRoute == "unknown") and M.shouldAutoOpenNoHesiMain() then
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
        M.applyNoHesiLayout(true)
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
        if route == "play" or route == "nohesiOS" or route == C.MAP_ROUTE then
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
  MapSys.wrapBigMapMode()
  if type(extensions) == "table" and rawget(extensions, "nohesi_gamepad_nav") == nil and type(extensions.load) == "function" then
    pcall(extensions.load, "nohesi_gamepad_nav")
  end
  logInfo("NoHesi OS v4.3.0 GE Lua backend loaded.")
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiOsReady", {
      shouldAutoOpen = M.shouldAutoOpenNoHesiMain(),
    })
  end
end

function M.onExtensionUnloaded()
  MapSys.unwrapBigMapMode()
  MapSys.invalidateCache()
  clearMissionPauseRoute()
  S.allowVanillaBigMap = false
  S.mapEntitiesAccum = 0
  S.pendingRedirectToMain = false
  S.pendingRadialRegister = false
  clearPendingPlayNav()
  S.pendingHudReapply = false
  S.appliedLayoutMode = nil
  S.lastGameStateAppLayout = nil
  logInfo("NoHesi OS v5.9.0 GE Lua backend unloaded.")
end

return M
