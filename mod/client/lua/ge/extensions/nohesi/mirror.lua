-- NoHesi v6.4.0 - Triple 3D GPU Virtual Mirrors with Blind-Spot LEDs (BeamNG.drive v0.41 Client GE Lua)
-- Renders Center + Left Wing + Right Wing backward-facing RenderViews with strict at-most-1-mirror-per-frame
-- round-robin pacing (zero GpuCull 4-view pool stalls), zero mirror shadows/PostFX, tightened mirror LOD,
-- cached ~4 Hz main-view exposure sync, zero-GPU menu pause, non-destructive perf capping, and BSM LED strips.

local M = {}

local LOG_TAG = "nohesi_mirror"
local SETTINGS_PATH = "settings/nohesi_mirror.json"

local VIEW_NAME_CENTER = "nohesi_rear_mirror"
local VIEW_NAME_LEFT = "nohesi_left_mirror"
local VIEW_NAME_RIGHT = "nohesi_right_mirror"

local CENTER_PRESETS = {
  low = { w = 384, h = 108 },
  normal = { w = 512, h = 144 },
  high = { w = 640, h = 180 },
}

local SIDE_PRESETS = {
  low = { w = 192, h = 96 },
  normal = { w = 256, h = 128 },
  high = { w = 320, h = 160 },
}

local VALID_MODES = {
  triple = true,
  center = true,
  off = true,
}

local MODE_RANK = {
  off = 0,
  center = 1,
  triple = 2,
}

local QUALITY_RANK = {
  low = 0,
  normal = 1,
  high = 2,
}

local ACTIVE_MODES = {
  triple = true,
  center = true,
}

local MODE_CYCLE_NEXT = {
  triple = "center",
  center = "off",
  off = "triple",
}

local MODE_TOAST_LABELS = {
  triple = "RETROVISORES · 3 ESPELHOS",
  center = "RETROVISORES · SÓ CENTRAL",
  off = "RETROVISORES · DESLIGADO",
}

local VALID_POSITIONS = {
  top_center = true,
  top_left = true,
  top_right = true,
}

local POSITION_CENTER_X = {
  top_left = 18,
  top_center = 50,
  top_right = 82,
}

local SIZE_MULTIPLIERS = {
  compact = 0.85,
  normal = 1.00,
  large = 1.15,
}

local PAUSE_ROUTE_KEYWORDS = {
  "nohesios",
  "nohesioptions",
  "nohesimain",
  "nohesibigmap",
  "pause",
  "menu",
  "options",
  "radial",
  "photomode",
  "bigmap",
}

local FOV_MIN = 50
local FOV_MAX = 120
local SIDE_FOV_SCALE = 0.85
local SIDE_FOV_MIN = 48
local SIDE_FOV_MAX = 105
local NEAR_CLIP = 0.25
local LEGACY_DEFAULT_FAR_CLIP = 280.0
local FAR_CLIP_CENTER_DEFAULT = 160.0
local FAR_CLIP_SIDE_DEFAULT = 120.0
local FAR_CLIP_SIDE_MAX = 130.0
local FAR_CLIP_MIN = 80.0
local FAR_CLIP_MAX = 600.0
local EXPOSURE_SYNC_INTERVAL_SEC = 0.25
local EXPOSURE_OBJ_REFRESH_SEC = 5.0
local PACE_FRAME_WRAP = 12000000

local SIDE_YAW_RAD = math.rad(14.0)
local SIDE_YAW_COS = math.cos(SIDE_YAW_RAD)
local SIDE_YAW_SIN = math.sin(SIDE_YAW_RAD)

local BSM_MAX_DIST = 12.0
local BSM_DANGER_DIST = 4.5

-- Normalized screen percentage bounds (0..100% viewport) + 50%..200% scale:
-- Left wing mirror strictly limited to left half (2..48%), Right wing to right half (52..98%), Center full screen (2..98%).
local LAYOUT_VERSION = 5
local LAYOUT_BOUNDS = {
  left   = { minX = 2,  maxX = 48, minY = 2, maxY = 96, minScale = 0.50, maxScale = 2.00, defX = 8,  defY = 2  },
  center = { minX = 2,  maxX = 98, minY = 2, maxY = 96, minScale = 0.50, maxScale = 2.00, defX = 50, defY = 2  },
  right  = { minX = 52, maxX = 98, minY = 2, maxY = 96, minScale = 0.50, maxScale = 2.00, defX = 92, defY = 2  },
}

local DEFAULT_CFG = {
  mode = "triple",
  lastActiveMode = "triple",
  enabled = true,
  quality = "normal",
  size = "normal",
  fov = 80,
  position = "top_center",
  layout = {
    left = { x = 8, y = 2, scale = 1.0 },
    center = { x = 50, y = 2, scale = 1.0 },
    right = { x = 92, y = 2, scale = 1.0 },
  },
}

local cfg = {
  mode = DEFAULT_CFG.mode,
  lastActiveMode = DEFAULT_CFG.lastActiveMode,
  enabled = DEFAULT_CFG.enabled,
  quality = DEFAULT_CFG.quality,
  size = DEFAULT_CFG.size,
  fov = DEFAULT_CFG.fov,
  farClip = nil,
  farClipCustomized = false,
  position = DEFAULT_CFG.position,
  layout = {
    left = { x = 8, y = 2, scale = 1.0 },
    center = { x = 50, y = 2, scale = 1.0 },
    right = { x = 92, y = 2, scale = 1.0 },
  },
}

local views = {
  center = {
    name = VIEW_NAME_CENTER,
    windowId = "##NoHesiRearMirror",
    rv = nil,
    appliedQuality = nil,
    appliedFov = nil,
    appliedFarClip = nil,
    appliedShadows = nil,
    appliedPostEffects = nil,
    needsExposureSync = true,
    needsCameraSync = true,
    texObj = nil,
    texObjValid = false,
  },
  left = {
    name = VIEW_NAME_LEFT,
    windowId = "##NoHesiLeftMirror",
    rv = nil,
    appliedQuality = nil,
    appliedFov = nil,
    appliedFarClip = nil,
    appliedShadows = nil,
    appliedPostEffects = nil,
    needsExposureSync = true,
    needsCameraSync = true,
    texObj = nil,
    texObjValid = false,
  },
  right = {
    name = VIEW_NAME_RIGHT,
    windowId = "##NoHesiRightMirror",
    rv = nil,
    appliedQuality = nil,
    appliedFov = nil,
    appliedFarClip = nil,
    appliedShadows = nil,
    appliedPostEffects = nil,
    needsExposureSync = true,
    needsCameraSync = true,
    texObj = nil,
    texObjValid = false,
  },
}

-- Non-destructive session perf cap from nohesi_perf (never written to nohesi_mirror.json).
local perfCap = {
  active = false,
  maxMode = nil,
  maxQuality = nil,
  farClipM = nil,
  modeOverridden = false,
  qualityOverridden = false,
}

local exposureCache = {
  obj = nil,
  objRefreshAccum = 999.0,
  syncAccum = 999.0,
  valid = false,
  useManual = false,
  manualEV = 0,
  curExp = nil,
}

local imUtils = nil
local imUtilsTried = false
local pulseT = 0.0
local paceFrameIdx = 0

-- ============================================================================
-- Helpers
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

local function clamp(val, minVal, maxVal)
  if val < minVal then return minVal end
  if val > maxVal then return maxVal end
  return val
end

