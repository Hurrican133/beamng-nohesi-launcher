-- NoHesi v6.3.0 Gamemode - BeamMP Server Plugin (Lua 5.3)
-- Manages shared NoHesi config sync, Host-synced shared BeamMP traffic + role locks,
-- spawn slot allocation (anti-overlap), persistent custom spawn zones (spawns.json),
-- persistent records (records.json), Speed Traps, Timed Point Duels, Host/Admin synced
-- room environment & barriers, calibrated Anti-Cheat, live leaderboard, bonus events,
-- chat/console commands, and [NOHESI_EVENT] telemetry.

-- ============================================================================
-- Consolidated Constants (Lua 5.3 local-count hygiene: single C table)
-- ============================================================================

local C = {
  CONFIG_PATHS = {
    "Resources/Server/NoHesi/config.json",
    "config.json",
  },
  SPAWNS_PATHS = {
    "Resources/Server/NoHesi/spawns.json",
    "spawns.json",
  },
  RECORDS_PATHS = {
    "Resources/Server/NoHesi/records.json",
    "records.json",
  },
  BARRIERS_PATHS = {
    "Resources/Server/NoHesi/barriers.json",
    "barriers.json",
  },

  DEFAULT_CONFIG = {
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
  },

  -- Canonical server-side Speed Trap allowlist with coordinates (1:1 match with client main.lua)
  SPEED_TRAPS_BY_MAP = {
    c1 = {
      { id = "c1_shibaura", name = "Shibaura Straight", pos = { x = 1102, y = 4709, z = 874 }, radius = 40 },
      { id = "c1_tatsumi", name = "Tatsumi Straight", pos = { x = 5932, y = 4668, z = 874 }, radius = 40 },
      { id = "c1_yotsuya", name = "Yotsuyakamicho", pos = { x = 832, y = -4063, z = 850 }, radius = 40 },
      { id = "c1_haneda", name = "Haneda Wangan", pos = { x = 3820, y = -5113, z = 852 }, radius = 40 },
      { id = "c1_shin", name = "Shin-yamashita", pos = { x = -8443, y = -16068, z = 867 }, radius = 40 },
    },
    west_coast_usa = {
      { id = "wcusa_highway_n", name = "Belasco Highway North", pos = { x = -490, y = 320, z = 104 }, radius = 45 },
      { id = "wcusa_highway_s", name = "Belasco Bridge Straight", pos = { x = 220, y = -580, z = 104 }, radius = 45 },
    },
    italy = {
      { id = "italy_autostrada_w", name = "Autostrada West", pos = { x = -720, y = 480, z = 148 }, radius = 45 },
      { id = "italy_airport_run", name = "Aeroporto Straight", pos = { x = 920, y = -910, z = 142 }, radius = 45 },
    },
  },
  CANONICAL_SPEED_TRAPS = {},

  -- Known Shutoko C1 spawn zones protected from custom barrier trapping (C1 map only)
  KNOWN_C1_SPAWN_ZONES = {
    { name = "Tatsumi 1st PA", x = 5932.34, y = 4667.84, z = 874.49 },
    { name = "Shibaura PA", x = 1102.37, y = 4709.02, z = 874.11 },
    { name = "Yotsuyakamicho", x = 831.67, y = -4062.70, z = 849.90 },
    { name = "Shin-yamashita", x = -8443.49, y = -16068.25, z = 866.72 },
    { name = "Hanedakuko", x = 3819.65, y = -5113.19, z = 852.16 },
  },

  BARRIER_SPAWN_EXCLUSION_RADIUS_M = 35.0,
  BARRIER_SPAWN_EXCLUSION_DZ_M = 18.0,
  BARRIER_MIN_WIDTH_M = 2.5,
  BARRIER_MAX_WIDTH_M = 25.0,

  VALID_TRAFFIC_STYLES = {
    realistic = true,
    highway_flow = true,
    aggressive = true,
  },

  VALID_TRAFFIC_ACTIONS = {
    spawn = true,
    clear = true,
    apply = true,
  },

  MP_MAX_SHARED_TRAFFIC = 16,

  -- 4 Official Gameplay Presets (clamped to MP shared traffic cap 0..16)
  PRESETS = {
    chill_cruise = {
      presetId = "chill_cruise",
      trafficCount = 8,
      trafficSpeedKmh = 90,
      trafficRisk = 0.35,
      trafficAiMode = "traffic",
      trafficAiStyle = "realistic",
      minScoreSpeedKmh = 60,
      nearMissDistanceM = 3.2,
      closeCallDistanceM = 2.0,
      multiplierDecaySec = 8.0,
      crashResetsCombo = false,
      autoSpawnTraffic = true,
      smartTrafficVariance = true,
      smartTrafficRecycle = true,
    },
    nohesi_classic = {
      presetId = "nohesi_classic",
      trafficCount = 12,
      trafficSpeedKmh = 110,
      trafficRisk = 0.60,
      trafficAiMode = "traffic",
      trafficAiStyle = "highway_flow",
      minScoreSpeedKmh = 80,
      nearMissDistanceM = 2.6,
      closeCallDistanceM = 1.6,
      multiplierDecaySec = 5.0,
      crashResetsCombo = true,
      autoSpawnTraffic = true,
      smartTrafficVariance = true,
      smartTrafficRecycle = true,
    },
    insane_traffic = {
      presetId = "insane_traffic",
      trafficCount = 16,
      trafficSpeedKmh = 135,
      trafficRisk = 0.80,
      trafficAiMode = "traffic",
      trafficAiStyle = "highway_flow",
      minScoreSpeedKmh = 110,
      nearMissDistanceM = 2.2,
      closeCallDistanceM = 1.3,
      multiplierDecaySec = 4.0,
      crashResetsCombo = true,
      autoSpawnTraffic = true,
      smartTrafficVariance = true,
      smartTrafficRecycle = true,
    },
    wrong_way_chaos = {
      presetId = "wrong_way_chaos",
      trafficCount = 16,
      trafficSpeedKmh = 150,
      trafficRisk = 0.95,
      trafficAiMode = "traffic",
      trafficAiStyle = "aggressive",
      minScoreSpeedKmh = 120,
      nearMissDistanceM = 2.0,
      closeCallDistanceM = 1.2,
      multiplierDecaySec = 3.5,
      crashResetsCombo = true,
      autoSpawnTraffic = true,
      smartTrafficVariance = true,
      smartTrafficRecycle = true,
    },
  },

  VALID_BONUS_KINDS = {
    near_miss = true,
    close_call = true,
    wrong_way = true,
    thread_needle = true,
    speed_demon = true,
    speed_trap = true,
    tandem = true,
  },

  VALID_ENV_PRESETS = {
    midnight = true,
    sunset = true,
    day = true,
    rain = true,
  },

  LEADERBOARD_THROTTLE_SEC = 1,
  RECORDS_SAVE_THROTTLE_SEC = 10,
  MAX_SAVED_SPAWNS = 30,
  MAX_CUSTOM_BARRIERS = 30,
  MAX_BARRIERS_PAYLOAD_BYTES = 16384,
  MAX_RECORDS_PLAYERS = 256,
  MAX_SPEED_TRAPS = 64,
  MIN_SPEED_TRAP_KMH = 150,
  MAX_SPEED_TRAP_KMH = 460,
  MAX_PING_BYTES = 64,
  MAX_JSON_PAYLOAD_BYTES = 4096,
  MAX_FILE_JSON_BYTES = 262144,
  MAX_JSON_DEPTH = 16,
  MAX_SCORES_ENTRIES = 128,
  LEADERBOARD_MAX_ENTRIES = 25,
  MAX_SCORE = 1000000000,
  MAX_NEAR_MISSES = 1000000,
  MAX_SPEED_KMH = 460,
  MAX_NEAR_MISS_POINTS = 25000,

  ANTI_CHEAT = {
    SCORE_REFILL_PER_SEC = 4000,
    SCORE_MAX_BURST = 20000,
    COMBO_BASE_BURST = 6000,
    COMBO_PER_MULT_BURST = 3600,        -- At x10: 6000 + 36000 = 42000 pts (Close Call + Thread-the-Needle)
    COMBO_MAX_BURST = 42000,
    COMBO_BASE_REFILL_PER_SEC = 2500,
    COMBO_PER_MULT_REFILL_PER_SEC = 750, -- At x10: 10000 pts/sec refill
    COMBO_GRACE_SEC = 3.0,
    NM_REFILL_PER_SEC = 2.5,
    NM_MAX_BURST = 6,
    MIN_SPEED_RATIO = 0.80,
    MAX_REPORTED_SPEED_KMH = 520,
    WARN_THROTTLE_SEC = 10,

    -- Vehicle & MP.GetPositionRaw movement / Speed Trap validation (generous lag margins)
    POS_CHECK_INTERVAL_SEC = 3.0,
    POS_MIN_MOVE_M = 8.0,
    POS_STATIONARY_VEL_KMH = 15.0,
    POS_STATIONARY_VEL_GRACE_SEC = 3.5,
    POS_STALE_GRACE_SEC = 6.0,
    POS_RECENT_WINDOW_SEC = 5.0,
    POS_RECENT_MAX_SAMPLES = 6,
    TRAP_COOLDOWN_SEC = 20.0,
    TRAP_LAG_DIST_MARGIN_M = 400.0,
    TRAP_MAX_Z_DELTA_M = 80.0,
    TRAP_SPEED_ADD_MARGIN_KMH = 140.0,
    TRAP_SPEED_MIN_RATIO = 0.35,
    TRAP_SPEED_MIN_FLOOR_KMH = 40.0,
  },

  DUEL_LIMITS = {
    MIN_DURATION_SEC = 60,
    MAX_DURATION_SEC = 900,
    DEFAULT_DURATION_SEC = 120,
    COOLDOWN_SEC = 20,
  },

  ARRAY_MT = { __is_json_array = true },

  ESCAPE_MAP = {
    ['"']  = '\\"',
    ['\\'] = '\\\\',
    ['\b'] = '\\b',
    ['\f'] = '\\f',
    ['\n'] = '\\n',
    ['\r'] = '\\r',
    ['\t'] = '\\t',
  },
}

for mapKey, trapList in pairs(C.SPEED_TRAPS_BY_MAP) do
  for i = 1, #trapList do
    local t = trapList[i]
    C.CANONICAL_SPEED_TRAPS[t.id] = {
      id = t.id,
      name = t.name,
      mapId = mapKey,
      pos = t.pos,
      radius = t.radius or 45,
    }
  end
end

-- ============================================================================
-- Consolidated Mutable Runtime State (single S table)
-- ============================================================================

local S = {
  config = {},
  serverIpcToken = "",
  pinnedHostKey = nil,
  trafficHostPid = nil,
  adminIdentityLookup = {}, -- ["beammp:<id>"] = true
  adminNameLookup = {},     -- ["<lowerName>"] = true
  onlinePlayers = {},       -- [pid] = { id, name, identityKey }
  scoresByName = {},        -- [playerName] = { id, name, score, bestScore, ... }
  playerSlots = {},         -- [pid] = slot (0..N)
  usedSlots = {},           -- [slot] = pid
  rateBuckets = {},         -- [pid] = { [bucketKey] = { tokens, lastTs } }
  speedTrapCooldowns = {},  -- [pid] = { [trapId] = lastMonoTs }
  customSpawns = {},        -- array of { id, name, map, pos, rot, forward?, up?, createdBy }
  activeSpawnZoneId = "default",
  activeConfigFilePath = C.CONFIG_PATHS[1],
  activeSpawnsFilePath = C.SPAWNS_PATHS[1],
  activeRecordsFilePath = C.RECORDS_PATHS[1],
  activeBarriersFilePath = C.BARRIERS_PATHS[1],
  barriersState = {
    loopEnabled = true,
    customBarriers = {},
  },
  records = {
    players = {},           -- [playerName] = { bestScore, maxMultiplier, totalNearMisses, topSpeedKmh }
    speedTraps = {},        -- [trapId] = { trapName, holder, speedKmh, vehicle, ts }
  },
  recordsDirty = false,
  lastRecordsSaveAt = 0,
  duelState = {
    active = false,
    durationSec = 120,
    startedAt = 0,
    endsAt = 0,
    lastEndedAt = 0,
    startedBy = "",
    baselineScores = {},
    lastScores = {},
    duelPoints = {},
    standings = {},
    winnerName = "",
    winnerScore = 0,
  },
  roomEnv = nil,            -- { presetId, hour24, play, setBy }
  lastLeaderboardBroadcast = 0,
  initialized = false,
  clockBaseWall = nil,
  clockBaseClk = nil,
  lastMonotonicSec = nil,
}

-- ============================================================================
-- Compact Dependency-Free JSON Helper (wraps Util.JsonEncode/JsonDecode
-- when available, with pure-Lua 5.3 fallback and strict single-line output)
-- ============================================================================

local function markArray(tbl)
  return setmetatable(tbl or {}, C.ARRAY_MT)
end

local function escapeJsonString(str)
  return '"' .. str:gsub('[%z\1-\31\\"]', function(ch)
    if C.ESCAPE_MAP[ch] then
      return C.ESCAPE_MAP[ch]
    end
    return string.format("\\u%04x", string.byte(ch))
  end) .. '"'
