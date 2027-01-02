<template>
  <section class="nh-panel">
    <div class="nh-hud-grid">
      <!-- LEFT COLUMN: FULL 7-ELEMENT INTERACTIVE HUD & MIRRORS EDITOR -->
      <div class="nh-card nh-editor-card nh-stagger-1">
        <div class="nh-card-head">
          <div class="nh-head-title">
            <span class="nh-kicker">EDITOR VISUAL · 7 ELEMENTOS INTERATIVOS</span>
            <h3>Posição &amp; Escala da HUD e Espelhos</h3>
          </div>
          <div class="nh-head-right">
            <button
              type="button"
              class="nh-mini-btn"
              title="Repor posições e escalas de toda a HUD e dos 3 espelhos"
              @click="resetAllLayouts"
            >
              Repor Tudo
            </button>
            <button type="button" class="nh-mini-btn is-strong" @click="applyNoHesiLayout">
              Reativar HUD
            </button>
          </div>
        </div>

        <!-- Enlarged Interactive 1:1 Aspect-Matched Monitor Preview -->
        <div class="nh-preview-wrap">
          <div
            ref="previewRef"
            class="nh-preview-stage"
            :style="previewStageStyle"
            @pointermove="onPreviewPointerMove"
            @pointerup="onPreviewPointerUp"
            @pointercancel="onPreviewPointerUp"
          >
            <div class="nh-preview-grid" aria-hidden="true" />
            <span class="nh-preview-aspect-pill nh-num">{{ viewportW }}×{{ viewportH }} · {{ aspectRatioLabel }}</span>
            <span class="nh-preview-tag">ARRASTA QUALQUER ELEMENTO DA HUD OU ESPELHO</span>

            <!-- Safe-Zone Dashed Box for Currently Selected Element -->
            <div class="nh-safe-box" :style="activeSafeBoxStyle" aria-hidden="true" />
            <div
              v-if="selectedWidget === 'mirror_left' || selectedWidget === 'mirror_right'"
              class="nh-half-divider"
              aria-hidden="true"
            />

            <!-- Draggable Mirror 1: Left -->
            <button
              type="button"
              class="nh-pv-widget is-mirror is-mirror-left"
              :class="[
                'sz-' + mirror.size,
                {
                  'is-selected': selectedWidget === 'mirror_left',
                  'is-dragging': draggingWidget === 'mirror_left',
                  'is-mirror-off': mirror.mode !== 'triple',
                },
              ]"
              :style="getPreviewWidgetStyle('mirror_left')"
              @pointerdown.prevent="onWidgetPointerDown('mirror_left', $event)"
              @click="selectedWidget = 'mirror_left'"
            >
              <span class="nh-pv-mirror-label">ESQ</span>
            </button>

            <!-- Draggable Mirror 2: Center -->
            <button
              type="button"
              class="nh-pv-widget is-mirror is-mirror-center"
              :class="[
                'sz-' + mirror.size,
                {
                  'is-selected': selectedWidget === 'mirror_center',
                  'is-dragging': draggingWidget === 'mirror_center',
                  'is-mirror-off': mirror.mode === 'off',
                },
              ]"
              :style="getPreviewWidgetStyle('mirror_center')"
              @pointerdown.prevent="onWidgetPointerDown('mirror_center', $event)"
              @click="selectedWidget = 'mirror_center'"
            >
              <span class="nh-pv-mirror-label">CENTRAL</span>
            </button>

            <!-- Draggable Mirror 3: Right -->
            <button
              type="button"
              class="nh-pv-widget is-mirror is-mirror-right"
              :class="[
                'sz-' + mirror.size,
                {
                  'is-selected': selectedWidget === 'mirror_right',
                  'is-dragging': draggingWidget === 'mirror_right',
                  'is-mirror-off': mirror.mode !== 'triple',
                },
              ]"
              :style="getPreviewWidgetStyle('mirror_right')"
              @pointerdown.prevent="onWidgetPointerDown('mirror_right', $event)"
              @click="selectedWidget = 'mirror_right'"
            >
              <span class="nh-pv-mirror-label">DIR</span>
            </button>

            <!-- Draggable HUD 1: Score / Combo -->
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

            <!-- Draggable HUD 2: Telemetry (FPS / Ping) -->
            <button
              type="button"
              class="nh-pv-widget is-telemetry"
              :class="{ 'is-selected': selectedWidget === 'telemetry', 'is-dragging': draggingWidget === 'telemetry' }"
              :style="getPreviewWidgetStyle('telemetry')"
              @pointerdown.prevent="onWidgetPointerDown('telemetry', $event)"
              @click="selectedWidget = 'telemetry'"
            >
              <span class="nh-pv-dot" aria-hidden="true" />
              <strong class="nh-num">{{ nohesi?.perf?.fps || 97 }} FPS</strong>
            </button>

            <!-- Draggable HUD 3: Speedo / RPM -->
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

            <!-- Draggable HUD 4: Minimap -->
            <button
              type="button"
              class="nh-pv-widget is-minimap"
              :class="{
                'is-selected': selectedWidget === 'minimap',
                'is-dragging': draggingWidget === 'minimap',
                'is-hud-hidden': minimapHidden,
              }"
              :style="getPreviewWidgetStyle('minimap')"
              @pointerdown.prevent="onWidgetPointerDown('minimap', $event)"
              @click="selectedWidget = 'minimap'"
            >
              <span class="nh-pv-map-ring" aria-hidden="true" />
              <span class="nh-pv-map-label">{{ minimapHidden ? "OFF" : "MAPA" }}</span>
            </button>
          </div>
        </div>

        <!-- 7-Element Selector: Row 1 (4 HUD) + Row 2 (3 Mirrors) with GPU Sliding Pills -->
        <div class="nh-selector-stack">
          <div class="nh-seg4 nh-seg-sliding" role="tablist" aria-label="Elementos da HUD" data-gp-inset>
            <span
              v-if="selectedHudIndex >= 0"
              class="nh-seg-pill nh-seg-pill-4"
              :style="{ transform: `translate3d(${selectedHudIndex * 100}%, 0, 0)` }"
              aria-hidden="true"
            />
            <button
              v-for="w in HUD_ELEMENTS"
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

          <div class="nh-seg3 nh-seg-sliding" role="tablist" aria-label="Espelhos Virtuais 3D" data-gp-inset>
            <span
              v-if="selectedMirrorIndex >= 0"
              class="nh-seg-pill is-accent"
              :style="{ transform: `translate3d(${selectedMirrorIndex * 100}%, 0, 0)` }"
              aria-hidden="true"
            />
            <button
              v-for="w in MIRROR_ELEMENTS"
              :key="w.id"
              type="button"
              role="tab"
              :aria-selected="selectedWidget === w.id"
              class="nh-seg-btn"
              :class="{ 'is-active': selectedWidget === w.id, 'is-accent-text': selectedWidget === w.id }"
              @click="selectedWidget = w.id"
            >
              {{ w.label }}
            </button>
          </div>
        </div>

        <!-- Per-Element Fine Sliders (Scale + Safe X + Safe Y) -->
        <div class="nh-sliders-box">
          <div class="nh-slider-row">
            <div class="nh-slider-head">
              <span class="nh-label">
                ESCALA · {{ activeWidgetMeta.label }}
                <span class="nh-kind-badge" :class="activeWidgetMeta.kind === 'mirror' ? 'is-mirror' : 'is-hud'">
                  {{ activeWidgetMeta.kind === "mirror" ? "ESPELHO 3D" : "HUD" }}
                </span>
              </span>
              <div class="nh-slider-head-right">
                <strong class="nh-num nh-val">{{ Math.round(activeWidgetState.scale * 100) }}%</strong>
                <span class="nh-num nh-px-badge">{{ activeWidgetPixelLabel }}</span>
                <button
                  type="button"
                  class="nh-inline-reset"
                  title="Repor apenas este elemento"
                  @click="resetSelectedElement"
                >
                  Repor
                </button>
              </div>
            </div>
            <input
              type="range"
              class="nh-range"
              :min="activeWidgetMeta.scaleMin"
              :max="activeWidgetMeta.scaleMax"
              step="0.05"
              :value="activeWidgetState.scale"
              :style="{ '--nh-range-progress': rangePct(activeWidgetState.scale, activeWidgetMeta.scaleMin, activeWidgetMeta.scaleMax) }"
              :aria-label="`Escala de ${activeWidgetMeta.label}`"
              @pointerdown="onWidgetSliderStart"
              @pointerup="onWidgetSliderEnd"
              @pointercancel="onWidgetSliderEnd"
              @blur="onWidgetSliderEnd"
              @input="onWidgetScaleInput($event)"
              @change="onWidgetSliderCommit"
            />
          </div>

          <div class="nh-xy-grid">
            <div class="nh-slider-row">
              <div class="nh-slider-head">
                <span class="nh-label">POSIÇÃO HORIZONTAL (X)</span>
                <strong class="nh-num nh-val">{{ formatPct(activeWidgetState.x) }}</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                :min="activeWidgetMeta.xMin"
                :max="activeWidgetMeta.xMax"
                step="0.5"
                :value="activeWidgetState.x"
                :style="{ '--nh-range-progress': rangePct(activeWidgetState.x, activeWidgetMeta.xMin, activeWidgetMeta.xMax) }"
                aria-label="Posição Horizontal X"
                @pointerdown="onWidgetSliderStart"
                @pointerup="onWidgetSliderEnd"
                @pointercancel="onWidgetSliderEnd"
                @blur="onWidgetSliderEnd"
                @input="onWidgetAxisInput('x', $event)"
                @change="onWidgetSliderCommit"
              />
            </div>

            <div class="nh-slider-row">
              <div class="nh-slider-head">
                <span class="nh-label">POSIÇÃO VERTICAL (Y)</span>
                <strong class="nh-num nh-val">{{ formatPct(activeWidgetState.y) }}</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                :min="activeWidgetMeta.yMin"
                :max="activeWidgetMeta.yMax"
                step="0.5"
                :value="activeWidgetState.y"
                :style="{ '--nh-range-progress': rangePct(activeWidgetState.y, activeWidgetMeta.yMin, activeWidgetMeta.yMax) }"
                aria-label="Posição Vertical Y"
                @pointerdown="onWidgetSliderStart"
                @pointerup="onWidgetSliderEnd"
                @pointercancel="onWidgetSliderEnd"
                @blur="onWidgetSliderEnd"
                @input="onWidgetAxisInput('y', $event)"
                @change="onWidgetSliderCommit"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT COLUMN: 3D VIRTUAL MIRRORS + HUD VISIBILITY & APPS -->
      <div class="nh-col nh-stagger-2">
        <div class="nh-card nh-mirrors-card">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">VISÃO TRASEIRA · GPU RENDER</span>
              <h3>Retrovisores Virtuais 3D</h3>
            </div>
            <div class="nh-head-right">
              <span class="nh-status-pill" :class="{ 'is-live': mirror.mode !== 'off' }">
                <span class="nh-dot-wrap" aria-hidden="true">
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
            <div class="nh-seg3 nh-seg-sliding" role="radiogroup" aria-label="Modo dos Retrovisores" data-gp-inset>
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
            <div class="nh-field-head">
              <span class="nh-label">TAMANHO BASE</span>
              <span class="nh-hint">Combina com a escala individual</span>
            </div>
            <div class="nh-seg3 nh-seg-sliding" role="radiogroup" aria-label="Tamanho dos Retrovisores" data-gp-inset>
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
            <div class="nh-field-head">
              <span class="nh-label">QUALIDADE DE RENDER</span>
              <span class="nh-hint">Resolução interna GPU dos espelhos</span>
            </div>
            <div class="nh-seg3 nh-seg-sliding" role="radiogroup" aria-label="Qualidade de Render" data-gp-inset>
              <span
                class="nh-seg-pill"
                :style="{ transform: `translate3d(${mirrorQualityIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="q in MIRROR_QUALITIES"
                :key="q.id"
                type="button"
                role="radio"
                :aria-checked="mirror.quality === q.id"
                class="nh-seg-btn"
                :class="{ 'is-active': mirror.quality === q.id }"
                @click="setMirrorQuality(q.id, q.label)"
              >
                {{ q.label }}
              </button>
            </div>
          </div>

          <div class="nh-field" :class="{ 'is-dim': mirror.mode === 'off' }">
            <div class="nh-field-head">
              <span class="nh-label">CAMPO DE VISÃO (FOV)</span>
              <span class="nh-hint">Abertura da câmara traseira</span>
            </div>
            <div class="nh-seg3 nh-seg-sliding" role="radiogroup" aria-label="Campo de Visão" data-gp-inset>
              <span
                class="nh-seg-pill"
                :style="{ transform: `translate3d(${mirrorFovIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="fov in MIRROR_FOVS"
                :key="fov"
                type="button"
                role="radio"
                :aria-checked="mirror.fov === fov"
                class="nh-seg-btn nh-num"
                :class="{ 'is-active': mirror.fov === fov }"
                @click="setMirrorFov(fov)"
              >
                {{ fov }}°
              </button>
            </div>
          </div>

          <div v-if="mirror.mode === 'center'" class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">POSIÇÃO ÂNCORA (CENTRAL)</span>
              <span class="nh-hint">Ponto base do espelho central</span>
            </div>
            <div class="nh-seg3 nh-seg-sliding" role="radiogroup" aria-label="Posição do Espelho Central" data-gp-inset>
              <span
                class="nh-seg-pill"
                :style="{ transform: `translate3d(${mirrorPositionIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="pos in MIRROR_POSITIONS"
                :key="pos.id"
                type="button"
                role="radio"
                :aria-checked="mirror.position === pos.id"
                class="nh-seg-btn"
                :class="{ 'is-active': mirror.position === pos.id }"
                @click="setMirrorPosition(pos.id, pos.label)"
              >
                {{ pos.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- Card 2: Minimapa & Ferramentas HUD -->
        <div class="nh-card nh-hud-tools-card">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">VISIBILIDADE &amp; WIDGETS BEAMNG</span>
              <h3>HUD em Condução</h3>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            :aria-checked="!minimapHidden"
            class="nh-toggle-row"
            :class="{ 'is-on': !minimapHidden }"
            @click="setMinimapHidden(!minimapHidden)"
          >
            <div class="nh-toggle-copy">
              <strong>Minimapa em Condução</strong>
              <span>{{ minimapHidden ? "Oculto na HUD (+FPS)" : "Ligado · Alternância instantânea na HUD" }}</span>
            </div>
            <div class="nh-toggle-right">
              <span class="nh-state-pill" :class="{ 'is-on': !minimapHidden }">
                {{ minimapHidden ? "Oculto" : "Ligado" }}
              </span>
              <span class="nh-switch" :class="{ 'is-on': !minimapHidden }" aria-hidden="true">
                <span class="nh-switch-thumb" />
              </span>
            </div>
          </button>

          <button
            type="button"
            class="nh-action-row"
            :disabled="openingHudApps"
            @click="openHudAppsEditor"
          >
            <div class="nh-action-copy">
              <span class="nh-action-tag">INTERFACE BEAMNG</span>
              <strong>Editor de Apps HUD</strong>
              <span>Mover, redimensionar ou adicionar widgets nativos ao ecrã de condução.</span>
            </div>
            <span class="nh-action-arrow" aria-hidden="true">{{ openingHudApps ? "..." : "→" }}</span>
          </button>

          <div class="nh-mirror-tip">
            <span class="nh-tip-dot" aria-hidden="true" />
            <span>
              Arrasta os <strong>3 espelhos 3D</strong> e os <strong>4 módulos da HUD</strong> no ecrã ao lado e afina a escala individual em tempo real.
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue"
import { nohesiMirror, nohesiOs, setCEFTyping } from "../shared/nohesiBridge.js"
import { registerTabNavHandler } from "../shared/useGamepadNav.js"

const props = defineProps({
  nohesi: { type: Object, default: () => ({}) },
})

const emit = defineEmits(["toast", "patch-nohesi"])

const HUD_LAYOUT_STORAGE_KEY = "nohesi_hud_layout_v3"
const MINIMAP_HIDDEN_STORAGE_KEY = "nohesi_minimap_hidden"
const MIRROR_SYNC_THROTTLE_MS = 40
const VIEWPORT_EDGE_PAD = 10

const ALL_ELEMENTS = [
  {
    id: "score",
    label: "Score & Combo",
    kind: "hud",
    xMin: 2,
    xMax: 98,
    yMin: 2,
    yMax: 98,
    scaleMin: 0.5,
    scaleMax: 2.0,
    defX: 50,
    defY: 16,
    defScale: 1.0,
  },
  {
    id: "speedo",
    label: "Velocímetro",
    kind: "hud",
    xMin: 2,
    xMax: 98,
    yMin: 2,
    yMax: 98,
    scaleMin: 0.5,
    scaleMax: 2.0,
    defX: 89,
    defY: 86,
    defScale: 1.0,
  },
  {
    id: "telemetry",
    label: "Telemetria",
    kind: "hud",
    xMin: 2,
    xMax: 98,
    yMin: 2,
    yMax: 98,
    scaleMin: 0.5,
    scaleMax: 2.0,
    defX: 24,
    defY: 3.5,
    defScale: 1.0,
  },
  {
    id: "minimap",
    label: "Minimapa",
    kind: "hud",
    xMin: 2,
    xMax: 98,
    yMin: 2,
    yMax: 98,
    scaleMin: 0.5,
    scaleMax: 2.0,
    defX: 8,
    defY: 84,
    defScale: 1.0,
  },
  {
    id: "mirror_left",
    label: "Espelho Esq.",
    kind: "mirror",
    mirrorSlot: "left",
    xMin: 2,
    xMax: 48,
    yMin: 2,
    yMax: 96,
    scaleMin: 0.5,
    scaleMax: 2.0,
    defX: 8,
    defY: 2,
    defScale: 1.0,
  },
  {
    id: "mirror_center",
    label: "Espelho Central",
    kind: "mirror",
    mirrorSlot: "center",
    xMin: 2,
    xMax: 98,
    yMin: 2,
    yMax: 96,
    scaleMin: 0.5,
    scaleMax: 2.0,
    defX: 50,
    defY: 2,
    defScale: 1.0,
  },
  {
    id: "mirror_right",
    label: "Espelho Dir.",
    kind: "mirror",
    mirrorSlot: "right",
    xMin: 52,
    xMax: 98,
    yMin: 2,
    yMax: 96,
    scaleMin: 0.5,
    scaleMax: 2.0,
    defX: 92,
    defY: 2,
    defScale: 1.0,
  },
]

const HUD_ELEMENTS = ALL_ELEMENTS.filter(el => el.kind === "hud")
const MIRROR_ELEMENTS = ALL_ELEMENTS.filter(el => el.kind === "mirror")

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

function rangePct(val, min, max) {
  const span = Number(max) - Number(min)
  if (!Number.isFinite(span) || span <= 0) return "0%"
  const pct = clamp(((Number(val) - Number(min)) / span) * 100, 0, 100)
  return `${pct.toFixed(1)}%`
}

function getWidgetMeta(id) {
  return ALL_ELEMENTS.find(w => w.id === id) || ALL_ELEMENTS[0]
}

function roundScale(v, lo, hi) {
  const clamped = clamp(Number(v) || 1.0, lo, hi)
  return Math.round(clamped * 20) / 20
}

function roundCoord(v, lo, hi) {
  const num = Number(v)
  const clamped = clamp(Number.isFinite(num) ? num : lo, lo, hi)
  return Math.round(clamped * 2) / 2
}

function readMinimapHiddenPref() {
  try {
    return window.localStorage?.getItem(MINIMAP_HIDDEN_STORAGE_KEY) === "1"
  } catch (_) {
    return false
  }
}

const minimapHidden = ref(readMinimapHiddenPref())
const openingHudApps = ref(false)

function setMinimapHidden(hidden) {
  const nextHidden = Boolean(hidden)
  minimapHidden.value = nextHidden
  try {
    window.localStorage?.setItem(MINIMAP_HIDDEN_STORAGE_KEY, nextHidden ? "1" : "0")
  } catch (_) {}
  try {
    window.dispatchEvent(new CustomEvent("nohesi-minimap-visibility", { detail: { hidden: nextHidden } }))
  } catch (_) {}
  emit("toast", {
    text: nextHidden ? "Minimapa oculto em condução (+FPS)." : "Minimapa em condução ligado.",
    kind: "info",
  })
}

function onMinimapStorageSync(ev) {
  if (ev && ev.key && ev.key !== MINIMAP_HIDDEN_STORAGE_KEY) return
  minimapHidden.value = readMinimapHiddenPref()
}

function onMinimapVisibilitySync(ev) {
  const detail = ev?.detail
  if (typeof detail === "boolean") {
    minimapHidden.value = detail
  } else if (detail && typeof detail === "object" && typeof detail.hidden === "boolean") {
    minimapHidden.value = detail.hidden
  } else {
    minimapHidden.value = readMinimapHiddenPref()
  }
}

async function openHudAppsEditor() {
  if (openingHudApps.value) return
  setCEFTyping(false)
  openingHudApps.value = true
  try {
    const res = await nohesiOs.openBeamNGMenu("hudApps")
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || 'Não foi possível abrir "Editor de Apps HUD".', kind: "error" })
    }
  } catch (err) {
    emit("toast", { text: 'Não foi possível abrir "Editor de Apps HUD".', kind: "error" })
  } finally {
    openingHudApps.value = false
  }
}

