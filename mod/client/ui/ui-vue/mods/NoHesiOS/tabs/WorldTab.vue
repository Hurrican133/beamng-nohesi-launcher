<template>
  <section class="nh-panel nh-world-panel">
    <div v-if="isRoomLocked" class="nh-host-banner" role="status">
      <span class="nh-host-badge">MODO CONVIDADO</span>
      <p>Sala controlada pelo Host — tráfego, clima, barreiras e spawns são sincronizados automaticamente.</p>
    </div>

    <div class="nh-world-grid">
      <!-- LEFT COLUMN: TRÁFEGO & REGRAS DA IA -->
      <div class="nh-col">
        <div class="nh-card" :class="{ 'is-room-locked': isTrafficLocked }">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">TRÁFEGO DA AUTOESTRADA</span>
              <h3>Presets &amp; Fluxo</h3>
            </div>
            <span class="nh-status-pill nh-num" :class="{ 'is-live': nohesi.trafficActive }">
              <span class="nh-dot" :class="{ 'is-live': nohesi.trafficActive }" aria-hidden="true" />
              <span>{{ nohesi.trafficActive ? `${nohesi.trafficCount} ativos` : "Inativo" }}</span>
            </span>
          </div>

          <div class="nh-preset-grid">
            <button
              v-for="preset in TRAFFIC_PRESETS"
              :key="preset.id"
              type="button"
              class="nh-preset-btn"
              data-gp-inset
              :class="{ 'is-active': nohesi.presetId === preset.id }"
              :disabled="isTrafficLocked"
              @click="applyPreset(preset)"
            >
              <div class="nh-preset-top">
                <strong>{{ preset.title }}</strong>
                <span v-if="nohesi.presetId === preset.id" class="nh-tag-active">ATIVO</span>
                <span v-else class="nh-tag-muted">{{ preset.tag }}</span>
              </div>
              <span class="nh-preset-meta nh-num">
                {{ props.isMultiplayer ? Math.min(16, preset.cars) : preset.cars }} carros · {{ preset.speed }} km/h
              </span>
            </button>
          </div>

          <!-- Unified Compact Steppers: Carros + Velocidade -->
          <div class="nh-stepper-pair">
            <div class="nh-mini-box">
              <span class="nh-label">CARROS</span>
              <div class="nh-stepper">
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficCount(-2)">−2</button>
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficCount(-1)">−1</button>
                <strong class="nh-step-val nh-num">{{ nohesi.configuredTrafficCount }}</strong>
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficCount(1)">+1</button>
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficCount(2)">+2</button>
              </div>
            </div>

            <div class="nh-mini-box">
              <span class="nh-label">VELOCIDADE (KM/H)</span>
              <div class="nh-stepper">
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficSpeed(-20)">−20</button>
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficSpeed(-10)">−10</button>
                <strong class="nh-step-val nh-num">{{ nohesi.trafficSpeedKmh }}</strong>
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficSpeed(10)">+10</button>
                <button type="button" class="nh-step" :disabled="isTrafficLocked" @click="adjustTrafficSpeed(20)">+20</button>
              </div>
            </div>
          </div>

          <!-- Multiplayer Only: Shared Room Traffic Count (6–16 synced for all players) -->
          <div v-if="props.isMultiplayer" class="nh-cap-line">
            <div class="nh-cap-copy">
              <span class="nh-label">TRÁFEGO PARTILHADO MP</span>
              <span class="nh-hint nh-num">6–16 carros sincronizados para toda a sala</span>
            </div>
            <div class="nh-seg4 nh-gp-clipped" :class="{ 'nh-seg-sliding': mpSharedCountIndex >= 0 }">
              <span
                v-if="mpSharedCountIndex >= 0"
                class="nh-seg-pill is-4"
                :style="{ transform: `translate3d(${mpSharedCountIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="cap in MP_SHARED_COUNTS"
                :key="cap.val"
                type="button"
                class="nh-seg-btn nh-num"
                :class="{ 'is-active': nohesi.configuredTrafficCount === cap.val }"
                :disabled="isTrafficLocked"
                @click="setSharedMpTrafficCount(cap.val)"
              >
                {{ cap.label }}
              </button>
            </div>
          </div>

          <!-- Primary Traffic Actions (Reiniciar Run ALWAYS enabled for Guests!) -->
          <div class="nh-btn-row">
            <button type="button" class="nh-btn-primary" :disabled="isTrafficLocked" @click="spawnTraffic">
              Gerar Tráfego
            </button>
            <button type="button" class="nh-btn-danger" :disabled="isTrafficLocked" @click="clearTraffic">
              Limpar
            </button>
            <button type="button" class="nh-btn-ghost" @click="resetRun">
              Reiniciar Run
            </button>
          </div>
        </div>

        <!-- Collapsible Advanced: Regras & Comportamento da IA -->
        <div class="nh-adv-card" :class="{ 'is-room-locked': isTrafficLocked }">
          <button
            type="button"
            class="nh-adv-head"
            data-gp-inset
            :aria-expanded="advAiOpen"
            @click="advAiOpen = !advAiOpen"
          >
            <div class="nh-adv-copy">
              <strong>Regras da IA</strong>
              <span>{{ aiSummaryLine }}</span>
            </div>
            <span class="nh-adv-pill">
              {{ advAiOpen ? "Ocultar" : "Avançado" }}
              <span class="nh-chev" :class="{ 'is-open': advAiOpen }" aria-hidden="true">▾</span>
            </span>
          </button>

          <Transition name="nh-adv-reveal">
            <div v-if="advAiOpen" class="nh-adv-body">
              <div class="nh-seg3 nh-seg-sliding nh-gp-clipped">
                <span
                  class="nh-seg-pill is-3"
                  :style="{ transform: `translate3d(${aiStyleIndex * 100}%, 0, 0)` }"
                  aria-hidden="true"
                />
                <button
                  v-for="style in TRAFFIC_AI_STYLES"
                  :key="style.id"
                  type="button"
                  class="nh-seg-btn"
                  :class="{ 'is-active': nohesi.trafficAiStyle === style.id }"
                  :disabled="isTrafficLocked || updatingAiStyle"
                  @click="setTrafficAiStyle(style)"
                >
                  {{ style.label }}
                </button>
              </div>

              <div class="nh-toggle-list">
                <button
                  type="button"
                  role="switch"
                  :aria-checked="nohesi.modernTrafficFleet"
                  :disabled="isTrafficLocked || updatingFleet"
                  class="nh-toggle-row"
                  :class="{ 'is-on': nohesi.modernTrafficFleet }"
                  @click="toggleModernTrafficFleet"
                >
                  <span>Frota Moderna (sem clássicos dos anos 60)</span>
                  <span class="nh-switch" :class="{ 'is-on': nohesi.modernTrafficFleet }">
                    <span class="nh-switch-thumb" />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  :aria-checked="nohesi.trafficSignalsAndLights"
                  :disabled="isTrafficLocked || updatingSignals"
                  class="nh-toggle-row"
                  :class="{ 'is-on': nohesi.trafficSignalsAndLights }"
                  @click="toggleTrafficSignalsAndLights"
                >
                  <span>Piscas, 4 Piscas &amp; Faróis Automáticos</span>
                  <span class="nh-switch" :class="{ 'is-on': nohesi.trafficSignalsAndLights }">
                    <span class="nh-switch-thumb" />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  :aria-checked="nohesi.trafficPoliceEnabled"
                  :disabled="isTrafficLocked || updatingPolice"
                  class="nh-toggle-row"
                  :class="{ 'is-on is-crimson-row': nohesi.trafficPoliceEnabled }"
                  @click="toggleTrafficPolice"
                >
                  <span>Polícia IA (patrulhas &amp; perseguições)</span>
                  <span class="nh-switch is-crimson" :class="{ 'is-on': nohesi.trafficPoliceEnabled }">
                    <span class="nh-switch-thumb" />
                  </span>
                </button>
              </div>
            </div>
          </Transition>
        </div>

        <!-- Collapsible Advanced: Barreiras Loop Infinito Shutoko (C1 Only) -->
        <div v-if="barriers.isC1" class="nh-adv-card" :class="{ 'is-room-locked': isBarriersLocked }">
          <button
            type="button"
            class="nh-adv-head"
            data-gp-inset
            :aria-expanded="advBarriersOpen"
            @click="advBarriersOpen = !advBarriersOpen"
          >
            <div class="nh-adv-copy">
              <strong>Barreiras Loop Shutoko</strong>
              <span>{{ barriersSummaryLine }}</span>
            </div>
            <span class="nh-adv-pill">
              {{ advBarriersOpen ? "Ocultar" : "Avançado" }}
              <span class="nh-chev" :class="{ 'is-open': advBarriersOpen }" aria-hidden="true">▾</span>
            </span>
          </button>

          <Transition name="nh-adv-reveal">
            <div v-if="advBarriersOpen" class="nh-adv-body">
              <button
                type="button"
                role="switch"
                :aria-checked="barriers.loopEnabled"
                :disabled="isBarriersLocked || barrierBusy"
                class="nh-toggle-row"
                :class="{ 'is-on': barriers.loopEnabled }"
                @click="toggleLoopBarriers"
              >
                <span>Loop Infinito Shutoko (209 km)</span>
                <span class="nh-switch" :class="{ 'is-on': barriers.loopEnabled }">
                  <span class="nh-switch-thumb" />
                </span>
              </button>

              <div class="nh-btn-row">
                <button
                  type="button"
                  class="nh-btn-primary"
                  :disabled="isBarriersLocked || barrierBusy"
                  @click="placeBarrierAtPlayer"
                >
                  Bloquear Rampa Aqui
                </button>
                <button
                  v-if="barriers.customCount > 0"
                  type="button"
                  class="nh-btn-ghost"
                  :disabled="isBarriersLocked || barrierBusy"
                  @click="undoLastCustomBarrier"
                >
                  Desfazer ({{ barriers.customCount }})
                </button>
                <button
                  v-if="barriers.customCount > 0"
                  type="button"
                  class="nh-btn-danger"
                  :disabled="isBarriersLocked || barrierBusy"
                  @click="clearAllCustomBarriers"
                >
                  Limpar Extras
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </div>

      <!-- RIGHT COLUMN: AMBIENTE & SPAWNS -->
      <div class="nh-col">
        <!-- Atmosphere & Clock Card -->
        <div class="nh-card" :class="{ 'is-room-locked': isEnvLocked }">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">ATMOSFERA &amp; RELÓGIO</span>
              <h3>Ambiente &amp; Hora</h3>
            </div>
            <div class="nh-env-head-right">
              <strong class="nh-clock nh-num">{{ formattedClock }}</strong>
              <button
                type="button"
                role="switch"
                :aria-checked="localPlay"
                :disabled="isEnvLocked"
                class="nh-mini-toggle"
                :class="{ 'is-on': localPlay }"
                title="Ativar ou pausar passagem dinâmica do tempo"
                @click="toggleTimePlay"
              >
                <span class="nh-dot" :class="{ 'is-live': localPlay }" aria-hidden="true" />
                <span>{{ localPlay ? "Dinâmico" : "Fixo" }}</span>
              </button>
              <button
                v-if="props.isMultiplayer"
                type="button"
                role="switch"
                :aria-checked="syncWithRoom"
                :disabled="isEnvLocked"
                class="nh-mini-toggle"
                :class="{ 'is-on': syncWithRoom }"
                title="Sincronizar clima e hora para toda a sala (Host/Admin)"
                @click="toggleRoomSync"
              >
                <span>Sala {{ syncWithRoom ? "ON" : "OFF" }}</span>
              </button>
            </div>
          </div>

          <div class="nh-env-pills">
            <button
              v-for="preset in ENV_PRESETS"
              :key="preset.id"
              type="button"
              class="nh-env-pill"
              data-gp-inset
              :class="['env-' + preset.id, { 'is-active': activeEnvPreset === preset.id }]"
              :disabled="isEnvLocked"
              @click="applyEnvPreset(preset)"
            >
              <span class="nh-env-bar" aria-hidden="true" />
              <strong>{{ preset.title }}</strong>
              <span class="nh-num">{{ preset.clock }}</span>
            </button>
          </div>

          <!-- Live Atmospheric Sky Horizon Preview (Pure GPU orb glide) -->
          <div
            class="nh-sky-strip"
            :class="{
              'is-night': localHour24 < 5.5 || localHour24 >= 20.5,
              'is-dawn': localHour24 >= 5.5 && localHour24 < 8.5,
              'is-day': localHour24 >= 8.5 && localHour24 < 17.0,
              'is-sunset': localHour24 >= 17.0 && localHour24 < 20.5,
            }"
            aria-hidden="true"
          >
            <span
              class="nh-sky-orb"
              :style="{ left: `${Math.min(96, Math.max(4, (localHour24 / 24) * 100))}%` }"
            />
          </div>

          <div class="nh-time-slider-wrap">
            <input
              v-model.number="localHour24"
              type="range"
              class="nh-range"
              :style="{ '--nh-range-progress': `${timeSliderPercent}%` }"
              min="0"
              max="23.95"
              step="0.05"
              :disabled="isEnvLocked"
              aria-label="Hora do dia"
              @input="onTimeSliderInput"
              @change="onTimeSliderCommit"
            />
            <div class="nh-time-ticks nh-num" aria-hidden="true">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>24:00</span>
            </div>
          </div>
        </div>

        <!-- Spawns & Teleporte Card -->
        <div class="nh-card nh-spawns-card">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">TELEPORTE RÁPIDO</span>
              <h3>Spawns &amp; Pontos de Encontro</h3>
            </div>
            <span class="nh-count-pill nh-num">{{ displaySpawnZones.length }} locais</span>
          </div>

          <!-- Multiplayer Friends Direct Teleport (ALWAYS enabled for Guests!) -->
          <div v-if="nohesi.isMultiplayer && otherPlayers.length > 0" class="nh-friends-strip">
            <div v-for="player in otherPlayers" :key="`${player.vehId || player.name}`" class="nh-friend-item">
              <div class="nh-friend-info">
                <span class="nh-dot is-live" aria-hidden="true" />
                <strong>{{ player.name || "Piloto" }}</strong>
                <span class="nh-num">{{ Math.floor(Number(player.speedKmh) || 0) }} km/h</span>
              </div>
              <button
                type="button"
                class="nh-tp-btn is-emerald"
                :disabled="teleportingFriendId === player.vehId"
                @click="teleportToFriend(player)"
              >
                {{ teleportingFriendId === player.vehId ? "..." : "Ir para Amigo" }}
              </button>
            </div>
          </div>

          <div class="nh-save-row" :class="{ 'is-locked-row': isRoomLocked }">
            <input
              v-model.trim="newSpawnName"
              type="text"
              maxlength="32"
              :disabled="isRoomLocked"
              :placeholder="isRoomLocked ? 'Apenas o Host pode guardar novos spawns...' : 'Guardar posição atual (ex: Reta Principal)...'"
              autocomplete="off"
              spellcheck="false"
              @focus="setCEFTyping(true)"
              @blur="setCEFTyping(false)"
              @keydown.enter="saveCurrentSpawn"
            />
            <button type="button" class="nh-btn-primary nh-save-btn" :disabled="isRoomLocked" @click="saveCurrentSpawn">
              Guardar
            </button>
          </div>

          <div class="nh-spawn-list nh-gp-clipped">
            <div
              v-for="zone in displaySpawnZones"
              :key="zone.id"
              class="nh-spawn-row"
              :class="{ 'is-active': nohesi.activeSpawnZoneId === zone.id }"
            >
              <div class="nh-spawn-copy">
                <strong>{{ zone.name }}</strong>
                <span>{{ nohesi.activeSpawnZoneId === zone.id ? "Zona ativa" : (zone.custom ? "Guardado por ti" : "Ponto de encontro") }}</span>
              </div>
              <button
                type="button"
                class="nh-tp-btn"
                data-gp-inset
                @click="teleportToSpawn(zone.id, zone.name)"
              >
                Teleportar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { nohesiBarriers, nohesiMain, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
  env: { type: Object, required: true },
  isMultiplayer: { type: Boolean, default: false },
})

