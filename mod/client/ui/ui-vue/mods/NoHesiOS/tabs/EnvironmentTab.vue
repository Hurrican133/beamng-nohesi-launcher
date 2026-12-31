<template>
  <section class="nh-panel nh-scroll-panel">
    <div class="nh-env-header">
      <div class="nh-section-head">
        <span class="nh-kicker">ATMOSFERA &amp; ILUMINAÇÃO</span>
        <h2>Ambiente &amp; Relógio</h2>
        <p>Seleciona uma condição atmosférica ou define manualmente a hora do dia na autoestrada.</p>
      </div>

      <button
        v-if="props.isMultiplayer"
        type="button"
        role="switch"
        :aria-checked="syncWithRoom"
        class="nh-sync-pill"
        :class="{ 'is-on': syncWithRoom }"
        title="Quando ativo em Multiplayer, aplica o ambiente e hora para toda a sala (Host/Admin)"
        @click="toggleRoomSync"
      >
        <span class="nh-toggle-dot" aria-hidden="true" />
        <span>Sincronizar com a Sala (Host): {{ syncWithRoom ? "ON" : "OFF" }}</span>
        <span class="nh-switch-track" :class="{ 'is-on': syncWithRoom }" aria-hidden="true">
          <span class="nh-switch-thumb" />
        </span>
      </button>
    </div>

    <div class="nh-env-grid">
      <button
        v-for="preset in ENV_PRESETS"
        :key="preset.id"
        type="button"
        class="nh-env-card"
        :class="['env-' + preset.id, { 'is-active': activeEnvPreset === preset.id }]"
        @click="applyEnvPreset(preset)"
      >
        <div class="nh-env-swatch-wrap" aria-hidden="true">
          <div class="nh-env-swatch" />
        </div>
        <div class="nh-env-body">
          <div class="nh-env-top">
            <span class="nh-env-clock nh-num">{{ preset.clock }}</span>
            <span v-if="activeEnvPreset === preset.id" class="nh-active-pill">ATIVO</span>
          </div>
          <h3>{{ preset.title }}</h3>
          <p>{{ preset.desc }}</p>
        </div>
      </button>
    </div>

    <div class="nh-surface-card nh-time-card">
      <div class="nh-time-head">
        <div>
          <span class="nh-field-label">HORA DA AUTOESTRADA (24H)</span>
          <div class="nh-clock-value nh-num">{{ formattedClock }}</div>
        </div>

        <button
          type="button"
          role="switch"
          :aria-checked="localPlay"
          class="nh-toggle-pill"
          :class="{ 'is-on': localPlay }"
          @click="toggleTimePlay"
        >
          <span class="nh-toggle-dot" aria-hidden="true" />
          <span>Tempo Dinâmico: {{ localPlay ? "Ativo" : "Pausado" }}</span>
          <span class="nh-switch-track" :class="{ 'is-on': localPlay }" aria-hidden="true">
            <span class="nh-switch-thumb" />
          </span>
        </button>
      </div>

      <input
        v-model.number="localHour24"
        type="range"
        class="nh-time-slider"
        min="0"
        max="23.95"
        step="0.05"
        aria-label="Hora do dia"
        @input="onTimeSliderInput"
        @change="onTimeSliderCommit"
      />

      <div class="nh-time-marks nh-num">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
        <span>23:59</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { nohesiMain, nohesiOs } from "../shared/nohesiBridge.js"

const props = defineProps({
  env: { type: Object, required: true },
  isMultiplayer: { type: Boolean, default: false },
})

const emit = defineEmits(["toast", "update-env"])

const ENV_PRESETS = [
  {
    id: "midnight",
    title: "Meia-Noite",
    clock: "00:00",
    hour: 0.0,
    desc: "Autoestrada noturna com foco em faróis e iluminação urbana.",
  },
  {
    id: "sunset",
    title: "Pôr do Sol",
    clock: "18:00",
    hour: 18.0,
    desc: "Luz rasante dourada com reflexos quentes no asfalto.",
  },
  {
    id: "day",
    title: "Dia Claro",
    clock: "12:00",
    hour: 12.0,
    desc: "Céu limpo e visibilidade total para velocidade máxima.",
  },
  {
    id: "rain",
    title: "Chuva",
    clock: "23:30",
    hour: 23.5,
    desc: "Céu carregado com nuvens densas e neblina atmosférica.",
  },
]

const localHour24 = ref(Number(props.env?.hour24) || 0)
const localPlay = ref(!!props.env?.play)
const activeEnvPreset = ref("")
const syncWithRoom = ref(!!props.isMultiplayer)
const userToggledSync = ref(false)

let timeSliderTimer = null