function loadInitialLayoutState() {
  const state = {}
  for (const meta of ALL_ELEMENTS) {
    state[meta.id] = {
      scale: meta.defScale,
      x: meta.defX,
      y: meta.defY,
    }
  }

  try {
    const raw = window.localStorage?.getItem(HUD_LAYOUT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object") {
        for (const meta of HUD_ELEMENTS) {
          const w = parsed[meta.id]
          if (w && typeof w === "object") {
            state[meta.id] = {
              scale: roundScale(w.scale ?? meta.defScale, meta.scaleMin, meta.scaleMax),
              x: roundCoord(w.x ?? meta.defX, meta.xMin, meta.xMax),
              y: roundCoord(w.y ?? meta.defY, meta.yMin, meta.yMax),
            }
          }
        }
      }
    }
  } catch (_) {}

  return state
}

const layoutState = reactive(loadInitialLayoutState())
const selectedWidget = ref("score")
const previewRef = ref(null)
const draggingWidget = ref("")

const viewportW = ref(typeof window !== "undefined" ? Math.max(320, window.innerWidth || 1920) : 1920)
const viewportH = ref(typeof window !== "undefined" ? Math.max(240, window.innerHeight || 1080) : 1080)

function syncViewportSize() {
  if (typeof window === "undefined") return
  viewportW.value = Math.max(320, window.innerWidth || 1920)
  viewportH.value = Math.max(240, window.innerHeight || 1080)
}

