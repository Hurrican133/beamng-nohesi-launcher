-- NoHesi v4.5.0 - Real 3D GPU Virtual Rearview Mirror (BeamNG.drive v0.41 Client GE Lua)
-- Renders a backward-facing RenderView with synced main-view exposure
-- directly into a frameless, non-interactive ImGui overlay with horizontal mirror flip.

local M = {}

local LOG_TAG = "nohesi_mirror"
local SETTINGS_PATH = "settings/nohesi_mirror.json"
local RENDER_VIEW_NAME = "nohesi_rear_mirror"

local QUALITY_PRESETS = {
  low = { w = 384, h = 108 },
  normal = { w = 512, h = 144 },
  high = { w = 640, h = 180 },
}

local VALID_POSITIONS = {
  top_center = true,
  top_left = true,
  top_right = true,
}

local PAUSE_ROUTE_KEYWORDS = {
  "nohesios",
  "nohesioptions",
  "nohesimain",
  "pause",
  "menu",
  "options",
  "radial",
  "photomode",
  "bigmap",
}

local FOV_MIN = 50
local FOV_MAX = 120
local NEAR_CLIP = 0.25
local FAR_CLIP = 900.0

local DEFAULT_CFG = {
  enabled = true,
  quality = "normal",
  fov = 80,
  position = "top_center",
}

local cfg = {
  enabled = DEFAULT_CFG.enabled,
  quality = DEFAULT_CFG.quality,
  fov = DEFAULT_CFG.fov,
  position = DEFAULT_CFG.position,
}

local renderView = nil
local appliedQuality = nil
local appliedFov = nil
local imUtils = nil
local imUtilsTried = false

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

local function getPreset(quality)
  return QUALITY_PRESETS[quality] or QUALITY_PRESETS.normal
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

-- ============================================================================
-- Settings Persistence
-- ============================================================================

local function persistSettings()
  if type(jsonWriteFile) ~= "function" then
    return false
  end
  local payload = {
    enabled = cfg.enabled == true,
    quality = QUALITY_PRESETS[cfg.quality] and cfg.quality or DEFAULT_CFG.quality,
    fov = math.floor(clamp(tonumber(cfg.fov) or DEFAULT_CFG.fov, FOV_MIN, FOV_MAX) + 0.5),
    position = VALID_POSITIONS[cfg.position] and cfg.position or DEFAULT_CFG.position,
  }
  local ok, err = pcall(jsonWriteFile, SETTINGS_PATH, payload, true)
  if not ok then
    logWarn("Failed to write " .. SETTINGS_PATH .. ": " .. tostring(err))
    return false
  end
  return true
end

local function loadSettings()
  cfg.enabled = DEFAULT_CFG.enabled
  cfg.quality = DEFAULT_CFG.quality
  cfg.fov = DEFAULT_CFG.fov
  cfg.position = DEFAULT_CFG.position

  if type(jsonReadFile) ~= "function" then
    return
  end
  local ok, loaded = pcall(jsonReadFile, SETTINGS_PATH)
  if ok and type(loaded) == "table" then
    if type(loaded.enabled) == "boolean" then
      cfg.enabled = loaded.enabled
    end
    if type(loaded.quality) == "string" then
      local q = loaded.quality:lower()
      if QUALITY_PRESETS[q] then
        cfg.quality = q
      end
    end
    if tonumber(loaded.fov) then
      cfg.fov = math.floor(clamp(tonumber(loaded.fov), FOV_MIN, FOV_MAX) + 0.5)
    end
    if type(loaded.position) == "string" then
      local p = loaded.position:lower()
      if VALID_POSITIONS[p] then
        cfg.position = p
      end
    end
  end
end

-- ============================================================================
-- RenderView Lifecycle
-- ============================================================================

local function destroyRenderView()
  appliedQuality = nil
  appliedFov = nil
  if renderView then
    if RenderViewManagerInstance and type(RenderViewManagerInstance.destroyView) == "function" then
      pcall(RenderViewManagerInstance.destroyView, RenderViewManagerInstance, renderView)
    end
    renderView = nil
  end
end

