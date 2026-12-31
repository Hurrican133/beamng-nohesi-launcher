-- NoHesi v4.3.1 - Realistic Highway Traffic AI & Rules Engine (BeamNG.drive v0.41 Client GE Lua)
-- Features:
--   * Curated modern highway fleet (Simple Traffic & Full-Detail) + optional modern Police patrols
--   * Non-police post-crash road-rage neutralization (no random ramming/chasing)
--   * Two-tier supervisor loop (0.25s safety/corridor/signals/hazards + 1.5s lanes/lights/recycle)
--   * RHD (Shutoko C1) + LHD (WCUSA/Italy) physical-lane speed discipline
--   * Predictive anti-ramming corridor lock against high-speed closing player
--   * Signaled intentional lane changes (1.3s pre-blinker + clearance re-check abort)
--   * 4 Piscas / hazard lights on hard braking, highway stops, or crashes (strict boolean API)
--   * Automatic headlights/taillights for night, dusk/dawn, rain, fog, and 25m tunnels
--   * Fast anti-jam crash/stuck clearing (~4.2s) respecting traffic signals + rolling-speed ahead respawn

local M = {}

local C = {
  LOG_TAG = "nohesi_traffic",

  FAST_INTERVAL_SEC = 0.25,
  SLOW_INTERVAL_SEC = 1.50,

  RECYCLE_COOLDOWN_SEC = 5.0,
  STUCK_SPEED_MPS = 1.5,
  STUCK_CLEAR_SEC = 4.2,
  CRASH_CLEAR_DAMAGE = 150.0,
  HAZARD_DAMAGE_THRESHOLD = 80.0,
  HAZARD_HARD_DECEL_MPS2 = 4.5,
  HAZARD_PREV_SPEED_MPS = 15.0,
  HAZARD_STOP_SPEED_MPS = 3.0,
  HAZARD_CLEAR_SPEED_MPS = 8.0,
  HAZARD_HOLD_SEC = 2.5,

  BASE_BEHIND_DIST_M = 120.0,
  BASE_MAX_DIST_M = 380.0,
  FAST_BEHIND_STUCK_M = -45.0,

  LANE_CHANGE_BLINK_SEC = 1.3,
  LANE_CHANGE_FINISH_SEC = 2.2,
  CORRIDOR_MIN_LONG_M = 12.0,
  CORRIDOR_MAX_LONG_M = 115.0,
  CORRIDOR_CLOSING_MPS = 12.0,
  CORRIDOR_ADJ_MIN_LAT_M = 1.8,
  CORRIDOR_ADJ_MAX_LAT_M = 5.8,
  CORRIDOR_LOCK_AWARENESS = 0.05,

  DUSK_TOD_MARGIN = 0.04,
  FOG_LIGHT_THRESHOLD = 0.0055,
  LANE_HYSTERESIS = 0.05,

  C1_LOOP_MIN_Y = 3220.0,
  C1_LOOP_BARRIER_RADIUS_M = 28.0,
  C1_LOOP_BARRIER_Z_TOL_M = 5.0,
  C1_LOOP_BARRIER_HEADING_DOT = 0.35,
  C1_LOOP_GUARD_TICKS = 3, -- 3 * 0.25s = 0.75s (~1.33 Hz)
}