const screenAspectRatio = computed(() => clamp(viewportW.value / Math.max(1, viewportH.value), 1.33, 2.5))

const aspectRatioLabel = computed(() => {
  const ar = screenAspectRatio.value
  if (ar >= 2.2) return "21:9"
  if (ar >= 1.72) return "16:9"
  if (ar >= 1.54) return "16:10"
  return "4:3"
})

const previewStageStyle = computed(() => {
  const ar = screenAspectRatio.value.toFixed(4)
  return {
    "--stage-ar": ar,
    aspectRatio: ar,
  }
})

let dragPointerId = null
let dragStartClientX = 0
let dragStartClientY = 0
let dragStartX = 0
let dragStartY = 0

// Mirror Lua sync throttle (~40ms during drag + immediate flush on pointerup/slider change)
const mirrorSyncTimestamps = { left: 0, center: 0, right: 0 }
const mirrorSyncTimers = { left: null, center: null, right: null }
const mirrorSyncBusyUntil = { left: 0, center: 0, right: 0 }
let activeMirrorSliderId = ""
let reapplyHudTimer = null

function sendMirrorLayoutNow(id) {
  const meta = getWidgetMeta(id)
  if (meta.kind !== "mirror" || !meta.mirrorSlot) return
  const slot = meta.mirrorSlot
  if (mirrorSyncTimers[slot]) {
    clearTimeout(mirrorSyncTimers[slot])
    mirrorSyncTimers[slot] = null
  }
  const now = Date.now()
  mirrorSyncTimestamps[slot] = now
  mirrorSyncBusyUntil[slot] = now + 700
  const st = layoutState[id]
  if (!st || typeof nohesiMirror?.setMirrorLayout !== "function") return
  nohesiMirror.setMirrorLayout(slot, st.x, st.y, st.scale).catch(() => {
    emit("toast", { text: "Não foi possível sincronizar a posição do espelho.", kind: "error" })
  })
}