local function ensureRenderView()
  if not RenderViewManagerInstance or type(RenderViewManagerInstance.getOrCreateView) ~= "function" then
    return false
  end

  local preset = getPreset(cfg.quality)
  local fov = clamp(tonumber(cfg.fov) or DEFAULT_CFG.fov, FOV_MIN, FOV_MAX)

  local newlyCreated = false
  local rv = renderView
  if not rv then
    local ok, created = pcall(RenderViewManagerInstance.getOrCreateView, RenderViewManagerInstance, RENDER_VIEW_NAME)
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
      rv.namedTexTargetColor = RENDER_VIEW_NAME
    end)
    if not okInit then
      logWarn("RenderView init failed: " .. tostring(errInit))
      if RenderViewManagerInstance and type(RenderViewManagerInstance.destroyView) == "function" then
        pcall(RenderViewManagerInstance.destroyView, RenderViewManagerInstance, rv)
      end
      return false
    end
    appliedQuality = nil
    appliedFov = nil
  end

  if appliedQuality ~= cfg.quality or appliedFov ~= fov then
    local w, h = preset.w, preset.h
    local okCfg, errCfg = pcall(function()
      rv.resolution = Point2I(w, h)
      rv.viewPort = RectI(0, 0, w, h)
      rv.frustum = Frustum.construct(false, math.rad(fov), w / h, NEAR_CLIP, FAR_CLIP)
      rv.fov = fov
    end)
    if not okCfg then
      logWarn("RenderView configure failed: " .. tostring(errCfg))
      if newlyCreated then
        if RenderViewManagerInstance and type(RenderViewManagerInstance.destroyView) == "function" then
          pcall(RenderViewManagerInstance.destroyView, RenderViewManagerInstance, rv)
        end
      else
        destroyRenderView()
      end
      return false
    end
    appliedQuality = cfg.quality
    appliedFov = fov
  end

  renderView = rv
  return true
end

local function syncMainViewExposure(rv)
  if not rv then return end
  local localExposure = scenetree and scenetree.findObject and scenetree.findObject("PostEffectLocalExposureObject") or nil
  local mainView = RenderViewManagerInstance and RenderViewManagerInstance.getView and RenderViewManagerInstance:getView("main") or nil
  if localExposure then
    local autoExp = localExposure.autoExposure == true
    if not autoExp and localExposure.manualEV ~= nil then
      rv.useManualEV = true
      rv.manualEV = localExposure.manualEV
    else
      rv.useManualEV = false
      rv.manualEV = 0
      if mainView and mainView.currentExposure and mainView.currentExposure > 0 then
        rv.currentExposure = mainView.currentExposure
      end
    end
  elseif mainView and mainView.currentExposure and mainView.currentExposure > 0 then
    rv.useManualEV = false
    rv.currentExposure = mainView.currentExposure
  end
end

local function updateCameraTransform(veh)
  if not renderView or not veh then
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
    local camPos = pos + upN * 1.55 - fwdN * 0.45
    local rot = quatFromDir(-fwdN, upN)
    local mat = QuatF(rot.x, rot.y, rot.z, rot.w):getMatrix()
    mat:setPosition(camPos)
    renderView.cameraMatrix = mat
    return true
  end)

  if not okMat then
    logWarn("updateCameraTransform failed: " .. tostring(resMat))
    return false
  end
  return resMat == true
end

-- ============================================================================
-- ImGui Mirror Overlay
-- ============================================================================

