<template>
  <section class="nh-ag-panel">
    <div v-if="loading" class="nh-ag-loading">
      A carregar definições de áudio e jogabilidade...
    </div>

    <div v-else class="nh-ag-grid">
      <!-- LEFT CARD: ÁUDIO & SOM UI -->
      <div class="nh-ag-col nh-stagger-1">
        <div class="nh-card nh-full-card">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">MISTURA &amp; SOM INTERFACE</span>
              <h3>Áudio &amp; Som UI</h3>
            </div>
            <button
              type="button"
              class="nh-secondary-btn"
              :disabled="resettingAudio"
              @click="resetAudioEngine"
            >
              {{ resettingAudio ? "A reiniciar..." : "Reiniciar Som do Jogo" }}
            </button>
          </div>

          <!-- NoHesi OS UI SFX Toggle -->
          <button
            type="button"
            role="switch"
            :aria-checked="uiSfxEnabled"
            class="nh-toggle-row"
            :class="{ 'is-on': uiSfxEnabled }"
            @click="onToggleUiSfx"
          >
            <div class="nh-toggle-copy">
              <strong>Som da Interface (NoHesi OS)</strong>
              <span>Micro-cliques táteis de navegação e confirmação nos menus NoHesi OS.</span>
            </div>
            <span class="nh-switch" :class="{ 'is-on': uiSfxEnabled }" aria-hidden="true">
              <span class="nh-switch-thumb" />
            </span>
          </button>

          <!-- Essential Audio Sliders (0-150%) -->
          <div class="nh-sliders-stack">
            <div
              v-for="item in ESSENTIAL_AUDIO_SLIDERS"
              :key="item.key"
              class="nh-slider-box"
            >
              <div class="nh-field-head">
                <div class="nh-slider-title">
                  <span class="nh-label">{{ item.label }}</span>
                  <span class="nh-hint">{{ item.desc }}</span>
                </div>
                <strong class="nh-num nh-val">{{ formatVolPct(form[item.key]) }}</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                min="0"
                max="1.5"
                step="0.05"
                :value="form[item.key]"
                :style="{ '--nh-range-progress': rangePct(form[item.key], 0, 1.5) }"
                :aria-label="item.label"
                @input="onSliderInput(item.key, $event)"
                @change="onSliderCommit(item.key, $event, `${item.label} atualizado`)"
              />
            </div>
          </div>

          <!-- Collapsible Advanced Audio Drawer -->
          <div class="nh-drawer">
            <button
              type="button"
              class="nh-drawer-btn"
              :aria-expanded="advAudioOpen"
              @click="advAudioOpen = !advAudioOpen"
            >
              <span class="nh-drawer-title">
                <strong>Áudio Avançado</strong>
                <span class="nh-drawer-pill nh-num">5 opções</span>
              </span>
              <span class="nh-drawer-chevron" :class="{ 'is-open': advAudioOpen }" aria-hidden="true">▾</span>
            </button>

            <div v-if="advAudioOpen" class="nh-drawer-body">
              <div
                v-for="item in ADVANCED_AUDIO_SLIDERS"
                :key="item.key"
                class="nh-slider-box is-nested"
              >
                <div class="nh-field-head">
                  <div class="nh-slider-title">
                    <span class="nh-label">{{ item.label }}</span>
                    <span class="nh-hint">{{ item.desc }}</span>
                  </div>
                  <strong class="nh-num nh-val">{{ formatVolPct(form[item.key]) }}</strong>
                </div>
                <input
                  type="range"
                  class="nh-range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  :value="form[item.key]"
                  :style="{ '--nh-range-progress': rangePct(form[item.key], 0, 1.5) }"
                  :aria-label="item.label"
                  @input="onSliderInput(item.key, $event)"
                  @change="onSliderCommit(item.key, $event, `${item.label} atualizado`)"
                />
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="form.AudioEnableStereoHeadphones"
                class="nh-toggle-row is-nested"
                :class="{ 'is-on': form.AudioEnableStereoHeadphones }"
                @click="toggleOption('AudioEnableStereoHeadphones', 'Auscultadores Estéreo')"
              >
                <div class="nh-toggle-copy">
                  <strong>Auscultadores Estéreo</strong>
                  <span>Melhora a espacialização 3D dos carros de tráfego e escape.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': form.AudioEnableStereoHeadphones }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT CARD: JOGABILIDADE & CONDUÇÃO -->
      <div class="nh-ag-col nh-stagger-2">
        <div class="nh-card nh-full-card">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">CONDUÇÃO &amp; ASSISTENTES</span>
              <h3>Jogabilidade &amp; Condução</h3>
            </div>
          </div>

          <!-- Units -->
          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">UNIDADES</span>
              <span class="nh-hint">Velocímetro e telemetria HUD</span>
            </div>
            <div class="nh-seg nh-seg-2" role="radiogroup" aria-label="Unidades de Velocidade" data-gp-inset>
              <span
                class="nh-seg-pill nh-pill-2"
                :style="{ transform: `translate3d(${unitIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="u in UNIT_OPTS"
                :key="u.key"
                type="button"
                role="radio"
                :aria-checked="form.uiUnitLength === u.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.uiUnitLength === u.key }"
                @click="updateOption('uiUnitLength', u.key, u.toast)"
              >
                {{ u.label }}
              </button>
            </div>
          </div>

          <!-- Gearbox -->
          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">CAIXA DE VELOCIDADES</span>
              <span class="nh-hint">Passagem automática ou manual realista</span>
            </div>
            <div class="nh-seg nh-seg-2" role="radiogroup" aria-label="Caixa de Velocidades" data-gp-inset>
              <span
                class="nh-seg-pill nh-pill-2"
                :style="{ transform: `translate3d(${gearboxIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="g in GEARBOX_OPTS"
                :key="g.key"
                type="button"
                role="radio"
                :aria-checked="form.defaultGearboxBehavior === g.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.defaultGearboxBehavior === g.key }"
                @click="updateOption('defaultGearboxBehavior', g.key, g.toast)"
              >
                {{ g.label }}
              </button>
            </div>
          </div>

          <!-- ABS -->
          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">ABS</span>
              <span class="nh-hint">Antibloqueio em travagens de emergência</span>
            </div>
            <div class="nh-seg nh-seg-3" role="radiogroup" aria-label="Travagem ABS" data-gp-inset>
              <span
                class="nh-seg-pill nh-pill-3"
                :style="{ transform: `translate3d(${absIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="a in ASSIST_OPTS"
                :key="a.key"
                type="button"
                role="radio"
                :aria-checked="form.absBehavior === a.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.absBehavior === a.key }"
                @click="updateOption('absBehavior', a.key, `ABS: ${a.label}`)"
              >
                {{ a.label }}
              </button>
            </div>
          </div>

          <!-- ESC -->
          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">ESC / CONTROLO ESTABILIDADE</span>
              <span class="nh-hint">Assistência eletrónica de tração e curva</span>
            </div>
            <div class="nh-seg nh-seg-3" role="radiogroup" aria-label="Controlo de Estabilidade ESC" data-gp-inset>
              <span
                class="nh-seg-pill nh-pill-3"
                :style="{ transform: `translate3d(${escIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="a in ASSIST_OPTS"
                :key="a.key"
                type="button"
                role="radio"
                :aria-checked="form.escBehavior === a.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.escBehavior === a.key }"
                @click="updateOption('escBehavior', a.key, `ESC: ${a.label}`)"
              >
                {{ a.label }}
              </button>
            </div>
          </div>

          <!-- Collapsible Interface & Freeroam Drawer -->
          <div class="nh-drawer">
            <button
              type="button"
              class="nh-drawer-btn"
              :aria-expanded="freeroamOpen"
              @click="freeroamOpen = !freeroamOpen"
            >
              <span class="nh-drawer-title">
                <strong>Interface &amp; Freeroam</strong>
                <span class="nh-drawer-pill nh-num">5 opções</span>
              </span>
              <span class="nh-drawer-chevron" :class="{ 'is-open': freeroamOpen }" aria-hidden="true">▾</span>
            </button>

            <div v-if="freeroamOpen" class="nh-drawer-body">
              <div class="nh-field is-nested-field">
                <div class="nh-field-head">
                  <span class="nh-label">ESTILO MINIMAPA</span>
                  <span class="nh-hint">Formato do radar de navegação</span>
                </div>
                <div class="nh-seg nh-seg-2" role="radiogroup" aria-label="Estilo do Minimapa" data-gp-inset>
                  <span
                    class="nh-seg-pill nh-pill-2"
                    :style="{ transform: `translate3d(${minimapStyleIndex * 100}%, 0, 0)` }"
                    aria-hidden="true"
                  />
                  <button
                    v-for="m in MINIMAP_STYLE_OPTS"
                    :key="m.key"
                    type="button"
                    role="radio"
                    :aria-checked="form.minimapMode === m.key"
                    class="nh-seg-btn"
                    :class="{ 'is-active': form.minimapMode === m.key }"
                    @click="updateOption('minimapMode', m.key, m.toast)"
                  >
                    {{ m.label }}
                  </button>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="form.smartRecovery"
                class="nh-toggle-row is-nested"
                :class="{ 'is-on': form.smartRecovery }"
                @click="toggleOption('smartRecovery', 'Recuperação Inteligente')"
              >
                <div class="nh-toggle-copy">
                  <strong>Recuperação Inteligente</strong>
                  <span>Mantém o veículo seguro ao premir Insert / R.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': form.smartRecovery }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                :aria-checked="form.showMissionMarkers"
                class="nh-toggle-row is-nested"
                :class="{ 'is-on': form.showMissionMarkers }"
                @click="toggleOption('showMissionMarkers', 'Marcadores de Missões')"
              >
                <div class="nh-toggle-copy">
                  <strong>Marcadores de Missões</strong>
                  <span>Desliga para uma autoestrada 100% limpa estilo NoHesi.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': form.showMissionMarkers }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                :aria-checked="form.enableGasStationsInFreeroam"
                class="nh-toggle-row is-nested"
                :class="{ 'is-on': form.enableGasStationsInFreeroam }"
                @click="toggleOption('enableGasStationsInFreeroam', 'Postos de Combustível')"
              >
                <div class="nh-toggle-copy">
                  <strong>Postos de Combustível</strong>
                  <span>Ícones flutuantes nas estações de serviço no mapa.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': form.enableGasStationsInFreeroam }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                :aria-checked="form.enableDriftInFreeroam"
                class="nh-toggle-row is-nested"
                :class="{ 'is-on': form.enableDriftInFreeroam }"
                @click="toggleFreeroamExtras"
              >
                <div class="nh-toggle-copy">
                  <strong>Drift / Drag no Mapa</strong>
                  <span>Ativa ou oculta marcadores de zonas de Drift e Arranque em Freeroam.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': form.enableDriftInFreeroam }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>
            </div>
          </div>

          <!-- Clean Bottom Footer Row -->
          <div class="nh-card-footer">
            <span class="nh-footer-hint">
              Câmara avançada, idioma e definições completas do simulador.
            </span>
            <button
              type="button"
              class="nh-secondary-btn"
              @click="openVanillaOptions"
            >
              Painel Clássico BeamNG →
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue"
import { nohesiOs, setCEFTyping } from "../shared/nohesiBridge.js"
import { resetSharedAudio, setUiSfxEnabled, uiSfxEnabled } from "../shared/uiSfx.js"

