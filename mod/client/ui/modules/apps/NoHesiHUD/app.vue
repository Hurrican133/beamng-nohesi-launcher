<template>
  <div
    ref="hudRootRef"
    class="nhp-root"
    :class="{ 'is-paused': !state.active, 'has-drawer': !!ui.drawer }"
  >
    <!-- Frameless Floating Assetto Corsa NoHesi Telemetry Stage -->
    <div class="nhp-stage">
      <div class="nhp-hero-cluster">
        <!-- Pure GPU Flanking Blind-Spot Proximity Radar Bars (opacity + scaleY, zero layout shift) -->
        <div ref="radarLeftRef" class="nhp-radar-bar nhp-radar-left" aria-hidden="true"></div>
        <div ref="radarRightRef" class="nhp-radar-bar nhp-radar-right" aria-hidden="true"></div>

        <div class="nhp-side-stat nhp-side-left">
          <span class="nhp-stat-lbl">MELHOR</span>
          <span ref="bestScoreRef" class="nhp-stat-val">0</span>
        </div>

        <span class="nhp-hairline-sep" aria-hidden="true"></span>

        <div class="nhp-hero-center">
          <span ref="scoreNumRef" class="nhp-score-num">0</span>
          <span ref="multTagRef" class="nhp-mult-tag" :class="multTierClass">
            <span class="nhp-mult-txt">{{ formatMult(state.multiplier, true) }}</span>
          </span>
        </div>

        <span class="nhp-hairline-sep" aria-hidden="true"></span>

        <div class="nhp-side-stat nhp-side-right">
          <span class="nhp-stat-lbl">PASSES</span>
          <span class="nhp-stat-val">{{ state.nearMisses }}</span>
        </div>
      </div>

      <!-- Sleek Skewed Floating 144fps+ Combo Decay Bar -->
      <div class="nhp-combo-track">
        <div
          ref="comboFillRef"
          class="nhp-combo-fill"
          :class="multTierClass"
        ></div>
      </div>

      <!-- Razor-Thin 2px Multiplier Tier Progress Hairline + Next Tier Target -->
      <div class="nhp-tier-wrap">
        <div class="nhp-tier-track">
          <div
            ref="tierFillRef"
            class="nhp-tier-fill"
            :class="multTierClass"
          ></div>
          <div ref="tierSweepRef" class="nhp-tier-sweep" aria-hidden="true"></div>
        </div>
        <span class="nhp-tier-next" :class="multTierClass">{{ nextTierLabel }}</span>
      </div>

      <!-- Dynamic Min-Speed Micro Hint (Fades out smoothly past minScoreSpeedKmh) -->
      <Transition name="nhp-hint-tr">
        <div v-if="showMinSpeedHint && !ui.drawer" class="nhp-min-speed-hint">
          ACELERA &gt; {{ state.minScoreSpeedKmh }} KM/H
        </div>
      </Transition>

      <!-- Compact Timed Duel Pill (Only when a duel is active) -->
      <div v-if="state.duel.active" class="nhp-duel-pill">
        <span class="nhp-duel-tag">DUELO</span>
        <span class="nhp-duel-sep">·</span>
        <span class="nhp-duel-time">{{ formatClock(state.duel.remainingSec) }}</span>
        <span class="nhp-duel-sep">·</span>
        <span class="nhp-duel-leader">#1 {{ state.duel.leaderName || "---" }}</span>
      </div>

      <!-- Active Driving State Flags (Only when active!) -->
      <div v-if="state.isWrongWay || state.isSpeedDemon || !state.active || state.tandem.active" class="nhp-flags-row">
        <span v-if="!state.active" class="nhp-flag flag-muted">PAUSADO</span>
        <span v-if="state.isWrongWay" class="nhp-flag flag-warn">CONTRA-MÃO</span>
        <span v-if="state.isSpeedDemon" class="nhp-flag flag-crimson">SPEED DEMON</span>
        <span v-if="state.tandem.active" class="nhp-flag flag-tandem">
          COMBOIO · {{ state.tandem.partnerName }} ({{ state.tandem.distanceM }}m)
        </span>
      </div>

      <!-- Discreet Hover-Only Controls Strip (Pure GPU opacity + translate3d reveal, zero layout shift) -->
      <div class="nhp-hover-controls">
        <span class="nhp-hover-meta">
          <template v-if="state.perf.fps > 0">{{ state.perf.fps }} FPS</template>
          <template v-if="state.perf.boostTier > 0"> · BOOST N{{ state.perf.boostTier }}</template>
          <template v-if="state.trafficActive"> · {{ state.trafficCount }} TRÁFEGO</template>
        </span>
        <div class="nhp-hover-btns">
          <button
            type="button"
            class="nhp-micro-btn"
            :class="{ 'is-muted': !ui.sfxEnabled }"
            @click="toggleSfx"
          >
            {{ ui.sfxEnabled ? "Som ON" : "Som OFF" }}
          </button>
          <button
            type="button"
            class="nhp-micro-btn"
            :class="{ 'is-toggle-on': state.mirror.mode !== 'off', 'is-muted': state.mirror.mode === 'off' }"
            @click="cycleMirror"
          >
            {{ mirrorModeLabel }}
          </button>
          <button
            type="button"
            class="nhp-micro-btn"
            :class="{ 'is-open': ui.drawer === 'lb' }"
            @click="toggleDrawer('lb')"
          >
            Ranking
          </button>
          <button
            type="button"
            class="nhp-micro-btn"
            :class="{ 'is-open': ui.drawer === 'menu' }"
            @click="toggleDrawer('menu')"
          >
            Controlo
          </button>
          <button
            type="button"
            class="nhp-micro-btn is-primary"
            @click="openHub"
          >
            NoHesi OS
          </button>
        </div>
      </div>
    </div>

    <!-- Clean Floating Context Pills, Stacked Callouts, Rival Delta & Run Summary (Hidden when a drawer is open) -->
    <div v-if="!ui.drawer" class="nhp-below-stack">
      <!-- Compact Speed Trap Ahead & Multiplayer Convoy Compass Pills -->
      <div v-if="showSpeedTrapAlert || state.nearestFriend" class="nhp-context-row">
        <Transition name="nhp-pill-tr">
          <div v-if="showSpeedTrapAlert" class="nhp-trap-pill">
            <span class="nhp-trap-dot" aria-hidden="true"></span>
            <span class="nhp-trap-tag">RADAR</span>
            <span class="nhp-pill-sep">·</span>
            <span class="nhp-trap-name">{{ state.nextSpeedTrap.name }}</span>
            <span class="nhp-pill-sep">·</span>
            <span class="nhp-trap-dist">{{ state.nextSpeedTrap.distM }}m</span>
            <template v-if="state.nextSpeedTrap.recordKmh > 0">
              <span class="nhp-pill-sep">·</span>
              <span class="nhp-trap-rec">REC {{ state.nextSpeedTrap.recordKmh }} KM/H</span>
            </template>
          </div>
        </Transition>

        <Transition name="nhp-pill-tr">
          <div v-if="state.nearestFriend" class="nhp-compass-pill">
            <span
              class="nhp-compass-arrow"
              :style="{ transform: `rotate(${compassDisplayDeg}deg) translateZ(0)` }"
              aria-hidden="true"
            >
              <svg viewBox="0 0 10 10" width="9" height="9" class="nhp-compass-svg">
                <path d="M5 0.6L9.2 9.2L5 7.1L0.8 9.2Z" fill="currentColor" />
              </svg>
            </span>
            <span class="nhp-compass-name">{{ state.nearestFriend.name }}</span>
            <span class="nhp-pill-sep">·</span>
            <span class="nhp-compass-dist">{{ state.nearestFriend.distM }}m</span>
            <span class="nhp-compass-dir">{{ state.nearestFriend.dirLabel }}</span>
          </div>
        </Transition>
      </div>

      <!-- Stacked Animated Maneuver Feed (up to 3 fluid callouts, pure GPU translate3d + opacity) -->
      <TransitionGroup name="nhp-feed-tr" tag="div" class="nhp-callout-feed">
        <div v-for="item in calloutFeed" :key="item.id" class="nhp-callout-wrap">
          <div class="nhp-callout" :class="'kind-' + item.kind">
            <span v-if="item.kind === 'new_pb'" class="nhp-pb-star" aria-hidden="true">★</span>
            <span class="nhp-callout-label">{{ item.label }}</span>
            <span v-if="item.points > 0" class="nhp-callout-pts">+{{ formatNumber(item.points) }}</span>
          </div>
        </div>
      </TransitionGroup>

      <div v-if="state.rivalDelta && state.rivalDelta.gap > 0" class="nhp-rival-line">
        A <strong>{{ formatNumber(state.rivalDelta.gap) }}</strong> pts de <strong>{{ state.rivalDelta.targetName }}</strong>
      </div>

      <!-- 4.2s Floating Compact Resumo da Run Card (Non-blocking, hides immediately on new score) -->
      <Transition name="nhp-summary-tr">
        <div v-if="runSummaryCard.visible" class="nhp-summary-card" :class="{ 'is-new-pb': runSummaryCard.isNewPB }">
          <div class="nhp-summary-head">
            <span class="nhp-summary-title">RESUMO DA RUN</span>
            <span v-if="runSummaryCard.isNewPB" class="nhp-summary-pb">★ NOVO PB!</span>
          </div>
          <div class="nhp-summary-grid">
            <div class="nhp-summary-cell">
              <span class="nhp-summary-lbl">PONTOS</span>
              <span class="nhp-summary-val is-primary">{{ formatNumber(runSummaryCard.score) }}</span>
            </div>
            <div class="nhp-summary-cell">
              <span class="nhp-summary-lbl">MÁX MULT</span>
              <span class="nhp-summary-val">{{ formatMult(runSummaryCard.maxMult) }}</span>
            </div>
            <div class="nhp-summary-cell">
              <span class="nhp-summary-lbl">PASSES</span>
              <span class="nhp-summary-val">{{ runSummaryCard.nearMisses }}</span>
            </div>
            <div class="nhp-summary-cell">
              <span class="nhp-summary-lbl">VEL MÁX</span>
              <span class="nhp-summary-val">{{ runSummaryCard.maxSpeedKmh }}<em>km/h</em></span>
            </div>
            <div class="nhp-summary-cell">
              <span class="nhp-summary-lbl">TEMPO</span>
              <span class="nhp-summary-val">{{ formatClock(runSummaryCard.durationSec) }}</span>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <!-- Collapsible Drawers: Top 5 Leaderboard / Painel Rápido Carbono -->
    <Transition name="nhp-drawer-tr" mode="out-in">
      <div v-if="ui.drawer === 'lb'" key="lb" class="nhp-drawer">
        <div class="nhp-drawer-head">
          <span>TOP 5 RANKING</span>
          <span>{{ state.isMultiplayer ? "ONLINE" : "SOLO" }} · SLOT #{{ state.spawnSlot + 1 }}</span>
        </div>
        <div v-if="topLeaderboard.length > 0" class="nhp-lb-list">
          <div v-for="(entry, idx) in topLeaderboard" :key="idx" class="nhp-lb-row">
            <div class="nhp-lb-left">
              <span class="nhp-lb-rank">{{ idx + 1 }}</span>
              <span class="nhp-lb-name">{{ entry.name }}</span>
            </div>
            <div class="nhp-lb-right">
              <span class="nhp-lb-nm">{{ entry.nearMisses || 0 }} NM</span>
              <span class="nhp-lb-mult">{{ formatMult(entry.multiplier) }}</span>
              <span class="nhp-lb-score">{{ formatNumber(entry.bestScore || entry.score) }}</span>
            </div>
          </div>
        </div>
        <div v-else class="nhp-empty-lb">
          <div><span>NEAR MISS</span><strong>{{ state.nearMisses }}</strong></div>
          <div><span>CLOSE CALL</span><strong>{{ state.closeCalls }}</strong></div>
          <div><span>TRÁFEGO</span><strong>{{ state.trafficActive ? state.trafficCount : "OFF" }}</strong></div>
          <div><span>VEL. MÍN</span><strong>{{ state.minScoreSpeedKmh }} km/h</strong></div>
        </div>
      </div>

      <div
        v-else-if="ui.drawer === 'menu'"
        key="menu"
        class="nhp-drawer nhp-drawer-menu"
        :class="{ 'has-spawn-menu': ui.spawnMenuOpen }"
      >
        <div class="nhp-menu-grid">
          <div v-if="isRoomLocked" class="nhp-host-banner">
            <span class="nhp-host-badge">APENAS HOST</span>
            <span class="nhp-host-note">Tráfego, presets e novos spawns são controlados pelo Host.</span>
          </div>

          <div class="nhp-menu-row">
            <span class="nhp-row-tag">PRESET</span>
            <button
              v-for="p in presets"
              :key="p.id"
              type="button"
              class="nhp-btn nhp-btn-flex"
              :class="{ 'is-active': state.presetId === p.id }"
              :disabled="isRoomLocked"
              :title="isRoomLocked ? 'Apenas o Host pode alterar presets' : ''"
              @click="applyPreset(p.id)"
            >
              {{ p.label }}
            </button>
          </div>

          <div class="nhp-menu-row">
            <span class="nhp-row-tag">TRÁFEGO</span>
            <div class="nhp-stepper" :class="{ 'is-locked': isRoomLocked }">
              <button type="button" class="nhp-step-btn" :disabled="isRoomLocked" @click="adjustTrafficCount(-2)">-</button>
              <span class="nhp-stepper-val">{{ state.configuredTrafficCount }} car</span>
              <button type="button" class="nhp-step-btn" :disabled="isRoomLocked" @click="adjustTrafficCount(2)">+</button>
            </div>
            <div class="nhp-stepper" :class="{ 'is-locked': isRoomLocked }">
              <button type="button" class="nhp-step-btn" :disabled="isRoomLocked" @click="adjustTrafficSpeed(-10)">-</button>
              <span class="nhp-stepper-val">{{ state.trafficSpeedKmh }} kmh</span>
              <button type="button" class="nhp-step-btn" :disabled="isRoomLocked" @click="adjustTrafficSpeed(10)">+</button>
            </div>
            <button type="button" class="nhp-btn is-active nhp-btn-flex" :disabled="isRoomLocked" @click="spawnTraffic">Gerar</button>
            <button type="button" class="nhp-btn is-danger" :disabled="isRoomLocked" @click="clearTraffic">Limpar</button>
            <button type="button" class="nhp-btn" @click="resetRun">Reset</button>
          </div>

          <div class="nhp-menu-row">
            <span class="nhp-row-tag">SPAWNS</span>
            <div ref="spawnPickerRef" class="nhp-spawn-picker" @click.stop>
              <button
                type="button"
                class="nhp-step-btn"
                :disabled="state.spawnZones.length <= 1"
                title="Spawn anterior"
                @click="cycleHudSpawn(-1)"
              >
                ‹
              </button>
              <button
                type="button"
                class="nhp-spawn-trigger"
                :class="{ 'is-open': ui.spawnMenuOpen }"
                :disabled="state.spawnZones.length === 0"
                @click="ui.spawnMenuOpen = !ui.spawnMenuOpen"
              >
                <span class="nhp-spawn-label">{{ selectedHudSpawnName }}</span>
                <span class="nhp-spawn-caret">▾</span>
              </button>
              <button
                type="button"
                class="nhp-step-btn"
                :disabled="state.spawnZones.length <= 1"
                title="Próximo spawn"
                @click="cycleHudSpawn(1)"
              >
                ›
              </button>

              <div v-if="ui.spawnMenuOpen && state.spawnZones.length > 0" class="nhp-spawn-menu">
                <button
                  v-for="z in state.spawnZones"
                  :key="z.id"
                  type="button"
                  class="nhp-spawn-opt"
                  :class="{ 'is-active': ui.selectedSpawnId === z.id }"
                  @click="selectHudSpawn(z.id)"
                >
                  {{ z.name }}
                </button>
              </div>
            </div>
            <button type="button" class="nhp-btn" @click="teleportToSpawn">Ir</button>
            <input
              v-model="ui.newSpawnName"
              type="text"
              class="nhp-input"
              :placeholder="isRoomLocked ? 'Apenas Host' : 'Nome spawn...'"
              :disabled="isRoomLocked"
              maxlength="32"
              @focus="setTyping(true)"
              @blur="setTyping(false)"
              @keydown.escape.stop.prevent="onSpawnInputEscape"
              @keydown.enter.prevent="onSpawnInputEnter"
            />
            <button
              type="button"
              class="nhp-btn"
              :disabled="isRoomLocked || !ui.newSpawnName.trim()"
              @click="saveCurrentSpawn"
            >
              Guardar
            </button>
            <button type="button" class="nhp-btn" @click="respawnStarterCar">Carro</button>
          </div>

          <div class="nhp-menu-row">
            <span class="nhp-row-tag">PERF PC</span>
            <button
              type="button"
              class="nhp-btn"
              :class="{ 'is-active': state.perf.adaptiveFpsEnabled }"
              @click="toggleAdaptiveFps"
            >
              Auto-FPS: {{ state.perf.adaptiveFpsEnabled ? "ON" : "OFF" }}
            </button>
            <button
              v-for="c in trafficCaps"
              :key="c.val"
              type="button"
              class="nhp-btn"
              :class="{ 'is-active': state.perf.localMaxTraffic === c.val }"
              :disabled="isRoomLocked"
              :title="isRoomLocked ? 'Apenas o Host controla o limite de tráfego da sala' : ''"
              @click="setLocalTrafficCap(c.val)"
            >
              {{ c.label }}
            </button>
            <button type="button" class="nhp-btn is-danger nhp-btn-flex" @click="restoreOriginalGraphics">Restaurar</button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from "vue"
