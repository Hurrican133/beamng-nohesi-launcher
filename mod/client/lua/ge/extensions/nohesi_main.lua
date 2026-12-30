-- NoHesi Gamemode - BeamNG.drive Client GE Lua Extension
-- Supports both Solo mode and BeamMP multiplayer (guarded networking)

local M = {}

local LOG_TAG = "nohesi_main"
local CONFIG_PATH = "settings/nohesi_config.json"

local HUD_UPDATE_INTERVAL = 0.066   -- ~15 Hz HUD telemetry
local MP_SCORE_INTERVAL = 1.0       -- ~1 Hz server score sync
local VEHICLE_COOLDOWN_SEC = 3.0    -- Per-vehicle cooldown to prevent double triggers
local CRASH_DAMAGE_THRESHOLD = 35.0 -- Damage delta threshold for crash detection
local CRASH_COOLDOWN_SEC = 1.5
local VEHICLE_HALF_WIDTH_PAD = 2.2  -- Approximate combined vehicle half-widths (m)
local MAX_MULTIPLIER = 10.0
local AUTO_SPAWN_DELAY_SEC = 4.5
local HUD_HINT_DELAY_SEC = 10.0

local DEFAULT_CFG = {
  mapId = "west_coast_usa",
  customMapPath = "",
  trafficCount = 12,
  autoSpawnTraffic = true,
  trafficSpeedKmh = 110,
  trafficRisk = 0.6,
  trafficAiMode = "traffic",
  minScoreSpeedKmh = 80,
  nearMissDistanceM = 2.6,
  closeCallDistanceM = 1.6,
  multiplierDecaySec = 5.0,
  crashResetsCombo = true,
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
  trafficActive = false,
  trafficCountActive = 0,
  isMultiplayer = false,
  lastEvent = nil,
  leaderboard = {},
  statusMessage = "",
}

local simTime = 0
local realTime = 0
local hudAccum = 0
local mpScoreAccum = 0
local lastCrashTime = -10
local lastPlayerId = -1
local prevDamage = 0
local vehicleCooldowns = {}
local cooldownCleanupAccum = 0
local mpHandlersRegistered = false
local trafficCheckAccum = 0

local autoSpawnPending = false
local autoSpawnTimer = 0
local autoSpawnDone = false

local hudConnected = false
local hudHintPending = false
local hudHintTimer = 0
local hudHintShown = false

local function showUiMessage(msg, ttl, category, icon)
  if ui_message then
    pcall(ui_message, msg, ttl, category, icon)
  end
end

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

local function clamp(val, minVal, maxVal)
  if val < minVal then return minVal end
  if val > maxVal then return maxVal end
  return val
end

local function round1(val)
  return math.floor(val * 10 + 0.5) / 10
end

local function isBeamMP()
  return type(TriggerServerEvent) == "function" and type(AddEventHandler) == "function"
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

local function mergeConfig(source)
  if type(source) ~= "table" then
    return
  end

  if type(source.mapId) == "string" and source.mapId ~= "" then
    cfg.mapId = source.mapId
  end
  if type(source.customMapPath) == "string" then
    cfg.customMapPath = source.customMapPath
  end
  if tonumber(source.trafficCount) then
    cfg.trafficCount = math.floor(clamp(tonumber(source.trafficCount), 0, 40))
  end
  if type(source.autoSpawnTraffic) == "boolean" then
    cfg.autoSpawnTraffic = source.autoSpawnTraffic
  end
  if tonumber(source.trafficSpeedKmh) then
    cfg.trafficSpeedKmh = clamp(tonumber(source.trafficSpeedKmh), 30, 300)
  end
  if tonumber(source.trafficRisk) then
    cfg.trafficRisk = clamp(tonumber(source.trafficRisk), 0.05, 1.5)
  end
  if source.trafficAiMode == "traffic" or source.trafficAiMode == "random" then
    cfg.trafficAiMode = source.trafficAiMode
  end
  if tonumber(source.minScoreSpeedKmh) then
    cfg.minScoreSpeedKmh = clamp(tonumber(source.minScoreSpeedKmh), 20, 250)
  end
  if tonumber(source.nearMissDistanceM) then
    cfg.nearMissDistanceM = clamp(tonumber(source.nearMissDistanceM), 0.8, 10.0)
  end
  if tonumber(source.closeCallDistanceM) then
    cfg.closeCallDistanceM = clamp(tonumber(source.closeCallDistanceM), 0.4, 8.0)
  end
  if cfg.closeCallDistanceM > cfg.nearMissDistanceM then
    cfg.closeCallDistanceM = cfg.nearMissDistanceM
  end
  if tonumber(source.multiplierDecaySec) then
    cfg.multiplierDecaySec = clamp(tonumber(source.multiplierDecaySec), 1.0, 30.0)
  end
  if type(source.crashResetsCombo) == "boolean" then
    cfg.crashResetsCombo = source.crashResetsCombo
  end
