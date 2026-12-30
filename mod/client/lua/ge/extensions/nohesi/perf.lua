-- NoHesi v2.0 - Local Adaptive FPS Optimizer (BeamNG.drive Client GE Lua)
-- Per-player ONLY: never pushes graphics settings to other players or the server.
-- Automatically backs up original user settings before applying any boost tier
-- and supports clean 1-click restoration.

local M = {}

local LOG_TAG = "nohesi_perf"
local LOCAL_PERF_PATH = "settings/nohesi_local_perf.json"
local BACKUP_PATH = "settings/nohesi_perf_backup.json"

local EMA_ALPHA = 0.08
local TIER_COOLDOWN_SEC = 15.0
local RESTORE_GRACE_SEC = 25.0
local WARMUP_SEC = 6.0
local TIER1_TRIGGER_SEC = 5.0
local TIER2_TRIGGER_SEC = 6.0
local TIER2_TRAFFIC_CAP = 7

local MANAGED_KEYS = {
  "GraphicDynReflection",
  "GraphicGrassDensity",
  "PostFXSSAO",
  "trafficSimpleVehicles",
}

local DEFAULT_PERF = {
  useVulkan = false,
  adaptiveFpsEnabled = true,
  targetFps = 40,
  localMaxTraffic = 0,
  forceSimpleTraffic = false,
  lightHudMode = false,
}

local perfCfg = {}
local backupData = nil
local boostTier = 0
local emaFps = 0
local lowFpsTimer = 0
local heavyFpsTimer = 0
local tierCooldown = 0
local warmupTimer = WARMUP_SEC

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

local function showUiMessage(msg, ttl, category, icon)
  if type(ui_message) == "function" then
    pcall(ui_message, msg, ttl, category, icon)
  end
end

local function clamp(val, minVal, maxVal)
  if val < minVal then return minVal end
  if val > maxVal then return maxVal end
  return val
end

local function safeGetSetting(key)
  if type(settings) == "table" and type(settings.getValue) == "function" then
    local ok, val = pcall(settings.getValue, key)
    if ok then
      return val
    end
  end
  return nil
end

local function safeSetSetting(key, val)
  if type(settings) ~= "table" or type(settings.setValue) ~= "function" then
    return false
  end
  local cur = safeGetSetting(key)
  if cur == val then
    return true
  end
  local ok, err = pcall(settings.setValue, key, val)
  if not ok then
    logWarn("settings.setValue(" .. tostring(key) .. ") failed: " .. tostring(err))
    return false
  end
  return true
end

local function hasValidBackup()
  return type(backupData) == "table"
    and type(backupData.keys) == "table"
    and next(backupData.keys) ~= nil
end

local function loadBackupFromDisk()
  if type(jsonReadFile) ~= "function" then
    return
  end
  local ok, loaded = pcall(jsonReadFile, BACKUP_PATH)
  if ok and type(loaded) == "table" and type(loaded.keys) == "table" and next(loaded.keys) ~= nil then
    backupData = loaded
  end
end

local function ensureBackup()
  if not hasValidBackup() then
    loadBackupFromDisk()
  end

  local captured = hasValidBackup() and backupData.keys or {}
  local changed = false
  local count = 0

  for i = 1, #MANAGED_KEYS do
    local key = MANAGED_KEYS[i]
    if captured[key] ~= nil then
      count = count + 1
    else
      local val = safeGetSetting(key)
      if val ~= nil then
        captured[key] = val
        count = count + 1
        changed = true
      end
    end
  end

  if count == 0 then
    return false
  end

  if changed or not hasValidBackup() then
    backupData = {
      version = 1,
      keys = captured,
    }

    if type(jsonWriteFile) == "function" then
      local ok, err = pcall(jsonWriteFile, BACKUP_PATH, backupData, true)
      if not ok then
        logWarn("Failed to save graphics backup: " .. tostring(err))
      else
        logInfo("Saved original graphics settings backup to " .. BACKUP_PATH)
      end
    end
  end
  return true
end

local function persistLocalPerf()
  if type(jsonWriteFile) ~= "function" then
    return false
  end
  local payload = {
    useVulkan = perfCfg.useVulkan == true,
    adaptiveFpsEnabled = perfCfg.adaptiveFpsEnabled == true,
    targetFps = math.floor(clamp(tonumber(perfCfg.targetFps) or 40, 25, 60)),
    localMaxTraffic = math.floor(tonumber(perfCfg.localMaxTraffic) or 0),
    forceSimpleTraffic = perfCfg.forceSimpleTraffic == true,
    lightHudMode = perfCfg.lightHudMode == true,
  }
  local ok, err = pcall(jsonWriteFile, LOCAL_PERF_PATH, payload, true)
  if not ok then
    logWarn("Failed to write " .. LOCAL_PERF_PATH .. ": " .. tostring(err))
    return false
  end
  return true