function scheduleMirrorLayoutSync(id) {
  const meta = getWidgetMeta(id)
  if (meta.kind !== "mirror" || !meta.mirrorSlot) return
  const slot = meta.mirrorSlot
  const now = Date.now()
  mirrorSyncBusyUntil[slot] = now + 700
  const elapsed = now - (mirrorSyncTimestamps[slot] || 0)
  if (elapsed >= MIRROR_SYNC_THROTTLE_MS) {
    sendMirrorLayoutNow(id)
    return
  }
  if (!mirrorSyncTimers[slot]) {
    mirrorSyncTimers[slot] = setTimeout(() => {
      mirrorSyncTimers[slot] = null
      sendMirrorLayoutNow(id)
    }, MIRROR_SYNC_THROTTLE_MS - elapsed)
  }
}

function clearAllMirrorTimers() {
  for (const slot of ["left", "center", "right"]) {
    if (mirrorSyncTimers[slot]) {
      clearTimeout(mirrorSyncTimers[slot])
      mirrorSyncTimers[slot] = null
    }
  }
}

const selectedHudIndex = computed(() => HUD_ELEMENTS.findIndex(w => w.id === selectedWidget.value))
const selectedMirrorIndex = computed(() => MIRROR_ELEMENTS.findIndex(w => w.id === selectedWidget.value))
const activeWidgetMeta = computed(() => getWidgetMeta(selectedWidget.value))
const activeWidgetState = computed(() => layoutState[selectedWidget.value] || layoutState.score)

function persistAndBroadcastHudLayout() {
  const payload = {
    score: { ...layoutState.score },
    speedo: { ...layoutState.speedo },
    telemetry: { ...layoutState.telemetry },
    minimap: { ...layoutState.minimap },
  }
  try {
    window.localStorage?.setItem(HUD_LAYOUT_STORAGE_KEY, JSON.stringify(payload))
  } catch (_) {}
  try {
    window.dispatchEvent(new CustomEvent("nohesi-hud-layout", { detail: payload }))
  } catch (_) {}
}