const props = defineProps({
  active: { type: Boolean, default: true },
})

const emit = defineEmits(["toast"])

const ESSENTIAL_AUDIO_SLIDERS = [
  {
    key: "AudioMasterVol",
    label: "Volume Geral",
    desc: "Nível mestre de todo o áudio do jogo",
  },
  {
    key: "AudioPowerVol",
    label: "Motor & Escape",
    desc: "Ronco do motor e linha de escape",
  },
  {
    key: "AudioForcedInductionVol",
    label: "Turbo & Compressor",
    desc: "Spool, blow-off (BOV) e supercharger",
  },
]

const ADVANCED_AUDIO_SLIDERS = [
  {
    key: "AudioEnvironmentVol",
    label: "Ambiente & Tráfego",
    desc: "Vento, pneu no asfalto e carros à volta",
  },
  {
    key: "AudioUiVol",
    label: "Interface BeamNG",
    desc: "Cliques e efeitos sonoros nativos",
  },
  {
    key: "AudioMusicVol",
    label: "Música",
    desc: "Volume da banda sonora do jogo",
  },
  {
    key: "AudioCollisionVol",
    label: "Colisões",
    desc: "Impactos, raspões e deformação",
  },
]

const UNIT_OPTS = [
  { key: "metric", label: "km/h · Métrico", toast: "Unidades: km/h (Métrico)" },
  { key: "imperial", label: "mph · Imperial", toast: "Unidades: mph (Imperial)" },
]

