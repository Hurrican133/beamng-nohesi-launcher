-- NoHesi v2.0 Gamemode - BeamMP Server Plugin (Lua 5.3)
-- Manages shared v2 NoHesi config sync, spawn slot allocation (anti-overlap),
-- persistent custom spawn zones (spawns.json), live leaderboard, 5 bonus event kinds,
-- chat commands, and structured single-line [NOHESI_EVENT] stdout telemetry.

local CONFIG_PATHS = {
  "Resources/Server/NoHesi/config.json",
  "config.json",
}

local SPAWNS_PATHS = {
  "Resources/Server/NoHesi/spawns.json",
  "spawns.json",
}

local DEFAULT_CONFIG = {
  presetId = "nohesi_classic",
  mapId = "west_coast_usa",
  customMapPath = "",
  trafficCount = 12,
  trafficSpeedKmh = 110,
  trafficRisk = 0.6,
  trafficAiMode = "traffic",
  minScoreSpeedKmh = 80,
  nearMissDistanceM = 2.6,
  closeCallDistanceM = 1.6,
  multiplierDecaySec = 5.0,
  crashResetsCombo = true,
  autoSpawnTraffic = true,
  smartTrafficVariance = true,
  smartTrafficRecycle = true,
  simpleTrafficVehicles = false,
  starterVehicleEnabled = true,
  starterVehicleModel = "etkc",
  starterVehicleConfig = "",
  activeSpawnZoneId = "default",
}

local VALID_BONUS_KINDS = {
  near_miss = true,
  close_call = true,
  wrong_way = true,
  thread_needle = true,
  speed_demon = true,
}

local LEADERBOARD_THROTTLE_SEC = 1.0
local MAX_SAVED_SPAWNS = 30

local config = {}
local onlinePlayers = {}   -- [player_id] = { id, name }
local scoresByName = {}    -- [playerName] = { id, name, score, bestScore, multiplier, nearMisses, speedKmh }
local playerSlots = {}     -- [player_id] = slot (0..N)
local usedSlots = {}       -- [slot] = player_id
local customSpawns = {}    -- array of { id, name, map, pos, rot, forward?, up?, createdBy }
local activeSpawnZoneId = "default"
local activeSpawnsFilePath = SPAWNS_PATHS[1]
local lastLeaderboardBroadcast = -10.0
local initialized = false

-- ============================================================================
-- Compact Dependency-Free JSON Helper (wraps Util.JsonEncode/JsonDecode
-- when available, with pure-Lua 5.3 fallback and strict single-line output)
-- ============================================================================

local ARRAY_MT = { __is_json_array = true }

local function markArray(tbl)
  return setmetatable(tbl or {}, ARRAY_MT)
end

local ESCAPE_MAP = {
  ['"']  = '\\"',
  ['\\'] = '\\\\',
  ['\b'] = '\\b',
  ['\f'] = '\\f',
  ['\n'] = '\\n',
  ['\r'] = '\\r',
  ['\t'] = '\\t',
}

local function escapeJsonString(str)
  return '"' .. str:gsub('[%z\1-\31\\"]', function(ch)
    if ESCAPE_MAP[ch] then
      return ESCAPE_MAP[ch]
    end
    return string.format("\\u%04x", string.byte(ch))
  end) .. '"'
end

local function isArrayTable(tbl)
  local mt = getmetatable(tbl)
  if mt == ARRAY_MT then
    return true
  end
  local maxIdx = 0
  local count = 0
  for k, _ in pairs(tbl) do
    if type(k) ~= "number" or k < 1 or math.floor(k) ~= k then
      return false
    end
    if k > maxIdx then maxIdx = k end
    count = count + 1
  end
  return count > 0 and maxIdx == count
end

