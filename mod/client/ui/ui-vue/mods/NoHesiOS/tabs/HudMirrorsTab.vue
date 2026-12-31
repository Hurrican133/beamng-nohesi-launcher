<template>
  <section class="nh-panel">
    <div class="nh-hud-grid">
      <!-- LEFT COLUMN: INTERACTIVE SAFE-ZONE HUD EDITOR -->
      <div class="nh-card nh-editor-card nh-stagger-1">
        <div class="nh-card-head">
          <div class="nh-head-title">
            <span class="nh-kicker">EDITOR VISUAL · ÁREA DE SEGURANÇA</span>
            <h3>Posição &amp; Escala da HUD</h3>
          </div>
          <div class="nh-head-right">
            <button type="button" class="nh-mini-btn" title="Repor posições e escalas padrão" @click="resetHudLayout">
              Repor Padrão
            </button>
            <button type="button" class="nh-mini-btn is-strong" @click="applyNoHesiLayout">
              Reativar HUD
            </button>
          </div>
        </div>

        <!-- Interactive 16:9 Mini-Screen Preview -->
        <div
          ref="previewRef"
          class="nh-preview-stage"
          @pointermove="onPreviewPointerMove"
          @pointerup="onPreviewPointerUp"
          @pointercancel="onPreviewPointerUp"
        >
          <div class="nh-preview-grid" aria-hidden="true" />
          <span class="nh-preview-tag">ARRASTA OS ELEMENTOS DENTRO DA ZONA SEGURA</span>

          <!-- Live Mirror Silhouettes (reflect mirror.mode & mirror.size) -->
          <div v-if="mirror.mode !== 'off'" class="nh-pv-mirror is-center" :class="'sz-' + mirror.size" aria-hidden="true">
            <span>CENTRAL</span>
          </div>
          <div v-if="mirror.mode === 'triple'" class="nh-pv-mirror is-left" :class="'sz-' + mirror.size" aria-hidden="true">
            <span>ESQ</span>
          </div>
          <div v-if="mirror.mode === 'triple'" class="nh-pv-mirror is-right" :class="'sz-' + mirror.size" aria-hidden="true">
            <span>DIR</span>
          </div>

          <!-- Safe-Zone Dashed Box for Currently Selected Widget -->
          <div class="nh-safe-box" :style="activeSafeBoxStyle" aria-hidden="true" />

          <!-- Draggable Widget 1: Score / Combo -->
          <button
            type="button"
            class="nh-pv-widget is-score"
            :class="{ 'is-selected': selectedWidget === 'score', 'is-dragging': draggingWidget === 'score' }"
            :style="getPreviewWidgetStyle('score')"
            @pointerdown.prevent="onWidgetPointerDown('score', $event)"
            @click="selectedWidget = 'score'"
          >
            <span class="nh-pv-w-kicker">SCORE</span>
            <strong class="nh-num">12 450 · x3.2</strong>
          </button>

          <!-- Draggable Widget 2: Telemetry (FPS / Ping) -->
          <button
            type="button"
            class="nh-pv-widget is-telemetry"
            :class="{ 'is-selected': selectedWidget === 'telemetry', 'is-dragging': draggingWidget === 'telemetry' }"
            :style="getPreviewWidgetStyle('telemetry')"
            @pointerdown.prevent="onWidgetPointerDown('telemetry', $event)"
            @click="selectedWidget = 'telemetry'"
          >
            <span class="nh-pv-dot" aria-hidden="true" />
            <strong class="nh-num">{{ nohesi.perf.fps || 97 }} FPS</strong>
          </button>

          <!-- Draggable Widget 3: Speedo / RPM -->
          <button
            type="button"
            class="nh-pv-widget is-speedo"
            :class="{ 'is-selected': selectedWidget === 'speedo', 'is-dragging': draggingWidget === 'speedo' }"
            :style="getPreviewWidgetStyle('speedo')"
            @pointerdown.prevent="onWidgetPointerDown('speedo', $event)"
            @click="selectedWidget = 'speedo'"
          >
            <span class="nh-pv-rpm" aria-hidden="true" />
            <div class="nh-pv-speedo-row nh-num">
              <span class="nh-pv-gear">4</span>
              <strong>248</strong>
              <span class="nh-pv-unit">KM/H</span>
            </div>
          </button>

          <!-- Minimap Reference Silhouette -->
          <div class="nh-pv-minimap" aria-hidden="true">
            <span>MAPA</span>
          </div>
        </div>

        <!-- Widget Selector Tabs (Sliding Indicator) -->
        <div class="nh-seg3 nh-seg-sliding" role="tablist" aria-label="Elemento da HUD">
          <span
            class="nh-seg-pill"
            :style="{ transform: `translate3d(${selectedWidgetIndex * 100}%, 0, 0)` }"
            aria-hidden="true"
          />
          <button
            v-for="w in HUD_WIDGETS"
            :key="w.id"
            type="button"
            role="tab"
            :aria-selected="selectedWidget === w.id"
            class="nh-seg-btn"
            :class="{ 'is-active': selectedWidget === w.id }"
            @click="selectedWidget = w.id"
          >
            {{ w.label }}
          </button>
        </div>

        <!-- Per-Widget Fine Sliders (Scale + Safe X + Safe Y) -->
        <div class="nh-sliders-box">
          <div class="nh-slider-row">
            <div class="nh-slider-head">
              <span class="nh-label">ESCALA · {{ activeWidgetMeta.label }}</span>
              <strong class="nh-num nh-val">{{ Math.round(activeWidgetState.scale * 100) }}%</strong>
            </div>
            <input
              type="range"
              class="nh-range"
              min="0.85"
              max="1.25"
              step="0.05"
              :value="activeWidgetState.scale"
              @input="onWidgetScaleInput($event)"
            />
          </div>

          <div class="nh-xy-grid">
            <div class="nh-slider-row">
              <div class="nh-slider-head">
                <span class="nh-label">POSIÇÃO HORIZONTAL (X)</span>
                <strong class="nh-num nh-val">{{ formatSignedPx(activeWidgetState.x) }}</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                :min="activeWidgetMeta.xMin"
                :max="activeWidgetMeta.xMax"
                step="2"
                :value="activeWidgetState.x"
                @input="onWidgetAxisInput('x', $event)"
              />
            </div>

            <div class="nh-slider-row">
              <div class="nh-slider-head">
                <span class="nh-label">POSIÇÃO VERTICAL (Y)</span>
                <strong class="nh-num nh-val">{{ formatSignedPx(activeWidgetState.y) }}</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                :min="activeWidgetMeta.yMin"
                :max="activeWidgetMeta.yMax"
                step="2"
                :value="activeWidgetState.y"
                @input="onWidgetAxisInput('y', $event)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT COLUMN: RETROVISORES VIRTUAIS 3D + PERFORMANCE RÁPIDA -->
      <div class="nh-col">
        <div class="nh-card nh-stagger-2">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">VISÃO TRASEIRA · GPU RENDER</span>
              <h3>Retrovisores Virtuais 3D</h3>
            </div>
            <div class="nh-head-right">
              <span class="nh-status-pill" :class="{ 'is-live': mirror.mode !== 'off' }">
                <span class="nh-dot-wrap" aria-hidden="true">
                  <span v-if="mirror.mode !== 'off'" class="nh-dot-pulse" />
                  <span class="nh-dot" :class="{ 'is-live': mirror.mode !== 'off' }" />
                </span>
                <span>{{ mirror.mode !== "off" ? "ATIVO" : "OFF" }}</span>
              </span>
              <kbd class="nh-kbd">Alt + M</kbd>
            </div>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">MODO DE ESPELHOS</span>
              <span class="nh-hint">{{ mirrorModeHint }}</span>
            </div>
            <div class="nh-seg3 nh-seg-sliding" role="radiogroup" aria-label="Modo dos Retrovisores">
              <span
                class="nh-seg-pill"
                :class="{ 'is-danger': mirror.mode === 'off' }"
                :style="{ transform: `translate3d(${mirrorModeIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="m in MIRROR_MODES"
                :key="m.id"
                type="button"
                role="radio"
                :aria-checked="mirror.mode === m.id"
                :disabled="updatingMirrorMode"
                class="nh-seg-btn"
                :class="{ 'is-active': mirror.mode === m.id, 'is-danger': m.id === 'off' && mirror.mode === 'off' }"
                @click="setMirrorMode(m)"
              >
                {{ m.label }}
              </button>
            </div>
          </div>

          <div class="nh-field" :class="{ 'is-dim': mirror.mode === 'off' }">
            <span class="nh-label">TAMANHO DOS RETROVISORES</span>
            <div class="nh-seg3 nh-seg-sliding" role="radiogroup" aria-label="Tamanho dos Retrovisores">
              <span
                class="nh-seg-pill"
                :style="{ transform: `translate3d(${mirrorSizeIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="sz in MIRROR_SIZES"
                :key="sz.id"
                type="button"
                role="radio"
                :aria-checked="mirror.size === sz.id"
                class="nh-seg-btn"
                :class="{ 'is-active': mirror.size === sz.id }"
                @click="setMirrorSize(sz.id, sz.label)"
              >
                {{ sz.label }}
              </button>
            </div>
          </div>

          <div class="nh-field" :class="{ 'is-dim': mirror.mode === 'off' }">
            <span class="nh-label">QUALIDADE DE RENDER</span>
            <div class="nh-seg3 nh-seg-sliding">
              <span
                class="nh-seg-pill"
                :style="{ transform: `translate3d(${mirrorQualityIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="q in MIRROR_QUALITIES"
                :key="q.id"
                type="button"
                class="nh-seg-btn"
                :class="{ 'is-active': mirror.quality === q.id }"
                @click="setMirrorQuality(q.id, q.label)"
              >
                {{ q.label }}
              </button>
            </div>
          </div>

          <div class="nh-split" :class="{ 'is-single': mirror.mode !== 'center', 'is-dim': mirror.mode === 'off' }">
            <div class="nh-field">
              <span class="nh-label">CAMPO DE VISÃO (FOV)</span>
              <div class="nh-seg3 nh-seg-sliding">
                <span
                  class="nh-seg-pill"
                  :style="{ transform: `translate3d(${mirrorFovIndex * 100}%, 0, 0)` }"
                  aria-hidden="true"
                />
                <button
                  v-for="fov in MIRROR_FOVS"
                  :key="fov"
                  type="button"
                  class="nh-seg-btn nh-num"
                  :class="{ 'is-active': mirror.fov === fov }"
                  @click="setMirrorFov(fov)"
                >
                  {{ fov }}°
                </button>
              </div>
            </div>

            <div v-if="mirror.mode === 'center'" class="nh-field">
              <span class="nh-label">POSIÇÃO (CENTRAL)</span>
              <div class="nh-seg3 nh-seg-sliding">
                <span
                  class="nh-seg-pill"
                  :style="{ transform: `translate3d(${mirrorPositionIndex * 100}%, 0, 0)` }"
                  aria-hidden="true"
                />
                <button
                  v-for="pos in MIRROR_POSITIONS"
                  :key="pos.id"
                  type="button"
                  class="nh-seg-btn"
                  :class="{ 'is-active': mirror.position === pos.id }"
                  @click="setMirrorPosition(pos.id, pos.label)"
                >
                  {{ pos.label }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="nh-card nh-stagger-3">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">RESUMO DE HARDWARE</span>
              <h3>Performance Rápida</h3>
            </div>
            <strong class="nh-fps nh-num" :class="fpsColorClass">{{ nohesi.perf.fps || "--" }} FPS</strong>
          </div>

          <div class="nh-hw-bar nh-num">
            <span>{{ hardwareTelemetryLine }}</span>
            <span v-if="vramFreeLabel" class="nh-vram">VRAM livre: {{ vramFreeLabel }}</span>
          </div>

          <button
            type="button"
            role="switch"
            :aria-checked="nohesi.perf.adaptiveFpsEnabled"
            class="nh-toggle-row"
            :class="{ 'is-on': nohesi.perf.adaptiveFpsEnabled }"
            @click="toggleAdaptiveFps"
          >
            <div class="nh-toggle-copy">
              <strong>Auto-FPS Adaptativo</strong>
              <span>Alvo: {{ nohesi.perf.targetFps }} FPS · Escalamento sem stutter</span>
            </div>
            <span class="nh-sw" :class="{ 'is-on': nohesi.perf.adaptiveFpsEnabled }"><span class="nh-sw-thumb" /></span>
          </button>

          <button type="button" class="nh-btn-ghost" @click="openGraphicsOptions">
            <span>Configurar Gráficos &amp; FFB em Opções</span>
            <span class="nh-arrow" aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue"
import { nohesiMain, nohesiMirror, nohesiOs } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
})

