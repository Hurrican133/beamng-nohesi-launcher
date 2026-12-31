<template>
  <section class="nh-panel nh-scroll-panel">
    <div class="nh-traffic-header">
      <div class="nh-section-head">
        <span class="nh-kicker">TRÁFEGO DA AUTOESTRADA</span>
        <h2>Presets &amp; Controlo de Fluxo</h2>
        <p>Ajusta a densidade e velocidade do tráfego local. Em Multiplayer, as definições aplicam-se localmente na tua sessão.</p>
      </div>

      <span class="nh-traffic-status-pill nh-num" :class="{ 'is-live': nohesi.trafficActive }">
        <span class="nh-live-dot" :class="{ 'is-live': nohesi.trafficActive }" aria-hidden="true" />
        <span>
          {{ nohesi.trafficActive ? `Tráfego Ativo · ${nohesi.trafficCount} carros` : "Tráfego Inativo" }}
        </span>
      </span>
    </div>

    <div class="nh-preset-grid">
      <button
        v-for="preset in TRAFFIC_PRESETS"
        :key="preset.id"
        type="button"
        class="nh-preset-card"
        :class="{ 'is-active': nohesi.presetId === preset.id }"
        @click="applyPreset(preset)"
      >
        <div class="nh-preset-top">
          <span class="nh-preset-tag">{{ preset.tag }}</span>
          <span v-if="nohesi.presetId === preset.id" class="nh-active-pill">ATIVO</span>
        </div>
        <h3>{{ preset.title }}</h3>
        <p>{{ preset.desc }}</p>
        <div class="nh-preset-specs nh-num">
          <span>{{ preset.cars }} carros</span>
          <span>{{ preset.speed }} km/h</span>
        </div>
      </button>
    </div>

    <div class="nh-stepper-grid">
      <div class="nh-surface-card">
        <span class="nh-field-label">QUANTIDADE DE TRÁFEGO</span>
        <div class="nh-stepper-row">
          <button type="button" class="nh-step-btn" @click="adjustTrafficCount(-2)">-2</button>
          <button type="button" class="nh-step-btn" @click="adjustTrafficCount(-1)">-1</button>
          <div class="nh-step-readout nh-num">
            <strong>{{ nohesi.configuredTrafficCount }}</strong>
            <span class="nh-step-live-sub">
              <span v-if="nohesi.trafficActive" class="nh-live-dot is-live is-mini" aria-hidden="true" />
              <span>ativos: {{ nohesi.trafficCount }}</span>
            </span>
          </div>
          <button type="button" class="nh-step-btn" @click="adjustTrafficCount(1)">+1</button>
          <button type="button" class="nh-step-btn" @click="adjustTrafficCount(2)">+2</button>
        </div>
      </div>

      <div class="nh-surface-card">
        <span class="nh-field-label">VELOCIDADE DO TRÁFEGO</span>
        <div class="nh-stepper-row">
          <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(-20)">-20</button>
          <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(-10)">-10</button>
          <div class="nh-step-readout nh-num">
            <strong>{{ nohesi.trafficSpeedKmh }}</strong>
            <span>km/h</span>
          </div>
          <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(10)">+10</button>
          <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(20)">+20</button>
        </div>
      </div>
    </div>

    <div class="nh-surface-card nh-ai-rules-card">
      <div class="nh-ai-rules-head">
        <div class="nh-ai-rules-title-wrap">
          <span class="nh-ai-accent-bar" aria-hidden="true" />
          <div>
            <span class="nh-kicker">REGRAS &amp; COMPORTAMENTO DA IA</span>
            <h3>Condução Inteligente da Autoestrada</h3>
          </div>
        </div>
        <span class="nh-ai-style-badge">{{ currentAiStyleLabel }}</span>
      </div>

      <div class="nh-ai-style-block">
        <span class="nh-field-label">PERFIL DE CONDUÇÃO IA</span>
        <div class="nh-ai-seg-grid" role="radiogroup" aria-label="Perfil de Condução IA">
          <button
            v-for="style in TRAFFIC_AI_STYLES"
            :key="style.id"
            type="button"
            role="radio"
            :aria-checked="nohesi.trafficAiStyle === style.id"
            class="nh-ai-seg-btn"
            :class="{ 'is-active': nohesi.trafficAiStyle === style.id }"
            @click="setTrafficAiStyle(style)"
          >
            <span class="nh-ai-seg-title">{{ style.label }}</span>
            <span class="nh-ai-seg-desc">{{ style.desc }}</span>
          </button>
        </div>
      </div>

      <div class="nh-ai-toggle-grid">
        <button
          type="button"
          role="switch"
          :aria-checked="nohesi.modernTrafficFleet"
          :disabled="updatingFleet"
          class="nh-ai-toggle-card"
          :class="{ 'is-on': nohesi.modernTrafficFleet }"
          @click="toggleModernTrafficFleet"
        >
          <div class="nh-ai-toggle-top">
            <strong>Frota Moderna</strong>
            <span class="nh-switch-wrap">
              <span class="nh-ai-state-text">{{ nohesi.modernTrafficFleet ? "ON" : "OFF" }}</span>
              <span class="nh-switch-track" :class="{ 'is-on': nohesi.modernTrafficFleet }" aria-hidden="true">
                <span class="nh-switch-thumb" />
              </span>
            </span>
          </div>
          <p>Carros modernos de autoestrada (sem clássicos dos anos 60)</p>
        </button>

        <button
          type="button"
          role="switch"
          :aria-checked="nohesi.trafficSignalsAndLights"
          class="nh-ai-toggle-card"
          :class="{ 'is-on': nohesi.trafficSignalsAndLights }"
          @click="toggleTrafficSignalsAndLights"
        >
          <div class="nh-ai-toggle-top">
            <strong>Piscas &amp; Luzes IA</strong>
            <span class="nh-switch-wrap">
              <span class="nh-ai-state-text">{{ nohesi.trafficSignalsAndLights ? "ON" : "OFF" }}</span>
              <span class="nh-switch-track" :class="{ 'is-on': nohesi.trafficSignalsAndLights }" aria-hidden="true">
                <span class="nh-switch-thumb" />
              </span>
            </span>
          </div>
          <p>Piscas, 4 piscas em travagem/acidente e faróis automáticos</p>
        </button>

        <button
          type="button"
          role="switch"
          :aria-checked="nohesi.trafficPoliceEnabled"
          :disabled="updatingPolice"
          class="nh-ai-toggle-card nh-ai-police-card"
          :class="{ 'is-on': nohesi.trafficPoliceEnabled }"
          @click="toggleTrafficPolice"
        >
          <div class="nh-ai-toggle-top">
            <strong>Polícia IA</strong>
            <span class="nh-switch-wrap">
              <span class="nh-ai-state-text">{{ nohesi.trafficPoliceEnabled ? "ON" : "OFF" }}</span>
              <span class="nh-switch-track is-police" :class="{ 'is-on': nohesi.trafficPoliceEnabled }" aria-hidden="true">
                <span class="nh-switch-thumb" />
              </span>
            </span>
          </div>
          <p>Patrulhas modernas e perseguições opcionais</p>
        </button>
      </div>
    </div>

    <div class="nh-action-row">
      <button type="button" class="nh-primary-btn" @click="spawnTraffic">Gerar Tráfego</button>
      <button type="button" class="nh-danger-btn" @click="clearTraffic">Limpar</button>
      <button type="button" class="nh-secondary-btn" @click="resetRun">Reiniciar Run</button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from "vue"
