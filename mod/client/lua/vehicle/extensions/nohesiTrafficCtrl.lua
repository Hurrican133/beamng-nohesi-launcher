-- NoHesi v6.4.0 - Lightweight Highway AI Traffic Vehicle Micro-Controller (VLua)
-- Loaded dynamically ONLY on AI traffic vehicles by GE nohesi_traffic_director:
--   `if not nohesiTrafficCtrl then extensions.load('nohesiTrafficCtrl') end`
-- (NOT in extensions/auto/ -> zero overhead and zero interference on player vehicles!)
--
-- Verified against BeamNG.drive v0.41 VLua source:
--   * lua/vehicle/main.lua:99     -> extensions.hook("updateGFX", dtSim)
--   * lua/vehicle/ai.lua:437-440  -> input.event("steering"|"throttle"|"brake"|"parkingbrake", val, "FILTER_AI", nil, nil, nil, "ai")
--   * lua/vehicle/ai.lua:490-492  -> right = dir x up; steering > 0 turns RIGHT, steering < 0 turns LEFT
--   * lua/vehicle/controller/esc.lua:287,310-313 -> obj:getYawAngularVelocity() > 0 turning RIGHT, < 0 turning LEFT
--   * lua/vehicle/ai.lua:5863-5867 -> ai.setMode("disabled") restores gearbox mode, so setGearboxMode("arcade") runs AFTER it

local M = {}

local math_abs = math.abs
local math_atan = math.atan
local math_atan2 = math.atan2
local math_max = math.max
local math_min = math.min
local math_sin = math.sin
local math_sqrt = math.sqrt

local C = {
  DEFAULT_MAX_LAT_G = 0.54 * 9.81, -- ~5.30 m/s^2 safe lateral grip envelope for ESC-less simple_traffic
  DEFAULT_WHEELBASE_M = 2.72,
  MIN_WHEELBASE_M = 2.25,
  MAX_WHEELBASE_M = 3.45,

  -- Pure-pursuit + Stanley heading + active yaw/sideslip stabilization
  STEER_PER_RAD = 1.72,      -- ~0.58 rad (~33 deg) front wheel lock maps to steering = 1.0
  UNDERSTEER_GRAD = 0.00105, -- high-speed pneumatic tire compliance compensation (simple_traffic)
  K_HEADING = 0.28,          -- tangent alignment damping (eliminates overshoot & cuts steady-state curve drift)
  KD_YAW = 0.28,             -- active yaw-rate error damping (kills S-oscillation at 100-170 km/h)
  SLIP_DEADZONE = 0.075,     -- ~4.3 deg normal steady-state 0.53 G cornering slip band (zero fight on smooth curves!)
  KD_SLIP = 0.85,            -- strong micro-ESC countersteer ONLY for real skids > SLIP_DEADZONE
  YAW_EMA_TAU = 0.045,       -- 45 ms low-pass filter on yaw sensor noise

  -- Hydro-matched steering rate limits (simple_traffic_steeringbox inRate/outRate = 1.25)
  STEER_RATE_STRAIGHT = 1.80,
  STEER_RATE_MAX = 2.20,

  -- Longitudinal smooth PI throttle & zero-phantom-brake coasting controller
  COAST_BAND_MPS = 2.20,     -- coast with brake=0 when 0..2.2 m/s (~8 km/h) over target (zero phantom brake lights!)
  KP_SPEED = 0.16,
  KI_SPEED = 0.055,
  PI_INT_MAX = 0.48,
  THROTTLE_UP_RATE = 1.85,
  THROTTLE_DOWN_RATE = 4.50,
  BRAKE_UP_RATE = 3.80,
  BRAKE_DOWN_RATE = 4.50,

  -- GE heartbeat safety watchdog
  WATCHDOG_COAST_SEC = 0.65,   -- hold road tangent & coast smoothly during Host FPS hitches (never brake=1 slam!)
  WATCHDOG_RELEASE_SEC = 2.50, -- hand cleanly back to stock BeamNG traffic AI after prolonged GE silence
}