const emit = defineEmits(["toast", "patch-nohesi", "lock-field", "update-env", "close"])

const bridge = useBridge()
const events = bridge?.events

const TRAFFIC_PRESETS = [
  { id: "chill_cruise", title: "Chill Cruise", tag: "FLUIDO", cars: 8, speed: 90, aiStyle: "realistic" },
  { id: "nohesi_classic", title: "NoHesi Classic", tag: "CLÁSSICO", cars: 12, speed: 110, aiStyle: "highway_flow" },
  { id: "insane_traffic", title: "Insane Traffic", tag: "DENSO", cars: 18, speed: 135, aiStyle: "highway_flow" },
  { id: "wrong_way_chaos", title: "Wrong-Way Chaos", tag: "EXTREMO", cars: 20, speed: 150, aiStyle: "aggressive" },
]

const MP_SHARED_COUNTS = [
  { val: 6, label: "6" },
  { val: 10, label: "10" },
  { val: 12, label: "12" },
  { val: 16, label: "16" },
]

const fallbackIsAdmin = ref(null)

const resolvedIsAdmin = computed(() => {
  if (typeof props.nohesi?.isAdmin === "boolean") return props.nohesi.isAdmin
  if (typeof fallbackIsAdmin.value === "boolean") return fallbackIsAdmin.value
  return props.isMultiplayer ? false : true
})