local STYLE_PROFILES = {
  realistic = {
    id = "realistic",
    baseAgg = 0.30,
    outerMult = 0.78, outerAgg = 0.26,
    midMult   = 0.95, midAgg   = 0.32,
    innerMult = 1.12, innerAgg = 0.38,
    awareness = 0.10,
    turnForce = 1.25,
    lookAhead = 0.72,
    laneChangeChance = 0.08,
  },
  highway_flow = {
    id = "highway_flow",
    baseAgg = 0.36,
    outerMult = 0.82, outerAgg = 0.30,
    midMult   = 1.02, midAgg   = 0.37,
    innerMult = 1.22, innerAgg = 0.44,
    awareness = 0.12,
    turnForce = 1.35,
    lookAhead = 0.65,
    laneChangeChance = 0.16,
  },
  aggressive = {
    id = "aggressive",
    baseAgg = 0.42,
    outerMult = 0.88, outerAgg = 0.36,
    midMult   = 1.10, midAgg   = 0.43,
    innerMult = 1.30, innerAgg = 0.50,
    awareness = 0.14,
    turnForce = 1.45,
    lookAhead = 0.60,
    laneChangeChance = 0.28,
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
  loopGuardTick = 0,
  loopGuardActive = false,
  loopBlockedPts = nil,
  tracked = {},
  recycleCooldowns = {},
  activeCount = 0,
  isActive = false,
  varsNeedReapply = false,
  lastCfg = nil,
  scratchPlayerVelDir = { x = 0, y = 1 },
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

local function clamp(val, minVal, maxVal)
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

local function queueVehLua(veh, cmd)
  if veh and type(veh.queueLuaCommand) == "function" and type(cmd) == "string" then
    pcall(veh.queueLuaCommand, veh, cmd)
  end
end

local function resetTracking()
  rt.fastAccum = 0
  rt.slowAccum = 0
  rt.loopGuardTick = 0
  rt.loopGuardActive = false
  rt.loopBlockedPts = nil
  rt.tracked = {}
  rt.recycleCooldowns = {}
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

local function isMapRightHandDrive()
  if type(map) == "table" and type(map.getRoadRules) == "function" then
    local ok, rules = pcall(map.getRoadRules)
    if ok and type(rules) == "table" then
      return rules.rightHandDrive == true
    end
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

local function pickRoundRobinFromBuckets(buckets, count)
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

local function buildCuratedVehGroup(effectiveCount, useSimple, policeEnabled)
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
  local allCivs = pickRoundRobinFromBuckets(buckets, totalCivNeeded)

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
-- Road-Rage Neutralization & Per-Respawn Vehicle Init
-- ============================================================================

local function neutralizeRoadRage(tv, veh, style, isPolice)
  if isPolice or type(tv) ~= "table" or type(tv.role) ~= "table" then
    return
  end

  if type(tv.role.driver) == "table" then
    tv.role.driver.damageAction = "stop"
    tv.role.driver.collisionThreshold = math.huge
  end

  local rState = tv.role.state
  if rState == "follow" or rState == "flee" or rState == "chase" then
    if type(tv.role.resetAction) == "function" then
      pcall(tv.role.resetAction, tv.role)
    end
    tv.role.state = "none"
    if type(tv.setAiMode) == "function" then
      pcall(tv.setAiMode, tv, "traffic")
    end
    if veh then
      queueVehLua(veh, string.format(
        'ai.driveInLane("on"); ai.setAvoidCars("on"); ai.setParameters({ awarenessForceCoef = %.3f, turnForceCoef = %.3f, springForceIntegratorDispLim = 0.06, lookAheadKv = %.3f, trafficWaitTime = 1.5, enableElectrics = true })',
        style.awareness,
        style.turnForce,
        style.lookAhead
      ))
    end
  end
end

local function initTrackedVehicle(vehId, tv, veh, style, isPolice, curSpeed)
  local respawnCount = tonumber(tv.respawnCount) or 0
  local tr = {
    respawnCount = respawnCount,
    lastSpeed = curSpeed or 0,
    lastTargetMps = nil,
    lastTargetAgg = nil,
    lastStyleId = style.id,
    laneTier = "mid",
    stuckTimer = 0,
    hazardOn = false,
    hazardHoldTimer = 0,
    lightsForced = false,
    lightsMode = "none",
    corridorLocked = false,
    laneChange = nil,
    laneChangeCooldown = 2.5 + math.random() * 3.5,
  }
  rt.tracked[vehId] = tr

  if type(tv.respawn) == "table" then
    tv.respawn.spawnValue = math.max(tonumber(tv.respawn.spawnValue) or 1.6, 1.4)
    tv.respawn.spawnDirBias = -0.9
  end

  neutralizeRoadRage(tv, veh, style, isPolice)

  local initCmd = string.format(
    'electrics.stop_turn_signal(); electrics.set_warn_signal(false); ai.driveInLane("on"); ai.setAvoidCars("on"); ai.setParameters({ awarenessForceCoef = %.3f, turnForceCoef = %.3f, springForceIntegratorDispLim = 0.06, lookAheadKv = %.3f, trafficWaitTime = 1.5, enableElectrics = true })',
    style.awareness,
    style.turnForce,
    style.lookAhead
  )
  queueVehLua(veh, initCmd)

  return tr
end

-- ============================================================================
-- Rolling-Speed Ahead Respawn Recycling
-- ============================================================================

local function isPosBlockedByLoop(pos, dir, loopSouthGuard, blockedPts)
  if not pos then
    return false
  end
  local x, y, z = extractVecXYZ(pos)
  if loopSouthGuard and y < C.C1_LOOP_MIN_Y then
    return true
  end
  if type(blockedPts) == "table" then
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
    for bIdx = 1, #blockedPts do
      local bp = blockedPts[bIdx]
      if type(bp) == "table" and type(bp.x) == "number" and type(bp.y) == "number" then
        local dz = (type(bp.z) == "number") and math.abs(z - bp.z) or 0
        if dz < C.C1_LOOP_BARRIER_Z_TOL_M then
          local dx = x - bp.x
          local dy = y - bp.y
          local r = tonumber(bp.radius) or C.C1_LOOP_BARRIER_RADIUS_M
          if (dx * dx + dy * dy) <= (r * r) then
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

local function recycleVehicleAhead(vehId, tv, baseMps, playerPos, playerVelDir, playerSpeed, maxRecycleDist, loopSouthGuard, blockedPts)
  local lastRec = rt.recycleCooldowns[vehId]
  if lastRec and (rt.simClock - lastRec) < C.RECYCLE_COOLDOWN_SEC then
    return false
  end

  if not be or type(be.getObjectByID) ~= "function" or be:getObjectByID(vehId) == nil then
    return false
  end

  rt.recycleCooldowns[vehId] = rt.simClock

  local rollingMps = clamp(baseMps * 0.78, 15.0, 28.0)
  local effectiveMaxRecycle = (type(maxRecycleDist) == "number" and maxRecycleDist > 80.0)
    and maxRecycleDist
    or C.BASE_MAX_DIST_M
  -- Never shrink recycle bubble below minDist=165m / targetDist=220m so recycled AI cars
  -- spread smoothly ahead instead of bunching tightly right in front of the player's bumper.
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
      startPosVec = vec3(px, py, pz)
    elseif core_camera and type(core_camera.getPosition) == "function" then
      local okP, cp = pcall(core_camera.getPosition)
      if okP and cp then
        startPosVec = vec3(cp)
      end
    end

    if playerVelDir then
      searchDirVec = vec3(playerVelDir.x, playerVelDir.y, 0)
      if searchDirVec:length() > 0.001 then
        searchDirVec:normalize()
      else
        searchDirVec = vec3(0, 1, 0)
      end
    elseif core_camera and type(core_camera.getForward) == "function" then
      local okD, cd = pcall(core_camera.getForward)
      if okD and cd then
        searchDirVec = vec3(cd.x, cd.y, 0)
        if searchDirVec:length() > 0.001 then
          searchDirVec:normalize()
        end
      end
    end
  end

  local utils = gameplay_traffic_trafficUtils
  local hasLoopFilter = (loopSouthGuard == true) or (type(blockedPts) == "table" and #blockedPts > 0)
  local rejectedByLoop = false

  if startPosVec and searchDirVec
    and utils
    and type(utils.findSafeSpawnPoint) == "function"
    and type(utils.finalizeSpawnPoint) == "function"
    and gameplay_traffic
    and type(gameplay_traffic.respawnVehicle) == "function"
    and type(quatFromDir) == "function"
  then
    local maxAttempts = hasLoopFilter and 3 or 1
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
        -- On 2-way roads, align roadDir with searchDir so recycled cars flow away from the player
        -- instead of spawning oncoming; one-way roads always obey link.inNode inside finalizeSpawnPoint.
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

        if okFin and newPos and newDir then
          if hasLoopFilter and isPosBlockedByLoop(newPos, newDir, loopSouthGuard, blockedPts) then
            rejectedByLoop = true
          else
            local normal = vec3(0, 0, 1)
            if type(map) == "table" and type(map.surfaceNormal) == "function" then
              local okN, n = pcall(map.surfaceNormal, newPos, 1)
              if okN and n then
                normal = n
              end
            end
            local okRot, newRot = pcall(quatFromDir, newDir, normal)
            if okRot and newRot then
              tv.respawnSpeed = rollingMps
              local okResp, errResp = pcall(gameplay_traffic.respawnVehicle, vehId, newPos, newRot)
              if okResp then
                local tr = rt.tracked[vehId]
                if tr then
                  tr.stuckTimer = 0
                  tr.laneChange = nil
                end
                return true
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

  if rejectedByLoop and loopSouthGuard then
    return false
  end

  -- Safe fallback if findSafeSpawnPoint/finalizeSpawnPoint unavailable or failed:
  -- still pass player position & velocity direction + rolling respawnSpeed!
  if gameplay_traffic and type(gameplay_traffic.forceTeleport) == "function" then
    tv.respawnSpeed = rollingMps
    local okTp, errTp = pcall(gameplay_traffic.forceTeleport, vehId, startPosVec, searchDirVec, minDist, spawnMaxDist, targetDist)
    if not okTp then
      logWarn("fallback forceTeleport(" .. tostring(vehId) .. ") failed: " .. tostring(errTp))
      return false
    end
    local tr = rt.tracked[vehId]
    if tr then
      tr.stuckTimer = 0
      tr.laneChange = nil
    end
    return true
  end

  return false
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

  return isNight, isDuskOrDawn, isRainOrFog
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

  -- CRITICAL: Always use aiMode = "traffic" (NEVER "random", which disables lane keeping & forward braking)
  local vars = {
    aiMode = "traffic",
    aiAware = "on",
    baseAggression = style.baseAgg,
    speedLimit = varianceOn and -1 or baseMps,
    spawnValue = 1.6,
    spawnDirBias = -0.9,
    enableDynamicValues = false,
    enableRandomEvents = false,
  }

  local ok, err = pcall(gameplay_traffic.setTrafficVars, vars)
  if not ok then
    logWarn("gameplay_traffic.setTrafficVars failed: " .. tostring(err))
    return false
  end

  -- Guard night spawnValue & neutralize road-rage on any already-present vehicles
  if type(gameplay_traffic.getTrafficData) == "function" then
    local okData, trafficData = pcall(gameplay_traffic.getTrafficData)
    if okData and type(trafficData) == "table" then
      for vehId, tv in pairs(trafficData) do
        if type(vehId) == "number" and type(tv) == "table" and tv.isAi then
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

function M.spawnTraffic(cfg)
  rt.lastCfg = cfg or rt.lastCfg
  if not ensureTrafficExtension() then
    logWarn("gameplay_traffic extension unavailable.")
    return false, 0
  end

  local requestedCount = math.floor(tonumber(cfg and cfg.trafficCount) or 12)
  local perf = getPerfExt()

  local effectiveCount = requestedCount
  if perf and type(perf.getEffectiveTrafficCount) == "function" then
    effectiveCount = perf.getEffectiveTrafficCount(requestedCount)
  end

  if effectiveCount <= 0 then
    rt.isActive = false
    rt.activeCount = 0
    return false, 0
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

  -- Respect existing trafficSimpleVehicles=true (never overwrite true -> false); default to true unless explicitly false.
  local useSimple = cfgWantsSimple or existingSimple
  if perf and type(perf.shouldUseSimpleTraffic) == "function" then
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
  if useModern then
    group, poolCount = buildCuratedVehGroup(effectiveCount, useSimple, policeEnabled)
  end

  local opts = {
    simpleVehs = useSimple,
    activeAmount = effectiveCount,
    police = (not group) and policeEnabled or false,
  }
  if group then
    opts.vehGroup = group
  end

  local ok, res = pcall(gameplay_traffic.setupTraffic, poolCount, opts)
  if not ok or res == false then
    logWarn("gameplay_traffic.setupTraffic failed: " .. tostring(res))
    return false, 0
  end

  resetTracking()
  M.applyTrafficVars(cfg)
  rt.varsNeedReapply = true

  rt.isActive = true
  rt.activeCount = effectiveCount

  local style = getStyleProfile(cfg)
  logInfo(string.format(
    "Spawned NoHesi v4.3.1 traffic: active=%d, pool=%d (req=%d), style=%s, modern=%s, police=%s, simple=%s",
    effectiveCount,
    poolCount,
    requestedCount,
    style.id,
    tostring(group ~= nil),
    tostring(policeEnabled),
    tostring(useSimple)
  ))
  return true, effectiveCount
end

function M.clearTraffic()
  resetTracking()
  rt.isActive = false
  rt.activeCount = 0
  rt.varsNeedReapply = false

  if not gameplay_traffic or type(gameplay_traffic.deleteVehicles) ~= "function" then
    return false
  end

  local ok, err = pcall(gameplay_traffic.deleteVehicles)
  if not ok then
    logWarn("gameplay_traffic.deleteVehicles failed: " .. tostring(err))
    return false
  end
  logInfo("Cleared NoHesi AI traffic.")
  return true
end

function M.update(dtSim, cfg, playerPos, playerDir, playerVel)
  if type(dtSim) ~= "number" or dtSim <= 0 then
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

  local mapObjs = (type(map) == "table" and type(map.objects) == "table") and map.objects or nil
  local style = getStyleProfile(cfg)
  local baseMps = math.max(8.0, (tonumber(cfg and cfg.trafficSpeedKmh) or 110) / 3.6)
  local varianceOn = (cfg == nil) or (cfg.smartTrafficVariance ~= false)
  local recycleOn = (cfg == nil) or (cfg.smartTrafficRecycle ~= false)
  local signalsOn = (cfg == nil) or (cfg.trafficSignalsAndLights ~= false)
  local isRHD = isMapRightHandDrive()

  local perf = getPerfExt()
  local recycleFactor = 1.0
  if perf and type(perf.getRecycleFactor) == "function" then
    recycleFactor = tonumber(perf.getRecycleFactor()) or 1.0
  end
  local maxDist = math.max(320.0, C.BASE_MAX_DIST_M * recycleFactor)
  local maxDistSq = maxDist * maxDist
  local behindThresh = -C.BASE_BEHIND_DIST_M * recycleFactor

  -- Player velocity & forward/right frame for predictive corridor lock & rolling respawn
  local px, py, pz = extractVecXYZ(playerPos)
  local pvx, pvy, pvz = extractVecXYZ(playerVel)
  local playerSpeed = 0
  if pvx then
    playerSpeed = math.sqrt(pvx * pvx + pvy * pvy + pvz * pvz)
  end

  local pDirX, pDirY = 0, 1
  if pvx and playerSpeed > 1.5 then
    pDirX, pDirY = normalize2D(pvx, pvy)
  elseif playerDir then
    pDirX, pDirY = normalize2D(tonumber(playerDir.x) or 0, tonumber(playerDir.y) or 1)
  end
  local pRightX, pRightY = pDirY, -pDirX -- horizontal dirVec x (0, 0, 1)
  local playerVelDir = rt.scratchPlayerVelDir
  playerVelDir.x = pDirX
  playerVelDir.y = pDirY

  -- Snapshot active AI traffic once for O(N) clearance and lane checks
  local aiSnap = {}
  local activeVehicles = {}
  local seenIds = {}
  local aiCount = 0

  for vehId, tv in pairs(trafficData) do
    if type(vehId) == "number" and type(tv) == "table" and tv.isAi then
      local veh = (be and type(be.getObjectByID) == "function") and be:getObjectByID(vehId) or nil
      if veh ~= nil then
        seenIds[vehId] = true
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

            aiSnap[vehId] = {
              px = ax, py = ay, pz = az,
              vx = avx or 0, vy = avy or 0, vz = avz or 0,
              dirX = dX, dirY = dY,
              rightX = dY, rightY = -dX,
              speed = spd,
              damage = dmg,
              laneInfo = laneInfo,
              isPolice = isPolice,
            }
            activeVehicles[#activeVehicles + 1] = {
              id = vehId,
              tv = tv,
              veh = veh,
              obj = obj,
              snap = aiSnap[vehId],
            }
          end
        end
      end
    end
  end

  -- Re-apply traffic vars once the async-spawned traffic list actually populates
  if rt.varsNeedReapply and aiCount > 0 then
    rt.varsNeedReapply = false
    M.applyTrafficVars(cfg)
  end

  local envIsNight, envIsDuskOrDawn, envIsRainOrFog = false, false, false
  if doSlow and signalsOn then
    envIsNight, envIsDuskOrDawn, envIsRainOrFog = evaluateWorldLightNeeds()
  end

  -- C1 Infinite Loop AI containment guard (~1.33 Hz, zero per-frame allocations)
  rt.loopGuardTick = (rt.loopGuardTick + 1) % C.C1_LOOP_GUARD_TICKS
  local loopGuardCheckNow = false
  if rt.loopGuardTick == 0 then
    rt.loopGuardActive = false
    rt.loopBlockedPts = nil
    if type(extensions) == "table" and type(extensions.nohesi_barriers) == "table" then
      local bExt = extensions.nohesi_barriers
      if type(bExt.isLoopActive) == "function" then
        local okAct, act = pcall(bExt.isLoopActive)
        if okAct and act == true then
          rt.loopGuardActive = true
          loopGuardCheckNow = true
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
  local loopGuardActive = loopGuardCheckNow
  local loopBlockedPts = rt.loopBlockedPts
  local loopSouthGuardActive = rt.loopGuardActive and (py ~= nil and py >= (C.C1_LOOP_MIN_Y - 200.0))

  -- Cap recycling to at most 1 vehicle per tick (pick longest-stuck/wrecked or furthest-behind first)
  local bestRecycle = nil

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
    local policePursuit = isPoliceActivePursuit(tv, isPolice)

    -- 1. First sight or post-respawn initialization
    local tr = rt.tracked[vehId]
    local tvRespawn = tonumber(tv.respawnCount) or 0
    if not tr or tr.respawnCount ~= tvRespawn then
      tr = initTrackedVehicle(vehId, tv, veh, style, isPolice, snap.speed)
    else
      neutralizeRoadRage(tv, veh, style, isPolice)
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
    local verticalGap = 0
    local headingDotPlayer = 1.0

    if px then
      local rx = snap.px - px
      local ry = snap.py - py
      local rz = snap.pz - pz
      verticalGap = math.abs(rz)
      distSq = rx * rx + ry * ry + rz * rz
      longDist = rx * pDirX + ry * pDirY
      latDist = rx * pRightX + ry * pRightY
      absLat = math.abs(latDist)
      local aiAlongPlayer = snap.vx * pDirX + snap.vy * pDirY
      closingSpeed = playerSpeed - aiAlongPlayer
      headingDotPlayer = snap.dirX * pDirX + snap.dirY * pDirY
    end

    -- 2. Predictive Anti-Ramming Corridor Lock (0.25s)
    local playerThreat = (px ~= nil)
      and (verticalGap < 8.0)
      and (longDist >= C.CORRIDOR_MIN_LONG_M)
      and (longDist <= C.CORRIDOR_MAX_LONG_M)
      and (closingSpeed > C.CORRIDOR_CLOSING_MPS)

    if playerThreat then
      -- Project player 2.5s ahead to check corridor intrusion
      local projGap = longDist - (closingSpeed * 2.5)
      if tr.laneChange then
        -- latDist > 0 means AI is right of player (moving left dir=-1 goes toward player)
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

    -- 3. Signaled Intentional Lane-Change State Machine (0.25s)
    tr.laneChangeCooldown = math.max(0, (tr.laneChangeCooldown or 0) - fastDt)
    if tr.laneChange then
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
    local stoppedHighway = (snap.speed < C.HAZARD_STOP_SPEED_MPS and laneInfo.isHighway and not laneInfo.atStopSignal)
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

    -- 5. Fast Anti-Jam Crash / Stuck Clearing (~4.2s) WITH Rolling-Speed Respawn
    -- Respects red lights, stop signs, and vehicles queued behind a lead car at a city signal!
    local queuedForRecycle = false
    if loopGuardActive then
      local outOfLoop = loopSouthGuardActive and (snap.py < C.C1_LOOP_MIN_Y) or false
      if not outOfLoop and loopBlockedPts then
        local hvX, hvY = snap.dirX, snap.dirY
        local hSpdSq = snap.vx * snap.vx + snap.vy * snap.vy
        if hSpdSq > 2.25 then
          local invHSpd = 1.0 / math.sqrt(hSpdSq)
          hvX = snap.vx * invHSpd
          hvY = snap.vy * invHSpd
        end
        for bIdx = 1, #loopBlockedPts do
          local bp = loopBlockedPts[bIdx]
          if type(bp) == "table" and type(bp.x) == "number" and type(bp.y) == "number" then
            local dz = (type(bp.z) == "number") and math.abs(snap.pz - bp.z) or 0
            if dz < C.C1_LOOP_BARRIER_Z_TOL_M then
              local dx = snap.px - bp.x
              local dy = snap.py - bp.y
              local r = tonumber(bp.radius) or C.C1_LOOP_BARRIER_RADIUS_M
              if (dx * dx + dy * dy) <= (r * r) then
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
        local lastRec = rt.recycleCooldowns[vehId]
        if not lastRec or (rt.simClock - lastRec) >= C.RECYCLE_COOLDOWN_SEC then
          local prio = 20000.0 - longDist
          if not bestRecycle or prio > bestRecycle.priority then
            bestRecycle = { vehId = vehId, tv = tv, priority = prio }
          end
          queuedForRecycle = true
        end
      end
    end

    if recycleOn and not queuedForRecycle then
      local isWrecked = (snap.damage > C.CRASH_CLEAR_DAMAGE)
      local queuedAtSignal = isQueuedAtCitySignal(vehId, laneInfo, aiSnap)
      local isStuck = (snap.speed < C.STUCK_SPEED_MPS and not queuedAtSignal)

      if isWrecked or isStuck then
        if signalsOn and not tr.hazardOn then
          tr.hazardOn = true
          tr.hazardHoldTimer = C.STUCK_CLEAR_SEC
          queueVehLua(veh, 'electrics.set_warn_signal(true)')
        end
        tr.stuckTimer = (tr.stuckTimer or 0) + fastDt

        local behindQuick = (px ~= nil) and (longDist < C.FAST_BEHIND_STUCK_M)
        if tr.stuckTimer >= C.STUCK_CLEAR_SEC or (behindQuick and (isWrecked or tr.stuckTimer >= 0.75)) then
          local lastRec = rt.recycleCooldowns[vehId]
          if not lastRec or (rt.simClock - lastRec) >= C.RECYCLE_COOLDOWN_SEC then
            local prio = 10000.0 + (isWrecked and 5000.0 or 0.0) + (tr.stuckTimer or 0) * 100.0 - longDist
            if not bestRecycle or prio > bestRecycle.priority then
              bestRecycle = { vehId = vehId, tv = tv, priority = prio }
            end
            queuedForRecycle = true
          end
        end
      else
        tr.stuckTimer = 0
      end
    end

    -- ========================================================================
    -- 1.5s Slow Pass: Lane Discipline, Night Spawn Guard, Headlights, Lane-Change Eval, Range Recycle
    -- ========================================================================
    if doSlow and not queuedForRecycle then
      -- Guard night spawnValue against vehicle.lua:627's *0.25 multiplier
      if type(tv.respawn) == "table" then
        if (tonumber(tv.respawn.spawnValue) or 0) < 1.4 then
          tv.respawn.spawnValue = math.max(tonumber(tv.respawn.spawnValue) or 1.6, 1.4)
        end
        tv.respawn.spawnDirBias = -0.9
      end

      -- Re-apply AI parameters if user switched AI style live
      local styleChanged = (tr.lastStyleId ~= style.id)
      if styleChanged and not policePursuit then
        local activeAwareness = tr.corridorLocked and C.CORRIDOR_LOCK_AWARENESS or style.awareness
        queueVehLua(veh, string.format(
          'ai.setParameters({ awarenessForceCoef = %.3f, turnForceCoef = %.3f, springForceIntegratorDispLim = 0.06, lookAheadKv = %.3f, trafficWaitTime = 1.5, enableElectrics = true })',
          activeAwareness,
          style.turnForce,
          style.lookAhead
        ))
        tr.lastStyleId = style.id
      end

      -- Physical-Lane Speed Discipline (RHD Shutoko C1 + LHD WCUSA/Italy Auto-Aware)
      -- Includes +/-0.05 hysteresis around 0.34 / 0.66 lane boundaries to eliminate 1.5s IPC oscillation.
      -- When smartTrafficVariance == false, still apply uniform cfg.trafficSpeedKmh!
      local targetMps = baseMps * (varianceOn and style.midMult or 1.0)
      if not policePursuit then
        local tierAgg = style.baseAgg
        if varianceOn then
          local laneTier = tr.laneTier or "mid"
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
          tr.laneTier = laneTier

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

        -- Cap speeds on 2-way city/rural streets so intersections stay realistic
        if (not laneInfo.isOneWay) or (laneInfo.roadSpeedLimit > 0 and laneInfo.roadSpeedLimit < 22.0) then
          local cityLimit = (laneInfo.roadSpeedLimit > 0) and laneInfo.roadSpeedLimit or 16.0
          targetMps = math.max(6.0, math.min(targetMps, cityLimit * 1.15))
        end

        local needSpeedCmd = styleChanged
          or (tr.lastTargetMps == nil)
          or (math.abs(targetMps - tr.lastTargetMps) > 1.0)
          or (tr.lastTargetAgg == nil)
          or (math.abs(tierAgg - tr.lastTargetAgg) > 0.03)

        if needSpeedCmd then
          queueVehLua(veh, string.format(
            'ai.setSpeedMode("limit"); ai.setSpeed(%.2f); ai.setAggression(%.2f)',
            targetMps,
            tierAgg
          ))
          tr.lastTargetMps = targetMps
          tr.lastTargetAgg = tierAgg
          tr.lastStyleId = style.id
        end
      end

      -- Automatic Headlights + Taillights (Night / Dusk-Dawn / Real Rain / Heavy Weather Fog)
      -- Daytime tunnel raycasts are intentionally disabled so highway gantries/overpasses on Shutoko C1
      -- NEVER blast 15-30 dynamic AI spotlights in broad daylight; state guards eliminate 1.5s IPC spam.
      if signalsOn then
        local needDayForced = (not envIsNight) and (envIsDuskOrDawn or envIsRainOrFog)

        if envIsNight then
          if tr.lightsMode ~= "night" or not tv.headlights then
            queueVehLua(veh, 'electrics.setLightsState(1)')
            tv.headlights = true
            tr.lightsForced = true
            tr.lightsMode = "night"
          end
        elseif needDayForced then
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
          if tr.lightsMode ~= "day_off" or tr.lightsForced then
            queueVehLua(veh, 'electrics.setLightsState(0)')
            tv.headlights = false
            tr.lightsForced = false
            tr.lightsMode = "day_off"
          end
        end
      end

      -- Signaled Intentional Lane Change Evaluation (Multi-lane Highway Segments)
      if signalsOn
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
          local chance = blockedAhead and math.min(0.75, style.laneChangeChance * 2.5) or (style.laneChangeChance * 0.45)

          if math.random() < chance then
            local passingDir = isRHD and 1 or -1
            local outerDir = -passingDir
            local tryDirs = {}

            if blockedAhead then
              tryDirs[1] = passingDir
              tryDirs[2] = outerDir
            else
              if math.random() < 0.5 then
                tryDirs[1] = passingDir
                tryDirs[2] = outerDir
              else
                tryDirs[1] = outerDir
                tryDirs[2] = passingDir
              end
            end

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

      -- Far-behind or out-of-range highway recycling candidate (capped to max 1 vehicle per tick below)
      if recycleOn and px and (longDist < behindThresh or distSq > maxDistSq) then
        local lastRec = rt.recycleCooldowns[vehId]
        if not lastRec or (rt.simClock - lastRec) >= C.RECYCLE_COOLDOWN_SEC then
          local prio = math.max(-longDist, math.sqrt(distSq))
          if not bestRecycle or prio > bestRecycle.priority then
            bestRecycle = { vehId = vehId, tv = tv, priority = prio }
          end
        end
      end
    end
  end

  if bestRecycle then
    recycleVehicleAhead(
      bestRecycle.vehId,
      bestRecycle.tv,
      baseMps,
      playerPos,
      playerVelDir,
      playerSpeed,
      maxDist,
      loopSouthGuardActive,
      rt.loopBlockedPts
    )
  end

  -- Prune tracking tables for despawned traffic IDs
  for id, _ in pairs(rt.tracked) do
    if not seenIds[id] then
      rt.tracked[id] = nil
    end
  end
  for id, _ in pairs(rt.recycleCooldowns) do
    if not seenIds[id] then
      rt.recycleCooldowns[id] = nil
    end
  end

  rt.activeCount = aiCount
  rt.isActive = (aiCount > 0)
end

function M.getTrafficStatus()
  return {
    active = rt.isActive,
    count = rt.activeCount,
  }
end

function M.onTrafficStarted()
  if rt.lastCfg then
    M.applyTrafficVars(rt.lastCfg)
    rt.varsNeedReapply = false
  end
end

function M.onVehicleGroupSpawned(vehIds, groupId, groupName)
  if groupName == "autoTraffic" and rt.lastCfg then
    M.applyTrafficVars(rt.lastCfg)
    rt.varsNeedReapply = false
  end
end

function M.onExtensionLoaded()
  resetTracking()
  logInfo("NoHesi v4.3.1 realistic highway traffic AI extension loaded.")
end

function M.onWorldReadyState(readyState)
  if readyState == 0 or readyState == 2 then
    resetTracking()
    rt.isActive = false
    rt.activeCount = 0
    rt.varsNeedReapply = false
    if readyState == 0 then
      rt.lastCfg = nil
    end
  end
end

return M