const GEARBOX_OPTS = [
  { key: "arcade", label: "Automática (Arcade)", toast: "Caixa: Automática (Arcade)" },
  { key: "realistic", label: "Manual (Realista)", toast: "Caixa: Manual (Realista)" },
]

const ASSIST_OPTS = [
  { key: "realistic", label: "Realista" },
  { key: "arcade", label: "Arcade" },
  { key: "off", label: "Desligado" },
]

const MINIMAP_STYLE_OPTS = [
  { key: "circle", label: "Circular", toast: "Minimapa: Circular" },
  { key: "rect", label: "Retangular", toast: "Minimapa: Retangular" },
]

const loading = ref(true)
const hasLoadedOnce = ref(false)
const resettingAudio = ref(false)
const advAudioOpen = ref(false)
const freeroamOpen = ref(false)

const form = reactive({
  AudioMasterVol: 1.0,
  AudioPowerVol: 0.85,
  AudioForcedInductionVol: 0.85,
  AudioEnvironmentVol: 0.8,
  AudioUiVol: 0.8,
  AudioMusicVol: 0.6,
  AudioCollisionVol: 0.85,
  AudioEnableStereoHeadphones: false,
  uiUnitLength: "metric",
  defaultGearboxBehavior: "arcade",
  absBehavior: "realistic",
  escBehavior: "realistic",
  minimapMode: "circle",
  smartRecovery: true,
  showMissionMarkers: true,
  enableGasStationsInFreeroam: true,
  enableDriftInFreeroam: true,
  enableDragRaceInFreeroam: true,
})

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function rangePct(val, min, max) {
  const span = Number(max) - Number(min)
  if (!Number.isFinite(span) || span <= 0) return "0%"
  const pct = clamp(((Number(val) - Number(min)) / span) * 100, 0, 100)
  return `${pct.toFixed(1)}%`
}