end

local function isArrayTable(tbl)
  local mt = getmetatable(tbl)
  if mt == C.ARRAY_MT then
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
  if getmetatable(val) == C.ARRAY_MT and #val == 0 then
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
  maxDepth = maxDepth or C.MAX_JSON_DEPTH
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
  if exceedsJsonDepth(str, C.MAX_JSON_DEPTH) then
    return nil
  end
  if type(Util) == "table" and type(Util.JsonDecode) == "function" then
    local ok, decoded = pcall(Util.JsonDecode, str)
    if ok and type(decoded) == "table" then
      return decoded
    end
    return nil
  end
  local decoded = pureJsonDecode(str, C.MAX_JSON_DEPTH)
  if type(decoded) == "table" then
    return decoded
  end
  return nil
end

-- ============================================================================
-- Helpers & Monotonic Timing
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

-- Hybrid monotonic sub-second clock: uses os.clock() ms resolution when synced
-- with wall time (Windows MSVC BeamMP-Server) and cleanly re-anchors to os.time()
-- on Linux idle or mocked-wall-time test environments.
local function getMonotonicTime()
  local wall = os.time()
  local clk = (type(os.clock) == "function") and os.clock() or nil
  if not isFinite(clk) or clk < 0 then
    if S.lastMonotonicSec == nil or wall > S.lastMonotonicSec then
      S.lastMonotonicSec = wall
    end
    return S.lastMonotonicSec
  end
  if S.clockBaseWall == nil then
    S.clockBaseWall = wall
    S.clockBaseClk = clk
    S.lastMonotonicSec = wall
    return wall
  end
  local clkElapsed = clk - S.clockBaseClk
  local wallElapsed = wall - S.clockBaseWall
  if clkElapsed < 0 or (wallElapsed - clkElapsed) > 1.05 or (clkElapsed - wallElapsed) > 2.0 then
    S.clockBaseWall = wall
    S.clockBaseClk = clk
    clkElapsed = 0
  end
  local candidate = S.clockBaseWall + clkElapsed
  if candidate < S.lastMonotonicSec then
    candidate = S.lastMonotonicSec
  end
  S.lastMonotonicSec = candidate
  return candidate
end

