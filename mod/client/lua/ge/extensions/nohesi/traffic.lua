-- NoHesi v6.4.1 - Hybrid Highway Slot Director & Traffic AI Engine (BeamNG.drive v0.41 Client GE Lua)
-- Features:
--   * >= 20 Hz Highway Slot Traffic Director integration (nohesi_traffic_director -> VLua nohesiTrafficCtrl)
--   * Zero-pop occlusion-first forward wave recycling (0.6s alpha fade-in + staggered initial spawns)
--   * Velocity-scaled MP Guest forward-cone spawn exclusion & behind-Host recycle protection
--   * Competing BeamNG auto-respawner suppression on one-way expressways (Shutoko C1 + WCUSA/Italy freeways)
--   * Hardened fallback traffic AI for 2-way city streets & active police pursuits (with organic speed variation)
--   * Civilian pullOver & road-rage neutralization (tv.role.lockAction = true) + instant post-respawn re-apply
--   * Curated modern highway fleet (Simple Traffic & Full-Detail) + optional modern Police patrols
--   * 4 Piscas / hazard lights + automatic headlights/taillights for night, dusk/dawn, rain & fog

local M = {}

local C = {
  LOG_TAG = "nohesi_traffic",

  FAST_INTERVAL_SEC = 0.25,
  SLOW_INTERVAL_SEC = 1.50,

  DIRECTOR_STEP_NORMAL_SEC = 0.05, -- 20 Hz minimum (never drop steering updates to 10 Hz!)
  DIRECTOR_STEP_LOW_SEC = 0.05,    -- keep 20 Hz even under ultra_fps / low FPS so steering stays rock-solid
  DIRECTOR_LOW_FPS_THRESH = 45.0,

  RECYCLE_COOLDOWN_SEC = 5.0,
  HIGHWAY_RECYCLE_COOLDOWN_SEC = 3.5,
  HIGHWAY_MAX_RECYCLES_PER_TICK = 2,
  WAVE_FADE_IN_SEC = 0.60,
  STUCK_SPEED_MPS = 1.5,
  STUCK_CLEAR_SEC = 4.2,
  HIGHWAY_STALL_SPEED_MPS = 2.0,
  HIGHWAY_STALL_CLEAR_SEC = 2.5,
  CRASH_CLEAR_DAMAGE = 100.0,
  HIGHWAY_CRASH_DAMAGE = 100.0,
  CRASH_RECYCLE_DELAY_SEC = 1.2,
  HAZARD_DAMAGE_THRESHOLD = 80.0,
  MP_MAX_SHARED_TRAFFIC = 16,
  REMOTE_PLAYER_EXCLUSION_M = 65.0,
  REMOTE_PLAYER_EXCLUSION_DZ_M = 12.0,
  REMOTE_PLAYER_CONE_MIN_M = 260.0,
  REMOTE_PLAYER_CONE_TIME_S = 4.5,
  REMOTE_PLAYER_CONE_HALF_W_M = 14.0,
  REMOTE_PLAYER_CONE_BACK_M = 20.0,
  REMOTE_PLAYER_RECYCLE_BACK_M = -40.0,
  REMOTE_PLAYER_RECYCLE_AHEAD_M = 360.0,
  REMOTE_PLAYER_RECYCLE_LAT_M = 18.0,
  NAMETAG_SUPPRESS_INTERVAL_SEC = 0.5,
  HAZARD_HARD_DECEL_MPS2 = 4.5,
  HAZARD_PREV_SPEED_MPS = 15.0,
  HAZARD_STOP_SPEED_MPS = 3.0,
  HAZARD_CLEAR_SPEED_MPS = 8.0,
  HAZARD_HOLD_SEC = 2.5,

  BASE_BEHIND_DIST_M = 120.0,
  HIGHWAY_BEHIND_DIST_M = 75.0,
  HIGHWAY_BEHIND_MIN_M = 65.0,
  HIGHWAY_BEHIND_MAX_M = 85.0,
  BASE_MAX_DIST_M = 380.0,
  HIGHWAY_MAX_DIST_2D_M = 780.0,
  HIGHWAY_WRONG_DECK_DZ_M = 10.0,
  HIGHWAY_EXTREME_DZ_M = 16.0,
  HIGHWAY_WRONG_DECK_NEAR_2D_M = 180.0,
  FAST_BEHIND_STUCK_M = -45.0,
  OFF_HIGHWAY_DEBOUNCE_SEC = 2.5,

  HEADLIGHT_CULL_DIST_M = 220.0,
  HEADLIGHT_BEHIND_MARGIN_M = -8.0,
  LOW_VRAM_MB_THRESH = 4600,
  LOW_VRAM_MAX_SHARED_CHASSIS = 2,

  FALLBACK_PERSONALITY_KMH = 9.0,
  FALLBACK_DRIFT_KMH = 6.0,

  LANE_CHANGE_BLINK_SEC = 1.6,
  LANE_CHANGE_FINISH_SEC = 2.6,
  CORRIDOR_MIN_LONG_M = 12.0,
  CORRIDOR_MAX_LONG_M = 115.0,
  CORRIDOR_CLOSING_MPS = 12.0,
  CORRIDOR_ADJ_MIN_LAT_M = 1.8,
  CORRIDOR_ADJ_MAX_LAT_M = 5.8,
  CORRIDOR_LOCK_AWARENESS = 0.0,

  DUSK_TOD_MARGIN = 0.04,
  FOG_LIGHT_THRESHOLD = 0.0055,
  LANE_HYSTERESIS = 0.05,

  C1_LOOP_BARRIER_AABB_M = 35.0,
  C1_LOOP_BARRIER_FWD_MIN_M = -5.0,
  C1_LOOP_BARRIER_FWD_MAX_M = 25.0,
  C1_LOOP_BARRIER_LAT_MARGIN_M = 0.25,
  C1_LOOP_BARRIER_RADIUS_M = 28.0,
  C1_LOOP_BARRIER_Z_TOL_M = 5.0,
  C1_LOOP_BARRIER_HEADING_DOT = 0.35,
  C1_LOOP_GUARD_TICKS = 3, -- 3 * 0.25s = 0.75s (~1.33 Hz)
  SPAWN_SYNC_GUARD_SEC = 4.0,
}

local DEFAULT_TRAFFIC_CFG = {
  trafficSpeedKmh = 110,
  trafficRisk = 0.60,
  trafficAiStyle = "highway_flow",
  trafficSignalsAndLights = true,
  smartTrafficVariance = true,
  smartTrafficRecycle = true,
}

local STYLE_PROFILES = {
  realistic = {
    id = "realistic",
    baseAgg = 0.65,
    outerMult = 0.80, outerAgg = 0.62,
    midMult   = 0.96, midAgg   = 0.65,
    innerMult = 1.12, innerAgg = 0.68,
    awareness = 0.0,
    turnForce = 0.08,
    springDispLim = 0.015,
    staticFrictionMult = 1.05,
    lookAhead = 0.72,
    laneChangeChance = 0.08,
  },
  highway_flow = {
    id = "highway_flow",
    baseAgg = 0.69,
    outerMult = 0.84, outerAgg = 0.65,
    midMult   = 1.02, midAgg   = 0.69,
    innerMult = 1.20, innerAgg = 0.73,
    awareness = 0.0,
    turnForce = 0.08,
    springDispLim = 0.015,
    staticFrictionMult = 1.05,
    lookAhead = 0.65,
    laneChangeChance = 0.14,
  },
  aggressive = {
    id = "aggressive",
    baseAgg = 0.73,
    outerMult = 0.88, outerAgg = 0.69,
    midMult   = 1.10, midAgg   = 0.73,
    innerMult = 1.28, innerAgg = 0.76,
    awareness = 0.0,
    turnForce = 0.08,
    springDispLim = 0.015,
    staticFrictionMult = 1.05,
    lookAhead = 0.60,
    laneChangeChance = 0.22,
  },
}

local SIMPLE_MODERN_PREFIXES = {
  "etk800",
  "etkc",
  "bastion",
  "vivace",
  "tograc",
  "sunburst2",
  "ardente",
  "bx",
  "midsize",
  "pessima",
  "roamer",
  "lansdale",
  "pickup",
  "van_passenger",
  "van_vanster",
}

local SIMPLE_EXCLUDED_PATTERNS = {
  "parked",
  "legran",
  "wendover",
  "etki",
  "covet",
  "robotvan",
  "cargobox",
  "police",
}

local FULL_MODEL_BLACKLIST = {
  nine = true,
  burnside = true,
  bluebuck = true,
  barstow = true,
  miramar = true,
  autobello = true,
  moonhawk = true,
  bolide = true,
  pigeon = true,
  wigeon = true,
  utv = true,
  atv = true,
  citybus = true,
  us_semi = true,
  md_series = true,
  racetruck = true,
  rockbouncer = true,
  midtruck = true,
  stambecco = true,
  hopper = true,
  simple_traffic = true,
  unicycle = true,
}

local VERIFIED_MODERN_MODELS = {
  roamer = true,
  pickup = true,
}

local FULL_CONFIG_EXCLUDED = {
  "police",
  "interceptor",
  "race",
  "drift",
  "drag",
  "rally",
  "stripped",
  "derby",
  "demolition",
  "crawler",
  "baja",
  "monster",
  "track",
  "hillclimb",
  "gt3",
  "cup",
  "ambulance",
  "fire",
}

local POLICE_PREFERRED_MODELS = {
  "bastion",
  "etk800",
  "sunburst2",
  "fullsize",
}

local rt = {
  simClock = 0,
  fastAccum = 0,
  slowAccum = 0,
  dirStepAccum = 0,
  dirStepInterval = 0.05,
  loopGuardTick = 0,
  loopGuardInitialized = false,
  loopGuardActive = false,
  loopBlockedPts = nil,
  highwayMode = false,
  stockRespawnDisabled = false,
  offHighwaySec = 0,
  hasSlotDirected = false,
  dirGraphEnsured = false,
  envLightsValid = false,
  envIsNight = false,
  envIsDuskOrDawn = false,
  envIsRainOrFog = false,
  tracked = {},
  recycleCooldowns = {},
  fadeInTimers = {},
  pendingVelocityBoosts = {},
  lastWaveFailWarnClock = -999,
  pendingInitialWaveSpawns = nil,
  activeCount = 0,
  isActive = false,
  isSpawningTraffic = false,
  spawnGuardTimer = 0,
  localAiVehIds = {},
  varsNeedReapply = false,
  lastCfg = nil,
  nametagAccum = 0,
  nametagQuickRecheck = 0,
  savedHostPlayerVehId = -1,
  remotePlayerExclusions = {},
  remotePlayerExclPool = {},
  scratchPlayerVelDir = { x = 0, y = 1 },
  scratchCheckPos = nil,
  scratchCheckDir = nil,
  dirPlayerSnap = { x = 0, y = 0, z = 0, fx = 0, fy = 1, fz = 0, speedMps = 0 },
  dirAiList = {},
  dirAiPool = {},
  wavePlayerSnap = { x = 0, y = 0, z = 0, fx = 0, fy = 1, fz = 0, speedMps = 0 },
  waveAiSnapshots = {},
  waveAiSnapPool = {},
  waveFilteredSnaps = {},
  recycleCandidates = {},
}

-- ============================================================================
-- Utility Helpers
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

local function isFinite(val)
  return type(val) == "number" and val == val and val ~= math.huge and val ~= -math.huge
end

local function isVecFinite(v)
  if v == nil then
    return false
  end
  local x = tonumber(v.x)
  local y = tonumber(v.y)
  local z = tonumber(v.z)
  return isFinite(x) and isFinite(y) and isFinite(z)
    and math.abs(x) < 1e6 and math.abs(y) < 1e6 and math.abs(z) < 1e6
end

local function isQuatFinite(q)
  if q == nil then
    return false
  end
  local x = tonumber(q.x)
  local y = tonumber(q.y)
  local z = tonumber(q.z)
  local w = tonumber(q.w)
  if not (isFinite(x) and isFinite(y) and isFinite(z) and isFinite(w)) then
    return false
  end
  local normSq = x * x + y * y + z * z + w * w
  return normSq > 1e-6 and normSq < 1e4
end

local function clamp(val, minVal, maxVal)
  if not isFinite(val) then return minVal end
  if val < minVal then return minVal end
  if val > maxVal then return maxVal end
  return val
end

local function getPerfExt()
  if type(extensions) == "table" and type(extensions.nohesi_perf) == "table" then
    return extensions.nohesi_perf
  end
  return nil
end

local function getDirectorExt()
  if type(extensions) == "table" then
    local ext = rawget(extensions, "nohesi_traffic_director")
    if type(ext) == "table" then
      return ext
    end
  end
  if type(nohesi_traffic_director) == "table" then
    return nohesi_traffic_director
  end
  return nil
end

local function resetDirector()
  rt.dirGraphEnsured = false
  rt.hasSlotDirected = false
  local dir = getDirectorExt()
  if dir then
    if type(dir.clearSlots) == "function" then
      pcall(dir.clearSlots)
    end
    if type(dir.reset) == "function" then
      pcall(dir.reset)
    end
  end
end

local function clearDirectorSlots()
  rt.hasSlotDirected = false
  local dir = getDirectorExt()
  if dir and type(dir.clearSlots) == "function" then
    pcall(dir.clearSlots)
  else
    resetDirector()
  end
end

local function ensureDirectorGraph(dir)
  if not dir or type(dir.ensureGraph) ~= "function" then
    return false
  end
  local ok, res = pcall(dir.ensureGraph)
  if ok and res ~= false then
    rt.dirGraphEnsured = true
    return true
  end
  return false
end

local function isVehicleSlotDirected(dir, vehId)
  if dir and type(dir.isSlotDirected) == "function" then
    local ok, directed = pcall(dir.isSlotDirected, vehId)
    return ok and directed == true
  end
  return false
end

local function queueVehLua(veh, cmd)
  if veh and type(veh.queueLuaCommand) == "function" and type(cmd) == "string" then
    pcall(veh.queueLuaCommand, veh, cmd)
  end
end

local function disableTrafficCtrl(veh, restoreAiMode)
  if veh then
    queueVehLua(
      veh,
      restoreAiMode == true
        and "if nohesiTrafficCtrl and nohesiTrafficCtrl.disable then nohesiTrafficCtrl.disable(true) end"
        or "if nohesiTrafficCtrl and nohesiTrafficCtrl.disable then nohesiTrafficCtrl.disable(false) end"
    )
  end
end

local function releaseDirectorSlot(dir, vehId, restoreAiMode)
  if dir and type(dir.releaseSlot) == "function" then
    pcall(dir.releaseSlot, vehId, restoreAiMode == true)
  elseif be and type(be.getObjectByID) == "function" and type(vehId) == "number" then
    local okObj, veh = pcall(be.getObjectByID, be, vehId)
    if okObj and veh then
      disableTrafficCtrl(veh, restoreAiMode == true)
    end
  end
end

local function getStyleProfile(cfg)
  local key = (type(cfg) == "table" and type(cfg.trafficAiStyle) == "string") and cfg.trafficAiStyle or "highway_flow"
  return STYLE_PROFILES[key] or STYLE_PROFILES.highway_flow
end

local function ensureTrafficExtension()
  if gameplay_traffic then
    return true
  end
  if type(extensions) == "table" and type(extensions.load) == "function" then
    pcall(extensions.load, "gameplay_traffic")
  end
  return gameplay_traffic ~= nil
end

local function ensurePoliceExtension()
  if gameplay_police then
    return true
  end
  if type(extensions) == "table" and type(extensions.load) == "function" then
    pcall(extensions.load, "gameplay_police")
  end
  return gameplay_police ~= nil
end

local function silenceVehicleAudio(veh)
  queueVehLua(
    veh,
    'if electrics then if electrics.horn then electrics.horn(false) end; if electrics.set_lightbar_signal then electrics.set_lightbar_signal(0) end end'
  )
end

local function isMultiplayerSession()
  if type(extensions) == "table" and type(extensions.nohesi_main) == "table" then
    local mainExt = extensions.nohesi_main
    if type(mainExt.isMultiplayer) == "function" then
      local ok, mp = pcall(mainExt.isMultiplayer)
      if ok and type(mp) == "boolean" then
        return mp
      end
    end
    if type(mainExt.getState) == "function" then
      local ok, st = pcall(mainExt.getState)
      if ok and type(st) == "table" and type(st.isMultiplayer) == "boolean" then
        return st.isMultiplayer
      end
    end
  end
  if type(MPCoreNetwork) == "table" and type(MPCoreNetwork.isMPSession) == "function" then
    local ok, mp = pcall(MPCoreNetwork.isMPSession)
    if ok then
      return mp == true
    end
  end
  return false
end

local function isTrafficHostClient(cfg)
  if not isMultiplayerSession() then
    return true
  end
  if type(extensions) == "table" and type(extensions.nohesi_main) == "table" then
    local mainExt = extensions.nohesi_main
    if type(mainExt.isTrafficHost) == "function" then
      local ok, isHost = pcall(mainExt.isTrafficHost)
      if ok and type(isHost) == "boolean" then
        return isHost
      end
    end
    if type(mainExt.getState) == "function" then
      local ok, st = pcall(mainExt.getState)
      if ok and type(st) == "table" and type(st.isTrafficHost) == "boolean" then
        return st.isTrafficHost
      end
    end
  end
  if type(cfg) == "table" and type(cfg.isTrafficHost) == "boolean" then
    return cfg.isTrafficHost
  end
  return false
end

local function resetTracking(preserveSpawnGuard)
  rt.fastAccum = 0
  rt.slowAccum = 0
  rt.dirStepAccum = 0
  rt.dirStepInterval = C.DIRECTOR_STEP_NORMAL_SEC
  rt.loopGuardTick = 0
  rt.loopGuardInitialized = false
  rt.loopGuardActive = false
  rt.loopBlockedPts = nil
  rt.highwayMode = false
  rt.offHighwaySec = 0
  rt.hasSlotDirected = false
  rt.envLightsValid = false
  if not preserveSpawnGuard then
    rt.dirGraphEnsured = false
    rt.isSpawningTraffic = false
    rt.spawnGuardTimer = 0
    rt.localAiVehIds = {}
  end
  rt.tracked = {}
  rt.recycleCooldowns = {}
  rt.fadeInTimers = {}
  rt.pendingVelocityBoosts = {}
  rt.lastWaveFailWarnClock = -999
  if not preserveSpawnGuard then
    rt.pendingInitialWaveSpawns = nil
  end
end

-- ============================================================================
-- BeamMP Local AI Traffic Sync Filter (prevents AI cars getting friend nametags)
-- ============================================================================

local MP_TRAFFIC_FILTER_HOOKS = {
  "onVehicleSpawned",
  "onVehicleResetted",
  "onVehicleDestroyed",
  "onVehicleColorChanged",
}

local function getMPVehicleGEExt()
  if type(extensions) == "table" then
    local ext = rawget(extensions, "MPVehicleGE")
    if type(ext) == "table" then
      return ext
    end
  end
  if type(MPVehicleGE) == "table" then
    return MPVehicleGE
  end
  return nil
end

local function tagLocalAiVehicle(gameVehicleID, vehObj)
  if type(gameVehicleID) ~= "number" then
    return false
  end

  local veh = vehObj
  if not veh and be and type(be.getObjectByID) == "function" then
    local okObj, obj = pcall(be.getObjectByID, be, gameVehicleID)
    if okObj and obj then
      veh = obj
    end
  end

  if veh and type(veh.getName) == "function" then
    local okName, vName = pcall(veh.getName, veh)
    if okName and vName == "multiplayerVehicle" then
      return false
    end
  end

  rt.localAiVehIds[gameVehicleID] = true

  if veh and type(veh.setDynDataFieldbyName) == "function" then
    local alreadyTagged = false
    if type(veh.getDynDataFieldbyName) == "function" then
      local okDyn, isTraf = pcall(veh.getDynDataFieldbyName, veh, "isTraffic", 0)
      alreadyTagged = (okDyn and isTraf == "true")
    end
    if not alreadyTagged then
      pcall(veh.setDynDataFieldbyName, veh, "isTraffic", 0, "true")
    end
  end

  return true
end

local function tagActiveTrafficVehicles()
  if gameplay_traffic then
    if type(gameplay_traffic.getTrafficData) == "function" then
      local okTd, td = pcall(gameplay_traffic.getTrafficData)
      if okTd and type(td) == "table" then
        for vid, tv in pairs(td) do
          if type(vid) == "number" and type(tv) == "table" and tv.isAi then
            tagLocalAiVehicle(vid)
          end
        end
      end
    end
    if type(gameplay_traffic.getTrafficList) == "function" then
      local okList, list = pcall(gameplay_traffic.getTrafficList)
      if okList and type(list) == "table" then
        for i = 1, #list do
          local vid = tonumber(list[i])
          if vid then
            tagLocalAiVehicle(vid)
          end
        end
      end
    end
  end

  if be and type(be.getObjectByID) == "function" then
    for vid in pairs(rt.localAiVehIds) do
      local okObj, obj = pcall(be.getObjectByID, be, vid)
      if not okObj or not obj then
        rt.localAiVehIds[vid] = nil
      end
    end
  end
