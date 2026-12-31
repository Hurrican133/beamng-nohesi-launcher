-- NoHesi v4.8.0 - Hardware-Aware 70+ FPS Performance Engine (BeamNG.drive v0.41 Client GE Lua)
-- Per-player ONLY: never pushes graphics settings to other players or the server.
-- Features:
--   * Automatic hardware & live VRAM detection (core_hardwareinfo + Engine.Render.getMemoryInfo)
--   * 4 performance profiles: auto | quality | balanced_70 | ultra_fps
--   * 100% BeamNG v0.41 verified instant-safe settings (zero runtime texture/lighting/upscaler stalls)
--   * All-map ClusterShading local light shadow suppression (+ 5s guard against C1 mainlevel.lua)
--   * Shutoko C1 scene pass: hides Forest_1/hide_forest godrays (+ night flip guard)
--   * Profile-locked upscaling (auto DLSS on RTX GPUs, FSR 3 on GTX/AMD/Intel) — never bounced mid-drive
--   * 3-tier adaptive escalation & smooth de-escalation targeting 30..144 FPS (default 70), paused in menus
--   * Full backup before first modification & lossless 1-click restoration

local M = {}

local LOG_TAG = "nohesi_perf"
local LOCAL_PERF_PATH = "settings/nohesi_local_perf.json"
local BACKUP_PATH = "settings/nohesi_perf_backup.json"

local EMA_ALPHA = 0.08
local WARMUP_SEC = 5.0
local TIER_COOLDOWN_SEC = 10.0
local DEESCALATE_COOLDOWN_SEC = 12.0
local RESTORE_GRACE_SEC = 20.0
local ESCALATE_TRIGGER_SEC = 4.0
local VRAM_EMERGENCY_TRIGGER_SEC = 2.0
local DEESCALATE_TRIGGER_SEC = 10.0
local VRAM_POLL_INTERVAL_SEC = 2.0
local C1_FOREST_GUARD_INTERVAL_SEC = 3.0
local CLUSTER_GUARD_INTERVAL_SEC = 5.0

local PAUSE_ROUTE_KEYWORDS = {
  "nohesios",
  "nohesioptions",
  "nohesimain",
  "pause",
  "menu",
  "options",
  "radial",
}

local TARGET_FPS_MIN = 30
local TARGET_FPS_MAX = 144
local TARGET_FPS_DEFAULT = 70

local VRAM_EMERGENCY_MB = 420
local VRAM_HEALTHY_MB = 700

local VALID_PROFILES = {
  auto = true,
  quality = true,
  balanced_70 = true,
  ultra_fps = true,
}

-- Vulkan anti-crash shield: mutating these at runtime destroys/recreates FSR3/DLSS Vulkan contexts
-- or triggers synchronous pipeline rebuilds that cause `vulkan: Failed to wait for fences` -> nvoglv64.dll crashes.
local VULKAN_BLOCKED_KEYS = {
  GraphicAntialiasType = true,
  GraphicUpscalingQuality = true,
  GraphicShadowsQuality = true,
  GraphicMeshQuality = true,
}

-- Verified BeamNG.drive v0.41 instant-safe keys ONLY (zero stalling texture/lighting keys).
local MANAGED_KEYS = {
  "GraphicDynReflectionQuality",
  "GraphicDynMirrorsQuality",
  "GraphicCloudsQuality",
  "GraphicShadowsQuality",
  "GraphicMeshQuality",
  "GraphicClusteredQuality",
  "GraphicGrassDensity",
  "GraphicAnisotropic",
  "GraphicMaxDecalCount",
  "GraphicAntialiasType",
  "GraphicUpscalingQuality",
  "GraphicUpscalingSharpness",
  "PostFXSSAOGeneralQuality",
  "PostFXSSAOGeneralEnabled",
  "PostFXScreenSpaceShadowsEnabled",
  "PostFXSpecularOcclusionEnabled",
  "PostFXSSRQuality",
  "PostFXSSREnabled",
  "PostFXDOFGeneralEnabled",
  "PostFXMotionBlurEnabled",
  "lastSplitCastersEnabled",
  "vehicleShadowEnabled",
  "SkipGenerateLicencePlate",
  "vsync",
  "trafficSimpleVehicles",
  "trafficEnableSwitching",
  "enableSeatOccupants",
}

local DEFAULT_PERF = {
  useVulkan = false,
  perfProfile = "auto",
  adaptiveFpsEnabled = true,
  targetFps = TARGET_FPS_DEFAULT,
  localMaxTraffic = 0,
  forceSimpleTraffic = false,
  lightHudMode = false,
}

local perfCfg = {}
local extraDiskFields = {}
local backupData = nil

local hw = {
  detected = false,
  gpuName = "",
  gpuMemoryMB = 0,
  cpuName = "",
  cpuCores = 0,
  cpuThreads = 0,
  ramGB = 0,
  adapterType = "Unknown",
  vramAvailableMB = 0,
  vramBudgetMB = 0,
  vramDedicatedMB = 0,
  recommendedProfile = "balanced_70",
  recommendedTrafficCap = 6,
}

local sceneBackup = {
  captured = false,
  levelId = "",
  visibleDistance = nil,
  fogDensity = nil,
  forestHidden = nil,
  hideForestHidden = nil,
  hideForestChildren = {},
  clusterShading = nil,
}

local rt = {
  inMission = false,
  missionApplied = false,
  hasModifiedGraphics = false,
  boostTier = 0,
  emaFps = 0,
  lowFpsTimer = 0,
  heavyFpsTimer = 0,
  vramEmergencyTimer = 0,
  highFpsTimer = 0,
  tierCooldown = 0,
  warmupTimer = WARMUP_SEC,
  vramPollTimer = 0,
  c1ForestTimer = 0,
  clusterGuardTimer = 0,
  c1NightShadowSuppressed = false,
}

-- ============================================================================
-- Logging & Helpers
-- ============================================================================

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

local function getCoreEnvironment()
  if type(core_environment) == "table" then
    return core_environment
  end
  if type(extensions) == "table" and type(extensions.core_environment) == "table" then
    return extensions.core_environment
  end
  return nil
end

local function getCoreHardwareInfo()
  if type(core_hardwareinfo) == "table" then
    return core_hardwareinfo
  end
  if type(extensions) == "table" and type(extensions.core_hardwareinfo) == "table" then
    return extensions.core_hardwareinfo
  end
  return nil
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

local function getCurrentLevelId()
  if type(getCurrentLevelIdentifier) == "function" then
    local ok, lvl = pcall(getCurrentLevelIdentifier)
    if ok and type(lvl) == "string" and lvl ~= "" then
      return lvl:lower()
    end
  end
  return ""
end

