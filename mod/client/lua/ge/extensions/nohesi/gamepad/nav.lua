-- NoHesi OS v5.3.0 - DualSense & Logitech G29 Gamepad/Wheel Navigation Backend
-- Hooks BeamNG onRawInputChanged + onUpdate to emit edge-triggered & hold-repeat
-- NoHesiGamepadNav guihook events for Vue spatial navigation.

local M = {}

local C = {
  LOG_TAG = "nohesi_gamepad_nav",
  GUIHOOK_EVENT = "NoHesiGamepadNav",
  REPEAT_INITIAL_DELAY = 0.36,
  REPEAT_INTERVAL = 0.11,
  TOGGLE_DEBOUNCE_SEC = 0.25,
  STICK_PRESS_THRESHOLD = 0.55,
  STICK_RELEASE_THRESHOLD = 0.35,
  TRIGGER_PRESS_THRESHOLD = 0.65,
  TRIGGER_RELEASE_THRESHOLD = 0.40,
  BUTTON_PRESS_THRESHOLD = 0.50,
  REPEATABLE_ACTIONS = {
    up = true,
    down = true,
    left = true,
    right = true,
    zoom_in = true,
    zoom_out = true,
  },
  DPAD_MAP = {
    dpov_u = "up",
    pov0_u = "up",
    up = "up",
    dpad_up = "up",
    hat0_u = "up",
    dpov_d = "down",
    pov0_d = "down",
    down = "down",
    dpad_down = "down",
    hat0_d = "down",
    dpov_l = "left",
    pov0_l = "left",
    left = "left",
    dpad_left = "left",
    hat0_l = "left",
    dpov_r = "right",
    pov0_r = "right",
    right = "right",
    dpad_right = "right",
    hat0_r = "right",
  },
  DUALSENSE_DI_BUTTONS = {
    button9 = { action = "toggle_menu" },
    start = { action = "toggle_menu" },
    options = { action = "toggle_menu" },
    button8 = { action = "toggle_map" },
    button13 = { action = "toggle_map" },
    button4 = { action = "tab_prev" },
    lshoulder = { action = "tab_prev" },
    button5 = { action = "tab_next" },
    rshoulder = { action = "tab_next" },
    button6 = { action = "zoom_out" },
    button7 = { action = "zoom_in" },
    button1 = { action = "confirm" },
    btn_a = { action = "confirm" },
    button2 = { action = "back" },
    btn_b = { action = "back" },
    button0 = { action = "action_x" },
    btn_x = { action = "action_x" },
    button3 = { action = "action_y" },
    btn_y = { action = "action_y" },
  },
  DUALSENSE_XINPUT_BUTTONS = {
    start = { action = "toggle_menu" },
    button7 = { action = "toggle_menu" },
    back = { action = "toggle_map" },
    button6 = { action = "toggle_map" },
    lshoulder = { action = "tab_prev" },
    button4 = { action = "tab_prev" },
    rshoulder = { action = "tab_next" },
    button5 = { action = "tab_next" },
    btn_a = { action = "confirm" },
    button0 = { action = "confirm" },
    btn_b = { action = "back" },
    button1 = { action = "back" },
    btn_x = { action = "action_x" },
    button2 = { action = "action_x" },
    btn_y = { action = "action_y" },
    button3 = { action = "action_y" },
  },
  LOGITECH_WHEEL_KEYWORDS = {
    "g29",
    "g920",
    "g923",
    "driving force",
    "logitech",
    "c24f",
  },
  GENERIC_WHEEL_KEYWORDS = {
    "thrustmaster",
    "fanatec",
    "moza",
    "simagic",
    "t300",
    "t150",
    "t248",
    "csl",
    "wheel",
  },
  G29_BUTTONS = {
    button9 = { action = "toggle_menu" },
    button8 = { action = "toggle_map" },
    button5 = { action = "tab_prev" },
    button7 = { action = "tab_prev", alt = "zoom_out" },
    button4 = { action = "tab_next" },
    button6 = { action = "tab_next", alt = "zoom_in" },
    button0 = { action = "confirm" },
    button2 = { action = "back" },
    button1 = { action = "action_x" },
    button3 = { action = "action_y" },
    button19 = { action = "zoom_in" },
    button21 = { action = "zoom_in" },
    button20 = { action = "zoom_out" },
    button22 = { action = "zoom_out" },
    button23 = { action = "confirm" },
  },
}