const isRoomLocked = computed(() => Boolean(props.isMultiplayer && resolvedIsAdmin.value === false))
const isTrafficLocked = computed(() => isRoomLocked.value)
const isEnvLocked = computed(() => isRoomLocked.value)
const isBarriersLocked = computed(() => isRoomLocked.value)

const TRAFFIC_AI_STYLES = [
  { id: "realistic", label: "Realista" },
  { id: "highway_flow", label: "Fluido C1" },
  { id: "aggressive", label: "Agressivo" },
]

const ENV_PRESETS = [
  { id: "midnight", title: "Meia-Noite", clock: "00:00", hour: 0.0 },
  { id: "sunset", title: "Pôr do Sol", clock: "18:00", hour: 18.0 },
  { id: "day", title: "Dia Claro", clock: "12:00", hour: 12.0 },
  { id: "rain", title: "Chuva", clock: "23:30", hour: 23.5 },
]

const advAiOpen = ref(false)
const advBarriersOpen = ref(false)

// Traffic refs
const updatingAiStyle = ref(false)
const updatingFleet = ref(false)
const updatingSignals = ref(false)
const updatingPolice = ref(false)

// Environment refs
const localHour24 = ref(Number(props.env?.hour24) || 0)
const localPlay = ref(!!props.env?.play)
const activeEnvPreset = ref("")
const syncWithRoom = ref(!!props.isMultiplayer)
const userToggledSync = ref(false)
let timeSliderTimer = null

