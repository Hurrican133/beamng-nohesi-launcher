<template>
  <section class="nh-panel nh-scroll-panel">
    <div class="nh-system-grid">
      <!-- Left Column: Performance & Hardware + Virtual 3D Mirror -->
      <div class="nh-system-col">
        <div class="nh-surface-card nh-perf-card">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">DESEMPENHO &amp; HARDWARE · LOCAL</span>
              <h3>Otimização &amp; HUD</h3>
            </div>
            <div class="nh-fps-readout nh-num" :class="fpsColorClass">
              <strong>{{ nohesi.perf.fps || "--" }} FPS</strong>
              <span class="nh-fps-sub" :class="{ 'is-boost': nohesi.perf.boostTier > 0 }">
                <span v-if="nohesi.perf.boostTier > 0" class="nh-live-dot is-amber" aria-hidden="true" />
                <span>{{ nohesi.perf.boostTier > 0 ? `Boost N${nohesi.perf.boostTier}` : resolvedProfileLabel }}</span>
              </span>
            </div>
          </div>

          <div class="nh-hw-line">
            <span class="nh-hw-spec nh-num" :title="hardwareTelemetryLine">
              {{ hardwareTelemetryLine }}
            </span>
            <span v-if="vramFreeLabel" class="nh-hw-vram nh-num" :class="vramStatusClass">
              VRAM livre: {{ vramFreeLabel }}
            </span>
          </div>

          <div class="nh-setting-block">
            <div class="nh-field-row">
              <span class="nh-field-label">PERFIL DE PERFORMANCE</span>
              <span
                v-if="nohesi.perf.perfProfile === 'auto' && resolvedProfileLabel"
                class="nh-field-hint nh-num"
              >
                Auto → {{ resolvedProfileLabel }}
              </span>
            </div>
            <div class="nh-cap-row" role="radiogroup" aria-label="Perfil de Performance">
              <span
                class="nh-seg-pill"
                :class="{ 'is-hidden': perfProfileIndex < 0 }"
                :style="{ transform: `translate3d(${Math.max(0, perfProfileIndex) * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="prof in PERF_PROFILES"
                :key="prof.id"
                type="button"
                role="radio"
                :aria-checked="nohesi.perf.perfProfile === prof.id"
                :disabled="updatingPerfProfile"
                class="nh-cap-btn"
                :class="{ 'is-active': nohesi.perf.perfProfile === prof.id }"
                @click="setPerfProfile(prof)"
              >
                {{ prof.label }}
              </button>
            </div>
          </div>

          <div class="nh-setting-block">
            <span class="nh-field-label">ALVO FPS</span>
            <div class="nh-cap-row" role="radiogroup" aria-label="Alvo FPS">
              <span
                class="nh-seg-pill"
                :class="{ 'is-hidden': targetFpsIndex < 0 }"
                :style="{ transform: `translate3d(${Math.max(0, targetFpsIndex) * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="fpsOpt in TARGET_FPS_OPTIONS"
                :key="fpsOpt"
                type="button"
                role="radio"
                :aria-checked="nohesi.perf.targetFps === fpsOpt"
                :disabled="updatingTargetFps"
                class="nh-cap-btn nh-num"
                :class="{ 'is-active': nohesi.perf.targetFps === fpsOpt }"
                @click="setTargetFps(fpsOpt)"
              >
                {{ fpsOpt }} FPS
              </button>
            </div>
          </div>

          <div class="nh-setting-row">
            <div class="nh-setting-copy">
              <strong>Auto-FPS Adaptativo</strong>
              <span>Alvo: {{ nohesi.perf.targetFps }} FPS · Escalamento sem stutter</span>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="nohesi.perf.adaptiveFpsEnabled"
              class="nh-toggle-pill"
              :class="{ 'is-on': nohesi.perf.adaptiveFpsEnabled }"
              @click="toggleAdaptiveFps"
            >
              <span class="nh-toggle-dot" aria-hidden="true" />
              <span>{{ nohesi.perf.adaptiveFpsEnabled ? "Ativo" : "Desligado" }}</span>
              <span class="nh-switch-track" :class="{ 'is-on': nohesi.perf.adaptiveFpsEnabled }" aria-hidden="true">
                <span class="nh-switch-thumb" />
              </span>
            </button>
          </div>

          <div class="nh-setting-block">
            <div class="nh-field-row">
              <span class="nh-field-label">LIMITE LOCAL DE TRÁFEGO</span>
              <span
                v-if="nohesi.perf.localMaxTraffic === 0 && nohesi.perf.effectiveTrafficCap > 0"
                class="nh-field-hint nh-num"
              >
                Auto → máx {{ nohesi.perf.effectiveTrafficCap }}
              </span>
            </div>
            <div class="nh-cap-row">
              <span
                class="nh-seg-pill"
                :class="{ 'is-hidden': trafficCapIndex < 0 }"
                :style="{ transform: `translate3d(${Math.max(0, trafficCapIndex) * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="cap in TRAFFIC_CAPS"
                :key="cap.val"
                type="button"
                class="nh-cap-btn"
                :class="{ 'is-active': nohesi.perf.localMaxTraffic === cap.val }"
                @click="setLocalTrafficCap(cap.val, cap.label)"
              >
                {{ cap.label }}
              </button>
            </div>
          </div>

          <div class="nh-setting-block">
            <div class="nh-field-row">
              <span class="nh-field-label">ESCALA DA HUD</span>
              <span class="nh-field-hint nh-num">{{ Math.round(hudScale * 100) }}%</span>
            </div>
            <div class="nh-cap-row" role="radiogroup" aria-label="Escala da HUD">
              <span
                class="nh-seg-pill"
                :class="{ 'is-hidden': hudScaleIndex < 0 }"
                :style="{ transform: `translate3d(${Math.max(0, hudScaleIndex) * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="opt in HUD_SCALE_OPTIONS"
                :key="opt.label"
                type="button"
                role="radio"
                :aria-checked="Math.abs(hudScale - opt.val) < 0.005"
                class="nh-cap-btn nh-num"
                :class="{ 'is-active': Math.abs(hudScale - opt.val) < 0.005 }"
                @click="setHudScale(opt)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="nh-system-actions">
            <button type="button" class="nh-primary-btn" @click="applyNoHesiLayout">
              Reativar HUD NoHesi
            </button>
            <button type="button" class="nh-danger-btn" @click="restoreOriginalGraphics">
              Restaurar Gráficos Originais
            </button>
          </div>
        </div>

        <!-- v4.6.0: Triple Virtual 3D Rearview Mirrors Card -->
        <div class="nh-surface-card nh-mirror-card">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">VISÃO TRASEIRA · GPU RENDER</span>
              <h3>Retrovisores Virtuais 3D</h3>
            </div>
            <div class="nh-mirror-head-right">
              <span class="nh-mirror-status" :class="mirror.mode !== 'off' ? 'is-live' : 'is-off'">
                <span class="nh-live-dot" :class="{ 'is-idle': mirror.mode === 'off' }" aria-hidden="true" />
                <span>{{ mirror.mode !== 'off' ? "ATIVO" : "OFF" }}</span>
              </span>
              <span class="nh-shortcut-pill" title="Alternar modo em jogo">
                <kbd>Alt + M</kbd>
              </span>
            </div>
          </div>

          <div class="nh-mirror-controls">
            <div class="nh-setting-block">
              <div class="nh-field-row">
                <span class="nh-field-label">MODO DE ESPELHOS</span>
                <span class="nh-field-hint">{{ mirrorModeHint }}</span>
              </div>
              <div class="nh-seg3-row" role="radiogroup" aria-label="Modo dos Retrovisores Virtuais 3D">
                <span
                  class="nh-seg-pill"
                  :class="{ 'is-off': mirror.mode === 'off', 'is-hidden': mirrorModeIndex < 0 }"
                  :style="{ transform: `translate3d(${Math.max(0, mirrorModeIndex) * 100}%, 0, 0)` }"
                  aria-hidden="true"
                />
                <button
                  v-for="m in MIRROR_MODES"
                  :key="m.id"
                  type="button"
                  role="radio"
                  :aria-checked="mirror.mode === m.id"
                  :disabled="updatingMirrorMode"
                  class="nh-cap-btn"
                  :class="{ 'is-active': mirror.mode === m.id, 'is-off-active': m.id === 'off' && mirror.mode === 'off' }"
                  @click="setMirrorMode(m)"
                >
                  {{ m.label }}
                </button>
              </div>
            </div>

            <div class="nh-setting-block" :class="{ 'is-dimmed': mirror.mode === 'off' }">
              <span class="nh-field-label">QUALIDADE</span>
              <div class="nh-seg3-row">
                <span
                  class="nh-seg-pill"
                  :class="{ 'is-hidden': mirrorQualityIndex < 0 }"
                  :style="{ transform: `translate3d(${Math.max(0, mirrorQualityIndex) * 100}%, 0, 0)` }"
                  aria-hidden="true"
                />
                <button
                  v-for="q in MIRROR_QUALITIES"
                  :key="q.id"
                  type="button"
                  class="nh-cap-btn"
                  :class="{ 'is-active': mirror.quality === q.id }"
                  @click="setMirrorQuality(q.id, q.label)"
                >
                  {{ q.label }}
                </button>
              </div>
            </div>

            <div class="nh-setting-block" :class="{ 'is-dimmed': mirror.mode === 'off' }">
              <span class="nh-field-label">TAMANHO</span>
              <div class="nh-seg3-row" role="radiogroup" aria-label="Tamanho dos Retrovisores Virtuais 3D">
                <span
                  class="nh-seg-pill"
                  :class="{ 'is-hidden': mirrorSizeIndex < 0 }"
                  :style="{ transform: `translate3d(${Math.max(0, mirrorSizeIndex) * 100}%, 0, 0)` }"
                  aria-hidden="true"
                />
                <button
                  v-for="sz in MIRROR_SIZES"
                  :key="sz.id"
                  type="button"
                  role="radio"
                  :aria-checked="mirror.size === sz.id"
                  class="nh-cap-btn"
                  :class="{ 'is-active': mirror.size === sz.id }"
                  @click="setMirrorSize(sz.id, sz.label)"
                >
                  {{ sz.label }}
                </button>
              </div>
            </div>

            <div
              class="nh-mirror-split"
              :class="{ 'is-single': mirror.mode !== 'center', 'is-dimmed': mirror.mode === 'off' }"
            >
              <div class="nh-setting-block">
                <span class="nh-field-label">FOV</span>
                <div class="nh-seg3-row">
                  <span
                    class="nh-seg-pill"
                    :class="{ 'is-hidden': mirrorFovIndex < 0 }"
                    :style="{ transform: `translate3d(${Math.max(0, mirrorFovIndex) * 100}%, 0, 0)` }"
                    aria-hidden="true"
                  />
                  <button
                    v-for="fov in MIRROR_FOVS"
                    :key="fov"
                    type="button"
                    class="nh-cap-btn nh-num"
                    :class="{ 'is-active': mirror.fov === fov }"
                    @click="setMirrorFov(fov)"
                  >
                    {{ fov }}°
                  </button>
                </div>
              </div>

              <div v-if="mirror.mode === 'center'" class="nh-setting-block">
                <span class="nh-field-label">POSIÇÃO (CENTRAL)</span>
                <div class="nh-seg3-row">
                  <span
                    class="nh-seg-pill"
                    :class="{ 'is-hidden': mirrorPositionIndex < 0 }"
                    :style="{ transform: `translate3d(${Math.max(0, mirrorPositionIndex) * 100}%, 0, 0)` }"
                    aria-hidden="true"
                  />
                  <button
                    v-for="pos in MIRROR_POSITIONS"
                    :key="pos.id"
                    type="button"
                    class="nh-cap-btn"
                    :class="{ 'is-active': mirror.position === pos.id }"
                    @click="setMirrorPosition(pos.id, pos.label)"
                  >
                    {{ pos.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Column: Live Session Stats + Timed Duel + Top 5 Leaderboard + Speed Traps -->
      <div class="nh-system-col">
        <div class="nh-stats-row">
          <div class="nh-stat-tile">
            <span>SCORE</span>
            <strong class="nh-num">{{ formatNumber(nohesi.score) }}</strong>
          </div>
          <div class="nh-stat-tile">
            <span>MELHOR</span>
            <strong class="nh-num">{{ formatNumber(nohesi.bestScore) }}</strong>
          </div>
          <div class="nh-stat-tile">
            <span>COMBO</span>
            <strong class="nh-num">{{ formatMult(nohesi.multiplier) }}</strong>
          </div>
          <div class="nh-stat-tile">
            <span>NEAR MISSES</span>
            <strong class="nh-num">{{ nohesi.nearMisses }}</strong>
          </div>
        </div>

        <!-- NEW v4.0: Room Timed Duel Card -->
        <div class="nh-surface-card nh-duel-card" :class="{ 'is-live': duelState.active }">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">MULTIPLAYER · COMPETIÇÃO</span>
              <h3>Desafio Rápido da Sala</h3>
            </div>
            <span v-if="duelState.active" class="nh-duel-timer nh-num">
              <span class="nh-live-dot is-crimson" aria-hidden="true" />
              <span>{{ formatDuelTimer(duelState.remainingSec) }}</span>
            </span>
            <span v-else-if="!nohesi.isMultiplayer" class="nh-duel-solo-tag">Apenas Multiplayer</span>
            <span v-else class="nh-duel-idle">Pronto</span>
          </div>

          <div v-if="duelState.active" class="nh-duel-live-row">
            <div class="nh-duel-leader">
              <span class="nh-field-label">LÍDER ATUAL</span>
              <strong class="nh-num">
                #1 {{ duelState.leaderName || "A disputar..." }}
                <template v-if="duelState.leaderScore > 0">
                  · {{ formatNumber(duelState.leaderScore) }} pts
                </template>
              </strong>
            </div>
            <button type="button" class="nh-danger-btn nh-duel-btn" @click="stopDuel">
              Parar
            </button>
          </div>

          <div v-else class="nh-duel-idle-row">
            <span v-if="!nohesi.isMultiplayer" class="nh-duel-last">
              Apenas Multiplayer — entra numa sala BeamMP para lançar duelos cronometrados.
            </span>
            <span v-else-if="duelState.winnerName" class="nh-duel-last nh-num">
              Último vencedor: <strong>{{ duelState.winnerName }}</strong> ({{ formatNumber(duelState.winnerScore) }} pts)
            </span>
            <span v-else class="nh-duel-last">
              Lança um duelo cronometrado de pontos com todos na sala.
            </span>
            <div class="nh-duel-actions">
              <button
                type="button"
                class="nh-primary-btn nh-duel-btn"
                :disabled="!nohesi.isMultiplayer"
                :title="!nohesi.isMultiplayer ? 'Apenas Multiplayer' : 'Iniciar duelo de 2 minutos'"
                @click="startDuel(2)"
              >
                Iniciar 2 min
              </button>
              <button
                type="button"
                class="nh-secondary-btn nh-duel-btn"
                :disabled="!nohesi.isMultiplayer"
                :title="!nohesi.isMultiplayer ? 'Apenas Multiplayer' : 'Iniciar duelo de 5 minutos'"
                @click="startDuel(5)"
              >
                Iniciar 5 min
              </button>
            </div>
          </div>
        </div>

        <!-- Top 5 Leaderboard -->
        <div class="nh-surface-card nh-lb-card">
          <div class="nh-lb-head">
            <div>
              <span class="nh-kicker">CLASSIFICAÇÃO</span>
              <h3>Top 5 da Sessão</h3>
            </div>
            <span class="nh-lb-count nh-num">{{ nohesi.leaderboard.length }} pilotos</span>
          </div>

          <div v-if="topLeaderboard.length === 0" class="nh-empty-compact">
            Ainda sem registos no ranking. Acelera acima de {{ nohesi.minScoreSpeedKmh }} km/h.
          </div>

          <table v-else class="nh-lb-table">
            <thead>
              <tr>
                <th class="col-rank">#</th>
                <th>Piloto</th>
                <th class="col-num">Melhor</th>
                <th class="col-num">Combo</th>
                <th class="col-num">Near-Miss</th>
                <th class="col-num">Vel.</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, idx) in topLeaderboard"
                :key="`${row.name || idx}-${idx}`"
                :class="{ 'is-top': idx === 0, 'is-local': isLocalLeaderboardRow(row) }"
              >
                <td class="col-rank nh-num">{{ idx + 1 }}</td>
                <td class="col-name">{{ row.name || row.playerName || "Piloto" }}</td>
                <td class="col-num nh-num">{{ formatNumber(row.bestScore ?? row.score) }}</td>
                <td class="col-num nh-num">{{ formatMult(row.multiplier) }}</td>
                <td class="col-num nh-num">{{ row.nearMisses || 0 }}</td>
                <td class="col-num nh-num">{{ Math.floor(Number(row.speedKmh) || 0) }} km/h</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- NEW v4.0: Speed Traps Records -->
        <div class="nh-surface-card nh-traps-card">
          <div class="nh-lb-head">
            <div>
              <span class="nh-kicker">RADARES DA AUTOESTRADA</span>
              <h3>Recordes de Speed Traps</h3>
            </div>
            <span class="nh-lb-count nh-num">{{ speedTrapsList.length }} radares</span>
          </div>

          <div v-if="speedTrapsList.length === 0" class="nh-empty-compact">
            Passa acima de 150 km/h nos radares da autoestrada para registar recordes.
          </div>

          <div v-else class="nh-traps-list">
            <div v-for="trap in speedTrapsList" :key="trap.id" class="nh-trap-row">
              <div class="nh-trap-copy">
                <strong>{{ trap.trapName }}</strong>
                <span>{{ trap.holder }}<template v-if="trap.vehicle"> · {{ trap.vehicle }}</template></span>
              </div>
              <span class="nh-trap-speed nh-num">{{ trap.speedKmh }} km/h</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { nohesiMain, nohesiMirror, nohesiOs, toLuaArray } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
})

