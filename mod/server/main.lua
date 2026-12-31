-- NoHesi v4.8.0 Gamemode - BeamMP Server Plugin (Lua 5.3)
-- Manages shared NoHesi config sync, spawn slot allocation (anti-overlap),
-- persistent custom spawn zones (spawns.json), persistent records (records.json),
-- Speed Traps, Timed Point Duels, Host/Admin synced room environment,
-- live leaderboard, bonus events, chat commands, and [NOHESI_EVENT] telemetry.

local CONFIG_PATHS = {
  "Resources/Server/NoHesi/config.json",
  "config.json",
}

local SPAWNS_PATHS = {
  "Resources/Server/NoHesi/spawns.json",
  "spawns.json",
}

local RECORDS_PATHS = {
  "Resources/Server/NoHesi/records.json",
  "records.json",
}

local BARRIERS_FILE = "Resources/Server/NoHesi/barriers.json"
local BARRIERS_PATHS = {
  BARRIERS_FILE,
  "barriers.json",
}

local DEFAULT_CONFIG = {
  presetId = "nohesi_classic",
  mapId = "west_coast_usa",
  customMapPath = "",
  trafficCount = 12,
  trafficSpeedKmh = 110,
  trafficRisk = 0.6,
  trafficAiMode = "traffic",
  trafficAiStyle = "highway_flow",
  modernTrafficFleet = true,
  trafficSignalsAndLights = true,
  trafficPoliceEnabled = false,
  minScoreSpeedKmh = 80,
  nearMissDistanceM = 2.6,
  closeCallDistanceM = 1.6,
  multiplierDecaySec = 5.0,
  crashResetsCombo = true,
  autoSpawnTraffic = true,
  smartTrafficVariance = true,
  smartTrafficRecycle = true,
  simpleTrafficVehicles = true,
  starterVehicleEnabled = true,
  starterVehicleModel = "etkc",
  starterVehicleConfig = "",
  activeSpawnZoneId = "default",
  adminPlayers = {},
  allowGuestDuels = false,
}

-- Canonical server-side Speed Trap allowlist (1:1 match with client main.lua)
local SPEED_TRAPS_BY_MAP = {
  c1 = {
    { id = "c1_shibaura", name = "Shibaura Straight" },
    { id = "c1_tatsumi", name = "Tatsumi Straight" },
    { id = "c1_yotsuya", name = "Yotsuyakamicho" },
    { id = "c1_haneda", name = "Haneda Wangan" },
    { id = "c1_shin", name = "Shin-yamashita" },
  },
  west_coast_usa = {
    { id = "wcusa_highway_n", name = "Belasco Highway North" },
    { id = "wcusa_highway_s", name = "Belasco Bridge Straight" },
  },
  italy = {
    { id = "italy_autostrada_w", name = "Autostrada West" },
    { id = "italy_airport_run", name = "Aeroporto Straight" },
  },
}

local CANONICAL_SPEED_TRAPS = {}
for mapKey, trapList in pairs(SPEED_TRAPS_BY_MAP) do
  for i = 1, #trapList do
    local t = trapList[i]
    CANONICAL_SPEED_TRAPS[t.id] = {
      id = t.id,
      name = t.name,
      mapId = mapKey,
    }
  end
end

-- Known Shutoko C1 spawn zones protected from custom barrier trapping
local KNOWN_C1_SPAWN_ZONES = {
  { name = "Tatsumi 1st PA", x = 5932.34, y = 4667.84, z = 874.49 },
  { name = "Shibaura PA", x = 1102.37, y = 4709.02, z = 874.11 },
  { name = "Yotsuyakamicho", x = 831.67, y = -4062.70, z = 849.90 },
  { name = "Shin-yamashita", x = -8443.49, y = -16068.25, z = 866.72 },
  { name = "Hanedakuko", x = 3819.65, y = -5113.19, z = 852.16 },
}

local BARRIER_SPAWN_EXCLUSION_RADIUS_M = 35.0
local BARRIER_SPAWN_EXCLUSION_DZ_M = 18.0

local VALID_TRAFFIC_STYLES = {
  realistic = true,
  highway_flow = true,
  aggressive = true,
}

local VALID_BONUS_KINDS = {
  near_miss = true,
  close_call = true,
  wrong_way = true,
  thread_needle = true,
  speed_demon = true,
  speed_trap = true,
  tandem = true,
}

local VALID_ENV_PRESETS = {
  midnight = true,
  sunset = true,
  day = true,
  rain = true,
}

local LEADERBOARD_THROTTLE_SEC = 1
local RECORDS_SAVE_THROTTLE_SEC = 10
local MAX_SAVED_SPAWNS = 30
local MAX_CUSTOM_BARRIERS = 30
local MAX_BARRIERS_PAYLOAD_BYTES = 16384
local MAX_RECORDS_PLAYERS = 256
local MAX_SPEED_TRAPS = 64
local MIN_SPEED_TRAP_KMH = 150
local MAX_SPEED_TRAP_KMH = 460
local MAX_PING_BYTES = 64
local MAX_JSON_PAYLOAD_BYTES = 4096
local MAX_FILE_JSON_BYTES = 262144
local MAX_JSON_DEPTH = 16
local MAX_SCORES_ENTRIES = 128
local LEADERBOARD_MAX_ENTRIES = 25
local MAX_SCORE = 1000000000
local MAX_NEAR_MISSES = 1000000
local MAX_SPEED_KMH = 460
local MAX_NEAR_MISS_POINTS = 25000

local ANTI_CHEAT = {
  SCORE_REFILL_PER_SEC = 3500,
  SCORE_MAX_BURST = 18000,
  COMBO_REFILL_PER_SEC = 2000,
  COMBO_MAX_BURST = 18000,
  COMBO_GRACE_SEC = 2,
  NM_REFILL_PER_SEC = 2.0,
  NM_MAX_BURST = 4,
  MIN_SPEED_RATIO = 0.85,
  MAX_REPORTED_SPEED_KMH = 520,
  WARN_THROTTLE_SEC = 10,
}

local DUEL_LIMITS = {
  MIN_DURATION_SEC = 60,
  MAX_DURATION_SEC = 900,
  DEFAULT_DURATION_SEC = 120,
  COOLDOWN_SEC = 20,
}

local config = {}
local serverIpcToken = ""
local pinnedHostKey = nil
local adminPlayersLookup = {} -- [lowerName] = true
local onlinePlayers = {}   -- [player_id] = { id, name, identityKey }
local scoresByName = {}    -- [playerName] = { id, name, score, bestScore, multiplier, nearMisses, maxRunNearMisses, speedKmh, lastScoreUpdateAt, lastScoreBudgetAt, scoreBudget, comboBudget, nearMissBudget, lastValidatedNmAt, lastAntiCheatWarnAt }
local playerSlots = {}     -- [player_id] = slot (0..N)
local usedSlots = {}       -- [slot] = player_id
local rateBuckets = {}     -- [player_id] = { [bucketKey] = { tokens, lastTs } }
local customSpawns = {}    -- array of { id, name, map, pos, rot, forward?, up?, createdBy }
local activeSpawnZoneId = "default"
local activeSpawnsFilePath = SPAWNS_PATHS[1]
local activeRecordsFilePath = RECORDS_PATHS[1]
local activeBarriersFilePath = BARRIERS_FILE
local barriersState = {
  loopEnabled = true,
  customBarriers = {},
}
local records = {
  players = {},            -- [playerName] = { bestScore, maxMultiplier, totalNearMisses, topSpeedKmh }
  speedTraps = {},         -- [trapId] = { trapName, holder, speedKmh, vehicle, ts }
}
local recordsDirty = false
local lastRecordsSaveAt = 0
local duelState = {
  active = false,
  durationSec = 120,
  startedAt = 0,
  endsAt = 0,
  lastEndedAt = 0,
  startedBy = "",
  baselineScores = {},     -- [playerName] = score at duel start
  lastScores = {},         -- [playerName] = last observed score during duel
  duelPoints = {},         -- [playerName] = accumulated duel points
  standings = {},
  winnerName = "",
  winnerScore = 0,
}
local roomEnv = nil        -- { presetId, hour24, play, setBy }
local lastLeaderboardBroadcast = 0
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
    return (string.format("%.10g", val):gsub(",", "."))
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

-- Pure-Lua JSON Decoder (RFC 8259 subset) with strict nesting depth cap
local function exceedsJsonDepth(str, maxDepth)
  local depth = 0
  local inString = false
  local escaped = false
  for i = 1, #str do
    local b = str:byte(i)
    if inString then
      if escaped then
        escaped = false
      elseif b == 92 then -- '\'
        escaped = true
      elseif b == 34 then -- '"'
        inString = false
      end
    else
      if b == 34 then -- '"'
        inString = true
      elseif b == 123 or b == 91 then -- '{' or '['
        depth = depth + 1
        if depth > maxDepth then
          return true
        end
      elseif b == 125 or b == 93 then -- '}' or ']'
        depth = depth - 1
        if depth < 0 then
          return true
        end
      end
    end
  end
  return false
end

