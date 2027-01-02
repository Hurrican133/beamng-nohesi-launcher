-- NoHesi v4.8.0 - Shutoko C1 Infinite Loop Physical 3D Roadblocks & Custom Ramp Blocker
-- BeamNG.drive v0.41 Client GE Lua Extension

local M = {}

local C = {
  LOG_TAG = "nohesi_barriers",
  CONFIG_PATH = "settings/nohesi_c1_barriers.json",
  GROUP_NAME = "NoHesiBarriersGroup",

  SHAPE_CONCRETE = "/art/shapes/race/s_concrete_arrow_barrier.dae",
  SHAPE_ARROWBOARD = "/art/shapes/objects/arrowboard_L.dae",
  SHAPE_ARROWBOARD_R = "/art/shapes/objects/arrowboard_R.dae",

  BARRIER_UNIT_TILE_STEP_M = 2.95,
  BARRIER_UNIT_COLMESH_W_M = 3.0,
  ARROWBOARD_BEHIND_M = 1.8,
  SURFACE_PROBE_UP_M = 3.0,
  SURFACE_SNAP_MAX_DELTA_M = 6.0,

  CUSTOM_PLACE_AHEAD_M = 6.5,
  CUSTOM_DEFAULT_WIDTH_M = 8.5,
  MIN_BARRIER_WIDTH_M = 2.5,
  MAX_BARRIER_WIDTH_M = 25.0,
  MAX_PLACE_SPEED_KMH = 10.0,
  MAX_CUSTOM_BARRIERS = 30,

  MISSION_START_DELAY_SEC = 1.2,
  MISSION_RETRY_DELAY_SEC = 0.5,
  MISSION_MAX_RETRIES = 12,
  BLOCKED_POINT_RADIUS_M = 28.0,
}

-- 10 Verified Post-Gore-Nose C1 + Rainbow Bridge + Tatsumi + Tanimachi + Edobashi + Hakozaki + Miyakezaka Dead-End Roadblocks
-- Every barrier is placed strictly PAST the physical concrete gore nose divider (edge_gap >= 2.2m from all live C1 through-lanes).
local OFFICIAL_BARRIERS = {
  {
    id = "c1_daiba_sb",
    label = "Daiba / Wangan Sul (Rampa Ponte)",
    x = 3341.30,
    y = 3482.94,
    z = 874.33,
    width = 3.8,
    hx = 0.654,
    hy = -0.756,
    arrowSide = "L",
  },
  {
    id = "c1_shibaura_sb",
    label = "Shibaura / Route 1 Sul (Yokohane)",
    x = 1069.25,
    y = 5037.16,
    z = 861.48,
    width = 6.4,
    hx = -0.387,
    hy = -0.922,
    arrowSide = "L",
  },
  {
    id = "c1_wangan_wb",
    label = "Wangan Oeste (Bifurcação Rainbow Bridge)",
    x = 3863.64,
    y = 3500.69,
    z = 858.96,
    width = 9.4,
    hx = -0.833,
    hy = -0.553,
    arrowSide = "L",
  },
  {
    id = "c1_tatsumi_r9_sb_wangan_eb",
    label = "Tatsumi JCT — Route 9 Sul → Wangan Este",
    x = 6119.60,
    y = 4950.57,
    z = 870.05,
    width = 6.0,
    hx = 0.180,
    hy = -0.984,
    arrowSide = "R",
  },
  {
    id = "c1_tatsumi_wangan_eb_straight",
    label = "Tatsumi JCT — Wangan Este (Kasai/Chiba)",
    x = 5564.99,
    y = 4535.87,
    z = 861.08,
    width = 7.8,
    hx = 0.921,
    hy = 0.390,
    arrowSide = "L",
  },
  {
    id = "c1_tanimachi_r3_upper",
    label = "Tanimachi JCT — Route 3 Shibuya (Sup.)",
    x = -579.17,
    y = 7305.69,
    z = 878.46,
    width = 6.0,
    hx = -0.582,
    hy = -0.813,
    arrowSide = "L",
  },
  {
    id = "c1_tanimachi_r3_south",
    label = "Tanimachi JCT — Route 3 Sul",
    x = -653.14,
    y = 5999.53,
    z = 871.96,
    width = 8.5,
    hx = -0.250,
    hy = -0.968,
    arrowSide = "L",
  },
  {
    id = "c1_edobashi_r1_ueno",
    label = "Edobashi JCT — Route 1 Ueno",
    x = 2881.05,
    y = 9265.05,
    z = 866.36,
    width = 8.5,
    hx = -0.100,
    hy = 0.995,
    arrowSide = "L",
  },
  {
    id = "c1_hakozaki_r6_mukojima",
    label = "Hakozaki JCT — Route 6 Mukojima",
    x = 3699.97,
    y = 8910.94,
    z = 868.61,
    width = 7.6,
    hx = 0.849,
    hy = 0.529,
    arrowSide = "L",
  },
  {
    id = "c1_miyakezaka_r4_outer",
    label = "Miyakezaka JCT — Route 4 Shinjuku (Oeste)",
    x = -154.16,
    y = 9051.32,
    z = 864.78,
    width = 7.2,
    hx = -0.382,
    hy = -0.924,
    arrowSide = "L",
  },
}