end

local function isLocalAiTrafficVehicle(gameVehicleID, allowCachedDestroyed)
  if type(gameVehicleID) ~= "number" then
    return false
  end

  local veh = nil
  if be and type(be.getObjectByID) == "function" then
    local okObj, obj = pcall(be.getObjectByID, be, gameVehicleID)
    if okObj and obj then
      veh = obj
    end
  end

  if not veh then
    return allowCachedDestroyed == true and rt.localAiVehIds[gameVehicleID] == true
  end

  -- NEVER touch real remote multiplayer vehicles (MPVehicleGE names all remote vehicles "multiplayerVehicle")
  if type(veh.getName) == "function" then
    local okName, vName = pcall(veh.getName, veh)
    if okName and vName == "multiplayerVehicle" then
      return false
    end
  end

  if rt.localAiVehIds[gameVehicleID] == true then
    tagLocalAiVehicle(gameVehicleID, veh)
    return true
  end

  local isLocalAi = false

  if type(veh.getJBeamFilename) == "function" then
    local okJbm, jbm = pcall(veh.getJBeamFilename, veh)
    if okJbm and jbm == "simple_traffic" then
      isLocalAi = true
    end
  end

  if not isLocalAi and type(veh.getDynDataFieldbyName) == "function" then
    local okDyn, isTraf = pcall(veh.getDynDataFieldbyName, veh, "isTraffic", 0)
    if okDyn and isTraf == "true" then
      isLocalAi = true
    end
  end

  if not isLocalAi and gameplay_traffic and type(gameplay_traffic.getTrafficData) == "function" then
    local okTd, td = pcall(gameplay_traffic.getTrafficData)
    if okTd and type(td) == "table" and type(td[gameVehicleID]) == "table" and td[gameVehicleID].isAi then
      isLocalAi = true
    end
  end

  if not isLocalAi and (rt.isSpawningTraffic == true) then
    local playerVehId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
    if gameVehicleID ~= playerVehId then
      isLocalAi = true
    end
  end

  if not isLocalAi and gameplay_traffic and type(gameplay_traffic.getState) == "function" then
    local okSt, gState = pcall(gameplay_traffic.getState)
    if okSt and gState == "loading" then
      local playerVehId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
      if gameVehicleID ~= playerVehId then
        isLocalAi = true
      end
    end
  end

  if isLocalAi then
    tagLocalAiVehicle(gameVehicleID, veh)
    return true
  end
  return false
end

local function installBeamMPTrafficFilter()
  local mpVeh = getMPVehicleGEExt()
  if type(mpVeh) ~= "table" or mpVeh._nohesiTrafficFilterWrapped then
    return
  end

  local originals = {}
  mpVeh._nohesiTrafficFilterOrig = originals
  mpVeh._nohesiTrafficFilterWrapped = true

  for i = 1, #MP_TRAFFIC_FILTER_HOOKS do
    local hookName = MP_TRAFFIC_FILTER_HOOKS[i]
    local origFn = mpVeh[hookName]
    if type(origFn) == "function" then
      originals[hookName] = origFn
      local isDestroyHook = (hookName == "onVehicleDestroyed")
      mpVeh[hookName] = function(gameVehicleID, ...)
        if isLocalAiTrafficVehicle(gameVehicleID, isDestroyHook) then
          if isDestroyHook then
            rt.localAiVehIds[gameVehicleID] = nil
          end
          return
        end
        return origFn(gameVehicleID, ...)
      end
      if type(extensions) == "table" and type(extensions.hookUpdate) == "function" then
        pcall(extensions.hookUpdate, hookName)
      end
    end
  end
end

local function uninstallBeamMPTrafficFilter()
  local mpVeh = getMPVehicleGEExt()
  if type(mpVeh) ~= "table" or not mpVeh._nohesiTrafficFilterWrapped then
    return
  end

  local originals = mpVeh._nohesiTrafficFilterOrig
  if type(originals) == "table" then
    for i = 1, #MP_TRAFFIC_FILTER_HOOKS do
      local hookName = MP_TRAFFIC_FILTER_HOOKS[i]
      if type(originals[hookName]) == "function" then
        mpVeh[hookName] = originals[hookName]
        if type(extensions) == "table" and type(extensions.hookUpdate) == "function" then
          pcall(extensions.hookUpdate, hookName)
        end
      end
    end
  end

  mpVeh._nohesiTrafficFilterOrig = nil
  mpVeh._nohesiTrafficFilterWrapped = nil
end

local function isTrafficVehicleObject(veh, vData)
  if type(vData) == "table" then
    local jbm = type(vData.jbeam) == "string" and string.lower(vData.jbeam) or ""
    if jbm == "simple_traffic" then
      return true
    end
    if vData.isTraffic == true or vData.isTraffic == "true" then
      return true
    end
  end
  if veh then
    if type(veh.getJBeamFilename) == "function" then
      local okJ, jbm = pcall(veh.getJBeamFilename, veh)
      if okJ and type(jbm) == "string" and string.lower(jbm) == "simple_traffic" then
        return true
      end
    end
    if type(veh.getDynDataFieldbyName) == "function" then
      local okD, dyn = pcall(veh.getDynDataFieldbyName, veh, "isTraffic", 0)
      if okD and dyn == "true" then
        return true
      end
    end
  end
  return false
end

-- Suppress BeamMP nametags on ALL synced/local simple_traffic vehicles (Host + Guests).
-- Verified in BeamMP MPVehicleGE.lua:2736: `if v.hideNametag or owner.hideNametag then goto skip_vehicle end`.
function M.suppressTrafficNametags()
  local mpVeh = getMPVehicleGEExt()
  if type(mpVeh) ~= "table" or type(mpVeh.getVehicles) ~= "function" then
    return 0
  end
  local okList, mpVehs = pcall(mpVeh.getVehicles)
  if not okList or type(mpVehs) ~= "table" then
    return 0
  end

  local suppressed = 0
  for _, v in pairs(mpVehs) do
    if type(v) == "table" then
      local gId = tonumber(v.gameVehicleID)
      local veh = nil
      if gId and gId >= 0 and be and type(be.getObjectByID) == "function" then
        local okObj, rawObj = pcall(be.getObjectByID, be, gId)
        if okObj and rawObj then
          veh = rawObj
        end
      end
      if isTrafficVehicleObject(veh, v) then
        if v.hideNametag ~= true then
          v.hideNametag = true
        end
        if veh and type(veh.setDynDataFieldbyName) == "function" then
          local alreadyTagged = false
          if type(veh.getDynDataFieldbyName) == "function" then
            local okD, cur = pcall(veh.getDynDataFieldbyName, veh, "isTraffic", 0)
            alreadyTagged = (okD and cur == "true")
          end
          if not alreadyTagged then
            pcall(veh.setDynDataFieldbyName, veh, "isTraffic", 0, "true")
          end
        end
        suppressed = suppressed + 1
      end
    end
  end
  return suppressed
end

local function collectRemotePlayerExclusions()
  local out = rt.remotePlayerExclusions
  local pool = rt.remotePlayerExclPool
  local count = 0

  local mpVeh = getMPVehicleGEExt()
  if type(mpVeh) == "table" and type(mpVeh.getVehicles) == "function" then
    local okList, mpVehs = pcall(mpVeh.getVehicles)
    if okList and type(mpVehs) == "table" then
      local localPid = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
      local mapObjs = (type(map) == "table" and type(map.objects) == "table") and map.objects or nil
      local seen = {}
      for _, v in pairs(mpVehs) do
        if type(v) == "table" then
          local gId = tonumber(v.gameVehicleID)
          if gId and gId >= 0 and gId ~= localPid and not seen[gId] then
            seen[gId] = true
            local isOwn = false
            if type(mpVeh.isOwn) == "function" then
              local okOwn, own = pcall(mpVeh.isOwn, gId)
              if okOwn and own == true then
                isOwn = true
              end
            end
            if not isOwn then
              local veh = (be and type(be.getObjectByID) == "function") and select(2, pcall(be.getObjectByID, be, gId)) or nil
              local isUni = false
              if veh and type(veh.getJBeamFilename) == "function" then
                local okJ, jbm = pcall(veh.getJBeamFilename, veh)
                if okJ and type(jbm) == "string" and string.lower(jbm) == "unicycle" then
                  isUni = true
                end
              end
              if not isUni and not isTrafficVehicleObject(veh, v) then
                local rx, ry, rz = nil, nil, nil
                local rvx, rvy, rvz = 0, 0, 0
                local rfx, rfy = 0, 1
                local rSpd = 0
                local mObj = mapObjs and mapObjs[gId] or nil
                if mObj and mObj.pos then
                  rx = tonumber(mObj.pos.x)
                  ry = tonumber(mObj.pos.y)
                  rz = tonumber(mObj.pos.z)
                  if mObj.vel then
                    rvx = tonumber(mObj.vel.x) or 0
                    rvy = tonumber(mObj.vel.y) or 0
                    rvz = tonumber(mObj.vel.z) or 0
                    rSpd = math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz)
                  end
                  if rSpd > 2.0 then
                    local hLen = math.sqrt(rvx * rvx + rvy * rvy)
                    if hLen > 0.001 then
                      rfx, rfy = rvx / hLen, rvy / hLen
                    end
                  elseif mObj.dirVec then
                    local dx0 = tonumber(mObj.dirVec.x) or 0
                    local dy0 = tonumber(mObj.dirVec.y) or 1
                    local dLen = math.sqrt(dx0 * dx0 + dy0 * dy0)
                    if dLen > 0.001 then
                      rfx, rfy = dx0 / dLen, dy0 / dLen
                    end
                  end
                elseif veh and type(veh.getPosition) == "function" then
                  local okP, pos = pcall(veh.getPosition, veh)
                  if okP and pos then
                    rx, ry, rz = tonumber(pos.x), tonumber(pos.y), tonumber(pos.z)
                  end
                  if type(veh.getVelocity) == "function" then
                    local okV, vel = pcall(veh.getVelocity, veh)
                    if okV and vel then
                      rvx = tonumber(vel.x) or 0
                      rvy = tonumber(vel.y) or 0
                      rvz = tonumber(vel.z) or 0
                      rSpd = math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz)
                    end
                  end
                  if rSpd > 2.0 then
                    local hLen = math.sqrt(rvx * rvx + rvy * rvy)
                    if hLen > 0.001 then
                      rfx, rfy = rvx / hLen, rvy / hLen
                    end
                  elseif type(veh.getDirectionVector) == "function" then
                    local okD, dv = pcall(veh.getDirectionVector, veh)
                    if okD and dv then
                      local dx0 = tonumber(dv.x) or 0
                      local dy0 = tonumber(dv.y) or 1
                      local dLen = math.sqrt(dx0 * dx0 + dy0 * dy0)
                      if dLen > 0.001 then
                        rfx, rfy = dx0 / dLen, dy0 / dLen
                      end
                    end
                  end
                end
                if isFinite(rx) and isFinite(ry) and isFinite(rz) then
                  count = count + 1
                  local slot = pool[count]
                  if not slot then
                    slot = {}
                    pool[count] = slot
                  end
                  slot.x = rx
                  slot.y = ry
                  slot.z = rz
                  slot.vx = rvx
                  slot.vy = rvy
                  slot.fx = rfx
                  slot.fy = rfy
                  slot.speedMps = rSpd
                  slot.radius = C.REMOTE_PLAYER_EXCLUSION_M
                  out[count] = slot
                end
              end
            end
          end
        end
      end
    end
  end

  for k = count + 1, #out do
    out[k] = nil
  end
  return out, count
end

local function isPosTooCloseToRemotePlayers(pos, remotePlayers)
  if not pos or type(remotePlayers) ~= "table" or #remotePlayers == 0 then
    return false
  end
  local x = tonumber(pos.x)
  local y = tonumber(pos.y)
  local z = tonumber(pos.z)
  if not (isFinite(x) and isFinite(y) and isFinite(z)) then
    return true
  end
  for i = 1, #remotePlayers do
    local rp = remotePlayers[i]
    if type(rp) == "table" and isFinite(rp.x) and isFinite(rp.y) and isFinite(rp.z) then
      if math.abs(rp.z - z) <= C.REMOTE_PLAYER_EXCLUSION_DZ_M then
        local dx = x - rp.x
        local dy = y - rp.y
        local r = math.max(C.REMOTE_PLAYER_EXCLUSION_M, tonumber(rp.radius) or C.REMOTE_PLAYER_EXCLUSION_M)
        if (dx * dx + dy * dy) < (r * r) then
          return true
        end
        local rfx = tonumber(rp.fx) or 0
        local rfy = tonumber(rp.fy) or 0
        local dLenSq = rfx * rfx + rfy * rfy
        if dLenSq > 0.01 then
          local invD = 1.0 / math.sqrt(dLenSq)
          rfx, rfy = rfx * invD, rfy * invD
          local relLong = dx * rfx + dy * rfy
          local rSpd = tonumber(rp.speedMps) or 0
          local coneLen = math.max(C.REMOTE_PLAYER_CONE_MIN_M, rSpd * C.REMOTE_PLAYER_CONE_TIME_S)
          if relLong >= -C.REMOTE_PLAYER_CONE_BACK_M and relLong <= coneLen then
            local relLat = math.abs(dx * rfy - dy * rfx)
            if relLat <= C.REMOTE_PLAYER_CONE_HALF_W_M then
              return true
            end
          end
        end
      end
    end
  end
  return false
end

-- Protects healthy moving AI cars actively in front of (or near) ANY MP Guest from premature recycling
local function isVehicleProtectedByRemotePlayers(ax, ay, az, remotePlayers, remoteCount)
  if not remotePlayers or (remoteCount or 0) <= 0 then
    return false
  end
  local radialSq = C.REMOTE_PLAYER_EXCLUSION_M * C.REMOTE_PLAYER_EXCLUSION_M
  for rIdx = 1, remoteCount do
    local rp = remotePlayers[rIdx]
    if rp and math.abs(rp.z - az) <= C.REMOTE_PLAYER_EXCLUSION_DZ_M then
      local dx = ax - rp.x
      local dy = ay - rp.y
      if (dx * dx + dy * dy) < radialSq then
        return true
      end
      local rfx = tonumber(rp.fx) or 0
      local rfy = tonumber(rp.fy) or 0
      local dLenSq = rfx * rfx + rfy * rfy
      if dLenSq > 0.01 then
        local invD = 1.0 / math.sqrt(dLenSq)
        rfx, rfy = rfx * invD, rfy * invD
        local relLong = dx * rfx + dy * rfy
        if relLong >= C.REMOTE_PLAYER_RECYCLE_BACK_M and relLong <= C.REMOTE_PLAYER_RECYCLE_AHEAD_M then
          local relLat = math.abs(dx * rfy - dy * rfx)
          if relLat <= C.REMOTE_PLAYER_RECYCLE_LAT_M then
            return true
          end
        end
      end
    end
  end
  return false
end

local function startVehicleFadeIn(vehId, veh, tv)
  if type(vehId) ~= "number" or not veh then
    return
  end
  if type(veh.setMeshAlpha) == "function" then
    pcall(veh.setMeshAlpha, veh, 0.0, "")
  end
  if type(tv) == "table" then
    tv.alpha = 0.0
    if tv.enableRespawn == false then
      -- Highway slot-directed civilian: lock BeamNG state so vehicle.lua neither fights our 0.6s fade nor logs warnings
      tv.state = "locked"
      rt.fadeInTimers[vehId] = 0.0
    else
      -- Police / non-highway (enableRespawn == true): let BeamNG's native fadeIn handle alpha cleanly with zero conflict
      tv.state = "fadeIn"
      rt.fadeInTimers[vehId] = nil
    end
  else
    rt.fadeInTimers[vehId] = 0.0
  end
end

local function stepVehicleFadeIns(dtSim)
  if next(rt.fadeInTimers) == nil then
    return
  end
  local trafficData = nil
  if gameplay_traffic and type(gameplay_traffic.getTrafficData) == "function" then
    local okTd, td = pcall(gameplay_traffic.getTrafficData)
    if okTd and type(td) == "table" then
      trafficData = td
    end
  end
  local dur = math.max(0.15, C.WAVE_FADE_IN_SEC)
  for vehId, elapsed in pairs(rt.fadeInTimers) do
    local veh = (be and type(be.getObjectByID) == "function") and select(2, pcall(be.getObjectByID, be, vehId)) or nil
    if not veh then
      rt.fadeInTimers[vehId] = nil
    else
      local nextT = elapsed + dtSim
      local u = clamp(nextT / dur, 0.0, 1.0)
      local alpha = u * u * (3.0 - 2.0 * u)
      if u >= 1.0 then
        alpha = 1.0
        rt.fadeInTimers[vehId] = nil
      else
        rt.fadeInTimers[vehId] = nextT
      end
      if type(veh.setMeshAlpha) == "function" then
        pcall(veh.setMeshAlpha, veh, alpha, "")
      end
      local tv = trafficData and trafficData[vehId] or nil
      if type(tv) == "table" then
        tv.alpha = alpha
      end
    end
  end
end

local function stepPendingVelocityBoosts()
  if next(rt.pendingVelocityBoosts) == nil then
    return
  end
  local playerVehId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  local trafficData = nil
  local trafficDataLoaded = false
  local dir = nil
  local dirLoaded = false

  for vehId, entry in pairs(rt.pendingVelocityBoosts) do
    if type(entry) ~= "table" then
      rt.pendingVelocityBoosts[vehId] = nil
    else
      local rem = (tonumber(entry.framesLeft) or 1) - 1
      if rem > 0 then
        entry.framesLeft = rem
      else
        rt.pendingVelocityBoosts[vehId] = nil
        if vehId ~= playerVehId then
          local veh = (be and type(be.getObjectByID) == "function") and select(2, pcall(be.getObjectByID, be, vehId)) or nil
          if veh then
            if not trafficDataLoaded then
              trafficDataLoaded = true
              if gameplay_traffic and type(gameplay_traffic.getTrafficData) == "function" then
                local okTd, td = pcall(gameplay_traffic.getTrafficData)
                if okTd and type(td) == "table" then
                  trafficData = td
                end
              end
            end
            local tv = trafficData and trafficData[vehId] or nil
            if type(tv) == "table" then
              tv.respawnSpeed = nil
            end
            local cruiseMps = clamp(tonumber(entry.cruiseMps) or 28.0, 10.0, 55.0)
            local lightsCmd = (entry.lightsArg ~= nil)
              and string.format('electrics.setLightsState(%d);', entry.lightsArg)
              or ''
            queueVehLua(veh, string.format(
              'if electrics then electrics.stop_turn_signal(); electrics.set_warn_signal(false); if electrics.horn then electrics.horn(false) end; %s end; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end; if thrusters and thrusters.applyVelocity and obj then local _dv = obj:getDirectionVector(); if _dv and _dv.x == _dv.x then local _fwd = 0; if obj.getVelocity then local _vv = obj:getVelocity(); if _vv and _vv.x == _vv.x then _fwd = _vv:dot(_dv) end end; local _need = %.2f - _fwd; if _need > %.2f then _need = %.2f end; if _need > 2.0 then thrusters.applyVelocity(_dv * _need, 0.25) end end end',
              lightsCmd,
              cruiseMps,
              cruiseMps,
              cruiseMps
            ))
            if entry.slotDirected then
              if not dirLoaded then
                dirLoaded = true
                dir = getDirectorExt()
              end
              if dir and type(dir.rearmSlot) == "function" then
                pcall(dir.rearmSlot, vehId)
              else
                queueVehLua(veh, "if not nohesiTrafficCtrl then extensions.load('nohesiTrafficCtrl') end")
              end
            end
          end
        end
      end
    end
  end
end

local function restoreHostPlayerVehicleFocus()
  local savedId = rt.savedHostPlayerVehId
  if type(savedId) ~= "number" or savedId < 0 then
    return
  end
  if not be or type(be.getPlayerVehicleID) ~= "function" or type(be.getObjectByID) ~= "function" or type(be.enterVehicle) ~= "function" then
    return
  end
  local okCur, curId = pcall(be.getPlayerVehicleID, be, 0)
  if okCur and curId == savedId then
    return
  end
  local okObj, playerVeh = pcall(be.getObjectByID, be, savedId)
  if okObj and playerVeh then
    pcall(be.enterVehicle, be, 0, playerVeh)
  end
end