import { useBridge } from "@/bridge"

const { api, events } = useBridge()

// Direct DOM refs driven natively at 144–240+ FPS inside rAF
const scoreNumRef = ref(null)
const bestScoreRef = ref(null)
const multTagRef = ref(null)
const comboFillRef = ref(null)
const tierFillRef = ref(null)
const tierSweepRef = ref(null)
const spawnPickerRef = ref(null)
const radarLeftRef = ref(null)
const radarRightRef = ref(null)

const SFX_STORAGE_KEY = "nohesi_hud_sfx"
const SHARED_AUDIO_KEY = "__nohesiSharedAudio"
const SHARED_AUDIO_MAX_VOICES = 4
const SHARED_AUDIO_AUTO_SUSPEND_MS = 3000
const HUD_SCALE_STORAGE_KEY = "nohesi_hud_scale"
const HUD_LAYOUT_STORAGE_KEY = "nohesi_hud_layout_v3"
const MINIMAP_HIDDEN_STORAGE_KEY = "nohesi_minimap_hidden"
const MINIMAP_SELECTOR = '[data-app-name="navigation"], bng-app[app-name="navigation"], [app-name="navigation"], [bng-app="navigation"], .bng-app-navigation, #navigation'
const HUD_SCALE_MIN = 0.50
const HUD_SCALE_MAX = 2.00
const HUD_DEF_SCORE = { x: 50, y: 16, scale: 1.0 }
const HUD_DEF_MINIMAP = { x: 8, y: 84, scale: 1.0 }
const VIEWPORT_EDGE_PAD = 10
const SCORE_BASE_W = 440
const SCORE_BASE_H = 116
const SFX_MASTER_GAIN = 0.22
const hudRootRef = ref(null)
let minimapRetryTimer = null

function parseHudScale(raw) {
  const v = (raw && typeof raw === "object") ? raw.scale : raw
  const n = Number(v)
  if (!Number.isFinite(n)) return 1.0
  return clamp(n, HUD_SCALE_MIN, HUD_SCALE_MAX)
}

function normalizePercentLayout(raw, def) {
  if (!raw || typeof raw !== "object") return { ...def }
  const x = Number(raw.x)
  const y = Number(raw.y)
  return {
    x: Number.isFinite(x) ? clamp(Math.round(x * 10) / 10, 2, 98) : def.x,
    y: Number.isFinite(y) ? clamp(Math.round(y * 10) / 10, 2, 98) : def.y,
    scale: parseHudScale(raw.scale ?? def.scale),
  }
}

function readHudLayout() {
  try {
    const raw = window.localStorage?.getItem(HUD_LAYOUT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object" && parsed.score) {
        return normalizePercentLayout(parsed.score, HUD_DEF_SCORE)
      }
    }
  } catch (_) {}
  return { ...HUD_DEF_SCORE }
}

function readMinimapLayout() {
  try {
    const raw = window.localStorage?.getItem(HUD_LAYOUT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object" && parsed.minimap) {
        return normalizePercentLayout(parsed.minimap, HUD_DEF_MINIMAP)
      }
    }
  } catch (_) {}
  return { ...HUD_DEF_MINIMAP }
}

const hudLayout = ref(readHudLayout())

let cachedScoreHost = null
let cachedMinimapHost = null

function findAppHost(root, cacheSlot = null) {
  if (!root) return null
  if (cacheSlot === "score" && cachedScoreHost && cachedScoreHost.isConnected && cachedScoreHost.contains(root)) {
    return cachedScoreHost
  }
  if (cacheSlot === "minimap" && cachedMinimapHost && cachedMinimapHost.isConnected && cachedMinimapHost.contains(root)) {
    return cachedMinimapHost
  }
  const vw = window.innerWidth || 1920
  const vh = window.innerHeight || 1080
  let el = root
  let fallbackAbs = null
  while (el && el.parentElement && el.parentElement !== document.body && el.parentElement !== document.documentElement) {
    const p = el.parentElement
    const pRect = p.getBoundingClientRect?.()
    if (pRect && pRect.width >= vw * 0.85 && pRect.height >= vh * 0.85) {
      if (cacheSlot === "score") cachedScoreHost = el
      else if (cacheSlot === "minimap") cachedMinimapHost = el
      return el
    }
    const cs = window.getComputedStyle?.(el)
    if (cs && cs.position === "absolute") {
      fallbackAbs = el
    }
    el = p
  }
  if (fallbackAbs) {
    if (cacheSlot === "score") cachedScoreHost = fallbackAbs
    else if (cacheSlot === "minimap") cachedMinimapHost = fallbackAbs
  }
  return fallbackAbs
}

let scoreRetryTimers = []
let scoreStyleObserver = null
let observedScoreHost = null
let scoreObserverTimer = null
let isApplyingScoreLayout = false

let minimapStyleObserver = null
let observedMinimapHost = null
let minimapObserverTimer = null
let isApplyingMinimapLayout = false
let lastMinimapGeom = ""
let minimapResizeTimer = null
let isSyntheticResize = false
let windowResizeTimer = null

function clearScoreRetryTimers() {
  for (const id of scoreRetryTimers) clearTimeout(id)
  scoreRetryTimers = []
}

function disconnectScoreObserver() {
  if (scoreObserverTimer !== null) {
    clearTimeout(scoreObserverTimer)
    scoreObserverTimer = null
  }
  if (scoreStyleObserver) {
    scoreStyleObserver.disconnect()
    scoreStyleObserver = null
  }
  observedScoreHost = null
}

function disconnectMinimapObserver() {
  if (minimapObserverTimer !== null) {
    clearTimeout(minimapObserverTimer)
    minimapObserverTimer = null
  }
  if (minimapStyleObserver) {
    minimapStyleObserver.disconnect()
    minimapStyleObserver = null
  }
  observedMinimapHost = null
}

function ensureScoreObserver(host) {
  if (typeof MutationObserver !== "function" || !host) return
  if (observedScoreHost === host && scoreStyleObserver) return
  disconnectScoreObserver()
  observedScoreHost = host
  scoreStyleObserver = new MutationObserver(() => {
    if (isApplyingScoreLayout) return
    if (scoreObserverTimer !== null) return
    scoreObserverTimer = setTimeout(() => {
      scoreObserverTimer = null
      if (!observedScoreHost || !observedScoreHost.isConnected) return
      applyScoreOuterLayout(hudLayout.value)
    }, 60)
  })
  scoreStyleObserver.observe(host, { attributes: true, attributeFilter: ["style"] })
}

function ensureMinimapObserver(host) {
  if (typeof MutationObserver !== "function" || !host) return
  if (observedMinimapHost === host && minimapStyleObserver) return
  disconnectMinimapObserver()
  observedMinimapHost = host
  minimapStyleObserver = new MutationObserver(() => {
    if (isApplyingMinimapLayout) return
    if (minimapObserverTimer !== null) return
    minimapObserverTimer = setTimeout(() => {
      minimapObserverTimer = null
      if (!observedMinimapHost || !observedMinimapHost.isConnected) return
      applyMinimapLayout()
    }, 60)
  })
  minimapStyleObserver.observe(host, { attributes: true, attributeFilter: ["style"] })
}

function notifyMinimapResize() {
  if (minimapResizeTimer !== null) return
  minimapResizeTimer = setTimeout(() => {
    minimapResizeTimer = null
    isSyntheticResize = true
    try {
      window.dispatchEvent(new Event("resize"))
    } catch (_) {
    } finally {
      isSyntheticResize = false
    }
  }, 120)
}