function computeWidgetScreenBox(id) {
  const meta = getWidgetMeta(id)
  const w = layoutState[id]
  const x = clamp(Number(w?.x ?? meta.defX), meta.xMin, meta.xMax)
  const y = clamp(Number(w?.y ?? meta.defY), meta.yMin, meta.yMax)
  const sc = clamp(Number(w?.scale ?? 1.0), meta.scaleMin, meta.scaleMax)

  const vw = viewportW.value
  const vh = viewportH.value
  const edgePad = VIEWPORT_EDGE_PAD

  let boxW = 0
  let boxH = 0
  let leftPx = 0
  let topPx = 0

  if (id === "score") {
    boxW = 440 * sc
    boxH = 116 * sc
    const maxLeft = Math.max(edgePad, vw - boxW - edgePad)
    const maxTop = Math.max(edgePad, vh - boxH - edgePad)
    leftPx = clamp((x / 100) * vw - boxW * 0.5, edgePad, maxLeft)
    topPx = clamp((y / 100) * vh, edgePad, maxTop)
  } else if (id === "speedo") {
    boxW = 412 * sc
    boxH = 158 * sc
    const maxLeft = Math.max(edgePad, vw - boxW - edgePad)
    const maxTop = Math.max(edgePad, vh - boxH - edgePad)
    leftPx = clamp((x / 100) * vw - boxW * 0.5, edgePad, maxLeft)
    topPx = clamp((y / 100) * vh - boxH * 0.5, edgePad, maxTop)
  } else if (id === "telemetry") {
    boxW = 216 * sc
    boxH = 28 * sc
    const maxLeft = Math.max(edgePad, vw - boxW - edgePad)
    const maxTop = Math.max(edgePad, vh - boxH - edgePad)
    leftPx = clamp((x / 100) * vw - boxW * 0.5, edgePad, maxLeft)
    topPx = clamp((y / 100) * vh - boxH * 0.5, edgePad, maxTop)
  } else if (id === "minimap") {
    const baseSize = Math.round(clamp(vh * 0.21, 180, 240))
    const size = Math.round(clamp(baseSize * sc, 120, vh * 0.34))
    boxW = size
    boxH = size
    const maxLeft = Math.max(edgePad, vw - size - edgePad)
    const maxTop = Math.max(edgePad, vh - size - edgePad)
    leftPx = clamp((x / 100) * vw - size * 0.5, edgePad, maxLeft)
    topPx = clamp((y / 100) * vh - size * 0.5, edgePad, maxTop)
  } else {
    // 1:1 match with mirror.lua v5 viewport & half-screen clamping
    const mirScale = clamp(vh / 1080.0, 0.75, 1.0)
    const sizeMult = mirror.value.size === "compact" ? 0.85 : mirror.value.size === "large" ? 1.15 : 1.0
    const pad = 3

    if (id === "mirror_center") {
      const maxCenterH = Math.max(72, Math.floor(vh * 0.145 + 0.5))
      const maxCenterW = Math.max(240, Math.floor(vw * 0.36 + 0.5))
      const baseDispH = Math.min(90, Math.floor(90 * mirScale * sizeMult + 0.5))
      let dispH = clamp(Math.floor(baseDispH * sc + 0.5), 36, maxCenterH)
      const dispW = clamp(Math.floor(dispH * 4.35 + 0.5), 140, maxCenterW)
      dispH = Math.max(36, Math.min(maxCenterH, Math.floor(dispW / 4.35 + 0.5)))
      boxW = dispW + pad * 2
      boxH = dispH + pad * 2
      const cMinX = edgePad
      const cMaxX = Math.max(cMinX, vw - boxW - edgePad)
      const cMinY = edgePad
      const cMaxY = Math.max(cMinY, vh - boxH - edgePad)
      const cTy = clamp((y - 2.0) / 94.0, 0.0, 1.0)
      leftPx = clamp((x / 100) * vw - boxW * 0.5, cMinX, cMaxX)
      topPx = cMinY + cTy * (cMaxY - cMinY)
    } else {
      const maxSideH = Math.max(72, Math.floor(vh * 0.165 + 0.5))
      const maxSideW = Math.max(144, Math.floor(vw * 0.22 + 0.5))
      const baseSideH = Math.min(120, Math.floor(104 * mirScale * sizeMult + 0.5))
      let sideH = clamp(Math.floor(baseSideH * sc + 0.5), 36, maxSideH)
      const sideW = Math.min(maxSideW, Math.floor(sideH * 2.0 + 0.5))
      sideH = Math.max(36, Math.min(maxSideH, Math.floor(sideW * 0.5 + 0.5)))
      boxW = sideW + pad * 2
      boxH = sideH + pad * 2
      const halfW = Math.floor(vw * 0.5)
      const minY = edgePad
      const maxY = Math.max(minY, vh - boxH - edgePad)
      const ty = clamp((y - 2.0) / 94.0, 0.0, 1.0)
      if (id === "mirror_left") {
        const minX = edgePad
        const maxX = Math.max(minX, halfW - boxW - 4)
        leftPx = clamp((x / 100) * vw - boxW * 0.5, minX, maxX)
      } else {
        const minX = Math.min(vw - boxW - edgePad, halfW + 4)
        const maxX = Math.max(minX, vw - boxW - edgePad)
        leftPx = clamp((x / 100) * vw - boxW * 0.5, minX, maxX)
      }
      topPx = minY + ty * (maxY - minY)
    }
  }

  return { vw, vh, leftPx, topPx, boxW, boxH }
}

const activeWidgetPixelLabel = computed(() => {
  const b = computeWidgetScreenBox(selectedWidget.value)
  return `${Math.round(b.boxW)}×${Math.round(b.boxH)}px`
})

function getPreviewWidgetStyle(id) {
  const b = computeWidgetScreenBox(id)
  return {
    left: `${((b.leftPx / b.vw) * 100).toFixed(3)}%`,
    top: `${((b.topPx / b.vh) * 100).toFixed(3)}%`,
    width: `${((b.boxW / b.vw) * 100).toFixed(3)}%`,
    height: `${((b.boxH / b.vh) * 100).toFixed(3)}%`,
  }
}

const activeSafeBoxStyle = computed(() => {
  const m = activeWidgetMeta.value
  return {
    left: `${m.xMin}%`,
    top: `${m.yMin}%`,
    width: `${m.xMax - m.xMin}%`,
    height: `${m.yMax - m.yMin}%`,
  }
})

function onWidgetPointerDown(id, ev) {
  selectedWidget.value = id
  draggingWidget.value = id
  dragPointerId = ev.pointerId
  dragStartClientX = ev.clientX
  dragStartClientY = ev.clientY
  dragStartX = layoutState[id].x
  dragStartY = layoutState[id].y
  try {
    previewRef.value?.setPointerCapture?.(ev.pointerId)
  } catch (_) {}
}

function onPreviewPointerMove(ev) {
  if (!draggingWidget.value || ev.pointerId !== dragPointerId) return
  const rect = previewRef.value?.getBoundingClientRect?.()
  if (!rect || rect.width <= 0 || rect.height <= 0) return
  const id = draggingWidget.value
  const meta = getWidgetMeta(id)
  const dxPct = ((ev.clientX - dragStartClientX) / rect.width) * 100
  const dyPct = ((ev.clientY - dragStartClientY) / rect.height) * 100
  layoutState[id].x = roundCoord(dragStartX + dxPct, meta.xMin, meta.xMax)
  layoutState[id].y = roundCoord(dragStartY + dyPct, meta.yMin, meta.yMax)

  if (meta.kind === "hud") {
    persistAndBroadcastHudLayout()
  } else {
    scheduleMirrorLayoutSync(id)
  }
}

function onPreviewPointerUp(ev) {
  if (!draggingWidget.value || ev.pointerId !== dragPointerId) return
  const id = draggingWidget.value
  const meta = getWidgetMeta(id)
  draggingWidget.value = ""
  dragPointerId = null
  try {
    previewRef.value?.releasePointerCapture?.(ev.pointerId)
  } catch (_) {}

  if (meta.kind === "mirror") {
    sendMirrorLayoutNow(id)
  }
}

function onWidgetSliderStart() {
  const meta = activeWidgetMeta.value
  if (meta.kind === "mirror") {
    activeMirrorSliderId = meta.id
  }
}