import { nohesiMain } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
})

const emit = defineEmits(["toast", "patch-nohesi", "lock-field"])

const TRAFFIC_PRESETS = [
  {
    id: "chill_cruise",
    title: "Chill Cruise",
    tag: "FLUIDO",
    cars: 8,
    speed: 90,
    aiStyle: "realistic",
    desc: "Tráfego leve para condução noturna sem pressão. Batidas não apagam o combo.",
  },
  {
    id: "nohesi_classic",
    title: "NoHesi Classic",
    tag: "EQUILIBRADO",
    cars: 12,
    speed: 110,
    aiStyle: "highway_flow",
    desc: "Ritmo clássico de autoestrada para ultrapassagens limpas em velocidade.",
  },
  {
    id: "insane_traffic",
    title: "Insane Traffic",
    tag: "DENSO",
    cars: 18,
    speed: 135,
    aiStyle: "highway_flow",
    desc: "Espaços curtos, velocidades elevadas e margem mínima de erro.",
  },
  {
    id: "wrong_way_chaos",
    title: "Wrong-Way Chaos",
    tag: "EXTREMO",
    cars: 20,
    speed: 150,
    aiStyle: "aggressive",
    desc: "Tráfego agressivo e imprevisível. Máximo risco e intensidade.",
  },
]