end

local function loadDefaultConfig()
  for k, v in pairs(DEFAULT_CFG) do
    cfg[k] = v
  end

  if type(jsonReadFile) == "function" then
    local ok, loaded = pcall(jsonReadFile, CONFIG_PATH)
    if ok and type(loaded) == "table" then
      mergeConfig(loaded)
      logInfo("Loaded config from " .. CONFIG_PATH)
    else
      logInfo("Config file not found or unreadable; using default NoHesi settings.")
    end
  end
end

local function buildHudPayload()
  local decaySec = cfg.multiplierDecaySec > 0 and cfg.multiplierDecaySec or 5.0
  local comboPct = clamp((state.comboTimer / decaySec) * 100, 0, 100)

  return {
    active = state.active,
    score = math.floor(state.score),
    bestScore = math.floor(state.bestScore),
    multiplier = round1(state.multiplier),
    comboTimer = round1(state.comboTimer),
    comboDuration = decaySec,
    comboPct = math.floor(comboPct + 0.5),
    speedKmh = math.floor(state.speedKmh + 0.5),
    minScoreSpeedKmh = cfg.minScoreSpeedKmh,
    nearMisses = state.nearMisses,
    closeCalls = state.closeCalls,
    trafficActive = state.trafficActive,
    trafficCount = state.trafficCountActive,
    configuredTrafficCount = cfg.trafficCount,
    autoSpawnTraffic = cfg.autoSpawnTraffic,
    isMultiplayer = state.isMultiplayer,
    lastEvent = state.lastEvent,
    leaderboard = state.leaderboard,
    statusMessage = state.statusMessage,
  }
end

local function pushHudUpdate()
  if type(guihooks) == "table" and type(guihooks.trigger) == "function" then
    pcall(guihooks.trigger, "NoHesiUpdate", buildHudPayload())
  end
end

local function sendScoreUpdate(force)
  if not isBeamMP() then
    return
  end
  if not force and mpScoreAccum < MP_SCORE_INTERVAL then
    return
  end
  mpScoreAccum = 0

  local payload = safeJsonEncode({
    score = math.floor(state.score),
    bestScore = math.floor(state.bestScore),
    multiplier = round1(state.multiplier),
    nearMisses = state.nearMisses,
    speedKmh = math.floor(state.speedKmh + 0.5),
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
    multiplier = round1(multiplier),
    speedKmh = math.floor(speedKmh + 0.5),
  })
  pcall(TriggerServerEvent, "NoHesi_NearMiss", payload)
end

local function applyTrafficVars()
  if not gameplay_traffic or type(gameplay_traffic.setTrafficVars) ~= "function" then
    return false
  end
  local vars = {
    baseAggression = cfg.trafficRisk,
    speedLimit = cfg.trafficSpeedKmh / 3.6,
    spawnValue = 1.5,
    enableRandomEvents = false,
    aiMode = cfg.trafficAiMode == "random" and "random" or "traffic",
  }
  local ok, err = pcall(gameplay_traffic.setTrafficVars, vars)
  if not ok then
    logWarn("setTrafficVars failed: " .. tostring(err))
    return false
  end
  return true
end

local function onServerConfigSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if not parsed then
    return
  end
  mergeConfig(parsed)
  state.statusMessage = "Server config synced"
  if state.trafficActive then
    applyTrafficVars()
  end
  logInfo("Synced NoHesi config from BeamMP server.")
  pushHudUpdate()
end