function applyScoreOuterLayout(layout) {
  const root = hudRootRef.value
  if (!root) return
  const l = layout || hudLayout.value
  const host = findAppHost(root, "score")
  if (!host || !host.style) {
    root.style.transformOrigin = "left top"
    root.style.transform = `scale(${l.scale})`
    return
  }

  let node = root
  while (node && node !== host) {
    if (node.style && node.style.overflow !== "visible") {
      node.style.overflow = "visible"
    }
    node = node.parentElement
  }

  const vw = Math.max(320, window.innerWidth || 1920)
  const vh = Math.max(240, window.innerHeight || 1080)
  const rawW = Math.max(host.offsetWidth || 0, SCORE_BASE_W)
  const rawH = clamp(host.offsetHeight || SCORE_BASE_H, 108, 240)
  const scaledW = rawW * l.scale
  const scaledH = rawH * l.scale
  const maxLeft = Math.max(VIEWPORT_EDGE_PAD, vw - scaledW - VIEWPORT_EDGE_PAD)
  const maxTop = Math.max(VIEWPORT_EDGE_PAD, vh - scaledH - VIEWPORT_EDGE_PAD)
  const leftPx = Math.round(clamp((l.x / 100) * vw - scaledW * 0.5, VIEWPORT_EDGE_PAD, maxLeft))
  const topPx = Math.round(clamp((l.y / 100) * vh, VIEWPORT_EDGE_PAD, maxTop))

  const targetLeft = `${leftPx}px`
  const targetTop = `${topPx}px`
  const targetTransform = `scale(${l.scale})`

  ensureScoreObserver(host)

  if (
    host.style.position === "absolute" &&
    host.style.left === targetLeft &&
    host.style.top === targetTop &&
    host.style.right === "auto" &&
    host.style.bottom === "auto" &&
    host.style.height === "auto" &&
    host.style.margin === "0px" &&
    host.style.overflow === "visible" &&
    host.style.zIndex === "25" &&
    host.style.transformOrigin === "left top" &&
    host.style.transform === targetTransform
  ) {
    return
  }

  isApplyingScoreLayout = true
  try {
    host.style.position = "absolute"
    host.style.left = targetLeft
    host.style.top = targetTop
    host.style.right = "auto"
    host.style.bottom = "auto"
    host.style.height = "auto"
    host.style.margin = "0px"
    host.style.overflow = "visible"
    host.style.zIndex = "25"
    host.style.transformOrigin = "left top"
    host.style.transform = targetTransform
    if (scoreStyleObserver) scoreStyleObserver.takeRecords()
  } finally {
    isApplyingScoreLayout = false
  }
}

function isMinimapHidden() {
  try {
    return window.localStorage?.getItem(MINIMAP_HIDDEN_STORAGE_KEY) === "1"
  } catch (_) {
    return false
  }
}

function clearMinimapRetry() {
  if (minimapRetryTimer) {
    clearTimeout(minimapRetryTimer)
    minimapRetryTimer = null
  }
}

function applyMinimapLayout(overrideLayout = null) {
  if (typeof document === "undefined") return false
  const el = document.querySelector(MINIMAP_SELECTOR)
  if (!el) return false
  const host = findAppHost(el, "minimap") || el
  if (!host || !host.style) return false

  const l = overrideLayout || readMinimapLayout()
  const vw = Math.max(320, window.innerWidth || 1920)
  const vh = Math.max(240, window.innerHeight || 1080)
  const baseSize = Math.round(clamp(vh * 0.21, 180, 240))
  const size = Math.round(clamp(baseSize * l.scale, 120, vh * 0.34))
  const maxLeft = Math.max(VIEWPORT_EDGE_PAD, vw - size - VIEWPORT_EDGE_PAD)
  const maxTop = Math.max(VIEWPORT_EDGE_PAD, vh - size - VIEWPORT_EDGE_PAD)
  const leftPx = Math.round(clamp((l.x / 100) * vw - size * 0.5, VIEWPORT_EDGE_PAD, maxLeft))
  const topPx = Math.round(clamp((l.y / 100) * vh - size * 0.5, VIEWPORT_EDGE_PAD, maxTop))

  const targetLeft = `${leftPx}px`
  const targetTop = `${topPx}px`
  const targetSize = `${size}px`
  const targetDisplay = isMinimapHidden() ? "none" : ""

  ensureMinimapObserver(host)

  if (
    host.style.position === "absolute" &&
    host.style.left === targetLeft &&
    host.style.top === targetTop &&
    host.style.right === "auto" &&
    host.style.bottom === "auto" &&
    host.style.width === targetSize &&
    host.style.height === targetSize &&
    host.style.margin === "0px" &&
    host.style.transformOrigin === "left top" &&
    host.style.transform === "none" &&
    host.style.zIndex === "25" &&
    host.style.display === targetDisplay
  ) {
    return true
  }

  isApplyingMinimapLayout = true
  try {
    host.style.position = "absolute"
    host.style.left = targetLeft
    host.style.top = targetTop
    host.style.right = "auto"
    host.style.bottom = "auto"
    host.style.width = targetSize
    host.style.height = targetSize
    host.style.margin = "0px"
    host.style.transformOrigin = "left top"
    host.style.transform = "none"
    host.style.zIndex = "25"
    host.style.display = targetDisplay
    if (minimapStyleObserver) minimapStyleObserver.takeRecords()
  } finally {
    isApplyingMinimapLayout = false
  }

  const nextGeom = `${size}x${size}@${leftPx},${topPx}:${targetDisplay}`
  if (nextGeom !== lastMinimapGeom) {
    lastMinimapGeom = nextGeom
    if (!targetDisplay) {
      notifyMinimapResize()
    }
  }
  return true
}

function onWindowResize() {
  if (isSyntheticResize) return
  if (windowResizeTimer !== null) return
  windowResizeTimer = setTimeout(() => {
    windowResizeTimer = null
    applyScoreOuterLayout(hudLayout.value)
    applyMinimapLayout()
  }, 50)
}

function scheduleMinimapApply(overrideLayout = null) {
  clearMinimapRetry()
  if (applyMinimapLayout(overrideLayout)) return
  let tries = 0
  const retry = () => {
    minimapRetryTimer = null
    tries += 1
    if (applyMinimapLayout(overrideLayout)) return
    if (tries < 6) {
      minimapRetryTimer = setTimeout(retry, 1000)
    }
  }
  minimapRetryTimer = setTimeout(retry, 1000)
}

function onMinimapVisibilityEvent(ev) {
  const detail = ev?.detail
  let hidden
  if (typeof detail === "boolean") {
    hidden = detail
  } else if (detail && typeof detail === "object" && typeof detail.hidden === "boolean") {
    hidden = detail.hidden
  } else {
    hidden = isMinimapHidden()
  }
  try {
    window.localStorage?.setItem(MINIMAP_HIDDEN_STORAGE_KEY, hidden ? "1" : "0")
  } catch (_) {}
  if (!applyMinimapLayout()) {
    scheduleMinimapApply()
  }
}

function onUiAppsChanged() {
  cachedScoreHost = null
  cachedMinimapHost = null
  disconnectScoreObserver()
  disconnectMinimapObserver()
  lastMinimapGeom = ""
  hudLayout.value = readHudLayout()
  applyScoreOuterLayout(hudLayout.value)
  clearScoreRetryTimers()
  scoreRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyScoreOuterLayout(hudLayout.value), ms))
  scheduleMinimapApply()
}

function onHudLayoutEvent(ev) {
  const m = ev?.detail?.minimap
  scheduleMinimapApply(m && typeof m === "object" ? normalizePercentLayout(m, HUD_DEF_MINIMAP) : null)
  const w = ev?.detail?.score
  hudLayout.value = w && typeof w === "object" ? normalizePercentLayout(w, HUD_DEF_SCORE) : readHudLayout()
  applyScoreOuterLayout(hudLayout.value)
}

function onHudScaleEvent(ev) {
  hudLayout.value = { ...hudLayout.value, scale: parseHudScale(ev?.detail) }
  applyScoreOuterLayout(hudLayout.value)
}

function onHudScaleStorage(ev) {
  if (
    ev
    && ev.key
    && ev.key !== HUD_SCALE_STORAGE_KEY
    && ev.key !== HUD_LAYOUT_STORAGE_KEY
    && ev.key !== MINIMAP_HIDDEN_STORAGE_KEY
  ) {
    return
  }
  if (ev && ev.key === MINIMAP_HIDDEN_STORAGE_KEY) {
    scheduleMinimapApply()
    return
  }
  hudLayout.value = readHudLayout()
  applyScoreOuterLayout(hudLayout.value)
  clearScoreRetryTimers()
  scoreRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyScoreOuterLayout(hudLayout.value), ms))
  scheduleMinimapApply()
}

function loadSfxPref() {
  try {
    const saved = window.localStorage?.getItem(SFX_STORAGE_KEY)
    if (saved === "0" || saved === "false" || saved === "off") return false
  } catch (_) {}
  return true
}

function saveSfxPref(enabled) {
  try {
    window.localStorage?.setItem(SFX_STORAGE_KEY, enabled ? "1" : "0")
  } catch (_) {}
}

function getSharedAudio() {
  if (typeof window === "undefined") return null
  const existing = window[SHARED_AUDIO_KEY]
  if (existing && existing.version === 1) {
    return existing
  }

  const bus = {
    version: 1,
    ctx: null,
    compressor: null,
    masterGain: null,
    activeVoices: 0,
    suspendTimer: null,
    maxVoices: SHARED_AUDIO_MAX_VOICES,
    autoSuspendMs: SHARED_AUDIO_AUTO_SUSPEND_MS,

    clearSuspendTimer() {
      if (this.suspendTimer !== null) {
        clearTimeout(this.suspendTimer)
        this.suspendTimer = null
      }
    },

    scheduleSuspend(delayMs = SHARED_AUDIO_AUTO_SUSPEND_MS) {
      this.clearSuspendTimer()
      if (!this.ctx || this.ctx.state === "closed") return
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null
        if (!this.ctx || this.ctx.state !== "running") return
        if (this.activeVoices > 0) {
          this.scheduleSuspend(1500)
          return
        }
        try {
          const res = this.ctx.suspend()
          if (res && typeof res.catch === "function") {
            res.catch(() => {})
          }
        } catch (_) {}
      }, delayMs)
    },

    ensure() {
      const Ctx = window.AudioContext || window.webkitAudioContext
      if (!Ctx) return null
      if (this.ctx && this.ctx.state === "closed") {
        this.ctx = null
        this.compressor = null
        this.masterGain = null
        this.activeVoices = 0
      }
      if (!this.ctx) {
        try {
          const ctx = new Ctx()
          const masterGain = ctx.createGain()
          masterGain.gain.setValueAtTime(0.85, ctx.currentTime)
          let compressor = null
          if (typeof ctx.createDynamicsCompressor === "function") {
            compressor = ctx.createDynamicsCompressor()
            compressor.threshold.setValueAtTime(-14, ctx.currentTime)
            compressor.knee.setValueAtTime(12, ctx.currentTime)
            compressor.ratio.setValueAtTime(6, ctx.currentTime)
            compressor.attack.setValueAtTime(0.003, ctx.currentTime)
            compressor.release.setValueAtTime(0.12, ctx.currentTime)
            masterGain.connect(compressor)
            compressor.connect(ctx.destination)
          } else {
            masterGain.connect(ctx.destination)
          }
          this.ctx = ctx
          this.masterGain = masterGain
          this.compressor = compressor
        } catch (_) {
          return null
        }
      }
      this.scheduleSuspend(SHARED_AUDIO_AUTO_SUSPEND_MS)
      return { ctx: this.ctx, input: this.masterGain }
    },

    playTone({ freqStart, freqEnd, durationSec, gainPeak, type = "sine", delaySec = 0, filterFreq = 0 }) {
      const audio = this.ensure()
      if (!audio || !audio.ctx || !audio.input || audio.ctx.state === "closed") return false
      if (this.activeVoices >= this.maxVoices) return false

      const { ctx, input } = audio
      const startVoice = () => {
        if (!this.ctx || this.ctx !== ctx || ctx.state !== "running") return
        if (this.activeVoices >= this.maxVoices) return
        try {
          const dur = Math.max(0.01, Number(durationSec) || 0.04)
          const delay = Math.max(0, Number(delaySec) || 0)
          const t0 = ctx.currentTime + delay
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          let filter = null

          osc.type = type
          const fStart = Math.max(20, Number(freqStart) || 440)
          const fEnd = freqEnd !== undefined && freqEnd !== null ? Math.max(20, Number(freqEnd)) : fStart
          osc.frequency.setValueAtTime(fStart, t0)
          if (fEnd !== fStart) {
            osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur)
          }

          const peak = Math.max(0.0001, Math.min(0.6, Number(gainPeak) || 0.04))
          gain.gain.setValueAtTime(0.0001, t0)
          gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.008, dur * 0.25))
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)

          if (filterFreq > 0 && typeof ctx.createBiquadFilter === "function") {
            filter = ctx.createBiquadFilter()
            filter.type = "lowpass"
            filter.frequency.setValueAtTime(filterFreq, t0)
            osc.connect(filter)
            filter.connect(gain)
          } else {
            osc.connect(gain)
          }
          gain.connect(input)

          this.activeVoices += 1
          let released = false
          let fallbackTimer = null
          const release = () => {
            if (released) return
            released = true
            if (fallbackTimer !== null) {
              clearTimeout(fallbackTimer)
              fallbackTimer = null
            }
            this.activeVoices = Math.max(0, this.activeVoices - 1)
            try { osc.disconnect() } catch (_) {}
            try { if (filter) filter.disconnect() } catch (_) {}
            try { gain.disconnect() } catch (_) {}
            this.scheduleSuspend(SHARED_AUDIO_AUTO_SUSPEND_MS)
          }

          osc.onended = release
          fallbackTimer = setTimeout(release, Math.ceil((delay + dur + 0.15) * 1000))
          osc.start(t0)
          osc.stop(t0 + dur + 0.012)
          this.scheduleSuspend(SHARED_AUDIO_AUTO_SUSPEND_MS)
        } catch (_) {}
      }

      if (ctx.state === "suspended") {
        try {
          const p = ctx.resume()
          if (p && typeof p.then === "function") {
            p.then(startVoice).catch(() => {})
          }
        } catch (_) {}
        return true
      }

      startVoice()
      return true
    },

    reset() {
      this.clearSuspendTimer()
      this.activeVoices = 0
      const ctx = this.ctx
      this.ctx = null
      this.compressor = null
      this.masterGain = null
      if (ctx && typeof ctx.close === "function" && ctx.state !== "closed") {
        try {
          const res = ctx.close()
          if (res && typeof res.catch === "function") {
            res.catch(() => {})
          }
        } catch (_) {}
      }
    },
  }

  window[SHARED_AUDIO_KEY] = bus
  return bus
}