local S = {
  loaded = false,
  isOpen = false,
  isRebinding = false,
  elapsed = 0,
  lastToggleMenuTime = -10,
  lastToggleMapTime = -10,
  deviceCache = {},
  pressedControls = {},
  heldRepeats = {},
}

-- ============================================================================
-- Internal Helpers
-- ============================================================================

local function logInfo(msg)
  if type(log) == "function" then
    log("I", C.LOG_TAG, tostring(msg))
  end
end

local function getNow()
  if S.elapsed > 0 then
    return S.elapsed
  end
  if type(os) == "table" and type(os.clock) == "function" then
    local ok, t = pcall(os.clock)
    if ok and type(t) == "number" then
      return t
    end
  end
  return 0
end

local function setRawInputForwarding(enabled)
  local flag = enabled == true
  if type(WinInput) == "table" and type(WinInput.setForwardRawEvents) == "function" then
    pcall(WinInput.setForwardRawEvents, flag)
    return true
  end
  if type(Input) == "table" and type(Input.setForwardRawEvents) == "function" then
    pcall(Input.setForwardRawEvents, flag)
    return true
  end
  return false
end

local function clearHeldRepeats()
  S.heldRepeats = {}
end

local function clearAllInputState()
  S.pressedControls = {}
  S.heldRepeats = {}
end

local function emitNavEvent(action, device, repeatCount, alt)
  if type(guihooks) ~= "table" or type(guihooks.trigger) ~= "function" then
    return
  end
  local payload = {
    action = action,
    device = device,
    repeatCount = repeatCount or 0,
  }
  if alt ~= nil then
    payload.alt = alt
  end
  pcall(guihooks.trigger, C.GUIHOOK_EVENT, payload)
end

local function lookupDeviceMetadata(devName)
  local cib = (type(extensions) == "table" and rawget(extensions, "core_input_bindings")) or rawget(_G, "core_input_bindings")
  if type(cib) ~= "table" or type(cib.bindings) ~= "table" then
    return "", "", ""
  end
  for _, dev in ipairs(cib.bindings) do
    if type(dev) == "table" and tostring(dev.devname or "") == devName then
      local contents = type(dev.contents) == "table" and dev.contents or {}
      return tostring(contents.name or ""), tostring(contents.devicetype or ""), tostring(contents.vidpid or "")
    end
  end
  return "", "", ""
end