local function isShutokoC1()
  local lvl = getCurrentLevelId()
  if lvl == "" then
    return false
  end
  if lvl:find("shuto", 1, true)
    or lvl:find("tokyo", 1, true)
    or lvl:find("wangan", 1, true)
    or lvl:find("srp", 1, true)
  then
    return true
  end
  if lvl == "c1"
    or lvl:find("_c1", 1, true)
    or lvl:find("c1_", 1, true)
    or lvl:find("-c1", 1, true)
    or lvl:find("c1-", 1, true)
  then
    return true
  end
  return false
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

local function isVulkanAdapter()
  local adapter = hw.adapterType
  if not adapter or adapter == "" or adapter == "Unknown" then
    if Engine and Engine.Render and type(Engine.Render.getAdapterType) == "function" then
      local ok, detected = pcall(Engine.Render.getAdapterType)
      if ok and type(detected) == "string" and detected ~= "" then
        hw.adapterType = detected
        adapter = detected
      end
    end
  end
  if not adapter or adapter == "" or adapter == "Unknown" then
    local cfgAdapter = safeGetSetting("GraphicAdapterType")
    if type(cfgAdapter) == "string" and cfgAdapter ~= "" then
      adapter = cfgAdapter
    end
  end
  local low = tostring(adapter or ""):lower()
  return (low:find("vulkan", 1, true) ~= nil) or (low == "vk")
end

local function isNightTime()
  local env = getCoreEnvironment()
  if env and type(env.getLightState) == "function" then
    local ok, ls = pcall(env.getLightState)
    if ok and type(ls) == "table" then
      if ls.isNight == true or ls.nightLightsActive == true then
        return true
      end
      return false
    end
  end
  if env and type(env.getTimeOfDay) == "function" then
    local ok, tod = pcall(env.getTimeOfDay)
    if ok and type(tod) == "table" and tonumber(tod.time) then
      local t = tonumber(tod.time) % 1.0
      return (t >= 0.23 and t <= 0.77)
    end
  end
  return false
end

local function safeSetSetting(key, val)
  if isVulkanAdapter() and VULKAN_BLOCKED_KEYS[key] then
    return false
  end
  if type(settings) ~= "table" or type(settings.setValue) ~= "function" then
    return false
  end
  local cur = safeGetSetting(key)
  if cur == val then
    return true
  end
  if type(cur) == "number" and type(val) == "number" and math.abs(cur - val) < 1e-4 then
    return true
  end
  local ok, err = pcall(settings.setValue, key, val)
  if not ok then
    logWarn("settings.setValue(" .. tostring(key) .. ") failed: " .. tostring(err))
    return false
  end
  return true
end

-- Safe on BOTH DX12 and Vulkan (CEF UI layer only): switch blurry 720p upscaling to crisp native resolution.
local function ensureNativeUiResolution()
  if type(settings) ~= "table" or type(settings.getValue) ~= "function" or type(settings.setValue) ~= "function" then
    return
  end
  local okGet, rawVal = pcall(settings.getValue, "uiUpscaling")
  if not okGet then
    return
  end
  local cur = tonumber(rawVal)
  if cur ~= 0 then
    local okSet, err = pcall(settings.setValue, "uiUpscaling", 0)
    if okSet then
      logInfo("Switched uiUpscaling " .. tostring(rawVal) .. " -> 0 (native CEF UI resolution).")
    else
      logWarn("settings.setValue(uiUpscaling, 0) failed: " .. tostring(err))
    end
  end
end

local function getCurrentUiRouteName()
  local router = (type(extensions) == "table" and type(extensions.ui_router) == "table") and extensions.ui_router
    or (type(ui_router) == "table" and ui_router or nil)
  if not router or type(router.getCurrent) ~= "function" then
    return nil
  end
  local ok, cur = pcall(router.getCurrent)
  if not ok or cur == nil then
    return nil
  end
  if type(cur) == "string" then
    return cur
  end
  if type(cur) == "table" then
    if type(cur.resolved) == "table" and type(cur.resolved.name) == "string" then
      return cur.resolved.name
    end
    if type(cur.name) == "string" then
      return cur.name
    end
  end
  return nil
end

local function isMenuOrPauseActive()
  local routeName = getCurrentUiRouteName()
  if type(routeName) == "string" and routeName ~= "" then
    local low = routeName:lower()
    if low == "play" then
      return false
    end
    for i = 1, #PAUSE_ROUTE_KEYWORDS do
      if low:find(PAUSE_ROUTE_KEYWORDS[i], 1, true) then
        return true
      end
    end
  end
  if type(simTimeAuthority) == "table" and type(simTimeAuthority.getPause) == "function" then
    local ok, paused = pcall(simTimeAuthority.getPause)
    if ok and paused == true then
      return true
    end
  end
  return false
end

-- ============================================================================
-- Hardware & Live VRAM Detection
-- ============================================================================

local function sampleLiveVram()
  if not Engine or not Engine.Render or type(Engine.Render.getMemoryInfo) ~= "function" then
    return
  end
  local ok, info = pcall(Engine.Render.getMemoryInfo)
  if not ok or type(info) ~= "table" then
    return
  end
  if info.valid == false then
    hw.vramAvailableMB = 0
    return
  end

  local avail = tonumber(info.availableBytes)
  local budget = tonumber(info.budgetBytes)
  local dedicated = tonumber(info.dedicatedBytes)

  if avail and avail >= 0 then
    hw.vramAvailableMB = math.floor((avail / (1024 * 1024)) + 0.5)
  end
  if budget and budget > 0 then
    hw.vramBudgetMB = math.floor((budget / (1024 * 1024)) + 0.5)
  end
  if dedicated and dedicated > 0 then
    hw.vramDedicatedMB = math.floor((dedicated / (1024 * 1024)) + 0.5)
    if hw.gpuMemoryMB <= 0 then
      hw.gpuMemoryMB = hw.vramDedicatedMB
    end
  end
end