const emit = defineEmits(["toast", "patch-nohesi"])

const HUD_LAYOUT_STORAGE_KEY = "nohesi_hud_layout_v1"
const HUD_SCALE_STORAGE_KEY = "nohesi_hud_scale"

const HUD_WIDGETS = [
  { id: "score", label: "Score & Combo", xMin: -140, xMax: 140, yMin: -24, yMax: 96, baseLeftPct: 50, baseTopPct: 24 },
  { id: "speedo", label: "Velocímetro", xMin: -120, xMax: 40, yMin: -90, yMax: 24, baseLeftPct: 80, baseTopPct: 80 },
  { id: "telemetry", label: "Telemetria", xMin: -120, xMax: 30, yMin: -10, yMax: 80, baseLeftPct: 86, baseTopPct: 12 },
]

const MIRROR_MODES = [
  { id: "triple", label: "3 Espelhos" },
  { id: "center", label: "Só Central" },
  { id: "off", label: "Desligado" },
]

const MIRROR_SIZES = [
  { id: "compact", label: "Compacto" },
  { id: "normal", label: "Normal" },
  { id: "large", label: "Grande" },
]

const MIRROR_QUALITIES = [
  { id: "low", label: "Leve" },
  { id: "normal", label: "Normal" },
  { id: "high", label: "Nítido" },
]