const TRAFFIC_AI_STYLES = [
  { id: "realistic", label: "Realista", desc: "Faixas rigorosas, semáforos e limites" },
  { id: "highway_flow", label: "Fluido Autoestrada", desc: "Fluxo rápido e previsível na Shutoko" },
  { id: "aggressive", label: "Agressivo", desc: "Mais velocidade e trocas de faixa sinalizadas" },
]

const updatingAiStyle = ref(false)
const updatingFleet = ref(false)
const updatingSignals = ref(false)
const updatingPolice = ref(false)

const currentAiStyleLabel = computed(() => {
  const found = TRAFFIC_AI_STYLES.find(s => s.id === props.nohesi.trafficAiStyle)
  return found ? found.label : "Fluido Autoestrada"
})

async function applyPreset(preset) {
  const prevPresetId = props.nohesi.presetId
  const prevAiStyle = props.nohesi.trafficAiStyle
  const patch = { presetId: preset.id }
  if (preset.aiStyle) patch.trafficAiStyle = preset.aiStyle
  emit("patch-nohesi", patch)
  try {
    const res = await nohesiMain.applyPreset(preset.id)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { presetId: prevPresetId, trafficAiStyle: prevAiStyle })
      emit("toast", { text: "Não foi possível aplicar o preset.", kind: "error" })
      return
    }
    emit("toast", { text: `Preset aplicado: ${preset.title}`, kind: "success" })
  } catch (err) {
    emit("patch-nohesi", { presetId: prevPresetId, trafficAiStyle: prevAiStyle })
    emit("toast", { text: "Não foi possível aplicar o preset.", kind: "error" })
  }
}

async function setTrafficAiStyle(style) {
  if (!style || updatingAiStyle.value || props.nohesi.trafficAiStyle === style.id) return
  const prev = props.nohesi.trafficAiStyle
  emit("patch-nohesi", { trafficAiStyle: style.id })
  updatingAiStyle.value = true
  emit("lock-field", { field: "trafficAiStyle", locked: true })
  try {
    const res = await nohesiMain.setTrafficAiStyle(style.id)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { trafficAiStyle: prev })
      emit("toast", { text: "Não foi possível alterar o perfil da IA.", kind: "error" })
      return
    }
    emit("toast", { text: `Perfil IA: ${style.label}`, kind: "success" })
  } catch (err) {
    emit("patch-nohesi", { trafficAiStyle: prev })
    emit("toast", { text: "Não foi possível alterar o perfil da IA.", kind: "error" })
  } finally {
    updatingAiStyle.value = false
    emit("lock-field", { field: "trafficAiStyle", locked: false })
  }
}