const emit = defineEmits(["toast", "patch-nohesi", "lock-field"])

const TRAFFIC_CAPS = [
  { val: 0, label: "Auto" },
  { val: 6, label: "6" },
  { val: 8, label: "8" },
  { val: 12, label: "12" },
]

const PERF_PROFILES = [
  { id: "auto", label: "Auto" },
  { id: "quality", label: "Qualidade" },
  { id: "balanced_70", label: "70+ FPS" },
  { id: "ultra_fps", label: "Ultra FPS" },
]

const TARGET_FPS_OPTIONS = [60, 70, 90, 120]

const HUD_SCALE_STORAGE_KEY = "nohesi_hud_scale"
const HUD_SCALE_MIN = 0.85
const HUD_SCALE_MAX = 1.20
const HUD_SCALE_OPTIONS = [
  { val: 0.85, label: "85%" },
  { val: 1.0, label: "100%" },
  { val: 1.1, label: "110%" },
  { val: 1.2, label: "120%" },
]

const MIRROR_MODES = [
  { id: "triple", label: "3 Espelhos" },
  { id: "center", label: "Só Central" },
  { id: "off", label: "Desligado" },
]

const MIRROR_QUALITIES = [
  { id: "low", label: "Leve" },
  { id: "normal", label: "Normal" },
  { id: "high", label: "Nítido" },
]