// Spawns & Barriers refs
const newSpawnName = ref("")
const teleportingFriendId = ref(null)
const barrierBusy = ref(false)
const barriers = ref({ isC1: false, loopEnabled: false, officialCount: 0, customCount: 0 })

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

const currentAiStyleLabel = computed(() => {
  const found = TRAFFIC_AI_STYLES.find(s => s.id === props.nohesi.trafficAiStyle)
  return found ? found.label : "Fluido C1"
})

const aiStyleIndex = computed(() => {
  const idx = TRAFFIC_AI_STYLES.findIndex(s => s.id === props.nohesi.trafficAiStyle)
  return idx >= 0 ? idx : 1
})

const aiSummaryLine = computed(() => {
  const parts = [
    currentAiStyleLabel.value,
    `Frota ${props.nohesi.modernTrafficFleet ? "Moderna" : "Mista"}`,
    `Piscas ${props.nohesi.trafficSignalsAndLights ? "ON" : "OFF"}`,
  ]
  if (props.nohesi.trafficPoliceEnabled) parts.push("Polícia ON")
  return parts.join(" · ")
})

const barriersSummaryLine = computed(() => {
  const base = barriers.value.loopEnabled
    ? `Ativo · ${barriers.value.officialCount} saídas bloqueadas`
    : "Desativado"
  return barriers.value.customCount > 0 ? `${base} · +${barriers.value.customCount} extras` : base
})

const mpSharedCountIndex = computed(() =>
  MP_SHARED_COUNTS.findIndex(c => c.val === props.nohesi.configuredTrafficCount),
)

const effectiveRoomSync = computed(() => !!props.isMultiplayer && syncWithRoom.value)

const timeSliderPercent = computed(() => {
  const raw = Number(localHour24.value) || 0
  return Math.min(100, Math.max(0, (raw / 23.95) * 100)).toFixed(2)
})

const formattedClock = computed(() => {
  const raw = Number(localHour24.value) || 0
  const wrapped = ((raw % 24) + 24) % 24
  const hh = Math.floor(wrapped)
  const mm = Math.floor((wrapped - hh) * 60)
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
})

const otherPlayers = computed(() => {
  const list = toLuaArray(props.nohesi?.onlinePlayers)
  return list.filter(p => p && !p.isLocal)
})

const displaySpawnZones = computed(() => {
  const list = toLuaArray(props.nohesi?.spawnZones)
  if (list.length > 0) return list
  return [{ id: "default", name: "Spawn Padrão", custom: false }]
})

// ==================== Traffic Handlers ====================
async function applyPreset(preset) {
  if (isTrafficLocked.value) return
  const prevPresetId = props.nohesi.presetId
  const prevAiStyle = props.nohesi.trafficAiStyle
  const patch = { presetId: preset.id }
  if (preset.aiStyle) patch.trafficAiStyle = preset.aiStyle
  emit("patch-nohesi", patch)
  try {
    const res = await nohesiMain.applyPreset(preset.id)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { presetId: prevPresetId, trafficAiStyle: prevAiStyle })
      emit("toast", { text: res?.error || "Não foi possível aplicar o preset.", kind: "error" })
      return
    }
    emit("toast", { text: `Preset: ${preset.title}`, kind: "success" })
  } catch (err) {
    emit("patch-nohesi", { presetId: prevPresetId, trafficAiStyle: prevAiStyle })
    emit("toast", { text: "Não foi possível aplicar o preset.", kind: "error" })
  }
}

async function adjustTrafficCount(delta) {
  if (isTrafficLocked.value) return
  try {
    const res = await nohesiMain.adjustTrafficCount(delta)
    if (res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível ajustar o número de carros.", kind: "error" })
    }
  } catch (err) {
    emit("toast", { text: "Não foi possível ajustar o número de carros.", kind: "error" })
  }
}

async function setSharedMpTrafficCount(targetCount) {
  if (isTrafficLocked.value) return
  const current = Math.floor(Number(props.nohesi?.configuredTrafficCount) || 12)
  const delta = targetCount - current
  if (delta === 0) return
  try {
    const res = await nohesiMain.adjustTrafficCount(delta)
    if (res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível ajustar o tráfego partilhado.", kind: "error" })
      return
    }
    emit("toast", { text: `Tráfego partilhado MP: ${targetCount} carros`, kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível ajustar o tráfego partilhado.", kind: "error" })
  }
}

async function adjustTrafficSpeed(delta) {
  if (isTrafficLocked.value) return
  try {
    const res = await nohesiMain.adjustTrafficSpeed(delta)
    if (res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível ajustar a velocidade.", kind: "error" })
    }
  } catch (err) {
    emit("toast", { text: "Não foi possível ajustar a velocidade.", kind: "error" })
  }
}

async function spawnTraffic() {
  if (isTrafficLocked.value) return
  try {
    const res = await nohesiMain.spawnTraffic()
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível gerar tráfego.", kind: "error" })
      return
    }
    emit("toast", { text: "A gerar tráfego na autoestrada...", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível gerar tráfego.", kind: "error" })
  }
}

async function clearTraffic() {
  if (isTrafficLocked.value) return
  try {
    const res = await nohesiMain.clearTraffic()
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível limpar o tráfego.", kind: "error" })
      return
    }
    emit("toast", { text: "Tráfego limpo.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível limpar o tráfego.", kind: "error" })
  }
}

async function resetRun() {
  try {
    await nohesiMain.resetRun()
    emit("toast", { text: "Run reiniciada.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível reiniciar a run.", kind: "error" })
  }
}

async function setTrafficAiStyle(style) {
  if (isTrafficLocked.value || updatingAiStyle.value) return
  const prev = props.nohesi.trafficAiStyle
  updatingAiStyle.value = true
  emit("lock-field", { field: "trafficAiStyle", locked: true })
  emit("patch-nohesi", { trafficAiStyle: style.id })
  try {
    const res = await nohesiMain.setTrafficAiStyle(style.id)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { trafficAiStyle: prev })
      emit("toast", { text: res?.error || "Não foi possível alterar o perfil da IA.", kind: "error" })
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
  if (isTrafficLocked.value || updatingFleet.value) return
  const prev = props.nohesi.modernTrafficFleet
  const next = !prev
  updatingFleet.value = true
  emit("lock-field", { field: "modernTrafficFleet", locked: true })
  emit("patch-nohesi", { modernTrafficFleet: next })
  try {
    const res = await nohesiMain.setModernTrafficFleet(next)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { modernTrafficFleet: prev })
      emit("toast", { text: res?.error || "Não foi possível alterar a frota.", kind: "error" })
      return
    }
    emit("toast", { text: next ? "Frota moderna ativada." : "Frota mista ativada.", kind: "info" })
  } catch (err) {
    emit("patch-nohesi", { modernTrafficFleet: prev })
    emit("toast", { text: "Não foi possível alterar a frota.", kind: "error" })
  } finally {
    updatingFleet.value = false
    emit("lock-field", { field: "modernTrafficFleet", locked: false })
  }
}