function scheduleTone(bus, wave, freqStart, freqEnd, delaySec, dur, gainScale, filterFreq = 0) {
  bus.playTone({
    type: wave,
    freqStart,
    freqEnd,
    delaySec,
    durationSec: dur,
    gainPeak: Math.max(0.0001, SFX_MASTER_GAIN * gainScale),
    filterFreq,
  })
}

function playSfx(kind) {
  if (!ui.sfxEnabled) return
  const bus = getSharedAudio()
  if (!bus) return
  try {
    if (kind === "near_miss") {
      scheduleTone(bus, "sine", 880, 1320, 0, 0.07, 0.65)
      scheduleTone(bus, "triangle", 1760, 1180, 0, 0.055, 0.22)
    } else if (kind === "close_call" || kind === "thread_needle") {
      scheduleTone(bus, "sine", 988, 988, 0, 0.065, 0.68)
      scheduleTone(bus, "sine", 1480, 1480, 0.038, 0.075, 0.72)
    } else if (kind === "wrong_way") {
      scheduleTone(bus, "triangle", 740, 1110, 0, 0.065, 0.68)
      scheduleTone(bus, "sine", 1480, 1660, 0.045, 0.08, 0.72)
    } else if (kind === "speed_demon") {
      scheduleTone(bus, "sawtooth", 523, 1046, 0, 0.08, 0.42, 1800)
      scheduleTone(bus, "sine", 1318, 1568, 0.05, 0.09, 0.68)
    } else if (kind === "speed_trap" || kind === "tandem") {
      scheduleTone(bus, "triangle", 1046, 1046, 0, 0.048, 0.62)
      scheduleTone(bus, "triangle", 1318, 1318, 0.062, 0.058, 0.68)
    } else if (kind === "tier_up") {
      scheduleTone(bus, "triangle", 587, 587, 0, 0.085, 0.65)
      scheduleTone(bus, "triangle", 880, 880, 0.045, 0.09, 0.7)
      scheduleTone(bus, "sine", 1175, 1175, 0.09, 0.11, 0.75)
    } else if (kind === "new_pb") {
      // Celebratory rising arpeggio chime (4 voices max: C5 -> E5 -> G5 -> C6)
      scheduleTone(bus, "triangle", 523.25, 523.25, 0, 0.09, 0.62)
      scheduleTone(bus, "triangle", 659.25, 659.25, 0.055, 0.095, 0.68)
      scheduleTone(bus, "triangle", 783.99, 783.99, 0.11, 0.105, 0.72)
      scheduleTone(bus, "sine", 1046.5, 1046.5, 0.165, 0.16, 0.78)
    } else if (kind === "crash") {
      scheduleTone(bus, "sine", 135, 42, 0, 0.14, 1.0, 220)
    }
  } catch (_) {}
}

const radarStyleCache = new WeakMap()

function updateRadarBar(el, dist) {
  if (!el) return
  let cached = radarStyleCache.get(el)
  if (!cached) {
    cached = { bg: "", op: "", tf: "" }
    radarStyleCache.set(el, cached)
  }
  const d = Number(dist)
  if (!Number.isFinite(d) || d < 0 || d > 12) {
    if (cached.op !== "0") {
      el.style.opacity = "0"
      cached.op = "0"
    }
    const idleTf = "skewX(-12deg) scaleY(0.15)"
    if (cached.tf !== idleTf) {
      el.style.transform = idleTf
      cached.tf = idleTf
    }
    return
  }
  const proximity = clamp(1 - d / 12, 0.2, 1)
  const isDanger = d <= 4.5
  const bg = isDanger ? "#E11D48" : "#F59E0B"
  const op = (isDanger ? clamp(0.78 + proximity * 0.22, 0.78, 1) : clamp(0.42 + proximity * 0.43, 0.42, 0.85)).toFixed(3)
  const tf = `skewX(-12deg) scaleY(${proximity.toFixed(3)})`
  if (cached.bg !== bg) {
    el.style.backgroundColor = bg
    cached.bg = bg
  }
  if (cached.op !== op) {
    el.style.opacity = op
    cached.op = op
  }
  if (cached.tf !== tf) {
    el.style.transform = tf
    cached.tf = tf
  }
}

const CALLOUT_MAX_ITEMS = 3
const CALLOUT_TTL_MS = 2300
const RUN_SUMMARY_TTL_MS = 4200

const calloutTimers = new Map()
let nextCalloutId = 1
let runSummaryTimer = null
let lastRunSummarySeq = 0
let hasReceivedFirstUpdate = false
let initTimer = null
let lastEventKey = null
let lastServerZoneId = ""

// Plain non-reactive animation state (60 Hz normal / 20 Hz lightHudMode, zero per-frame Vue overhead)
const RAF_INTERVAL_NORMAL_MS = 16
const RAF_INTERVAL_LIGHT_MS = 50
let rafId = 0
let lastFrameTs = 0
let isLightHudMode = false

let targetScore = 0
let displayedScore = 0
let lastRenderedScore = -1

let targetBestScore = 0
let displayedBestScore = 0
let lastRenderedBest = -1

let lastMultiplier = 1.0
let hasInitializedMult = false

let comboRatio = 0
let comboTarget = 0
let comboDuration = 5.0
let comboRefilling = false
let isHudPaused = false
let lastRenderedCombo = -1

// Razor-thin tier progress hairline + crossing sweep animation (144fps+ GPU)
let tierProgressTarget = 0
let tierProgressAnim = 0
let lastRenderedTierProgress = -1
let tierSweepActive = false
let tierSweepElapsed = 0
const TIER_SWEEP_DUR = 0.46

// Shortest-arc continuous compass rotation so ±180° crossing never spins backward
const compassDisplayDeg = ref(0)
let hasCompassAngle = false
let lastRawCompassDeg = 0

// Reactive min-speed hint flag (only flips when threshold/state actually changes)
const showMinSpeedHint = ref(false)

// GPU spring micro-punch states (scale3d, zero layout shift)
let scoreScale = 1.0
let scoreScaleVel = 0.0
let scoreSpringActive = false

let multScale = 1.0
let multScaleVel = 0.0
let multSpringActive = false

const state = reactive({
  active: true,
  simPaused: false,
  multiplier: 1.0,
  speedKmh: 0,
  minScoreSpeedKmh: 80,
  nearMisses: 0,
  closeCalls: 0,
  isWrongWay: false,
  isSpeedDemon: false,
  trafficActive: false,
  trafficCount: 0,
  configuredTrafficCount: 12,
  trafficSpeedKmh: 110,
  presetId: "nohesi_classic",
  starterVehicleEnabled: true,
  starterVehicleModel: "etkc",
  spawnSlot: 0,
  spawnZones: [],
  activeSpawnZoneId: "default",
  isMultiplayer: false,
  isAdmin: true,
  isHost: true,
  lastEvent: null,
  leaderboard: [],
  rivalDelta: null,
  tandem: {
    active: false,
    partnerName: "",
    distanceM: 0,
  },
  duel: {
    active: false,
    remainingSec: 0,
    leaderName: "",
    leaderScore: 0,
  },
  mirror: {
    enabled: true,
    mode: "triple",
  },
  nextSpeedTrap: null,
  nearestFriend: null,
  runSummary: null,
  perf: {
    fps: 0,
    boostTier: 0,
    adaptiveFpsEnabled: true,
    targetFps: 70,
    localMaxTraffic: 0,
    forceSimpleTraffic: false,
    lightHudMode: false,
    hasBackup: false,
  },
  statusMessage: "",
})

const ui = reactive({
  drawer: null,
  selectedSpawnId: "default",
  spawnMenuOpen: false,
  newSpawnName: "",
  sfxEnabled: loadSfxPref(),
})

const calloutFeed = reactive([])

const runSummaryCard = reactive({
  visible: false,
  score: 0,
  maxMult: 1.0,
  nearMisses: 0,
  maxSpeedKmh: 0,
  durationSec: 0,
  isNewPB: false,
})

const presets = [
  { id: "chill_cruise", label: "Chill" },
  { id: "nohesi_classic", label: "Classic" },
  { id: "insane_traffic", label: "Insano" },
  { id: "wrong_way_chaos", label: "Chaos" },
]

const trafficCaps = [
  { val: 0, label: "Auto" },
  { val: 6, label: "6" },
  { val: 8, label: "8" },
  { val: 12, label: "12" },
]

const topLeaderboard = computed(() => state.leaderboard.slice(0, 5))

const isRoomLocked = computed(() => Boolean(state.isMultiplayer && !state.isAdmin))

const selectedHudSpawnName = computed(() => {
  const found = state.spawnZones.find((z) => z.id === ui.selectedSpawnId)
  if (found && found.name) return found.name
  if (state.spawnZones.length > 0 && state.spawnZones[0].name) return state.spawnZones[0].name
  return "Padrão"
})

function selectHudSpawn(id) {
  ui.selectedSpawnId = id || "default"
  ui.spawnMenuOpen = false
}

function cycleHudSpawn(delta) {
  const list = state.spawnZones
  if (!list || list.length <= 1) return
  const curIdx = Math.max(0, list.findIndex((z) => z.id === ui.selectedSpawnId))
  const nextIdx = (curIdx + delta + list.length) % list.length
  ui.selectedSpawnId = list[nextIdx].id || "default"
}

const multTierClass = computed(() => {
  const m = Number(state.multiplier) || 1.0
  if (m >= 10.0) return "tier-max"
  if (m >= 5.0) return "tier-crimson"
  if (m >= 2.0) return "tier-white"
  return "tier-base"
})

const nextTierLabel = computed(() => {
  const m = Number(state.multiplier) || 1.0
  if (m >= 10.0) return "×10.0 MAX"
  if (m >= 5.0) return "×10.0"
  if (m >= 2.0) return "×5.0"
  return "×2.0"
})

const mirrorModeLabel = computed(() => {
  const mode = state.mirror.mode
  if (mode === "off") return "Espelho OFF"
  if (mode === "center") return "Central"
  return "3 Espelhos"
})

const showSpeedTrapAlert = computed(() => {
  const trap = state.nextSpeedTrap
  return !!(trap && trap.name && Number.isFinite(trap.distM) && trap.distM <= 450)
})

function computeTierProgress(mult) {
  const m = Number.isFinite(mult) ? mult : 1.0
  if (m >= 10.0) return 1.0
  if (m >= 5.0) return clamp((m - 5.0) / 5.0, 0, 1)
  if (m >= 2.0) return clamp((m - 2.0) / 3.0, 0, 1)
  return clamp((m - 1.0) / 1.0, 0, 1)
}

function getTierIndex(mult) {
  const m = Number.isFinite(mult) ? mult : 1.0
  if (m >= 10.0) return 3
  if (m >= 5.0) return 2
  if (m >= 2.0) return 1
  return 0
}

function clamp(val, minVal, maxVal) {
  if (!Number.isFinite(val)) return minVal
  if (val < minVal) return minVal
  if (val > maxVal) return maxVal
  return val
}