function formatVolPct(val) {
  const num = Number(val)
  if (!Number.isFinite(num)) return "0%"
  return `${Math.round(clamp(num, 0, 1.5) * 100)}%`
}

const unitIndex = computed(() =>
  Math.max(0, UNIT_OPTS.findIndex(u => u.key === form.uiUnitLength)),
)

const gearboxIndex = computed(() =>
  Math.max(0, GEARBOX_OPTS.findIndex(g => g.key === form.defaultGearboxBehavior)),
)

const absIndex = computed(() =>
  Math.max(0, ASSIST_OPTS.findIndex(a => a.key === form.absBehavior)),
)

const escIndex = computed(() =>
  Math.max(0, ASSIST_OPTS.findIndex(a => a.key === form.escBehavior)),
)

const minimapStyleIndex = computed(() => {
  const m = String(form.minimapMode || "circle").toLowerCase()
  return m === "rect" || m === "square" ? 1 : 0
})

async function loadOptions(silent = false) {
  if (!silent) loading.value = true
  try {
    const snap = await nohesiOs.getOptionsSnapshot()
    if (snap && typeof snap === "object" && snap.values && typeof snap.values === "object") {
      Object.keys(form).forEach(k => {
        if (snap.values[k] !== undefined) {
          form[k] = snap.values[k]
        }
      })
      if (form.minimapMode === "square") form.minimapMode = "rect"
      hasLoadedOnce.value = true
    }
  } catch (err) {
    if (!silent) {
      emit("toast", { text: "Erro ao ler definições de áudio e jogo.", kind: "error" })
    }
  } finally {
    if (!silent) loading.value = false
  }
}