local function detectHardware(forceRefresh)
  if hw.detected and not forceRefresh then
    sampleLiveVram()
    return hw
  end

  local hwInfo = nil
  local hwExt = getCoreHardwareInfo()
  if hwExt and type(hwExt.getInfo) == "function" then
    local ok, info = pcall(hwExt.getInfo)
    if ok and type(info) == "table" then
      hwInfo = info
    end
  end

  local gpuTbl = (type(hwInfo) == "table" and type(hwInfo.gpu) == "table") and hwInfo.gpu or nil
  local cpuTbl = (type(hwInfo) == "table" and type(hwInfo.cpu) == "table") and hwInfo.cpu or nil
  local memTbl = (type(hwInfo) == "table" and type(hwInfo.mem) == "table") and hwInfo.mem or nil

  if not gpuTbl and Engine and Engine.Platform and type(Engine.Platform.getGPUInfo) == "function" then
    local ok, g = pcall(Engine.Platform.getGPUInfo)
    if ok and type(g) == "table" then gpuTbl = g end
  end
  if not cpuTbl and Engine and Engine.Platform and type(Engine.Platform.getCPUInfo) == "function" then
    local ok, c = pcall(Engine.Platform.getCPUInfo)
    if ok and type(c) == "table" then cpuTbl = c end
  end
  if not memTbl and Engine and Engine.Platform and type(Engine.Platform.getMemoryInfo) == "function" then
    local ok, m = pcall(Engine.Platform.getMemoryInfo)
    if ok and type(m) == "table" then memTbl = m end
  end

  if gpuTbl then
    if type(gpuTbl.name) == "string" and gpuTbl.name ~= "" then
      hw.gpuName = gpuTbl.name
    end
    local memMB = tonumber(gpuTbl.memoryMB) or 0
    if memMB > 0 then
      hw.gpuMemoryMB = math.floor(memMB + 0.5)
    end
  end

  if cpuTbl then
    if type(cpuTbl.name) == "string" and cpuTbl.name ~= "" then
      hw.cpuName = cpuTbl.name
    end
    local phys = tonumber(cpuTbl.coresPhysical) or 0
    local logi = tonumber(cpuTbl.coresLogical) or 0
    if phys > 0 then
      hw.cpuCores = math.floor(phys)
    elseif logi > 0 then
      hw.cpuCores = math.max(2, math.floor(logi / 2))
    end
    if logi > 0 then
      hw.cpuThreads = math.floor(logi)
    end
  end

  if memTbl then
    local rawMem = tonumber(memTbl.osPhysTotal) or tonumber(memTbl.osPhysAvailable) or 0
    if rawMem > 0 then
      if rawMem > 1048576 then
        hw.ramGB = math.floor((rawMem / (1024 * 1024 * 1024)) + 0.5)
      else
        hw.ramGB = math.floor((rawMem / 1024) + 0.5)
      end
    end
  end

  if Engine and Engine.Render and type(Engine.Render.getAdapterType) == "function" then
    local ok, adapter = pcall(Engine.Render.getAdapterType)
    if ok and type(adapter) == "string" and adapter ~= "" then
      hw.adapterType = adapter
    end
  end

  sampleLiveVram()

  local gpuMem = hw.gpuMemoryMB or 0
  local ramGB = hw.ramGB or 0
  local cores = hw.cpuCores or 0

  if (gpuMem > 0 and gpuMem <= 4600) or (ramGB > 0 and ramGB <= 12) then
    hw.recommendedProfile = "balanced_70"
    hw.recommendedTrafficCap = (cores > 0 and cores <= 6) and 6 or 7
  elseif (gpuMem > 0 and gpuMem <= 6500) or (ramGB > 0 and ramGB <= 17) then
    hw.recommendedProfile = "balanced_70"
    hw.recommendedTrafficCap = (cores > 0 and cores <= 6) and 7 or 8
  else
    hw.recommendedProfile = "quality"
    hw.recommendedTrafficCap = 0
  end

  hw.detected = true
  logInfo(string.format(
    "Hardware detected: GPU='%s' (%d MB VRAM, free=%d MB), CPU=%dC/%dT, RAM=%d GB, API=%s -> recommended=%s (cap=%d)",
    tostring(hw.gpuName),
    hw.gpuMemoryMB,
    hw.vramAvailableMB,
    hw.cpuCores,
    hw.cpuThreads,
    hw.ramGB,
    tostring(hw.adapterType),
    tostring(hw.recommendedProfile),
    hw.recommendedTrafficCap
  ))
  return hw
end

local function resolveProfile()
  if not hw.detected then
    detectHardware(false)
  end
  local p = perfCfg.perfProfile or "auto"
  if p == "auto" then
    return hw.recommendedProfile or "balanced_70"
  end
  if VALID_PROFILES[p] then
    return p
  end
  return "balanced_70"
end

local function isNvidiaRtxGpu()
  local name = tostring(hw.gpuName or ""):lower()
  if name == "" then
    return false
  end
  return name:find("%f[%w]rtx%f[%W]") ~= nil
end

local function canUseTemporalUpscaling()
  local low = tostring(hw.adapterType or ""):lower()
  if not (low:find("vulkan", 1, true) ~= nil or low == "vk" or low:find("direct3d12", 1, true) ~= nil or low:find("d3d12", 1, true) ~= nil) then
    return false
  end
  local lighting = safeGetSetting("GraphicLightingQuality")
  return lighting ~= "Lowest"
end

local function isRenderViewUpscaleQueryReady()
  if not (RenderView and type(RenderView.isUpscaleModeAvailable) == "function") then
    return false
  end
  local ok, fxaaAvail = pcall(RenderView.isUpscaleModeAvailable, 8) -- UpscaleMode::FXAA = 8
  return ok and fxaaAvail == true
end

local function canUseDlss()
  if not canUseTemporalUpscaling() then
    return false
  end
  if isRenderViewUpscaleQueryReady() then
    local ok, avail = pcall(RenderView.isUpscaleModeAvailable, 1) -- UpscaleMode::DLSS = 1
    if ok then
      return avail == true
    end
  end
  return isNvidiaRtxGpu()
end

local function canUseFsr3()
  if not canUseTemporalUpscaling() then
    return false
  end
  if isRenderViewUpscaleQueryReady() then
    local ok, avail = pcall(RenderView.isUpscaleModeAvailable, 2) -- UpscaleMode::FSR3 = 2
    if ok then
      return avail == true
    end
  end
  return true
end

local function selectPreferredUpscaler()
  if canUseDlss() then
    return "dlss"
  end
  if canUseFsr3() then
    return "fsr3"
  end
  return "fxaa"
end