function formatNumber(num) {
  const n = Math.floor(Number(num) || 0)
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function formatMult(m, showMaxLabel = false) {
  let val = Number(m)
  if (!Number.isFinite(val) || val < 1) val = 1.0
  if (showMaxLabel && val >= 10.0) return "×10 MAX"
  return "×" + val.toFixed(1)
}

function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0))
  const mins = Math.floor(s / 60)
  const rem = s % 60
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`
}

function toggleSfx() {
  ui.sfxEnabled = !ui.sfxEnabled
  saveSfxPref(ui.sfxEnabled)
  if (ui.sfxEnabled) {
    playSfx("near_miss")
  }
}

function cycleMirror() {
  const cur = state.mirror.mode
  const next = cur === "triple" ? "center" : cur === "center" ? "off" : "triple"
  state.mirror.mode = next
  state.mirror.enabled = next !== "off"
  const lua =
    'if extensions.nohesi_mirror and type(extensions.nohesi_mirror.cycleMode) == "function" then extensions.nohesi_mirror.cycleMode() elseif extensions.nohesi_mirror and type(extensions.nohesi_mirror.toggle) == "function" then extensions.nohesi_mirror.toggle() end'
  if (typeof api?.engineLua === "function") {
    api.engineLua(lua)
  } else if (typeof window !== "undefined" && typeof window.bngApi?.engineLua === "function") {
    window.bngApi.engineLua(lua)
  }
}

function serializeLuaStr(str) {
  const s = String(str ?? "")
  if (typeof api?.serializeToLua === "function") {
    return api.serializeToLua(s)
  }
  const escaped = s
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\x00-\x1f\x7f]/g, ch => "\\" + String(ch.charCodeAt(0)).padStart(3, "0"))
  return `"${escaped}"`
}

function normalizeList(raw) {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === "object") return Object.values(raw)
  return []
}

function setTyping(active) {
  if (typeof api?.engineLua !== "function") return
  api.engineLua(`if setCEFTyping then setCEFTyping(${active ? "true" : "false"}) end`)
}

function callMainMethod(methodName, serializedArgs = "") {
  if (typeof api?.engineLua !== "function") return
  const fnKey = serializeLuaStr(methodName)
  api.engineLua(
    `if type(extensions) == "table" and type(extensions.nohesi_main) == "table" and type(extensions.nohesi_main[${fnKey}]) == "function" then extensions.nohesi_main[${fnKey}](${serializedArgs}) end`
  )
}

function onSpawnInputEscape(event) {
  event?.target?.blur?.()
  setTyping(false)
}

function onSpawnInputEnter(event) {
  saveCurrentSpawn()
  event?.target?.blur?.()
  setTyping(false)
}

function onOutsideClick(event) {
  if (!ui.spawnMenuOpen) return
  if (spawnPickerRef.value && spawnPickerRef.value.contains(event?.target)) return
  ui.spawnMenuOpen = false
}

function dismissCallout(id) {
  const t = calloutTimers.get(id)
  if (t) {
    clearTimeout(t)
    calloutTimers.delete(id)
  }
  const idx = calloutFeed.findIndex((item) => item.id === id)
  if (idx !== -1) {
    calloutFeed.splice(idx, 1)
  }
}

function pushCallout(ev) {
  if (!ev || !ev.label) return
  const id = nextCalloutId++
  const entry = {
    id,
    kind: String(ev.kind || "info"),
    label: String(ev.label),
    points: Math.floor(Number(ev.points) || 0),
  }
  while (calloutFeed.length >= CALLOUT_MAX_ITEMS) {
    const oldest = calloutFeed.shift()
    if (oldest) {
      const oldTimer = calloutTimers.get(oldest.id)
      if (oldTimer) {
        clearTimeout(oldTimer)
        calloutTimers.delete(oldest.id)
      }
    }
  }
  calloutFeed.push(entry)
  const timer = setTimeout(() => {
    dismissCallout(id)
  }, CALLOUT_TTL_MS)
  calloutTimers.set(id, timer)
}

function hideRunSummary() {
  if (runSummaryTimer) {
    clearTimeout(runSummaryTimer)
    runSummaryTimer = null
  }
  if (runSummaryCard.visible) {
    runSummaryCard.visible = false
  }
}

function showRunSummary(summary) {
  if (!summary || typeof summary !== "object") return
  const score = Math.floor(Number(summary.score) || 0)
  if (score < 3000) return
  runSummaryCard.score = score
  runSummaryCard.maxMult = Number.isFinite(Number(summary.maxMult)) ? Number(summary.maxMult) : 1.0
  runSummaryCard.nearMisses = Math.max(0, Math.floor(Number(summary.nearMisses) || 0))
  runSummaryCard.maxSpeedKmh = Math.max(0, Math.floor(Number(summary.maxSpeedKmh) || 0))
  runSummaryCard.durationSec = Math.max(1, Math.floor(Number(summary.durationSec) || 1))
  runSummaryCard.isNewPB = !!summary.isNewPB
  runSummaryCard.visible = true
  if (runSummaryTimer) clearTimeout(runSummaryTimer)
  runSummaryTimer = setTimeout(() => {
    runSummaryCard.visible = false
    runSummaryTimer = null
  }, RUN_SUMMARY_TTL_MS)
}

function toggleDrawer(name) {
  if (ui.drawer === "menu") setTyping(false)
  ui.spawnMenuOpen = false
  ui.drawer = ui.drawer === name ? null : name
}

function openHub() {
  setTyping(false)
  if (typeof api?.engineLua !== "function") return
  api.engineLua(
    `if type(extensions) == "table" and type(extensions.nohesi_os) == "table" and type(extensions.nohesi_os.openHub) == "function" then extensions.nohesi_os.openHub() end`
  )
}

function applyPreset(presetId) {
  if (isRoomLocked.value) return
  callMainMethod("applyPreset", serializeLuaStr(presetId))
}

function adjustTrafficCount(delta) {
  if (isRoomLocked.value) return
  callMainMethod("adjustTrafficCount", String(parseInt(delta, 10) || 0))
}

function adjustTrafficSpeed(delta) {
  if (isRoomLocked.value) return
  callMainMethod("adjustTrafficSpeed", String(parseInt(delta, 10) || 0))
}

function spawnTraffic() {
  if (isRoomLocked.value) return
  callMainMethod("spawnTraffic")
}

function clearTraffic() {
  if (isRoomLocked.value) return
  callMainMethod("clearTraffic")
}

function resetRun() {
  callMainMethod("resetRun")
}

function teleportToSpawn() {
  const id = ui.selectedSpawnId || state.activeSpawnZoneId || "default"
  callMainMethod("teleportToSpawn", serializeLuaStr(id))
}

function saveCurrentSpawn() {
  if (isRoomLocked.value) return
  const name = String(ui.newSpawnName || "").trim()
  if (!name) return
  callMainMethod("saveCurrentSpawn", serializeLuaStr(name))
  ui.newSpawnName = ""
}

function respawnStarterCar() {
  callMainMethod("respawnStarterCar")
}

function toggleAdaptiveFps() {
  callMainMethod("toggleAdaptiveFps")
}

function setLocalTrafficCap(capVal) {
  if (isRoomLocked.value) return
  callMainMethod("setLocalTrafficCap", String(parseInt(capVal, 10) || 0))
}

function restoreOriginalGraphics() {
  callMainMethod("restoreOriginalGraphics")
}

// Throttled rAF loop (60 Hz normal / 20 Hz in lightHudMode, zero Vue reactivity cost per frame)
function renderHudFrame(now) {
  const ts = typeof now === "number" && Number.isFinite(now) ? now : performance.now()
  if (lastFrameTs > 0) {
    const minInterval = isLightHudMode ? RAF_INTERVAL_LIGHT_MS : RAF_INTERVAL_NORMAL_MS
    if (ts - lastFrameTs < minInterval - 0.5) {
      rafId = requestAnimationFrame(renderHudFrame)
      return
    }
  }
  const dt = lastFrameTs > 0 ? Math.min(0.1, Math.max(0, (ts - lastFrameTs) / 1000)) : 0.016
  lastFrameTs = ts

  // 1. Silky Rolling Score Counter (exponential ease k=16)
  const scoreDiff = targetScore - displayedScore
  if (Math.abs(scoreDiff) <= 0.5) {
    displayedScore = targetScore
  } else {
    displayedScore += scoreDiff * (1 - Math.exp(-16 * dt))
  }
  const intScore = Math.round(displayedScore)
  if (intScore !== lastRenderedScore) {
    lastRenderedScore = intScore
    if (scoreNumRef.value) scoreNumRef.value.textContent = formatNumber(intScore)
  }

  // Rolling PB counter in lockstep when beating Best Score
  const bestDiff = targetBestScore - displayedBestScore
  if (Math.abs(bestDiff) <= 0.5) {
    displayedBestScore = targetBestScore
  } else {
    displayedBestScore += bestDiff * (1 - Math.exp(-16 * dt))
  }
  const intBest = Math.round(displayedBestScore)
  if (intBest !== lastRenderedBest) {
    lastRenderedBest = intBest
    if (bestScoreRef.value) bestScoreRef.value.textContent = formatNumber(intBest)
  }

  // 2. True 144–240 FPS Continuous Combo Decay Bar (GPU scaleX, zero width mutation)
  if (!isHudPaused) {
    if (comboRefilling) {
      comboRatio += (comboTarget - comboRatio) * (1 - Math.exp(-26 * dt))
      if (Math.abs(comboTarget - comboRatio) < 0.004) {
        comboRatio = comboTarget
        comboRefilling = false
      }
    } else if (comboRatio > 0) {
      comboRatio = Math.max(0, comboRatio - dt / Math.max(0.5, comboDuration))
    }
  }
  const clampedCombo = clamp(comboRatio, 0, 1)
  if (comboFillRef.value && (Math.abs(clampedCombo - lastRenderedCombo) > 0.0002 || (clampedCombo === 0 && lastRenderedCombo !== 0))) {
    comboFillRef.value.style.transform = `scale3d(${clampedCombo.toFixed(4)}, 1, 1)`
    lastRenderedCombo = clampedCombo
  }

  // 3. GPU Impact Spring Micro-Punch on Score (scale3d, zero layout shift)
  if (scoreSpringActive && scoreNumRef.value) {
    const steps = Math.min(6, Math.max(1, Math.ceil(dt / 0.016)))
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      const accel = -420.0 * (scoreScale - 1.0) - 24.0 * scoreScaleVel
      scoreScaleVel += accel * h
      scoreScale += scoreScaleVel * h
    }
    scoreScale = clamp(scoreScale, 0.97, 1.14)
    if (Math.abs(scoreScale - 1.0) < 0.0004 && Math.abs(scoreScaleVel) < 0.005) {
      scoreScale = 1.0
      scoreScaleVel = 0.0
      scoreSpringActive = false
      scoreNumRef.value.style.transform = "scale3d(1, 1, 1)"
    } else {
      const sc = scoreScale.toFixed(4)
      scoreNumRef.value.style.transform = `scale3d(${sc}, ${sc}, 1)`
    }
  }

  // 4. GPU Impact Spring Micro-Punch on Multiplier Badge (preserves skewX(-12deg))
  if (multSpringActive && multTagRef.value) {
    const steps = Math.min(6, Math.max(1, Math.ceil(dt / 0.016)))
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      const accel = -380.0 * (multScale - 1.0) - 20.0 * multScaleVel
      multScaleVel += accel * h
      multScale += multScaleVel * h
    }
    multScale = clamp(multScale, 0.95, 1.24)
    if (Math.abs(multScale - 1.0) < 0.0004 && Math.abs(multScaleVel) < 0.005) {
      multScale = 1.0
      multScaleVel = 0.0
      multSpringActive = false
      multTagRef.value.style.transform = "skewX(-12deg) scale3d(1, 1, 1)"
    } else {
      const ms = multScale.toFixed(4)
      multTagRef.value.style.transform = `skewX(-12deg) scale3d(${ms}, ${ms}, 1)`
    }
  }

  // 5. Razor-Thin 2px Multiplier Tier Progress Hairline & GPU Crossing Sweep
  const tierDiff = tierProgressTarget - tierProgressAnim
  if (Math.abs(tierDiff) <= 0.001) {
    tierProgressAnim = tierProgressTarget
  } else {
    tierProgressAnim += tierDiff * (1 - Math.exp(-18 * dt))
  }
  const clampedTier = clamp(tierProgressAnim, 0, 1)
  if (tierFillRef.value && (Math.abs(clampedTier - lastRenderedTierProgress) > 0.0004 || (clampedTier === 0 && lastRenderedTierProgress !== 0))) {
    tierFillRef.value.style.transform = `scale3d(${clampedTier.toFixed(4)}, 1, 1)`
    lastRenderedTierProgress = clampedTier
  }

  if (tierSweepActive && tierSweepRef.value) {
    tierSweepElapsed += dt
    const p = clamp(tierSweepElapsed / TIER_SWEEP_DUR, 0, 1)
    const eased = 1 - Math.pow(1 - p, 2)
    const tx = -110 + eased * 240
    const alpha = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75
    tierSweepRef.value.style.opacity = clamp(alpha, 0, 1).toFixed(3)
    tierSweepRef.value.style.transform = `translate3d(${tx.toFixed(1)}%, 0, 0)`
    if (p >= 1) {
      tierSweepActive = false
      tierSweepRef.value.style.opacity = "0"
    }
  }

  rafId = requestAnimationFrame(renderHudFrame)
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return

  const isActive = data.active !== false
  const isSimPaused = !!data.simPaused
  state.active = isActive
  state.simPaused = isSimPaused
  isHudPaused = !isActive || isSimPaused

  // Score rolling target + instant snap on reset/crash + GPU micro-punch on gain
  const nextScore = Math.max(0, Math.floor(Number(data.score) || 0))
  if (nextScore > 0 && runSummaryCard.visible) {
    hideRunSummary()
  }
  if (nextScore === 0 || nextScore < targetScore) {
    targetScore = nextScore
    displayedScore = nextScore
    scoreScale = 1.0
    scoreScaleVel = 0.0
    scoreSpringActive = false
    if (scoreNumRef.value) scoreNumRef.value.style.transform = "scale3d(1, 1, 1)"
  } else if (nextScore > targetScore) {
    const delta = nextScore - targetScore
    targetScore = nextScore
    if (delta >= 220) {
      scoreScale = Math.max(scoreScale, 1.085)
      scoreScaleVel = Math.max(scoreScaleVel, 0.25)
      scoreSpringActive = true
    } else if (delta >= 35) {
      scoreScale = Math.max(scoreScale, 1.036)
      scoreSpringActive = true
    } else if (!scoreSpringActive) {
      scoreScale = 1.016
      scoreSpringActive = true
    }
  }

  // Best score rolling target (instant snap if reset/lower)
  const nextBest = Math.max(0, Math.floor(Number(data.bestScore) || 0))
  if (nextBest < targetBestScore || displayedBestScore === 0) {
    targetBestScore = nextBest
    displayedBestScore = nextBest
  } else {
    targetBestScore = nextBest
  }

  // Multiplier badge + GPU spring punch + tier hairline sweep + tier_up SFX at x5.0 / x10.0
  const nextMult = Number.isFinite(Number(data.multiplier)) ? Number(data.multiplier) : 1.0
  const prevTier = getTierIndex(lastMultiplier)
  const nextTier = getTierIndex(nextMult)
  let playedTierUp = false
  if (hasInitializedMult && nextMult > lastMultiplier + 0.04) {
    multScale = Math.max(multScale, 1.16)
    multScaleVel = Math.max(multScaleVel, 0.35)
    multSpringActive = true
    if (nextTier > prevTier) {
      tierSweepActive = true
      tierSweepElapsed = 0
      tierProgressAnim = 0
    }
    if ((lastMultiplier < 5.0 && nextMult >= 5.0) || (lastMultiplier < 10.0 && nextMult >= 10.0)) {
      playSfx("tier_up")
      playedTierUp = true
    }
  } else if (nextTier < prevTier) {
    tierProgressAnim = computeTierProgress(nextMult)
  }
  tierProgressTarget = computeTierProgress(nextMult)
  hasInitializedMult = true
  lastMultiplier = nextMult
  state.multiplier = nextMult

  // Blind-Spot Proximity Radar (direct GPU DOM updates, zero Vue reactivity churn)
  if (!isActive) {
    updateRadarBar(radarLeftRef.value, -1)
    updateRadarBar(radarRightRef.value, -1)
  } else if (data.blindSpot && typeof data.blindSpot === "object") {
    updateRadarBar(radarLeftRef.value, data.blindSpot.leftDist)
    updateRadarBar(radarRightRef.value, data.blindSpot.rightDist)
  }

  // Continuous 144fps+ combo decay bar resync (zero visual stutter)
  const incomingDuration = Math.max(0.5, Number(data.comboDuration) || 5.0)
  comboDuration = incomingDuration

  const rawRatio = Number(data.comboRatio)
  const rawTimer = Number(data.comboTimer)
  let incomingRatio = 0
  if (Number.isFinite(rawRatio)) {
    incomingRatio = clamp(rawRatio, 0, 1)
  } else if (Number.isFinite(rawTimer) && incomingDuration > 0) {
    incomingRatio = clamp(rawTimer / incomingDuration, 0, 1)
  } else {
    incomingRatio = clamp((Number(data.comboPct) || 0) / 100, 0, 1)
  }

  if (incomingRatio <= 0.001) {
    comboRatio = 0
    comboTarget = 0
    comboRefilling = false
  } else if (incomingRatio > comboRatio + 0.03) {
    comboTarget = incomingRatio
    comboRefilling = true
  } else if (!comboRefilling) {
    // Gentle drift correction toward Lua's authoritative timer without visible jumps
    comboRatio = clamp(comboRatio + (incomingRatio - comboRatio) * 0.35, 0, 1)
  } else {
    comboTarget = incomingRatio
  }

  const nextSpeedKmh = Math.floor(Number(data.speedKmh) || 0)
  const nextMinSpeedKmh = Math.floor(Number(data.minScoreSpeedKmh) || 80)
  state.speedKmh = nextSpeedKmh
  state.minScoreSpeedKmh = nextMinSpeedKmh
  const shouldHintMinSpeed = isActive && nextScore === 0 && nextSpeedKmh < nextMinSpeedKmh
  if (showMinSpeedHint.value !== shouldHintMinSpeed) {
    showMinSpeedHint.value = shouldHintMinSpeed
  }
  state.nearMisses = Math.floor(Number(data.nearMisses) || 0)
  state.closeCalls = Math.floor(Number(data.closeCalls) || 0)
  state.isWrongWay = !!data.isWrongWay
  state.isSpeedDemon = !!data.isSpeedDemon
  state.trafficActive = !!data.trafficActive
  state.trafficCount = Math.floor(Number(data.trafficCount) || 0)
  state.configuredTrafficCount = Math.floor(Number(data.configuredTrafficCount) || 12)
  state.trafficSpeedKmh = Math.floor(Number(data.trafficSpeedKmh) || 110)
  state.presetId = data.presetId || "nohesi_classic"
  state.starterVehicleEnabled = data.starterVehicleEnabled !== false
  state.starterVehicleModel = data.starterVehicleModel || "etkc"
  state.spawnSlot = Math.floor(Number(data.spawnSlot) || 0)
  state.activeSpawnZoneId = data.activeSpawnZoneId || "default"
  state.isMultiplayer = !!data.isMultiplayer
  if (state.isMultiplayer) {
    if (data.isAdmin !== undefined) {
      state.isAdmin = Boolean(data.isAdmin)
    } else if (data.isHost !== undefined) {
      state.isAdmin = Boolean(data.isHost)
    } else {
      state.isAdmin = false
    }
    state.isHost = data.isHost !== undefined ? Boolean(data.isHost) : state.isAdmin
  } else {
    state.isAdmin = true
    state.isHost = true
  }
  state.statusMessage = data.statusMessage || ""

  if (data.spawnZones !== undefined) {
    state.spawnZones = normalizeList(data.spawnZones)
  }

  if (state.activeSpawnZoneId && state.activeSpawnZoneId !== lastServerZoneId) {
    lastServerZoneId = state.activeSpawnZoneId
    ui.selectedSpawnId = state.activeSpawnZoneId
  }

  if (data.leaderboard !== undefined) {
    state.leaderboard = normalizeList(data.leaderboard)
  }

  state.rivalDelta = data.rivalDelta && typeof data.rivalDelta === "object" && data.rivalDelta.targetName
    ? data.rivalDelta
    : null

  if (data.tandem && typeof data.tandem === "object") {
    state.tandem.active = !!data.tandem.active
    state.tandem.partnerName = String(data.tandem.partnerName || "")
    state.tandem.distanceM = Math.max(0, Math.round(Number(data.tandem.distanceM) || 0))
  } else {
    state.tandem.active = false
  }

  if (data.duel && typeof data.duel === "object") {
    state.duel.active = !!data.duel.active
    state.duel.remainingSec = Math.max(0, Math.floor(Number(data.duel.remainingSec) || 0))
    state.duel.leaderName = String(data.duel.leaderName || "")
    state.duel.leaderScore = Math.max(0, Math.floor(Number(data.duel.leaderScore) || 0))
  } else {
    state.duel.active = false
  }

  if (data.mirror && typeof data.mirror === "object") {
    const rawMode = typeof data.mirror.mode === "string" ? data.mirror.mode : ""
    if (rawMode === "triple" || rawMode === "center" || rawMode === "off") {
      state.mirror.mode = rawMode
      state.mirror.enabled = rawMode !== "off"
    } else if (data.mirror.enabled !== undefined) {
      const en = data.mirror.enabled !== false
      state.mirror.enabled = en
      if (!en) state.mirror.mode = "off"
      else if (state.mirror.mode === "off") state.mirror.mode = "triple"
    }
  }

  // Next Speed Trap Ahead (distM <= 450 displayed by HUD)
  if (data.nextSpeedTrap && typeof data.nextSpeedTrap === "object" && data.nextSpeedTrap.name) {
    state.nextSpeedTrap = {
      id: String(data.nextSpeedTrap.id || ""),
      name: String(data.nextSpeedTrap.name),
      distM: Math.max(0, Math.round(Number(data.nextSpeedTrap.distM) || 0)),
      recordKmh: Math.max(0, Math.round(Number(data.nextSpeedTrap.recordKmh) || 0)),
      recordHolder: String(data.nextSpeedTrap.recordHolder || ""),
    }
  } else {
    state.nextSpeedTrap = null
  }

  // Convoy Compass (nearest multiplayer friend with shortest-arc smooth angle & dirty-checked mutations)
  if (data.nearestFriend && typeof data.nearestFriend === "object" && data.nearestFriend.name) {
    const rawAng = Number.isFinite(Number(data.nearestFriend.relAngleDeg))
      ? Number(data.nearestFriend.relAngleDeg)
      : 0
    if (!hasCompassAngle) {
      hasCompassAngle = true
      lastRawCompassDeg = rawAng
      compassDisplayDeg.value = rawAng
    } else {
      const delta = ((((rawAng - lastRawCompassDeg) % 360) + 540) % 360) - 180
      if (Math.abs(delta) > 0.25) {
        lastRawCompassDeg = rawAng
        compassDisplayDeg.value += delta
      }
    }
    const nextName = String(data.nearestFriend.name)
    const nextDistM = Math.max(0, Math.round(Number(data.nearestFriend.distM) || 0))
    const nextDirLabel = String(data.nearestFriend.dirLabel || "")
    const cur = state.nearestFriend
    if (!cur) {
      state.nearestFriend = {
        name: nextName,
        distM: nextDistM,
        relAngleDeg: rawAng,
        dirLabel: nextDirLabel,
      }
    } else {
      if (cur.name !== nextName) cur.name = nextName
      if (cur.distM !== nextDistM) cur.distM = nextDistM
      if (Math.abs(cur.relAngleDeg - rawAng) > 0.25) cur.relAngleDeg = rawAng
      if (cur.dirLabel !== nextDirLabel) cur.dirLabel = nextDirLabel
    }
  } else {
    if (state.nearestFriend !== null) state.nearestFriend = null
    hasCompassAngle = false
  }

  // Crash Run Summary (deduplicated by runSummary.seq; ignore stale summary on first mount)
  if (data.runSummary && typeof data.runSummary === "object") {
    const seq = Math.floor(Number(data.runSummary.seq) || 0)
    state.runSummary = data.runSummary
    if (seq > 0 && seq !== lastRunSummarySeq) {
      lastRunSummarySeq = seq
      if (hasReceivedFirstUpdate && nextScore === 0) {
        showRunSummary(data.runSummary)
      }
    }
  } else {
    state.runSummary = null
  }

  if (data.perf && typeof data.perf === "object") {
    state.perf.fps = Math.floor(Number(data.perf.fps) || 0)
    state.perf.boostTier = Math.floor(Number(data.perf.boostTier) || 0)
    state.perf.adaptiveFpsEnabled = data.perf.adaptiveFpsEnabled !== false
    state.perf.targetFps = Math.floor(Number(data.perf.targetFps) || 70)
    state.perf.localMaxTraffic = Math.floor(Number(data.perf.localMaxTraffic) || 0)
    state.perf.forceSimpleTraffic = !!data.perf.forceSimpleTraffic
    const nextLightHud = !!data.perf.lightHudMode
    state.perf.lightHudMode = nextLightHud
    isLightHudMode = nextLightHud
    state.perf.hasBackup = !!data.perf.hasBackup
  } else if (data.lightHudMode !== undefined) {
    isLightHudMode = !!data.lightHudMode
  }

  if (data.lastEvent && typeof data.lastEvent === "object") {
    const evKey = typeof data.lastEvent.seq === "number"
      ? `seq:${data.lastEvent.seq}`
      : typeof data.lastEvent.ts === "number" ? `ts:${data.lastEvent.ts}` : null
    if (evKey !== null && evKey !== lastEventKey) {
      lastEventKey = evKey
      state.lastEvent = data.lastEvent
      pushCallout(data.lastEvent)
      const evKind = String(data.lastEvent.kind || "")
      if (evKind === "new_pb") {
        playSfx("new_pb")
      } else if (evKind === "crash") {
        playSfx("crash")
      } else if (
        !playedTierUp &&
        (evKind === "near_miss" ||
          evKind === "close_call" ||
          evKind === "thread_needle" ||
          evKind === "wrong_way" ||
          evKind === "speed_demon" ||
          evKind === "speed_trap" ||
          evKind === "tandem")
      ) {
        playSfx(evKind)
      }
    }
  }

  hasReceivedFirstUpdate = true
}

onMounted(() => {
  hudLayout.value = readHudLayout()
  applyScoreOuterLayout(hudLayout.value)
  clearScoreRetryTimers()
  scoreRetryTimers = [150, 600, 1500].map(ms => setTimeout(() => applyScoreOuterLayout(hudLayout.value), ms))
  scheduleMinimapApply()
  events.on("NoHesiUpdate", onNoHesiUpdate)
  events.on("UiAppsChanged", onUiAppsChanged)
  events.on("UiAppLayoutsChanged", onUiAppsChanged)
  window.addEventListener("click", onOutsideClick)
  window.addEventListener("nohesi-hud-layout", onHudLayoutEvent)
  window.addEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.addEventListener("nohesi-minimap-visibility", onMinimapVisibilityEvent)
  window.addEventListener("storage", onHudScaleStorage)
  window.addEventListener("resize", onWindowResize)
  lastFrameTs = 0
  rafId = requestAnimationFrame(renderHudFrame)
  initTimer = setTimeout(() => {
    callMainMethod("requestState")
  }, 150)
})

onUnmounted(() => {
  events.off("NoHesiUpdate", onNoHesiUpdate)
  events.off("UiAppsChanged", onUiAppsChanged)
  events.off("UiAppLayoutsChanged", onUiAppsChanged)
  window.removeEventListener("click", onOutsideClick)
  clearScoreRetryTimers()
  disconnectScoreObserver()
  disconnectMinimapObserver()
  if (minimapResizeTimer !== null) {
    clearTimeout(minimapResizeTimer)
    minimapResizeTimer = null
  }
  if (windowResizeTimer !== null) {
    clearTimeout(windowResizeTimer)
    windowResizeTimer = null
  }
  window.removeEventListener("nohesi-hud-layout", onHudLayoutEvent)
  window.removeEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.removeEventListener("nohesi-minimap-visibility", onMinimapVisibilityEvent)
  window.removeEventListener("storage", onHudScaleStorage)
  window.removeEventListener("resize", onWindowResize)
  cachedScoreHost = null
  cachedMinimapHost = null
  hasInitializedMult = false
  hasReceivedFirstUpdate = false
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  setTyping(false)
  for (const timer of calloutTimers.values()) {
    clearTimeout(timer)
  }
  calloutTimers.clear()
  if (runSummaryTimer) {
    clearTimeout(runSummaryTimer)
    runSummaryTimer = null
  }
  if (initTimer) clearTimeout(initTimer)
  clearMinimapRetry()
  const sharedAudio = typeof window !== "undefined" ? window[SHARED_AUDIO_KEY] : null
  if (sharedAudio && typeof sharedAudio.scheduleSuspend === "function") {
    sharedAudio.scheduleSuspend()
  }
})
</script>

<style scoped>
.nhp-root {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  color: #FFFFFF;
  user-select: none;
  background: transparent;
  pointer-events: none;
  overflow: visible;
}

/* Frameless Floating Assetto Corsa NoHesi Stage (ZERO dark box container) */
.nhp-stage {
  position: relative;
  width: 100%;
  max-width: 440px;
  padding: 2px 0 4px 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  background: transparent;
  border: 0;
  pointer-events: auto;
  flex-shrink: 0;
}

/* Tight Hugging Floating Hero Cluster */
.nhp-hero-cluster {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  max-width: 100%;
  box-sizing: border-box;
  background: transparent;
}

/* Flanking Blind-Spot Proximity Radar Bars (5x44px skewed, pure GPU opacity + scaleY) */
.nhp-radar-bar {
  position: absolute;
  top: 50%;
  width: 5px;
  height: 44px;
  margin-top: -22px;
  border-radius: 1px;
  background-color: #F59E0B;
  opacity: 0;
  transform-origin: center center;
  transform: skewX(-12deg) scaleY(0.15);
  will-change: opacity, transform;
  transition: opacity 0.12s ease-out, transform 0.1s ease-out, background-color 0.1s ease;
  pointer-events: none;
}

.nhp-radar-left {
  left: -14px;
}

.nhp-radar-right {
  right: -14px;
}

/* Compact Flanking Micro-Stats (MELHOR left, PASSES right) */
.nhp-side-stat {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
  min-width: 50px;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.nhp-side-left {
  align-items: flex-end;
  text-align: right;
  padding-right: 11px;
}

.nhp-side-right {
  align-items: flex-start;
  text-align: left;
  padding-left: 11px;
}

.nhp-hairline-sep {
  display: inline-block;
  width: 1px;
  height: 26px;
  background: rgba(255, 255, 255, 0.22);
  transform: skewX(-12deg);
  flex-shrink: 0;
  pointer-events: none;
}

.nhp-stat-lbl {
  font-size: 9px;
  line-height: 1.1;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #CBD5E1;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
  white-space: nowrap;
}

.nhp-stat-val {
  font-size: 14px;
  line-height: 1.15;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
  white-space: nowrap;
  padding-right: 2px;
}

/* Center Hero Live Score + Skewed Multiplier Badge */
.nhp-hero-center {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 13px;
}

.nhp-score-num {
  display: inline-block;
  font-size: 42px;
  line-height: 0.96;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
  padding-right: 3px;
  transform-origin: center center;
  transform: scale3d(1, 1, 1);
  will-change: transform;
  white-space: nowrap;
}

.nhp-root.is-paused .nhp-score-num {
  opacity: 0.5;
}

/* Sharp Skewed Motorsport Multiplier Badge */
.nhp-mult-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border-radius: 2px;
  transform-origin: center center;
  transform: skewX(-12deg) scale3d(1, 1, 1);
  will-change: transform;
  font-size: 14px;
  line-height: 1.05;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.nhp-mult-txt {
  display: inline-block;
  transform: skewX(4deg);
  font-style: italic;
}

.nhp-mult-tag.tier-base {
  background: rgba(10, 14, 20, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #FFFFFF;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.nhp-mult-tag.tier-white {
  background: #FFFFFF;
  border: 1px solid #FFFFFF;
  color: #07090D;
  text-shadow: none;
}

.nhp-mult-tag.tier-crimson {
  background: #E11D48;
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: #FFFFFF;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.nhp-mult-tag.tier-max {
  background: #F59E0B;
  border: 1px solid #FDE68A;
  color: #07090D;
  text-shadow: none;
  letter-spacing: 0.02em;
}

/* Sleek Skewed Floating 144fps+ Combo Decay Bar (260x4px) */
.nhp-combo-track {
  position: relative;
  width: 260px;
  height: 4px;
  margin-top: 7px;
  background: rgba(7, 9, 13, 0.58);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 1px;
  transform: skewX(-12deg);
  overflow: hidden;
  contain: layout style paint;
}

.nhp-combo-fill {
  width: 100%;
  height: 100%;
  background: #FFFFFF;
  transform-origin: center center;
  transform: scale3d(0, 1, 1);
  will-change: transform;
  transition: background-color 0.14s ease;
}

.nhp-combo-fill.tier-base {
  background: rgba(248, 250, 252, 0.88);
}

.nhp-combo-fill.tier-white {
  background: #FFFFFF;
}

.nhp-combo-fill.tier-crimson {
  background: #E11D48;
}

.nhp-combo-fill.tier-max {
  background: #F59E0B;
}

/* Razor-Thin 2px Multiplier Tier Progress Hairline + Next Tier Target */
.nhp-tier-wrap {
  position: relative;
  width: 260px;
  height: 2px;
  margin-top: 3px;
  display: flex;
  align-items: center;
}

.nhp-tier-track {
  position: relative;
  width: 260px;
  height: 2px;
  background: rgba(7, 9, 13, 0.52);
  border-radius: 1px;
  transform: skewX(-12deg) translateZ(0);
  overflow: hidden;
  contain: layout style paint;
}

.nhp-tier-fill {
  width: 100%;
  height: 100%;
  background: rgba(203, 213, 225, 0.72);
  transform-origin: left center;
  transform: scale3d(0, 1, 1);
  will-change: transform;
  transition: background-color 0.14s ease;
}

.nhp-tier-fill.tier-white {
  background: rgba(255, 255, 255, 0.92);
}

.nhp-tier-fill.tier-crimson {
  background: #E11D48;
}

.nhp-tier-fill.tier-max {
  background: #F59E0B;
}

.nhp-tier-sweep {
  position: absolute;
  top: 0;
  left: 0;
  width: 48%;
  height: 100%;
  background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.98) 50%, transparent 100%);
  opacity: 0;
  transform: translate3d(-110%, 0, 0);
  will-change: transform, opacity;
  pointer-events: none;
}

.nhp-tier-next {
  position: absolute;
  left: calc(100% + 7px);
  top: 50%;
  transform: translate3d(0, -50%, 0);
  font-size: 7.5px;
  line-height: 1;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.08em;
  font-variant-numeric: tabular-nums;
  color: #94A3B8;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.95), 0 1px 2px rgba(0, 0, 0, 0.98);
  white-space: nowrap;
  pointer-events: none;
}

.nhp-tier-next.tier-white {
  color: #E2E8F0;
}

.nhp-tier-next.tier-crimson {
  color: #FDA4AF;
}

.nhp-tier-next.tier-max {
  color: #FCD34D;
}

/* Dynamic Min-Speed Micro Floating Hint (Pure GPU fade out past min speed) */
.nhp-min-speed-hint {
  margin-top: 4px;
  font-size: 9px;
  line-height: 1.1;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
  color: #94A3B8;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.94), 0 1px 2px rgba(0, 0, 0, 0.98);
  white-space: nowrap;
  will-change: opacity, transform;
  pointer-events: none;
}

.nhp-hint-tr-enter-active,
.nhp-hint-tr-leave-active {
  transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.nhp-hint-tr-enter-from,
.nhp-hint-tr-leave-to {
  opacity: 0;
  transform: translate3d(0, -3px, 0);
}

/* Compact Skewed Timed Duel Pill */
.nhp-duel-pill {
  margin-top: 6px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 10px;
  border-radius: 2px;
  background: rgba(7, 9, 13, 0.78);
  border: 1px solid rgba(225, 29, 72, 0.45);
  border-left: 3px solid #E11D48;
  transform: skewX(-8deg);
  font-size: 9.5px;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
  color: #F8FAFC;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.nhp-duel-tag {
  color: #FDA4AF;
}

.nhp-duel-sep {
  color: rgba(148, 163, 184, 0.55);
}

.nhp-duel-time {
  color: #FCD34D;
}

.nhp-duel-leader {
  color: #FFFFFF;
  max-width: 150px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Active Driving State Flags */
.nhp-flags-row {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
}

.nhp-flag {
  font-size: 9px;
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.12em;
  padding: 2px 9px;
  border-radius: 2px;
  transform: skewX(-8deg);
  text-transform: uppercase;
}

.nhp-flag.flag-warn {
  background: #F59E0B;
  color: #07090D;
}

.nhp-flag.flag-crimson {
  background: #E11D48;
  color: #FFFFFF;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.nhp-flag.flag-tandem {
  background: rgba(7, 9, 13, 0.78);
  border: 1px solid rgba(16, 185, 129, 0.4);
  border-left: 3px solid #10B981;
  color: #6EE7B7;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.nhp-flag.flag-muted {
  background: rgba(7, 9, 13, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #CBD5E1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

/* Hover-Only Discreet Carbon Action Strip (100% invisible while driving; pure GPU reveal) */
.nhp-hover-controls {
  position: absolute;
  top: 100%;
  left: 50%;
  width: 100%;
  max-width: 440px;
  padding: 4px 7px;
  box-sizing: border-box;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 5px;
  background: rgba(7, 9, 13, 0.92);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  opacity: 0;
  transform: translate3d(-50%, -6px, 0);
  pointer-events: none;
  will-change: opacity, transform;
  transition: opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1), transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 20;
}

.nhp-hover-controls::before {
  content: "";
  position: absolute;
  top: -8px;
  left: 0;
  right: 0;
  height: 8px;
}

.nhp-root:hover .nhp-hover-controls,
.nhp-root.has-drawer .nhp-hover-controls {
  opacity: 1;
  transform: translate3d(-50%, 0, 0);
  pointer-events: auto;
}

.nhp-hover-meta {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  font-family: Consolas, 'Courier New', monospace;
  color: #94A3B8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.nhp-hover-btns {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.nhp-micro-btn {
  height: 20px;
  padding: 0 6px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #11161F;
  color: #CBD5E1;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.03em;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.nhp-micro-btn.is-toggle-on {
  border-color: rgba(16, 185, 129, 0.55);
  color: #A7F3D0;
}

.nhp-micro-btn.is-muted {
  border-color: rgba(148, 163, 184, 0.18);
  color: #64748B;
}

.nhp-micro-btn:hover {
  border-color: rgba(255, 255, 255, 0.48);
  color: #FFFFFF;
}

.nhp-micro-btn.is-open {
  background: #1E2533;
  border-color: #FFFFFF;
  color: #FFFFFF;
}

.nhp-micro-btn.is-primary {
  background: #FFFFFF;
  border-color: #FFFFFF;
  color: #07090D;
  font-weight: 800;
}

.nhp-micro-btn.is-primary:hover {
  background: #E2E8F0;
}

/* Electric Floating Context Pills, Stacked Callouts, Rival Delta & Run Summary (GPU slide on hover) */
.nhp-below-stack {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  max-width: 440px;
  pointer-events: none;
  transform: translate3d(0, 0, 0);
  will-change: transform;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.nhp-root:hover .nhp-below-stack {
  transform: translate3d(0, 32px, 0);
}

/* Context Micro-Pills Row: RADAR À FRENTE & Convoy Compass */
.nhp-context-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 5px;
  max-width: 100%;
}

.nhp-pill-tr-enter-active {
  transition: opacity 0.18s ease-out, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.nhp-pill-tr-leave-active {
  transition: opacity 0.15s ease-in, transform 0.16s cubic-bezier(0.4, 0, 1, 1);
}

.nhp-pill-tr-enter-from,
.nhp-pill-tr-leave-to {
  opacity: 0;
  transform: skewX(-8deg) translate3d(0, -5px, 0);
}

.nhp-trap-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px 2px 7px;
  border-radius: 2px;
  background: rgba(7, 9, 13, 0.80);
  border: 1px solid rgba(225, 29, 72, 0.45);
  border-left: 3px solid #E11D48;
  transform: skewX(-8deg) translateZ(0);
  font-size: 9px;
  line-height: 1.2;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
  color: #F8FAFC;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.92);
  will-change: transform, opacity;
  white-space: nowrap;
}

.nhp-trap-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #E11D48;
  flex-shrink: 0;
  will-change: opacity, transform;
  animation: nhp-crimson-pulse 0.72s ease-in-out infinite alternate;
}

@keyframes nhp-crimson-pulse {
  from {
    opacity: 0.38;
    transform: scale3d(0.84, 0.84, 1);
  }
  to {
    opacity: 1;
    transform: scale3d(1.12, 1.12, 1);
  }
}

.nhp-trap-tag {
  color: #FDA4AF;
  font-weight: 900;
}

.nhp-trap-name {
  color: #FFFFFF;
  max-width: 128px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nhp-trap-dist {
  color: #F8FAFC;
  font-weight: 900;
}

.nhp-trap-rec {
  color: #FCD34D;
  font-weight: 900;
}

.nhp-pill-sep {
  color: rgba(148, 163, 184, 0.55);
}

.nhp-compass-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px 2px 7px;
  border-radius: 2px;
  background: rgba(7, 9, 13, 0.76);
  border: 1px solid rgba(56, 189, 248, 0.32);
  border-left: 3px solid #38BDF8;
  transform: skewX(-8deg) translateZ(0);
  font-size: 9px;
  line-height: 1.2;
  font-weight: 800;
  font-style: italic;
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
  color: #E2E8F0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.92);
  will-change: transform, opacity;
  white-space: nowrap;
}

.nhp-compass-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 11px;
  height: 11px;
  color: #38BDF8;
  flex-shrink: 0;
  will-change: transform;
  transition: transform 0.16s linear;
}

.nhp-compass-svg {
  display: block;
}

.nhp-compass-name {
  color: #FFFFFF;
  font-weight: 900;
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nhp-compass-dist {
  color: #7DD3FC;
  font-weight: 900;
}

.nhp-compass-dir {
  color: #94A3B8;
  font-size: 8.5px;
  text-transform: uppercase;
}

/* Stacked Fluid Maneuver Callout Feed (Max 3, GPU translate3d + opacity upward glide) */
.nhp-callout-feed {
  position: relative;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.nhp-callout-wrap {
  width: 100%;
  display: flex;
  justify-content: center;
  will-change: transform, opacity;
}

.nhp-feed-tr-move {
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.nhp-feed-tr-enter-active {
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease-out;
}

.nhp-feed-tr-leave-active {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  transition: transform 0.2s cubic-bezier(0.4, 0, 1, 1), opacity 0.16s ease-in;
}

.nhp-feed-tr-enter-from {
  opacity: 0;
  transform: translate3d(0, 12px, 0) scale3d(0.94, 0.94, 1);
}

.nhp-feed-tr-leave-to {
  opacity: 0;
  transform: translate3d(0, -10px, 0) scale3d(0.95, 0.95, 1);
}

.nhp-callout {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3.5px 12px 3.5px 10px;
  border-radius: 2px;
  background: rgba(7, 9, 13, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-left: 3px solid #FFFFFF;
  font-size: 10.5px;
  line-height: 1.15;
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
  transform: skewX(-8deg) scale3d(1, 1, 1);
  will-change: transform;
}

.nhp-callout.kind-close_call,
.nhp-callout.kind-crash,
.nhp-callout.kind-speed_demon {
  border-left-color: #E11D48;
}

.nhp-callout.kind-wrong_way,
.nhp-callout.kind-thread_needle {
  border-left-color: #F59E0B;
}

.nhp-callout.kind-speed_trap {
  border-left-color: #38BDF8;
}

.nhp-callout.kind-tandem {
  border-left-color: #10B981;
}

.nhp-callout.kind-new_pb {
  background: linear-gradient(90deg, rgba(245, 158, 11, 0.28) 0%, rgba(28, 20, 6, 0.9) 55%, rgba(7, 9, 13, 0.9) 100%);
  border-color: rgba(251, 191, 36, 0.65);
  border-left: 3px solid #F59E0B;
}

.nhp-pb-star {
  color: #FBBF24;
  font-style: normal;
  font-size: 11px;
  line-height: 1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.nhp-callout-label {
  color: #FFFFFF;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.nhp-callout.kind-crash .nhp-callout-label {
  color: #FDA4AF;
}

.nhp-callout.kind-new_pb .nhp-callout-label {
  color: #FDE68A;
}

.nhp-callout-pts {
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.02em;
  color: #FFFFFF;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.nhp-callout.kind-new_pb .nhp-callout-pts {
  color: #FBBF24;
}

.nhp-callout.kind-close_call .nhp-callout-pts,
.nhp-callout.kind-speed_demon .nhp-callout-pts {
  color: #FDA4AF;
}

.nhp-callout.kind-wrong_way .nhp-callout-pts,
.nhp-callout.kind-thread_needle .nhp-callout-pts {
  color: #FCD34D;
}

.nhp-callout.kind-speed_trap .nhp-callout-pts {
  color: #7DD3FC;
}

.nhp-callout.kind-tandem .nhp-callout-pts {
  color: #6EE7B7;
}

.nhp-rival-line {
  font-size: 10.5px;
  font-weight: 700;
  font-style: italic;
  letter-spacing: 0.02em;
  color: #E2E8F0;
  background: transparent;
  padding: 1px 6px;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92), 0 1px 2px rgba(0, 0, 0, 0.98);
}

.nhp-rival-line strong {
  color: #FFFFFF;
  font-weight: 900;
}

/* Compact Floating 4.2s Resumo da Run Motorsport Card */
.nhp-summary-card {
  width: 100%;
  max-width: 396px;
  box-sizing: border-box;
  margin-top: 2px;
  padding: 6px 10px 7px 10px;
  border-radius: 3px;
  background: rgba(7, 9, 13, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-left: 3px solid #E11D48;
  will-change: opacity, transform;
  pointer-events: none;
}

.nhp-summary-card.is-new-pb {
  border-color: rgba(251, 191, 36, 0.48);
  border-left-color: #F59E0B;
}

.nhp-summary-tr-enter-active {
  transition: opacity 0.22s ease-out, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.nhp-summary-tr-leave-active {
  transition: opacity 0.24s ease-in, transform 0.22s cubic-bezier(0.4, 0, 1, 1);
}

.nhp-summary-tr-enter-from {
  opacity: 0;
  transform: translate3d(0, 10px, 0);
}

.nhp-summary-tr-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0);
}

.nhp-summary-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 5px;
  padding-bottom: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.10);
}

.nhp-summary-title {
  font-size: 9px;
  line-height: 1;
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.14em;
  color: #CBD5E1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.nhp-summary-pb {
  padding: 1.5px 7px;
  border-radius: 2px;
  background: #F59E0B;
  color: #07090D;
  font-size: 8.5px;
  line-height: 1.1;
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.08em;
  transform: skewX(-10deg) translateZ(0);
}

.nhp-summary-grid {
  display: grid;
  grid-template-columns: 1.25fr 0.95fr 0.8fr 1.1fr 0.85fr;
  gap: 6px;
  align-items: end;
}

.nhp-summary-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 0;
}

.nhp-summary-lbl {
  font-size: 7.5px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #94A3B8;
  white-space: nowrap;
}

.nhp-summary-val {
  font-size: 13px;
  line-height: 1.05;
  font-weight: 900;
  font-style: italic;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
}

.nhp-summary-val.is-primary {
  color: #F8FAFC;
}

.nhp-summary-card.is-new-pb .nhp-summary-val.is-primary {
  color: #FCD34D;
}

.nhp-summary-val em {
  font-size: 7.5px;
  font-weight: 700;
  font-style: italic;
  color: #94A3B8;
  margin-left: 2px;
}

/* Carbon Minimalista Drawers (GPU-composited entrance/exit, sized cleanly for 440px) */
.nhp-drawer {
  position: relative;
  width: 100%;
  max-width: 440px;
  box-sizing: border-box;
  margin-top: 35px;
  padding: 7px 8px;
  border-radius: 6px;
  pointer-events: auto;
  background: rgba(7, 9, 13, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.14);
  flex: 0 1 auto;
  min-height: 0;
  max-height: 176px;
  overflow-y: auto;
  overflow-x: hidden;
  will-change: transform, opacity;
}

.nhp-drawer.has-spawn-menu {
  overflow: visible;
}

.nhp-drawer::-webkit-scrollbar {
  width: 4px;
}

.nhp-drawer::-webkit-scrollbar-track {
  background: transparent;
}

.nhp-drawer::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.18);
  border-radius: 999px;
}

.nhp-drawer-tr-enter-active {
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease-out;
}

.nhp-drawer-tr-leave-active {
  transition: transform 0.14s cubic-bezier(0.4, 0, 1, 1), opacity 0.12s ease-in;
}

.nhp-drawer-tr-enter-from,
.nhp-drawer-tr-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0);
}

.nhp-drawer-head {
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #94A3B8;
  margin-bottom: 5px;
  padding-bottom: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.nhp-lb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
}

.nhp-lb-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.nhp-lb-rank {
  width: 16px;
  font-weight: 900;
  font-style: italic;
  color: #94A3B8;
}

.nhp-lb-name {
  color: #F4F6F8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 190px;
}

.nhp-lb-right {
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: Consolas, 'Courier New', monospace;
}

.nhp-lb-nm { color: #64748B; font-size: 10px; }
.nhp-lb-mult { color: #CBD5E1; font-size: 10px; font-weight: 700; }
.nhp-lb-score { color: #FFFFFF; font-weight: 800; }

.nhp-empty-lb {
  display: flex;
  justify-content: space-around;
  padding: 5px 0;
  font-size: 9.5px;
  letter-spacing: 0.08em;
  color: #94A3B8;
}

.nhp-empty-lb strong {
  display: block;
  font-size: 14px;
  font-style: italic;
  color: #FFFFFF;
  text-align: center;
  margin-top: 2px;
}

.nhp-menu-grid {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nhp-host-banner {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 6px;
  margin-bottom: 2px;
  border-radius: 3px;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.34);
  font-size: 9px;
  line-height: 1.25;
}

.nhp-host-badge {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 2px;
  background: #F59E0B;
  color: #07090D;
  font-size: 8px;
  font-weight: 900;
  letter-spacing: 0.08em;
}

.nhp-host-note {
  color: #FDE68A;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nhp-menu-row {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: nowrap;
}

.nhp-row-tag {
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.09em;
  color: #64748B;
  min-width: 48px;
  flex-shrink: 0;
}

.nhp-btn {
  height: 21px;
  padding: 0 7px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #121721;
  color: #CBD5E1;
  font-size: 9.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.nhp-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.38);
  color: #FFFFFF;
}

.nhp-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.nhp-stepper.is-locked {
  opacity: 0.55;
}

.nhp-btn.is-active {
  background: #FFFFFF;
  border-color: #FFFFFF;
  color: #07090D;
}

.nhp-btn.is-danger {
  border-color: rgba(225, 29, 72, 0.45);
  color: #FDA4AF;
}

.nhp-btn.is-danger:hover {
  background: #E11D48;
  border-color: #E11D48;
  color: #FFFFFF;
}

.nhp-btn-flex { flex: 1; }

.nhp-stepper {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background: #07090D;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  padding: 1px 2px;
}

.nhp-stepper-val {
  font-family: Consolas, 'Courier New', monospace;
  font-size: 9.5px;
  font-weight: 700;
  color: #F4F6F8;
  min-width: 40px;
  text-align: center;
}

.nhp-step-btn {
  width: 17px;
  height: 17px;
  padding: 0;
  border-radius: 2px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #121721;
  color: #E2E8F0;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
}

.nhp-step-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.45);
  color: #FFFFFF;
}

.nhp-step-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.nhp-spawn-picker {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: 1.2;
  min-width: 112px;
  max-width: 158px;
}

.nhp-spawn-trigger {
  flex: 1;
  min-width: 0;
  height: 21px;
  padding: 0 5px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #07090D;
  color: #F4F6F8;
  font-size: 9.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  cursor: pointer;
  outline: none;
}

.nhp-spawn-trigger:hover:not(:disabled),
.nhp-spawn-trigger.is-open {
  border-color: rgba(255, 255, 255, 0.4);
}

.nhp-spawn-label {
  flex: 1;
  min-width: 0;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nhp-spawn-caret {
  color: #94A3B8;
  flex-shrink: 0;
}

.nhp-spawn-menu {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 4px);
  top: auto;
  max-height: 114px;
  overflow-y: auto;
  padding: 3px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: #0B0E14;
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 90;
}

.nhp-spawn-menu::-webkit-scrollbar {
  width: 4px;
}

.nhp-spawn-menu::-webkit-scrollbar-track {
  background: transparent;
}

.nhp-spawn-menu::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.18);
  border-radius: 999px;
}

.nhp-spawn-opt {
  width: 100%;
  padding: 5px 7px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: #CBD5E1;
  font-size: 9.5px;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.nhp-spawn-opt:hover {
  background: #171C26;
  color: #FFFFFF;
}

.nhp-spawn-opt.is-active {
  background: #FFFFFF;
  color: #07090D;
}

.nhp-input {
  height: 21px;
  box-sizing: border-box;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #07090D;
  color: #F4F6F8;
  font-size: 9.5px;
  padding: 0 5px;
  outline: none;
  width: 72px;
}

.nhp-input:focus {
  border-color: rgba(255, 255, 255, 0.45);
}

.nhp-input:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
</style>