local function onServerLeaderboardSync(dataStr)
  local parsed = safeJsonDecode(dataStr)
  if type(parsed) ~= "table" then
    return
  end
  -- Accept either raw array of entries or { entries = [...] }
  if type(parsed.entries) == "table" then
    state.leaderboard = parsed.entries
  else
    state.leaderboard = parsed
  end
  pushHudUpdate()
end

local function registerBeamMPHandlers()
  state.isMultiplayer = isBeamMP()
  if not state.isMultiplayer or mpHandlersRegistered then
    return
  end
  mpHandlersRegistered = true
  pcall(AddEventHandler, "NoHesi_ConfigSync", onServerConfigSync)
  pcall(AddEventHandler, "NoHesi_Leaderboard", onServerLeaderboardSync)
  logInfo("Registered BeamMP client event handlers.")
end

local function requestServerConfig()
  state.isMultiplayer = isBeamMP()
  if not state.isMultiplayer then
    return
  end
  registerBeamMPHandlers()
  pcall(TriggerServerEvent, "NoHesi_RequestConfig", "")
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
    end
    if type(MPVehicleGE.getServerVehicleID) == "function" and type(MPVehicleGE.isOwn) ~= "function" then
      local ok, srvId = pcall(MPVehicleGE.getServerVehicleID, vehId)
      if ok and srvId ~= nil and srvId ~= "" then
        return true
      end
    end
  end
  return false
end