async function toggleTrafficSignalsAndLights() {
  if (isTrafficLocked.value || updatingSignals.value) return
  const prev = props.nohesi.trafficSignalsAndLights
  const next = !prev
  updatingSignals.value = true
  emit("lock-field", { field: "trafficSignalsAndLights", locked: true })
  emit("patch-nohesi", { trafficSignalsAndLights: next })
  try {
    const res = await nohesiMain.setTrafficSignalsAndLights(next)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { trafficSignalsAndLights: prev })
      emit("toast", { text: res?.error || "Não foi possível alterar piscas e luzes.", kind: "error" })
      return
    }
    emit("toast", { text: next ? "Piscas & faróis IA ativados." : "Piscas & faróis IA desligados.", kind: "info" })
  } catch (err) {
    emit("patch-nohesi", { trafficSignalsAndLights: prev })
    emit("toast", { text: "Não foi possível alterar piscas e luzes.", kind: "error" })
  } finally {
    updatingSignals.value = false
    emit("lock-field", { field: "trafficSignalsAndLights", locked: false })
  }
}

async function toggleTrafficPolice() {
  if (isTrafficLocked.value || updatingPolice.value) return
  const prev = props.nohesi.trafficPoliceEnabled
  const next = !prev
  updatingPolice.value = true
  emit("lock-field", { field: "trafficPoliceEnabled", locked: true })
  emit("patch-nohesi", { trafficPoliceEnabled: next })
  try {
    const res = await nohesiMain.setTrafficPolice(next)
    if (res === false || res?.ok === false) {
      emit("patch-nohesi", { trafficPoliceEnabled: prev })
      emit("toast", { text: res?.error || "Não foi possível alterar a Polícia IA.", kind: "error" })
      return
    }
    emit("toast", { text: next ? "Polícia IA ativada." : "Polícia IA desligada.", kind: "info" })
  } catch (err) {
    emit("patch-nohesi", { trafficPoliceEnabled: prev })
    emit("toast", { text: "Não foi possível alterar a Polícia IA.", kind: "error" })
  } finally {
    updatingPolice.value = false
    emit("lock-field", { field: "trafficPoliceEnabled", locked: false })
  }
}