async function toggleModernTrafficFleet() {
  if (updatingFleet.value) return
  const prev = props.nohesi.modernTrafficFleet
  const next = !prev
  const wasActive = props.nohesi.trafficActive
  emit("patch-nohesi", { modernTrafficFleet: next })
  updatingFleet.value = true
  emit("lock-field", { field: "modernTrafficFleet", locked: true })
  if (wasActive) {
    emit("toast", {
      text: next ? "Frota Moderna ativada — a atualizar tráfego..." : "Frota Moderna desativada — a atualizar tráfego...",
      kind: "info",
    })
  }
  try {
    const res = await nohesiMain.setModernTrafficFleet(next)
    if (res == null || res?.ok === false) {
      emit("patch-nohesi", { modernTrafficFleet: prev })
      emit("toast", { text: res?.error || "Não foi possível atualizar a Frota Moderna.", kind: "error" })
      return
    }
    const applied = Boolean(res?.enabled ?? (typeof res === "boolean" ? res : next))
    emit("patch-nohesi", { modernTrafficFleet: applied })
    if (!wasActive) {
      emit("toast", {
        text: applied ? "Frota Moderna ativada" : "Frota Moderna desativada",
        kind: applied ? "success" : "info",
      })
    }
  } catch (err) {
    emit("patch-nohesi", { modernTrafficFleet: prev })
    emit("toast", { text: "Não foi possível atualizar a Frota Moderna.", kind: "error" })
  } finally {
    updatingFleet.value = false
    emit("lock-field", { field: "modernTrafficFleet", locked: false })
  }
}

async function toggleTrafficSignalsAndLights() {
  if (updatingSignals.value) return
  const prev = props.nohesi.trafficSignalsAndLights
  const next = !prev
  emit("patch-nohesi", { trafficSignalsAndLights: next })
  updatingSignals.value = true
  emit("lock-field", { field: "trafficSignalsAndLights", locked: true })
  try {
    const res = await nohesiMain.setTrafficSignalsAndLights(next)
    if (res == null || res?.ok === false) {
      emit("patch-nohesi", { trafficSignalsAndLights: prev })
      emit("toast", { text: res?.error || "Não foi possível atualizar Piscas & Luzes IA.", kind: "error" })
      return
    }
    const applied = Boolean(res?.enabled ?? (typeof res === "boolean" ? res : next))
    emit("patch-nohesi", { trafficSignalsAndLights: applied })
    emit("toast", {
      text: applied ? "Piscas & Luzes IA ativados" : "Piscas & Luzes IA desativados",
      kind: applied ? "success" : "info",
    })
  } catch (err) {
    emit("patch-nohesi", { trafficSignalsAndLights: prev })
    emit("toast", { text: "Não foi possível atualizar Piscas & Luzes IA.", kind: "error" })
  } finally {
    updatingSignals.value = false
    emit("lock-field", { field: "trafficSignalsAndLights", locked: false })
  }
}

async function toggleTrafficPolice() {
  if (updatingPolice.value) return
  const prev = props.nohesi.trafficPoliceEnabled
  const next = !prev
  const wasActive = props.nohesi.trafficActive
  emit("patch-nohesi", { trafficPoliceEnabled: next })
  updatingPolice.value = true
  emit("lock-field", { field: "trafficPoliceEnabled", locked: true })
  if (wasActive) {
    emit("toast", {
      text: next ? "Polícia IA ativada — a atualizar tráfego..." : "Polícia IA desativada — a atualizar tráfego...",
      kind: "info",
    })
  }
  try {
    const res = await nohesiMain.setTrafficPolice(next)
    if (res == null || res?.ok === false) {
      emit("patch-nohesi", { trafficPoliceEnabled: prev })
      emit("toast", { text: res?.error || "Não foi possível atualizar a Polícia IA.", kind: "error" })
      return
    }
    const applied = Boolean(res?.enabled ?? (typeof res === "boolean" ? res : next))
    emit("patch-nohesi", { trafficPoliceEnabled: applied })
    if (!wasActive) {
      emit("toast", {
        text: applied ? "Polícia IA ativada" : "Polícia IA desativada",
        kind: applied ? "success" : "info",
      })
    }
  } catch (err) {
    emit("patch-nohesi", { trafficPoliceEnabled: prev })
    emit("toast", { text: "Não foi possível atualizar a Polícia IA.", kind: "error" })
  } finally {
    updatingPolice.value = false
    emit("lock-field", { field: "trafficPoliceEnabled", locked: false })
  }
}