-- Flat scalar state (zero table allocations during updateGFX)
local active = false
local armed = false
local tgtX = 0.0
local tgtY = 0.0
local tgtZ = 0.0
local tgtDirX = 0.0
local tgtDirY = 1.0
local tgtSpeed = 0.0
local tgtBrakeHint = 0.0
local tgtMaxLatG = C.DEFAULT_MAX_LAT_G
local lastSeq = -1
local targetAge = 0.0

local wheelbase = C.DEFAULT_WHEELBASE_M
local wheelbaseInit = false
local yawRateFilt = 0.0
local steerCmd = 0.0
local throttleCmd = 0.0
local brakeCmd = 0.0
local piIntegral = 0.0

local function isFinite(v)
  return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

local function clamp(v, lo, hi)
  if v < lo then return lo end
  if v > hi then return hi end
  return v
end

local function sendInputs(steer, throttle, brake, pbrake)
  if not input or type(input.event) ~= "function" then
    return
  end
  input.event("steering", steer, "FILTER_AI", nil, nil, nil, "ai")
  input.event("throttle", throttle, "FILTER_AI", nil, nil, nil, "ai")
  input.event("brake", brake, "FILTER_AI", nil, nil, nil, "ai")
  input.event("parkingbrake", pbrake, "FILTER_AI", nil, nil, nil, "ai")
end

local function resetInternalState()
  yawRateFilt = 0.0
  steerCmd = 0.0
  throttleCmd = 0.0
  brakeCmd = 0.0
  piIntegral = 0.0
  targetAge = 0.0
  lastSeq = -1
end

local function ensureWheelbase()
  if wheelbaseInit then
    return
  end
  wheelbaseInit = true
  if obj and type(obj.getInitialLength) == "function" then
    local len = obj:getInitialLength()
    if isFinite(len) and len > 2.0 and len < 12.0 then
      wheelbase = clamp(len * 0.58, C.MIN_WHEELBASE_M, C.MAX_WHEELBASE_M)
    end
  end
end

local function armVehicleForCtrl()
  if armed then
    return
  end
  armed = true
  -- Stop stock BeamNG ai.updateGFX so it never overwrites our steering/throttle/brake inputs
  if ai and ai.mode ~= "disabled" and type(ai.setMode) == "function" then
    ai.setMode("disabled")
  end
  -- ai.setMode("disabled") restores user gearbox mode; explicitly enforce arcade shifting for AI traffic
  if controller and controller.mainController and type(controller.mainController.setGearboxMode) == "function" then
    controller.mainController.setGearboxMode("arcade")
  end
  if obj then
    if type(obj.setSelfCollisionMode) == "function" then
      obj:setSelfCollisionMode(2)
    end
    if type(obj.setAerodynamicsMode) == "function" then
      obj:setAerodynamicsMode(2)
    end
  end
end

function M.disable(restoreAiMode)
  local wasActive = active or armed
  active = false
  armed = false
  resetInternalState()
  if wasActive then
    sendInputs(0.0, 0.0, 0.0, 0.0)
  end
  local seated = (playerInfo ~= nil and playerInfo.anyPlayerSeated == true)
  if restoreAiMode == true and not seated and ai and type(ai.setMode) == "function" then
    if ai.mode == "disabled" then
      ai.setMode("traffic")
    end
  end
end

function M.setTarget(tx, ty, tz, dirX, dirY, targetSpeed, brakeHint, maxLatG, seq)
  -- Never interfere with a player-occupied vehicle
  if playerInfo and playerInfo.anyPlayerSeated then
    if active or armed then
      M.disable(false)
    end
    return
  end

  if not (isFinite(tx) and isFinite(ty) and isFinite(tz) and isFinite(targetSpeed)) then
    return
  end

  if type(seq) == "number" and seq > 1 and lastSeq >= 0 and seq < lastSeq and (lastSeq - seq) < 10000 then
    return
  end
  if type(seq) == "number" then
    lastSeq = seq
  end

  tgtX = tx
  tgtY = ty
  tgtZ = tz

  if isFinite(dirX) and isFinite(dirY) then
    local dLenSq = dirX * dirX + dirY * dirY
    if dLenSq > 1e-6 then
      local invD = 1.0 / math_sqrt(dLenSq)
      tgtDirX = dirX * invD
      tgtDirY = dirY * invD
    end
  end

  tgtSpeed = math_max(0.0, targetSpeed)
  tgtBrakeHint = isFinite(brakeHint) and clamp(brakeHint, 0.0, 1.0) or 0.0
  tgtMaxLatG = (isFinite(maxLatG) and maxLatG > 1.5) and clamp(maxLatG, 2.5, 9.0) or C.DEFAULT_MAX_LAT_G
  targetAge = 0.0

  ensureWheelbase()
  if not active or not armed then
    armVehicleForCtrl()
    active = true
  end