// ==================== Environment Handlers ====================
function toggleRoomSync() {
  if (!props.isMultiplayer || isEnvLocked.value) return
  userToggledSync.value = true
  syncWithRoom.value = !syncWithRoom.value
  emit("toast", {
    text: syncWithRoom.value ? "Sincronização com a sala ativada." : "Alterações de ambiente apenas locais.",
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
  if (isEnvLocked.value || !effectiveRoomSync.value || typeof nohesiMain.syncRoomEnvironment !== "function") return
  try {
    await nohesiMain.syncRoomEnvironment(payload)
  } catch (err) {
    // ignore
  }
}

async function applyEnvPreset(preset) {
  if (isEnvLocked.value) return
  activeEnvPreset.value = preset.id
  localHour24.value = preset.hour
  localPlay.value = false
  try {
    const nextEnv = await nohesiOs.applyEnvironmentPreset(preset.id)
    if (nextEnv === false || nextEnv?.ok === false) {
      emit("toast", { text: nextEnv?.error || "Não foi possível alterar o ambiente.", kind: "error" })
      return
    }
    const hour24 = Number.isFinite(Number(nextEnv?.hour24)) ? Number(nextEnv.hour24) : preset.hour
    const play = typeof nextEnv?.play === "boolean" ? nextEnv.play : false
    const time = Number.isFinite(Number(nextEnv?.time)) ? Number(nextEnv.time) : props.env?.time ?? 0.5
    localHour24.value = hour24
    localPlay.value = play
    emit("update-env", { hour24, play, time })
    await syncRoomEnvIfEnabled({ presetId: preset.id, hour24, play })
    emit("toast", { text: `Ambiente: ${preset.title}`, kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível alterar o ambiente.", kind: "error" })
  }
}

function sendTimeHour(commit = false) {
  if (isEnvLocked.value) return
  activeEnvPreset.value = ""
  const hour24 = Number(localHour24.value) || 0
  const play = !!localPlay.value
  emit("update-env", { hour24, play })
  nohesiOs.setTimeHour(hour24, play).catch(() => {})
  if (commit) syncRoomEnvIfEnabled({ presetId: null, hour24, play })
}

function onTimeSliderInput() {
  if (isEnvLocked.value) return
  if (timeSliderTimer) return
  timeSliderTimer = setTimeout(() => {
    timeSliderTimer = null
    sendTimeHour(false)
  }, 60)
}

function onTimeSliderCommit() {
  if (isEnvLocked.value) return
  if (timeSliderTimer) {
    clearTimeout(timeSliderTimer)
    timeSliderTimer = null
  }
  sendTimeHour(true)
}

function toggleTimePlay() {
  if (isEnvLocked.value) return
  localPlay.value = !localPlay.value
  sendTimeHour(true)
  emit("toast", { text: localPlay.value ? "Tempo dinâmico ativado." : "Hora fixa.", kind: "info" })
}

// ==================== Spawns & Barriers Handlers ====================
function applyBarriersState(state) {
  if (!state || typeof state !== "object") return
  barriers.value = {
    isC1: Boolean(state.isC1),
    loopEnabled: Boolean(state.loopEnabled),
    officialCount: Math.max(0, Number(state.officialCount) || 0),
    customCount: Math.max(0, Number(state.customCount) || 0),
  }
}

function onBarriersUpdated(payload) {
  if (payload && typeof payload === "object") applyBarriersState(payload)
  else refreshBarriersState()
}

async function refreshBarriersState() {
  try {
    const state = await nohesiBarriers.getState()
    applyBarriersState(state)
  } catch (err) {
    // ignore on non-C1 maps
  }
}

async function toggleLoopBarriers() {
  if (isBarriersLocked.value || barrierBusy.value) return
  barrierBusy.value = true
  const next = !barriers.value.loopEnabled
  try {
    const res = await nohesiBarriers.setLoopEnabled(next)
    if (res == null || res?.ok === false) {
      await refreshBarriersState()
      emit("toast", { text: res?.error || "Não foi possível alterar o Loop Shutoko.", kind: "error" })
      return
    }
    barriers.value.loopEnabled = Boolean(res?.enabled ?? next)
    await refreshBarriersState()
    emit("toast", { text: barriers.value.loopEnabled ? "Loop Shutoko ativado." : "Loop Shutoko desativado.", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível alterar o Loop Shutoko.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

async function placeBarrierAtPlayer() {
  if (isBarriersLocked.value || barrierBusy.value) return
  barrierBusy.value = true
  try {
    const res = await nohesiBarriers.addCustomBarrierAtPlayer()
    await refreshBarriersState()
    if (res == null || res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível colocar a barreira.", kind: "error" })
      return
    }
    emit("toast", { text: "Barreira colocada na rampa!", kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível colocar a barreira.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

async function undoLastCustomBarrier() {
  if (isBarriersLocked.value || barrierBusy.value) return
  barrierBusy.value = true
  try {
    const res = await nohesiBarriers.removeLastCustomBarrier()
    await refreshBarriersState()
    if (res?.ok === false) {
      emit("toast", { text: res?.error || "Falha ao remover barreira.", kind: "error" })
      return
    }
    emit("toast", { text: "Última barreira removida.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Falha ao remover barreira.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

async function clearAllCustomBarriers() {
  if (isBarriersLocked.value || barrierBusy.value) return
  barrierBusy.value = true
  try {
    const res = await nohesiBarriers.clearCustomBarriers()
    await refreshBarriersState()
    if (res?.ok === false) {
      emit("toast", { text: res?.error || "Falha ao limpar barreiras.", kind: "error" })
      return
    }
    emit("toast", { text: "Barreiras extras limpas.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Falha ao limpar barreiras.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

async function teleportToSpawn(zoneId, zoneName) {
  setCEFTyping(false)
  try {
    const res = await nohesiMain.teleportToSpawn(zoneId)
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível teleportar.", kind: "error" })
      return
    }
    emit("toast", { text: `Teleportado para ${zoneName || zoneId}`, kind: "success" })
    emit("close")
  } catch (err) {
    emit("toast", { text: "Não foi possível teleportar.", kind: "error" })
  }
}

async function teleportToFriend(player) {
  if (!player || teleportingFriendId.value !== null) return
  teleportingFriendId.value = player.vehId
  try {
    const res = await nohesiMain.teleportToPlayer(player.vehId)
    if (res === false || res?.ok === false) {
      emit("toast", { text: `Não foi possível ir para ${player.name || "amigo"}.`, kind: "error" })
      return
    }
    emit("toast", { text: `Teleportado para ${player.name || "amigo"}!`, kind: "success" })
    emit("close")
  } catch (err) {
    emit("toast", { text: "Não foi possível teleportar para o amigo.", kind: "error" })
  } finally {
    teleportingFriendId.value = null
  }
}

async function saveCurrentSpawn() {
  if (isRoomLocked.value) return
  const name = String(newSpawnName.value || "").trim()
  if (!name) {
    emit("toast", { text: "Escreve um nome para o local.", kind: "error" })
    return
  }
  setCEFTyping(false)
  try {
    const res = await nohesiMain.saveCurrentSpawn(name)
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível guardar o local.", kind: "error" })
      return
    }
    newSpawnName.value = ""
    emit("toast", { text: `Local "${name}" guardado!`, kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível guardar o local.", kind: "error" })
  }
}

function onNoHesiRoleUpdate(payload) {
  if (payload && typeof payload.isAdmin === "boolean") {
    fallbackIsAdmin.value = payload.isAdmin
  }
}

async function refreshRoleState() {
  if (typeof props.nohesi?.isAdmin === "boolean") {
    fallbackIsAdmin.value = props.nohesi.isAdmin
    return
  }
  if (!props.isMultiplayer) {
    fallbackIsAdmin.value = true
    return
  }
  try {
    const snap = await nohesiOs.getHubSnapshot()
    if (snap?.nohesi && typeof snap.nohesi.isAdmin === "boolean") {
      fallbackIsAdmin.value = snap.nohesi.isAdmin
    }
  } catch (err) {
    // ignore
  }
}

onMounted(() => {
  refreshEnvironment()
  refreshBarriersState()
  refreshRoleState()
  if (events && typeof events.on === "function") {
    events.on("NoHesiBarriersUpdated", onBarriersUpdated)
    events.on("NoHesiUpdate", onNoHesiRoleUpdate)
  }
})

onUnmounted(() => {
  setCEFTyping(false)
  if (timeSliderTimer) {
    clearTimeout(timeSliderTimer)
    timeSliderTimer = null
  }
  if (events && typeof events.off === "function") {
    events.off("NoHesiBarriersUpdated", onBarriersUpdated)
    events.off("NoHesiUpdate", onNoHesiRoleUpdate)
  }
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
  gap: 12px;
}

.nh-host-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-radius: 8px;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.35);
  border-left: 3px solid var(--nh-amber, #f59e0b);
  flex-shrink: 0;
}

.nh-host-badge {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: var(--nh-floor, #090b0e);
  background: var(--nh-amber, #f59e0b);
  padding: 2px 7px;
  border-radius: 4px;
  flex-shrink: 0;
}

.nh-host-banner p {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: #fde68a;
  line-height: 1.35;
}

.nh-card.is-room-locked button:disabled,
.nh-adv-card.is-room-locked button:disabled,
.nh-card.is-room-locked input:disabled,
.nh-save-row.is-locked-row input:disabled,
.nh-save-row.is-locked-row button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  transform: none;
}

.nh-world-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 16px;
}

.nh-col {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
}

.nh-card {
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex-shrink: 0;
  animation: nhCardIn 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

.nh-col > .nh-card:nth-child(2),
.nh-col > .nh-adv-card {
  animation: nhCardIn 0.24s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)) 45ms both;
}

.nh-spawns-card {
  flex: 1;
  min-height: 280px;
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
  font-size: 15px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-status-pill,
.nh-count-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--nh-text-muted, #94a3b8);
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nh-status-pill.is-live {
  color: #34d399;
  border-color: rgba(16, 185, 129, 0.38);
  background: rgba(16, 185, 129, 0.12);
}

.nh-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--nh-text-kicker, #64748b);
}

.nh-dot.is-live {
  background: var(--nh-emerald, #10b981);
}

/* Traffic Presets 2x2 */
.nh-preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.nh-preset-btn {
  position: relative;
  overflow: hidden;
  text-align: left;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-primary, #f4f6f8);
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
  transition: transform 0.16s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), border-color 0.15s ease, background-color 0.15s ease;
}

.nh-preset-btn::before {
  content: "";
  position: absolute;
  left: 0;
  top: 7px;
  bottom: 7px;
  width: 2.5px;
  border-radius: 0 2px 2px 0;
  background: var(--nh-crimson, #e11d48);
  transform: scaleY(0);
  opacity: 0;
  transition: transform 0.18s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), opacity 0.15s ease;
}

.nh-preset-btn:hover:not(:disabled) {
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  background: var(--nh-hover, #1a2130);
  transform: translate3d(0, -1.5px, 0);
}

.nh-preset-btn:hover:not(:disabled)::before,
.nh-preset-btn.is-active::before {
  transform: scaleY(1);
  opacity: 1;
}

.nh-preset-btn:active:not(:disabled) {
  transform: scale(0.985);
}

.nh-preset-btn.is-active {
  border-color: var(--nh-crimson, #e11d48);
  background: rgba(225, 29, 72, 0.12);
}

.nh-preset-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.nh-preset-top strong {
  font-size: 13px;
  font-weight: 700;
}

.nh-tag-muted {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: var(--nh-text-kicker, #64748b);
}

.nh-tag-active {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #ffffff;
  background: var(--nh-crimson, #e11d48);
  padding: 2px 6px;
  border-radius: 4px;
}

.nh-preset-meta {
  font-size: 11.5px;
  color: var(--nh-text-muted, #94a3b8);
}

/* Steppers */
.nh-stepper-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.nh-mini-box {
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nh-label {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.11em;
  color: var(--nh-text-label, #8292a8);
  text-transform: uppercase;
}

.nh-hint {
  font-size: 11px;
  font-weight: 500;
  color: var(--nh-text-kicker, #64748b);
}

.nh-stepper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.nh-step {
  height: 28px;
  min-width: 34px;
  padding: 0 6px;
  border-radius: 6px;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-secondary, #cbd5e1);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.nh-step:hover:not(:disabled) {
  background: var(--nh-hover-strong, #1e2636);
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: var(--nh-text-heading, #ffffff);
}

.nh-step-val {
  font-size: 16px;
  font-weight: 700;
  color: var(--nh-text-heading, #ffffff);
  min-width: 36px;
  text-align: center;
}

/* MP Shared Traffic Line & Segmented Controls */
.nh-cap-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 11px;
  border-radius: 8px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nh-cap-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-seg4,
.nh-seg3 {
  position: relative;
  display: grid;
  gap: 0;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 7px;
  padding: 3px;
}

.nh-seg4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  min-width: 210px;
  flex-shrink: 0;
}

.nh-seg3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.nh-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  border-radius: 5px;
  background: var(--nh-cta, #ffffff);
  pointer-events: none;
  transition: transform 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-seg-pill.is-4 {
  width: calc((100% - 6px) / 4);
}

.nh-seg-pill.is-3 {
  width: calc((100% - 6px) / 3);
}

.nh-seg-btn {
  position: relative;
  z-index: 1;
  height: 28px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.14s ease, transform 0.1s ease;
}

.nh-seg-btn:hover:not(:disabled) {
  color: var(--nh-text-heading, #ffffff);
}

.nh-seg-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.nh-seg-btn.is-active {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  font-weight: 700;
}

.nh-seg-sliding .nh-seg-btn.is-active {
  background: transparent;
  color: var(--nh-floor, #090b0e);
  font-weight: 700;
}

/* Primary Buttons */
.nh-btn-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.nh-btn-primary,
.nh-btn-danger,
.nh-btn-ghost {
  height: 34px;
  padding: 0 14px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.nh-btn-primary {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  border: 1px solid var(--nh-cta, #ffffff);
}

.nh-btn-primary:hover:not(:disabled) {
  background: var(--nh-cta-hover, #e2e8f0);
  border-color: var(--nh-cta-hover, #e2e8f0);
}

.nh-btn-danger {
  background: rgba(225, 29, 72, 0.12);
  color: #fda4af;
  border: 1px solid rgba(225, 29, 72, 0.42);
}

.nh-btn-danger:hover:not(:disabled) {
  background: rgba(225, 29, 72, 0.24);
  color: #ffffff;
}

.nh-btn-ghost {
  background: var(--nh-control, #151a24);
  color: var(--nh-text-secondary, #cbd5e1);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
}

.nh-btn-ghost:hover:not(:disabled) {
  background: var(--nh-hover, #1a2130);
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: var(--nh-text-heading, #ffffff);
}

.nh-btn-primary:active:not(:disabled),
.nh-btn-danger:active:not(:disabled),
.nh-btn-ghost:active:not(:disabled) {
  transform: scale(0.97);
}

/* Collapsible Advanced Drawers */
.nh-adv-card {
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
}

.nh-adv-head {
  width: 100%;
  background: transparent;
  border: none;
  padding: 11px 15px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--nh-text-primary, #f4f6f8);
  cursor: pointer;
  text-align: left;
  transition: background-color 0.14s ease;
}

.nh-adv-head:hover {
  background: rgba(255, 255, 255, 0.03);
}

.nh-adv-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-adv-copy strong {
  font-size: 13px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-adv-copy span {
  font-size: 11px;
  color: var(--nh-text-label, #8292a8);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-adv-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 600;
  color: var(--nh-text-secondary, #cbd5e1);
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  border-radius: 6px;
  padding: 4px 9px;
  flex-shrink: 0;
}

.nh-chev {
  display: inline-block;
  transition: transform 0.16s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nh-chev.is-open {
  transform: rotate(180deg);
}

.nh-adv-body {
  padding: 2px 15px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nh-toggle-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nh-toggle-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 11px;
  border-radius: 7px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-secondary, #cbd5e1);
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-toggle-row:hover:not(:disabled) {
  background: var(--nh-hover, #1a2130);
  border-color: var(--nh-border-strong, rgba(255, 255, 255, 0.14));
}

.nh-toggle-row.is-on {
  border-color: rgba(16, 185, 129, 0.35);
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-toggle-row.is-crimson-row {
  border-color: rgba(225, 29, 72, 0.42);
}

/* Environment */
.nh-env-head-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.nh-clock {
  font-size: 16px;
  font-weight: 700;
  color: var(--nh-text-heading, #ffffff);
  margin-right: 4px;
}

.nh-mini-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-muted, #94a3b8);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, color 0.14s ease;
}

.nh-mini-toggle:hover:not(:disabled) {
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-mini-toggle.is-on {
  color: #34d399;
  border-color: rgba(16, 185, 129, 0.38);
  background: rgba(16, 185, 129, 0.1);
}

.nh-env-pills {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.nh-env-pill {
  position: relative;
  overflow: hidden;
  padding: 9px 10px 8px;
  border-radius: 7px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-secondary, #cbd5e1);
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.12s ease;
}

.nh-env-pill:hover:not(:disabled) {
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  background: var(--nh-hover, #1a2130);
}

.nh-env-pill.is-active {
  border-color: var(--nh-cta, #ffffff);
  background: var(--nh-hover, #1a2130);
  color: var(--nh-text-heading, #ffffff);
}

.nh-env-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
}

.env-midnight .nh-env-bar { background: #2563eb; }
.env-sunset .nh-env-bar { background: #ea580c; }
.env-day .nh-env-bar { background: #38bdf8; }
.env-rain .nh-env-bar { background: #64748b; }

.nh-env-pill strong {
  font-size: 12px;
  font-weight: 700;
}

.nh-env-pill span {
  font-size: 10.5px;
  color: var(--nh-text-label, #8292a8);
}

.nh-sky-strip {
  position: relative;
  height: 18px;
  border-radius: 6px;
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  overflow: hidden;
  background: linear-gradient(90deg, #070b16 0%, #172554 50%, #070b16 100%);
  transition: background 280ms ease;
}

.nh-sky-strip.is-dawn {
  background: linear-gradient(90deg, #1e1b4b 0%, #9f1239 45%, #f59e0b 100%);
}

.nh-sky-strip.is-day {
  background: linear-gradient(90deg, #0c4a6e 0%, #0284c7 50%, #38bdf8 100%);
}

.nh-sky-strip.is-sunset {
  background: linear-gradient(90deg, #1e1b4b 0%, #e11d48 52%, #fb923c 100%);
}

.nh-sky-orb {
  position: absolute;
  top: 50%;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #fde68a;
  transform: translate3d(-50%, -50%, 0);
  transition: left 120ms ease-out, background-color 240ms ease;
}

.nh-sky-strip.is-night .nh-sky-orb {
  background: #e2e8f0;
}

.nh-time-slider-wrap {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.nh-time-ticks {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  font-weight: 600;
  color: var(--nh-text-kicker, #64748b);
}

/* Spawns & Friends */
.nh-friends-strip {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nh-friend-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  background: rgba(16, 185, 129, 0.09);
  border: 1px solid rgba(16, 185, 129, 0.3);
}

.nh-friend-info {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--nh-text-primary, #f4f6f8);
}

.nh-friend-info span {
  font-size: 11px;
  color: var(--nh-text-muted, #94a3b8);
}

.nh-save-row {
  display: flex;
  gap: 8px;
}

.nh-save-row input {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 11px;
  border-radius: 7px;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-primary, #f4f6f8);
  font-size: 12px;
  outline: none;
  transition: border-color 0.14s ease;
}

.nh-save-row input::placeholder {
  color: var(--nh-text-kicker, #64748b);
}

.nh-save-row input:focus {
  border-color: rgba(255, 255, 255, 0.38);
}

.nh-save-btn {
  flex-shrink: 0;
}

.nh-spawn-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 4px;
}

.nh-spawn-list::-webkit-scrollbar {
  width: 5px;
}

.nh-spawn-list::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.03);
  border-radius: 999px;
}

.nh-spawn-list::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.28);
  border-radius: 999px;
}

.nh-spawn-list::-webkit-scrollbar-thumb:hover {
  background: rgba(225, 29, 72, 0.65);
}

.nh-spawn-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 7px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-left: 2.5px solid transparent;
  transition: transform 0.14s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)), background-color 0.14s ease, border-color 0.14s ease;
}

.nh-spawn-row:hover {
  background: var(--nh-hover, #1a2130);
  border-color: var(--nh-border-strong, rgba(255, 255, 255, 0.14));
  transform: translate3d(2px, 0, 0);
}

.nh-spawn-row.is-active {
  border-left-color: var(--nh-crimson, #e11d48);
  background: var(--nh-elevated, #141821);
}

.nh-spawn-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.nh-spawn-copy strong {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-spawn-copy span {
  font-size: 10.5px;
  color: var(--nh-text-label, #8292a8);
}

.nh-tp-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border-strong, rgba(255, 255, 255, 0.14));
  color: var(--nh-text-secondary, #cbd5e1);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.nh-tp-btn:hover:not(:disabled) {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  border-color: var(--nh-cta, #ffffff);
}

.nh-tp-btn.is-emerald {
  background: var(--nh-emerald, #10b981);
  color: #04130d;
  border-color: var(--nh-emerald, #10b981);
  font-weight: 700;
}

.nh-tp-btn.is-emerald:hover:not(:disabled) {
  background: #34d399;
  border-color: #34d399;
  color: #04130d;
}

.nh-adv-reveal-enter-active,
.nh-adv-reveal-leave-active {
  transition: opacity 0.15s ease;
}

.nh-adv-reveal-enter-from,
.nh-adv-reveal-leave-to {
  opacity: 0;
}
</style>