async function adjustTrafficCount(delta) {
  try {
    await nohesiMain.adjustTrafficCount(delta)
  } catch (err) {
    // ignore
  }
}

async function adjustTrafficSpeed(delta) {
  try {
    await nohesiMain.adjustTrafficSpeed(delta)
  } catch (err) {
    // ignore
  }
}

async function spawnTraffic() {
  try {
    const res = await nohesiMain.spawnTraffic()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível gerar o tráfego.", kind: "error" })
      return
    }
    emit("toast", { text: "A gerar tráfego...", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível gerar o tráfego.", kind: "error" })
  }
}

async function clearTraffic() {
  try {
    const res = await nohesiMain.clearTraffic()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível limpar o tráfego.", kind: "error" })
      return
    }
    emit("toast", { text: "Tráfego limpo.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível limpar o tráfego.", kind: "error" })
  }
}

async function resetRun() {
  try {
    const res = await nohesiMain.resetRun()
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível reiniciar a run.", kind: "error" })
      return
    }
    emit("toast", { text: "Run reiniciada.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível reiniciar a run.", kind: "error" })
  }
}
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

.nh-traffic-header {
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

.nh-traffic-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #131720;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  flex-shrink: 0;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}

.nh-traffic-status-pill.is-live {
  border-color: rgba(16, 185, 129, 0.42);
  background: #12211e;
  color: #d1fae5;
}

.nh-live-dot {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #64748b;
  flex-shrink: 0;
}

.nh-live-dot.is-mini {
  width: 6px;
  height: 6px;
}

.nh-live-dot.is-live {
  background: #10b981;
}

.nh-live-dot.is-live::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: #10b981;
  opacity: 0.55;
  transform: scale(1);
  animation: nh-dot-ping 2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  pointer-events: none;
}

@keyframes nh-dot-ping {
  0% {
    transform: scale(1);
    opacity: 0.6;
  }
  75%, 100% {
    transform: scale(2.35);
    opacity: 0;
  }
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

.nh-preset-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding-top: 2px;
}

.nh-preset-card {
  position: relative;
  overflow: hidden;
  text-align: left;
  padding: 15px 15px 14px;
  border-radius: 9px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #f4f6f8;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background-color 0.16s ease;
}

.nh-preset-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: #e11d48;
  transform: scaleX(0);
  transform-origin: left center;
  opacity: 0;
  pointer-events: none;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
}

.nh-preset-card:hover {
  border-color: rgba(255, 255, 255, 0.28);
  background: #171c27;
  transform: translate3d(0, -2px, 0);
}

.nh-preset-card:hover::before {
  transform: scaleX(0.35);
  opacity: 0.72;
}

.nh-preset-card:active {
  transform: translate3d(0, 0, 0) scale(0.98);
  transition-duration: 0.08s;
}

.nh-preset-card.is-active {
  border-color: rgba(255, 255, 255, 0.82);
  background: #171d29;
}

.nh-preset-card.is-active::before {
  transform: scaleX(1);
  opacity: 1;
}

.nh-preset-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-preset-tag {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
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

.nh-preset-card h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
}

.nh-preset-card p {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: #94a3b8;
  flex: 1;
}

.nh-preset-specs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  font-size: 11.5px;
  font-weight: 600;
  color: #cbd5e1;
}