-- ============================================================================
-- Backup & Local Config Persistence
-- ============================================================================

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

  local captured = {}
  if hasValidBackup() then
    for i = 1, #MANAGED_KEYS do
      local key = MANAGED_KEYS[i]
      if backupData.keys[key] ~= nil then
        captured[key] = backupData.keys[key]
      end
    end
  end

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

  if changed or not hasValidBackup() or (backupData and backupData.version ~= 2) then
    backupData = {
      version = 2,
      keys = captured,
    }
    if type(jsonWriteFile) == "function" then
      local ok, err = pcall(jsonWriteFile, BACKUP_PATH, backupData, true)
      if not ok then
        logWarn("Failed to save graphics backup: " .. tostring(err))
      else
        logInfo("Saved v0.41 original graphics backup (" .. tostring(count) .. " keys) to " .. BACKUP_PATH)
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
    perfProfile = VALID_PROFILES[perfCfg.perfProfile] and perfCfg.perfProfile or "auto",
    adaptiveFpsEnabled = perfCfg.adaptiveFpsEnabled == true,
    targetFps = math.floor(clamp(tonumber(perfCfg.targetFps) or TARGET_FPS_DEFAULT, TARGET_FPS_MIN, TARGET_FPS_MAX)),
    localMaxTraffic = math.floor(tonumber(perfCfg.localMaxTraffic) or 0),
    forceSimpleTraffic = perfCfg.forceSimpleTraffic == true,
    lightHudMode = perfCfg.lightHudMode == true,
  }
  if extraDiskFields.gfxBackend ~= nil then
    payload.gfxBackend = extraDiskFields.gfxBackend
  end
  if extraDiskFields.preOptimizeBeforeLaunch ~= nil then
    payload.preOptimizeBeforeLaunch = extraDiskFields.preOptimizeBeforeLaunch
  end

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
  extraDiskFields = {}

  if type(jsonReadFile) == "function" then
    local ok, loaded = pcall(jsonReadFile, LOCAL_PERF_PATH)
    if ok and type(loaded) == "table" then
      if type(loaded.useVulkan) == "boolean" then
        perfCfg.useVulkan = loaded.useVulkan
      end
      if type(loaded.perfProfile) == "string" and VALID_PROFILES[loaded.perfProfile] then
        perfCfg.perfProfile = loaded.perfProfile
      else
        perfCfg.perfProfile = "auto"
      end
      if type(loaded.adaptiveFpsEnabled) == "boolean" then
        perfCfg.adaptiveFpsEnabled = loaded.adaptiveFpsEnabled
      end
      if tonumber(loaded.targetFps) then
        local rawTarget = tonumber(loaded.targetFps)
        -- Migrate legacy v2 default (40 FPS without perfProfile) to v3.3 default (70 FPS)
        if loaded.perfProfile == nil and rawTarget == 40 then
          rawTarget = TARGET_FPS_DEFAULT
        end
        perfCfg.targetFps = math.floor(clamp(rawTarget, TARGET_FPS_MIN, TARGET_FPS_MAX))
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
      if type(loaded.gfxBackend) == "string" then
        extraDiskFields.gfxBackend = loaded.gfxBackend
      end
      if type(loaded.preOptimizeBeforeLaunch) == "boolean" then
        extraDiskFields.preOptimizeBeforeLaunch = loaded.preOptimizeBeforeLaunch
      end
      logInfo("Loaded local perf profile from " .. LOCAL_PERF_PATH .. " (profile=" .. tostring(perfCfg.perfProfile) .. ", target=" .. tostring(perfCfg.targetFps) .. " FPS)")
    end
  end
end

-- ============================================================================
-- Scene Optimization Pass (Shutoko C1 Godrays + ClusterShading + Draw Distance)
-- ============================================================================

local function findLevelInfo()
  if type(scenetree) ~= "table" then
    return nil
  end
  if scenetree.theLevelInfo then
    return scenetree.theLevelInfo
  end
  if type(scenetree.findObject) == "function" then
    local ok, obj = pcall(scenetree.findObject, "theLevelInfo")
    if ok and obj then
      return obj
    end
  end
  return nil
end

local function resetSceneBackup()
  sceneBackup = {
    captured = false,
    levelId = "",
    visibleDistance = nil,
    fogDensity = nil,
    forestHidden = nil,
    hideForestHidden = nil,
    hideForestChildren = {},
    clusterShading = nil,
  }
end

local function findSceneObj(key)
  if type(scenetree) ~= "table" or key == nil then
    return nil
  end
  if type(key) == "number" and type(scenetree.findObjectById) == "function" then
    local ok, obj = pcall(scenetree.findObjectById, key)
    if ok and obj then
      return obj
    end
  end
  if type(scenetree.findObject) == "function" then
    local ok, obj = pcall(scenetree.findObject, key)
    if ok and obj then
      return obj
    end
  end
  local num = tonumber(key)
  if num and type(scenetree.findObjectById) == "function" then
    local ok, obj = pcall(scenetree.findObjectById, num)
    if ok and obj then
      return obj
    end
  end
  return nil
end

local function backupSceneState()
  local curLevel = getCurrentLevelId()
  if sceneBackup.captured and sceneBackup.levelId == curLevel then
    return
  end
  resetSceneBackup()
  sceneBackup.levelId = curLevel
  sceneBackup.captured = true

  local levelInfo = findLevelInfo()
  if levelInfo then
    local okV, vis = pcall(function() return levelInfo.visibleDistance end)
    if okV and tonumber(vis) and tonumber(vis) > 0 then
      sceneBackup.visibleDistance = tonumber(vis)
    end
  end

  local env = getCoreEnvironment()
  if env and type(env.getFogDensity) == "function" then
    local okF, fog = pcall(env.getFogDensity)
    if okF and tonumber(fog) then
      sceneBackup.fogDensity = tonumber(fog)
    end
  end

  if ClusterShading ~= nil then
    local cs = {}
    local ok1, v1 = pcall(function() return ClusterShading.shadowMaxCasters end)
    local ok2, v2 = pcall(function() return ClusterShading.minLightScreenSize end)
    local ok3, v3 = pcall(function() return ClusterShading.lightFlares end)
    local ok4, v4 = pcall(function() return ClusterShading.shadowBubble end)
    if ok1 and v1 ~= nil then cs.shadowMaxCasters = v1 end
    if ok2 and v2 ~= nil then cs.minLightScreenSize = v2 end
    if ok3 and v3 ~= nil then cs.lightFlares = v3 end
    if ok4 and v4 ~= nil then cs.shadowBubble = v4 end
    if next(cs) ~= nil then
      sceneBackup.clusterShading = cs
    end
  end

  if isShutokoC1() and type(scenetree) == "table" and type(scenetree.findObject) == "function" then
    local okF, forest = pcall(scenetree.findObject, "Forest_1")
    if okF and forest then
      local okH, h = pcall(function() return forest.hidden end)
      if okH then
        sceneBackup.forestHidden = (h == true)
      end
    end

    local okG, grp = pcall(scenetree.findObject, "hide_forest")
    if okG and grp then
      local okGH, gh = pcall(function() return grp.hidden end)
      if okGH then
        sceneBackup.hideForestHidden = (gh == true)
      end
      local okObjs, objs = pcall(function()
        if type(grp.getObjects) == "function" then
          return grp:getObjects()
        end
        return nil
      end)
      if okObjs and type(objs) == "table" then
        for i = 1, #objs do
          local childKey = objs[i]
          local child = findSceneObj(childKey)
          if child then
            local okCH, ch = pcall(function() return child.hidden end)
            if okCH then
              sceneBackup.hideForestChildren[childKey] = (ch == true)
            end
          end
        end
      end
    end
  end