local function pureJsonEncode(val, depth)
  depth = depth or 0
  if depth > 24 then
    return "null"
  end

  local t = type(val)
  if val == nil then
    return "null"
  elseif t == "boolean" then
    return val and "true" or "false"
  elseif t == "number" then
    if val ~= val or val == math.huge or val == -math.huge then
      return "0"
    end
    if math.type and math.type(val) == "integer" then
      return tostring(val)
    end
    return string.format("%.10g", val)
  elseif t == "string" then
    return escapeJsonString(val)
  elseif t == "table" then
    if isArrayTable(val) then
      local items = {}
      for i = 1, #val do
        items[i] = pureJsonEncode(val[i], depth + 1)
      end
      return "[" .. table.concat(items, ",") .. "]"
    else
      local keys = {}
      for k, _ in pairs(val) do
        if type(k) == "string" then
          keys[#keys + 1] = k
        end
      end
      table.sort(keys)
      local pairsOut = {}
      for i = 1, #keys do
        local k = keys[i]
        pairsOut[i] = escapeJsonString(k) .. ":" .. pureJsonEncode(val[k], depth + 1)
      end
      return "{" .. table.concat(pairsOut, ",") .. "}"
    end
  end
  return "null"
end

local function containsTaggedEmptyArray(val, depth)
  depth = depth or 0
  if type(val) ~= "table" or depth > 12 then
    return false
  end
  if getmetatable(val) == ARRAY_MT and #val == 0 then
    return true
  end
  for _, v in pairs(val) do
    if containsTaggedEmptyArray(v, depth + 1) then
      return true
    end
  end
  return false
end

local function jsonEncode(val)
  if type(Util) == "table" and type(Util.JsonEncode) == "function" and not containsTaggedEmptyArray(val) then
    local ok, encoded = pcall(Util.JsonEncode, val)
    if ok and type(encoded) == "string" and not encoded:find("[\r\n]") then
      return encoded
    end
  end
  return pureJsonEncode(val)
end

-- Pure-Lua JSON Decoder (RFC 8259 subset)
local function pureJsonDecode(str)
  if type(str) ~= "string" then
    return nil
  end
  local pos = 1
  local len = #str

  local function skipWs()
    while pos <= len do
      local b = str:byte(pos)
      if b == 32 or b == 9 or b == 10 or b == 13 then
        pos = pos + 1
      else
        break
      end
    end
  end

  local parseValue

  local function parseString()
    pos = pos + 1 -- skip opening quote
    local out = {}
    while pos <= len do
      local ch = str:sub(pos, pos)
      if ch == '"' then
        pos = pos + 1
        return table.concat(out)
      elseif ch == "\\" then
        pos = pos + 1
        local esc = str:sub(pos, pos)
        if esc == '"' or esc == "\\" or esc == "/" then
          out[#out + 1] = esc
        elseif esc == "b" then out[#out + 1] = "\b"
        elseif esc == "f" then out[#out + 1] = "\f"
        elseif esc == "n" then out[#out + 1] = "\n"
        elseif esc == "r" then out[#out + 1] = "\r"
        elseif esc == "t" then out[#out + 1] = "\t"
        elseif esc == "u" then
          local hex = str:sub(pos + 1, pos + 4)
          local code = tonumber(hex, 16)
          if code and utf8 and utf8.char then
            out[#out + 1] = utf8.char(code)
          elseif code and code < 128 then
            out[#out + 1] = string.char(code)
          else
            out[#out + 1] = "?"
          end
          pos = pos + 4
        else
          out[#out + 1] = esc
        end
        pos = pos + 1
      else
        out[#out + 1] = ch
        pos = pos + 1
      end
    end
    return nil
  end

  local function parseNumber()
    local startPos = pos
    local _, endPos = str:find("^-?%d+%.?%d*[eE]?[+-]?%d*", pos)
    if not endPos then
      return nil
    end
    pos = endPos + 1
    return tonumber(str:sub(startPos, endPos))
  end

  local function parseArray()
    pos = pos + 1 -- skip '['
    local arr = {}
    skipWs()
    if str:sub(pos, pos) == "]" then
      pos = pos + 1
      return arr
    end
    while pos <= len do
      skipWs()
      local val = parseValue()
      arr[#arr + 1] = val
      skipWs()
      local ch = str:sub(pos, pos)
      if ch == "," then
        pos = pos + 1
      elseif ch == "]" then
        pos = pos + 1
        return arr
      else
        return nil
      end
    end
    return nil
  end

  local function parseObject()
    pos = pos + 1 -- skip '{'
    local obj = {}
    skipWs()
    if str:sub(pos, pos) == "}" then
      pos = pos + 1
      return obj
    end
    while pos <= len do
      skipWs()
      if str:sub(pos, pos) ~= '"' then
        return nil
      end
      local key = parseString()
      if key == nil then
        return nil
      end
      skipWs()
      if str:sub(pos, pos) ~= ":" then
        return nil
      end
      pos = pos + 1
      skipWs()
      obj[key] = parseValue()
      skipWs()
      local ch = str:sub(pos, pos)
      if ch == "," then
        pos = pos + 1
      elseif ch == "}" then
        pos = pos + 1
        return obj
      else
        return nil
      end
    end
    return nil
  end

  parseValue = function()
    skipWs()
    if pos > len then
      return nil
    end
    local ch = str:sub(pos, pos)
    if ch == '"' then
      return parseString()
    elseif ch == "{" then
      return parseObject()
    elseif ch == "[" then
      return parseArray()
    elseif ch == "t" and str:sub(pos, pos + 3) == "true" then
      pos = pos + 4
      return true
    elseif ch == "f" and str:sub(pos, pos + 4) == "false" then
      pos = pos + 5
      return false
    elseif ch == "n" and str:sub(pos, pos + 3) == "null" then
      pos = pos + 4
      return nil
    else
      return parseNumber()
    end
  end

  local ok, result = pcall(parseValue)
  if ok then
    return result
  end
  return nil
end

local function jsonDecode(str)
  if type(str) ~= "string" or str == "" then
    return nil
  end
  if type(Util) == "table" and type(Util.JsonDecode) == "function" then
    local ok, decoded = pcall(Util.JsonDecode, str)
    if ok and type(decoded) == "table" then
      return decoded
    end
  end
  return pureJsonDecode(str)
end

-- ============================================================================
-- Helpers & State Management
-- ============================================================================

local function clamp(val, minVal, maxVal)
  if val < minVal then return minVal end
  if val > maxVal then return maxVal end
  return val
end

local function round2(val)
  return math.floor(val * 100 + 0.5) / 100
end

local function trim(s)
  if type(s) ~= "string" then return "" end
  return (s:gsub("^%s+", ""):gsub("%s+$", ""))
end

local function slugify(s)
  local out = tostring(s or ""):lower():gsub("[^a-z0-9]+", "_"):gsub("^_+", ""):gsub("_+$", "")
  if out == "" then
    out = "spawn_" .. tostring(#customSpawns + 1)
  end
  return out:sub(1, 32)
end

local function emitEvent(payloadTable)
  print("[NOHESI_EVENT]" .. jsonEncode(payloadTable))
end

local function sendChat(player_id, message)
  if type(MP) == "table" and type(MP.SendChatMessage) == "function" then
    pcall(MP.SendChatMessage, player_id, message)
  end
end

local function triggerClient(player_id, eventName, payloadTable)
  if type(MP) == "table" and type(MP.TriggerClientEvent) == "function" then
    local data = type(payloadTable) == "string" and payloadTable or jsonEncode(payloadTable)
    pcall(MP.TriggerClientEvent, player_id, eventName, data)
  end
end

-- ============================================================================
-- Config & Persistent Spawns Storage
-- ============================================================================

local function loadConfig()
  for k, v in pairs(DEFAULT_CONFIG) do
    config[k] = v
  end

  local content = nil
  local loadedPath = nil
  for i = 1, #CONFIG_PATHS do
    local f = io.open(CONFIG_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = CONFIG_PATHS[i]
      break
    end
  end

  if loadedPath == CONFIG_PATHS[2] then
    activeSpawnsFilePath = SPAWNS_PATHS[2]
  else
    activeSpawnsFilePath = SPAWNS_PATHS[1]
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content)
    if type(parsed) == "table" then
      if type(parsed.presetId) == "string" and parsed.presetId ~= "" then config.presetId = parsed.presetId end
      if type(parsed.mapId) == "string" and parsed.mapId ~= "" then config.mapId = parsed.mapId end
      if type(parsed.customMapPath) == "string" then config.customMapPath = parsed.customMapPath end
      if tonumber(parsed.trafficCount) then config.trafficCount = math.floor(clamp(tonumber(parsed.trafficCount), 0, 40)) end
      if tonumber(parsed.trafficSpeedKmh) then config.trafficSpeedKmh = clamp(tonumber(parsed.trafficSpeedKmh), 30, 300) end
      if tonumber(parsed.trafficRisk) then config.trafficRisk = clamp(tonumber(parsed.trafficRisk), 0.05, 1.5) end
      if parsed.trafficAiMode == "traffic" or parsed.trafficAiMode == "random" then config.trafficAiMode = parsed.trafficAiMode end
      if tonumber(parsed.minScoreSpeedKmh) then config.minScoreSpeedKmh = clamp(tonumber(parsed.minScoreSpeedKmh), 20, 250) end
      if tonumber(parsed.nearMissDistanceM) then config.nearMissDistanceM = clamp(tonumber(parsed.nearMissDistanceM), 0.8, 10.0) end
      if tonumber(parsed.closeCallDistanceM) then config.closeCallDistanceM = clamp(tonumber(parsed.closeCallDistanceM), 0.4, 8.0) end
      if config.closeCallDistanceM > config.nearMissDistanceM then config.closeCallDistanceM = config.nearMissDistanceM end
      if tonumber(parsed.multiplierDecaySec) then config.multiplierDecaySec = clamp(tonumber(parsed.multiplierDecaySec), 1.0, 30.0) end
      if type(parsed.crashResetsCombo) == "boolean" then config.crashResetsCombo = parsed.crashResetsCombo end
      if type(parsed.autoSpawnTraffic) == "boolean" then config.autoSpawnTraffic = parsed.autoSpawnTraffic end
      if type(parsed.smartTrafficVariance) == "boolean" then config.smartTrafficVariance = parsed.smartTrafficVariance end
      if type(parsed.smartTrafficRecycle) == "boolean" then config.smartTrafficRecycle = parsed.smartTrafficRecycle end
      if type(parsed.simpleTrafficVehicles) == "boolean" then config.simpleTrafficVehicles = parsed.simpleTrafficVehicles end
      if type(parsed.starterVehicleEnabled) == "boolean" then config.starterVehicleEnabled = parsed.starterVehicleEnabled end
      if type(parsed.starterVehicleModel) == "string" then config.starterVehicleModel = parsed.starterVehicleModel end
      if type(parsed.starterVehicleConfig) == "string" then config.starterVehicleConfig = parsed.starterVehicleConfig end
      if type(parsed.activeSpawnZoneId) == "string" and parsed.activeSpawnZoneId ~= "" then
        config.activeSpawnZoneId = parsed.activeSpawnZoneId
      end
      print("[NoHesi] Loaded v2 server config from " .. tostring(loadedPath))
      activeSpawnZoneId = config.activeSpawnZoneId or "default"
      return
    end
  end

  activeSpawnZoneId = config.activeSpawnZoneId or "default"
  print("[NoHesi] Using default NoHesi v2 server config.")
end

local function sanitizeZone(raw, fallbackCreator)
  if type(raw) ~= "table" or type(raw.pos) ~= "table" then
    return nil
  end
  local px = tonumber(raw.pos.x)
  local py = tonumber(raw.pos.y)
  local pz = tonumber(raw.pos.z)
  if not px or not py or not pz then
    return nil
  end

  local rot = type(raw.rot) == "table" and raw.rot or {}
  local rx = tonumber(rot.x) or 0
  local ry = tonumber(rot.y) or 0
  local rz = tonumber(rot.z) or 0
  local rw = tonumber(rot.w) or 1

  local name = trim(tostring(raw.name or ""))
  if name == "" then
    name = "Spawn #" .. tostring(#customSpawns + 1)
  end
  name = name:sub(1, 40)

  local id = trim(tostring(raw.id or ""))
  if id == "" then
    id = slugify(name)
  else
    id = slugify(id)
  end

  local zone = {
    id = id,
    name = name,
    map = type(raw.map) == "string" and raw.map or (config.mapId or ""),
    pos = { x = px, y = py, z = pz },
    rot = { x = rx, y = ry, z = rz, w = rw },
    createdBy = type(raw.createdBy) == "string" and raw.createdBy ~= "" and raw.createdBy or (fallbackCreator or "Server"),
  }

  if type(raw.forward) == "table" and tonumber(raw.forward.x) then
    zone.forward = {
      x = tonumber(raw.forward.x),
      y = tonumber(raw.forward.y) or 1,
      z = tonumber(raw.forward.z) or 0,
    }
  end
  if type(raw.up) == "table" and tonumber(raw.up.x) then
    zone.up = {
      x = tonumber(raw.up.x),
      y = tonumber(raw.up.y) or 0,
      z = tonumber(raw.up.z) or 1,
    }
  end

  return zone
end

local function loadSpawns()
  customSpawns = {}
  local content = nil
  local loadedPath = nil
  for i = 1, #SPAWNS_PATHS do
    local f = io.open(SPAWNS_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = SPAWNS_PATHS[i]
      break
    end
  end

  if loadedPath then
    activeSpawnsFilePath = loadedPath
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content)
    if type(parsed) == "table" then
      if type(parsed.activeZoneId) == "string" and parsed.activeZoneId ~= "" then
        activeSpawnZoneId = parsed.activeZoneId
        config.activeSpawnZoneId = activeSpawnZoneId
      end
      local list = type(parsed.zones) == "table" and parsed.zones or {}
      for i = 1, #list do
        local z = sanitizeZone(list[i], "Server")
        if z then
          customSpawns[#customSpawns + 1] = z
        end
      end
      print("[NoHesi] Loaded " .. tostring(#customSpawns) .. " custom spawn zone(s) from " .. tostring(loadedPath))
    end
  end
end

local function saveSpawns()
  local payload = {
    activeZoneId = activeSpawnZoneId,
    zones = markArray(customSpawns),
  }
  local encoded = pureJsonEncode(payload)

  local candidates = { activeSpawnsFilePath, SPAWNS_PATHS[1], SPAWNS_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      local f = io.open(p, "w")
      if f then
        f:write(encoded .. "\n")
        f:close()
        activeSpawnsFilePath = p
        return true
      end
    end
  end
  print("[NoHesi] Warning: could not persist spawns.json")
  return false
end

local function findCustomZone(query)
  if type(query) ~= "string" or query == "" then
    return nil
  end
  local q = query:lower()
  -- Exact id or name match first
  for i = 1, #customSpawns do
    local z = customSpawns[i]
    if z.id:lower() == q or z.name:lower() == q then
      return z
    end
  end
  -- Partial substring match
  for i = 1, #customSpawns do
    local z = customSpawns[i]
    if z.id:lower():find(q, 1, true) or z.name:lower():find(q, 1, true) then
      return z
    end
  end
  return nil
end

-- ============================================================================
-- Spawn Slot Allocator (Anti-Overlap Formation Grid)
-- ============================================================================

local function allocateSlot(pid)
  if playerSlots[pid] ~= nil then
    return playerSlots[pid]
  end
  local slot = 0
  while usedSlots[slot] ~= nil do
    slot = slot + 1
  end
  usedSlots[slot] = pid
  playerSlots[pid] = slot
  return slot
end

local function releaseSlot(pid)
  local slot = playerSlots[pid]
  if slot ~= nil then
    usedSlots[slot] = nil
    playerSlots[pid] = nil
  end
end

-- ============================================================================
-- Player Tracking & Broadcasts
-- ============================================================================

local function safeGetPlayerName(player_id)
  if type(MP) == "table" and type(MP.GetPlayerName) == "function" then
    local ok, name = pcall(MP.GetPlayerName, player_id)
    if ok and type(name) == "string" and name ~= "" then
      return name
    end
  end
  if onlinePlayers[player_id] and onlinePlayers[player_id].name then
    return onlinePlayers[player_id].name
  end
  return "Player_" .. tostring(player_id)
end

local function ensurePlayerTracked(player_id)
  local pid = tonumber(player_id) or 0
  local name = safeGetPlayerName(pid)

  onlinePlayers[pid] = {
    id = pid,
    name = name,
  }

  allocateSlot(pid)

  local entry = scoresByName[name]
  if not entry then
    entry = {
      id = pid,
      name = name,
      score = 0,
      bestScore = 0,
      multiplier = 1.0,
      nearMisses = 0,
      speedKmh = 0,
    }
    scoresByName[name] = entry
  else
    entry.id = pid
  end

  return entry
end

local function buildPlayerList()
  local list = markArray({})
  for _, p in pairs(onlinePlayers) do
    list[#list + 1] = {
      id = p.id,
      name = p.name,
    }
  end
  table.sort(list, function(a, b)
    return a.id < b.id
  end)
  return list
end

local function buildSortedLeaderboard()
  local entries = markArray({})
  for _, entry in pairs(scoresByName) do
    local isOnline = (onlinePlayers[entry.id] ~= nil and onlinePlayers[entry.id].name == entry.name)
    if isOnline or (entry.bestScore or 0) > 0 then
      entries[#entries + 1] = {
        id = entry.id,
        name = entry.name,
        score = math.floor(entry.score or 0),
        bestScore = math.floor(entry.bestScore or 0),
        multiplier = round2(entry.multiplier or 1.0),
        nearMisses = math.floor(entry.nearMisses or 0),
        speedKmh = math.floor(entry.speedKmh or 0),
      }
    end
  end

  table.sort(entries, function(a, b)
    if a.bestScore ~= b.bestScore then
      return a.bestScore > b.bestScore
    end
    if a.score ~= b.score then
      return a.score > b.score
    end
    return a.name < b.name
  end)

  return entries
end

local function sendConfigToClient(player_id)
  triggerClient(player_id, "NoHesi_ConfigSync", config)
end

local function sendSpawnAssign(player_id, zoneOverride, shouldTeleport)
  local pid = tonumber(player_id) or 0
  local slot = allocateSlot(pid)
  local name = safeGetPlayerName(pid)
  local targetZone = zoneOverride or findCustomZone(activeSpawnZoneId)

  triggerClient(pid, "NoHesi_SpawnAssign", {
    slot = slot,
    playerName = name,
    activeZoneId = activeSpawnZoneId,
    zone = targetZone,
    zones = markArray(customSpawns),
    teleport = shouldTeleport == true,
  })
end

local function broadcastSpawnsSync()
  triggerClient(-1, "NoHesi_SpawnsSync", {
    activeZoneId = activeSpawnZoneId,
    zones = markArray(customSpawns),
  })
end

local function broadcastLeaderboard(force)
  local now = os.clock()
  if not force and (now - lastLeaderboardBroadcast) < LEADERBOARD_THROTTLE_SEC then
    return
  end
  lastLeaderboardBroadcast = now

  local entries = buildSortedLeaderboard()
  triggerClient(-1, "NoHesi_Leaderboard", entries)
  emitEvent({
    type = "leaderboard",
    entries = entries,
  })
end

local function broadcastPlayers()
  emitEvent({
    type = "players",
    players = buildPlayerList(),
  })
end

-- ============================================================================
-- Global BeamMP Event Handlers
-- ============================================================================

function nohesi_onPlayerJoin(player_id)
  local pid = tonumber(player_id) or 0
  ensurePlayerTracked(pid)
  sendConfigToClient(pid)
  sendSpawnAssign(pid, nil, false)
  broadcastPlayers()
  broadcastLeaderboard(true)

  sendChat(
    pid,
    string.format(
      "[NoHesi v2] Bem-vindo! Slot #%d pronto. Tráfego arranca sozinho — acelera >%d km/h! (/nohesi para comandos)",
      (playerSlots[pid] or 0) + 1,
      math.floor(config.minScoreSpeedKmh)
    )
  )
end

function nohesi_onPlayerDisconnect(player_id)
  local pid = tonumber(player_id) or 0
  local p = onlinePlayers[pid]
  if p then
    local entry = scoresByName[p.name]
    if entry then
      entry.speedKmh = 0
      if (entry.bestScore or 0) <= 0 then
        scoresByName[p.name] = nil
      end
    end
    onlinePlayers[pid] = nil
  end
  releaseSlot(pid)
  broadcastPlayers()
  broadcastLeaderboard(true)
end

function nohesi_onRequestConfig(player_id, data)
  local pid = tonumber(player_id) or 0
  ensurePlayerTracked(pid)
  sendConfigToClient(pid)
  sendSpawnAssign(pid, nil, false)

  local entries = buildSortedLeaderboard()
  triggerClient(pid, "NoHesi_Leaderboard", entries)
end

function nohesi_onPing(player_id, data)
  local pid = tonumber(player_id) or 0
  local payload = type(data) == "string" and data or tostring(data or "")
  triggerClient(pid, "NoHesi_Pong", payload)
end

function nohesi_onScoreUpdate(player_id, data)
  local entry = ensurePlayerTracked(player_id)
  local parsed = jsonDecode(data)
  if type(parsed) ~= "table" then
    return
  end

  local newScore = math.max(0, math.floor(tonumber(parsed.score) or 0))
  local newBest = math.max(0, math.floor(tonumber(parsed.bestScore) or 0))
  local newMult = round2(clamp(tonumber(parsed.multiplier) or 1.0, 1.0, 10.0))
  local newNearMisses = math.max(0, math.floor(tonumber(parsed.nearMisses) or 0))
  local newSpeed = math.max(0, math.floor(tonumber(parsed.speedKmh) or 0))

  entry.score = newScore
  entry.bestScore = math.max(entry.bestScore or 0, newBest, newScore)
  entry.multiplier = newMult
  entry.nearMisses = newNearMisses
  entry.speedKmh = newSpeed

  broadcastLeaderboard(false)
end

function nohesi_onNearMiss(player_id, data)
  local entry = ensurePlayerTracked(player_id)
  local parsed = jsonDecode(data)
  if type(parsed) ~= "table" then
    return
  end

  local kind = (type(parsed.kind) == "string" and VALID_BONUS_KINDS[parsed.kind])
    and parsed.kind
    or "near_miss"
  local pts = math.max(0, math.floor(tonumber(parsed.points) or 0))
  local mult = round2(clamp(tonumber(parsed.multiplier) or entry.multiplier or 1.0, 1.0, 10.0))
  local spd = math.max(0, math.floor(tonumber(parsed.speedKmh) or entry.speedKmh or 0))

  emitEvent({
    type = "near_miss",
    playerName = entry.name,
    kind = kind,
    points = pts,
    multiplier = mult,
    speedKmh = spd,
  })
end

function nohesi_onSaveSpawn(player_id, data)
  local entry = ensurePlayerTracked(player_id)
  local parsed = jsonDecode(data)
  if type(parsed) ~= "table" then
    return
  end

  local zone = sanitizeZone(parsed, entry.name)
  if not zone then
    sendChat(player_id, "[NoHesi] Coordenadas de spawn inválidas.")
    return
  end

  -- Upsert custom zone by id
  local replaced = false
  for i = 1, #customSpawns do
    if customSpawns[i].id == zone.id then
      customSpawns[i] = zone
      replaced = true
      break
    end
  end
  if not replaced then
    if #customSpawns >= MAX_SAVED_SPAWNS then
      table.remove(customSpawns, 1)
    end
    customSpawns[#customSpawns + 1] = zone
  end

  activeSpawnZoneId = zone.id
  config.activeSpawnZoneId = zone.id
  saveSpawns()
  broadcastSpawnsSync()

  sendChat(
    -1,
    string.format("[NoHesi] %s guardou novo Spawn '%s'! Usa /tp %s ou o Painel HUD.", entry.name, zone.name, zone.name)
  )
  print(string.format("[NoHesi] Custom spawn '%s' (%s) saved by %s", zone.name, zone.id, entry.name))
end

function nohesi_onChatMessage(player_id, player_name, message)
  local msg = trim(message)
  if msg == "" or msg:sub(1, 1) ~= "/" then
    return 0
  end

  local cmd, rest = msg:match("^(/[%w_]+)%s*(.*)$")
  if not cmd then
    return 0
  end
  cmd = cmd:lower()
  rest = trim(rest or "")

  if cmd == "/nohesi" then
    sendChat(
      player_id,
      "[NoHesi v2] Comandos: /lb (Leaderboard) | /spawns | /setspawn <nome> | /tp <nome> | /car (Carro da Sala) | /traffic"
    )
    return 1
  elseif cmd == "/leaderboard" or cmd == "/lb" then
    local entries = buildSortedLeaderboard()
    if #entries == 0 then
      sendChat(player_id, "[NoHesi] Ainda sem pontuações registadas.")
    else
      sendChat(player_id, "[NoHesi] --- TOP 5 LEADERBOARD ---")
      local limit = math.min(5, #entries)
      for i = 1, limit do
        local e = entries[i]
        sendChat(
          player_id,
          string.format("#%d %s - Best: %d | Combo: x%.1f | NM: %d", i, e.name, e.bestScore, e.multiplier, e.nearMisses)
        )
      end
    end
    return 1
  elseif cmd == "/spawns" then
    if #customSpawns == 0 then
      sendChat(
        player_id,
        "[NoHesi] Sem spawns custom guardados (ativo: default). Usa /setspawn <nome> ou 'Guardar Spawn' no HUD!"
      )
    else
      local names = {}
      for i = 1, #customSpawns do
        local marker = (customSpawns[i].id == activeSpawnZoneId) and "*" or ""
        names[#names + 1] = marker .. customSpawns[i].name
      end
      sendChat(
        player_id,
        "[NoHesi] Spawns da sala (*=ativo): " .. table.concat(names, ", ") .. " | Usa /tp <nome>"
      )
    end
    return 1
  elseif cmd == "/setspawn" then
    local spotName = rest ~= "" and rest:sub(1, 36) or ("Highway Spot #" .. tostring(#customSpawns + 1))
    triggerClient(player_id, "NoHesi_RequestSaveSpawn", { name = spotName })
    sendChat(player_id, "[NoHesi] A guardar posição atual como spawn '" .. spotName .. "'...")
    return 1
  elseif cmd == "/tp" then
    if rest == "" or rest:lower() == "default" then
      local zone = (rest:lower() == "default") and { id = "default", name = "Default" } or findCustomZone(activeSpawnZoneId)
      sendSpawnAssign(player_id, zone or { id = "default", name = "Default" }, true)
      sendChat(player_id, "[NoHesi] A teleportar em formação (Slot #" .. tostring((playerSlots[tonumber(player_id) or 0] or 0) + 1) .. ")...")
    else
      local zone = findCustomZone(rest)
      if zone then
        sendSpawnAssign(player_id, zone, true)
        sendChat(player_id, "[NoHesi] A teleportar para '" .. zone.name .. "' em formação!")
      else
        -- Allow teleporting to native map SpawnSphere by name
        sendSpawnAssign(player_id, { id = rest, name = rest, objectname = rest }, true)
        sendChat(player_id, "[NoHesi] A procurar spawn '" .. rest .. "' no mapa...")
      end
    end
    return 1
  elseif cmd == "/car" then
    triggerClient(player_id, "NoHesi_RespawnCar", "")
    sendChat(
      player_id,
      "[NoHesi] A carregar carro da sala (" .. tostring(config.starterVehicleModel or "etkc") .. ")..."
    )
    return 1
  elseif cmd == "/traffic" then
    sendChat(
      player_id,
      string.format(
        "[NoHesi v2] Preset: %s | Tráfego: %d carros @ %d km/h (Risco %.2f, Modo %s) | Variance: %s | Recycle: %s | Vel. Min: %d km/h",
        tostring(config.presetId or "nohesi_classic"),
        config.trafficCount,
        math.floor(config.trafficSpeedKmh),
        config.trafficRisk,
        tostring(config.trafficAiMode),
        config.smartTrafficVariance and "ON" or "OFF",
        config.smartTrafficRecycle and "ON" or "OFF",
        math.floor(config.minScoreSpeedKmh)
      )
    )
    return 1
  end

  return 0
end

function onInit()
  if initialized then
    return
  end
  initialized = true

  loadConfig()
  loadSpawns()

  if type(MP) == "table" and type(MP.RegisterEvent) == "function" then
    MP.RegisterEvent("onPlayerJoin", "nohesi_onPlayerJoin")
    MP.RegisterEvent("onPlayerDisconnect", "nohesi_onPlayerDisconnect")
    MP.RegisterEvent("onChatMessage", "nohesi_onChatMessage")
    MP.RegisterEvent("NoHesi_RequestConfig", "nohesi_onRequestConfig")
    MP.RegisterEvent("NoHesi_Ping", "nohesi_onPing")
    MP.RegisterEvent("NoHesi_ScoreUpdate", "nohesi_onScoreUpdate")
    MP.RegisterEvent("NoHesi_NearMiss", "nohesi_onNearMiss")
    MP.RegisterEvent("NoHesi_SaveSpawn", "nohesi_onSaveSpawn")

    if type(MP.GetPlayers) == "function" then
      local ok, current = pcall(MP.GetPlayers)
      if ok and type(current) == "table" then
        for pid, _ in pairs(current) do
          ensurePlayerTracked(pid)
          sendConfigToClient(pid)
          sendSpawnAssign(pid, nil, false)
        end
      end
    end
  end

  broadcastPlayers()
  broadcastLeaderboard(true)
  print("[NoHesi] BeamMP v2.0 Server plugin initialized.")
end