const MIRROR_SIZES = [
  { id: "compact", label: "Compacto" },
  { id: "normal", label: "Normal" },
  { id: "large", label: "Grande" },
]

const MIRROR_FOVS = [65, 80, 95]

const MIRROR_POSITIONS = [
  { id: "top_left", label: "Esq" },
  { id: "top_center", label: "Centro" },
  { id: "top_right", label: "Dir" },
]

const updatingPerfProfile = ref(false)
const updatingTargetFps = ref(false)
const updatingMirrorMode = ref(false)

function parseHudScale(raw) {
  const n = Number(raw)
  if (!Number.isFinite(n)) return 1.0
  if (n < HUD_SCALE_MIN) return HUD_SCALE_MIN
  if (n > HUD_SCALE_MAX) return HUD_SCALE_MAX
  return n
}

function readHudScale() {
  try {
    const saved = window.localStorage?.getItem(HUD_SCALE_STORAGE_KEY)
    if (saved === null || saved === undefined || saved === "") return 1.0
    return parseHudScale(saved)
  } catch (_) {
    return 1.0
  }
}

const hudScale = ref(readHudScale())

const mirror = ref({
  enabled: true,
  mode: "triple",
  quality: "normal",
  size: "normal",
  fov: 80,
  position: "top_center",
})