end

local function setShutokoGodraysHidden(hide)
  if not isShutokoC1() then
    return
  end
  if type(scenetree) ~= "table" or type(scenetree.findObject) ~= "function" then
    return
  end

  local okF, forest = pcall(scenetree.findObject, "Forest_1")
  if okF and forest then
    local targetHidden = hide and true or (sceneBackup.forestHidden == true)
    pcall(function() forest.hidden = targetHidden end)
  end

  local okG, grp = pcall(scenetree.findObject, "hide_forest")
  if okG and grp then
    local grpHidden = hide and true or (sceneBackup.hideForestHidden == true)
    pcall(function() grp.hidden = grpHidden end)

    local okObjs, objs = pcall(function()
      if type(grp.getObjects) == "function" then
        return grp:getObjects()
      end
      return nil
    end)
    if okObjs and type(objs) == "table" then
      for i = 1, #objs do
        local childKey = objs[i]
        local child = findSceneObj(childKey)
        if child then
          local cHidden = hide and true or (sceneBackup.hideForestChildren[childKey] == true)
          pcall(function() child.hidden = cHidden end)
        end
      end
    end
  end
end

local function restoreClusterShadingFromBackup()
  if ClusterShading ~= nil and type(sceneBackup.clusterShading) == "table" then
    local cs = sceneBackup.clusterShading
    if cs.shadowMaxCasters ~= nil then pcall(function() ClusterShading.shadowMaxCasters = cs.shadowMaxCasters end) end
    if cs.minLightScreenSize ~= nil then pcall(function() ClusterShading.minLightScreenSize = cs.minLightScreenSize end) end
    if cs.lightFlares ~= nil then pcall(function() ClusterShading.lightFlares = cs.lightFlares end) end
    if cs.shadowBubble ~= nil then pcall(function() ClusterShading.shadowBubble = cs.shadowBubble end) end
  end
end

local function applyClusterShadingOptimizations(levelTier)
  if ClusterShading == nil then
    return
  end
  local minScreen = (levelTier >= 2) and 0.10 or 0.07
  pcall(function()
    ClusterShading.shadowMaxCasters = 0
    ClusterShading.shadowBubble = 0.0
    ClusterShading.lightFlares = false
    ClusterShading.minLightScreenSize = minScreen
  end)
end

local function applyC1NightShadowSuppression()
  if ClusterShading == nil or not isInMission() or not isShutokoC1() then
    return false
  end
  if isNightTime() then
    backupSceneState()
    pcall(function()
      ClusterShading.shadowMaxCasters = 0
    end)
    rt.c1NightShadowSuppressed = true
    return true
  elseif rt.c1NightShadowSuppressed then
    rt.c1NightShadowSuppressed = false
    if type(sceneBackup.clusterShading) == "table" and sceneBackup.clusterShading.shadowMaxCasters ~= nil then
      pcall(function()
        ClusterShading.shadowMaxCasters = sceneBackup.clusterShading.shadowMaxCasters
      end)
    end
  end
  return false
end