end

local function loadLocalPerf()
  for k, v in pairs(DEFAULT_PERF) do
    perfCfg[k] = v
  end

  if type(jsonReadFile) == "function" then
    local ok, loaded = pcall(jsonReadFile, LOCAL_PERF_PATH)
    if ok and type(loaded) == "table" then
      if type(loaded.useVulkan) == "boolean" then
        perfCfg.useVulkan = loaded.useVulkan
      end
      if type(loaded.adaptiveFpsEnabled) == "boolean" then
        perfCfg.adaptiveFpsEnabled = loaded.adaptiveFpsEnabled
      end
      if tonumber(loaded.targetFps) then
        perfCfg.targetFps = math.floor(clamp(tonumber(loaded.targetFps), 25, 60))
      end
      if tonumber(loaded.localMaxTraffic) then
        local cap = math.floor(tonumber(loaded.localMaxTraffic))
        perfCfg.localMaxTraffic = cap <= 0 and 0 or math.floor(clamp(cap, 4, 24))
      end
      if type(loaded.forceSimpleTraffic) == "boolean" then
        perfCfg.forceSimpleTraffic = loaded.forceSimpleTraffic
      end
      if type(loaded.lightHudMode) == "boolean" then
        perfCfg.lightHudMode = loaded.lightHudMode
      end
      logInfo("Loaded local perf profile from " .. LOCAL_PERF_PATH)
    end
  end
end

local function applyTier1()
  ensureBackup()
  safeSetSetting("trafficSimpleVehicles", true)
  safeSetSetting("GraphicDynReflection", false)
  safeSetSetting("GraphicGrassDensity", 0.25)

  boostTier = 1
  tierCooldown = TIER_COOLDOWN_SEC
  lowFpsTimer = 0
  heavyFpsTimer = 0

  logInfo(string.format("Applied Boost Tier 1 (EMA FPS: %.1f, target: %d)", emaFps, perfCfg.targetFps))
  showUiMessage("[NoHesi Boost N1] FPS otimizado (Simple Traffic + Reflexos)", 5, "nohesi_perf", "info")
end

local function applyTier2()
  ensureBackup()
  safeSetSetting("trafficSimpleVehicles", true)
  safeSetSetting("GraphicDynReflection", false)
  safeSetSetting("PostFXSSAO", false)
  safeSetSetting("GraphicGrassDensity", 0)

  boostTier = 2
  tierCooldown = TIER_COOLDOWN_SEC
  lowFpsTimer = 0
  heavyFpsTimer = 0

  logInfo(string.format("Applied Boost Tier 2 (EMA FPS: %.1f, target: %d)", emaFps, perfCfg.targetFps))
  showUiMessage("[NoHesi Boost N2] Modo PC Fraco ativo", 5, "nohesi_perf", "warning")
end

-- ============================================================================
-- Public API
-- ============================================================================

function M.update(dtReal)
  -- Ignore load/pause spikes
  if type(dtReal) ~= "number" or dtReal <= 0 or dtReal > 0.5 then
    return
  end

  local instFps = clamp(1.0 / dtReal, 1.0, 300.0)
  if emaFps <= 0 then
    emaFps = instFps
  else
    emaFps = emaFps * (1.0 - EMA_ALPHA) + instFps * EMA_ALPHA
  end

  if warmupTimer > 0 then
    warmupTimer = math.max(0, warmupTimer - dtReal)
    return
  end

  if tierCooldown > 0 then
    tierCooldown = math.max(0, tierCooldown - dtReal)
  end

  if not perfCfg.adaptiveFpsEnabled then
    lowFpsTimer = 0
    heavyFpsTimer = 0
    return
  end

  local target = tonumber(perfCfg.targetFps) or 40
  local heavyTarget = math.max(25, target - 10)

  if boostTier == 0 then
    if emaFps < target then
      lowFpsTimer = lowFpsTimer + dtReal
    else
      lowFpsTimer = math.max(0, lowFpsTimer - dtReal * 2.0)
    end

    if lowFpsTimer >= TIER1_TRIGGER_SEC and tierCooldown <= 0 then
      applyTier1()
    end
  elseif boostTier == 1 then
    if emaFps < heavyTarget then
      heavyFpsTimer = heavyFpsTimer + dtReal
    else
      heavyFpsTimer = math.max(0, heavyFpsTimer - dtReal * 2.0)
    end

    if heavyFpsTimer >= TIER2_TRIGGER_SEC and tierCooldown <= 0 then
      applyTier2()
    end
  end
end

function M.ensureBackup()
  return ensureBackup()
end