local function classifyDevice(devName)
  if type(devName) ~= "string" or devName == "" then
    return nil
  end

  local cached = S.deviceCache[devName]
  if cached ~= nil then
    return cached ~= false and cached or nil
  end

  local lowDev = devName:lower()
  if lowDev:sub(1, 8) == "keyboard" or lowDev:sub(1, 5) == "mouse" then
    S.deviceCache[devName] = false
    return nil
  end

  local prodName, devType, vidpid = lookupDeviceMetadata(devName)
  local lowProd = prodName:lower()
  local lowType = devType:lower()
  local lowVid = vidpid:lower()
  local haystack = (lowDev .. " " .. lowProd .. " " .. lowType .. " " .. lowVid)
  local nameHaystack = (lowDev .. " " .. lowProd)

  local info = false

  local isLogitechWheel = false
  for i = 1, #C.LOGITECH_WHEEL_KEYWORDS do
    if haystack:find(C.LOGITECH_WHEEL_KEYWORDS[i], 1, true) then
      isLogitechWheel = true
      break
    end
  end

  local isOtherWheel = false
  if not isLogitechWheel then
    if lowDev:sub(1, 5) == "wheel" or lowType == "wheel" then
      isOtherWheel = true
    else
      for i = 1, #C.GENERIC_WHEEL_KEYWORDS do
        if haystack:find(C.GENERIC_WHEEL_KEYWORDS[i], 1, true) then
          isOtherWheel = true
          break
        end
      end
      -- Word-bounded Direct Drive ("dd" / "dd1" / "dd2") match on device/product name only
      -- (avoids false positives on hex USB PIDs like Xbox One 045e_02dd)
      if not isOtherWheel then
        local paddedName = " " .. nameHaystack:gsub("[^%w]+", " ") .. " "
        if paddedName:find(" dd ", 1, true) ~= nil
          or paddedName:find(" dd1 ", 1, true) ~= nil
          or paddedName:find(" dd2 ", 1, true) ~= nil
        then
          isOtherWheel = true
        end
      end
    end
  end

  -- 1. Logitech G29/G920/G923 & non-Logitech steering wheels (Thrustmaster, Fanatec, Moza, Simagic, etc.)
  if isLogitechWheel then
    info = { device = "g29", mode = "g29" }
  elseif isOtherWheel then
    info = { device = "wheel", mode = "g29" }
  -- 2. XInput gamepad / DualSense via XInput wrapper
  elseif lowDev:sub(1, 6) == "xinput" or lowType == "xinput" then
    info = { device = "dualsense", mode = "xinput" }
  -- 3. DirectInput DualSense / Wireless Controller / generic gamepad
  elseif haystack:find("dualsense", 1, true)
    or haystack:find("wireless controller", 1, true)
    or haystack:find("dualshock", 1, true)
    or haystack:find("054c", 1, true)
    or lowDev:sub(1, 7) == "gamepad"
    or lowType == "gamepad"
    or lowDev:sub(1, 8) == "joystick"
  then
    info = { device = "dualsense", mode = "directinput" }
  end

  S.deviceCache[devName] = info
  return info ~= false and info or nil
end

local function handleToggleMenu(device)
  local now = getNow()
  if (now - S.lastToggleMenuTime) < C.TOGGLE_DEBOUNCE_SEC then
    return
  end
  S.lastToggleMenuTime = now
  clearHeldRepeats()

  local handledByLua = false
  local nohesiOs = (type(extensions) == "table" and rawget(extensions, "nohesi_os")) or nil
  if type(nohesiOs) == "table" then
    if type(nohesiOs.toggleNoHesiOSFromGamepad) == "function" then
      local ok = pcall(nohesiOs.toggleNoHesiOSFromGamepad)
      handledByLua = (ok == true)
    elseif type(nohesiOs.toggleHub) == "function" then
      local ok = pcall(nohesiOs.toggleHub)
      handledByLua = (ok == true)
    end
  end

  -- Prevent double-firing toggle_menu when Lua already toggled NoHesi OS directly
  if not handledByLua then
    emitNavEvent("toggle_menu", device, 0, nil)
  end
end

local function handleToggleMap(device)
  local now = getNow()
  if (now - S.lastToggleMapTime) < C.TOGGLE_DEBOUNCE_SEC then
    return
  end
  S.lastToggleMapTime = now
  clearHeldRepeats()

  if not S.isOpen then
    local nohesiOs = (type(extensions) == "table" and rawget(extensions, "nohesi_os")) or nil
    if type(nohesiOs) == "table" then
      if type(nohesiOs.openMapFromGamepad) == "function" then
        pcall(nohesiOs.openMapFromGamepad)
      elseif type(nohesiOs.openMap) == "function" then
        pcall(nohesiOs.openMap)
      end
    end
  end

  emitNavEvent("toggle_map", device, 0, nil)
end