function M.syncMultiplayerRole(isMp, isHost)
  if isMp then
    if isHost then
      -- Host shares native simple_traffic to all guests via BeamMP
      uninstallBeamMPTrafficFilter()
    else
      -- Guest NEVER spawns local AI traffic and keeps filter armed as defense-in-depth
      installBeamMPTrafficFilter()
      if rt.isActive or (gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function") then
        local hasLocal = rt.isActive
        if not hasLocal and gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
          local okL, tList = pcall(gameplay_traffic.getTrafficList)
          hasLocal = (okL and type(tList) == "table" and #tList > 0)
        end
        if hasLocal then
          M.clearTraffic()
        end
      end
    end
    M.suppressTrafficNametags()
    rt.nametagQuickRecheck = 0.15
  else
    installBeamMPTrafficFilter()
  end
end

local function shuffleList(list)
  for i = #list, 2, -1 do
    local j = math.random(i)
    list[i], list[j] = list[j], list[i]
  end
  return list
end

local function containsAnyPattern(str, patterns)
  for i = 1, #patterns do
    if str:find(patterns[i], 1, true) then
      return true
    end
  end
  return false
end

local function getObjSpeedMps(obj)
  if not obj or not obj.vel then
    return 0
  end
  local vel = obj.vel
  if type(vel.length) == "function" then
    local ok, len = pcall(vel.length, vel)
    if ok and type(len) == "number" then
      return len
    end
  end
  local vx = tonumber(vel.x) or 0
  local vy = tonumber(vel.y) or 0
  local vz = tonumber(vel.z) or 0
  return math.sqrt(vx * vx + vy * vy + vz * vz)
end

local function extractVecXYZ(v)
  if not v then
    return nil, nil, nil
  end
  return tonumber(v.x) or 0, tonumber(v.y) or 0, tonumber(v.z) or 0
end

local function normalize2D(x, y)
  local len = math.sqrt(x * x + y * y)
  if len > 0.0001 then
    return x / len, y / len
  end
  return 0, 1
end

local function normalize3D(x, y, z)
  local len = math.sqrt(x * x + y * y + z * z)
  if len > 0.0001 then
    return x / len, y / len, z / len
  end
  return 0, 1, 0
end

local function getCurrentLevelKey()
  if type(getCurrentLevelIdentifier) == "function" then
    local ok, id = pcall(getCurrentLevelIdentifier)
    if ok and type(id) == "string" and id ~= "" then
      return string.lower(id)
    end
  end
  if type(getMissionFilename) == "function" then
    local ok, fn = pcall(getMissionFilename)
    if ok and type(fn) == "string" and fn ~= "" then
      local norm = string.lower(fn):gsub("\\", "/")
      local lvl = norm:match("^/?levels/([^/]+)/")
      if lvl and lvl ~= "" then
        return lvl
      end
      return norm
    end
  end
  return ""
end

local function isMapRightHandDrive()
  local dir = getDirectorExt()
  if dir and type(dir.isRightHandDrive) == "function" then
    local okDir, rhd = pcall(dir.isRightHandDrive)
    if okDir and type(rhd) == "boolean" then
      return rhd
    end
  end
  if type(map) == "table" and type(map.getRoadRules) == "function" then
    local ok, rules = pcall(map.getRoadRules)
    if ok and type(rules) == "table" and rules.rightHandDrive == true then
      return true
    end
  end
  local lvl = getCurrentLevelKey()
  if lvl == "c1"
    or lvl == "shuto"
    or lvl == "shutoko"
    or lvl:find("shutoko", 1, true) ~= nil
    or lvl:find("shuto", 1, true) ~= nil
  then
    return true
  end
  return false
end

local function getRoleName(tv)
  if type(tv) ~= "table" then
    return ""
  end
  if type(tv.role) == "table" and type(tv.role.name) == "string" then
    return tv.role.name
  end
  if type(tv.roleName) == "string" then
    return tv.roleName
  end
  return ""
end

local function isPoliceActivePursuit(tv, isPolice)
  if not isPolice or type(tv) ~= "table" or type(tv.role) ~= "table" then
    return false
  end
  local st = tv.role.state
  return (st == "chase" or st == "follow" or st == "flee" or st == "roadblock" or st == "pullOver")
end

local function refreshLoopGuardState()
  rt.loopGuardInitialized = true
  rt.loopGuardActive = false
  rt.loopBlockedPts = nil
  if type(extensions) == "table" and type(extensions.nohesi_barriers) == "table" then
    local bExt = extensions.nohesi_barriers
    if type(bExt.isLoopActive) == "function" then
      local okAct, act = pcall(bExt.isLoopActive)
      if okAct and act == true then
        rt.loopGuardActive = true
        if type(bExt.getBlockedPoints) == "function" then
          local okPts, pts = pcall(bExt.getBlockedPoints)
          if okPts and type(pts) == "table" then
            rt.loopBlockedPts = pts
          end
        end
      end
    end
  end
end

local function setStockRespawnMode(disableStock, trafficData)
  local wantDisabled = (disableStock == true)
  local changed = (rt.stockRespawnDisabled ~= wantDisabled)

  if changed then
    if gameplay_traffic and type(gameplay_traffic.setTrafficVars) == "function" then
      -- Pass ONLY enableRespawn so gameplay_traffic.setTrafficVars NEVER touches aiMode / aiParameters!
      pcall(gameplay_traffic.setTrafficVars, { enableRespawn = not wantDisabled })
    end
    rt.stockRespawnDisabled = wantDisabled
  end

  if type(trafficData) == "table" then
    for vehId, tv in pairs(trafficData) do
      if type(vehId) == "number" and type(tv) == "table" and tv.isAi then
        local isPol = (getRoleName(tv) == "police")
        if wantDisabled then
          if not isPol then
            tv.enableRespawn = false
          end
        else
          tv.enableRespawn = true
          if changed then
            local tr = rt.tracked[vehId]
            if tr then
              tr.lastTargetMps = nil
              tr.lastStyleId = nil
              tr.needsReapplyAfterUnlock = true
            end
          end
        end
      end
    end
  end
end

local function makeScratchVec(slotKey, x, y, z)
  local v = rt[slotKey]
  if not v then
    if type(vec3) == "function" then
      v = vec3(x, y, z)
    else
      v = { x = x, y = y, z = z }
    end
    rt[slotKey] = v
  else
    v.x = x
    v.y = y
    v.z = z
  end
  return v
end

local function updateHighwayModeState(dir, px, py, pz, pFx, pFy, pFz, dt, trafficData)
  if not dir or type(dir.isHighwayOneWay) ~= "function" or not px then
    rt.highwayMode = false
    rt.offHighwaySec = 0
    if rt.stockRespawnDisabled then
      setStockRespawnMode(false, trafficData)
    end
    return false
  end

  local checkPos = makeScratchVec("scratchCheckPos", px, py, pz)
  local checkDir = makeScratchVec("scratchCheckDir", pFx, pFy, pFz)
  local okHw, onHighway = pcall(dir.isHighwayOneWay, checkPos, checkDir)
  if okHw and onHighway == true then
    rt.offHighwaySec = 0
    rt.highwayMode = true
    setStockRespawnMode(true, trafficData)
  elseif rt.highwayMode then
    rt.offHighwaySec = rt.offHighwaySec + (dt or 0)
    if rt.offHighwaySec >= C.OFF_HIGHWAY_DEBOUNCE_SEC then
      rt.highwayMode = false
      rt.offHighwaySec = 0
      setStockRespawnMode(false, trafficData)
    end
  elseif rt.stockRespawnDisabled then
    setStockRespawnMode(false, trafficData)
  end

  return rt.highwayMode
end

-- ============================================================================
-- Curated Modern Highway Fleet + Optional Police Builder
-- ============================================================================

local function collectModernPoliceConfigs(useSimple)
  local list = {}
  if type(core_vehicles) ~= "table" or type(core_vehicles.getModel) ~= "function" then
    return list
  end

  if useSimple then
    local okDet, det = pcall(core_vehicles.getModel, "simple_traffic")
    if okDet and type(det) == "table" and type(det.configs) == "table" then
      for cfgKey, cfgData in pairs(det.configs) do
        local lowerCfg = string.lower(tostring(cfgKey))
        local cfgType = (type(cfgData) == "table" and type(cfgData["Config Type"]) == "string")
          and string.lower(cfgData["Config Type"]) or ""
        local cfgName = (type(cfgData) == "table" and type(cfgData.Configuration) == "string")
          and string.lower(cfgData.Configuration) or ""
        local cfgSource = (type(cfgData) == "table" and type(cfgData.Source) == "string")
          and cfgData.Source or ""
        local isNonOfficialCfg = (cfgSource ~= "" and cfgSource ~= "BeamNG - Official")
          or (type(cfgData) == "table" and cfgData.modID ~= nil)
        local isPol = (cfgType == "police")
          or (lowerCfg:find("police", 1, true) ~= nil)
          or (lowerCfg:find("interceptor", 1, true) ~= nil)
          or (cfgName:find("police", 1, true) ~= nil)
          or (cfgName:find("interceptor", 1, true) ~= nil)
        if isPol and not isNonOfficialCfg and lowerCfg:find("parked", 1, true) == nil then
          list[#list + 1] = { model = "simple_traffic", config = cfgKey }
        end
      end
    end
    shuffleList(list)
    return list
  end

  for i = 1, #POLICE_PREFERRED_MODELS do
    local modelKey = POLICE_PREFERRED_MODELS[i]
    local okDet, det = pcall(core_vehicles.getModel, modelKey)
    if okDet and type(det) == "table" and type(det.configs) == "table" then
      local bucket = {}
      for cfgKey, cfgData in pairs(det.configs) do
        local lowerCfg = string.lower(tostring(cfgKey))
        local cfgType = (type(cfgData) == "table" and type(cfgData["Config Type"]) == "string")
          and string.lower(cfgData["Config Type"]) or ""
        local cfgName = (type(cfgData) == "table" and type(cfgData.Configuration) == "string")
          and string.lower(cfgData.Configuration) or ""
        local cfgSource = (type(cfgData) == "table" and type(cfgData.Source) == "string")
          and cfgData.Source or ""
        local isNonOfficialCfg = (cfgSource ~= "" and cfgSource ~= "BeamNG - Official")
          or (type(cfgData) == "table" and cfgData.modID ~= nil)
        local isPol = (cfgType == "police")
          or (lowerCfg:find("police", 1, true) ~= nil)
          or (lowerCfg:find("interceptor", 1, true) ~= nil)
          or (cfgName:find("police", 1, true) ~= nil)
          or (cfgName:find("interceptor", 1, true) ~= nil)
        if isPol and not isNonOfficialCfg then
          bucket[#bucket + 1] = { model = modelKey, config = cfgKey }
        end
      end
      if #bucket > 0 then
        shuffleList(bucket)
        for j = 1, #bucket do
          list[#list + 1] = bucket[j]
        end
      end
    end
  end

  shuffleList(list)
  return list
end

local function collectSimpleModernBuckets()
  local buckets = {}
  if type(core_vehicles) ~= "table" or type(core_vehicles.getModel) ~= "function" then
    return buckets, 0
  end

  local okDet, det = pcall(core_vehicles.getModel, "simple_traffic")
  if not okDet or type(det) ~= "table" or type(det.configs) ~= "table" then
    return buckets, 0
  end

  local total = 0
  for cfgKey, _ in pairs(det.configs) do
    local lowerKey = string.lower(tostring(cfgKey))
    if not containsAnyPattern(lowerKey, SIMPLE_EXCLUDED_PATTERNS) then
      for i = 1, #SIMPLE_MODERN_PREFIXES do
        local prefix = SIMPLE_MODERN_PREFIXES[i]
        if lowerKey:sub(1, #prefix) == prefix then
          if not buckets[prefix] then
            buckets[prefix] = {}
          end
          buckets[prefix][#buckets[prefix] + 1] = { model = "simple_traffic", config = cfgKey }
          total = total + 1
          break
        end
      end
    end
  end

  return buckets, total
end

local function collectFullModernBuckets()
  local buckets = {}
  if type(core_vehicles) ~= "table"
    or type(core_vehicles.getModelList) ~= "function"
    or type(core_vehicles.getModel) ~= "function"
  then
    return buckets, 0
  end

  local okList, listRes = pcall(core_vehicles.getModelList, true)
  local models = (okList and type(listRes) == "table" and type(listRes.models) == "table") and listRes.models or {}
  local total = 0

  for i = 1, #models do
    local m = models[i]
    local key = (type(m) == "table" and type(m.key) == "string") and m.key or nil
    if key and key ~= "" then
      local lowerKey = string.lower(key)
      local mType = (type(m.Type) == "string") and string.lower(m.Type) or ""
      local srcAgg = (type(m.aggregates) == "table" and type(m.aggregates.Source) == "table") and m.aggregates.Source or nil
      local isOfficial
      if srcAgg ~= nil then
        isOfficial = (srcAgg["BeamNG - Official"] == true)
      else
        isOfficial = (m.Source == nil) or (m.Source == "BeamNG - Official")
      end
      local yearMax = (type(m.Years) == "table") and tonumber(m.Years.max) or nil
      local isModernYear = (yearMax ~= nil and yearMax >= 1994) or (VERIFIED_MODERN_MODELS[lowerKey] == true)

      if not FULL_MODEL_BLACKLIST[lowerKey]
        and isOfficial
        and (mType == "car" or mType == "truck")
        and isModernYear
      then
        local okDet, det = pcall(core_vehicles.getModel, key)
        if okDet and type(det) == "table" and type(det.configs) == "table" then
          local preferred = {}
          local fallback = {}

          for cfgKey, cfgData in pairs(det.configs) do
            local lowerCfg = string.lower(tostring(cfgKey))
            local cfgType = (type(cfgData) == "table" and type(cfgData["Config Type"]) == "string")
              and string.lower(cfgData["Config Type"]) or ""
            local cfgName = (type(cfgData) == "table" and type(cfgData.Configuration) == "string")
              and string.lower(cfgData.Configuration) or ""
            local cfgSource = (type(cfgData) == "table" and type(cfgData.Source) == "string")
              and cfgData.Source or ""
            local isNonOfficialCfg = (cfgSource ~= "" and cfgSource ~= "BeamNG - Official")
              or (type(cfgData) == "table" and cfgData.modID ~= nil)

            local bad = isNonOfficialCfg
              or containsAnyPattern(lowerCfg, FULL_CONFIG_EXCLUDED)
              or containsAnyPattern(cfgName, FULL_CONFIG_EXCLUDED)
              or cfgType == "police"
              or cfgType == "service"
              or cfgType == "custom"

            if not bad then
              local entry = { model = key, config = cfgKey }
              if cfgType == "factory" or cfgType == "" then
                preferred[#preferred + 1] = entry
              else
                fallback[#fallback + 1] = entry
              end
            end
          end

          local chosen = (#preferred > 0) and preferred or fallback
          if #chosen == 0 and type(m.default_pc) == "string" and m.default_pc ~= "" then
            local lowerDef = string.lower(m.default_pc)
            local defCfgData = det.configs[m.default_pc]
            local defSource = (type(defCfgData) == "table" and type(defCfgData.Source) == "string") and defCfgData.Source or ""
            local defNonOfficial = (defSource ~= "" and defSource ~= "BeamNG - Official")
              or (type(defCfgData) == "table" and defCfgData.modID ~= nil)
            if not defNonOfficial and not containsAnyPattern(lowerDef, FULL_CONFIG_EXCLUDED) then
              chosen[1] = { model = key, config = m.default_pc }
            end
          end

          if #chosen > 0 then
            buckets[lowerKey] = chosen
            total = total + #chosen
          end
        end
      end
    end
  end

  return buckets, total
end

local function isLowVramOrUltraPerf(perf)
  if not perf or type(perf.getState) ~= "function" then
    return false
  end
  local okSt, ps = pcall(perf.getState, true)
  if not okSt or type(ps) ~= "table" then
    return false
  end
  if ps.resolvedProfile == "ultra_fps" or (tonumber(ps.boostTier) or 0) >= 3 then
    return true
  end
  if type(ps.hardware) == "table" then
    local vramMB = tonumber(ps.hardware.gpuMemoryMB) or 0
    if vramMB > 0 and vramMB <= C.LOW_VRAM_MB_THRESH then
      return true
    end
  end
  return false
end

local function pickRoundRobinFromBuckets(buckets, count, maxSharedConfigs)
  local result = {}
  if count <= 0 then
    return result
  end

  local keys = {}
  for k, list in pairs(buckets) do
    if type(list) == "table" and #list > 0 then
      shuffleList(list)
      keys[#keys + 1] = k
    end
  end
  if #keys == 0 then
    return result
  end

  shuffleList(keys)

  -- On <= 4600 MB VRAM or ultra_fps: reuse 2-3 shared simple_traffic chassis configs
  -- so BeamNG keeps only 2-3 mesh/texture sets resident in VRAM instead of 6+ unique chassis.
  if type(maxSharedConfigs) == "number" and maxSharedConfigs > 0 then
    local sharedPool = {}
    local limit = math.min(math.floor(maxSharedConfigs), #keys)
    for i = 1, limit do
      local list = buckets[keys[i]]
      if type(list) == "table" and #list > 0 then
        sharedPool[#sharedPool + 1] = { model = list[1].model, config = list[1].config }
      end
    end
    if #sharedPool == 0 then
      return result
    end
    for i = 1, count do
      local pick = sharedPool[((i - 1) % #sharedPool) + 1]
      result[#result + 1] = { model = pick.model, config = pick.config }
    end
    return result
  end

  local cursors = {}
  for i = 1, #keys do
    cursors[keys[i]] = 1
  end

  while #result < count do
    local progressed = false
    for i = 1, #keys do
      if #result >= count then
        break
      end
      local k = keys[i]
      local list = buckets[k]
      local idx = cursors[k]
      if idx > #list then
        shuffleList(list)
        idx = 1
      end
      result[#result + 1] = { model = list[idx].model, config = list[idx].config }
      cursors[k] = idx + 1
      progressed = true
    end
    if not progressed then
      break
    end
  end

  return result
end

local function buildCuratedVehGroup(effectiveCount, useSimple, policeEnabled, lowVramMode)
  local buckets, totalUnique
  if useSimple then
    buckets, totalUnique = collectSimpleModernBuckets()
  else
    buckets, totalUnique = collectFullModernBuckets()
  end

  if totalUnique <= 0 then
    return nil, effectiveCount
  end

  local policeList = {}
  local policeCount = 0
  if policeEnabled then
    policeList = collectModernPoliceConfigs(useSimple)
    if #policeList > 0 then
      policeCount = math.max(1, math.floor(effectiveCount * 0.2))
      if effectiveCount >= 2 and policeCount >= effectiveCount then
        policeCount = effectiveCount - 1
      elseif effectiveCount == 1 then
        policeCount = 1
      end
    end
  end

  -- v3.8.0: Keep extraPool = 0 so active=N spawns pool=N (saves ~350-450 MB RAM/VRAM on 15-16 GB / 4-8 GB systems)
  local extraPool = 0
  local poolCount = effectiveCount

  local activeCivCount = math.max(0, effectiveCount - policeCount)
  local totalCivNeeded = activeCivCount + extraPool
  local maxSharedConfigs = nil
  if useSimple and lowVramMode then
    maxSharedConfigs = math.min(C.LOW_VRAM_MAX_SHARED_CHASSIS, math.max(2, totalCivNeeded))
  end
  local allCivs = pickRoundRobinFromBuckets(buckets, totalCivNeeded, maxSharedConfigs)

  -- Place active civilians + police in the first `effectiveCount` slots so police spawn active immediately,
  -- followed by extra pooled civilians for active-pooling crossCycle rotation.
  local group = {}
  for i = 1, math.min(activeCivCount, #allCivs) do
    group[#group + 1] = allCivs[i]
  end

  for i = 1, policeCount do
    local pEntry = policeList[((i - 1) % #policeList) + 1]
    group[#group + 1] = { model = pEntry.model, config = pEntry.config }
  end

  for i = activeCivCount + 1, #allCivs do
    group[#group + 1] = allCivs[i]
  end

  if #group == 0 then
    return nil, effectiveCount
  end

  return group, math.min(poolCount, #group)
end

-- ============================================================================
-- Road Geometry, Lane Discipline & Clearance Helpers
-- ============================================================================

local function analyzeVehicleLane(tv, isRHD)
  local trk = type(tv) == "table" and tv.tracking or nil
  local isOneWay = (trk and trk.isOneWay == true) or false
  local roadSpeedLimit = (trk and tonumber(trk.speedLimit)) or 0
  local isHighway = isOneWay or (roadSpeedLimit >= 22.0)

  local centerX = (trk and tonumber(trk.centerLineXnorm)) or 0.5
  local roadX = (trk and tonumber(trk.roadXnorm)) or 0.5
  local halfWidth = (trk and tonumber(trk.halfWidth)) or 3.5

  local leftBound = isOneWay and 0.0 or (isRHD and 0.0 or centerX)
  local rightBound = isOneWay and 1.0 or (isRHD and centerX or 1.0)
  local span = math.max(0.05, rightBound - leftBound)
  local relLeftToRight = clamp((roadX - leftBound) / span, 0.0, 1.0)

  -- laneFrac: 0 = slow outer lane, 1 = fast inner passing lane (mirrored for RHD Shutoko C1!)
  local laneFrac = isRHD and relLeftToRight or (1.0 - relLeftToRight)

  local lanesStr = (trk and type(trk.linkData) == "table" and type(trk.linkData.lanes) == "string") and trk.linkData.lanes or ""
  local totalLanes = #lanesStr
  local sameDirLanes
  if totalLanes > 0 then
    if isOneWay then
      sameDirLanes = totalLanes
    else
      sameDirLanes = math.max(1, math.floor(totalLanes * span + 0.5))
    end
  else
    local dirWidth = math.max(2.5, halfWidth * 2.0 * span)
    sameDirLanes = math.max(1, math.floor(dirWidth / 3.05))
  end

  local rawLaneWidth = (halfWidth * 2.0 * span) / math.max(1, sameDirLanes)
  local laneWidth = clamp(rawLaneWidth, 2.8, 4.2)
  local laneIdx = clamp(math.floor(relLeftToRight * sameDirLanes) + 1, 1, sameDirLanes)

  local sigAct = (trk and type(trk.currSignal) == "table") and trk.currSignal.action or nil
  local atStopSignal = (sigAct == 2 or sigAct == 3)
  local hasSignal = (trk and trk.currSignal ~= nil) or false

  return {
    isOneWay = isOneWay,
    isHighway = isHighway,
    roadSpeedLimit = roadSpeedLimit,
    laneFrac = laneFrac,
    relLeftToRight = relLeftToRight,
    sameDirLanes = sameDirLanes,
    laneIdx = laneIdx,
    laneWidth = laneWidth,
    atStopSignal = atStopSignal,
    hasSignal = hasSignal,
    n1 = trk and trk.n1 or nil,
    n2 = trk and trk.n2 or nil,
  }
end

local function isNearRoadJunction(laneInfo, vehPos)
  if not laneInfo or not laneInfo.n2 or not vehPos then
    return false
  end
  if type(map) ~= "table" or type(map.getNodeLinkCount) ~= "function" or type(map.getMap) ~= "function" then
    return false
  end
  local okCnt, cnt = pcall(map.getNodeLinkCount, laneInfo.n2)
  if not okCnt or type(cnt) ~= "number" or cnt <= 2 then
    return false
  end
  local okMap, mapData = pcall(map.getMap)
  local node = okMap and mapData and mapData.nodes and mapData.nodes[laneInfo.n2]
  if not node or not node.pos then
    return false
  end
  local dx = (tonumber(node.pos.x) or 0) - vehPos.x
  local dy = (tonumber(node.pos.y) or 0) - vehPos.y
  return (dx * dx + dy * dy) < (38.0 * 38.0)
end

local function isTargetLaneClear(vehId, dir, laneWidth, aiSnap, playerPos, playerVelDir, playerSpeed)
  local selfSnap = aiSnap[vehId]
  if not selfSnap then
    return false
  end

  local targetLat = dir * laneWidth
  local sx, sy, sz = selfSnap.px, selfSnap.py, selfSnap.pz
  local dxF, dyF = selfSnap.dirX, selfSnap.dirY
  local rxF, ryF = selfSnap.rightX, selfSnap.rightY

  -- Check all other AI vehicles (-25m..+45m in target adjacent lane)
  for otherId, o in pairs(aiSnap) do
    if otherId ~= vehId then
      if math.abs(o.pz - sz) < 5.5 then
        local ox = o.px - sx
        local oy = o.py - sy
        local relLong = ox * dxF + oy * dyF
        if relLong >= -25.0 and relLong <= 45.0 then
          local relLat = ox * rxF + oy * ryF
          if math.abs(relLat - targetLat) < 2.2 then
            return false
          end
        end
      end
    end
  end

  -- Check player vehicle (-115m..+30m when closing > 10 m/s, else -35m..+30m)
  if playerPos then
    local ppx, ppy, ppz = extractVecXYZ(playerPos)
    if math.abs(ppz - sz) < 6.5 then
      local ox = ppx - sx
      local oy = ppy - sy
      local relLat = ox * rxF + oy * ryF
      if math.abs(relLat - targetLat) < 2.7 then
        local relLong = ox * dxF + oy * dyF
        local pAlong = 0
        if playerVelDir then
          pAlong = (playerVelDir.x * dxF + playerVelDir.y * dyF) * (playerSpeed or 0)
        end
        local closing = pAlong - selfSnap.speed
        local backMargin = (closing > 10.0) and -115.0 or -35.0
        if relLong >= backMargin and relLong <= 30.0 then
          return false
        end
      end
    end
  end

  return true
end

local function hasSlowerCarAheadInLane(vehId, targetMps, aiSnap)
  local selfSnap = aiSnap[vehId]
  if not selfSnap then
    return false
  end

  local sx, sy, sz = selfSnap.px, selfSnap.py, selfSnap.pz
  local dxF, dyF = selfSnap.dirX, selfSnap.dirY
  local rxF, ryF = selfSnap.rightX, selfSnap.rightY

  for otherId, o in pairs(aiSnap) do
    if otherId ~= vehId and math.abs(o.pz - sz) < 4.5 then
      local ox = o.px - sx
      local oy = o.py - sy
      local relLong = ox * dxF + oy * dyF
      if relLong >= 7.0 and relLong <= 42.0 then
        local relLat = ox * rxF + oy * ryF
        if math.abs(relLat) < 1.9 then
          local headingDot = dxF * o.dirX + dyF * o.dirY
          if headingDot > 0.6 and (o.speed < (selfSnap.speed - 2.2) or o.speed < (targetMps - 4.0)) then
            return true
          end
        end
      end
    end
  end

  return false
end

local function isQueuedAtCitySignal(vehId, laneInfo, aiSnap)
  if not laneInfo then
    return false
  end
  if laneInfo.atStopSignal then
    return true
  end
  if laneInfo.isHighway and not laneInfo.hasSignal then
    return false
  end
  local selfSnap = aiSnap[vehId]
  if not selfSnap then
    return false
  end

  local sx, sy, sz = selfSnap.px, selfSnap.py, selfSnap.pz
  local dxF, dyF = selfSnap.dirX, selfSnap.dirY
  local rxF, ryF = selfSnap.rightX, selfSnap.rightY

  for otherId, o in pairs(aiSnap) do
    if otherId ~= vehId and math.abs(o.pz - sz) < 4.5 then
      local ox = o.px - sx
      local oy = o.py - sy
      local relLong = ox * dxF + oy * dyF
      if relLong >= 3.5 and relLong <= 45.0 then
        local relLat = ox * rxF + oy * ryF
        if math.abs(relLat) < 2.2 then
          local headingDot = dxF * o.dirX + dyF * o.dirY
          if headingDot > 0.6 and o.speed < (C.STUCK_SPEED_MPS + 1.0) and o.damage <= C.HAZARD_DAMAGE_THRESHOLD then
            if (o.laneInfo and (o.laneInfo.atStopSignal or o.laneInfo.hasSignal))
              or (laneInfo.hasSignal and relLong <= 18.0)
            then
              return true
            end
          end
        end
      end
    end
  end

  return false
end

-- ============================================================================
-- Road-Rage & PullOver Neutralization + Hardened Fallback AI Init
-- ============================================================================

local function computeFallbackSpeedAndAgg(tr, style, laneInfo, baseMps, varianceOn)
  local tierAgg = style.baseAgg
  local targetMps = baseMps * (varianceOn and style.midMult or 1.0)

  if varianceOn and laneInfo then
    local laneTier = (tr and tr.laneTier) or "mid"
    if laneInfo.sameDirLanes <= 1 then
      laneTier = "mid"
    else
      local lf = laneInfo.laneFrac
      local h = C.LANE_HYSTERESIS
      if laneTier == "outer" then
        if lf > (0.66 + h) then
          laneTier = "inner"
        elseif lf > (0.34 + h) then
          laneTier = "mid"
        end
      elseif laneTier == "inner" then
        if lf < (0.34 - h) then
          laneTier = "outer"
        elseif lf < (0.66 - h) then
          laneTier = "mid"
        end
      else
        if lf < 0.34 then
          laneTier = "outer"
        elseif lf > 0.66 then
          laneTier = "inner"
        end
      end
    end
    if tr then
      tr.laneTier = laneTier
    end

    local tierMult
    if laneTier == "outer" then
      tierMult = style.outerMult
      tierAgg = style.outerAgg
    elseif laneTier == "inner" then
      tierMult = style.innerMult
      tierAgg = style.innerAgg
    else
      tierMult = style.midMult
      tierAgg = style.midAgg
    end
    targetMps = math.max(6.0, baseMps * tierMult)
  else
    targetMps = math.max(6.0, baseMps)
  end

  if varianceOn and tr then
    local pOff = tonumber(tr.personalityMps) or 0.0
    local driftOff = 0.0
    if tr.driftOmega and tr.driftPhase then
      driftOff = (C.FALLBACK_DRIFT_KMH / 3.6) * math.sin(rt.simClock * tr.driftOmega + tr.driftPhase)
    end
    targetMps = clamp(targetMps + pOff + driftOff, 6.0, 50.0)
  end

  if laneInfo and ((not laneInfo.isOneWay) or (laneInfo.roadSpeedLimit > 0 and laneInfo.roadSpeedLimit < 22.0)) then
    local cityLimit = (laneInfo.roadSpeedLimit > 0) and laneInfo.roadSpeedLimit or 16.0
    targetMps = math.max(6.0, math.min(targetMps, cityLimit * 1.15))
  end

  return targetMps, tierAgg
end

local function buildFallbackParamsCmd(style, awarenessOverride)
  local aw = (type(awarenessOverride) == "number") and awarenessOverride or style.awareness
  return string.format(
    'ai.setParameters({ awarenessForceCoef = %.3f, turnForceCoef = %.3f, springForceIntegratorDispLim = %.3f, staticFrictionCoefMult = %.3f, lookAheadKv = %.3f, trafficWaitTime = 1.5, enableElectrics = true })',
    aw,
    style.turnForce,
    style.springDispLim or 0.015,
    style.staticFrictionMult or 1.05,
    style.lookAhead
  )
end

local function neutralizeRoadRage(tv, veh, style, isPolice, slotDirected)
  if isPolice or type(tv) ~= "table" or type(tv.role) ~= "table" then
    return
  end

  local role = tv.role
  if type(role.driver) == "table" then
    role.driver.damageAction = "stop"
    role.driver.collisionThreshold = math.huge
    role.driver.enableAskInsurance = false
  end

  local rState = role.state
  local rAction = role.actionName
  local hasPullOverFlag = (type(role.flags) == "table" and (role.flags.pullOver ~= nil or role.flags.askInsurance ~= nil))
  local badRole = (rState == "follow" or rState == "flee" or rState == "chase" or rState == "pullOver")
    or (rAction == "pullOver" or rAction == "followPostCrash" or rAction == "fleePostCrash" or rAction == "askInsurance")
    or hasPullOverFlag

  if badRole then
    if type(tv.queuedFuncs) == "table" then
      tv.queuedFuncs.laneChange = nil
      tv.queuedFuncs.setStopPoint = nil
    end
    if slotDirected then
      if type(role.flags) == "table" then
        role.flags.pullOver = nil
        role.flags.askInsurance = nil
        role.flags.crashActive = nil
      end
      role.state = "none"
      role.actionName = "none"
      role.targetId = nil
      role.actionTimer = 0
    else
      role.lockAction = false
      if type(role.resetAction) == "function" then
        pcall(role.resetAction, role)
      end
      role.state = "none"
      role.actionName = "none"
      if type(tv.setAiMode) == "function" then
        pcall(tv.setAiMode, tv, "traffic")
      end
      if veh then
        queueVehLua(veh, 'ai.driveInLane("on"); ai.setAvoidCars("on"); ai.setTractionModel(2); ' .. buildFallbackParamsCmd(style) .. '; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end')
      end
    end
  end

  -- Permanently lock civilian traffic roles so witnessing a scrape NEVER triggers 20s pullOver!
  role.lockAction = true
end

local function initTrackedVehicle(vehId, tv, veh, style, isPolice, curSpeed, laneInfo, baseMps, varianceOn, slotDirected)
  local respawnCount = tonumber(tv.respawnCount) or 0
  local tr = {
    respawnCount = respawnCount,
    lastSpeed = curSpeed or 0,
    lastTargetMps = nil,
    lastTargetAgg = nil,
    lastStyleId = style.id,
    laneTier = "mid",
    personalityMps = (math.random() * 2.0 - 1.0) * (C.FALLBACK_PERSONALITY_KMH / 3.6),
    driftPhase = math.random() * 6.2831853,
    driftOmega = 6.2831853 / (24.0 + math.random() * 10.0),
    stuckTimer = 0,
    hornSilenced = false,
    hazardOn = false,
    hazardHoldTimer = 0,
    lightsForced = false,
    lightsMode = "none",
    corridorLocked = false,
    laneChange = nil,
    laneChangeCooldown = 2.5 + math.random() * 3.5,
    needsReapplyAfterUnlock = false,
    wasSlotDirected = (slotDirected == true),
  }
  rt.tracked[vehId] = tr

  if not isPolice and rt.highwayMode then
    tv.enableRespawn = false
  end

  if type(tv.respawn) == "table" then
    tv.respawn.spawnValue = math.max(tonumber(tv.respawn.spawnValue) or 1.6, 1.4)
    tv.respawn.spawnDirBias = -0.9
  end

  neutralizeRoadRage(tv, veh, style, isPolice, slotDirected)

  if slotDirected then
    queueVehLua(veh, 'electrics.set_warn_signal(false); if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end')
    return tr
  end

  local policePursuit = isPoliceActivePursuit(tv, isPolice)
  if policePursuit then
    queueVehLua(veh, 'electrics.stop_turn_signal(); electrics.set_warn_signal(false); if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end')
    return tr
  end

  local targetMps, tierAgg = computeFallbackSpeedAndAgg(tr, style, laneInfo, baseMps or 30.0, varianceOn ~= false)
  local initCmd = string.format(
    'electrics.stop_turn_signal(); electrics.set_warn_signal(false); ai.driveInLane("on"); ai.setAvoidCars("on"); ai.setTractionModel(2); ai.setSpeedMode("limit"); ai.setSpeed(%.2f); ai.setAggression(%.2f); %s; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end',
    targetMps,
    tierAgg,
    buildFallbackParamsCmd(style)
  )
  queueVehLua(veh, initCmd)
  tr.lastTargetMps = targetMps
  tr.lastTargetAgg = tierAgg

  return tr
end

-- ============================================================================
-- Environment Visibility Helper (Night / Dusk-Dawn / Rain / Fog)
-- ============================================================================

local function evaluateWorldLightNeeds()
  local isNight = false
  local isDuskOrDawn = false
  local isRainOrFog = false

  if core_environment then
    if type(core_environment.getLightState) == "function" then
      local okLs, ls = pcall(core_environment.getLightState)
      if okLs and type(ls) == "table" then
        isNight = (ls.isNight == true) or (ls.nightLightsActive == true)
        if not isNight
          and type(ls.time) == "number"
          and type(ls.nightStart) == "number"
          and type(ls.nightEnd) == "number"
        then
          local t = ls.time
          local dStart = math.abs(t - ls.nightStart)
          dStart = math.min(dStart, 1.0 - dStart)
          local dEnd = math.abs(t - ls.nightEnd)
          dEnd = math.min(dEnd, 1.0 - dEnd)
          if dStart <= C.DUSK_TOD_MARGIN or dEnd <= C.DUSK_TOD_MARGIN then
            isDuskOrDawn = true
          end
        end
      end
    end

    if type(core_environment.getPrecipitation) == "function" then
      local okP, precip = pcall(core_environment.getPrecipitation)
      if okP and type(precip) == "number" and precip > 0 then
        isRainOrFog = true
      end
    end

    if not isRainOrFog and type(core_environment.getFogDensity) == "function" then
      local okF, fog = pcall(core_environment.getFogDensity)
      if okF and type(fog) == "number" and fog > C.FOG_LIGHT_THRESHOLD then
        isRainOrFog = true
      end
    end
  end

  rt.envIsNight = isNight
  rt.envIsDuskOrDawn = isDuskOrDawn
  rt.envIsRainOrFog = isRainOrFog
  rt.envLightsValid = true
  return isNight, isDuskOrDawn, isRainOrFog
end

-- ============================================================================
-- Zero-Pop Rolling Forward-Path Same-Deck Wave Recycling
-- ============================================================================

local function isPosBlockedByLoop(pos, dir, blockedPts)
  if not pos or type(blockedPts) ~= "table" or #blockedPts == 0 then
    return false
  end
  local x, y, z = extractVecXYZ(pos)
  local hasDir = false
  local vx, vy = 0, 0
  if dir then
    local dx0 = tonumber(dir.x) or 0
    local dy0 = tonumber(dir.y) or 0
    local dLen = math.sqrt(dx0 * dx0 + dy0 * dy0)
    if dLen > 0.0001 then
      vx, vy = dx0 / dLen, dy0 / dLen
      hasDir = true
    end
  end
  local aabbLim = C.C1_LOOP_BARRIER_AABB_M
  for bIdx = 1, #blockedPts do
    local bp = blockedPts[bIdx]
    if type(bp) == "table" and type(bp.x) == "number" and type(bp.y) == "number" then
      local dx = x - bp.x
      local dy = y - bp.y
      if math.abs(dx) <= aabbLim and math.abs(dy) <= aabbLim then
        local dz = (type(bp.z) == "number") and math.abs(z - bp.z) or 0
        if dz < C.C1_LOOP_BARRIER_Z_TOL_M then
          local inBox = false
          if type(bp.hx) == "number" and type(bp.hy) == "number" and type(bp.width) == "number" and bp.width > 0 then
            local fwd = dx * bp.hx + dy * bp.hy
            local lat = dx * bp.hy - dy * bp.hx
            inBox = (fwd >= C.C1_LOOP_BARRIER_FWD_MIN_M and fwd <= C.C1_LOOP_BARRIER_FWD_MAX_M)
              and (math.abs(lat) <= (bp.width * 0.5) + C.C1_LOOP_BARRIER_LAT_MARGIN_M)
          else
            local r = tonumber(bp.radius) or C.C1_LOOP_BARRIER_RADIUS_M
            inBox = (dx * dx + dy * dy) <= (r * r)
          end
          if inBox then
            local sameDir = true
            if hasDir and type(bp.hx) == "number" and type(bp.hy) == "number" then
              sameDir = (vx * bp.hx + vy * bp.hy) > C.C1_LOOP_BARRIER_HEADING_DOT
            end
            if sameDir then
              return true
            end
          end
        end
      end
    end
  end
  return false
end

local function toVec3OrNil(v, defX, defY, defZ)
  if type(vec3) ~= "function" then
    return v
  end
  if v == nil then
    if defX ~= nil then
      return vec3(defX, defY, defZ)
    end
    return nil
  end
  if type(v.length) == "function" then
    return v
  end
  return vec3(tonumber(v.x) or defX or 0, tonumber(v.y) or defY or 0, tonumber(v.z) or defZ or 0)
end

local function recycleVehicleAhead(vehId, tv, isPolice, baseMps, playerPos, playerVelDir, playerSpeed, maxRecycleDist, blockedPts, cfg, dir, wavePlayerSnap, waveAiSnapshots, signalsOn, style, remotePlayers)
  local cooldownSec = rt.highwayMode and C.HIGHWAY_RECYCLE_COOLDOWN_SEC or C.RECYCLE_COOLDOWN_SEC
  local lastRec = rt.recycleCooldowns[vehId]
  if lastRec and (rt.simClock - lastRec) < cooldownSec then
    return false, nil
  end

  local veh = (be and type(be.getObjectByID) == "function") and be:getObjectByID(vehId) or nil
  if veh == nil then
    return false, nil
  end

  rt.recycleCooldowns[vehId] = rt.simClock
  local activeCfg = cfg or rt.lastCfg or DEFAULT_TRAFFIC_CFG

  -- 1. Primary path: Forward-Path Same-Deck Highway Wave Spawner via nohesi_traffic_director
  if dir and type(dir.findForwardWaveSpawn) == "function" and wavePlayerSnap then
    local filtered = rt.waveFilteredSnaps
    local fCount = 0
    if type(waveAiSnapshots) == "table" then
      for i = 1, #waveAiSnapshots do
        local s = waveAiSnapshots[i]
        if s and s.id ~= vehId then
          fCount = fCount + 1
          filtered[fCount] = s
        end
      end
    end
    for k = fCount + 1, #filtered do
      filtered[k] = nil
    end

    local okWave, spawnInfo = pcall(
      dir.findForwardWaveSpawn,
      wavePlayerSnap,
      filtered,
      activeCfg,
      blockedPts,
      rt.loopGuardActive == true,
      remotePlayers
    )

    if okWave and type(spawnInfo) == "table" then
      if spawnInfo.pos and spawnInfo.dir and type(quatFromDir) == "function" then
        local posVec = toVec3OrNil(spawnInfo.pos)
        local dirVec = toVec3OrNil(spawnInfo.dir, 0, 1, 0)
        local normalVec = toVec3OrNil(spawnInfo.normal, 0, 0, 1)
        local okRot, newRot = false, nil
        if isVecFinite(posVec) and isVecFinite(dirVec) and isVecFinite(normalVec) then
          okRot, newRot = pcall(quatFromDir, dirVec, normalVec)
        end
        if okRot and isQuatFinite(newRot) then
          if not isPosTooCloseToRemotePlayers(posVec, remotePlayers) then
            local cruiseMps = clamp(tonumber(spawnInfo.cruiseMps) or clamp(baseMps, 18.0, 38.0), 10.0, 55.0)
            if not isFinite(cruiseMps) then
              cruiseMps = 28.0
            end

            -- Silence stuck horn/siren and pause VLua controller cleanly before teleporting
            silenceVehicleAudio(veh)
            disableTrafficCtrl(veh, false)

            -- Lock civilian role BEFORE respawn/onRefresh so BeamNG never resets AI to 80 km/h legal mode
            if not isPolice and type(tv.role) == "table" then
              tv.role.lockAction = true
            end
            -- Hide mesh before teleport so vehicle fades in smoothly (0 -> 1 over 0.6s) with ZERO pop-in!
            tv.alpha = 0.0
            if type(veh.setMeshAlpha) == "function" then
              pcall(veh.setMeshAlpha, veh, 0.0, "")
            end
            tv.respawnSpeed = cruiseMps

            local teleported = false
            if gameplay_traffic and type(gameplay_traffic.respawnVehicle) == "function" then
              local okResp, errResp = pcall(gameplay_traffic.respawnVehicle, vehId, posVec, newRot, true)
              if okResp then
                teleported = true
              else
                logWarn("strict respawnVehicle(" .. tostring(vehId) .. ") failed: " .. tostring(errResp))
              end
            end

            if not teleported and type(spawn) == "table" and type(spawn.safeTeleport) == "function" then
              local okSafe, errSafe = pcall(spawn.safeTeleport, veh, posVec, newRot, true, nil, false)
              if okSafe then
                teleported = true
                tv.pos = posVec
                tv._teleport = nil
                if type(tv.onRespawn) == "function" then
                  pcall(tv.onRespawn, tv)
                end
              else
                logWarn("fallback safeTeleport(" .. tostring(vehId) .. ") failed: " .. tostring(errSafe))
              end
            end

            if teleported then
              -- Flush BeamNG's onRefresh synchronously BEFORE queuing rolling velocity + slot target
              if type(tv.onRefresh) == "function" then
                pcall(tv.onRefresh, tv)
              end
              tv.respawnSpeed = cruiseMps
              if not isPolice and rt.highwayMode then
                tv.enableRespawn = false
              end
              startVehicleFadeIn(vehId, veh, tv)
              neutralizeRoadRage(tv, veh, style or getStyleProfile(activeCfg), isPolice, not isPolice)

              if signalsOn and not rt.envLightsValid then
                evaluateWorldLightNeeds()
              end
              local withinCullDist = true
              if playerPos and spawnInfo.pos then
                local spx, spy = extractVecXYZ(spawnInfo.pos)
                local ppx, ppy = extractVecXYZ(playerPos)
                if spx and ppx then
                  local ddx, ddy = spx - ppx, spy - ppy
                  withinCullDist = ((ddx * ddx + ddy * ddy) <= (C.HEADLIGHT_CULL_DIST_M * C.HEADLIGHT_CULL_DIST_M))
                end
              end
              local wantLightsOn = signalsOn and withinCullDist and (rt.envIsNight or rt.envIsDuskOrDawn or rt.envIsRainOrFog)
              local lightsArg = wantLightsOn and 1 or 0
              if wantLightsOn then
                tv.headlights = (rt.envIsNight == true)
              else
                tv.headlights = false
              end
              if type(tv.queuedFuncs) == "table" then
                tv.queuedFuncs.headlights = nil
              end

              -- Register slot FIRST so nohesiTrafficCtrl/slotTraffic initializes cleanly
              local registeredSlot = false
              if not isPolice and type(dir.registerSpawnedSlot) == "function" then
                local okReg, regRes = pcall(
                  dir.registerSpawnedSlot,
                  vehId,
                  spawnInfo,
                  activeCfg,
                  blockedPts,
                  rt.loopGuardActive == true
                )
                registeredSlot = (okReg and regRes == true)
              elseif isPolice then
                releaseDirectorSlot(dir, vehId)
              end

              -- Same-tick rolling velocity + fast physics + horn silence + headlights/night state
              local sameTickCmd = string.format(
                'if electrics then electrics.stop_turn_signal(); electrics.set_warn_signal(false); if electrics.horn then electrics.horn(false) end; electrics.setLightsState(%d) end; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end; if thrusters and thrusters.applyVelocity and obj then local _dv = obj:getDirectionVector(); if _dv and _dv.x == _dv.x then local _fwd = 0; if obj.getVelocity then local _vv = obj:getVelocity(); if _vv and _vv.x == _vv.x then _fwd = _vv:dot(_dv) end end; local _need = %.2f - _fwd; if _need > %.2f then _need = %.2f end; if _need > 2.0 then thrusters.applyVelocity(_dv * _need, 0.25) end end end',
                lightsArg,
                cruiseMps,
                cruiseMps,
                cruiseMps
              )
              queueVehLua(veh, sameTickCmd)

              -- Queue 2-frame deferred rolling velocity + nohesiTrafficCtrl re-arm so C++ onVehicleReset never wipes launch speed
              rt.pendingVelocityBoosts[vehId] = {
                framesLeft = 2,
                cruiseMps = cruiseMps,
                lightsArg = lightsArg,
                slotDirected = registeredSlot,
              }

              if isPolice or not registeredSlot then
                local pStyle = style or getStyleProfile(activeCfg)
                queueVehLua(veh, string.format(
                  'ai.driveInLane("on"); ai.setAvoidCars("on"); ai.setTractionModel(2); ai.setSpeedMode("limit"); ai.setSpeed(%.2f); ai.setAggression(%.2f); %s; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end',
                  cruiseMps,
                  pStyle.baseAgg,
                  buildFallbackParamsCmd(pStyle)
                ))
              end

              local tr = rt.tracked[vehId]
              if tr then
                tr.respawnCount = tonumber(tv.respawnCount) or tr.respawnCount or 0
                tr.stuckTimer = 0
                tr.hornSilenced = false
                tr.laneChange = nil
                tr.hazardOn = false
                tr.hazardHoldTimer = 0
                tr.corridorLocked = false
                tr.lastSpeed = cruiseMps
                tr.needsReapplyAfterUnlock = false
                tr.wasSlotDirected = registeredSlot
                if signalsOn then
                  if wantLightsOn and rt.envIsNight then
                    tr.lightsMode = "night"
                    tr.lightsForced = true
                  elseif wantLightsOn then
                    tr.lightsMode = "day_forced"
                    tr.lightsForced = true
                  else
                    tr.lightsMode = "day_off"
                    tr.lightsForced = false
                  end
                end
              end

              return true, spawnInfo
            else
              -- Restore visibility immediately so a failed teleport NEVER strands a car invisible!
              tv.alpha = 1.0
              if type(veh.setMeshAlpha) == "function" then
                pcall(veh.setMeshAlpha, veh, 1.0, "")
              end
              tv.respawnSpeed = nil
              if (rt.simClock - (rt.lastWaveFailWarnClock or -999)) >= 5.0 then
                rt.lastWaveFailWarnClock = rt.simClock
                logWarn(string.format("Wave recycle teleport failed for vehId=%s (respawnVehicle & safeTeleport both failed).", tostring(vehId)))
              end
            end
          end
        else
          if (rt.simClock - (rt.lastWaveFailWarnClock or -999)) >= 5.0 then
            rt.lastWaveFailWarnClock = rt.simClock
            logWarn(string.format("Wave recycle rotation failed for vehId=%s (okRot=%s, finite=%s).", tostring(vehId), tostring(okRot), tostring(isQuatFinite(newRot))))
          end
        end
      else
        if (rt.simClock - (rt.lastWaveFailWarnClock or -999)) >= 5.0 then
          rt.lastWaveFailWarnClock = rt.simClock
          logWarn(string.format("Wave recycle candidate unusable for vehId=%s (missing pos/dir or quatFromDir).", tostring(vehId)))
        end
      end
    end

    -- On one-way highways, never fall back to stock radial/wrong-deck spawner; retry shortly instead.
    if rt.highwayMode then
      rt.recycleCooldowns[vehId] = rt.simClock - math.max(0.0, cooldownSec - 0.5)
      return false, nil
    end
  end

  -- 2. Fallback path for 2-way city streets or when traffic_director is unavailable
  local rollingMps = clamp(baseMps * 0.78, 15.0, 28.0)
  if not isFinite(rollingMps) then
    rollingMps = 20.0
  end
  local effectiveMaxRecycle = (type(maxRecycleDist) == "number" and maxRecycleDist > 80.0)
    and maxRecycleDist
    or C.BASE_MAX_DIST_M
  local spawnMaxDist = math.max(300.0, math.min(480.0, effectiveMaxRecycle * 0.92))
  local minDist = clamp((playerSpeed or 0) * 3.5, 165.0, 260.0)
  minDist = math.min(minDist, spawnMaxDist - 60.0)
  local desiredTarget = math.max(220.0, minDist + 45.0, effectiveMaxRecycle * 0.76)
  local targetDist = clamp(desiredTarget, 220.0, spawnMaxDist - 15.0)

  local startPosVec = nil
  local searchDirVec = nil
  if type(vec3) == "function" then
    if playerPos then
      local px, py, pz = extractVecXYZ(playerPos)
      if isFinite(px) and isFinite(py) and isFinite(pz) then
        startPosVec = vec3(px, py, pz)
      end
    elseif core_camera and type(core_camera.getPosition) == "function" then
      local okP, cp = pcall(core_camera.getPosition)
      if okP and cp and isVecFinite(cp) then
        startPosVec = vec3(cp)
      end
    end

    if playerVelDir and isFinite(playerVelDir.x) and isFinite(playerVelDir.y) then
      searchDirVec = vec3(playerVelDir.x, playerVelDir.y, 0)
      if searchDirVec:length() > 0.001 then
        searchDirVec:normalize()
      else
        searchDirVec = vec3(0, 1, 0)
      end
    elseif core_camera and type(core_camera.getForward) == "function" then
      local okD, cd = pcall(core_camera.getForward)
      if okD and cd and isVecFinite(cd) then
        searchDirVec = vec3(cd.x, cd.y, 0)
        if searchDirVec:length() > 0.001 then
          searchDirVec:normalize()
        end
      end
    end
  end

  local utils = gameplay_traffic_trafficUtils
  local hasRemotePlayers = (type(remotePlayers) == "table" and #remotePlayers > 0)
  local hasLoopFilter = (type(blockedPts) == "table" and #blockedPts > 0)
  local rejectedByFilter = false

  if startPosVec and searchDirVec
    and utils
    and type(utils.findSafeSpawnPoint) == "function"
    and type(utils.finalizeSpawnPoint) == "function"
    and gameplay_traffic
    and type(gameplay_traffic.respawnVehicle) == "function"
    and type(quatFromDir) == "function"
  then
    local maxAttempts = (hasLoopFilter or hasRemotePlayers) and 4 or 1
    for attempt = 1, maxAttempts do
      local randFactor = (attempt == 1) and 0.25 or ((attempt == 2) and 0.55 or 0.85)
      local okFind, spawnData = pcall(
        utils.findSafeSpawnPoint,
        startPosVec,
        searchDirVec,
        minDist,
        spawnMaxDist,
        targetDist,
        { minDrivability = 0.5, pathRandomization = randFactor }
      )

      if okFind and type(spawnData) == "table" and spawnData.pos then
        local desiredRoadDir = 1
        if spawnData.n1 and spawnData.n2 and type(map) == "table" and type(map.getMap) == "function" then
          local okDir, roadDir = pcall(function()
            local mapData = map.getMap()
            local nodes = mapData and mapData.nodes
            local n1 = nodes and nodes[spawnData.n1]
            local n2 = nodes and nodes[spawnData.n2]
            if n1 and n2 and n1.pos and n2.pos then
              local seg = n2.pos - n1.pos
              if seg and type(seg.dot) == "function" and seg:dot(searchDirVec) < 0 then
                return -1
              end
            end
            return 1
          end)
          if okDir and (roadDir == 1 or roadDir == -1) then
            desiredRoadDir = roadDir
          end
        end

        local okFin, newPos, newDir = pcall(
          utils.finalizeSpawnPoint,
          spawnData.pos,
          spawnData.dir,
          spawnData.n1,
          spawnData.n2,
          { legalDirection = true, roadDir = desiredRoadDir }
        )

        if okFin and isVecFinite(newPos) and isVecFinite(newDir) then
          if (hasLoopFilter and isPosBlockedByLoop(newPos, newDir, blockedPts))
            or isPosTooCloseToRemotePlayers(newPos, remotePlayers)
          then
            rejectedByFilter = true
          else
            local normal = vec3(0, 0, 1)
            if type(map) == "table" and type(map.surfaceNormal) == "function" then
              local okN, n = pcall(map.surfaceNormal, newPos, 1)
              if okN and isVecFinite(n) then
                normal = n
              end
            end
            local okRot, newRot = pcall(quatFromDir, newDir, normal)
            if okRot and isQuatFinite(newRot) then
              silenceVehicleAudio(veh)
              tv.respawnSpeed = rollingMps
              local okResp, errResp = pcall(gameplay_traffic.respawnVehicle, vehId, newPos, newRot)
              if okResp then
                releaseDirectorSlot(dir, vehId)
                local tr = rt.tracked[vehId]
                if tr then
                  tr.stuckTimer = 0
                  tr.hornSilenced = false
                  tr.laneChange = nil
                  tr.lastTargetMps = nil
                end
                return true, nil
              else
                logWarn("respawnVehicle(" .. tostring(vehId) .. ") failed: " .. tostring(errResp))
              end
            end
            break
          end
        end
      end
    end
  end

  -- Never blind-teleport when remote friends are online or loop filter rejected all candidates
  if (rejectedByFilter and hasLoopFilter) or hasRemotePlayers then
    return false, nil
  end

  if startPosVec and searchDirVec and gameplay_traffic and type(gameplay_traffic.forceTeleport) == "function" then
    silenceVehicleAudio(veh)
    tv.respawnSpeed = rollingMps
    local okTp, errTp = pcall(gameplay_traffic.forceTeleport, vehId, startPosVec, searchDirVec, minDist, spawnMaxDist, targetDist)
    if not okTp then
      logWarn("fallback forceTeleport(" .. tostring(vehId) .. ") failed: " .. tostring(errTp))
      return false, nil
    end
    releaseDirectorSlot(dir, vehId)
    local tr = rt.tracked[vehId]
    if tr then
      tr.stuckTimer = 0
      tr.hornSilenced = false
      tr.laneChange = nil
      tr.lastTargetMps = nil
    end
    return true, nil
  end

  return false, nil
end

-- ============================================================================
-- Public API
-- ============================================================================

function M.applyTrafficVars(cfg)
  rt.lastCfg = cfg or rt.lastCfg
  if not ensureTrafficExtension() then
    return false
  end
  if type(gameplay_traffic.setTrafficVars) ~= "function" then
    return false
  end

  local style = getStyleProfile(rt.lastCfg)
  local varianceOn = (rt.lastCfg == nil) or (rt.lastCfg.smartTrafficVariance ~= false)
  local baseMps = math.max(8.0, (tonumber(rt.lastCfg and rt.lastCfg.trafficSpeedKmh) or 110) / 3.6)

  -- CRITICAL: Keep aiMode = "traffic" (NEVER "random"), but omit aiMode when slot-directed
  -- highway traffic is already running so live speed/style tweaks do not trigger ai.reset().
  local needAiMode = true
  if rt.hasSlotDirected and type(gameplay_traffic.getTrafficVars) == "function" then
    local okV, curVars = pcall(gameplay_traffic.getTrafficVars)
    if okV and type(curVars) == "table" and curVars.aiMode == "traffic" then
      needAiMode = false
    end
  end

  local vars = {
    aiAware = "on",
    baseAggression = style.baseAgg,
    speedLimit = varianceOn and -1 or baseMps,
    spawnValue = 1.6,
    spawnDirBias = -0.9,
    enableRespawn = (not rt.highwayMode),
    enableDynamicValues = false,
    enableRandomEvents = false,
  }
  if needAiMode then
    vars.aiMode = "traffic"
  end

  local ok, err = pcall(gameplay_traffic.setTrafficVars, vars)
  if not ok then
    logWarn("gameplay_traffic.setTrafficVars failed: " .. tostring(err))
    return false
  end
  rt.stockRespawnDisabled = rt.highwayMode

  -- Guard night spawnValue, enforce highway enableRespawn suppression, & flag fallback re-apply
  if type(gameplay_traffic.getTrafficData) == "function" then
    local okData, trafficData = pcall(gameplay_traffic.getTrafficData)
    if okData and type(trafficData) == "table" then
      for vehId, tv in pairs(trafficData) do
        if type(vehId) == "number" and type(tv) == "table" and tv.isAi then
          local isPol = (getRoleName(tv) == "police")
          if rt.highwayMode and not isPol then
            tv.enableRespawn = false
          elseif not rt.highwayMode then
            tv.enableRespawn = true
          end
          if type(tv.respawn) == "table" then
            tv.respawn.spawnValue = math.max(tonumber(tv.respawn.spawnValue) or 1.6, 1.4)
            tv.respawn.spawnDirBias = -0.9
          end
          local tr = rt.tracked[vehId]
          if tr then
            tr.lastStyleId = nil
            tr.lastTargetMps = nil
          end
        end
      end
    end
  end

  return true
end

function M.setSignalsAndLightsEnabled(enabled)
  if enabled ~= false then
    return true
  end

  if not gameplay_traffic or type(gameplay_traffic.getTrafficData) ~= "function" then
    return true
  end

  local okData, trafficData = pcall(gameplay_traffic.getTrafficData)
  if not okData or type(trafficData) ~= "table" then
    return true
  end

  for vehId, tr in pairs(rt.tracked) do
    local prevLightsMode = tr.lightsMode
    local veh = (be and type(be.getObjectByID) == "function") and be:getObjectByID(vehId) or nil
    if veh then
      if tr.laneChange or tr.hazardOn then
        queueVehLua(veh, 'electrics.stop_turn_signal(); electrics.set_warn_signal(false)')
      end
      if tr.lightsForced and prevLightsMode == "day_forced" then
        queueVehLua(veh, 'electrics.setLightsState(0)')
      end
    end
    tr.laneChange = nil
    tr.hazardOn = false
    tr.hazardHoldTimer = 0
    tr.lightsForced = false
    tr.lightsMode = "none"
    local tv = trafficData[vehId]
    if type(tv) == "table" and prevLightsMode == "day_forced" then
      tv.headlights = false
      if type(tv.queuedFuncs) == "table" then
        tv.queuedFuncs.headlights = nil
      end
    end
  end

  return true
end

local function applyPendingInitialWaveSpawns(vehIds)
  local waves = rt.pendingInitialWaveSpawns
  if type(waves) ~= "table" or #waves == 0 then
    return
  end
  if not gameplay_traffic or type(gameplay_traffic.getTrafficData) ~= "function" then
    return
  end
  local okTd, trafficData = pcall(gameplay_traffic.getTrafficData)
  if not okTd or type(trafficData) ~= "table" or next(trafficData) == nil then
    return
  end

  local dir = getDirectorExt()
  if not dir or type(dir.registerSpawnedSlot) ~= "function" or type(quatFromDir) ~= "function" then
    rt.pendingInitialWaveSpawns = nil
    return
  end

  local activeCfg = rt.lastCfg or DEFAULT_TRAFFIC_CFG
  local style = getStyleProfile(activeCfg)
  local signalsOn = (activeCfg.trafficSignalsAndLights ~= false)
  if signalsOn and not rt.envLightsValid then
    evaluateWorldLightNeeds()
  end

  -- Build ordered list of newly spawned civilian AI IDs
  local targetIds = {}
  local seen = {}
  if type(vehIds) == "table" and #vehIds > 0 then
    for i = 1, #vehIds do
      local vid = tonumber(vehIds[i])
      local tv = vid and trafficData[vid] or nil
      if vid and type(tv) == "table" and tv.isAi and not seen[vid] and getRoleName(tv) ~= "police" then
        seen[vid] = true
        targetIds[#targetIds + 1] = vid
      end
    end
  end
  if #targetIds == 0 then
    for vid, tv in pairs(trafficData) do
      if type(vid) == "number" and type(tv) == "table" and tv.isAi and not seen[vid] and getRoleName(tv) ~= "police" then
        seen[vid] = true
        targetIds[#targetIds + 1] = vid
      end
    end
  end
  if #targetIds == 0 then
    return
  end

  rt.pendingInitialWaveSpawns = nil
  local remotePlayers = isMultiplayerSession() and collectRemotePlayerExclusions() or nil
  local placedCount = 0

  for i = 1, math.min(#targetIds, #waves) do
    local vehId = targetIds[i]
    local tv = trafficData[vehId]
    local spawnInfo = waves[i]
    local veh = (be and type(be.getObjectByID) == "function") and be:getObjectByID(vehId) or nil
    if veh and tv and type(spawnInfo) == "table" and spawnInfo.pos and spawnInfo.dir then
      local posVec = toVec3OrNil(spawnInfo.pos)
      local dirVec = toVec3OrNil(spawnInfo.dir, 0, 1, 0)
      local normalVec = toVec3OrNil(spawnInfo.normal, 0, 0, 1)
      local okRot, newRot = false, nil
      if isVecFinite(posVec) and isVecFinite(dirVec) and isVecFinite(normalVec) then
        okRot, newRot = pcall(quatFromDir, dirVec, normalVec)
      end
      if okRot and isQuatFinite(newRot) and not isPosTooCloseToRemotePlayers(posVec, remotePlayers) then
        local cruiseMps = clamp(tonumber(spawnInfo.cruiseMps) or 28.0, 12.0, 52.0)
        silenceVehicleAudio(veh)
        if type(tv.role) == "table" then
          tv.role.lockAction = true
        end
        tv.alpha = 0.0
        if type(veh.setMeshAlpha) == "function" then
          pcall(veh.setMeshAlpha, veh, 0.0, "")
        end
        tv.respawnSpeed = cruiseMps
        local okResp = false
        if type(gameplay_traffic.respawnVehicle) == "function" then
          okResp = pcall(gameplay_traffic.respawnVehicle, vehId, posVec, newRot, true)
        end
        if okResp then
          if type(tv.onRefresh) == "function" then
            pcall(tv.onRefresh, tv)
          end
          tv.respawnSpeed = cruiseMps
          if rt.highwayMode then
            tv.enableRespawn = false
          end
          startVehicleFadeIn(vehId, veh, tv)
          neutralizeRoadRage(tv, veh, style, false, true)
          local okReg, regRes = pcall(dir.registerSpawnedSlot, vehId, spawnInfo, activeCfg, rt.loopBlockedPts, rt.loopGuardActive == true)
          local registeredSlot = (okReg and regRes == true)
          queueVehLua(veh, string.format(
            'if electrics then electrics.stop_turn_signal(); electrics.set_warn_signal(false); if electrics.horn then electrics.horn(false) end end; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end; if thrusters and thrusters.applyVelocity and obj then local _dv = obj:getDirectionVector(); if _dv and _dv.x == _dv.x then local _fwd = 0; if obj.getVelocity then local _vv = obj:getVelocity(); if _vv and _vv.x == _vv.x then _fwd = _vv:dot(_dv) end end; local _need = %.2f - _fwd; if _need > %.2f then _need = %.2f end; if _need > 2.0 then thrusters.applyVelocity(_dv * _need, 0.25) end end end',
            cruiseMps,
            cruiseMps,
            cruiseMps
          ))
          rt.pendingVelocityBoosts[vehId] = {
            framesLeft = 2,
            cruiseMps = cruiseMps,
            lightsArg = nil,
            slotDirected = registeredSlot,
          }
          placedCount = placedCount + 1
        else
          -- Restore mesh visibility immediately so failed initial wave placement NEVER strands a car invisible!
          tv.alpha = 1.0
          if type(veh.setMeshAlpha) == "function" then
            pcall(veh.setMeshAlpha, veh, 1.0, "")
          end
          tv.respawnSpeed = nil
        end
      end
    end
  end

  if placedCount > 0 then
    rt.hasSlotDirected = true
    logInfo(string.format("Placed %d initial highway traffic vehicles onto staggered forward wave slots.", placedCount))
  end
end

function M.spawnTraffic(cfg, remoteMpCount)
  rt.lastCfg = cfg or rt.lastCfg
  if not ensureTrafficExtension() then
    logWarn("gameplay_traffic extension unavailable.")
    return false, 0
  end

  local isMp = isMultiplayerSession()
  local isHost = isTrafficHostClient(cfg)
  if isMp and not isHost then
    -- Guests NEVER spawn local traffic; clear any stray local AI immediately
    if rt.isActive or (gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function") then
      local hasLocal = rt.isActive
      if not hasLocal and gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
        local okL, tList = pcall(gameplay_traffic.getTrafficList)
        hasLocal = (okL and type(tList) == "table" and #tList > 0)
      end
      if hasLocal then
        M.clearTraffic()
      end
    end
    M.suppressTrafficNametags()
    return false, 0
  end

  local requestedCount = math.floor(tonumber(cfg and cfg.trafficCount) or 12)
  local perf = getPerfExt()

  local remoteCount = tonumber(remoteMpCount)
  if remoteCount == nil then
    remoteCount = 0
    if type(extensions) == "table" and type(extensions.nohesi_main) == "table"
      and type(extensions.nohesi_main.getRemoteMpVehicleCount) == "function"
    then
      local okRm, rm = pcall(extensions.nohesi_main.getRemoteMpVehicleCount)
      if okRm and tonumber(rm) then
        remoteCount = math.max(0, math.floor(tonumber(rm)))
      end
    end
  else
    remoteCount = math.max(0, math.floor(remoteCount))
  end

  local effectiveCount = requestedCount
  if isMp then
    -- MP Shared Traffic Mode: strictly honor Host's trafficCount clamped to 0..16
    effectiveCount = math.floor(clamp(requestedCount, 0, C.MP_MAX_SHARED_TRAFFIC))
  elseif perf then
    if type(perf.getEffectiveTrafficCount) == "function" then
      effectiveCount = tonumber(perf.getEffectiveTrafficCount(requestedCount, remoteCount)) or requestedCount
    elseif type(perf.getEffectiveTrafficCap) == "function" then
      local cap = math.floor(tonumber(perf.getEffectiveTrafficCap(requestedCount, remoteCount)) or 0)
      local pSt = type(perf.getState) == "function" and perf.getState(false) or nil
      if type(pSt) == "table" and tonumber(pSt.localMaxTraffic) == -1 then
        effectiveCount = 0
      elseif cap > 0 then
        effectiveCount = math.min(requestedCount, cap)
      end
    end
  end
  effectiveCount = math.max(0, math.floor(effectiveCount))

  -- Cleanly support Off (localMaxTraffic == -1 / effectiveTrafficCap == 0 / trafficCount == 0) without spawning AI
  if effectiveCount <= 0 then
    if rt.isActive or (gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function") then
      local hasAny = rt.isActive
      if not hasAny and gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
        local okL, tList = pcall(gameplay_traffic.getTrafficList)
        hasAny = (okL and type(tList) == "table" and #tList > 0)
      end
      if hasAny then
        M.clearTraffic()
      end
    end
    rt.isActive = false
    rt.activeCount = 0
    logInfo(string.format("AI traffic disabled (effective=0, req=%d, remoteMP=%d, mp=%s).", requestedCount, remoteCount, tostring(isMp)))
    return true, 0
  end

  local cfgSimpleExplicitFalse = (type(cfg) == "table" and cfg.simpleTrafficVehicles == false)
  local cfgWantsSimple = not cfgSimpleExplicitFalse
  local existingSimple = false
  if type(settings) == "table" and type(settings.getValue) == "function" then
    local okSimple, curSimple = pcall(settings.getValue, "trafficSimpleVehicles")
    if okSimple and curSimple == true then
      existingSimple = true
    end
  end

  -- In MP Shared Traffic Mode, ALWAYS force simpleVehs = true so BeamMP syncs lightweight simple_traffic cars cleanly.
  local useSimple = isMp or cfgWantsSimple or existingSimple
  if not isMp and perf and type(perf.shouldUseSimpleTraffic) == "function" then
    if perf.shouldUseSimpleTraffic(cfgWantsSimple) then
      useSimple = true
    end
  end

  if perf and type(perf.ensureBackup) == "function" then
    pcall(perf.ensureBackup)
  end

  if type(settings) == "table" and type(settings.setValue) == "function" then
    if useSimple or not existingSimple then
      pcall(settings.setValue, "trafficSimpleVehicles", useSimple)
    end
    pcall(settings.setValue, "trafficEnableSwitching", false)
    -- BeamNG v0.41 gameplay/traffic.lua reads settings.getValue("enableSeatOccupants", true)
    -- to show/hide "traffic_passenger" meshes inside simple_traffic vehicles.
    pcall(settings.setValue, "enableSeatOccupants", false)
    if gameplay_traffic and type(gameplay_traffic.onSettingsChanged) == "function" then
      pcall(gameplay_traffic.onSettingsChanged)
    end
  end

  local useModern = (cfg == nil) or (cfg.modernTrafficFleet ~= false)
  local policeEnabled = (cfg and cfg.trafficPoliceEnabled == true) or false

  if policeEnabled then
    if ensurePoliceExtension() and type(gameplay_police.setPursuitVars) == "function" then
      pcall(gameplay_police.setPursuitVars, {
        strictness = 0.45,
        roadblockFrequency = 0.2,
        suspectFrequency = 0.35,
        arrestTime = 6,
        evadeTime = 40,
      })
    end
  end

  local group = nil
  local poolCount = effectiveCount
  local lowVramMode = isLowVramOrUltraPerf(perf)
  if useModern then
    group, poolCount = buildCuratedVehGroup(effectiveCount, useSimple, policeEnabled, lowVramMode)
  end

  local opts = {
    simpleVehs = useSimple,
    activeAmount = effectiveCount,
    police = (not group) and policeEnabled or false,
  }
  if group then
    opts.vehGroup = group
  end

  -- Pre-compute staggered forward highway wave transforms (255-640m ahead) BEFORE setupTraffic
  -- so initial multiSpawn spawns far ahead instead of dumping cars on top of the player!
  local preDir = getDirectorExt()
  local preInitialWaves = nil
  if preDir then
    ensureDirectorGraph(preDir)
    refreshLoopGuardState()
    if type(preDir.findInitialWaveSpawns) == "function"
      and be and type(be.getPlayerVehicleID) == "function"
      and type(map) == "table" and type(map.objects) == "table"
    then
      local pId = be:getPlayerVehicleID(0)
      local pObj = (pId and pId >= 0) and map.objects[pId] or nil
      if pObj and pObj.pos then
        local px0, py0, pz0 = extractVecXYZ(pObj.pos)
        local pvx0, pvy0, pvz0 = extractVecXYZ(pObj.vel)
        local pSpd0 = pvx0 and math.sqrt(pvx0 * pvx0 + pvy0 * pvy0 + pvz0 * pvz0) or 0
        local pFx0, pFy0, pFz0 = 0, 1, 0
        if pvx0 and pSpd0 > 1.5 then
          pFx0, pFy0, pFz0 = pvx0 / pSpd0, pvy0 / pSpd0, pvz0 / pSpd0
        elseif pObj.dirVec then
          pFx0, pFy0, pFz0 = normalize3D(tonumber(pObj.dirVec.x) or 0, tonumber(pObj.dirVec.y) or 1, tonumber(pObj.dirVec.z) or 0)
        end
        local wSnap = rt.wavePlayerSnap
        wSnap.x, wSnap.y, wSnap.z = px0, py0, pz0
        wSnap.fx, wSnap.fy, wSnap.fz = pFx0, pFy0, pFz0
        wSnap.speedMps = pSpd0
        local remList = isMp and collectRemotePlayerExclusions() or nil
        local okW, waves = pcall(
          preDir.findInitialWaveSpawns,
          wSnap,
          effectiveCount,
          cfg or rt.lastCfg or DEFAULT_TRAFFIC_CFG,
          rt.loopBlockedPts,
          rt.loopGuardActive == true,
          remList
        )
        if okW and type(waves) == "table" and #waves > 0 then
          preInitialWaves = waves
          local anchor = waves[1]
          if anchor and anchor.pos and anchor.dir and type(quatFromDir) == "function" then
            local aPos = toVec3OrNil(anchor.pos)
            local aDir = toVec3OrNil(anchor.dir, 0, 1, 0)
            local aNorm = toVec3OrNil(anchor.normal, 0, 0, 1)
            local okR, aRot = false, nil
            if isVecFinite(aPos) and isVecFinite(aDir) and isVecFinite(aNorm) then
              okR, aRot = pcall(quatFromDir, aDir, aNorm)
            end
            if okR and isQuatFinite(aRot) then
              opts.pos = aPos
              opts.dir = aDir
              opts.rot = aRot
            end
          end
        end
      end
    end
  end

  -- Save Host's active player vehicle so setupTraffic never steals camera/control focus
  local savedHostVehId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  if isMp and isHost then
    -- UNINSTALL BeamMP traffic filter so Host's simple_traffic cars sync natively to ALL guests!
    uninstallBeamMPTrafficFilter()
  else
    installBeamMPTrafficFilter()
  end

  resetTracking(true)
  clearDirectorSlots()
  rt.pendingInitialWaveSpawns = preInitialWaves
  rt.savedHostPlayerVehId = (type(savedHostVehId) == "number" and savedHostVehId >= 0) and savedHostVehId or -1
  -- Keep isSpawningTraffic active across BeamNG's 1-2s async multiSpawn window for focus & tagging
  rt.isSpawningTraffic = true
  rt.spawnGuardTimer = C.SPAWN_SYNC_GUARD_SEC
  local ok, res = pcall(gameplay_traffic.setupTraffic, poolCount, opts)
  if not ok or res == false then
    rt.pendingInitialWaveSpawns = nil
    rt.isSpawningTraffic = false
    rt.spawnGuardTimer = 0
    rt.savedHostPlayerVehId = -1
    logWarn("gameplay_traffic.setupTraffic failed: " .. tostring(res))
    return false, 0
  end

  restoreHostPlayerVehicleFocus()
  if isMp then
    M.suppressTrafficNametags()
    rt.nametagQuickRecheck = 0.2
  end

  local dir = getDirectorExt()
  if dir then
    ensureDirectorGraph(dir)
    if be and type(be.getPlayerVehicleID) == "function" and type(map) == "table" and type(map.objects) == "table" then
      local pId = be:getPlayerVehicleID(0)
      local pObj = pId and pId >= 0 and map.objects[pId] or nil
      if pObj and pObj.pos then
        local px, py, pz = extractVecXYZ(pObj.pos)
        local dx, dy, dz = 0, 1, 0
        if pObj.dirVec then
          dx, dy, dz = normalize3D(tonumber(pObj.dirVec.x) or 0, tonumber(pObj.dirVec.y) or 1, tonumber(pObj.dirVec.z) or 0)
        end
        updateHighwayModeState(dir, px, py, pz, dx, dy, dz, 0, nil)
      end
    end
  end

  M.applyTrafficVars(cfg)
  rt.varsNeedReapply = true

  rt.isActive = true
  rt.activeCount = effectiveCount

  local style = getStyleProfile(cfg)
  logInfo(string.format(
    "Spawned NoHesi v6.4.1 traffic: active=%d, pool=%d (req=%d, mp=%s, host=%s, remoteMP=%d, lowVram=%s), style=%s, modern=%s, police=%s, simple=%s, director=%s",
    effectiveCount,
    poolCount,
    requestedCount,
    tostring(isMp),
    tostring(isHost),
    remoteCount,
    tostring(lowVramMode),
    style.id,
    tostring(group ~= nil),
    tostring(policeEnabled),
    tostring(useSimple),
    tostring(dir ~= nil)
  ))
  return true, effectiveCount
end

function M.clearTraffic()
  clearDirectorSlots()
  setStockRespawnMode(false, nil)
  rt.isActive = false
  rt.activeCount = 0
  rt.varsNeedReapply = false

  -- Silence any stuck horns/sirens & disable VLua traffic controller on AI vehicles before deleting
  if gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" and be and type(be.getObjectByID) == "function" then
    local okList, tList = pcall(gameplay_traffic.getTrafficList)
    if okList and type(tList) == "table" then
      for i = 1, #tList do
        local vid = tonumber(tList[i])
        if vid then
          local okObj, veh = pcall(be.getObjectByID, be, vid)
          if okObj and veh then
            silenceVehicleAudio(veh)
            disableTrafficCtrl(veh, false)
          end
        end
      end
    end
  end

  local deletedOk = false
  if gameplay_traffic and type(gameplay_traffic.deleteVehicles) == "function" then
    local ok, err = pcall(gameplay_traffic.deleteVehicles)
    if not ok then
      logWarn("gameplay_traffic.deleteVehicles failed: " .. tostring(err))
    else
      deletedOk = true
      logInfo("Cleared NoHesi v6.4.1 AI traffic.")
    end
  end

  resetTracking(true)
  rt.pendingInitialWaveSpawns = nil
  rt.isSpawningTraffic = false
  rt.spawnGuardTimer = 0
  rt.savedHostPlayerVehId = -1
  rt.localAiVehIds = {}
  return deletedOk
end

-- 20 Hz normal / 10 Hz low-FPS Highway Slot Traffic Director driver
-- stepAccum gate runs FIRST so non-tick frames exit in O(1) without iterating vehicles.
function M.onUpdate(dtReal, dtSim)
  local realDt = (type(dtReal) == "number" and dtReal > 0) and math.min(dtReal, 0.25)
    or ((type(dtSim) == "number" and dtSim > 0) and math.min(dtSim, 0.25) or 0)

  local isMp = isMultiplayerSession()
  local isHost = isTrafficHostClient(rt.lastCfg)

  -- Periodic nametag suppression in MP (runs on BOTH Host & Guests, even when paused!)
  if isMp and realDt > 0 then
    if rt.nametagQuickRecheck > 0 then
      rt.nametagQuickRecheck = rt.nametagQuickRecheck - realDt
      if rt.nametagQuickRecheck <= 0 then
        rt.nametagQuickRecheck = 0
        M.suppressTrafficNametags()
      end
    end
    rt.nametagAccum = (rt.nametagAccum or 0) + realDt
    if rt.nametagAccum >= C.NAMETAG_SUPPRESS_INTERVAL_SEC then
      rt.nametagAccum = 0
      M.suppressTrafficNametags()
    end
  end

  -- Guests NEVER run local AI traffic or slot director; purge any accidental local AI immediately
  if isMp and not isHost then
    if rt.isActive then
      M.clearTraffic()
    end
    return
  end

  -- 4.0s failsafe timer for async traffic spawn window (ticks even if paused)
  if rt.isSpawningTraffic then
    restoreHostPlayerVehicleFocus()
    rt.spawnGuardTimer = (rt.spawnGuardTimer or 0) - realDt
    if rt.spawnGuardTimer <= 0 then
      tagActiveTrafficVehicles()
      restoreHostPlayerVehicleFocus()
      rt.savedHostPlayerVehId = -1
      rt.isSpawningTraffic = false
      rt.spawnGuardTimer = 0
      if isMp then
        M.suppressTrafficNametags()
      end
    end
  end

  if type(dtSim) ~= "number" or dtSim <= 0 then
    return
  end

  -- Step smooth 0 -> 1 alpha fade-ins & 2-frame post-reset velocity/ctrl boosts at full GFX frame rate
  stepVehicleFadeIns(dtSim)
  stepPendingVelocityBoosts()

  rt.dirStepAccum = rt.dirStepAccum + dtSim
  if rt.dirStepAccum < rt.dirStepInterval then
    return
  end
  local stepDt = rt.dirStepAccum
  rt.dirStepAccum = 0

  -- Always keep highway director target cadence >= 20 Hz (never drop to 10 Hz even on low-FPS/ultra_fps!)
  rt.dirStepInterval = C.DIRECTOR_STEP_NORMAL_SEC

  local dir = getDirectorExt()
  if not dir or type(dir.stepDirector) ~= "function" then
    return
  end

  if not gameplay_traffic or type(gameplay_traffic.getTrafficData) ~= "function" then
    return
  end

  if type(gameplay_traffic.getState) == "function" then
    local okSt, gState = pcall(gameplay_traffic.getState)
    if okSt and gState ~= "on" and not rt.isActive then
      return
    end
  elseif not rt.isActive then
    return
  end

  local okData, trafficData = pcall(gameplay_traffic.getTrafficData)
  if not okData or type(trafficData) ~= "table" then
    return
  end

  local mapObjs = (type(map) == "table" and type(map.objects) == "table") and map.objects or nil
  if not mapObjs then
    return
  end

  if not rt.dirGraphEnsured then
    ensureDirectorGraph(dir)
  end
  if not rt.loopGuardInitialized then
    refreshLoopGuardState()
  end

  -- Build reusable playerSnap ({ x, y, z, fx, fy, fz, speedMps })
  local playerSnap = nil
  local playerId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
  local pObj = (playerId and playerId >= 0) and mapObjs[playerId] or nil
  if pObj and pObj.pos then
    local px, py, pz = extractVecXYZ(pObj.pos)
    local pvx, pvy, pvz = extractVecXYZ(pObj.vel)
    local pSpd = 0
    if pvx then
      pSpd = math.sqrt(pvx * pvx + pvy * pvy + pvz * pvz)
    end
    local pFx, pFy, pFz = 0, 1, 0
    if pvx and pSpd > 1.5 then
      pFx, pFy, pFz = pvx / pSpd, pvy / pSpd, pvz / pSpd
    elseif pObj.dirVec then
      pFx, pFy, pFz = normalize3D(tonumber(pObj.dirVec.x) or 0, tonumber(pObj.dirVec.y) or 1, tonumber(pObj.dirVec.z) or 0)
    end
    playerSnap = rt.dirPlayerSnap
    playerSnap.x = px
    playerSnap.y = py
    playerSnap.z = pz
    playerSnap.fx = pFx
    playerSnap.fy = pFy
    playerSnap.fz = pFz
    playerSnap.speedMps = pSpd
  elseif core_camera and type(core_camera.getPosition) == "function" and type(core_camera.getForward) == "function" then
    local okP, cp = pcall(core_camera.getPosition)
    local okF, cf = pcall(core_camera.getForward)
    if okP and cp and okF and cf then
      local pFx, pFy, pFz = normalize3D(tonumber(cf.x) or 0, tonumber(cf.y) or 1, tonumber(cf.z) or 0)
      playerSnap = rt.dirPlayerSnap
      playerSnap.x = tonumber(cp.x) or 0
      playerSnap.y = tonumber(cp.y) or 0
      playerSnap.z = tonumber(cp.z) or 0
      playerSnap.fx = pFx
      playerSnap.fy = pFy
      playerSnap.fz = pFz
      playerSnap.speedMps = 0
    end
  end

  -- Build reusable aiList ({ id, obj, x, y, z, fx, fy, fz, vx, vy, speedMps, isPolice, damage })
  local aiList = rt.dirAiList
  local aiPool = rt.dirAiPool
  local n = 0
  local activeCfg = rt.lastCfg or DEFAULT_TRAFFIC_CFG
  local style = getStyleProfile(activeCfg)
  local baseMps = math.max(8.0, (tonumber(activeCfg.trafficSpeedKmh) or 110) / 3.6)
  local varianceOn = (activeCfg.smartTrafficVariance ~= false)
  local isRHD = nil

  for vehId, tv in pairs(trafficData) do
    if type(vehId) == "number" and type(tv) == "table" and tv.isAi and tv.state ~= "reset" then
      local veh = (be and type(be.getObjectByID) == "function") and be:getObjectByID(vehId) or nil
      if veh ~= nil then
        local isObjActive = true
        if be and type(be.getObjectActive) == "function" then
          local okAct, act = pcall(be.getObjectActive, be, vehId)
          if okAct and act == false then
            isObjActive = false
          end
        end
        if isObjActive then
          local mObj = mapObjs[vehId]
          if mObj and mObj.pos then
            local ax, ay, az = extractVecXYZ(mObj.pos)
            local avx, avy, avz = extractVecXYZ(mObj.vel)
            local spd = getObjSpeedMps(mObj)
            local fx, fy, fz = 0, 1, 0
            if mObj.dirVec then
              fx, fy, fz = normalize3D(tonumber(mObj.dirVec.x) or 0, tonumber(mObj.dirVec.y) or 1, tonumber(mObj.dirVec.z) or 0)
            elseif avx and spd > 1.0 then
              fx, fy, fz = avx / spd, avy / spd, avz / spd
            end
            local isPolice = (getRoleName(tv) == "police")
            local dmg = math.max(tonumber(mObj.damage) or 0, tonumber(tv.damage) or 0)

            -- Frame-1 respawnCount / slot-exit re-apply for fallback/non-slot-directed vehicles (zero 80 km/h gap!)
            local tr = rt.tracked[vehId]
            local tvRespawn = tonumber(tv.respawnCount) or 0
            if tr then
              local slotDirNow = (not isPolice) and isVehicleSlotDirected(dir, vehId)
              local exitedSlot = (tr.wasSlotDirected == true and not slotDirNow)
              if tr.respawnCount ~= tvRespawn or tr.needsReapplyAfterUnlock or exitedSlot then
                if not slotDirNow then
                  if isRHD == nil then
                    isRHD = isMapRightHandDrive()
                  end
                  local lInfo = analyzeVehicleLane(tv, isRHD)
                  initTrackedVehicle(vehId, tv, veh, style, isPolice, spd, lInfo, baseMps, varianceOn, false)
                else
                  tr.respawnCount = tvRespawn
                  tr.needsReapplyAfterUnlock = false
                  tr.wasSlotDirected = true
                end
              else
                tr.wasSlotDirected = slotDirNow
              end
            end

            if isPolice then
              releaseDirectorSlot(dir, vehId)
            end

            n = n + 1
            local entry = aiPool[n]
            if not entry then
              entry = {}
              aiPool[n] = entry
            end
            entry.id = vehId
            entry.obj = veh
            entry.x = ax
            entry.y = ay
            entry.z = az
            entry.fx = fx
            entry.fy = fy
            entry.fz = fz
            entry.vx = avx or 0
            entry.vy = avy or 0
            entry.speedMps = spd
            entry.isPolice = isPolice
            entry.damage = dmg
            aiList[n] = entry
          end
        end
      end
    end
  end

  for k = n + 1, #aiList do
    aiList[k] = nil
  end

  if n == 0 then
    rt.hasSlotDirected = false
    return
  end

  local okStep, stats = pcall(
    dir.stepDirector,
    dtReal,
    stepDt,
    activeCfg,
    playerSnap,
    aiList,
    rt.loopBlockedPts,
    rt.loopGuardActive == true
  )
  if okStep and type(stats) == "table" and type(stats.slotDirectedCount) == "number" then
    rt.hasSlotDirected = (stats.slotDirectedCount > 0)
  end
end

function M.update(dtSim, cfg, playerPos, playerDir, playerVel)
  if type(dtSim) ~= "number" or dtSim <= 0 then
    return
  end

  local isMp = isMultiplayerSession()
  if isMp and not isTrafficHostClient(cfg) then
    if rt.isActive then
      M.clearTraffic()
    end
    return
  end

  rt.lastCfg = cfg or rt.lastCfg
  rt.simClock = rt.simClock + dtSim
  rt.fastAccum = rt.fastAccum + dtSim
  rt.slowAccum = rt.slowAccum + dtSim

  if rt.fastAccum < C.FAST_INTERVAL_SEC then
    return
  end

  local fastDt = rt.fastAccum
  rt.fastAccum = 0

  local doSlow = (rt.slowAccum >= C.SLOW_INTERVAL_SEC)
  if doSlow then
    rt.slowAccum = 0
  end

  if not gameplay_traffic or type(gameplay_traffic.getTrafficData) ~= "function" then
    return
  end

  local okData, trafficData = pcall(gameplay_traffic.getTrafficData)
  if not okData or type(trafficData) ~= "table" then
    return
  end

  local dir = getDirectorExt()
  if dir and not rt.dirGraphEnsured then
    ensureDirectorGraph(dir)
  end

  local mapObjs = (type(map) == "table" and type(map.objects) == "table") and map.objects or nil
  local activeCfg = cfg or rt.lastCfg or DEFAULT_TRAFFIC_CFG
  local style = getStyleProfile(activeCfg)
  local baseMps = math.max(8.0, (tonumber(activeCfg.trafficSpeedKmh) or 110) / 3.6)
  local varianceOn = (activeCfg.smartTrafficVariance ~= false)
  local recycleOn = (activeCfg.smartTrafficRecycle ~= false)
  local signalsOn = (activeCfg.trafficSignalsAndLights ~= false)
  local isRHD = isMapRightHandDrive()

  -- Player velocity & forward/right frame for highway check, corridor lock, & wave recycling
  local px, py, pz = extractVecXYZ(playerPos)
  local pvx, pvy, pvz = extractVecXYZ(playerVel)
  local playerSpeed = 0
  if pvx then
    playerSpeed = math.sqrt(pvx * pvx + pvy * pvy + pvz * pvz)
  end

  local pDirX, pDirY = 0, 1
  local pFx, pFy, pFz = 0, 1, 0
  if pvx and playerSpeed > 1.5 then
    pDirX, pDirY = normalize2D(pvx, pvy)
    pFx, pFy, pFz = pvx / playerSpeed, pvy / playerSpeed, pvz / playerSpeed
  elseif playerDir then
    pDirX, pDirY = normalize2D(tonumber(playerDir.x) or 0, tonumber(playerDir.y) or 1)
    pFx, pFy, pFz = normalize3D(tonumber(playerDir.x) or 0, tonumber(playerDir.y) or 1, tonumber(playerDir.z) or 0)
  end
  local pRightX, pRightY = pDirY, -pDirX -- horizontal dirVec x (0, 0, 1)
  local playerVelDir = rt.scratchPlayerVelDir
  playerVelDir.x = pDirX
  playerVelDir.y = pDirY

  -- Detect one-way highway mode & toggle BeamNG's competing auto-respawner cleanly
  local highwayMode = updateHighwayModeState(dir, px, py, pz, pFx, pFy, pFz, fastDt, trafficData)

  local perf = getPerfExt()
  local recycleFactor = 1.0
  local boostTier = 0
  local isUltraPerf = false
  if perf then
    if type(perf.getRecycleFactor) == "function" then
      recycleFactor = tonumber(perf.getRecycleFactor()) or 1.0
    end
    if type(perf.getState) == "function" then
      local okPs, ps = pcall(perf.getState, false)
      if okPs and type(ps) == "table" then
        boostTier = tonumber(ps.boostTier) or 0
        isUltraPerf = (ps.resolvedProfile == "ultra_fps")
      end
    end
  end
  local maxDist = math.max(320.0, C.BASE_MAX_DIST_M * clamp(recycleFactor, 0.85, 1.0))
  local maxDistSq = maxDist * maxDist
  -- Fix Ultra FPS Recycle Paradox: keep highway behindThresh strictly in -65m..-85m (never -26.4m!)
  local highwayBehindM = clamp(
    C.HIGHWAY_BEHIND_DIST_M * clamp(recycleFactor, 0.85, 1.15),
    C.HIGHWAY_BEHIND_MIN_M,
    C.HIGHWAY_BEHIND_MAX_M
  )
  local behindThresh = highwayMode
    and (-highwayBehindM)
    or (-math.max(80.0, C.BASE_BEHIND_DIST_M * clamp(recycleFactor, 0.75, 1.0)))
  local recycleCooldownSec = highwayMode and C.HIGHWAY_RECYCLE_COOLDOWN_SEC or C.RECYCLE_COOLDOWN_SEC
  local maxRecycles = (highwayMode and boostTier < 2 and not isUltraPerf)
    and C.HIGHWAY_MAX_RECYCLES_PER_TICK
    or 1

  -- Collect all remote real MP players for anti-spawn-on-friend exclusion (>= 45m radius)
  local remotePlayers, remotePlayerCount = nil, 0
  if isMp then
    remotePlayers, remotePlayerCount = collectRemotePlayerExclusions()
  end

  -- Snapshot active AI traffic once for O(N) clearance, wave spacing, and lane checks
  local aiSnap = {}
  local activeVehicles = {}
  local seenIds = {}
  local aiCount = 0
  local waveAiSnapshots = rt.waveAiSnapshots
  local waveAiPool = rt.waveAiSnapPool
  local waveCount = 0
  local slotDirectedAny = false

  for vehId, tv in pairs(trafficData) do
    if type(vehId) == "number" and type(tv) == "table" and tv.isAi then
      local veh = (be and type(be.getObjectByID) == "function") and be:getObjectByID(vehId) or nil
      if veh ~= nil then
        seenIds[vehId] = true
        rt.localAiVehIds[vehId] = true
        aiCount = aiCount + 1

        local isObjActive = true
        if be and type(be.getObjectActive) == "function" then
          local okAct, act = pcall(be.getObjectActive, be, vehId)
          if okAct and act == false then
            isObjActive = false
          end
        end

        if isObjActive and tv.state ~= "reset" then
          local obj = mapObjs and mapObjs[vehId] or nil
          if obj and obj.pos then
            local ax, ay, az = extractVecXYZ(obj.pos)
            local avx, avy, avz = extractVecXYZ(obj.vel)
            local spd = getObjSpeedMps(obj)
            local dX, dY = 0, 1
            if obj.dirVec then
              dX, dY = normalize2D(tonumber(obj.dirVec.x) or 0, tonumber(obj.dirVec.y) or 1)
            elseif avx and spd > 1.0 then
              dX, dY = normalize2D(avx, avy)
            end
            local laneInfo = analyzeVehicleLane(tv, isRHD)
            local roleName = getRoleName(tv)
            local isPolice = (roleName == "police")
            local dmg = math.max(tonumber(obj.damage) or 0, tonumber(tv.damage) or 0)
            local slotDirected = (not isPolice) and isVehicleSlotDirected(dir, vehId)
            if slotDirected then
              slotDirectedAny = true
            elseif isPolice then
              releaseDirectorSlot(dir, vehId)
            end

            if highwayMode and not isPolice then
              tv.enableRespawn = false
            end

            aiSnap[vehId] = {
              px = ax, py = ay, pz = az,
              vx = avx or 0, vy = avy or 0, vz = avz or 0,
              dirX = dX, dirY = dY,
              rightX = dY, rightY = -dX,
              speed = spd,
              damage = dmg,
              laneInfo = laneInfo,
              isPolice = isPolice,
              slotDirected = slotDirected,
            }
            activeVehicles[#activeVehicles + 1] = {
              id = vehId,
              tv = tv,
              veh = veh,
              obj = obj,
              snap = aiSnap[vehId],
            }

            waveCount = waveCount + 1
            local ws = waveAiPool[waveCount]
            if not ws then
              ws = {}
              waveAiPool[waveCount] = ws
            end
            ws.id = vehId
            ws.x = ax
            ws.y = ay
            ws.z = az
            ws.fx = dX
            ws.fy = dY
            ws.speedMps = spd
            waveAiSnapshots[waveCount] = ws
          end
        end
      end
    end
  end

  for k = waveCount + 1, #waveAiSnapshots do
    waveAiSnapshots[k] = nil
  end
  rt.hasSlotDirected = slotDirectedAny

  -- Re-apply traffic vars once the async-spawned traffic list actually populates
  if rt.varsNeedReapply and aiCount > 0 then
    rt.varsNeedReapply = false
    M.applyTrafficVars(activeCfg)
  end

  local envIsNight, envIsDuskOrDawn, envIsRainOrFog = rt.envIsNight, rt.envIsDuskOrDawn, rt.envIsRainOrFog
  if signalsOn and (doSlow or not rt.envLightsValid) then
    envIsNight, envIsDuskOrDawn, envIsRainOrFog = evaluateWorldLightNeeds()
  end

  -- C1 Infinite Loop AI containment guard (~1.33 Hz, zero per-frame allocations)
  rt.loopGuardTick = (rt.loopGuardTick + 1) % C.C1_LOOP_GUARD_TICKS
  local loopGuardCheckNow = false
  if rt.loopGuardTick == 0 or not rt.loopGuardInitialized then
    refreshLoopGuardState()
    if rt.loopGuardActive then
      loopGuardCheckNow = true
    end
  end
  local loopGuardActive = loopGuardCheckNow
  local loopBlockedPts = rt.loopBlockedPts

  -- Track top-K recycle candidates (up to 2 staggered per tick on highway, 1 on city)
  local recycleCandidates = rt.recycleCandidates
  for k = 1, #recycleCandidates do
    recycleCandidates[k] = nil
  end
  local candCount = 0

  local function considerRecycle(vehId, tv, isPolice, prio)
    local lastRec = rt.recycleCooldowns[vehId]
    if lastRec and (rt.simClock - lastRec) < recycleCooldownSec then
      return false
    end
    -- Insert into small sorted candidate list of size <= maxRecycles
    local insertIdx = nil
    for cIdx = 1, candCount do
      if prio > recycleCandidates[cIdx].priority then
        insertIdx = cIdx
        break
      end
    end
    if not insertIdx then
      if candCount < maxRecycles then
        candCount = candCount + 1
        recycleCandidates[candCount] = { vehId = vehId, tv = tv, isPolice = isPolice, priority = prio }
        return true
      end
      return false
    end
    local newCount = math.min(maxRecycles, candCount + 1)
    for shift = newCount, insertIdx + 1, -1 do
      recycleCandidates[shift] = recycleCandidates[shift - 1]
    end
    recycleCandidates[insertIdx] = { vehId = vehId, tv = tv, isPolice = isPolice, priority = prio }
    candCount = newCount
    return true
  end

  -- ==========================================================================
  -- Per-Vehicle Supervisor Pass (0.25s Fast + 1.5s Slow)
  -- ==========================================================================
  for i = 1, #activeVehicles do
    local item = activeVehicles[i]
    local vehId = item.id
    local tv = item.tv
    local veh = item.veh
    local obj = item.obj
    local snap = item.snap
    local laneInfo = snap.laneInfo
    local isPolice = snap.isPolice
    local slotDirected = snap.slotDirected
    local policePursuit = isPoliceActivePursuit(tv, isPolice)

    -- 1. First sight, post-respawn, or slot-exit initialization (immediate NoHesi params/speed re-apply!)
    local tr = rt.tracked[vehId]
    local tvRespawn = tonumber(tv.respawnCount) or 0
    local exitedSlot = (tr ~= nil and tr.wasSlotDirected == true and not slotDirected)
    if not tr or tr.respawnCount ~= tvRespawn or tr.needsReapplyAfterUnlock or exitedSlot then
      tr = initTrackedVehicle(vehId, tv, veh, style, isPolice, snap.speed, laneInfo, baseMps, varianceOn, slotDirected)
    else
      tr.wasSlotDirected = slotDirected
      neutralizeRoadRage(tv, veh, style, isPolice, slotDirected)
    end

    local prevSpeed = tr.lastSpeed or snap.speed
    local decel = (prevSpeed - snap.speed) / math.max(0.05, fastDt)
    tr.lastSpeed = snap.speed

    -- Relative geometry to player
    local longDist = 0
    local latDist = 0
    local absLat = 999
    local closingSpeed = 0
    local distSq = 0
    local dist2d = 0
    local verticalGap = 0
    local headingDotPlayer = 1.0

    if px then
      local rx = snap.px - px
      local ry = snap.py - py
      local rz = snap.pz - pz
      verticalGap = math.abs(rz)
      local dist2dSq = rx * rx + ry * ry
      dist2d = math.sqrt(dist2dSq)
      distSq = dist2dSq + rz * rz
      longDist = rx * pDirX + ry * pDirY
      latDist = rx * pRightX + ry * pRightY
      absLat = math.abs(latDist)
      local aiAlongPlayer = snap.vx * pDirX + snap.vy * pDirY
      closingSpeed = playerSpeed - aiAlongPlayer
      headingDotPlayer = snap.dirX * pDirX + snap.dirY * pDirY
    end

    -- 2. Predictive Anti-Ramming Corridor Lock (0.25s, fallback traffic ONLY — Slot Director handles its own!)
    if not slotDirected then
      local playerThreat = (px ~= nil)
        and (verticalGap < 8.0)
        and (longDist >= C.CORRIDOR_MIN_LONG_M)
        and (longDist <= C.CORRIDOR_MAX_LONG_M)
        and (closingSpeed > C.CORRIDOR_CLOSING_MPS)

      if playerThreat then
        local projGap = longDist - (closingSpeed * 2.5)
        if tr.laneChange then
          local towardPlayer = (latDist > 0 and tr.laneChange.dir == -1) or (latDist < 0 and tr.laneChange.dir == 1)
          if towardPlayer or absLat < 7.5 then
            queueVehLua(veh, 'electrics.stop_turn_signal()')
            tr.laneChange = nil
            tr.laneChangeCooldown = 3.5
          end
        end

        local wantLock = (absLat >= C.CORRIDOR_ADJ_MIN_LAT_M and absLat <= C.CORRIDOR_ADJ_MAX_LAT_M)
          or (absLat < 2.2 and headingDotPlayer < 0.95 and headingDotPlayer > 0.2 and projGap < 35.0)

        if wantLock and not tr.corridorLocked and not policePursuit then
          tr.corridorLocked = true
          queueVehLua(veh, string.format('ai.setParameters({ awarenessForceCoef = %.3f })', C.CORRIDOR_LOCK_AWARENESS))
        end
      elseif tr.corridorLocked then
        tr.corridorLocked = false
        queueVehLua(veh, string.format('ai.setParameters({ awarenessForceCoef = %.3f })', style.awareness))
      end
    else
      tr.corridorLocked = false
      tr.laneChange = nil
    end

    -- 3. Signaled Intentional Lane-Change State Machine (0.25s, fallback traffic ONLY!)
    tr.laneChangeCooldown = math.max(0, (tr.laneChangeCooldown or 0) - fastDt)
    if (not slotDirected) and tr.laneChange then
      tr.laneChange.timer = tr.laneChange.timer - fastDt

      if tr.laneChange.phase == "blink" then
        local abort = (not signalsOn)
          or tr.corridorLocked
          or policePursuit
          or (snap.speed < 12.0)
          or (snap.damage > C.HAZARD_DAMAGE_THRESHOLD)
          or laneInfo.atStopSignal
          or (not isTargetLaneClear(vehId, tr.laneChange.dir, laneInfo.laneWidth, aiSnap, playerPos, playerVelDir, playerSpeed))

        if abort then
          queueVehLua(veh, 'electrics.stop_turn_signal()')
          tr.laneChange = nil
          tr.laneChangeCooldown = 3.5
        elseif tr.laneChange.timer <= 0 then
          local lcDist = clamp(snap.speed * 2.2, 30.0, 75.0)
          queueVehLua(veh, string.format('ai.laneChange(nil, %.2f, %.2f)', lcDist, tr.laneChange.targetDisp))
          tr.laneChange.phase = "completing"
          tr.laneChange.timer = C.LANE_CHANGE_FINISH_SEC
        end
      elseif tr.laneChange.phase == "completing" then
        if tr.laneChange.timer <= 0 or not signalsOn then
          queueVehLua(veh, 'electrics.stop_turn_signal()')
          tr.laneChange = nil
          tr.laneChangeCooldown = 6.0 + math.random() * 6.0
        end
      end
    end

    -- 4. 4 Piscas / Hazard Lights (0.25s, STRICT BOOLEAN electrics.set_warn_signal!)
    local hardBrake = (decel > C.HAZARD_HARD_DECEL_MPS2 and prevSpeed > C.HAZARD_PREV_SPEED_MPS)
    local stoppedHighway = (snap.speed < C.HAZARD_STOP_SPEED_MPS and (highwayMode or laneInfo.isHighway) and not laneInfo.atStopSignal)
    local damagedWarn = (snap.damage > C.HAZARD_DAMAGE_THRESHOLD)
    local wantHazard = signalsOn and (hardBrake or stoppedHighway or damagedWarn)

    tr.hazardHoldTimer = math.max(0, (tr.hazardHoldTimer or 0) - fastDt)
    if wantHazard then
      tr.hazardHoldTimer = math.max(tr.hazardHoldTimer, C.HAZARD_HOLD_SEC)
      if not tr.hazardOn then
        tr.hazardOn = true
        queueVehLua(veh, 'electrics.set_warn_signal(true)')
      end
    elseif tr.hazardOn then
      if (not signalsOn) or (tr.hazardHoldTimer <= 0 and snap.speed > C.HAZARD_CLEAR_SPEED_MPS and snap.damage <= C.HAZARD_DAMAGE_THRESHOLD) then
        tr.hazardOn = false
        tr.hazardHoldTimer = 0
        queueVehLua(veh, 'electrics.set_warn_signal(false)')
      end
    end

    -- 4b. Distance- & Direction-Culled AI Headlights (state-change gated on 0.25s pass)
    -- Keep headlights ON within 220m ahead at night/dusk/rain/fog; cull > 220m away or behind player!
    if signalsOn then
      local inHeadlightWindow = (px == nil) or (longDist >= C.HEADLIGHT_BEHIND_MARGIN_M and dist2d <= C.HEADLIGHT_CULL_DIST_M)
      local needDayForced = (not envIsNight) and (envIsDuskOrDawn or envIsRainOrFog)

      if envIsNight and inHeadlightWindow then
        if tr.lightsMode ~= "night" or not tv.headlights then
          queueVehLua(veh, 'electrics.setLightsState(1)')
          tv.headlights = true
          tr.lightsForced = true
          tr.lightsMode = "night"
        end
      elseif needDayForced and inHeadlightWindow then
        if tr.lightsMode ~= "day_forced" then
          if type(tv.queuedFuncs) == "table" then
            tv.queuedFuncs.headlights = nil
          end
          queueVehLua(veh, 'electrics.setLightsState(1)')
          tv.headlights = false
          tr.lightsForced = true
          tr.lightsMode = "day_forced"
        end
      else
        if type(tv.queuedFuncs) == "table" and tv.queuedFuncs.headlights ~= nil then
          tv.queuedFuncs.headlights = nil
        end
        if tr.lightsMode ~= "day_off" or tr.lightsForced or tv.headlights then
          queueVehLua(veh, 'electrics.setLightsState(0)')
          tv.headlights = false
          tr.lightsForced = false
          tr.lightsMode = "day_off"
        end
      end
    end

    -- 5. Loop Guard + Fast Crash / Stall / Wrong-Deck / Highway Behind-Wave Recycling (0.25s)
    local queuedForRecycle = false
    if loopGuardActive and type(loopBlockedPts) == "table" and #loopBlockedPts > 0 then
      local outOfLoop = false
      local hvX, hvY = snap.dirX, snap.dirY
      local hSpdSq = snap.vx * snap.vx + snap.vy * snap.vy
      if hSpdSq > 2.25 then
        local invHSpd = 1.0 / math.sqrt(hSpdSq)
        hvX = snap.vx * invHSpd
        hvY = snap.vy * invHSpd
      end
      local aabbLim = C.C1_LOOP_BARRIER_AABB_M
      for bIdx = 1, #loopBlockedPts do
        local bp = loopBlockedPts[bIdx]
        if type(bp) == "table" and type(bp.x) == "number" and type(bp.y) == "number" then
          local dx = snap.px - bp.x
          local dy = snap.py - bp.y
          if math.abs(dx) <= aabbLim and math.abs(dy) <= aabbLim then
            local dz = (type(bp.z) == "number") and math.abs(snap.pz - bp.z) or 0
            if dz < C.C1_LOOP_BARRIER_Z_TOL_M then
              local inBox = false
              if type(bp.hx) == "number" and type(bp.hy) == "number" and type(bp.width) == "number" and bp.width > 0 then
                local fwd = dx * bp.hx + dy * bp.hy
                local lat = dx * bp.hy - dy * bp.hx
                inBox = (fwd >= C.C1_LOOP_BARRIER_FWD_MIN_M and fwd <= C.C1_LOOP_BARRIER_FWD_MAX_M)
                  and (math.abs(lat) <= (bp.width * 0.5) + C.C1_LOOP_BARRIER_LAT_MARGIN_M)
              else
                local r = tonumber(bp.radius) or C.C1_LOOP_BARRIER_RADIUS_M
                inBox = (dx * dx + dy * dy) <= (r * r)
              end
              if inBox then
                local sameDir = true
                if type(bp.hx) == "number" and type(bp.hy) == "number" then
                  sameDir = (hvX * bp.hx + hvY * bp.hy) > C.C1_LOOP_BARRIER_HEADING_DOT
                end
                if sameDir then
                  outOfLoop = true
                  break
                end
              end
            end
          end
        end
      end
      if outOfLoop then
        considerRecycle(vehId, tv, isPolice, 20000.0 - longDist)
        queuedForRecycle = true
      end
    end

    if recycleOn and not queuedForRecycle then
      local crashDmgThresh = highwayMode and C.HIGHWAY_CRASH_DAMAGE or C.CRASH_CLEAR_DAMAGE
      local stallSpeedThresh = highwayMode and C.HIGHWAY_STALL_SPEED_MPS or C.STUCK_SPEED_MPS
      local stallTimeThresh = highwayMode and C.HIGHWAY_STALL_CLEAR_SEC or C.STUCK_CLEAR_SEC

      local isWrecked = (snap.damage > crashDmgThresh)
      local queuedAtSignal = (not highwayMode) and isQueuedAtCitySignal(vehId, laneInfo, aiSnap)
      local isStuck = (snap.speed < stallSpeedThresh and not queuedAtSignal)

      if isWrecked then
        if not tr.hornSilenced then
          tr.hornSilenced = true
          silenceVehicleAudio(veh)
        end
        if signalsOn and not tr.hazardOn then
          tr.hazardOn = true
          tr.hazardHoldTimer = stallTimeThresh
          queueVehLua(veh, 'electrics.set_warn_signal(true)')
        end
        tr.stuckTimer = (tr.stuckTimer or 0) + fastDt
        -- Prompt 1.2s crash recycle (or immediate if behind player) so crash/horn audio loops never stay stuck
        local behindQuick = (px ~= nil) and (longDist < C.FAST_BEHIND_STUCK_M)
        if tr.stuckTimer >= C.CRASH_RECYCLE_DELAY_SEC or behindQuick then
          considerRecycle(vehId, tv, isPolice, 15000.0 - longDist)
          queuedForRecycle = true
        end
      elseif isStuck then
        if signalsOn and not tr.hazardOn then
          tr.hazardOn = true
          tr.hazardHoldTimer = stallTimeThresh
          queueVehLua(veh, 'electrics.set_warn_signal(true)')
        end
        tr.stuckTimer = (tr.stuckTimer or 0) + fastDt
        local behindQuick = (px ~= nil) and (longDist < C.FAST_BEHIND_STUCK_M)
        if tr.stuckTimer >= stallTimeThresh or (behindQuick and tr.stuckTimer >= 0.75) then
          considerRecycle(vehId, tv, isPolice, 10000.0 + (tr.stuckTimer or 0) * 100.0 - longDist)
          queuedForRecycle = true
        end
      else
        tr.stuckTimer = 0
        tr.hornSilenced = false
      end

      -- Highway-only 4 Hz instant triggers: wrong-deck (|dz| > 10m), way off path (> 780m), or behind (-75m)
      if (not queuedForRecycle) and highwayMode and px and (not policePursuit) then
        local slopeCompDz = math.abs((snap.pz - pz) - (longDist * pFz))
        local wrongDeck = (verticalGap > C.HIGHWAY_WRONG_DECK_DZ_M)
          and (dist2d < C.HIGHWAY_WRONG_DECK_NEAR_2D_M or absLat > 30.0 or (not slotDirected) or (verticalGap > C.HIGHWAY_EXTREME_DZ_M and slopeCompDz > C.HIGHWAY_WRONG_DECK_DZ_M))
        local tooFar2d = (dist2d > C.HIGHWAY_MAX_DIST_2D_M)
        local behindHighway = (longDist < behindThresh)

        -- Never vanish a healthy moving AI car actively within [-40m, +360m] corridor or <65m of ANY MP Guest!
        if (behindHighway or tooFar2d) and not wrongDeck and remotePlayerCount > 0 then
          if isVehicleProtectedByRemotePlayers(snap.px, snap.py, snap.pz, remotePlayers, remotePlayerCount) then
            behindHighway = false
            tooFar2d = false
          end
        end

        if wrongDeck or tooFar2d then
          considerRecycle(vehId, tv, isPolice, 8000.0 + verticalGap * 50.0 + dist2d)
          queuedForRecycle = true
        elseif behindHighway then
          considerRecycle(vehId, tv, isPolice, 4000.0 - longDist * 2.0)
          queuedForRecycle = true
        end
      end
    end

    -- ========================================================================
    -- 1.5s Slow Pass: Fallback Lane Discipline, Headlights, Fallback Lane Change, City Range Recycle
    -- ========================================================================
    if doSlow and not queuedForRecycle then
      -- Guard night spawnValue against vehicle.lua:627's *0.25 multiplier
      if type(tv.respawn) == "table" then
        if (tonumber(tv.respawn.spawnValue) or 0) < 1.4 then
          tv.respawn.spawnValue = math.max(tonumber(tv.respawn.spawnValue) or 1.6, 1.4)
        end
        tv.respawn.spawnDirBias = -0.9
      end

      -- Fallback AI parameters & physical-lane speed discipline (SKIPPED when slotDirected == true!)
      local targetMps = baseMps * (varianceOn and style.midMult or 1.0)
      if (not slotDirected) and (not policePursuit) then
        local styleChanged = (tr.lastStyleId ~= style.id)
        if styleChanged then
          local activeAwareness = tr.corridorLocked and C.CORRIDOR_LOCK_AWARENESS or style.awareness
          queueVehLua(veh, 'ai.setTractionModel(2); ' .. buildFallbackParamsCmd(style, activeAwareness))
          tr.lastStyleId = style.id
        end

        local tierAgg
        targetMps, tierAgg = computeFallbackSpeedAndAgg(tr, style, laneInfo, baseMps, varianceOn)

        local needSpeedCmd = styleChanged
          or (tr.lastTargetMps == nil)
          or (math.abs(targetMps - tr.lastTargetMps) > 1.0)
          or (tr.lastTargetAgg == nil)
          or (math.abs(tierAgg - tr.lastTargetAgg) > 0.03)

        if needSpeedCmd then
          queueVehLua(veh, string.format(
            'ai.setTractionModel(2); ai.setSpeedMode("limit"); ai.setSpeed(%.2f); ai.setAggression(%.2f)',
            targetMps,
            tierAgg
          ))
          tr.lastTargetMps = targetMps
          tr.lastTargetAgg = tierAgg
          tr.lastStyleId = style.id
        end
      end

      -- Signaled Intentional Lane Change Evaluation (Fallback ONLY — Slot Director handles highway lane changes!)
      if (not slotDirected)
        and signalsOn
        and not tr.laneChange
        and not tr.corridorLocked
        and not tr.hazardOn
        and not policePursuit
        and (tr.laneChangeCooldown or 0) <= 0
        and laneInfo.isHighway
        and laneInfo.sameDirLanes >= 2
        and (not laneInfo.hasSignal)
        and snap.speed > 14.0
        and snap.damage <= C.HAZARD_DAMAGE_THRESHOLD
        and not isNearRoadJunction(laneInfo, obj.pos)
      then
        local canLeft = (laneInfo.laneIdx > 1) and (laneInfo.relLeftToRight > (0.6 / laneInfo.sameDirLanes))
        local canRight = (laneInfo.laneIdx < laneInfo.sameDirLanes) and (laneInfo.relLeftToRight < (1.0 - 0.6 / laneInfo.sameDirLanes))

        if canLeft or canRight then
          local blockedAhead = hasSlowerCarAheadInLane(vehId, targetMps, aiSnap)
          -- Overtake-only (zero unprovoked random shuffles when the road ahead is clear)
          local chance = blockedAhead and math.min(0.75, style.laneChangeChance * 2.5) or 0.0

          if blockedAhead and math.random() < chance then
            local passingDir = isRHD and 1 or -1
            local outerDir = -passingDir
            local tryDirs = { passingDir, outerDir }

            for dIdx = 1, #tryDirs do
              local candDir = tryDirs[dIdx]
              local validDir = (candDir == -1 and canLeft) or (candDir == 1 and canRight)
              if validDir and isTargetLaneClear(vehId, candDir, laneInfo.laneWidth, aiSnap, playerPos, playerVelDir, playerSpeed) then
                if candDir == -1 then
                  queueVehLua(veh, 'electrics.set_left_signal(true, false)')
                else
                  queueVehLua(veh, 'electrics.set_right_signal(true, false)')
                end
                tr.laneChange = {
                  phase = "blink",
                  timer = C.LANE_CHANGE_BLINK_SEC,
                  dir = candDir,
                  targetDisp = candDir * laneInfo.laneWidth,
                }
                break
              end
            end
          end
        end
      end

      -- City/fallback behind or out-of-range recycling candidate
      if (not highwayMode) and recycleOn and px and (not policePursuit) and (longDist < behindThresh or distSq > maxDistSq) then
        considerRecycle(vehId, tv, isPolice, math.max(-longDist, math.sqrt(distSq)))
      end
    end
  end

  -- Execute up to maxRecycles staggered recycles (updating waveAiSnapshots between recycles!)
  if candCount > 0 then
    local wavePlayerSnap = nil
    if px then
      wavePlayerSnap = rt.wavePlayerSnap
      wavePlayerSnap.x = px
      wavePlayerSnap.y = py
      wavePlayerSnap.z = pz
      wavePlayerSnap.fx = pFx
      wavePlayerSnap.fy = pFy
      wavePlayerSnap.fz = pFz
      wavePlayerSnap.speedMps = playerSpeed
    end

    for cIdx = 1, candCount do
      local rec = recycleCandidates[cIdx]
      if rec then
        local okRec, spawnInfo = recycleVehicleAhead(
          rec.vehId,
          rec.tv,
          rec.isPolice,
          baseMps,
          playerPos,
          playerVelDir,
          playerSpeed,
          maxDist,
          rt.loopBlockedPts,
          activeCfg,
          dir,
          wavePlayerSnap,
          waveAiSnapshots,
          signalsOn,
          style,
          remotePlayers
        )
        -- Update recycled vehicle's snapshot immediately so the 2nd recycle this tick respects spacing!
        if okRec and type(spawnInfo) == "table" and spawnInfo.pos and spawnInfo.dir then
          local nx, ny, nz = extractVecXYZ(spawnInfo.pos)
          local ndx, ndy = normalize2D(tonumber(spawnInfo.dir.x) or 0, tonumber(spawnInfo.dir.y) or 1)
          local nSpd = tonumber(spawnInfo.cruiseMps) or baseMps
          for wIdx = 1, waveCount do
            local ws = waveAiSnapshots[wIdx]
            if ws and ws.id == rec.vehId then
              ws.x = nx
              ws.y = ny
              ws.z = nz
              ws.fx = ndx
              ws.fy = ndy
              ws.speedMps = nSpd
              break
            end
          end
        end
      end
    end
  end

  -- Prune tracking tables & director slots for despawned traffic IDs
  for id, _ in pairs(rt.tracked) do
    if not seenIds[id] then
      rt.tracked[id] = nil
      rt.fadeInTimers[id] = nil
      releaseDirectorSlot(dir, id)
    end
  end
  for id, _ in pairs(rt.recycleCooldowns) do
    if not seenIds[id] then
      rt.recycleCooldowns[id] = nil
    end
  end
  for id, _ in pairs(rt.fadeInTimers) do
    if not seenIds[id] then
      rt.fadeInTimers[id] = nil
    end
  end
  for id, _ in pairs(rt.pendingVelocityBoosts) do
    if not seenIds[id] then
      rt.pendingVelocityBoosts[id] = nil
    end
  end

  rt.activeCount = aiCount
  rt.isActive = (aiCount > 0)
end

function M.getTrafficStatus()
  local dirStats = nil
  local dir = getDirectorExt()
  if dir and type(dir.getStats) == "function" then
    local okS, st = pcall(dir.getStats)
    if okS and type(st) == "table" then
      dirStats = st
    end
  end
  return {
    active = rt.isActive,
    count = rt.activeCount,
    highwayMode = rt.highwayMode,
    director = dirStats,
  }
end

function M.onVehicleSpawned(vehId)
  local isMp = isMultiplayerSession()
  if type(vehId) == "number" and rt.isSpawningTraffic then
    local playerVehId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
    if vehId ~= playerVehId then
      tagLocalAiVehicle(vehId)
    end
    restoreHostPlayerVehicleFocus()
  end
  if isMp then
    M.suppressTrafficNametags()
    rt.nametagQuickRecheck = 0.1
  end
end

function M.onTrafficStarted()
  tagActiveTrafficVehicles()
  restoreHostPlayerVehicleFocus()
  rt.savedHostPlayerVehId = -1
  rt.isSpawningTraffic = false
  rt.spawnGuardTimer = 0
  if isMultiplayerSession() then
    M.suppressTrafficNametags()
    rt.nametagQuickRecheck = 0.15
  end
  local dir = getDirectorExt()
  if dir then
    ensureDirectorGraph(dir)
  end
  if rt.lastCfg then
    M.applyTrafficVars(rt.lastCfg)
    rt.varsNeedReapply = false
  end
  applyPendingInitialWaveSpawns(nil)
end

function M.onVehicleGroupSpawned(vehIds, groupId, groupName)
  local isTrafficGroup = (groupName == "autoTraffic" or groupName == "traffic")
  if isTrafficGroup or rt.isSpawningTraffic then
    if type(vehIds) == "table" then
      local playerVehId = (be and type(be.getPlayerVehicleID) == "function") and be:getPlayerVehicleID(0) or -1
      for i = 1, #vehIds do
        local vid = tonumber(vehIds[i])
        if vid and vid ~= playerVehId then
          tagLocalAiVehicle(vid)
        end
      end
    end
    restoreHostPlayerVehicleFocus()
    rt.savedHostPlayerVehId = -1
    rt.isSpawningTraffic = false
    rt.spawnGuardTimer = 0
    if isMultiplayerSession() then
      M.suppressTrafficNametags()
      rt.nametagQuickRecheck = 0.15
    end
  end
  if isTrafficGroup then
    if rt.lastCfg then
      M.applyTrafficVars(rt.lastCfg)
      rt.varsNeedReapply = false
    end
    applyPendingInitialWaveSpawns(vehIds)
  end
end

function M.onVehicleSwitched(oldId, newId)
  if type(newId) == "number" and newId >= 0 then
    local dir = getDirectorExt()
    releaseDirectorSlot(dir, newId, false)
    rt.fadeInTimers[newId] = nil
    rt.pendingVelocityBoosts[newId] = nil
    if be and type(be.getObjectByID) == "function" then
      local okObj, veh = pcall(be.getObjectByID, be, newId)
      if okObj and veh then
        disableTrafficCtrl(veh, false)
        if type(veh.setMeshAlpha) == "function" then
          pcall(veh.setMeshAlpha, veh, 1.0, "")
        end
      end
    end
  end
end

function M.onNavgraphReloaded()
  rt.dirGraphEnsured = false
  local dir = getDirectorExt()
  if dir and type(dir.onNavgraphReloaded) == "function" then
    pcall(dir.onNavgraphReloaded)
  end
end

function M.onExtensionLoaded()
  resetTracking()
  resetDirector()
  if isMultiplayerSession() and isTrafficHostClient() then
    uninstallBeamMPTrafficFilter()
  else
    installBeamMPTrafficFilter()
  end
  logInfo("NoHesi v6.4.1 Host-Synced Highway Traffic AI & Slot Director extension loaded.")
end

function M.onExtensionUnloaded()
  uninstallBeamMPTrafficFilter()
  resetTracking()
  resetDirector()
  setStockRespawnMode(false, nil)
  rt.isActive = false
  rt.activeCount = 0
  rt.varsNeedReapply = false
end

function M.onClientEndMission()
  resetTracking()
  resetDirector()
  setStockRespawnMode(false, nil)
  rt.isActive = false
  rt.activeCount = 0
  rt.varsNeedReapply = false
  rt.lastCfg = nil
end

function M.onWorldReadyState(readyState)
  if readyState == 0 or readyState == 2 then
    resetTracking()
    resetDirector()
    setStockRespawnMode(false, nil)
    rt.isActive = false
    rt.activeCount = 0
    rt.varsNeedReapply = false
    if readyState == 0 then
      rt.lastCfg = nil
    end
  end
end

return M