const mirrorModeHint = computed(() => {
  if (mirror.value.mode === "triple") return "Posição automática · LEDs Ângulo Morto"
  if (mirror.value.mode === "center") return "Apenas espelho superior"
  return "Desativado (0% GPU)"
})

const perfProfileIndex = computed(() =>
  PERF_PROFILES.findIndex(p => p.id === props.nohesi.perf.perfProfile),
)

const targetFpsIndex = computed(() =>
  TARGET_FPS_OPTIONS.indexOf(Number(props.nohesi.perf.targetFps)),
)

const trafficCapIndex = computed(() =>
  TRAFFIC_CAPS.findIndex(c => c.val === props.nohesi.perf.localMaxTraffic),
)

const hudScaleIndex = computed(() =>
  HUD_SCALE_OPTIONS.findIndex(o => Math.abs(o.val - hudScale.value) < 0.005),
)

const mirrorModeIndex = computed(() =>
  MIRROR_MODES.findIndex(m => m.id === mirror.value.mode),
)

const mirrorQualityIndex = computed(() =>
  MIRROR_QUALITIES.findIndex(q => q.id === mirror.value.quality),
)

const mirrorSizeIndex = computed(() =>
  MIRROR_SIZES.findIndex(s => s.id === mirror.value.size),
)

const mirrorFovIndex = computed(() =>
  MIRROR_FOVS.indexOf(Number(mirror.value.fov)),
)

const mirrorPositionIndex = computed(() =>
  MIRROR_POSITIONS.findIndex(p => p.id === mirror.value.position),
)

function normalizeMirrorMode(modeVal, enabledVal) {
  const raw = typeof modeVal === "string" ? modeVal.trim().toLowerCase() : ""
  if (raw === "triple" || raw === "center" || raw === "off") return raw
  if (typeof enabledVal === "boolean") return enabledVal ? "triple" : "off"
  return null
}

function syncMirrorFromObj(src) {
  if (!src || typeof src !== "object") return
  if (!updatingMirrorMode.value) {
    const resolvedMode = normalizeMirrorMode(src.mode, src.enabled)
    if (resolvedMode) {
      mirror.value.mode = resolvedMode
      mirror.value.enabled = resolvedMode !== "off"
    }
  }
  if (typeof src.quality === "string" && src.quality) mirror.value.quality = src.quality
  if (typeof src.size === "string" && src.size) mirror.value.size = src.size
  if (Number.isFinite(Number(src.fov)) && Number(src.fov) > 0) mirror.value.fov = Math.round(Number(src.fov))
  if (typeof src.position === "string" && src.position) mirror.value.position = src.position
}

watch(
  () => props.nohesi?.mirror,
  next => {
    if (next) syncMirrorFromObj(next)
  },
  { deep: true },
)