const MIRROR_FOVS = [65, 80, 95]

const MIRROR_POSITIONS = [
  { id: "top_left", label: "Esq." },
  { id: "top_center", label: "Centro" },
  { id: "top_right", label: "Dir." },
]

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function getWidgetMeta(id) {
  return HUD_WIDGETS.find(w => w.id === id) || HUD_WIDGETS[0]
}

function loadStoredHudLayout() {
  let fallbackScale = 1.0
  try {
    const s = Number(window.localStorage?.getItem(HUD_SCALE_STORAGE_KEY))
    if (Number.isFinite(s) && s > 0) fallbackScale = clamp(s, 0.85, 1.25)
  } catch (_) {}

  const defaults = {
    score: { scale: fallbackScale, x: 0, y: 0 },
    speedo: { scale: fallbackScale, x: 0, y: 0 },
    telemetry: { scale: fallbackScale, x: 0, y: 0 },
  }
  try {
    const raw = window.localStorage?.getItem(HUD_LAYOUT_STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return defaults
    for (const meta of HUD_WIDGETS) {
      const w = parsed[meta.id]
      if (w && typeof w === "object") {
        defaults[meta.id] = {
          scale: clamp(Number(w.scale) || fallbackScale, 0.85, 1.25),
          x: clamp(Math.round(Number(w.x) || 0), meta.xMin, meta.xMax),
          y: clamp(Math.round(Number(w.y) || 0), meta.yMin, meta.yMax),
        }
      }
    }
  } catch (_) {}
  return defaults
}

const hudLayout = reactive(loadStoredHudLayout())
const selectedWidget = ref("score")
const previewRef = ref(null)
const draggingWidget = ref("")
let dragPointerId = null
let dragStartClientX = 0
let dragStartClientY = 0
let dragStartX = 0
let dragStartY = 0

const selectedWidgetIndex = computed(() =>
  Math.max(0, HUD_WIDGETS.findIndex(w => w.id === selectedWidget.value)),
)
const activeWidgetMeta = computed(() => getWidgetMeta(selectedWidget.value))
const activeWidgetState = computed(() => hudLayout[selectedWidget.value] || hudLayout.score)

const PREVIEW_SCALE_RATIO = 0.24 // 100px in-game ~= 24px on mini-stage

function persistAndBroadcastHudLayout() {
  const payload = {
    score: { ...hudLayout.score },
    speedo: { ...hudLayout.speedo },
    telemetry: { ...hudLayout.telemetry },
  }
  try {
    window.localStorage?.setItem(HUD_LAYOUT_STORAGE_KEY, JSON.stringify(payload))
  } catch (_) {}
  try {
    window.dispatchEvent(new CustomEvent("nohesi-hud-layout", { detail: payload }))
  } catch (_) {}
}

function getPreviewWidgetStyle(id) {
  const w = hudLayout[id]
  const dx = Math.round((w?.x || 0) * PREVIEW_SCALE_RATIO)
  const dy = Math.round((w?.y || 0) * PREVIEW_SCALE_RATIO)
  const sc = clamp(w?.scale || 1.0, 0.85, 1.25)
  return {
    transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sc})`,
  }
}

const activeSafeBoxStyle = computed(() => {
  const m = activeWidgetMeta.value
  const leftPx = m.xMin * PREVIEW_SCALE_RATIO
  const rightPx = m.xMax * PREVIEW_SCALE_RATIO
  const topPx = m.yMin * PREVIEW_SCALE_RATIO
  const bottomPx = m.yMax * PREVIEW_SCALE_RATIO
  const boxW = Math.max(48, rightPx - leftPx + 74)
  const boxH = Math.max(28, bottomPx - topPx + 30)
  const centerShiftX = (leftPx + rightPx) * 0.5
  const centerShiftY = (topPx + bottomPx) * 0.5
  return {
    left: `calc(${m.baseLeftPct}% + ${Math.round(centerShiftX)}px)`,
    top: `calc(${m.baseTopPct}% + ${Math.round(centerShiftY)}px)`,
    width: `${Math.round(boxW)}px`,
    height: `${Math.round(boxH)}px`,
  }
})

function onWidgetPointerDown(id, ev) {
  selectedWidget.value = id
  draggingWidget.value = id
  dragPointerId = ev.pointerId
  dragStartClientX = ev.clientX
  dragStartClientY = ev.clientY
  dragStartX = hudLayout[id].x
  dragStartY = hudLayout[id].y
  try {
    previewRef.value?.setPointerCapture?.(ev.pointerId)
  } catch (_) {}
}

function onPreviewPointerMove(ev) {
  if (!draggingWidget.value || ev.pointerId !== dragPointerId) return
  const id = draggingWidget.value
  const meta = getWidgetMeta(id)
  const dxScreen = (ev.clientX - dragStartClientX) / PREVIEW_SCALE_RATIO
  const dyScreen = (ev.clientY - dragStartClientY) / PREVIEW_SCALE_RATIO
  hudLayout[id].x = clamp(Math.round(dragStartX + dxScreen), meta.xMin, meta.xMax)
  hudLayout[id].y = clamp(Math.round(dragStartY + dyScreen), meta.yMin, meta.yMax)
  persistAndBroadcastHudLayout()
}

function onPreviewPointerUp(ev) {
  if (!draggingWidget.value || ev.pointerId !== dragPointerId) return
  draggingWidget.value = ""
  dragPointerId = null
  try {
    previewRef.value?.releasePointerCapture?.(ev.pointerId)
  } catch (_) {}
}

function onWidgetScaleInput(ev) {
  const val = clamp(Number(ev?.target?.value) || 1.0, 0.85, 1.25)
  hudLayout[selectedWidget.value].scale = Math.round(val * 20) / 20
  persistAndBroadcastHudLayout()
}

function onWidgetAxisInput(axis, ev) {
  const meta = activeWidgetMeta.value
  const raw = Math.round(Number(ev?.target?.value) || 0)
  hudLayout[selectedWidget.value][axis] =
    axis === "x" ? clamp(raw, meta.xMin, meta.xMax) : clamp(raw, meta.yMin, meta.yMax)
  persistAndBroadcastHudLayout()
}

function resetHudLayout() {
  for (const meta of HUD_WIDGETS) {
    hudLayout[meta.id].scale = 1.0
    hudLayout[meta.id].x = 0
    hudLayout[meta.id].y = 0
  }
  persistAndBroadcastHudLayout()
  emit("toast", { text: "Posições e escalas da HUD repostas para o padrão.", kind: "info" })
}

function formatSignedPx(v) {
  const n = Math.round(Number(v) || 0)
  return n > 0 ? `+${n} px` : `${n} px`
}

// ==================== Mirrors & Performance ====================
const updatingMirrorMode = ref(false)
const mirror = ref({
  enabled: true,
  mode: "triple",
  quality: "normal",
  size: "normal",
  fov: 80,
  position: "top_center",
})

function applyMirrorState(state) {
  if (!state || typeof state !== "object") return
  const rawMode = String(state.mode || (state.enabled === false ? "off" : "triple")).toLowerCase()
  const mode = rawMode === "off" || rawMode === "center" || rawMode === "triple" ? rawMode : "triple"
  const rawSize = String(state.size || "normal").toLowerCase()
  const size = rawSize === "compact" || rawSize === "large" ? rawSize : "normal"
  mirror.value = {
    enabled: mode !== "off",
    mode,
    quality: state.quality || "normal",
    size,
    fov: Number(state.fov) || 80,
    position: state.position || "top_center",
  }
}

watch(
  () => props.nohesi?.mirror,
  next => {
    if (next && typeof next === "object") applyMirrorState(next)
  },
  { deep: true },
)

const mirrorModeIndex = computed(() => Math.max(0, MIRROR_MODES.findIndex(m => m.id === mirror.value.mode)))
const mirrorSizeIndex = computed(() => Math.max(0, MIRROR_SIZES.findIndex(s => s.id === mirror.value.size)))
const mirrorQualityIndex = computed(() => Math.max(0, MIRROR_QUALITIES.findIndex(q => q.id === mirror.value.quality)))
const mirrorFovIndex = computed(() => Math.max(0, MIRROR_FOVS.indexOf(Number(mirror.value.fov))))
const mirrorPositionIndex = computed(() => Math.max(0, MIRROR_POSITIONS.findIndex(p => p.id === mirror.value.position)))

const mirrorModeHint = computed(() => {
  if (mirror.value.mode === "triple") return "Central + Laterais + LEDs Ângulo Morto"
  if (mirror.value.mode === "center") return "Apenas retrovisor central"
  return "Desligados (0% GPU)"
})

const fpsColorClass = computed(() => {
  const fps = Number(props.nohesi?.perf?.fps) || 0
  if (fps <= 0) return ""
  const target = Number(props.nohesi?.perf?.targetFps) || 70
  if (fps >= target) return "is-good"
  if (fps >= target - 12) return "is-warn"
  return "is-low"
})

const hardwareTelemetryLine = computed(() => {
  const hw = props.nohesi?.perf?.hardware || {}
  const parts = []
  if (hw.gpuName) parts.push(hw.gpuName)
  if (hw.gpuMemoryMB > 0) parts.push(`${Math.round(hw.gpuMemoryMB / 1024)} GB VRAM`)
  if (hw.adapterType) parts.push(hw.adapterType)
  return parts.length > 0 ? parts.join(" · ") : "Hardware detetado automaticamente"
})

const vramFreeLabel = computed(() => {
  const mb = Number(props.nohesi?.perf?.hardware?.vramAvailableMB) || 0
  if (mb <= 0) return ""
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`
})

