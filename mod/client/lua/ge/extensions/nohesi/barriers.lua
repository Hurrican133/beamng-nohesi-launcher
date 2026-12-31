-- NoHesi v4.2.0 - Shutoko C1 Infinite Loop Physical 3D Roadblocks & Custom Ramp Blocker
-- BeamNG.drive v0.41 Client GE Lua Extension

local M = {}

local C = {
  LOG_TAG = "nohesi_barriers",
  CONFIG_PATH = "settings/nohesi_c1_barriers.json",
  GROUP_NAME = "NoHesiBarriersGroup",

  SHAPE_CONCRETE = "/art/shapes/race/s_concrete_arrow_barrier.dae",
  SHAPE_ARROWBOARD = "/art/shapes/objects/arrowboard_L.dae",

  BARRIER_UNIT_SPACING_M = 2.35,
  ARROWBOARD_BEHIND_M = 1.8,
  SURFACE_PROBE_UP_M = 3.0,
  SURFACE_SNAP_MAX_DELTA_M = 6.0,

  CUSTOM_PLACE_AHEAD_M = 6.5,
  CUSTOM_DEFAULT_WIDTH_M = 8.5,
  MAX_CUSTOM_BARRIERS = 30,

  MISSION_START_DELAY_SEC = 1.2,
  MISSION_RETRY_DELAY_SEC = 0.5,
  MISSION_MAX_RETRIES = 12,
  BLOCKED_POINT_RADIUS_M = 45.0,
}

-- 3 Official C1 + Rainbow Bridge + Tatsumi Southbound Exit Roadblocks
local OFFICIAL_BARRIERS = {
  {
    id = "c1_daiba_sb",
    label = "Daiba / Ariake Sul",
    x = 3247.9,
    y = 3608.1,
    z = 880.4,
    width = 7.4,
    hx = 0.541,
    hy = -0.841,
  },
  {
    id = "c1_shibaura_sb",
    label = "Shibaura / Route 1 Sul",
    x = 1183.8,
    y = 5311.3,
    z = 859.5,
    width = 8.5,
    hx = -0.383,
    hy = -0.924,
  },
  {
    id = "c1_wangan_wb",
    label = "Wangan Oeste (Pós-Rainbow Bridge)",
    x = 4216.5,
    y = 3734.7,
    z = 854.1,
    width = 11.5,
    hx = -0.833,
    hy = -0.553,
  },
}

local cfg = {
  loopEnabled = true,
  customBarriers = {},
}

local rt = {
  spawnedCount = 0,
  blockedPoints = {},
  pendingRebuild = false,
  rebuildDelay = 0,
  rebuildRetries = 0,
  configLoaded = false,
  seqCounter = 0,
}

-- ============================================================================
-- Helpers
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

local function roundN(val, decimals)
  local mult = 10 ^ (decimals or 2)
  return math.floor((val * mult) + 0.5) / mult
end

local function normalize2D(x, y)
  local nx = tonumber(x) or 0
  local ny = tonumber(y) or 1
  local len = math.sqrt(nx * nx + ny * ny)
  if len > 0.0001 then
    return nx / len, ny / len
  end
  return 0, 1
end

local function isBeamMP()
  return type(TriggerServerEvent) == "function" and type(AddEventHandler) == "function"
end

local function isC1Level()
  if type(getMissionFilename) ~= "function" then
    return false
  end
  local ok, fn = pcall(getMissionFilename)
  if not ok or type(fn) ~= "string" or fn == "" then
    return false
  end
  local lower = string.lower(fn):gsub("\\", "/")
  return (lower:find("/c1/", 1, true) ~= nil) or (lower:find("levels/c1", 1, true) ~= nil)
end