local function makeDefaultLayout()
  return {
    left = { x = LAYOUT_BOUNDS.left.defX, y = LAYOUT_BOUNDS.left.defY, scale = 1.0 },
    center = { x = LAYOUT_BOUNDS.center.defX, y = LAYOUT_BOUNDS.center.defY, scale = 1.0 },
    right = { x = LAYOUT_BOUNDS.right.defX, y = LAYOUT_BOUNDS.right.defY, scale = 1.0 },
  }
end

local function sanitizeSlotLayout(slotName, raw, fallback)
  local bounds = LAYOUT_BOUNDS[slotName]
  if not bounds then
    return { x = 50, y = 6, scale = 1.0 }
  end
  local base = fallback or { x = bounds.defX, y = bounds.defY, scale = 1.0 }
  local rx = (type(raw) == "table" and tonumber(raw.x)) or base.x or bounds.defX
  local ry = (type(raw) == "table" and tonumber(raw.y)) or base.y or bounds.defY
  local rs = (type(raw) == "table" and tonumber(raw.scale)) or base.scale or 1.0
  local x = math.floor(clamp(rx, bounds.minX, bounds.maxX) * 10 + 0.5) / 10
  local y = math.floor(clamp(ry, bounds.minY, bounds.maxY) * 10 + 0.5) / 10
  local s = math.floor(clamp(rs, bounds.minScale, bounds.maxScale) * 100 + 0.5) / 100
  return { x = x, y = y, scale = s }
end

local function sanitizeLayout(raw)
  local src = type(raw) == "table" and raw or {}
  return {
    left = sanitizeSlotLayout("left", src.left),
    center = sanitizeSlotLayout("center", src.center),
    right = sanitizeSlotLayout("right", src.right),
  }
end

local function cloneLayout(layout)
  return sanitizeLayout(layout)
end

local function getImUtils()
  if not imUtilsTried then
    imUtilsTried = true
    local ok, mod = pcall(require, "ui/imguiUtils")
    if ok and type(mod) == "table" then
      imUtils = mod
    end
  end
  return imUtils
end

local function getCenterPreset(quality)
  return CENTER_PRESETS[quality] or CENTER_PRESETS.normal
end

local function getSideFov(centerFov)
  return clamp((tonumber(centerFov) or DEFAULT_CFG.fov) * SIDE_FOV_SCALE, SIDE_FOV_MIN, SIDE_FOV_MAX)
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

local function isMenuOrPauseRoute()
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
  return false
end

local function isFreeCameraActive()
  if type(commands) == "table" and type(commands.isFreeCamera) == "function" then
    local ok, free = pcall(commands.isFreeCamera)
    if ok and free == true then
      return true
    end
  end
  return false
end

local function isSimPaused()
  if type(simTimeAuthority) == "table" and type(simTimeAuthority.getPause) == "function" then
    local ok, paused = pcall(simTimeAuthority.getPause)
    if ok and paused == true then
      return true
    end
  end
  return false
end

local function getEffectiveMode()
  local base = VALID_MODES[cfg.mode] and cfg.mode or DEFAULT_CFG.mode
  if perfCap.active and perfCap.maxMode ~= nil and not perfCap.modeOverridden then
    local baseRank = MODE_RANK[base] or 2
    local capRank = MODE_RANK[perfCap.maxMode] or 2
    if baseRank > capRank then
      return perfCap.maxMode
    end
  end
  return base
end

local function getEffectiveQuality()
  local base = CENTER_PRESETS[cfg.quality] and cfg.quality or DEFAULT_CFG.quality
  if perfCap.active and perfCap.maxQuality ~= nil and not perfCap.qualityOverridden then
    local baseRank = QUALITY_RANK[base] or 1
    local capRank = QUALITY_RANK[perfCap.maxQuality] or 1
    if baseRank > capRank then
      return perfCap.maxQuality
    end
  end
  return base
end

local function getBaseCenterFarClip()
  if cfg.farClipCustomized == true and type(cfg.farClip) == "number" and cfg.farClip > 0 then
    return clamp(cfg.farClip, FAR_CLIP_MIN, FAR_CLIP_MAX)
  end
  return FAR_CLIP_CENTER_DEFAULT
end

local function getEffectiveFarClip()
  local base = getBaseCenterFarClip()
  if perfCap.active and type(perfCap.farClipM) == "number" and perfCap.farClipM > 0 then
    return math.min(base, clamp(perfCap.farClipM, FAR_CLIP_MIN, FAR_CLIP_MAX))
  end
  return base
end

local function getEffectiveSideFarClip(centerFarClip)
  local centerClip = centerFarClip or getEffectiveFarClip()
  if cfg.farClipCustomized == true and type(cfg.farClip) == "number" and cfg.farClip > 0 then
    return math.min(centerClip, FAR_CLIP_SIDE_MAX)
  end
  return math.min(centerClip, FAR_CLIP_SIDE_DEFAULT)
end

local function isPerfCapActive()
  if not perfCap.active then
    return false
  end
  if perfCap.maxMode ~= nil and not perfCap.modeOverridden then
    return true
  end
  if perfCap.maxQuality ~= nil and not perfCap.qualityOverridden then
    return true
  end
  if type(perfCap.farClipM) == "number" and perfCap.farClipM > 0 and perfCap.farClipM < getBaseCenterFarClip() then
    return true
  end
  return false
end

local function getActivePlayerVehicle()
  if not be or type(be.getPlayerVehicle) ~= "function" then
    return nil
  end
  local ok, veh = pcall(be.getPlayerVehicle, be, 0)
  if not ok or not veh then
    return nil
  end
  if type(veh.getJBeamFilename) == "function" then
    local okJ, jbeam = pcall(veh.getJBeamFilename, veh)
    if okJ and tostring(jbeam or ""):lower() == "unicycle" then
      return nil
    end
  end
  return veh
end

local function readBlindSpotState()
  if type(extensions) == "table"
    and type(extensions.nohesi_main) == "table"
    and type(extensions.nohesi_main.getBlindSpot) == "function" then
    local ok, bs = pcall(extensions.nohesi_main.getBlindSpot)
    if ok and type(bs) == "table" then
      return bs
    end
  end
  return nil
end

local function isAnyViewActive()
  return (views.center.rv ~= nil) or (views.left.rv ~= nil) or (views.right.rv ~= nil)
end

-- ============================================================================
-- Settings Persistence
-- ============================================================================

local function persistSettings()
  if type(jsonWriteFile) ~= "function" then
    return false
  end
  local mode = VALID_MODES[cfg.mode] and cfg.mode or DEFAULT_CFG.mode
  local lastActive = ACTIVE_MODES[cfg.lastActiveMode] and cfg.lastActiveMode or DEFAULT_CFG.lastActiveMode
  local payload = {
    enabled = (mode ~= "off"),
    mode = mode,
    lastActiveMode = lastActive,
    quality = CENTER_PRESETS[cfg.quality] and cfg.quality or DEFAULT_CFG.quality,
    size = SIZE_MULTIPLIERS[cfg.size] and cfg.size or DEFAULT_CFG.size,
    fov = math.floor(clamp(tonumber(cfg.fov) or DEFAULT_CFG.fov, FOV_MIN, FOV_MAX) + 0.5),
    position = VALID_POSITIONS[cfg.position] and cfg.position or DEFAULT_CFG.position,
    layoutVersion = LAYOUT_VERSION,
    layout = cloneLayout(cfg.layout),
  }
  if cfg.farClipCustomized == true and tonumber(cfg.farClip) then
    payload.farClip = math.floor(clamp(tonumber(cfg.farClip), FAR_CLIP_MIN, FAR_CLIP_MAX) + 0.5)
    payload.farClipCustomized = true
  end
  local ok, err = pcall(jsonWriteFile, SETTINGS_PATH, payload, true)
  if not ok then
    logWarn("Failed to write " .. SETTINGS_PATH .. ": " .. tostring(err))
    return false
  end
  return true
