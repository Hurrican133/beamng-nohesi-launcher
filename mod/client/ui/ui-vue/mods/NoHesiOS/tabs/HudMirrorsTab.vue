<template>
  <section class="nh-panel">
    <div class="nh-hud-grid">
      <!-- LEFT COLUMN: RETROVISORES VIRTUAIS 3D (100% visível, zero cortes!) -->
      <div class="nh-card">
        <div class="nh-card-head">
          <div>
            <span class="nh-kicker">VISÃO TRASEIRA · GPU RENDER</span>
            <h3>Retrovisores Virtuais 3D</h3>
          </div>
          <div class="nh-head-right">
            <span class="nh-status-pill" :class="{ 'is-live': mirror.mode !== 'off' }">
              <span class="nh-dot" :class="{ 'is-live': mirror.mode !== 'off' }" aria-hidden="true" />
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
          <div class="nh-seg3" role="radiogroup" aria-label="Modo dos Retrovisores">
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
          <div class="nh-seg3" role="radiogroup" aria-label="Tamanho dos Retrovisores">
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
          <div class="nh-seg3">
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
            <div class="nh-seg3">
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
            <div class="nh-seg3">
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

      <!-- RIGHT COLUMN: HUD & PERFORMANCE RÁPIDA -->
      <div class="nh-col">
        <div class="nh-card">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">INTERFACE DE CONDUÇÃO</span>
              <h3>HUD NoHesi</h3>
            </div>
            <span class="nh-status-pill nh-num">{{ Math.round(hudScale * 100) }}%</span>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">ESCALA DA HUD (RESOLUÇÃO NATIVA)</span>
              <span class="nh-hint">Velocímetro, Score &amp; Telemetria</span>
            </div>
            <div class="nh-seg4" role="radiogroup" aria-label="Escala da HUD">
              <button
                v-for="opt in HUD_SCALE_OPTIONS"
                :key="opt.label"
                type="button"
                role="radio"
                :aria-checked="Math.abs(hudScale - opt.val) < 0.005"
                class="nh-seg-btn nh-num"
                :class="{ 'is-active': Math.abs(hudScale - opt.val) < 0.005 }"
                @click="setHudScale(opt)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="nh-btn-row">
            <button type="button" class="nh-btn-primary" @click="applyNoHesiLayout">
              Reativar HUD NoHesi
            </button>
          </div>
        </div>

        <div class="nh-card">
          <div class="nh-card-head">
            <div>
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
              <span>Alvo atual: {{ nohesi.perf.targetFps }} FPS · Escalamento sem stutter</span>
            </div>
            <span class="nh-sw" :class="{ 'is-on': nohesi.perf.adaptiveFpsEnabled }"><span class="nh-sw-thumb" /></span>
          </button>

          <div class="nh-btn-row">
            <button type="button" class="nh-btn-ghost" @click="openGraphicsOptions">
              Configurar Gráficos em Opções →
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { nohesiMain, nohesiMirror, nohesiOs } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
})

const emit = defineEmits(["toast", "patch-nohesi"])

const HUD_SCALE_STORAGE_KEY = "nohesi_hud_scale"
const HUD_SCALE_MIN = 0.85
const HUD_SCALE_MAX = 1.2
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

function readStoredHudScale() {
  try {
    const raw = window.localStorage?.getItem(HUD_SCALE_STORAGE_KEY)
    const parsed = Number(raw)
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(HUD_SCALE_MAX, Math.max(HUD_SCALE_MIN, parsed))
    }
  } catch (err) {
    // ignore
  }
  return 1.0
}

const hudScale = ref(readStoredHudScale())
const updatingMirrorMode = ref(false)
const mirror = ref({
  enabled: true,
  mode: "triple",
  quality: "normal",
  size: "normal",
  fov: 80,
  position: "top_center",
})

function onHudScaleExternal(event) {
  const detail = event?.detail?.scale ?? event?.detail
  const parsed = Number(detail)
  if (Number.isFinite(parsed) && parsed > 0) {
    hudScale.value = Math.min(HUD_SCALE_MAX, Math.max(HUD_SCALE_MIN, parsed))
  } else {
    hudScale.value = readStoredHudScale()
  }
}