async function setMirrorMode(m) {
  if (updatingMirrorMode.value) return
  const prev = { ...mirror.value }
  updatingMirrorMode.value = true
  mirror.value.mode = m.id
  mirror.value.enabled = m.id !== "off"
  try {
    const res = await nohesiMirror.setMode(m.id)
    if (res === false || res?.ok === false) {
      mirror.value = prev
      emit("toast", { text: "Não foi possível alterar os retrovisores.", kind: "error" })
      return
    }
    emit("toast", { text: `Retrovisores: ${m.label}`, kind: "info" })
  } catch (err) {
    mirror.value = prev
    emit("toast", { text: "Não foi possível alterar os retrovisores.", kind: "error" })
  } finally {
    updatingMirrorMode.value = false
  }
}

async function setMirrorSize(sizeId, label) {
  const prev = mirror.value.size
  mirror.value.size = sizeId
  try {
    const res = await nohesiMirror.setSize(sizeId)
    if (res === false || res?.ok === false) {
      mirror.value.size = prev
      emit("toast", { text: "Não foi possível alterar o tamanho.", kind: "error" })
      return
    }
    emit("toast", { text: `Tamanho dos retrovisores: ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.size = prev
  }
}

async function setMirrorQuality(quality, label) {
  const prev = mirror.value.quality
  mirror.value.quality = quality
  try {
    const res = await nohesiMirror.setQuality(quality)
    if (res === false || res?.ok === false) {
      mirror.value.quality = prev
      return
    }
    emit("toast", { text: `Qualidade dos retrovisores: ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.quality = prev
  }
}

async function setMirrorFov(fov) {
  const prev = mirror.value.fov
  mirror.value.fov = fov
  try {
    const res = await nohesiMirror.setFov(fov)
    if (res === false || res?.ok === false) {
      mirror.value.fov = prev
      return
    }
    emit("toast", { text: `FOV dos retrovisores: ${fov}°`, kind: "info" })
  } catch (err) {
    mirror.value.fov = prev
  }
}

async function setMirrorPosition(pos, label) {
  const prev = mirror.value.position
  mirror.value.position = pos
  try {
    const res = await nohesiMirror.setPosition(pos)
    if (res === false || res?.ok === false) {
      mirror.value.position = prev
      return
    }
    emit("toast", { text: `Posição do espelho central: ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.position = prev
  }
}

async function applyNoHesiLayout() {
  try {
    await nohesiOs.applyNoHesiLayout()
    emit("toast", { text: "HUD NoHesi reativada!", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível reativar a HUD.", kind: "error" })
  }
}

async function toggleAdaptiveFps() {
  const prev = props.nohesi.perf.adaptiveFpsEnabled
  emit("patch-nohesi", { perf: { adaptiveFpsEnabled: !prev } })
  try {
    const res = await nohesiMain.toggleAdaptiveFps()
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { perf: { adaptiveFpsEnabled: prev } })
      return
    }
    emit("toast", { text: !prev ? "Auto-FPS Adaptativo ativado." : "Auto-FPS Adaptativo desligado.", kind: "info" })
  } catch (err) {
    emit("patch-nohesi", { perf: { adaptiveFpsEnabled: prev } })
  }
}

async function openGraphicsOptions() {
  try {
    await nohesiOs.openBeamngOptions()
  } catch (err) {
    emit("toast", { text: "Não foi possível abrir Opções.", kind: "error" })
  }
}

onMounted(() => {
  nohesiMirror.getState().then(applyMirrorState).catch(() => {})
})

onUnmounted(() => {
  draggingWidget.value = ""
  dragPointerId = null
})
</script>

<style scoped>
@keyframes nhCardIn {
  from { opacity: 0; transform: translate3d(0, 8px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

@keyframes nhDotPulse {
  0% { transform: scale(1); opacity: 0.65; }
  100% { transform: scale(2.4); opacity: 0; }
}

.nh-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.nh-hud-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.95fr);
  gap: 14px;
}

.nh-col {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nh-card {
  background: #10141c;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  padding: 14px 15px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  animation: nhCardIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.nh-stagger-1 { animation-delay: 0ms; }
.nh-stagger-2 { animation-delay: 45ms; }
.nh-stagger-3 { animation-delay: 90ms; }

.nh-editor-card {
  height: 100%;
  box-sizing: border-box;
}

.nh-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nh-head-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.nh-kicker {
  display: block;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.13em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-card-head h3 {
  margin: 1px 0 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-num { font-variant-numeric: tabular-nums; }

.nh-mini-btn {
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  background: #161c28;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.12s ease, background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.nh-mini-btn:hover {
  background: #1e2636;
  border-color: rgba(255, 255, 255, 0.25);
  color: #ffffff;
  transform: translate3d(0, -1px, 0);
}

.nh-mini-btn:active { transform: scale(0.97); }

.nh-mini-btn.is-strong {
  background: #ffffff;
  color: #07090d;
  border-color: #ffffff;
  font-weight: 700;
}

.nh-mini-btn.is-strong:hover { background: #e2e8f0; color: #07090d; }

/* Interactive Mini-Screen Preview */
.nh-preview-stage {
  position: relative;
  flex: 1;
  min-height: 196px;
  border-radius: 9px;
  background: linear-gradient(180deg, #0b1019 0%, #07090d 62%, #0d121c 100%);
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
  user-select: none;
  touch-action: none;
}

.nh-preview-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 28px 28px;
  pointer-events: none;
}

.nh-preview-tag {
  position: absolute;
  left: 50%;
  top: 52%;
  transform: translate(-50%, -50%);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: rgba(148, 163, 184, 0.34);
  pointer-events: none;
  white-space: nowrap;
}

.nh-pv-mirror {
  position: absolute;
  background: rgba(19, 25, 35, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 7.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #64748b;
  pointer-events: none;
  transition: width 0.18s cubic-bezier(0.22, 1, 0.36, 1), height 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-pv-mirror.is-center { top: 6px; left: 50%; transform: translateX(-50%); width: 76px; height: 18px; }
.nh-pv-mirror.is-center.sz-compact { width: 64px; height: 15px; }
.nh-pv-mirror.is-center.sz-large { width: 88px; height: 21px; }

.nh-pv-mirror.is-left { top: 6px; left: 8px; width: 42px; height: 20px; }
.nh-pv-mirror.is-right { top: 28px; right: 8px; width: 42px; height: 20px; }
.nh-pv-mirror.is-left.sz-compact, .nh-pv-mirror.is-right.sz-compact { width: 34px; height: 16px; }
.nh-pv-mirror.is-left.sz-large, .nh-pv-mirror.is-right.sz-large { width: 48px; height: 23px; }

.nh-pv-minimap {
  position: absolute;
  left: 10px;
  bottom: 10px;
  width: 46px;
  height: 46px;
  border-radius: 999px;
  background: rgba(15, 20, 30, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 8px;
  font-weight: 700;
  color: #475569;
  pointer-events: none;
}

.nh-safe-box {
  position: absolute;
  transform: translate(-50%, -50%);
  border: 1px dashed rgba(225, 29, 72, 0.65);
  background: rgba(225, 29, 72, 0.06);
  border-radius: 6px;
  pointer-events: none;
  transition: left 0.18s cubic-bezier(0.22, 1, 0.36, 1), top 0.18s cubic-bezier(0.22, 1, 0.36, 1), width 0.18s ease, height 0.18s ease;
}

.nh-pv-widget {
  position: absolute;
  border-radius: 6px;
  background: rgba(13, 17, 23, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #f4f6f8;
  cursor: grab;
  padding: 4px 8px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nh-pv-widget:hover { border-color: rgba(255, 255, 255, 0.55); }
.nh-pv-widget.is-selected { border-color: #e11d48; background: rgba(225, 29, 72, 0.16); }
.nh-pv-widget.is-dragging { cursor: grabbing; border-color: #ffffff; }

.nh-pv-widget.is-score { top: 24%; left: 50%; margin-left: -52px; margin-top: -15px; width: 104px; }
.nh-pv-widget.is-telemetry { top: 12%; left: 86%; margin-left: -34px; margin-top: -11px; flex-direction: row; gap: 5px; width: 68px; }
.nh-pv-widget.is-speedo { top: 80%; left: 80%; margin-left: -46px; margin-top: -17px; width: 92px; padding: 5px 8px; }

.nh-pv-w-kicker { font-size: 7px; font-weight: 700; letter-spacing: 0.12em; color: #94a3b8; }
.nh-pv-widget strong { font-size: 10px; font-weight: 700; }
.nh-pv-dot { width: 5px; height: 5px; border-radius: 999px; background: #10b981; }
.nh-pv-rpm { width: 100%; height: 3px; border-radius: 2px; background: linear-gradient(90deg, #ffffff 0%, #f59e0b 70%, #e11d48 100%); margin-bottom: 2px; }
.nh-pv-speedo-row { display: flex; align-items: baseline; gap: 4px; }
.nh-pv-gear { font-size: 9px; font-weight: 800; color: #e11d48; }
.nh-pv-unit { font-size: 7px; color: #8292a8; }

/* Sliders */
.nh-sliders-box {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 10px 11px;
  border-radius: 8px;
  background: #141923;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.nh-xy-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.nh-slider-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.nh-val {
  font-size: 11px;
  font-weight: 700;
  color: #ffffff;
}

.nh-range {
  width: 100%;
  accent-color: #e11d48;
  cursor: pointer;
  margin: 0;
}

/* Status & Dots */
.nh-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  color: #94a3b8;
  background: #161b26;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.nh-status-pill.is-live {
  color: #34d399;
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.1);
}

.nh-dot-wrap {
  position: relative;
  width: 7px;
  height: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.nh-dot-pulse {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: #10b981;
  animation: nhDotPulse 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.nh-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #64748b;
  position: relative;
}

.nh-dot.is-live { background: #10b981; }

.nh-kbd {
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 7px;
  border-radius: 5px;
  background: #161c28;
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #cbd5e1;
}

/* Sliding Segmented Controls */
.nh-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: opacity 0.16s ease;
}

.nh-field.is-dim, .nh-split.is-dim { opacity: 0.42; }

.nh-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-label {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.11em;
  color: #8292a8;
  text-transform: uppercase;
}

.nh-hint { font-size: 10.5px; color: #64748b; }

.nh-seg3 {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  background: #0b0e14;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  padding: 3px;
}

.nh-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  border-radius: 6px;
  background: #ffffff;
  pointer-events: none;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.16s ease;
}

.nh-seg-pill.is-danger { background: #e11d48; }

.nh-seg-btn {
  position: relative;
  z-index: 1;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.16s ease, transform 0.1s ease;
}

.nh-seg-btn:hover { color: #ffffff; }
.nh-seg-btn:active { transform: scale(0.97); }
.nh-seg-btn.is-active { color: #07090d; font-weight: 700; }
.nh-seg-btn.is-active.is-danger { color: #ffffff; }

.nh-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.nh-split.is-single { grid-template-columns: 1fr; }

/* Hardware / Perf */
.nh-fps { font-size: 16px; font-weight: 700; color: #f4f6f8; }
.nh-fps.is-good { color: #34d399; }
.nh-fps.is-warn { color: #fbbf24; }
.nh-fps.is-low { color: #fb7185; }

.nh-hw-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  background: #141923;
  border: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 11px;
  color: #cbd5e1;
}

.nh-vram { color: #34d399; font-weight: 600; flex-shrink: 0; }

.nh-toggle-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 8px;
  background: #141923;
  border: 1px solid rgba(255, 255, 255, 0.07);
  color: #f4f6f8;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.12s ease;
}

.nh-toggle-row:hover { background: #19202e; transform: translate3d(0, -1px, 0); }
.nh-toggle-row:active { transform: scale(0.99); }
.nh-toggle-row.is-on { border-color: rgba(16, 185, 129, 0.35); }

.nh-toggle-copy { display: flex; flex-direction: column; gap: 2px; }
.nh-toggle-copy strong { font-size: 12px; font-weight: 700; }
.nh-toggle-copy span { font-size: 10.5px; color: #8292a8; }

.nh-sw {
  width: 34px;
  height: 18px;
  border-radius: 999px;
  background: #283244;
  position: relative;
  flex-shrink: 0;
  transition: background-color 0.18s ease;
}

.nh-sw.is-on { background: #10b981; }

.nh-sw-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-sw.is-on .nh-sw-thumb { transform: translate3d(16px, 0, 0); }

.nh-btn-ghost {
  width: 100%;
  height: 34px;
  padding: 0 13px;
  border-radius: 7px;
  background: #151a24;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.14s ease;
}

.nh-btn-ghost:hover {
  background: #1d2534;
  border-color: rgba(255, 255, 255, 0.26);
  transform: translate3d(0, -1px, 0);
}

.nh-btn-ghost:active { transform: scale(0.985); }

.nh-arrow {
  display: inline-block;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-btn-ghost:hover .nh-arrow { transform: translate3d(3px, 0, 0); }
</style>