end

local function loadSettings()
  cfg.mode = DEFAULT_CFG.mode
  cfg.lastActiveMode = DEFAULT_CFG.lastActiveMode
  cfg.enabled = DEFAULT_CFG.enabled
  cfg.quality = DEFAULT_CFG.quality
  cfg.size = DEFAULT_CFG.size
  cfg.fov = DEFAULT_CFG.fov
  cfg.farClip = nil
  cfg.farClipCustomized = false
  cfg.position = DEFAULT_CFG.position
  cfg.layout = makeDefaultLayout()

  if type(jsonReadFile) ~= "function" then
    return
  end
  local ok, loaded = pcall(jsonReadFile, SETTINGS_PATH)
  if ok and type(loaded) == "table" then
    if type(loaded.mode) == "string" then
      local m = loaded.mode:lower()
      if VALID_MODES[m] then
        cfg.mode = m
      end
    elseif type(loaded.enabled) == "boolean" then
      -- Backwards-compatible migration from v4.5.0 boolean-only settings
      cfg.mode = loaded.enabled and "triple" or "off"
    end

    if type(loaded.lastActiveMode) == "string" then
      local lam = loaded.lastActiveMode:lower()
      if ACTIVE_MODES[lam] then
        cfg.lastActiveMode = lam
      end
    elseif ACTIVE_MODES[cfg.mode] then
      cfg.lastActiveMode = cfg.mode
    end

    cfg.enabled = (cfg.mode ~= "off")

    if type(loaded.quality) == "string" then
      local q = loaded.quality:lower()
      if CENTER_PRESETS[q] then
        cfg.quality = q
      end
    end
    if type(loaded.size) == "string" then
      local s = loaded.size:lower()
      if SIZE_MULTIPLIERS[s] then
        cfg.size = s
      end
    end
    if tonumber(loaded.fov) then
      cfg.fov = math.floor(clamp(tonumber(loaded.fov), FOV_MIN, FOV_MAX) + 0.5)
    end
    if tonumber(loaded.farClip) then
      local rawFar = tonumber(loaded.farClip)
      -- Upgrade legacy 280m default smoothly to new 160m center / 120m side defaults unless explicitly customized.
      if loaded.farClipCustomized == true or (math.abs(rawFar - LEGACY_DEFAULT_FAR_CLIP) > 0.5 and math.abs(rawFar - FAR_CLIP_CENTER_DEFAULT) > 0.5) then
        cfg.farClip = math.floor(clamp(rawFar, FAR_CLIP_MIN, FAR_CLIP_MAX) + 0.5)
        cfg.farClipCustomized = true
      end
    end
    if type(loaded.position) == "string" then
      local p = loaded.position:lower()
      if VALID_POSITIONS[p] then
        cfg.position = p
      end
    end
    local loadedLayoutVer = tonumber(loaded.layoutVersion) or 0
    if type(loaded.layout) == "table" and loadedLayoutVer == LAYOUT_VERSION then
      cfg.layout = sanitizeLayout(loaded.layout)
    else
      -- One-time v4 -> v5 migration: reset oversized legacy scale/size configs to clean calibrated defaults.
      cfg.layout = makeDefaultLayout()
      cfg.size = DEFAULT_CFG.size
      cfg.position = DEFAULT_CFG.position
      logInfo(string.format(
        "Migrated mirror layout v%d -> v%d (reset size=normal, calibrated 1.0x layout).",
        loadedLayoutVer,
        LAYOUT_VERSION
      ))
      persistSettings()
    end
  end
end

-- ============================================================================
-- RenderView Lifecycle & Per-View GPU Optimization
-- ============================================================================

local function invalidateSlotTexCache(slot)
  if not slot then return end
  slot.texObj = nil
  slot.texObjValid = false
end

local function resetExposureCache()
  exposureCache.obj = nil
  exposureCache.objRefreshAccum = 999.0
  exposureCache.syncAccum = 999.0
  exposureCache.valid = false
  exposureCache.useManual = false
  exposureCache.manualEV = 0
  exposureCache.curExp = nil
end

local function destroyViewSlot(slot)
  if not slot then return end
  slot.appliedQuality = nil
  slot.appliedFov = nil
  slot.appliedFarClip = nil
  slot.appliedShadows = nil
  slot.appliedPostEffects = nil
  slot.needsExposureSync = true
  slot.needsCameraSync = true
  invalidateSlotTexCache(slot)
  if slot.rv then
    pcall(function()
      slot.rv.active = false
    end)
    if RenderViewManagerInstance and type(RenderViewManagerInstance.destroyView) == "function" then
      pcall(RenderViewManagerInstance.destroyView, RenderViewManagerInstance, slot.rv)
    end
    slot.rv = nil
  end
end

local function destroySideViews()
  destroyViewSlot(views.left)
  destroyViewSlot(views.right)
end

local function destroyAllViews()
  destroyViewSlot(views.center)
  destroyViewSlot(views.left)
  destroyViewSlot(views.right)
  paceFrameIdx = 0
  resetExposureCache()
end

local function applyRenderSettingsOverride(rv)
  if not rv then return end
  if RenderSettings and type(RenderSettings.getGlobals) == "function" then
    local okS, s = pcall(RenderSettings.getGlobals)
    if okS and s then
      pcall(function()
        s.meshDetailAdjust = 0.50
        s.groundCoverScale = 0
        s.vehicleMirrorsEnabled = false
        s.vehicleDynamicReflectionsEnabled = false
      end)
      pcall(function()
        if s.detailAdjust ~= nil then
          s.detailAdjust = 0.50
        end
      end)
      pcall(function()
        rv.settingsOverride = s
        rv.settingsOverrideEnabled = true
      end)
    end
  end
end

local function setViewActiveSafe(rv, isActive)
  if not rv then return end
  pcall(function()
    rv.active = (isActive == true)
  end)
end