local function sanitizeBarrierEntry(raw, fallbackIdx)
  if type(raw) ~= "table" then
    return nil
  end
  local x = tonumber(raw.x)
  local y = tonumber(raw.y)
  local z = tonumber(raw.z)
  if not x or not y or not z then
    return nil
  end
  local hx, hy = normalize2D(raw.hx, raw.hy)
  local width = tonumber(raw.width) or C.CUSTOM_DEFAULT_WIDTH_M
  if width < 2.5 then width = 2.5 end
  if width > 30.0 then width = 30.0 end

  local id = (type(raw.id) == "string" and raw.id ~= "")
    and raw.id
    or ("custom_" .. tostring(fallbackIdx or 1))
  local label = (type(raw.label) == "string" and raw.label ~= "")
    and raw.label
    or ("Rampa #" .. tostring(fallbackIdx or 1))

  return {
    id = id,
    label = label,
    x = roundN(x, 2),
    y = roundN(y, 2),
    z = roundN(z, 2),
    width = roundN(width, 2),
    hx = roundN(hx, 3),
    hy = roundN(hy, 3),
  }
end

local function sanitizeCustomList(list)
  local out = {}
  if type(list) ~= "table" then
    return out
  end
  for i = 1, #list do
    if #out >= C.MAX_CUSTOM_BARRIERS then
      break
    end
    local entry = sanitizeBarrierEntry(list[i], #out + 1)
    if entry then
      out[#out + 1] = entry
    end
  end
  return out
end

local function loadConfig()
  cfg.loopEnabled = true
  cfg.customBarriers = {}
  rt.configLoaded = true

  if type(jsonReadFile) ~= "function" then
    return
  end
  local ok, data = pcall(jsonReadFile, C.CONFIG_PATH)
  if not ok or type(data) ~= "table" then
    return
  end
  if type(data.loopEnabled) == "boolean" then
    cfg.loopEnabled = data.loopEnabled
  end
  if type(data.customBarriers) == "table" then
    cfg.customBarriers = sanitizeCustomList(data.customBarriers)
  end
end

local function saveConfig()
  if type(jsonWriteFile) ~= "function" then
    return false
  end
  local payload = {
    loopEnabled = (cfg.loopEnabled == true),
    customBarriers = cfg.customBarriers,
  }
  local ok, err = pcall(jsonWriteFile, C.CONFIG_PATH, payload, true)
  if not ok then
    logWarn("Failed to save " .. C.CONFIG_PATH .. ": " .. tostring(err))
    return false
  end
  return true
end

local function pushToServer()
  if not isBeamMP() or type(jsonEncode) ~= "function" then
    return false
  end
  local payload = {
    loopEnabled = (cfg.loopEnabled == true),
    customBarriers = cfg.customBarriers,
  }
  local okEnc, encoded = pcall(jsonEncode, payload)
  if not okEnc or type(encoded) ~= "string" then
    return false
  end
  local okSend, err = pcall(TriggerServerEvent, "NoHesi_SetBarriers", encoded)
  if not okSend then
    logWarn("TriggerServerEvent(NoHesi_SetBarriers) failed: " .. tostring(err))
    return false
  end
  return true
end

-- ============================================================================
-- 3D Physical Barrier Spawning & Teardown (BeamNG v0.41 GE API)
-- ============================================================================

local function getSurfaceZ(x, y, fallbackZ)
  if be and type(be.getSurfaceHeightBelow) == "function" and type(vec3) == "function" then
    local ok, sz = pcall(be.getSurfaceHeightBelow, be, vec3(x, y, fallbackZ + C.SURFACE_PROBE_UP_M))
    if ok and type(sz) == "number" and math.abs(sz - fallbackZ) < C.SURFACE_SNAP_MAX_DELTA_M then
      return sz
    end
  end
  return fallbackZ
end

local function reloadPhysicsCollision()
  if be and type(be.reloadCollision) == "function" then
    local ok, err = pcall(be.reloadCollision, be)
    if not ok then
      logWarn("be:reloadCollision failed: " .. tostring(err))
    end
  end
end

local function destroyBarriers(shouldReloadCollision)
  local hadAny = (rt.spawnedCount > 0)
  rt.spawnedCount = 0
  rt.blockedPoints = {}

  if scenetree and type(scenetree.findObject) == "function" then
    local okFind, grp = pcall(scenetree.findObject, C.GROUP_NAME)
    if okFind and grp then
      hadAny = true
      pcall(grp.delete, grp)
    end
  end

  if shouldReloadCollision and hadAny then
    reloadPhysicsCollision()
  end
end

local function createBarrierGroup()
  if not scenetree or not scenetree.MissionGroup then
    return nil
  end
  if type(createObject) ~= "function" then
    return nil
  end
  local ok, grp = pcall(createObject, "SimGroup")
  if not ok or not grp then
    return nil
  end
  grp.canSave = false
  local okReg = pcall(grp.registerObject, grp, C.GROUP_NAME)
  if not okReg then
    pcall(grp.delete, grp)
    return nil
  end
  pcall(scenetree.MissionGroup.addObject, scenetree.MissionGroup, grp)
  return grp
end

local function spawnStaticShape(group, uniqueName, shapePath, px, py, pz, quat)
  if not group or type(createObject) ~= "function" then
    return false
  end
  local ok, obj = pcall(createObject, "TSStatic")
  if not ok or not obj then
    return false
  end

  obj.shapeName = shapePath
  obj.collisionType = "Collision Mesh"
  obj.canSave = false

  if quat and type(obj.setPosRot) == "function" then
    pcall(obj.setPosRot, obj, px, py, pz, quat.x, quat.y, quat.z, quat.w)
  elseif type(obj.setPosition) == "function" and type(vec3) == "function" then
    pcall(obj.setPosition, obj, vec3(px, py, pz))
  end

  local okReg = pcall(obj.registerObject, obj, uniqueName)
  if not okReg then
    pcall(obj.delete, obj)
    return false
  end

  pcall(group.addObject, group, obj)
  return true
end

local function spawnBarrierRow(group, b, rowIndex)
  if not group or type(b) ~= "table" then
    return 0
  end
  if type(vec3) ~= "function" or type(quatFromDir) ~= "function" then
    return 0
  end

  local hx, hy = normalize2D(b.hx, b.hy)
  local rx, ry = -hy, hx
  local width = tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M
  local unitCount = math.max(1, math.ceil(width / C.BARRIER_UNIT_SPACING_M))

  local okRot, quat = pcall(quatFromDir, vec3(-hx, -hy, 0), vec3(0, 0, 1))
  if not okRot or not quat then
    return 0
  end

  local spawned = 0
  local halfSpanIdx = (unitCount - 1) * 0.5
  rt.seqCounter = rt.seqCounter + 1
  local prefix = string.format("nohesi_bar_%d_%d", rt.seqCounter, rowIndex)

  -- Tile concrete arrow barriers across road width spaced every 2.35m (zero car-sized gaps)
  for u = 1, unitCount do
    local offset = (u - 1 - halfSpanIdx) * C.BARRIER_UNIT_SPACING_M
    local ux = b.x + rx * offset
    local uy = b.y + ry * offset
    local uz = getSurfaceZ(ux, uy, b.z)
    local name = string.format("%s_c%d", prefix, u)
    if spawnStaticShape(group, name, C.SHAPE_CONCRETE, ux, uy, uz, quat) then
      spawned = spawned + 1
    end
  end

  -- Luminous arrowboard 1.8m behind center of barrier row, facing incoming traffic
  local ax = b.x + hx * C.ARROWBOARD_BEHIND_M
  local ay = b.y + hy * C.ARROWBOARD_BEHIND_M
  local az = getSurfaceZ(ax, ay, b.z)
  local boardName = prefix .. "_ab"
  if spawnStaticShape(group, boardName, C.SHAPE_ARROWBOARD, ax, ay, az, quat) then
    spawned = spawned + 1
  end

  return spawned
end

local function rebuildBarriers()
  if not rt.configLoaded then
    loadConfig()
  end

  local hadPrev = (rt.spawnedCount > 0)
  destroyBarriers(false)

  if not isC1Level() then
    if hadPrev then
      reloadPhysicsCollision()
    end
    return 0
  end

  if not scenetree or not scenetree.MissionGroup then
    return 0
  end

  local activeList = {}
  if cfg.loopEnabled == true then
    for i = 1, #OFFICIAL_BARRIERS do
      activeList[#activeList + 1] = OFFICIAL_BARRIERS[i]
    end
  end
  for i = 1, #cfg.customBarriers do
    activeList[#activeList + 1] = cfg.customBarriers[i]
  end

  if #activeList == 0 then
    if hadPrev then
      reloadPhysicsCollision()
    end
    return 0
  end

  local group = createBarrierGroup()
  if not group then
    logWarn("Could not create SimGroup " .. C.GROUP_NAME)
    return 0
  end

  local totalSpawned = 0
  local pts = {}
  for i = 1, #activeList do
    local b = activeList[i]
    totalSpawned = totalSpawned + spawnBarrierRow(group, b, i)
    pts[#pts + 1] = {
      x = b.x,
      y = b.y,
      z = b.z,
      radius = C.BLOCKED_POINT_RADIUS_M,
    }
  end

  rt.spawnedCount = totalSpawned
  rt.blockedPoints = pts

  -- Single collision rebuild after all TSStatic barriers are registered
  reloadPhysicsCollision()

  logInfo(string.format(
    "Rebuilt C1 barriers: loop=%s, rows=%d (official=%d, custom=%d), objects=%d",
    tostring(cfg.loopEnabled == true),
    #activeList,
    cfg.loopEnabled and #OFFICIAL_BARRIERS or 0,
    #cfg.customBarriers,
    totalSpawned
  ))
  return totalSpawned
end

local function scheduleRebuild(delaySec)
  rt.pendingRebuild = true
  rt.rebuildDelay = tonumber(delaySec) or C.MISSION_START_DELAY_SEC
  rt.rebuildRetries = 0
end

-- ============================================================================
-- Public API
-- ============================================================================

function M.isC1Level()
  return isC1Level()
end

function M.isLoopActive()
  return isC1Level() and (cfg.loopEnabled == true)
end

function M.getBlockedPoints()
  return rt.blockedPoints
end

function M.getState()
  if not rt.configLoaded then
    loadConfig()
  end
  return {
    isC1 = isC1Level(),
    loopEnabled = (cfg.loopEnabled == true),
    officialCount = #OFFICIAL_BARRIERS,
    customCount = #cfg.customBarriers,
    customBarriers = cfg.customBarriers,
    activeObjects = rt.spawnedCount,
  }
end

function M.setLoopEnabled(v)
  if not rt.configLoaded then
    loadConfig()
  end
  cfg.loopEnabled = (v == true)
  saveConfig()
  rebuildBarriers()
  pushToServer()
  return cfg.loopEnabled
end

function M.addCustomBarrierAtPlayer(label)
  if not rt.configLoaded then
    loadConfig()
  end
  if #cfg.customBarriers >= C.MAX_CUSTOM_BARRIERS then
    logWarn("Custom barrier limit reached (" .. tostring(C.MAX_CUSTOM_BARRIERS) .. ").")
    return false, "max_barriers_reached"
  end

  if not be or type(be.getPlayerVehicle) ~= "function" then
    return false, "no_player_vehicle"
  end
  local okVeh, veh = pcall(be.getPlayerVehicle, be, 0)
  if not okVeh or not veh then
    return false, "no_player_vehicle"
  end

  local okPos, pos = pcall(veh.getPosition, veh)
  local okDir, fwd = pcall(veh.getDirectionVector, veh)
  if not okPos or not pos or not okDir or not fwd then
    return false, "invalid_vehicle_transform"
  end

  local hx, hy = normalize2D(fwd.x, fwd.y)
  local bx = (tonumber(pos.x) or 0) + hx * C.CUSTOM_PLACE_AHEAD_M
  local by = (tonumber(pos.y) or 0) + hy * C.CUSTOM_PLACE_AHEAD_M
  local bz = getSurfaceZ(bx, by, tonumber(pos.z) or 0)

  local idx = #cfg.customBarriers + 1
  local entry = sanitizeBarrierEntry({
    id = string.format("custom_%d_%d", os.time and os.time() or 0, idx),
    label = (type(label) == "string" and label ~= "") and label or ("Rampa #" .. tostring(idx)),
    x = bx,
    y = by,
    z = bz,
    width = C.CUSTOM_DEFAULT_WIDTH_M,
    hx = hx,
    hy = hy,
  }, idx)

  if not entry then
    return false, "invalid_entry"
  end

  cfg.customBarriers[#cfg.customBarriers + 1] = entry
  saveConfig()
  rebuildBarriers()
  pushToServer()
  return true, entry
end

function M.removeLastCustomBarrier()
  if not rt.configLoaded then
    loadConfig()
  end
  if #cfg.customBarriers == 0 then
    return false
  end
  table.remove(cfg.customBarriers)
  saveConfig()
  rebuildBarriers()
  pushToServer()
  return true
end

function M.clearCustomBarriers()
  if not rt.configLoaded then
    loadConfig()
  end
  cfg.customBarriers = {}
  saveConfig()
  rebuildBarriers()
  pushToServer()
  return true
end

function M.applyServerSync(payload)
  if not rt.configLoaded then
    loadConfig()
  end

  local data = payload
  if type(payload) == "string" and type(jsonDecode) == "function" then
    local okDec, decoded = pcall(jsonDecode, payload)
    if okDec and type(decoded) == "table" then
      data = decoded
    end
  end

  if type(data) ~= "table" then
    return false
  end

  if type(data.loopEnabled) == "boolean" then
    cfg.loopEnabled = data.loopEnabled
  end
  if type(data.customBarriers) == "table" then
    cfg.customBarriers = sanitizeCustomList(data.customBarriers)
  end

  saveConfig()
  if scenetree and scenetree.MissionGroup then
    rt.pendingRebuild = false
    rebuildBarriers()
  else
    scheduleRebuild(C.MISSION_RETRY_DELAY_SEC)
  end
  return true
end

function M.rebuild()
  return rebuildBarriers()
end

-- ============================================================================
-- BeamNG Lifecycle Hooks
-- ============================================================================

function M.onUpdate(dtReal, dtSim)
  if not rt.pendingRebuild then
    return
  end

  local dt = (type(dtReal) == "number" and dtReal > 0) and dtReal or ((type(dtSim) == "number" and dtSim > 0) and dtSim or 0.016)
  rt.rebuildDelay = rt.rebuildDelay - dt
  if rt.rebuildDelay > 0 then
    return
  end

  if not isC1Level() then
    rt.pendingRebuild = false
    destroyBarriers(false)
    return
  end

  if not scenetree or not scenetree.MissionGroup then
    rt.rebuildRetries = rt.rebuildRetries + 1
    if rt.rebuildRetries <= C.MISSION_MAX_RETRIES then
      rt.rebuildDelay = C.MISSION_RETRY_DELAY_SEC
      return
    end
    rt.pendingRebuild = false
    logWarn("MissionGroup unavailable after retries; skipping C1 barrier build.")
    return
  end

  rt.pendingRebuild = false
  rebuildBarriers()
end

function M.onClientStartMission()
  if not rt.configLoaded then
    loadConfig()
  end
  destroyBarriers(false)
  scheduleRebuild(C.MISSION_START_DELAY_SEC)
end

function M.onClientEndMission()
  rt.pendingRebuild = false
  rt.rebuildDelay = 0
  destroyBarriers(false)
end

function M.onWorldReadyState(readyState)
  if readyState == 0 then
    rt.pendingRebuild = false
    rt.rebuildDelay = 0
    destroyBarriers(false)
  elseif readyState == 2 then
    if not rt.configLoaded then
      loadConfig()
    end
    scheduleRebuild(C.MISSION_START_DELAY_SEC)
  end
end

function M.onExtensionLoaded()
  loadConfig()
  if scenetree and scenetree.MissionGroup and isC1Level() then
    scheduleRebuild(C.MISSION_RETRY_DELAY_SEC)
  end
  logInfo("NoHesi v4.2.0 C1 physical barrier extension loaded.")
end

function M.onExtensionUnloaded()
  rt.pendingRebuild = false
  rt.rebuildDelay = 0
  destroyBarriers(false)
end

return M