watch(
  () => props.env,
  next => {
    if (!next) return
    if (Number.isFinite(Number(next.hour24))) localHour24.value = Number(next.hour24)
    localPlay.value = !!next.play
  },
  { deep: true },
)

watch(
  () => props.isMultiplayer,
  isMp => {
    if (!isMp) {
      syncWithRoom.value = false
      userToggledSync.value = false
    } else if (!userToggledSync.value) {
      syncWithRoom.value = true
    }
  },
)

const effectiveRoomSync = computed(() => !!props.isMultiplayer && syncWithRoom.value)

const formattedClock = computed(() => {
  const raw = Number(localHour24.value) || 0
  const wrapped = ((raw % 24) + 24) % 24
  const hh = Math.floor(wrapped)
  const mm = Math.floor((wrapped - hh) * 60)
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
})

function toggleRoomSync() {
  if (!props.isMultiplayer) return
  userToggledSync.value = true
  syncWithRoom.value = !syncWithRoom.value
  emit("toast", {
    text: syncWithRoom.value
      ? "Sincronização com a sala ativada (Host/Admin)."
      : "Alterações de ambiente apenas locais.",
    kind: "info",
  })
}

async function refreshEnvironment() {
  try {
    const state = await nohesiOs.getEnvironmentState()
    if (state && typeof state === "object") {
      const hour24 = Number.isFinite(Number(state.hour24)) ? Number(state.hour24) : 0
      const play = !!state.play
      const time = Number.isFinite(Number(state.time)) ? Number(state.time) : 0.5
      localHour24.value = hour24
      localPlay.value = play
      emit("update-env", { hour24, play, time })
    }
  } catch (err) {
    // ignore
  }
}

async function syncRoomEnvIfEnabled(payload) {
  if (!effectiveRoomSync.value) return
  if (typeof nohesiMain.syncRoomEnvironment !== "function") return
  try {
    await nohesiMain.syncRoomEnvironment(payload)
  } catch (err) {
    // ignore if solo or not host
  }
}

async function applyEnvPreset(preset) {
  activeEnvPreset.value = preset.id
  localHour24.value = preset.hour
  localPlay.value = false
  try {
    const nextEnv = await nohesiOs.applyEnvironmentPreset(preset.id)
    if (nextEnv === false || nextEnv?.ok === false) {
      emit("toast", { text: "Não foi possível alterar o ambiente.", kind: "error" })
      return
    }
    const hour24 = Number.isFinite(Number(nextEnv?.hour24)) ? Number(nextEnv.hour24) : preset.hour
    const play = typeof nextEnv?.play === "boolean" ? nextEnv.play : false
    const time = Number.isFinite(Number(nextEnv?.time)) ? Number(nextEnv.time) : props.env?.time ?? 0.5
    localHour24.value = hour24
    localPlay.value = play
    emit("update-env", { hour24, play, time })

    await syncRoomEnvIfEnabled({ presetId: preset.id, hour24, play })

    emit("toast", {
      text: effectiveRoomSync.value ? `Ambiente sincronizado: ${preset.title}` : `Ambiente: ${preset.title}`,
      kind: "success",
    })
  } catch (err) {
    emit("toast", { text: "Não foi possível alterar o ambiente.", kind: "error" })
  }
}

function sendTimeHour(commit = false) {
  activeEnvPreset.value = ""
  const hour24 = Number(localHour24.value) || 0
  const play = !!localPlay.value
  emit("update-env", { hour24, play })
  nohesiOs.setTimeHour(hour24, play).catch(() => {})
  if (commit) {
    syncRoomEnvIfEnabled({ presetId: null, hour24, play })
  }
}

function onTimeSliderInput() {
  if (timeSliderTimer) return
  timeSliderTimer = setTimeout(() => {
    timeSliderTimer = null
    sendTimeHour(false)
  }, 60)
}

function onTimeSliderCommit() {
  if (timeSliderTimer) {
    clearTimeout(timeSliderTimer)
    timeSliderTimer = null
  }
  sendTimeHour(true)
}

async function toggleTimePlay() {
  const prev = localPlay.value
  localPlay.value = !prev
  const hour24 = Number(localHour24.value) || 0
  try {
    const res = await nohesiOs.setTimeHour(hour24, localPlay.value)
    if (res === false || res?.ok === false) {
      localPlay.value = prev
      emit("toast", { text: "Não foi possível alterar o tempo dinâmico.", kind: "error" })
      return
    }
    emit("update-env", { hour24, play: localPlay.value })
    await syncRoomEnvIfEnabled({ presetId: activeEnvPreset.value || null, hour24, play: localPlay.value })
    emit("toast", {
      text: localPlay.value ? "Tempo dinâmico ativado." : "Tempo pausado.",
      kind: "info",
    })
  } catch (err) {
    localPlay.value = prev
    emit("toast", { text: "Não foi possível alterar o tempo dinâmico.", kind: "error" })
  }
}

