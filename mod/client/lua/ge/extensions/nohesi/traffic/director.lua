-- NoHesi v6.4.1 - Highway Slot Traffic Director & Occlusion-First Wave Spawner
-- BeamNG.drive v0.41 Client GE Lua Extension
--
-- Features (v6.4.0 Overhaul):
--   * Occlusion-first (castRayStatic) deep forward-horizon wave spawner (320-650m, walk 720m)
--     with heavy player-lane avoidance (< 450m) & velocity-scaled MP Guest forward-cone exclusion
--   * Dynamic VLua micro-controller (nohesiTrafficCtrl) dispatch with C1 Bezier edge-junction smoothing,
--     front-bumper velocity-scaled lookahead (15-34m), and full 210m curvature horizon (0.54 G)
--   * Zero unprovoked shuffles (LC_SHUFFLE_PROB_PER_SEC = 0.0), continuous safeMaxLat slew,
--     edge re-lock curLatM resync, and real overtake state machine (quintic minimum-jerk 4.2-5.4s)
--   * Combined 15-20 km/h organic speed variation (per-car personality +/-9..10 km/h + slow dual-sine
--     breathing +/-6..7.5 km/h slew-limited <= 0.35 m/s^2, zero phantom brake lights via coasting)

local M = {}

local C = {
  LOG_TAG = "nohesi_traffic_director",

  GRID_CELL = 100.0,
  GRID_OFFSET = 100000,
  GRID_STRIDE = 262144,
  GRID_MAX_SPAN = 20,

  MIN_DRIVABILITY = 0.45,
  LANE_WIDTH_DIV = 2.95,
  LANE_WIDTH_BIAS = 0.05,
  MAX_LANES = 4,
  EDGE_GUARDRAIL_MARGIN = 1.15,

  DEFAULT_MAX_DIST = 18.0,
  DEFAULT_MAX_DZ = 4.5,
  DEFAULT_MIN_DOT = 0.35,

  -- Forward wave spawner constants (zero pop-in horizon + occlusion-first + MP guest cone)
  WAVE_WALK_MIN_M = 240.0,
  WAVE_WALK_MAX_M = 720.0,
  WAVE_CAND_MIN_M = 320.0,
  WAVE_CAND_OCCLUDED_MIN_M = 240.0,
  WAVE_CAND_MAX_M = 650.0,
  WAVE_CAND_STEP_M = 25.0,
  WAVE_SPEED_HORIZON_S = 5.5,
  WAVE_SAME_LANE_CLEAR_M = 40.0,
  WAVE_ADJ_LANE_STAGGER_M = 16.0,
  WAVE_MIN_3D_CLEAR_M = 24.0,
  WAVE_MIN_PLAYER_CLEAR_M = 220.0,
  WAVE_MIN_PLAYER_VISIBLE_CLEAR_M = 260.0,
  WAVE_PLAYER_LANE_PENALTY_DIST_M = 450.0,
  WAVE_OCCLUDED_BONUS = -420.0,
  WAVE_RAY_BUDGET = 8,
  WAVE_MIN_REMOTE_PLAYER_CLEAR_M = 65.0,
  WAVE_REMOTE_CONE_MIN_M = 260.0,
  WAVE_REMOTE_CONE_TIME_S = 4.5,
  WAVE_REMOTE_CONE_HALF_W_M = 14.0,
  WAVE_REMOTE_CONE_BACK_M = 20.0,
  WAVE_REMOTE_PLAYER_DZ_M = 12.0,
  WAVE_RECENT_TTL_SEC = 1.10,

  -- Shutoko Loop containment & blocked points
  BLOCKED_Z_TOL_M = 5.5,
  BLOCKED_DEFAULT_RADIUS_M = 28.0,
  BLOCKED_OBB_AABB_M = 35.0,
  BLOCKED_OBB_FWD_MIN_M = -5.0,
  BLOCKED_OBB_FWD_MAX_M = 25.0,
  BLOCKED_OBB_LAT_MARGIN_M = 0.25,
  BLOCKED_HEADING_DOT = 0.25,
  BLOCKED_LOOKAHEAD_HOPS = 10,
  BLOCKED_LOOKAHEAD_DIST_M = 450.0,

  -- Speed tier & combined organic variation bounds
  MIN_CRUISE_KMH = 65.0,
  MAX_CRUISE_KMH = 180.0,
  DRIFT_PERIOD1_MIN_S = 20.0,
  DRIFT_PERIOD1_MAX_S = 32.0,
  DRIFT_PERIOD2_MIN_S = 36.0,
  DRIFT_PERIOD2_MAX_S = 54.0,
  ORGANIC_ACCEL_LIMIT_MPS2 = 0.35, -- strictly <= 0.35 m/s^2 for organic speed breathing
  PASSING_ACCEL_LIMIT_MPS2 = 0.90, -- gentle ramp for overtake passing boost

  -- 20 Hz director loop
  STEP_INTERVAL_SEC = 0.05,
  STEP_MAX_DT_SEC = 0.20,
  OFF_HIGHWAY_RELEASE_SEC = 2.50,
  RELOCK_MAX_DIST = 26.0,
  RELOCK_MAX_DZ = 6.0,
  RELOCK_MIN_DOT = 0.15,
  FORK_OVERRIDE_DIST_M = 4.0,
  LAT_SLEW_MAX_MPS = 0.85,
  SAFE_LAT_SLEW_MPS = 0.90,

  -- Velocity-scaled front-bumper lookahead, C1 Bezier cornering & 210m curvature scan
  LOOKAHEAD_KV = 0.65,
  LOOKAHEAD_MIN_M = 15.0,
  LOOKAHEAD_MAX_M = 34.0,
  LOOKAHEAD_FRONT_OFFSET_M = 2.2,
  LOOKAHEAD_MAX_SAGITTA_M = 0.65,
  EDGE_JUNCTION_BLEND_M = 6.0,
  CURVE_WALK_MAX_M = 210.0,
  CURVE_LAT_G = 0.54 * 9.81,
  CURVE_DECEL_MPS2 = 2.60,
  CURVE_CAP_MAX_DROP_MPS2 = 5.0,

  -- Same-lane Frenet IDM car-following
  IDM_MAX_RANGE_M = 95.0,
  IDM_DECK_DZ_M = 3.5,
  IDM_SAME_LANE_LAT_M = 1.55,
  IDM_VEHICLE_LEN_M = 4.8,
  IDM_MIN_GAP_M = 11.0,
  IDM_TIME_HEADWAY_S = 1.12,
  IDM_MAX_ACC = 2.2,
  IDM_COMFORT_DEC = 3.2,

  -- Overtake-only state machine (ZERO random shuffles, early blinker, quintic minimum-jerk)
  LC_SHUFFLE_PROB_PER_SEC = 0.0,
  LC_SIGNAL_SEC = 1.70,
  LC_RETURN_SIGNAL_SEC = 1.65,
  LC_SHIFT_MIN_SEC = 4.20,
  LC_SHIFT_MAX_SEC = 5.40,
  LC_SHIFT_DIST_M = 115.0,
  LC_ABORT_RETURN_SEC = 2.20,
  LC_ABORT_MAX_PROGRESS = 0.25,
  LC_COOLDOWN_MIN_SEC = 6.0,
  LC_COOLDOWN_MAX_SEC = 12.0,
  LC_REAR_CLEAR_M = 38.0,
  LC_FRONT_CLEAR_M = 28.0,
  LC_RETURN_FRONT_CLEAR_M = 62.0,
  LC_PLAYER_CORRIDOR_M = 125.0,
  LC_PLAYER_CLOSING_MPS = 12.0,
  LC_TRIGGER_GAP_MIN_M = 58.0,
  LC_TRIGGER_GAP_TIME_S = 2.0,
  LC_TRIGGER_SPEED_DIFF_MPS = 2.2,
  LC_PASSING_BOOST_MPS = 3.33,
  LC_PASS_CLEAR_AHEAD_M = 22.0,
  LC_PASS_MIN_HOLD_SEC = 1.0,
  LC_PASS_MAX_SEC = 14.0,
  LC_MIN_CURVE_RADIUS_M = 115.0,
  LC_FORK_NARROW_LOOKAHEAD_M = 80.0,

  -- Fallback targetFollowControl deadband (used only if VLua nohesiTrafficCtrl is not yet loaded)
  COAST_DEADBAND_MPS = 1.5,
  BRAKE_GAIN = 0.06,
  BRAKE_MIN_STEP = 0.0,
  BRAKE_MAX_STEP = 0.30,
  EMERGENCY_BRAKE_GAP_M = 10.5,
  EMERGENCY_BRAKE_MIN_STEP = 0.75,
  EMERGENCY_BRAKE_MAX_STEP = 1.0,
  ACCEL_MAX_STEP = 4.5,
}

local STYLE_TUNING = {
  realistic = {
    personalitySpanKmh = 8.5,
    driftAmpKmh = 6.0,
    passBoostMps = 2.80,
    cooldownMin = 9.0,
    cooldownMax = 15.0,
    rearClearM = 44.0,
    idmHeadwayS = 1.24,
  },
  highway_flow = {
    personalitySpanKmh = 9.5,
    driftAmpKmh = 6.5,
    passBoostMps = 3.33,
    cooldownMin = 6.0,
    cooldownMax = 11.5,
    rearClearM = 38.0,
    idmHeadwayS = 1.12,
  },
  aggressive = {
    personalitySpanKmh = 10.0,
    driftAmpKmh = 7.5,
    passBoostMps = 3.90,
    cooldownMin = 4.0,
    cooldownMax = 8.0,
    rearClearM = 32.0,
    idmHeadwayS = 0.98,
  },
}

local st = {
  graphBuilt = false,
  graphMapRef = nil,
  graphLevelKey = nil,
  graphEdges = 0,
  isRightHandDrive = false,

  edges = {},
  outEdges = {},
  edgeByPair = {},
  grid = {},
  visitMark = {},
  visitId = 0,

  barriersValid = false,
  barriersFingerprint = nil,
  barriersRef = nil,
  barriersCount = 0,
  barriersLoopActive = false,

  slots = {},
  recentSpawns = {},
  simClock = 0.0,
  stepAccum = 0.0,

  slotDirectedCount = 0,
  forwardWaveSpawns = 0,
  laneChangesActive = 0,
  spawnLaneCursor = 0,
}

-- Reusable scratch buffers to keep 20 Hz hot path allocation-free
local scratch = {
  seenIds = {},
  curvePtsX = {},
  curvePtsY = {},
  curvePtsD = {},
  curvePtsCount = 0,
  walkedEdges = {},
  walkedStartS = {},
  walkedStartD = {},
  walkedEndD = {},
  walkedCount = 0,
  laneCounts = { 0, 0, 0, 0 },
  laneDirs = { 0, 0 },
  rayStart = nil,
  rayDir = nil,
}

local POLY_SAMPLE_DISTS = {
  10.0, 20.0, 30.0, 40.0, 50.0, 60.0, 70.0, 80.0,
  95.0, 115.0, 135.0, 155.0, 175.0, 195.0, 210.0,
}

-- 40m macro-chord index triples into ptsX/ptsY/ptsD (full 0..210m horizon)
-- 1=0, 3=20, 5=40, 7=60, 9=80, 10=95, 11=115, 12=135, 13=155, 14=175, 15=195, 16=210
local MACRO_CHORDS = {
  { 1, 5, 9 },    -- 0 - 40 - 80m
  { 3, 7, 10 },   -- 20 - 60 - 95m
  { 5, 9, 11 },   -- 40 - 80 - 115m
  { 7, 10, 12 },  -- 60 - 95 - 135m
  { 9, 11, 13 },  -- 80 - 115 - 155m
  { 10, 12, 14 }, -- 95 - 135 - 175m
  { 11, 13, 15 }, -- 115 - 155 - 195m
  { 12, 14, 16 }, -- 135 - 175 - 210m
}

-- ============================================================================
-- Math & Low-Level Helpers
-- ============================================================================

local function logInfo(msg)
  if type(log) == "function" then
    log("I", C.LOG_TAG, tostring(msg))
  end
end

local function isFinite(val)
  return type(val) == "number" and val == val and val ~= math.huge and val ~= -math.huge
end

local function clamp(val, lo, hi)
  if not isFinite(val) then return lo end
  if val < lo then return lo end
  if val > hi then return hi end
  return val
end

local function quinticEase(u)
  local t = clamp(u, 0.0, 1.0)
  return t * t * t * (10.0 + t * (-15.0 + 6.0 * t))
end

local function normalize2D(x, y)
  local nx = tonumber(x) or 0.0
  local ny = tonumber(y) or 0.0
  local lenSq = nx * nx + ny * ny
  if lenSq > 1e-8 then
    local inv = 1.0 / math.sqrt(lenSq)
    return nx * inv, ny * inv, true
  end
  return 0.0, 1.0, false
end

local function extractXYZ(v)
  if v == nil then
    return nil, nil, nil
  end
  local x = tonumber(v.x) or tonumber(v.px)
  local y = tonumber(v.y) or tonumber(v.py)
  local z = tonumber(v.z) or tonumber(v.pz)
  if x and y then
    return x, y, z or 0.0
  end
  if v.pos ~= nil then
    local px = tonumber(v.pos.x)
    local py = tonumber(v.pos.y)
    local pz = tonumber(v.pos.z)
    if px and py then
      return px, py, pz or 0.0
    end
  end
  return nil, nil, nil
end

local function gridCellKey(gx, gy)
  return (gx + C.GRID_OFFSET) * C.GRID_STRIDE + (gy + C.GRID_OFFSET)
end

local function queueVehLua(vehObj, cmd)
  if vehObj and type(vehObj.queueLuaCommand) == "function" and type(cmd) == "string" then
    pcall(vehObj.queueLuaCommand, vehObj, cmd)
  end
end

local function getVehicleObj(vehId, maybeObj)
  if maybeObj and type(maybeObj.queueLuaCommand) == "function" then
    return maybeObj
  end
  if be and type(be.getObjectByID) == "function" and type(vehId) == "number" then
    local ok, obj = pcall(be.getObjectByID, be, vehId)
    if ok and obj then
      return obj
    end
  end
  return nil
end

local function sendBlinkerCmd(vehObj, dir)
  -- Verified against BeamNG v0.41 lua/vehicle/electrics.lua:173-250, 795-805:
  -- set_warn_signal / set_left_signal / set_right_signal take STRICT Lua booleans!
  if dir == -1 then
    queueVehLua(
      vehObj,
      "if electrics then if electrics.set_warn_signal then electrics.set_warn_signal(false) end if electrics.set_left_signal then electrics.set_left_signal(true,false) end end"
    )
  elseif dir == 1 then
    queueVehLua(
      vehObj,
      "if electrics then if electrics.set_warn_signal then electrics.set_warn_signal(false) end if electrics.set_right_signal then electrics.set_right_signal(true,false) end end"
    )
  else
    queueVehLua(
      vehObj,
      "if electrics then if electrics.set_left_signal then electrics.set_left_signal(false) end if electrics.set_right_signal then electrics.set_right_signal(false) end end"
    )
  end
end

local function resolveStyleAndRisk(cfg)
  local styleKey = (type(cfg) == "table" and type(cfg.trafficAiStyle) == "string") and cfg.trafficAiStyle or "highway_flow"
  local tune = STYLE_TUNING[styleKey] or STYLE_TUNING.highway_flow
  local risk = clamp(tonumber(cfg and cfg.trafficRisk) or 0.60, 0.20, 1.00)
  local riskDelta = risk - 0.60 -- [-0.40, +0.40]
  local cooldownScale = clamp(1.0 - riskDelta * 0.35, 0.72, 1.25)
  local rearClearM = clamp(tune.rearClearM * (1.0 - riskDelta * 0.20), 28.0, 52.0)
  local idmHeadwayS = clamp(tune.idmHeadwayS * (1.0 - riskDelta * 0.22), 0.85, 1.45)
  return tune, risk, cooldownScale, rearClearM, idmHeadwayS
end

local function drawDriverPersonalityKmh(spanKmh)
  local span = tonumber(spanKmh) or 9.5
  -- Mild triangular-blended uniform across [-span, +span] for rich natural speed spread
  local u = 0.65 * (math.random() * 2.0 - 1.0) + 0.35 * (math.random() - math.random())
  return clamp(u * span, -span, span)
end

local function initOrganicDriftParams()
  local p1 = C.DRIFT_PERIOD1_MIN_S + math.random() * (C.DRIFT_PERIOD1_MAX_S - C.DRIFT_PERIOD1_MIN_S)
  local p2 = C.DRIFT_PERIOD2_MIN_S + math.random() * (C.DRIFT_PERIOD2_MAX_S - C.DRIFT_PERIOD2_MIN_S)
  return math.random() * 6.2831853,
    math.random() * 6.2831853,
    6.2831853 / p1,
    6.2831853 / p2
end