local function ensureViewSlot(slot, presets, fov, quality, farClip)
  if not RenderViewManagerInstance or type(RenderViewManagerInstance.getOrCreateView) ~= "function" then
    return false
  end

  local preset = presets[quality] or presets.normal
  local newlyCreated = false
  local rv = slot.rv

  if not rv then
    local ok, created = pcall(RenderViewManagerInstance.getOrCreateView, RenderViewManagerInstance, slot.name)
    if not ok or not created then
      return false
    end
    rv = created
    newlyCreated = true
  end

  if newlyCreated then
    local okInit, errInit = pcall(function()
      rv.luaOwned = true
      rv.renderCubemap = false
      rv.renderEditorIcons = false
      rv.namedTexTargetColor = slot.name
    end)
    if not okInit then
      logWarn("RenderView init failed (" .. slot.name .. "): " .. tostring(errInit))
      if RenderViewManagerInstance and type(RenderViewManagerInstance.destroyView) == "function" then
        pcall(RenderViewManagerInstance.destroyView, RenderViewManagerInstance, rv)
      end
      return false
    end
    -- Start inactive until round-robin selects this slot so newly created triple views never spike >1 active view.
    pcall(function()
      rv.renderEditorGizmo = false
      rv.renderShadows = false
      rv.usePostEffects = false
      rv.active = false
    end)
    applyRenderSettingsOverride(rv)
    slot.appliedQuality = nil
    slot.appliedFov = nil
    slot.appliedFarClip = nil
    slot.appliedShadows = false
    slot.appliedPostEffects = false
    slot.needsExposureSync = true
    slot.needsCameraSync = true
    invalidateSlotTexCache(slot)
  end

  -- Rearview HUD mirrors must NEVER cast shadows or run full post-effects on any preset.
  if slot.appliedShadows ~= false then
    pcall(function()
      rv.renderShadows = false
    end)
    slot.appliedShadows = false
  end
  if slot.appliedPostEffects ~= false then
    pcall(function()
      rv.usePostEffects = false
    end)
    slot.appliedPostEffects = false
  end

  if slot.appliedQuality ~= quality or slot.appliedFov ~= fov or slot.appliedFarClip ~= farClip then
    local w, h = preset.w, preset.h
    local resized = (slot.appliedQuality ~= quality)
    local okCfg, errCfg = pcall(function()
      rv.resolution = Point2I(w, h)
      rv.viewPort = RectI(0, 0, w, h)
      rv.frustum = Frustum.construct(false, math.rad(fov), w / h, NEAR_CLIP, farClip)
      rv.fov = fov
    end)
    if not okCfg then
      logWarn("RenderView configure failed (" .. slot.name .. "): " .. tostring(errCfg))
      if newlyCreated then
        if RenderViewManagerInstance and type(RenderViewManagerInstance.destroyView) == "function" then
          pcall(RenderViewManagerInstance.destroyView, RenderViewManagerInstance, rv)
        end
      else
        destroyViewSlot(slot)
      end
      return false
    end
    slot.appliedQuality = quality
    slot.appliedFov = fov
    slot.appliedFarClip = farClip
    slot.needsCameraSync = true
    if resized then
      invalidateSlotTexCache(slot)
    end
  end

  slot.rv = rv
  return true
end

local function getCachedLocalExposureObject()
  if exposureCache.obj == nil or exposureCache.objRefreshAccum >= EXPOSURE_OBJ_REFRESH_SEC then
    exposureCache.objRefreshAccum = 0.0
    if scenetree and type(scenetree.findObject) == "function" then
      local ok, obj = pcall(scenetree.findObject, "PostEffectLocalExposureObject")
      exposureCache.obj = (ok and obj) and obj or nil
    else
      exposureCache.obj = nil
    end
  end
  return exposureCache.obj
end

local function readMainViewExposure()
  local localExposure = getCachedLocalExposureObject()
  local mainView = RenderViewManagerInstance and RenderViewManagerInstance.getView and RenderViewManagerInstance:getView("main") or nil

  if localExposure then
    local okAuto, autoExp, manualEV = pcall(function()
      return localExposure.autoExposure == true, localExposure.manualEV
    end)
    if okAuto then
      if not autoExp and manualEV ~= nil then
        return true, manualEV, nil
      end
      local exp = (mainView and mainView.currentExposure and mainView.currentExposure > 0) and mainView.currentExposure or nil
      return false, 0, exp
    else
      -- Cached SimObject became stale (e.g. level reload); clear so next refresh re-queries scenetree.
      exposureCache.obj = nil
      exposureCache.objRefreshAccum = EXPOSURE_OBJ_REFRESH_SEC
    end
  end

  local exp = (mainView and mainView.currentExposure and mainView.currentExposure > 0) and mainView.currentExposure or nil
  return false, 0, exp
end

local function applyExposureToView(rv, useManual, manualEV, curExp)
  if not rv then return end
  if useManual then
    rv.useManualEV = true
    rv.manualEV = manualEV
  else
    rv.useManualEV = false
    rv.manualEV = 0
    if curExp and curExp > 0 then
      rv.currentExposure = curExp
    end
  end
end

local function syncMainViewExposures(updateCenter, updateLeft, updateRight)
  if not (updateCenter or updateLeft or updateRight) then
    return
  end

  -- Throttle exposure reads from main view / scenetree to ~4 Hz; distribute cached value to each mirror on its turn.
  if (not exposureCache.valid) or (exposureCache.syncAccum >= EXPOSURE_SYNC_INTERVAL_SEC) then
    exposureCache.syncAccum = 0.0
    local okExp, useManual, manualEV, curExp = pcall(readMainViewExposure)
    if okExp then
      exposureCache.useManual = useManual == true
      exposureCache.manualEV = manualEV or 0
      exposureCache.curExp = curExp
      exposureCache.valid = true
      if views.center.rv then views.center.needsExposureSync = true end
      if views.left.rv then views.left.needsExposureSync = true end
      if views.right.rv then views.right.needsExposureSync = true end
    end
  end

  if not exposureCache.valid then
    return
  end

  if updateCenter and views.center.rv and views.center.needsExposureSync then
    pcall(applyExposureToView, views.center.rv, exposureCache.useManual, exposureCache.manualEV, exposureCache.curExp)
    views.center.needsExposureSync = false
  end
  if updateLeft and views.left.rv and views.left.needsExposureSync then
    pcall(applyExposureToView, views.left.rv, exposureCache.useManual, exposureCache.manualEV, exposureCache.curExp)
    views.left.needsExposureSync = false
  end
  if updateRight and views.right.rv and views.right.needsExposureSync then
    pcall(applyExposureToView, views.right.rv, exposureCache.useManual, exposureCache.manualEV, exposureCache.curExp)
    views.right.needsExposureSync = false
  end
end

local function setViewCameraMatrix(rv, camPos, lookDir, upVec)
  local rot = quatFromDir(lookDir, upVec)
  local mat = QuatF(rot.x, rot.y, rot.z, rot.w):getMatrix()
  mat:setPosition(camPos)
  rv.cameraMatrix = mat
end

local function updateCameraTransforms(veh, updateCenter, updateLeft, updateRight)
  if not (updateCenter or updateLeft or updateRight) then
    return true
  end
  if not veh then
    return false
  end

  local okPos, pos = pcall(veh.getPosition, veh)
  local okFwd, forward = pcall(veh.getDirectionVector, veh)
  local okUp, up = pcall(veh.getDirectionVectorUp, veh)
  if not (okPos and okFwd and okUp and pos and forward and up) then
    return false
  end

  local okMat, resMat = pcall(function()
    local fwdLen = forward:length()
    local upLen = up:length()
    if fwdLen < 1e-4 or upLen < 1e-4 then
      return false
    end

    local fwdN = forward / fwdLen
    local upN = up / upLen
    local backN = -fwdN

    -- Center roof-interior rearview mount
    if updateCenter and views.center.rv then
      local centerPos = pos + upN * 1.55 - fwdN * 0.45
      setViewCameraMatrix(views.center.rv, centerPos, backN, upN)
      views.center.needsCameraSync = false
    end

    -- Left & Right door wing mounts yawed 14 deg outward into adjacent blind-spot lanes
    if (updateLeft or updateRight) and (views.left.rv or views.right.rv) then
      local rightVec = fwdN:cross(upN)
      local rightLen = rightVec:length()
      if rightLen >= 1e-4 then
        local rightN = rightVec / rightLen
        local doorBase = pos + upN * 1.12 - fwdN * 0.15

        if updateLeft and views.left.rv then
          local leftPos = doorBase - rightN * 1.05
          local leftDir = backN * SIDE_YAW_COS - rightN * SIDE_YAW_SIN
          local lLen = leftDir:length()
          if lLen >= 1e-4 then
            leftDir = leftDir / lLen
          end
          setViewCameraMatrix(views.left.rv, leftPos, leftDir, upN)
          views.left.needsCameraSync = false
        end

        if updateRight and views.right.rv then
          local rightPos = doorBase + rightN * 1.05
          local rightDir = backN * SIDE_YAW_COS + rightN * SIDE_YAW_SIN
          local rLen = rightDir:length()
          if rLen >= 1e-4 then
            rightDir = rightDir / rLen
          end
          setViewCameraMatrix(views.right.rv, rightPos, rightDir, upN)
          views.right.needsCameraSync = false
        end
      end
    end

    return true
  end)

  if not okMat then
    logWarn("updateCameraTransforms failed: " .. tostring(resMat))
    return false
  end
  return resMat == true