function M.restoreOriginalSettings()
  if not hasValidBackup() then
    loadBackupFromDisk()
  end

  local restoredCount = 0
  if hasValidBackup() then
    for i = 1, #MANAGED_KEYS do
      local key = MANAGED_KEYS[i]
      local origVal = backupData.keys[key]
      if origVal ~= nil then
        if safeSetSetting(key, origVal) then
          restoredCount = restoredCount + 1
        end
      end
    end
  end

  boostTier = 0
  lowFpsTimer = 0
  heavyFpsTimer = 0
  tierCooldown = RESTORE_GRACE_SEC

  if restoredCount > 0 then
    logInfo("Restored " .. tostring(restoredCount) .. " backed-up graphics settings.")
    showUiMessage("[NoHesi] Gráficos originais restaurados!", 4, "nohesi_perf", "info")
  else
    showUiMessage("[NoHesi] Gráficos já estão nas definições originais.", 4, "nohesi_perf", "info")
  end
  return restoredCount > 0
end

function M.getEffectiveTrafficCount(serverCount)
  local base = math.floor(tonumber(serverCount) or 12)
  if base <= 0 then
    return 0
  end

  local count = base
  local localCap = math.floor(tonumber(perfCfg.localMaxTraffic) or 0)
  if localCap > 0 then
    count = math.min(count, localCap)
  end

  if boostTier >= 2 then
    count = math.min(count, TIER2_TRAFFIC_CAP)
  end

  return math.max(1, count)
end

function M.shouldUseSimpleTraffic(cfgSimple)
  if cfgSimple == true then
    return true
  end
  if perfCfg.forceSimpleTraffic == true then
    return true
  end
  return boostTier >= 1
end

function M.getRecycleFactor()
  if boostTier >= 2 then
    return 0.60
  elseif boostTier == 1 then
    return 0.75
  end
  return 1.0
end

function M.isLightHudMode()
  return (perfCfg.lightHudMode == true) or (boostTier >= 2)
end

function M.setAdaptive(enabled)
  perfCfg.adaptiveFpsEnabled = (enabled == true)
  lowFpsTimer = 0
  heavyFpsTimer = 0
  persistLocalPerf()
  logInfo("Adaptive FPS set to " .. tostring(perfCfg.adaptiveFpsEnabled))
  return perfCfg.adaptiveFpsEnabled
end

function M.setLocalMaxTraffic(n)
  local val = math.floor(tonumber(n) or 0)
  if val <= 0 then
    perfCfg.localMaxTraffic = 0
  else
    perfCfg.localMaxTraffic = math.floor(clamp(val, 4, 24))
  end
  persistLocalPerf()
  logInfo("Local max traffic cap set to " .. tostring(perfCfg.localMaxTraffic))
  return perfCfg.localMaxTraffic
end

function M.setForceSimpleTraffic(enabled)
  perfCfg.forceSimpleTraffic = (enabled == true)
  persistLocalPerf()
  return perfCfg.forceSimpleTraffic
end

function M.setLightHudMode(enabled)
  perfCfg.lightHudMode = (enabled == true)
  persistLocalPerf()
  return perfCfg.lightHudMode
end

function M.setTargetFps(fps)
  if tonumber(fps) then
    perfCfg.targetFps = math.floor(clamp(tonumber(fps), 25, 60))
    persistLocalPerf()
  end
  return perfCfg.targetFps
end

function M.reloadConfig()
  loadLocalPerf()
  loadBackupFromDisk()
end

function M.getState()
  return {
    fps = math.floor((emaFps > 0 and emaFps or 0) + 0.5),
    boostTier = boostTier,
    adaptiveFpsEnabled = perfCfg.adaptiveFpsEnabled == true,
    targetFps = perfCfg.targetFps or 40,
    localMaxTraffic = perfCfg.localMaxTraffic or 0,
    forceSimpleTraffic = perfCfg.forceSimpleTraffic == true,
    lightHudMode = M.isLightHudMode(),
    hasBackup = hasValidBackup(),
  }
end

-- ============================================================================
-- Lifecycle Hooks
-- ============================================================================

function M.onExtensionLoaded()
  loadLocalPerf()
  loadBackupFromDisk()
  warmupTimer = WARMUP_SEC
  logInfo("NoHesi local perf optimizer loaded (adaptive=" .. tostring(perfCfg.adaptiveFpsEnabled) .. ", target=" .. tostring(perfCfg.targetFps) .. " FPS).")
end

function M.onWorldReadyState(readyState)
  if readyState == 2 then
    loadLocalPerf()
    loadBackupFromDisk()
    warmupTimer = WARMUP_SEC
    lowFpsTimer = 0
    heavyFpsTimer = 0
  end
end

return M