local function getCandidateTrafficVehicles(playerId)
  local list = nil
  if gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
    local ok, trafficList = pcall(gameplay_traffic.getTrafficList)
    if ok and type(trafficList) == "table" and #trafficList > 0 then
      list = trafficList
      state.trafficCountActive = #trafficList
      state.trafficActive = true
      return list
    end
  end

  state.trafficCountActive = 0
  state.trafficActive = false

  -- Fallback: scan map.objects excluding player & remote BeamMP vehicles
  local fallback = {}
  if type(map) == "table" and type(map.objects) == "table" then
    for vehId, obj in pairs(map.objects) do
      if vehId ~= playerId and obj and obj.pos and obj.vel then
        if not isRemoteMpVehicle(vehId) then
          fallback[#fallback + 1] = vehId
        end
      end
    end
  end
  return fallback
end

local function setEvent(kind, label, points)
  state.lastEvent = {
    kind = kind,
    label = label,
    points = math.floor(points or 0),
    ts = realTime,
  }
end

local function triggerCrash()
  lastCrashTime = simTime
  state.bestScore = math.max(state.bestScore, math.floor(state.score))
  setEvent("crash", "CRASH!", 0)

  if cfg.crashResetsCombo then
    state.score = 0
    state.multiplier = 1.0
    state.comboTimer = 0
    state.nearMisses = 0
    state.closeCalls = 0
  end

  if not hudConnected then
    showUiMessage(
      "NOHESI CRASH! Melhor: " .. tostring(math.floor(state.bestScore)) .. " pts",
      3,
      "nohesi_score",
      "warning"
    )
  end

  pushHudUpdate()
  sendScoreUpdate(true)
end

local function checkNearMisses(playerId, playerObj, speedKmh)
  if speedKmh < cfg.minScoreSpeedKmh then
    return
  end

  local candidates = getCandidateTrafficVehicles(playerId)
  if #candidates == 0 then
    return
  end

  local pPos = playerObj.pos
  local pVel = playerObj.vel
  local dir = playerObj.dirVec

  local dirX, dirY, dirZ
  if dir and dir.x then
    local dLen = math.sqrt(dir.x * dir.x + dir.y * dir.y + dir.z * dir.z)
    if dLen > 0.001 then
      dirX, dirY, dirZ = dir.x / dLen, dir.y / dLen, dir.z / dLen
    end
  end
  if not dirX then
    local vLen = math.sqrt(pVel.x * pVel.x + pVel.y * pVel.y + pVel.z * pVel.z)
    if vLen <= 0.001 then
      return
    end
    dirX, dirY, dirZ = pVel.x / vLen, pVel.y / vLen, pVel.z / vLen
  end

  local closeThresh = cfg.closeCallDistanceM + VEHICLE_HALF_WIDTH_PAD
  local nearThresh = cfg.nearMissDistanceM + VEHICLE_HALF_WIDTH_PAD
  if nearThresh < closeThresh then
    nearThresh = closeThresh
  end

  for i = 1, #candidates do
    local vehId = candidates[i]
    if vehId ~= playerId then
      local lastHit = vehicleCooldowns[vehId]
      if not lastHit or (simTime - lastHit) >= VEHICLE_COOLDOWN_SEC then
        local other = map.objects[vehId]
        if other and other.pos and other.vel then
          local dx = other.pos.x - pPos.x
          local dy = other.pos.y - pPos.y
          local dz = other.pos.z - pPos.z

          -- Ignore vehicles on overpasses/underpasses
          if math.abs(dz) < 3.5 then
            local distSq = dx * dx + dy * dy + dz * dz
            if distSq <= (nearThresh * nearThresh) and distSq > 0.25 then
              local dist = math.sqrt(distSq)
              -- Project onto player's forward vector to verify a lateral pass (not tailgating)
              local along = dx * dirX + dy * dirY + dz * dirZ
              local lateralSq = distSq - (along * along)
              local lateralDist = lateralSq > 0 and math.sqrt(lateralSq) or 0

              if math.abs(along) <= 3.5 and lateralDist >= 1.2 then
                local isClose = (dist <= closeThresh)
                local kind = isClose and "close_call" or "near_miss"
                local label = isClose and "CLOSE CALL!" or "NEAR MISS!"
                local basePts = isClose and 1000 or 500
                local multInc = isClose and 1.0 or 0.5

                local pts = math.floor(basePts * state.multiplier)
                state.score = state.score + pts
                state.multiplier = round1(math.min(MAX_MULTIPLIER, state.multiplier + multInc))
                state.comboTimer = cfg.multiplierDecaySec
                state.nearMisses = state.nearMisses + 1
                if isClose then
                  state.closeCalls = state.closeCalls + 1
                end
                state.bestScore = math.max(state.bestScore, math.floor(state.score))

                vehicleCooldowns[vehId] = simTime
                setEvent(kind, label, pts)
                if not hudConnected then
                  showUiMessage(
                    label .. " +" .. tostring(pts) .. " pts (x" .. string.format("%.1f", state.multiplier) .. ") | Score: " .. tostring(math.floor(state.score)),
                    2.5,
                    "nohesi_score",
                    "info"
                  )
                end
                pushHudUpdate()
                sendNearMissEvent(kind, pts, state.multiplier, speedKmh)
                sendScoreUpdate(true)
              end
            end
          end
        end
      end
    end
  end
end

-- ============================================================================
-- Public Commands (callable via bngApi.engineLua('extensions.nohesi_main...'))
-- ============================================================================

function M.spawnTraffic()
  autoSpawnPending = false
  autoSpawnTimer = 0
  autoSpawnDone = true

  if not ensureTrafficExtension() then
    state.statusMessage = "Traffic module unavailable"
    logWarn("gameplay_traffic extension is not available.")
    pushHudUpdate()
    return false
  end

  local count = math.max(1, math.floor(cfg.trafficCount or 12))
  local ok, err = pcall(gameplay_traffic.setupTraffic, count, 0.0, 0, 0)
  if not ok then
    state.statusMessage = "Failed to spawn traffic"
    logWarn("setupTraffic failed: " .. tostring(err))
    pushHudUpdate()
    return false
  end

  applyTrafficVars()
  vehicleCooldowns = {}
  state.trafficActive = true
  state.trafficCountActive = count
  state.statusMessage = "Traffic spawned (" .. tostring(count) .. ")"
  setEvent("info", "TRAFFIC x" .. tostring(count), 0)
  logInfo("Spawned NoHesi traffic: count=" .. tostring(count) .. ", speedKmh=" .. tostring(cfg.trafficSpeedKmh))
  if not hudConnected and not hudHintShown and not hudHintPending then
    hudHintPending = true
    hudHintTimer = HUD_HINT_DELAY_SEC
  end
  pushHudUpdate()
  return true
end

function M.clearTraffic()
  autoSpawnPending = false
  autoSpawnTimer = 0
  autoSpawnDone = true

  if not gameplay_traffic or type(gameplay_traffic.deleteVehicles) ~= "function" then
    state.trafficActive = false
    state.trafficCountActive = 0
    state.statusMessage = "No active traffic"
    pushHudUpdate()
    return false
  end

  local ok, err = pcall(gameplay_traffic.deleteVehicles)
  if not ok then
    logWarn("deleteVehicles failed: " .. tostring(err))
  end

  vehicleCooldowns = {}
  state.trafficActive = false
  state.trafficCountActive = 0
  state.statusMessage = "Traffic cleared"
  setEvent("info", "TRAFFIC CLEARED", 0)
  pushHudUpdate()
  return true
end

function M.resetRun()
  state.bestScore = math.max(state.bestScore, math.floor(state.score))
  state.score = 0
  state.multiplier = 1.0
  state.comboTimer = 0
  state.nearMisses = 0
  state.closeCalls = 0
  vehicleCooldowns = {}
  state.lastEvent = nil
  state.statusMessage = "Run reset"

  pushHudUpdate()
  sendScoreUpdate(true)
end

function M.toggleActive()
  state.active = not state.active
  if not state.active then
    state.comboTimer = 0
    state.statusMessage = "Scoring paused"
  else
    state.statusMessage = "Scoring active"
  end
  pushHudUpdate()
end

function M.requestState()
  hudConnected = true
  hudHintPending = false
  state.isMultiplayer = isBeamMP()
  pushHudUpdate()
end

function M.getConfig()
  return cfg
end

function M.getState()
  return state
end

-- ============================================================================
-- BeamNG Lifecycle Hooks
-- ============================================================================

function M.onExtensionLoaded()
  loadDefaultConfig()
  registerBeamMPHandlers()
  requestServerConfig()
  logInfo("NoHesi extension loaded (MP=" .. tostring(state.isMultiplayer) .. ").")
  pushHudUpdate()
end

function M.onExtensionUnloaded()
  logInfo("NoHesi extension unloaded.")
end

function M.onWorldReadyState(readyState)
  if readyState == 2 then
    lastPlayerId = -1
    prevDamage = 0
    vehicleCooldowns = {}
    autoSpawnDone = false
    autoSpawnPending = false
    autoSpawnTimer = 0
    hudHintPending = false
    hudHintTimer = 0
    hudHintShown = false
    if cfg.autoSpawnTraffic then
      autoSpawnPending = true
      autoSpawnTimer = AUTO_SPAWN_DELAY_SEC
    end
    requestServerConfig()
    pushHudUpdate()
  elseif readyState == 0 then
    autoSpawnPending = false
    autoSpawnTimer = 0
    hudHintPending = false
    hudHintTimer = 0
  end
end

function M.onVehicleResetted(vehId)
  if vehId == lastPlayerId then
    prevDamage = 0
  end
end

function M.onUpdate(dtReal, dtSim, dtRaw)
  local realDt = (type(dtReal) == "number" and dtReal > 0) and dtReal or 0
  local simDt = (type(dtSim) == "number" and dtSim > 0) and dtSim or 0

  realTime = realTime + realDt
  simTime = simTime + simDt
  hudAccum = hudAccum + realDt
  mpScoreAccum = mpScoreAccum + realDt
  cooldownCleanupAccum = cooldownCleanupAccum + realDt
  trafficCheckAccum = trafficCheckAccum + realDt

  if cooldownCleanupAccum >= 10.0 then
    cooldownCleanupAccum = 0
    for vehId, ts in pairs(vehicleCooldowns) do
      if (simTime - ts) >= (VEHICLE_COOLDOWN_SEC * 2) then
        vehicleCooldowns[vehId] = nil
      end
    end
  end

  if not be or not map or not map.objects then
    if hudAccum >= HUD_UPDATE_INTERVAL then
      hudAccum = 0
      state.speedKmh = 0
      pushHudUpdate()
    end
    return
  end

  local playerId = be:getPlayerVehicleID(0)
  if not playerId or playerId < 0 then
    state.speedKmh = 0
    if hudAccum >= HUD_UPDATE_INTERVAL then
      hudAccum = 0
      pushHudUpdate()
    end
    return
  end

  local playerObj = map.objects[playerId]
  if not playerObj or not playerObj.pos or not playerObj.vel then
    state.speedKmh = 0
    if hudAccum >= HUD_UPDATE_INTERVAL then
      hudAccum = 0
      pushHudUpdate()
    end
    return
  end

  if playerId ~= lastPlayerId then
    lastPlayerId = playerId
    prevDamage = tonumber(playerObj.damage) or 0
    vehicleCooldowns = {}
  end

  local stepDt = math.min(realDt, 0.25)

  -- Auto-spawn traffic once per map session after player vehicle & map settle
  if cfg.autoSpawnTraffic and not autoSpawnDone and not autoSpawnPending then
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
      autoSpawnDone = true
    else
      autoSpawnPending = true
      autoSpawnTimer = AUTO_SPAWN_DELAY_SEC
    end
  elseif not cfg.autoSpawnTraffic and not hudConnected and not hudHintShown and not hudHintPending then
    hudHintPending = true
    hudHintTimer = HUD_HINT_DELAY_SEC
  end

  if autoSpawnPending then
    if not cfg.autoSpawnTraffic or autoSpawnDone then
      autoSpawnPending = false
      autoSpawnTimer = 0
    else
      autoSpawnTimer = autoSpawnTimer - stepDt
      if autoSpawnTimer <= 0 then
        autoSpawnPending = false
        autoSpawnDone = true
        if not state.trafficActive and (cfg.trafficCount or 0) > 0 then
          showUiMessage(
            "NoHesi ativo! Tráfego a carregar... Acelera acima de " .. tostring(math.floor(cfg.minScoreSpeedKmh)) .. " km/h!",
            6,
            "nohesi",
            "info"
          )
          M.spawnTraffic()
        end
        if not hudConnected and not hudHintShown and not hudHintPending then
          hudHintPending = true
          hudHintTimer = HUD_HINT_DELAY_SEC
        end
      end
    end
  end

  -- Single non-intrusive HUD tip 10s after spawn if NoHesi HUD app isn't connected
  if hudHintPending then
    if hudConnected or hudHintShown then
      hudHintPending = false
      hudHintTimer = 0
    else
      hudHintTimer = hudHintTimer - stepDt
      if hudHintTimer <= 0 then
        hudHintPending = false
        hudHintShown = true
        showUiMessage(
          "Dica NoHesi: adiciona 'NoHesi HUD' em ESC > Aplicações de Interface para ver a Leaderboard!",
          7,
          "nohesi_tip",
          "info"
        )
      end
    end
  end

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

  -- Periodic refresh of traffic active count even when below scoring speed
  if trafficCheckAccum >= 1.0 then
    trafficCheckAccum = 0
    if gameplay_traffic and type(gameplay_traffic.getTrafficList) == "function" then
      local ok, tList = pcall(gameplay_traffic.getTrafficList)
      if ok and type(tList) == "table" then
        state.trafficCountActive = #tList
        state.trafficActive = (#tList > 0)
      end
    end
  end

  -- Crash detection via damage delta
  local curDamage = tonumber(playerObj.damage) or 0
  local damageDelta = curDamage - prevDamage
  prevDamage = curDamage

  if state.active and simDt > 0 and damageDelta > CRASH_DAMAGE_THRESHOLD and (simTime - lastCrashTime) > CRASH_COOLDOWN_SEC then
    triggerCrash()
  elseif state.active and simDt > 0 then
    -- Continuous high-speed points
    if speedKmh >= cfg.minScoreSpeedKmh then
      local speedRate = 25.0 + (speedKmh - cfg.minScoreSpeedKmh) * 0.45
      state.score = state.score + (speedRate * state.multiplier * simDt)
      state.bestScore = math.max(state.bestScore, math.floor(state.score))
    end

    -- Combo multiplier decay
    if state.comboTimer > 0 then
      state.comboTimer = math.max(0, state.comboTimer - simDt)
      if state.comboTimer <= 0 then
        state.bestScore = math.max(state.bestScore, math.floor(state.score))
        state.multiplier = 1.0
      end
    end

    -- Near-miss & close-call detection
    checkNearMisses(playerId, playerObj, speedKmh)
  end

  -- Throttled HUD updates (~15 Hz)
  if hudAccum >= HUD_UPDATE_INTERVAL then
    hudAccum = 0
    pushHudUpdate()
  end

  -- Throttled BeamMP server score sync (~1 Hz)
  if state.isMultiplayer and mpScoreAccum >= MP_SCORE_INTERVAL then
    sendScoreUpdate(false)
  end
end

return M
