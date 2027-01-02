-- NoHesi v6.0.0 - BeamNG.drive Client GE Lua Core Extension
-- Integrates Adaptive FPS Optimizer (nohesi_perf), Smart Multi-Speed Traffic (nohesi_traffic),
-- Advanced Combos (Wrong-Way, Thread the Needle, Speed Demon), Starter Vehicle Auto-Spawn,
-- Anti-Overlap Formation Spawn Zones, and BeamMP multiplayer synchronization.

local M = {}

local C = {
  LOG_TAG = "nohesi_main",
  CONFIG_PATH = "settings/nohesi_config.json",
  LOCAL_SPAWNS_PATH = "settings/nohesi_spawns.json",

  HUD_INTERVAL_NORMAL = 0.033,   -- ~30 Hz
  HUD_INTERVAL_LIGHT = 0.10,     -- ~10 Hz when lightHudMode / Boost N2
  HUD_INTERVAL_PAUSED = 0.5,     -- ~2 Hz when game paused or Hub open
  HUD_SLOW_INTERVAL = 2.0,       -- 0.5 Hz for slow arrays & hardware metadata
  MP_CHECK_INTERVAL = 1.0,       -- ~1 Hz BeamMP session status poll
  MP_SCORE_INTERVAL = 1.0,       -- ~1 Hz server score sync
  MP_SCORE_HEARTBEAT_INTERVAL = 8.0, -- Slow heartbeat while actively driving with unchanged score
  MP_PING_INTERVAL = 2.0,        -- ~0.5 Hz server RTT heartbeat
  MP_PING_TIMEOUT_SEC = 8.0,     -- Consider ping stale if no pong for 8s
  TRAFFIC_CANDIDATE_INTERVAL = 0.25, -- ~4 Hz traffic ID list refresh for near-miss checks
  TELEMETRY_EMA_ALPHA = 0.12,    -- Render FPS / frameTimeMs EMA smoothing
  VEHICLE_COOLDOWN_SEC = 3.0,    -- Per-vehicle near-miss cooldown
  CRASH_DAMAGE_THRESHOLD = 35.0,
  CRASH_COOLDOWN_SEC = 1.5,
  VEHICLE_HALF_WIDTH_PAD = 2.2,
  MAX_MULTIPLIER = 10.0,

  AUTO_SPAWN_DELAY_SEC = 4.5,
  STARTER_VEHICLE_DELAY_SEC = 1.6,
  MP_STARTER_VEHICLE_DELAY_SEC = 2.0,
  AUTO_LAYOUT_DELAY_SEC = 1.8,
  HUD_HINT_DELAY_SEC = 10.0,

  WRONG_WAY_DECAY_SEC = 3.5,
  THREAD_NEEDLE_WINDOW_SEC = 1.1,
  THREAD_NEEDLE_COOLDOWN_SEC = 2.5,
  SPEED_DEMON_KMH = 200.0,
  SPEED_DEMON_TICK_SEC = 3.5,

  SPEED_TRAP_CHECK_INTERVAL = 0.25,
  SPEED_TRAP_MIN_KMH = 150.0,
  SPEED_TRAP_COOLDOWN_SEC = 25.0,
  SPEED_TRAP_MAX_Z_DELTA = 15.0,
  SPEED_TRAP_AHEAD_MAX_DIST_M = 500.0,
  SPEED_TRAP_AHEAD_MAX_Z_DELTA = 45.0,
  SPEED_TRAP_AHEAD_MIN_DOT = 0.35,

  TANDEM_CHECK_INTERVAL = 0.25,
  TANDEM_MAX_DIST_M = 32.0,
  TANDEM_MIN_DOT = 0.65,
  TANDEM_MIN_KMH = 100.0,
  TANDEM_PARTNER_MIN_KMH = 50.0,
  TANDEM_ACTIVATE_SEC = 2.0,
  TANDEM_BONUS_INTERVAL_SEC = 4.0,
  TANDEM_SCORE_MULT = 1.35,

  CONVOY_COMPASS_MAX_DIST_M = 5000.0,
  RUN_SUMMARY_MIN_SCORE = 3000,

  ONLINE_PLAYERS_REFRESH_INTERVAL = 2.0,
  MP_MAX_SHARED_TRAFFIC = 16,
  MP_NAMETAG_INTERVAL = 0.5,
}

-- Calibrated Speed Traps per map (v4.0)
local SPEED_TRAPS_BY_MAP = {
  c1 = {
    { id = "c1_shibaura", name = "Shibaura Straight", pos = { x = 1102, y = 4709, z = 874 }, radius = 40 },
    { id = "c1_tatsumi", name = "Tatsumi Straight", pos = { x = 5932, y = 4668, z = 874 }, radius = 40 },
    { id = "c1_yotsuya", name = "Yotsuyakamicho", pos = { x = 832, y = -4063, z = 850 }, radius = 40 },
    { id = "c1_haneda", name = "Haneda Wangan", pos = { x = 3820, y = -5113, z = 852 }, radius = 40 },
    { id = "c1_shin", name = "Shin-yamashita", pos = { x = -8443, y = -16068, z = 867 }, radius = 40 },
  },
  west_coast_usa = {
    { id = "wcusa_highway_n", name = "Belasco Highway North", pos = { x = -490, y = 320, z = 104 }, radius = 45 },
    { id = "wcusa_highway_s", name = "Belasco Bridge Straight", pos = { x = 220, y = -580, z = 104 }, radius = 45 },
  },
  italy = {
    { id = "italy_autostrada_w", name = "Autostrada West", pos = { x = -720, y = 480, z = 148 }, radius = 45 },
    { id = "italy_airport_run", name = "Aeroporto Straight", pos = { x = 920, y = -910, z = 142 }, radius = 45 },
  },
}

-- 4 Synchronized Gameplay Presets (exact match with Launcher presets.ts)
local PRESETS = {
  chill_cruise = {
    label = "CHILL CRUISE",
    presetId = "chill_cruise",
    trafficCount = 8,
    trafficSpeedKmh = 90,
    trafficRisk = 0.35,
    trafficAiMode = "traffic",
    trafficAiStyle = "realistic",
    minScoreSpeedKmh = 60,
    nearMissDistanceM = 3.2,
    closeCallDistanceM = 2.0,
    multiplierDecaySec = 8.0,
    crashResetsCombo = false,
    autoSpawnTraffic = true,
    smartTrafficVariance = true,
    smartTrafficRecycle = true,
  },
  nohesi_classic = {
    label = "NOHESI CLASSIC",
    presetId = "nohesi_classic",
    trafficCount = 12,
    trafficSpeedKmh = 110,
    trafficRisk = 0.60,
    trafficAiMode = "traffic",
    trafficAiStyle = "highway_flow",
    minScoreSpeedKmh = 80,
    nearMissDistanceM = 2.6,
    closeCallDistanceM = 1.6,
    multiplierDecaySec = 5.0,
    crashResetsCombo = true,
    autoSpawnTraffic = true,
    smartTrafficVariance = true,
    smartTrafficRecycle = true,
  },
  insane_traffic = {
    label = "INSANE TRAFFIC",
    presetId = "insane_traffic",
    trafficCount = 18,
    trafficSpeedKmh = 135,
    trafficRisk = 0.80,
    trafficAiMode = "traffic",
    trafficAiStyle = "highway_flow",
    minScoreSpeedKmh = 110,
    nearMissDistanceM = 2.2,
    closeCallDistanceM = 1.3,
    multiplierDecaySec = 4.0,
    crashResetsCombo = true,
    autoSpawnTraffic = true,
    smartTrafficVariance = true,
    smartTrafficRecycle = true,
  },
  wrong_way_chaos = {
    label = "WRONG-WAY CHAOS",
    presetId = "wrong_way_chaos",
    trafficCount = 20,
    trafficSpeedKmh = 150,
    trafficRisk = 0.95,
    trafficAiMode = "traffic",
    trafficAiStyle = "aggressive",
    minScoreSpeedKmh = 120,
    nearMissDistanceM = 2.0,
    closeCallDistanceM = 1.2,
    multiplierDecaySec = 3.5,
    crashResetsCombo = true,
    autoSpawnTraffic = true,
    smartTrafficVariance = true,
    smartTrafficRecycle = true,
  },
}

local DEFAULT_CFG = {
  presetId = "nohesi_classic",
  mapId = "west_coast_usa",
  customMapPath = "",
  trafficCount = 12,
  trafficSpeedKmh = 110,
  trafficRisk = 0.6,
  trafficAiMode = "traffic",
  trafficAiStyle = "highway_flow",
  modernTrafficFleet = true,
  trafficSignalsAndLights = true,
  trafficPoliceEnabled = false,
  minScoreSpeedKmh = 80,
  nearMissDistanceM = 2.6,
  closeCallDistanceM = 1.6,
  multiplierDecaySec = 5.0,
  crashResetsCombo = true,
  autoSpawnTraffic = true,
  smartTrafficVariance = true,
  smartTrafficRecycle = true,
  simpleTrafficVehicles = true,
  starterVehicleEnabled = true,
  starterVehicleModel = "etkc",
  starterVehicleConfig = "",
  activeSpawnZoneId = "default",
}

-- Curated built-in spawn hints per vanilla map (combined with auto-discovered SpawnSpheres)
local BUILTIN_MAP_SPAWNS = {
  c1 = {
    { id = "default", name = "Tatsumi 1st PA (Padrão)", objectName = "spawn_parking", pos = { 5932.34, 4667.84, 874.49 } },
  },
  west_coast_usa = {
    { id = "default", name = "Autoestrada Belasco (Default)", objectname = "spawn_highway", matchPattern = "highway" },
    { id = "belasco_city", name = "Belasco City", objectname = "spawn_belasco_city", matchPattern = "city" },
    { id = "belasco_industrial", name = "Zona Industrial", objectname = "spawn_industrial", matchPattern = "industrial" },
  },
  italy = {
    { id = "default", name = "Autostrada / Aeroporto (Default)", objectname = "spawn_airport", matchPattern = "airport" },
    { id = "italy_port", name = "Porto Norte", objectname = "spawn_port", matchPattern = "port" },
    { id = "italy_town", name = "Cidade Norte", objectname = "spawn_nortetown", matchPattern = "town" },
  },
  hirochi_raceway = {
    { id = "default", name = "Reta Principal (Default)", objectname = "spawn_default", matchPattern = "start" },
    { id = "hirochi_paddock", name = "Paddock", objectname = "spawn_paddock", matchPattern = "paddock" },
  },
}

local cfg = {}
local state = {
  active = true,
  score = 0,
  bestScore = 0,
  multiplier = 1.0,
  comboTimer = 0,
  speedKmh = 0,
  nearMisses = 0,
  closeCalls = 0,
  isWrongWay = false,
  isSpeedDemon = false,
  trafficActive = false,
  trafficCountActive = 0,
  isMultiplayer = false,
  isAdmin = true,
  isTrafficHost = true,
  trafficHostName = "",
  lastEvent = nil,
  leaderboard = {},
  rivalDelta = nil,
  spawnSlot = 0,
  spawnZones = {},
  statusMessage = "",
  blindSpot = { leftDist = -1, rightDist = -1 },
  tandem = { active = false, partnerName = "", distanceM = 0 },
  duel = {
    active = false,
    remainingSec = 0,
    durationSec = 120,
    leaderName = "",
    leaderScore = 0,
    startedBy = "",
    winnerName = "",
    winnerScore = 0,
    standings = {},
  },
  speedTraps = {},
  nextSpeedTrap = nil,
  nearestFriend = nil,
  runSummary = nil,
}

-- Consolidated runtime state table (keeps LuaJIT upvalue count low across closures)
local rt = {
  simTime = 0,
  realTime = 0,
  hudAccum = 0,
  hudDirty = false,
  lastSlowHudTime = -10,
  slowHudDirty = true,
  simPaused = false,
  cachedUnitLength = "metric",
  cachedCompactSpawnZones = {},
  mpCheckAccum = 1.0,
  mpScoreAccum = 0,
  mpPingAccum = 0,
  peakScoringSpeedKmh = 0,
  lastSentScore = 0,
  lastSentBestScore = 0,
  lastSentMultiplier = 1.0,
  lastSentNearMisses = 0,
  lastScoreSendRealTime = -100,
  hasDrivenInSession = false,
  initialSpawnHandled = false,
  mpTrampolineLogged = false,
  emaFps = 0,
  emaFrameTimeMs = 0,
  emaPingMs = -1,
  lastPongRealTime = -100,
  lastPingSentRealTime = -100,
  lastCrashTime = -10,
  lastPlayerId = -1,
  isWalkingMode = false,
  prevDamage = 0,
  vehicleCooldowns = {},
  cooldownCleanupAccum = 0,
  trafficCheckAccum = 0,
  trafficCandidateAccum = 0.25,
  cachedTrafficCandidates = {},
  cachedTrafficIsActive = false,
  scratchPlayerDir = { x = 0, y = 0, z = 0 },
  mpHandlersRegistered = false,
  eventSeq = 0,

  wrongWayTimer = 0,
  speedDemonAccum = 0,
  recentPasses = {},
  lastThreadNeedleTime = -10,

  autoSpawnPending = false,
  autoSpawnTimer = 0,
  autoSpawnDone = false,

  starterAppliedForLevel = false,
  starterPending = false,
  starterTimer = 0,
  starterRetryCount = 0,
  pendingStarterModelOverride = nil,

  autoLayoutPending = false,
  autoLayoutTimer = 0,
  autoLayoutDone = false,

  pendingSpawnTeleport = nil,
  localPlayerName = "",
  levelDefaultSpawnObj = nil,
  mpFreeCamPositioned = false,

  discoveredNativeSpawns = {},
  localSavedSpawns = {},
  serverSyncedSpawns = {},

  hudConnected = false,
  hudHintPending = false,
  hudHintTimer = 0,
  hudHintShown = false,

  curPlayerModel = "",
  speedTrapCheckAccum = 0,
  speedTrapCooldowns = {},
  tandemCheckAccum = 0,
  tandemTimer = 0,
  tandemBonusAccum = 0,
  onlinePlayersAccum = 1.0,
  onlinePlayersCache = {},
  lastDuelWinnerKey = "",

  runStartSimTime = -1,
  runMaxMult = 1.0,
  runMaxSpeedKmh = 0,
  runStartBestScore = 0,
  pbHitThisRun = false,
  runSummarySeq = 0,
  scratchNextSpeedTrap = { id = "", name = "", distM = 0, recordKmh = 0, recordHolder = "" },
  scratchNearestFriend = { name = "", distM = 0, relAngleDeg = 0, dirLabel = "" },
  scratchTrafficSet = {},
  unicycleCache = {},
  syncedTrafficCache = {},
  mpConfigReceived = false,
  mpNametagAccum = 0,
  lastTrafficCmdReqId = nil,
  trafficCmdSeq = 0,
}

-- ============================================================================
-- Utility Helpers
-- ============================================================================

local function showUiMessage(msg, ttl, category, icon)
  if type(ui_message) == "function" then
    pcall(ui_message, msg, ttl, category, icon)
  end
end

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

local function isFinite(n)
  return type(n) == "number" and n == n and n ~= math.huge and n ~= -math.huge
end

local function clamp(val, minVal, maxVal)
  if not isFinite(val) then return minVal end
  if val < minVal then return minVal end
  if val > maxVal then return maxVal end
  return val
end

local function isUnicycleVehicle(veh)
  if not veh or type(veh.getJBeamFilename) ~= "function" then
    return false
  end
  local ok, jbeam = pcall(veh.getJBeamFilename, veh)
  return ok and type(jbeam) == "string" and jbeam:lower() == "unicycle"
end

local function isUnicycleById(vehId)
  local cached = rt.unicycleCache[vehId]
  if cached ~= nil then
    return cached
  end
  local res = false
  if be and type(be.getObjectByID) == "function" then
    local okObj, vehObj = pcall(be.getObjectByID, be, vehId)
    if okObj and vehObj then
      res = isUnicycleVehicle(vehObj)
    end
  end
  rt.unicycleCache[vehId] = res
  return res
end

local function isSyncedTrafficVehicle(vehId, vData)
  if type(vData) == "table" then
    local jbm = type(vData.jbeam) == "string" and vData.jbeam:lower() or ""
    if jbm == "simple_traffic" then
      return true
    end
    if vData.isTraffic == true or vData.isTraffic == "true" then
      return true
    end
  end
  if vehId ~= nil and rt.syncedTrafficCache[vehId] ~= nil then
    return rt.syncedTrafficCache[vehId]
  end
  local isTraf = false
  if vehId ~= nil and be and type(be.getObjectByID) == "function" then
    local okObj, vehObj = pcall(be.getObjectByID, be, vehId)
    if okObj and vehObj then
      if type(vehObj.getJBeamFilename) == "function" then
        local okJ, jbeam = pcall(vehObj.getJBeamFilename, vehObj)
        if okJ and type(jbeam) == "string" and jbeam:lower() == "simple_traffic" then
          isTraf = true
        end
      end
      if not isTraf and type(vehObj.getDynDataFieldbyName) == "function" then
        local okD, dyn = pcall(vehObj.getDynDataFieldbyName, vehObj, "isTraffic", 0)
        if okD and dyn == "true" then
          isTraf = true
        end
      end
    end
  end
  if vehId ~= nil then
    rt.syncedTrafficCache[vehId] = isTraf
  end
  return isTraf
end

local function isHubUiOpen()
  if type(extensions) == "table" and extensions.ui_router and type(extensions.ui_router.getCurrent) == "function" then
    local ok, cur = pcall(extensions.ui_router.getCurrent)
    if ok and type(cur) == "table" then
      local name = (type(cur.resolved) == "table" and cur.resolved.name) or cur.name
      if name == "nohesiOS" or name == "nohesiBigMap" then
        return true
      end
    end
  end
  return false
end

local function countActiveRemoteMpVehicles()
  if not state.isMultiplayer then
    return 0
  end
  local localPid = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  local count = 0
  if type(MPVehicleGE) == "table" and type(MPVehicleGE.getVehicles) == "function" then
    local ok, mpVehs = pcall(MPVehicleGE.getVehicles)
    if ok and type(mpVehs) == "table" then
      local seen = {}
      for _, vData in pairs(mpVehs) do
        if type(vData) == "table" then
          local gId = tonumber(vData.gameVehicleID)
          if gId and gId >= 0 and gId ~= localPid and not seen[gId] then
            seen[gId] = true
            local isOwn = false
            if type(MPVehicleGE.isOwn) == "function" then
              local okOwn, own = pcall(MPVehicleGE.isOwn, gId)
              if okOwn and own == true then
                isOwn = true
              end
            end
            if not isOwn and not isUnicycleById(gId) and not isSyncedTrafficVehicle(gId, vData) then
              count = count + 1
            end
          end
        end
      end
      return count
    end
  end
  return 0
end

function M.getRemoteMpVehicleCount()
  return countActiveRemoteMpVehicles()
end

function M.isMultiplayer()
  return state.isMultiplayer == true
end

function M.isAdmin()
  if not state.isMultiplayer then
    return true
  end
  return state.isAdmin == true
end

function M.isLocalAdmin()
  return M.isAdmin()
end

function M.isTrafficHost()
  if not state.isMultiplayer then
    return true
  end
  return state.isTrafficHost == true
end

local function round1(val)
  if not isFinite(val) then return 0 end
  return math.floor(val * 10 + 0.5) / 10
end

local function round2(val)
  if not isFinite(val) then return 0 end
  return math.floor(val * 100 + 0.5) / 100
end

local function hasBeamMPApi()
  return type(TriggerServerEvent) == "function" and type(AddEventHandler) == "function"
end

local function isBeamMP()
  if not hasBeamMPApi() then
    return false
  end
  if type(MPCoreNetwork) == "table" and type(MPCoreNetwork.isMPSession) == "function" then
    local ok, inMp = pcall(MPCoreNetwork.isMPSession)
    if ok and inMp ~= true then
      return false
    end
  end
  if type(MPGameNetwork) == "table" and type(MPGameNetwork.launcherConnected) == "function" then
    local ok, connected = pcall(MPGameNetwork.launcherConnected)
    if ok and connected == false then
      return false
    end
  end
  return true
end

local function nowHighResSec()
  if type(os) == "table" and type(os.clockhp) == "function" then
    local ok, t = pcall(os.clockhp)
    if ok and type(t) == "number" then
      return t
    end
  end
  return rt.realTime
end

local function getNativeBeamMPPing()
  if type(MPCoreNetwork) == "table" and type(MPCoreNetwork.getPing) == "function" then
    local ok, p = pcall(MPCoreNetwork.getPing)
    local n = ok and tonumber(p) or nil
    if n and n > 0 then
      return n
    end
  end
  if type(MPGameNetwork) == "table" and type(MPGameNetwork.getPing) == "function" then
    local ok, p = pcall(MPGameNetwork.getPing)
    local n = ok and tonumber(p) or nil
    if n and n > 0 then
      return n
    end
  end
  if type(UI) == "table" and type(UI.getPing) == "function" then
    local ok, p = pcall(UI.getPing)
    local n = ok and tonumber(p) or nil
    if n and n > 0 then
      return n
    end
  end
  return -1
end

local function getEffectivePingMs()
  if not state.isMultiplayer then
    return -1
  end
  local nativePing = getNativeBeamMPPing()
  if nativePing and nativePing > 0 then
    return math.floor(nativePing + 0.5)
  end
  if rt.emaPingMs >= 0 and (rt.realTime - rt.lastPongRealTime) <= C.MP_PING_TIMEOUT_SEC then
    return math.max(1, math.floor(rt.emaPingMs + 0.5))
  end
  return -1
end

local function isInMission()
  if type(getMissionFilename) == "function" then
    local ok, fn = pcall(getMissionFilename)
    if ok and type(fn) == "string" then
      return fn ~= ""
    end
  end
  return false
end

local function getPerfExt()
  if type(extensions) == "table" and type(extensions.nohesi_perf) == "table" then
    return extensions.nohesi_perf
  end
  return nil
end

local function getTrafficExt()
  if type(extensions) == "table" and type(extensions.nohesi_traffic) == "table" then
    return extensions.nohesi_traffic
  end
  return nil
end

local function safeJsonEncode(tbl)
  if type(jsonEncode) == "function" then
    local ok, encoded = pcall(jsonEncode, tbl)
    if ok and type(encoded) == "string" then
      return encoded
    end
  end
  return "{}"
end

local function safeJsonDecode(str)
  if type(str) ~= "string" or str == "" then
    return nil
  end
  if type(jsonDecode) == "function" then
    local ok, decoded = pcall(jsonDecode, str)
    if ok and type(decoded) == "table" then
      return decoded
    end
  end
  return nil
end

local function getCurrentLevelName()
  if type(getCurrentLevelIdentifier) == "function" then
    local ok, lvl = pcall(getCurrentLevelIdentifier)
    if ok and type(lvl) == "string" and lvl ~= "" then
      return lvl:lower()
    end
  end
  if type(core_levels) == "table" and type(core_levels.getLevelName) == "function" then
    local ok, lvl = pcall(core_levels.getLevelName, getMissionFilename and getMissionFilename() or "")
    if ok and type(lvl) == "string" and lvl ~= "" then
      return lvl:lower()
    end
  end
  return (type(cfg.mapId) == "string" and cfg.mapId ~= "") and cfg.mapId:lower() or "west_coast_usa"
end

local function prettifySpawnName(raw)
  if type(raw) ~= "string" or raw == "" then
    return "Spawn"
  end
  local s = raw:gsub("^spawn_", ""):gsub("^sp_", ""):gsub("_", " "):gsub("%s+", " ")
  s = s:gsub("^%s+", ""):gsub("%s+$", "")
  if s == "" then
    return raw
  end
  return (s:gsub("(%a)([%w']*)", function(a, b) return a:upper() .. b:lower() end))
end

local function slugifyId(name)
  local s = tostring(name or ""):lower():gsub("[^a-z0-9]+", "_"):gsub("^_+", ""):gsub("_+$", "")
  if s == "" then
    s = "spot_" .. tostring(math.floor(rt.realTime * 10))
  end
  return s:sub(1, 32)
end