function onWidgetSliderEnd() {
  activeMirrorSliderId = ""
}

function onWidgetScaleInput(ev) {
  const meta = activeWidgetMeta.value
  const val = roundScale(ev?.target?.value, meta.scaleMin, meta.scaleMax)
  layoutState[meta.id].scale = val
  if (meta.kind === "hud") {
    persistAndBroadcastHudLayout()
  } else {
    activeMirrorSliderId = meta.id
    scheduleMirrorLayoutSync(meta.id)
  }
}

function onWidgetAxisInput(axis, ev) {
  const meta = activeWidgetMeta.value
  const raw = Number(ev?.target?.value)
  const fallback = axis === "x" ? meta.defX : meta.defY
  const val = Number.isFinite(raw) ? raw : fallback
  layoutState[meta.id][axis] =
    axis === "x" ? roundCoord(val, meta.xMin, meta.xMax) : roundCoord(val, meta.yMin, meta.yMax)
  if (meta.kind === "hud") {
    persistAndBroadcastHudLayout()
  } else {
    activeMirrorSliderId = meta.id
    scheduleMirrorLayoutSync(meta.id)
  }
}

function onWidgetSliderCommit() {
  activeMirrorSliderId = ""
  const meta = activeWidgetMeta.value
  if (meta.kind === "mirror") {
    sendMirrorLayoutNow(meta.id)
  }
}

function resetSelectedElement() {
  const meta = activeWidgetMeta.value
  layoutState[meta.id].scale = meta.defScale
  layoutState[meta.id].x = meta.defX
  layoutState[meta.id].y = meta.defY
  if (meta.kind === "hud") {
    persistAndBroadcastHudLayout()
  } else {
    sendMirrorLayoutNow(meta.id)
  }
  emit("toast", { text: `${meta.label} reposto para o padrão.`, kind: "info" })
}

async function resetAllLayouts() {
  clearAllMirrorTimers()
  activeMirrorSliderId = ""
  const now = Date.now()
  mirrorSyncBusyUntil.left = now + 700
  mirrorSyncBusyUntil.center = now + 700
  mirrorSyncBusyUntil.right = now + 700
  for (const meta of ALL_ELEMENTS) {
    layoutState[meta.id].scale = meta.defScale
    layoutState[meta.id].x = meta.defX
    layoutState[meta.id].y = meta.defY
  }
  persistAndBroadcastHudLayout()
  try {
    if (typeof nohesiMirror?.resetMirrorLayout === "function") {
      const res = await nohesiMirror.resetMirrorLayout()
      if (res === false || res?.ok === false) {
        emit("toast", { text: "Não foi possível repor os espelhos.", kind: "error" })
        return
      }
      if (res && typeof res === "object" && res.layout && typeof res.layout === "object") {
        applyMirrorLayoutFromState(res.layout, true)
      }
    }
  } catch (err) {
    emit("toast", { text: "Não foi possível repor os espelhos.", kind: "error" })
    return
  }
  emit("toast", { text: "HUD e espelhos repostos para o padrão.", kind: "info" })
}

function formatPct(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return "0%"
  return Math.abs(n - Math.round(n)) < 0.05 ? `${Math.round(n)}%` : `${n.toFixed(1)}%`
}

// ==================== Mirrors State & Controls ====================
const updatingMirrorMode = ref(false)
const mirror = ref({
  enabled: true,
  mode: "triple",
  quality: "normal",
  size: "normal",
  fov: 80,
  position: "top_center",
})

function applyMirrorLayoutFromState(layout, force = false) {
  if (!layout || typeof layout !== "object") return
  const now = Date.now()
  for (const meta of MIRROR_ELEMENTS) {
    const slot = meta.mirrorSlot
    if (!force) {
      if (draggingWidget.value === meta.id) continue
      if (activeMirrorSliderId === meta.id) continue
      if (slot && mirrorSyncTimers[slot]) continue
      if (slot && now < (mirrorSyncBusyUntil[slot] || 0)) continue
    }
    const slotData = layout[slot]
    if (slotData && typeof slotData === "object") {
      layoutState[meta.id].x = roundCoord(slotData.x ?? meta.defX, meta.xMin, meta.xMax)
      layoutState[meta.id].y = roundCoord(slotData.y ?? meta.defY, meta.yMin, meta.yMax)
      layoutState[meta.id].scale = roundScale(slotData.scale ?? meta.defScale, meta.scaleMin, meta.scaleMax)
    }
  }
}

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
  if (state.layout && typeof state.layout === "object") {
    applyMirrorLayoutFromState(state.layout)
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
    emit("toast", { text: "Não foi possível alterar o tamanho.", kind: "error" })
  }
}