function setHudScale(opt) {
  const clamped = Math.min(HUD_SCALE_MAX, Math.max(HUD_SCALE_MIN, Number(opt.val) || 1.0))
  hudScale.value = clamped
  try {
    window.localStorage?.setItem(HUD_SCALE_STORAGE_KEY, String(clamped))
  } catch (err) {
    // ignore
  }
  try {
    window.dispatchEvent(new CustomEvent("nohesi-hud-scale", { detail: { scale: clamped } }))
  } catch (err) {
    // ignore
  }
  emit("toast", { text: `Escala da HUD: ${opt.label}`, kind: "info" })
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
}

watch(
  () => props.nohesi?.mirror,
  next => {
    if (next && typeof next === "object") applyMirrorState(next)
  },
  { deep: true },
)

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
      emit("toast", { text: "Não foi possível alterar o Auto-FPS.", kind: "error" })
      return
    }
    emit("toast", { text: !prev ? "Auto-FPS Adaptativo ativado." : "Auto-FPS Adaptativo desligado.", kind: "info" })
  } catch (err) {
    emit("patch-nohesi", { perf: { adaptiveFpsEnabled: prev } })
    emit("toast", { text: "Não foi possível alterar o Auto-FPS.", kind: "error" })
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
  window.addEventListener("nohesi-hud-scale", onHudScaleExternal)
  window.addEventListener("storage", onHudScaleExternal)
  nohesiMirror.getState().then(applyMirrorState).catch(() => {})
})

onUnmounted(() => {
  window.removeEventListener("nohesi-hud-scale", onHudScaleExternal)
  window.removeEventListener("storage", onHudScaleExternal)
})
</script>

<style scoped>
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
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.nh-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nh-card {
  background: #10141c;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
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
  margin: 2px 0 0;
  font-size: 15px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 11px;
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

.nh-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #64748b;
}

.nh-dot.is-live {
  background: #10b981;
}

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

.nh-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: opacity 0.15s ease;
}

.nh-field.is-dim,
.nh-split.is-dim {
  opacity: 0.45;
}

.nh-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.11em;
  color: #8292a8;
  text-transform: uppercase;
}

.nh-hint {
  font-size: 11px;
  color: #64748b;
}

.nh-seg3,
.nh-seg4 {
  display: grid;
  gap: 4px;
  background: #0b0e14;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  padding: 3px;
}

.nh-seg3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.nh-seg4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.nh-seg-btn {
  height: 30px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #94a3b8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.nh-seg-btn:hover {
  color: #ffffff;
}

.nh-seg-btn.is-active {
  background: #ffffff;
  color: #07090d;
  font-weight: 700;
}

.nh-seg-btn.is-active.is-danger {
  background: #e11d48;
  color: #ffffff;
}

.nh-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.nh-split.is-single {
  grid-template-columns: 1fr;
}

.nh-fps {
  font-size: 16px;
  font-weight: 700;
  color: #f4f6f8;
}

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
  background: #151a24;
  border: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 11px;
  color: #cbd5e1;
}

.nh-vram {
  color: #34d399;
  font-weight: 600;
  flex-shrink: 0;
}

.nh-toggle-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 8px;
  background: #151a24;
  border: 1px solid rgba(255, 255, 255, 0.07);
  color: #f4f6f8;
  text-align: left;
  cursor: pointer;
}

.nh-toggle-row.is-on {
  border-color: rgba(16, 185, 129, 0.35);
}

.nh-toggle-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-toggle-copy strong {
  font-size: 12.5px;
  font-weight: 700;
}

.nh-toggle-copy span {
  font-size: 11px;
  color: #8292a8;
}

.nh-sw {
  width: 34px;
  height: 18px;
  border-radius: 999px;
  background: #283244;
  position: relative;
  flex-shrink: 0;
  transition: background-color 0.15s ease;
}

.nh-sw.is-on {
  background: #10b981;
}

.nh-sw-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.nh-sw.is-on .nh-sw-thumb {
  transform: translate3d(16px, 0, 0);
}

.nh-btn-row {
  display: flex;
  gap: 8px;
}

.nh-btn-primary,
.nh-btn-ghost {
  height: 34px;
  padding: 0 14px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.nh-btn-primary {
  background: #ffffff;
  color: #07090d;
  border: 1px solid #ffffff;
}

.nh-btn-primary:hover {
  background: #e2e8f0;
}

.nh-btn-ghost {
  width: 100%;
  background: #151a24;
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.nh-btn-ghost:hover {
  background: #1d2534;
  border-color: rgba(255, 255, 255, 0.25);
}
</style>