local function checkRateLimit(pid, bucketKey, ratePerSec, burst)
  if pid == -1 then
    return true
  end
  local now = getMonotonicTime()
  local pBuckets = S.rateBuckets[pid]
  if not pBuckets then
    pBuckets = {}
    S.rateBuckets[pid] = pBuckets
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
    out = "spawn_" .. tostring(#S.customSpawns + 1)
  end
  return out:sub(1, 32)
end

local function emitLauncherEvent(payloadTable)
  local prefix = (S.serverIpcToken ~= "") and ("[NOHESI_EVENT:" .. S.serverIpcToken .. "]") or "[NOHESI_EVENT]"
  print(prefix .. jsonEncode(payloadTable))
end

local function sendChat(player_id, message)
  if type(MP) == "table" and type(MP.SendChatMessage) == "function" then
    pcall(MP.SendChatMessage, player_id, message)
  end
end

local function replyToActor(actorPid, message)
  if actorPid == -1 then
    print(tostring(message))
  else
    sendChat(actorPid, message)
  end
end

local function triggerClient(player_id, eventName, payloadTable)
  if type(MP) == "table" and type(MP.TriggerClientEvent) == "function" then
    local data = type(payloadTable) == "string" and payloadTable or jsonEncode(payloadTable)
    pcall(MP.TriggerClientEvent, player_id, eventName, data)
  end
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

-- ============================================================================
-- Config & Admin Identity Management
-- ============================================================================

local function registerAdminEntry(rawAdmin, targetList)
  if type(rawAdmin) ~= "string" then
    return nil
  end
  local cleanAdmin = trim(stripControlChars(rawAdmin)):sub(1, 64)
  if cleanAdmin == "" then
    return nil
  end
  local low = cleanAdmin:lower()
  if low:sub(1, 7) == "beammp:" then
    local idPart = trim(low:sub(8))
    if idPart == "" or idPart == "0" then
      return nil
    end
    local canonical = "beammp:" .. idPart
    if S.adminIdentityLookup[canonical] then
      return nil
    end
    S.adminIdentityLookup[canonical] = true
    targetList[#targetList + 1] = canonical
    return canonical
  elseif low:sub(1, 5) == "name:" then
    local namePart = trim(low:sub(6))
    if namePart == "" then
      return nil
    end
    if S.adminNameLookup[namePart] then
      return nil
    end
    S.adminNameLookup[namePart] = true
    targetList[#targetList + 1] = cleanAdmin:sub(6)
    return namePart
  else
    if S.adminNameLookup[low] then
      return nil
    end
    S.adminNameLookup[low] = true
    targetList[#targetList + 1] = cleanAdmin
    return cleanAdmin
  end
end

local function sanitizeConfig(parsed)
  if type(parsed) ~= "table" then
    return
  end

  local function finiteField(val)
    local n = tonumber(val)
    return isFinite(n) and n or nil
  end

  if type(parsed.presetId) == "string" and trim(stripControlChars(parsed.presetId)) ~= "" then
    S.config.presetId = trim(stripControlChars(parsed.presetId)):sub(1, 64)
  end
  if type(parsed.mapId) == "string" then
    local cleanMap = stripControlChars(parsed.mapId):gsub("[^%w_%-]", ""):sub(1, 64)
    if cleanMap ~= "" then
      S.config.mapId = cleanMap
    end
  end
  if type(parsed.customMapPath) == "string" then
    S.config.customMapPath = stripControlChars(parsed.customMapPath):sub(1, 256)
  end

  local tc = finiteField(parsed.trafficCount)
  if tc then S.config.trafficCount = math.floor(clamp(tc, 0, 40)) end

  local ts = finiteField(parsed.trafficSpeedKmh)
  if ts then S.config.trafficSpeedKmh = clamp(ts, 30, 300) end

  local tr = finiteField(parsed.trafficRisk)
  if tr then S.config.trafficRisk = clamp(tr, 0.05, 1.5) end

  -- Always enforce "traffic" mode ("random" breaks lane keeping & forward braking in BeamNG v0.41)
  S.config.trafficAiMode = "traffic"

  if type(parsed.trafficAiStyle) == "string" and C.VALID_TRAFFIC_STYLES[parsed.trafficAiStyle] then
    S.config.trafficAiStyle = parsed.trafficAiStyle
  end
  if type(parsed.modernTrafficFleet) == "boolean" then
    S.config.modernTrafficFleet = parsed.modernTrafficFleet
  end
  if type(parsed.trafficSignalsAndLights) == "boolean" then
    S.config.trafficSignalsAndLights = parsed.trafficSignalsAndLights
  end
  if type(parsed.trafficPoliceEnabled) == "boolean" then
    S.config.trafficPoliceEnabled = parsed.trafficPoliceEnabled
  end

  local ms = finiteField(parsed.minScoreSpeedKmh)
  if ms then S.config.minScoreSpeedKmh = clamp(ms, 20, 250) end

  local nm = finiteField(parsed.nearMissDistanceM)
  if nm then S.config.nearMissDistanceM = clamp(nm, 0.8, 10.0) end

  local cc = finiteField(parsed.closeCallDistanceM)
  if cc then S.config.closeCallDistanceM = clamp(cc, 0.4, 8.0) end
  if S.config.closeCallDistanceM > S.config.nearMissDistanceM then
    S.config.closeCallDistanceM = S.config.nearMissDistanceM
  end

  local md = finiteField(parsed.multiplierDecaySec)
  if md then S.config.multiplierDecaySec = clamp(md, 1.0, 30.0) end

  if type(parsed.crashResetsCombo) == "boolean" then S.config.crashResetsCombo = parsed.crashResetsCombo end
  if type(parsed.autoSpawnTraffic) == "boolean" then S.config.autoSpawnTraffic = parsed.autoSpawnTraffic end
  if type(parsed.smartTrafficVariance) == "boolean" then S.config.smartTrafficVariance = parsed.smartTrafficVariance end
  if type(parsed.smartTrafficRecycle) == "boolean" then S.config.smartTrafficRecycle = parsed.smartTrafficRecycle end
  if type(parsed.simpleTrafficVehicles) == "boolean" then S.config.simpleTrafficVehicles = parsed.simpleTrafficVehicles end
  if type(parsed.starterVehicleEnabled) == "boolean" then S.config.starterVehicleEnabled = parsed.starterVehicleEnabled end
  if type(parsed.starterVehicleModel) == "string" then
    S.config.starterVehicleModel = trim(stripControlChars(parsed.starterVehicleModel)):sub(1, 64)
  end
  if type(parsed.starterVehicleConfig) == "string" then
    S.config.starterVehicleConfig = trim(stripControlChars(parsed.starterVehicleConfig)):sub(1, 128)
  end
  if type(parsed.activeSpawnZoneId) == "string" then
    local cleanZoneId = trim(stripControlChars(parsed.activeSpawnZoneId)):sub(1, 48)
    if cleanZoneId ~= "" then
      S.config.activeSpawnZoneId = cleanZoneId
    end
  end

  if type(parsed.allowGuestDuels) == "boolean" then
    S.config.allowGuestDuels = parsed.allowGuestDuels
  end

  S.serverIpcToken = ""
  if type(parsed.ipcToken) == "string" then
    local tok = parsed.ipcToken
    if #tok >= 16 and #tok <= 64 and tok:match("^[A-Fa-f0-9]+$") then
      S.serverIpcToken = tok
    end
  end

  S.adminIdentityLookup = {}
  S.adminNameLookup = {}
  local sanitizedAdmins = markArray({})
  if type(parsed.adminPlayers) == "table" then
    for i = 1, math.min(#parsed.adminPlayers, 64) do
      registerAdminEntry(parsed.adminPlayers[i], sanitizedAdmins)
    end
  end
  S.config.adminPlayers = sanitizedAdmins
end

local function loadConfig()
  for k, v in pairs(C.DEFAULT_CONFIG) do
    if k == "adminPlayers" then
      S.config[k] = markArray({})
    else
      S.config[k] = v
    end
  end
  S.adminIdentityLookup = {}
  S.adminNameLookup = {}
  S.serverIpcToken = ""

  local content = nil
  local loadedPath = nil
  for i = 1, #C.CONFIG_PATHS do
    local f = io.open(C.CONFIG_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = C.CONFIG_PATHS[i]
      break
    end
  end

  S.activeConfigFilePath = loadedPath or C.CONFIG_PATHS[1]
  if loadedPath == C.CONFIG_PATHS[2] then
    S.activeSpawnsFilePath = C.SPAWNS_PATHS[2]
    S.activeRecordsFilePath = C.RECORDS_PATHS[2]
    S.activeBarriersFilePath = C.BARRIERS_PATHS[2]
  else
    S.activeSpawnsFilePath = C.SPAWNS_PATHS[1]
    S.activeRecordsFilePath = C.RECORDS_PATHS[1]
    S.activeBarriersFilePath = C.BARRIERS_PATHS[1]
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content, C.MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      sanitizeConfig(parsed)
      print("[NoHesi] Loaded v6.0.0 server config from " .. tostring(loadedPath) .. " (admins=" .. tostring(#S.config.adminPlayers) .. ")")
      S.activeSpawnZoneId = S.config.activeSpawnZoneId or "default"
      return
    end
  end

  S.activeSpawnZoneId = S.config.activeSpawnZoneId or "default"
  print("[NoHesi] Using default NoHesi v6.0.0 server config.")
end

local function saveConfig()
  local payload = {}
  for k, v in pairs(S.config) do
    if k == "adminPlayers" then
      payload[k] = markArray(v)
    else
      payload[k] = v
    end
  end
  if S.serverIpcToken ~= "" then
    payload.ipcToken = S.serverIpcToken
  end
  local encoded = pureJsonEncode(payload) .. "\n"
  local candidates = { S.activeConfigFilePath, C.CONFIG_PATHS[1], C.CONFIG_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      if writeFileAtomic(p, encoded) then
        S.activeConfigFilePath = p
        return true
      end
    end
  end
  print("[NoHesi] Warning: could not persist config.json")
  return false
end

local function isValidCoord(n)
  return isFinite(n) and math.abs(n) < 1e5
end

local function resolveEffectiveMapId()
  local mid = tostring(S.config.mapId or ""):lower()
  if C.SPEED_TRAPS_BY_MAP[mid] then
    return mid
  end
  if type(S.config.customMapPath) == "string" and S.config.customMapPath ~= "" then
    local extracted = S.config.customMapPath:lower():gsub("\\", "/"):match("^/?levels/([^/]+)/")
    if extracted and C.SPEED_TRAPS_BY_MAP[extracted] then
      return extracted
    end
  end
  return mid
end

local function isC1Map()
  if resolveEffectiveMapId() == "c1" then
    return true
  end
  if type(S.config.customMapPath) == "string" and S.config.customMapPath ~= "" then
    local low = S.config.customMapPath:lower():gsub("\\", "/")
    if low:match("^/?levels/c1/") then
      return true
    end
  end
  return false
end

-- ============================================================================
-- Persistent Spawns Storage
-- ============================================================================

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
    name = "Spawn #" .. tostring(#S.customSpawns + 1)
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
    cleanMap = stripControlChars(tostring(S.config.mapId or "")):gsub("[^%w_%-]", ""):sub(1, 64)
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

local function loadSpawns()
  S.customSpawns = {}
  local content = nil
  local loadedPath = nil
  for i = 1, #C.SPAWNS_PATHS do
    local f = io.open(C.SPAWNS_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = C.SPAWNS_PATHS[i]
      break
    end
  end

  if loadedPath then
    S.activeSpawnsFilePath = loadedPath
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content, C.MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      if type(parsed.activeZoneId) == "string" then
        local cleanZoneId = trim(stripControlChars(parsed.activeZoneId)):sub(1, 48)
        if cleanZoneId ~= "" then
          S.activeSpawnZoneId = cleanZoneId
          S.config.activeSpawnZoneId = S.activeSpawnZoneId
        end
      end
      local list = type(parsed.zones) == "table" and parsed.zones or {}
      for i = 1, math.min(#list, C.MAX_SAVED_SPAWNS) do
        local z = sanitizeZone(list[i], "Server", false)
        if z then
          S.customSpawns[#S.customSpawns + 1] = z
        end
      end
      print("[NoHesi] Loaded " .. tostring(#S.customSpawns) .. " custom spawn zone(s) from " .. tostring(loadedPath))
    end
  end
end

local function saveSpawns()
  local payload = {
    activeZoneId = S.activeSpawnZoneId,
    zones = markArray(S.customSpawns),
  }
  local encoded = pureJsonEncode(payload) .. "\n"

  local candidates = { S.activeSpawnsFilePath, C.SPAWNS_PATHS[1], C.SPAWNS_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      if writeFileAtomic(p, encoded) then
        S.activeSpawnsFilePath = p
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
  for i = 1, #S.customSpawns do
    local z = S.customSpawns[i]
    if z.id:lower() == q or z.name:lower() == q then
      return z
    end
  end
  for i = 1, #S.customSpawns do
    local z = S.customSpawns[i]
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
  local maxDistSq = C.BARRIER_SPAWN_EXCLUSION_RADIUS_M * C.BARRIER_SPAWN_EXCLUSION_RADIUS_M
  if isC1Map() then
    for i = 1, #C.KNOWN_C1_SPAWN_ZONES do
      local sz = C.KNOWN_C1_SPAWN_ZONES[i]
      local dx = bx - sz.x
      local dy = by - sz.y
      if (dx * dx + dy * dy) <= maxDistSq and math.abs(bz - sz.z) <= C.BARRIER_SPAWN_EXCLUSION_DZ_M then
        return true
      end
    end
  end
  for i = 1, #S.customSpawns do
    local z = S.customSpawns[i]
    if type(z) == "table" and type(z.pos) == "table" then
      local sx = tonumber(z.pos.x)
      local sy = tonumber(z.pos.y)
      local spz = tonumber(z.pos.z)
      if isFinite(sx) and isFinite(sy) and isFinite(spz) then
        local dx = bx - sx
        local dy = by - sy
        if (dx * dx + dy * dy) <= maxDistSq and math.abs(bz - spz) <= C.BARRIER_SPAWN_EXCLUSION_DZ_M then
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
    local limit = math.min(#raw.customBarriers, C.MAX_CUSTOM_BARRIERS)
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
            local cleanWidth = round2(clamp(bw, C.BARRIER_MIN_WIDTH_M, C.BARRIER_MAX_WIDTH_M))
            local cleanLabel = trim(stripControlChars(tostring(b.label or ""))):sub(1, 48)
            local cleanId = trim(stripControlChars(tostring(b.id or ""))):sub(1, 40)
            if cleanId == "" then
              cleanId = "barrier_" .. tostring(#out + 1)
            end
            local cleanArrowSide = (b.arrowSide == "R") and "R" or "L"
            out[#out + 1] = {
              id = cleanId,
              label = cleanLabel,
              x = round2(bx),
              y = round2(by),
              z = round2(bz),
              width = cleanWidth,
              hx = nhx,
              hy = nhy,
              arrowSide = cleanArrowSide,
            }
          end
        end
      end
    end
  end

  return sanitized, rejectedSpawnCount
end

local function loadBarriers()
  S.barriersState = {
    loopEnabled = true,
    customBarriers = markArray({}),
  }

  local content = nil
  local loadedPath = nil
  for i = 1, #C.BARRIERS_PATHS do
    local f = io.open(C.BARRIERS_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = C.BARRIERS_PATHS[i]
      break
    end
  end

  if loadedPath then
    S.activeBarriersFilePath = loadedPath
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content, C.MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      S.barriersState = sanitizeBarriersState(parsed)
      print(string.format(
        "[NoHesi] Loaded barriers state from %s (loopEnabled=%s, custom=%d)",
        tostring(loadedPath),
        tostring(S.barriersState.loopEnabled),
        #S.barriersState.customBarriers
      ))
    end
  end
end

local function saveBarriers()
  local encoded = pureJsonEncode(S.barriersState) .. "\n"
  local candidates = { S.activeBarriersFilePath, C.BARRIERS_PATHS[1], C.BARRIERS_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      if writeFileAtomic(p, encoded) then
        S.activeBarriersFilePath = p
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

local function prunePlayerRecordsIfNeeded()
  local count = 0
  for _ in pairs(S.records.players) do
    count = count + 1
  end
  while count > C.MAX_RECORDS_PLAYERS do
    local victimName = nil
    local victimBest = math.huge
    for name, rec in pairs(S.records.players) do
      local b = tonumber(rec.bestScore) or 0
      if b < victimBest then
        victimBest = b
        victimName = name
      end
    end
    if not victimName then
      break
    end
    S.records.players[victimName] = nil
    count = count - 1
  end
end

local function loadRecords()
  S.records = { players = {}, speedTraps = {} }
  S.recordsDirty = false
  local content = nil
  local loadedPath = nil
  for i = 1, #C.RECORDS_PATHS do
    local f = io.open(C.RECORDS_PATHS[i], "r")
    if f then
      content = f:read("*a")
      f:close()
      loadedPath = C.RECORDS_PATHS[i]
      break
    end
  end

  if loadedPath then
    S.activeRecordsFilePath = loadedPath
  end

  if content and content ~= "" then
    local parsed = jsonDecode(content, C.MAX_FILE_JSON_BYTES)
    if type(parsed) == "table" then
      local pCount = 0
      if type(parsed.players) == "table" then
        for rawName, rawRec in pairs(parsed.players) do
          if pCount >= C.MAX_RECORDS_PLAYERS then
            break
          end
          if type(rawName) == "string" and type(rawRec) == "table" then
            local cleanName = trim(stripControlChars(rawName)):sub(1, 48)
            if cleanName ~= "" then
              S.records.players[cleanName] = {
                bestScore = math.floor(clamp(tonumber(rawRec.bestScore) or 0, 0, C.MAX_SCORE)),
                maxMultiplier = round2(clamp(tonumber(rawRec.maxMultiplier) or 1.0, 1.0, 10.0)),
                totalNearMisses = math.floor(clamp(tonumber(rawRec.totalNearMisses) or 0, 0, C.MAX_NEAR_MISSES)),
                topSpeedKmh = math.floor(clamp(tonumber(rawRec.topSpeedKmh) or 0, 0, C.MAX_SPEED_KMH)),
              }
              pCount = pCount + 1
            end
          end
        end
      end

      local tCount = 0
      if type(parsed.speedTraps) == "table" then
        for rawId, rawTrap in pairs(parsed.speedTraps) do
          if tCount >= C.MAX_SPEED_TRAPS then
            break
          end
          if type(rawId) == "string" and type(rawTrap) == "table" then
            local cleanId = trim(stripControlChars(rawId)):sub(1, 40)
            local canonical = C.CANONICAL_SPEED_TRAPS[cleanId]
            local spd = tonumber(rawTrap.speedKmh)
            if canonical and isFinite(spd) and spd >= C.MIN_SPEED_TRAP_KMH and spd <= C.MAX_SPEED_TRAP_KMH then
              local cleanHolder = trim(stripControlChars(tostring(rawTrap.holder or "Unknown"))):sub(1, 48)
              if cleanHolder == "" then cleanHolder = "Unknown" end
              local cleanVeh = trim(stripControlChars(tostring(rawTrap.vehicle or "Unknown"))):sub(1, 48)
              if cleanVeh == "" then cleanVeh = "Unknown" end
              local ts = tonumber(rawTrap.ts)
              S.records.speedTraps[cleanId] = {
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
  if not S.recordsDirty then
    return false
  end
  local now = os.time()
  if not force and (now - S.lastRecordsSaveAt) < C.RECORDS_SAVE_THROTTLE_SEC then
    return false
  end

  prunePlayerRecordsIfNeeded()
  local encoded = pureJsonEncode(S.records) .. "\n"
  local candidates = { S.activeRecordsFilePath, C.RECORDS_PATHS[1], C.RECORDS_PATHS[2] }
  for i = 1, #candidates do
    local p = candidates[i]
    if type(p) == "string" and p ~= "" then
      if writeFileAtomic(p, encoded) then
        S.activeRecordsFilePath = p
        S.lastRecordsSaveAt = now
        S.recordsDirty = false
        return true
      end
    end
  end
  print("[NoHesi] Warning: could not persist records.json")
  return false
end

local function getOrCreatePlayerRecord(playerName)
  local rec = S.records.players[playerName]
  if not rec then
    rec = {
      bestScore = 0,
      maxMultiplier = 1.0,
      totalNearMisses = 0,
      topSpeedKmh = 0,
    }
    S.records.players[playerName] = rec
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
    rec.bestScore = math.floor(clamp(bestScore, 0, C.MAX_SCORE))
    changed = true
  end
  if mult and mult > rec.maxMultiplier then
    rec.maxMultiplier = round2(clamp(mult, 1.0, 10.0))
    changed = true
  end
  if nmDelta and nmDelta > 0 then
    local nextNm = math.floor(clamp(rec.totalNearMisses + nmDelta, 0, C.MAX_NEAR_MISSES))
    if nextNm ~= rec.totalNearMisses then
      rec.totalNearMisses = nextNm
      changed = true
    end
  end
  if speedKmh and speedKmh > rec.topSpeedKmh then
    rec.topSpeedKmh = math.floor(clamp(speedKmh, 0, C.MAX_SPEED_KMH))
    changed = true
  end

  if changed then
    S.recordsDirty = true
    saveRecords(false)
  end
end

local function buildSpeedTrapsList()
  local list = markArray({})
  for trapId, t in pairs(S.records.speedTraps) do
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
  for name, rec in pairs(S.records.players) do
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
-- Player Online Status, Identity & Server-Side Vehicle Position Validation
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
  if S.onlinePlayers[player_id] and S.onlinePlayers[player_id].name then
    return S.onlinePlayers[player_id].name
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
  if pid == nil or pid < 0 or S.onlinePlayers[pid] == nil then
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
  local p = S.onlinePlayers[pid]
  local idKey = (p and p.identityKey) or getPlayerIdentityKey(pid, playerName)
  if type(S.config.adminPlayers) == "table" and #S.config.adminPlayers > 0 then
    if idKey and idKey:sub(1, 7) == "beammp:" and S.adminIdentityLookup[idKey] == true then
      return true
    end
    local name = trim(stripControlChars(tostring(playerName or safeGetPlayerName(pid)))):lower()
    if name ~= "" and S.adminNameLookup[name] == true then
      return true
    end
    return false
  end
  -- Decoupled from formation slot 0: pin initial host's BeamMP identity across reconnects
  if S.pinnedHostKey == nil then
    return false
  end
  return idKey ~= nil and idKey == S.pinnedHostKey
end

local function isTrafficValue(v)
  return v == true or v == "true" or v == 1 or v == "1"
end

local function isTrafficOrUnicycleVehicleData(rawData)
  if type(rawData) == "table" then
    local jbm = type(rawData.jbm) == "string" and rawData.jbm:lower() or ""
    if jbm == "simple_traffic" or jbm == "unicycle" then
      return true
    end
    if isTrafficValue(rawData.isTraffic) then
      return true
    end
    if type(rawData.vcf) == "table" and isTrafficValue(rawData.vcf.isTraffic) then
      return true
    end
    return false
  elseif type(rawData) == "string" then
    local maybeSimple = rawData:find('"simple_traffic"', 1, true) ~= nil
    local maybeUni = rawData:find('"unicycle"', 1, true) ~= nil
    local maybeTraffic = rawData:find('"isTraffic"', 1, true) ~= nil
    if maybeSimple or maybeUni or maybeTraffic then
      local jsonStart = rawData:find("{", 1, true)
      local jsonStr = jsonStart and rawData:sub(jsonStart) or rawData
      local parsed = jsonDecode(jsonStr, C.MAX_FILE_JSON_BYTES)
      if type(parsed) == "table" then
        return isTrafficOrUnicycleVehicleData(parsed)
      end
      if maybeSimple and rawData:find('"jbm"%s*:%s*"simple_traffic"') then
        return true
      end
      if maybeUni and rawData:find('"jbm"%s*:%s*"unicycle"') then
        return true
      end
      if maybeTraffic and (rawData:find('"isTraffic"%s*:%s*true') or rawData:find('"isTraffic"%s*:%s*"true"')) then
        return true
      end
    end
  end
  return false
end

local function extractVec3FromTable(tbl)
  if type(tbl) ~= "table" then
    return nil, nil, nil
  end
  local x = tonumber(tbl.x ~= nil and tbl.x or tbl[1])
  local y = tonumber(tbl.y ~= nil and tbl.y or tbl[2])
  local z = tonumber(tbl.z ~= nil and tbl.z or tbl[3])
  if isFinite(x) and isFinite(y) and isFinite(z) then
    return x, y, z
  end
  return nil, nil, nil
end

local function getPlayerVehicleStates(pid)
  if type(MP) ~= "table" or type(MP.GetPlayerVehicles) ~= "function" then
    return false, 0, {}
  end
  local okVehs, vehs = pcall(MP.GetPlayerVehicles, pid)
  if not okVehs or type(vehs) ~= "table" then
    return true, 0, {}
  end

  local states = {}
  local activeCount = 0
  local hasPosApi = (type(MP.GetPositionRaw) == "function")

  for rawVid, rawData in pairs(vehs) do
    if not isTrafficOrUnicycleVehicleData(rawData) then
      activeCount = activeCount + 1
      local vid = tonumber(rawVid)
      if vid == nil then
        vid = rawVid
      end
      local item = { vid = vid, hasPos = false, x = nil, y = nil, z = nil, velKmh = nil }
      if hasPosApi then
        local okPos, rawPos, errPos = pcall(MP.GetPositionRaw, pid, vid)
        if okPos and type(rawPos) == "table" and (errPos == nil or errPos == "") then
          local px, py, pz = extractVec3FromTable(rawPos.pos or rawPos.position or rawPos)
          if px ~= nil and isValidCoord(px) and isValidCoord(py) and isValidCoord(pz) then
            item.hasPos = true
            item.x = px
            item.y = py
            item.z = pz
          end
          local vx, vy, vz = extractVec3FromTable(rawPos.vel or rawPos.velocity)
          if vx ~= nil then
            local spdKmh = math.sqrt(vx * vx + vy * vy + vz * vz) * 3.6
            if isFinite(spdKmh) and spdKmh >= 0 and spdKmh <= 1200 then
              item.velKmh = spdKmh
            end
          end
        end
      end
      states[#states + 1] = item
    end
  end

  return true, activeCount, states
end

local function samplePlayerVehiclePosition(pid, entry, now)
  local hasApi, activeCount, vehStates = getPlayerVehicleStates(pid)
  if not hasApi then
    return false, 0, vehStates, nil
  end
  entry.hasActiveVehicle = (activeCount > 0)
  if activeCount == 0 then
    return true, 0, vehStates, nil
  end

  if type(entry.vehPositions) ~= "table" then entry.vehPositions = {} end
  if type(entry.recentPositions) ~= "table" then entry.recentPositions = {} end

  local bestSpeedKmh = nil
  local anyMoved = false
  local anyPosSample = false
  local bestAnchorCandidate = nil

  for i = 1, #vehStates do
    local st = vehStates[i]
    if st.hasPos then
      anyPosSample = true
      local vKey = tostring(st.vid)
      local prev = entry.vehPositions[vKey]
      local deltaKmh = nil

      if prev then
        local dx = st.x - prev.x
        local dy = st.y - prev.y
        local dz = st.z - prev.z
        local stepDist = math.sqrt(dx * dx + dy * dy + dz * dz)
        local stepDt = now - prev.ts
        if stepDt >= 0.15 and stepDt <= 10.0 then
          -- Ignore huge single-frame teleport jumps when estimating driving speed
          if stepDist <= (220.0 * math.max(1.0, stepDt)) then
            deltaKmh = (stepDist / stepDt) * 3.6
          end
        end
        local maxStepDist = 220.0 * math.max(1.0, stepDt)
        if stepDist > maxStepDist then
          -- Teleport detected: re-anchor without crediting movement
          prev.ax, prev.ay, prev.az, prev.ats = st.x, st.y, st.z, now
        elseif stepDist >= 4.0 then
          anyMoved = true
        end
        local adx = st.x - prev.ax
        local ady = st.y - prev.ay
        local adz = st.z - prev.az
        local anchorDist = math.sqrt(adx * adx + ady * ady + adz * adz)
        local anchorDt = now - prev.ats
        if anchorDist >= C.ANTI_CHEAT.POS_MIN_MOVE_M and anchorDist <= (220.0 * math.max(1.0, anchorDt)) then
          anyMoved = true
          prev.ax, prev.ay, prev.az, prev.ats = st.x, st.y, st.z, now
        elseif anchorDt >= (C.ANTI_CHEAT.POS_STALE_GRACE_SEC * 2.0) and anchorDist >= 2.0 then
          prev.ax, prev.ay, prev.az, prev.ats = st.x, st.y, st.z, now
        end
        prev.x, prev.y, prev.z, prev.ts = st.x, st.y, st.z, now
      else
        entry.vehPositions[vKey] = {
          x = st.x, y = st.y, z = st.z, ts = now,
          ax = st.x, ay = st.y, az = st.z, ats = now,
        }
      end

      local vehSpeed = nil
      if st.velKmh ~= nil and deltaKmh ~= nil then
        vehSpeed = math.max(st.velKmh, deltaKmh)
      elseif st.velKmh ~= nil then
        vehSpeed = st.velKmh
      elseif deltaKmh ~= nil then
        vehSpeed = deltaKmh
      end

      if vehSpeed ~= nil then
        if vehSpeed >= C.ANTI_CHEAT.POS_STATIONARY_VEL_KMH * 2.0 then
          anyMoved = true
        end
        if bestSpeedKmh == nil or vehSpeed > bestSpeedKmh then
          bestSpeedKmh = vehSpeed
        end
      end

      if bestAnchorCandidate == nil or (vehSpeed or 0) > (bestAnchorCandidate.speedKmh or -1) then
        bestAnchorCandidate = {
          x = st.x,
          y = st.y,
          z = st.z,
          ts = now,
          velKmh = st.velKmh,
          deltaKmh = deltaKmh,
          speedKmh = vehSpeed,
        }
      end
    end
  end

  if anyPosSample then
    if not entry.hasPosData then
      entry.hasPosData = true
      entry.lastMovedAt = now
    elseif anyMoved then
      entry.lastMovedAt = now
    end
    entry.lastPosSampleAt = now
    if bestSpeedKmh ~= nil then
      entry.lastServerSpeedKmh = bestSpeedKmh
    end
    if bestAnchorCandidate then
      local rec = entry.recentPositions
      rec[#rec + 1] = bestAnchorCandidate
      while #rec > C.ANTI_CHEAT.POS_RECENT_MAX_SAMPLES do
        table.remove(rec, 1)
      end
    end
  end

  return true, activeCount, vehStates, bestSpeedKmh
end

local function checkScoreVehicleAndMovement(pid, entry, now)
  local hasApi, activeCount, vehStates, sampleSpeedKmh = samplePlayerVehiclePosition(pid, entry, now)
  if not hasApi then
    return true, nil, nil
  end
  if activeCount == 0 then
    return false, "no active spawned vehicle", nil
  end

  local observedKmh = sampleSpeedKmh
  if type(entry.recentPositions) == "table" then
    for i = 1, #entry.recentPositions do
      local rp = entry.recentPositions[i]
      if (now - rp.ts) <= C.ANTI_CHEAT.POS_RECENT_WINDOW_SEC and rp.speedKmh ~= nil then
        if observedKmh == nil or rp.speedKmh > observedKmh then
          observedKmh = rp.speedKmh
        end
      end
    end
  end

  if entry.hasPosData then
    local stationarySec = math.max(0, now - (entry.lastMovedAt or now))
    local hasExplicitLowVel = false
    for i = 1, #vehStates do
      if vehStates[i].velKmh ~= nil then
        if vehStates[i].velKmh >= C.ANTI_CHEAT.POS_STATIONARY_VEL_KMH then
          hasExplicitLowVel = false
          break
        end
        hasExplicitLowVel = true
      end
    end

    if stationarySec >= C.ANTI_CHEAT.POS_STALE_GRACE_SEC then
      return false, string.format("stationary vehicle for %.1fs (movement sanity)", stationarySec), observedKmh
    end
    if hasExplicitLowVel and stationarySec >= C.ANTI_CHEAT.POS_STATIONARY_VEL_GRACE_SEC then
      return false, string.format("stationary vehicle vel<%.0f km/h for %.1fs", C.ANTI_CHEAT.POS_STATIONARY_VEL_KMH, stationarySec), observedKmh
    end
  end

  return true, nil, observedKmh
end

local function verifySpeedTrapWithServerPos(pid, entry, canonical, reportedSpeedKmh, now)
  local hasApi, activeCount, vehStates, sampleSpeedKmh = samplePlayerVehiclePosition(pid, entry, now)
  if not hasApi then
    return true, nil
  end
  if activeCount == 0 then
    return false, "speed trap without active spawned vehicle"
  end

  local trapPos = canonical.pos
  if type(trapPos) ~= "table" then
    return true, nil
  end

  local maxHorizDist = (canonical.radius or 45) + C.ANTI_CHEAT.TRAP_LAG_DIST_MARGIN_M
  local maxHorizDistSq = maxHorizDist * maxHorizDist
  local maxDz = C.ANTI_CHEAT.TRAP_MAX_Z_DELTA_M

  local hasAnyPos = false
  local matchedProximity = false
  local nearestDist = math.huge
  local maxObservedKmh = sampleSpeedKmh

  local function checkPoint(px, py, pz)
    hasAnyPos = true
    local dx = px - trapPos.x
    local dy = py - trapPos.y
    local dz = math.abs(pz - trapPos.z)
    local dSq = dx * dx + dy * dy
    local d = math.sqrt(dSq)
    if d < nearestDist then
      nearestDist = d
    end
    if dSq <= maxHorizDistSq and dz <= maxDz then
      matchedProximity = true
    end
  end

  for i = 1, #vehStates do
    local st = vehStates[i]
    if st.hasPos then
      checkPoint(st.x, st.y, st.z)
      if st.velKmh ~= nil and (maxObservedKmh == nil or st.velKmh > maxObservedKmh) then
        maxObservedKmh = st.velKmh
      end
    end
  end

  if type(entry.recentPositions) == "table" then
    for i = 1, #entry.recentPositions do
      local rp = entry.recentPositions[i]
      if (now - rp.ts) <= C.ANTI_CHEAT.POS_RECENT_WINDOW_SEC then
        checkPoint(rp.x, rp.y, rp.z)
        if rp.speedKmh ~= nil and (maxObservedKmh == nil or rp.speedKmh > maxObservedKmh) then
          maxObservedKmh = rp.speedKmh
        end
      end
    end
  end

  if hasAnyPos and not matchedProximity then
    return false, string.format("speed trap '%s' proximity mismatch (nearest=%.0fm > %.0fm)", canonical.id, nearestDist, maxHorizDist)
  end

  if maxObservedKmh ~= nil then
    local minAllowedObs = math.max(C.ANTI_CHEAT.TRAP_SPEED_MIN_FLOOR_KMH, reportedSpeedKmh * C.ANTI_CHEAT.TRAP_SPEED_MIN_RATIO)
    if maxObservedKmh < minAllowedObs or reportedSpeedKmh > (maxObservedKmh + C.ANTI_CHEAT.TRAP_SPEED_ADD_MARGIN_KMH) then
      return false, string.format(
        "speed trap '%s' speed mismatch (reported=%d km/h, serverObs=%.0f km/h)",
        canonical.id,
        reportedSpeedKmh,
        maxObservedKmh
      )
    end
  end

  return true, nil
end

-- ============================================================================
-- Timed Point Duels & Synchronized Room Environment
-- ============================================================================

local function buildDuelStandings()
  local seen = {}
  local list = markArray({})
  for pid, p in pairs(S.onlinePlayers) do
    if isPlayerOnline(pid) then
      seen[p.name] = true
      list[#list + 1] = {
        name = p.name,
        score = math.floor(clamp(tonumber(S.duelState.duelPoints[p.name]) or 0, 0, C.MAX_SCORE)),
      }
    end
  end
  for name, pts in pairs(S.duelState.duelPoints) do
    if not seen[name] and (tonumber(pts) or 0) > 0 then
      list[#list + 1] = {
        name = name,
        score = math.floor(clamp(tonumber(pts) or 0, 0, C.MAX_SCORE)),
      }
    end
  end
  table.sort(list, function(a, b)
    if a.score ~= b.score then
      return a.score > b.score
    end
    return a.name < b.name
  end)
  if #list > C.LEADERBOARD_MAX_ENTRIES then
    local capped = markArray({})
    for i = 1, C.LEADERBOARD_MAX_ENTRIES do
      capped[i] = list[i]
    end
    return capped
  end
  return list
end

local function buildDuelPayload(remainingSec)
  local standings = buildDuelStandings()
  S.duelState.standings = standings
  local leaderName = (#standings > 0) and standings[1].name or ""
  local leaderScore = (#standings > 0) and standings[1].score or 0
  return {
    active = S.duelState.active,
    durationSec = S.duelState.durationSec,
    remainingSec = remainingSec,
    startedBy = S.duelState.startedBy,
    leaderName = leaderName,
    leaderScore = leaderScore,
    winnerName = S.duelState.winnerName,
    winnerScore = S.duelState.winnerScore,
    standings = standings,
  }
end

local function recordDuelScoreDelta(playerName, currentScore)
  if not S.duelState.active or type(playerName) ~= "string" or playerName == "" then
    return
  end
  if S.duelState.lastScores[playerName] == nil then
    S.duelState.baselineScores[playerName] = currentScore
    S.duelState.lastScores[playerName] = currentScore
    S.duelState.duelPoints[playerName] = S.duelState.duelPoints[playerName] or 0
    return
  end
  local prev = S.duelState.lastScores[playerName]
  if currentScore > prev then
    S.duelState.duelPoints[playerName] = math.min(
      C.MAX_SCORE,
      (S.duelState.duelPoints[playerName] or 0) + (currentScore - prev)
    )
  end
  S.duelState.lastScores[playerName] = currentScore
end

local function startDuel(starterName, durationSec)
  local rawDur = tonumber(durationSec)
  local dur = isFinite(rawDur)
    and math.floor(clamp(rawDur, C.DUEL_LIMITS.MIN_DURATION_SEC, C.DUEL_LIMITS.MAX_DURATION_SEC) + 0.5)
    or C.DUEL_LIMITS.DEFAULT_DURATION_SEC
  local now = os.time()
  S.duelState.active = true
  S.duelState.durationSec = dur
  S.duelState.startedAt = now
  S.duelState.endsAt = now + dur
  S.duelState.startedBy = starterName
  S.duelState.baselineScores = {}
  S.duelState.lastScores = {}
  S.duelState.duelPoints = {}
  S.duelState.winnerName = ""
  S.duelState.winnerScore = 0

  for pid, p in pairs(S.onlinePlayers) do
    if isPlayerOnline(pid) then
      local sEntry = S.scoresByName[p.name]
      local curScore = sEntry and math.floor(tonumber(sEntry.score) or 0) or 0
      S.duelState.baselineScores[p.name] = curScore
      S.duelState.lastScores[p.name] = curScore
      S.duelState.duelPoints[p.name] = 0
    end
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
  S.duelState.active = false
  S.duelState.lastEndedAt = os.time()
  S.duelState.standings = standings

  if announceWinner then
    if #standings > 0 and standings[1].score > 0 then
      S.duelState.winnerName = standings[1].name
      S.duelState.winnerScore = standings[1].score
      sendChat(
        -1,
        string.format("[NoHesi Duelo] Tempo esgotado! Vencedor: %s (+%d pts)!", S.duelState.winnerName, S.duelState.winnerScore)
      )
      local topParts = {}
      for i = 1, math.min(3, #standings) do
        topParts[#topParts + 1] = string.format("#%d %s (+%d)", i, standings[i].name, standings[i].score)
      end
      sendChat(-1, "[NoHesi Duelo] Top 3: " .. table.concat(topParts, " | "))
    else
      S.duelState.winnerName = ""
      S.duelState.winnerScore = 0
      sendChat(-1, "[NoHesi Duelo] Tempo esgotado! Nenhum jogador pontuou.")
    end
  else
    S.duelState.winnerName = ""
    S.duelState.winnerScore = 0
    sendChat(-1, string.format("[NoHesi Duelo] Duelo terminado por %s.", tostring(stoppedBy or "Admin")))
  end

  local finalPayload = buildDuelPayload(0)
  triggerClient(-1, "NoHesi_DuelSync", finalPayload)
  emitLauncherEvent({
    type = "duel_end",
    winnerName = S.duelState.winnerName,
    winnerScore = S.duelState.winnerScore,
    standings = standings,
  })
end

-- ============================================================================
-- Spawn Slot Allocator (Anti-Overlap Formation Grid)
-- ============================================================================

local function allocateSlot(pid)
  if S.playerSlots[pid] ~= nil then
    return S.playerSlots[pid]
  end
  local slot = 0
  while S.usedSlots[slot] ~= nil do
    slot = slot + 1
  end
  S.usedSlots[slot] = pid
  S.playerSlots[pid] = slot
  return slot
end

local function releaseSlot(pid)
  local slot = S.playerSlots[pid]
  if slot ~= nil then
    S.usedSlots[slot] = nil
    S.playerSlots[pid] = nil
  end
end

-- ============================================================================
-- Player Tracking & Broadcasts
-- ============================================================================

local function pruneScoresIfNeeded()
  local count = 0
  for _ in pairs(S.scoresByName) do
    count = count + 1
  end
  while count > C.MAX_SCORES_ENTRIES do
    local victimName = nil
    local victimBest = math.huge
    for name, entry in pairs(S.scoresByName) do
      local isOnline = (isPlayerOnline(entry.id) and S.onlinePlayers[entry.id] ~= nil and S.onlinePlayers[entry.id].name == name)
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
    S.scoresByName[victimName] = nil
    count = count - 1
  end
end

local function initScoreEntry(pid, name)
  local now = getMonotonicTime()
  local initComboCap = C.ANTI_CHEAT.COMBO_BASE_BURST + C.ANTI_CHEAT.COMBO_PER_MULT_BURST
  local entry = S.scoresByName[name]
  if not entry then
    local savedRec = S.records.players[name]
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
      scoreBudget = C.ANTI_CHEAT.SCORE_MAX_BURST,
      comboBudget = initComboCap,
      nearMissBudget = C.ANTI_CHEAT.NM_MAX_BURST,
      lastValidatedNmAt = 0,
      lastAntiCheatWarnAt = 0,
      hasActiveVehicle = true,
      hasPosData = false,
      lastMovedAt = now,
      lastPosSampleAt = 0,
      lastServerSpeedKmh = nil,
      vehPositions = {},
      recentPositions = {},
    }
    S.scoresByName[name] = entry
    pruneScoresIfNeeded()
  else
    entry.id = pid
    if entry.maxRunNearMisses == nil then entry.maxRunNearMisses = 0 end
    if entry.lastScoreUpdateAt == nil then entry.lastScoreUpdateAt = now end
    if entry.lastScoreBudgetAt == nil then entry.lastScoreBudgetAt = now end
    if entry.scoreBudget == nil then entry.scoreBudget = C.ANTI_CHEAT.SCORE_MAX_BURST end
    if entry.comboBudget == nil then entry.comboBudget = initComboCap end
    if entry.nearMissBudget == nil then entry.nearMissBudget = C.ANTI_CHEAT.NM_MAX_BURST end
    if entry.lastValidatedNmAt == nil then entry.lastValidatedNmAt = 0 end
    if entry.lastAntiCheatWarnAt == nil then entry.lastAntiCheatWarnAt = 0 end
    if entry.vehPositions == nil then entry.vehPositions = {} end
    if entry.recentPositions == nil then entry.recentPositions = {} end
    if entry.lastMovedAt == nil then entry.lastMovedAt = now end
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

  S.onlinePlayers[pid] = {
    id = pid,
    name = name,
    identityKey = idKey,
  }

  if S.pinnedHostKey == nil and idKey ~= nil
    and (type(S.config.adminPlayers) ~= "table" or #S.config.adminPlayers == 0)
  then
    S.pinnedHostKey = idKey
    print(string.format("[NoHesi] Pinned initial Host admin identity: %s (%s)", name, idKey))
  end

  allocateSlot(pid)

  local entry = initScoreEntry(pid, name)

  if S.duelState.active and S.duelState.lastScores[name] == nil then
    local curScore = math.floor(tonumber(entry.score) or 0)
    S.duelState.baselineScores[name] = curScore
    S.duelState.lastScores[name] = curScore
    S.duelState.duelPoints[name] = S.duelState.duelPoints[name] or 0
  end

  return entry
end

local function getTrackedPlayerEntry(pid)
  if not isPlayerOnline(pid) then
    return nil
  end
  local p = S.onlinePlayers[pid]
  return initScoreEntry(pid, p.name)
end

local function buildPlayerList()
  local list = markArray({})
  for pid, p in pairs(S.onlinePlayers) do
    if isPlayerOnline(pid) then
      list[#list + 1] = {
        id = p.id,
        name = p.name,
      }
    end
  end
  table.sort(list, function(a, b)
    return a.id < b.id
  end)
  return list
end

local function buildSortedLeaderboard()
  local entries = markArray({})
  for _, entry in pairs(S.scoresByName) do
    local isOnline = isPlayerOnline(entry.id) and S.onlinePlayers[entry.id] ~= nil and S.onlinePlayers[entry.id].name == entry.name
    local best = math.floor(clamp(tonumber(entry.bestScore) or 0, 0, C.MAX_SCORE))
    if isOnline or best > 0 then
      entries[#entries + 1] = {
        id = entry.id,
        name = entry.name,
        score = math.floor(clamp(tonumber(entry.score) or 0, 0, C.MAX_SCORE)),
        bestScore = best,
        multiplier = round2(clamp(tonumber(entry.multiplier) or 1.0, 1.0, 10.0)),
        nearMisses = math.floor(clamp(tonumber(entry.nearMisses) or 0, 0, C.MAX_NEAR_MISSES)),
        speedKmh = math.floor(clamp(tonumber(entry.speedKmh) or 0, 0, C.MAX_SPEED_KMH)),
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

  if #entries > C.LEADERBOARD_MAX_ENTRIES then
    local capped = markArray({})
    for i = 1, C.LEADERBOARD_MAX_ENTRIES do
      capped[i] = entries[i]
    end
    return capped
  end

  return entries
end

local function electTrafficHost()
  local prevHost = S.trafficHostPid
  if prevHost ~= nil and isPlayerOnline(prevHost) then
    local p = S.onlinePlayers[prevHost]
    if p and isPlayerAdmin(prevHost, p.name) then
      return prevHost, false
    end
  end

  local sortedPids = {}
  for pid, _ in pairs(S.onlinePlayers) do
    if isPlayerOnline(pid) then
      sortedPids[#sortedPids + 1] = pid
    end
  end
  table.sort(sortedPids)

  local chosen = nil
  if S.pinnedHostKey ~= nil then
    for i = 1, #sortedPids do
      local pid = sortedPids[i]
      local p = S.onlinePlayers[pid]
      if p and p.identityKey == S.pinnedHostKey and isPlayerAdmin(pid, p.name) then
        chosen = pid
        break
      end
    end
  end
  if chosen == nil then
    for i = 1, #sortedPids do
      local pid = sortedPids[i]
      local p = S.onlinePlayers[pid]
      if p and isPlayerAdmin(pid, p.name) then
        chosen = pid
        break
      end
    end
  end

  S.trafficHostPid = chosen
  if chosen ~= prevHost then
    local hostLabel = (chosen ~= nil) and (safeGetPlayerName(chosen) .. " (pid=" .. tostring(chosen) .. ")") or "none"
    print("[NoHesi] Elected trafficHostPid: " .. hostLabel)
  end
  return chosen, (chosen ~= prevHost)
end

local function getTrafficHostName()
  if S.trafficHostPid ~= nil and isPlayerOnline(S.trafficHostPid) then
    return safeGetPlayerName(S.trafficHostPid)
  end
  return ""
end

local function buildRolePayload(pid)
  local pName = safeGetPlayerName(pid)
  local admin = isPlayerAdmin(pid, pName)
  local isHost = (S.trafficHostPid ~= nil and pid == S.trafficHostPid)
  return {
    isAdmin = admin,
    isHost = isHost,
    isTrafficHost = isHost,
    trafficHostName = getTrafficHostName(),
    sharedTraffic = true,
  }
end

local function sendRoleSyncToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  triggerClient(pid, "NoHesi_RoleSync", buildRolePayload(pid))
end

local function broadcastRoleSync()
  electTrafficHost()
  for pid, _ in pairs(S.onlinePlayers) do
    if isPlayerOnline(pid) then
      sendRoleSyncToClient(pid)
    end
  end
end

local function buildClientConfig(pid)
  local out = {}
  for k, v in pairs(S.config) do
    if k ~= "adminPlayers" and k ~= "ipcToken" then
      out[k] = v
    end
  end
  out.trafficCount = math.floor(clamp(tonumber(out.trafficCount) or 12, 0, C.MP_MAX_SHARED_TRAFFIC))
  out.sharedTraffic = true
  out.trafficHostName = getTrafficHostName()
  if pid ~= nil then
    local pName = safeGetPlayerName(pid)
    local admin = isPlayerAdmin(pid, pName)
    local isHost = (S.trafficHostPid ~= nil and pid == S.trafficHostPid)
    out.isAdmin = admin
    out.isHost = isHost
    out.isTrafficHost = isHost
  else
    out.isAdmin = false
    out.isHost = false
    out.isTrafficHost = false
  end
  return out
end

local function sendConfigToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  triggerClient(pid, "NoHesi_ConfigSync", buildClientConfig(pid))
end

local function broadcastConfigToAll()
  electTrafficHost()
  for pid, _ in pairs(S.onlinePlayers) do
    if isPlayerOnline(pid) then
      sendConfigToClient(pid)
    end
  end
end

local function sendRecordsToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  local name = safeGetPlayerName(pid)
  local saved = S.records.players[name]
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
  if pid == nil or S.roomEnv == nil then
    return
  end
  triggerClient(pid, "NoHesi_EnvSync", S.roomEnv)
end

local function sendDuelToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil or not S.duelState.active then
    return
  end
  local remaining = math.max(0, S.duelState.endsAt - os.time())
  triggerClient(pid, "NoHesi_DuelSync", buildDuelPayload(remaining))
end

local function sendBarriersToClient(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  triggerClient(pid, "NoHesi_BarriersSync", S.barriersState)
end

local function sendSpawnAssign(player_id, zoneOverride, shouldTeleport)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  local slot = allocateSlot(pid)
  local name = safeGetPlayerName(pid)
  local targetZone = zoneOverride or findCustomZone(S.activeSpawnZoneId)

  triggerClient(pid, "NoHesi_SpawnAssign", {
    slot = slot,
    playerName = name,
    activeZoneId = S.activeSpawnZoneId,
    zone = targetZone,
    zones = markArray(S.customSpawns),
    teleport = shouldTeleport == true,
  })
end

local function broadcastSpawnsSync()
  triggerClient(-1, "NoHesi_SpawnsSync", {
    activeZoneId = S.activeSpawnZoneId,
    zones = markArray(S.customSpawns),
  })
end

local function broadcastLeaderboard(force)
  local now = os.time()
  if not force and (now - S.lastLeaderboardBroadcast) < C.LEADERBOARD_THROTTLE_SEC then
    return
  end
  S.lastLeaderboardBroadcast = now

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
  if (now - (entry.lastAntiCheatWarnAt or 0)) >= C.ANTI_CHEAT.WARN_THROTTLE_SEC then
    entry.lastAntiCheatWarnAt = now
    print(string.format("[NoHesi Anti-Cheat] Rejected/clamped anomalous update from %s (pid=%d): %s", tostring(entry.name), pid, tostring(reason)))
  end
end

local function handleSetAdminCommand(actorPid, rawArg)
  local arg = trim(stripControlChars(tostring(rawArg or "")))
  if arg == "" then
    replyToActor(actorPid, "[NoHesi] Uso: /setadmin <nome|pid|beammp:id> | /setadmin list")
    return
  end
  if arg:lower() == "list" then
    if type(S.config.adminPlayers) == "table" and #S.config.adminPlayers > 0 then
      replyToActor(actorPid, "[NoHesi] Admins configurados: " .. table.concat(S.config.adminPlayers, ", "))
    else
      replyToActor(actorPid, "[NoHesi] Sem adminPlayers fixos (Host atual: " .. tostring(S.pinnedHostKey or "nenhum") .. ").")
    end
    return
  end

  local targetEntry = nil
  local matchedOnline = nil
  local lowArg = arg:lower()

  if lowArg:sub(1, 7) == "beammp:" then
    targetEntry = lowArg
  elseif arg:match("^%d+$") then
    local targetPid = validPlayerId(arg)
    if targetPid ~= nil and isPlayerOnline(targetPid) then
      matchedOnline = S.onlinePlayers[targetPid]
      if matchedOnline.identityKey and matchedOnline.identityKey:sub(1, 7) == "beammp:" then
        targetEntry = matchedOnline.identityKey
      else
        targetEntry = matchedOnline.name
      end
    else
      replyToActor(actorPid, "[NoHesi] Jogador pid=" .. tostring(arg) .. " não está online. Usa nome ou beammp:<id>.")
      return
    end
  else
    -- Resolve online player by exact or unique substring match; prefer beammp:<id> when available
    for pid, p in pairs(S.onlinePlayers) do
      if isPlayerOnline(pid) and p.name:lower() == lowArg then
        matchedOnline = p
        break
      end
    end
    if not matchedOnline then
      local partialMatches = {}
      for pid, p in pairs(S.onlinePlayers) do
        if isPlayerOnline(pid) and p.name:lower():find(lowArg, 1, true) then
          partialMatches[#partialMatches + 1] = p
        end
      end
      if #partialMatches == 1 then
        matchedOnline = partialMatches[1]
      end
    end
    if matchedOnline then
      if matchedOnline.identityKey and matchedOnline.identityKey:sub(1, 7) == "beammp:" then
        targetEntry = matchedOnline.identityKey
      else
        targetEntry = matchedOnline.name
      end
    else
      targetEntry = arg:sub(1, 48)
    end
  end

  if type(S.config.adminPlayers) ~= "table" then
    S.config.adminPlayers = markArray({})
  end
  if #S.config.adminPlayers >= 64 then
    replyToActor(actorPid, "[NoHesi] Limite de 64 administradores atingido.")
    return
  end

  local added = registerAdminEntry(targetEntry, S.config.adminPlayers)
  if not added then
    replyToActor(actorPid, "[NoHesi] '" .. tostring(targetEntry) .. "' já está na lista de administradores (ou é inválido).")
    return
  end

  saveConfig()
  broadcastRoleSync()
  broadcastConfigToAll()
  local label = matchedOnline
    and string.format("%s (%s)", matchedOnline.name, added)
    or tostring(added)
  replyToActor(actorPid, "[NoHesi] Administrador adicionado: " .. label)
  if actorPid >= 0 then
    print("[NoHesi] Admin added via /setadmin: " .. label)
  end
  if matchedOnline and matchedOnline.id ~= actorPid then
    sendChat(matchedOnline.id, "[NoHesi] Foste promovido a administrador desta sala!")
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
  electTrafficHost()
  sendConfigToClient(pid)
  broadcastRoleSync()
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
      "[NoHesi v6.3.0] Bem-vindo! Slot #%d pronto. Tráfego partilhado ativo — acelera >%.0f km/h! (/nohesi para comandos)",
      (S.playerSlots[pid] or 0) + 1,
      math.floor(S.config.minScoreSpeedKmh)
    )
  )
end

function nohesi_onPlayerDisconnect(player_id)
  local pid = validPlayerId(player_id)
  if pid == nil then
    return
  end
  local p = S.onlinePlayers[pid]
  if p then
    local entry = S.scoresByName[p.name]
    if entry then
      entry.score = 0
      entry.multiplier = 1.0
      entry.nearMisses = 0
      entry.maxRunNearMisses = 0
      entry.speedKmh = 0
      entry.hasPosData = false
      entry.vehPositions = {}
      entry.recentPositions = {}
      if (entry.bestScore or 0) <= 0 then
        S.scoresByName[p.name] = nil
      end
    end
    if S.duelState.active then
      S.duelState.lastScores[p.name] = 0
    end
    S.onlinePlayers[pid] = nil
  end
  S.rateBuckets[pid] = nil
  S.speedTrapCooldowns[pid] = nil
  releaseSlot(pid)
  local _, hostChanged = electTrafficHost()
  broadcastRoleSync()
  if hostChanged then
    broadcastConfigToAll()
  end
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
  electTrafficHost()
  sendConfigToClient(pid)
  sendRoleSyncToClient(pid)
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
  if #data > C.MAX_PING_BYTES then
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
  if type(data) ~= "string" or #data > C.MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, C.MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local rawScore = tonumber(parsed.score)
  local rawBest = parsed.bestScore ~= nil and tonumber(parsed.bestScore) or rawScore
  local rawMult = parsed.multiplier ~= nil and tonumber(parsed.multiplier) or 1.0
  local rawNearMisses = parsed.nearMisses ~= nil and tonumber(parsed.nearMisses) or 0
  local rawSpeed = parsed.speedKmh ~= nil and tonumber(parsed.speedKmh) or 0
  local rawPeakSpeed = parsed.peakSpeedKmh ~= nil and tonumber(parsed.peakSpeedKmh) or rawSpeed

  if not isFinite(rawScore) or not isFinite(rawBest) or not isFinite(rawMult)
    or not isFinite(rawNearMisses) or not isFinite(rawSpeed) or not isFinite(rawPeakSpeed)
  then
    return
  end

  local now = getMonotonicTime()
  if rawScore < 0 or rawNearMisses < 0 or rawSpeed < 0 or rawPeakSpeed < 0 then
    logAntiCheatWarning(pid, entry, now, string.format("negative values (score=%.0f, nm=%.0f, speed=%.1f)", rawScore, rawNearMisses, rawSpeed))
    return
  end

  -- Clamp physics velocity spikes (> 520 km/h) instead of rejecting the entire score packet
  local clampedRawSpeed = clamp(rawSpeed, 0, C.ANTI_CHEAT.MAX_REPORTED_SPEED_KMH)
  local clampedPeakSpeed = clamp(math.max(clampedRawSpeed, rawPeakSpeed), 0, C.ANTI_CHEAT.MAX_REPORTED_SPEED_KMH)
  local clampedScore = math.floor(clamp(rawScore, 0, C.MAX_SCORE))
  local clampedNearMisses = math.floor(clamp(rawNearMisses, 0, C.MAX_NEAR_MISSES))
  local newSpeed = math.floor(clamp(clampedRawSpeed, 0, C.MAX_SPEED_KMH))
  local effectiveScoringSpeed = clampedPeakSpeed
  local newMult = round2(clamp(rawMult, 1.0, 10.0))

  -- Crash/reset packet (score == 0): NEVER rate-limit so Duel delta tracking never drops points
  if clampedScore == 0 then
    entry.score = 0
    entry.multiplier = 1.0
    entry.nearMisses = 0
    entry.maxRunNearMisses = 0
    entry.speedKmh = newSpeed
    entry.lastScoreUpdateAt = now
    recordDuelScoreDelta(entry.name, 0)
    broadcastLeaderboard(false)
    return
  end

  if not checkRateLimit(pid, "score_update", 3.0, 6) then
    return
  end

  local prevScore = math.floor(clamp(entry.score or 0, 0, C.MAX_SCORE))
  local prevBest = math.floor(clamp(entry.bestScore or 0, 0, C.MAX_SCORE))
  local prevMult = round2(clamp(entry.multiplier or 1.0, 1.0, 10.0))
  local prevMaxRunNm = math.floor(clamp(entry.maxRunNearMisses or 0, 0, C.MAX_NEAR_MISSES))
  local nmInc = (clampedNearMisses > prevMaxRunNm) and (clampedNearMisses - prevMaxRunNm) or 0

  local requiredCost = 0
  local isPositiveGain = false
  local missedZeroReset = false
  if clampedScore > prevScore then
    requiredCost = clampedScore - prevScore
    isPositiveGain = true
  elseif clampedScore < prevScore then
    -- Non-zero drop (e.g., missed 0 packet after crash): validate new score against budget
    requiredCost = clampedScore
    isPositiveGain = true
    missedZeroReset = true
  end

  -- Require active spawned vehicle + periodic MP.GetPositionRaw movement sanity before awarding score/duel credit
  local serverObsKmh = nil
  if isPositiveGain or nmInc > 0 then
    local vehOk, vehReason, obsKmh = checkScoreVehicleAndMovement(pid, entry, now)
    serverObsKmh = obsKmh
    if not vehOk then
      logAntiCheatWarning(pid, entry, now, vehReason)
      return
    end
  end

  local elapsed = clamp(now - (entry.lastScoreBudgetAt or now), 0, 60)
  entry.lastScoreBudgetAt = now
  entry.lastScoreUpdateAt = now

  -- Dynamic multiplier-scaled COMBO_MAX_BURST (up to 42,000 pts at x10 Close Call + Thread-the-Needle)
  local maxLegitMult = math.min(10.0, prevMult + nmInc * 3.0 + 0.5)
  local effectiveMult = clamp(math.max(prevMult, math.min(newMult, maxLegitMult)), 1.0, 10.0)
  local prevComboCap = math.min(
    C.ANTI_CHEAT.COMBO_MAX_BURST,
    C.ANTI_CHEAT.COMBO_BASE_BURST + prevMult * C.ANTI_CHEAT.COMBO_PER_MULT_BURST
  )
  local comboCap = math.min(
    C.ANTI_CHEAT.COMBO_MAX_BURST,
    C.ANTI_CHEAT.COMBO_BASE_BURST + effectiveMult * C.ANTI_CHEAT.COMBO_PER_MULT_BURST
  )
  local comboRefill = C.ANTI_CHEAT.COMBO_BASE_REFILL_PER_SEC
    + effectiveMult * C.ANTI_CHEAT.COMBO_PER_MULT_REFILL_PER_SEC

  entry.scoreBudget = math.min(
    C.ANTI_CHEAT.SCORE_MAX_BURST,
    (entry.scoreBudget or C.ANTI_CHEAT.SCORE_MAX_BURST) + elapsed * C.ANTI_CHEAT.SCORE_REFILL_PER_SEC
  )
  local nextComboBudget = (entry.comboBudget or comboCap) + elapsed * comboRefill
  if comboCap > prevComboCap and (nmInc > 0 or isPositiveGain) then
    nextComboBudget = nextComboBudget + (comboCap - prevComboCap) * 0.65
  end
  entry.comboBudget = math.min(comboCap, nextComboBudget)
  entry.nearMissBudget = math.min(
    C.ANTI_CHEAT.NM_MAX_BURST,
    (entry.nearMissBudget or C.ANTI_CHEAT.NM_MAX_BURST) + elapsed * C.ANTI_CHEAT.NM_REFILL_PER_SEC
  )

  local minRequiredSpeed = (S.config.minScoreSpeedKmh or 80) * C.ANTI_CHEAT.MIN_SPEED_RATIO

  local acceptedNmInc = 0
  if nmInc > 0 then
    if effectiveScoringSpeed < minRequiredSpeed then
      logAntiCheatWarning(
        pid,
        entry,
        now,
        string.format("near-miss +%d below min speed (peak=%.0f, cur=%.0f < %.0f km/h)", nmInc, effectiveScoringSpeed, newSpeed, minRequiredSpeed)
      )
      return
    end
    if not isPositiveGain then
      logAntiCheatWarning(pid, entry, now, string.format("near-miss +%d without score gain", nmInc))
      return
    end
    local availNm = math.floor(entry.nearMissBudget + 1e-6)
    if nmInc > availNm then
      logAntiCheatWarning(pid, entry, now, string.format("clamped near-miss spike +%d -> +%d (budget %.1f)", nmInc, math.max(0, availNm), entry.nearMissBudget))
      acceptedNmInc = math.max(0, availNm)
    else
      acceptedNmInc = nmInc
    end
  end

  local useComboBudget = (acceptedNmInc > 0)
    or ((entry.lastValidatedNmAt or 0) > 0 and (now - entry.lastValidatedNmAt) <= C.ANTI_CHEAT.COMBO_GRACE_SEC)
    or (newMult > prevMult)

  local acceptedScore = clampedScore
  if isPositiveGain then
    if effectiveScoringSpeed < minRequiredSpeed then
      logAntiCheatWarning(
        pid,
        entry,
        now,
        string.format("score gain +%d below min speed (peak=%.0f, cur=%.0f < %.0f km/h)", requiredCost, effectiveScoringSpeed, newSpeed, minRequiredSpeed)
      )
      return
    end

    local availableBudget = entry.scoreBudget + (useComboBudget and entry.comboBudget or 0)
    local spendCost = requiredCost
    if requiredCost > availableBudget then
      -- Clamp accepted delta to remaining budget instead of rejecting without updating entry.score
      local clampedDelta = math.floor(math.max(0, availableBudget))
      logAntiCheatWarning(
        pid,
        entry,
        now,
        string.format(
          "clamped score jump +%d -> +%d (budget=%.0f, elapsed=%.2fs, peak=%.0f, mult=x%.1f)",
          requiredCost,
          clampedDelta,
          availableBudget,
          elapsed,
          effectiveScoringSpeed,
          effectiveMult
        )
      )
      spendCost = clampedDelta
      if missedZeroReset then
        acceptedScore = clampedDelta
      else
        acceptedScore = prevScore + clampedDelta
      end
    end

    if useComboBudget then
      local fromCombo = math.min(entry.comboBudget, spendCost)
      entry.comboBudget = entry.comboBudget - fromCombo
      entry.scoreBudget = math.max(0, entry.scoreBudget - (spendCost - fromCombo))
    else
      entry.scoreBudget = math.max(0, entry.scoreBudget - spendCost)
    end
  else
    -- Disallow climbing multiplier while score is flat
    newMult = math.min(newMult, prevMult)
  end

  if acceptedNmInc > 0 then
    entry.nearMissBudget = math.max(0, entry.nearMissBudget - acceptedNmInc)
    entry.maxRunNearMisses = prevMaxRunNm + acceptedNmInc
    entry.lastValidatedNmAt = now
  end

  local acceptedBest = math.max(prevBest, acceptedScore)
  entry.score = acceptedScore
  entry.bestScore = acceptedBest
  entry.multiplier = newMult
  entry.nearMisses = (acceptedNmInc > 0) and entry.maxRunNearMisses or math.min(clampedNearMisses, entry.maxRunNearMisses or 0)
  entry.speedKmh = newSpeed

  -- Only credit topSpeedKmh on verified active moving score updates so flat/stationary packets cannot spoof it
  local verifiedTopSpeed = 0
  if isPositiveGain and entry.hasActiveVehicle ~= false and newSpeed > 0 then
    local obsSpeed = serverObsKmh or entry.lastServerSpeedKmh
    if obsSpeed == nil
      or (obsSpeed >= math.max(C.ANTI_CHEAT.TRAP_SPEED_MIN_FLOOR_KMH, newSpeed * C.ANTI_CHEAT.TRAP_SPEED_MIN_RATIO)
        and newSpeed <= (obsSpeed + C.ANTI_CHEAT.TRAP_SPEED_ADD_MARGIN_KMH))
    then
      verifiedTopSpeed = newSpeed
    end
  end

  updatePlayerRecord(entry.name, entry.bestScore, newMult, acceptedNmInc, verifiedTopSpeed)
  if missedZeroReset then
    recordDuelScoreDelta(entry.name, 0)
  end
  recordDuelScoreDelta(entry.name, acceptedScore)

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
  if type(data) ~= "string" or #data > C.MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, C.MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local hasApi, activeCount = getPlayerVehicleStates(pid)
  if hasApi and activeCount == 0 then
    return
  end

  local rawPts = tonumber(parsed.points) or 0
  local rawMult = tonumber(parsed.multiplier) or entry.multiplier or 1.0
  local rawSpd = tonumber(parsed.speedKmh) or entry.speedKmh or 0
  if not isFinite(rawPts) or not isFinite(rawMult) or not isFinite(rawSpd) or rawSpd < 0 then
    return
  end

  local clampedSpd = clamp(rawSpd, 0, C.ANTI_CHEAT.MAX_REPORTED_SPEED_KMH)
  local minRequiredSpeed = (S.config.minScoreSpeedKmh or 80) * C.ANTI_CHEAT.MIN_SPEED_RATIO
  if clampedSpd < minRequiredSpeed then
    return
  end

  local kind = (type(parsed.kind) == "string" and C.VALID_BONUS_KINDS[parsed.kind])
    and parsed.kind
    or "near_miss"
  local pts = math.floor(clamp(rawPts, 0, C.MAX_NEAR_MISS_POINTS))
  local mult = round2(clamp(rawMult, 1.0, 10.0))
  local spd = math.floor(clamp(clampedSpd, 0, C.MAX_SPEED_KMH))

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
  if not checkRateLimit(pid, "speed_trap", 0.5, 2) then
    return
  end
  if type(data) ~= "string" or #data > C.MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, C.MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local trapId = trim(stripControlChars(tostring(parsed.trapId or ""))):sub(1, 40)
  local canonical = C.CANONICAL_SPEED_TRAPS[trapId]
  if not canonical then
    return
  end
  local effMapId = resolveEffectiveMapId()
  if C.SPEED_TRAPS_BY_MAP[effMapId] and canonical.mapId ~= effMapId then
    return
  end

  -- Enforce 20s per-(pid, trapId) cooldown
  local nowMono = getMonotonicTime()
  local pTraps = S.speedTrapCooldowns[pid]
  if pTraps and pTraps[trapId] and (nowMono - pTraps[trapId]) < C.ANTI_CHEAT.TRAP_COOLDOWN_SEC then
    return
  end

  -- Always use canonical server trapName (ignore client-supplied trapName)
  local trapName = canonical.name
  local vehicle = trim(stripControlChars(tostring(parsed.vehicle or ""))):sub(1, 48)
  if vehicle == "" then
    vehicle = "Unknown"
  end

  local rawSpeed = tonumber(parsed.speedKmh)
  if not isFinite(rawSpeed) or rawSpeed < C.MIN_SPEED_TRAP_KMH or rawSpeed > C.MAX_SPEED_TRAP_KMH then
    return
  end
  local speedKmh = math.floor(rawSpeed)

  -- Require active spawned vehicle + MP.GetPositionRaw proximity/speed cross-check
  local trapOk, trapReason = verifySpeedTrapWithServerPos(pid, entry, canonical, speedKmh, nowMono)
  if not trapOk then
    logAntiCheatWarning(pid, entry, nowMono, trapReason)
    return
  end

  if not pTraps then
    pTraps = {}
    S.speedTrapCooldowns[pid] = pTraps
  end
  pTraps[trapId] = nowMono

  updatePlayerRecord(entry.name, nil, nil, 0, speedKmh)

  local existing = S.records.speedTraps[trapId]
  local prevSpeed = existing and (tonumber(existing.speedKmh) or 0) or 0
  if not existing or speedKmh > prevSpeed then
    local nowWall = os.time()
    S.records.speedTraps[trapId] = {
      trapName = trapName,
      holder = entry.name,
      speedKmh = speedKmh,
      vehicle = vehicle,
      ts = nowWall,
    }
    S.recordsDirty = true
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
  if type(data) ~= "string" or #data > C.MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  local parsed = jsonDecode(data, C.MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local action = trim(stripControlChars(tostring(parsed.action or "start"))):lower()
  if action == "stop" then
    if not S.duelState.active then
      sendChat(pid, "[NoHesi Duelo] Não há nenhum duelo ativo neste momento.")
      return
    end
    local canStop = isPlayerAdmin(pid, entry.name)
      or (S.config.allowGuestDuels == true and entry.name == S.duelState.startedBy)
    if not canStop then
      sendChat(pid, "[NoHesi Duelo] Permissão negada: apenas o Host/Admin pode parar o duelo.")
      return
    end
    stopDuel(entry.name, false)
  elseif action == "start" then
    if not isPlayerAdmin(pid, entry.name) and S.config.allowGuestDuels ~= true then
      sendChat(pid, "[NoHesi Duelo] Permissão negada: apenas o Host/Admin pode iniciar duelos nesta sala.")
      return
    end
    if S.duelState.active then
      local rem = math.max(0, S.duelState.endsAt - os.time())
      sendChat(pid, string.format("[NoHesi Duelo] Já existe um duelo ativo (%ds restantes).", rem))
      return
    end
    local cooldownLeft = C.DUEL_LIMITS.COOLDOWN_SEC - (os.time() - (S.duelState.lastEndedAt or 0))
    if (S.duelState.lastEndedAt or 0) > 0 and cooldownLeft > 0 then
      sendChat(pid, string.format("[NoHesi Duelo] Aguarda %ds antes de iniciar um novo duelo.", cooldownLeft))
      return
    end
    local validDur = C.DUEL_LIMITS.DEFAULT_DURATION_SEC
    if parsed.durationSec ~= nil then
      local rawDur = tonumber(parsed.durationSec)
      if not isFinite(rawDur) or rawDur < C.DUEL_LIMITS.MIN_DURATION_SEC or rawDur > C.DUEL_LIMITS.MAX_DURATION_SEC then
        sendChat(pid, "[NoHesi Duelo] Duração inválida (usa entre 1 e 15 minutos).")
        return
      end
      validDur = math.floor(rawDur + 0.5)
    end
    startDuel(entry.name, validDur)
  end
end

function nohesi_onDuelTick()
  -- Lightweight 1 Hz position sampling for online players (feeds Speed Trap & movement sanity)
  local nowMono = getMonotonicTime()
  for pid, p in pairs(S.onlinePlayers) do
    if isPlayerOnline(pid) then
      local entry = S.scoresByName[p.name]
      if entry then
        samplePlayerVehiclePosition(pid, entry, nowMono)
      end
    end
  end

  if not S.duelState.active then
    return
  end
  local remaining = math.max(0, S.duelState.endsAt - os.time())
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
  if type(data) ~= "string" or #data > C.MAX_JSON_PAYLOAD_BYTES then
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

  local parsed = jsonDecode(data, C.MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local presetId = nil
  if parsed.presetId ~= nil then
    local rawPreset = trim(stripControlChars(tostring(parsed.presetId))):lower()
    if rawPreset ~= "" then
      if not C.VALID_ENV_PRESETS[rawPreset] then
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

  local prevEnv = type(S.roomEnv) == "table" and S.roomEnv or {}
  local mergedPresetId = (presetId ~= nil) and presetId or prevEnv.presetId
  local mergedHour24 = (hour24 ~= nil) and hour24 or prevEnv.hour24
  local mergedPlay = (play ~= nil) and play or prevEnv.play

  S.roomEnv = {
    presetId = mergedPresetId,
    hour24 = mergedHour24,
    play = mergedPlay,
    setBy = entry.name,
  }

  triggerClient(-1, "NoHesi_EnvSync", S.roomEnv)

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
  if type(data) ~= "string" or #data > C.MAX_JSON_PAYLOAD_BYTES then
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

  local parsed = jsonDecode(data, C.MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local zone = sanitizeZone(parsed, entry.name, true)
  if not zone then
    sendChat(pid, "[NoHesi] Coordenadas de spawn inválidas.")
    return
  end

  local replaced = false
  for i = 1, #S.customSpawns do
    if S.customSpawns[i].id == zone.id then
      S.customSpawns[i] = zone
      replaced = true
      break
    end
  end
  if not replaced then
    if #S.customSpawns >= C.MAX_SAVED_SPAWNS then
      table.remove(S.customSpawns, 1)
    end
    S.customSpawns[#S.customSpawns + 1] = zone
  end

  S.activeSpawnZoneId = zone.id
  S.config.activeSpawnZoneId = zone.id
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
  if type(data) ~= "string" or #data > C.MAX_BARRIERS_PAYLOAD_BYTES then
    sendBarriersToClient(pid)
    return
  end

  local parsed = jsonDecode(data, C.MAX_BARRIERS_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    sendBarriersToClient(pid)
    return
  end

  local sanitized, rejectedSpawnCount = sanitizeBarriersState(parsed)
  S.barriersState = sanitized
  saveBarriers()
  triggerClient(-1, "NoHesi_BarriersSync", S.barriersState)
  if rejectedSpawnCount > 0 then
    sendChat(
      pid,
      string.format("[NoHesi] %d barreira(s) rejeitada(s): demasiado perto de uma zona de spawn (mín. 35m).", rejectedSpawnCount)
    )
  end
end

function nohesi_onConsoleInput(cmdLine)
  local clean = trim(stripControlChars(tostring(cmdLine or "")))
  if clean == "" then
    return
  end
  local cmd, rest = clean:match("^/?([%w_]+)%s*(.*)$")
  if not cmd then
    return
  end
  cmd = cmd:lower()
  if cmd == "setadmin" then
    handleSetAdminCommand(-1, rest)
    return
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
    and cmd ~= "/setadmin"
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
      "[NoHesi v6.0.0] Comandos: /lb | /records | /traps | /duel <1-15>|stop | /spawns | /setspawn <nome> | /tp <nome> | /car | /traffic | /setadmin <jogador|beammp:id>"
    )
    return 1
  elseif cmd == "/setadmin" then
    local pName = (pid >= 0) and safeGetPlayerName(pid) or "Server"
    if pid >= 0 and not isPlayerAdmin(pid, pName) then
      sendChat(pid, "[NoHesi] Permissão negada: apenas o Host/Admin ou a consola do servidor pode usar /setadmin.")
      return 1
    end
    handleSetAdminCommand(pid, rest)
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
      if not S.duelState.active then
        sendChat(pid, "[NoHesi Duelo] Não há nenhum duelo ativo neste momento.")
        return 1
      end
      local pName = (pid >= 0) and safeGetPlayerName(pid) or "Server"
      local canStop = (pid == -1)
        or isPlayerAdmin(pid, pName)
        or (S.config.allowGuestDuels == true and pName == S.duelState.startedBy)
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
      if pid >= 0 and not isPlayerAdmin(pid, pName) and S.config.allowGuestDuels ~= true then
        sendChat(pid, "[NoHesi Duelo] Permissão negada: apenas o Host/Admin pode iniciar duelos nesta sala.")
        return 1
      end
      if S.duelState.active then
        local rem = math.max(0, S.duelState.endsAt - os.time())
        sendChat(pid, string.format("[NoHesi Duelo] Já existe um duelo ativo (%ds restantes).", rem))
        return 1
      end
      local cooldownLeft = C.DUEL_LIMITS.COOLDOWN_SEC - (os.time() - (S.duelState.lastEndedAt or 0))
      if (S.duelState.lastEndedAt or 0) > 0 and cooldownLeft > 0 then
        sendChat(pid, string.format("[NoHesi Duelo] Aguarda %ds antes de iniciar um novo duelo.", cooldownLeft))
        return 1
      end
      if pid >= 0 then
        getTrackedPlayerEntry(pid)
      end
      startDuel(pName, math.floor(mins) * 60)
      return 1
    else
      if S.duelState.active then
        local rem = math.max(0, S.duelState.endsAt - os.time())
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
    if #S.customSpawns == 0 then
      sendChat(
        pid,
        "[NoHesi] Sem spawns custom guardados (ativo: default). Admins podem usar /setspawn <nome>."
      )
    else
      local names = {}
      for i = 1, #S.customSpawns do
        local marker = (S.customSpawns[i].id == S.activeSpawnZoneId) and "*" or ""
        names[#names + 1] = marker .. S.customSpawns[i].name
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
    local spotName = rest ~= "" and rest:sub(1, 36) or ("Highway Spot #" .. tostring(#S.customSpawns + 1))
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
      local zone = (cleanTarget:lower() == "default") and { id = "default", name = "Default" } or findCustomZone(S.activeSpawnZoneId)
      sendSpawnAssign(pid, zone or { id = "default", name = "Default" }, true)
      sendChat(pid, "[NoHesi] A teleportar em formação (Slot #" .. tostring((S.playerSlots[pid] or 0) + 1) .. ")...")
    else
      local zone = findCustomZone(cleanTarget)
      if zone then
        sendSpawnAssign(pid, zone, true)
        sendChat(pid, "[NoHesi] A teleportar para '" .. zone.name .. "' em formação!")
      else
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
      "[NoHesi] A carregar carro da sala (" .. tostring(S.config.starterVehicleModel or "etkc") .. ")..."
    )
    return 1
  elseif cmd == "/traffic" then
    sendChat(
      pid,
      string.format(
        "[NoHesi v6.0.0] Preset: %s | Tráfego: %.0f carros @ %.0f km/h (Estilo %s, Risco %.2f, Modo %s) | Variance: %s | Recycle: %s | Vel. Min: %.0f km/h",
        tostring(S.config.presetId or "nohesi_classic"),
        S.config.trafficCount,
        math.floor(S.config.trafficSpeedKmh),
        tostring(S.config.trafficAiStyle or "highway_flow"),
        S.config.trafficRisk,
        tostring(S.config.trafficAiMode),
        S.config.smartTrafficVariance and "ON" or "OFF",
        S.config.smartTrafficRecycle and "ON" or "OFF",
        math.floor(S.config.minScoreSpeedKmh)
      )
    )
    return 1
  end

  return 0
end

function nohesi_onSetTrafficConfig(player_id, data)
  local pid = validPlayerId(player_id)
  if pid == nil or not isPlayerOnline(pid) then
    return
  end
  local entry = getTrackedPlayerEntry(pid)
  if not entry then
    return
  end
  if not isPlayerAdmin(pid, entry.name) then
    if checkRateLimit(pid, "traffic_cfg_deny", 1.0, 2) then
      sendChat(pid, "[NoHesi] Apenas o Host/Admin pode alterar as definições da sala.")
      sendRoleSyncToClient(pid)
      sendConfigToClient(pid)
    end
    return
  end
  if not checkRateLimit(pid, "set_traffic_cfg", 2.0, 5) then
    return
  end
  if type(data) ~= "string" or #data > C.MAX_JSON_PAYLOAD_BYTES then
    return
  end
  local parsed = jsonDecode(data, C.MAX_JSON_PAYLOAD_BYTES)
  if type(parsed) ~= "table" then
    return
  end

  local changed = false
  if type(parsed.presetId) == "string" then
    local cleanPreset = trim(stripControlChars(parsed.presetId)):sub(1, 64)
    local preset = C.PRESETS[cleanPreset]
    if preset then
      for pk, pv in pairs(preset) do
        S.config[pk] = pv
      end
      S.config.presetId = cleanPreset
      S.config.trafficCount = math.floor(clamp(tonumber(S.config.trafficCount) or 12, 0, C.MP_MAX_SHARED_TRAFFIC))
      S.config.trafficSpeedKmh = math.floor(clamp(tonumber(S.config.trafficSpeedKmh) or 110, 30, 250))
      S.config.trafficAiMode = "traffic"
      changed = true
    elseif cleanPreset == "custom" then
      S.config.presetId = "custom"
      changed = true
    end
  end

  if parsed.trafficCount ~= nil then
    local tc = tonumber(parsed.trafficCount)
    if isFinite(tc) then
      S.config.trafficCount = math.floor(clamp(tc, 0, C.MP_MAX_SHARED_TRAFFIC))
      changed = true
    end
  end

  if parsed.trafficSpeedKmh ~= nil then
    local ts = tonumber(parsed.trafficSpeedKmh)
    if isFinite(ts) then
      S.config.trafficSpeedKmh = math.floor(clamp(ts, 30, 250))
      changed = true
    end
  end

  if type(parsed.trafficAiStyle) == "string" and C.VALID_TRAFFIC_STYLES[parsed.trafficAiStyle] then
    S.config.trafficAiStyle = parsed.trafficAiStyle
    changed = true
  end

  if type(parsed.modernTrafficFleet) == "boolean" then
    S.config.modernTrafficFleet = parsed.modernTrafficFleet
    changed = true
  end

  if type(parsed.trafficSignalsAndLights) == "boolean" then
    S.config.trafficSignalsAndLights = parsed.trafficSignalsAndLights
    changed = true
  end

  if type(parsed.trafficPoliceEnabled) == "boolean" then
    S.config.trafficPoliceEnabled = parsed.trafficPoliceEnabled
    changed = true
  end

  local action = nil
  if type(parsed.action) == "string" then
    local cleanAct = trim(stripControlChars(parsed.action)):lower()
    if C.VALID_TRAFFIC_ACTIONS[cleanAct] then
      action = cleanAct
    end
  end

  local reqId = nil
  if type(parsed.reqId) == "string" then
    local cleanReq = trim(stripControlChars(parsed.reqId)):sub(1, 48)
    if cleanReq ~= "" then
      reqId = cleanReq
    end
  end

  if not changed and action == nil then
    return
  end

  S.config.trafficAiMode = "traffic"
  if changed then
    saveConfig()
  end

  electTrafficHost()
  broadcastConfigToAll()

  if action ~= nil then
    triggerClient(-1, "NoHesi_TrafficCommand", {
      action = action,
      reqId = reqId,
      by = entry.name,
      presetId = S.config.presetId,
      trafficCount = S.config.trafficCount,
      trafficSpeedKmh = S.config.trafficSpeedKmh,
    })
  end

  print(string.format(
    "[NoHesi] Traffic config updated by %s (preset=%s, count=%d, speed=%d km/h, style=%s, action=%s)",
    tostring(entry.name),
    tostring(S.config.presetId),
    math.floor(tonumber(S.config.trafficCount) or 0),
    math.floor(tonumber(S.config.trafficSpeedKmh) or 110),
    tostring(S.config.trafficAiStyle),
    tostring(action or "none")
  ))
end

-- Host-Synced Shared Traffic spawn filter:
-- Allow simple_traffic / isTraffic vehicles ONLY from the elected trafficHostPid or Admins,
-- and strictly REJECT any traffic vehicle spawned by Guests!
function onNoHesiVehicleSpawnFilter(player_id, vehicle_id, data)
  local isTrafficVeh = false
  if type(data) == "string" then
    local maybeSimple = data:lower():find('"simple_traffic"', 1, true) ~= nil
    local maybeTraffic = data:find('"isTraffic"', 1, true) ~= nil
    if maybeSimple or maybeTraffic then
      local jsonStart = data:find("{", 1, true)
      local jsonStr = jsonStart and data:sub(jsonStart) or data
      local parsed = jsonDecode(jsonStr, C.MAX_FILE_JSON_BYTES)
      if type(parsed) == "table" then
        local jbm = type(parsed.jbm) == "string" and parsed.jbm:lower() or ""
        if jbm == "simple_traffic" or isTrafficValue(parsed.isTraffic)
          or (type(parsed.vcf) == "table" and isTrafficValue(parsed.vcf.isTraffic))
        then
          isTrafficVeh = true
        end
      else
        if maybeSimple and data:lower():find('"jbm"%s*:%s*"simple_traffic"') then
          isTrafficVeh = true
        elseif maybeTraffic and (data:find('"isTraffic"%s*:%s*true') or data:find('"isTraffic"%s*:%s*"true"')) then
          isTrafficVeh = true
        end
      end
    end
  elseif type(data) == "table" then
    local jbm = type(data.jbm) == "string" and data.jbm:lower() or ""
    if jbm == "simple_traffic" or isTrafficValue(data.isTraffic)
      or (type(data.vcf) == "table" and isTrafficValue(data.vcf.isTraffic))
    then
      isTrafficVeh = true
    end
  end

  if isTrafficVeh then
    local pid = validPlayerId(player_id)
    if pid ~= nil then
      local pName = safeGetPlayerName(pid)
      if (S.trafficHostPid ~= nil and pid == S.trafficHostPid) or isPlayerAdmin(pid, pName) then
        if S.trafficHostPid == nil then
          electTrafficHost()
        end
        return 0
      end
    end
    return 1
  end

  return 0
end

function onInit()
  if S.initialized then
    return
  end
  S.initialized = true

  loadConfig()
  loadSpawns()
  loadRecords()
  loadBarriers()

  if type(MP) == "table" and type(MP.RegisterEvent) == "function" then
    MP.RegisterEvent("onPlayerJoin", "nohesi_onPlayerJoin")
    MP.RegisterEvent("onPlayerDisconnect", "nohesi_onPlayerDisconnect")
    MP.RegisterEvent("onChatMessage", "nohesi_onChatMessage")
    MP.RegisterEvent("onConsoleInput", "nohesi_onConsoleInput")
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
    MP.RegisterEvent("NoHesi_SetTrafficConfig", "nohesi_onSetTrafficConfig")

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
          ensurePlayerTracked(sortedPids[i])
        end
        electTrafficHost()
        for i = 1, #sortedPids do
          local pid = sortedPids[i]
          sendConfigToClient(pid)
          sendRoleSyncToClient(pid)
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
  print("[NoHesi] BeamMP v6.3.0 Server plugin initialized.")
end