local cfg = {
  loopEnabled = true,
  customBarriers = {},
}

local rt = {
  spawnedCount = 0,
  blockedPoints = {},
  lastSpawnedFingerprint = nil,
  pendingRebuild = false,
  rebuildDelay = 0,
  rebuildRetries = 0,
  configLoaded = false,
  serverSynced = false,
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
  if type(TriggerServerEvent) ~= "function" or type(AddEventHandler) ~= "function" then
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

local function isC1Level()
  if type(getMissionFilename) ~= "function" then
    return false
  end
  local ok, fn = pcall(getMissionFilename)
  if not ok or type(fn) ~= "string" or fn == "" then
    return false
  end
  local lower = string.lower(fn):gsub("\\", "/")
  return lower:match("^/?levels/c1/") ~= nil
end

local function isLocalMpAdmin()
  if type(extensions) == "table" and type(extensions.nohesi_main) == "table" then
    local mainExt = extensions.nohesi_main
    if type(mainExt.isLocalAdmin) == "function" then
      local ok, val = pcall(mainExt.isLocalAdmin)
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

local function cloneCustomBarriers(list)
  local out = {}
  if type(list) ~= "table" then
    return out
  end
  for i = 1, #list do
    local b = list[i]
    if type(b) == "table" then
      out[#out + 1] = {
        id = b.id,
        label = b.label,
        x = b.x,
        y = b.y,
        z = b.z,
        width = b.width,
        hx = b.hx,
        hy = b.hy,
        arrowSide = (type(b.arrowSide) == "string" and b.arrowSide:upper() == "R") and "R" or "L",
      }
    end
  end
  return out
end

local function getVehicleSpeedKmh(veh)
  if not veh then
    return 0
  end
  if type(veh.getVelocity) == "function" then
    local okVel, vel = pcall(veh.getVelocity, veh)
    if okVel and vel then
      local speedMps = nil
      if type(vel.length) == "function" then
        local okLen, len = pcall(vel.length, vel)
        if okLen and type(len) == "number" then
          speedMps = len
        end
      end
      if speedMps == nil then
        local vx = tonumber(vel.x) or 0
        local vy = tonumber(vel.y) or 0
        local vz = tonumber(vel.z) or 0
        speedMps = math.sqrt(vx * vx + vy * vy + vz * vz)
      end
      return speedMps * 3.6
    end
  end
  if type(veh.getID) == "function" and type(map) == "table" and type(map.objects) == "table" then
    local okId, vid = pcall(veh.getID, veh)
    local mObj = (okId and vid) and map.objects[vid] or nil
    if mObj and mObj.vel then
      local vx = tonumber(mObj.vel.x) or 0
      local vy = tonumber(mObj.vel.y) or 0
      local vz = tonumber(mObj.vel.z) or 0
      return math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6
    end
  end
  return 0
end

local function computeFingerprint()
  if not isC1Level() then
    return "non_c1"
  end
  local parts = {
    "c1",
    cfg.loopEnabled == true and "1" or "0",
    tostring(#cfg.customBarriers),
  }
  for i = 1, #cfg.customBarriers do
    local b = cfg.customBarriers[i]
    parts[#parts + 1] = string.format(
      "%s:%.2f,%.2f,%.2f,%.2f,%.3f,%.3f,%s",
      tostring(b.id or i),
      tonumber(b.x) or 0,
      tonumber(b.y) or 0,
      tonumber(b.z) or 0,
      tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M,
      tonumber(b.hx) or 0,
      tonumber(b.hy) or 1,
      (type(b.arrowSide) == "string" and b.arrowSide:upper() == "R") and "R" or "L"
    )
  end
  return table.concat(parts, "|")
end

local function emitBarriersUpdated()
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiBarriersUpdated", M.getState())
  end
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
  if width < C.MIN_BARRIER_WIDTH_M then width = C.MIN_BARRIER_WIDTH_M end
  if width > C.MAX_BARRIER_WIDTH_M then width = C.MAX_BARRIER_WIDTH_M end

  local id = (type(raw.id) == "string" and raw.id ~= "")
    and raw.id
    or ("custom_" .. tostring(fallbackIdx or 1))
  local label = (type(raw.label) == "string" and raw.label ~= "")
    and raw.label
    or ("Rampa #" .. tostring(fallbackIdx or 1))

  local arrowSide = (type(raw.arrowSide) == "string" and raw.arrowSide:upper() == "R") and "R" or "L"

  return {
    id = id,
    label = label,
    x = roundN(x, 2),
    y = roundN(y, 2),
    z = roundN(z, 2),
    width = roundN(width, 2),
    hx = roundN(hx, 3),
    hy = roundN(hy, 3),
    arrowSide = arrowSide,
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
  rt.serverSynced = false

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

local function ensureConfigLoaded()
  if isBeamMP() then
    -- Never overwrite MP state or race with incoming server sync using local Solo JSON
    if not rt.configLoaded then
      cfg.loopEnabled = true
      cfg.customBarriers = {}
      rt.configLoaded = true
    end
    return
  end
  if rt.serverSynced or not rt.configLoaded then
    rt.serverSynced = false
    loadConfig()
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

local function pushPayloadToServer(payload)
  if not isBeamMP() or type(jsonEncode) ~= "function" or type(payload) ~= "table" then
    return false
  end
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

local function pushToServer()
  return pushPayloadToServer({
    loopEnabled = (cfg.loopEnabled == true),
    customBarriers = cfg.customBarriers,
  })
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
  rt.lastSpawnedFingerprint = nil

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
  local okSave = pcall(function() grp.canSave = false end)
  if not okSave then
    pcall(grp.delete, grp)
    return nil
  end
  local okReg, resReg = pcall(grp.registerObject, grp, C.GROUP_NAME)
  if not okReg or resReg == false then
    pcall(grp.delete, grp)
    return nil
  end
  local okAdd = pcall(scenetree.MissionGroup.addObject, scenetree.MissionGroup, grp)
  if not okAdd then
    pcall(grp.delete, grp)
    return nil
  end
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

  local okSetup, setupErr = pcall(function()
    if type(obj.setField) == "function" then
      obj:setField("shapeName", 0, shapePath)
      obj:setField("collisionType", 0, "Collision Mesh")
    else
      obj.shapeName = shapePath
    end
    obj.canSave = false

    if quat and type(obj.setPosRot) == "function" then
      obj:setPosRot(px, py, pz, quat.x, quat.y, quat.z, quat.w)
    elseif type(obj.setPosition) == "function" and type(vec3) == "function" then
      obj:setPosition(vec3(px, py, pz))
    end
  end)

  if not okSetup then
    logWarn("TSStatic field setup failed for " .. tostring(uniqueName) .. ": " .. tostring(setupErr))
    pcall(obj.delete, obj)
    return false
  end

  local okReg, resReg = pcall(obj.registerObject, obj, uniqueName)
  if not okReg or resReg == false then
    logWarn("TSStatic registerObject failed for " .. tostring(uniqueName) .. ": " .. tostring(resReg))
    pcall(obj.delete, obj)
    return false
  end

  local okAdd, addErr = pcall(group.addObject, group, obj)
  if not okAdd then
    logWarn("TSStatic group:addObject failed for " .. tostring(uniqueName) .. ": " .. tostring(addErr))
    pcall(obj.delete, obj)
    return false
  end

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
  local unitCount = math.max(1, math.ceil(width / C.BARRIER_UNIT_TILE_STEP_M))
  local halfSpan = math.max(0, (width - C.BARRIER_UNIT_COLMESH_W_M) * 0.5)

  -- Concrete barrier (.dae width 3.07m, colmesh 3.00m): local +X across road, +Y facing incoming traffic
  local okRot, concreteQuat = pcall(quatFromDir, vec3(-hx, -hy, 0), vec3(0, 0, 1))
  if not okRot or not concreteQuat then
    return 0
  end

  local spawned = 0
  rt.seqCounter = rt.seqCounter + 1
  local prefix = string.format("nohesi_bar_%d_%d", rt.seqCounter, rowIndex)

  -- Tile concrete arrow barriers strictly within ±width/2 (zero overhang into adjacent highway lanes)
  for i = 1, unitCount do
    local lateral = (unitCount == 1) and 0 or (-halfSpan + ((i - 1) / (unitCount - 1)) * (halfSpan * 2.0))
    local ux = b.x + rx * lateral
    local uy = b.y + ry * lateral
    local uz = getSurfaceZ(ux, uy, b.z)
    local name = string.format("%s_c%d", prefix, i)
    if spawnStaticShape(group, name, C.SHAPE_CONCRETE, ux, uy, uz, concreteQuat) then
      spawned = spawned + 1
    end
  end

  -- Luminous arrowboard 1.8m behind center of barrier row.
  -- arrowboard_L.dae / arrowboard_R.dae glowing LED panel normal is local +X; in quatFromDir(dir, up), +X = dir x up,
  -- so dir=(hy, -hx, 0) yields +X=(-hx, -hy, 0) pointing straight into incoming traffic.
  local okBoardRot, boardQuat = pcall(quatFromDir, vec3(hy, -hx, 0), vec3(0, 0, 1))
  if okBoardRot and boardQuat then
    local ax = b.x + hx * C.ARROWBOARD_BEHIND_M
    local ay = b.y + hy * C.ARROWBOARD_BEHIND_M
    local az = getSurfaceZ(ax, ay, b.z)
    local boardName = prefix .. "_ab"
    local boardShape = (b.arrowSide == "R") and C.SHAPE_ARROWBOARD_R or C.SHAPE_ARROWBOARD
    if spawnStaticShape(group, boardName, boardShape, ax, ay, az, boardQuat) then
      spawned = spawned + 1
    end
  end

  return spawned
end

local function rebuildBarriers(forceRebuild)
  ensureConfigLoaded()

  local fp = computeFingerprint()
  if not forceRebuild and rt.lastSpawnedFingerprint ~= nil and rt.lastSpawnedFingerprint == fp then
    local intact = true
    if rt.spawnedCount > 0 then
      local okFind, existingGrp = false, nil
      if scenetree and type(scenetree.findObject) == "function" then
        okFind, existingGrp = pcall(scenetree.findObject, C.GROUP_NAME)
      end
      intact = (okFind and existingGrp ~= nil)
    end
    if intact then
      return rt.spawnedCount
    end
  end

  local hadPrev = (rt.spawnedCount > 0)
  destroyBarriers(false)

  if not isC1Level() then
    rt.lastSpawnedFingerprint = fp
    if hadPrev then
      reloadPhysicsCollision()
    end
    emitBarriersUpdated()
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
    rt.lastSpawnedFingerprint = fp
    if hadPrev then
      reloadPhysicsCollision()
    end
    emitBarriersUpdated()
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
    local bhx, bhy = normalize2D(b.hx, b.hy)
    totalSpawned = totalSpawned + spawnBarrierRow(group, b, i)
    pts[#pts + 1] = {
      x = b.x,
      y = b.y,
      z = b.z,
      hx = bhx,
      hy = bhy,
      width = tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M,
      radius = C.BLOCKED_POINT_RADIUS_M,
    }
  end

  rt.spawnedCount = totalSpawned
  rt.blockedPoints = pts
  rt.lastSpawnedFingerprint = (totalSpawned > 0) and fp or nil

  -- Single collision rebuild after all TSStatic barriers are registered
  reloadPhysicsCollision()
  emitBarriersUpdated()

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

function M.getMapBarriers()
  ensureConfigLoaded()
  if not isC1Level() then
    return {}
  end

  local out = {}
  if cfg.loopEnabled == true then
    for i = 1, #OFFICIAL_BARRIERS do
      local b = OFFICIAL_BARRIERS[i]
      local hx, hy = normalize2D(b.hx, b.hy)
      out[#out + 1] = {
        id = b.id,
        label = b.label,
        x = roundN(tonumber(b.x) or 0, 2),
        y = roundN(tonumber(b.y) or 0, 2),
        z = roundN(tonumber(b.z) or 0, 2),
        width = roundN(tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M, 2),
        hx = roundN(hx, 3),
        hy = roundN(hy, 3),
        arrowSide = (b.arrowSide == "R") and "R" or "L",
        isCustom = false,
      }
    end
  end

  for i = 1, #cfg.customBarriers do
    local b = cfg.customBarriers[i]
    if type(b) == "table" then
      local hx, hy = normalize2D(b.hx, b.hy)
      out[#out + 1] = {
        id = tostring(b.id or ("custom_" .. tostring(i))),
        label = tostring(b.label or ("Rampa #" .. tostring(i))),
        x = roundN(tonumber(b.x) or 0, 2),
        y = roundN(tonumber(b.y) or 0, 2),
        z = roundN(tonumber(b.z) or 0, 2),
        width = roundN(tonumber(b.width) or C.CUSTOM_DEFAULT_WIDTH_M, 2),
        hx = roundN(hx, 3),
        hy = roundN(hy, 3),
        arrowSide = (type(b.arrowSide) == "string" and b.arrowSide:upper() == "R") and "R" or "L",
        isCustom = true,
      }
    end
  end

  return out
end

function M.getState()
  ensureConfigLoaded()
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
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level", enabled = (cfg.loopEnabled == true) }
  end
  local nextEnabled = (v == true)
  if isBeamMP() and not isLocalMpAdmin() then
    -- Do NOT optimistically mutate local barriers or call be:reloadCollision() before server confirmation
    local sent = pushPayloadToServer({
      loopEnabled = nextEnabled,
      customBarriers = cloneCustomBarriers(cfg.customBarriers),
    })
    if not sent then
      return { ok = false, error = "mp_sync_failed", enabled = (cfg.loopEnabled == true) }
    end
    return { ok = true, pending = true, enabled = (cfg.loopEnabled == true) }
  end

  cfg.loopEnabled = nextEnabled
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, enabled = (cfg.loopEnabled == true) }
end

function M.addCustomBarrierAtPlayer(label, arrowSide)
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level" }
  end
  if #cfg.customBarriers >= C.MAX_CUSTOM_BARRIERS then
    logWarn("Custom barrier limit reached (" .. tostring(C.MAX_CUSTOM_BARRIERS) .. ").")
    return { ok = false, error = "max_barriers_reached" }
  end

  if not be or type(be.getPlayerVehicle) ~= "function" then
    return { ok = false, error = "no_player_vehicle" }
  end
  local okVeh, veh = pcall(be.getPlayerVehicle, be, 0)
  if not okVeh or not veh then
    return { ok = false, error = "no_player_vehicle" }
  end

  local speedKmh = getVehicleSpeedKmh(veh)
  if speedKmh > C.MAX_PLACE_SPEED_KMH then
    logWarn(string.format(
      "Blocked custom barrier placement while moving (%.1f km/h > %.0f km/h).",
      speedKmh,
      C.MAX_PLACE_SPEED_KMH
    ))
    return {
      ok = false,
      error = "vehicle_moving",
      speedKmh = roundN(speedKmh, 1),
      maxSpeedKmh = C.MAX_PLACE_SPEED_KMH,
    }
  end

  local okPos, pos = pcall(veh.getPosition, veh)
  local okDir, fwd = pcall(veh.getDirectionVector, veh)
  if not okPos or not pos or not okDir or not fwd then
    return { ok = false, error = "invalid_vehicle_transform" }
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
    arrowSide = arrowSide,
  }, idx)

  if not entry then
    return { ok = false, error = "invalid_entry" }
  end

  if isBeamMP() and not isLocalMpAdmin() then
    -- Do NOT optimistically mutate local barriers or call be:reloadCollision() before server confirmation
    local candidate = cloneCustomBarriers(cfg.customBarriers)
    candidate[#candidate + 1] = entry
    local sent = pushPayloadToServer({
      loopEnabled = (cfg.loopEnabled == true),
      customBarriers = candidate,
    })
    if not sent then
      return { ok = false, error = "mp_sync_failed" }
    end
    return { ok = true, pending = true, barrier = entry, count = #cfg.customBarriers }
  end

  cfg.customBarriers[#cfg.customBarriers + 1] = entry
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, barrier = entry, count = #cfg.customBarriers }
end

function M.removeLastCustomBarrier()
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level" }
  end
  if #cfg.customBarriers == 0 then
    return { ok = false, error = "no_custom_barriers" }
  end

  if isBeamMP() and not isLocalMpAdmin() then
    local candidate = cloneCustomBarriers(cfg.customBarriers)
    table.remove(candidate)
    local sent = pushPayloadToServer({
      loopEnabled = (cfg.loopEnabled == true),
      customBarriers = candidate,
    })
    if not sent then
      return { ok = false, error = "mp_sync_failed" }
    end
    return { ok = true, pending = true, count = #cfg.customBarriers }
  end

  table.remove(cfg.customBarriers)
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, count = #cfg.customBarriers }
end

function M.clearCustomBarriers()
  ensureConfigLoaded()
  if not isC1Level() then
    return { ok = false, error = "not_c1_level" }
  end

  if isBeamMP() and not isLocalMpAdmin() then
    local sent = pushPayloadToServer({
      loopEnabled = (cfg.loopEnabled == true),
      customBarriers = {},
    })
    if not sent then
      return { ok = false, error = "mp_sync_failed" }
    end
    return { ok = true, pending = true, count = #cfg.customBarriers }
  end

  cfg.customBarriers = {}
  if not isBeamMP() then
    saveConfig()
  end
  rebuildBarriers()
  pushToServer()
  emitBarriersUpdated()
  return { ok = true, count = 0 }
end

function M.applyServerSync(payload)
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

  rt.configLoaded = true
  rt.serverSynced = true

  if type(data.loopEnabled) == "boolean" then
    cfg.loopEnabled = data.loopEnabled
  end
  if type(data.customBarriers) == "table" then
    cfg.customBarriers = sanitizeCustomList(data.customBarriers)
  end

  -- Never overwrite user's Solo nohesi_c1_barriers.json with MP server sync state
  if not isBeamMP() then
    saveConfig()
  end

  if scenetree and scenetree.MissionGroup then
    rt.pendingRebuild = false
    rebuildBarriers()
  else
    scheduleRebuild(C.MISSION_RETRY_DELAY_SEC)
  end
  emitBarriersUpdated()
  return true
end

function M.rebuild()
  return rebuildBarriers(true)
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
  ensureConfigLoaded()
  destroyBarriers(false)
  scheduleRebuild(C.MISSION_START_DELAY_SEC)
end

function M.onClientEndMission()
  rt.pendingRebuild = false
  rt.rebuildDelay = 0
  rt.configLoaded = false
  rt.serverSynced = false
  destroyBarriers(false)
end

function M.onWorldReadyState(readyState)
  if readyState == 0 then
    rt.pendingRebuild = false
    rt.rebuildDelay = 0
    -- Prevent solo barrier config load on onWorldReadyState(0) from racing with incoming MP server barrier sync
    local mpActive = isBeamMP()
    if not mpActive and rt.serverSynced == true and type(MPGameNetwork) == "table" then
      if type(MPGameNetwork.launcherConnected) == "function" then
        local okConn, conn = pcall(MPGameNetwork.launcherConnected)
        mpActive = (okConn and conn == true)
      else
        mpActive = true
      end
    end
    if not mpActive then
      rt.configLoaded = false
      rt.serverSynced = false
    end
    destroyBarriers(false)
  elseif readyState == 2 then
    ensureConfigLoaded()
    scheduleRebuild(C.MISSION_START_DELAY_SEC)
  end
end

function M.onExtensionLoaded()
  ensureConfigLoaded()
  if scenetree and scenetree.MissionGroup and isC1Level() then
    scheduleRebuild(C.MISSION_RETRY_DELAY_SEC)
  end
  logInfo("NoHesi v6.0.0 C1 physical barrier extension loaded.")
end

function M.onExtensionUnloaded()
  rt.pendingRebuild = false
  rt.rebuildDelay = 0
  destroyBarriers(isC1Level())
end

return M