-- ============================================================================
-- Level & RHD Detection
-- ============================================================================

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

local function detectRightHandDrive(levelKey)
  local lvl = levelKey or getCurrentLevelKey()

  if type(core_levels) == "table" and lvl ~= "" then
    if type(core_levels.getLevelByName) == "function" then
      local okL, lInfo = pcall(core_levels.getLevelByName, lvl)
      if okL and type(lInfo) == "table" then
        if type(lInfo.roadRules) == "table" and lInfo.roadRules.rightHandDrive == true then
          return true
        end
        if lInfo.rightHandDrive == true then
          return true
        end
        if type(lInfo.infoPath) == "string" and type(jsonReadFile) == "function" then
          local okJ, jInfo = pcall(jsonReadFile, lInfo.infoPath)
          if okJ and type(jInfo) == "table" then
            if type(jInfo.roadRules) == "table" and jInfo.roadRules.rightHandDrive == true then
              return true
            end
            if jInfo.rightHandDrive == true then
              return true
            end
          end
        end
      end
    end
  end

  if lvl ~= "" and not lvl:find("/", 1, true) and type(jsonReadFile) == "function" then
    local okJ, jInfo = pcall(jsonReadFile, "levels/" .. lvl .. "/info.json")
    if okJ and type(jInfo) == "table" then
      if type(jInfo.roadRules) == "table" and jInfo.roadRules.rightHandDrive == true then
        return true
      end
      if jInfo.rightHandDrive == true then
        return true
      end
    end
  end

  if type(map) == "table" and type(map.getRoadRules) == "function" then
    local okR, rules = pcall(map.getRoadRules)
    if okR and type(rules) == "table" and rules.rightHandDrive == true then
      return true
    end
  end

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

function M.isRightHandDrive()
  if st.graphBuilt then
    return st.isRightHandDrive == true
  end
  return detectRightHandDrive(getCurrentLevelKey())
end

-- ============================================================================
-- Lane Geometry & Combined Organic Speed Model (Personality + Dual-Sine Drift)
-- ============================================================================

local function computeLaneCount(width)
  local w = tonumber(width) or 6.0
  local n = math.floor(w / C.LANE_WIDTH_DIV + C.LANE_WIDTH_BIAS)
  if n < 1 then return 1 end
  if n > C.MAX_LANES then return C.MAX_LANES end
  return n
end

local function laneIdxToLatNorm(laneIdx, lanes)
  if lanes <= 1 then
    return 0.0
  end
  local idx = clamp(laneIdx, 1, lanes)
  return (2.0 * (idx - 1) / (lanes - 1)) - 1.0
end

local function computeSafeMaxLat(width, lanes)
  if lanes <= 1 then
    return 0.0
  end
  local maxLatOffset = math.max(0.0, (width * 0.5) - C.EDGE_GUARDRAIL_MARGIN)
  local outerLaneCenter = ((lanes - 1) / (2.0 * lanes)) * width
  return math.min(maxLatOffset, outerLaneCenter)
end

local function latNormToLatMeters(latNorm, width, lanes)
  if lanes <= 1 then
    return 0.0
  end
  local maxLat = computeSafeMaxLat(width, lanes)
  return clamp(latNorm, -1.0, 1.0) * maxLat
end

local function laneIdxToLatMeters(laneIdx, width, lanes)
  return latNormToLatMeters(laneIdxToLatNorm(laneIdx, lanes), width, lanes)
end

local function latMetersToNearestLane(latOffset, width, lanes)
  if lanes <= 1 then
    return 1, 0.0
  end
  local maxLat = computeSafeMaxLat(width, lanes)
  if maxLat < 0.05 then
    return 1, 0.0
  end
  local rawNorm = clamp(latOffset / maxLat, -1.0, 1.0)
  local idx = math.floor(((rawNorm + 1.0) * 0.5) * (lanes - 1) + 1.5)
  idx = clamp(idx, 1, lanes)
  return idx, rawNorm
end

local function computeLaneBaseKmh(laneIdx, lanes, isRHD, cfg)
  local baseKmh = tonumber(cfg and cfg.trafficSpeedKmh) or 115.0
  local mult = 1.0
  if lanes >= 2 then
    local normPos = (clamp(laneIdx, 1, lanes) - 1) / (lanes - 1) -- 0 = leftmost, 1 = rightmost
    if isRHD then
      -- RHD (Shutoko C1): left = slow (0.86x), middle = 1.00x, right = fast (1.14x)
      mult = 0.86 + 0.28 * normPos
    else
      -- LHD (US/EU): left = fast (1.14x), middle = 1.00x, right = slow (0.86x)
      mult = 1.14 - 0.28 * normPos
    end
  end
  return baseKmh * mult
end

local function computeLaneCruiseMps(laneIdx, lanes, isRHD, cfg, personalityKmh, driftKmh)
  local varianceOn = (cfg == nil) or (cfg.smartTrafficVariance ~= false)
  local laneBaseKmh = computeLaneBaseKmh(laneIdx, lanes, isRHD, cfg)
  local totalKmh = laneBaseKmh
  if varianceOn then
    totalKmh = laneBaseKmh + (tonumber(personalityKmh) or 0.0) + (tonumber(driftKmh) or 0.0)
  end
  return clamp(totalKmh, C.MIN_CRUISE_KMH, C.MAX_CRUISE_KMH) / 3.6
end

-- ============================================================================
-- Graph Construction & Spatial Grid
-- ============================================================================

function M.reset()
  st.graphBuilt = false
  st.graphMapRef = nil
  st.graphLevelKey = nil
  st.graphEdges = 0
  st.isRightHandDrive = false

  st.edges = {}
  st.outEdges = {}
  st.edgeByPair = {}
  st.grid = {}
  st.visitMark = {}
  st.visitId = 0

  st.barriersValid = false
  st.barriersFingerprint = nil
  st.barriersRef = nil
  st.barriersCount = 0
  st.barriersLoopActive = false

  st.slots = {}
  st.recentSpawns = {}
  st.simClock = 0.0
  st.stepAccum = 0.0

  st.slotDirectedCount = 0
  st.forwardWaveSpawns = 0
  st.laneChangesActive = 0
  st.spawnLaneCursor = 0
end

function M.clearSlots()
  if st.graphBuilt then
    local curLevelKey = getCurrentLevelKey()
    if curLevelKey ~= "" and st.graphLevelKey ~= nil and curLevelKey ~= st.graphLevelKey then
      M.reset()
      return
    end
  end

  for vehId in pairs(st.slots) do
    local vehObj = getVehicleObj(vehId)
    if vehObj then
      queueVehLua(vehObj, "if nohesiTrafficCtrl and nohesiTrafficCtrl.disable then nohesiTrafficCtrl.disable(false) end")
    end
  end

  st.slots = {}
  st.recentSpawns = {}
  st.simClock = 0.0
  st.stepAccum = 0.0

  st.slotDirectedCount = 0
  st.forwardWaveSpawns = 0
  st.laneChangesActive = 0
  st.spawnLaneCursor = 0
end