async function updateOption(key, value, label) {
  const prev = form[key]
  form[key] = value
  try {
    const res = await nohesiOs.setOptionValue(key, value)
    if (res != null && res !== false && res?.ok !== false) {
      emit("toast", { text: label || "Definição guardada.", kind: "info" })
    } else {
      form[key] = prev
      emit("toast", { text: res?.error || "Não foi possível aplicar a definição.", kind: "error" })
    }
  } catch (err) {
    form[key] = prev
    emit("toast", { text: err?.message || "Falha ao aplicar definição.", kind: "error" })
  }
}

async function toggleOption(key, label) {
  const next = !form[key]
  await updateOption(key, next, `${label}: ${next ? "Ligado" : "Desligado"}`)
}

async function toggleFreeroamExtras() {
  const prevDrift = form.enableDriftInFreeroam
  const prevDrag = form.enableDragRaceInFreeroam
  const next = !prevDrift
  form.enableDriftInFreeroam = next
  form.enableDragRaceInFreeroam = next
  try {
    const [r1, r2] = await Promise.all([
      nohesiOs.setOptionValue("enableDriftInFreeroam", next),
      nohesiOs.setOptionValue("enableDragRaceInFreeroam", next),
    ])
    if (r1 === false || r1?.ok === false || r2 === false || r2?.ok === false) {
      form.enableDriftInFreeroam = prevDrift
      form.enableDragRaceInFreeroam = prevDrag
      emit("toast", {
        text: r1?.error || r2?.error || "Não foi possível atualizar os marcadores Drift / Drag.",
        kind: "error",
      })
      return
    }
    emit("toast", {
      text: `Drift / Drag no Mapa: ${next ? "Ligados" : "Ocultos"}`,
      kind: "info",
    })
  } catch (err) {
    form.enableDriftInFreeroam = prevDrift
    form.enableDragRaceInFreeroam = prevDrag
    emit("toast", { text: "Falha ao atualizar marcadores Drift / Drag.", kind: "error" })
  }
}

function onSliderInput(key, event) {
  const val = parseFloat(event?.target?.value)
  if (Number.isFinite(val)) {
    form[key] = val
  }
}

async function onSliderCommit(key, event, label) {
  const val = parseFloat(event?.target?.value)
  if (!Number.isFinite(val)) return
  await updateOption(key, val, `${label}: ${formatVolPct(val)}`)
}

function onToggleUiSfx() {
  const next = !uiSfxEnabled.value
  setUiSfxEnabled(next)
  emit("toast", {
    text: next ? "Som da interface ativado." : "Som da interface silenciado.",
    kind: "info",
  })
}

async function resetAudioEngine() {
  if (resettingAudio.value) return
  resettingAudio.value = true
  try {
    resetSharedAudio()
    const res = await nohesiOs.resetAudioEngine()
    if (res === false || res?.ok === false) {
      emit("toast", {
        text: res?.error || "WebAudio reiniciado, mas o motor FMOD reportou erro.",
        kind: "warn",
      })
      return
    }
    emit("toast", {
      text: res?.message || "Som do jogo reiniciado com sucesso!",
      kind: "success",
    })
  } catch (err) {
    emit("toast", {
      text: "WebAudio reiniciado. Não foi possível contactar o motor FMOD.",
      kind: "warn",
    })
  } finally {
    resettingAudio.value = false
  }
}

async function openVanillaOptions() {
  setCEFTyping(false)
  try {
    await nohesiOs.openVanillaOptions()
  } catch (err) {
    emit("toast", { text: "Não foi possível abrir o Painel Clássico BeamNG.", kind: "error" })
  }
}

watch(
  () => props.active,
  isAct => {
    if (isAct) {
      loadOptions(hasLoadedOnce.value)
    }
  },
)

onMounted(() => {
  loadOptions(false)
})
</script>