-- ============================================================================
-- Config & Preset Management
-- ============================================================================

local function mergeConfig(source)
  if type(source) ~= "table" then
    return
  end

  local function finiteNum(v)
    local n = tonumber(v)
    return isFinite(n) and n or nil
  end

  if type(source.presetId) == "string" and source.presetId ~= "" then
    cfg.presetId = source.presetId
  end
  if type(source.mapId) == "string" and source.mapId ~= "" then
    cfg.mapId = source.mapId
  end
  if type(source.customMapPath) == "string" then
    cfg.customMapPath = source.customMapPath
  end
  local tc = finiteNum(source.trafficCount)
  if tc then
    cfg.trafficCount = math.floor(clamp(tc, 0, 40))
  end
  local ts = finiteNum(source.trafficSpeedKmh)
  if ts then
    cfg.trafficSpeedKmh = clamp(ts, 30, 300)
  end
  local tr = finiteNum(source.trafficRisk)
  if tr then
    cfg.trafficRisk = clamp(tr, 0.05, 1.5)
  end
  if type(source.trafficAiMode) == "string" then
    -- Always enforce "traffic" mode ("random" breaks lane keeping & forward braking in BeamNG v0.41)
    cfg.trafficAiMode = "traffic"
  end
  if source.trafficAiStyle == "realistic"
    or source.trafficAiStyle == "highway_flow"
    or source.trafficAiStyle == "aggressive"
  then
    cfg.trafficAiStyle = source.trafficAiStyle
  end
  if type(source.modernTrafficFleet) == "boolean" then
    cfg.modernTrafficFleet = source.modernTrafficFleet
  end
  if type(source.trafficSignalsAndLights) == "boolean" then
    cfg.trafficSignalsAndLights = source.trafficSignalsAndLights
  end
  if type(source.trafficPoliceEnabled) == "boolean" then
    cfg.trafficPoliceEnabled = source.trafficPoliceEnabled
  end
  local ms = finiteNum(source.minScoreSpeedKmh)
  if ms then
    cfg.minScoreSpeedKmh = clamp(ms, 20, 250)
  end
  local nm = finiteNum(source.nearMissDistanceM)
  if nm then
    cfg.nearMissDistanceM = clamp(nm, 0.8, 10.0)
  end
  local cc = finiteNum(source.closeCallDistanceM)
  if cc then
    cfg.closeCallDistanceM = clamp(cc, 0.4, 8.0)
  end
  if cfg.closeCallDistanceM > cfg.nearMissDistanceM then
    cfg.closeCallDistanceM = cfg.nearMissDistanceM
  end
  local md = finiteNum(source.multiplierDecaySec)
  if md then
    cfg.multiplierDecaySec = clamp(md, 1.0, 30.0)
  end
  if type(source.crashResetsCombo) == "boolean" then
    cfg.crashResetsCombo = source.crashResetsCombo
  end
  if type(source.autoSpawnTraffic) == "boolean" then
    cfg.autoSpawnTraffic = source.autoSpawnTraffic
  end
  if type(source.smartTrafficVariance) == "boolean" then
    cfg.smartTrafficVariance = source.smartTrafficVariance
  end
  if type(source.smartTrafficRecycle) == "boolean" then
    cfg.smartTrafficRecycle = source.smartTrafficRecycle
  end
  if type(source.simpleTrafficVehicles) == "boolean" then
    cfg.simpleTrafficVehicles = source.simpleTrafficVehicles
  end
  if type(source.starterVehicleEnabled) == "boolean" then
    cfg.starterVehicleEnabled = source.starterVehicleEnabled
  end
  if type(source.starterVehicleModel) == "string" then
    cfg.starterVehicleModel = source.starterVehicleModel
  end
  if type(source.starterVehicleConfig) == "string" then
    cfg.starterVehicleConfig = source.starterVehicleConfig
  end
  if type(source.activeSpawnZoneId) == "string" and source.activeSpawnZoneId ~= "" then
    cfg.activeSpawnZoneId = source.activeSpawnZoneId
  end
end

local function loadDefaultConfig()
  for k, v in pairs(DEFAULT_CFG) do
    cfg[k] = v
  end

  if type(jsonReadFile) == "function" then
    local ok, loaded = pcall(jsonReadFile, C.CONFIG_PATH)
    if ok and type(loaded) == "table" then
      mergeConfig(loaded)
      logInfo("Loaded v6.0.0 config from " .. C.CONFIG_PATH)
    else
      logInfo("Config file not found or unreadable; using default NoHesi v6.0.0 settings.")
    end
  end
end