end

function M.isActive()
  return active == true
end

function M.onReset()
  active = false
  armed = false
  wheelbaseInit = false
  resetInternalState()
end

function M.onPlayersChanged(anyPlayerSeated)
  if anyPlayerSeated then
    M.disable(false)
  end
end

function M.onExtensionUnloaded()
  M.disable(false)
end

function M.updateGFX(dt)
  if not active then
    return
  end

  -- Immediate handoff if player switches into this vehicle
  if playerInfo and playerInfo.anyPlayerSeated then
    M.disable(false)
    return
  end

  if type(dt) ~= "number" or dt <= 0.0 then
    return
  end
  local stepDt = math_min(dt, 0.10)

  -- Re-suppress stock AI if an external BeamNG refresh re-enabled it while our slot is active
  if ai and ai.mode ~= "disabled" and type(ai.setMode) == "function" then
    armed = false
    armVehicleForCtrl()
  end

  -- GE heartbeat watchdog
  targetAge = targetAge + stepDt
  if targetAge > C.WATCHDOG_RELEASE_SEC then
    M.disable(true)
    return
  end
  local isCoastingWatchdog = (targetAge > C.WATCHDOG_COAST_SEC)

  if not obj then
    return
  end

  -- Acquire vehicle front-axle position, orientation, velocity, and yaw rate (zero allocations)
  local fx, fy, _ = obj:getFrontPositionXYZ()
  local dx, dy, dz = obj:getDirectionVectorXYZ()
  local ux, uy, uz = obj:getDirectionVectorUpXYZ()

  -- Upside-down protection: cut throttle & gently brake
  if not isFinite(uz) or uz < 0.25 then
    steerCmd = 0.0
    throttleCmd = 0.0
    brakeCmd = 0.35
    sendInputs(0.0, 0.0, 0.35, 0.0)
    return
  end

  -- 3D right vector = dir x up (matches ai.lua:5202; positive = vehicle RIGHT)
  local rx = dy * uz - dz * uy
  local ry = dz * ux - dx * uz
  local rz = dx * uy - dy * ux
  local rLenSq = rx * rx + ry * ry + rz * rz
  if rLenSq > 1e-8 then
    local invR = 1.0 / math_sqrt(rLenSq)
    rx, ry, rz = rx * invR, ry * invR, rz * invR
  else
    rx, ry, rz = 1.0, 0.0, 0.0
  end

  -- Horizontal 2D forward & right unit vectors for banking-clean lateral projection
  local f2LenSq = dx * dx + dy * dy
  local fwd2x, fwd2y
  if f2LenSq > 1e-8 then
    local invF2 = 1.0 / math_sqrt(f2LenSq)
    fwd2x, fwd2y = dx * invF2, dy * invF2
  else
    fwd2x, fwd2y = 0.0, 1.0
  end
  local right2x, right2y = fwd2y, -fwd2x

  local vx, vy, vz = obj:getSmoothRefVelocityXYZ()
  local vFwd = vx * dx + vy * dy + vz * dz
  local vLatRight = vx * rx + vy * ry + vz * rz
  local spd = math_sqrt(vx * vx + vy * vy + vz * vz)
  local vEff = math_max(spd, 1.0)

  -- Yaw angular velocity (> 0 turning RIGHT, < 0 turning LEFT; verified in esc.lua:287)
  local rawYawRight = 0.0
  if type(obj.getYawAngularVelocity) == "function" then
    local yv = obj:getYawAngularVelocity()
    if isFinite(yv) then
      rawYawRight = yv
    end
  end
  local yawAlpha = stepDt / (C.YAW_EMA_TAU + stepDt)
  yawRateFilt = yawRateFilt + (rawYawRight - yawRateFilt) * yawAlpha

  -- Sideslip angle (> 0 when sliding right relative to nose -> countersteer RIGHT = +steer)
  -- Deadzone below SLIP_DEADZONE (~4.3 deg) preserves normal 0.53 G cornering tire slip without fighting turns!
  local slipAngle = 0.0
  if vFwd > 2.5 then
    slipAngle = clamp(math_atan2(vLatRight, math_max(3.0, vFwd)), -0.50, 0.50)
  end
  local excessSlip = 0.0
  if slipAngle > C.SLIP_DEADZONE then
    excessSlip = slipAngle - C.SLIP_DEADZONE
  elseif slipAngle < -C.SLIP_DEADZONE then
    excessSlip = slipAngle + C.SLIP_DEADZONE
  end
  local absExcessSlip = math_abs(excessSlip)
  local dampScale = clamp((vEff - 4.0) / 10.0, 0.0, 1.0)

  -- Road tangent heading error (> 0 when road points to RIGHT of car nose)
  local tangFwd = tgtDirX * fwd2x + tgtDirY * fwd2y
  local tangRight = tgtDirX * right2x + tgtDirY * right2y
  local headingErr = clamp(math_atan2(tangRight, math_max(0.15, tangFwd)), -1.0, 1.0)

  local steerRaw
  local maxSteerRate = C.STEER_RATE_STRAIGHT

  if isCoastingWatchdog then
    -- Host FPS hitch / pause in GE packets: smoothly hold road tangent with full yaw & skid damping
    local yawDamp = -C.KD_YAW * yawRateFilt * dampScale
    local slipDamp = C.KD_SLIP * excessSlip * dampScale
    steerRaw = 0.45 * headingErr + yawDamp + slipDamp
  else
    -- Vector from front bumper to Bezier-smoothed lookahead target (2D horizontal)
    local ex = tgtX - fx
    local ey = tgtY - fy
    local dist = math_max(4.0, math_sqrt(ex * ex + ey * ey))
    local along = ex * fwd2x + ey * fwd2y
    local latErr = ex * right2x + ey * right2y

    -- Pure-pursuit bearing angle & Ackerman curvature (positive = target to RIGHT)
    local alpha = math_atan2(latErr, math_max(2.0, along))
    local kappaPP = (2.0 * math_sin(alpha)) / math_max(6.0, dist)
    local deltaPP = math_atan(wheelbase * kappaPP)
    local steerPP = deltaPP * C.STEER_PER_RAD * (1.0 + C.UNDERSTEER_GRAD * vEff * vEff)

    -- Desired steady-state yaw rate on the curve (zero yaw-damping drag during steady cornering!)
    local maxYawMag = tgtMaxLatG / math_max(vEff, 2.0)
    local desiredYawRight = clamp(math_max(0.0, vFwd) * kappaPP, -maxYawMag, maxYawMag)
    local yawErr = yawRateFilt - desiredYawRight

    local yawDamp = -C.KD_YAW * yawErr * dampScale
    local slipDamp = C.KD_SLIP * excessSlip * dampScale

    steerRaw = steerPP + C.K_HEADING * headingErr + yawDamp + slipDamp

    -- Allow slightly faster steering response up to 2.2/s only when catching a curve/skid
    if absExcessSlip > 0.015 or math_abs(kappaPP) > 0.006 then
      maxSteerRate = C.STEER_RATE_MAX
    end
  end

  -- Speed-dependent steering clamp (prevents ESC-less simple_traffic from exceeding grip envelope)
  -- Expand margin dynamically if countersteering out of a real skid beyond SLIP_DEADZONE
  local baseLim = clamp(
    (wheelbase * (tgtMaxLatG * 1.85) / math_max(25.0, vEff * vEff)) * C.STEER_PER_RAD + 0.065,
    0.12,
    1.0
  )
  local effLim = (absExcessSlip > 0.01) and math_min(0.55, baseLim + absExcessSlip * 1.35) or baseLim
  local steerTarget = clamp(steerRaw, -effLim, effLim)

  -- Hydro-matched steering rate limiter (eliminates phase-inversion S-weaving)
  local maxSteerStep = maxSteerRate * stepDt
  steerCmd = steerCmd + clamp(steerTarget - steerCmd, -maxSteerStep, maxSteerStep)
  steerCmd = clamp(steerCmd, -1.0, 1.0)

  -- Longitudinal smooth PI throttle & coast-first brake controller
  local targetThrottle = 0.0
  local targetBrake = 0.0
  local pbrake = 0.0

  if isCoastingWatchdog then
    -- Graceful coast during GE pause (zero brake lights, zero brake-checking!)
    targetThrottle = 0.0
    targetBrake = 0.0
    piIntegral = math_max(0.0, piIntegral - 0.15 * stepDt)
  elseif tgtSpeed <= 0.35 then
    -- Full stop requested (blocked traffic / stopped lead)
    targetThrottle = 0.0
    targetBrake = (vFwd > 0.3) and math_max(0.35, tgtBrakeHint) or 0.40
    piIntegral = 0.0
  else
    local speedErr = tgtSpeed - vFwd
    if speedErr >= 0.0 and tgtBrakeHint <= 0.001 then
      -- Cruising or gentle acceleration
      piIntegral = clamp(piIntegral + speedErr * C.KI_SPEED * stepDt, 0.0, C.PI_INT_MAX)
      local gradeFeed = math_max(0.0, dz) * 0.45
      local baseFeed = 0.055 + gradeFeed
      local rawThr = clamp(C.KP_SPEED * speedErr + piIntegral + baseFeed, 0.0, 1.0)

      -- Trim throttle gently only during real excessive skid so RWD traffic stays planted
      if absExcessSlip > 0.04 then
        local slipTrim = clamp(1.0 - (absExcessSlip - 0.04) * 3.5, 0.25, 1.0)
        rawThr = rawThr * slipTrim
      end
      targetThrottle = rawThr
      targetBrake = 0.0
    elseif tgtBrakeHint > 0.001 then
      -- Explicit GE curve-entry or IDM braking requested
      targetThrottle = 0.0
      piIntegral = math_max(0.0, piIntegral - 0.25 * stepDt)
      local overSpd = math_max(0.0, vFwd - tgtSpeed)
      local propBrake = (overSpd > 0.5) and clamp((overSpd - 0.5) * 0.11, 0.0, 0.90) or 0.0
      targetBrake = clamp(math_max(tgtBrakeHint, propBrake), 0.0, 1.0)
    else
      -- Downward speed adjustment with brakeHint == 0 (organic drift / gentle slow-down):
      -- STRICTLY COAST (throttle=0, brake=0) inside 2.2 m/s band -> ZERO phantom brake lights!
      targetThrottle = 0.0
      piIntegral = math_max(0.0, piIntegral - 0.12 * stepDt)
      local excessOverCoast = vFwd - (tgtSpeed + C.COAST_BAND_MPS)
      if excessOverCoast > 0.0 then
        targetBrake = clamp(excessOverCoast * 0.08, 0.0, 0.35)
      else
        targetBrake = 0.0
      end
    end
  end

  -- Rate-limit throttle & brake transitions for smooth pedal modulation
  if targetThrottle > throttleCmd then
    throttleCmd = math_min(targetThrottle, throttleCmd + C.THROTTLE_UP_RATE * stepDt)
  else
    throttleCmd = math_max(targetThrottle, throttleCmd - C.THROTTLE_DOWN_RATE * stepDt)
  end

  if targetBrake > brakeCmd then
    brakeCmd = math_min(targetBrake, brakeCmd + C.BRAKE_UP_RATE * stepDt)
  else
    brakeCmd = math_max(targetBrake, brakeCmd - C.BRAKE_DOWN_RATE * stepDt)
  end

  -- Never press throttle & brake simultaneously; clamp tiny residual brake to exact 0 so brake lights stay off
  if brakeCmd < 0.015 then
    brakeCmd = 0.0
  end
  if brakeCmd > 0.0 then
    throttleCmd = 0.0
  end

  sendInputs(steerCmd, throttleCmd, brakeCmd, pbrake)
end

return M