local function drawMirrorOverlay()
  local im = ui_imgui
  if type(im) ~= "table" then
    return
  end

  local utils = getImUtils()
  if not utils or type(utils.texObj) ~= "function" then
    return
  end

  -- Resolve freshly per frame (BeamNG viewDemo.lua / camPathEditor.lua:2412 O(1) lookup)
  -- so we never pin a NULL/stale FFI ImTextureHandler before allocation or after FSR3/DLSS switches.
  local okT, t = pcall(utils.texObj, "#" .. RENDER_VIEW_NAME)
  if not (okT and type(t) == "table" and t.tex) then
    return
  end

  local texSize = t.size
  if texSize == nil then
    local okSz, sz = pcall(function()
      return t.tex:getSize()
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
      return
    end
  end

  local okId, texId = pcall(t.tex.getID, t.tex)
  if not okId or not texId or texId == nil then
    return
  end

  local vpX, vpY, vpW, vpH = 0, 0, 1920, 1080
  if type(im.GetMainViewport) == "function" then
    local okVp, vp = pcall(im.GetMainViewport)
    if okVp and vp and vp.Size and vp.Size.x > 0 and vp.Size.y > 0 then
      vpX = vp.Pos.x
      vpY = vp.Pos.y
      vpW = vp.Size.x
      vpH = vp.Size.y
    end
  elseif type(im.GetIO) == "function" then
    local okIo, io = pcall(im.GetIO)
    if okIo and io and io.DisplaySize and io.DisplaySize.x > 0 and io.DisplaySize.y > 0 then
      vpW = io.DisplaySize.x
      vpH = io.DisplaySize.y
    end
  end

  -- Cap dispH <= 90px and keep posY = vpY + 8 with pad = 3 so posY + winH <= vpY + 104,
  -- cleanly above NoHesiHUD (top: 108px) on 1080p, 1440p, and 4K.
  local scale = clamp(vpH / 1080.0, 0.75, 1.0)
  local dispH = math.min(90, math.floor(90 * scale + 0.5))
  local dispW = math.floor(dispH * 4.35 + 0.5)
  local pad = 3
  local winW = dispW + pad * 2
  local winH = dispH + pad * 2

  local posX, posY
  if cfg.position == "top_left" then
    posX = vpX + math.floor(20 * scale + 0.5)
    posY = vpY + 8
  elseif cfg.position == "top_right" then
    posX = vpX + vpW - winW - math.floor(20 * scale + 0.5)
    posY = vpY + 8
  else
    -- top_center: positioned cleanly above NoHesiHUD (top: 108px)
    posX = vpX + math.floor((vpW - winW) * 0.5 + 0.5)
    posY = vpY + 8
  end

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

  im.SetNextWindowPos(im.ImVec2(posX, posY), im.Cond_Always)
  im.SetNextWindowSize(im.ImVec2(winW, winH), im.Cond_Always)

  im.PushStyleVar2(im.StyleVar_WindowPadding, im.ImVec2(pad, pad))
  im.PushStyleVar1(im.StyleVar_WindowBorderSize, 1.0)
  im.PushStyleVar1(im.StyleVar_WindowRounding, 10.0)
  -- Matte deep-carbon automotive housing (#06080B) with ultra-subtle dark gunmetal rim
  im.PushStyleColor2(im.Col_WindowBg, im.ImVec4(6 / 255, 8 / 255, 11 / 255, 0.96))
  im.PushStyleColor2(im.Col_Border, im.ImVec4(255 / 255, 255 / 255, 255 / 255, 0.12))

  local okBegin, opened = pcall(im.Begin, "##NoHesiRearMirror", nil, flags)
  if okBegin then
    if opened then
      -- Horizontally flipped UVs (1,0) -> (0,1) for authentic rearview mirror reflection
      local okImg, errImg = pcall(im.Image, texId, im.ImVec2(dispW, dispH), im.ImVec2(1, 0), im.ImVec2(0, 1))
      if not okImg then
        logWarn("im.Image failed: " .. tostring(errImg))
      end
    end
    pcall(im.End)
  end

  pcall(im.PopStyleColor, 2)
  pcall(im.PopStyleVar, 3)
end

-- ============================================================================
-- Public API Contract
-- ============================================================================

function M.getState()
  local preset = getPreset(cfg.quality)
  return {
    enabled = cfg.enabled == true,
    quality = cfg.quality,
    fov = cfg.fov,
    position = cfg.position,
    width = preset.w,
    height = preset.h,
    active = (renderView ~= nil),
  }
end

function M.setEnabled(v)
  cfg.enabled = (v == true)
  persistSettings()
  if not cfg.enabled then
    destroyRenderView()
  end
  logInfo("Rearview mirror enabled=" .. tostring(cfg.enabled))
  return { ok = true, enabled = (cfg.enabled == true) }
end

function M.setQuality(q)
  local clean = tostring(q or "normal"):lower()
  if not QUALITY_PRESETS[clean] then
    clean = "normal"
  end
  cfg.quality = clean
  persistSettings()
  logInfo("Rearview mirror quality=" .. cfg.quality)
  return cfg.quality
end

function M.setFov(f)
  local num = tonumber(f)
  if num then
    cfg.fov = math.floor(clamp(num, FOV_MIN, FOV_MAX) + 0.5)
    persistSettings()
    logInfo("Rearview mirror fov=" .. tostring(cfg.fov))
  end
  return cfg.fov
end

function M.setPosition(p)
  local clean = tostring(p or "top_center"):lower()
  if not VALID_POSITIONS[clean] then
    clean = "top_center"
  end
  cfg.position = clean
  persistSettings()
  logInfo("Rearview mirror position=" .. cfg.position)
  return cfg.position
end

function M.toggle()
  return M.setEnabled(not cfg.enabled)
end

-- ============================================================================
-- Lifecycle Hooks
-- ============================================================================

function M.onUpdate(dtReal, dtSim, dtRaw)
  if not cfg.enabled or not isInMission() then
    if renderView then
      destroyRenderView()
    end
    return
  end

  -- Pause drawing cleanly on temporary pause/menu/photomode/bigmap/freecam routes without destroying the GPU RenderView
  if isMenuOrPauseRoute() or isFreeCameraActive() then
    return
  end

  local veh = getActivePlayerVehicle()
  if not veh then
    return
  end

  if not ensureRenderView() then
    return
  end

  if not updateCameraTransform(veh) then
    return
  end

  pcall(syncMainViewExposure, renderView)

  drawMirrorOverlay()
end

function M.onClientEndMission()
  destroyRenderView()
end

function M.onWorldReadyState(readyState)
  if readyState == 0 then
    destroyRenderView()
  end
end

function M.onExtensionLoaded()
  loadSettings()
  logInfo(string.format(
    "NoHesi v4.5.0 rearview mirror loaded (enabled=%s, quality=%s, fov=%d, position=%s).",
    tostring(cfg.enabled),
    tostring(cfg.quality),
    cfg.fov,
    tostring(cfg.position)
  ))
end

function M.onExtensionUnloaded()
  destroyRenderView()
  logInfo("NoHesi v4.5.0 rearview mirror unloaded.")
end

return M