end

-- ============================================================================
-- ImGui Mirror Overlay + Blind-Spot Warning LEDs
-- ============================================================================

local function resolveViewport(im)
  local vpX, vpY, vpW, vpH = 0, 0, 1920, 1080
  if type(im.GetMainViewport) == "function" then
    local okVp, vp = pcall(im.GetMainViewport)
    if okVp and vp and vp.Size and vp.Size.x > 0 and vp.Size.y > 0 then
      vpX = vp.Pos.x
      vpY = vp.Pos.y
      vpW = vp.Size.x
      vpH = vp.Size.y
      return vpX, vpY, vpW, vpH
    end
  end
  if type(im.GetIO) == "function" then
    local okIo, io = pcall(im.GetIO)
    if okIo and io and io.DisplaySize and io.DisplaySize.x > 0 and io.DisplaySize.y > 0 then
      vpW = io.DisplaySize.x
      vpH = io.DisplaySize.y
    end
  end
  return vpX, vpY, vpW, vpH
end

local function resolveViewTextureId(utils, slot)
  if not slot then
    return nil
  end

  -- Cache texObj per slot across steady driving frames; invalidated on view creation,
  -- resolution change, destruction, or invalid/nil ID fallback.
  local t = slot.texObj
  if not (type(t) == "table" and t.tex) then
    local okT, fetched = pcall(utils.texObj, "#" .. slot.name)
    if not (okT and type(fetched) == "table" and fetched.tex) then
      invalidateSlotTexCache(slot)
      return nil
    end

    local texSize = fetched.size
    if texSize == nil then
      local okSz, sz = pcall(function()
        return fetched.tex:getSize()
      end)
      if okSz then
        texSize = sz
      end
    end
    if texSize ~= nil then
      local okDim, texW, texH = pcall(function()
        return tonumber(texSize.x), tonumber(texSize.y)
      end)
      if okDim and texW ~= nil and texH ~= nil and (texW <= 0 or texH <= 0) then
        invalidateSlotTexCache(slot)
        return nil
      end
    end

    t = fetched
    slot.texObj = t
    slot.texObjValid = true
  end

  local okId, texId = pcall(t.tex.getID, t.tex)
  if not okId or not texId then
    invalidateSlotTexCache(slot)
    local okT2, fetched2 = pcall(utils.texObj, "#" .. slot.name)
    if okT2 and type(fetched2) == "table" and fetched2.tex then
      local okId2, texId2 = pcall(fetched2.tex.getID, fetched2.tex)
      if okId2 and texId2 then
        slot.texObj = fetched2
        slot.texObjValid = true
        return texId2
      end
    end
    return nil
  end
  return texId
end