.nh-stepper-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.nh-stepper-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nh-step-btn {
  width: 44px;
  height: 36px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #171d28;
  color: #e2e8f0;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.1s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}

.nh-step-btn:hover {
  border-color: rgba(255, 255, 255, 0.35);
  background: #1e2634;
  color: #ffffff;
}

.nh-step-btn:active {
  transform: scale(0.94);
  transition-duration: 0.07s;
}

.nh-step-readout {
  flex: 1;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
}

.nh-step-live-sub {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.nh-step-readout strong {
  font-size: 22px;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.1;
}

.nh-step-readout span {
  font-size: 11px;
  color: #64748b;
}

.nh-ai-rules-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-ai-rules-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.nh-ai-accent-bar {
  width: 2px;
  height: 28px;
  background: #e11d48;
  border-radius: 1px;
  flex-shrink: 0;
}

.nh-ai-rules-head h3 {
  margin: 1px 0 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #ffffff;
}

.nh-ai-style-badge {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 3px 9px;
  border-radius: 5px;
  background: #141821;
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #cbd5e1;
  flex-shrink: 0;
}

.nh-ai-style-block {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nh-ai-seg-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  background: #0d1015;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.nh-ai-seg-btn {
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #cbd5e1;
  padding: 8px 11px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 2px;
  cursor: pointer;
  transition: color 0.14s ease, border-color 0.14s ease, background-color 0.14s ease, transform 0.1s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-ai-seg-btn:hover {
  background: #141821;
  color: #ffffff;
}

.nh-ai-seg-btn:active {
  transform: scale(0.98);
}

.nh-ai-seg-btn.is-active {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nh-ai-seg-title {
  font-size: 12.5px;
  font-weight: 700;
  color: inherit;
  line-height: 1.25;
}

.nh-ai-seg-desc {
  font-size: 11px;
  line-height: 1.3;
  color: #64748b;
}

.nh-ai-seg-btn.is-active .nh-ai-seg-desc {
  color: #334155;
}

.nh-ai-toggle-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.nh-ai-toggle-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 11px 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-top: 2px solid transparent;
  background: #0d1015;
  color: #f4f6f8;
  text-align: left;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background-color 0.16s ease;
}

.nh-ai-toggle-card:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.28);
  background: #141821;
  transform: translate3d(0, -1px, 0);
}

.nh-ai-toggle-card:active:not(:disabled) {
  transform: translate3d(0, 0, 0) scale(0.98);
  transition-duration: 0.07s;
}

.nh-ai-toggle-card.is-on {
  border-color: rgba(255, 255, 255, 0.26);
  background: #141821;
}

.nh-ai-police-card.is-on {
  border-color: rgba(225, 29, 72, 0.45);
  border-top-color: #e11d48;
}

.nh-ai-toggle-card:disabled {
  opacity: 0.6;
  cursor: default;
}

.nh-ai-toggle-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-ai-toggle-top strong {
  font-size: 12.5px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-switch-wrap {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.nh-ai-state-text {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #64748b;
  transition: color 0.16s ease;
}

.nh-ai-toggle-card.is-on .nh-ai-state-text {
  color: #e2e8f0;
}

.nh-switch-track {
  position: relative;
  width: 34px;
  height: 18px;
  border-radius: 999px;
  background: #1a212e;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-sizing: border-box;
  flex-shrink: 0;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}

.nh-switch-track.is-on {
  background: #10b981;
  border-color: #10b981;
}

.nh-switch-track.is-police.is-on {
  background: #e11d48;
  border-color: #e11d48;
}

.nh-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #94a3b8;
  transform: translate3d(0, 0, 0);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.18s ease;
}

.nh-switch-track.is-on .nh-switch-thumb {
  transform: translate3d(16px, 0, 0);
  background: #ffffff;
}

.nh-ai-toggle-card p {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.4;
  color: #94a3b8;
}

.nh-action-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.nh-primary-btn {
  padding: 9px 16px;
  border-radius: 7px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #090b0e;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.11s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.nh-primary-btn:hover {
  background: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-primary-btn:active {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-secondary-btn {
  padding: 9px 15px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #151a22;
  color: #f4f6f8;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.11s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-secondary-btn:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: #1b222d;
}

.nh-secondary-btn:active {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-danger-btn {
  padding: 9px 15px;
  border-radius: 7px;
  border: 1px solid rgba(225, 29, 72, 0.38);
  background: rgba(225, 29, 72, 0.09);
  color: #fda4af;
  font-size: 12.5px;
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