local function applySceneOptimizations(levelTier)
  if not isInMission() then
    if levelTier <= 0 then
      rt.c1NightShadowSuppressed = false
      restoreClusterShadingFromBackup()
    end
    return
  end

  if levelTier <= 0 then
    if sceneBackup.captured then
      local levelInfo = findLevelInfo()
      if levelInfo and sceneBackup.visibleDistance then
        pcall(function() levelInfo.visibleDistance = sceneBackup.visibleDistance end)
      end
      local env = getCoreEnvironment()
      if env and type(env.setFogDensity) == "function" and sceneBackup.fogDensity ~= nil then
        local preserveLiveFog = false
        if type(env.getFogDensity) == "function" then
          local okF, liveFog = pcall(env.getFogDensity)
          if okF and tonumber(liveFog) and tonumber(liveFog) > 0.0017 then
            preserveLiveFog = true
          end
        end
        if not preserveLiveFog then
          pcall(env.setFogDensity, sceneBackup.fogDensity)
        end
      end
      if isShutokoC1() then
        setShutokoGodraysHidden(false)
      end
      restoreClusterShadingFromBackup()
    end
    rt.c1NightShadowSuppressed = false
    applyC1NightShadowSuppression()
    return
  end

  backupSceneState()
  rt.c1NightShadowSuppressed = false

  local visCap = 1300
  local fogMin = 0.0012
  if levelTier == 2 then
    visCap = 950
    fogMin = 0.0014
  elseif levelTier >= 3 then
    visCap = 700
    -- Strictly capped <= 0.0016 (well below traffic.lua's 0.0055 fog headlight threshold)
    fogMin = 0.0016
  end

  local levelInfo = findLevelInfo()
  if levelInfo then
    local origVis = sceneBackup.visibleDistance or 4000
    pcall(function() levelInfo.visibleDistance = math.min(origVis, visCap) end)
  end

  local env = getCoreEnvironment()
  if env and type(env.setFogDensity) == "function" then
    local curFog = sceneBackup.fogDensity or 0.001
    if type(env.getFogDensity) == "function" then
      local okF, liveFog = pcall(env.getFogDensity)
      if okF and tonumber(liveFog) then
        curFog = tonumber(liveFog)
      end
    end
    pcall(env.setFogDensity, math.max(curFog, fogMin))
  end

  -- Shutoko C1 specific godray suppression (Forest_1 / hide_forest)
  if isShutokoC1() then
    setShutokoGodraysHidden(true)
  end

  -- Disable AI dynamic spotlight shadows & flares on ALL maps (runs after GraphicClusteredQuality changes)
  applyClusterShadingOptimizations(levelTier)
end

-- ============================================================================
-- Tier Graphics Applicators (Zero Runtime Stalling Keys)
-- ============================================================================

local function applyBaseBalancedSettings()
  ensureBackup()
  if isInMission() then
    -- Capture original ClusterShading before GraphicClusteredQuality="Lowest" modifies it
    backupSceneState()
  end
  rt.hasModifiedGraphics = true

  safeSetSetting("GraphicDynReflectionQuality", "Disabled")
  safeSetSetting("GraphicDynMirrorsQuality", "Disabled")
  safeSetSetting("GraphicCloudsQuality", "Disabled")
  safeSetSetting("PostFXSSAOGeneralQuality", "Off")
  safeSetSetting("PostFXSSAOGeneralEnabled", false)
  safeSetSetting("PostFXScreenSpaceShadowsEnabled", false)
  safeSetSetting("PostFXSpecularOcclusionEnabled", false)
  safeSetSetting("PostFXSSRQuality", "Off")
  safeSetSetting("PostFXSSREnabled", false)
  safeSetSetting("PostFXDOFGeneralEnabled", false)
  safeSetSetting("PostFXMotionBlurEnabled", false)
  safeSetSetting("lastSplitCastersEnabled", false)
  safeSetSetting("vehicleShadowEnabled", false)
  safeSetSetting("GraphicGrassDensity", 0)
  safeSetSetting("GraphicAnisotropic", 4)
  safeSetSetting("GraphicMaxDecalCount", 1500)
  safeSetSetting("GraphicClusteredQuality", "Lowest")
  if not isVulkanAdapter() then
    safeSetSetting("GraphicShadowsQuality", "Lowest")
    safeSetSetting("GraphicMeshQuality", "Low")
  end
  safeSetSetting("SkipGenerateLicencePlate", true)
  safeSetSetting("trafficSimpleVehicles", true)
  safeSetSetting("trafficEnableSwitching", false)
  safeSetSetting("enableSeatOccupants", false)
  safeSetSetting("vsync", false)
end

-- Applied ONLY once when a profile is explicitly initialized/switched — NEVER bounced between
-- adaptive tiers during gameplay (avoids Vulkan GPU drain / FSR 3 recreation VRAM leak).
local function applyUpscalingForProfile(resolvedProfile)
  if isVulkanAdapter() then
    logInfo("Vulkan adapter detected: skipping runtime upscaler/AA mutation (anti-fence-crash shield).")
    return
  end
  ensureBackup()
  rt.hasModifiedGraphics = true

  local aaMode = selectPreferredUpscaler()
  local scale = (resolvedProfile == "ultra_fps") and 0.588 or 0.75
  safeSetSetting("GraphicAntialiasType", aaMode)
  if aaMode == "dlss" or aaMode == "fsr3" then
    safeSetSetting("GraphicUpscalingQuality", scale)
    safeSetSetting("GraphicUpscalingSharpness", 0.35)
  end
  logInfo(string.format("Locked profile upscaling (profile=%s, AA=%s, scale=%.3f)",
    tostring(resolvedProfile), tostring(aaMode), scale))
end

local function applyTier1(showToast)
  applyBaseBalancedSettings()
  -- Scene pass runs AFTER GraphicClusteredQuality="Lowest" so ClusterShading.shadowMaxCasters=0 sticks on all maps
  applySceneOptimizations(1)

  rt.boostTier = 1
  rt.tierCooldown = TIER_COOLDOWN_SEC
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0

  logInfo(string.format("Applied Boost Tier 1 (profile=%s, vis=1300, minLight=0.07, EMA=%.1f, target=%d, C1=%s)",
    resolveProfile(), rt.emaFps, perfCfg.targetFps, tostring(isShutokoC1())))
  if showToast then
    showUiMessage("[NoHesi 70+ FPS] Otimização equilibrada ativa", 4, "nohesi_perf", "info")
  end
end

local function applyTier2(showToast)
  applyBaseBalancedSettings()

  -- Zero-stall adaptive step: disable shadows & tighten visibleDistance/ClusterShading without touching upscaling
  if not isVulkanAdapter() then
    safeSetSetting("GraphicShadowsQuality", "Disabled")
  end

  applySceneOptimizations(2)

  rt.boostTier = 2
  rt.tierCooldown = TIER_COOLDOWN_SEC
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0

  logInfo(string.format("Applied Boost Tier 2 (shadows=Disabled, vis=950, minLight=0.10, EMA=%.1f, target=%d)",
    rt.emaFps, perfCfg.targetFps))
  if showToast then
    showUiMessage("[NoHesi Boost N2] Otimização adaptativa ativa", 4, "nohesi_perf", "info")
  end
end

local function applyTier3(isUltraBaseline, showToast)
  applyBaseBalancedSettings()

  if not isVulkanAdapter() then
    safeSetSetting("GraphicMeshQuality", "Lowest")
    safeSetSetting("GraphicShadowsQuality", "Disabled")
  end

  applySceneOptimizations(3)

  rt.boostTier = 3
  rt.tierCooldown = TIER_COOLDOWN_SEC
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0

  logInfo(string.format("Applied Boost Tier 3 (ultraBaseline=%s, mesh=Lowest, shadows=Disabled, vis=700, fog<=0.0016, minLight=0.10, EMA=%.1f, VRAM=%d MB)",
    tostring(isUltraBaseline), rt.emaFps, hw.vramAvailableMB))
  if showToast then
    local msg = isUltraBaseline
      and "[NoHesi Ultra FPS] Modo máxima fluidez ativo"
      or "[NoHesi Boost N3] Modo emergência FPS/VRAM ativo"
    showUiMessage(msg, 4, "nohesi_perf", "warning")
  end
end

local function restoreGraphicsKeysInternal()
  if not hasValidBackup() then
    loadBackupFromDisk()
  end

  local restoredCount = 0
  if hasValidBackup() then
    local vulkan = isVulkanAdapter()
    for i = 1, #MANAGED_KEYS do
      local key = MANAGED_KEYS[i]
      local origVal = backupData.keys[key]
      if origVal ~= nil and not (vulkan and VULKAN_BLOCKED_KEYS[key]) then
        if safeSetSetting(key, origVal) then
          restoredCount = restoredCount + 1
        end
      end
    end
  end

  applySceneOptimizations(0)
  rt.boostTier = 0
  rt.hasModifiedGraphics = false
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  return restoredCount
end

local function applyResolvedProfile(showToast)
  ensureNativeUiResolution()
  local resolved = resolveProfile()

  if resolved == "quality" then
    if rt.boostTier > 0 or rt.hasModifiedGraphics then
      restoreGraphicsKeysInternal()
    else
      applySceneOptimizations(0)
      rt.boostTier = 0
    end
    if showToast then
      showUiMessage("[NoHesi] Perfil Qualidade ativo (gráficos originais)", 4, "nohesi_perf", "info")
    end
  elseif resolved == "balanced_70" then
    applyUpscalingForProfile("balanced_70")
    applyTier1(showToast)
  elseif resolved == "ultra_fps" then
    applyUpscalingForProfile("ultra_fps")
    applyTier3(true, showToast)
  end
end

-- ============================================================================
-- Public API
-- ============================================================================

function M.onMissionLoaded()
  if rt.missionApplied and rt.inMission then
    return
  end
  rt.inMission = true
  rt.missionApplied = true
  rt.warmupTimer = WARMUP_SEC
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.vramPollTimer = 0
  rt.c1ForestTimer = 0
  rt.clusterGuardTimer = 0
  rt.c1NightShadowSuppressed = false
  resetSceneBackup()

  loadLocalPerf()
  loadBackupFromDisk()
  detectHardware(true)
  ensureNativeUiResolution()
  applyResolvedProfile(false)
end

function M.onMissionUnloaded()
  -- Restore engine-global ClusterShading BEFORE clearing sceneBackup so values never leak across maps
  rt.c1NightShadowSuppressed = false
  restoreClusterShadingFromBackup()
  if rt.hasModifiedGraphics or rt.boostTier > 0 then
    restoreGraphicsKeysInternal()
  end

  rt.inMission = false
  rt.missionApplied = false
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.vramPollTimer = 0
  rt.c1ForestTimer = 0
  rt.clusterGuardTimer = 0
  resetSceneBackup()
end

function M.update(dtReal, dtSim)
  if type(dtReal) ~= "number" or dtReal <= 0 or dtReal > 0.5 then
    return
  end

  -- Periodic scene guards while in-mission:
  --   * Shutoko C1 Forest_1 godray guard (~3s) against mainlevel.lua night flip
  --   * All-map ClusterShading shadow guard (~5s) so C1 mainlevel.lua / engine never re-enables local shadows
  --   * Shutoko C1 night shadow suppression even when resolved profile is "quality" (boostTier == 0)
  if rt.inMission then
    if rt.boostTier >= 1 then
      if isShutokoC1() then
        rt.c1ForestTimer = rt.c1ForestTimer + dtReal
        if rt.c1ForestTimer >= C1_FOREST_GUARD_INTERVAL_SEC then
          rt.c1ForestTimer = 0
          setShutokoGodraysHidden(true)
        end
      end

      rt.clusterGuardTimer = rt.clusterGuardTimer + dtReal
      if rt.clusterGuardTimer >= CLUSTER_GUARD_INTERVAL_SEC then
        rt.clusterGuardTimer = 0
        applyClusterShadingOptimizations(rt.boostTier)
      end
    elseif isShutokoC1() then
      rt.clusterGuardTimer = rt.clusterGuardTimer + dtReal
      if rt.clusterGuardTimer >= CLUSTER_GUARD_INTERVAL_SEC then
        rt.clusterGuardTimer = 0
        applyC1NightShadowSuppression()
      end
    end
  end

  -- Pause adaptive FPS sampling & tier transitions when simulation is paused or a menu/pause UI route is active
  if (dtSim ~= nil and (type(dtSim) ~= "number" or dtSim <= 0)) or isMenuOrPauseActive() then
    rt.highFpsTimer = 0
    return
  end

  local instFps = clamp(1.0 / dtReal, 1.0, 300.0)
  if rt.emaFps <= 0 then
    rt.emaFps = instFps
  else
    rt.emaFps = rt.emaFps * (1.0 - EMA_ALPHA) + instFps * EMA_ALPHA
  end

  -- Periodic live VRAM sampling (~2s)
  rt.vramPollTimer = rt.vramPollTimer + dtReal
  if rt.vramPollTimer >= VRAM_POLL_INTERVAL_SEC then
    rt.vramPollTimer = 0
    sampleLiveVram()
  end

  if rt.warmupTimer > 0 then
    rt.warmupTimer = math.max(0, rt.warmupTimer - dtReal)
    return
  end

  if rt.tierCooldown > 0 then
    rt.tierCooldown = math.max(0, rt.tierCooldown - dtReal)
  end

  local resolved = resolveProfile()
  if not perfCfg.adaptiveFpsEnabled or resolved == "quality" then
    rt.lowFpsTimer = 0
    rt.heavyFpsTimer = 0
    rt.vramEmergencyTimer = 0
    rt.highFpsTimer = 0
    return
  end

  local baseTier = (resolved == "ultra_fps") and 3 or 1
  local target = clamp(tonumber(perfCfg.targetFps) or TARGET_FPS_DEFAULT, TARGET_FPS_MIN, TARGET_FPS_MAX)
  local tier2Thresh = math.max(20, target - 12)
  local tier3Thresh = math.max(15, target - 24)
  local vramEmergency = (hw.vramAvailableMB > 0 and hw.vramAvailableMB < VRAM_EMERGENCY_MB)
  local vramHealthy = (hw.vramAvailableMB <= 0 or hw.vramAvailableMB > VRAM_HEALTHY_MB)

  -- Escalation: Tier 1 -> Tier 2 -> Tier 3 (and emergency VRAM -> Tier 3)
  if rt.boostTier < 3 then
    if vramEmergency then
      rt.vramEmergencyTimer = rt.vramEmergencyTimer + dtReal
    else
      rt.vramEmergencyTimer = math.max(0, rt.vramEmergencyTimer - dtReal * 2.0)
    end

    if rt.emaFps < tier3Thresh then
      rt.heavyFpsTimer = rt.heavyFpsTimer + dtReal
    else
      rt.heavyFpsTimer = math.max(0, rt.heavyFpsTimer - dtReal * 2.0)
    end

    if rt.tierCooldown <= 0 and (rt.heavyFpsTimer >= ESCALATE_TRIGGER_SEC or rt.vramEmergencyTimer >= VRAM_EMERGENCY_TRIGGER_SEC) then
      applyTier3(false, true)
      return
    end
  end

  if rt.boostTier < 2 then
    if rt.emaFps < tier2Thresh then
      rt.lowFpsTimer = rt.lowFpsTimer + dtReal
    else
      rt.lowFpsTimer = math.max(0, rt.lowFpsTimer - dtReal * 2.0)
    end

    if rt.tierCooldown <= 0 and rt.lowFpsTimer >= ESCALATE_TRIGGER_SEC then
      applyTier2(true)
      return
    end
  end

  -- Smooth De-Escalation back down to profile baseline (1 for balanced_70, 3 for ultra_fps)
  if rt.boostTier > baseTier then
    if rt.emaFps > (target + 15) and vramHealthy then
      rt.highFpsTimer = rt.highFpsTimer + dtReal
      if rt.tierCooldown <= 0 and rt.highFpsTimer >= DEESCALATE_TRIGGER_SEC then
        local nextTier = math.max(baseTier, rt.boostTier - 1)
        if nextTier == 2 then
          applyTier2(false)
        else
          applyTier1(false)
        end
        rt.tierCooldown = DEESCALATE_COOLDOWN_SEC
        logInfo(string.format("De-escalated Boost Tier -> %d (EMA=%.1f, VRAM=%d MB)", nextTier, rt.emaFps, hw.vramAvailableMB))
      end
    else
      rt.highFpsTimer = math.max(0, rt.highFpsTimer - dtReal * 2.0)
    end
  else
    rt.highFpsTimer = 0
  end
end

function M.ensureBackup()
  return ensureBackup()
end

function M.restoreOriginalSettings()
  local restoredCount = restoreGraphicsKeysInternal()
  perfCfg.perfProfile = "quality"
  perfCfg.adaptiveFpsEnabled = false
  persistLocalPerf()
  rt.tierCooldown = RESTORE_GRACE_SEC

  if restoredCount > 0 then
    logInfo("Restored " .. tostring(restoredCount) .. " backed-up v0.41 graphics settings + scene defaults (profile=quality, adaptive=false).")
    showUiMessage("[NoHesi] Gráficos originais restaurados!", 4, "nohesi_perf", "info")
  else
    showUiMessage("[NoHesi] Gráficos já estão nas definições originais.", 4, "nohesi_perf", "info")
  end
  return restoredCount > 0
end

function M.setPerfProfile(id)
  local clean = tostring(id or "auto"):lower()
  if not VALID_PROFILES[clean] then
    clean = "auto"
  end

  perfCfg.perfProfile = clean
  persistLocalPerf()

  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0

  if isInMission() then
    applyResolvedProfile(true)
  end

  local resolved = resolveProfile()
  logInfo("Performance profile set to '" .. clean .. "' (resolved='" .. resolved .. "').")
  return clean, resolved
end

function M.setTargetFps(fps)
  if tonumber(fps) then
    perfCfg.targetFps = math.floor(clamp(tonumber(fps), TARGET_FPS_MIN, TARGET_FPS_MAX))
    rt.lowFpsTimer = 0
    rt.heavyFpsTimer = 0
    rt.highFpsTimer = 0
    persistLocalPerf()
    logInfo("Target FPS set to " .. tostring(perfCfg.targetFps))
  end
  return perfCfg.targetFps
end

function M.setAdaptive(enabled)
  perfCfg.adaptiveFpsEnabled = (enabled == true)
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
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

function M.getEffectiveTrafficCap()
  local userCap = math.floor(tonumber(perfCfg.localMaxTraffic) or 0)
  if userCap > 0 then
    return userCap
  end

  local resolved = resolveProfile()
  if resolved == "ultra_fps" or rt.boostTier >= 3 then
    return 5
  end

  if resolved == "balanced_70" then
    local lowCores = (hw.cpuCores > 0 and hw.cpuCores <= 6)
    local lowVram = (hw.gpuMemoryMB > 0 and hw.gpuMemoryMB <= 4600)
    if rt.boostTier >= 2 then
      return lowCores and 6 or 7
    end
    if lowCores or lowVram then
      return 6
    end
    return 8
  end

  return 0
end

function M.getEffectiveTrafficCount(serverCount)
  local base = math.floor(tonumber(serverCount) or 12)
  if base <= 0 then
    return 0
  end

  local cap = M.getEffectiveTrafficCap()
  if cap > 0 then
    base = math.min(base, cap)
  end

  return math.max(1, base)
end

function M.shouldForceSimpleTraffic()
  if perfCfg.forceSimpleTraffic == true then
    return true
  end
  local resolved = resolveProfile()
  if resolved == "balanced_70" or resolved == "ultra_fps" then
    return true
  end
  return rt.boostTier >= 1
end

function M.shouldUseSimpleTraffic(cfgSimple)
  if cfgSimple == true then
    return true
  end
  return M.shouldForceSimpleTraffic()
end

function M.getRecycleFactor()
  if rt.boostTier >= 3 then
    return 0.55
  elseif rt.boostTier == 2 then
    return 0.65
  elseif rt.boostTier == 1 then
    return 0.78
  end
  return 1.0
end

function M.isLightHudMode()
  local resolved = resolveProfile()
  return (perfCfg.lightHudMode == true) or (resolved == "ultra_fps") or (rt.boostTier >= 3)
end

function M.reloadConfig()
  loadLocalPerf()
  loadBackupFromDisk()
  detectHardware(false)
end

function M.isVulkanAdapter()
  return isVulkanAdapter()
end

function M.getState(includeHardware)
  local resolved = resolveProfile()
  local out = {
    fps = math.floor((rt.emaFps > 0 and rt.emaFps or 0) + 0.5),
    boostTier = rt.boostTier,
    perfProfile = perfCfg.perfProfile or "auto",
    profile = perfCfg.perfProfile or "auto",
    resolvedProfile = resolved,
    adaptiveFpsEnabled = perfCfg.adaptiveFpsEnabled == true,
    targetFps = perfCfg.targetFps or TARGET_FPS_DEFAULT,
    localMaxTraffic = perfCfg.localMaxTraffic or 0,
    effectiveTrafficCap = M.getEffectiveTrafficCap(),
    forceSimpleTraffic = M.shouldForceSimpleTraffic(),
    lightHudMode = M.isLightHudMode(),
    hasBackup = hasValidBackup(),
  }
  if includeHardware ~= false then
    out.hardware = {
      gpuName = hw.gpuName or "",
      gpuMemoryMB = hw.gpuMemoryMB or 0,
      cpuName = hw.cpuName or "",
      cpuCores = hw.cpuCores or 0,
      cpuThreads = hw.cpuThreads or 0,
      ramGB = hw.ramGB or 0,
      adapterType = hw.adapterType or "Unknown",
      vramAvailableMB = hw.vramAvailableMB or 0,
      vramBudgetMB = hw.vramBudgetMB or 0,
      recommendedProfile = hw.recommendedProfile or "balanced_70",
      recommendedTrafficCap = hw.recommendedTrafficCap or 0,
    }
  end
  return out
end

-- ============================================================================
-- Lifecycle Hooks
-- ============================================================================

function M.onExtensionLoaded()
  loadLocalPerf()
  loadBackupFromDisk()
  detectHardware(true)
  ensureNativeUiResolution()
  rt.warmupTimer = WARMUP_SEC
  logInfo(string.format(
    "NoHesi v4.8.0 perf engine loaded (profile=%s -> %s, adaptive=%s, target=%d FPS).",
    tostring(perfCfg.perfProfile),
    tostring(resolveProfile()),
    tostring(perfCfg.adaptiveFpsEnabled),
    perfCfg.targetFps or TARGET_FPS_DEFAULT
  ))
  if isInMission() then
    M.onMissionLoaded()
  end
end

function M.onExtensionUnloaded()
  rt.c1NightShadowSuppressed = false
  restoreClusterShadingFromBackup()
  if rt.hasModifiedGraphics or rt.boostTier > 0 then
    restoreGraphicsKeysInternal()
  end
  resetSceneBackup()
  rt.inMission = false
  rt.missionApplied = false
  logInfo("NoHesi v4.8.0 perf engine unloaded (scene & graphics restored).")
end

function M.onWorldReadyState(readyState)
  if readyState == 2 then
    M.onMissionLoaded()
  elseif readyState == 0 then
    M.onMissionUnloaded()
  end
end

return M