onMounted(() => {
  refreshEnvironment()
})

onUnmounted(() => {
  if (timeSliderTimer) {
    clearTimeout(timeSliderTimer)
    timeSliderTimer = null
  }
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

.nh-env-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.nh-section-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.nh-kicker {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-section-head h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: #f4f6f8;
  letter-spacing: -0.01em;
}

.nh-section-head p {
  margin: 0;
  font-size: 12.5px;
  color: #94a3b8;
}

.nh-sync-pill,
.nh-toggle-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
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

.nh-sync-pill:hover,
.nh-toggle-pill:hover {
  border-color: rgba(255, 255, 255, 0.34);
  color: #ffffff;
}

.nh-sync-pill:active,
.nh-toggle-pill:active {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-sync-pill.is-on,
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

.nh-sync-pill.is-on .nh-toggle-dot,
.nh-toggle-pill.is-on .nh-toggle-dot {
  background: #10b981;
}

.nh-sync-pill.is-on .nh-toggle-dot::after,
.nh-toggle-pill.is-on .nh-toggle-dot::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: #10b981;
  opacity: 0.55;
  transform: scale(1);
  animation: nh-env-dot-ping 2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  pointer-events: none;
}

@keyframes nh-env-dot-ping {
  0% {
    transform: scale(1);
    opacity: 0.6;
  }
  75%, 100% {
    transform: scale(2.35);
    opacity: 0;
  }
}

.nh-switch-track {
  position: relative;
  width: 30px;
  height: 16px;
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
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #94a3b8;
  transform: translate3d(0, 0, 0);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease;
}

.nh-switch-track.is-on .nh-switch-thumb {
  transform: translate3d(14px, 0, 0);
  background: #ffffff;
}

.nh-env-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding-top: 2px;
}

.nh-env-card {
  position: relative;
  padding: 0;
  text-align: left;
  border-radius: 9px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #f4f6f8;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease, background-color 0.16s ease;
}

.nh-env-card::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: #e11d48;
  transform: scaleX(0);
  transform-origin: left center;
  opacity: 0;
  pointer-events: none;
  z-index: 2;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
}

.nh-env-card:hover {
  border-color: rgba(255, 255, 255, 0.32);
  background: #171d28;
  transform: translate3d(0, -2px, 0);
}

.nh-env-card:hover::after {
  transform: scaleX(0.35);
  opacity: 0.72;
}

.nh-env-card:active {
  transform: translate3d(0, 0, 0) scale(0.98);
  transition-duration: 0.08s;
}

.nh-env-card.is-active {
  border-color: rgba(225, 29, 72, 0.78);
  background: #181f2c;
}

.nh-env-card.is-active::after {
  transform: scaleX(1);
  opacity: 1;
}

.nh-env-swatch-wrap {
  height: 44px;
  width: 100%;
  overflow: hidden;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.nh-env-swatch {
  height: 100%;
  width: 100%;
  transform: scale(1);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-env-card:hover .nh-env-swatch,
.nh-env-card.is-active .nh-env-swatch {
  transform: scale(1.06);
}

.env-midnight .nh-env-swatch {
  background: linear-gradient(135deg, #070a12 0%, #141e33 100%);
}

.env-sunset .nh-env-swatch {
  background: linear-gradient(135deg, #271722 0%, #8c3f2b 58%, #c77b38 100%);
}

.env-day .nh-env-swatch {
  background: linear-gradient(135deg, #233a54 0%, #567d9e 100%);
}

.env-rain .nh-env-swatch {
  background: linear-gradient(135deg, #12171e 0%, #2c3745 100%);
}

.nh-env-body {
  padding: 13px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.nh-env-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nh-env-clock {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #94a3b8;
}

.nh-active-pill {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  padding: 2px 6px;
  border-radius: 4px;
  background: #e11d48;
  color: #ffffff;
}

.nh-env-body h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
}

.nh-env-body p {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: #94a3b8;
}

.nh-surface-card {
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 9px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.nh-field-label {
  display: block;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-time-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-clock-value {
  font-size: 28px;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: 0.02em;
  margin-top: 2px;
}

.nh-time-slider {
  width: 100%;
  height: 6px;
  appearance: none;
  background: #1f2735;
  border-radius: 999px;
  outline: none;
  cursor: pointer;
}

.nh-time-slider::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  border: 2px solid #0d1015;
  cursor: pointer;
  transform: scale(1);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.14s ease;
}

.nh-time-slider:hover::-webkit-slider-thumb {
  transform: scale(1.15);
}

.nh-time-slider:active::-webkit-slider-thumb {
  transform: scale(1.22);
  background: #e11d48;
}

.nh-time-marks {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #64748b;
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