local function drawBlindSpotLed(im, side, dist, posX, posY, winW, winH)
  if type(im.GetWindowDrawList) ~= "function"
    or type(im.GetColorU322) ~= "function"
    or type(im.ImDrawList_AddRectFilled) ~= "function" then
    return
  end

  local dl = im.GetWindowDrawList()
  if not dl then
    return
  end

  local r, g, b, alpha
  if dist <= BSM_DANGER_DIST then
    -- Pulsing racing crimson (#E11D48) for imminent blind-spot danger
    r = 225 / 255
    g = 29 / 255
    b = 72 / 255
    alpha = 0.72 + 0.28 * math.abs(math.sin(pulseT * 10.0))
  else
    -- Crisp amber (#F59E0B) for approaching vehicle in blind-spot zone
    r = 245 / 255
    g = 158 / 255
    b = 11 / 255
    alpha = 0.92
  end

  local ledCol = im.GetColorU322(im.ImVec4(r, g, b, alpha))
  local bgCol = im.GetColorU322(im.ImVec4(6 / 255, 8 / 255, 11 / 255, 0.76))
  local roundFlags = im.ImDrawFlags_RoundCornersAll or 0

  local x1, x2, triX
  if side == "left" then
    x1 = posX + 4
    x2 = posX + 9
    triX = posX + 13
  else
    x1 = posX + winW - 9
    x2 = posX + winW - 4
    triX = posX + winW - 23
  end

  local y1 = posY + 12
  local y2 = posY + winH - 12
  if y2 <= y1 + 4 then
    y1 = posY + 6
    y2 = posY + winH - 6
  end

  -- Dark backing slot behind the 5px LED strip for crisp contrast against bright sky/headlights
  im.ImDrawList_AddRectFilled(dl, im.ImVec2(x1 - 1, y1 - 1), im.ImVec2(x2 + 1, y2 + 1), bgCol, 3.0, roundFlags)
  -- Glowing 5px vertical LED strip along the outer edge of the mirror bezel
  im.ImDrawList_AddRectFilled(dl, im.ImVec2(x1, y1), im.ImVec2(x2, y2), ledCol, 2.5, roundFlags)

  -- Small outer corner warning triangle accent
  if type(im.ImDrawList_AddTriangleFilled) == "function" then
    local ty = posY + 12
    im.ImDrawList_AddTriangleFilled(
      dl,
      im.ImVec2(triX + 5, ty - 1),
      im.ImVec2(triX - 1, ty + 10),
      im.ImVec2(triX + 11, ty + 10),
      bgCol
    )
    im.ImDrawList_AddTriangleFilled(
      dl,
      im.ImVec2(triX + 5, ty),
      im.ImVec2(triX, ty + 9),
      im.ImVec2(triX + 10, ty + 9),
      ledCol
    )
  end
end

local function drawMirrorWindow(im, utils, flags, slot, posX, posY, dispW, dispH, pad, bsmSide, bsmDist)
  if not slot or not slot.rv then
    return
  end

  local texId = resolveViewTextureId(utils, slot)
  if not texId then
    return
  end

  local winW = dispW + pad * 2
  local winH = dispH + pad * 2

  local hasBsm = (bsmSide ~= nil) and (bsmDist ~= nil) and (bsmDist >= 0.0) and (bsmDist <= BSM_MAX_DIST)
  local borderCol
  if hasBsm and bsmDist <= BSM_DANGER_DIST then
    borderCol = im.ImVec4(225 / 255, 29 / 255, 72 / 255, 0.72)
  elseif hasBsm then
    borderCol = im.ImVec4(245 / 255, 158 / 255, 11 / 255, 0.52)
  else
    borderCol = im.ImVec4(255 / 255, 255 / 255, 255 / 255, 0.12)
  end

  im.SetNextWindowPos(im.ImVec2(posX, posY), im.Cond_Always)
  im.SetNextWindowSize(im.ImVec2(winW, winH), im.Cond_Always)

  im.PushStyleVar2(im.StyleVar_WindowPadding, im.ImVec2(pad, pad))
  im.PushStyleVar1(im.StyleVar_WindowBorderSize, 1.0)
  im.PushStyleVar1(im.StyleVar_WindowRounding, 10.0)
  -- Matte deep-carbon automotive housing (#06080B) with subtle gunmetal/BSM rim
  im.PushStyleColor2(im.Col_WindowBg, im.ImVec4(6 / 255, 8 / 255, 11 / 255, 0.96))
  im.PushStyleColor2(im.Col_Border, borderCol)

  local okBegin, opened = pcall(im.Begin, slot.windowId, nil, flags)
  if okBegin then
    if opened then
      -- Horizontally flipped UVs (1,0) -> (0,1) for authentic mirror reflection
      local okImg, errImg = pcall(im.Image, texId, im.ImVec2(dispW, dispH), im.ImVec2(1, 0), im.ImVec2(0, 1))
      if not okImg then
        invalidateSlotTexCache(slot)
        logWarn("im.Image failed (" .. slot.windowId .. "): " .. tostring(errImg))
      end
      if hasBsm then
        local okLed, errLed = pcall(drawBlindSpotLed, im, bsmSide, bsmDist, posX, posY, winW, winH)
        if not okLed then
          logWarn("drawBlindSpotLed failed (" .. slot.windowId .. "): " .. tostring(errLed))
        end
      end
    end
    pcall(im.End)
  end

  pcall(im.PopStyleColor, 2)
  pcall(im.PopStyleVar, 3)
end

local function drawMirrorOverlays(includeSides)
  local im = ui_imgui
  if type(im) ~= "table" then
    return
  end

  local utils = getImUtils()
  if not utils or type(utils.texObj) ~= "function" then
    return
  end

  local vpX, vpY, vpW, vpH = resolveViewport(im)
  local scale = clamp(vpH / 1080.0, 0.75, 1.0)
  local pad = 3

  local flags = bit.bor(
    im.WindowFlags_NoTitleBar,
    im.WindowFlags_NoResize,
    im.WindowFlags_NoMove,
    im.WindowFlags_NoScrollbar,
    im.WindowFlags_NoScrollWithMouse,
    im.WindowFlags_NoCollapse,
    im.WindowFlags_NoSavedSettings,
    im.WindowFlags_NoInputs,
    im.WindowFlags_NoNav,
    im.WindowFlags_NoFocusOnAppearing,
    im.WindowFlags_NoBringToFrontOnFocus,
    im.WindowFlags_NoDocking or 0
  )

  local sizeMult = SIZE_MULTIPLIERS[cfg.size] or 1.00

  local layout = cfg.layout or makeDefaultLayout()
  local centerLayout = layout.center or { x = 50, y = 2, scale = 1.0 }
  local edgePad = 10

  -- Center Mirror: free full-screen positioning (2..98% X, 2..96% Y) + 50%..200% scale,
  -- capped cleanly against viewport height/width so size * scale never blocks the screen.
  local maxCenterH = math.max(72, math.floor(vpH * 0.145 + 0.5))
  local maxCenterW = math.max(240, math.floor(vpW * 0.36 + 0.5))
  local baseDispH = math.min(90, math.floor(90 * scale * sizeMult + 0.5))
  local dispH = clamp(math.floor(baseDispH * (tonumber(centerLayout.scale) or 1.0) + 0.5), 36, maxCenterH)
  local dispW = clamp(math.floor(dispH * 4.35 + 0.5), 140, maxCenterW)
  dispH = math.max(36, math.min(maxCenterH, math.floor(dispW / 4.35 + 0.5)))
  local centerWinW = dispW + pad * 2
  local centerWinH = dispH + pad * 2

  local cMinX = vpX + edgePad
  local cMaxX = math.max(cMinX, vpX + vpW - centerWinW - edgePad)
  local cMinY = vpY + edgePad
  local cMaxY = math.max(cMinY, vpY + vpH - centerWinH - edgePad)
  local cRawX = vpX + math.floor((vpW * ((tonumber(centerLayout.x) or 50) / 100.0)) - (centerWinW * 0.5) + 0.5)
  local cTy = clamp(((tonumber(centerLayout.y) or 2) - 2.0) / 94.0, 0.0, 1.0)
  local centerX = clamp(cRawX, cMinX, cMaxX)
  local centerY = math.floor(cMinY + cTy * (cMaxY - cMinY) + 0.5)

  drawMirrorWindow(im, utils, flags, views.center, centerX, centerY, dispW, dispH, pad, nil, nil)

  -- Left & Right Wing Mirrors with Blind-Spot Warning LEDs (strictly clamped to their respective screen half!)
  if includeSides then
    local bs = readBlindSpotState()
    local leftDist = bs and tonumber(bs.leftDist) or -1
    local rightDist = bs and tonumber(bs.rightDist) or -1

    local maxSideH = math.max(72, math.floor(vpH * 0.165 + 0.5))
    local maxSideW = math.max(144, math.floor(vpW * 0.22 + 0.5))
    local baseSideH = math.min(120, math.floor(104 * scale * sizeMult + 0.5))
    local halfW = math.floor(vpW * 0.5)

    local leftLayout = layout.left or { x = 8, y = 2, scale = 1.0 }
    local leftH = clamp(math.floor(baseSideH * (tonumber(leftLayout.scale) or 1.0) + 0.5), 36, maxSideH)
    local leftW = math.min(maxSideW, math.floor(leftH * 2.0 + 0.5))
    leftH = math.max(36, math.min(maxSideH, math.floor(leftW * 0.5 + 0.5)))
    local leftWinW = leftW + pad * 2
    local leftWinH = leftH + pad * 2
    local leftMinX = vpX + edgePad
    local leftMaxX = math.max(leftMinX, vpX + halfW - leftWinW - 4)
    local leftMinY = vpY + edgePad
    local leftMaxY = math.max(leftMinY, vpY + vpH - leftWinH - edgePad)
    local lRawX = vpX + math.floor((vpW * ((tonumber(leftLayout.x) or 8) / 100.0)) - (leftWinW * 0.5) + 0.5)
    local lTy = clamp(((tonumber(leftLayout.y) or 2) - 2.0) / 94.0, 0.0, 1.0)
    local leftX = clamp(lRawX, leftMinX, leftMaxX)
    local leftY = math.floor(leftMinY + lTy * (leftMaxY - leftMinY) + 0.5)
    drawMirrorWindow(im, utils, flags, views.left, leftX, leftY, leftW, leftH, pad, "left", leftDist)

    local rightLayout = layout.right or { x = 92, y = 2, scale = 1.0 }
    local rightH = clamp(math.floor(baseSideH * (tonumber(rightLayout.scale) or 1.0) + 0.5), 36, maxSideH)
    local rightW = math.min(maxSideW, math.floor(rightH * 2.0 + 0.5))
    rightH = math.max(36, math.min(maxSideH, math.floor(rightW * 0.5 + 0.5)))
    local rightWinW = rightW + pad * 2
    local rightWinH = rightH + pad * 2
    local rightMinX = math.min(vpX + vpW - rightWinW - edgePad, vpX + halfW + 4)
    local rightMaxX = math.max(rightMinX, vpX + vpW - rightWinW - edgePad)
    local rightMinY = vpY + edgePad
    local rightMaxY = math.max(rightMinY, vpY + vpH - rightWinH - edgePad)
    local rRawX = vpX + math.floor((vpW * ((tonumber(rightLayout.x) or 92) / 100.0)) - (rightWinW * 0.5) + 0.5)
    local rTy = clamp(((tonumber(rightLayout.y) or 2) - 2.0) / 94.0, 0.0, 1.0)
    local rightX = clamp(rRawX, rightMinX, rightMaxX)
    local rightPosY = math.floor(rightMinY + rTy * (rightMaxY - rightMinY) + 0.5)
    drawMirrorWindow(im, utils, flags, views.right, rightX, rightPosY, rightW, rightH, pad, "right", rightDist)
  end
end

-- ============================================================================
-- Public API Contract (Shared Contract 1)
-- ============================================================================

function M.getState()
  local effMode = getEffectiveMode()
  local effQuality = getEffectiveQuality()
  local effFarClip = getEffectiveFarClip()
  local effSideFarClip = getEffectiveSideFarClip(effFarClip)
  local preset = getCenterPreset(effQuality)
  local capped = isPerfCapActive()
  return {
    enabled = (effMode ~= "off"),
    mode = effMode,
    savedMode = cfg.mode,
    quality = effQuality,
    savedQuality = cfg.quality,
    size = cfg.size,
    fov = cfg.fov,
    position = cfg.position,
    layout = cloneLayout(cfg.layout),
    width = preset.w,
    height = preset.h,
    farClip = effFarClip,
    sideFarClip = effSideFarClip,
    active = isAnyViewActive(),
    perfCapped = capped,
    perfCap = {
      active = perfCap.active == true,
      maxMode = perfCap.maxMode,
      maxQuality = perfCap.maxQuality,
      farClipM = perfCap.farClipM,
      modeOverridden = perfCap.modeOverridden == true,
      qualityOverridden = perfCap.qualityOverridden == true,
    },
  }
end

-- Non-destructive session perf cap from nohesi_perf (never overwrites saved nohesi_mirror.json).
-- Passing all nils lifts the cap and restores user preferences.
function M.applyPerfCap(maxMode, maxQuality, farClipM)
  if maxMode == nil and maxQuality == nil and farClipM == nil then
    perfCap.active = false
    perfCap.maxMode = nil
    perfCap.maxQuality = nil
    perfCap.farClipM = nil
    perfCap.modeOverridden = false
    perfCap.qualityOverridden = false
    logInfo("Cleared mirror session perf cap (restored user settings).")
    return M.getState()
  end

  local cleanMode = nil
  if type(maxMode) == "string" then
    local m = maxMode:lower()
    if VALID_MODES[m] then
      cleanMode = m
    end
  end

  local cleanQuality = nil
  if type(maxQuality) == "string" then
    local q = maxQuality:lower()
    if CENTER_PRESETS[q] then
      cleanQuality = q
    end
  end

  local cleanFarClip = nil
  if tonumber(farClipM) then
    cleanFarClip = clamp(tonumber(farClipM), FAR_CLIP_MIN, FAR_CLIP_MAX)
  end

  perfCap.active = true
  perfCap.maxMode = cleanMode
  perfCap.maxQuality = cleanQuality
  perfCap.farClipM = cleanFarClip

  local effMode = getEffectiveMode()
  if effMode == "off" then
    destroyAllViews()
  elseif effMode == "center" then
    destroySideViews()
  end

  logInfo(string.format(
    "Applied mirror session perf cap (maxMode=%s, maxQuality=%s, farClip=%s -> effMode=%s, effQuality=%s, effFarClip=%.0f)",
    tostring(cleanMode), tostring(cleanQuality), tostring(cleanFarClip),
    tostring(effMode), tostring(getEffectiveQuality()), getEffectiveFarClip()
  ))
  return M.getState()
end

function M.setMode(mode)
  local clean = tostring(mode or ""):lower()
  if not VALID_MODES[clean] then
    logWarn("Invalid mirror mode: " .. tostring(mode))
    return { ok = false, mode = getEffectiveMode(), enabled = (getEffectiveMode() ~= "off") }
  end

  cfg.mode = clean
  if ACTIVE_MODES[clean] then
    cfg.lastActiveMode = clean
  end
  cfg.enabled = (cfg.mode ~= "off")
  -- Respect manual user override for the rest of this session if a perf cap is active
  if perfCap.active then
    perfCap.modeOverridden = true
  end
  persistSettings()

  local effMode = getEffectiveMode()
  if effMode == "off" then
    destroyAllViews()
  elseif effMode == "center" then
    destroySideViews()
  end

  logInfo("Virtual mirrors mode=" .. cfg.mode .. " enabled=" .. tostring(cfg.enabled))
  return { ok = true, mode = effMode, enabled = (effMode ~= "off") }
end

function M.cycleMode()
  local curMode = getEffectiveMode()
  local nextMode = MODE_CYCLE_NEXT[curMode] or "triple"
  local res = M.setMode(nextMode)

  local label = MODE_TOAST_LABELS[res.mode or cfg.mode] or MODE_TOAST_LABELS.triple
  if type(extensions) == "table"
    and type(extensions.nohesi_main) == "table"
    and type(extensions.nohesi_main.notifyToast) == "function" then
    pcall(extensions.nohesi_main.notifyToast, label)
  end

  return res
end

function M.setEnabled(v)
  if v == true then
    local target = ACTIVE_MODES[cfg.lastActiveMode] and cfg.lastActiveMode or "triple"
    return M.setMode(target)
  end
  return M.setMode("off")
end

function M.setQuality(q)
  local clean = tostring(q or "normal"):lower()
  if not CENTER_PRESETS[clean] then
    clean = "normal"
  end
  cfg.quality = clean
  -- Respect manual user override for the rest of this session if a perf cap is active
  if perfCap.active then
    perfCap.qualityOverridden = true
  end
  persistSettings()
  logInfo("Virtual mirrors quality=" .. cfg.quality)
  return getEffectiveQuality()
end

function M.setSize(size)
  local clean = tostring(size or ""):lower()
  if not SIZE_MULTIPLIERS[clean] then
    logWarn("Invalid mirror size: " .. tostring(size))
    return { ok = false, size = cfg.size }
  end
  cfg.size = clean
  persistSettings()
  logInfo("Virtual mirrors size=" .. cfg.size)
  return { ok = true, size = cfg.size }
end

function M.setFov(f)
  local num = tonumber(f)
  if num then
    cfg.fov = math.floor(clamp(num, FOV_MIN, FOV_MAX) + 0.5)
    persistSettings()
    logInfo("Virtual mirrors fov=" .. tostring(cfg.fov))
  end
  return cfg.fov
end

function M.setFarClip(f)
  if f == nil or tonumber(f) == nil or tonumber(f) <= 0 then
    cfg.farClip = nil
    cfg.farClipCustomized = false
  else
    cfg.farClip = math.floor(clamp(tonumber(f), FAR_CLIP_MIN, FAR_CLIP_MAX) + 0.5)
    cfg.farClipCustomized = true
  end
  persistSettings()
  local effCenter = getEffectiveFarClip()
  logInfo(string.format("Virtual mirrors farClip=%.0f (side=%.0f)", effCenter, getEffectiveSideFarClip(effCenter)))
  return effCenter
end

function M.setPosition(p)
  local clean = tostring(p or "top_center"):lower()
  if not VALID_POSITIONS[clean] then
    clean = "top_center"
  end
  cfg.position = clean
  if type(cfg.layout) ~= "table" then
    cfg.layout = makeDefaultLayout()
  end
  local curCenter = cfg.layout.center or { x = LAYOUT_BOUNDS.center.defX, y = LAYOUT_BOUNDS.center.defY, scale = 1.0 }
  cfg.layout.center = sanitizeSlotLayout("center", {
    x = POSITION_CENTER_X[clean] or LAYOUT_BOUNDS.center.defX,
    y = curCenter.y,
    scale = curCenter.scale,
  }, curCenter)
  persistSettings()
  logInfo(string.format("Virtual mirrors position=%s (center.x=%.1f)", cfg.position, cfg.layout.center.x))
  return {
    ok = true,
    position = cfg.position,
    layout = cloneLayout(cfg.layout),
  }
end

function M.setMirrorLayout(slot, x, y, scale)
  local clean = tostring(slot or ""):lower()
  if not LAYOUT_BOUNDS[clean] then
    logWarn("Invalid mirror layout slot: " .. tostring(slot))
    return { ok = false, error = "invalid_slot", layout = cloneLayout(cfg.layout) }
  end
  if type(cfg.layout) ~= "table" then
    cfg.layout = makeDefaultLayout()
  end
  local cur = cfg.layout[clean] or { x = 0, y = 0, scale = 1.0 }
  cfg.layout[clean] = sanitizeSlotLayout(clean, {
    x = (x ~= nil) and x or cur.x,
    y = (y ~= nil) and y or cur.y,
    scale = (scale ~= nil) and scale or cur.scale,
  }, cur)
  persistSettings()
  return { ok = true, layout = cloneLayout(cfg.layout) }
end

function M.resetMirrorLayout()
  cfg.position = DEFAULT_CFG.position
  cfg.layout = makeDefaultLayout()
  persistSettings()
  return { ok = true, position = cfg.position, layout = cloneLayout(cfg.layout) }
end

function M.toggle()
  return M.setEnabled(getEffectiveMode() == "off")
end

-- ============================================================================
-- Lifecycle Hooks
-- ============================================================================

function M.onUpdate(dtReal, dtSim, dtRaw)
  local dt = tonumber(dtReal) or 0.016
  local clampedDt = (dt > 0 and dt < 0.25) and dt or 0.016
  if dt > 0 and dt < 0.25 then
    pulseT = pulseT + dt
    if pulseT > 6283.185 then
      pulseT = pulseT - 6283.185
    end
  end

  local effMode = getEffectiveMode()

  -- Destroy GPU RenderViews completely when off, out of mission, in menus/pause, freecam, or not driving -> 0% GPU cost
  if effMode == "off" or not isInMission() or isMenuOrPauseRoute() or isFreeCameraActive() or isSimPaused() then
    if isAnyViewActive() then
      destroyAllViews()
    end
    return
  end

  local veh = getActivePlayerVehicle()
  if not veh then
    if isAnyViewActive() then
      destroyAllViews()
    end
    return
  end

  exposureCache.syncAccum = exposureCache.syncAccum + clampedDt
  exposureCache.objRefreshAccum = exposureCache.objRefreshAccum + clampedDt

  local effQuality = getEffectiveQuality()
  local effCenterFarClip = getEffectiveFarClip()
  local effSideFarClip = getEffectiveSideFarClip(effCenterFarClip)
  local isLowOrPerfCapped = (effQuality == "low") or isPerfCapActive()

  local includeSides = (effMode == "triple")
  if not includeSides and (views.left.rv or views.right.rv) then
    destroySideViews()
  end

  local centerFov = clamp(tonumber(cfg.fov) or DEFAULT_CFG.fov, FOV_MIN, FOV_MAX)
  local centerOk = ensureViewSlot(views.center, CENTER_PRESETS, centerFov, effQuality, effCenterFarClip)

  local leftOk = false
  local rightOk = false
  if includeSides then
    local sideFov = getSideFov(centerFov)
    leftOk = ensureViewSlot(views.left, SIDE_PRESETS, sideFov, effQuality, effSideFarClip)
    rightOk = ensureViewSlot(views.right, SIDE_PRESETS, sideFov, effQuality, effSideFarClip)
  end

  if not (centerOk or leftOk or rightOk) then
    return
  end

  -- Strict at-most-1-mirror-active-per-frame round-robin pacing:
  -- Keeps total culled views <= 2 (Main + 1 mirror), eliminating BeamNG v0.41's 4-view GpuCull pool wrap stalls!
  local updateCenter = false
  local updateLeft = false
  local updateRight = false

  if includeSides then
    if isLowOrPerfCapped then
      -- 6-frame cycle: 0->center, 1->skip, 2->left, 3->center, 4->skip, 5->right
      local phase = paceFrameIdx % 6
      if phase == 0 or phase == 3 then
        updateCenter = centerOk
      elseif phase == 2 then
        updateLeft = leftOk
      elseif phase == 5 then
        updateRight = rightOk
      end
    else
      -- 4-frame cycle: 0->center, 1->left, 2->center, 3->right (55 Hz Center + 27.5 Hz Left/Right @ 110 FPS)
      local phase = paceFrameIdx % 4
      if phase == 0 or phase == 2 then
        updateCenter = centerOk
      elseif phase == 1 then
        updateLeft = leftOk
      else
        updateRight = rightOk
      end
    end
  else
    -- Single mirror mode ("center"): alternating frames (every 3rd frame when low / perf-capped)
    local stride = isLowOrPerfCapped and 3 or 2
    updateCenter = centerOk and ((paceFrameIdx % stride) == 0)
  end

  paceFrameIdx = (paceFrameIdx + 1) % PACE_FRAME_WRAP

  if views.center.rv then setViewActiveSafe(views.center.rv, updateCenter) end
  if views.left.rv then setViewActiveSafe(views.left.rv, updateLeft) end
  if views.right.rv then setViewActiveSafe(views.right.rv, updateRight) end

  if not updateCameraTransforms(veh, updateCenter, updateLeft, updateRight) then
    if views.center.rv then setViewActiveSafe(views.center.rv, false) end
    if views.left.rv then setViewActiveSafe(views.left.rv, false) end
    if views.right.rv then setViewActiveSafe(views.right.rv, false) end
    return
  end

  syncMainViewExposures(updateCenter, updateLeft, updateRight)

  drawMirrorOverlays(includeSides)
end

function M.onClientEndMission()
  destroyAllViews()
end

function M.onWorldReadyState(readyState)
  if readyState == 0 then
    destroyAllViews()
  elseif readyState == 2 then
    resetExposureCache()
  end
end

function M.onSerialize()
  destroyAllViews()
  return {
    mode = cfg.mode,
    lastActiveMode = cfg.lastActiveMode,
    quality = cfg.quality,
    size = cfg.size,
    fov = cfg.fov,
    position = cfg.position,
    layout = cloneLayout(cfg.layout),
  }
end

function M.onDeserialized()
  loadSettings()
end

function M.onExtensionLoaded()
  loadSettings()
  local effCenter = getEffectiveFarClip()
  logInfo(string.format(
    "NoHesi v6.4.0 triple virtual mirrors loaded (v%d, mode=%s, enabled=%s, quality=%s, size=%s, fov=%d, farClip=%.0f/%.0f, position=%s).",
    LAYOUT_VERSION,
    tostring(cfg.mode),
    tostring(cfg.enabled),
    tostring(cfg.quality),
    tostring(cfg.size),
    cfg.fov,
    effCenter,
    getEffectiveSideFarClip(effCenter),
    tostring(cfg.position)
  ))
end

function M.onExtensionUnloaded()
  destroyAllViews()
  logInfo("NoHesi v6.4.0 triple virtual mirrors unloaded.")
end

return M