async function setMirrorQuality(quality, label) {
  const prev = mirror.value.quality
  mirror.value.quality = quality
  try {
    const res = await nohesiMirror.setQuality(quality)
    if (res === false || res?.ok === false) {
      mirror.value.quality = prev
      emit("toast", { text: "Não foi possível alterar a qualidade.", kind: "error" })
      return
    }
    emit("toast", { text: `Qualidade dos retrovisores: ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.quality = prev
    emit("toast", { text: "Não foi possível alterar a qualidade.", kind: "error" })
  }
}

async function setMirrorFov(fov) {
  const prev = mirror.value.fov
  mirror.value.fov = fov
  try {
    const res = await nohesiMirror.setFov(fov)
    if (res === false || res?.ok === false) {
      mirror.value.fov = prev
      emit("toast", { text: "Não foi possível alterar o FOV.", kind: "error" })
      return
    }
    emit("toast", { text: `FOV dos retrovisores: ${fov}°`, kind: "info" })
  } catch (err) {
    mirror.value.fov = prev
    emit("toast", { text: "Não foi possível alterar o FOV.", kind: "error" })
  }
}

async function setMirrorPosition(pos, label) {
  const prev = mirror.value.position
  mirror.value.position = pos
  if (mirrorSyncTimers.center) {
    clearTimeout(mirrorSyncTimers.center)
    mirrorSyncTimers.center = null
  }
  try {
    const res = await nohesiMirror.setPosition(pos)
    if (res === false || res?.ok === false) {
      mirror.value.position = prev
      emit("toast", { text: "Não foi possível alterar a posição do espelho.", kind: "error" })
      return
    }
    if (res && typeof res === "object") {
      if (typeof res.position === "string" && res.position) {
        mirror.value.position = res.position
      }
      if (res.layout && typeof res.layout === "object") {
        mirrorSyncBusyUntil.center = Date.now() + 700
        applyMirrorLayoutFromState(res.layout, true)
      }
    }
    emit("toast", { text: `Posição do espelho central: ${label}`, kind: "info" })
  } catch (err) {
    mirror.value.position = prev
    emit("toast", { text: "Não foi possível alterar a posição do espelho.", kind: "error" })
  }
}

async function applyNoHesiLayout() {
  try {
    const res = await nohesiOs.applyNoHesiLayout()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível reativar a HUD.", kind: "error" })
      return
    }
    persistAndBroadcastHudLayout()
    if (reapplyHudTimer) clearTimeout(reapplyHudTimer)
    reapplyHudTimer = setTimeout(() => {
      reapplyHudTimer = null
      persistAndBroadcastHudLayout()
    }, 350)
    emit("toast", { text: "HUD NoHesi reativada!", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível reativar a HUD.", kind: "error" })
  }
}

let unregisterHudNav = null

function handleHudGamepadNav(evt) {
  if (!evt) return false
  if (evt.action === "action_x") {
    resetSelectedElement()
    return true
  }
  if (evt.action === "action_y") {
    applyNoHesiLayout()
    return true
  }
  return false
}

onMounted(() => {
  syncViewportSize()
  minimapHidden.value = readMinimapHiddenPref()
  window.addEventListener("resize", syncViewportSize)
  window.addEventListener("storage", onMinimapStorageSync)
  window.addEventListener("nohesi-minimap-visibility", onMinimapVisibilitySync)
  nohesiMirror.getState().then(applyMirrorState).catch(() => {})
  unregisterHudNav = registerTabNavHandler("hud", handleHudGamepadNav)
})

onUnmounted(() => {
  window.removeEventListener("resize", syncViewportSize)
  window.removeEventListener("storage", onMinimapStorageSync)
  window.removeEventListener("nohesi-minimap-visibility", onMinimapVisibilitySync)
  if (typeof unregisterHudNav === "function") {
    unregisterHudNav()
    unregisterHudNav = null
  }
  if (reapplyHudTimer) {
    clearTimeout(reapplyHudTimer)
    reapplyHudTimer = null
  }
  clearAllMirrorTimers()
  activeMirrorSliderId = ""
  draggingWidget.value = ""
  dragPointerId = null
})
</script>

<style scoped>
@keyframes nhCardIn {
  from { opacity: 0; transform: translate3d(0, 8px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.nh-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.nh-hud-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.28fr) minmax(0, 0.88fr);
  gap: 16px;
}

.nh-col {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  padding-right: 2px;
}

.nh-col::-webkit-scrollbar,
.nh-editor-card::-webkit-scrollbar {
  width: 5px;
}

.nh-col::-webkit-scrollbar-track,
.nh-editor-card::-webkit-scrollbar-track {
  background: transparent;
}

.nh-col::-webkit-scrollbar-thumb,
.nh-editor-card::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.24);
  border-radius: 999px;
}

.nh-col::-webkit-scrollbar-thumb:hover,
.nh-editor-card::-webkit-scrollbar-thumb:hover {
  background: rgba(225, 29, 72, 0.65);
}

.nh-card {
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  animation: nhCardIn 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

.nh-stagger-1 { animation-delay: 0ms; }
.nh-stagger-2 { animation-delay: 45ms; }

.nh-editor-card {
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  box-sizing: border-box;
}

.nh-hud-tools-card {
  flex: 1;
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
  color: var(--nh-text-kicker, #64748b);
  text-transform: uppercase;
}

.nh-card-head h3 {
  margin: 2px 0 0;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-num { font-variant-numeric: tabular-nums; }

.nh-mini-btn {
  height: 28px;
  padding: 0 11px;
  border-radius: 6px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-secondary, #cbd5e1);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.12s ease, background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.nh-mini-btn:hover {
  background: var(--nh-hover-strong, #1e2636);
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: #ffffff;
  transform: translate3d(0, -1px, 0);
}

.nh-mini-btn:active { transform: scale(0.97); }

.nh-mini-btn.is-strong {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  border-color: var(--nh-cta, #ffffff);
  font-weight: 700;
}

.nh-mini-btn.is-strong:hover {
  background: var(--nh-cta-hover, #e2e8f0);
  color: var(--nh-floor, #090b0e);
}

/* Enlarged Responsive 1:1 Aspect-Matched Monitor Preview */
.nh-preview-wrap {
  flex: 1;
  min-height: 250px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 2px 0;
}

.nh-preview-stage {
  position: relative;
  width: min(100%, calc(clamp(250px, 34vh, 410px) * var(--stage-ar, 1.7778)));
  max-width: 100%;
  max-height: clamp(250px, 34vh, 410px);
  border-radius: 9px;
  background: linear-gradient(180deg, #0b1019 0%, #07090d 62%, #0d121c 100%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  overflow: hidden;
  user-select: none;
  touch-action: none;
}

.nh-preview-aspect-pill {
  position: absolute;
  right: 8px;
  bottom: 7px;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(7, 9, 13, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: rgba(148, 163, 184, 0.8);
  pointer-events: none;
  z-index: 1;
}

.nh-preview-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.032) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.032) 1px, transparent 1px);
  background-size: 32px 32px;
  pointer-events: none;
}

.nh-preview-tag {
  position: absolute;
  left: 50%;
  top: 54%;
  transform: translate(-50%, -50%);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: rgba(148, 163, 184, 0.36);
  pointer-events: none;
  white-space: nowrap;
}

.nh-safe-box {
  position: absolute;
  border: 1px dashed rgba(225, 29, 72, 0.65);
  background: rgba(225, 29, 72, 0.05);
  border-radius: 6px;
  pointer-events: none;
  transition: left 0.18s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), top 0.18s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), width 0.18s ease, height 0.18s ease;
}

.nh-half-divider {
  position: absolute;
  top: 2%;
  bottom: 4%;
  left: 50%;
  width: 1px;
  background: rgba(225, 29, 72, 0.45);
  pointer-events: none;
}

.nh-pv-widget {
  position: absolute;
  box-sizing: border-box;
  border-radius: 5px;
  background: rgba(13, 17, 23, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: var(--nh-text-primary, #f4f6f8);
  cursor: grab;
  padding: 2px 5px;
  overflow: hidden;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  transition: border-color 0.14s ease, background-color 0.14s ease, opacity 0.16s ease;
}

.nh-pv-widget:hover { border-color: rgba(255, 255, 255, 0.62); }
.nh-pv-widget.is-selected { border-color: var(--nh-crimson, #e11d48); background: rgba(225, 29, 72, 0.22); z-index: 3; }
.nh-pv-widget.is-dragging { cursor: grabbing; border-color: #ffffff; z-index: 4; }

.nh-pv-widget.is-hud-hidden {
  opacity: 0.36;
  border-style: dashed;
}

/* Draggable Mirrors (1:1 proportional dimensions from getPreviewWidgetStyle) */
.nh-pv-widget.is-mirror {
  background: rgba(18, 25, 38, 0.94);
  border: 1px solid rgba(148, 163, 184, 0.38);
  border-radius: 4px;
  padding: 0;
  min-height: 14px;
}

.nh-pv-widget.is-mirror.is-mirror-off {
  opacity: 0.36;
  border-style: dashed;
}

.nh-pv-widget.is-mirror.is-selected {
  opacity: 1;
  border-style: solid;
  border-color: var(--nh-crimson, #e11d48);
  background: rgba(225, 29, 72, 0.24);
}

.nh-pv-mirror-label {
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #e2e8f0;
  white-space: nowrap;
}

/* Draggable HUD Widgets (1:1 proportional dimensions from getPreviewWidgetStyle) */
.nh-pv-widget.is-score { min-height: 22px; padding: 2px 5px; }
.nh-pv-widget.is-telemetry {
  min-width: 64px;
  min-height: 18px;
  flex-direction: row;
  gap: 4px;
  padding: 0 6px;
  white-space: nowrap;
}
.nh-pv-widget.is-speedo { min-height: 24px; padding: 3px 6px; }

.nh-pv-widget.is-minimap {
  min-width: 30px;
  min-height: 30px;
  border-radius: 999px;
  padding: 0;
  background: rgba(15, 21, 32, 0.92);
}

.nh-px-badge {
  font-size: 9.5px;
  font-weight: 600;
  color: var(--nh-text-muted, #94a3b8);
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.06);
}

.nh-pv-map-ring {
  position: absolute;
  inset: 4px;
  border-radius: 999px;
  border: 1px dashed rgba(148, 163, 184, 0.42);
  border-top-color: var(--nh-crimson, #e11d48);
  pointer-events: none;
}

.nh-pv-map-label {
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #e2e8f0;
}

.nh-pv-w-kicker { font-size: 7.5px; font-weight: 700; letter-spacing: 0.12em; color: var(--nh-text-muted, #94a3b8); line-height: 1; white-space: nowrap; }
.nh-pv-widget strong { font-size: 10.5px; font-weight: 700; line-height: 1; white-space: nowrap; }
.nh-pv-widget.is-telemetry strong { font-size: 9.5px; }
.nh-pv-dot {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--nh-emerald, #10b981);
  flex-shrink: 0;
}

.nh-pv-rpm {
  width: 100%;
  height: 3px;
  border-radius: 2px;
  background: linear-gradient(90deg, #ffffff 0%, #f59e0b 70%, #e11d48 100%);
  margin-bottom: 2px;
}

.nh-pv-speedo-row { display: flex; align-items: baseline; gap: 4px; white-space: nowrap; }
.nh-pv-gear { font-size: 9.5px; font-weight: 800; color: var(--nh-crimson, #e11d48); }
.nh-pv-unit { font-size: 7.5px; color: var(--nh-text-label, #8292a8); }

/* 7-Element Selector Rows */
.nh-selector-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Sliders */
.nh-sliders-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nh-xy-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.nh-slider-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nh-slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.nh-slider-head-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nh-kind-badge {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  vertical-align: middle;
}

.nh-kind-badge.is-hud {
  background: rgba(255, 255, 255, 0.1);
  color: #e2e8f0;
}

.nh-kind-badge.is-mirror {
  background: rgba(225, 29, 72, 0.2);
  color: #fda4af;
}

.nh-inline-reset {
  height: 22px;
  padding: 0 8px;
  border-radius: 4px;
  background: var(--nh-hover, #1a2130);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-secondary, #cbd5e1);
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.nh-inline-reset:hover {
  background: var(--nh-hover-strong, #1e2636);
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: #ffffff;
}

.nh-val {
  font-size: 11.5px;
  font-weight: 700;
  color: #ffffff;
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
  color: var(--nh-text-muted, #94a3b8);
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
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

.nh-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #64748b;
  position: relative;
}

.nh-dot.is-live { background: var(--nh-emerald, #10b981); }

.nh-kbd {
  font-family: var(--nh-mono, monospace);
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 7px;
  border-radius: 5px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-secondary, #cbd5e1);
}

/* Sliding Segmented Controls */
.nh-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: opacity 0.16s ease;
}

.nh-field.is-dim { opacity: 0.42; }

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
  color: var(--nh-text-label, #8292a8);
  text-transform: uppercase;
}

.nh-hint { font-size: 10.5px; color: var(--nh-text-kicker, #64748b); }

.nh-seg3,
.nh-seg4 {
  position: relative;
  display: grid;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  padding: 3px;
}

.nh-seg3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.nh-seg4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }

.nh-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  border-radius: 6px;
  background: var(--nh-cta, #ffffff);
  pointer-events: none;
  transition: transform 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), background-color 0.16s ease;
}

.nh-seg-pill-4 {
  width: calc((100% - 6px) / 4);
}

.nh-seg-pill.is-danger,
.nh-seg-pill.is-accent {
  background: var(--nh-crimson, #e11d48);
}

.nh-seg-btn {
  position: relative;
  z-index: 1;
  height: 29px;
  padding: 0 5px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: color 0.16s ease, transform 0.1s ease;
}

.nh-seg-btn:hover { color: #ffffff; }
.nh-seg-btn:active { transform: scale(0.97); }
.nh-seg-btn.is-active { color: var(--nh-floor, #090b0e); font-weight: 700; }
.nh-seg-btn.is-active.is-danger,
.nh-seg-btn.is-active.is-accent-text { color: #ffffff; }

/* Minimap Toggle & HUD Apps Editor Row */
.nh-toggle-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-primary, #f4f6f8);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.12s ease;
}

.nh-toggle-row:hover {
  background: var(--nh-hover, #1a2130);
  border-color: var(--nh-border-strong, rgba(255, 255, 255, 0.14));
  transform: translate3d(0, -1px, 0);
}

.nh-toggle-row.is-on { border-color: rgba(16, 185, 129, 0.36); }

.nh-toggle-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-toggle-copy strong { font-size: 12px; font-weight: 700; color: var(--nh-text-primary, #f4f6f8); }
.nh-toggle-copy span { font-size: 10.5px; color: var(--nh-text-label, #8292a8); }

.nh-toggle-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-state-pill {
  padding: 2px 7px;
  border-radius: 4px;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-muted, #94a3b8);
  font-size: 10px;
  font-weight: 700;
}

.nh-state-pill.is-on {
  background: rgba(16, 185, 129, 0.12);
  border-color: rgba(16, 185, 129, 0.35);
  color: #34d399;
}

.nh-action-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 12px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-primary, #f4f6f8);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}

.nh-action-row:hover:not(:disabled) {
  background: var(--nh-hover, #1a2130);
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  transform: translate3d(0, -1px, 0);
}

.nh-action-row:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-action-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-action-tag {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--nh-crimson, #e11d48);
  text-transform: uppercase;
}

.nh-action-copy strong { font-size: 12.5px; font-weight: 700; color: #ffffff; }
.nh-action-copy span:last-child { font-size: 10.5px; color: var(--nh-text-label, #8292a8); line-height: 1.35; }

.nh-action-arrow {
  font-size: 15px;
  font-weight: 700;
  color: var(--nh-text-secondary, #cbd5e1);
  flex-shrink: 0;
  transition: transform 0.14s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), color 0.14s ease;
}

.nh-action-row:hover:not(:disabled) .nh-action-arrow {
  color: #ffffff;
  transform: translate3d(2px, 0, 0);
}

.nh-mirror-tip {
  margin-top: auto;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  font-size: 11px;
  line-height: 1.45;
  color: var(--nh-text-muted, #94a3b8);
}

.nh-mirror-tip strong {
  color: #e2e8f0;
  font-weight: 600;
}

.nh-tip-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--nh-crimson, #e11d48);
  margin-top: 5px;
  flex-shrink: 0;
}
</style>