local function updateVirtualPress(sourceKey, isPressed, action, alt, device)
  local wasPressed = S.pressedControls[sourceKey] == true
  if isPressed == wasPressed then
    return
  end
  S.pressedControls[sourceKey] = isPressed and true or nil

  if isPressed then
    if S.isRebinding then
      return
    end

    if action == "toggle_menu" then
      handleToggleMenu(device)
      return
    end

    if action == "toggle_map" then
      handleToggleMap(device)
      return
    end

    -- Safety rule: when UI is closed, NEVER process driving/navigation actions
    if not S.isOpen then
      return
    end

    if C.REPEATABLE_ACTIONS[action] then
      local existing = S.heldRepeats[action]
      if existing then
        -- Already held by another physical source (e.g. button6 + triggerl); avoid double edge-fire
        existing.sources[sourceKey] = true
        existing.device = device
        return
      end
      S.heldRepeats[action] = {
        device = device,
        alt = alt,
        timer = C.REPEAT_INITIAL_DELAY,
        repeatCount = 0,
        sources = { [sourceKey] = true },
      }
    end

    emitNavEvent(action, device, 0, alt)
  else
    if C.REPEATABLE_ACTIONS[action] then
      local existing = S.heldRepeats[action]
      if existing then
        existing.sources[sourceKey] = nil
        if next(existing.sources) == nil then
          S.heldRepeats[action] = nil
        end
      end
    end
  end
end

local function handleStickAxis(devName, ctrl, val, device, posAction, negAction)
  local posKey = devName .. ":" .. ctrl .. ":pos"
  local negKey = devName .. ":" .. ctrl .. ":neg"

  if val >= C.STICK_PRESS_THRESHOLD then
    updateVirtualPress(negKey, false, negAction, nil, device)
    updateVirtualPress(posKey, true, posAction, nil, device)
  elseif val <= -C.STICK_PRESS_THRESHOLD then
    updateVirtualPress(posKey, false, posAction, nil, device)
    updateVirtualPress(negKey, true, negAction, nil, device)
  elseif math.abs(val) <= C.STICK_RELEASE_THRESHOLD then
    updateVirtualPress(posKey, false, posAction, nil, device)
    updateVirtualPress(negKey, false, negAction, nil, device)
  end
end

local function handleTriggerAxis(devName, ctrl, val, device, action)
  local key = devName .. ":" .. ctrl
  if val >= C.TRIGGER_PRESS_THRESHOLD then
    updateVirtualPress(key, true, action, nil, device)
  elseif val <= C.TRIGGER_RELEASE_THRESHOLD then
    updateVirtualPress(key, false, action, nil, device)
  end
end

-- ============================================================================
-- Public API
-- ============================================================================

function M.setUiState(isOpen, isRebinding)
  local openFlag = isOpen == true
  local rebindFlag = isRebinding == true
  S.isOpen = openFlag
  S.isRebinding = rebindFlag

  if rebindFlag or not openFlag then
    clearHeldRepeats()
  end
  if not openFlag and not rebindFlag then
    clearAllInputState()
  end

  if S.loaded then
    setRawInputForwarding(S.isOpen == true or S.isRebinding == true)
  end

  return {
    ok = true,
    isOpen = S.isOpen,
    isRebinding = S.isRebinding,
  }
end

function M.getUiState()
  return {
    isOpen = S.isOpen,
    isRebinding = S.isRebinding,
  }
end

function M.shouldKeepRawInputForwarding()
  return S.isOpen == true or S.isRebinding == true
end

-- ============================================================================
-- BeamNG Extension Hooks
-- ============================================================================