local function loadLocalSpawns()
  rt.localSavedSpawns = {}
  if type(jsonReadFile) ~= "function" then
    return
  end
  local ok, loaded = pcall(jsonReadFile, C.LOCAL_SPAWNS_PATH)
  if ok and type(loaded) == "table" then
    local list = type(loaded.zones) == "table" and loaded.zones or loaded
    for i = 1, #list do
      local z = list[i]
      if type(z) == "table" and type(z.id) == "string" and type(z.pos) == "table" then
        rt.localSavedSpawns[#rt.localSavedSpawns + 1] = z
      end
    end
  end
end

local function persistLocalSpawns()
  if type(jsonWriteFile) ~= "function" then
    return
  end
  pcall(jsonWriteFile, C.LOCAL_SPAWNS_PATH, { zones = rt.localSavedSpawns }, true)
end

-- ============================================================================
-- Spawn Zone Discovery & Anti-Overlap Formation Teleport
-- ============================================================================

local function resolveTranslatedTitle(raw)
  if type(raw) ~= "string" then
    return ""
  end
  local s = raw:gsub("^%s+", ""):gsub("%s+$", "")
  if s == "" then
    return ""
  end
  if type(translateLanguage) == "function" then
    local ok, translated = pcall(translateLanguage, s, s)
    if ok and type(translated) == "string" then
      local t = translated:gsub("^%s+", ""):gsub("%s+$", "")
      if t ~= "" and t ~= s then
        return t
      end
    end
  end
  if s:find("^levels%.") or s:find("^ui%.") or s:find("^missions%.") then
    return ""
  end
  return s
end

local function discoverNativeSpawnSpheres()
  rt.discoveredNativeSpawns = {}
  rt.levelDefaultSpawnObj = nil

  local infoTitles = {}
  local curLevel = getCurrentLevelName()
  local cl = core_levels or (type(extensions) == "table" and extensions.core_levels or nil)
  if cl and type(cl.getList) == "function" then
    local okList, levelsList = pcall(cl.getList)
    if okList and type(levelsList) == "table" then
      for _, lvl in pairs(levelsList) do
        if type(lvl) == "table" then
          local lvlName = type(lvl.levelName) == "string" and lvl.levelName:lower() or ""
          if lvlName == "" and type(lvl.fullfilename) == "string" then
            lvlName = (lvl.fullfilename:match("^/?levels/([^/]+)/") or ""):lower()
          end
          if lvlName == curLevel then
            if type(lvl.defaultSpawnPointName) == "string" and lvl.defaultSpawnPointName ~= "" then
              rt.levelDefaultSpawnObj = lvl.defaultSpawnPointName
            end
            if type(lvl.spawnPoints) == "table" then
              for _, sp in pairs(lvl.spawnPoints) do
                if type(sp) == "table" and type(sp.objectname) == "string" and sp.objectname ~= "" then
                  local title = resolveTranslatedTitle(sp.translationId)
                  if title == "" then
                    title = resolveTranslatedTitle(sp.title)
                  end
                  if title ~= "" then
                    infoTitles[sp.objectname:lower()] = title
                  end
                end
              end
            end
            break
          end
        end
      end
    end
  end

  if type(scenetree) ~= "table" or type(scenetree.findClassObjects) ~= "function" then
    return
  end

  local ok, names = pcall(scenetree.findClassObjects, "SpawnSphere")
  if not ok or type(names) ~= "table" then
    return
  end

  for i = 1, #names do
    local objName = names[i]
    if type(objName) == "string" and objName ~= "" then
      local okObj, obj = pcall(scenetree.findObject, objName)
      if okObj and obj then
        local displayName = infoTitles[objName:lower()]
        if not displayName or displayName == "" then
          local rawInternal = (type(obj.internalName) == "string") and obj.internalName:gsub("^%s+", ""):gsub("%s+$", "") or ""
          if rawInternal ~= "" then
            if rawInternal:find("_", 1, true) or rawInternal:lower():find("^spawn_") or rawInternal:lower():find("^sp_") then
              displayName = prettifySpawnName(rawInternal)
            else
              displayName = rawInternal
            end
          else
            displayName = prettifySpawnName(objName)
          end
        end
        rt.discoveredNativeSpawns[#rt.discoveredNativeSpawns + 1] = {
          id = "sp_" .. objName:lower(),
          name = displayName,
          objectname = objName,
          native = true,
        }
      end
    end
  end

  table.sort(rt.discoveredNativeSpawns, function(a, b)
    return a.name:lower() < b.name:lower()
  end)
end

local function rebuildSpawnZonesList()
  local merged = {}
  local seen = {}
  local seenObj = {}
  local curLevel = getCurrentLevelName()

  local function addZone(z)
    if type(z) ~= "table" or type(z.id) ~= "string" or z.id == "" then
      return false
    end
    if seen[z.id] then
      return false
    end
    local objLow = (type(z.objectname) == "string" and z.objectname ~= "") and z.objectname:lower() or nil
    if objLow and seenObj[objLow] then
      return false
    end
    seen[z.id] = true
    if objLow then
      seenObj[objLow] = true
    end
    merged[#merged + 1] = z
    return true
  end

  -- 1. Server-synced custom zones (highest priority for current map or untagged)
  for i = 1, #rt.serverSyncedSpawns do
    local z = rt.serverSyncedSpawns[i]
    if not z.map or z.map == "" or z.map:lower() == curLevel then
      addZone({
        id = z.id,
        name = z.name or z.id,
        map = z.map or curLevel,
        pos = z.pos,
        rot = z.rot,
        forward = z.forward,
        up = z.up,
        objectname = z.objectname,
        createdBy = z.createdBy,
        custom = true,
      })
    end
  end

  -- 2. Locally saved custom zones (for Solo / host backup)
  for i = 1, #rt.localSavedSpawns do
    local z = rt.localSavedSpawns[i]
    if not z.map or z.map == "" or z.map:lower() == curLevel then
      addZone({
        id = z.id,
        name = z.name or z.id,
        map = z.map or curLevel,
        pos = z.pos,
        rot = z.rot,
        forward = z.forward,
        up = z.up,
        custom = true,
      })
    end
  end

  -- 3. Curated built-in map presets (mapped to real SpawnSpheres in current scene)
  local presets = BUILTIN_MAP_SPAWNS[curLevel]
  if type(presets) == "table" then
    for i = 1, #presets do
      local p = presets[i]
      local resolvedObj = p.objectname or p.objectName
      if resolvedObj and type(scenetree) == "table" and type(scenetree.findObject) == "function" then
        local okF, found = pcall(scenetree.findObject, resolvedObj)
        if not okF or not found then
          if p.matchPattern then
            for j = 1, #rt.discoveredNativeSpawns do
              local ds = rt.discoveredNativeSpawns[j]
              if ds.objectname:lower():find(p.matchPattern, 1, true) then
                resolvedObj = ds.objectname
                break
              end
            end
          end
        end
      end
      addZone({
        id = p.id,
        name = p.name,
        objectname = resolvedObj,
        fallbackPos = p.pos,
        native = true,
      })
    end
  end

  -- 4. Auto-discovered native SpawnSpheres (works automatically on Shutoko c1/shuto_expressway & any mod map!)
  if not seen["default"] and #rt.discoveredNativeSpawns > 0 then
    local function isGarageSpawn(ds)
      local nm = type(ds.objectname) == "string" and ds.objectname:lower() or ""
      local dn = type(ds.name) == "string" and ds.name:lower() or ""
      return nm:find("garage", 1, true) ~= nil or dn == "garage"
    end

    local preferred = nil
    local defObjLow = (type(rt.levelDefaultSpawnObj) == "string" and rt.levelDefaultSpawnObj ~= "")
      and rt.levelDefaultSpawnObj:lower() or nil

    -- Priority A: Map info.json defaultSpawnPointName (e.g. spawn_default -> Shibaura PA), skipping garage if others exist
    if defObjLow then
      for i = 1, #rt.discoveredNativeSpawns do
        local ds = rt.discoveredNativeSpawns[i]
        local nm = ds.objectname:lower()
        if nm == defObjLow and not seenObj[nm] and not isGarageSpawn(ds) then
          preferred = ds
          break
        end
      end
    end

    -- Priority B: Highway / Tatsumi / Shibaura / C1 / Default / Express keywords (never spawn_garage)
    if not preferred then
      for i = 1, #rt.discoveredNativeSpawns do
        local ds = rt.discoveredNativeSpawns[i]
        local nm = ds.objectname:lower()
        local dn = (ds.name or ""):lower()
        if not seenObj[nm] and not isGarageSpawn(ds) then
          if nm:find("highway", 1, true)
            or nm:find("tatsumi", 1, true)
            or nm:find("shibaura", 1, true)
            or nm:find("c1", 1, true)
            or nm:find("default", 1, true)
            or nm:find("express", 1, true)
            or dn:find("shibaura", 1, true)
            or dn:find("tatsumi", 1, true)
          then
            preferred = ds
            break
          end
        end
      end
    end

    -- Priority C: First non-garage SpawnSphere (prevents picking z=0 spawn_garage on Shutoko C1)
    if not preferred then
      for i = 1, #rt.discoveredNativeSpawns do
        local ds = rt.discoveredNativeSpawns[i]
        local nm = ds.objectname:lower()
        if not seenObj[nm] and not isGarageSpawn(ds) then
          preferred = ds
          break
        end
      end
    end

    -- Priority D: Absolute fallback only if every SpawnSphere is a garage
    if not preferred then
      for i = 1, #rt.discoveredNativeSpawns do
        local ds = rt.discoveredNativeSpawns[i]
        local nm = ds.objectname:lower()
        if not seenObj[nm] then
          preferred = ds
          break
        end
      end
    end

    if preferred then
      local baseLabel = (type(preferred.name) == "string" and preferred.name ~= "") and preferred.name or prettifySpawnName(preferred.objectname)
      local lowLabel = baseLabel:lower()
      local defaultName
      if lowLabel == "default" or lowLabel == "padrão" or lowLabel == "padrao" then
        defaultName = "Spawn (Padrão)"
      elseif lowLabel:find("(padrão)", 1, true) or lowLabel:find("(default)", 1, true) then
        defaultName = baseLabel
      else
        defaultName = baseLabel .. " (Padrão)"
      end

      addZone({
        id = "default",
        name = defaultName,
        objectname = preferred.objectname,
        native = true,
      })
      seen["default"] = true
      seen[preferred.id] = true
      if type(preferred.objectname) == "string" and preferred.objectname ~= "" then
        seenObj[preferred.objectname:lower()] = true
      end
    end
  end

  local maxNative = 16
  local addedNative = 0
  for i = 1, #rt.discoveredNativeSpawns do
    if addedNative >= maxNative then
      break
    end
    local ds = rt.discoveredNativeSpawns[i]
    local objLow = (type(ds.objectname) == "string" and ds.objectname ~= "") and ds.objectname:lower() or nil
    if not seen[ds.id] and (not objLow or not seenObj[objLow]) then
      if addZone(ds) then
        addedNative = addedNative + 1
      end
    end
  end

  state.spawnZones = merged

  local compact = {}
  for i = 1, #merged do
    local z = merged[i]
    compact[#compact + 1] = {
      id = z.id,
      name = z.name,
      custom = z.custom == true,
      native = z.native == true,
    }
  end
  rt.cachedCompactSpawnZones = compact
  rt.slowHudDirty = true
end

local function findSpawnZone(zoneId)
  if type(zoneId) ~= "string" or zoneId == "" then
    zoneId = cfg.activeSpawnZoneId or "default"
  end
  local q = zoneId:lower()

  -- Alias matching on Shutoko C1: treat "tatsumi_pa" / "spawn_parking" as the default Tatsumi 1st PA zone
  if (q == "tatsumi_pa" or q == "spawn_parking") and getCurrentLevelName() == "c1" then
    for i = 1, #state.spawnZones do
      local z = state.spawnZones[i]
      local objLow = (type(z.objectname) == "string") and z.objectname:lower() or ""
      if z.id:lower() == "default" or objLow == "spawn_parking" then
        return z
      end
    end
  end

  for i = 1, #state.spawnZones do
    local z = state.spawnZones[i]
    if z.id:lower() == q or (z.name and z.name:lower() == q) then
      return z
    end
  end

  for i = 1, #state.spawnZones do
    local z = state.spawnZones[i]
    if z.objectname and z.objectname:lower() == q then
      return z
    end
  end

  local qSpace = q:gsub("_", " ")
  for i = 1, #state.spawnZones do
    local z = state.spawnZones[i]
    if z.name then
      local lowName = z.name:lower()
      if lowName:find(q, 1, true) or (qSpace ~= q and lowName:find(qSpace, 1, true)) then
        return z
      end
    end
  end

  return state.spawnZones[1]
end

local function resolveZoneTransform(zone)
  if type(zone) ~= "table" then
    return nil
  end
  if type(vec3) ~= "function" or type(quat) ~= "function" then
    return nil
  end

  -- Priority 1: Explicit pos + rot coordinates (saved custom spawn)
  if type(zone.pos) == "table" then
    local px = tonumber(zone.pos.x)
    local py = tonumber(zone.pos.y)
    local pz = tonumber(zone.pos.z)
    if not isFinite(px) or not isFinite(py) or not isFinite(pz)
      or math.abs(px) >= 1e5 or math.abs(py) >= 1e5 or math.abs(pz) >= 1e5
    then
      return nil
    end

    local basePos = vec3(px, py, pz)
    local rotTbl = type(zone.rot) == "table" and zone.rot or { x = 0, y = 0, z = 0, w = 1 }
    local rx = rotTbl.x ~= nil and tonumber(rotTbl.x) or 0
    local ry = rotTbl.y ~= nil and tonumber(rotTbl.y) or 0
    local rz = rotTbl.z ~= nil and tonumber(rotTbl.z) or 0
    local rw = rotTbl.w ~= nil and tonumber(rotTbl.w) or 1
    if not isFinite(rx) or not isFinite(ry) or not isFinite(rz) or not isFinite(rw) then
      rx, ry, rz, rw = 0, 0, 0, 1
    end
    local baseRot = quat(rx, ry, rz, rw)

    local up = vec3(0, 0, 1)
    if type(zone.up) == "table" then
      local ux = tonumber(zone.up.x)
      local uy = zone.up.y ~= nil and tonumber(zone.up.y) or 0
      local uz = zone.up.z ~= nil and tonumber(zone.up.z) or 1
      if isFinite(ux) and isFinite(uy) and isFinite(uz) then
        local u = vec3(ux, uy, uz)
        if u:length() > 0.001 then
          up = u:normalized()
        end
      end
    end

    local forward = nil
    if type(zone.forward) == "table" then
      local fx = tonumber(zone.forward.x)
      local fy = zone.forward.y ~= nil and tonumber(zone.forward.y) or 1
      local fz = zone.forward.z ~= nil and tonumber(zone.forward.z) or 0
      if isFinite(fx) and isFinite(fy) and isFinite(fz) then
        local f = vec3(fx, fy, fz)
        if f:length() > 0.001 then
          forward = f:normalized()
        end
      end
    end
    if not forward then
      local okMul, dir = pcall(function() return baseRot * vec3(0, -1, 0) end)
      if okMul and dir and dir:length() > 0.001 then
        forward = dir:normalized()
      else
        forward = vec3(0, 1, 0)
      end
    end

    return basePos, baseRot, forward, up
  end

  -- Priority 2: Native SpawnSphere lookup via scenetree.findObject
  local objName = zone.objectname or zone.objectName
  if type(objName) == "string" and objName ~= "" and type(scenetree) == "table" and type(scenetree.findObject) == "function" then
    local okObj, sp = pcall(scenetree.findObject, objName)
    if okObj and sp then
      local okPos, rawPos = pcall(function() return sp:getPosition() end)
      local okRot, rawRot = pcall(function() return sp:getRotation() end)
      if okPos and rawPos then
        local basePos = vec3(rawPos)
        local baseRot = (okRot and rawRot) and quat(rawRot) or quat(0, 0, 0, 1)
        local up = vec3(0, 0, 1)
        local forward = vec3(0, 1, 0)

        local okDir, rawDir = pcall(function()
          if type(sp.getDirectionVector) == "function" then
            return sp:getDirectionVector()
          end
          return baseRot * vec3(0, 1, 0)
        end)
        if okDir and rawDir then
          local fv = vec3(rawDir)
          if fv:length() > 0.001 then
            forward = fv:normalized()
          end
        end

        return basePos, baseRot, forward, up
      end
    end
  end

  -- Priority 3: Built-in fallback coordinates (used if native SpawnSphere is unavailable)
  if type(zone.fallbackPos) == "table" then
    local fx = tonumber(zone.fallbackPos.x or zone.fallbackPos[1])
    local fy = tonumber(zone.fallbackPos.y or zone.fallbackPos[2])
    local fz = tonumber(zone.fallbackPos.z or zone.fallbackPos[3])
    if isFinite(fx) and isFinite(fy) and isFinite(fz)
      and math.abs(fx) < 1e5 and math.abs(fy) < 1e5 and math.abs(fz) < 1e5
    then
      return vec3(fx, fy, fz), quat(0, 0, 0, 1), vec3(0, 1, 0), vec3(0, 0, 1)
    end
  end

  return nil
end

local function computeFormationPose(zone)
  local basePos, baseRot, forward, up = resolveZoneTransform(zone)
  if not basePos or not baseRot then
    return nil
  end

  -- 2-column anti-overlap grid formation based on assigned spawnSlot
  local slot = math.max(0, math.floor(tonumber(state.spawnSlot) or 0))
  local row = math.floor(slot / 2)
  local col = (slot % 2 == 0) and -1 or 1
  local rowBack = row * 6.5
  local laneOffset = (state.isMultiplayer or slot > 0) and (col * 2.8) or 0

  local right = forward:cross(up)
  if right:length() > 0.001 then
    right = right:normalized()
  else
    right = vec3(1, 0, 0)
  end

  local targetPos = basePos - (forward * rowBack) + (right * laneOffset) + (up * 0.35)
  local targetRot = quat(baseRot.x, baseRot.y, baseRot.z, baseRot.w)
  return targetPos, targetRot, forward, up
end

local function positionFreeCameraAtZone(zone)
  if not zone then
    return false
  end
  if be and type(be.getPlayerVehicleID) == "function" then
    local pid = be:getPlayerVehicleID(0)
    if pid and pid >= 0 then
      return false
    end
  end

  local basePos, baseRot, forward, up = resolveZoneTransform(zone)
  if not basePos or not baseRot then
    return false
  end

  local camUp = up or vec3(0, 0, 1)
  local camPos = basePos + (camUp * 4.0)
  local camRot = baseRot
  if type(quatFromDir) == "function" and forward then
    local okQ, qDir = pcall(quatFromDir, forward, camUp)
    if okQ and qDir then
      camRot = qDir
    end
  end

  if type(commands) == "table" and type(commands.isFreeCamera) == "function" then
    local okFree, isFree = pcall(commands.isFreeCamera, 0)
    if okFree and not isFree then
      if type(commands.setFreeCamera) == "function" then
        pcall(commands.setFreeCamera)
        okFree, isFree = pcall(commands.isFreeCamera, 0)
      end
      if not (okFree and isFree) then
        return false
      end
    end
  end

  local camExt = core_camera or (type(extensions) == "table" and extensions.core_camera or nil)
  if camExt and type(camExt.setPosRot) == "function" then
    local ok = pcall(
      camExt.setPosRot,
      0,
      camPos.x, camPos.y, camPos.z,
      camRot.x, camRot.y, camRot.z, camRot.w
    )
    if ok then
      logInfo(string.format(
        "Positioned free camera at zone '%s' (%.1f, %.1f, %.1f)",
        tostring(zone.name or zone.id),
        camPos.x, camPos.y, camPos.z
      ))
      return true
    end
  end
  return false
end

local function teleportVehicleToZone(zone)
  if not be or type(be.getPlayerVehicle) ~= "function" then
    return false
  end

  local targetPos, targetRot = computeFormationPose(zone)
  if not targetPos or not targetRot then
    logWarn("Unable to resolve transform for spawn zone: " .. tostring(zone and zone.id))
    return false
  end

  local veh = be:getPlayerVehicle(0)
  if not veh then
    local cv = core_vehicles or (type(extensions) == "table" and extensions.core_vehicles or nil)
    if cv and type(cv.spawnNewVehicle) == "function" then
      local model = type(cfg.starterVehicleModel) == "string" and cfg.starterVehicleModel:gsub("^%s+", ""):gsub("%s+$", "") or ""
      if model == "" then
        model = "etkc"
      end
      local opts = {
        config = (type(cfg.starterVehicleConfig) == "string" and cfg.starterVehicleConfig ~= "") and cfg.starterVehicleConfig or nil,
        pos = targetPos,
        rot = targetRot,
        autoEnterVehicle = true,
      }
      local okSp, resSp = pcall(cv.spawnNewVehicle, model, opts)
      if not (okSp and resSp) and model ~= "etkc" then
        logWarn("spawnNewVehicle failed for '" .. model .. "', retrying fallback 'etkc'.")
        opts.config = nil
        model = "etkc"
        okSp, resSp = pcall(cv.spawnNewVehicle, model, opts)
      end
      if okSp and resSp then
        rt.starterAppliedForLevel = true
        rt.starterPending = false
        rt.pendingSpawnTeleport = nil
        rt.initialSpawnHandled = true
        rt.lastCrashTime = rt.simTime
        rt.prevDamage = 0
        logInfo(string.format("Spawned '%s' at zone '%s' (no existing vehicle)", model, tostring(zone and (zone.name or zone.id))))
        return true
      else
        logWarn("spawnNewVehicle in teleportVehicleToZone failed for '" .. model .. "': " .. tostring(resSp))
      end
    end
    return false
  end

  local spMod = spawn or (type(extensions) == "table" and extensions.spawn)
  if spMod and type(spMod.safeTeleport) == "function" then
    local okTp, errTp = pcall(spMod.safeTeleport, veh, targetPos, targetRot, false, nil, true, true)
    if not okTp then
      logWarn("spawn.safeTeleport failed: " .. tostring(errTp))
      return false
    end
  else
    logWarn("spawn.safeTeleport not available.")
    return false
  end

  -- Prevent false crash detection after teleport
  rt.initialSpawnHandled = true
  rt.lastCrashTime = rt.simTime
  local pid = be:getPlayerVehicleID(0)
  if pid and map and map.objects and map.objects[pid] then
    rt.prevDamage = tonumber(map.objects[pid].damage) or 0
  else
    rt.prevDamage = 0
  end

  local slot = math.max(0, math.floor(tonumber(state.spawnSlot) or 0))
  local row = math.floor(slot / 2)
  local col = (slot % 2 == 0) and -1 or 1
  logInfo(string.format("Teleported to zone '%s' (slot %d, row %d, col %d)", tostring(zone.name or zone.id), slot, row, col))
  return true
end

-- ============================================================================
-- Starter Vehicle Auto-Spawn (Once per Map Session, Free to Change Afterwards)
-- ============================================================================

local function isOwnPlayerVehicle(veh)
  if not veh then
    return false
  end
  if state.isMultiplayer and type(MPVehicleGE) == "table" and type(MPVehicleGE.isOwn) == "function" then
    local okId, vehId = pcall(function() return veh:getID() end)
    if okId and vehId ~= nil then
      local okOwn, own = pcall(MPVehicleGE.isOwn, vehId)
      if okOwn and own == false then
        return false
      end
    end
  end
  return true
end

local function applyStarterVehicle(force)
  local model = type(cfg.starterVehicleModel) == "string" and cfg.starterVehicleModel:gsub("^%s+", ""):gsub("%s+$", "") or ""
  if model == "" then
    rt.starterAppliedForLevel = true
    return false
  end

  if not force then
    if not cfg.starterVehicleEnabled or rt.starterAppliedForLevel then
      return false
    end
  end

  if type(core_vehicles) ~= "table" then
    return false
  end

  local opts = {}
  if type(cfg.starterVehicleConfig) == "string" and cfg.starterVehicleConfig ~= "" then
    opts = { config = cfg.starterVehicleConfig }
  end

  local veh = (be and type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
  if veh then
    if not isOwnPlayerVehicle(veh) then
      return false
    end
    if isUnicycleVehicle(veh) then
      if not force then
        return false
      end
      -- Forced starter vehicle while on foot: exit walking mode and spawn starter vehicle at player position
      if type(core_vehicles.spawnNewVehicle) ~= "function" then
        return false
      end
      local okUPos, rawUPos = pcall(function() return veh:getPosition() end)
      local okURot, rawURot = pcall(function() return veh:getRotation() end)
      if okUPos and rawUPos and type(vec3) == "function" then
        opts.pos = vec3(rawUPos) + vec3(0, 0, 0.35)
        if okURot and rawURot and type(quat) == "function" then
          opts.rot = quat(rawURot)
        end
      else
        if #state.spawnZones == 0 or #rt.discoveredNativeSpawns == 0 then
          discoverNativeSpawnSpheres()
          rebuildSpawnZonesList()
        end
        local spawnZone = rt.pendingSpawnTeleport or findSpawnZone(cfg.activeSpawnZoneId)
        local targetPos, targetRot = computeFormationPose(spawnZone)
        if targetPos and targetRot then
          opts.pos = targetPos
          opts.rot = targetRot
        end
      end
      opts.autoEnterVehicle = true

      local walkExt = gameplay_walk or (type(extensions) == "table" and extensions.gameplay_walk or nil)
      if walkExt and type(walkExt.setWalkingMode) == "function" then
        pcall(walkExt.setWalkingMode, false, nil, nil, true)
      end

      local okSp, resSp = pcall(core_vehicles.spawnNewVehicle, model, opts)
      if not (okSp and resSp) and model ~= "etkc" then
        opts.config = nil
        model = "etkc"
        okSp, resSp = pcall(core_vehicles.spawnNewVehicle, model, opts)
      end
      if okSp and resSp then
        rt.starterAppliedForLevel = true
        rt.starterPending = false
        rt.pendingSpawnTeleport = nil
        rt.initialSpawnHandled = true
        rt.lastCrashTime = rt.simTime
        rt.prevDamage = 0
        state.statusMessage = "Carro da sala: " .. model
        showUiMessage("[NoHesi] Carro da sala carregado (" .. model .. ") — podes trocar livremente com Ctrl+E!", 5, "nohesi_car", "info")
        logInfo("Spawned starter vehicle from walking mode: " .. model)
        return true
      end
      rt.starterAppliedForLevel = true
      logWarn("core_vehicles.spawnNewVehicle from walking mode failed for '" .. model .. "': " .. tostring(resSp))
      return false
    end

    local okModel, curModel = pcall(function() return veh:getJBeamFilename() end)
    if not force and okModel and type(curModel) == "string" and curModel:lower() == model:lower() then
      rt.starterAppliedForLevel = true
      logInfo("Player already in starter vehicle: " .. model)
      return true
    end

    if type(core_vehicles.replaceVehicle) == "function" then
      local okRep, resRep = pcall(core_vehicles.replaceVehicle, model, opts, veh)
      if okRep and resRep ~= false then
        rt.starterAppliedForLevel = true
        rt.lastCrashTime = rt.simTime
        rt.prevDamage = 0
        state.statusMessage = "Carro da sala: " .. model
        showUiMessage("[NoHesi] Carro da sala carregado (" .. model .. ") — podes trocar livremente com Ctrl+E!", 5, "nohesi_car", "info")
        logInfo("Replaced vehicle with starter model: " .. model)
        return true
      else
        if force then
          rt.starterAppliedForLevel = true
        end
        logWarn("core_vehicles.replaceVehicle failed for '" .. model .. "': " .. tostring(resRep))
        return false
      end
    end
  elseif (force or state.isMultiplayer) and type(core_vehicles.spawnNewVehicle) == "function" then
    if #state.spawnZones == 0 or #rt.discoveredNativeSpawns == 0 then
      discoverNativeSpawnSpheres()
      rebuildSpawnZonesList()
    end

    local spawnZone = rt.pendingSpawnTeleport or findSpawnZone(cfg.activeSpawnZoneId)
    local targetPos, targetRot = computeFormationPose(spawnZone)
    if targetPos and targetRot then
      opts.pos = targetPos
      opts.rot = targetRot
      opts.autoEnterVehicle = true
    elseif not force then
      logWarn("Deferring MP starter vehicle spawn until active spawn zone transform is ready.")
      return false
    else
      opts.autoEnterVehicle = true
    end

    local okSp, resSp = pcall(core_vehicles.spawnNewVehicle, model, opts)
    if okSp and resSp then
      rt.starterAppliedForLevel = true
      rt.starterPending = false
      rt.pendingSpawnTeleport = nil
      rt.initialSpawnHandled = true
      rt.lastCrashTime = rt.simTime
      rt.prevDamage = 0
      state.statusMessage = "Carro da sala: " .. model
      showUiMessage("[NoHesi] Carro da sala carregado (" .. model .. ") — podes trocar livremente com Ctrl+E!", 5, "nohesi_car", "info")
      logInfo("Spawned starter vehicle: " .. model)
      return true
    else
      if force then
        rt.starterAppliedForLevel = true
      end
      logWarn("core_vehicles.spawnNewVehicle failed for '" .. model .. "': " .. tostring(resSp))
      return false
    end
  end

  return false
end

-- ============================================================================
-- Telemetry, Rival Delta & BeamMP Sync
-- ============================================================================

local function setEvent(kind, label, points)
  rt.eventSeq = rt.eventSeq + 1
  state.lastEvent = {
    seq = rt.eventSeq,
    kind = kind,
    label = label,
    points = math.floor(points or 0),
    ts = rt.realTime,
  }
end

local function computeRivalDelta()
  if not state.isMultiplayer or type(state.leaderboard) ~= "table" or #state.leaderboard == 0 then
    return nil
  end

  local myName = rt.localPlayerName
  if myName == "" and type(MPConfig) == "table" and type(MPConfig.getNickname) == "function" then
    local okN, nick = pcall(MPConfig.getNickname)
    if okN and type(nick) == "string" then
      myName = nick
    end
  end

  local myScore = math.max(math.floor(state.bestScore), math.floor(state.score))
  local myIdx = nil

  if myName ~= "" then
    for i = 1, #state.leaderboard do
      local entry = state.leaderboard[i]
      if entry and entry.name == myName then
        myIdx = i
        break
      end
    end
  end

  if myIdx and myIdx > 1 then
    local rival = state.leaderboard[myIdx - 1]
    if rival and rival.name then
      local rivalScore = math.floor(tonumber(rival.bestScore) or tonumber(rival.score) or 0)
      local gap = rivalScore - myScore
      if gap > 0 then
        return {
          targetName = rival.name,
          gap = gap,
          targetRank = myIdx - 1,
        }
      end
    end
    return nil
  end

  if not myIdx then
    local closest = nil
    for i = #state.leaderboard, 1, -1 do
      local entry = state.leaderboard[i]
      if entry and entry.name and entry.name ~= myName then
        local eScore = math.floor(tonumber(entry.bestScore) or tonumber(entry.score) or 0)
        if eScore > myScore then
          closest = {
            targetName = entry.name,
            gap = eScore - myScore,
            targetRank = i,
          }
          break
        end
      end
    end
    return closest
  end

  return nil
end

local function buildHudPayload(forceFull)
  local decaySec = cfg.multiplierDecaySec > 0 and cfg.multiplierDecaySec or 5.0
  local comboRatio = clamp(state.comboTimer / decaySec, 0, 1)
  local comboPct = math.floor(comboRatio * 100 + 0.5)

  local includeSlow = (forceFull == true)
    or rt.slowHudDirty
    or ((rt.realTime - rt.lastSlowHudTime) >= C.HUD_SLOW_INTERVAL)

  if includeSlow then
    rt.slowHudDirty = false
    rt.lastSlowHudTime = rt.realTime
    if type(settings) == "table" and type(settings.getValue) == "function" then
      local okUnit, rawUnit = pcall(settings.getValue, "uiUnitLength")
      if okUnit and type(rawUnit) == "string" and rawUnit ~= "" then
        rt.cachedUnitLength = rawUnit
      end
    end
  end

  local perf = getPerfExt()
  local perfState
  if perf and type(perf.getState) == "function" then
    perfState = perf.getState(includeSlow)
  else
    perfState = {
      fps = 0,
      boostTier = 0,
      perfProfile = "auto",
      profile = "auto",
      resolvedProfile = "balanced_70",
      adaptiveFpsEnabled = true,
      targetFps = 70,
      localMaxTraffic = 0,
      effectiveTrafficCap = 0,
      forceSimpleTraffic = false,
      lightHudMode = false,
      hasBackup = false,
    }
    if includeSlow then
      perfState.hardware = {
        gpuName = "",
        gpuMemoryMB = 0,
        cpuCores = 0,
        ramGB = 0,
        adapterType = "Unknown",
        vramAvailableMB = 0,
        recommendedProfile = "balanced_70",
      }
    end
  end
  if type(perfState) == "table" then
    if perfState.profile == nil then
      perfState.profile = perfState.perfProfile or "auto"
    end
    if includeSlow and perf and type(perf.getEffectiveTrafficCap) == "function" then
      local okCap, effCap = pcall(perf.getEffectiveTrafficCap, nil, countActiveRemoteMpVehicles())
      if okCap and tonumber(effCap) then
        perfState.effectiveTrafficCap = math.floor(tonumber(effCap))
      end
    end
  end

  state.rivalDelta = computeRivalDelta()

  local perfFps = tonumber(perfState.fps) or 0
  local resolvedFps = rt.emaFps > 0 and math.floor(rt.emaFps + 0.5) or math.floor(perfFps + 0.5)
  local resolvedFrameTimeMs = 0
  if rt.emaFrameTimeMs > 0 then
    resolvedFrameTimeMs = round1(rt.emaFrameTimeMs)
  elseif resolvedFps > 0 then
    resolvedFrameTimeMs = round1(1000.0 / resolvedFps)
  end
  if perfFps <= 0 and resolvedFps > 0 then
    perfState.fps = resolvedFps
  end
  local pingMs = getEffectivePingMs()

  local mirrorState = nil
  if type(extensions) == "table" and type(extensions.nohesi_mirror) == "table" and type(extensions.nohesi_mirror.getState) == "function" then
    local okM, mVal = pcall(extensions.nohesi_mirror.getState)
    if okM and type(mVal) == "table" then
      mirrorState = mVal
    end
  end

  local payload = {
    active = state.active,
    simPaused = (rt.simPaused == true),
    score = math.floor(state.score),
    bestScore = math.floor(state.bestScore),
    multiplier = round2(state.multiplier),
    comboTimer = round1(state.comboTimer),
    comboDuration = decaySec,
    comboRatio = round2(comboRatio),
    comboPct = comboPct,
    speedKmh = math.floor(state.speedKmh + 0.5),
    unitLength = rt.cachedUnitLength,
    minScoreSpeedKmh = math.floor(cfg.minScoreSpeedKmh),
    nearMisses = state.nearMisses,
    closeCalls = state.closeCalls,
    isWrongWay = state.isWrongWay,
    isSpeedDemon = state.isSpeedDemon,
    trafficActive = state.trafficActive,
    trafficCount = state.trafficCountActive,
    configuredTrafficCount = cfg.trafficCount,
    trafficSpeedKmh = math.floor(cfg.trafficSpeedKmh),
    trafficAiStyle = cfg.trafficAiStyle or "highway_flow",
    modernTrafficFleet = cfg.modernTrafficFleet ~= false,
    trafficSignalsAndLights = cfg.trafficSignalsAndLights ~= false,
    trafficPoliceEnabled = cfg.trafficPoliceEnabled == true,
    presetId = cfg.presetId or "nohesi_classic",
    starterVehicleEnabled = cfg.starterVehicleEnabled == true,
    starterVehicleModel = cfg.starterVehicleModel or "etkc",
    spawnSlot = state.spawnSlot,
    activeSpawnZoneId = cfg.activeSpawnZoneId or "default",
    isMultiplayer = state.isMultiplayer,
    isAdmin = M.isAdmin(),
    isHost = M.isTrafficHost(),
    isTrafficHost = M.isTrafficHost(),
    trafficHostName = state.trafficHostName or "",
    sharedTraffic = (state.isMultiplayer == true),
    fps = resolvedFps,
    frameTimeMs = resolvedFrameTimeMs,
    pingMs = pingMs,
    lastEvent = state.lastEvent,
    rivalDelta = state.rivalDelta,
    perf = perfState,
    statusMessage = state.statusMessage,
    blindSpot = {
      leftDist = state.blindSpot.leftDist,
      rightDist = state.blindSpot.rightDist,
    },
    tandem = {
      active = state.tandem.active == true,
      partnerName = state.tandem.partnerName or "",
      distanceM = state.tandem.distanceM or 0,
    },
    duel = state.duel,
    mirror = mirrorState,
    nextSpeedTrap = state.nextSpeedTrap,
    nearestFriend = state.nearestFriend,
    runSummary = state.runSummary,
  }

  if includeSlow then
    if forceFull == true and state.isMultiplayer and type(M.getOnlinePlayers) == "function" then
      M.getOnlinePlayers()
    end
    payload.spawnZones = rt.cachedCompactSpawnZones
    payload.leaderboard = state.leaderboard
    payload.speedTraps = state.speedTraps
    payload.onlinePlayers = state.isMultiplayer and rt.onlinePlayersCache or {}
  end

  return payload
end

local function pushHudUpdate(forceFull)
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiUpdate", buildHudPayload(forceFull))
  end
end

local function sendScoreUpdate(force)
  if not isBeamMP() then
    return
  end
  if not force and rt.mpScoreAccum < C.MP_SCORE_INTERVAL then
    return
  end

  local curScore = math.floor(state.score)
  local curBest = math.floor(state.bestScore)
  local curMult = round2(state.multiplier)
  local curNm = state.nearMisses
  local curSpeed = math.floor(state.speedKmh + 0.5)
  local peakSpeed = math.floor(math.max(state.speedKmh, rt.peakScoringSpeedKmh or 0) + 0.5)

  local changed = (curScore ~= rt.lastSentScore)
    or (curBest ~= rt.lastSentBestScore)
    or (curMult ~= rt.lastSentMultiplier)
    or (curNm ~= rt.lastSentNearMisses)

  local isActivelyDriving = (not rt.isWalkingMode) and (curSpeed >= 10 or peakSpeed >= 10)
  local heartbeatDue = isActivelyDriving
    and ((rt.realTime - (rt.lastScoreSendRealTime or -100)) >= C.MP_SCORE_HEARTBEAT_INTERVAL)

  if not force and not changed and not heartbeatDue then
    rt.mpScoreAccum = 0
    return
  end

  rt.mpScoreAccum = 0
  rt.lastSentScore = curScore
  rt.lastSentBestScore = curBest
  rt.lastSentMultiplier = curMult
  rt.lastSentNearMisses = curNm
  rt.lastScoreSendRealTime = rt.realTime
  rt.peakScoringSpeedKmh = 0

  local payload = safeJsonEncode({
    score = curScore,
    bestScore = curBest,
    multiplier = curMult,
    nearMisses = curNm,
    speedKmh = curSpeed,
    peakSpeedKmh = peakSpeed,
  })
  pcall(TriggerServerEvent, "NoHesi_ScoreUpdate", payload)
end

local function sendNearMissEvent(kind, points, multiplier, speedKmh)
  if not isBeamMP() then
    return
  end
  local payload = safeJsonEncode({
    kind = kind,
    points = math.floor(points),
    multiplier = round2(multiplier),
    speedKmh = math.floor(speedKmh + 0.5),
  })
  pcall(TriggerServerEvent, "NoHesi_NearMiss", payload)
end

local function sendPingHeartbeat(force)
  if not isBeamMP() then
    rt.emaPingMs = -1
    rt.lastPongRealTime = -100
    rt.mpPingAccum = 0
    return
  end
  if not force and rt.mpPingAccum < C.MP_PING_INTERVAL then
    return
  end
  if force and (rt.realTime - rt.lastPingSentRealTime) < 0.75 then
    return
  end
  rt.mpPingAccum = 0
  rt.lastPingSentRealTime = rt.realTime
  local ts = string.format("%.6f", nowHighResSec())
  pcall(TriggerServerEvent, "NoHesi_Ping", ts)
end

-- ============================================================================
-- BeamMP Server Event Handlers
-- ============================================================================

local executeSpawnTraffic
local executeClearTraffic

local function applyRoleFieldsFromServer(parsed)
  if type(parsed) ~= "table" then
    return false
  end
  local prevTrafficHost = state.isTrafficHost
  if type(parsed.isAdmin) == "boolean" then
    state.isAdmin = parsed.isAdmin
  end
  if type(parsed.isTrafficHost) == "boolean" then
    state.isTrafficHost = parsed.isTrafficHost
  elseif type(parsed.isHost) == "boolean" then
    state.isTrafficHost = parsed.isHost
  end
  if type(parsed.trafficHostName) == "string" then
    state.trafficHostName = parsed.trafficHostName
  end

  local trafficExt = getTrafficExt()
  if trafficExt and type(trafficExt.syncMultiplayerRole) == "function" then
    pcall(trafficExt.syncMultiplayerRole, state.isMultiplayer, state.isTrafficHost)
  end

  if state.isMultiplayer and not state.isTrafficHost then
    rt.autoSpawnPending = false
    rt.autoSpawnTimer = 0
  end

  return prevTrafficHost ~= state.isTrafficHost
end

local function onServerConfigSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if not parsed then
    return
  end
  rt.mpConfigReceived = true
  mergeConfig(parsed)
  applyRoleFieldsFromServer(parsed)
  state.statusMessage = "Config da sala sincronizada"

  if not rt.starterAppliedForLevel and cfg.starterVehicleEnabled and cfg.starterVehicleModel ~= "" then
    rt.starterPending = true
    rt.starterTimer = math.max(rt.starterTimer, 0.8)
  end

  local trafficExt = getTrafficExt()
  if state.isMultiplayer and not state.isTrafficHost then
    if trafficExt and type(trafficExt.suppressTrafficNametags) == "function" then
      pcall(trafficExt.suppressTrafficNametags)
    end
    rt.trafficCandidateAccum = C.TRAFFIC_CANDIDATE_INTERVAL
  elseif state.isMultiplayer and state.isTrafficHost then
    if state.trafficActive and trafficExt and type(trafficExt.applyTrafficVars) == "function" then
      trafficExt.applyTrafficVars(cfg)
    elseif cfg.autoSpawnTraffic and not rt.autoSpawnDone and not state.trafficActive and (cfg.trafficCount or 0) > 0 then
      rt.autoSpawnPending = true
      rt.autoSpawnTimer = (rt.autoSpawnTimer > 0) and math.min(rt.autoSpawnTimer, 2.5) or 2.5
    end
  elseif state.trafficActive and trafficExt and type(trafficExt.applyTrafficVars) == "function" then
    trafficExt.applyTrafficVars(cfg)
  end

  logInfo(string.format(
    "Synced NoHesi v6.3.0 config from BeamMP server (preset=%s, isAdmin=%s, isTrafficHost=%s).",
    tostring(cfg.presetId),
    tostring(state.isAdmin),
    tostring(state.isTrafficHost)
  ))
  pushHudUpdate(true)
end

local function onServerRoleSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end
  local wasTrafficHost = state.isTrafficHost
  applyRoleFieldsFromServer(parsed)

  if state.isMultiplayer and not state.isTrafficHost then
    if wasTrafficHost and type(executeClearTraffic) == "function" then
      executeClearTraffic()
    end
    rt.trafficCandidateAccum = C.TRAFFIC_CANDIDATE_INTERVAL
  elseif state.isMultiplayer and state.isTrafficHost and not wasTrafficHost then
    if cfg.autoSpawnTraffic and not state.trafficActive and (cfg.trafficCount or 0) > 0 then
      rt.autoSpawnDone = false
      rt.autoSpawnPending = true
      rt.autoSpawnTimer = 1.5
    end
  end

  logInfo(string.format(
    "Synced BeamMP role (isAdmin=%s, isTrafficHost=%s, host=%s).",
    tostring(state.isAdmin),
    tostring(state.isTrafficHost),
    tostring(state.trafficHostName)
  ))
  pushHudUpdate(true)
end

local function onServerTrafficCommand(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end

  local action = type(parsed.action) == "string" and parsed.action:lower() or ""
  local reqId = type(parsed.reqId) == "string" and parsed.reqId or ""
  if reqId ~= "" and reqId == rt.lastTrafficCmdReqId then
    rt.lastTrafficCmdReqId = nil
    return
  end

  if state.isMultiplayer and state.isTrafficHost then
    if action == "spawn" and type(executeSpawnTraffic) == "function" then
      executeSpawnTraffic()
    elseif action == "clear" and type(executeClearTraffic) == "function" then
      executeClearTraffic()
    elseif action == "apply" then
      if (cfg.trafficCount or 0) <= 0 and state.trafficActive and type(executeClearTraffic) == "function" then
        executeClearTraffic()
      else
        local trafficExt = getTrafficExt()
        if state.trafficActive and trafficExt and type(trafficExt.applyTrafficVars) == "function" then
          trafficExt.applyTrafficVars(cfg)
        end
      end
    end
  else
    rt.trafficCandidateAccum = C.TRAFFIC_CANDIDATE_INTERVAL
  end

  pushHudUpdate(true)
end

local function onServerLeaderboardSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end
  if type(parsed.entries) == "table" then
    state.leaderboard = parsed.entries
  else
    state.leaderboard = parsed
  end
  rt.slowHudDirty = true
end

local function onServerSpawnAssign(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end

  local rawSlot = tonumber(parsed.slot)
  if isFinite(rawSlot) then
    state.spawnSlot = math.max(0, math.floor(rawSlot))
  end
  if type(parsed.playerName) == "string" and parsed.playerName ~= "" then
    rt.localPlayerName = parsed.playerName
  end
  if type(parsed.zones) == "table" then
    rt.serverSyncedSpawns = parsed.zones
  end
  if type(parsed.activeZoneId) == "string" and parsed.activeZoneId ~= "" then
    cfg.activeSpawnZoneId = parsed.activeZoneId
  end

  if #rt.discoveredNativeSpawns == 0 then
    discoverNativeSpawnSpheres()
  end
  rebuildSpawnZonesList()

  if parsed.teleport == true then
    local targetZone = nil
    if type(parsed.zone) == "table" then
      local hasValidPos = type(parsed.zone.pos) == "table"
        and isFinite(tonumber(parsed.zone.pos.x))
        and isFinite(tonumber(parsed.zone.pos.y))
        and isFinite(tonumber(parsed.zone.pos.z))
      local hasValidObj = (type(parsed.zone.objectname) == "string" and parsed.zone.objectname ~= "")
        or (type(parsed.zone.objectName) == "string" and parsed.zone.objectName ~= "")
      if hasValidPos or hasValidObj then
        targetZone = parsed.zone
      else
        targetZone = findSpawnZone(parsed.zone.id or parsed.zone.name or parsed.activeZoneId or cfg.activeSpawnZoneId)
      end
    else
      targetZone = findSpawnZone(parsed.activeZoneId or cfg.activeSpawnZoneId)
    end

    if targetZone then
      if not teleportVehicleToZone(targetZone) then
        rt.pendingSpawnTeleport = targetZone
      else
        setEvent("info", "TP: " .. tostring(targetZone.name or targetZone.id), 0)
      end
    end
  elseif type(parsed.zone) == "table" and parsed.zone.pos then
    local hasActiveVehicle = (be and type(be.getPlayerVehicleID) == "function" and (be:getPlayerVehicleID(0) or -1) >= 0)
    local alreadySpawnedAndDriven = rt.hasDrivenInSession
      or rt.initialSpawnHandled
      or (hasActiveVehicle and (state.speedKmh >= 5.0 or state.score > 0 or rt.starterAppliedForLevel))
    if not alreadySpawnedAndDriven and not rt.pendingSpawnTeleport and state.spawnSlot >= 0 and cfg.activeSpawnZoneId ~= "default" then
      rt.pendingSpawnTeleport = parsed.zone
    end
  end

  pushHudUpdate(true)
end

local function onServerSpawnsSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end
  if type(parsed.zones) == "table" then
    rt.serverSyncedSpawns = parsed.zones
  end
  if type(parsed.activeZoneId) == "string" and parsed.activeZoneId ~= "" then
    cfg.activeSpawnZoneId = parsed.activeZoneId
  end
  rebuildSpawnZonesList()
  pushHudUpdate(true)
end

local function onServerRequestSaveSpawn(dataStr)
  local parsed = safeJsonDecode(dataStr)
  local spotName = (type(parsed) == "table" and type(parsed.name) == "string" and parsed.name ~= "") and parsed.name or nil
  M.saveCurrentSpawn(spotName)
end

local function onServerRespawnCar()
  M.respawnStarterCar()
end

local function onServerPong(dataStr)
  if not isBeamMP() then
    rt.emaPingMs = -1
    return
  end
  local sentAt = tonumber(dataStr)
  if not isFinite(sentAt) then
    local parsed = safeJsonDecode(dataStr)
    if type(parsed) == "table" then
      sentAt = tonumber(parsed.t) or tonumber(parsed.ts)
    end
  end
  if not isFinite(sentAt) then
    return
  end
  local rttMs = (nowHighResSec() - sentAt) * 1000.0
  if not isFinite(rttMs) or rttMs < 0 or rttMs > 15000 then
    return
  end
  if rt.emaPingMs < 0 or not isFinite(rt.emaPingMs) then
    rt.emaPingMs = rttMs
  else
    rt.emaPingMs = rt.emaPingMs * 0.65 + rttMs * 0.35
  end
  rt.lastPongRealTime = rt.realTime
end

local function normalizeSpeedTrapsList(rawTraps)
  local list = {}
  if type(rawTraps) ~= "table" then
    return list
  end

  if #rawTraps > 0 then
    for i = 1, #rawTraps do
      local t = rawTraps[i]
      if type(t) == "table" then
        list[#list + 1] = {
          trapId = tostring(t.trapId or t.id or ("trap_" .. tostring(i))),
          trapName = tostring(t.trapName or t.name or t.trapId or "Radar"),
          holder = tostring(t.holder or ""),
          speedKmh = math.floor(tonumber(t.speedKmh) or 0),
          vehicle = tostring(t.vehicle or ""),
          ts = tonumber(t.ts) or 0,
        }
      end
    end
  else
    for trapId, t in pairs(rawTraps) do
      if type(t) == "table" then
        list[#list + 1] = {
          trapId = tostring(t.trapId or trapId),
          trapName = tostring(t.trapName or t.name or trapId),
          holder = tostring(t.holder or ""),
          speedKmh = math.floor(tonumber(t.speedKmh) or 0),
          vehicle = tostring(t.vehicle or ""),
          ts = tonumber(t.ts) or 0,
        }
      end
    end
  end

  table.sort(list, function(a, b)
    if a.speedKmh ~= b.speedKmh then
      return a.speedKmh > b.speedKmh
    end
    return a.trapName:lower() < b.trapName:lower()
  end)
  return list
end

local function onServerRecordsSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end
  if type(parsed.speedTraps) == "table" then
    state.speedTraps = normalizeSpeedTrapsList(parsed.speedTraps)
    rt.slowHudDirty = true
  end
  if type(parsed.personalBest) == "table" then
    local pb = tonumber(parsed.personalBest.bestScore)
    if isFinite(pb) and pb > state.bestScore then
      state.bestScore = math.floor(pb)
    end
  end
  if state.score == 0 then
    rt.runStartBestScore = math.floor(state.bestScore or 0)
    rt.lastSentBestScore = math.floor(state.bestScore or 0)
  end
  pushHudUpdate(true)
end

local function onServerSpeedTrapRecord(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end

  local trapId = tostring(parsed.trapId or "")
  local trapName = tostring(parsed.trapName or trapId)
  local holder = tostring(parsed.holder or "")
  local spd = math.floor(tonumber(parsed.speedKmh) or 0)
  local vehicle = tostring(parsed.vehicle or "")

  if trapId ~= "" then
    local updated = false
    for i = 1, #state.speedTraps do
      if state.speedTraps[i].trapId == trapId then
        if parsed.isNewRecord == true or spd >= (tonumber(state.speedTraps[i].speedKmh) or 0) then
          state.speedTraps[i].trapName = trapName
          state.speedTraps[i].holder = holder
          state.speedTraps[i].speedKmh = spd
          state.speedTraps[i].vehicle = vehicle
        end
        updated = true
        break
      end
    end
    if not updated then
      state.speedTraps[#state.speedTraps + 1] = {
        trapId = trapId,
        trapName = trapName,
        holder = holder,
        speedKmh = spd,
        vehicle = vehicle,
        ts = rt.realTime,
      }
    end
    table.sort(state.speedTraps, function(a, b)
      if a.speedKmh ~= b.speedKmh then
        return a.speedKmh > b.speedKmh
      end
      return a.trapName:lower() < b.trapName:lower()
    end)
  end

  if parsed.isNewRecord == true then
    local label = "NOVO RECORDE RADAR! " .. trapName .. " · " .. tostring(spd) .. " km/h"
    setEvent("speed_trap", label, 0)
    state.statusMessage = "Recorde Radar: " .. holder .. " (" .. tostring(spd) .. " km/h)"
    rt.hudDirty = true
  end

  rt.slowHudDirty = true
  pushHudUpdate(true)
end

local function onServerDuelSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end

  local isActive = (parsed.active == true)
  local winnerName = tostring(parsed.winnerName or "")
  local winnerScore = math.floor(tonumber(parsed.winnerScore) or 0)

  state.duel = {
    active = isActive,
    remainingSec = math.max(0, math.floor(tonumber(parsed.remainingSec) or 0)),
    durationSec = math.max(0, math.floor(tonumber(parsed.durationSec) or 120)),
    leaderName = tostring(parsed.leaderName or ""),
    leaderScore = math.floor(tonumber(parsed.leaderScore) or 0),
    startedBy = tostring(parsed.startedBy or ""),
    winnerName = winnerName,
    winnerScore = winnerScore,
    standings = type(parsed.standings) == "table" and parsed.standings or {},
  }

  if isActive then
    rt.lastDuelWinnerKey = ""
  elseif winnerName ~= "" then
    local winKey = winnerName .. ":" .. tostring(winnerScore) .. ":" .. tostring(state.duel.durationSec)
    if rt.lastDuelWinnerKey ~= winKey then
      rt.lastDuelWinnerKey = winKey
      setEvent("info", "VENCEDOR: " .. winnerName, 0)
      state.statusMessage = "Duelo terminado · Vencedor: " .. winnerName
      rt.hudDirty = true
    end
  end

  pushHudUpdate()
end

local function onServerEnvSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end

  local applied = false
  local presetId = type(parsed.presetId) == "string" and parsed.presetId or ""
  if presetId ~= "" and type(extensions) == "table" and type(extensions.nohesi_os) == "table" and type(extensions.nohesi_os.applyEnvironmentPreset) == "function" then
    local ok = pcall(extensions.nohesi_os.applyEnvironmentPreset, presetId, true)
    if ok then
      applied = true
    end
  end

  local hour24 = tonumber(parsed.hour24)
  local hasHour = isFinite(hour24)
  local hasPlay = (type(parsed.play) == "boolean")
  if hasHour or hasPlay then
    local env = core_environment or (type(extensions) == "table" and extensions.core_environment or nil)
    if env and type(env.setTimeOfDay) == "function" then
      local curTime = 0.0
      local curPlay = false
      if type(env.getTimeOfDay) == "function" then
        local okTod, tod = pcall(env.getTimeOfDay)
        if okTod and type(tod) == "table" then
          if isFinite(tonumber(tod.time)) then
            curTime = tonumber(tod.time)
          end
          curPlay = (tod.play == true)
        end
      end
      local targetTime = hasHour and (((hour24 / 24.0) - 0.5) % 1.0) or curTime
      local targetPlay = hasPlay and parsed.play or curPlay
      local okSet = pcall(env.setTimeOfDay, { time = targetTime, play = targetPlay })
      if okSet then
        applied = true
      end
    end
  end

  if applied then
    local who = type(parsed.setBy) == "string" and parsed.setBy ~= "" and (" (" .. parsed.setBy .. ")") or ""
    state.statusMessage = "Ambiente da sala sincronizado" .. who
    pushHudUpdate()
  end
end

local function onServerBarriersSync(dataStr)
  local payload = safeJsonDecode(dataStr)
  if type(payload) ~= "table" then
    return
  end
  if extensions and extensions.nohesi_barriers and type(extensions.nohesi_barriers.applyServerSync) == "function" then
    pcall(extensions.nohesi_barriers.applyServerSync, payload)
  end
end

local function registerBeamMPHandlers()
  state.isMultiplayer = isBeamMP()
  if not hasBeamMPApi() then
    return
  end

  -- Hot-reload safe global trampoline: Ctrl+L swaps handler functions without stacking duplicate AddEventHandler listeners
  local dispatch = _G.__nohesiMpDispatch
  if type(dispatch) ~= "table" then
    dispatch = { registered = false, registeredEvents = {}, handlers = {} }
    _G.__nohesiMpDispatch = dispatch
  end
  if type(dispatch.registeredEvents) ~= "table" then
    dispatch.registeredEvents = {}
    if dispatch.registered then
      local legacyEvents = {
        "NoHesi_ConfigSync",
        "NoHesi_Leaderboard",
        "NoHesi_SpawnAssign",
        "NoHesi_SpawnsSync",
        "NoHesi_RequestSaveSpawn",
        "NoHesi_RespawnCar",
        "NoHesi_Pong",
      }
      for i = 1, #legacyEvents do
        dispatch.registeredEvents[legacyEvents[i]] = true
      end
    end
  end

  dispatch.handlers = {
    NoHesi_ConfigSync = onServerConfigSync,
    NoHesi_RoleSync = onServerRoleSync,
    NoHesi_TrafficCommand = onServerTrafficCommand,
    NoHesi_Leaderboard = onServerLeaderboardSync,
    NoHesi_SpawnAssign = onServerSpawnAssign,
    NoHesi_SpawnsSync = onServerSpawnsSync,
    NoHesi_RequestSaveSpawn = onServerRequestSaveSpawn,
    NoHesi_RespawnCar = onServerRespawnCar,
    NoHesi_Pong = onServerPong,
    NoHesi_RecordsSync = onServerRecordsSync,
    NoHesi_SpeedTrapRecord = onServerSpeedTrapRecord,
    NoHesi_DuelSync = onServerDuelSync,
    NoHesi_EnvSync = onServerEnvSync,
    NoHesi_BarriersSync = onServerBarriersSync,
  }

  local eventNames = {
    "NoHesi_ConfigSync",
    "NoHesi_RoleSync",
    "NoHesi_TrafficCommand",
    "NoHesi_Leaderboard",
    "NoHesi_SpawnAssign",
    "NoHesi_SpawnsSync",
    "NoHesi_RequestSaveSpawn",
    "NoHesi_RespawnCar",
    "NoHesi_Pong",
    "NoHesi_RecordsSync",
    "NoHesi_SpeedTrapRecord",
    "NoHesi_DuelSync",
    "NoHesi_EnvSync",
    "NoHesi_BarriersSync",
  }
  local addedCount = 0
  for i = 1, #eventNames do
    local evName = eventNames[i]
    if not dispatch.registeredEvents[evName] then
      local okReg, errReg = pcall(AddEventHandler, evName, function(...)
        local d = _G.__nohesiMpDispatch
        local fn = d and d.handlers and d.handlers[evName]
        if type(fn) == "function" then
          return fn(...)
        end
      end)
      if okReg then
        dispatch.registeredEvents[evName] = true
        addedCount = addedCount + 1
      else
        logWarn("AddEventHandler('" .. evName .. "') failed: " .. tostring(errReg))
      end
    end
  end
  dispatch.registered = true
  if addedCount > 0 then
    rt.mpTrampolineLogged = true
    logInfo("Registered BeamMP v6 trampoline client event handlers (+" .. tostring(addedCount) .. ").")
  elseif not rt.mpTrampolineLogged then
    rt.mpTrampolineLogged = true
    logInfo("Updated BeamMP v6 trampoline client event handlers after hot-reload.")
  end

  rt.mpHandlersRegistered = true
end

local function requestServerConfig()
  registerBeamMPHandlers()
  state.isMultiplayer = isBeamMP()
  if not state.isMultiplayer then
    rt.emaPingMs = -1
    rt.lastPongRealTime = -100
    return
  end
  pcall(TriggerServerEvent, "NoHesi_RequestConfig", "")
  sendPingHeartbeat(true)
end

-- ============================================================================
-- Scoring & Advanced Combos
-- ============================================================================

local function isRemoteMpVehicle(vehId)
  if not state.isMultiplayer then
    return false
  end
  if type(MPVehicleGE) == "table" then
    if type(MPVehicleGE.isOwn) == "function" then
      local ok, own = pcall(MPVehicleGE.isOwn, vehId)
      if ok and own == false then
        return true
      end
    elseif type(MPVehicleGE.getServerVehicleID) == "function" then
      local ok, srvId = pcall(MPVehicleGE.getServerVehicleID, vehId)
      if ok and srvId ~= nil and srvId ~= "" then
        return true
      end
    end
  end
  return false
end

local function getCandidateTrafficVehicles(playerId)
  if rt.trafficCandidateAccum < C.TRAFFIC_CANDIDATE_INTERVAL then
    return rt.cachedTrafficCandidates, rt.cachedTrafficIsActive
  end
  rt.trafficCandidateAccum = 0

  -- MP Guests: include Host-synced simple_traffic / isTraffic vehicles from map.objects!
  if state.isMultiplayer and not M.isTrafficHost() then
    local synced = {}
    if type(map) == "table" and type(map.objects) == "table" then
      for vehId, obj in pairs(map.objects) do
        if vehId ~= playerId and obj and obj.pos and obj.vel and isSyncedTrafficVehicle(vehId) then
          synced[#synced + 1] = vehId
        end
      end
    end
    state.trafficCountActive = #synced
    state.trafficActive = (#synced > 0)
    rt.cachedTrafficCandidates = synced
    rt.cachedTrafficIsActive = (#synced > 0)
    return synced, (#synced > 0)
  end

  if gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
    local ok, trafficList = pcall(gameplay_traffic.getTrafficList)
    if ok and type(trafficList) == "table" and #trafficList > 0 then
      state.trafficCountActive = #trafficList
      state.trafficActive = true
      rt.cachedTrafficCandidates = trafficList
      rt.cachedTrafficIsActive = true
      return trafficList, true
    end
  end

  state.trafficCountActive = 0
  state.trafficActive = false

  local fallback = {}
  if type(map) == "table" and type(map.objects) == "table" then
    for vehId, obj in pairs(map.objects) do
      if vehId ~= playerId and obj and obj.pos and obj.vel then
        if isSyncedTrafficVehicle(vehId) or not isRemoteMpVehicle(vehId) then
          fallback[#fallback + 1] = vehId
        end
      end
    end
  end
  rt.cachedTrafficCandidates = fallback
  rt.cachedTrafficIsActive = false
  return fallback, false
end

local function resetRunTracking(baselineBest)
  rt.runStartSimTime = -1
  rt.runMaxMult = 1.0
  rt.runMaxSpeedKmh = 0
  rt.pbHitThisRun = false
  rt.runStartBestScore = math.floor(tonumber(baselineBest) or tonumber(state.bestScore) or 0)
end

local function beginRunIfNeeded()
  if state.active and rt.runStartSimTime < 0 then
    rt.runStartSimTime = rt.simTime
    rt.runMaxMult = state.multiplier
    rt.runMaxSpeedKmh = state.speedKmh
    rt.runStartBestScore = math.floor(state.bestScore or 0)
    rt.pbHitThisRun = false
  end
end

local function checkPersonalBestHit()
  if not state.active or state.score <= 0 then
    return
  end
  if rt.runStartSimTime < 0 then
    rt.runStartSimTime = rt.simTime
    rt.runMaxMult = state.multiplier
    rt.runMaxSpeedKmh = state.speedKmh
    rt.runStartBestScore = math.floor(state.bestScore or 0)
    rt.pbHitThisRun = false
  else
    if state.multiplier > rt.runMaxMult then
      rt.runMaxMult = state.multiplier
    end
    if state.speedKmh > rt.runMaxSpeedKmh then
      rt.runMaxSpeedKmh = state.speedKmh
    end
  end
  local curScore = math.floor(state.score)
  if not rt.pbHitThisRun and rt.runStartBestScore > 0 and curScore > rt.runStartBestScore then
    rt.pbHitThisRun = true
    setEvent("new_pb", "NOVO RECORDE PESSOAL!", curScore)
    rt.hudDirty = true
  end
end

local function triggerCrash()
  rt.lastCrashTime = rt.simTime
  local runScore = math.floor(state.score)
  state.bestScore = math.max(state.bestScore, runScore)

  if cfg.crashResetsCombo == true then
    if runScore >= C.RUN_SUMMARY_MIN_SCORE then
      rt.runSummarySeq = rt.runSummarySeq + 1
      local startT = (rt.runStartSimTime >= 0) and rt.runStartSimTime or rt.simTime
      local peakMult = math.max(rt.runMaxMult, state.multiplier)
      local peakSpeed = math.max(rt.runMaxSpeedKmh, state.speedKmh)
      state.runSummary = {
        seq = rt.runSummarySeq,
        score = runScore,
        maxMult = round2(peakMult),
        nearMisses = state.nearMisses,
        maxSpeedKmh = math.floor(peakSpeed + 0.5),
        durationSec = math.max(1, math.floor((rt.simTime - startT) + 0.5)),
        isNewPB = (runScore > rt.runStartBestScore),
      }
    end
    resetRunTracking(math.max(state.bestScore, state.score))
  end

  setEvent("crash", "CRASH!", 0)

  if cfg.crashResetsCombo then
    state.score = 0
    state.multiplier = 1.0
    state.comboTimer = 0
    state.nearMisses = 0
    state.closeCalls = 0
    state.isWrongWay = false
    rt.wrongWayTimer = 0
    rt.speedDemonAccum = 0
    rt.recentPasses = {}
  end

  if not rt.hudConnected then
    showUiMessage(
      "NOHESI CRASH! Melhor: " .. tostring(math.floor(state.bestScore)) .. " pts",
      3,
      "nohesi_score",
      "warning"
    )
  end

  rt.hudDirty = true
  sendScoreUpdate(true)
  rt.peakScoringSpeedKmh = 0
end

local function extractNormalizedDir(obj)
  if not obj then
    return nil
  end
  local dir = obj.dirVec
  if dir and dir.x then
    local dLen = math.sqrt(dir.x * dir.x + dir.y * dir.y + dir.z * dir.z)
    if dLen > 0.001 then
      return dir.x / dLen, dir.y / dLen, dir.z / dLen
    end
  end
  local vel = obj.vel
  if vel and vel.x then
    local vLen = math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
    if vLen > 0.001 then
      return vel.x / vLen, vel.y / vLen, vel.z / vLen
    end
  end
  return nil
end

local function checkThreadTheNeedle(vehId, side, speedKmh)
  local fresh = {}
  for i = 1, #rt.recentPasses do
    local p = rt.recentPasses[i]
    if (rt.simTime - p.ts) <= (C.THREAD_NEEDLE_WINDOW_SEC + 0.4) then
      fresh[#fresh + 1] = p
    end
  end
  rt.recentPasses = fresh

  local triggered = false
  local oppositeSides = false

  if (rt.simTime - rt.lastThreadNeedleTime) >= C.THREAD_NEEDLE_COOLDOWN_SEC then
    for i = 1, #rt.recentPasses do
      local prev = rt.recentPasses[i]
      if prev.vehId ~= vehId and (rt.simTime - prev.ts) <= C.THREAD_NEEDLE_WINDOW_SEC then
        triggered = true
        if prev.side ~= side then
          oppositeSides = true
          break
        end
      end
    end
  end

  rt.recentPasses[#rt.recentPasses + 1] = {
    vehId = vehId,
    ts = rt.simTime,
    side = side,
  }

  if triggered then
    rt.lastThreadNeedleTime = rt.simTime
    rt.recentPasses = {}
    local basePts = oppositeSides and 2200 or 1800
    local pts = math.floor(basePts * state.multiplier)
    beginRunIfNeeded()
    state.score = state.score + pts
    state.multiplier = round2(math.min(C.MAX_MULTIPLIER, state.multiplier + 1.5))
    state.comboTimer = cfg.multiplierDecaySec
    state.bestScore = math.max(state.bestScore, math.floor(state.score))

    setEvent("thread_needle", "THREAD THE NEEDLE!", pts)
    if not rt.hudConnected then
      showUiMessage(
        "THREAD THE NEEDLE! +" .. tostring(pts) .. " pts (x" .. string.format("%.1f", state.multiplier) .. ")",
        3.0,
        "nohesi_score",
        "info"
      )
    end
    sendNearMissEvent("thread_needle", pts, state.multiplier, speedKmh)
    sendScoreUpdate(true)
    rt.hudDirty = true
    return true
  end
  return false
end

local function checkNearMisses(playerId, playerObj, speedKmh, dirX, dirY, dirZ, canScoreNearMiss, simDt)
  local leftDist = -1
  local rightDist = -1

  if not dirX then
    state.blindSpot.leftDist = -1
    state.blindSpot.rightDist = -1
    return
  end

  local candidates, isActiveTraffic = getCandidateTrafficVehicles(playerId)
  if #candidates == 0 and not state.isMultiplayer then
    state.blindSpot.leftDist = -1
    state.blindSpot.rightDist = -1
    return
  end

  local pPos = playerObj.pos
  local pVel = playerObj.vel
  local pvx = (pVel and tonumber(pVel.x)) or 0
  local pvy = (pVel and tonumber(pVel.y)) or 0
  local pvz = (pVel and tonumber(pVel.z)) or 0
  local dtSafe = clamp(tonumber(simDt) or 0.016, 0.004, 0.15)
  local upVec = playerObj.dirVecUp
  local upX = (upVec and upVec.x) or 0
  local upY = (upVec and upVec.y) or 0
  local upZ = (upVec and upVec.z) or 1

  local rX = dirY * upZ - dirZ * upY
  local rY = dirZ * upX - dirX * upZ
  local rZ = dirX * upY - dirY * upX
  local rLen = math.sqrt(rX * rX + rY * rY + rZ * rZ)
  if rLen > 0.001 then
    rX, rY, rZ = rX / rLen, rY / rLen, rZ / rLen
  else
    rX, rY, rZ = 1, 0, 0
  end

  local closeThresh = cfg.closeCallDistanceM + C.VEHICLE_HALF_WIDTH_PAD
  local nearThresh = cfg.nearMissDistanceM + C.VEHICLE_HALF_WIDTH_PAD
  if nearThresh < closeThresh then
    nearThresh = closeThresh
  end
  local doNearMiss = (canScoreNearMiss == true and speedKmh >= cfg.minScoreSpeedKmh)
  local didScoreNearMiss = false

  for i = 1, #candidates do
    local vehId = candidates[i]
    if vehId ~= playerId then
      local other = map.objects[vehId]
      if other and other.pos and other.vel then
        local dx = other.pos.x - pPos.x
        local dy = other.pos.y - pPos.y
        local dz = other.pos.z - pPos.z

        if math.abs(dz) < 3.5 then
          local along = dx * dirX + dy * dirY + dz * dirZ
          local sideVal = dx * rX + dy * rY + dz * rZ

          -- Blind-spot lateral proximity (longitudinal -6m..+5m, lateral 0..12m, zero allocations)
          if along >= -6.0 and along <= 5.0 then
            local latAbs = math.abs(sideVal)
            if latAbs <= 12.0 then
              if sideVal < 0 then
                if leftDist < 0 or latAbs < leftDist then
                  leftDist = latAbs
                end
              elseif sideVal > 0 then
                if rightDist < 0 or latAbs < rightDist then
                  rightDist = latAbs
                end
              end
            end
          end

          if doNearMiss then
            local lastHit = rt.vehicleCooldowns[vehId]
            if not lastHit or (rt.simTime - lastHit) >= C.VEHICLE_COOLDOWN_SEC then
              local ovx = tonumber(other.vel.x) or 0
              local ovy = tonumber(other.vel.y) or 0
              local ovz = tonumber(other.vel.z) or 0
              local otherSpeedMs = math.sqrt(ovx * ovx + ovy * ovy + ovz * ovz)

              -- Require moving target (> 3.0 m/s) even for active AI traffic so wrecked/stopped AI never farms near-misses
              if otherSpeedMs > 3.0 then
                local lateralDist = math.abs(sideVal)
                if lateralDist >= 1.2 and lateralDist <= nearThresh then
                  local rvx = pvx - ovx
                  local rvy = pvy - ovy
                  local rvz = pvz - ovz
                  local relSpeedMs = math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz)
                  local alongWindow = math.max(3.5, relSpeedMs * dtSafe * 0.75 + 2.5)
                  local distSq = dx * dx + dy * dy + dz * dz

                  if math.abs(along) <= alongWindow and distSq > 0.25 then
                    local tDirX, tDirY, tDirZ = extractNormalizedDir(other)
                    local headingDot = 1.0
                    if tDirX then
                      headingDot = dirX * tDirX + dirY * tDirY + dirZ * tDirZ
                    end

                    local isWrongWayPass = (headingDot < -0.5)
                    -- Use lateralDist so 3D longitudinal approach does not steal CLOSE CALL into NEAR MISS
                    local isClose = (lateralDist <= closeThresh)

                    local kind, label, basePts, multInc
                    if isWrongWayPass and isClose then
                      kind = "wrong_way"
                      label = "WRONG-WAY CLOSE CALL!"
                      basePts = 1750
                      multInc = 1.5
                      state.isWrongWay = true
                      rt.wrongWayTimer = C.WRONG_WAY_DECAY_SEC
                    elseif isWrongWayPass then
                      kind = "wrong_way"
                      label = "WRONG WAY!"
                      basePts = 750
                      multInc = 0.5
                      state.isWrongWay = true
                      rt.wrongWayTimer = C.WRONG_WAY_DECAY_SEC
                    elseif isClose then
                      kind = "close_call"
                      label = "CLOSE CALL!"
                      basePts = 1000
                      multInc = 1.0
                    else
                      kind = "near_miss"
                      label = "NEAR MISS!"
                      basePts = 500
                      multInc = 0.5
                    end

                    local pts = math.floor(basePts * state.multiplier)
                    beginRunIfNeeded()
                    state.score = state.score + pts
                    state.multiplier = round2(math.min(C.MAX_MULTIPLIER, state.multiplier + multInc))
                    state.comboTimer = cfg.multiplierDecaySec
                    state.nearMisses = state.nearMisses + 1
                    if isClose then
                      state.closeCalls = state.closeCalls + 1
                    end
                    state.bestScore = math.max(state.bestScore, math.floor(state.score))
                    didScoreNearMiss = true

                    rt.vehicleCooldowns[vehId] = rt.simTime
                    setEvent(kind, label, pts)

                    if not rt.hudConnected then
                      showUiMessage(
                        label .. " +" .. tostring(pts) .. " pts (x" .. string.format("%.1f", state.multiplier) .. ") | Score: " .. tostring(math.floor(state.score)),
                        2.5,
                        "nohesi_score",
                        "info"
                      )
                    end

                    sendNearMissEvent(kind, pts, state.multiplier, speedKmh)
                    sendScoreUpdate(true)
                    rt.hudDirty = true

                    local side = sideVal >= 0 and 1 or -1
                    checkThreadTheNeedle(vehId, side, speedKmh)
                  end
                end
              end
            end
          end
        end
      end
    end
  end

  -- Also include remote MP player vehicles in blind-spot lateral proximity checks
  -- Skip local AI trafficSet BEFORE isRemoteMpVehicle & use cached isUnicycleById to avoid per-frame C++ pcalls
  if state.isMultiplayer and type(map) == "table" and type(map.objects) == "table" then
    local trafficSet = rt.scratchTrafficSet
    for k in pairs(trafficSet) do
      trafficSet[k] = nil
    end
    if isActiveTraffic then
      for i = 1, #candidates do
        trafficSet[candidates[i]] = true
      end
    end
    for vehId, other in pairs(map.objects) do
      if vehId ~= playerId and not trafficSet[vehId] and not isSyncedTrafficVehicle(vehId) and other and other.pos and isRemoteMpVehicle(vehId) then
        if not isUnicycleById(vehId) then
          local dx = other.pos.x - pPos.x
          local dy = other.pos.y - pPos.y
          local dz = other.pos.z - pPos.z
          if math.abs(dz) < 3.5 then
            local along = dx * dirX + dy * dirY + dz * dirZ
            if along >= -6.0 and along <= 5.0 then
              local sideVal = dx * rX + dy * rY + dz * rZ
              local latAbs = math.abs(sideVal)
              if latAbs <= 12.0 then
                if sideVal < 0 then
                  if leftDist < 0 or latAbs < leftDist then
                    leftDist = latAbs
                  end
                elseif sideVal > 0 then
                  if rightDist < 0 or latAbs < rightDist then
                    rightDist = latAbs
                  end
                end
              end
            end
          end
        end
      end
    end
  end

  state.blindSpot.leftDist = leftDist >= 0 and round1(leftDist) or -1
  state.blindSpot.rightDist = rightDist >= 0 and round1(rightDist) or -1
  if didScoreNearMiss then
    checkPersonalBestHit()
  end
end

-- ============================================================================
-- v4.0 Speed Traps & Multiplayer Tandem / Convoy Bonus
-- ============================================================================

local function resolveRemoteVehicleOwnerName(vehId)
  if type(MPVehicleGE) == "table" then
    if type(MPVehicleGE.getVehicleByGameID) == "function" then
      local ok, vData = pcall(MPVehicleGE.getVehicleByGameID, vehId)
      if ok and type(vData) == "table" and type(vData.ownerName) == "string" and vData.ownerName ~= "" then
        return vData.ownerName
      end
    end
    if type(MPVehicleGE.getVehicles) == "function" then
      local ok, mpVehs = pcall(MPVehicleGE.getVehicles)
      if ok and type(mpVehs) == "table" then
        for _, vData in pairs(mpVehs) do
          if type(vData) == "table" and tonumber(vData.gameVehicleID) == vehId and type(vData.ownerName) == "string" and vData.ownerName ~= "" then
            return vData.ownerName
          end
        end
      end
    end
  end
  return "Amigo"
end

local function checkSpeedTraps(playerPos, speedKmh, dirX, dirY)
  if not state.active or not playerPos then
    state.nextSpeedTrap = nil
    return
  end
  local lvl = getCurrentLevelName()
  local traps = SPEED_TRAPS_BY_MAP[lvl]
  if type(traps) ~= "table" or #traps == 0 then
    state.nextSpeedTrap = nil
    return
  end

  local px = tonumber(playerPos.x) or 0
  local py = tonumber(playerPos.y) or 0
  local pz = tonumber(playerPos.z) or 0
  local maxAheadDist = C.SPEED_TRAP_AHEAD_MAX_DIST_M
  local maxAheadDistSq = maxAheadDist * maxAheadDist
  local bestAheadTrap = nil
  local bestAheadDist = maxAheadDist + 1.0
  local triggeredPass = false

  for i = 1, #traps do
    local trap = traps[i]
    local lastTs = rt.speedTrapCooldowns[trap.id]
    if not lastTs or (rt.simTime - lastTs) >= C.SPEED_TRAP_COOLDOWN_SEC then
      local dz = math.abs(pz - (tonumber(trap.pos.z) or pz))
      local dx = trap.pos.x - px
      local dy = trap.pos.y - py
      local distSq = dx * dx + dy * dy
      local r = trap.radius or 40
      local rSq = r * r

      if not triggeredPass and speedKmh >= C.SPEED_TRAP_MIN_KMH and dz <= C.SPEED_TRAP_MAX_Z_DELTA and distSq <= rSq then
        triggeredPass = true
        rt.speedTrapCooldowns[trap.id] = rt.simTime
        local spdInt = math.floor(speedKmh)
        local pts = math.floor(speedKmh * 2)
        beginRunIfNeeded()
        state.score = state.score + pts
        state.bestScore = math.max(state.bestScore, math.floor(state.score))
        local curModel = (type(rt.curPlayerModel) == "string" and rt.curPlayerModel ~= "") and rt.curPlayerModel or (cfg.starterVehicleModel or "")

        if isBeamMP() then
          setEvent("speed_trap", trap.name .. " · " .. tostring(spdInt) .. " km/h", pts)
          pcall(TriggerServerEvent, "NoHesi_SpeedTrapPass", safeJsonEncode({
            trapId = trap.id,
            trapName = trap.name,
            speedKmh = spdInt,
            vehicle = curModel,
          }))
        else
          -- Update local Solo speed trap leaderboard records
          local isNewSoloRecord = false
          local existingIdx = nil
          for j = 1, #state.speedTraps do
            if state.speedTraps[j].trapId == trap.id then
              existingIdx = j
              break
            end
          end
          if existingIdx then
            if spdInt > (tonumber(state.speedTraps[existingIdx].speedKmh) or 0) then
              state.speedTraps[existingIdx].speedKmh = spdInt
              state.speedTraps[existingIdx].vehicle = curModel
              state.speedTraps[existingIdx].holder = "Solo"
              state.speedTraps[existingIdx].ts = rt.realTime
              isNewSoloRecord = true
            end
          else
            state.speedTraps[#state.speedTraps + 1] = {
              trapId = trap.id,
              trapName = trap.name,
              holder = "Solo",
              speedKmh = spdInt,
              vehicle = curModel,
              ts = rt.realTime,
            }
            isNewSoloRecord = true
          end
          if isNewSoloRecord then
            table.sort(state.speedTraps, function(a, b)
              if a.speedKmh ~= b.speedKmh then
                return a.speedKmh > b.speedKmh
              end
              return a.trapName:lower() < b.trapName:lower()
            end)
            rt.slowHudDirty = true
            setEvent("speed_trap", "NOVO RECORDE! " .. trap.name .. " · " .. tostring(spdInt) .. " km/h", pts)
          else
            setEvent("speed_trap", trap.name .. " · " .. tostring(spdInt) .. " km/h", pts)
          end
        end

        checkPersonalBestHit()
        rt.hudDirty = true
      elseif dirX and dirY and dz <= C.SPEED_TRAP_AHEAD_MAX_Z_DELTA and distSq > rSq and distSq <= maxAheadDistSq then
        local distM = math.sqrt(distSq)
        if distM > r and distM <= maxAheadDist then
          local fwdDot = (dx * dirX + dy * dirY) / distM
          if fwdDot > C.SPEED_TRAP_AHEAD_MIN_DOT and distM < bestAheadDist then
            bestAheadDist = distM
            bestAheadTrap = trap
          end
        end
      end
    end
  end

  if bestAheadTrap then
    local recKmh = 0
    local recHolder = ""
    for j = 1, #state.speedTraps do
      local st = state.speedTraps[j]
      if st and st.trapId == bestAheadTrap.id then
        recKmh = tonumber(st.speedKmh) or 0
        recHolder = tostring(st.holder or "")
        break
      end
    end
    local nt = rt.scratchNextSpeedTrap
    nt.id = bestAheadTrap.id
    nt.name = bestAheadTrap.name
    nt.distM = math.floor(bestAheadDist + 0.5)
    nt.recordKmh = recKmh
    nt.recordHolder = recHolder
    state.nextSpeedTrap = nt
  else
    state.nextSpeedTrap = nil
  end
end

local function resetTandemState()
  rt.tandemTimer = 0
  rt.tandemBonusAccum = 0
  state.tandem.active = false
  state.tandem.partnerName = ""
  state.tandem.distanceM = 0
end

local function updateTandemConvoy(dtCheck, playerId, playerObj, speedKmh, dirX, dirY, dirZ)
  if not state.isMultiplayer or not isBeamMP() or not dirX or not playerObj or not playerObj.pos then
    resetTandemState()
    state.nearestFriend = nil
    return
  end
  if type(map) ~= "table" or type(map.objects) ~= "table" then
    resetTandemState()
    state.nearestFriend = nil
    return
  end
  if type(MPVehicleGE) ~= "table" or type(MPVehicleGE.isOwn) ~= "function" then
    resetTandemState()
    state.nearestFriend = nil
    return
  end

  local trafficSet = rt.scratchTrafficSet
  for k in pairs(trafficSet) do
    trafficSet[k] = nil
  end
  if gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
    local okT, tList = pcall(gameplay_traffic.getTrafficList)
    if okT and type(tList) == "table" then
      for i = 1, #tList do
        trafficSet[tList[i]] = true
      end
    end
  end

  local pPos = playerObj.pos
  local canTandem = (speedKmh >= C.TANDEM_MIN_KMH)
  local maxDistSq = C.TANDEM_MAX_DIST_M * C.TANDEM_MAX_DIST_M
  local minPartnerSpeedMs = C.TANDEM_PARTNER_MIN_KMH / 3.6
  local minPartnerSpeedSq = minPartnerSpeedMs * minPartnerSpeedMs
  local bestVehId = nil
  local bestDistSq = maxDistSq + 1

  local maxCompassDistSq = C.CONVOY_COMPASS_MAX_DIST_M * C.CONVOY_COMPASS_MAX_DIST_M
  local bestFriendId = nil
  local bestFriendDistSq = maxCompassDistSq + 1
  local bestFriendDx = 0
  local bestFriendDy = 0

  for vehId, other in pairs(map.objects) do
    if vehId ~= playerId and not trafficSet[vehId] and not isSyncedTrafficVehicle(vehId) and other and other.pos then
      local okOwn, own = pcall(MPVehicleGE.isOwn, vehId)
      if okOwn and own == false then
        if not isUnicycleById(vehId) then
          local dx = other.pos.x - pPos.x
          local dy = other.pos.y - pPos.y
          local dz = other.pos.z - pPos.z
          local distSq = dx * dx + dy * dy + dz * dz

          -- Convoy Compass: nearest remote MP friend within 5000m (independent of 100 km/h Tandem gate)
          if distSq <= maxCompassDistSq and distSq < bestFriendDistSq then
            bestFriendId = vehId
            bestFriendDistSq = distSq
            bestFriendDx = dx
            bestFriendDy = dy
          end

          -- Tandem Bonus: close parallel driving >= 100 km/h
          if canTandem and other.vel and distSq <= maxDistSq and distSq < bestDistSq then
            local ovx = tonumber(other.vel.x) or 0
            local ovy = tonumber(other.vel.y) or 0
            local ovz = tonumber(other.vel.z) or 0
            local otherSpeedSq = ovx * ovx + ovy * ovy + ovz * ovz
            if otherSpeedSq >= minPartnerSpeedSq then
              local tDirX, tDirY, tDirZ = extractNormalizedDir(other)
              if tDirX then
                local dot = dirX * tDirX + dirY * tDirY + dirZ * tDirZ
                if dot > C.TANDEM_MIN_DOT then
                  bestVehId = vehId
                  bestDistSq = distSq
                end
              end
            end
          end
        end
      end
    end
  end

  if bestFriendId ~= nil then
    local bestDist = math.sqrt(bestFriendDistSq)
    local fwdComp = bestFriendDx * dirX + bestFriendDy * dirY
    local rightComp = bestFriendDx * dirY - bestFriendDy * dirX
    local relAngleDeg = math.floor(math.deg(math.atan2(rightComp, fwdComp)) + 0.5)
    local absAng = math.abs(relAngleDeg)
    local dirLabel
    if absAng <= 45 then
      dirLabel = "à frente"
    elseif absAng >= 135 then
      dirLabel = "atrás"
    elseif relAngleDeg > 0 then
      dirLabel = "direita"
    else
      dirLabel = "esquerda"
    end
    local nf = rt.scratchNearestFriend
    nf.name = resolveRemoteVehicleOwnerName(bestFriendId)
    nf.distM = math.floor(bestDist + 0.5)
    nf.relAngleDeg = relAngleDeg
    nf.dirLabel = dirLabel
    state.nearestFriend = nf
  else
    state.nearestFriend = nil
  end

  if canTandem and bestVehId ~= nil then
    rt.tandemTimer = rt.tandemTimer + dtCheck
    if rt.tandemTimer >= C.TANDEM_ACTIVATE_SEC then
      state.tandem.active = true
      state.tandem.partnerName = resolveRemoteVehicleOwnerName(bestVehId)
      state.tandem.distanceM = math.floor(math.sqrt(bestDistSq) + 0.5)

      rt.tandemBonusAccum = rt.tandemBonusAccum + dtCheck
      if rt.tandemBonusAccum >= C.TANDEM_BONUS_INTERVAL_SEC then
        rt.tandemBonusAccum = rt.tandemBonusAccum - C.TANDEM_BONUS_INTERVAL_SEC
        if state.active then
          local pts = math.floor(300 * state.multiplier)
          beginRunIfNeeded()
          state.score = state.score + pts
          state.bestScore = math.max(state.bestScore, math.floor(state.score))
          setEvent("tandem", "TANDEM BONUS!", pts)
          checkPersonalBestHit()
          rt.hudDirty = true
          sendScoreUpdate(true)
        end
      end
    else
      state.tandem.active = false
    end
  else
    resetTandemState()
  end
end

-- ============================================================================
-- Public Commands (HUD Quick Panel & Lua API)
-- ============================================================================

local function resolveEffectiveTrafficCount(requestedCount)
  local base = math.floor(tonumber(requestedCount) or 12)
  if base <= 0 then
    return 0
  end

  local remoteMpCount = countActiveRemoteMpVehicles()
  local perf = getPerfExt()
  if perf then
    if type(perf.getEffectiveTrafficCount) == "function" then
      return math.max(0, math.floor(tonumber(perf.getEffectiveTrafficCount(base, remoteMpCount)) or 0))
    end
    if type(perf.getEffectiveTrafficCap) == "function" then
      local pSt = type(perf.getState) == "function" and perf.getState(false) or nil
      if type(pSt) == "table" and tonumber(pSt.localMaxTraffic) == -1 then
        return 0
      end
      local cap = math.floor(tonumber(perf.getEffectiveTrafficCap(base, remoteMpCount)) or 0)
      if cap > 0 then
        base = math.min(base, cap)
      end
    end
  end

  return math.max(1, base)
end

local function requireAdminOrBlock()
  if state.isMultiplayer and not M.isAdmin() then
    local msg = "Apenas o Host pode alterar configurações da sala."
    state.statusMessage = msg
    setEvent("info", "APENAS HOST", 0)
    showUiMessage("[NoHesi] " .. msg, 3, "nohesi_host_only", "warning")
    pushHudUpdate()
    return false, { ok = false, hostOnly = true, error = msg }
  end
  return true, nil
end

local function pushTrafficConfigToServer(patch, action)
  if not state.isMultiplayer or not isBeamMP() then
    return
  end
  rt.trafficCmdSeq = (rt.trafficCmdSeq or 0) + 1
  local reqId = tostring(rt.trafficCmdSeq) .. "_" .. tostring(math.floor(rt.realTime * 1000))
  rt.lastTrafficCmdReqId = reqId
  local payload = {}
  if type(patch) == "table" then
    for k, v in pairs(patch) do
      payload[k] = v
    end
  end
  if type(action) == "string" and action ~= "" then
    payload.action = action
  end
  payload.reqId = reqId
  pcall(TriggerServerEvent, "NoHesi_SetTrafficConfig", safeJsonEncode(payload))
end

executeSpawnTraffic = function()
  rt.autoSpawnPending = false
  rt.autoSpawnTimer = 0
  rt.autoSpawnDone = true

  if state.isMultiplayer and not M.isTrafficHost() then
    return false
  end

  local remoteMpCount = countActiveRemoteMpVehicles()
  local trafficExt = getTrafficExt()
  local ok, spawnedCount = false, 0

  if trafficExt and type(trafficExt.spawnTraffic) == "function" then
    ok, spawnedCount = trafficExt.spawnTraffic(cfg, remoteMpCount)
  else
    if not gameplay_traffic and type(extensions) == "table" and type(extensions.load) == "function" then
      pcall(extensions.load, "gameplay_traffic")
    end
    local count = state.isMultiplayer
      and math.floor(clamp(tonumber(cfg.trafficCount) or 12, 0, C.MP_MAX_SHARED_TRAFFIC))
      or resolveEffectiveTrafficCount(cfg.trafficCount or 12)
    if count <= 0 then
      if gameplay_traffic and type(gameplay_traffic.deleteVehicles) == "function" then
        pcall(gameplay_traffic.deleteVehicles)
      end
      ok = true
      spawnedCount = 0
    elseif gameplay_traffic and type(gameplay_traffic.setupTraffic) == "function" then
      local perf = getPerfExt()
      local cfgSimpleExplicitFalse = (type(cfg) == "table" and cfg.simpleTrafficVehicles == false)
      local cfgWantsSimple = not cfgSimpleExplicitFalse
      local existingSimple = false
      if type(settings) == "table" and type(settings.getValue) == "function" then
        local okSimple, curSimple = pcall(settings.getValue, "trafficSimpleVehicles")
        if okSimple and curSimple == true then
          existingSimple = true
        end
      end
      local useSimple = state.isMultiplayer or cfgWantsSimple or existingSimple
      if not state.isMultiplayer and perf and type(perf.shouldUseSimpleTraffic) == "function" then
        if perf.shouldUseSimpleTraffic(cfgWantsSimple) then
          useSimple = true
        end
      elseif not state.isMultiplayer and perf and type(perf.shouldForceSimpleTraffic) == "function" and perf.shouldForceSimpleTraffic() then
        useSimple = true
      end
      local opts = {
        simpleVehs = useSimple,
      }
      local callOk, callRes = pcall(gameplay_traffic.setupTraffic, count, opts)
      if callOk and callRes ~= false then
        ok = true
        spawnedCount = count
      end
    end
  end

  if not ok then
    state.statusMessage = "Falha ao carregar tráfego"
    pushHudUpdate()
    return false
  end

  rt.vehicleCooldowns = {}
  rt.trafficCandidateAccum = C.TRAFFIC_CANDIDATE_INTERVAL
  rt.cachedTrafficCandidates = {}
  rt.cachedTrafficIsActive = false

  if spawnedCount <= 0 then
    state.trafficActive = false
    state.trafficCountActive = 0
    state.statusMessage = "Tráfego desativado (Off)"
    pushHudUpdate()
    return true
  end

  state.trafficActive = true
  state.trafficCountActive = spawnedCount
  state.statusMessage = "Tráfego ativo (" .. tostring(spawnedCount) .. ")"
  setEvent("info", "TRAFFIC x" .. tostring(spawnedCount), 0)

  if not rt.hudConnected and not rt.hudHintShown and not rt.hudHintPending then
    rt.hudHintPending = true
    rt.hudHintTimer = C.HUD_HINT_DELAY_SEC
  end
  pushHudUpdate()
  return true
end

executeClearTraffic = function()
  rt.autoSpawnPending = false
  rt.autoSpawnTimer = 0
  rt.autoSpawnDone = true

  local trafficExt = getTrafficExt()
  if trafficExt and type(trafficExt.clearTraffic) == "function" then
    trafficExt.clearTraffic()
  elseif gameplay_traffic and type(gameplay_traffic.deleteVehicles) == "function" then
    pcall(gameplay_traffic.deleteVehicles)
  end

  rt.vehicleCooldowns = {}
  rt.trafficCandidateAccum = C.TRAFFIC_CANDIDATE_INTERVAL
  rt.cachedTrafficCandidates = {}
  rt.cachedTrafficIsActive = false
  state.trafficActive = false
  state.trafficCountActive = 0
  state.statusMessage = "Tráfego limpo"
  setEvent("info", "TRAFFIC CLEARED", 0)
  pushHudUpdate()
  return true
end

function M.spawnTraffic()
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  if state.isMultiplayer then
    cfg.trafficCount = math.floor(clamp(tonumber(cfg.trafficCount) or 12, 0, C.MP_MAX_SHARED_TRAFFIC))
    pushTrafficConfigToServer({ trafficCount = cfg.trafficCount }, "spawn")
    if not M.isTrafficHost() then
      state.statusMessage = "A sincronizar tráfego com o Host..."
      pushHudUpdate()
      return true
    end
  end
  return executeSpawnTraffic()
end

function M.clearTraffic()
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  if state.isMultiplayer then
    pushTrafficConfigToServer({}, "clear")
    if not M.isTrafficHost() then
      state.statusMessage = "A limpar tráfego na sala..."
      pushHudUpdate()
      return true
    end
  end
  return executeClearTraffic()
end

function M.applyPreset(presetId)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local preset = PRESETS[presetId]
  if not preset then
    return false
  end

  mergeConfig(preset)
  cfg.presetId = presetId
  if state.isMultiplayer then
    cfg.trafficCount = math.floor(clamp(tonumber(cfg.trafficCount) or 12, 0, C.MP_MAX_SHARED_TRAFFIC))
  end
  state.statusMessage = "Preset: " .. preset.label
  setEvent("info", "PRESET: " .. preset.label, 0)
  logInfo("Applied gameplay preset: " .. tostring(presetId))

  local wantSpawn = (state.trafficActive or cfg.autoSpawnTraffic)
  if state.isMultiplayer then
    pushTrafficConfigToServer({
      presetId = presetId,
      trafficCount = cfg.trafficCount,
      trafficSpeedKmh = cfg.trafficSpeedKmh,
      trafficAiStyle = cfg.trafficAiStyle,
    }, wantSpawn and "spawn" or "apply")
    if not M.isTrafficHost() then
      pushHudUpdate()
      return true
    end
  end

  if wantSpawn then
    executeSpawnTraffic()
  else
    pushHudUpdate()
  end
  return true
end

function M.adjustTrafficCount(delta)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local d = math.floor(tonumber(delta) or 0)
  if d == 0 then
    return cfg.trafficCount
  end
  local maxCap = state.isMultiplayer and C.MP_MAX_SHARED_TRAFFIC or 30
  cfg.trafficCount = math.floor(clamp((cfg.trafficCount or 12) + d, 0, maxCap))
  cfg.presetId = "custom"

  local action = (cfg.trafficCount == 0) and "clear" or (state.trafficActive and "spawn" or "apply")
  if state.isMultiplayer then
    pushTrafficConfigToServer({
      presetId = "custom",
      trafficCount = cfg.trafficCount,
    }, action)
    if not M.isTrafficHost() then
      state.statusMessage = "Tráfego alvo: " .. tostring(cfg.trafficCount)
      pushHudUpdate()
      return cfg.trafficCount
    end
  end

  if cfg.trafficCount == 0 then
    executeClearTraffic()
  elseif state.trafficActive then
    executeSpawnTraffic()
  else
    state.statusMessage = "Tráfego alvo: " .. tostring(cfg.trafficCount)
    pushHudUpdate()
  end
  return cfg.trafficCount
end

function M.adjustTrafficSpeed(delta)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local d = math.floor(tonumber(delta) or 0)
  if d == 0 then
    return cfg.trafficSpeedKmh
  end
  cfg.trafficSpeedKmh = math.floor(clamp((cfg.trafficSpeedKmh or 110) + d, 40, 250))
  cfg.presetId = "custom"

  if state.isMultiplayer then
    pushTrafficConfigToServer({
      presetId = "custom",
      trafficSpeedKmh = cfg.trafficSpeedKmh,
    }, "apply")
  end

  local trafficExt = getTrafficExt()
  if M.isTrafficHost() and state.trafficActive and trafficExt and type(trafficExt.applyTrafficVars) == "function" then
    trafficExt.applyTrafficVars(cfg)
  end

  state.statusMessage = "Velocidade tráfego: " .. tostring(cfg.trafficSpeedKmh) .. " km/h"
  pushHudUpdate()
  return cfg.trafficSpeedKmh
end

function M.setTrafficAiStyle(style)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  if style ~= "realistic" and style ~= "highway_flow" and style ~= "aggressive" then
    return false
  end

  cfg.trafficAiStyle = style
  cfg.presetId = "custom"

  if state.isMultiplayer then
    pushTrafficConfigToServer({
      presetId = "custom",
      trafficAiStyle = style,
    }, "apply")
  end

  local trafficExt = getTrafficExt()
  if M.isTrafficHost() and state.trafficActive and trafficExt and type(trafficExt.applyTrafficVars) == "function" then
    trafficExt.applyTrafficVars(cfg)
  end

  local styleLabels = {
    realistic = "Realista",
    highway_flow = "Fluido Autoestrada",
    aggressive = "Agressivo",
  }
  local label = styleLabels[style] or style
  state.statusMessage = "Perfil IA: " .. label
  setEvent("info", "IA: " .. string.upper(label), 0)
  logInfo("Updated traffic AI style: " .. tostring(style))
  pushHudUpdate()
  return cfg.trafficAiStyle
end

function M.setModernTrafficFleet(enabled)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local flag = (enabled == true)
  cfg.modernTrafficFleet = flag
  state.statusMessage = flag and "Frota Moderna ativada" or "Frota Clássica ativada"
  setEvent("info", flag and "FROTA MODERNA ON" or "FROTA MODERNA OFF", 0)
  logInfo("Updated modernTrafficFleet: " .. tostring(flag))

  if state.isMultiplayer then
    pushTrafficConfigToServer({ modernTrafficFleet = flag }, state.trafficActive and "spawn" or "apply")
    if not M.isTrafficHost() then
      pushHudUpdate()
      return { ok = true, enabled = (cfg.modernTrafficFleet == true) }
    end
  end

  if state.trafficActive then
    executeSpawnTraffic()
  else
    pushHudUpdate()
  end
  return { ok = true, enabled = (cfg.modernTrafficFleet == true) }
end

function M.setTrafficSignalsAndLights(enabled)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local flag = (enabled == true)
  cfg.trafficSignalsAndLights = flag

  if state.isMultiplayer then
    pushTrafficConfigToServer({ trafficSignalsAndLights = flag }, "apply")
  end

  local trafficExt = getTrafficExt()
  if M.isTrafficHost() and trafficExt and type(trafficExt.setSignalsAndLightsEnabled) == "function" then
    trafficExt.setSignalsAndLightsEnabled(flag)
  end

  state.statusMessage = flag and "Piscas & Luzes IA ativados" or "Piscas & Luzes IA desativados"
  setEvent("info", flag and "LUZES IA ON" or "LUZES IA OFF", 0)
  logInfo("Updated trafficSignalsAndLights: " .. tostring(flag))
  pushHudUpdate()
  return { ok = true, enabled = (cfg.trafficSignalsAndLights == true) }
end

function M.setTrafficPolice(enabled)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local flag = (enabled == true)
  cfg.trafficPoliceEnabled = flag
  state.statusMessage = flag and "Polícia IA ativada" or "Polícia IA desativada"
  setEvent("info", flag and "POLÍCIA IA ON" or "POLÍCIA IA OFF", 0)
  logInfo("Updated trafficPoliceEnabled: " .. tostring(flag))

  if state.isMultiplayer then
    pushTrafficConfigToServer({ trafficPoliceEnabled = flag }, state.trafficActive and "spawn" or "apply")
    if not M.isTrafficHost() then
      pushHudUpdate()
      return { ok = true, enabled = (cfg.trafficPoliceEnabled == true) }
    end
  end

  if state.trafficActive then
    executeSpawnTraffic()
  else
    pushHudUpdate()
  end
  return { ok = true, enabled = (cfg.trafficPoliceEnabled == true) }
end

function M.getActiveSpawnTransform(zoneId)
  if #state.spawnZones == 0 or #rt.discoveredNativeSpawns == 0 then
    discoverNativeSpawnSpheres()
    rebuildSpawnZonesList()
  end

  local zone = findSpawnZone(zoneId or cfg.activeSpawnZoneId)
  if not zone then
    return nil
  end

  local targetPos, targetRot = computeFormationPose(zone)
  if not targetPos or not targetRot then
    return nil
  end

  return targetPos, targetRot, zone
end

function M.getMapSpawnZones()
  if isInMission() and (#state.spawnZones == 0 or #rt.discoveredNativeSpawns == 0) then
    discoverNativeSpawnSpheres()
    rebuildSpawnZonesList()
  end

  local activeId = cfg.activeSpawnZoneId or "default"
  local out = {}
  local originFallback = nil

  for i = 1, #state.spawnZones do
    local z = state.spawnZones[i]
    if type(z) == "table" and type(z.id) == "string" and z.id ~= "" then
      local basePos = resolveZoneTransform(z)
      if basePos then
        local px = tonumber(basePos.x)
        local py = tonumber(basePos.y)
        local pz = tonumber(basePos.z)
        if isFinite(px) and isFinite(py) and isFinite(pz) then
          local entry = {
            id = z.id,
            name = tostring(z.name or z.id),
            x = round2(px),
            y = round2(py),
            z = round2(pz),
            isActive = (z.id == activeId),
            custom = (z.custom == true),
          }
          local isOrigin = (math.abs(px) < 1.0 and math.abs(py) < 1.0 and math.abs(pz) < 1.0)
          if not isOrigin then
            out[#out + 1] = entry
          elseif not originFallback then
            originFallback = entry
          end
        end
      end
    end
  end

  if #out == 0 and originFallback then
    out[1] = originFallback
  end
  return out
end

function M.getMapSpeedTraps()
  local lvl = getCurrentLevelName()
  local traps = SPEED_TRAPS_BY_MAP[lvl]
  if type(traps) ~= "table" or #traps == 0 then
    return {}
  end

  local recById = {}
  if type(state.speedTraps) == "table" then
    for i = 1, #state.speedTraps do
      local st = state.speedTraps[i]
      if type(st) == "table" and type(st.trapId) == "string" and st.trapId ~= "" then
        recById[st.trapId] = st
      end
    end
  end

  local out = {}
  for i = 1, #traps do
    local trap = traps[i]
    if type(trap) == "table" and type(trap.pos) == "table" then
      local tx = tonumber(trap.pos.x)
      local ty = tonumber(trap.pos.y)
      local tz = tonumber(trap.pos.z)
      if isFinite(tx) and isFinite(ty) and isFinite(tz) then
        local rec = recById[trap.id]
        out[#out + 1] = {
          id = tostring(trap.id or ("trap_" .. tostring(i))),
          name = tostring(trap.name or trap.id or "Radar"),
          x = round2(tx),
          y = round2(ty),
          z = round2(tz),
          recordKmh = rec and math.floor(tonumber(rec.speedKmh) or 0) or 0,
          recordHolder = rec and tostring(rec.holder or "") or "",
        }
      end
    end
  end
  return out
end

function M.clearCrashCooldownForTeleport()
  rt.lastCrashTime = rt.simTime
  local pid = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  if pid and pid >= 0 and type(map) == "table" and type(map.objects) == "table" and map.objects[pid] then
    rt.prevDamage = tonumber(map.objects[pid].damage) or 0
  else
    rt.prevDamage = 0
  end
  return true
end

function M.markStarterApplied()
  rt.starterAppliedForLevel = true
  rt.starterPending = false
  rt.pendingSpawnTeleport = nil
end

function M.teleportToSpawn(zoneId)
  if #state.spawnZones == 0 or #rt.discoveredNativeSpawns == 0 then
    discoverNativeSpawnSpheres()
    rebuildSpawnZonesList()
  end

  local target = findSpawnZone(zoneId)
  if not target then
    state.statusMessage = "Nenhum spawn disponível"
    pushHudUpdate()
    return false
  end

  cfg.activeSpawnZoneId = target.id
  local ok = teleportVehicleToZone(target)
  if ok then
    state.statusMessage = "Teleportado: " .. tostring(target.name)
    setEvent("info", "SPAWN: " .. tostring(target.name), 0)
  else
    state.statusMessage = "Erro ao teleportar para " .. tostring(target.name)
  end
  pushHudUpdate()
  return ok
end

function M.saveCurrentSpawn(name)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  if not be or type(be.getPlayerVehicle) ~= "function" then
    return false
  end
  local veh = be:getPlayerVehicle(0)
  if not veh or isUnicycleVehicle(veh) then
    state.statusMessage = "Entra num veículo antes de guardar um spawn"
    pushHudUpdate()
    return false
  end

  local okPos, rawPos = pcall(function() return veh:getPosition() end)
  local okRot, rawRot = pcall(function() return veh:getRotation() end)
  if not okPos or not rawPos then
    return false
  end

  local q = (okRot and rawRot and type(quat) == "function") and quat(rawRot) or { x = 0, y = 0, z = 0, w = 1 }
  local okFwd, rawFwd = pcall(function() return veh:getDirectionVector() end)
  local okUp, rawUp = pcall(function() return veh:getDirectionVectorUp() end)

  local curLevel = getCurrentLevelName()
  local cleanName = (type(name) == "string" and name:gsub("^%s+", ""):gsub("%s+$", "") or "")
  if cleanName == "" then
    cleanName = "Highway Spot #" .. tostring(#rt.localSavedSpawns + #rt.serverSyncedSpawns + 1)
  end
  cleanName = cleanName:sub(1, 36)

  local zone = {
    id = slugifyId(cleanName),
    name = cleanName,
    map = curLevel,
    pos = {
      x = round2(tonumber(rawPos.x) or 0),
      y = round2(tonumber(rawPos.y) or 0),
      z = round2(tonumber(rawPos.z) or 0),
    },
    rot = {
      x = tonumber(q.x) or 0,
      y = tonumber(q.y) or 0,
      z = tonumber(q.z) or 0,
      w = tonumber(q.w) or 1,
    },
    forward = (okFwd and rawFwd) and {
      x = tonumber(rawFwd.x) or 0,
      y = tonumber(rawFwd.y) or 1,
      z = tonumber(rawFwd.z) or 0,
    } or nil,
    up = (okUp and rawUp) and {
      x = tonumber(rawUp.x) or 0,
      y = tonumber(rawUp.y) or 0,
      z = tonumber(rawUp.z) or 1,
    } or nil,
    custom = true,
  }

  if isBeamMP() then
    -- In MP, wait for server confirmation via NoHesi_SpawnsSync before updating local zones/toasting saved
    pcall(TriggerServerEvent, "NoHesi_SaveSpawn", safeJsonEncode(zone))
    state.statusMessage = "A sincronizar spawn com o servidor..."
    pushHudUpdate()
    return true
  end

  local replaced = false
  for i = 1, #rt.localSavedSpawns do
    if rt.localSavedSpawns[i].id == zone.id and (rt.localSavedSpawns[i].map or "") == curLevel then
      rt.localSavedSpawns[i] = zone
      replaced = true
      break
    end
  end
  if not replaced then
    rt.localSavedSpawns[#rt.localSavedSpawns + 1] = zone
  end
  persistLocalSpawns()

  cfg.activeSpawnZoneId = zone.id
  rebuildSpawnZonesList()

  state.statusMessage = "Spawn guardado: " .. cleanName
  setEvent("info", "SPAWN SALVO: " .. cleanName, 0)
  showUiMessage("[NoHesi] Spawn guardado: " .. cleanName, 4, "nohesi_spawn", "info")
  pushHudUpdate(true)
  return true
end

function M.respawnStarterCar()
  local ok = applyStarterVehicle(true)
  if ok then
    setEvent("info", "CARRO: " .. string.upper(cfg.starterVehicleModel or "ETKC"), 0)
  end
  pushHudUpdate()
  return ok
end

-- ============================================================================
-- v4.0 Online Players, Direct TP to Friend, Timed Duels & Room Environment Sync
-- ============================================================================

function M.getOnlinePlayers()
  local out = {}
  if not state.isMultiplayer then
    rt.onlinePlayersCache = out
    return out
  end

  local lbByName = {}
  if type(state.leaderboard) == "table" then
    for i = 1, #state.leaderboard do
      local e = state.leaderboard[i]
      if type(e) == "table" and type(e.name) == "string" and e.name ~= "" then
        lbByName[e.name] = e
      end
    end
  end

  local localPid = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  local localName = rt.localPlayerName
  if localName == "" and type(MPConfig) == "table" and type(MPConfig.getNickname) == "function" then
    local okN, nick = pcall(MPConfig.getNickname)
    if okN and type(nick) == "string" then
      localName = nick
    end
  end

  local seenVehIds = {}
  if type(MPVehicleGE) == "table" and type(MPVehicleGE.getVehicles) == "function" then
    local ok, mpVehs = pcall(MPVehicleGE.getVehicles)
    if ok and type(mpVehs) == "table" then
      for _, vData in pairs(mpVehs) do
        if type(vData) == "table" then
          local gId = tonumber(vData.gameVehicleID)
          if gId and gId >= 0 and not seenVehIds[gId] and not isSyncedTrafficVehicle(gId, vData) then
            local vehObj = (be and type(be.getObjectByID) == "function") and select(2, pcall(be.getObjectByID, be, gId)) or nil
            if vehObj then
              seenVehIds[gId] = true
              local isLocal = (gId == localPid)
              if not isLocal and type(MPVehicleGE.isOwn) == "function" then
                local okOwn, own = pcall(MPVehicleGE.isOwn, gId)
                if okOwn and own == true then
                  isLocal = true
                end
              end

              local model = type(vData.jbeam) == "string" and vData.jbeam or ""
              if model == "" and type(vehObj.getJBeamFilename) == "function" then
                local okM, jb = pcall(vehObj.getJBeamFilename, vehObj)
                if okM and type(jb) == "string" then
                  model = jb
                end
              end

              local spdKmh = 0
              if type(map) == "table" and type(map.objects) == "table" and map.objects[gId] and map.objects[gId].vel then
                local vel = map.objects[gId].vel
                local vx, vy, vz = tonumber(vel.x) or 0, tonumber(vel.y) or 0, tonumber(vel.z) or 0
                spdKmh = math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6
              elseif type(vehObj.getVelocity) == "function" then
                local okV, vel = pcall(vehObj.getVelocity, vehObj)
                if okV and vel then
                  local vx, vy, vz = tonumber(vel.x) or 0, tonumber(vel.y) or 0, tonumber(vel.z) or 0
                  spdKmh = math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6
                end
              end

              local pName = (type(vData.ownerName) == "string" and vData.ownerName ~= "")
                and vData.ownerName
                or (isLocal and localName ~= "" and localName or ("Jogador #" .. tostring(gId)))
              local lb = lbByName[pName]
              local pScore = isLocal and math.floor(state.score) or (lb and math.floor(tonumber(lb.score) or 0) or 0)
              local pBest = isLocal and math.floor(state.bestScore) or (lb and math.floor(tonumber(lb.bestScore) or 0) or 0)

              out[#out + 1] = {
                name = pName,
                vehId = gId,
                vehicleModel = model,
                speedKmh = math.floor(spdKmh + 0.5),
                score = pScore,
                bestScore = pBest,
                isLocal = isLocal,
              }
            end
          end
        end
      end
    end
  end

  table.sort(out, function(a, b)
    if a.isLocal ~= b.isLocal then
      return not a.isLocal
    end
    if a.score ~= b.score then
      return a.score > b.score
    end
    return a.name:lower() < b.name:lower()
  end)

  rt.onlinePlayersCache = out
  return out
end

function M.teleportToPlayer(targetVehId)
  local tid = tonumber(targetVehId)
  if not tid or not be or type(be.getObjectByID) ~= "function" then
    return false
  end
  if type(vec3) ~= "function" or type(quat) ~= "function" then
    return false
  end

  local localPid = (type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  if tid == localPid then
    state.statusMessage = "Não podes teleportar para o teu próprio veículo"
    pushHudUpdate()
    return false
  end

  local okT, targetVeh = pcall(be.getObjectByID, be, tid)
  if not okT or not targetVeh then
    state.statusMessage = "Jogador alvo indisponível"
    pushHudUpdate()
    return false
  end

  -- Guard against non-vehicle SimObjects, own vehicles, and walking unicycles
  if type(targetVeh.getClassName) == "function" then
    local okCls, cls = pcall(targetVeh.getClassName, targetVeh)
    if okCls and cls ~= "BeamNGVehicle" then
      state.statusMessage = "Alvo inválido para teleporte"
      pushHudUpdate()
      return false
    end
  end
  if type(targetVeh.getJBeamFilename) ~= "function" or isUnicycleVehicle(targetVeh) then
    state.statusMessage = "Alvo não está num veículo"
    pushHudUpdate()
    return false
  end
  if isSyncedTrafficVehicle(tid) then
    state.statusMessage = "Alvo é um veículo de tráfego IA"
    pushHudUpdate()
    return false
  end
  if state.isMultiplayer and isOwnPlayerVehicle(targetVeh) then
    state.statusMessage = "Não podes teleportar para o teu próprio veículo"
    pushHudUpdate()
    return false
  end

  local okPos, rawPos = pcall(function() return targetVeh:getPosition() end)
  if not okPos or not rawPos then
    return false
  end
  local okDir, rawDir = pcall(function() return targetVeh:getDirectionVector() end)
  local okUp, rawUp = pcall(function() return targetVeh:getDirectionVectorUp() end)
  local okRot, rawRot = pcall(function() return targetVeh:getRotation() end)

  local fwd = vec3(0, 1, 0)
  if okDir and rawDir then
    local f = vec3(rawDir)
    if f:length() > 0.001 then
      fwd = f:normalized()
    end
  end

  local up = vec3(0, 0, 1)
  if okUp and rawUp then
    local u = vec3(rawUp)
    if u:length() > 0.001 then
      up = u:normalized()
    end
  end

  -- Probe road surface behind target so curved viaducts (e.g. Shutoko C1) never drop the player off-bridge
  local baseVec = vec3(rawPos)
  local targetPos = baseVec - (fwd * 15.0) + (up * 0.4)
  if type(be.getSurfaceHeightBelow) == "function" then
    local offsets = { 15.0, 9.5, 5.5, 0.0 }
    local foundSafe = false
    for i = 1, #offsets do
      local cand = baseVec - (fwd * offsets[i])
      local okSurf, surfZ = pcall(be.getSurfaceHeightBelow, be, vec3(cand.x, cand.y, baseVec.z + 3.0))
      if okSurf and isFinite(surfZ) and math.abs(surfZ - baseVec.z) <= 6.0 then
        targetPos = vec3(cand.x, cand.y, surfZ + 0.4)
        foundSafe = true
        break
      end
    end
    if not foundSafe then
      targetPos = baseVec + (up * 0.5)
    end
  end

  local targetRot = (okRot and rawRot) and quat(rawRot) or quat(0, 0, 0, 1)

  local playerVeh = (type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
  if playerVeh and isOwnPlayerVehicle(playerVeh) and not isUnicycleVehicle(playerVeh) then
    local spMod = spawn or (type(extensions) == "table" and extensions.spawn)
    if not spMod or type(spMod.safeTeleport) ~= "function" then
      logWarn("spawn.safeTeleport not available for teleportToPlayer.")
      return false
    end
    local okTp, errTp = pcall(spMod.safeTeleport, playerVeh, targetPos, targetRot, false, nil, true, true)
    if not okTp then
      logWarn("teleportToPlayer safeTeleport failed: " .. tostring(errTp))
      return false
    end
    rt.lastCrashTime = rt.simTime
    local pid = be:getPlayerVehicleID(0)
    if pid and map and map.objects and map.objects[pid] then
      rt.prevDamage = tonumber(map.objects[pid].damage) or 0
    else
      rt.prevDamage = 0
    end
  else
    local cv = core_vehicles or (type(extensions) == "table" and extensions.core_vehicles or nil)
    if not cv or type(cv.spawnNewVehicle) ~= "function" then
      return false
    end
    local model = type(cfg.starterVehicleModel) == "string" and cfg.starterVehicleModel:gsub("^%s+", ""):gsub("%s+$", "") or ""
    if model == "" then
      model = "etkc"
    end
    local opts = {
      config = (type(cfg.starterVehicleConfig) == "string" and cfg.starterVehicleConfig ~= "") and cfg.starterVehicleConfig or nil,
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
      logWarn("teleportToPlayer spawnNewVehicle failed: " .. tostring(resSp))
      return false
    end
    rt.starterAppliedForLevel = true
    rt.starterPending = false
    rt.pendingSpawnTeleport = nil
    rt.lastCrashTime = rt.simTime
    rt.prevDamage = 0
  end

  local partnerName = resolveRemoteVehicleOwnerName(tid)
  state.statusMessage = "Teleportado para " .. partnerName
  setEvent("info", "TP: " .. partnerName, 0)
  pushHudUpdate()
  return true
end

function M.startDuel(minutes)
  if not isBeamMP() then
    state.statusMessage = "Duelos disponíveis apenas em Multiplayer"
    pushHudUpdate()
    return false
  end
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local mins = tonumber(minutes) or 2
  local durationSec = math.floor(clamp(mins, 1, 15) * 60 + 0.5)
  pcall(TriggerServerEvent, "NoHesi_StartDuel", safeJsonEncode({
    action = "start",
    durationSec = durationSec,
  }))
  return true
end

function M.stopDuel()
  if not isBeamMP() then
    return false
  end
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  pcall(TriggerServerEvent, "NoHesi_StartDuel", safeJsonEncode({
    action = "stop",
  }))
  return true
end

function M.syncRoomEnvironment(payload)
  if not isBeamMP() or type(payload) ~= "table" then
    return false
  end
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  local out = {}
  if type(payload.presetId) == "string" and payload.presetId ~= "" then
    out.presetId = payload.presetId
  end
  local h = tonumber(payload.hour24)
  if isFinite(h) then
    out.hour24 = clamp(h, 0, 24)
  end
  if type(payload.play) == "boolean" then
    out.play = payload.play
  end
  pcall(TriggerServerEvent, "NoHesi_SetRoomEnv", safeJsonEncode(out))
  return true
end

function M.setPerfProfile(profileId)
  local perf = getPerfExt()
  if not perf or type(perf.setPerfProfile) ~= "function" then
    return {
      ok = false,
      perfProfile = "auto",
      profile = "auto",
      resolvedProfile = "balanced_70",
      restartRequired = false,
      pendingVulkanKeys = false,
    }
  end

  local remoteMpCount = countActiveRemoteMpVehicles()
  local prevSimple = (type(perf.shouldForceSimpleTraffic) == "function") and perf.shouldForceSimpleTraffic() or false
  local prevCap = (type(perf.getEffectiveTrafficCap) == "function") and perf.getEffectiveTrafficCap(cfg.trafficCount or 12, remoteMpCount) or 0

  local res1, res2 = perf.setPerfProfile(profileId)
  local profile, resolved, restartRequired, pendingVulkanKeys
  if type(res1) == "table" then
    profile = tostring(res1.profile or res1.perfProfile or profileId or "auto")
    resolved = tostring(res1.resolvedProfile or "balanced_70")
    restartRequired = (res1.restartRequired == true)
    pendingVulkanKeys = (res1.pendingVulkanKeys == true)
  else
    profile = tostring(res1 or profileId or "auto")
    resolved = tostring(res2 or "balanced_70")
    restartRequired = false
    pendingVulkanKeys = false
  end

  local newSimple = (type(perf.shouldForceSimpleTraffic) == "function") and perf.shouldForceSimpleTraffic() or false
  local newCap = (type(perf.getEffectiveTrafficCap) == "function") and perf.getEffectiveTrafficCap(cfg.trafficCount or 12, remoteMpCount) or 0

  local labels = {
    auto = "Auto",
    quality = "Qualidade",
    balanced_70 = "70+ FPS",
    ultra_fps = "Ultra FPS",
  }
  local lbl = labels[profile] or tostring(profile)
  state.statusMessage = "Perfil FPS: " .. lbl
  setEvent("info", "PERFIL: " .. string.upper(lbl), 0)

  if (not state.isMultiplayer) and state.trafficActive and (prevSimple ~= newSimple or prevCap ~= newCap) then
    if newCap <= 0 then
      local pSt = type(perf.getState) == "function" and perf.getState(false) or nil
      if type(pSt) == "table" and tonumber(pSt.localMaxTraffic) == -1 then
        executeClearTraffic()
      else
        executeSpawnTraffic()
      end
    else
      executeSpawnTraffic()
    end
  else
    pushHudUpdate()
  end

  return {
    ok = true,
    perfProfile = profile,
    profile = profile,
    resolvedProfile = resolved,
    restartRequired = restartRequired,
    pendingVulkanKeys = pendingVulkanKeys,
  }
end

function M.setTargetFps(fps)
  local perf = getPerfExt()
  if not perf or type(perf.setTargetFps) ~= "function" then
    return 70
  end
  local target = perf.setTargetFps(fps)
  state.statusMessage = "Alvo FPS: " .. tostring(target) .. " FPS"
  setEvent("info", "ALVO: " .. tostring(target) .. " FPS", 0)
  pushHudUpdate()
  return target
end

function M.toggleAdaptiveFps()
  local perf = getPerfExt()
  if not perf then
    return { ok = false, enabled = false }
  end
  local cur = perf.getState()
  local nextVal = not (cur and cur.adaptiveFpsEnabled)
  perf.setAdaptive(nextVal)
  state.statusMessage = nextVal and "Auto-FPS ligado" or "Auto-FPS desligado"
  setEvent("info", nextVal and "AUTO-FPS ON" or "AUTO-FPS OFF", 0)
  pushHudUpdate()
  return { ok = true, enabled = nextVal }
end

function M.setLocalTrafficCap(n)
  local okAdmin, denied = requireAdminOrBlock()
  if not okAdmin then
    return denied
  end
  if state.isMultiplayer then
    local val = math.floor(tonumber(n) or 0)
    local nextCount = (val < 0) and 0 or ((val == 0) and 12 or math.floor(clamp(val, 1, C.MP_MAX_SHARED_TRAFFIC)))
    cfg.trafficCount = nextCount
    cfg.presetId = "custom"
    local action = (nextCount == 0) and "clear" or (state.trafficActive and "spawn" or "apply")
    pushTrafficConfigToServer({
      presetId = "custom",
      trafficCount = nextCount,
    }, action)
    state.statusMessage = nextCount > 0 and ("Tráfego partilhado MP: " .. tostring(nextCount) .. " carros") or "Tráfego partilhado: OFF"
    if M.isTrafficHost() then
      if nextCount == 0 then
        executeClearTraffic()
      elseif state.trafficActive then
        executeSpawnTraffic()
      else
        pushHudUpdate()
      end
    else
      pushHudUpdate()
    end
    return nextCount
  end

  local perf = getPerfExt()
  if not perf then
    return 0
  end
  local cap = tonumber(perf.setLocalMaxTraffic(n)) or 0
  if cap < 0 then
    state.statusMessage = "Limite local: Desligado (Off)"
    setEvent("info", "TRÁFEGO: OFF", 0)
    if state.trafficActive or rt.autoSpawnPending then
      executeClearTraffic()
    else
      pushHudUpdate()
    end
    return -1
  end

  state.statusMessage = cap > 0 and ("Limite local: " .. tostring(cap) .. " carros") or "Limite local: Auto (Sala)"
  setEvent("info", cap > 0 and ("CAP LOCAL: " .. tostring(cap)) or "CAP LOCAL: AUTO", 0)

  if state.trafficActive then
    executeSpawnTraffic()
  else
    pushHudUpdate()
  end
  return cap
end

function M.setLocalMaxTraffic(n)
  return M.setLocalTrafficCap(n)
end

function M.setMinimapMode(mode)
  local clean = tostring(mode or "on"):lower()
  local targetVal
  if clean == "off" or clean == "false" or clean == "0" or clean == "hidden" then
    targetVal = "off"
  elseif clean == "on" or clean == "true" or clean == "1" then
    targetVal = "circle"
  elseif clean == "circle" or clean == "rect" or clean == "square"
    or clean == "north" or clean == "rotated" or clean == "dynamic" or clean == "static"
  then
    targetVal = clean
  else
    targetVal = "circle"
  end

  if type(settings) == "table" and type(settings.setValue) == "function" then
    pcall(settings.setValue, "minimapMode", targetVal)
    if type(settings.save) == "function" then
      pcall(settings.save)
    end
  end
  local isOff = (targetVal == "off")
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiMinimapVisibility", { hidden = isOff, mode = targetVal })
  end
  state.statusMessage = isOff and "Minimapa oculto (+FPS)" or "Minimapa ligado"
  pushHudUpdate()
  return { ok = true, mode = targetVal, hidden = isOff }
end

function M.restoreOriginalGraphics()
  local perf = getPerfExt()
  if not perf then
    return false
  end
  local ok = perf.restoreOriginalSettings()
  if ok then
    state.statusMessage = "Gráficos originais restaurados"
    setEvent("info", "GRÁFICOS RESTAURADOS", 0)
  else
    state.statusMessage = "Gráficos já estão nas definições originais"
  end
  pushHudUpdate(true)
  return ok
end

local function resetActiveRunOnVehicleReset(reasonLabel)
  rt.prevDamage = 0
  rt.lastCrashTime = rt.simTime
  rt.peakScoringSpeedKmh = 0

  local hadActiveRun = (state.score > 0)
    or (state.multiplier > 1.0)
    or (state.nearMisses > 0)
    or (state.comboTimer > 0)
  if not hadActiveRun then
    return false
  end

  state.bestScore = math.max(state.bestScore, math.floor(state.score))
  state.score = 0
  state.multiplier = 1.0
  state.comboTimer = 0
  state.nearMisses = 0
  state.closeCalls = 0
  state.isWrongWay = false
  state.isSpeedDemon = false
  rt.wrongWayTimer = 0
  rt.speedDemonAccum = 0
  rt.recentPasses = {}
  rt.vehicleCooldowns = {}
  resetRunTracking(state.bestScore)
  if type(reasonLabel) == "string" and reasonLabel ~= "" then
    setEvent("crash", reasonLabel, 0)
  end
  rt.hudDirty = true
  sendScoreUpdate(true)
  return true
end

function M.resetRunOnRepair()
  resetActiveRunOnVehicleReset("REPARADO!")
  return true
end

function M.resetRun()
  state.bestScore = math.max(state.bestScore, math.floor(state.score))
  state.score = 0
  state.multiplier = 1.0
  state.comboTimer = 0
  state.nearMisses = 0
  state.closeCalls = 0
  state.isWrongWay = false
  state.isSpeedDemon = false
  rt.wrongWayTimer = 0
  rt.speedDemonAccum = 0
  rt.recentPasses = {}
  rt.vehicleCooldowns = {}
  rt.peakScoringSpeedKmh = 0
  resetRunTracking(state.bestScore)
  state.lastEvent = nil
  state.statusMessage = "Run reiniciada"

  rt.hudDirty = false
  pushHudUpdate()
  sendScoreUpdate(true)
end

function M.toggleActive()
  state.active = not state.active
  if not state.active then
    state.comboTimer = 0
    state.isWrongWay = false
    state.isSpeedDemon = false
    state.nextSpeedTrap = nil
    rt.wrongWayTimer = 0
    rt.speedDemonAccum = 0
    rt.peakScoringSpeedKmh = 0
    state.statusMessage = "Pontuação em pausa"
  else
    state.statusMessage = "Pontuação ativa"
  end
  pushHudUpdate()
end

function M.requestState()
  rt.hudConnected = true
  rt.hudHintPending = false
  registerBeamMPHandlers()
  state.isMultiplayer = isBeamMP()
  if state.isMultiplayer then
    sendPingHeartbeat(true)
  else
    rt.emaPingMs = -1
    rt.lastPongRealTime = -100
  end
  if isInMission() and (#state.spawnZones == 0 or #rt.discoveredNativeSpawns == 0) then
    discoverNativeSpawnSpheres()
    rebuildSpawnZonesList()
  elseif #state.spawnZones == 0 then
    discoverNativeSpawnSpheres()
    rebuildSpawnZonesList()
  end
  pushHudUpdate(true)
end

function M.getConfig()
  return cfg
end

function M.getState()
  return state
end

function M.getHudSnapshot()
  return buildHudPayload(true)
end

function M.getBlindSpot()
  return state.blindSpot
end

function M.notifyToast(label)
  setEvent("info", tostring(label or ""), 0)
  rt.hudDirty = true
  return true
end

function M.setStarterVehicleModel(modelKey)
  local clean = type(modelKey) == "string" and modelKey:gsub("^%s+", ""):gsub("%s+$", "") or ""
  if clean == "" then
    return false
  end
  cfg.starterVehicleModel = clean
  cfg.starterVehicleEnabled = true
  cfg.starterVehicleConfig = ""
  rt.starterAppliedForLevel = false
  rt.pendingStarterModelOverride = clean
  logInfo("Updated starter vehicle model: " .. clean)
  return true
end

local function resetSessionState(clearPendingStarter)
  state.score = 0
  state.bestScore = 0
  state.multiplier = 1.0
  state.comboTimer = 0
  state.speedKmh = 0
  state.nearMisses = 0
  state.closeCalls = 0
  state.isWrongWay = false
  state.isSpeedDemon = false
  state.trafficActive = false
  state.trafficCountActive = 0
  state.leaderboard = {}
  state.rivalDelta = nil
  state.spawnSlot = 0
  state.lastEvent = nil
  state.statusMessage = ""
  state.blindSpot.leftDist = -1
  state.blindSpot.rightDist = -1
  state.tandem.active = false
  state.tandem.partnerName = ""
  state.tandem.distanceM = 0
  state.duel = {
    active = false,
    remainingSec = 0,
    durationSec = 120,
    leaderName = "",
    leaderScore = 0,
    startedBy = "",
    winnerName = "",
    winnerScore = 0,
    standings = {},
  }
  state.speedTraps = {}
  state.nextSpeedTrap = nil
  state.nearestFriend = nil
  state.runSummary = nil
  resetRunTracking(0)

  rt.lastPlayerId = -1
  rt.isWalkingMode = false
  rt.curPlayerModel = ""
  rt.prevDamage = 0
  rt.hudDirty = false
  rt.lastSlowHudTime = -10
  rt.slowHudDirty = true
  rt.simPaused = false
  rt.mpCheckAccum = C.MP_CHECK_INTERVAL
  rt.trafficCandidateAccum = C.TRAFFIC_CANDIDATE_INTERVAL
  rt.cachedTrafficCandidates = {}
  rt.cachedTrafficIsActive = false
  rt.lastCrashTime = -10
  rt.lastThreadNeedleTime = -10
  rt.vehicleCooldowns = {}
  rt.recentPasses = {}
  rt.wrongWayTimer = 0
  rt.speedDemonAccum = 0
  rt.speedTrapCheckAccum = 0
  rt.speedTrapCooldowns = {}
  rt.tandemCheckAccum = 0
  rt.tandemTimer = 0
  rt.tandemBonusAccum = 0
  rt.onlinePlayersAccum = C.ONLINE_PLAYERS_REFRESH_INTERVAL
  rt.onlinePlayersCache = {}
  rt.unicycleCache = {}
  rt.syncedTrafficCache = {}
  rt.mpConfigReceived = false
  rt.mpNametagAccum = 0
  rt.lastTrafficCmdReqId = nil
  state.isAdmin = not state.isMultiplayer
  state.isTrafficHost = not state.isMultiplayer
  state.trafficHostName = ""
  rt.lastDuelWinnerKey = ""
  rt.autoSpawnPending = false
  rt.autoSpawnTimer = 0
  rt.autoSpawnDone = false
  rt.starterAppliedForLevel = false
  rt.starterPending = false
  rt.starterTimer = 0
  rt.starterRetryCount = 0
  rt.autoLayoutPending = false
  rt.autoLayoutTimer = 0
  rt.autoLayoutDone = false
  rt.pendingSpawnTeleport = nil
  rt.levelDefaultSpawnObj = nil
  rt.mpFreeCamPositioned = false
  rt.hudHintPending = false
  rt.hudHintTimer = 0
  rt.hudHintShown = false
  rt.emaPingMs = -1
  rt.lastPongRealTime = -100
  rt.mpPingAccum = 0
  rt.peakScoringSpeedKmh = 0
  rt.lastSentScore = 0
  rt.lastSentBestScore = 0
  rt.lastSentMultiplier = 1.0
  rt.lastSentNearMisses = 0
  rt.lastScoreSendRealTime = -100
  rt.hasDrivenInSession = false
  rt.initialSpawnHandled = false
  rt.serverSyncedSpawns = {}
  rt.discoveredNativeSpawns = {}

  if clearPendingStarter then
    rt.pendingStarterModelOverride = nil
  end

  loadDefaultConfig()
  loadLocalSpawns()
  if not clearPendingStarter and type(rt.pendingStarterModelOverride) == "string" and rt.pendingStarterModelOverride ~= "" then
    cfg.starterVehicleModel = rt.pendingStarterModelOverride
    cfg.starterVehicleEnabled = true
    cfg.starterVehicleConfig = ""
  end
  rebuildSpawnZonesList()
end

-- ============================================================================
-- BeamNG Lifecycle Hooks
-- ============================================================================

local function refreshBeamngUiApps()
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "UiAppsChanged")
    pcall(guihooks.trigger, "UiAppLayoutsChanged")
  end
  if type(extensions) == "table" and extensions.ui_apps and type(extensions.ui_apps.notifyLayoutsChanged) == "function" then
    pcall(extensions.ui_apps.notifyLayoutsChanged)
  end
end

function M.onExtensionLoaded()
  loadDefaultConfig()
  loadLocalSpawns()
  registerBeamMPHandlers()
  state.isMultiplayer = isBeamMP()
  state.isAdmin = not state.isMultiplayer
  state.isTrafficHost = not state.isMultiplayer
  state.trafficHostName = ""
  rt.mpConfigReceived = not state.isMultiplayer
  requestServerConfig()
  discoverNativeSpawnSpheres()
  rebuildSpawnZonesList()
  refreshBeamngUiApps()
  logInfo("NoHesi v6.3.0 extension loaded (MP=" .. tostring(state.isMultiplayer) .. ", preset=" .. tostring(cfg.presetId) .. ").")
  if isInMission() then
    pushHudUpdate(true)
  end
end

function M.onExtensionUnloaded()
  if type(_G.__nohesiMpDispatch) == "table" then
    _G.__nohesiMpDispatch.handlers = nil
  end
  logInfo("NoHesi v6.3.0 extension unloaded.")
end

function M.onClientEndMission()
  local perf = getPerfExt()
  if perf and type(perf.onMissionUnloaded) == "function" then
    pcall(perf.onMissionUnloaded)
  end
  resetSessionState(true)
  logInfo("Session state reset on onClientEndMission.")
end

function M.onWorldReadyState(readyState)
  if readyState == 2 then
    local perf = getPerfExt()
    if perf and type(perf.onMissionLoaded) == "function" then
      pcall(perf.onMissionLoaded)
    end

    if type(rt.pendingStarterModelOverride) == "string" and rt.pendingStarterModelOverride ~= "" then
      cfg.starterVehicleModel = rt.pendingStarterModelOverride
      cfg.starterVehicleEnabled = true
      cfg.starterVehicleConfig = ""
      rt.pendingStarterModelOverride = nil
    end

    state.isMultiplayer = isBeamMP()
    if not state.isMultiplayer then
      state.isAdmin = true
      state.isTrafficHost = true
      state.trafficHostName = ""
      rt.mpConfigReceived = true
      state.leaderboard = {}
      state.rivalDelta = nil
      rt.serverSyncedSpawns = {}
    else
      state.isAdmin = false
      state.isTrafficHost = false
      state.trafficHostName = ""
      rt.mpConfigReceived = false
    end

    rt.lastPlayerId = -1
    rt.isWalkingMode = false
    rt.prevDamage = 0
    rt.hudDirty = false
    rt.mpCheckAccum = C.MP_CHECK_INTERVAL
    rt.mpNametagAccum = 0
    rt.trafficCandidateAccum = C.TRAFFIC_CANDIDATE_INTERVAL
    rt.cachedTrafficCandidates = {}
    rt.cachedTrafficIsActive = false
    rt.unicycleCache = {}
    rt.syncedTrafficCache = {}
    rt.vehicleCooldowns = {}
    rt.recentPasses = {}
    rt.wrongWayTimer = 0
    rt.speedDemonAccum = 0
    state.isWrongWay = false
    state.isSpeedDemon = false
    state.nextSpeedTrap = nil
    state.nearestFriend = nil
    if state.score == 0 then
      resetRunTracking(state.bestScore)
    end

    rt.autoSpawnDone = false
    rt.autoSpawnPending = false
    rt.autoSpawnTimer = 0

    rt.starterAppliedForLevel = false
    rt.starterPending = cfg.starterVehicleEnabled == true
    rt.starterTimer = state.isMultiplayer and C.MP_STARTER_VEHICLE_DELAY_SEC or C.STARTER_VEHICLE_DELAY_SEC
    rt.starterRetryCount = 0
    rt.mpFreeCamPositioned = false
    rt.peakScoringSpeedKmh = 0
    rt.lastSentScore = math.floor(state.score or 0)
    rt.lastSentBestScore = math.floor(state.bestScore or 0)
    rt.lastSentMultiplier = round2(state.multiplier or 1.0)
    rt.lastSentNearMisses = state.nearMisses or 0
    rt.lastScoreSendRealTime = -100
    rt.hasDrivenInSession = false
    rt.initialSpawnHandled = false

    rt.autoLayoutDone = false
    rt.autoLayoutPending = true
    rt.autoLayoutTimer = C.AUTO_LAYOUT_DELAY_SEC

    rt.hudHintPending = false
    rt.hudHintTimer = 0
    rt.hudHintShown = false

    discoverNativeSpawnSpheres()
    rebuildSpawnZonesList()

    if state.isMultiplayer then
      local pid = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
      if not pid or pid < 0 then
        local initialZone = findSpawnZone(cfg.activeSpawnZoneId)
        if initialZone and positionFreeCameraAtZone(initialZone) then
          rt.mpFreeCamPositioned = true
        end
      else
        rt.mpFreeCamPositioned = true
      end
    end

    -- In MP, NEVER auto-spawn before NoHesi_ConfigSync confirms isTrafficHost!
    if (not state.isMultiplayer) and cfg.autoSpawnTraffic then
      rt.autoSpawnPending = true
      rt.autoSpawnTimer = C.AUTO_SPAWN_DELAY_SEC
    end

    requestServerConfig()
    pushHudUpdate()
  elseif readyState == 0 then
    local perf = getPerfExt()
    if perf and type(perf.onMissionUnloaded) == "function" then
      pcall(perf.onMissionUnloaded)
    end

    resetSessionState(false)
  end
end

function M.onVehicleSpawned(vehId)
  if vehId ~= nil then
    rt.unicycleCache[vehId] = nil
    rt.syncedTrafficCache[vehId] = nil
  end
  if state.isMultiplayer then
    local trafficExt = getTrafficExt()
    if trafficExt and type(trafficExt.suppressTrafficNametags) == "function" then
      pcall(trafficExt.suppressTrafficNametags)
    end
  end
end

function M.onVehicleDestroyed(vehId)
  if vehId ~= nil then
    rt.unicycleCache[vehId] = nil
    rt.syncedTrafficCache[vehId] = nil
  end
end

function M.onVehicleResetted(vehId)
  if vehId ~= nil then
    rt.unicycleCache[vehId] = nil
    rt.syncedTrafficCache[vehId] = nil
  end
  local activePlayerId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  if vehId ~= nil and vehId >= 0 and (vehId == rt.lastPlayerId or vehId == activePlayerId) then
    resetActiveRunOnVehicleReset("RESET!")
  end
end

function M.onUpdate(dtReal, dtSim, dtRaw)
  local realDt = (type(dtReal) == "number" and dtReal > 0) and dtReal or 0
  local simDt = (type(dtSim) == "number" and dtSim > 0) and dtSim or 0

  rt.realTime = rt.realTime + realDt

  -- Real render FPS & frame time EMA (sampled directly from dtReal)
  if realDt > 0.0005 and realDt < 0.5 then
    local instFps = clamp(1.0 / realDt, 1.0, 1000.0)
    local instFrameMs = clamp(realDt * 1000.0, 0.5, 500.0)
    if rt.emaFps <= 0 then
      rt.emaFps = instFps
      rt.emaFrameTimeMs = instFrameMs
    else
      local alpha = C.TELEMETRY_EMA_ALPHA
      rt.emaFps = rt.emaFps * (1.0 - alpha) + instFps * alpha
      rt.emaFrameTimeMs = rt.emaFrameTimeMs * (1.0 - alpha) + instFrameMs * alpha
    end
  end

  -- Skip HUD bridge spam and simulation work on the Main Menu (no mission loaded)
  if not isInMission() then
    rt.hudAccum = 0
    rt.simPaused = false
    state.speedKmh = 0
    return
  end

  rt.simPaused = (simDt <= 0)
  rt.simTime = rt.simTime + simDt
  rt.hudAccum = rt.hudAccum + realDt
  rt.mpCheckAccum = rt.mpCheckAccum + realDt
  rt.mpScoreAccum = rt.mpScoreAccum + realDt
  rt.mpPingAccum = rt.mpPingAccum + realDt
  rt.cooldownCleanupAccum = rt.cooldownCleanupAccum + realDt
  rt.trafficCheckAccum = rt.trafficCheckAccum + realDt
  rt.trafficCandidateAccum = rt.trafficCandidateAccum + realDt
  rt.speedTrapCheckAccum = rt.speedTrapCheckAccum + realDt
  rt.tandemCheckAccum = rt.tandemCheckAccum + realDt
  rt.onlinePlayersAccum = rt.onlinePlayersAccum + realDt

  -- Keep BeamMP session flag (throttled to 1 Hz), 0.5s nametag suppression, & 2.0s RTT ping heartbeat live whenever inside a mission
  if rt.mpCheckAccum >= C.MP_CHECK_INTERVAL then
    rt.mpCheckAccum = 0
    local prevMp = state.isMultiplayer
    state.isMultiplayer = isBeamMP()
    if state.isMultiplayer and not prevMp then
      if not rt.mpConfigReceived then
        state.isAdmin = false
        state.isTrafficHost = false
      end
    elseif (not state.isMultiplayer) and prevMp then
      state.isAdmin = true
      state.isTrafficHost = true
      state.trafficHostName = ""
      rt.mpConfigReceived = true
    end
  end
  if state.isMultiplayer then
    if not rt.mpHandlersRegistered then
      registerBeamMPHandlers()
    end
    rt.mpNametagAccum = (rt.mpNametagAccum or 0) + realDt
    if rt.mpNametagAccum >= C.MP_NAMETAG_INTERVAL then
      rt.mpNametagAccum = 0
      local trafficExt = getTrafficExt()
      if trafficExt and type(trafficExt.suppressTrafficNametags) == "function" then
        pcall(trafficExt.suppressTrafficNametags)
      end
    end
    if rt.mpPingAccum >= C.MP_PING_INTERVAL then
      sendPingHeartbeat(false)
    end
    if rt.onlinePlayersAccum >= C.ONLINE_PLAYERS_REFRESH_INTERVAL then
      rt.onlinePlayersAccum = 0
      if isHubUiOpen() then
        M.getOnlinePlayers()
      end
    end
  elseif rt.emaPingMs >= 0 or #rt.onlinePlayersCache > 0 or state.nearestFriend ~= nil then
    rt.emaPingMs = -1
    rt.lastPongRealTime = -100
    rt.mpPingAccum = 0
    rt.mpNametagAccum = 0
    rt.onlinePlayersCache = {}
    state.nearestFriend = nil
  end

  -- Adaptive FPS optimizer (per-player local; ONLY active inside a mission with running simulation)
  local perf = getPerfExt()
  if perf and type(perf.update) == "function" and simDt > 0 then
    perf.update(realDt, simDt)
  end

  -- Auto-activate NoHesi HUD layout once ~1.8s after world ready (after freeroam GameStateUpdate)
  if rt.autoLayoutPending and not rt.autoLayoutDone then
    rt.autoLayoutTimer = rt.autoLayoutTimer - math.min(realDt, 0.25)
    if rt.autoLayoutTimer <= 0 then
      rt.autoLayoutPending = false
      rt.autoLayoutDone = true
      if type(extensions) == "table" and extensions.nohesi_os and type(extensions.nohesi_os.applyNoHesiLayout) == "function" then
        pcall(extensions.nohesi_os.applyNoHesiLayout)
      end
    end
  end

  local hudInterval
  if simDt <= 0 then
    hudInterval = C.HUD_INTERVAL_PAUSED
  elseif perf and type(perf.isLightHudMode) == "function" and perf.isLightHudMode() then
    hudInterval = C.HUD_INTERVAL_LIGHT
  else
    hudInterval = C.HUD_INTERVAL_NORMAL
  end

  if rt.cooldownCleanupAccum >= 10.0 then
    rt.cooldownCleanupAccum = 0
    for vehId, ts in pairs(rt.vehicleCooldowns) do
      if (rt.simTime - ts) >= (C.VEHICLE_COOLDOWN_SEC * 2) then
        rt.vehicleCooldowns[vehId] = nil
      end
    end
  end

  if not be then
    state.blindSpot.leftDist = -1
    state.blindSpot.rightDist = -1
    state.nextSpeedTrap = nil
    state.nearestFriend = nil
    resetTandemState()
    if rt.hudAccum >= hudInterval then
      rt.hudAccum = 0
      state.speedKmh = 0
      pushHudUpdate()
    end
    return
  end

  local stepDt = math.min(realDt, 0.25)
  local playerId = (type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  if not playerId or playerId < 0 then
    state.speedKmh = 0
    state.blindSpot.leftDist = -1
    state.blindSpot.rightDist = -1
    state.nextSpeedTrap = nil
    state.nearestFriend = nil
    resetTandemState()

    if state.isMultiplayer then
      if not rt.mpFreeCamPositioned then
        if #state.spawnZones == 0 or #rt.discoveredNativeSpawns == 0 then
          discoverNativeSpawnSpheres()
          rebuildSpawnZonesList()
        end
        local camZone = findSpawnZone(cfg.activeSpawnZoneId)
        if camZone and positionFreeCameraAtZone(camZone) then
          rt.mpFreeCamPositioned = true
        end
      end

      if rt.starterPending and not rt.starterAppliedForLevel then
        if not cfg.starterVehicleEnabled or not cfg.starterVehicleModel or cfg.starterVehicleModel == "" then
          rt.starterPending = false
          rt.starterAppliedForLevel = true
        else
          rt.starterTimer = rt.starterTimer - stepDt
          if rt.starterTimer <= 0 then
            local applied = applyStarterVehicle(false)
            if applied then
              rt.starterPending = false
            else
              rt.starterRetryCount = rt.starterRetryCount + 1
              if rt.starterRetryCount >= 5 then
                rt.starterPending = false
                rt.starterAppliedForLevel = true
              else
                rt.starterTimer = 1.0
              end
            end
          end
        end
      end
    end

    if rt.hudDirty or rt.hudAccum >= hudInterval then
      rt.hudDirty = false
      rt.hudAccum = 0
      pushHudUpdate()
    end
    return
  end

  if not map or not map.objects then
    state.blindSpot.leftDist = -1
    state.blindSpot.rightDist = -1
    state.nextSpeedTrap = nil
    state.nearestFriend = nil
    resetTandemState()
    if rt.hudAccum >= hudInterval then
      rt.hudAccum = 0
      state.speedKmh = 0
      pushHudUpdate()
    end
    return
  end

  local playerObj = map.objects[playerId]
  if not playerObj or not playerObj.pos or not playerObj.vel then
    state.speedKmh = 0
    state.blindSpot.leftDist = -1
    state.blindSpot.rightDist = -1
    state.nextSpeedTrap = nil
    state.nearestFriend = nil
    resetTandemState()
    if rt.hudAccum >= hudInterval then
      rt.hudAccum = 0
      pushHudUpdate()
    end
    return
  end

  if playerId ~= rt.lastPlayerId then
    rt.lastPlayerId = playerId
    rt.mpFreeCamPositioned = true
    rt.prevDamage = tonumber(playerObj.damage) or 0
    rt.vehicleCooldowns = {}
    local playerVeh = (type(be.getPlayerVehicle) == "function") and be:getPlayerVehicle(0) or nil
    rt.isWalkingMode = isUnicycleVehicle(playerVeh)
    rt.curPlayerModel = ""
    if playerVeh and type(playerVeh.getJBeamFilename) == "function" then
      local okM, jb = pcall(playerVeh.getJBeamFilename, playerVeh)
      if okM and type(jb) == "string" then
        rt.curPlayerModel = jb
      end
    end
  end

  -- 1. Pending initial formation spawn teleport (if assigned by server)
  if rt.pendingSpawnTeleport then
    local zoneToTp = rt.pendingSpawnTeleport
    rt.pendingSpawnTeleport = nil
    teleportVehicleToZone(zoneToTp)
  end

  -- 2. Auto-Starter Vehicle (once per map session, free to change via Ctrl+E afterwards)
  if rt.starterPending and not rt.starterAppliedForLevel then
    if not cfg.starterVehicleEnabled or not cfg.starterVehicleModel or cfg.starterVehicleModel == "" then
      rt.starterPending = false
      rt.starterAppliedForLevel = true
    else
      rt.starterTimer = rt.starterTimer - stepDt
      if rt.starterTimer <= 0 then
        local applied = applyStarterVehicle(false)
        if applied then
          rt.starterPending = false
        else
          rt.starterRetryCount = rt.starterRetryCount + 1
          if rt.starterRetryCount >= 5 then
            rt.starterPending = false
            rt.starterAppliedForLevel = true
          else
            rt.starterTimer = 1.0
          end
        end
      end
    end
  end

  -- 3. Auto-spawn smart traffic once per map session after player & map settle
  -- CRITICAL MP GUARD: NEVER auto-spawn traffic on a Guest or before NoHesi_ConfigSync!
  local canAutoSpawnHere = (not state.isMultiplayer) or (rt.mpConfigReceived and M.isTrafficHost())
  if not canAutoSpawnHere then
    rt.autoSpawnPending = false
    rt.autoSpawnTimer = 0
  elseif cfg.autoSpawnTraffic and not rt.autoSpawnDone and not rt.autoSpawnPending then
    local alreadyHasTraffic = state.trafficActive
    if not alreadyHasTraffic and gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
      local ok, tList = pcall(gameplay_traffic.getTrafficList)
      if ok and type(tList) == "table" and #tList > 0 then
        alreadyHasTraffic = true
        state.trafficCountActive = #tList
        state.trafficActive = true
      end
    end

    if alreadyHasTraffic then
      rt.autoSpawnDone = true
    else
      rt.autoSpawnPending = true
      rt.autoSpawnTimer = C.AUTO_SPAWN_DELAY_SEC
    end
  elseif not cfg.autoSpawnTraffic and not rt.hudConnected and not rt.hudHintShown and not rt.hudHintPending then
    rt.hudHintPending = true
    rt.hudHintTimer = C.HUD_HINT_DELAY_SEC
  end

  if rt.autoSpawnPending then
    if not canAutoSpawnHere or not cfg.autoSpawnTraffic or rt.autoSpawnDone then
      rt.autoSpawnPending = false
      rt.autoSpawnTimer = 0
    else
      rt.autoSpawnTimer = rt.autoSpawnTimer - stepDt
      if rt.autoSpawnTimer <= 0 then
        rt.autoSpawnPending = false
        rt.autoSpawnDone = true
        local targetAutoCount = state.isMultiplayer
          and math.floor(clamp(tonumber(cfg.trafficCount) or 12, 0, C.MP_MAX_SHARED_TRAFFIC))
          or resolveEffectiveTrafficCount(cfg.trafficCount or 12)
        if not state.trafficActive and targetAutoCount > 0 then
          showUiMessage(
            "NoHesi v6.3.0 ativo! Tráfego inteligente a arrancar... Acelera >" .. tostring(math.floor(cfg.minScoreSpeedKmh)) .. " km/h!",
            6,
            "nohesi",
            "info"
          )
          executeSpawnTraffic()
        end
        if not rt.hudConnected and not rt.hudHintShown and not rt.hudHintPending then
          rt.hudHintPending = true
          rt.hudHintTimer = C.HUD_HINT_DELAY_SEC
        end
      end
    end
  end

  -- 4. One-time HUD tip if user hasn't added NoHesi HUD yet
  if rt.hudHintPending then
    if rt.hudConnected or rt.hudHintShown then
      rt.hudHintPending = false
      rt.hudHintTimer = 0
    else
      rt.hudHintTimer = rt.hudHintTimer - stepDt
      if rt.hudHintTimer <= 0 then
        rt.hudHintPending = false
        rt.hudHintShown = true
        showUiMessage(
          "Dica NoHesi: adiciona 'NoHesi HUD' e 'NoHesi Speedo' em ESC > Aplicações de Interface!",
          7,
          "nohesi_tip",
          "info"
        )
      end
    end
  end

  -- 5. Player kinematics
  local vel = playerObj.vel
  local speedMs
  if type(vel.length) == "function" then
    speedMs = vel:length()
  else
    local vx, vy, vz = vel.x or 0, vel.y or 0, vel.z or 0
    speedMs = math.sqrt(vx * vx + vy * vy + vz * vz)
  end
  local speedKmh = speedMs * 3.6
  state.speedKmh = speedKmh
  if not rt.isWalkingMode and simDt > 0 then
    if speedKmh > (rt.peakScoringSpeedKmh or 0) then
      rt.peakScoringSpeedKmh = speedKmh
    end
    if not rt.hasDrivenInSession and (speedKmh >= 5.0 or state.score > 0) then
      rt.hasDrivenInSession = true
      rt.initialSpawnHandled = true
    end
  end

  local dirX, dirY, dirZ = extractNormalizedDir(playerObj)
  local playerDirTbl = nil
  if dirX then
    local sd = rt.scratchPlayerDir
    sd.x = dirX
    sd.y = dirY
    sd.z = dirZ
    playerDirTbl = sd
  end

  -- 6. Smart AI Traffic Supervisor (Solo & MP Traffic Host ONLY; Guests track Host-synced simple_traffic!)
  local trafficExt = getTrafficExt()
  if (not state.isMultiplayer or M.isTrafficHost()) and trafficExt and type(trafficExt.update) == "function" then
    trafficExt.update(simDt, cfg, playerObj.pos, playerDirTbl, playerObj.vel)
  end

  if rt.trafficCheckAccum >= 1.0 then
    rt.trafficCheckAccum = 0
    if state.isMultiplayer and not M.isTrafficHost() then
      local syncedCount = 0
      if type(map) == "table" and type(map.objects) == "table" then
        for vehId, obj in pairs(map.objects) do
          if vehId ~= playerId and obj and obj.pos and isSyncedTrafficVehicle(vehId) then
            syncedCount = syncedCount + 1
          end
        end
      end
      state.trafficCountActive = syncedCount
      state.trafficActive = (syncedCount > 0)
    elseif gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
      local ok, tList = pcall(gameplay_traffic.getTrafficList)
      if ok and type(tList) == "table" then
        state.trafficCountActive = #tList
        state.trafficActive = (#tList > 0)
      end
    end
  end

  if rt.wrongWayTimer > 0 then
    rt.wrongWayTimer = math.max(0, rt.wrongWayTimer - simDt)
    if rt.wrongWayTimer <= 0 then
      state.isWrongWay = false
    end
  end

  -- 7. Crash detection & continuous scoring (skip when player is on foot / unicycle; cached on playerId change)
  local isWalkingMode = rt.isWalkingMode

  local curDamage = tonumber(playerObj.damage) or 0
  local damageDelta = curDamage - rt.prevDamage
  rt.prevDamage = curDamage

  if isWalkingMode then
    state.isSpeedDemon = false
    rt.speedDemonAccum = 0
    state.blindSpot.leftDist = -1
    state.blindSpot.rightDist = -1
    state.nextSpeedTrap = nil
    state.nearestFriend = nil
    resetTandemState()
  elseif state.active and simDt > 0 and damageDelta > C.CRASH_DAMAGE_THRESHOLD and (rt.simTime - rt.lastCrashTime) > C.CRASH_COOLDOWN_SEC then
    triggerCrash()
  elseif simDt > 0 then
    -- 4 Hz Speed Traps & Next Speed Trap Ahead
    if rt.speedTrapCheckAccum >= C.SPEED_TRAP_CHECK_INTERVAL then
      rt.speedTrapCheckAccum = 0
      checkSpeedTraps(playerObj.pos, speedKmh, dirX, dirY)
    end

    -- 4 Hz Multiplayer Tandem Bonus & Convoy Compass
    if rt.tandemCheckAccum >= C.TANDEM_CHECK_INTERVAL then
      local tandemDt = rt.tandemCheckAccum
      rt.tandemCheckAccum = 0
      updateTandemConvoy(tandemDt, playerId, playerObj, speedKmh, dirX, dirY, dirZ)
    end

    if state.active then
      if speedKmh >= cfg.minScoreSpeedKmh then
        local speedRate = 25.0 + (speedKmh - cfg.minScoreSpeedKmh) * 0.45
        local tandemBonus = state.tandem.active and C.TANDEM_SCORE_MULT or 1.0
        beginRunIfNeeded()
        state.score = state.score + (speedRate * state.multiplier * tandemBonus * simDt)
        state.bestScore = math.max(state.bestScore, math.floor(state.score))
        checkPersonalBestHit()
      end

      if speedKmh >= C.SPEED_DEMON_KMH then
        state.isSpeedDemon = true
        rt.speedDemonAccum = rt.speedDemonAccum + simDt
        if rt.speedDemonAccum >= C.SPEED_DEMON_TICK_SEC then
          rt.speedDemonAccum = rt.speedDemonAccum - C.SPEED_DEMON_TICK_SEC
          local pts = math.floor(400 * state.multiplier)
          beginRunIfNeeded()
          state.score = state.score + pts
          state.multiplier = round2(math.min(C.MAX_MULTIPLIER, state.multiplier + 0.25))
          state.comboTimer = cfg.multiplierDecaySec
          state.bestScore = math.max(state.bestScore, math.floor(state.score))

          setEvent("speed_demon", "SPEED DEMON!", pts)
          checkPersonalBestHit()
          sendNearMissEvent("speed_demon", pts, state.multiplier, speedKmh)
          sendScoreUpdate(true)
          rt.hudDirty = true
        end
      else
        state.isSpeedDemon = false
        rt.speedDemonAccum = 0
      end

      if state.score > 0 then
        if rt.runStartSimTime < 0 then
          rt.runStartSimTime = rt.simTime
          rt.runMaxMult = state.multiplier
          rt.runMaxSpeedKmh = state.speedKmh
          rt.runStartBestScore = math.floor(state.bestScore or 0)
          rt.pbHitThisRun = false
        else
          if state.multiplier > rt.runMaxMult then
            rt.runMaxMult = state.multiplier
          end
          if state.speedKmh > rt.runMaxSpeedKmh then
            rt.runMaxSpeedKmh = state.speedKmh
          end
        end
      end

      if state.comboTimer > 0 then
        state.comboTimer = math.max(0, state.comboTimer - simDt)
        if state.comboTimer <= 0 then
          state.bestScore = math.max(state.bestScore, math.floor(state.score))
          state.multiplier = 1.0
        end
      end
    else
      state.isSpeedDemon = false
      rt.speedDemonAccum = 0
    end

    checkNearMisses(playerId, playerObj, speedKmh, dirX, dirY, dirZ, state.active, simDt)
  else
    state.isSpeedDemon = false
    rt.speedDemonAccum = 0
  end

  -- 8. Coalesced / throttled HUD updates (max 1 push per frame: immediate on event, else 30/10/2 Hz)
  if rt.hudDirty or rt.hudAccum >= hudInterval then
    rt.hudDirty = false
    rt.hudAccum = 0
    pushHudUpdate()
  end

  -- 9. Throttled BeamMP server score sync (~1 Hz)
  if state.isMultiplayer and rt.mpScoreAccum >= C.MP_SCORE_INTERVAL then
    sendScoreUpdate(false)
  end
end

return M