<style scoped>
@keyframes nhAgIn {
  from { opacity: 0; transform: translate3d(0, 8px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.nh-ag-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.nh-ag-loading {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 13px;
}

.nh-ag-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.nh-ag-col {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  padding-right: 2px;
  animation: nhAgIn 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

.nh-stagger-1 { animation-delay: 0ms; }
.nh-stagger-2 { animation-delay: 45ms; }

.nh-ag-col::-webkit-scrollbar {
  width: 5px;
}

.nh-ag-col::-webkit-scrollbar-track {
  background: transparent;
}

.nh-ag-col::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.24);
  border-radius: 999px;
}

.nh-ag-col::-webkit-scrollbar-thumb:hover {
  background: rgba(225, 29, 72, 0.65);
}

.nh-card {
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nh-full-card {
  flex: 1;
}

.nh-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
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

.nh-secondary-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  background: var(--nh-control, #151a24);
  color: #ffffff;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.nh-secondary-btn:hover:not(:disabled) {
  background: var(--nh-cta, #ffffff);
  border-color: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  transform: translate3d(0, -1px, 0);
}

.nh-secondary-btn:active:not(:disabled) { transform: scale(0.97); }
.nh-secondary-btn:disabled { opacity: 0.55; cursor: default; }

/* Fields & Sliders */
.nh-sliders-stack {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.nh-slider-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nh-slider-box.is-nested {
  background: var(--nh-card, #0f1218);
}

.nh-slider-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.nh-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nh-field.is-nested-field {
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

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

.nh-hint {
  font-size: 10.5px;
  color: var(--nh-text-kicker, #64748b);
}

.nh-val {
  font-size: 11.5px;
  font-weight: 700;
  color: #ffffff;
  flex-shrink: 0;
}

/* Toggle Rows */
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

.nh-toggle-row.is-nested {
  background: var(--nh-card, #0f1218);
}

.nh-toggle-row:hover {
  background: var(--nh-hover, #1a2130);
  border-color: var(--nh-border-strong, rgba(255, 255, 255, 0.14));
  transform: translate3d(0, -1px, 0);
}

.nh-toggle-row.is-on { border-color: rgba(16, 185, 129, 0.38); }

.nh-toggle-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-toggle-copy strong { font-size: 12px; font-weight: 700; color: var(--nh-text-primary, #f4f6f8); }
.nh-toggle-copy span { font-size: 10.5px; color: var(--nh-text-label, #8292a8); }

/* Sliding Segmented Controls */
.nh-seg {
  position: relative;
  display: grid;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  padding: 3px;
}

.nh-seg-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.nh-seg-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }

.nh-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  border-radius: 6px;
  background: var(--nh-cta, #ffffff);
  pointer-events: none;
  transition: transform 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-pill-2 { width: calc((100% - 6px) / 2); }
.nh-pill-3 { width: calc((100% - 6px) / 3); }

.nh-seg-btn {
  position: relative;
  z-index: 1;
  height: 29px;
  padding: 0 6px;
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
  transition: color 0.15s ease, transform 0.1s ease;
}

.nh-seg-btn:hover { color: #ffffff; }
.nh-seg-btn:active { transform: scale(0.97); }
.nh-seg-btn.is-active { color: var(--nh-floor, #090b0e); font-weight: 700; }

/* Collapsible Drawers */
.nh-drawer {
  border-radius: 9px;
  background: var(--nh-modal, #0d1016);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  overflow: hidden;
}

.nh-drawer-btn {
  width: 100%;
  padding: 10px 12px;
  background: transparent;
  border: none;
  color: var(--nh-text-secondary, #cbd5e1);
  font-family: inherit;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.nh-drawer-btn:hover {
  background: rgba(255, 255, 255, 0.03);
  color: #ffffff;
}

.nh-drawer-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nh-drawer-title strong {
  font-size: 12px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-drawer-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-muted, #94a3b8);
  font-size: 10px;
  font-weight: 700;
}

.nh-drawer-chevron {
  display: inline-block;
  font-size: 13px;
  color: var(--nh-text-muted, #94a3b8);
  transition: transform 0.18s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), color 0.14s ease;
}

.nh-drawer-chevron.is-open {
  transform: rotate(180deg);
  color: var(--nh-crimson, #e11d48);
}

.nh-drawer-body {
  padding: 0 11px 11px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* Right Card Footer */
.nh-card-footer {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-footer-hint {
  font-size: 11px;
  color: var(--nh-text-label, #8292a8);
  line-height: 1.35;
}
</style>