local function pureJsonDecode(str, maxDepth)
  if type(str) ~= "string" then
    return nil
  end
  maxDepth = maxDepth or MAX_JSON_DEPTH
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
        if pos > len then
          error("json_unterminated_string")
        end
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
          if #hex ~= 4 or not hex:match("^%x%x%x%x$") then
            error("json_invalid_unicode")
          end
          local code = tonumber(hex, 16)
          -- Decode UTF-16 surrogate pairs cleanly when present
          if code >= 0xD800 and code <= 0xDBFF then
            if str:sub(pos + 5, pos + 6) == "\\u" then
              local lowHex = str:sub(pos + 7, pos + 10)
              if #lowHex == 4 and lowHex:match("^%x%x%x%x$") then
                local lowCode = tonumber(lowHex, 16)
                if lowCode >= 0xDC00 and lowCode <= 0xDFFF then
                  code = 0x10000 + ((code - 0xD800) * 0x400) + (lowCode - 0xDC00)
                  pos = pos + 6
                end
              end
            end
          end
          if code >= 0xD800 and code <= 0xDFFF then
            out[#out + 1] = "?"
          elseif utf8 and utf8.char then
            local okChar, encodedChar = pcall(utf8.char, code)
            out[#out + 1] = okChar and encodedChar or "?"
          elseif code < 128 then
            out[#out + 1] = string.char(code)
          else
            out[#out + 1] = "?"
          end
          pos = pos + 4
        else
          error("json_invalid_escape")
        end
        pos = pos + 1
      else
        out[#out + 1] = ch
        pos = pos + 1
      end
    end
    error("json_unterminated_string")
  end

  local function parseNumber()
    local startPos = pos
    if str:sub(pos, pos) == "-" then
      pos = pos + 1
    end
    if pos > len then
      error("json_invalid_number")
    end
    local firstDigit = str:sub(pos, pos)
    if firstDigit == "0" then
      pos = pos + 1
    elseif firstDigit:match("%d") then
      pos = pos + 1
      while pos <= len and str:sub(pos, pos):match("%d") do
        pos = pos + 1
      end
    else
      error("json_invalid_number")
    end
    if pos <= len and str:sub(pos, pos) == "." then
      pos = pos + 1
      local fracStart = pos
      while pos <= len and str:sub(pos, pos):match("%d") do
        pos = pos + 1
      end
      if pos == fracStart then
        error("json_invalid_number")
      end
    end
    if pos <= len and (str:sub(pos, pos) == "e" or str:sub(pos, pos) == "E") then
      pos = pos + 1
      if pos <= len and (str:sub(pos, pos) == "+" or str:sub(pos, pos) == "-") then
        pos = pos + 1
      end
      local expStart = pos
      while pos <= len and str:sub(pos, pos):match("%d") do
        pos = pos + 1
      end
      if pos == expStart then
        error("json_invalid_number")
      end
    end
    local num = tonumber(str:sub(startPos, pos - 1))
    if num == nil or num ~= num or num == math.huge or num == -math.huge then
      error("json_invalid_number")
    end
    return num
  end

  local function parseArray(depth)
    if depth > maxDepth then
      error("json_max_depth")
    end
    pos = pos + 1 -- skip '['
    local arr = {}
    skipWs()
    if str:sub(pos, pos) == "]" then
      pos = pos + 1
      return arr
    end
    local idx = 0
    while pos <= len do
      skipWs()
      local val = parseValue(depth)
      idx = idx + 1
      arr[idx] = val
      skipWs()
      local ch = str:sub(pos, pos)
      if ch == "," then
        pos = pos + 1
      elseif ch == "]" then
        pos = pos + 1
        return arr
      else
        error("json_expected_array_sep")
      end
    end
    error("json_unterminated_array")
  end

  local function parseObject(depth)
    if depth > maxDepth then
      error("json_max_depth")
    end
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
        error("json_expected_key")
      end
      local key = parseString()
      skipWs()
      if str:sub(pos, pos) ~= ":" then
        error("json_expected_colon")
      end
      pos = pos + 1
      skipWs()
      obj[key] = parseValue(depth)
      skipWs()
      local ch = str:sub(pos, pos)
      if ch == "," then
        pos = pos + 1
      elseif ch == "}" then
        pos = pos + 1
        return obj
      else
        error("json_expected_object_sep")
      end
    end
    error("json_unterminated_object")
  end

  parseValue = function(depth)
    depth = depth or 0
    if depth > maxDepth then
      error("json_max_depth")
    end
    skipWs()
    if pos > len then
      error("json_unexpected_eof")
    end
    local ch = str:sub(pos, pos)
    if ch == '"' then
      return parseString()
    elseif ch == "{" then
      return parseObject(depth + 1)
    elseif ch == "[" then
      return parseArray(depth + 1)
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

  local function parseRoot()
    local val = parseValue(0)
    skipWs()
    if pos <= len then
      error("json_trailing_garbage")
    end
    return val
  end

  local ok, result = pcall(parseRoot)
  if ok then
    return result
  end
  return nil
end

local function jsonDecode(str, maxBytes)
  if type(str) ~= "string" or str == "" then
    return nil
  end
  if maxBytes and #str > maxBytes then
    return nil
  end
  if exceedsJsonDepth(str, MAX_JSON_DEPTH) then
    return nil
  end
  if type(Util) == "table" and type(Util.JsonDecode) == "function" then
    local ok, decoded = pcall(Util.JsonDecode, str)
    if ok and type(decoded) == "table" then
      return decoded
    end
    return nil
  end
  local decoded = pureJsonDecode(str, MAX_JSON_DEPTH)
  if type(decoded) == "table" then
    return decoded
  end
  return nil
end

-- ============================================================================
-- Helpers & State Management
-- ============================================================================

local function isFinite(n)
  return type(n) == "number" and n == n and n ~= math.huge and n ~= -math.huge
end

local function clamp(val, minVal, maxVal)
  if not isFinite(val) then return minVal end
  if val < minVal then return minVal end
  if val > maxVal then return maxVal end
  return val
end

local function round2(val)
  if not isFinite(val) then return 0 end
  return math.floor(val * 100 + 0.5) / 100
end

local function round3(val)
  if not isFinite(val) then return 0 end
  return math.floor(val * 1000 + 0.5) / 1000
end

local function trim(s)
  if type(s) ~= "string" then return "" end
  return (s:gsub("^%s+", ""):gsub("%s+$", ""))
end

local function stripControlChars(s)
  if type(s) ~= "string" then return "" end
  return (s:gsub("[%z\1-\31\127]", ""))
end

local function validPlayerId(player_id)
  local pid = tonumber(player_id)
  if not isFinite(pid) or pid < 0 or math.floor(pid) ~= pid then
    return nil
  end
  return math.floor(pid)
end

local function checkRateLimit(pid, bucketKey, ratePerSec, burst)
  if pid == -1 then
    return true
  end
  local now = os.time()
  local pBuckets = rateBuckets[pid]
  if not pBuckets then
    pBuckets = {}
    rateBuckets[pid] = pBuckets
  end
  local b = pBuckets[bucketKey]
  if not b then
    pBuckets[bucketKey] = { tokens = burst - 1, lastTs = now }
    return true
  end
  local elapsed = math.max(0, now - b.lastTs)
  b.tokens = math.min(burst, b.tokens + elapsed * ratePerSec)
  b.lastTs = now
  if b.tokens < 1.0 then
    return false
  end
  b.tokens = b.tokens - 1.0
  return true
end

local function slugify(s)
  local out = tostring(s or ""):lower():gsub("[^a-z0-9]+", "_"):gsub("^_+", ""):gsub("_+$", "")
  if out == "" then
    out = "spawn_" .. tostring(#customSpawns + 1)
  end
  return out:sub(1, 32)
end

local function emitLauncherEvent(payloadTable)
  local prefix = (serverIpcToken ~= "") and ("[NOHESI_EVENT:" .. serverIpcToken .. "]") or "[NOHESI_EVENT]"
  print(prefix .. jsonEncode(payloadTable))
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

local function sanitizeConfig(parsed)
  if type(parsed) ~= "table" then
    return
  end

  local function finiteField(val)
    local n = tonumber(val)
    return isFinite(n) and n or nil
  end

  if type(parsed.presetId) == "string" and trim(stripControlChars(parsed.presetId)) ~= "" then
    config.presetId = trim(stripControlChars(parsed.presetId)):sub(1, 64)
  end
  if type(parsed.mapId) == "string" then
    local cleanMap = stripControlChars(parsed.mapId):gsub("[^%w_%-]", ""):sub(1, 64)
    if cleanMap ~= "" then
      config.mapId = cleanMap
    end
  end
  if type(parsed.customMapPath) == "string" then
    config.customMapPath = stripControlChars(parsed.customMapPath):sub(1, 256)
  end

  local tc = finiteField(parsed.trafficCount)
  if tc then config.trafficCount = math.floor(clamp(tc, 0, 40)) end

  local ts = finiteField(parsed.trafficSpeedKmh)
  if ts then config.trafficSpeedKmh = clamp(ts, 30, 300) end

  local tr = finiteField(parsed.trafficRisk)
  if tr then config.trafficRisk = clamp(tr, 0.05, 1.5) end

  -- Always enforce "traffic" mode ("random" breaks lane keeping & forward braking in BeamNG v0.41)
  config.trafficAiMode = "traffic"

  if type(parsed.trafficAiStyle) == "string" and VALID_TRAFFIC_STYLES[parsed.trafficAiStyle] then
    config.trafficAiStyle = parsed.trafficAiStyle
  end
  if type(parsed.modernTrafficFleet) == "boolean" then
    config.modernTrafficFleet = parsed.modernTrafficFleet
  end
  if type(parsed.trafficSignalsAndLights) == "boolean" then
    config.trafficSignalsAndLights = parsed.trafficSignalsAndLights
  end
  if type(parsed.trafficPoliceEnabled) == "boolean" then
    config.trafficPoliceEnabled = parsed.trafficPoliceEnabled
  end

  local ms = finiteField(parsed.minScoreSpeedKmh)
  if ms then config.minScoreSpeedKmh = clamp(ms, 20, 250) end

  local nm = finiteField(parsed.nearMissDistanceM)
  if nm then config.nearMissDistanceM = clamp(nm, 0.8, 10.0) end

  local cc = finiteField(parsed.closeCallDistanceM)
  if cc then config.closeCallDistanceM = clamp(cc, 0.4, 8.0) end
  if config.closeCallDistanceM > config.nearMissDistanceM then
    config.closeCallDistanceM = config.nearMissDistanceM
  end

  local md = finiteField(parsed.multiplierDecaySec)
  if md then config.multiplierDecaySec = clamp(md, 1.0, 30.0) end

  if type(parsed.crashResetsCombo) == "boolean" then config.crashResetsCombo = parsed.crashResetsCombo end
  if type(parsed.autoSpawnTraffic) == "boolean" then config.autoSpawnTraffic = parsed.autoSpawnTraffic end
  if type(parsed.smartTrafficVariance) == "boolean" then config.smartTrafficVariance = parsed.smartTrafficVariance end
  if type(parsed.smartTrafficRecycle) == "boolean" then config.smartTrafficRecycle = parsed.smartTrafficRecycle end
  if type(parsed.simpleTrafficVehicles) == "boolean" then config.simpleTrafficVehicles = parsed.simpleTrafficVehicles end
  if type(parsed.starterVehicleEnabled) == "boolean" then config.starterVehicleEnabled = parsed.starterVehicleEnabled end
  if type(parsed.starterVehicleModel) == "string" then
    config.starterVehicleModel = trim(stripControlChars(parsed.starterVehicleModel)):sub(1, 64)
  end
  if type(parsed.starterVehicleConfig) == "string" then
    config.starterVehicleConfig = trim(stripControlChars(parsed.starterVehicleConfig)):sub(1, 128)
  end
  if type(parsed.activeSpawnZoneId) == "string" then
    local cleanZoneId = trim(stripControlChars(parsed.activeSpawnZoneId)):sub(1, 48)
    if cleanZoneId ~= "" then
      config.activeSpawnZoneId = cleanZoneId
    end
  end

  if type(parsed.allowGuestDuels) == "boolean" then
    config.allowGuestDuels = parsed.allowGuestDuels
  end

  serverIpcToken = ""
  if type(parsed.ipcToken) == "string" then
    local tok = parsed.ipcToken
    if #tok >= 16 and #tok <= 64 and tok:match("^[A-Fa-f0-9]+$") then
      serverIpcToken = tok
    end
  end

  adminPlayersLookup = {}
  local sanitizedAdmins = markArray({})
  if type(parsed.adminPlayers) == "table" then
    for i = 1, math.min(#parsed.adminPlayers, 64) do
      local rawAdmin = parsed.adminPlayers[i]
      if type(rawAdmin) == "string" then
        local cleanAdmin = trim(stripControlChars(rawAdmin)):sub(1, 48)
        local low = cleanAdmin:lower()
        if cleanAdmin ~= "" and not adminPlayersLookup[low] then
          adminPlayersLookup[low] = true
          sanitizedAdmins[#sanitizedAdmins + 1] = cleanAdmin
        end
      end
    end
  end
  config.adminPlayers = sanitizedAdmins
end

local function loadConfig()
  for k, v in pairs(DEFAULT_CONFIG) do
    if k == "adminPlayers" then
      config[k] = markArray({})
    else
      config[k] = v
    end
  end
  adminPlayersLookup = {}
  serverIpcToken = ""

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
    activeRecordsFilePath = RECORDS_PATHS[2]
    activeBarriersFilePath = BARRIERS_PATHS[2]
  else
    activeSpawnsFilePath = SPAWNS_PATHS[1]
    activeRecordsFilePath = RECORDS_PATHS[1]
    activeBarriersFilePath = BARRIERS_PATHS[1]
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content, MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      sanitizeConfig(parsed)
      print("[NoHesi] Loaded v4.3.0 server config from " .. tostring(loadedPath) .. " (admins=" .. tostring(#config.adminPlayers) .. ")")
      activeSpawnZoneId = config.activeSpawnZoneId or "default"
      return
    end
  end

  activeSpawnZoneId = config.activeSpawnZoneId or "default"
  print("[NoHesi] Using default NoHesi v4.3.0 server config.")
end

local function isValidCoord(n)
  return isFinite(n) and math.abs(n) < 1e5
end

local function sanitizeZone(raw, fallbackCreator, forceCreator)
  if type(raw) ~= "table" or type(raw.pos) ~= "table" then
    return nil
  end
  local px = tonumber(raw.pos.x)
  local py = tonumber(raw.pos.y)
  local pz = tonumber(raw.pos.z)
  if not isValidCoord(px) or not isValidCoord(py) or not isValidCoord(pz) then
    return nil
  end

  local rot = type(raw.rot) == "table" and raw.rot or {}
  local rx = rot.x ~= nil and tonumber(rot.x) or 0
  local ry = rot.y ~= nil and tonumber(rot.y) or 0
  local rz = rot.z ~= nil and tonumber(rot.z) or 0
  local rw = rot.w ~= nil and tonumber(rot.w) or 1
  if not isValidCoord(rx) or not isValidCoord(ry) or not isValidCoord(rz) or not isValidCoord(rw) then
    return nil
  end
  local qLen = math.sqrt(rx * rx + ry * ry + rz * rz + rw * rw)
  if not isFinite(qLen) or qLen < 1e-4 then
    rx, ry, rz, rw = 0, 0, 0, 1
  else
    rx, ry, rz, rw = rx / qLen, ry / qLen, rz / qLen, rw / qLen
  end

  local name = trim(stripControlChars(tostring(raw.name or "")))
  if name == "" then
    name = "Spawn #" .. tostring(#customSpawns + 1)
  end
  name = name:sub(1, 40)

  local id = trim(stripControlChars(tostring(raw.id or "")))
  if id == "" then
    id = slugify(name)
  else
    id = slugify(id)
  end
  if id == "default" then
    id = "custom_default"
  end

  local cleanMap = ""
  if type(raw.map) == "string" then
    cleanMap = stripControlChars(raw.map):gsub("[^%w_%-]", ""):sub(1, 64)
  end
  if cleanMap == "" then
    cleanMap = stripControlChars(tostring(config.mapId or "")):gsub("[^%w_%-]", ""):sub(1, 64)
  end

  local creatorSource
  if forceCreator then
    creatorSource = fallbackCreator or "Server"
  else
    creatorSource = (type(raw.createdBy) == "string" and trim(stripControlChars(raw.createdBy)) ~= "")
      and raw.createdBy
      or (fallbackCreator or "Server")
  end
  local cleanCreator = trim(stripControlChars(tostring(creatorSource))):sub(1, 48)
  if cleanCreator == "" then
    cleanCreator = "Server"
  end

  local zone = {
    id = id,
    name = name,
    map = cleanMap,
    pos = { x = px, y = py, z = pz },
    rot = { x = rx, y = ry, z = rz, w = rw },
    createdBy = cleanCreator,
  }

  if type(raw.forward) == "table" then
    local fx = tonumber(raw.forward.x)
    local fy = raw.forward.y ~= nil and tonumber(raw.forward.y) or 1
    local fz = raw.forward.z ~= nil and tonumber(raw.forward.z) or 0
    if not isValidCoord(fx) or not isValidCoord(fy) or not isValidCoord(fz) then
      return nil
    end
    zone.forward = { x = fx, y = fy, z = fz }
  end
  if type(raw.up) == "table" then
    local ux = tonumber(raw.up.x)
    local uy = raw.up.y ~= nil and tonumber(raw.up.y) or 0
    local uz = raw.up.z ~= nil and tonumber(raw.up.z) or 1
    if not isValidCoord(ux) or not isValidCoord(uy) or not isValidCoord(uz) then
      return nil
    end
    zone.up = { x = ux, y = uy, z = uz }
  end

  return zone
end

local function writeFileAtomic(path, content)
  local tmpPath = path .. ".tmp"
  local tmpWritten = false
  local f = io.open(tmpPath, "w")
  if f then
    local okWrite = f:write(content)
    local okFlush = okWrite and f:flush()
    local okClose = f:close()
    if okWrite and okFlush and okClose then
      tmpWritten = true
      if os.rename(tmpPath, path) then
        return true
      end
      -- Windows Lua 5.3 os.rename fails when destination exists; rotate to .bak safely
      local bakPath = path .. ".bak"
      os.remove(bakPath)
      local movedOrig = os.rename(path, bakPath)
      if os.rename(tmpPath, path) then
        if movedOrig then
          os.remove(bakPath)
        end
        return true
      end
      if movedOrig then
        os.rename(bakPath, path)
      end
    else
      os.remove(tmpPath)
    end
  end

  -- Fallback direct write: do not remove .tmp until fallback write + flush succeeds
  local direct = io.open(path, "w")
  if direct then
    local okWrite = direct:write(content)
    local okFlush = okWrite and direct:flush()
    local okClose = direct:close()
    if okWrite and okFlush and okClose then
      if tmpWritten then
        os.remove(tmpPath)
      end
      return true
    end
  end
  return false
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
    local parsed = jsonDecode(content, MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      if type(parsed.activeZoneId) == "string" then
        local cleanZoneId = trim(stripControlChars(parsed.activeZoneId)):sub(1, 48)
        if cleanZoneId ~= "" then
          activeSpawnZoneId = cleanZoneId
          config.activeSpawnZoneId = activeSpawnZoneId
        end
      end
      local list = type(parsed.zones) == "table" and parsed.zones or {}
      for i = 1, math.min(#list, MAX_SAVED_SPAWNS) do
        local z = sanitizeZone(list[i], "Server", false)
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
  local encoded = pureJsonEncode(payload) .. "\n"

  local candidates = { activeSpawnsFilePath, SPAWNS_PATHS[1], SPAWNS_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      if writeFileAtomic(p, encoded) then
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
-- Persistent Barriers Storage (barriers.json: C1 Loop + Custom Roadblocks)
-- ============================================================================

local function isBarrierNearProtectedSpawn(bx, by, bz)
  local maxDistSq = BARRIER_SPAWN_EXCLUSION_RADIUS_M * BARRIER_SPAWN_EXCLUSION_RADIUS_M
  for i = 1, #KNOWN_C1_SPAWN_ZONES do
    local sz = KNOWN_C1_SPAWN_ZONES[i]
    local dx = bx - sz.x
    local dy = by - sz.y
    if (dx * dx + dy * dy) <= maxDistSq and math.abs(bz - sz.z) <= BARRIER_SPAWN_EXCLUSION_DZ_M then
      return true
    end
  end
  for i = 1, #customSpawns do
    local z = customSpawns[i]
    if type(z) == "table" and type(z.pos) == "table" then
      local sx = tonumber(z.pos.x)
      local sy = tonumber(z.pos.y)
      local spz = tonumber(z.pos.z)
      if isFinite(sx) and isFinite(sy) and isFinite(spz) then
        local dx = bx - sx
        local dy = by - sy
        if (dx * dx + dy * dy) <= maxDistSq and math.abs(bz - spz) <= BARRIER_SPAWN_EXCLUSION_DZ_M then
          return true
        end
      end
    end
  end
  return false
end

local function sanitizeBarriersState(raw)
  local sanitized = {
    loopEnabled = true,
    customBarriers = markArray({}),
  }
  local rejectedSpawnCount = 0
  if type(raw) ~= "table" then
    return sanitized, rejectedSpawnCount
  end

  sanitized.loopEnabled = (raw.loopEnabled ~= false)

  if type(raw.customBarriers) == "table" then
    local out = sanitized.customBarriers
    local limit = math.min(#raw.customBarriers, MAX_CUSTOM_BARRIERS)
    for i = 1, limit do
      local b = raw.customBarriers[i]
      if type(b) == "table" then
        local bx = tonumber(b.x)
        local by = tonumber(b.y)
        local bz = tonumber(b.z)
        local bw = tonumber(b.width)
        local hx = tonumber(b.hx)
        local hy = tonumber(b.hy)
        if isValidCoord(bx) and isValidCoord(by) and isValidCoord(bz)
          and isFinite(bw) and isValidCoord(hx) and isValidCoord(hy)
        then
          if isBarrierNearProtectedSpawn(bx, by, bz) then
            rejectedSpawnCount = rejectedSpawnCount + 1
          else
            local hLen = math.sqrt(hx * hx + hy * hy)
            local nhx, nhy
            if not isFinite(hLen) or hLen < 1e-4 then
              nhx, nhy = 1, 0
            else
              nhx, nhy = round3(hx / hLen), round3(hy / hLen)
            end
            local cleanWidth = round2(clamp(bw, 3, 20))
            local cleanLabel = trim(stripControlChars(tostring(b.label or ""))):sub(1, 48)
            local cleanId = trim(stripControlChars(tostring(b.id or ""))):sub(1, 40)
            if cleanId == "" then
              cleanId = "barrier_" .. tostring(#out + 1)
            end
            out[#out + 1] = {
              id = cleanId,
              label = cleanLabel,
              x = round2(bx),
              y = round2(by),
              z = round2(bz),
              width = cleanWidth,
              hx = nhx,
              hy = nhy,
            }
          end
        end
      end
    end
  end

  return sanitized, rejectedSpawnCount
end

local function loadBarriers()
  barriersState = {
    loopEnabled = true,
    customBarriers = markArray({}),
  }

  local content = nil
  local loadedPath = nil
  for i = 1, #BARRIERS_PATHS do
    local f = io.open(BARRIERS_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = BARRIERS_PATHS[i]
      break
    end
  end

  if loadedPath then
    activeBarriersFilePath = loadedPath
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content, MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      barriersState = sanitizeBarriersState(parsed)
      print(string.format(
        "[NoHesi] Loaded barriers state from %s (loopEnabled=%s, custom=%d)",
        tostring(loadedPath),
        tostring(barriersState.loopEnabled),
        #barriersState.customBarriers
      ))
    end
  end
end

local function saveBarriers()
  local encoded = pureJsonEncode(barriersState) .. "\n"
  local candidates = { activeBarriersFilePath, BARRIERS_PATHS[1], BARRIERS_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      if writeFileAtomic(p, encoded) then
        activeBarriersFilePath = p
        return true
      end
    end
  end
  print("[NoHesi] Warning: could not persist barriers.json")
  return false
end

-- ============================================================================
-- Persistent Records Storage (records.json: PBs & Speed Traps)
-- ============================================================================

local function resolveEffectiveMapId()
  local mid = tostring(config.mapId or ""):lower()
  if SPEED_TRAPS_BY_MAP[mid] then
    return mid
  end
  if type(config.customMapPath) == "string" and config.customMapPath ~= "" then
    local extracted = config.customMapPath:lower():match("^/?levels/([^/]+)/")
    if extracted and SPEED_TRAPS_BY_MAP[extracted] then
      return extracted
    end
  end
  return mid
end

local function prunePlayerRecordsIfNeeded()
  local count = 0
  for _ in pairs(records.players) do
    count = count + 1
  end
  while count > MAX_RECORDS_PLAYERS do
    local victimName = nil
    local victimBest = math.huge
    for name, rec in pairs(records.players) do
      local b = tonumber(rec.bestScore) or 0
      if b < victimBest then
        victimBest = b
        victimName = name
      end
    end
    if not victimName then
      break
    end
    records.players[victimName] = nil
    count = count - 1
  end
end

local function loadRecords()
  records = { players = {}, speedTraps = {} }
  recordsDirty = false
  local content = nil
  local loadedPath = nil
  for i = 1, #RECORDS_PATHS do
    local f = io.open(RECORDS_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = RECORDS_PATHS[i]
      break
    end
  end

  if loadedPath then
    activeRecordsFilePath = loadedPath
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content, MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      local pCount = 0
      if type(parsed.players) == "table" then
        for rawName, rawRec in pairs(parsed.players) do
          if pCount >= MAX_RECORDS_PLAYERS then
            break
          end
          if type(rawName) == "string" and type(rawRec) == "table" then
            local cleanName = trim(stripControlChars(rawName)):sub(1, 48)
            if cleanName ~= "" then
              records.players[cleanName] = {
                bestScore = math.floor(clamp(tonumber(rawRec.bestScore) or 0, 0, MAX_SCORE)),
                maxMultiplier = round2(clamp(tonumber(rawRec.maxMultiplier) or 1.0, 1.0, 10.0)),
                totalNearMisses = math.floor(clamp(tonumber(rawRec.totalNearMisses) or 0, 0, MAX_NEAR_MISSES)),
                topSpeedKmh = math.floor(clamp(tonumber(rawRec.topSpeedKmh) or 0, 0, MAX_SPEED_KMH)),
              }
              pCount = pCount + 1
            end
          end
        end
      end

      local tCount = 0
      if type(parsed.speedTraps) == "table" then
        for rawId, rawTrap in pairs(parsed.speedTraps) do
          if tCount >= MAX_SPEED_TRAPS then
            break
          end
          if type(rawId) == "string" and type(rawTrap) == "table" then
            local cleanId = trim(stripControlChars(rawId)):sub(1, 40)
            local canonical = CANONICAL_SPEED_TRAPS[cleanId]
            local spd = tonumber(rawTrap.speedKmh)
            if canonical and isFinite(spd) and spd >= MIN_SPEED_TRAP_KMH and spd <= MAX_SPEED_TRAP_KMH then
              local cleanHolder = trim(stripControlChars(tostring(rawTrap.holder or "Unknown"))):sub(1, 48)
              if cleanHolder == "" then cleanHolder = "Unknown" end
              local cleanVeh = trim(stripControlChars(tostring(rawTrap.vehicle or "Unknown"))):sub(1, 48)
              if cleanVeh == "" then cleanVeh = "Unknown" end
              local ts = tonumber(rawTrap.ts)
              records.speedTraps[cleanId] = {
                trapName = canonical.name,
                holder = cleanHolder,
                speedKmh = math.floor(spd),
                vehicle = cleanVeh,
                ts = (isFinite(ts) and ts >= 0) and math.floor(ts) or 0,
              }
              tCount = tCount + 1
            end
          end
        end
      end

      print(string.format("[NoHesi] Loaded %d player PB(s) and %d speed trap record(s) from %s", pCount, tCount, tostring(loadedPath)))
    end
  end
end

local function saveRecords(force)
  if not recordsDirty then
    return false
  end
  local now = os.time()
  if not force and (now - lastRecordsSaveAt) < RECORDS_SAVE_THROTTLE_SEC then
    return false
  end

  prunePlayerRecordsIfNeeded()
  local encoded = pureJsonEncode(records) .. "\n"
  local candidates = { activeRecordsFilePath, RECORDS_PATHS[1], RECORDS_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      if writeFileAtomic(p, encoded) then
        activeRecordsFilePath = p
        lastRecordsSaveAt = now
        recordsDirty = false
        return true
      end
    end
  end
  print("[NoHesi] Warning: could not persist records.json")
  return false
end

local function getOrCreatePlayerRecord(playerName)
  local rec = records.players[playerName]
  if not rec then
    rec = {
      bestScore = 0,
      maxMultiplier = 1.0,
      totalNearMisses = 0,
      topSpeedKmh = 0,
    }
    records.players[playerName] = rec
  end
  return rec
end

local function updatePlayerRecord(playerName, bestScore, mult, nmDelta, speedKmh)
  if type(playerName) ~= "string" or playerName == "" then
    return
  end
  local rec = getOrCreatePlayerRecord(playerName)
  local changed = false

  if bestScore and bestScore > rec.bestScore then
    rec.bestScore = math.floor(clamp(bestScore, 0, MAX_SCORE))
    changed = true
  end
  if mult and mult > rec.maxMultiplier then
    rec.maxMultiplier = round2(clamp(mult, 1.0, 10.0))
    changed = true
  end
  if nmDelta and nmDelta > 0 then
    local nextNm = math.floor(clamp(rec.totalNearMisses + nmDelta, 0, MAX_NEAR_MISSES))
    if nextNm ~= rec.totalNearMisses then
      rec.totalNearMisses = nextNm
      changed = true
    end
  end
  if speedKmh and speedKmh > rec.topSpeedKmh then
    rec.topSpeedKmh = math.floor(clamp(speedKmh, 0, MAX_SPEED_KMH))
    changed = true
  end

  if changed then
    recordsDirty = true
    saveRecords(false)
  end
end

local function buildSpeedTrapsList()
  local list = markArray({})
  for trapId, t in pairs(records.speedTraps) do
    list[#list + 1] = {
      trapId = trapId,
      trapName = t.trapName,
      holder = t.holder,
      speedKmh = t.speedKmh,
      vehicle = t.vehicle,
      ts = t.ts,
    }
  end
  table.sort(list, function(a, b)
    if a.speedKmh ~= b.speedKmh then
      return a.speedKmh > b.speedKmh
    end
    return a.trapName < b.trapName
  end)
  return list
end

local function buildTopRecordsList(limit)
  local list = markArray({})
  for name, rec in pairs(records.players) do
    if (rec.bestScore or 0) > 0 or (rec.topSpeedKmh or 0) > 0 then
      list[#list + 1] = {
        name = name,
        bestScore = rec.bestScore or 0,
        maxMultiplier = rec.maxMultiplier or 1.0,
        totalNearMisses = rec.totalNearMisses or 0,
        topSpeedKmh = rec.topSpeedKmh or 0,
      }
    end
  end
  table.sort(list, function(a, b)
    if a.bestScore ~= b.bestScore then
      return a.bestScore > b.bestScore
    end
    if a.topSpeedKmh ~= b.topSpeedKmh then
      return a.topSpeedKmh > b.topSpeedKmh
    end
    return a.name < b.name
  end)
  if limit and #list > limit then
    local capped = markArray({})
    for i = 1, limit do
      capped[i] = list[i]
    end
    return capped
  end
  return list
end

-- ============================================================================
-- Timed Point Duels & Synchronized Room Environment
-- ============================================================================

local function buildDuelStandings()
  local seen = {}
  local list = markArray({})
  for _, p in pairs(onlinePlayers) do
    seen[p.name] = true
    list[#list + 1] = {
      name = p.name,
      score = math.floor(clamp(tonumber(duelState.duelPoints[p.name]) or 0, 0, MAX_SCORE)),
    }
  end
  for name, pts in pairs(duelState.duelPoints) do
    if not seen[name] and (tonumber(pts) or 0) > 0 then
      list[#list + 1] = {
        name = name,
        score = math.floor(clamp(tonumber(pts) or 0, 0, MAX_SCORE)),
      }
    end
  end
  table.sort(list, function(a, b)
    if a.score ~= b.score then
      return a.score > b.score
    end
    return a.name < b.name
  end)
  if #list > LEADERBOARD_MAX_ENTRIES then
    local capped = markArray({})
    for i = 1, LEADERBOARD_MAX_ENTRIES do
      capped[i] = list[i]
    end
    return capped
  end
  return list
end

local function buildDuelPayload(remainingSec)
  local standings = buildDuelStandings()
  duelState.standings = standings
  local leaderName = (#standings > 0) and standings[1].name or ""
  local leaderScore = (#standings > 0) and standings[1].score or 0
  return {
    active = duelState.active,
    durationSec = duelState.durationSec,
    remainingSec = remainingSec,
    startedBy = duelState.startedBy,
    leaderName = leaderName,
    leaderScore = leaderScore,
    winnerName = duelState.winnerName,
    winnerScore = duelState.winnerScore,
    standings = standings,
  }
end

local function recordDuelScoreDelta(playerName, currentScore)
  if not duelState.active or type(playerName) ~= "string" or playerName == "" then
    return
  end
  if duelState.lastScores[playerName] == nil then
    duelState.baselineScores[playerName] = currentScore
    duelState.lastScores[playerName] = currentScore
    duelState.duelPoints[playerName] = duelState.duelPoints[playerName] or 0
    return
  end
  local prev = duelState.lastScores[playerName]
  if currentScore > prev then
    duelState.duelPoints[playerName] = math.min(
      MAX_SCORE,
      (duelState.duelPoints[playerName] or 0) + (currentScore - prev)
    )
  end
  duelState.lastScores[playerName] = currentScore
end

local function startDuel(starterName, durationSec)
  local rawDur = tonumber(durationSec)
  local dur = isFinite(rawDur)
    and math.floor(clamp(rawDur, DUEL_LIMITS.MIN_DURATION_SEC, DUEL_LIMITS.MAX_DURATION_SEC) + 0.5)
    or DUEL_LIMITS.DEFAULT_DURATION_SEC
  local now = os.time()
  duelState.active = true
  duelState.durationSec = dur
  duelState.startedAt = now
  duelState.endsAt = now + dur
  duelState.startedBy = starterName
  duelState.baselineScores = {}
  duelState.lastScores = {}
  duelState.duelPoints = {}
  duelState.winnerName = ""
  duelState.winnerScore = 0

  for _, p in pairs(onlinePlayers) do
    local sEntry = scoresByName[p.name]
    local curScore = sEntry and math.floor(tonumber(sEntry.score) or 0) or 0
    duelState.baselineScores[p.name] = curScore
    duelState.lastScores[p.name] = curScore
    duelState.duelPoints[p.name] = 0
  end

  local payload = buildDuelPayload(dur)
  triggerClient(-1, "NoHesi_DuelSync", payload)
  local durLabel = (dur % 60 == 0)
    and string.format("%d min", math.floor(dur / 60))
    or string.format("%dm %02ds", math.floor(dur / 60), dur % 60)
  sendChat(
    -1,
    string.format("[NoHesi Duelo] %s iniciou um Duelo de %s! Acumula pontos agora!", starterName, durLabel)
  )
  emitLauncherEvent({
    type = "duel_start",
    durationSec = dur,
    startedBy = starterName,
  })
end

local function stopDuel(stoppedBy, announceWinner)
  local standings = buildDuelStandings()
  duelState.active = false
  duelState.lastEndedAt = os.time()
  duelState.standings = standings

  if announceWinner then
    if #standings > 0 and standings[1].score > 0 then
      duelState.winnerName = standings[1].name
      duelState.winnerScore = standings[1].score
      sendChat(
        -1,
        string.format("[NoHesi Duelo] Tempo esgotado! Vencedor: %s (+%d pts)!", duelState.winnerName, duelState.winnerScore)
      )
      local topParts = {}
      for i = 1, math.min(3, #standings) do
        topParts[#topParts + 1] = string.format("#%d %s (+%d)", i, standings[i].name, standings[i].score)
      end
      sendChat(-1, "[NoHesi Duelo] Top 3: " .. table.concat(topParts, " | "))
    else
      duelState.winnerName = ""
      duelState.winnerScore = 0
      sendChat(-1, "[NoHesi Duelo] Tempo esgotado! Nenhum jogador pontuou.")
    end
  else
    duelState.winnerName = ""
    duelState.winnerScore = 0
    sendChat(-1, string.format("[NoHesi Duelo] Duelo terminado por %s.", tostring(stoppedBy or "Admin")))
  end

  local finalPayload = buildDuelPayload(0)
  triggerClient(-1, "NoHesi_DuelSync", finalPayload)
  emitLauncherEvent({
    type = "duel_end",
    winnerName = duelState.winnerName,
    winnerScore = duelState.winnerScore,
    standings = standings,
  })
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
    if ok and type(name) == "string" then
      local clean = trim(stripControlChars(name)):sub(1, 48)
      if clean ~= "" then
        return clean
      end
    end
  end
  if onlinePlayers[player_id] and onlinePlayers[player_id].name then
    return onlinePlayers[player_id].name
  end
  return "Player_" .. tostring(player_id)
end

local function getPlayerIdentityKey(pid, fallbackName)
  if type(MP) == "table" and type(MP.GetPlayerIdentifiers) == "function" then
    local ok, ids = pcall(MP.GetPlayerIdentifiers, pid)
    if ok and type(ids) == "table" then
      local beammpId = ids.beammp or ids.beammp_id or ids.id
      if beammpId ~= nil then
        local cleanId = trim(stripControlChars(tostring(beammpId)))
        if cleanId ~= "" and cleanId ~= "0" then
          return "beammp:" .. cleanId:lower()
        end
      end
    end
  end
  local cleanName = trim(stripControlChars(tostring(fallbackName or safeGetPlayerName(pid)))):lower()
  if cleanName ~= "" then
    return "name:" .. cleanName
  end
  return nil
end

local function isPlayerOnline(pid)
  if pid == nil or pid < 0 or onlinePlayers[pid] == nil then
    return false
  end
  if type(MP) == "table" and type(MP.IsPlayerConnected) == "function" then
    local ok, connected = pcall(MP.IsPlayerConnected, pid)
    if ok and connected == false then
      return false
    end
  end
  return true
end

local function isPlayerAdmin(pid, playerName)
  if pid == -1 then
    return true
  end
  if type(pid) ~= "number" or pid < 0 then
    return false
  end
  if type(config.adminPlayers) == "table" and #config.adminPlayers > 0 then
    local name = trim(stripControlChars(tostring(playerName or safeGetPlayerName(pid)))):lower()
    return name ~= "" and adminPlayersLookup[name] == true
  end
  -- Decoupled from formation slot 0: pin initial host's BeamMP identity across reconnects
  if pinnedHostKey == nil then
    return false
  end
  local p = onlinePlayers[pid]
  local idKey = (p and p.identityKey) or getPlayerIdentityKey(pid, playerName)
  return idKey ~= nil and idKey == pinnedHostKey
end

local function pruneScoresIfNeeded()
  local count = 0
  for _ in pairs(scoresByName) do
    count = count + 1
  end
  while count > MAX_SCORES_ENTRIES do
    local victimName = nil
    local victimBest = math.huge
    for name, entry in pairs(scoresByName) do
      local isOnline = (onlinePlayers[entry.id] ~= nil and onlinePlayers[entry.id].name == name)
      if not isOnline then
        local b = tonumber(entry.bestScore) or 0
        if b < victimBest then
          victimBest = b
          victimName = name
        end
      end
    end
    if not victimName then
      break
    end
    scoresByName[victimName] = nil
    count = count - 1
  end
end

local function initScoreEntry(pid, name)
  local now = os.time()
  local entry = scoresByName[name]
  if not entry then
    local savedRec = records.players[name]
    entry = {
      id = pid,
      name = name,
      score = 0,
      bestScore = savedRec and (savedRec.bestScore or 0) or 0,
      multiplier = 1.0,
      nearMisses = 0,
      maxRunNearMisses = 0,
      speedKmh = 0,
      lastScoreUpdateAt = now,
      lastScoreBudgetAt = now,
      scoreBudget = ANTI_CHEAT.SCORE_MAX_BURST,
      comboBudget = 0,
      nearMissBudget = ANTI_CHEAT.NM_MAX_BURST,
      lastValidatedNmAt = 0,
      lastAntiCheatWarnAt = 0,
    }
    scoresByName[name] = entry
    pruneScoresIfNeeded()
  else
    entry.id = pid
    if entry.maxRunNearMisses == nil then entry.maxRunNearMisses = 0 end
    if entry.lastScoreUpdateAt == nil then entry.lastScoreUpdateAt = now end
    if entry.lastScoreBudgetAt == nil then entry.lastScoreBudgetAt = now end
    if entry.scoreBudget == nil then entry.scoreBudget = ANTI_CHEAT.SCORE_MAX_BURST end
    if entry.comboBudget == nil then entry.comboBudget = 0 end
    if entry.nearMissBudget == nil then entry.nearMissBudget = ANTI_CHEAT.NM_MAX_BURST end
    if entry.lastValidatedNmAt == nil then entry.lastValidatedNmAt = 0 end
    if entry.lastAntiCheatWarnAt == nil then entry.lastAntiCheatWarnAt = 0 end
  end
  return entry
end

local function ensurePlayerTracked(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return nil
  end
  local name = safeGetPlayerName(pid)
  local idKey = getPlayerIdentityKey(pid, name)

  onlinePlayers[pid] = {
    id = pid,
    name = name,
    identityKey = idKey,
  }

  if pinnedHostKey == nil and idKey ~= nil
    and (type(config.adminPlayers) ~= "table" or #config.adminPlayers == 0)
  then
    pinnedHostKey = idKey
    print(string.format("[NoHesi] Pinned initial Host admin identity: %s (%s)", name, idKey))
  end

  allocateSlot(pid)

  local entry = initScoreEntry(pid, name)

  if duelState.active and duelState.lastScores[name] == nil then
    local curScore = math.floor(tonumber(entry.score) or 0)
    duelState.baselineScores[name] = curScore
    duelState.lastScores[name] = curScore
    duelState.duelPoints[name] = duelState.duelPoints[name] or 0
  end

  return entry
end

local function getTrackedPlayerEntry(pid)
  if not isPlayerOnline(pid) then
    return nil
  end
  local p = onlinePlayers[pid]
  return initScoreEntry(pid, p.name)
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
    local best = math.floor(clamp(tonumber(entry.bestScore) or 0, 0, MAX_SCORE))
    if isOnline or best > 0 then
      entries[#entries + 1] = {
        id = entry.id,
        name = entry.name,
        score = math.floor(clamp(tonumber(entry.score) or 0, 0, MAX_SCORE)),
        bestScore = best,
        multiplier = round2(clamp(tonumber(entry.multiplier) or 1.0, 1.0, 10.0)),
        nearMisses = math.floor(clamp(tonumber(entry.nearMisses) or 0, 0, MAX_NEAR_MISSES)),
        speedKmh = math.floor(clamp(tonumber(entry.speedKmh) or 0, 0, MAX_SPEED_KMH)),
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

  if #entries > LEADERBOARD_MAX_ENTRIES then
    local capped = markArray({})
    for i = 1, LEADERBOARD_MAX_ENTRIES do
      capped[i] = entries[i]
    end
    return capped
  end

  return entries
end

local function buildClientConfig()
  local out = {}
  for k, v in pairs(config) do
    if k ~= "adminPlayers" and k ~= "ipcToken" then
      out[k] = v
    end
  end
  return out
end

local function sendConfigToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  triggerClient(pid, "NoHesi_ConfigSync", buildClientConfig())
end

local function sendRecordsToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  local name = safeGetPlayerName(pid)
  local saved = records.players[name]
  local personalBest = saved and {
    bestScore = saved.bestScore or 0,
    maxMultiplier = saved.maxMultiplier or 1.0,
    totalNearMisses = saved.totalNearMisses or 0,
    topSpeedKmh = saved.topSpeedKmh or 0,
  } or {
    bestScore = 0,
    maxMultiplier = 1.0,
    totalNearMisses = 0,
    topSpeedKmh = 0,
  }
  triggerClient(pid, "NoHesi_RecordsSync", {
    speedTraps = buildSpeedTrapsList(),
    personalBest = personalBest,
  })
end

local function sendRoomEnvToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil or roomEnv == nil then
    return
  end
  triggerClient(pid, "NoHesi_EnvSync", roomEnv)
end

local function sendDuelToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil or not duelState.active then
    return
  end
  local remaining = math.max(0, duelState.endsAt - os.time())
  triggerClient(pid, "NoHesi_DuelSync", buildDuelPayload(remaining))
end

local function sendBarriersToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  triggerClient(pid, "NoHesi_BarriersSync", barriersState)
end

local function sendSpawnAssign(player_id, zoneOverride, shouldTeleport)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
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
  local now = os.time()
  if not force and (now - lastLeaderboardBroadcast) < LEADERBOARD_THROTTLE_SEC then
    return
  end
  lastLeaderboardBroadcast = now

  local entries = buildSortedLeaderboard()
  triggerClient(-1, "NoHesi_Leaderboard", entries)
  emitLauncherEvent({
    type = "leaderboard",
    entries = entries,
  })
end

local function broadcastPlayers()
  emitLauncherEvent({
    type = "players",
    players = buildPlayerList(),
  })
end

local function logAntiCheatWarning(pid, entry, now, reason)
  if (now - (entry.lastAntiCheatWarnAt or 0)) >= ANTI_CHEAT.WARN_THROTTLE_SEC then
    entry.lastAntiCheatWarnAt = now
    print(string.format("[NoHesi Anti-Cheat] Rejected anomalous score from %s (pid=%d): %s", tostring(entry.name), pid, tostring(reason)))
  end
end

-- ============================================================================
-- Global BeamMP Event Handlers
-- ============================================================================

function nohesi_onPlayerJoin(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  ensurePlayerTracked(pid)
  sendConfigToClient(pid)
  sendSpawnAssign(pid, nil, false)
  sendRecordsToClient(pid)
  sendRoomEnvToClient(pid)
  sendDuelToClient(pid)
  sendBarriersToClient(pid)
  broadcastPlayers()
  broadcastLeaderboard(true)

  sendChat(
    pid,
    string.format(
      "[NoHesi v4.3] Bem-vindo! Slot #%d pronto. Tráfego arranca sozinho — acelera >%.0f km/h! (/nohesi para comandos)",
      (playerSlots[pid] or 0) + 1,
      math.floor(config.minScoreSpeedKmh)
    )
  )
end

function nohesi_onPlayerDisconnect(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  local p = onlinePlayers[pid]
  if p then
    local entry = scoresByName[p.name]
    if entry then
      entry.score = 0
      entry.multiplier = 1.0
      entry.nearMisses = 0
      entry.maxRunNearMisses = 0
      entry.speedKmh = 0
      if (entry.bestScore or 0) <= 0 then
        scoresByName[p.name] = nil
      end
    end
    if duelState.active then
      duelState.lastScores[p.name] = 0
    end
    onlinePlayers[pid] = nil
  end
  rateBuckets[pid] = nil
  releaseSlot(pid)
  saveRecords(true)
  broadcastPlayers()
  broadcastLeaderboard(true)
end

function nohesi_onRequestConfig(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "req_config", 0.5, 2) then
    return
  end
  if not getTrackedPlayerEntry(pid) then
    return
  end
  sendConfigToClient(pid)
  sendSpawnAssign(pid, nil, false)
  sendRecordsToClient(pid)
  sendRoomEnvToClient(pid)
  sendDuelToClient(pid)
  sendBarriersToClient(pid)

  local entries = buildSortedLeaderboard()
  triggerClient(pid, "NoHesi_Leaderboard", entries)
end

function nohesi_onPing(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "ping", 1.0, 2) then
    return
  end
  if type(data) ~= "string" then
    data = tostring(data or "")
  end
  if #data > MAX_PING_BYTES then
    return
  end
  local cleanPayload = stripControlChars(data)
  triggerClient(pid, "NoHesi_Pong", cleanPayload)
end

function nohesi_onScoreUpdate(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "score_update", 2.0, 3) then
    return
  end
  if type(data) ~= "string" or #data > MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local rawScore = tonumber(parsed.score)
  local rawBest = parsed.bestScore ~= nil and tonumber(parsed.bestScore) or rawScore
  local rawMult = parsed.multiplier ~= nil and tonumber(parsed.multiplier) or 1.0
  local rawNearMisses = parsed.nearMisses ~= nil and tonumber(parsed.nearMisses) or 0
  local rawSpeed = parsed.speedKmh ~= nil and tonumber(parsed.speedKmh) or 0

  if not isFinite(rawScore) or not isFinite(rawBest) or not isFinite(rawMult)
    or not isFinite(rawNearMisses) or not isFinite(rawSpeed)
  then
    return
  end

  local now = os.time()
  local elapsed = clamp(now - (entry.lastScoreBudgetAt or now), 0, 60)
  entry.lastScoreBudgetAt = now
  entry.lastScoreUpdateAt = now

  entry.scoreBudget = math.min(
    ANTI_CHEAT.SCORE_MAX_BURST,
    (entry.scoreBudget or ANTI_CHEAT.SCORE_MAX_BURST) + elapsed * ANTI_CHEAT.SCORE_REFILL_PER_SEC
  )
  entry.comboBudget = math.min(
    ANTI_CHEAT.COMBO_MAX_BURST,
    (entry.comboBudget or ANTI_CHEAT.COMBO_MAX_BURST) + elapsed * ANTI_CHEAT.COMBO_REFILL_PER_SEC
  )
  entry.nearMissBudget = math.min(
    ANTI_CHEAT.NM_MAX_BURST,
    (entry.nearMissBudget or ANTI_CHEAT.NM_MAX_BURST) + elapsed * ANTI_CHEAT.NM_REFILL_PER_SEC
  )

  if rawScore < 0 or rawNearMisses < 0 or rawSpeed < 0 or rawSpeed > ANTI_CHEAT.MAX_REPORTED_SPEED_KMH then
    logAntiCheatWarning(pid, entry, now, string.format("out-of-range values (score=%.0f, nm=%.0f, speed=%.1f)", rawScore, rawNearMisses, rawSpeed))
    return
  end

  local clampedScore = math.floor(clamp(rawScore, 0, MAX_SCORE))
  local clampedNearMisses = math.floor(clamp(rawNearMisses, 0, MAX_NEAR_MISSES))
  local newSpeed = math.floor(clamp(rawSpeed, 0, MAX_SPEED_KMH))
  local newMult = round2(clamp(rawMult, 1.0, 10.0))

  -- Run reset (score == 0): reset monotonic run trackers without refilling anti-cheat budgets
  if clampedScore == 0 then
    entry.score = 0
    entry.multiplier = 1.0
    entry.nearMisses = 0
    entry.maxRunNearMisses = 0
    entry.speedKmh = newSpeed
    recordDuelScoreDelta(entry.name, 0)
    broadcastLeaderboard(false)
    return
  end

  local prevScore = math.floor(clamp(entry.score or 0, 0, MAX_SCORE))
  local prevBest = math.floor(clamp(entry.bestScore or 0, 0, MAX_SCORE))
  local minRequiredSpeed = (config.minScoreSpeedKmh or 80) * ANTI_CHEAT.MIN_SPEED_RATIO

  local requiredCost = 0
  local isPositiveGain = false
  if clampedScore > prevScore then
    requiredCost = clampedScore - prevScore
    isPositiveGain = true
  elseif clampedScore < prevScore then
    -- Non-zero drop (e.g., missed 0 packet after crash): validate new score against budget
    requiredCost = clampedScore
    isPositiveGain = true
  end

  -- Track near-misses monotonically per run (reset only when score == 0)
  local prevMaxRunNm = math.floor(clamp(entry.maxRunNearMisses or 0, 0, MAX_NEAR_MISSES))
  local nmInc = (clampedNearMisses > prevMaxRunNm) and (clampedNearMisses - prevMaxRunNm) or 0

  if nmInc > 0 then
    if newSpeed < minRequiredSpeed then
      logAntiCheatWarning(pid, entry, now, string.format("near-miss +%d below min speed (%.0f < %.0f km/h)", nmInc, newSpeed, minRequiredSpeed))
      return
    end
    if not isPositiveGain then
      logAntiCheatWarning(pid, entry, now, string.format("near-miss +%d without score gain", nmInc))
      return
    end
    if nmInc > math.floor(entry.nearMissBudget + 1e-6) then
      logAntiCheatWarning(pid, entry, now, string.format("near-miss spike +%d > budget %.1f", nmInc, entry.nearMissBudget))
      return
    end
  end

  local useComboBudget = (nmInc > 0)
    or ((entry.lastValidatedNmAt or 0) > 0 and (now - entry.lastValidatedNmAt) <= ANTI_CHEAT.COMBO_GRACE_SEC)

  if isPositiveGain then
    if newSpeed < minRequiredSpeed then
      logAntiCheatWarning(pid, entry, now, string.format("score gain +%d below min speed (%.0f < %.0f km/h)", requiredCost, newSpeed, minRequiredSpeed))
      return
    end

    local availableBudget = entry.scoreBudget + (useComboBudget and entry.comboBudget or 0)
    if requiredCost > availableBudget then
      logAntiCheatWarning(
        pid,
        entry,
        now,
        string.format("score jump +%d > budget %.0f (elapsed=%ds, speed=%d)", requiredCost, availableBudget, elapsed, newSpeed)
      )
      return
    end

    if useComboBudget then
      local fromCombo = math.min(entry.comboBudget, requiredCost)
      entry.comboBudget = entry.comboBudget - fromCombo
      entry.scoreBudget = math.max(0, entry.scoreBudget - (requiredCost - fromCombo))
    else
      entry.scoreBudget = math.max(0, entry.scoreBudget - requiredCost)
    end
  else
    -- Disallow climbing multiplier while score is flat
    newMult = math.min(newMult, entry.multiplier or 1.0)
  end

  if nmInc > 0 then
    entry.nearMissBudget = math.max(0, entry.nearMissBudget - nmInc)
    entry.maxRunNearMisses = clampedNearMisses
    entry.lastValidatedNmAt = now
  end

  local acceptedBest = math.max(prevBest, clampedScore)
  entry.score = clampedScore
  entry.bestScore = acceptedBest
  entry.multiplier = newMult
  entry.nearMisses = clampedNearMisses
  entry.speedKmh = newSpeed

  updatePlayerRecord(entry.name, entry.bestScore, newMult, nmInc, newSpeed)
  recordDuelScoreDelta(entry.name, clampedScore)

  broadcastLeaderboard(false)
end

function nohesi_onNearMiss(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "near_miss", 4.0, 6) then
    return
  end
  if type(data) ~= "string" or #data > MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local rawPts = tonumber(parsed.points) or 0
  local rawMult = tonumber(parsed.multiplier) or entry.multiplier or 1.0
  local rawSpd = tonumber(parsed.speedKmh) or entry.speedKmh or 0
  if not isFinite(rawPts) or not isFinite(rawMult) or not isFinite(rawSpd) then
    return
  end

  local minRequiredSpeed = (config.minScoreSpeedKmh or 80) * ANTI_CHEAT.MIN_SPEED_RATIO
  if rawSpd < minRequiredSpeed or rawSpd > ANTI_CHEAT.MAX_REPORTED_SPEED_KMH then
    return
  end

  local kind = (type(parsed.kind) == "string" and VALID_BONUS_KINDS[parsed.kind])
    and parsed.kind
    or "near_miss"
  local pts = math.floor(clamp(rawPts, 0, MAX_NEAR_MISS_POINTS))
  local mult = round2(clamp(rawMult, 1.0, 10.0))
  local spd = math.floor(clamp(rawSpd, 0, MAX_SPEED_KMH))

  -- Do NOT mutate records.players here; only validated scoring updates records.players
  emitLauncherEvent({
    type = "near_miss",
    playerName = entry.name,
    kind = kind,
    points = pts,
    multiplier = mult,
    speedKmh = spd,
  })
end

function nohesi_onSpeedTrapPass(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "speed_trap", 0.2, 1) then
    return
  end
  if type(data) ~= "string" or #data > MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local trapId = trim(stripControlChars(tostring(parsed.trapId or ""))):sub(1, 40)
  local canonical = CANONICAL_SPEED_TRAPS[trapId]
  if not canonical then
    return
  end
  local effMapId = resolveEffectiveMapId()
  if SPEED_TRAPS_BY_MAP[effMapId] and canonical.mapId ~= effMapId then
    return
  end

  -- Always use canonical server trapName (ignore client-supplied trapName)
  local trapName = canonical.name
  local vehicle = trim(stripControlChars(tostring(parsed.vehicle or ""))):sub(1, 48)
  if vehicle == "" then
    vehicle = "Unknown"
  end

  local rawSpeed = tonumber(parsed.speedKmh)
  if not isFinite(rawSpeed) or rawSpeed < MIN_SPEED_TRAP_KMH or rawSpeed > MAX_SPEED_TRAP_KMH then
    return
  end
  local speedKmh = math.floor(rawSpeed)

  updatePlayerRecord(entry.name, nil, nil, 0, speedKmh)

  local existing = records.speedTraps[trapId]
  local prevSpeed = existing and (tonumber(existing.speedKmh) or 0) or 0
  if not existing or speedKmh > prevSpeed then
    local now = os.time()
    records.speedTraps[trapId] = {
      trapName = trapName,
      holder = entry.name,
      speedKmh = speedKmh,
      vehicle = vehicle,
      ts = now,
    }
    recordsDirty = true
    saveRecords(false)

    local payload = {
      trapId = trapId,
      trapName = trapName,
      holder = entry.name,
      speedKmh = speedKmh,
      vehicle = vehicle,
      isNewRecord = true,
    }
    triggerClient(-1, "NoHesi_SpeedTrapRecord", payload)
    sendChat(
      -1,
      string.format("[NoHesi Radar] %s bateu o recorde em %s: %d km/h (%s)!", entry.name, trapName, speedKmh, vehicle)
    )
    emitLauncherEvent({
      type = "speed_trap_record",
      trapId = trapId,
      trapName = trapName,
      holder = entry.name,
      speedKmh = speedKmh,
      vehicle = vehicle,
    })
  else
    triggerClient(pid, "NoHesi_SpeedTrapRecord", {
      trapId = trapId,
      trapName = trapName,
      holder = existing.holder or "",
      speedKmh = prevSpeed,
      vehicle = existing.vehicle or "",
      passedSpeedKmh = speedKmh,
      isNewRecord = false,
    })
  end
end

function nohesi_onStartDuel(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "duel", 0.2, 1) then
    sendChat(pid, "[NoHesi Duelo] Aguarda 5 segundos antes de iniciar ou parar um duelo.")
    return
  end
  if type(data) ~= "string" or #data > MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local action = trim(stripControlChars(tostring(parsed.action or "start"))):lower()
  if action == "stop" then
    if not duelState.active then
      sendChat(pid, "[NoHesi Duelo] Não há nenhum duelo ativo neste momento.")
      return
    end
    local canStop = isPlayerAdmin(pid, entry.name)
      or (config.allowGuestDuels == true and entry.name == duelState.startedBy)
    if not canStop then
      sendChat(pid, "[NoHesi Duelo] Permissão negada: apenas o Host/Admin pode parar o duelo.")
      return
    end
    stopDuel(entry.name, false)
  elseif action == "start" then
    if not isPlayerAdmin(pid, entry.name) and config.allowGuestDuels ~= true then
      sendChat(pid, "[NoHesi Duelo] Permissão negada: apenas o Host/Admin pode iniciar duelos nesta sala.")
      return
    end
    if duelState.active then
      local rem = math.max(0, duelState.endsAt - os.time())
      sendChat(pid, string.format("[NoHesi Duelo] Já existe um duelo ativo (%ds restantes).", rem))
      return
    end
    local cooldownLeft = DUEL_LIMITS.COOLDOWN_SEC - (os.time() - (duelState.lastEndedAt or 0))
    if (duelState.lastEndedAt or 0) > 0 and cooldownLeft > 0 then
      sendChat(pid, string.format("[NoHesi Duelo] Aguarda %ds antes de iniciar um novo duelo.", cooldownLeft))
      return
    end
    local validDur = DUEL_LIMITS.DEFAULT_DURATION_SEC
    if parsed.durationSec ~= nil then
      local rawDur = tonumber(parsed.durationSec)
      if not isFinite(rawDur) or rawDur < DUEL_LIMITS.MIN_DURATION_SEC or rawDur > DUEL_LIMITS.MAX_DURATION_SEC then
        sendChat(pid, "[NoHesi Duelo] Duração inválida (usa entre 1 e 15 minutos).")
        return
      end
      validDur = math.floor(rawDur + 0.5)
    end
    startDuel(entry.name, validDur)
  end
end

function nohesi_onDuelTick()
  if not duelState.active then
    return
  end
  local remaining = math.max(0, duelState.endsAt - os.time())
  if remaining <= 0 then
    stopDuel("Server", true)
  else
    triggerClient(-1, "NoHesi_DuelSync", buildDuelPayload(remaining))
  end
end

function nohesi_onSetRoomEnv(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "room_env", 0.5, 2) then
    return
  end
  if type(data) ~= "string" or #data > MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  if not isPlayerAdmin(pid, entry.name) then
    sendChat(pid, "[NoHesi] Permissão negada: apenas o Host ou administradores podem sincronizar o clima/hora da sala.")
    return
  end

  local parsed = jsonDecode(data, MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local presetId = nil
  if parsed.presetId ~= nil then
    local rawPreset = trim(stripControlChars(tostring(parsed.presetId))):lower()
    if rawPreset ~= "" then
      if not VALID_ENV_PRESETS[rawPreset] then
        sendChat(pid, "[NoHesi] Preset de ambiente inválido (usa: midnight, sunset, day, rain).")
        return
      end
      presetId = rawPreset
    end
  end

  local hour24 = nil
  if parsed.hour24 ~= nil then
    local h = tonumber(parsed.hour24)
    if not isFinite(h) or h < 0 or h > 24 then
      sendChat(pid, "[NoHesi] Hora inválida (usa um valor entre 0 e 24).")
      return
    end
    hour24 = round2(h)
  end

  local play = nil
  if parsed.play ~= nil then
    if type(parsed.play) ~= "boolean" then
      return
    end
    play = parsed.play
  end

  if presetId == nil and hour24 == nil and play == nil then
    return
  end

  -- Merge partial updates into prior roomEnv so toggling play preserves presetId/hour24
  local prevEnv = type(roomEnv) == "table" and roomEnv or {}
  local mergedPresetId = (presetId ~= nil) and presetId or prevEnv.presetId
  local mergedHour24 = (hour24 ~= nil) and hour24 or prevEnv.hour24
  local mergedPlay = (play ~= nil) and play or prevEnv.play

  roomEnv = {
    presetId = mergedPresetId,
    hour24 = mergedHour24,
    play = mergedPlay,
    setBy = entry.name,
  }

  triggerClient(-1, "NoHesi_EnvSync", roomEnv)

  local descParts = {}
  if mergedPresetId then descParts[#descParts + 1] = "preset=" .. mergedPresetId end
  if mergedHour24 ~= nil then descParts[#descParts + 1] = string.format("hora=%.1fh", mergedHour24) end
  if mergedPlay ~= nil then descParts[#descParts + 1] = mergedPlay and "ciclo=ON" or "ciclo=OFF" end
  sendChat(
    -1,
    string.format("[NoHesi Ambiente] %s sincronizou a sala (%s).", entry.name, table.concat(descParts, ", "))
  )
  emitLauncherEvent({
    type = "room_env",
    presetId = mergedPresetId,
    hour24 = mergedHour24,
    play = mergedPlay,
    setBy = entry.name,
  })
end

function nohesi_onSaveSpawn(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  if not checkRateLimit(pid, "save_spawn", 0.2, 1) then
    sendChat(pid, "[NoHesi] Aguarda 5 segundos antes de guardar outro spawn.")
    return
  end
  if type(data) ~= "string" or #data > MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  if not isPlayerAdmin(pid, entry.name) then
    sendChat(pid, "[NoHesi] Permissão negada: apenas o host ou administradores (adminPlayers) podem guardar spawns.")
    return
  end

  local parsed = jsonDecode(data, MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local zone = sanitizeZone(parsed, entry.name, true)
  if not zone then
    sendChat(pid, "[NoHesi] Coordenadas de spawn inválidas.")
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

function onNoHesiSetBarriers(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  if not isPlayerAdmin(pid, entry.name) then
    if checkRateLimit(pid, "set_barriers_deny", 1.0, 2) then
      sendChat(pid, "[NoHesi] Apenas o Host/Admin pode alterar barreiras da sala.")
      sendBarriersToClient(pid)
    end
    return
  end
  if not checkRateLimit(pid, "set_barriers", 0.2, 1) then
    sendChat(pid, "[NoHesi] Aguarda 5 segundos antes de alterar barreiras novamente.")
    sendBarriersToClient(pid)
    return
  end
  if type(data) ~= "string" or #data > MAX_BARRIERS_PAYLOAD_BYTES then
    return
  end

  local parsed = jsonDecode(data, MAX_BARRIERS_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local sanitized, rejectedSpawnCount = sanitizeBarriersState(parsed)
  barriersState = sanitized
  saveBarriers()
  triggerClient(-1, "NoHesi_BarriersSync", barriersState)
  if rejectedSpawnCount > 0 then
    sendChat(
      pid,
      string.format("[NoHesi] %d barreira(s) rejeitada(s): demasiado perto de uma zona de spawn (mín. 35m).", rejectedSpawnCount)
    )
  end
end

function nohesi_onChatMessage(player_id, player_name, message)
  -- Block log-injection / ANSI ESC / [NOHESI_EVENT spoofing from chat & server stdout
  local rawMsg = tostring(message or "")
  if rawMsg:find("[\r\n\27]") or rawMsg:lower():find("%[nohesi_event") then
    return 1
  end

  local pid = validPlayerId(player_id)
  if pid == nil then
    if tonumber(player_id) == -1 then
      pid = -1
    else
      return 0
    end
  end

  local msg = trim(stripControlChars(rawMsg))
  if msg == "" or msg:sub(1, 1) ~= "/" then
    return 0
  end

  local cmd, rest = msg:match("^(/[%w_]+)%s*(.*)$")
  if not cmd then
    return 0
  end
  cmd = cmd:lower()
  rest = trim(stripControlChars(rest or ""))

  if cmd ~= "/nohesi"
    and cmd ~= "/leaderboard"
    and cmd ~= "/lb"
    and cmd ~= "/records"
    and cmd ~= "/traps"
    and cmd ~= "/duel"
    and cmd ~= "/spawns"
    and cmd ~= "/setspawn"
    and cmd ~= "/tp"
    and cmd ~= "/car"
    and cmd ~= "/traffic"
  then
    return 0
  end

  if pid >= 0 then
    if not isPlayerOnline(pid) then
      return 1
    end
    if not checkRateLimit(pid, "chat_cmd", 1.0, 3) then
      sendChat(pid, "[NoHesi] Demasiados comandos. Tenta novamente num segundo.")
      return 1
    end
  end

  if cmd == "/nohesi" then
    sendChat(
      pid,
      "[NoHesi v4.8] Comandos: /lb | /records | /traps | /duel <1-15>|stop | /spawns | /setspawn <nome> | /tp <nome> | /car | /traffic"
    )
    return 1
  elseif cmd == "/leaderboard" or cmd == "/lb" then
    local entries = buildSortedLeaderboard()
    if #entries == 0 then
      sendChat(pid, "[NoHesi] Ainda sem pontuações registadas.")
    else
      sendChat(pid, "[NoHesi] --- TOP 5 LEADERBOARD ---")
      local limit = math.min(5, #entries)
      for i = 1, limit do
        local e = entries[i]
        sendChat(
          pid,
          string.format("#%d %s - Best: %.0f | Combo: x%.1f | NM: %.0f", i, e.name, e.bestScore, e.multiplier, e.nearMisses)
        )
      end
    end
    return 1
  elseif cmd == "/records" then
    local top = buildTopRecordsList(5)
    if #top == 0 then
      sendChat(pid, "[NoHesi] Ainda sem recordes permanentes registados.")
    else
      sendChat(pid, "[NoHesi] --- TOP 5 RECORDES ALL-TIME ---")
      for i = 1, #top do
        local r = top[i]
        sendChat(
          pid,
          string.format(
            "#%d %s - PB: %d | Max: x%.1f | Top: %d km/h | NM: %d",
            i, r.name, r.bestScore, r.maxMultiplier, r.topSpeedKmh, r.totalNearMisses
          )
        )
      end
    end
    return 1
  elseif cmd == "/traps" then
    local traps = buildSpeedTrapsList()
    if #traps == 0 then
      sendChat(pid, "[NoHesi Radar] Ainda sem recordes de radar registados.")
    else
      sendChat(pid, "[NoHesi Radar] --- RECORDES DE VELOCIDADE ---")
      local limit = math.min(8, #traps)
      for i = 1, limit do
        local t = traps[i]
        sendChat(
          pid,
          string.format("#%d %s: %d km/h por %s (%s)", i, t.trapName, t.speedKmh, t.holder, t.vehicle)
        )
      end
    end
    return 1
  elseif cmd == "/duel" then
    local arg = rest:lower()
    if arg == "stop" then
      if pid >= 0 and not checkRateLimit(pid, "duel", 0.2, 1) then
        sendChat(pid, "[NoHesi Duelo] Aguarda 5 segundos antes de iniciar ou parar um duelo.")
        return 1
      end
      if not duelState.active then
        sendChat(pid, "[NoHesi Duelo] Não há nenhum duelo ativo neste momento.")
        return 1
      end
      local pName = (pid >= 0) and safeGetPlayerName(pid) or "Server"
      local canStop = (pid == -1)
        or isPlayerAdmin(pid, pName)
        or (config.allowGuestDuels == true and pName == duelState.startedBy)
      if not canStop then
        sendChat(pid, "[NoHesi Duelo] Permissão negada: apenas o Host/Admin pode parar o duelo.")
        return 1
      end
      stopDuel(pName, false)
      return 1
    elseif arg:match("^%d+$") then
      local mins = tonumber(arg)
      if not isFinite(mins) or mins < 1 or mins > 15 then
        sendChat(pid, "[NoHesi Duelo] Duração inválida (usa entre 1 e 15 minutos).")
        return 1
      end
      if pid >= 0 and not checkRateLimit(pid, "duel", 0.2, 1) then
        sendChat(pid, "[NoHesi Duelo] Aguarda 5 segundos antes de iniciar ou parar um duelo.")
        return 1
      end
      local pName = (pid >= 0) and safeGetPlayerName(pid) or "Server"
      if pid >= 0 and not isPlayerAdmin(pid, pName) and config.allowGuestDuels ~= true then
        sendChat(pid, "[NoHesi Duelo] Permissão negada: apenas o Host/Admin pode iniciar duelos nesta sala.")
        return 1
      end
      if duelState.active then
        local rem = math.max(0, duelState.endsAt - os.time())
        sendChat(pid, string.format("[NoHesi Duelo] Já existe um duelo ativo (%ds restantes).", rem))
        return 1
      end
      local cooldownLeft = DUEL_LIMITS.COOLDOWN_SEC - (os.time() - (duelState.lastEndedAt or 0))
      if (duelState.lastEndedAt or 0) > 0 and cooldownLeft > 0 then
        sendChat(pid, string.format("[NoHesi Duelo] Aguarda %ds antes de iniciar um novo duelo.", cooldownLeft))
        return 1
      end
      if pid >= 0 then
        getTrackedPlayerEntry(pid)
      end
      startDuel(pName, math.floor(mins) * 60)
      return 1
    else
      if duelState.active then
        local rem = math.max(0, duelState.endsAt - os.time())
        local standings = buildDuelStandings()
        local leaderText = (#standings > 0)
          and string.format("#1 %s (+%d pts)", standings[1].name, standings[1].score)
          or "sem pontos"
        sendChat(pid, string.format("[NoHesi Duelo] Ativo (%ds restantes) | Líder: %s | Usa /duel stop", rem, leaderText))
      else
        sendChat(pid, "[NoHesi Duelo] Uso: /duel <1-15> (minutos) | /duel stop")
      end
      return 1
    end
  elseif cmd == "/spawns" then
    if #customSpawns == 0 then
      sendChat(
        pid,
        "[NoHesi] Sem spawns custom guardados (ativo: default). Admins podem usar /setspawn <nome>."
      )
    else
      local names = {}
      for i = 1, #customSpawns do
        local marker = (customSpawns[i].id == activeSpawnZoneId) and "*" or ""
        names[#names + 1] = marker .. customSpawns[i].name
      end
      sendChat(
        pid,
        "[NoHesi] Spawns da sala (*=ativo): " .. table.concat(names, ", ") .. " | Usa /tp <nome>"
      )
    end
    return 1
  elseif cmd == "/setspawn" then
    if pid < 0 then
      print("[NoHesi] /setspawn requer um jogador em jogo com posição de veículo.")
      return 1
    end
    local entry = getTrackedPlayerEntry(pid)
    local pName = (entry and entry.name) or safeGetPlayerName(pid)
    if not isPlayerAdmin(pid, pName) then
      sendChat(pid, "[NoHesi] Permissão negada: apenas o host ou administradores (adminPlayers) podem guardar spawns.")
      return 1
    end
    local spotName = rest ~= "" and rest:sub(1, 36) or ("Highway Spot #" .. tostring(#customSpawns + 1))
    triggerClient(pid, "NoHesi_RequestSaveSpawn", { name = spotName })
    sendChat(pid, "[NoHesi] A guardar posição atual como spawn '" .. spotName .. "'...")
    return 1
  elseif cmd == "/tp" then
    if pid < 0 then
      return 1
    end
    getTrackedPlayerEntry(pid)
    local cleanTarget = rest:sub(1, 48)
    if cleanTarget == "" or cleanTarget:lower() == "default" then
      local zone = (cleanTarget:lower() == "default") and { id = "default", name = "Default" } or findCustomZone(activeSpawnZoneId)
      sendSpawnAssign(pid, zone or { id = "default", name = "Default" }, true)
      sendChat(pid, "[NoHesi] A teleportar em formação (Slot #" .. tostring((playerSlots[pid] or 0) + 1) .. ")...")
    else
      local zone = findCustomZone(cleanTarget)
      if zone then
        sendSpawnAssign(pid, zone, true)
        sendChat(pid, "[NoHesi] A teleportar para '" .. zone.name .. "' em formação!")
      else
        -- Allow teleporting to native map SpawnSphere by name
        sendSpawnAssign(pid, { id = cleanTarget, name = cleanTarget, objectname = cleanTarget }, true)
        sendChat(pid, "[NoHesi] A procurar spawn '" .. cleanTarget .. "' no mapa...")
      end
    end
    return 1
  elseif cmd == "/car" then
    if pid < 0 then
      return 1
    end
    triggerClient(pid, "NoHesi_RespawnCar", "")
    sendChat(
      pid,
      "[NoHesi] A carregar carro da sala (" .. tostring(config.starterVehicleModel or "etkc") .. ")..."
    )
    return 1
  elseif cmd == "/traffic" then
    sendChat(
      pid,
      string.format(
        "[NoHesi v4.8] Preset: %s | Tráfego: %.0f carros @ %.0f km/h (Estilo %s, Risco %.2f, Modo %s) | Variance: %s | Recycle: %s | Vel. Min: %.0f km/h",
        tostring(config.presetId or "nohesi_classic"),
        config.trafficCount,
        math.floor(config.trafficSpeedKmh),
        tostring(config.trafficAiStyle or "highway_flow"),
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

-- Defense-in-depth: reject local AI simple_traffic vehicles if any client tries to sync them to BeamMP
function onNoHesiVehicleSpawnFilter(player_id, vehicle_id, data)
  if type(data) == "string" then
    if data:find('"simple_traffic"', 1, true) then
      local parsed = jsonDecode(data, MAX_FILE_JSON_BYTES)
      if type(parsed) == "table" then
        if parsed.jbm == "simple_traffic" then
          return 1
        end
        return 0
      end
      if data:find('"jbm"%s*:%s*"simple_traffic"') then
        return 1
      end
    end
  elseif type(data) == "table" then
    if data.jbm == "simple_traffic" then
      return 1
    end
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
  loadRecords()
  loadBarriers()

  if type(MP) == "table" and type(MP.RegisterEvent) == "function" then
    MP.RegisterEvent("onPlayerJoin", "nohesi_onPlayerJoin")
    MP.RegisterEvent("onPlayerDisconnect", "nohesi_onPlayerDisconnect")
    MP.RegisterEvent("onChatMessage", "nohesi_onChatMessage")
    MP.RegisterEvent("onVehicleSpawn", "onNoHesiVehicleSpawnFilter")
    MP.RegisterEvent("NoHesi_RequestConfig", "nohesi_onRequestConfig")
    MP.RegisterEvent("NoHesi_Ping", "nohesi_onPing")
    MP.RegisterEvent("NoHesi_ScoreUpdate", "nohesi_onScoreUpdate")
    MP.RegisterEvent("NoHesi_NearMiss", "nohesi_onNearMiss")
    MP.RegisterEvent("NoHesi_SaveSpawn", "nohesi_onSaveSpawn")
    MP.RegisterEvent("NoHesi_SpeedTrapPass", "nohesi_onSpeedTrapPass")
    MP.RegisterEvent("NoHesi_StartDuel", "nohesi_onStartDuel")
    MP.RegisterEvent("NoHesi_DuelTick", "nohesi_onDuelTick")
    MP.RegisterEvent("NoHesi_SetRoomEnv", "nohesi_onSetRoomEnv")
    MP.RegisterEvent("NoHesi_SetBarriers", "onNoHesiSetBarriers")

    if type(MP.CancelEventTimer) == "function" then
      pcall(MP.CancelEventTimer, "NoHesi_DuelTick")
    end
    if type(MP.CreateEventTimer) == "function" then
      MP.CreateEventTimer("NoHesi_DuelTick", 1000)
    end

    if type(MP.GetPlayers) == "function" then
      local ok, current = pcall(MP.GetPlayers)
      if ok and type(current) == "table" then
        local sortedPids = {}
        for rawPid, _ in pairs(current) do
          local pid = validPlayerId(rawPid)
          if pid ~= nil then
            sortedPids[#sortedPids + 1] = pid
          end
        end
        table.sort(sortedPids)
        for i = 1, #sortedPids do
          local pid = sortedPids[i]
          ensurePlayerTracked(pid)
          sendConfigToClient(pid)
          sendSpawnAssign(pid, nil, false)
          sendRecordsToClient(pid)
          sendRoomEnvToClient(pid)
          sendDuelToClient(pid)
          sendBarriersToClient(pid)
        end
      end
    end
  end

  broadcastPlayers()
  broadcastLeaderboard(true)
  print("[NoHesi] BeamMP v4.8.0 Server plugin initialized.")
end
