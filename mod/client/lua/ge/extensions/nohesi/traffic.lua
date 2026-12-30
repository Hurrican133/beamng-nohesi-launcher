-- NoHesi v2.0 - Smart Multi-Speed AI Traffic Manager (BeamNG.drive Client GE Lua)
-- Provides realistic highway lane speed variance (slow cruiser, mid cruiser, fast weaver)
-- and safe highway recycling of stuck, damaged, or far-behind AI traffic vehicles.

local M = {}

local LOG_TAG = "nohesi_traffic"

local SUPERVISOR_INTERVAL_SEC = 2.5
local TELEPORT_COOLDOWN_SEC = 8.0
local STUCK_SPEED_MPS = 1.5
local STUCK_TIME_SEC = 8.0
local DAMAGE_RECYCLE_THRESHOLD = 120.0
local BASE_BEHIND_DIST_M = 120.0
local BASE_MAX_DIST_M = 350.0

-- 3 deterministic highway lane profiles (vehId % 3)
local LANE_PROFILES = {
  [0] = { speedMult = 0.75, aggression = 0.28 }, -- Slow cruiser
  [1] = { speedMult = 1.00, aggression = 0.55 }, -- Mid cruiser
  [2] = { speedMult = 1.30, aggression = 0.85 }, -- Fast weaver
}

local simClock = 0
local supervisorAccum = 0
local stuckTimers = {}
local teleportCooldowns = {}
local activeCount = 0
local isActive = false

local function logInfo(msg)
  if type(log) == "function" then
    log("I", LOG_TAG, tostring(msg))
  end
end

local function logWarn(msg)
  if type(log) == "function" then
    log("W", LOG_TAG, tostring(msg))
  end
end

local function getPerfExt()
  if type(extensions) == "table" and type(extensions.nohesi_perf) == "table" then
    return extensions.nohesi_perf
  end
  return nil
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

local function resetTracking()
  supervisorAccum = 0
  stuckTimers = {}
  teleportCooldowns = {}
end

local function getObjSpeedMps(obj)
  if not obj or not obj.vel then
    return 0
  end
  local vel = obj.vel
  if type(vel.length) == "function" then
    local ok, len = pcall(function() return vel:length() end)
    if ok and type(len) == "number" then
      return len
    end
  end
  local vx = tonumber(vel.x) or 0
  local vy = tonumber(vel.y) or 0
  local vz = tonumber(vel.z) or 0
  return math.sqrt(vx * vx + vy * vy + vz * vz)
end

-- ============================================================================
-- Public API
-- ============================================================================

function M.applyTrafficVars(cfg)
  if not ensureTrafficExtension() then
    return false
  end
  if type(gameplay_traffic.setTrafficVars) ~= "function" then
    return false
  end

  local speedKmh = tonumber(cfg and cfg.trafficSpeedKmh) or 110
  local risk = tonumber(cfg and cfg.trafficRisk) or 0.6
  local aiMode = (cfg and cfg.trafficAiMode == "random") and "random" or "traffic"

  local vars = {
    baseAggression = risk,
    speedLimit = speedKmh / 3.6,
    spawnValue = 1.6,
    enableRandomEvents = false,
    aiMode = aiMode,
  }

  local ok, err = pcall(gameplay_traffic.setTrafficVars, vars)
  if not ok then
    logWarn("gameplay_traffic.setTrafficVars failed: " .. tostring(err))
    return false
  end
  return true
end

function M.spawnTraffic(cfg)
  if not ensureTrafficExtension() then
    logWarn("gameplay_traffic extension unavailable.")
    return false, 0
  end

  local requestedCount = math.floor(tonumber(cfg and cfg.trafficCount) or 12)
  local perf = getPerfExt()

  local count = requestedCount
  if perf and type(perf.getEffectiveTrafficCount) == "function" then
    count = perf.getEffectiveTrafficCount(requestedCount)
  end

  if count <= 0 then
    isActive = false
    activeCount = 0
    return false, 0
  end

  local useSimple = (cfg and cfg.simpleTrafficVehicles == true)
  if perf and type(perf.shouldUseSimpleTraffic) == "function" then
    useSimple = perf.shouldUseSimpleTraffic(cfg and cfg.simpleTrafficVehicles)
  end

  -- Record original trafficSimpleVehicles into perf backup before changing it
  if perf and type(perf.ensureBackup) == "function" then
    pcall(perf.ensureBackup)
  end

  -- One-shot Simple Traffic toggle before spawning
  if type(settings) == "table" and type(settings.setValue) == "function" then
    pcall(settings.setValue, "trafficSimpleVehicles", useSimple)
  end

  local opts = {
    simpleVehs = useSimple,
  }
  local ok, res = pcall(gameplay_traffic.setupTraffic, count, opts)
  if not ok or res == false then
    logWarn("gameplay_traffic.setupTraffic failed: " .. tostring(res))
    return false, 0
  end

  M.applyTrafficVars(cfg)
  resetTracking()

  isActive = true
  activeCount = count

  logInfo(string.format(
    "Spawned smart traffic: count=%d (req=%d), speed=%.0f km/h, simple=%s",
    count,
    requestedCount,
    tonumber(cfg and cfg.trafficSpeedKmh) or 110,
    tostring(useSimple)
  ))
  return true, count
end

function M.clearTraffic()
  resetTracking()
  isActive = false
  activeCount = 0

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