function formatNumber(num) {
  const n = Math.floor(Number(num) || 0)
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function formatMult(val) {
  const m = Number(val)
  return `x${(Number.isFinite(m) && m >= 1 ? m : 1).toFixed(1)}`
}

function formatDuelTimer(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0))
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`
}

const fpsColorClass = computed(() => {
  const fps = Number(props.nohesi.perf.fps) || 0
  if (fps <= 0) return ""
  const target = Math.max(30, Number(props.nohesi.perf.targetFps) || 70)
  if (fps >= Math.min(60, target - 5)) return "fps-good"
  if (fps >= 40) return "fps-mid"
  return "fps-low"
})

const resolvedProfileLabel = computed(() => {
  const resolved = props.nohesi.perf.resolvedProfile || props.nohesi.perf.perfProfile || "auto"
  if (resolved === "quality") return "Qualidade"
  if (resolved === "balanced_70") return "70+ FPS"
  if (resolved === "ultra_fps") return "Ultra FPS"
  return "Base"
})

function formatAdapterShort(raw) {
  const s = String(raw || "").trim()
  if (!s) return ""
  const low = s.toLowerCase()
  if (low.includes("d3d12") || low.includes("direct3d12") || low.includes("dx12")) return "D3D12"
  if (low.includes("d3d11") || low.includes("direct3d11") || low.includes("dx11")) return "D3D11"
  if (low.includes("vk") || low.includes("vulkan")) return "Vulkan"
  return s
}

const hardwareTelemetryLine = computed(() => {
  const hw = props.nohesi.perf.hardware || {}
  const parts = []
  if (hw.gpuName) parts.push(hw.gpuName.replace(/^NVIDIA\s+GeForce\s+/i, "NVIDIA "))
  if (hw.gpuMemoryMB > 0) {
    const gb = hw.gpuMemoryMB >= 1024 ? `${Math.round(hw.gpuMemoryMB / 1024)} GB VRAM` : `${hw.gpuMemoryMB} MB VRAM`
    parts.push(gb)
  }
  if (hw.cpuCores > 0 && hw.ramGB > 0) parts.push(`${hw.cpuCores}C / ${hw.ramGB} GB RAM`)
  else if (hw.cpuCores > 0) parts.push(`${hw.cpuCores}C CPU`)
  else if (hw.ramGB > 0) parts.push(`${hw.ramGB} GB RAM`)
  const adapter = formatAdapterShort(hw.adapterType)
  if (adapter) parts.push(adapter)
  return parts.length > 0 ? parts.join(" · ") : "Hardware a detetar..."
})

const vramFreeLabel = computed(() => {
  const avail = Number(props.nohesi.perf.hardware?.vramAvailableMB) || 0
  if (avail <= 0) return ""
  if (avail >= 1024) return `${(avail / 1024).toFixed(1)} GB`
  return `${Math.round(avail)} MB`
})

const vramStatusClass = computed(() => {
  const avail = Number(props.nohesi.perf.hardware?.vramAvailableMB) || 0
  if (avail <= 0) return ""
  if (avail < 450) return "is-low"
  if (avail < 900) return "is-mid"
  return "is-good"
})

const topLeaderboard = computed(() => toLuaArray(props.nohesi.leaderboard).slice(0, 5))

const localPlayerName = computed(() => {
  const direct = String(props.nohesi?.playerName || props.nohesi?.localPlayerName || "").trim()
  if (direct) return direct
  const players = toLuaArray(props.nohesi?.onlinePlayers)
  const me = players.find(p => p && p.isLocal && (p.name || p.playerName))
  return me ? String(me.name || me.playerName).trim() : ""
})

function isLocalLeaderboardRow(row) {
  if (!row || typeof row !== "object") return false
  if (row.isLocal) return true
  const rowName = String(row.name || row.playerName || "").trim()
  const localName = localPlayerName.value
  if (rowName && localName && rowName.toLowerCase() === localName.toLowerCase()) {
    return true
  }
  if (!props.nohesi?.isMultiplayer && topLeaderboard.value.length === 1) {
    return true
  }
  return false
}

const duelState = computed(() => {
  const d = props.nohesi?.duel || {}
  return {
    active: !!d.active,
    remainingSec: Math.floor(Number(d.remainingSec) || 0),
    leaderName: String(d.leaderName || ""),
    leaderScore: Math.floor(Number(d.leaderScore) || 0),
    winnerName: String(d.winnerName || ""),
    winnerScore: Math.floor(Number(d.winnerScore) || 0),
  }
})

const speedTrapsList = computed(() => {
  const raw = props.nohesi?.speedTraps
  const items = []
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      const t = raw[i]
      if (!t || typeof t !== "object") continue
      items.push({
        id: t.trapId || t.id || String(i),
        trapName: t.trapName || t.name || t.trapId || "Radar",
        holder: t.holder || "Piloto",
        vehicle: t.vehicle || "",
        speedKmh: Math.floor(Number(t.speedKmh) || 0),
      })
    }
  } else if (raw && typeof raw === "object") {
    for (const [key, t] of Object.entries(raw)) {
      if (!t || typeof t !== "object") continue
      items.push({
        id: t.trapId || key,
        trapName: t.trapName || t.name || key,
        holder: t.holder || "Piloto",
        vehicle: t.vehicle || "",
        speedKmh: Math.floor(Number(t.speedKmh) || 0),
      })
    }
  }
  return items.filter(t => t.speedKmh > 0).sort((a, b) => b.speedKmh - a.speedKmh)
})

// Performance Actions
async function setPerfProfile(prof) {
  if (!prof || updatingPerfProfile.value) return
  const prev = props.nohesi.perf.perfProfile
  emit("patch-nohesi", { perf: { perfProfile: prof.id } })
  updatingPerfProfile.value = true
  emit("lock-field", { field: "perfProfile", locked: true })
  try {
    const res = await nohesiMain.setPerfProfile(prof.id)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { perf: { perfProfile: prev } })
      emit("toast", { text: "Não foi possível alterar o perfil de performance.", kind: "error" })
      return
    }
    emit("toast", { text: `Perfil de performance: ${prof.label}`, kind: "success" })
  } catch (err) {
    emit("patch-nohesi", { perf: { perfProfile: prev } })
    emit("toast", { text: "Não foi possível alterar o perfil de performance.", kind: "error" })
  } finally {
    updatingPerfProfile.value = false
    emit("lock-field", { field: "perfProfile", locked: false })
  }
}

async function setTargetFps(fps) {
  const next = Math.floor(Number(fps) || 70)
  if (updatingTargetFps.value || props.nohesi.perf.targetFps === next) return
  const prev = props.nohesi.perf.targetFps
  emit("patch-nohesi", { perf: { targetFps: next } })
  updatingTargetFps.value = true
  emit("lock-field", { field: "targetFps", locked: true })
  try {
    const res = await nohesiMain.setTargetFps(next)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { perf: { targetFps: prev } })
      emit("toast", { text: "Não foi possível definir o alvo de FPS.", kind: "error" })
      return
    }
    emit("toast", { text: `Alvo de FPS definido para ${next} FPS`, kind: "info" })
  } catch (err) {
    emit("patch-nohesi", { perf: { targetFps: prev } })
    emit("toast", { text: "Não foi possível definir o alvo de FPS.", kind: "error" })
  } finally {
    updatingTargetFps.value = false
    emit("lock-field", { field: "targetFps", locked: false })
  }
}

async function toggleAdaptiveFps() {
  try {
    await nohesiMain.toggleAdaptiveFps()
  } catch (err) {
    // ignore
  }
}

async function setLocalTrafficCap(val, label) {
  try {
    const res = await nohesiMain.setLocalTrafficCap(val)
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível alterar o limite local de tráfego.", kind: "error" })
      return
    }
    emit("toast", { text: `Limite local de tráfego: ${label}`, kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível alterar o limite local de tráfego.", kind: "error" })
  }
}

function setHudScale(opt) {
  if (!opt) return
  const next = parseHudScale(opt.val)
  hudScale.value = next
  try {
    window.localStorage?.setItem(HUD_SCALE_STORAGE_KEY, String(next))
  } catch (_) {}
  try {
    window.dispatchEvent(new CustomEvent("nohesi-hud-scale", { detail: next }))
  } catch (_) {}
  emit("toast", { text: `Escala da HUD: ${opt.label}`, kind: "info" })
}

function onHudScaleEvent(ev) {
  hudScale.value = parseHudScale(ev?.detail)
}

function onHudScaleStorage(ev) {
  if (ev && ev.key && ev.key !== HUD_SCALE_STORAGE_KEY) return
  hudScale.value = readHudScale()
}

async function restoreOriginalGraphics() {
  try {
    const res = await nohesiMain.restoreOriginalGraphics()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Sem backup gráfico para restaurar.", kind: "error" })
      return
    }
    emit("toast", { text: "Gráficos originais restaurados.", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível restaurar os gráficos.", kind: "error" })
  }
}

async function applyNoHesiLayout() {
  try {
    const res = await nohesiOs.applyNoHesiLayout()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível reativar o HUD NoHesi.", kind: "error" })
      return
    }
    emit("toast", { text: "HUD NoHesi reativado.", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível reativar o HUD NoHesi.", kind: "error" })
  }
}

// Mirror Actions
async function loadMirrorState() {
  if (!nohesiMirror || typeof nohesiMirror.getState !== "function") return
  try {
    const st = await nohesiMirror.getState()
    syncMirrorFromObj(st)
  } catch (err) {
    // ignore if mirror extension not loaded yet
  }
}

async function setMirrorMode(modeObj) {
  if (!modeObj || updatingMirrorMode.value || mirror.value.mode === modeObj.id) return
  const prevMode = mirror.value.mode
  const prevEnabled = mirror.value.enabled
  mirror.value.mode = modeObj.id
  mirror.value.enabled = modeObj.id !== "off"
  updatingMirrorMode.value = true
  try {
    const res = await nohesiMirror.setMode(modeObj.id)
    if (res == null || res === false || res?.ok === false) {
      mirror.value.mode = prevMode
      mirror.value.enabled = prevEnabled
      emit("toast", { text: res?.error || "Não foi possível alterar o modo dos retrovisores.", kind: "error" })
      return
    }
    const appliedMode = normalizeMirrorMode(res?.mode, res?.enabled) || modeObj.id
    mirror.value.mode = appliedMode
    mirror.value.enabled = appliedMode !== "off"
    const appliedLabel = MIRROR_MODES.find(m => m.id === appliedMode)?.label || modeObj.label
    emit("toast", {
      text:
        appliedMode === "off"
          ? "Retrovisores Virtuais 3D desligados."
          : `Retrovisores Virtuais 3D: ${appliedLabel}`,
      kind: "info",
    })
  } catch (err) {
    mirror.value.mode = prevMode
    mirror.value.enabled = prevEnabled
    emit("toast", { text: "Não foi possível alterar o modo dos retrovisores.", kind: "error" })
  } finally {
    updatingMirrorMode.value = false
  }
}

async function setMirrorQuality(qualityId, label) {
  const prev = mirror.value.quality
  mirror.value.quality = qualityId
  try {
    const res = await nohesiMirror.setQuality(qualityId)
    if (res === false || res?.ok === false) {
      mirror.value.quality = prev
      emit("toast", { text: "Não foi possível alterar a qualidade do retrovisor.", kind: "error" })
      return
    }
    emit("toast", { text: `Retrovisor: qualidade ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.quality = prev
    emit("toast", { text: "Não foi possível alterar a qualidade do retrovisor.", kind: "error" })
  }
}