function M.onRawInputChanged(devName, action, value, ...)
  -- Fast early-exit: zero processing when driving or rebinding (RawInput forwarding is disabled while driving)
  if not S.isOpen or S.isRebinding then
    return
  end

  local dev, ctrl, val
  if type(devName) == "table" then
    dev = tostring(devName.devName or devName.devname or "")
    ctrl = tostring(devName.control or devName.action or "")
    val = tonumber(devName.value)
  else
    dev = tostring(devName or "")
    ctrl = tostring(action or "")
    val = tonumber(value)
  end

  if dev == "" or ctrl == "" or val == nil or val ~= val then
    return
  end

  local devInfo = classifyDevice(dev)
  if not devInfo then
    return
  end

  local device = devInfo.device
  local mode = devInfo.mode
  local lowCtrl = ctrl:lower()

  -- 1. D-Pad (shared across DualSense DirectInput, XInput, and Logitech G29)
  local dpadAction = C.DPAD_MAP[lowCtrl]
  if dpadAction then
    updateVirtualPress(dev .. ":" .. lowCtrl, val >= C.BUTTON_PRESS_THRESHOLD, dpadAction, nil, device)
    return
  end

  -- 2. DualSense analog sticks & triggers
  if device == "dualsense" then
    if lowCtrl == "thumbxl" or lowCtrl == "xaxis" then
      handleStickAxis(dev, lowCtrl, val, device, "right", "left")
      return
    elseif lowCtrl == "thumbyl" then
      handleStickAxis(dev, lowCtrl, val, device, "up", "down")
      return
    elseif lowCtrl == "yaxis" then
      handleStickAxis(dev, lowCtrl, val, device, "down", "up")
      return
    elseif lowCtrl == "triggerl" then
      handleTriggerAxis(dev, lowCtrl, val, device, "zoom_out")
      return
    elseif lowCtrl == "triggerr" then
      handleTriggerAxis(dev, lowCtrl, val, device, "zoom_in")
      return
    end
  end

  -- 3. Digital button mappings per device/mode
  local btnMap
  if mode == "g29" then
    btnMap = C.G29_BUTTONS
  elseif mode == "xinput" then
    btnMap = C.DUALSENSE_XINPUT_BUTTONS
  else
    btnMap = C.DUALSENSE_DI_BUTTONS
  end

  local mapped = btnMap[lowCtrl]
  if mapped then
    updateVirtualPress(dev .. ":" .. lowCtrl, val >= C.BUTTON_PRESS_THRESHOLD, mapped.action, mapped.alt, device)
  end
end

function M.onUpdate(dtReal)
  local dt = (type(dtReal) == "number" and dtReal > 0) and math.min(dtReal, 0.25) or 0
  S.elapsed = S.elapsed + dt

  if S.isRebinding or not S.isOpen then
    if next(S.heldRepeats) ~= nil then
      clearHeldRepeats()
    end
    return
  end

  if next(S.heldRepeats) == nil then
    return
  end

  for action, entry in pairs(S.heldRepeats) do
    entry.timer = entry.timer - dt
    while entry.timer <= 0 do
      entry.timer = entry.timer + C.REPEAT_INTERVAL
      entry.repeatCount = entry.repeatCount + 1
      emitNavEvent(action, entry.device, entry.repeatCount, entry.alt)
    end
  end
end

function M.onClientStartMission()
  if not S.isRebinding then
    S.isOpen = false
    clearAllInputState()
    if S.loaded then
      setRawInputForwarding(false)
    end
  end
end

function M.onClientEndMission()
  clearHeldRepeats()
end

function M.onWorldReadyState(readyState)
  if readyState == 2 and not S.isRebinding then
    S.isOpen = false
    clearAllInputState()
    if S.loaded then
      setRawInputForwarding(false)
    end
  end
end

function M.onExtensionLoaded()
  S.loaded = true
  S.deviceCache = {}
  clearAllInputState()
  local inMission = (type(getMissionFilename) == "function") and (tostring(getMissionFilename() or "") ~= "")
  S.isOpen = not inMission
  S.isRebinding = false
  setRawInputForwarding(S.isOpen == true or S.isRebinding == true)
  logInfo("NoHesi OS v5.9.0 gamepad/wheel navigation backend loaded (DualSense + Logitech G29, isOpen=" .. tostring(S.isOpen) .. ", rawForward=" .. tostring(S.isOpen or S.isRebinding) .. ").")
end

function M.onExtensionUnloaded()
  S.loaded = false
  S.isOpen = false
  S.isRebinding = false
  clearAllInputState()
  setRawInputForwarding(false)
  logInfo("NoHesi OS v5.9.0 gamepad/wheel navigation backend unloaded.")
end

return M