function M.update(dtSim, cfg, playerPos, playerDir)
  if type(dtSim) ~= "number" or dtSim <= 0 then
    return
  end

  simClock = simClock + dtSim
  supervisorAccum = supervisorAccum + dtSim
  if supervisorAccum < SUPERVISOR_INTERVAL_SEC then
    return
  end

  local elapsed = supervisorAccum
  supervisorAccum = 0

  if not gameplay_traffic or type(gameplay_traffic.getTrafficData) ~= "function" then
    return
  end

  local okData, trafficData = pcall(gameplay_traffic.getTrafficData)
  if not okData or type(trafficData) ~= "table" then
    return
  end

  local baseMps = math.max(8.0, (tonumber(cfg and cfg.trafficSpeedKmh) or 110) / 3.6)
  local varianceOn = (cfg == nil) or (cfg.smartTrafficVariance ~= false)
  local recycleOn = (cfg == nil) or (cfg.smartTrafficRecycle ~= false)

  local perf = getPerfExt()
  local recycleFactor = 1.0
  if perf and type(perf.getRecycleFactor) == "function" then
    recycleFactor = tonumber(perf.getRecycleFactor()) or 1.0
  end

  local maxDist = BASE_MAX_DIST_M * recycleFactor
  local maxDistSq = maxDist * maxDist
  local behindThresh = -BASE_BEHIND_DIST_M * recycleFactor

  local canTeleport = (type(gameplay_traffic.forceTeleport) == "function")
  local mapObjs = (type(map) == "table" and type(map.objects) == "table") and map.objects or nil

  local seenIds = {}
  local aiCount = 0

  for vehId, tv in pairs(trafficData) do
    if type(vehId) == "number" and type(tv) == "table" and tv.isAi then
      local veh = (be and type(be.getObjectByID) == "function") and be:getObjectByID(vehId) or nil
      if veh ~= nil then
        seenIds[vehId] = true
        aiCount = aiCount + 1

        -- 1. Multi-speed highway lane variance (re-applied cleanly each cycle after respawns)
        if varianceOn and type(veh.queueLuaCommand) == "function" then
          local profile = LANE_PROFILES[vehId % 3] or LANE_PROFILES[1]
          local targetSpd = math.max(6.0, baseMps * profile.speedMult)
          local targetAgg = profile.aggression
          local cmd = string.format(
            'ai.setSpeedMode("limit"); ai.setSpeed(%.2f); ai.setAggression(%.2f)',
            targetSpd,
            targetAgg
          )
          pcall(function() veh:queueLuaCommand(cmd) end)
        end

        -- 2. Smart Highway Recycling (stuck, heavily damaged, or far behind player)
        if recycleOn and canTeleport and mapObjs then
          local obj = mapObjs[vehId]
          if obj and obj.pos then
            local shouldRecycle = false

            -- Check stuck
            local spd = getObjSpeedMps(obj)
            if spd < STUCK_SPEED_MPS then
              local tStuck = (stuckTimers[vehId] or 0) + elapsed
              stuckTimers[vehId] = tStuck
              if tStuck > STUCK_TIME_SEC then
                shouldRecycle = true
              end
            else
              stuckTimers[vehId] = 0
            end

            -- Check heavily damaged
            if not shouldRecycle then
              local dmg = tonumber(obj.damage) or 0
              if dmg > DAMAGE_RECYCLE_THRESHOLD then
                shouldRecycle = true
              end
            end

            -- Check far behind or out of range
            if not shouldRecycle and playerPos and playerDir then
              local dx = (tonumber(obj.pos.x) or 0) - (tonumber(playerPos.x) or 0)
              local dy = (tonumber(obj.pos.y) or 0) - (tonumber(playerPos.y) or 0)
              local dz = (tonumber(obj.pos.z) or 0) - (tonumber(playerPos.z) or 0)
              local distSq = dx * dx + dy * dy + dz * dz
              local dotAhead = dx * (tonumber(playerDir.x) or 0)
                + dy * (tonumber(playerDir.y) or 0)
                + dz * (tonumber(playerDir.z) or 0)

              if dotAhead < behindThresh or distSq > maxDistSq then
                shouldRecycle = true
              end
            end

            if shouldRecycle then
              local lastTp = teleportCooldowns[vehId]
              if not lastTp or (simClock - lastTp) >= TELEPORT_COOLDOWN_SEC then
                -- Verify vehicle still exists immediately before forceTeleport
                if be:getObjectByID(vehId) ~= nil then
                  local okTp, errTp = pcall(gameplay_traffic.forceTeleport, vehId)
                  if not okTp then
                    logWarn("forceTeleport(" .. tostring(vehId) .. ") failed: " .. tostring(errTp))
                  end
                  teleportCooldowns[vehId] = simClock
                  stuckTimers[vehId] = 0
                end
              end
            end
          end
        end
      end
    end
  end

  -- Prune tracking tables for removed/despawned traffic IDs
  for id, _ in pairs(stuckTimers) do
    if not seenIds[id] then
      stuckTimers[id] = nil
    end
  end
  for id, _ in pairs(teleportCooldowns) do
    if not seenIds[id] then
      teleportCooldowns[id] = nil
    end
  end

  activeCount = aiCount
  isActive = (aiCount > 0)
end

function M.getTrafficStatus()
  return {
    active = isActive,
    count = activeCount,
  }
end

function M.onExtensionLoaded()
  resetTracking()
  logInfo("NoHesi smart traffic extension loaded.")
end

function M.onWorldReadyState(readyState)
  if readyState == 0 or readyState == 2 then
    resetTracking()
    isActive = false
    activeCount = 0
  end
end

return M
