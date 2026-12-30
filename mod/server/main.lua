-- NoHesi Gamemode - BeamMP Server Plugin (Lua 5.3)
-- Manages shared NoHesi config sync, live leaderboard, chat commands,
-- and emits structured single-line [NOHESI_EVENT] telemetry to stdout.

local CONFIG_PATHS = {
  "Resources/Server/NoHesi/config.json",
  "config.json",
}

local DEFAULT_CONFIG = {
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

local LEADERBOARD_THROTTLE_SEC = 1.0

local config = {}
local onlinePlayers = {}  -- [player_id] = { id, name }
local scoresByName = {}   -- [playerName] = { id, name, score, bestScore, multiplier, nearMisses, speedKmh }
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

local function round1(val)
  return math.floor(val * 10 + 0.5) / 10
end

local function trim(s)
  if type(s) ~= "string" then return "" end
  return (s:gsub("^%s+", ""):gsub("%s+$", ""))
end

local function emitEvent(payloadTable)
  print("[NOHESI_EVENT]" .. jsonEncode(payloadTable))
end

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

  if content and content ~= "" then
    local parsed = jsonDecode(content)
    if type(parsed) == "table" then
      if type(parsed.mapId) == "string" and parsed.mapId ~= "" then config.mapId = parsed.mapId end
      if type(parsed.customMapPath) == "string" then config.customMapPath = parsed.customMapPath end
      if tonumber(parsed.trafficCount) then config.trafficCount = math.floor(clamp(tonumber(parsed.trafficCount), 0, 40)) end
      if type(parsed.autoSpawnTraffic) == "boolean" then config.autoSpawnTraffic = parsed.autoSpawnTraffic end
      if tonumber(parsed.trafficSpeedKmh) then config.trafficSpeedKmh = clamp(tonumber(parsed.trafficSpeedKmh), 30, 300) end
      if tonumber(parsed.trafficRisk) then config.trafficRisk = clamp(tonumber(parsed.trafficRisk), 0.05, 1.5) end
      if parsed.trafficAiMode == "traffic" or parsed.trafficAiMode == "random" then config.trafficAiMode = parsed.trafficAiMode end
      if tonumber(parsed.minScoreSpeedKmh) then config.minScoreSpeedKmh = clamp(tonumber(parsed.minScoreSpeedKmh), 20, 250) end
      if tonumber(parsed.nearMissDistanceM) then config.nearMissDistanceM = clamp(tonumber(parsed.nearMissDistanceM), 0.8, 10.0) end
      if tonumber(parsed.closeCallDistanceM) then config.closeCallDistanceM = clamp(tonumber(parsed.closeCallDistanceM), 0.4, 8.0) end
      if config.closeCallDistanceM > config.nearMissDistanceM then config.closeCallDistanceM = config.nearMissDistanceM end
      if tonumber(parsed.multiplierDecaySec) then config.multiplierDecaySec = clamp(tonumber(parsed.multiplierDecaySec), 1.0, 30.0) end
      if type(parsed.crashResetsCombo) == "boolean" then config.crashResetsCombo = parsed.crashResetsCombo end
      print("[NoHesi] Loaded server config from " .. tostring(loadedPath))
      return
    end
  end

  print("[NoHesi] Using default NoHesi server config.")
end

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
        multiplier = round1(entry.multiplier or 1.0),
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
  if type(MP) == "table" and type(MP.TriggerClientEvent) == "function" then
    pcall(MP.TriggerClientEvent, player_id, "NoHesi_ConfigSync", jsonEncode(config))
  end
end

local function broadcastLeaderboard(force)
  local now = os.clock()
  if not force and (now - lastLeaderboardBroadcast) < LEADERBOARD_THROTTLE_SEC then
    return
  end
  lastLeaderboardBroadcast = now

  local entries = buildSortedLeaderboard()
  if type(MP) == "table" and type(MP.TriggerClientEvent) == "function" then
    pcall(MP.TriggerClientEvent, -1, "NoHesi_Leaderboard", jsonEncode(entries))
  end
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

local function sendChat(player_id, message)
  if type(MP) == "table" and type(MP.SendChatMessage) == "function" then
    pcall(MP.SendChatMessage, player_id, message)
  end
end

-- ============================================================================
-- Global BeamMP Event Handlers
-- ============================================================================

function nohesi_onPlayerJoin(player_id)
  ensurePlayerTracked(player_id)
  sendConfigToClient(player_id)
  broadcastPlayers()
  broadcastLeaderboard(true)
  sendChat(
    player_id,
    string.format(
      "[NoHesi] Bem-vindo! O tráfego arranca sozinho — acelera >%d km/h e passa rente aos carros! (/lb para ver a Leaderboard)",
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
  broadcastPlayers()
  broadcastLeaderboard(true)
end

function nohesi_onRequestConfig(player_id, data)
  ensurePlayerTracked(player_id)
  sendConfigToClient(player_id)

  local entries = buildSortedLeaderboard()
  if type(MP) == "table" and type(MP.TriggerClientEvent) == "function" then
    pcall(MP.TriggerClientEvent, player_id, "NoHesi_Leaderboard", jsonEncode(entries))
  end
end

function nohesi_onScoreUpdate(player_id, data)
  local entry = ensurePlayerTracked(player_id)
  local parsed = jsonDecode(data)
  if type(parsed) ~= "table" then
    return
  end

  local newScore = math.max(0, math.floor(tonumber(parsed.score) or 0))
  local newBest = math.max(0, math.floor(tonumber(parsed.bestScore) or 0))
  local newMult = round1(clamp(tonumber(parsed.multiplier) or 1.0, 1.0, 10.0))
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

  local kind = parsed.kind == "close_call" and "close_call" or "near_miss"
  local pts = math.max(0, math.floor(tonumber(parsed.points) or 0))
  local mult = round1(clamp(tonumber(parsed.multiplier) or entry.multiplier or 1.0, 1.0, 10.0))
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

function nohesi_onChatMessage(player_id, player_name, message)
  local msg = trim(message)
  if msg == "" or msg:sub(1, 1) ~= "/" then
    return 0
  end

  local cmd = msg:match("^(/[%w_]+)")
  if not cmd then
    return 0
  end
  cmd = cmd:lower()

  if cmd == "/nohesi" then
    sendChat(player_id, "[NoHesi] Comandos: /lb (Top 5 Leaderboard) | /traffic (Config trafego) | O tráfego arranca sozinho! Adiciona 'NoHesi HUD' em ESC > Aplicações de Interface para HUD completa.")
    return 1
  elseif cmd == "/leaderboard" or cmd == "/lb" then
    local entries = buildSortedLeaderboard()
    if #entries == 0 then
      sendChat(player_id, "[NoHesi] Ainda sem pontuacoes registadas.")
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
  elseif cmd == "/traffic" then
    sendChat(
      player_id,
      string.format(
        "[NoHesi] Trafego: %d carros | Alvo: %d km/h | Risco: %.2f | Modo: %s | Vel. Min: %d km/h",
        config.trafficCount,
        math.floor(config.trafficSpeedKmh),
        config.trafficRisk,
        tostring(config.trafficAiMode),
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

  if type(MP) == "table" and type(MP.RegisterEvent) == "function" then
    MP.RegisterEvent("onPlayerJoin", "nohesi_onPlayerJoin")
    MP.RegisterEvent("onPlayerDisconnect", "nohesi_onPlayerDisconnect")
    MP.RegisterEvent("onChatMessage", "nohesi_onChatMessage")
    MP.RegisterEvent("NoHesi_RequestConfig", "nohesi_onRequestConfig")
    MP.RegisterEvent("NoHesi_ScoreUpdate", "nohesi_onScoreUpdate")
    MP.RegisterEvent("NoHesi_NearMiss", "nohesi_onNearMiss")

    if type(MP.GetPlayers) == "function" then
      local ok, current = pcall(MP.GetPlayers)
      if ok and type(current) == "table" then
        for pid, _ in pairs(current) do
          ensurePlayerTracked(pid)
          sendConfigToClient(pid)
        end
      end
    end
  end

  broadcastPlayers()
  broadcastLeaderboard(true)
  print("[NoHesi] BeamMP Server plugin initialized.")
end