function M.ensureGraph()
  if st.graphBuilt then
    return true
  end
  if type(map) ~= "table" or type(map.getMap) ~= "function" then
    return false
  end
  local okMap, mapData = pcall(map.getMap)
  if not okMap or type(mapData) ~= "table" or type(mapData.nodes) ~= "table" then
    return false
  end
  local nodes = mapData.nodes
  if next(nodes) == nil then
    return false
  end

  local curLevelKey = getCurrentLevelKey()
  local edges = {}
  local outEdges = {}
  local edgeByPair = {}
  local grid = {}
  local cellSize = C.GRID_CELL
  local edgeCount = 0

  for n1, node1 in pairs(nodes) do
    if type(node1) == "table" and type(node1.links) == "table" then
      for n2, link in pairs(node1.links) do
        if type(link) == "table"
          and (tonumber(link.drivability) or 0.0) >= C.MIN_DRIVABILITY
          and link.oneWay == true
          and link.inNode ~= nil
        then
          local inId = link.inNode
          local outId = link.outNode or ((inId == n1) and n2 or n1)
          local existingRow = edgeByPair[inId]
          if outId ~= nil and inId ~= outId and not (existingRow and existingRow[outId]) then
            local inNodeObj = nodes[inId]
            local outNodeObj = nodes[outId]
            local p1 = link.inPos or (inNodeObj and inNodeObj.pos)
            local p2 = link.outPos or (outNodeObj and outNodeObj.pos)
            if p1 ~= nil and p2 ~= nil then
              local x1, y1, z1 = tonumber(p1.x) or 0.0, tonumber(p1.y) or 0.0, tonumber(p1.z) or 0.0
              local x2, y2, z2 = tonumber(p2.x) or 0.0, tonumber(p2.y) or 0.0, tonumber(p2.z) or 0.0
              local dx, dy, dz = x2 - x1, y2 - y1, z2 - z1
              local len2dSq = dx * dx + dy * dy
              local len3dSq = len2dSq + dz * dz

              if len2dSq > 0.01 and len3dSq > 0.04 then
                local len2d = math.sqrt(len2dSq)
                local len3d = math.sqrt(len3dSq)
                local inv2d = 1.0 / len2d
                local inv3d = 1.0 / len3d
                local dir2dX = dx * inv2d
                local dir2dY = dy * inv2d

                local r1 = tonumber(link.inRadius) or (inNodeObj and tonumber(inNodeObj.radius)) or 3.0
                local r2 = tonumber(link.outRadius) or (outNodeObj and tonumber(outNodeObj.radius)) or r1
                if r1 < 1.25 then r1 = 1.25 end
                if r2 < 1.25 then r2 = 1.25 end
                local avgWidth = r1 + r2

                edgeCount = edgeCount + 1
                local edge = {
                  idx = edgeCount,
                  n1 = inId,
                  n2 = outId,
                  p1 = p1,
                  p2 = p2,
                  x1 = x1, y1 = y1, z1 = z1,
                  x2 = x2, y2 = y2, z2 = z2,
                  dx = dx, dy = dy, dz = dz,
                  minZ = (z1 < z2) and z1 or z2,
                  maxZ = (z1 > z2) and z1 or z2,
                  len = len3d,
                  len2d = len2d,
                  len2dSq = len2dSq,
                  dirX = dx * inv3d,
                  dirY = dy * inv3d,
                  dirZ = dz * inv3d,
                  dir2dX = dir2dX,
                  dir2dY = dir2dY,
                  rightX = dir2dY,
                  rightY = -dir2dX,
                  r1 = r1,
                  r2 = r2,
                  width = avgWidth,
                  lanes = computeLaneCount(avgWidth),
                  blocked = false,
                  leadsToBlock = false,
                }
                edges[edgeCount] = edge

                local outs = outEdges[inId]
                if not outs then
                  outs = {}
                  outEdges[inId] = outs
                end
                outs[#outs + 1] = edgeCount

                local row = edgeByPair[inId]
                if not row then
                  row = {}
                  edgeByPair[inId] = row
                end
                row[outId] = edgeCount

                local minGx = math.floor(((x1 < x2) and x1 or x2) / cellSize)
                local maxGx = math.floor(((x1 > x2) and x1 or x2) / cellSize)
                local minGy = math.floor(((y1 < y2) and y1 or y2) / cellSize)
                local maxGy = math.floor(((y1 > y2) and y1 or y2) / cellSize)

                if (maxGx - minGx) > C.GRID_MAX_SPAN then maxGx = minGx + C.GRID_MAX_SPAN end
                if (maxGy - minGy) > C.GRID_MAX_SPAN then maxGy = minGy + C.GRID_MAX_SPAN end

                for gx = minGx, maxGx do
                  for gy = minGy, maxGy do
                    local key = gridCellKey(gx, gy)
                    local bucket = grid[key]
                    if not bucket then
                      bucket = {}
                      grid[key] = bucket
                    end
                    bucket[#bucket + 1] = edgeCount
                  end
                end
              end
            end
          end
        end
      end
    end
  end

  st.edges = edges
  st.outEdges = outEdges
  st.edgeByPair = edgeByPair
  st.grid = grid
  st.visitMark = {}
  st.visitId = 0
  st.graphEdges = edgeCount
  st.graphMapRef = nodes
  st.graphLevelKey = curLevelKey
  st.isRightHandDrive = detectRightHandDrive(curLevelKey)
  st.graphBuilt = true

  st.barriersValid = false
  st.barriersFingerprint = nil
  st.barriersRef = nil
  st.barriersCount = 0
  st.barriersLoopActive = false

  st.slots = {}
  st.recentSpawns = {}
  st.slotDirectedCount = 0
  st.laneChangesActive = 0

  logInfo(string.format(
    "Graph built for level='%s': %d one-way highway edges, RHD=%s",
    tostring(curLevelKey),
    edgeCount,
    tostring(st.isRightHandDrive)
  ))
  return true
end

-- ============================================================================
-- Blocked Points, Shutoko Loop Guard & Precomputed Static Edge Flags
-- ============================================================================

local function isPointBlocked(x, y, z, dir2dX, dir2dY, blockedPoints)
  if type(blockedPoints) ~= "table" or #blockedPoints == 0 then
    return false
  end

  local hasDir = (dir2dX ~= nil and dir2dY ~= nil)
  local aabbLim = C.BLOCKED_OBB_AABB_M
  for i = 1, #blockedPoints do
    local bp = blockedPoints[i]
    if type(bp) == "table" and type(bp.x) == "number" and type(bp.y) == "number" then
      local dx = x - bp.x
      local dy = y - bp.y
      if math.abs(dx) <= aabbLim and math.abs(dy) <= aabbLim then
        local dz = (type(bp.z) == "number") and math.abs(z - bp.z) or 0.0
        if dz <= C.BLOCKED_Z_TOL_M then
          local inBox = false
          if type(bp.hx) == "number" and type(bp.hy) == "number" and type(bp.width) == "number" and bp.width > 0 then
            local fwd = dx * bp.hx + dy * bp.hy
            local lat = dx * bp.hy - dy * bp.hx
            local halfW = (bp.width * 0.5) + C.BLOCKED_OBB_LAT_MARGIN_M
            inBox = (fwd >= C.BLOCKED_OBB_FWD_MIN_M and fwd <= C.BLOCKED_OBB_FWD_MAX_M)
              and (math.abs(lat) <= halfW)
          else
            local r = tonumber(bp.radius) or C.BLOCKED_DEFAULT_RADIUS_M
            inBox = (dx * dx + dy * dy) <= (r * r)
          end
          if inBox then
            local sameDir = true
            if hasDir and type(bp.hx) == "number" and type(bp.hy) == "number" then
              sameDir = (dir2dX * bp.hx + dir2dY * bp.hy) > C.BLOCKED_HEADING_DOT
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

local function isEdgeBlockedRaw(edge, blockedPoints)
  if not edge then
    return true
  end
  if type(blockedPoints) ~= "table" or #blockedPoints == 0 then
    return false
  end
  if isPointBlocked(edge.x1, edge.y1, edge.z1, edge.dir2dX, edge.dir2dY, blockedPoints) then
    return true
  end
  local mx = (edge.x1 + edge.x2) * 0.5
  local my = (edge.y1 + edge.y2) * 0.5
  local mz = (edge.z1 + edge.z2) * 0.5
  if isPointBlocked(mx, my, mz, edge.dir2dX, edge.dir2dY, blockedPoints) then
    return true
  end
  if isPointBlocked(edge.x2, edge.y2, edge.z2, edge.dir2dX, edge.dir2dY, blockedPoints) then
    return true
  end
  return false
end

local function computeBarriersFingerprint(blockedPoints, loopFlag)
  local bpCount = (type(blockedPoints) == "table") and #blockedPoints or 0
  if not loopFlag and bpCount == 0 then
    return "none"
  end
  local parts = {
    loopFlag and "1" or "0",
    tostring(bpCount),
  }
  for i = 1, bpCount do
    local bp = blockedPoints[i]
    if type(bp) == "table" then
      parts[#parts + 1] = string.format(
        "%.1f,%.1f,%.1f,%.2f,%.2f,%.1f,%.1f",
        tonumber(bp.x) or 0.0,
        tonumber(bp.y) or 0.0,
        tonumber(bp.z) or 0.0,
        tonumber(bp.hx) or 0.0,
        tonumber(bp.hy) or 0.0,
        tonumber(bp.width) or 0.0,
        tonumber(bp.radius) or 0.0
      )
    end
  end
  return table.concat(parts, "|")
end

local function ensureBarrierFlags(blockedPoints, loopActive)
  if not st.graphBuilt or st.graphEdges == 0 then
    return
  end

  local loopFlag = (loopActive == true)
  local bpTable = (type(blockedPoints) == "table") and blockedPoints or nil
  local bpCount = bpTable and #bpTable or 0

  if st.barriersValid
    and st.barriersRef == bpTable
    and st.barriersCount == bpCount
    and st.barriersLoopActive == loopFlag
  then
    return
  end

  local fp = computeBarriersFingerprint(bpTable, loopFlag)
  if st.barriersValid and st.barriersFingerprint == fp then
    st.barriersRef = bpTable
    st.barriersCount = bpCount
    st.barriersLoopActive = loopFlag
    return
  end

  local edges = st.edges
  local outEdges = st.outEdges
  local edgeCount = st.graphEdges
  local hasGuard = (bpCount > 0)

  if not hasGuard then
    for i = 1, edgeCount do
      local e = edges[i]
      e.blocked = false
      e.leadsToBlock = false
    end
  else
    for i = 1, edgeCount do
      local e = edges[i]
      e.blocked = isEdgeBlockedRaw(e, bpTable)
    end

    for i = 1, edgeCount do
      local startEdge = edges[i]
      if startEdge.blocked then
        startEdge.leadsToBlock = true
      else
        local leads = false
        local cur = startEdge
        local walked = cur.len
        for _ = 1, C.BLOCKED_LOOKAHEAD_HOPS do
          if walked >= C.BLOCKED_LOOKAHEAD_DIST_M then
            break
          end
          local outs = outEdges[cur.n2]
          if not outs or #outs == 0 then
            break
          end
          local bestNext = nil
          local bestDot = -2.0
          for k = 1, #outs do
            local cand = edges[outs[k]]
            if cand and cand.n2 ~= cur.n1 then
              local dot = cur.dir2dX * cand.dir2dX + cur.dir2dY * cand.dir2dY
              if dot > bestDot then
                bestDot = dot
                bestNext = cand
              end
            end
          end
          if not bestNext or bestDot < -0.15 then
            break
          end
          if bestNext.blocked then
            leads = true
            break
          end
          cur = bestNext
          walked = walked + cur.len
        end
        startEdge.leadsToBlock = leads
      end
    end
  end

  st.barriersValid = true
  st.barriersFingerprint = fp
  st.barriersRef = bpTable
  st.barriersCount = bpCount
  st.barriersLoopActive = loopFlag
end

local function pickNextEdge(curEdge)
  if not curEdge then
    return nil
  end
  local outs = st.outEdges[curEdge.n2]
  if not outs or #outs == 0 then
    return nil
  end

  local bestEdge = nil
  local bestScore = -1e9

  for i = 1, #outs do
    local cand = st.edges[outs[i]]
    if cand and cand.n2 ~= curEdge.n1 and not cand.leadsToBlock then
      local dot = curEdge.dir2dX * cand.dir2dX + curEdge.dir2dY * cand.dir2dY
      if dot >= -0.15 then
        local score = dot
        if dot > 0.72 and cand.width >= 5.5 then
          score = score + 0.04
        end
        if score > bestScore then
          bestScore = score
          bestEdge = cand
        end
      end
    end
  end

  return bestEdge
end

-- ============================================================================
-- O(1) Spatial Lookup: findAlignedEdge & isHighwayOneWay
-- ============================================================================

function M.findAlignedEdge(pos, dir, maxDist, maxDz, minDot)
  if not M.ensureGraph() or st.graphEdges == 0 then
    return nil
  end

  local px, py, pz = extractXYZ(pos)
  if not px then
    return nil
  end

  local limDist = tonumber(maxDist) or C.DEFAULT_MAX_DIST
  local limDz = tonumber(maxDz) or C.DEFAULT_MAX_DZ
  local limDot = tonumber(minDot) or C.DEFAULT_MIN_DOT
  local limDistSq = limDist * limDist

  local fx2, fy2, hasDir = 0.0, 1.0, false
  if dir ~= nil then
    local dx0 = tonumber(dir.x) or tonumber(dir.fx) or 0.0
    local dy0 = tonumber(dir.y) or tonumber(dir.fy) or 0.0
    fx2, fy2, hasDir = normalize2D(dx0, dy0)
  end

  local cellSize = C.GRID_CELL
  local cgx = math.floor(px / cellSize)
  local cgy = math.floor(py / cellSize)
  local cellRange = math.max(1, math.ceil(limDist / cellSize))

  st.visitId = st.visitId + 1
  local vId = st.visitId
  local visitMark = st.visitMark
  local grid = st.grid
  local edges = st.edges

  local bestEdge = nil
  local bestScore = 1e18
  local bestT = 0.0
  local bestDist2d = 0.0
  local bestLatOffset = 0.0

  for gx = cgx - cellRange, cgx + cellRange do
    for gy = cgy - cellRange, cgy + cellRange do
      local bucket = grid[gridCellKey(gx, gy)]
      if bucket then
        for i = 1, #bucket do
          local eIdx = bucket[i]
          if visitMark[eIdx] ~= vId then
            visitMark[eIdx] = vId
            local e = edges[eIdx]

            if pz >= (e.minZ - limDz - 1.0) and pz <= (e.maxZ + limDz + 1.0) then
              local dot = 1.0
              local dirOk = true
              if hasDir then
                dot = e.dir2dX * fx2 + e.dir2dY * fy2
                dirOk = (dot >= limDot)
              end

              if dirOk then
                local rx = px - e.x1
                local ry = py - e.y1
                local t = clamp((rx * e.dx + ry * e.dy) / e.len2dSq, 0.0, 1.0)
                local projX = e.x1 + e.dx * t
                local projY = e.y1 + e.dy * t
                local projZ = e.z1 + e.dz * t
                local dz = math.abs(pz - projZ)

                if dz <= limDz then
                  local ex = px - projX
                  local ey = py - projY
                  local dist2dSq = ex * ex + ey * ey

                  if dist2dSq <= limDistSq then
                    local dist2d = math.sqrt(dist2dSq)
                    local halfW = e.r1 + (e.r2 - e.r1) * t
                    local outside = math.max(0.0, dist2d - halfW)
                    local score = dist2d + outside * 2.5 + dz * 3.5 + (1.0 - dot) * 8.0

                    if score < bestScore then
                      bestScore = score
                      bestEdge = e
                      bestT = t
                      bestDist2d = dist2d
                      bestLatOffset = ex * e.rightX + ey * e.rightY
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

  if not bestEdge then
    return nil
  end

  local widthAtT = 2.0 * (bestEdge.r1 + (bestEdge.r2 - bestEdge.r1) * bestT)
  return {
    n1 = bestEdge.n1,
    n2 = bestEdge.n2,
    s = bestT * bestEdge.len,
    len = bestEdge.len,
    width = widthAtT,
    lanes = computeLaneCount(widthAtT),
    p1 = bestEdge.p1,
    p2 = bestEdge.p2,
    dirX = bestEdge.dirX,
    dirY = bestEdge.dirY,
    dirZ = bestEdge.dirZ,
    latOffset = bestLatOffset,
    dist2d = bestDist2d,
  }
end

function M.isHighwayOneWay(pos, dir)
  return M.findAlignedEdge(pos, dir, 18.0, 4.5, 0.25) ~= nil
end

-- ============================================================================
-- Surface Z Snap, Camera Occlusion & Velocity-Scaled MP Guest Cone Checks
-- ============================================================================

local function snapSurfaceZ(cx, cy, cz)
  if type(castRayStatic) == "function" and type(vec3) == "function" then
    local startV = scratch.rayStart
    local dirV = scratch.rayDir
    if not startV then
      startV = vec3(cx, cy, cz + 1.5)
      dirV = vec3(0, 0, -1)
      scratch.rayStart = startV
      scratch.rayDir = dirV
    else
      startV:set(cx, cy, cz + 1.5)
      dirV:set(0, 0, -1)
    end
    local ok, hitDist = pcall(castRayStatic, startV, dirV, 4.0)
    if ok and type(hitDist) == "number" and hitDist < 3.99 then
      local hitZ = (cz + 1.5) - hitDist
      if math.abs(hitZ - cz) <= 2.2 then
        return hitZ + 0.08
      end
    end
  end
  return cz + 0.15
end

local function getCameraOriginForLOS(px, py, pz)
  if core_camera and type(core_camera.getPosition) == "function" then
    local okC, cp = pcall(core_camera.getPosition)
    if okC and cp and isFinite(cp.x) and isFinite(cp.y) and isFinite(cp.z) then
      return cp.x, cp.y, cp.z
    end
  end
  return px, py, pz + 1.65
end

local function isPointOccludedFromCamera(camX, camY, camZ, tx, ty, tz)
  if type(castRayStatic) ~= "function" or type(vec3) ~= "function" then
    return false
  end
  local dx = tx - camX
  local dy = ty - camY
  local dz = (tz + 1.20) - camZ
  local distSq = dx * dx + dy * dy + dz * dz
  if distSq < 25.0 then
    return false
  end
  local dist = math.sqrt(distSq)
  local inv = 1.0 / dist
  local startV = scratch.rayStart
  local dirV = scratch.rayDir
  if not startV then
    startV = vec3(camX, camY, camZ)
    dirV = vec3(dx * inv, dy * inv, dz * inv)
    scratch.rayStart = startV
    scratch.rayDir = dirV
  else
    startV:set(camX, camY, camZ)
    dirV:set(dx * inv, dy * inv, dz * inv)
  end
  local maxRay = dist - 2.0
  local ok, hitDist = pcall(castRayStatic, startV, dirV, maxRay)
  if ok and type(hitDist) == "number" and hitDist < (maxRay - 0.5) then
    return true
  end
  return false
end

local function isCandidateBlockedByRemotePlayers(cx, cy, cz, remoteList)
  if not remoteList or #remoteList == 0 then
    return false
  end
  for rIdx = 1, #remoteList do
    local rp = remoteList[rIdx]
    if type(rp) == "table" then
      local rpx, rpy, rpz = extractXYZ(rp)
      if rpx and isFinite(rpx) and isFinite(rpy) and isFinite(rpz) then
        if math.abs(rpz - cz) <= C.WAVE_REMOTE_PLAYER_DZ_M then
          local dx = cx - rpx
          local dy = cy - rpy
          local minR = math.max(C.WAVE_MIN_REMOTE_PLAYER_CLEAR_M, tonumber(rp.radius) or C.WAVE_MIN_REMOTE_PLAYER_CLEAR_M)
          if (dx * dx + dy * dy) < (minR * minR) then
            return true
          end

          -- Velocity-scaled forward-cone exclusion: >= max(260m, guestSpeed * 4.5) in +/-14m corridor
          local rSpd = tonumber(rp.speedMps) or 0.0
          local rvx = tonumber(rp.vx) or 0.0
          local rvy = tonumber(rp.vy) or 0.0
          if rSpd <= 0.01 and (rvx ~= 0.0 or rvy ~= 0.0) then
            rSpd = math.sqrt(rvx * rvx + rvy * rvy)
          end
          local rfx, rfy, hasDir = 0.0, 1.0, false
          if rSpd > 2.0 and (rvx ~= 0.0 or rvy ~= 0.0) then
            rfx, rfy, hasDir = normalize2D(rvx, rvy)
          elseif rp.fx ~= nil or rp.fy ~= nil then
            rfx, rfy, hasDir = normalize2D(rp.fx or 0.0, rp.fy or 1.0)
          end

          if hasDir then
            local relLong = dx * rfx + dy * rfy
            local coneLen = math.max(C.WAVE_REMOTE_CONE_MIN_M, rSpd * C.WAVE_REMOTE_CONE_TIME_S)
            if relLong >= -C.WAVE_REMOTE_CONE_BACK_M and relLong <= coneLen then
              local relLat = math.abs(dx * rfy - dy * rfx)
              if relLat <= C.WAVE_REMOTE_CONE_HALF_W_M then
                return true
              end
            end
          end
        end
      end
    end
  end
  return false
end

-- ============================================================================
-- Occlusion-First Forward-Path Same-Deck Wave Spawner
-- ============================================================================

local function pruneRecentSpawns(nowClock)
  local list = st.recentSpawns
  local writeIdx = 1
  for i = 1, #list do
    local rec = list[i]
    if (nowClock - rec.time) <= C.WAVE_RECENT_TTL_SEC then
      list[writeIdx] = rec
      writeIdx = writeIdx + 1
    end
  end
  for i = writeIdx, #list do
    list[i] = nil
  end
end

local function samplePathAtDist(pathSegs, targetDist)
  for i = 1, #pathSegs do
    local seg = pathSegs[i]
    if targetDist <= seg.endDist or i == #pathSegs then
      local edge = seg.edge
      local localDist = clamp(targetDist - seg.startDist, 0.0, seg.endDist - seg.startDist)
      local s = clamp(seg.startS + localDist, 0.0, edge.len)
      local t = (edge.len > 1e-4) and (s / edge.len) or 0.0
      local cx = edge.x1 + edge.dx * t
      local cy = edge.y1 + edge.dy * t
      local cz = edge.z1 + edge.dz * t
      local width = 2.0 * (edge.r1 + (edge.r2 - edge.r1) * t)
      return edge, s, cx, cy, cz, width, computeLaneCount(width)
    end
  end
  return nil
end

local function walkForwardHighwayPath(startEdge, startS, maxWalkDist)
  local pathSegs = {}
  local visited = {}
  local remFirst = math.max(0.0, startEdge.len - startS)
  pathSegs[1] = {
    edge = startEdge,
    startDist = 0.0,
    endDist = remFirst,
    startS = startS,
  }
  visited[startEdge.idx] = true
  local walked = remFirst
  local curEdge = startEdge

  for _ = 1, 120 do
    if walked >= maxWalkDist then
      break
    end
    local nextEdge = pickNextEdge(curEdge)
    if not nextEdge or visited[nextEdge.idx] then
      break
    end
    visited[nextEdge.idx] = true
    pathSegs[#pathSegs + 1] = {
      edge = nextEdge,
      startDist = walked,
      endDist = walked + nextEdge.len,
      startS = 0.0,
    }
    walked = walked + nextEdge.len
    curEdge = nextEdge
  end

  return pathSegs, walked
end

function M.findForwardWaveSpawn(playerSnap, aiSnapshots, cfg, blockedPoints, loopActive, remotePlayers)
  if not M.ensureGraph() or st.graphEdges == 0 then
    return nil
  end
  if type(playerSnap) ~= "table" then
    return nil
  end

  local px, py, pz = extractXYZ(playerSnap)
  if not px or not isFinite(px) or not isFinite(py) or not isFinite(pz) then
    return nil
  end

  local pfx, pfy = normalize2D(playerSnap.fx or 0.0, playerSnap.fy or 1.0)
  local pfz = tonumber(playerSnap.fz) or 0.0
  local playerSpeed = tonumber(playerSnap.speedMps) or 30.0

  local startMatch = M.findAlignedEdge(
    { x = px, y = py, z = pz },
    { x = pfx, y = pfy, z = pfz },
    24.0,
    4.5,
    0.25
  )
  if not startMatch then
    return nil
  end

  local row = st.edgeByPair[startMatch.n1]
  local startEdgeIdx = row and row[startMatch.n2] or nil
  local startEdge = startEdgeIdx and st.edges[startEdgeIdx] or nil
  if not startEdge then
    return nil
  end

  local playerLaneIdx = latMetersToNearestLane(startMatch.latOffset, startMatch.width, startMatch.lanes)
  ensureBarrierFlags(blockedPoints, loopActive)

  local pathSegs, walked = walkForwardHighwayPath(startEdge, startMatch.s, C.WAVE_WALK_MAX_M)
  if walked < C.WAVE_WALK_MIN_M then
    return nil
  end

  local nowClock = (os and type(os.clock) == "function") and os.clock() or st.simClock
  pruneRecentSpawns(nowClock)

  -- Count lane occupancy ahead of player (within 740m) to balance traffic across lanes
  local laneCounts = scratch.laneCounts
  laneCounts[1], laneCounts[2], laneCounts[3], laneCounts[4] = 0, 0, 0, 0

  local aiList = (type(aiSnapshots) == "table") and aiSnapshots or nil
  if aiList then
    for i = 1, #aiList do
      local a = aiList[i]
      if type(a) == "table" then
        local ax, ay, az = extractXYZ(a)
        if ax and math.abs(az - pz) <= 6.0 then
          local rx, ry = ax - px, ay - py
          local dSq = rx * rx + ry * ry
          if dSq <= (740.0 * 740.0) then
            local slot = (a.id ~= nil) and st.slots[a.id] or nil
            if slot and slot.laneIdx >= 1 and slot.laneIdx <= C.MAX_LANES then
              laneCounts[slot.laneIdx] = laneCounts[slot.laneIdx] + 1
            else
              local am = M.findAlignedEdge(a, { x = a.fx or 0.0, y = a.fy or 1.0 }, 18.0, 4.5, 0.25)
              if am then
                local aLane = latMetersToNearestLane(am.latOffset, am.width, am.lanes)
                if aLane >= 1 and aLane <= C.MAX_LANES then
                  laneCounts[aLane] = laneCounts[aLane] + 1
                end
              end
            end
          end
        end
      end
    end
  end
  for i = 1, #st.recentSpawns do
    local rs = st.recentSpawns[i]
    if rs.laneIdx >= 1 and rs.laneIdx <= C.MAX_LANES then
      laneCounts[rs.laneIdx] = laneCounts[rs.laneIdx] + 1
    end
  end

  local camX, camY, camZ = getCameraOriginForLOS(px, py, pz)
  local maxCandDist = math.min(C.WAVE_CAND_MAX_M, walked - 6.0)
  local visibleMinDist = clamp(math.max(C.WAVE_CAND_MIN_M, playerSpeed * C.WAVE_SPEED_HORIZON_S), C.WAVE_CAND_MIN_M, math.max(C.WAVE_CAND_MIN_M, maxCandDist - 25.0))
  visibleMinDist = math.min(visibleMinDist, math.max(C.WAVE_CAND_OCCLUDED_MIN_M, maxCandDist - 15.0))
  visibleMinDist = math.min(visibleMinDist, maxCandDist)
  local occludedMinDist = math.min(C.WAVE_CAND_OCCLUDED_MIN_M, maxCandDist)
  local idealDist = clamp(visibleMinDist + 95.0, math.min(415.0, maxCandDist), maxCandDist)
  local maxOffset = math.min(14.0, math.max(0.0, (maxCandDist - occludedMinDist) * 0.5))
  local distOffset = math.random() * maxOffset
  local minPlayerOcclSq = C.WAVE_MIN_PLAYER_CLEAR_M * C.WAVE_MIN_PLAYER_CLEAR_M
  local effectiveVisClearM = math.min(C.WAVE_MIN_PLAYER_VISIBLE_CLEAR_M, math.max(C.WAVE_MIN_PLAYER_CLEAR_M, visibleMinDist - 12.0))
  local minPlayerVisSq = effectiveVisClearM * effectiveVisClearM
  local min3dSq = C.WAVE_MIN_3D_CLEAR_M * C.WAVE_MIN_3D_CLEAR_M
  local remoteList = (type(remotePlayers) == "table" and #remotePlayers > 0) and remotePlayers or nil
  local RAY_BUDGET = C.WAVE_RAY_BUDGET or 8
  local losRayBudget = math.max(0, RAY_BUDGET - 1) -- reserve 1 ray for snapSurfaceZ so total castRayStatic <= 8
  local raysUsed = 0

  local best = nil
  local bestScore = 1e18

  local d = occludedMinDist + distOffset
  if d > maxCandDist then
    d = occludedMinDist
  end

  while d <= maxCandDist do
    local edge, s, cx0, cy0, cz0, width, lanes = samplePathAtDist(pathSegs, d)
    if edge and not edge.blocked then
      local laneW = width / lanes
      local sameLaneLatTol = math.max(1.65, laneW * 0.55)
      local adjLaneLatTol = math.max(5.20, laneW * 1.65)
      local sliceOccluded = nil

      for laneIdx = 1, lanes do
        local latNorm = laneIdxToLatNorm(laneIdx, lanes)
        local latMeters = latNormToLatMeters(latNorm, width, lanes)
        local cx = cx0 + edge.rightX * latMeters
        local cy = cy0 + edge.rightY * latMeters
        local cz = cz0

        local pdx, pdy, pdz = cx - px, cy - py, cz - pz
        local playerDistSq = pdx * pdx + pdy * pdy + pdz * pdz
        local clear = (playerDistSq >= minPlayerOcclSq)
        local minAiDistSq = 1e12

        -- Enforce radial >= 65m + velocity-scaled forward-cone >= max(260m, spd*4.5) for EVERY MP Guest
        if clear and remoteList then
          if isCandidateBlockedByRemotePlayers(cx, cy, cz, remoteList) then
            clear = false
          end
        end

        -- Check spacing against active AI vehicles
        if clear and aiList then
          for i = 1, #aiList do
            local a = aiList[i]
            if type(a) == "table" then
              local ax, ay, az = extractXYZ(a)
              if ax then
                local adx, ady, adz = ax - cx, ay - cy, az - cz
                local dist3dSq = adx * adx + ady * ady + adz * adz
                if dist3dSq < min3dSq then
                  clear = false
                  break
                end
                if dist3dSq < minAiDistSq then
                  minAiDistSq = dist3dSq
                end
                if math.abs(adz) <= 4.5 then
                  local relLong = math.abs(adx * edge.dir2dX + ady * edge.dir2dY)
                  local relLat = math.abs(adx * edge.rightX + ady * edge.rightY)
                  if relLat < sameLaneLatTol then
                    if relLong < C.WAVE_SAME_LANE_CLEAR_M then
                      clear = false
                      break
                    end
                  elseif relLat < adjLaneLatTol then
                    if relLong < C.WAVE_ADJ_LANE_STAGGER_M then
                      clear = false
                      break
                    end
                  end
                end
              end
            end
          end
        end

        -- Check spacing against same-tick pending spawns
        if clear then
          for i = 1, #st.recentSpawns do
            local rs = st.recentSpawns[i]
            local adx, ady, adz = rs.x - cx, rs.y - cy, rs.z - cz
            local dist3dSq = adx * adx + ady * ady + adz * adz
            if dist3dSq < min3dSq then
              clear = false
              break
            end
            if math.abs(adz) <= 4.5 then
              local relLong = math.abs(adx * edge.dir2dX + ady * edge.dir2dY)
              local relLat = math.abs(adx * edge.rightX + ady * edge.rightY)
              if relLat < sameLaneLatTol and relLong < C.WAVE_SAME_LANE_CLEAR_M then
                clear = false
                break
              elseif relLat < adjLaneLatTol and relLong < C.WAVE_ADJ_LANE_STAGGER_M then
                clear = false
                break
              end
            end
          end
        end

        if clear then
          -- Budgeted occlusion-first LOS check (<= 1 ray per distance slice, hard-capped to RAY_BUDGET total rays)
          if sliceOccluded == nil then
            if raysUsed < losRayBudget then
              raysUsed = raysUsed + 1
              sliceOccluded = isPointOccludedFromCamera(camX, camY, camZ, cx, cy, cz)
            else
              sliceOccluded = false
            end
          end
          local occluded = sliceOccluded
          if (not occluded) and (d < visibleMinDist or playerDistSq < minPlayerVisSq) then
            clear = false
          end

          if clear then
            local occ = laneCounts[laneIdx] or 0
            local cursorBonus = (((st.spawnLaneCursor % lanes) + 1) == laneIdx) and -6.0 or 0.0
            local multiLaneBonus = (lanes >= 2) and -25.0 or 0.0
            local sepBonus = -math.min(math.sqrt(minAiDistSq), 140.0) * 0.14
            local occlusionScore = occluded and C.WAVE_OCCLUDED_BONUS or 0.0

            -- Heavy player-lane avoidance penalty below 450m so spawns never materialize in player's windshield lane
            local playerLanePenalty = 0.0
            if lanes >= 2 and laneIdx == playerLaneIdx and d < C.WAVE_PLAYER_LANE_PENALTY_DIST_M then
              playerLanePenalty = occluded and 85.0 or 280.0
            end

            local score = (occ * 95.0)
              + math.abs(d - idealDist) * 0.22
              + occlusionScore
              + playerLanePenalty
              + cursorBonus
              + multiLaneBonus
              + sepBonus
              + math.random() * 8.0

            if score < bestScore then
              bestScore = score
              best = {
                edge = edge,
                s = s,
                cx = cx,
                cy = cy,
                cz = cz,
                laneIdx = laneIdx,
                lanes = lanes,
                latNorm = latNorm,
                occluded = occluded,
              }
            end
          end
        end
      end
    end

    if d < maxCandDist and (d + C.WAVE_CAND_STEP_M) > maxCandDist and (maxCandDist - d) >= 4.0 and not best then
      d = maxCandDist
    else
      d = d + C.WAVE_CAND_STEP_M
    end
  end

  if not best then
    return nil
  end

  local posZ = snapSurfaceZ(best.cx, best.cy, best.cz)
  if not isFinite(best.cx) or not isFinite(best.cy) or not isFinite(posZ) then
    return nil
  end

  local tune = resolveStyleAndRisk(cfg)
  local personalityKmh = drawDriverPersonalityKmh(tune.personalitySpanKmh)
  local cruiseMps = computeLaneCruiseMps(best.laneIdx, best.lanes, st.isRightHandDrive, cfg, personalityKmh, 0.0)
  if not isFinite(cruiseMps) then
    cruiseMps = 28.0
  end

  st.forwardWaveSpawns = st.forwardWaveSpawns + 1
  st.spawnLaneCursor = st.spawnLaneCursor + 1
  st.recentSpawns[#st.recentSpawns + 1] = {
    x = best.cx,
    y = best.cy,
    z = posZ,
    laneIdx = best.laneIdx,
    time = nowClock,
  }

  local e = best.edge
  local hasVec3 = (type(vec3) == "function")
  return {
    pos = hasVec3 and vec3(best.cx, best.cy, posZ) or { x = best.cx, y = best.cy, z = posZ },
    dir = hasVec3 and vec3(e.dirX, e.dirY, e.dirZ) or { x = e.dirX, y = e.dirY, z = e.dirZ },
    normal = hasVec3 and vec3(0, 0, 1) or { x = 0, y = 0, z = 1 },
    n1 = e.n1,
    n2 = e.n2,
    s = best.s,
    laneIdx = best.laneIdx,
    lanes = best.lanes,
    cruiseMps = cruiseMps,
    personalityKmh = personalityKmh,
    curLatNorm = best.latNorm,
    occluded = best.occluded == true,
  }
end

-- Pre-computes staggered forward highway wave transforms (250-640m ahead) for initial setupTraffic
function M.findInitialWaveSpawns(playerSnap, count, cfg, blockedPoints, loopActive, remotePlayers)
  local out = {}
  local want = math.max(0, math.floor(tonumber(count) or 0))
  if want <= 0 or not M.ensureGraph() or st.graphEdges == 0 or type(playerSnap) ~= "table" then
    return out
  end

  local px, py, pz = extractXYZ(playerSnap)
  if not px or not isFinite(px) or not isFinite(py) or not isFinite(pz) then
    return out
  end

  local pfx, pfy = normalize2D(playerSnap.fx or 0.0, playerSnap.fy or 1.0)
  local pfz = tonumber(playerSnap.fz) or 0.0
  local startMatch = M.findAlignedEdge(
    { x = px, y = py, z = pz },
    { x = pfx, y = pfy, z = pfz },
    26.0,
    5.0,
    0.20
  )
  if not startMatch then
    return out
  end

  local row = st.edgeByPair[startMatch.n1]
  local startEdgeIdx = row and row[startMatch.n2] or nil
  local startEdge = startEdgeIdx and st.edges[startEdgeIdx] or nil
  if not startEdge then
    return out
  end

  ensureBarrierFlags(blockedPoints, loopActive)
  local pathSegs, walked = walkForwardHighwayPath(startEdge, startMatch.s, C.WAVE_WALK_MAX_M)
  if walked < C.WAVE_WALK_MIN_M then
    return out
  end

  local playerLaneIdx = latMetersToNearestLane(startMatch.latOffset, startMatch.width, startMatch.lanes)
  local remoteList = (type(remotePlayers) == "table" and #remotePlayers > 0) and remotePlayers or nil
  local tune = resolveStyleAndRisk(cfg)
  local hasVec3 = (type(vec3) == "function")

  local startDist = math.min(255.0, walked - 30.0)
  local endDist = math.min(C.WAVE_CAND_MAX_M, walked - 10.0)
  local span = math.max(40.0, endDist - startDist)
  local stepD = clamp(span / math.max(1, want), 22.0, 52.0)
  local min3dSq = C.WAVE_MIN_3D_CLEAR_M * C.WAVE_MIN_3D_CLEAR_M
  local minPlayerSq = (190.0 * 190.0)

  local placed = {}
  local laneCursor = 0
  local d = startDist

  while #out < want and d <= endDist do
    local edge, s, cx0, cy0, cz0, width, lanes = samplePathAtDist(pathSegs, d)
    if edge and not edge.blocked then
      local laneW = width / lanes
      local sameLaneLatTol = math.max(1.65, laneW * 0.55)
      local adjLaneLatTol = math.max(5.20, laneW * 1.65)

      for attempt = 1, lanes do
        local candLane = ((laneCursor + attempt - 1) % lanes) + 1
        -- Avoid putting the very closest initial car directly in player's own lane when alternatives exist
        if #out < 2 and lanes >= 2 and candLane == playerLaneIdx and attempt < lanes then
          candLane = (candLane % lanes) + 1
        end
        local latNorm = laneIdxToLatNorm(candLane, lanes)
        local latMeters = latNormToLatMeters(latNorm, width, lanes)
        local cx = cx0 + edge.rightX * latMeters
        local cy = cy0 + edge.rightY * latMeters
        local cz = cz0

        local pdx, pdy, pdz = cx - px, cy - py, cz - pz
        local okSpot = ((pdx * pdx + pdy * pdy + pdz * pdz) >= minPlayerSq)
        if okSpot and remoteList and isCandidateBlockedByRemotePlayers(cx, cy, cz, remoteList) then
          okSpot = false
        end
        if okSpot then
          for pIdx = 1, #placed do
            local pl = placed[pIdx]
            local adx, ady, adz = pl.x - cx, pl.y - cy, pl.z - cz
            if (adx * adx + ady * ady + adz * adz) < min3dSq then
              okSpot = false
              break
            end
            if math.abs(adz) <= 4.5 then
              local relLong = math.abs(adx * edge.dir2dX + ady * edge.dir2dY)
              local relLat = math.abs(adx * edge.rightX + ady * edge.rightY)
              if (relLat < sameLaneLatTol and relLong < C.WAVE_SAME_LANE_CLEAR_M)
                or (relLat < adjLaneLatTol and relLong < C.WAVE_ADJ_LANE_STAGGER_M)
              then
                okSpot = false
                break
              end
            end
          end
        end

        if okSpot then
          local posZ = snapSurfaceZ(cx, cy, cz)
          if isFinite(cx) and isFinite(cy) and isFinite(posZ) then
            local personalityKmh = drawDriverPersonalityKmh(tune.personalitySpanKmh)
            local cruiseMps = computeLaneCruiseMps(candLane, lanes, st.isRightHandDrive, cfg, personalityKmh, 0.0)
            placed[#placed + 1] = { x = cx, y = cy, z = posZ }
            out[#out + 1] = {
              pos = hasVec3 and vec3(cx, cy, posZ) or { x = cx, y = cy, z = posZ },
              dir = hasVec3 and vec3(edge.dirX, edge.dirY, edge.dirZ) or { x = edge.dirX, y = edge.dirY, z = edge.dirZ },
              normal = hasVec3 and vec3(0, 0, 1) or { x = 0, y = 0, z = 1 },
              n1 = edge.n1,
              n2 = edge.n2,
              s = s,
              laneIdx = candLane,
              lanes = lanes,
              cruiseMps = cruiseMps,
              personalityKmh = personalityKmh,
              curLatNorm = latNorm,
            }
            laneCursor = laneCursor + 1
            break
          end
        end
      end
    end

    d = d + stepD
  end

  return out
end

-- ============================================================================
-- C1 Bezier Edge-Junction Lookahead & Full-Horizon 210m Curvature Scanner
-- ============================================================================

local function countForwardOutEdges(curEdge)
  local outs = st.outEdges[curEdge.n2]
  if not outs or #outs <= 1 then
    return outs and #outs or 0
  end
  local valid = 0
  for i = 1, #outs do
    local cand = st.edges[outs[i]]
    -- Ignore barrier-blocked exits (cand.leadsToBlock) so Shutoko loop exits don't false-flag forks!
    if cand and cand.n2 ~= curEdge.n1 and not cand.leadsToBlock then
      local dot = curEdge.dir2dX * cand.dir2dX + curEdge.dir2dY * cand.dir2dY
      if dot >= -0.15 then
        valid = valid + 1
      end
    end
  end
  return valid
end

local function sampleSmoothPointOnWalkedPath(wEdges, wStartS, wStartD, wEndD, wCount, targetDist, walkedTotal, fallbackEdge)
  for w = 1, wCount do
    if targetDist <= wEndD[w] then
      local we = wEdges[w]
      local sAt = clamp(wStartS[w] + (targetDist - wStartD[w]), 0.0, we.len)
      local tt = (we.len > 1e-4) and (sAt / we.len) or 0.0
      local tx0 = we.x1 + we.dx * tt
      local ty0 = we.y1 + we.dy * tt
      local tz0 = we.z1 + we.dz * tt
      local tDirX = we.dir2dX
      local tDirY = we.dir2dY
      local tWidth = 2.0 * (we.r1 + (we.r2 - we.r1) * tt)
      local halfBlend = math.min(C.EDGE_JUNCTION_BLEND_M, we.len * 0.45)

      -- C1 quadratic Bezier corner & tangent blend near start vertex of `we`
      if w > 1 and sAt < halfBlend then
        local prevE = wEdges[w - 1]
        local bLen = math.min(halfBlend, prevE.len * 0.45)
        if bLen > 0.25 and sAt < bLen then
          local u = 0.5 + 0.5 * (sAt / bLen)
          local om = 1.0 - u
          local tp0 = clamp((prevE.len - bLen) / math.max(1e-4, prevE.len), 0.0, 1.0)
          local tp2 = clamp(bLen / math.max(1e-4, we.len), 0.0, 1.0)
          local p0x = prevE.x1 + prevE.dx * tp0
          local p0y = prevE.y1 + prevE.dy * tp0
          local p0z = prevE.z1 + prevE.dz * tp0
          local p1x, p1y, p1z = we.x1, we.y1, we.z1
          local p2x = we.x1 + we.dx * tp2
          local p2y = we.y1 + we.dy * tp2
          local p2z = we.z1 + we.dz * tp2

          tx0 = (om * om) * p0x + (2.0 * om * u) * p1x + (u * u) * p2x
          ty0 = (om * om) * p0y + (2.0 * om * u) * p1y + (u * u) * p2y
          tz0 = (om * om) * p0z + (2.0 * om * u) * p1z + (u * u) * p2z

          local bdx = 2.0 * om * (p1x - p0x) + 2.0 * u * (p2x - p1x)
          local bdy = 2.0 * om * (p1y - p0y) + 2.0 * u * (p2y - p1y)
          tDirX, tDirY = normalize2D(bdx, bdy)
        end
      -- C1 quadratic Bezier corner & tangent blend near end vertex of `we`
      elseif w < wCount then
        local remEnd = we.len - sAt
        if remEnd < halfBlend then
          local nextE = wEdges[w + 1]
          local bLen = math.min(halfBlend, nextE.len * 0.45)
          if bLen > 0.25 and remEnd < bLen then
            local u = 0.5 * (1.0 - (remEnd / bLen))
            local om = 1.0 - u
            local tp0 = clamp((we.len - bLen) / math.max(1e-4, we.len), 0.0, 1.0)
            local tp2 = clamp(bLen / math.max(1e-4, nextE.len), 0.0, 1.0)
            local p0x = we.x1 + we.dx * tp0
            local p0y = we.y1 + we.dy * tp0
            local p0z = we.z1 + we.dz * tp0
            local p1x, p1y, p1z = we.x2, we.y2, we.z2
            local p2x = nextE.x1 + nextE.dx * tp2
            local p2y = nextE.y1 + nextE.dy * tp2
            local p2z = nextE.z1 + nextE.dz * tp2

            tx0 = (om * om) * p0x + (2.0 * om * u) * p1x + (u * u) * p2x
            ty0 = (om * om) * p0y + (2.0 * om * u) * p1y + (u * u) * p2y
            tz0 = (om * om) * p0z + (2.0 * om * u) * p1z + (u * u) * p2z

            local bdx = 2.0 * om * (p1x - p0x) + 2.0 * u * (p2x - p1x)
            local bdy = 2.0 * om * (p1y - p0y) + 2.0 * u * (p2y - p1y)
            tDirX, tDirY = normalize2D(bdx, bdy)
          end
        end
      end

      return tx0, ty0, tz0, tDirX, tDirY, tDirY, -tDirX, tWidth, computeLaneCount(tWidth)
    end
  end

  local lastEdge = wEdges[wCount] or fallbackEdge
  local extra = math.max(0.0, targetDist - walkedTotal)
  local tWidth = 2.0 * lastEdge.r2
  return lastEdge.x2 + lastEdge.dirX * extra,
    lastEdge.y2 + lastEdge.dirY * extra,
    lastEdge.z2 + lastEdge.dirZ * extra,
    lastEdge.dir2dX,
    lastEdge.dir2dY,
    lastEdge.rightX,
    lastEdge.rightY,
    tWidth,
    computeLaneCount(tWidth)
end

local function sampleLookaheadAndCurvature(startEdge, startS, spd, slotLanes)
  local ptsX = scratch.curvePtsX
  local ptsY = scratch.curvePtsY
  local ptsD = scratch.curvePtsD
  local wEdges = scratch.walkedEdges
  local wStartS = scratch.walkedStartS
  local wStartD = scratch.walkedStartD
  local wEndD = scratch.walkedEndD

  local cur = startEdge
  local curS = clamp(startS, 0.0, cur.len)
  local walked = 0.0
  local wCount = 0

  local t0 = (cur.len > 1e-4) and (curS / cur.len) or 0.0
  local pCount = 1
  ptsX[1] = cur.x1 + cur.dx * t0
  ptsY[1] = cur.y1 + cur.dy * t0
  ptsD[1] = 0.0

  local sampleIdx = 1
  local nextSampleDist = POLY_SAMPLE_DISTS[1]
  local maxWalk = C.CURVE_WALK_MAX_M
  local upcomingForkOrNarrow = false
  local committedNextEdgeIdx = nil
  local hops = 0

  while walked < maxWalk and hops < 56 do
    local rem = math.max(0.0, cur.len - curS)
    wCount = wCount + 1
    wEdges[wCount] = cur
    wStartS[wCount] = curS
    wStartD[wCount] = walked
    wEndD[wCount] = walked + rem

    -- Detect actual unblocked fork or lane-count drop within LC_FORK_NARROW_LOOKAHEAD_M (80m)
    if walked <= C.LC_FORK_NARROW_LOOKAHEAD_M then
      if slotLanes and cur.lanes < slotLanes then
        upcomingForkOrNarrow = true
      end
      if (walked + rem) <= C.LC_FORK_NARROW_LOOKAHEAD_M and countForwardOutEdges(cur) > 1 then
        upcomingForkOrNarrow = true
      end
    end

    while nextSampleDist and nextSampleDist <= (walked + rem) do
      local sAtSamp = clamp(curS + (nextSampleDist - walked), 0.0, cur.len)
      local ts = (cur.len > 1e-4) and (sAtSamp / cur.len) or 0.0
      pCount = pCount + 1
      ptsX[pCount] = cur.x1 + cur.dx * ts
      ptsY[pCount] = cur.y1 + cur.dy * ts
      ptsD[pCount] = nextSampleDist
      sampleIdx = sampleIdx + 1
      nextSampleDist = POLY_SAMPLE_DISTS[sampleIdx]
    end

    walked = walked + rem
    if walked >= maxWalk then
      break
    end

    local nextEdge = pickNextEdge(cur)
    if hops == 0 then
      committedNextEdgeIdx = nextEdge and nextEdge.idx or nil
    end
    if not nextEdge or nextEdge.idx == cur.idx then
      break
    end
    cur = nextEdge
    curS = 0.0
    hops = hops + 1
  end

  scratch.walkedCount = wCount
  scratch.curvePtsCount = pCount

  -- Scan curvature over the FULL 0..210m horizon (removed old <=95m blind spot!)
  local curveSpeedCap = 999.0
  local minR = 9999.0
  local minRClose = 9999.0

  for cIdx = 1, #MACRO_CHORDS do
    local mc = MACRO_CHORDS[cIdx]
    local iA, iB, iC = mc[1], mc[2], mc[3]
    if iC <= pCount then
      local ax, ay = ptsX[iA], ptsY[iA]
      local bx, by = ptsX[iB], ptsY[iB]
      local cx, cy = ptsX[iC], ptsY[iC]

      local v1x, v1y = bx - ax, by - ay
      local v2x, v2y = cx - bx, cy - by
      local l1 = math.sqrt(v1x * v1x + v1y * v1y)
      local l2 = math.sqrt(v2x * v2x + v2y * v2y)

      if l1 > 5.0 and l2 > 5.0 then
        local cosA = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1.0, 1.0)
        local angle = math.acos(cosA)
        if angle > 0.015 then
          local chord = 0.5 * (l1 + l2)
          local R = chord / angle
          if R < minR then
            minR = R
          end
          if ptsD[iB] <= 85.0 and R < minRClose then
            minRClose = R
          end
          local vApex = math.sqrt(C.CURVE_LAT_G * R)
          local distAhead = math.max(0.0, ptsD[iB] - 10.0)
          local vEntry = math.sqrt(vApex * vApex + 2.0 * C.CURVE_DECEL_MPS2 * distAhead)
          if vEntry < curveSpeedCap then
            curveSpeedCap = vEntry
          end
        end
      end
    end
  end

  -- Velocity-scaled front-bumper lookahead (15-34m), gently bounded on tight corners
  local lookL = clamp(spd * C.LOOKAHEAD_KV, C.LOOKAHEAD_MIN_M, C.LOOKAHEAD_MAX_M)
  lookL = math.min(lookL, math.sqrt(math.max(210.0, 8.0 * minRClose * C.LOOKAHEAD_MAX_SAGITTA_M)))
  local sampleDist = lookL + C.LOOKAHEAD_FRONT_OFFSET_M

  local tx0, ty0, tz0, tDirX, tDirY, tRightX, tRightY, tWidth, tLanes =
    sampleSmoothPointOnWalkedPath(wEdges, wStartS, wStartD, wEndD, wCount, sampleDist, walked, startEdge)

  return tx0, ty0, tz0, tDirX, tDirY, tRightX, tRightY, tWidth, tLanes, curveSpeedCap, minR, minRClose, upcomingForkOrNarrow, committedNextEdgeIdx
end

local function projectOntoWalkedPolyline(ox, oy, ptsX, ptsY, ptsD, pCount)
  if pCount < 2 then
    return nil, nil, 0.0, 1.0
  end
  local bestDistSq = 1e18
  local bestLongD = 0.0
  local bestLatD = 0.0
  local bestDirX = 0.0
  local bestDirY = 1.0

  for k = 1, pCount - 1 do
    if ptsD[k] > (C.IDM_MAX_RANGE_M + 10.0) then
      break
    end
    local ax, ay = ptsX[k], ptsY[k]
    local sdx, sdy = ptsX[k + 1] - ax, ptsY[k + 1] - ay
    local segLenSq = sdx * sdx + sdy * sdy
    if segLenSq > 1e-4 then
      local segT = clamp(((ox - ax) * sdx + (oy - ay) * sdy) / segLenSq, 0.0, 1.0)
      local px = ax + sdx * segT
      local py = ay + sdy * segT
      local ex, ey = ox - px, oy - py
      local dSq = ex * ex + ey * ey
      if dSq < bestDistSq then
        bestDistSq = dSq
        local segLen = math.sqrt(segLenSq)
        local invLen = 1.0 / segLen
        local dirX = sdx * invLen
        local dirY = sdy * invLen
        bestDirX = dirX
        bestDirY = dirY
        bestLongD = ptsD[k] + segT * segLen
        bestLatD = ex * dirY - ey * dirX
      end
    end
  end

  if bestDistSq >= 1e17 then
    return nil, nil, 0.0, 1.0
  end
  return bestLongD, bestLatD, bestDirX, bestDirY
end

-- ============================================================================
-- Slot Registration, Release & Queries
-- ============================================================================

function M.registerSpawnedSlot(vehId, spawnInfo, cfg, blockedPoints, loopActive)
  if type(vehId) ~= "number" or type(spawnInfo) ~= "table" then
    return false
  end
  if not M.ensureGraph() or st.graphEdges == 0 then
    return false
  end

  if blockedPoints ~= nil or loopActive ~= nil then
    ensureBarrierFlags(blockedPoints, loopActive)
  elseif not st.barriersValid and type(extensions) == "table" and type(extensions.nohesi_barriers) == "table" then
    local bExt = extensions.nohesi_barriers
    local loopAct = false
    local bPts = nil
    if type(bExt.isLoopActive) == "function" then
      local okAct, act = pcall(bExt.isLoopActive)
      loopAct = (okAct and act == true)
    end
    if loopAct and type(bExt.getBlockedPoints) == "function" then
      local okPts, pts = pcall(bExt.getBlockedPoints)
      if okPts and type(pts) == "table" then
        bPts = pts
      end
    end
    ensureBarrierFlags(bPts, loopAct)
  end

  local edge = nil
  if spawnInfo.n1 ~= nil and spawnInfo.n2 ~= nil then
    local row = st.edgeByPair[spawnInfo.n1]
    local eIdx = row and row[spawnInfo.n2] or nil
    edge = eIdx and st.edges[eIdx] or nil
  end
  if not edge and spawnInfo.pos ~= nil then
    local m = M.findAlignedEdge(spawnInfo.pos, spawnInfo.dir, 18.0, 4.5, 0.25)
    if m then
      local row = st.edgeByPair[m.n1]
      local eIdx = row and row[m.n2] or nil
      edge = eIdx and st.edges[eIdx] or nil
    end
  end
  if not edge then
    return false
  end

  local s = clamp(tonumber(spawnInfo.s) or 0.0, 0.0, edge.len)
  local t = (edge.len > 1e-4) and (s / edge.len) or 0.0
  local widthAtS = 2.0 * (edge.r1 + (edge.r2 - edge.r1) * t)
  local lanes = clamp(tonumber(spawnInfo.lanes) or computeLaneCount(widthAtS), 1, C.MAX_LANES)
  local laneIdx = clamp(tonumber(spawnInfo.laneIdx) or 1, 1, lanes)
  local latNorm = tonumber(spawnInfo.curLatNorm) or laneIdxToLatNorm(laneIdx, lanes)

  local tune, _, cooldownScale = resolveStyleAndRisk(cfg)
  local personalityKmh = tonumber(spawnInfo.personalityKmh) or drawDriverPersonalityKmh(tune.personalitySpanKmh)
  local dp1, dp2, do1, do2 = initOrganicDriftParams()
  local cruiseMps = tonumber(spawnInfo.cruiseMps)
    or computeLaneCruiseMps(laneIdx, lanes, st.isRightHandDrive, cfg, personalityKmh, 0.0)

  local initLatM = latNormToLatMeters(latNorm, widthAtS, lanes)
  local targetLatM = laneIdxToLatMeters(laneIdx, widthAtS, lanes)
  local safeMaxLat0 = computeSafeMaxLat(widthAtS, lanes)

  local slot = {
    vehId = vehId,
    edgeIdx = edge.idx,
    n1 = edge.n1,
    n2 = edge.n2,
    s = s,
    laneIdx = laneIdx,
    lanes = lanes,
    curLatM = initLatM,
    targetLatM = targetLatM,
    smoothedSafeMaxLat = safeMaxLat0,
    personalityKmh = personalityKmh,
    driftPhase1 = dp1,
    driftPhase2 = dp2,
    driftOmega1 = do1,
    driftOmega2 = do2,
    desiredCruiseMps = cruiseMps,
    curCruiseMps = cruiseMps,
    passingBoostMps = 0.0,
    smoothedCurveCap = 999.0,
    committedNextEdgeIdx = nil,

    lcState = "idle",
    lcTimer = 0.0,
    lcDuration = C.LC_SHIFT_MIN_SEC,
    lcFromLaneIdx = laneIdx,
    lcFromLatM = initLatM,
    lcTargetLaneIdx = laneIdx,
    lcAbortFromLatM = initLatM,
    lcDir = 0,
    lcCooldown = (tune.cooldownMin + math.random() * (tune.cooldownMax - tune.cooldownMin)) * cooldownScale,
    overtakeLeadId = nil,
    overtakeHomeLane = laneIdx,
    passingTimer = 0.0,
    passingClearedTimer = 0.0,
    blinkerDir = 0,

    ctrlLoaded = true,
    cmdSeq = 1,
    offRoadTimer = 0.0,
  }
  local wasTracked = (st.slots[vehId] ~= nil)
  st.slots[vehId] = slot
  if not wasTracked then
    st.slotDirectedCount = st.slotDirectedCount + 1
  end

  -- Load dynamic VLua nohesiTrafficCtrl ONLY on this AI car and send initial smooth target
  local vehObj = getVehicleObj(vehId)
  if vehObj then
    local tx0, ty0, tz0, tDirX, tDirY, tRightX, tRightY, tWidth, tLanes, _, _, _, _, commNext =
      sampleLookaheadAndCurvature(edge, s, cruiseMps, lanes)
    slot.committedNextEdgeIdx = commNext
    local safeMaxLat = computeSafeMaxLat(tWidth, tLanes)
    slot.smoothedSafeMaxLat = safeMaxLat
    local latM = clamp(initLatM, -safeMaxLat, safeMaxLat)
    local tx = tx0 + tRightX * latM
    local ty = ty0 + tRightY * latM
    if isFinite(tx) and isFinite(ty) and isFinite(tz0) and isFinite(cruiseMps) then
      queueVehLua(vehObj, string.format(
        "if not nohesiTrafficCtrl then extensions.load('nohesiTrafficCtrl') end; if nohesiTrafficCtrl and nohesiTrafficCtrl.setTarget then nohesiTrafficCtrl.setTarget(%.2f,%.2f,%.2f,%.4f,%.4f,%.2f,0.0,%.2f,1) elseif ai and ai.setSlotTrafficTarget then ai.setSlotTrafficTarget(%.2f,%.2f,%.2f,%.2f) end; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end; if electrics then if electrics.set_warn_signal then electrics.set_warn_signal(false) end if electrics.set_left_signal then electrics.set_left_signal(false) end if electrics.set_right_signal then electrics.set_right_signal(false) end if electrics.horn then electrics.horn(false) end end",
        tx, ty, tz0, tDirX, tDirY, cruiseMps, C.CURVE_LAT_G,
        tx, ty, tz0, cruiseMps
      ))
    end
  end

  return true
end

function M.rearmSlot(vehId)
  local slot = st.slots[vehId]
  if not slot then
    return false
  end
  local e = st.edges[slot.edgeIdx]
  local vehObj = getVehicleObj(vehId)
  if not e or not vehObj then
    return false
  end
  local spd = slot.curCruiseMps or slot.desiredCruiseMps or 28.0
  local tx0, ty0, tz0, tDirX, tDirY, tRightX, tRightY, tWidth, tLanes, _, _, _, _, commNext =
    sampleLookaheadAndCurvature(e, slot.s or 0.0, spd, slot.lanes)
  slot.committedNextEdgeIdx = commNext
  local safeMaxLat = computeSafeMaxLat(tWidth, tLanes)
  slot.smoothedSafeMaxLat = safeMaxLat
  local latM = clamp(slot.curLatM or 0.0, -safeMaxLat, safeMaxLat)
  local tx = tx0 + tRightX * latM
  local ty = ty0 + tRightY * latM
  if isFinite(tx) and isFinite(ty) and isFinite(tz0) and isFinite(spd) then
    slot.ctrlLoaded = true
    slot.cmdSeq = (slot.cmdSeq or 1) + 1
    queueVehLua(vehObj, string.format(
      "if not nohesiTrafficCtrl then extensions.load('nohesiTrafficCtrl') end; if nohesiTrafficCtrl and nohesiTrafficCtrl.setTarget then nohesiTrafficCtrl.setTarget(%.2f,%.2f,%.2f,%.4f,%.4f,%.2f,0.0,%.2f,%d) elseif ai and ai.setSlotTrafficTarget then ai.setSlotTrafficTarget(%.2f,%.2f,%.2f,%.2f) end; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end",
      tx, ty, tz0, tDirX, tDirY, spd, C.CURVE_LAT_G, slot.cmdSeq,
      tx, ty, tz0, spd
    ))
    return true
  end
  return false
end

function M.releaseSlot(vehId, restoreTrafficAi)
  local slot = st.slots[vehId]
  local vehObj = getVehicleObj(vehId)
  if slot then
    if slot.blinkerDir ~= 0 and vehObj then
      sendBlinkerCmd(vehObj, 0)
    end
    st.slots[vehId] = nil
    if st.slotDirectedCount > 0 then
      st.slotDirectedCount = st.slotDirectedCount - 1
    end
  end
  if vehObj and (slot ~= nil or restoreTrafficAi == true) then
    queueVehLua(
      vehObj,
      restoreTrafficAi == true
        and "if nohesiTrafficCtrl and nohesiTrafficCtrl.disable then nohesiTrafficCtrl.disable(true) end"
        or "if nohesiTrafficCtrl and nohesiTrafficCtrl.disable then nohesiTrafficCtrl.disable(false) end"
    )
  end
end

function M.isSlotDirected(vehId)
  return st.slots[vehId] ~= nil
end

-- ============================================================================
-- Slot Edge Tracking & Lane-Aware Overtake Safety Checks
-- ============================================================================

local function advanceSlotOnGraph(slot, vehObj, vx, vy, vz, vfx, vfy, dt)
  local e = st.edges[slot.edgeIdx]
  if not e then
    return nil, 0.0, 0.0, 0.0
  end

  local t = ((vx - e.x1) * e.dx + (vy - e.y1) * e.dy) / e.len2dSq

  if t > 1.0 then
    for _ = 1, 6 do
      local outs = st.outEdges[e.n2]
      if not outs or #outs == 0 then
        break
      end

      local committedCand = nil
      local committedDist = 1e18
      local committedT = 0.0
      local bestNext = nil
      local bestScore = 1e18
      local bestT = 0.0

      for i = 1, #outs do
        local cand = st.edges[outs[i]]
        if cand and cand.n2 ~= e.n1 and not cand.leadsToBlock then
          local dot = cand.dir2dX * vfx + cand.dir2dY * vfy
          local ct = clamp(((vx - cand.x1) * cand.dx + (vy - cand.y1) * cand.dy) / cand.len2dSq, 0.0, 1.0)
          local cx = cand.x1 + cand.dx * ct
          local cy = cand.y1 + cand.dy * ct
          local cz = cand.z1 + cand.dz * ct
          local dz = math.abs(vz - cz)
          local d2 = math.sqrt((vx - cx) * (vx - cx) + (vy - cy) * (vy - cy))

          if slot.committedNextEdgeIdx and cand.idx == slot.committedNextEdgeIdx and dz <= C.RELOCK_MAX_DZ then
            committedCand = cand
            committedDist = d2
            committedT = ct
          end

          if dot >= 0.15 and dz <= 4.5 then
            local score = d2 + dz * 2.5 + (1.0 - dot) * 4.0
            if score < bestScore then
              bestScore = score
              bestNext = cand
              bestT = ct
            end
          end
        end
      end

      if committedCand and (not bestNext or committedCand.idx == bestNext.idx or committedDist <= C.FORK_OVERRIDE_DIST_M) then
        bestNext = committedCand
        bestT = committedT
      end

      if not bestNext then
        bestNext = pickNextEdge(e)
        if not bestNext then
          break
        end
        bestT = ((vx - bestNext.x1) * bestNext.dx + (vy - bestNext.y1) * bestNext.dy) / bestNext.len2dSq
      end

      e = bestNext
      t = bestT
      slot.committedNextEdgeIdx = nil
      if t <= 1.0 then
        break
      end
    end
  end

  local tClamped = clamp(t, 0.0, 1.0)
  local projX = e.x1 + e.dx * tClamped
  local projY = e.y1 + e.dy * tClamped
  local projZ = e.z1 + e.dz * tClamped
  local dist2d = math.sqrt((vx - projX) * (vx - projX) + (vy - projY) * (vy - projY))
  local dz = math.abs(vz - projZ)
  local dot = e.dir2dX * vfx + e.dir2dY * vfy

  -- Re-lock if drifted off tracked edge or jumped onto an adjacent carriageway
  if dist2d > (e.width * 0.65 + 5.0) or dz > 4.5 or dot < 0.15 or t < -0.35 or t > 1.35 then
    local relock = M.findAlignedEdge(
      { x = vx, y = vy, z = vz },
      { x = vfx, y = vfy },
      C.RELOCK_MAX_DIST,
      C.RELOCK_MAX_DZ,
      C.RELOCK_MIN_DOT
    )
    if relock then
      local row = st.edgeByPair[relock.n1]
      local eIdx = row and row[relock.n2] or nil
      if eIdx and st.edges[eIdx] then
        e = st.edges[eIdx]
        tClamped = (e.len > 1e-4) and clamp(relock.s / e.len, 0.0, 1.0) or 0.0
        projX = e.x1 + e.dx * tClamped
        projY = e.y1 + e.dy * tClamped
        slot.committedNextEdgeIdx = nil
        slot.offRoadTimer = 0.0

        -- Immediately resync physical curLatM to actual re-locked lateral offset (eliminates violent snap-swerve!)
        local relockW = 2.0 * (e.r1 + (e.r2 - e.r1) * tClamped)
        local relockLanes = computeLaneCount(relockW)
        local relockMaxLat = computeSafeMaxLat(relockW, relockLanes)
        slot.curLatM = clamp(relock.latOffset, -relockMaxLat, relockMaxLat)
        slot.smoothedSafeMaxLat = relockMaxLat
        slot.lanes = relockLanes
        slot.laneIdx = latMetersToNearestLane(slot.curLatM, relockW, relockLanes)
        slot.targetLatM = laneIdxToLatMeters(slot.laneIdx, relockW, relockLanes)
        if slot.lcState ~= "idle" then
          if slot.blinkerDir ~= 0 and vehObj then
            sendBlinkerCmd(vehObj, 0)
            slot.blinkerDir = 0
          end
          slot.lcState = "idle"
          slot.passingBoostMps = 0.0
          slot.overtakeLeadId = nil
          slot.lcCooldown = 4.0 + math.random() * 4.0
        end
      end
    else
      slot.offRoadTimer = slot.offRoadTimer + dt
      if slot.offRoadTimer >= C.OFF_HIGHWAY_RELEASE_SEC then
        return nil, 0.0, 0.0, 0.0
      end
    end
  else
    slot.offRoadTimer = 0.0
  end

  slot.edgeIdx = e.idx
  slot.n1 = e.n1
  slot.n2 = e.n2
  slot.s = tClamped * e.len
  local widthAtS = 2.0 * (e.r1 + (e.r2 - e.r1) * tClamped)
  return e, projX, projY, widthAtS
end

-- Lane-aware player corridor protection: blocks shifts INTO or ACROSS the player's lane/corridor,
-- while allowing AI cars in unrelated lanes (e.g. Lane 1 -> Lane 2 when player is in Lane 3) to overtake cleanly!
local function isPlayerThreateningLaneChange(hasPlayer, px, py, pz, pvx, pvy, vx, vy, vz, aiVx, aiVy, e, projX, projY, curLatM, targetLatM)
  if not hasPlayer then
    return false
  end
  if math.abs(pz - vz) > 6.0 then
    return false
  end

  local relLong = (vx - px) * e.dir2dX + (vy - py) * e.dir2dY
  local pLat = (px - projX) * e.rightX + (py - projY) * e.rightY
  local minLat = (curLatM < targetLatM) and curLatM or targetLatM
  local maxLat = (curLatM > targetLatM) and curLatM or targetLatM

  -- Fast-approaching player behind AI: block if player is in or immediately adjacent to maneuver corridor
  if relLong >= -18.0 and relLong <= C.LC_PLAYER_CORRIDOR_M then
    local playerAlong = pvx * e.dir2dX + pvy * e.dir2dY
    local aiAlong = aiVx * e.dir2dX + aiVy * e.dir2dY
    local closing = playerAlong - aiAlong
    if closing > C.LC_PLAYER_CLOSING_MPS then
      if pLat >= (minLat - 2.6) and pLat <= (maxLat + 2.6) then
        return true
      end
    end
  end

  -- Player right alongside: block if player overlaps target lane or maneuver sweep
  if math.abs(relLong) <= 24.0 then
    if pLat >= (minLat - 2.4) and pLat <= (maxLat + 2.4) then
      return true
    end
  end

  return false
end

local function isTargetLaneClear(vehId, targetLaneIdx, slot, e, projX, projY, widthAtS, vx, vy, vz, spd, rearClearM, frontClearM, aiList, hasPlayer, px, py, pz, pvx, pvy)
  local targetLatM = laneIdxToLatMeters(targetLaneIdx, widthAtS, slot.lanes)
  local laneTol = math.max(2.15, (widthAtS / slot.lanes) * 0.72)

  -- Check player occupancy in target lane (with closing-speed rear margin)
  if hasPlayer and math.abs(pz - vz) <= 4.5 then
    local pLat = (px - projX) * e.rightX + (py - projY) * e.rightY
    if math.abs(pLat - targetLatM) < (laneTol + 0.5) then
      local pLong = (px - vx) * e.dir2dX + (py - vy) * e.dir2dY
      local pAlong = pvx * e.dir2dX + pvy * e.dir2dY
      local dynRear = math.max(rearClearM, (pAlong - spd) * 3.2)
      if pLong > -dynRear and pLong < frontClearM then
        return false
      end
    end
  end

  -- Check every other active AI vehicle
  local checkRange = math.max(rearClearM, frontClearM) + 28.0
  local checkRangeSq = checkRange * checkRange
  for i = 1, #aiList do
    local o = aiList[i]
    if o.id ~= vehId and math.abs((o.z or 0.0) - vz) <= 4.5 then
      local ox = (o.x or 0.0) - vx
      local oy = (o.y or 0.0) - vy
      if (ox * ox + oy * oy) <= checkRangeSq then
        local oLong = ox * e.dir2dX + oy * e.dir2dY
        local oSpd = tonumber(o.speedMps) or 0.0
        local dynRear = math.max(rearClearM, (oSpd - spd) * 2.8)
        if oLong > -dynRear and oLong < frontClearM then
          local oSlot = st.slots[o.id]
          local oLat = oSlot and oSlot.curLatM or (((o.x or 0.0) - projX) * e.rightX + ((o.y or 0.0) - projY) * e.rightY)
          if math.abs(oLat - targetLatM) < laneTol then
            return false
          end
          if oSlot and oSlot.lcState ~= "idle" and oSlot.lcTargetLaneIdx == targetLaneIdx then
            return false
          end
        end
      end
    end
  end

  return true
end

local function findRelativeLongOfVehicle(targetVehId, vx, vy, vz, e, aiList, hasPlayer, px, py, pz)
  if targetVehId == nil then
    return nil
  end
  if targetVehId == -1 then
    if not hasPlayer or math.abs(pz - vz) > 5.0 then
      return nil
    end
    return (px - vx) * e.dir2dX + (py - vy) * e.dir2dY
  end
  for i = 1, #aiList do
    local o = aiList[i]
    if o.id == targetVehId then
      if math.abs((o.z or 0.0) - vz) > 5.0 then
        return nil
      end
      -- Positive means `targetVehId` is AHEAD of us; negative means we have PASSED `targetVehId`!
      return ((o.x or 0.0) - vx) * e.dir2dX + ((o.y or 0.0) - vy) * e.dir2dY
    end
  end
  return nil
end

-- ============================================================================
-- 20 Hz Highway Slot Director Step
-- ============================================================================

function M.stepDirector(dtReal, dtSim, cfg, playerSnap, aiList, blockedPoints, loopActive)
  if type(dtSim) ~= "number" or dtSim <= 0.0 then
    return {
      slotDirectedCount = st.slotDirectedCount,
      laneChangesActive = st.laneChangesActive,
    }
  end

  st.simClock = st.simClock + dtSim
  st.stepAccum = st.stepAccum + dtSim
  if st.stepAccum < (C.STEP_INTERVAL_SEC - 1e-4) then
    return {
      slotDirectedCount = st.slotDirectedCount,
      laneChangesActive = st.laneChangesActive,
    }
  end

  local dt = math.min(st.stepAccum, C.STEP_MAX_DT_SEC)
  st.stepAccum = 0.0

  if not M.ensureGraph() or st.graphEdges == 0 or type(aiList) ~= "table" then
    st.slotDirectedCount = 0
    st.laneChangesActive = 0
    return { slotDirectedCount = 0, laneChangesActive = 0 }
  end

  local varianceOn = (cfg == nil) or (cfg.smartTrafficVariance ~= false)
  local signalsOn = (cfg == nil) or (cfg.trafficSignalsAndLights ~= false)
  local tune, _, cooldownScale, rearClearM, idmHeadwayS = resolveStyleAndRisk(cfg)

  local hasPlayer = false
  local px, py, pz = 0.0, 0.0, 0.0
  local pvx, pvy, pSpeed = 0.0, 0.0, 0.0
  if type(playerSnap) == "table" then
    local x0, y0, z0 = extractXYZ(playerSnap)
    if x0 then
      hasPlayer = true
      px, py, pz = x0, y0, z0
      local pfx, pfy = normalize2D(playerSnap.fx or 0.0, playerSnap.fy or 1.0)
      pSpeed = tonumber(playerSnap.speedMps) or 0.0
      pvx = pfx * pSpeed
      pvy = pfy * pSpeed
    end
  end
  ensureBarrierFlags(blockedPoints, loopActive)

  local seenIds = scratch.seenIds
  for k in pairs(seenIds) do
    seenIds[k] = nil
  end

  local directedCount = 0
  local activeLcCount = 0
  local isRHD = st.isRightHandDrive
  local passingDir = isRHD and 1 or -1
  local outerDir = -passingDir
  local simClock = st.simClock

  for i = 1, #aiList do
    local item = aiList[i]
    local vehId = item and item.id or nil
    if type(vehId) == "number" then
      seenIds[vehId] = true

      if item.isPolice then
        if st.slots[vehId] then
          M.releaseSlot(vehId, true)
        end
      else
        local vehObj = getVehicleObj(vehId, item.obj)
        local vx, vy, vz = extractXYZ(item)
        if vehObj and vx then
          local vfx, vfy = normalize2D(item.fx or 0.0, item.fy or 1.0)
          local spd = tonumber(item.speedMps) or 0.0
          local aiVx = tonumber(item.vx) or (vfx * spd)
          local aiVy = tonumber(item.vy) or (vfy * spd)
          local dmg = tonumber(item.damage) or 0.0

          -- 1. Adopt eligible highway one-way vehicles smoothly into their nearest lane
          local slot = st.slots[vehId]
          if not slot then
            local match = M.findAlignedEdge(
              { x = vx, y = vy, z = vz },
              { x = vfx, y = vfy, z = item.fz or 0.0 },
              18.0,
              4.5,
              0.25
            )
            if match then
              local row = st.edgeByPair[match.n1]
              local eIdx = row and row[match.n2] or nil
              local edge = eIdx and st.edges[eIdx] or nil
              if edge then
                local laneIdx = latMetersToNearestLane(match.latOffset, match.width, match.lanes)
                local maxLat = computeSafeMaxLat(match.width, match.lanes)
                local initLatM = clamp(match.latOffset, -maxLat, maxLat)
                local targetLatM = laneIdxToLatMeters(laneIdx, match.width, match.lanes)
                local personalityKmh = drawDriverPersonalityKmh(tune.personalitySpanKmh)
                local dp1, dp2, do1, do2 = initOrganicDriftParams()
                local initCruise = computeLaneCruiseMps(laneIdx, match.lanes, isRHD, cfg, personalityKmh, 0.0)
                slot = {
                  vehId = vehId,
                  edgeIdx = edge.idx,
                  n1 = edge.n1,
                  n2 = edge.n2,
                  s = match.s,
                  laneIdx = laneIdx,
                  lanes = match.lanes,
                  curLatM = initLatM,
                  targetLatM = targetLatM,
                  smoothedSafeMaxLat = maxLat,
                  personalityKmh = personalityKmh,
                  driftPhase1 = dp1,
                  driftPhase2 = dp2,
                  driftOmega1 = do1,
                  driftOmega2 = do2,
                  desiredCruiseMps = initCruise,
                  curCruiseMps = (spd > 8.0) and clamp(spd, C.MIN_CRUISE_KMH / 3.6, C.MAX_CRUISE_KMH / 3.6) or initCruise,
                  passingBoostMps = 0.0,
                  smoothedCurveCap = 999.0,
                  committedNextEdgeIdx = nil,

                  lcState = "idle",
                  lcTimer = 0.0,
                  lcDuration = C.LC_SHIFT_MIN_SEC,
                  lcFromLaneIdx = laneIdx,
                  lcFromLatM = initLatM,
                  lcTargetLaneIdx = laneIdx,
                  lcAbortFromLatM = initLatM,
                  lcDir = 0,
                  lcCooldown = (tune.cooldownMin + math.random() * (tune.cooldownMax - tune.cooldownMin)) * cooldownScale,
                  overtakeLeadId = nil,
                  overtakeHomeLane = laneIdx,
                  passingTimer = 0.0,
                  passingClearedTimer = 0.0,
                  blinkerDir = 0,

                  ctrlLoaded = false,
                  cmdSeq = 0,
                  offRoadTimer = 0.0,
                }
                st.slots[vehId] = slot
              end
            end
          end

          -- 2. Direct active slot vehicle
          if slot then
            local e, projX, projY, widthAtS = advanceSlotOnGraph(
              slot, vehObj, vx, vy, vz, vfx, vfy, dt
            )

            if not e then
              -- Left one-way highway onto 2-way road: disable VLua controller & hand cleanly to stock traffic AI
              M.releaseSlot(vehId, true)
            else
              -- Handle dynamic lane-count transitions (e.g. 3-lane -> 2-lane) smoothly in meters
              local newLanes = computeLaneCount(widthAtS)
              if newLanes ~= slot.lanes then
                local mappedIdx = 1
                if newLanes >= 2 then
                  if slot.lanes <= 1 then
                    mappedIdx = isRHD and 1 or newLanes
                  else
                    local frac = (slot.laneIdx - 1) / (slot.lanes - 1)
                    mappedIdx = clamp(math.floor(frac * (newLanes - 1) + 1.5), 1, newLanes)
                  end
                end
                slot.lanes = newLanes
                slot.laneIdx = mappedIdx
                if slot.lcState ~= "idle" then
                  if slot.blinkerDir ~= 0 then
                    sendBlinkerCmd(vehObj, 0)
                    slot.blinkerDir = 0
                  end
                  slot.lcState = "idle"
                  slot.passingBoostMps = 0.0
                  slot.overtakeLeadId = nil
                  slot.lcCooldown = 4.0 + math.random() * 4.0
                end
                slot.targetLatM = laneIdxToLatMeters(mappedIdx, widthAtS, newLanes)
              else
                if slot.lcState == "idle" or slot.lcState == "passing" then
                  slot.targetLatM = laneIdxToLatMeters(slot.laneIdx, widthAtS, slot.lanes)
                end
              end

              -- 2b. Combined Organic Speed Variation (Driver Personality + Slow Dual-Sine Breathing)
              local driftKmh = 0.0
              if varianceOn then
                driftKmh = tune.driftAmpKmh * (
                  0.70 * math.sin(simClock * slot.driftOmega1 + slot.driftPhase1)
                  + 0.30 * math.sin(simClock * slot.driftOmega2 + slot.driftPhase2)
                )
              end
              local baseDesiredMps = computeLaneCruiseMps(slot.laneIdx, slot.lanes, isRHD, cfg, slot.personalityKmh, driftKmh)
              slot.desiredCruiseMps = baseDesiredMps

              local wantPassingBoost = (slot.lcState == "shifting_out" or slot.lcState == "passing")
              local targetBoost = wantPassingBoost and tune.passBoostMps or 0.0
              local boostDelta = targetBoost - (slot.passingBoostMps or 0.0)
              local maxBoostStep = (wantPassingBoost and C.PASSING_ACCEL_LIMIT_MPS2 or C.ORGANIC_ACCEL_LIMIT_MPS2) * dt
              slot.passingBoostMps = (slot.passingBoostMps or 0.0) + clamp(boostDelta, -maxBoostStep, maxBoostStep)

              local targetCruiseWithBoost = math.min(C.MAX_CRUISE_KMH / 3.6, baseDesiredMps + slot.passingBoostMps)
              local cruiseErr = targetCruiseWithBoost - slot.curCruiseMps
              local maxCruiseRate = (slot.passingBoostMps > 0.25 and cruiseErr > 0.0)
                and C.PASSING_ACCEL_LIMIT_MPS2
                or C.ORGANIC_ACCEL_LIMIT_MPS2
              slot.curCruiseMps = slot.curCruiseMps + clamp(cruiseErr, -maxCruiseRate * dt, maxCruiseRate * dt)

              -- 3. Forward Walk (210m), C1 Bezier Lookahead (15-34m), Full-Horizon Curvature & Fork Consensus
              local tx0, ty0, tz, tDirX, tDirY, tRightX, tRightY, tWidth, tLanes, rawCurveCap, _, minRClose, upcomingForkOrNarrow, commNext =
                sampleLookaheadAndCurvature(e, slot.s, spd, slot.lanes)
              slot.committedNextEdgeIdx = commNext

              local prevCap = slot.smoothedCurveCap or 999.0
              if rawCurveCap < prevCap then
                if prevCap > slot.curCruiseMps + 10.0 then
                  prevCap = math.max(spd, slot.curCruiseMps)
                end
                slot.smoothedCurveCap = math.max(rawCurveCap, prevCap - C.CURVE_CAP_MAX_DROP_MPS2 * dt)
              else
                if rawCurveCap >= 999.0 and prevCap >= slot.curCruiseMps then
                  slot.smoothedCurveCap = 999.0
                else
                  slot.smoothedCurveCap = math.min(rawCurveCap, prevCap + 10.0 * dt)
                end
              end

              -- 4. Frenet Curve-Aware IDM Car Following (range 95m -> detects slow traffic before braking!)
              local hasLead = false
              local leadDist = 999.0
              local leadSpeed = 999.0
              local leadVehId = nil
              local leadIsPlayer = false
              local ptsX = scratch.curvePtsX
              local ptsY = scratch.curvePtsY
              local ptsD = scratch.curvePtsD
              local pCount = scratch.curvePtsCount
              local wEdges = scratch.walkedEdges
              local wStartS = scratch.walkedStartS
              local wStartD = scratch.walkedStartD
              local wCount = scratch.walkedCount
              local idmCheckRangeSq = (C.IDM_MAX_RANGE_M + 8.0) * (C.IDM_MAX_RANGE_M + 8.0)

              if hasPlayer and math.abs(pz - vz) < C.IDM_DECK_DZ_M then
                local rx, ry = px - vx, py - vy
                if (rx * rx + ry * ry) < idmCheckRangeSq then
                  local pLongD, pLatD, segDirX, segDirY = projectOntoWalkedPolyline(px, py, ptsX, ptsY, ptsD, pCount)
                  if pLongD and pLongD > 1.5 and pLongD < C.IDM_MAX_RANGE_M then
                    if math.abs(pLatD - slot.curLatM) < C.IDM_SAME_LANE_LAT_M then
                      hasLead = true
                      leadDist = pLongD
                      leadSpeed = math.max(0.0, pvx * segDirX + pvy * segDirY)
                      leadVehId = -1
                      leadIsPlayer = true
                    end
                  end
                end
              end

              for j = 1, #aiList do
                local o = aiList[j]
                if o.id ~= vehId and math.abs((o.z or 0.0) - vz) < C.IDM_DECK_DZ_M then
                  local ox = o.x or 0.0
                  local oy = o.y or 0.0
                  local rx = ox - vx
                  local ry = oy - vy
                  if (rx * rx + ry * ry) < idmCheckRangeSq then
                    local oSlot = st.slots[o.id]
                    if oSlot then
                      if math.abs(oSlot.curLatM - slot.curLatM) < C.IDM_SAME_LANE_LAT_M then
                        for w = 1, wCount do
                          if wEdges[w].idx == oSlot.edgeIdx then
                            local longD = wStartD[w] + (oSlot.s - wStartS[w])
                            if longD > 1.5 and longD < leadDist and longD < C.IDM_MAX_RANGE_M then
                              local oEdge = wEdges[w]
                              local oSpd = tonumber(o.speedMps) or 0.0
                              local oVx = tonumber(o.vx) or ((tonumber(o.fx) or 0.0) * oSpd)
                              local oVy = tonumber(o.vy) or ((tonumber(o.fy) or 1.0) * oSpd)
                              hasLead = true
                              leadDist = longD
                              leadSpeed = math.max(0.0, oVx * oEdge.dir2dX + oVy * oEdge.dir2dY)
                              leadVehId = o.id
                              leadIsPlayer = false
                            end
                            break
                          end
                        end
                      end
                    else
                      local oLongD, oLatD, segDirX, segDirY = projectOntoWalkedPolyline(ox, oy, ptsX, ptsY, ptsD, pCount)
                      if oLongD and oLongD > 1.5 and oLongD < leadDist and oLongD < C.IDM_MAX_RANGE_M then
                        if math.abs(oLatD - slot.curLatM) < C.IDM_SAME_LANE_LAT_M then
                          local oSpd = tonumber(o.speedMps) or 0.0
                          local oVx = tonumber(o.vx) or ((tonumber(o.fx) or 0.0) * oSpd)
                          local oVy = tonumber(o.vy) or ((tonumber(o.fy) or 1.0) * oSpd)
                          hasLead = true
                          leadDist = oLongD
                          leadSpeed = math.max(0.0, oVx * segDirX + oVy * segDirY)
                          leadVehId = o.id
                          leadIsPlayer = false
                        end
                      end
                    end
                  end
                end
              end

              -- 5. Overtake-Only State Machine:
              --    idle -> signaling -> shifting_out -> passing -> signaling_return -> shifting_back (or aborting)
              if not signalsOn and slot.blinkerDir ~= 0 then
                sendBlinkerCmd(vehObj, 0)
                slot.blinkerDir = 0
              end

              local shiftDuration = clamp(
                math.max(C.LC_SHIFT_MIN_SEC, C.LC_SHIFT_DIST_M / math.max(spd, 15.0)),
                C.LC_SHIFT_MIN_SEC,
                C.LC_SHIFT_MAX_SEC
              )

              if slot.lcState == "idle" then
                local latErr = slot.targetLatM - slot.curLatM
                if math.abs(latErr) > 0.005 then
                  local maxStep = C.LAT_SLEW_MAX_MPS * dt
                  slot.curLatM = slot.curLatM + clamp(latErr, -maxStep, maxStep)
                end

                slot.lcCooldown = math.max(0.0, slot.lcCooldown - dt)
                if slot.lcCooldown <= 0.0
                  and slot.lanes >= 2
                  and dmg <= 80.0
                  and spd >= 14.0
                  and minRClose >= C.LC_MIN_CURVE_RADIUS_M
                  and not upcomingForkOrNarrow
                then
                  -- Strictly overtake-only (ZERO random shuffles: LC_SHUFFLE_PROB_PER_SEC = 0.0)
                  local triggerGap = math.max(C.LC_TRIGGER_GAP_MIN_M, spd * C.LC_TRIGGER_GAP_TIME_S)
                  local needOvertake = hasLead
                    and (leadDist < triggerGap)
                    and (leadSpeed < (slot.desiredCruiseMps - C.LC_TRIGGER_SPEED_DIFF_MPS))

                  if needOvertake then
                    local dirs = scratch.laneDirs
                    dirs[1] = passingDir
                    dirs[2] = outerDir

                    local started = false
                    for dIdx = 1, 2 do
                      local candLane = slot.laneIdx + dirs[dIdx]
                      if candLane >= 1 and candLane <= slot.lanes then
                        local candLatM = laneIdxToLatMeters(candLane, widthAtS, slot.lanes)
                        local pThreat = isPlayerThreateningLaneChange(
                          hasPlayer, px, py, pz, pvx, pvy, vx, vy, vz, aiVx, aiVy,
                          e, projX, projY, slot.curLatM, candLatM
                        )
                        if (not pThreat) and isTargetLaneClear(
                          vehId, candLane, slot, e, projX, projY, widthAtS,
                          vx, vy, vz, spd, rearClearM, C.LC_FRONT_CLEAR_M,
                          aiList, hasPlayer, px, py, pz, pvx, pvy
                        ) then
                          slot.lcState = "signaling"
                          slot.lcTimer = 0.0
                          slot.lcFromLaneIdx = slot.laneIdx
                          slot.lcFromLatM = slot.curLatM
                          slot.lcTargetLaneIdx = candLane
                          slot.targetLatM = candLatM
                          slot.lcDir = dirs[dIdx]
                          slot.overtakeLeadId = leadVehId
                          slot.overtakeHomeLane = slot.laneIdx
                          if signalsOn then
                            sendBlinkerCmd(vehObj, slot.lcDir)
                            slot.blinkerDir = slot.lcDir
                          end
                          started = true
                          break
                        end
                      end
                    end

                    if not started then
                      slot.lcCooldown = 1.4
                    end
                  end
                end
              elseif slot.lcState == "signaling" then
                slot.lcTimer = slot.lcTimer + dt
                local candLatM = laneIdxToLatMeters(slot.lcTargetLaneIdx, widthAtS, slot.lanes)
                local pThreat = isPlayerThreateningLaneChange(
                  hasPlayer, px, py, pz, pvx, pvy, vx, vy, vz, aiVx, aiVy,
                  e, projX, projY, slot.curLatM, candLatM
                )
                local stillClear = (not pThreat)
                  and (slot.lanes >= 2)
                  and (dmg <= 80.0)
                  and (minRClose >= C.LC_MIN_CURVE_RADIUS_M)
                  and (not upcomingForkOrNarrow)
                  and isTargetLaneClear(
                    vehId, slot.lcTargetLaneIdx, slot, e, projX, projY, widthAtS,
                    vx, vy, vz, spd, rearClearM, C.LC_FRONT_CLEAR_M,
                    aiList, hasPlayer, px, py, pz, pvx, pvy
                  )

                if not stillClear then
                  if slot.blinkerDir ~= 0 then
                    sendBlinkerCmd(vehObj, 0)
                    slot.blinkerDir = 0
                  end
                  slot.lcState = "idle"
                  slot.overtakeLeadId = nil
                  slot.targetLatM = laneIdxToLatMeters(slot.lcFromLaneIdx, widthAtS, slot.lanes)
                  slot.lcCooldown = 3.5 + math.random() * 3.0
                elseif slot.lcTimer >= C.LC_SIGNAL_SEC then
                  slot.lcState = "shifting_out"
                  slot.lcTimer = 0.0
                  slot.lcDuration = shiftDuration
                  slot.lcFromLatM = slot.curLatM
                  slot.targetLatM = candLatM
                end
              elseif slot.lcState == "shifting_out" then
                slot.lcTimer = slot.lcTimer + dt
                local progress = clamp(slot.lcTimer / math.max(1.0, slot.lcDuration), 0.0, 1.0)
                slot.targetLatM = laneIdxToLatMeters(slot.lcTargetLaneIdx, widthAtS, slot.lanes)
                local pThreat = isPlayerThreateningLaneChange(
                  hasPlayer, px, py, pz, pvx, pvy, vx, vy, vz, aiVx, aiVy,
                  e, projX, projY, slot.curLatM, slot.targetLatM
                )

                -- Only abort if < 25% shifted; if >= 25%, complete smoothly instead of whipping back!
                if progress < C.LC_ABORT_MAX_PROGRESS and pThreat then
                  if slot.blinkerDir ~= 0 then
                    sendBlinkerCmd(vehObj, 0)
                    slot.blinkerDir = 0
                  end
                  slot.lcState = "aborting"
                  slot.lcTimer = 0.0
                  slot.lcAbortFromLatM = slot.curLatM
                  slot.targetLatM = laneIdxToLatMeters(slot.lcFromLaneIdx, widthAtS, slot.lanes)
                  slot.laneIdx = slot.lcFromLaneIdx
                  slot.overtakeLeadId = nil
                else
                  local ease = quinticEase(progress)
                  slot.curLatM = slot.lcFromLatM + (slot.targetLatM - slot.lcFromLatM) * ease

                  if progress >= 1.0 then
                    slot.curLatM = slot.targetLatM
                    slot.laneIdx = slot.lcTargetLaneIdx
                    if slot.blinkerDir ~= 0 then
                      sendBlinkerCmd(vehObj, 0)
                      slot.blinkerDir = 0
                    end
                    slot.lcState = "passing"
                    slot.passingTimer = 0.0
                    slot.passingClearedTimer = 0.0
                  end
                end
              elseif slot.lcState == "passing" then
                -- Keep lane centered smoothly while passing the slower car
                local latErr = slot.targetLatM - slot.curLatM
                if math.abs(latErr) > 0.005 then
                  local maxStep = C.LAT_SLEW_MAX_MPS * dt
                  slot.curLatM = slot.curLatM + clamp(latErr, -maxStep, maxStep)
                end

                slot.passingTimer = slot.passingTimer + dt
                local leadRelLong = findRelativeLongOfVehicle(slot.overtakeLeadId, vx, vy, vz, e, aiList, hasPlayer, px, py, pz)
                local passedLead = (leadRelLong == nil) or (leadRelLong <= -C.LC_PASS_CLEAR_AHEAD_M)

                if passedLead then
                  slot.passingClearedTimer = slot.passingClearedTimer + dt
                else
                  slot.passingClearedTimer = 0.0
                end

                local homeValid = (slot.overtakeHomeLane ~= nil)
                  and (slot.overtakeHomeLane >= 1)
                  and (slot.overtakeHomeLane <= slot.lanes)
                  and (slot.overtakeHomeLane ~= slot.laneIdx)

                if slot.passingClearedTimer >= C.LC_PASS_MIN_HOLD_SEC and homeValid then
                  local canTryReturn = (dmg <= 80.0)
                    and (spd >= 14.0)
                    and (minRClose >= C.LC_MIN_CURVE_RADIUS_M)
                    and (not upcomingForkOrNarrow)

                  local retStarted = false
                  if canTryReturn then
                    local homeLatM = laneIdxToLatMeters(slot.overtakeHomeLane, widthAtS, slot.lanes)
                    local pThreat = isPlayerThreateningLaneChange(
                      hasPlayer, px, py, pz, pvx, pvy, vx, vy, vz, aiVx, aiVy,
                      e, projX, projY, slot.curLatM, homeLatM
                    )
                    if (not pThreat) and isTargetLaneClear(
                      vehId, slot.overtakeHomeLane, slot, e, projX, projY, widthAtS,
                      vx, vy, vz, spd, rearClearM, C.LC_RETURN_FRONT_CLEAR_M,
                      aiList, hasPlayer, px, py, pz, pvx, pvy
                    ) then
                      slot.lcState = "signaling_return"
                      slot.lcTimer = 0.0
                      slot.lcFromLaneIdx = slot.laneIdx
                      slot.lcFromLatM = slot.curLatM
                      slot.lcTargetLaneIdx = slot.overtakeHomeLane
                      slot.targetLatM = homeLatM
                      slot.lcDir = (slot.overtakeHomeLane > slot.laneIdx) and 1 or -1
                      if signalsOn then
                        sendBlinkerCmd(vehObj, slot.lcDir)
                        slot.blinkerDir = slot.lcDir
                      end
                      retStarted = true
                    end
                  end

                  if (not retStarted) and (slot.passingTimer >= C.LC_PASS_MAX_SEC or slot.passingClearedTimer >= 3.5) then
                    -- Home lane busy or curve ahead: calmly stay in current lane as cruise lane
                    slot.lcState = "idle"
                    slot.overtakeLeadId = nil
                    slot.lcCooldown = (tune.cooldownMin + math.random() * (tune.cooldownMax - tune.cooldownMin)) * cooldownScale
                  end
                elseif (not homeValid) or (slot.passingTimer >= C.LC_PASS_MAX_SEC) then
                  slot.lcState = "idle"
                  slot.overtakeLeadId = nil
                  slot.lcCooldown = (tune.cooldownMin + math.random() * (tune.cooldownMax - tune.cooldownMin)) * cooldownScale
                end
              elseif slot.lcState == "signaling_return" then
                slot.lcTimer = slot.lcTimer + dt
                local homeLatM = laneIdxToLatMeters(slot.lcTargetLaneIdx, widthAtS, slot.lanes)
                local pThreat = isPlayerThreateningLaneChange(
                  hasPlayer, px, py, pz, pvx, pvy, vx, vy, vz, aiVx, aiVy,
                  e, projX, projY, slot.curLatM, homeLatM
                )
                local stillClear = (not pThreat)
                  and (slot.lanes >= 2)
                  and (dmg <= 80.0)
                  and (minRClose >= C.LC_MIN_CURVE_RADIUS_M)
                  and (not upcomingForkOrNarrow)
                  and isTargetLaneClear(
                    vehId, slot.lcTargetLaneIdx, slot, e, projX, projY, widthAtS,
                    vx, vy, vz, spd, rearClearM, C.LC_RETURN_FRONT_CLEAR_M,
                    aiList, hasPlayer, px, py, pz, pvx, pvy
                  )

                if not stillClear then
                  if slot.blinkerDir ~= 0 then
                    sendBlinkerCmd(vehObj, 0)
                    slot.blinkerDir = 0
                  end
                  slot.lcState = "idle"
                  slot.overtakeLeadId = nil
                  slot.targetLatM = laneIdxToLatMeters(slot.laneIdx, widthAtS, slot.lanes)
                  slot.lcCooldown = (tune.cooldownMin + math.random() * (tune.cooldownMax - tune.cooldownMin)) * cooldownScale
                elseif slot.lcTimer >= C.LC_RETURN_SIGNAL_SEC then
                  slot.lcState = "shifting_back"
                  slot.lcTimer = 0.0
                  slot.lcDuration = shiftDuration
                  slot.lcFromLatM = slot.curLatM
                  slot.targetLatM = homeLatM
                end
              elseif slot.lcState == "shifting_back" then
                slot.lcTimer = slot.lcTimer + dt
                local progress = clamp(slot.lcTimer / math.max(1.0, slot.lcDuration), 0.0, 1.0)
                slot.targetLatM = laneIdxToLatMeters(slot.lcTargetLaneIdx, widthAtS, slot.lanes)
                local pThreat = isPlayerThreateningLaneChange(
                  hasPlayer, px, py, pz, pvx, pvy, vx, vy, vz, aiVx, aiVy,
                  e, projX, projY, slot.curLatM, slot.targetLatM
                )

                if progress < C.LC_ABORT_MAX_PROGRESS and pThreat then
                  if slot.blinkerDir ~= 0 then
                    sendBlinkerCmd(vehObj, 0)
                    slot.blinkerDir = 0
                  end
                  slot.lcState = "aborting"
                  slot.lcTimer = 0.0
                  slot.lcAbortFromLatM = slot.curLatM
                  slot.targetLatM = laneIdxToLatMeters(slot.lcFromLaneIdx, widthAtS, slot.lanes)
                  slot.laneIdx = slot.lcFromLaneIdx
                  slot.overtakeLeadId = nil
                else
                  local ease = quinticEase(progress)
                  slot.curLatM = slot.lcFromLatM + (slot.targetLatM - slot.lcFromLatM) * ease

                  if progress >= 1.0 then
                    slot.curLatM = slot.targetLatM
                    slot.laneIdx = slot.lcTargetLaneIdx
                    if slot.blinkerDir ~= 0 then
                      sendBlinkerCmd(vehObj, 0)
                      slot.blinkerDir = 0
                    end
                    slot.lcState = "idle"
                    slot.overtakeLeadId = nil
                    slot.lcCooldown = (tune.cooldownMin + math.random() * (tune.cooldownMax - tune.cooldownMin)) * cooldownScale
                  end
                end
              elseif slot.lcState == "aborting" then
                slot.lcTimer = slot.lcTimer + dt
                local progress = clamp(slot.lcTimer / C.LC_ABORT_RETURN_SEC, 0.0, 1.0)
                local ease = quinticEase(progress)
                slot.curLatM = slot.lcAbortFromLatM + (slot.targetLatM - slot.lcAbortFromLatM) * ease
                if progress >= 1.0 then
                  slot.curLatM = slot.targetLatM
                  slot.lcState = "idle"
                  slot.overtakeLeadId = nil
                  slot.lcCooldown = 6.0 + math.random() * 6.0
                end
              end

              if slot.lcState ~= "idle" then
                activeLcCount = activeLcCount + 1
              end

              -- Continuous slew-rate limit on safeMaxLat (<= 0.90 m/s, NEVER 1-tick lateral clamp!)
              local rawSafeMaxLat = computeSafeMaxLat(tWidth, tLanes)
              local prevSafeLat = slot.smoothedSafeMaxLat
              if prevSafeLat == nil then
                prevSafeLat = rawSafeMaxLat
              else
                local maxLatDelta = C.SAFE_LAT_SLEW_MPS * dt
                prevSafeLat = prevSafeLat + clamp(rawSafeMaxLat - prevSafeLat, -maxLatDelta, maxLatDelta)
              end
              slot.smoothedSafeMaxLat = prevSafeLat

              local latM = clamp(slot.curLatM, -prevSafeLat, prevSafeLat)
              local tx = tx0 + tRightX * latM
              local ty = ty0 + tRightY * latM

              -- 6. Combine Organic Cruise Speed, Slew-Limited Curvature Cap & Frenet IDM
              local freeSpeed = slot.curCruiseMps
              local curveLimited = (slot.smoothedCurveCap < (freeSpeed - 0.5))
              local desiredSpeed = math.min(freeSpeed, slot.smoothedCurveCap)
              local idmLimited = false
              local emergencyBrake = false

              if hasLead then
                local netGap = math.max(0.5, leadDist - C.IDM_VEHICLE_LEN_M)
                local relVel = spd - leadSpeed
                local denom = 2.0 * math.sqrt(C.IDM_MAX_ACC * C.IDM_COMFORT_DEC)
                local dynTerm = math.max(0.0, spd * idmHeadwayS + (spd * relVel) / denom)
                local sStar = C.IDM_MIN_GAP_M + dynTerm

                local vRatio = spd / math.max(1.0, desiredSpeed)
                local freeTerm = vRatio * vRatio * vRatio * vRatio
                local gapRatio = sStar / math.max(1.0, netGap)
                local idmAcc = clamp(C.IDM_MAX_ACC * (1.0 - freeTerm - gapRatio * gapRatio), -6.5, 2.5)
                local idmSpeed = math.max(0.0, spd + idmAcc * 0.65)

                if netGap < C.IDM_MIN_GAP_M then
                  local safetyScale = clamp((netGap - 3.0) / (C.IDM_MIN_GAP_M - 3.0), 0.0, 1.0)
                  idmSpeed = math.min(idmSpeed, leadSpeed * safetyScale)
                end
                if netGap < C.EMERGENCY_BRAKE_GAP_M and relVel > 2.5 then
                  emergencyBrake = true
                end
                if idmSpeed < (desiredSpeed - 0.4) then
                  idmLimited = true
                  desiredSpeed = idmSpeed
                end
              end
              desiredSpeed = math.max(0.0, desiredSpeed)

              -- 7. Explicit brakeHint ONLY for curves / IDM / emergency (0.0 for organic drift -> zero phantom brake lights!)
              local brakeHint = 0.0
              if emergencyBrake then
                brakeHint = clamp(0.65 + math.max(0.0, spd - desiredSpeed) * 0.06, 0.65, 1.0)
              elseif (curveLimited or idmLimited) and desiredSpeed < (spd - 1.1) then
                brakeHint = clamp((spd - desiredSpeed - 0.9) * 0.085, 0.06, 0.55)
              end

              -- Fallback cmdSpeed for ai.setSlotTrafficTarget if VLua controller hasn't loaded yet
              local fallbackSpeed
              if desiredSpeed < spd then
                if (spd - desiredSpeed) < C.COAST_DEADBAND_MPS and not emergencyBrake then
                  fallbackSpeed = spd
                elseif emergencyBrake then
                  local step = clamp((spd - desiredSpeed) * 0.20, C.EMERGENCY_BRAKE_MIN_STEP, C.EMERGENCY_BRAKE_MAX_STEP)
                  fallbackSpeed = math.max(desiredSpeed, spd - step)
                else
                  local step = clamp((spd - desiredSpeed) * C.BRAKE_GAIN, C.BRAKE_MIN_STEP, C.BRAKE_MAX_STEP)
                  fallbackSpeed = math.max(desiredSpeed, spd - step)
                end
              elseif desiredSpeed > spd then
                fallbackSpeed = math.min(desiredSpeed, spd + C.ACCEL_MAX_STEP)
              else
                fallbackSpeed = desiredSpeed
              end

              -- 8. Dispatch ONE compact target packet at 20 Hz to VLua nohesiTrafficCtrl
              if isFinite(tx) and isFinite(ty) and isFinite(tz) and isFinite(desiredSpeed) then
                slot.cmdSeq = (slot.cmdSeq or 0) + 1
                if not slot.ctrlLoaded then
                  slot.ctrlLoaded = true
                  queueVehLua(vehObj, string.format(
                    "if not nohesiTrafficCtrl then extensions.load('nohesiTrafficCtrl') end; if nohesiTrafficCtrl and nohesiTrafficCtrl.setTarget then nohesiTrafficCtrl.setTarget(%.2f,%.2f,%.2f,%.4f,%.4f,%.2f,%.3f,%.2f,%d) elseif ai and ai.setSlotTrafficTarget then ai.setSlotTrafficTarget(%.2f,%.2f,%.2f,%.2f) end; if obj then obj:setSelfCollisionMode(2); obj:setAerodynamicsMode(2) end",
                    tx, ty, tz, tDirX, tDirY, desiredSpeed, brakeHint, C.CURVE_LAT_G, slot.cmdSeq,
                    tx, ty, tz, fallbackSpeed
                  ))
                else
                  queueVehLua(vehObj, string.format(
                    "if nohesiTrafficCtrl and nohesiTrafficCtrl.setTarget then nohesiTrafficCtrl.setTarget(%.2f,%.2f,%.2f,%.4f,%.4f,%.2f,%.3f,%.2f,%d) elseif ai and ai.setSlotTrafficTarget then ai.setSlotTrafficTarget(%.2f,%.2f,%.2f,%.2f) end",
                    tx, ty, tz, tDirX, tDirY, desiredSpeed, brakeHint, C.CURVE_LAT_G, slot.cmdSeq,
                    tx, ty, tz, fallbackSpeed
                  ))
                end
              end

              directedCount = directedCount + 1
            end
          end
        end
      end
    end
  end

  -- Prune slots for despawned vehicles
  for vehId in pairs(st.slots) do
    if not seenIds[vehId] then
      st.slots[vehId] = nil
    end
  end

  st.slotDirectedCount = directedCount
  st.laneChangesActive = activeLcCount

  return {
    slotDirectedCount = directedCount,
    laneChangesActive = activeLcCount,
  }
end

function M.getStats()
  return {
    slotDirectedCount = st.slotDirectedCount,
    forwardWaveSpawns = st.forwardWaveSpawns,
    laneChangesActive = st.laneChangesActive,
    graphEdges = st.graphEdges,
  }
end

-- ============================================================================
-- BeamNG Extension Lifecycle Hooks
-- ============================================================================

function M.onExtensionLoaded()
  M.reset()
  logInfo("NoHesi v6.4.1 Highway Slot Traffic Director loaded.")
end

function M.onExtensionUnloaded()
  M.clearSlots()
  M.reset()
end

function M.onNavgraphReloaded()
  M.clearSlots()
  M.reset()
end

function M.onClientStartMission()
  M.clearSlots()
  M.reset()
end

function M.onClientEndMission()
  M.clearSlots()
  M.reset()
end

function M.onWorldReadyState(readyState)
  if readyState == 0 then
    M.clearSlots()
    M.reset()
  end
end

return M
