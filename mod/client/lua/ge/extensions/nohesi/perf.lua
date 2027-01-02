-- NoHesi v6.0.1 - Hardware-Aware Zero-Stall Performance Engine (BeamNG.drive v0.41 Client GE Lua)
-- Per-player ONLY: never pushes graphics settings to other players or the server.
-- Features:
--   * Automatic hardware & live VRAM detection (respects BeamNG v0.41's 5.50 GB D3D12 floor)
--   * 4 performance profiles: auto | quality | balanced_70 | ultra_fps (<=4.6 GB VRAM -> ultra_fps on DX11)
--   * Zero vanishing meshes/roads: NEVER sets GraphicMeshQuality="Lowest", NEVER touches mainView.settingsOverride,
--     and keeps Shutoko C1 visibleDistance >= 1800 m so giant TSStatic highway chunks never cull under the car
--   * Zero-stall runtime adaptive tiers: heavy graphics keys applied ONCE at mission start / menu (never bounced mid-drive)
--   * DX11 ultra_fps uses Basic Lighting ('Lowest') + FXAA Bilinear 72% render scale for 75-110+ FPS on GTX 1650
--   * Non-destructive virtual mirror perf cap & MP-aware dynamic traffic budgeting + lossless 1-click restoration

local M = {}

local LOG_TAG = "nohesi_perf"
local LOCAL_PERF_PATH = "settings/nohesi_local_perf.json"
local BACKUP_PATH = "settings/nohesi_perf_backup.json"
local SETTINGS_JSON_PATH = "settings/settings.json"

local EMA_ALPHA = 0.08
local WARMUP_SEC = 6.0
local TIER_COOLDOWN_SEC = 18.0
local DEESCALATE_COOLDOWN_SEC = 45.0
local RESTORE_GRACE_SEC = 20.0
local ESCALATE_TRIGGER_SEC = 6.0
local VRAM_EMERGENCY_TRIGGER_SEC = 3.0
local DEESCALATE_TRIGGER_SEC = 20.0
local VRAM_POLL_INTERVAL_SEC = 2.0
local C1_FOREST_GUARD_INTERVAL_SEC = 3.0
local CLUSTER_GUARD_INTERVAL_SEC = 5.0

local PAUSE_ROUTE_KEYWORDS = {
  "nohesios",
  "nohesioptions",
  "nohesimain",
  "nohesibigmap",
  "bigmap",
  "photomode",
  "pause",
  "menu",
  "options",
  "radial",
}

local TARGET_FPS_MIN = 30
local TARGET_FPS_MAX = 144
local TARGET_FPS_DEFAULT = 70

local VRAM_EMERGENCY_MB = 420
local VRAM_EMERGENCY_LOW_GPU_MB = 650
local VRAM_HEALTHY_MB = 700
local VRAM_HEALTHY_LOW_GPU_MB = 900

local VALID_PROFILES = {
  auto = true,
  quality = true,
  balanced_70 = true,
  ultra_fps = true,
}

-- Vulkan anti-crash shield: mutating these IN-MISSION destroys/recreates FSR3/DLSS Vulkan contexts
-- or triggers synchronous pipeline rebuilds that cause `vulkan: Failed to wait for fences` -> nvoglv64.dll crashes.
-- Allowed immediately in Main Menu (not isInMission()); staged to settings/settings.json when in-mission on Vulkan.
local VULKAN_BLOCKED_KEYS = {
  GraphicAntialiasType = true,
  GraphicUpscalingQuality = true,
  GraphicShadowsQuality = true,
  GraphicMeshQuality = true,
  GraphicTextureQuality = true,
  GraphicTerrainQuality = true,
  GraphicLightingQuality = true,
}

-- Verified BeamNG.drive v0.41 keys managed & backed up before first modification.
local MANAGED_KEYS = {
  "GraphicDynReflectionQuality",
  "GraphicDynMirrorsQuality",
  "GraphicCloudsQuality",
  "GraphicShadowsQuality",
  "GraphicMeshQuality",
  "GraphicTextureQuality",
  "GraphicTerrainQuality",
  "GraphicLightingQuality",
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
  "fpsLimitEnabled",
  "uiUpscaling",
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
  vramQueryValid = false,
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
  meshDetailAdjust = nil,
  tsDetailAdjust = nil,
  mainViewOverrideApplied = false,
}

local rt = {
  inMission = false,
  missionApplied = false,
  hasModifiedGraphics = false,
  boostTier = 0,
  emaFps = 0,
  tier1FpsTimer = 0,
  lowFpsTimer = 0,
  heavyFpsTimer = 0,
  extremeFpsTimer = 0,
  vramEmergencyTimer = 0,
  highFpsTimer = 0,
  tierCooldown = 0,
  warmupTimer = WARMUP_SEC,
  vramPollTimer = 0,
  c1ForestTimer = 0,
  clusterGuardTimer = 0,
  c1NightShadowSuppressed = false,
  pendingVulkanKeys = false,
  pendingVulkanPatch = nil,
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

local function getAdapterLower()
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
  return tostring(adapter or ""):lower()
end

local function isVulkanAdapter()
  local low = getAdapterLower()
  return (low:find("vulkan", 1, true) ~= nil) or (low == "vk")
end

local function isD3D12Adapter()
  local low = getAdapterLower()
  return (low:find("direct3d12", 1, true) ~= nil) or (low:find("d3d12", 1, true) ~= nil)
end

local function isLowVramGpu()
  return (hw.gpuMemoryMB or 0) > 0 and (hw.gpuMemoryMB or 0) <= 4600
end

local function sanitizeLocalMaxTraffic(n)
  local val = math.floor(tonumber(n) or 0)
  if val < 0 then
    return -1
  elseif val == 0 then
    return 0
  end
  return math.floor(clamp(val, 1, 24))
end

local function valuesEqual(a, b)
  if a == b then
    return true
  end
  if type(a) == "number" and type(b) == "number" and math.abs(a - b) < 1e-4 then
    return true
  end
  return false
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

local function safeSetSetting(key, val, allowMenuVulkan)
  if isVulkanAdapter() and VULKAN_BLOCKED_KEYS[key] then
    if isInMission() or allowMenuVulkan ~= true then
      return false
    end
  end
  if type(settings) ~= "table" or type(settings.setValue) ~= "function" then
    return false
  end
  local cur = safeGetSetting(key)
  if valuesEqual(cur, val) then
    return true
  end
  local ok, err = pcall(settings.setValue, key, val)
  if not ok then
    logWarn("settings.setValue(" .. tostring(key) .. ") failed: " .. tostring(err))
    return false
  end
  return true
end

local function applyMirrorPerfCap(maxMode, maxQuality, farClipM)
  local mirrorExt = (type(extensions) == "table" and type(extensions.nohesi_mirror) == "table")
    and extensions.nohesi_mirror or nil
  if mirrorExt and type(mirrorExt.applyPerfCap) == "function" then
    pcall(mirrorExt.applyPerfCap, maxMode, maxQuality, farClipM)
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
    hw.vramQueryValid = false
    return
  end
  local ok, info = pcall(Engine.Render.getMemoryInfo)
  if not ok or type(info) ~= "table" then
    hw.vramQueryValid = false
    return
  end
  if info.valid == false then
    hw.vramQueryValid = false
    hw.vramAvailableMB = 0
    return
  end

  local avail = tonumber(info.availableBytes)
  local budget = tonumber(info.budgetBytes)
  local dedicated = tonumber(info.dedicatedBytes)

  if avail ~= nil and avail >= 0 then
    hw.vramQueryValid = true
    hw.vramAvailableMB = math.floor((avail / (1024 * 1024)) + 0.5)
  else
    hw.vramQueryValid = false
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

  if gpuMem > 0 and gpuMem <= 4600 then
    hw.recommendedProfile = "ultra_fps"
    hw.recommendedTrafficCap = (cores > 0 and cores <= 6) and 3 or 4
  elseif (gpuMem > 0 and gpuMem <= 6500) or (ramGB > 0 and ramGB <= 12) then
    hw.recommendedProfile = "balanced_70"
    hw.recommendedTrafficCap = (cores > 0 and cores <= 6) and 5 or 7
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

local function canUseTemporalUpscaling(lightingOverride)
  if not (isVulkanAdapter() or isD3D12Adapter()) then
    return false
  end
  local lighting = lightingOverride or safeGetSetting("GraphicLightingQuality")
  return lighting ~= "Lowest"
end

local function isRenderViewUpscaleQueryReady()
  if not (RenderView and type(RenderView.isUpscaleModeAvailable) == "function") then
    return false
  end
  local ok, fxaaAvail = pcall(RenderView.isUpscaleModeAvailable, 8) -- UpscaleMode::FXAA = 8
  return ok and fxaaAvail == true
end

local function canUseDlss(lightingOverride)
  if not canUseTemporalUpscaling(lightingOverride) then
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

local function canUseFsr3(lightingOverride)
  if not canUseTemporalUpscaling(lightingOverride) then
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

local function selectPreferredUpscaler(lightingOverride)
  if canUseDlss(lightingOverride) then
    return "dlss"
  end
  if canUseFsr3(lightingOverride) then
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

  if changed or not hasValidBackup() or (backupData and backupData.version ~= 3) then
    backupData = {
      version = 3,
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
        perfCfg.localMaxTraffic = sanitizeLocalMaxTraffic(loaded.localMaxTraffic)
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
    meshDetailAdjust = nil,
    tsDetailAdjust = nil,
    mainViewOverrideApplied = false,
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

  if RenderSettings and type(RenderSettings.getGlobals) == "function" then
    local okR, rs = pcall(RenderSettings.getGlobals)
    if okR and rs and tonumber(rs.meshDetailAdjust) then
      sceneBackup.meshDetailAdjust = tonumber(rs.meshDetailAdjust)
    end
  elseif RenderSettings and tonumber(RenderSettings.meshDetailAdjust) then
    sceneBackup.meshDetailAdjust = tonumber(RenderSettings.meshDetailAdjust)
  end

  if TorqueScriptLua and type(TorqueScriptLua.getVar) == "function" then
    local okTs, tsVal = pcall(TorqueScriptLua.getVar, "$pref::TS::detailAdjust")
    if okTs and tsVal ~= nil and tostring(tsVal) ~= "" then
      sceneBackup.tsDetailAdjust = tostring(tsVal)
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

local function restoreMeshDetailAdjustFromBackup()
  -- Never leave settingsOverrideEnabled active on the "main" RenderView (BeamNG only uses it on secondary views).
  if RenderViewManagerInstance and type(RenderViewManagerInstance.getView) == "function" then
    local okV, mainView = pcall(RenderViewManagerInstance.getView, RenderViewManagerInstance, "main")
    if okV and mainView then
      pcall(function()
        if mainView.settingsOverrideEnabled == true then
          mainView.settingsOverrideEnabled = false
        end
      end)
    end
  end
  sceneBackup.mainViewOverrideApplied = false
end

local function applyClusterShadingOptimizations(levelTier)
  if ClusterShading == nil then
    return
  end
  local minScreen = 0.08
  if levelTier >= 4 then
    minScreen = 0.15
  elseif levelTier == 3 then
    minScreen = 0.12
  elseif levelTier == 2 then
    minScreen = 0.10
  end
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

local function applySceneOptimizations(levelTier, skipNightSuppression)
  if not isInMission() then
    if levelTier <= 0 then
      rt.c1NightShadowSuppressed = false
      restoreClusterShadingFromBackup()
      restoreMeshDetailAdjustFromBackup()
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
      restoreMeshDetailAdjustFromBackup()
    end
    rt.c1NightShadowSuppressed = false
    if skipNightSuppression ~= true and perfCfg.adaptiveFpsEnabled then
      applyC1NightShadowSuppression()
    end
    return
  end

  backupSceneState()
  rt.c1NightShadowSuppressed = false

  local onC1 = isShutokoC1()
  -- Shutoko C1 defaults to visibleDistance=4000m across 238k instances; cap progressively by tier.
  local visCap = onC1 and 2400 or 1800
  local fogMin = 0.0010
  if levelTier == 2 then
    visCap = onC1 and 1800 or 1500
    fogMin = 0.0012
  elseif levelTier == 3 then
    visCap = onC1 and 1300 or 1250
    fogMin = 0.0013
  elseif levelTier >= 4 then
    visCap = onC1 and 1200 or 1150
    fogMin = 0.0014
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

  -- Always keep mainView settingsOverride cleared (never touch mainView meshDetailAdjust!)
  restoreMeshDetailAdjustFromBackup()

  -- Shutoko C1 specific godray suppression (Forest_1 / hide_forest)
  if onC1 then
    setShutokoGodraysHidden(true)
  end

  -- Disable AI dynamic spotlight shadows & flares on ALL maps (0 ms instant C++ update)
  applyClusterShadingOptimizations(levelTier)
end

-- ============================================================================
-- Vulkan Staging & Tier Graphics Applicators
-- ============================================================================

local function stageVulkanKeysToSettingsJson(patch)
  if type(patch) ~= "table" or next(patch) == nil then
    return false
  end
  if type(jsonReadFile) ~= "function" or type(jsonWriteFile) ~= "function" then
    return false
  end

  local disk = nil
  local fileExists = false
  if FS and type(FS.fileExists) == "function" then
    local okEx, ex = pcall(FS.fileExists, FS, SETTINGS_JSON_PATH)
    fileExists = okEx and ex == true
  end

  local okRead, parsed = pcall(jsonReadFile, SETTINGS_JSON_PATH)
  if okRead and type(parsed) == "table" then
    disk = parsed
  elseif not fileExists then
    disk = {}
  else
    logWarn("Refusing to overwrite unreadable " .. SETTINGS_JSON_PATH .. " while staging Vulkan keys.")
    return false
  end

  -- Merge ONLY the staged keys, preserving every unrelated BeamNG setting.
  local count = 0
  for k, v in pairs(patch) do
    disk[k] = v
    count = count + 1
  end

  local okWrite, errWrite = pcall(jsonWriteFile, SETTINGS_JSON_PATH, disk, true)
  if not okWrite then
    logWarn("Failed to stage Vulkan keys into " .. SETTINGS_JSON_PATH .. ": " .. tostring(errWrite))
    return false
  end
  logInfo("Staged " .. tostring(count) .. " Vulkan-protected graphics keys into " .. SETTINGS_JSON_PATH .. " for next launch.")
  return true
end

local function buildProfileVulkanKeys(resolved)
  local patch = {}
  local isDx11 = (not isVulkanAdapter()) and (not isD3D12Adapter())
  if resolved == "ultra_fps" then
    local lighting = isDx11 and "Lowest" or "Low"
    local aaMode = isDx11 and "fxaa" or selectPreferredUpscaler(lighting)
    patch.GraphicLightingQuality = lighting
    patch.GraphicTextureQuality = "Lowest"
    patch.GraphicTerrainQuality = "Lowest"
    -- NEVER use GraphicMeshQuality="Lowest" (0.50): culls car body panels & Shutoko road chunks!
    patch.GraphicMeshQuality = "Low"
    patch.GraphicShadowsQuality = "Disabled"
    patch.GraphicAntialiasType = aaMode
    if aaMode == "dlss" or aaMode == "fsr3" then
      patch.GraphicUpscalingQuality = 0.588
      patch.GraphicUpscalingSharpness = 0.35
    elseif isDx11 then
      -- BeamNG v0.41 FXAA uses UpscaleMode::Bilinear so 0.72 scales 3D render cleanly on DX11 + Basic Lighting
      patch.GraphicUpscalingQuality = 0.72
    end
  elseif resolved == "balanced_70" then
    local lighting = "Low"
    local aaMode = isDx11 and "fxaa" or selectPreferredUpscaler(lighting)
    patch.GraphicLightingQuality = lighting
    patch.GraphicTextureQuality = "Low"
    patch.GraphicTerrainQuality = "Low"
    patch.GraphicMeshQuality = "Low"
    patch.GraphicShadowsQuality = isDx11 and "Disabled" or "Lowest"
    patch.GraphicAntialiasType = aaMode
    if aaMode == "dlss" or aaMode == "fsr3" then
      patch.GraphicUpscalingQuality = 0.75
      patch.GraphicUpscalingSharpness = 0.35
    elseif isDx11 then
      patch.GraphicUpscalingQuality = 0.80
    end
  elseif resolved == "quality" then
    if not hasValidBackup() then
      loadBackupFromDisk()
    end
    if hasValidBackup() then
      for key, _ in pairs(VULKAN_BLOCKED_KEYS) do
        if backupData.keys[key] ~= nil then
          patch[key] = backupData.keys[key]
        end
      end
      if backupData.keys.GraphicUpscalingSharpness ~= nil then
        patch.GraphicUpscalingSharpness = backupData.keys.GraphicUpscalingSharpness
      end
    end
  end
  return patch
end

local function doesPatchDifferFromLive(patch)
  if type(patch) ~= "table" then
    return false
  end
  for k, desired in pairs(patch) do
    local cur = safeGetSetting(k)
    if not valuesEqual(cur, desired) then
      return true
    end
  end
  return false
end

local function applyProfileHeavyKeys(resolved, allowMenuVulkan)
  ensureBackup()
  local patch = buildProfileVulkanKeys(resolved)
  if next(patch) == nil then
    rt.pendingVulkanKeys = false
    rt.pendingVulkanPatch = nil
    return false
  end

  if isVulkanAdapter() and isInMission() then
    if doesPatchDifferFromLive(patch) then
      if stageVulkanKeysToSettingsJson(patch) then
        rt.pendingVulkanKeys = true
        rt.pendingVulkanPatch = patch
        return true
      end
    else
      rt.pendingVulkanKeys = false
      rt.pendingVulkanPatch = nil
    end
    return false
  end

  -- Safe immediate apply: either Main Menu (not isInMission()) or non-Vulkan (DX12/DX11).
  local allowMenu = (allowMenuVulkan == true) and (not isInMission())
  local orderedKeys = {
    "GraphicLightingQuality",
    "GraphicTextureQuality",
    "GraphicTerrainQuality",
    "GraphicMeshQuality",
    "GraphicShadowsQuality",
    "GraphicAntialiasType",
    "GraphicUpscalingQuality",
    "GraphicUpscalingSharpness",
  }
  for i = 1, #orderedKeys do
    local k = orderedKeys[i]
    if patch[k] ~= nil then
      safeSetSetting(k, patch[k], allowMenu)
    end
  end
  rt.pendingVulkanKeys = false
  rt.pendingVulkanPatch = nil
  return false
end

local function applyUiUpscalingForContext(levelTier, resolved)
  local lowVram = isLowVramGpu()
  if resolved == "ultra_fps" or (levelTier and levelTier >= 3) or (lowVram and resolved ~= "quality") then
    ensureBackup()
    safeSetSetting("uiUpscaling", 720)
  elseif resolved == "balanced_70" and not lowVram then
    ensureBackup()
    safeSetSetting("uiUpscaling", 0)
  end
end

local function applyMirrorCapForTier(levelTier, resolved)
  -- On 4 GB VRAM or ultra_fps (or Tier 4 emergency): disable 3D mirror RenderViews by default (+10-18 FPS!)
  -- Non-destructive: player can still press Alt+M or turn on Center Mirror manually in HUD & Espelhos.
  if levelTier >= 4 or resolved == "ultra_fps" or (isLowVramGpu() and resolved ~= "quality") then
    applyMirrorPerfCap("off", "low", 100)
  elseif levelTier >= 3 then
    applyMirrorPerfCap("center", "low", 110)
  elseif levelTier == 2 then
    -- Keep triple mirrors if user enabled them, cap resolution to normal + 120m farClip + 6-frame low cadence.
    applyMirrorPerfCap(nil, "normal", 120)
  elseif levelTier == 1 then
    -- Gentle Tier 1 cap: preserve user's triple mode & resolution, tighten farClip to 140m + 6-frame low cadence.
    applyMirrorPerfCap(nil, nil, 140)
  else
    applyMirrorPerfCap(nil, nil, nil)
  end
end

local function applyBaseBalancedSettings(allowMenuVulkan, shadowsVal, meshVal)
  ensureBackup()
  if isInMission() then
    -- Capture original ClusterShading before GraphicClusteredQuality="Lowest" modifies it
    backupSceneState()
  end
  rt.hasModifiedGraphics = true

  local allowMenu = (allowMenuVulkan == true) and (not isInMission())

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
  if (not isVulkanAdapter()) or allowMenu then
    if shadowsVal ~= nil then
      safeSetSetting("GraphicShadowsQuality", shadowsVal, allowMenu)
    end
    -- Hard floor: NEVER allow GraphicMeshQuality="Lowest" (0.50); heal stale "Lowest" back up to "Low" (0.75)
    local targetMesh = meshVal
    if targetMesh == "Lowest" then
      targetMesh = "Low"
    end
    if targetMesh ~= nil then
      safeSetSetting("GraphicMeshQuality", targetMesh, allowMenu)
    elseif safeGetSetting("GraphicMeshQuality") == "Lowest" then
      safeSetSetting("GraphicMeshQuality", "Low", allowMenu)
    end
  end
  safeSetSetting("SkipGenerateLicencePlate", true)
  safeSetSetting("trafficSimpleVehicles", true)
  safeSetSetting("trafficEnableSwitching", false)
  safeSetSetting("enableSeatOccupants", false)
  safeSetSetting("vsync", false)
  safeSetSetting("fpsLimitEnabled", false)
end

-- Applied ONLY once when a profile is explicitly initialized/switched — NEVER bounced between
-- adaptive tiers during gameplay (avoids Vulkan GPU drain / FSR 3 recreation VRAM leak).
local function applyUpscalingForProfile(resolvedProfile, allowMenuVulkan)
  local allowMenu = (allowMenuVulkan == true) and (not isInMission())
  if isVulkanAdapter() and not allowMenu then
    logInfo("Vulkan adapter detected in-mission: skipping runtime upscaler/AA mutation (anti-fence-crash shield).")
    return
  end
  ensureBackup()
  rt.hasModifiedGraphics = true

  local isDx11 = (not isVulkanAdapter()) and (not isD3D12Adapter())
  local aaMode = isDx11 and "fxaa" or selectPreferredUpscaler()
  local scale
  if isDx11 then
    scale = (resolvedProfile == "ultra_fps") and 0.72 or 0.80
  else
    scale = (resolvedProfile == "ultra_fps") and 0.588 or 0.75
  end
  safeSetSetting("GraphicAntialias", 4, allowMenu)
  safeSetSetting("GraphicAntialiasType", aaMode, allowMenu)
  if aaMode == "dlss" or aaMode == "fsr3" then
    safeSetSetting("GraphicUpscalingQuality", scale, allowMenu)
    safeSetSetting("GraphicUpscalingSharpness", 0.35, allowMenu)
  elseif isDx11 then
    safeSetSetting("GraphicUpscalingQuality", scale, allowMenu)
  end
  logInfo(string.format("Locked profile upscaling (profile=%s, AA=%s, scale=%.3f, dx11=%s, menu=%s)",
    tostring(resolvedProfile), tostring(aaMode), scale, tostring(isDx11), tostring(allowMenu)))
end

local function applyTier0(resolved)
  -- Keep Shutoko C1 baseline scene optimizations active while adaptiveFpsEnabled is on (restored when disabled/unloaded).
  if isInMission() and perfCfg.adaptiveFpsEnabled and isShutokoC1() then
    applySceneOptimizations(1)
  else
    applySceneOptimizations(0)
  end
  applyMirrorCapForTier(0, resolved)

  rt.boostTier = 0
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0
end

local function applyTier1(showToast, isInitialApply)
  local resolved = resolveProfile()
  if isInitialApply == true then
    local isDx11 = (not isVulkanAdapter()) and (not isD3D12Adapter())
    applyBaseBalancedSettings(false, isDx11 and "Disabled" or "Lowest", "Low")
    applyUiUpscalingForContext(1, resolved)
  end
  -- Zero-stall scene & mirror updates (never mutates heavy Graphic* settings mid-drive!)
  applySceneOptimizations(1)
  applyMirrorCapForTier(1, resolved)

  rt.boostTier = 1
  rt.tierCooldown = TIER_COOLDOWN_SEC
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0

  logInfo(string.format("Applied Boost Tier 1 (initial=%s, profile=%s, vis=%d, minLight=0.08, mirror=140m/paced, EMA=%.1f, target=%d, C1=%s)",
    tostring(isInitialApply == true), resolved, isShutokoC1() and 2400 or 1800, rt.emaFps, perfCfg.targetFps, tostring(isShutokoC1())))
  if showToast then
    showUiMessage("[NoHesi Boost N1] Otimização equilibrada ativa", 4, "nohesi_perf", "info")
  end
end

local function applyTier2(showToast, isInitialApply)
  local resolved = resolveProfile()
  if isInitialApply == true then
    applyBaseBalancedSettings(false, "Disabled", "Low")
    applyUiUpscalingForContext(2, resolved)
  end
  -- Zero-stall runtime step: ClusterShading + tighter visibleDistance + gentle mirror cap without touching Graphic* keys
  applySceneOptimizations(2)
  applyMirrorCapForTier(2, resolved)

  rt.boostTier = 2
  rt.tierCooldown = TIER_COOLDOWN_SEC
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0

  logInfo(string.format("Applied Boost Tier 2 (zero-stall, vis=%d, minLight=0.10, mirror=normal/120m, EMA=%.1f, target=%d)",
    isShutokoC1() and 1800 or 1500, rt.emaFps, perfCfg.targetFps))
  if showToast then
    showUiMessage("[NoHesi Boost N2] Otimização adaptativa ativa", 4, "nohesi_perf", "info")
  end
end

local function applyTier3(isUltraBaseline, showToast, isInitialApply)
  local resolved = resolveProfile()
  if isInitialApply == true then
    local isDx11 = (not isVulkanAdapter()) and (not isD3D12Adapter())
    applyBaseBalancedSettings(false, "Disabled", "Low")
    if isUltraBaseline and isDx11 then
      safeSetSetting("GraphicLightingQuality", "Lowest")
    end
    if isUltraBaseline or isLowVramGpu() then
      safeSetSetting("GraphicAnisotropic", 0)
      safeSetSetting("GraphicMaxDecalCount", 150)
    end
    applyUiUpscalingForContext(3, resolved)
  end

  -- Zero-stall runtime step: tighter visibleDistance, ClusterShading & non-destructive mirror cap
  applySceneOptimizations(3)
  applyMirrorCapForTier(3, resolved)

  rt.boostTier = 3
  rt.tierCooldown = TIER_COOLDOWN_SEC
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0

  logInfo(string.format("Applied Boost Tier 3 (initial=%s, ultraBaseline=%s, mesh=Low, vis=%d, minLight=0.12, mirror=%s, EMA=%.1f, VRAM=%d MB)",
    tostring(isInitialApply == true), tostring(isUltraBaseline), isShutokoC1() and 1300 or 1250,
    (resolved == "ultra_fps" or isLowVramGpu()) and "off" or "center/low/110", rt.emaFps, hw.vramAvailableMB))
  if showToast then
    local msg = isUltraBaseline
      and "[NoHesi Ultra FPS] Modo máxima fluidez ativo"
      or "[NoHesi Boost N3] Modo fluidez extra ativo"
    showUiMessage(msg, 4, "nohesi_perf", "info")
  end
end

local function applyTier4(showToast)
  local resolved = resolveProfile()
  -- Zero-stall emergency step: NEVER mutates GraphicMeshQuality/Shadows/Decals/mainView.settingsOverride mid-drive!
  applySceneOptimizations(4)
  applyMirrorCapForTier(4, resolved)

  rt.boostTier = 4
  rt.tierCooldown = TIER_COOLDOWN_SEC
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  rt.clusterGuardTimer = 0

  logInfo(string.format("Applied Boost Tier 4 (zero-stall, vis=%d, minLight=0.15, mirror=off, trafficCap=2, EMA=%.1f, VRAM=%d MB)",
    isShutokoC1() and 1200 or 1150, rt.emaFps, hw.vramAvailableMB))
  if showToast then
    showUiMessage("[NoHesi Boost N4] Modo emergência FPS/VRAM ativo", 4, "nohesi_perf", "warning")
  end
end

local function restoreGraphicsKeysInternal(allowMenuVulkan, skipNightSuppression)
  if not hasValidBackup() then
    loadBackupFromDisk()
  end

  local allowMenu = (allowMenuVulkan == true) and (not isInMission())
  local restoredCount = 0
  if hasValidBackup() then
    local vulkan = isVulkanAdapter()
    for i = 1, #MANAGED_KEYS do
      local key = MANAGED_KEYS[i]
      local origVal = backupData.keys[key]
      if origVal ~= nil and (not (vulkan and VULKAN_BLOCKED_KEYS[key]) or allowMenu) then
        if safeSetSetting(key, origVal, allowMenu) then
          restoredCount = restoredCount + 1
        end
      end
    end
  end

  applySceneOptimizations(0, skipNightSuppression == true)
  applyMirrorPerfCap(nil, nil, nil)
  rt.boostTier = 0
  rt.hasModifiedGraphics = false
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  return restoredCount
end

local function applyResolvedProfile(showToast, explicitSwitch)
  local resolved = resolveProfile()
  local inMissionNow = isInMission()
  local restartRequired = false

  if resolved == "quality" then
    if rt.hasModifiedGraphics or (explicitSwitch == true) then
      restoreGraphicsKeysInternal(not inMissionNow, not perfCfg.adaptiveFpsEnabled)
    else
      applySceneOptimizations(0, not perfCfg.adaptiveFpsEnabled)
      applyMirrorPerfCap(nil, nil, nil)
      rt.boostTier = 0
    end
    -- Even on 8 GB+ / RTX GPUs (auto -> quality), apply Shutoko C1 zero-stall scene optimizations
    -- on mission load whenever adaptiveFpsEnabled is on (caps visibleDistance<=2400, hides 7k Forest_1 godrays,
    -- suppresses 10.5k clustered light flares/shadows) while keeping crisp user graphics & 4-frame mirrors!
    if inMissionNow and perfCfg.adaptiveFpsEnabled and isShutokoC1() then
      applySceneOptimizations(1)
      logInfo("Applied Shutoko C1 scene baseline on mission load (vis<=2400, Forest_1 hidden, ClusterShading flares/shadows off).")
    end
    if explicitSwitch == true then
      restartRequired = applyProfileHeavyKeys("quality", not inMissionNow)
    end
    if not inMissionNow and type(settings) == "table" and type(settings.save) == "function" then
      pcall(settings.save)
    end
    if showToast then
      showUiMessage("[NoHesi] Perfil Qualidade ativo (gráficos originais)", 4, "nohesi_perf", "info")
    end
    return restartRequired
  end

  if not inMissionNow then
    -- Main Menu immediate application (safe for Vulkan-blocked keys too!)
    ensureBackup()
    applyBaseBalancedSettings(true)
    restartRequired = applyProfileHeavyKeys(resolved, true)
    if resolved == "ultra_fps" then
      safeSetSetting("GraphicAnisotropic", 0)
      safeSetSetting("GraphicMaxDecalCount", 150)
      applyUiUpscalingForContext(3, resolved)
      applyMirrorCapForTier(3, resolved)
    else
      applyUiUpscalingForContext(1, resolved)
      applyMirrorCapForTier(1, resolved)
    end
    if type(settings) == "table" and type(settings.save) == "function" then
      pcall(settings.save)
    end
    -- Persisted intentionally from Main Menu; do not revert on exit unless mission-scoped.
    rt.hasModifiedGraphics = false
    if showToast then
      local msg = (resolved == "ultra_fps")
        and "[NoHesi Ultra FPS] Perfil aplicado no menu principal"
        or "[NoHesi 70+ FPS] Perfil aplicado no menu principal"
      showUiMessage(msg, 4, "nohesi_perf", "info")
    end
    return restartRequired
  end

  if explicitSwitch == true then
    restartRequired = applyProfileHeavyKeys(resolved, false)
  end

  if resolved == "balanced_70" then
    applyUpscalingForProfile("balanced_70", false)
    applyTier1(showToast, true)
  elseif resolved == "ultra_fps" then
    applyUpscalingForProfile("ultra_fps", false)
    applyTier3(true, showToast, true)
  end

  if restartRequired and showToast then
    showUiMessage("[NoHesi Vulkan] Definições gráficas gravadas — reinicia 1x para ativar.", 6, "nohesi_perf", "warning")
  end
  return restartRequired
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
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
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
  applyResolvedProfile(false, false)
end

function M.onMissionUnloaded()
  -- Restore engine-global ClusterShading, meshDetailAdjust, & C1 scene state BEFORE clearing sceneBackup so nothing leaks
  rt.c1NightShadowSuppressed = false
  if sceneBackup.captured then
    applySceneOptimizations(0, true)
  else
    restoreClusterShadingFromBackup()
    restoreMeshDetailAdjustFromBackup()
  end
  applyMirrorPerfCap(nil, nil, nil)
  if rt.hasModifiedGraphics then
    restoreGraphicsKeysInternal(false, true)
  else
    rt.boostTier = 0
  end
  -- Preserve any Vulkan keys staged during mission for next launch after restore touches live settings
  if type(rt.pendingVulkanPatch) == "table" and next(rt.pendingVulkanPatch) ~= nil then
    stageVulkanKeysToSettingsJson(rt.pendingVulkanPatch)
  end

  rt.inMission = false
  rt.missionApplied = false
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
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
  --   * All-map ClusterShading shadow/flare guard (~5s) so C1 mainlevel.lua / engine never re-enables local shadows
  --   * Applies on Tier 1+ AND on Shutoko C1 baseline when adaptiveFpsEnabled is on (even on 8 GB+ RTX GPUs!)
  if rt.inMission then
    local c1BaselineActive = (rt.boostTier == 0 and perfCfg.adaptiveFpsEnabled and isShutokoC1())
    if rt.boostTier >= 1 or c1BaselineActive then
      local guardTier = math.max(1, rt.boostTier)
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
        applyClusterShadingOptimizations(guardTier)
      end
    elseif isShutokoC1() and perfCfg.adaptiveFpsEnabled then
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

  -- Run Adaptive FPS whenever adaptiveFpsEnabled is true (including auto -> quality on 8 GB+ RTX GPUs!).
  -- Only short-circuit when adaptiveFpsEnabled is explicitly disabled.
  if not perfCfg.adaptiveFpsEnabled then
    rt.tier1FpsTimer = 0
    rt.lowFpsTimer = 0
    rt.heavyFpsTimer = 0
    rt.extremeFpsTimer = 0
    rt.vramEmergencyTimer = 0
    rt.highFpsTimer = 0
    return
  end

  local resolved = resolveProfile()
  local baseTier = (resolved == "ultra_fps") and 3 or ((resolved == "balanced_70") and 1 or 0)
  local target = clamp(tonumber(perfCfg.targetFps) or TARGET_FPS_DEFAULT, TARGET_FPS_MIN, TARGET_FPS_MAX)

  -- Clean target-relative thresholds with strictly ordered sane floors (no broken 52 FPS hard ceiling!).
  -- Example at target=120: tier1=108, tier2=94, tier3=78, tier4=60.
  local tier1Thresh = math.max(math.min(45, target - 3), math.floor(target * 0.90 + 0.5))
  local tier2Thresh = math.max(math.min(38, tier1Thresh - 3), math.floor(target * 0.78 + 0.5))
  local tier3Thresh = math.max(math.min(32, tier2Thresh - 3), math.floor(target * 0.65 + 0.5))
  local tier4Thresh = math.max(math.min(25, tier3Thresh - 3), math.floor(target * 0.50 + 0.5))

  local lowVram = isLowVramGpu()
  local vramEmergThresh = lowVram and VRAM_EMERGENCY_LOW_GPU_MB or VRAM_EMERGENCY_MB
  local vramHealthyThresh = lowVram and VRAM_HEALTHY_LOW_GPU_MB or VRAM_HEALTHY_MB
  local vramEmergency = (hw.vramQueryValid == true and hw.vramAvailableMB < vramEmergThresh)
  local vramHealthy = (hw.vramQueryValid ~= true) or (hw.vramAvailableMB > vramHealthyThresh)

  -- Escalation: Tier 0 -> Tier 1 -> Tier 2 -> Tier 3 -> Tier 4 (including above ultra_fps baseTier = 3!)
  if rt.boostTier == 3 then
    if vramEmergency then
      rt.vramEmergencyTimer = rt.vramEmergencyTimer + dtReal
    else
      rt.vramEmergencyTimer = math.max(0, rt.vramEmergencyTimer - dtReal * 2.0)
    end

    if rt.emaFps < tier4Thresh then
      rt.extremeFpsTimer = rt.extremeFpsTimer + dtReal
    else
      rt.extremeFpsTimer = math.max(0, rt.extremeFpsTimer - dtReal * 2.0)
    end

    if rt.tierCooldown <= 0 and (rt.extremeFpsTimer >= ESCALATE_TRIGGER_SEC or rt.vramEmergencyTimer >= VRAM_EMERGENCY_TRIGGER_SEC) then
      applyTier4(true)
      return
    end
  elseif rt.boostTier < 3 then
    rt.extremeFpsTimer = 0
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

  if rt.boostTier < 1 then
    if rt.emaFps < tier1Thresh then
      rt.tier1FpsTimer = rt.tier1FpsTimer + dtReal
    else
      rt.tier1FpsTimer = math.max(0, rt.tier1FpsTimer - dtReal * 2.0)
    end

    if rt.tierCooldown <= 0 and rt.tier1FpsTimer >= ESCALATE_TRIGGER_SEC then
      applyTier1(true, false)
      return
    end
  end

  -- Smooth target-relative De-Escalation back down to profile baseline (0 for quality, 1 for balanced_70, 3 for ultra_fps)
  if rt.boostTier > baseTier then
    local deescFps = target + 8
    if rt.boostTier >= 4 then
      deescFps = math.max(tier4Thresh + 12, math.floor(target * 0.72 + 0.5))
    elseif rt.boostTier == 3 then
      deescFps = math.max(tier3Thresh + 10, math.floor(target * 0.84 + 0.5))
    elseif rt.boostTier == 2 then
      deescFps = math.max(tier2Thresh + 8, math.floor(target * 0.94 + 0.5))
    elseif rt.boostTier == 1 then
      deescFps = math.max(tier1Thresh + 6, target + 2)
    end

    if rt.emaFps > deescFps and vramHealthy then
      rt.highFpsTimer = rt.highFpsTimer + dtReal
      if rt.tierCooldown <= 0 and rt.highFpsTimer >= DEESCALATE_TRIGGER_SEC then
        local nextTier = math.max(baseTier, rt.boostTier - 1)
        if nextTier >= 3 then
          applyTier3(resolved == "ultra_fps", false)
        elseif nextTier == 2 then
          applyTier2(false)
        elseif nextTier == 1 then
          applyTier1(false, false)
        else
          applyTier0(resolved)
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
  local inMissionNow = isInMission()
  local restoredCount = restoreGraphicsKeysInternal(not inMissionNow, true)
  rt.pendingVulkanKeys = false
  rt.pendingVulkanPatch = nil
  if isVulkanAdapter() and inMissionNow then
    local patch = buildProfileVulkanKeys("quality")
    if doesPatchDifferFromLive(patch) then
      stageVulkanKeysToSettingsJson(patch)
      rt.pendingVulkanKeys = true
      rt.pendingVulkanPatch = patch
    end
  elseif not inMissionNow and type(settings) == "table" and type(settings.save) == "function" then
    pcall(settings.save)
  end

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
  -- Re-enable Auto-FPS Adaptativo whenever switching to auto / balanced_70 / ultra_fps
  if clean == "auto" or clean == "balanced_70" or clean == "ultra_fps" then
    perfCfg.adaptiveFpsEnabled = true
  end
  persistLocalPerf()

  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0

  local restartRequired = applyResolvedProfile(true, true)
  local resolved = resolveProfile()
  logInfo(string.format(
    "Performance profile set to '%s' (resolved='%s', adaptive=%s, restartRequired=%s).",
    clean, resolved, tostring(perfCfg.adaptiveFpsEnabled), tostring(restartRequired)
  ))
  return {
    ok = true,
    profile = clean,
    resolvedProfile = resolved,
    restartRequired = restartRequired == true,
    pendingVulkanKeys = (rt.pendingVulkanKeys == true),
  }
end

function M.setTargetFps(fps)
  if tonumber(fps) then
    perfCfg.targetFps = math.floor(clamp(tonumber(fps), TARGET_FPS_MIN, TARGET_FPS_MAX))
    rt.tier1FpsTimer = 0
    rt.lowFpsTimer = 0
    rt.heavyFpsTimer = 0
    rt.extremeFpsTimer = 0
    rt.highFpsTimer = 0
    persistLocalPerf()
    logInfo("Target FPS set to " .. tostring(perfCfg.targetFps))
  end
  return perfCfg.targetFps
end

function M.setAdaptive(enabled)
  perfCfg.adaptiveFpsEnabled = (enabled == true)
  rt.tier1FpsTimer = 0
  rt.lowFpsTimer = 0
  rt.heavyFpsTimer = 0
  rt.extremeFpsTimer = 0
  rt.vramEmergencyTimer = 0
  rt.highFpsTimer = 0
  persistLocalPerf()
  if rt.inMission and resolveProfile() == "quality" then
    if perfCfg.adaptiveFpsEnabled then
      if rt.boostTier == 0 and isShutokoC1() then
        applySceneOptimizations(1)
      end
    else
      applySceneOptimizations(0, true)
      applyMirrorPerfCap(nil, nil, nil)
      rt.boostTier = 0
    end
  end
  logInfo("Adaptive FPS set to " .. tostring(perfCfg.adaptiveFpsEnabled))
  return perfCfg.adaptiveFpsEnabled
end

function M.setLocalMaxTraffic(n)
  perfCfg.localMaxTraffic = sanitizeLocalMaxTraffic(n)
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

function M.getEffectiveTrafficCap(requestedCount, remoteMpCount)
  local userCap = math.floor(tonumber(perfCfg.localMaxTraffic) or 0)
  local hasReq = (requestedCount ~= nil and tonumber(requestedCount) ~= nil)
  local req = hasReq and math.floor(tonumber(requestedCount)) or nil
  local remote = math.max(0, math.floor(tonumber(remoteMpCount) or 0))

  -- -1 = explicitly Off (0 AI cars)
  if userCap < 0 then
    return 0
  end
  if hasReq and req <= 0 then
    return 0
  end
  if userCap > 0 then
    return hasReq and math.min(req, userCap) or userCap
  end

  local resolved = resolveProfile()
  local lowVram = isLowVramGpu()
  local lowCores = (hw.cpuCores > 0 and hw.cpuCores <= 6)
  local cap = 0

  if rt.boostTier >= 4 then
    cap = 2
  elseif resolved == "ultra_fps" or rt.boostTier >= 3 then
    cap = (lowVram and lowCores) and 3 or 4
  elseif resolved == "balanced_70" then
    if rt.boostTier >= 2 then
      cap = (lowCores or lowVram) and 5 or 6
    elseif lowCores or lowVram then
      cap = 5
    else
      cap = 7
    end
  end

  -- On <=4600 MB VRAM or ultra_fps (or Tier >= 3) in Auto mode, subtract remote MP cars down to floor 2
  if remote > 0 and (lowVram or resolved == "ultra_fps" or rt.boostTier >= 3) then
    if cap > 0 then
      cap = math.max(2, cap - remote)
    elseif hasReq then
      return math.min(req, math.max(2, req - remote))
    end
  end

  if hasReq then
    if cap > 0 then
      return math.min(req, cap)
    end
    return req
  end
  return cap
end

function M.getEffectiveTrafficCount(serverCount, remoteMpCount)
  local base = math.floor(tonumber(serverCount) or 12)
  if base <= 0 then
    return 0
  end
  return M.getEffectiveTrafficCap(base, remoteMpCount)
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
  if rt.boostTier >= 4 then
    return 0.85
  elseif rt.boostTier == 3 then
    return 0.88
  elseif rt.boostTier == 2 then
    return 0.92
  elseif rt.boostTier == 1 then
    return 0.96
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
    pendingVulkanKeys = rt.pendingVulkanKeys == true,
    restartRequired = rt.pendingVulkanKeys == true,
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
      vramQueryValid = hw.vramQueryValid == true,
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
  rt.warmupTimer = WARMUP_SEC
  logInfo(string.format(
    "NoHesi v6.0.1 perf engine loaded (profile=%s -> %s, adaptive=%s, target=%d FPS).",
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
  if sceneBackup.captured then
    applySceneOptimizations(0, true)
  else
    restoreClusterShadingFromBackup()
    restoreMeshDetailAdjustFromBackup()
  end
  applyMirrorPerfCap(nil, nil, nil)
  if rt.hasModifiedGraphics then
    restoreGraphicsKeysInternal(false, true)
  else
    rt.boostTier = 0
  end
  if type(rt.pendingVulkanPatch) == "table" and next(rt.pendingVulkanPatch) ~= nil then
    stageVulkanKeysToSettingsJson(rt.pendingVulkanPatch)
  end
  resetSceneBackup()
  rt.inMission = false
  rt.missionApplied = false
  logInfo("NoHesi v6.0.1 perf engine unloaded (scene & graphics restored).")
end

function M.onWorldReadyState(readyState)
  if readyState == 2 then
    M.onMissionLoaded()
  elseif readyState == 0 then
    M.onMissionUnloaded()
  end
end

return M