async function setMirrorSize(sizeId, label) {
  const prev = mirror.value.size
  mirror.value.size = sizeId
  try {
    const res = await nohesiMirror.setSize(sizeId)
    if (res === false || res?.ok === false) {
      mirror.value.size = prev
      emit("toast", { text: "Não foi possível alterar o tamanho do retrovisor.", kind: "error" })
      return
    }
    if (typeof res?.size === "string" && res.size) {
      mirror.value.size = res.size
    }
    emit("toast", { text: `Retrovisor: tamanho ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.size = prev
    emit("toast", { text: "Não foi possível alterar o tamanho do retrovisor.", kind: "error" })
  }
}

async function setMirrorFov(fov) {
  const prev = mirror.value.fov
  mirror.value.fov = fov
  try {
    const res = await nohesiMirror.setFov(fov)
    if (res === false || res?.ok === false) {
      mirror.value.fov = prev
      emit("toast", { text: "Não foi possível alterar o FOV do retrovisor.", kind: "error" })
      return
    }
    emit("toast", { text: `Retrovisor: FOV ${fov}°`, kind: "info" })
  } catch (err) {
    mirror.value.fov = prev
    emit("toast", { text: "Não foi possível alterar o FOV do retrovisor.", kind: "error" })
  }
}

async function setMirrorPosition(posId, label) {
  const prev = mirror.value.position
  mirror.value.position = posId
  try {
    const res = await nohesiMirror.setPosition(posId)
    if (res === false || res?.ok === false) {
      mirror.value.position = prev
      emit("toast", { text: "Não foi possível alterar a posição do retrovisor.", kind: "error" })
      return
    }
    emit("toast", { text: `Retrovisor: posição ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.position = prev
    emit("toast", { text: "Não foi possível alterar a posição do retrovisor.", kind: "error" })
  }
}

// Duel Actions
async function startDuel(minutes) {
  if (!props.nohesi?.isMultiplayer) {
    emit("toast", { text: "Apenas Multiplayer: entra numa sala BeamMP para iniciar duelos.", kind: "warn" })
    return
  }
  try {
    const res = await nohesiMain.startDuel(minutes)
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível iniciar o desafio.", kind: "error" })
      return
    }
    emit("toast", { text: `Desafio de ${minutes} min iniciado!`, kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível iniciar o desafio.", kind: "error" })
  }
}

async function stopDuel() {
  try {
    const res = await nohesiMain.stopDuel()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível parar o desafio.", kind: "error" })
      return
    }
    emit("toast", { text: "Desafio parado.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível parar o desafio.", kind: "error" })
  }
}

onMounted(() => {
  hudScale.value = readHudScale()
  window.addEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.addEventListener("storage", onHudScaleStorage)
  if (props.nohesi?.mirror) syncMirrorFromObj(props.nohesi.mirror)
  loadMirrorState()
})

onUnmounted(() => {
  window.removeEventListener("nohesi-hud-scale", onHudScaleEvent)
  window.removeEventListener("storage", onHudScaleStorage)
})
</script>

<style scoped>
.nh-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.nh-scroll-panel {
  overflow-y: auto;
  padding-right: 4px;
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-kicker {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-field-label {
  display: block;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-surface-card {
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 9px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nh-system-grid {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 14px;
  align-items: start;
}

.nh-system-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.nh-card-head,
.nh-lb-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.nh-card-head h3,
.nh-lb-head h3 {
  margin: 2px 0 0;
  font-size: 15.5px;
  font-weight: 700;
  color: #ffffff;
}

.nh-fps-readout {
  text-align: right;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.nh-fps-readout strong {
  font-size: 16px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-fps-sub {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  font-weight: 600;
  color: #64748b;
}

.nh-fps-sub.is-boost {
  color: #fbbf24;
}

.nh-live-dot {
  position: relative;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  flex-shrink: 0;
}

.nh-live-dot::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: #10b981;
  opacity: 0.55;
  transform: scale(1);
  animation: nh-sys-dot-ping 2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  pointer-events: none;
}

.nh-live-dot.is-amber {
  background: #f59e0b;
}

.nh-live-dot.is-amber::after {
  background: #f59e0b;
}

.nh-live-dot.is-crimson {
  background: #e11d48;
}

.nh-live-dot.is-crimson::after {
  background: #e11d48;
}

.nh-live-dot.is-idle {
  background: #64748b;
}

.nh-live-dot.is-idle::after {
  display: none;
}

@keyframes nh-sys-dot-ping {
  0% {
    transform: scale(1);
    opacity: 0.6;
  }
  75%, 100% {
    transform: scale(2.35);
    opacity: 0;
  }
}

.nh-fps-readout.fps-good strong {
  color: #10b981;
}

.nh-fps-readout.fps-mid strong {
  color: #f59e0b;
}

.nh-fps-readout.fps-low strong {
  color: #fb7185;
}

.nh-hw-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 7px;
  background: #0d1016;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left: 2px solid #e11d48;
}

.nh-hw-spec {
  font-size: 11.5px;
  font-weight: 600;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.nh-hw-vram {
  flex-shrink: 0;
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 4px;
  background: #171d28;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
}

.nh-hw-vram.is-good {
  color: #10b981;
  border-color: rgba(16, 185, 129, 0.35);
}

.nh-hw-vram.is-mid {
  color: #f59e0b;
  border-color: rgba(245, 158, 11, 0.35);
}

.nh-hw-vram.is-low {
  color: #fb7185;
  border-color: rgba(225, 29, 72, 0.45);
}

.nh-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 7px;
  background: #0f131b;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.nh-setting-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-setting-copy strong {
  font-size: 13px;
  font-weight: 600;
  color: #f4f6f8;
}

.nh-setting-copy span {
  font-size: 11.5px;
  color: #64748b;
}

.nh-setting-block {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nh-field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-field-hint {
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
}

.nh-cap-row,
.nh-seg3-row {
  position: relative;
  display: grid;
  padding: 3px;
  border-radius: 7px;
  background: #0d1118;
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-sizing: border-box;
}

.nh-cap-row {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.nh-seg3-row {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.nh-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  border-radius: 5px;
  background: #ffffff;
  border: 1px solid #ffffff;
  box-sizing: border-box;
  pointer-events: none;
  z-index: 0;
  transform: translate3d(0, 0, 0);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease, border-color 0.18s ease, opacity 0.14s ease;
}

.nh-cap-row .nh-seg-pill {
  width: calc((100% - 6px) / 4);
}

.nh-seg3-row .nh-seg-pill {
  width: calc((100% - 6px) / 3);
}

.nh-seg-pill.is-off {
  background: rgba(225, 29, 72, 0.2);
  border-color: rgba(225, 29, 72, 0.58);
}

.nh-seg-pill.is-hidden {
  opacity: 0;
}

.nh-cap-btn {
  position: relative;
  z-index: 1;
  height: 27px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: #94a3b8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: color 0.16s ease, transform 0.1s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-cap-btn:hover:not(:disabled):not(.is-active) {
  color: #f4f6f8;
}

.nh-cap-btn:active:not(:disabled) {
  transform: scale(0.96);
  transition-duration: 0.07s;
}

.nh-cap-btn.is-active {
  color: #090b0e;
  font-weight: 700;
}

.nh-toggle-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 11px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #171d28;
  color: #cbd5e1;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transform: translate3d(0, 0, 0);
  transition: transform 0.11s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.nh-toggle-pill:hover {
  border-color: rgba(255, 255, 255, 0.34);
  color: #ffffff;
}

.nh-toggle-pill:active {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-toggle-pill.is-on {
  border-color: rgba(16, 185, 129, 0.48);
  background: #142221;
  color: #ffffff;
}

.nh-toggle-dot {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #64748b;
  flex-shrink: 0;
  transition: background-color 0.16s ease;
}

.nh-toggle-pill.is-on .nh-toggle-dot {
  background: #10b981;
}

.nh-toggle-pill.is-on .nh-toggle-dot::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: #10b981;
  opacity: 0.55;
  transform: scale(1);
  animation: nh-sys-dot-ping 2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  pointer-events: none;
}

.nh-switch-track {
  position: relative;
  width: 28px;
  height: 15px;
  border-radius: 999px;
  background: #0d1118;
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-sizing: border-box;
  flex-shrink: 0;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}

.nh-switch-track.is-on {
  background: #10b981;
  border-color: #10b981;
}

.nh-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #94a3b8;
  transform: translate3d(0, 0, 0);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease;
}

.nh-switch-track.is-on .nh-switch-thumb {
  transform: translate3d(13px, 0, 0);
  background: #ffffff;
}

.nh-system-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding-top: 2px;
}

.nh-mirror-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nh-mirror-controls .is-dimmed {
  opacity: 0.56;
  transition: opacity 0.14s ease;
}

.nh-mirror-controls .is-dimmed:hover {
  opacity: 0.88;
}

.nh-mirror-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.nh-mirror-split.is-single {
  grid-template-columns: minmax(0, 1fr);
}

.nh-mirror-head-right {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.nh-mirror-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0d1016;
  color: #94a3b8;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}

.nh-mirror-status.is-live {
  border-color: rgba(16, 185, 129, 0.42);
  background: rgba(16, 185, 129, 0.12);
  color: #34d399;
}

.nh-shortcut-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 5px;
  background: #0d1016;
  border: 1px solid rgba(255, 255, 255, 0.09);
  font-size: 10.5px;
  font-weight: 600;
  color: #94a3b8;
  white-space: nowrap;
  flex-shrink: 0;
}

.nh-shortcut-pill kbd {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 3px;
  background: #171d28;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #f4f6f8;
}

.nh-cap-btn.is-off-active {
  color: #fda4af;
}

.nh-primary-btn {
  padding: 8px 14px;
  border-radius: 7px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #090b0e;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.11s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.nh-primary-btn:hover:not(:disabled) {
  background: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-primary-btn:active:not(:disabled) {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-primary-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.nh-secondary-btn {
  padding: 8px 14px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #151a22;
  color: #f4f6f8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.11s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-secondary-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.34);
  background: #1b222d;
}

.nh-secondary-btn:active:not(:disabled) {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-secondary-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.nh-danger-btn {
  padding: 8px 14px;
  border-radius: 7px;
  border: 1px solid rgba(225, 29, 72, 0.38);
  background: rgba(225, 29, 72, 0.09);
  color: #fda4af;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.11s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-danger-btn:hover {
  border-color: #e11d48;
  background: rgba(225, 29, 72, 0.2);
  color: #ffffff;
}

.nh-danger-btn:active {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.nh-stat-tile {
  padding: 11px 12px;
  border-radius: 8px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.nh-stat-tile:hover {
  border-color: rgba(255, 255, 255, 0.22);
  background: #161b26;
}

.nh-stat-tile span {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #64748b;
}

.nh-stat-tile strong {
  font-size: 16.5px;
  font-weight: 700;
  color: #ffffff;
}

.nh-duel-card.is-live {
  border-color: rgba(225, 29, 72, 0.45);
  border-left: 2px solid #e11d48;
}

.nh-duel-timer {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 15px;
  font-weight: 800;
  padding: 3px 10px;
  border-radius: 5px;
  background: rgba(225, 29, 72, 0.18);
  border: 1px solid rgba(225, 29, 72, 0.5);
  color: #fda4af;
}

.nh-duel-idle {
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
}

.nh-duel-solo-tag {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 3px 8px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #94a3b8;
  white-space: nowrap;
}

.nh-duel-live-row,
.nh-duel-idle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.nh-duel-leader {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-duel-leader strong {
  font-size: 13.5px;
  color: #ffffff;
}

.nh-duel-last {
  font-size: 12px;
  color: #94a3b8;
}

.nh-duel-last strong {
  color: #f4f6f8;
}

.nh-duel-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nh-duel-btn {
  padding: 6px 12px;
}

.nh-lb-count {
  font-size: 11.5px;
  color: #64748b;
}

.nh-empty-compact {
  padding: 18px 14px;
  text-align: center;
  border-radius: 7px;
  background: #0f131b;
  border: 1px dashed rgba(255, 255, 255, 0.09);
  font-size: 12px;
  color: #94a3b8;
}

.nh-lb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.nh-lb-table th {
  text-align: left;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #64748b;
  padding: 0 7px 7px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.nh-lb-table td {
  padding: 8px 7px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  color: #cbd5e1;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.nh-lb-table tbody tr:hover td {
  background: rgba(255, 255, 255, 0.045);
  color: #f8fafc;
}

.nh-lb-table tbody tr.is-local:hover td {
  background: rgba(255, 255, 255, 0.085);
}

.nh-lb-table tr:last-child td {
  border-bottom: none;
}

.nh-lb-table th.col-num,
.nh-lb-table td.col-num {
  text-align: right;
}

.nh-lb-table .col-rank {
  width: 28px;
  font-weight: 700;
  color: #64748b;
}

.nh-lb-table tr.is-top .col-rank {
  color: #e11d48;
}

.nh-lb-table tr.is-local td {
  color: #ffffff;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.055);
}

.nh-lb-table tr.is-local td:first-child {
  border-left: 2px solid #e11d48;
}

.nh-lb-table .col-name {
  color: #f4f6f8;
  font-weight: 600;
  max-width: 150px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-traps-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 2px;
}

.nh-trap-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 7px;
  background: #0d1016;
  border: 1px solid rgba(255, 255, 255, 0.06);
  transform: translate3d(0, 0, 0);
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background-color 0.16s ease;
}

.nh-trap-row:hover {
  border-color: rgba(16, 185, 129, 0.3);
  background: #121721;
  transform: translate3d(2px, 0, 0);
}

.nh-trap-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.nh-trap-copy strong {
  font-size: 12.5px;
  font-weight: 700;
  color: #f4f6f8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-trap-copy span {
  font-size: 11px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-trap-speed {
  font-size: 13px;
  font-weight: 800;
  color: #10b981;
  flex-shrink: 0;
}

.nh-scroll-panel::-webkit-scrollbar {
  width: 6px;
}

.nh-scroll-panel::-webkit-scrollbar-track {
  background: transparent;
}

.nh-scroll-panel::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12);
  border-radius: 999px;
}
</style>
