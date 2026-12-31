<template>
  <section class="nh-panel nh-spawns-panel">
    <div class="nh-spawns-header">
      <div class="nh-section-head">
        <span class="nh-kicker">ZONA DE TELEPORTE</span>
        <h2>Spawns &amp; Pontos de Encontro</h2>
        <p>Teleporta-te instantaneamente para qualquer zona ou guarda a tua posição atual.</p>
      </div>

      <button
        type="button"
        class="nh-map-shortcut-btn"
        :disabled="openingMap"
        title="Abrir Mapa Interativo NoHesi OS (Tecla M)"
        @click="openInteractiveMap"
      >
        <svg
          class="nh-map-icon"
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
          <line x1="8" y1="2" x2="8" y2="18" />
          <line x1="16" y1="6" x2="16" y2="22" />
        </svg>
        <span>Abrir Mapa Interativo</span>
        <kbd>M</kbd>
      </button>
    </div>

    <!-- Loop Infinito Shutoko C1 Barriers Card -->
    <div v-if="barriers.isC1" class="nh-c1-card">
      <div class="nh-c1-head">
        <div class="nh-c1-title-wrap">
          <span class="nh-kicker">LOOP INFINITO · SHUTOKO C1</span>
          <h3>Barreiras de Saída &amp; Rampas</h3>
        </div>
        <span
          class="nh-c1-pill nh-num"
          :class="barriers.loopEnabled ? 'is-active' : 'is-off'"
        >
          <span v-if="barriers.loopEnabled" class="nh-live-dot" aria-hidden="true" />
          <span>{{ barriers.loopEnabled ? `ATIVO · ${barriers.officialCount || 3} SAÍDAS BLOQUEADAS` : "DESATIVADO" }}</span>
        </span>
      </div>

      <div class="nh-c1-controls">
        <button
          type="button"
          role="switch"
          :aria-checked="barriers.loopEnabled"
          class="nh-c1-toggle-btn"
          :class="{ 'is-on': barriers.loopEnabled }"
          :disabled="barrierBusy"
          @click="toggleLoopBarriers"
        >
          <span>Loop Infinito C1 + Tatsumi</span>
          <span class="nh-c1-switch-wrap">
            <span class="nh-c1-toggle-state">{{ barriers.loopEnabled ? "ON" : "OFF" }}</span>
            <span class="nh-switch-track" :class="{ 'is-on': barriers.loopEnabled }" aria-hidden="true">
              <span class="nh-switch-thumb" />
            </span>
          </span>
        </button>

        <div class="nh-c1-actions">
          <button
            type="button"
            class="nh-primary-btn nh-c1-place-btn"
            :disabled="barrierBusy"
            @click="placeBarrierAtPlayer"
          >
            Bloquear Rampa Aqui
          </button>

          <template v-if="barriers.customCount > 0">
            <span class="nh-c1-custom-badge nh-num">{{ barriers.customCount }} extra(s)</span>
            <button
              type="button"
              class="nh-secondary-btn nh-c1-sub-btn"
              :disabled="barrierBusy"
              @click="undoLastCustomBarrier"
            >
              Desfazer Última
            </button>
            <button
              type="button"
              class="nh-secondary-btn nh-c1-sub-btn"
              :disabled="barrierBusy"
              @click="clearAllCustomBarriers"
            >
              Limpar Extras
            </button>
          </template>
        </div>
      </div>
    </div>

    <!-- Multiplayer Friends Direct Teleport -->
    <div v-if="nohesi.isMultiplayer && otherPlayers.length > 0" class="nh-friends-card">
      <div class="nh-friends-head">
        <div>
          <span class="nh-kicker">MULTIPLAYER · CONVÓIO DIRETO</span>
          <h3>Jogadores na Sala (Teleporte Direto)</h3>
        </div>
        <span class="nh-friends-badge nh-num">
          <span class="nh-live-dot" aria-hidden="true" />
          <span>{{ otherPlayers.length }} online</span>
        </span>
      </div>

      <div class="nh-friends-list">
        <div
          v-for="player in otherPlayers"
          :key="`${player.vehId || player.name}`"
          class="nh-friend-row"
        >
          <div class="nh-friend-copy">
            <strong>{{ player.name || "Piloto" }}</strong>
            <span class="nh-num">
              {{ player.vehicleModel || player.vehicle || "Veículo" }} · {{ Math.floor(Number(player.speedKmh) || 0) }} km/h
            </span>
          </div>
          <button
            type="button"
            class="nh-primary-btn nh-friend-tp-btn"
            :disabled="teleportingFriendId === player.vehId"
            @click="teleportToFriend(player)"
          >
            {{ teleportingFriendId === player.vehId ? "A teleportar..." : "Ir para Amigo" }}
          </button>
        </div>
      </div>
    </div>

    <div class="nh-save-spawn-bar">
      <input
        v-model.trim="newSpawnName"
        type="text"
        maxlength="32"
        placeholder="Nome do local (ex: Tatsumi PA, Reta Principal)..."
        autocomplete="off"
        spellcheck="false"
        @focus="setCEFTyping(true)"
        @blur="setCEFTyping(false)"
        @keydown.enter="saveCurrentSpawn"
      />
      <button type="button" class="nh-primary-btn" @click="saveCurrentSpawn">
        Guardar Local
      </button>
    </div>

    <div class="nh-spawn-list">
      <div
        v-for="zone in displaySpawnZones"
        :key="zone.id"
        class="nh-spawn-row"
        :class="{ 'is-active': nohesi.activeSpawnZoneId === zone.id }"
      >
        <div class="nh-spawn-copy">
          <strong>{{ zone.name }}</strong>
          <span>
            {{ nohesi.activeSpawnZoneId === zone.id ? "Zona ativa da sessão" : `ID: ${zone.id}` }}
          </span>
        </div>
        <button
          type="button"
          class="nh-secondary-btn nh-tp-btn"
          @click="teleportToSpawn(zone.id, zone.name)"
        >
          Teleportar
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { nohesiBarriers, nohesiMain, nohesiMap, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
})

const emit = defineEmits(["toast", "close"])

const bridge = useBridge()
const events = bridge?.events

const newSpawnName = ref("")
const teleportingFriendId = ref(null)
const openingMap = ref(false)
const barrierBusy = ref(false)
const barriers = ref({
  isC1: false,
  loopEnabled: false,
  officialCount: 0,
  customCount: 0,
})

const BARRIER_ERROR_LABELS = {
  max_barriers_reached: "Limite máximo de barreiras extras atingido.",
  no_player_vehicle: "Entra num veículo para colocar uma barreira.",
  invalid_vehicle_transform: "Não foi possível ler a posição do veículo.",
  invalid_entry: "Posição de barreira inválida.",
  not_c1_level: "As barreiras do Loop Infinito só funcionam em Shutoko C1.",
  no_custom_barriers: "Não existem barreiras extras para remover.",
}

function formatBarrierError(errCode, fallback) {
  if (!errCode) return fallback
  const key = String(errCode).trim()
  return BARRIER_ERROR_LABELS[key] || key || fallback
}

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
  if (payload && typeof payload === "object") {
    applyBarriersState(payload)
  } else {
    refreshBarriersState()
  }
}

async function refreshBarriersState() {
  try {
    const state = await nohesiBarriers.getState()
    applyBarriersState(state)
  } catch (err) {
    // nohesi_barriers extension may not be loaded on non-C1 maps
  }
}

async function toggleLoopBarriers() {
  if (barrierBusy.value) return
  barrierBusy.value = true
  const next = !barriers.value.loopEnabled
  try {
    const res = await nohesiBarriers.setLoopEnabled(next)
    if (res == null || res?.ok === false) {
      await refreshBarriersState()
      emit("toast", {
        text: formatBarrierError(res?.error, "Não foi possível alterar o Loop Infinito C1."),
        kind: "error",
      })
      return
    }
    const applied = Boolean(res?.enabled ?? (typeof res === "boolean" ? res : next))
    barriers.value.loopEnabled = applied
    await refreshBarriersState()
    emit("toast", {
      text: applied ? "Loop Infinito C1 + Tatsumi ativado." : "Loop Infinito C1 + Tatsumi desativado.",
      kind: "success",
    })
  } catch (err) {
    emit("toast", { text: err?.message || "Não foi possível alterar o Loop Infinito C1.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

async function placeBarrierAtPlayer() {
  if (barrierBusy.value) return
  barrierBusy.value = true
  try {
    const res = await nohesiBarriers.addCustomBarrierAtPlayer()
    await refreshBarriersState()
    if (res == null || res === false || res?.ok === false) {
      emit("toast", {
        text: formatBarrierError(res?.error, "Não foi possível colocar a barreira."),
        kind: "error",
      })
      return
    }
    emit("toast", { text: "Barreira colocada na rampa!", kind: "success" })
  } catch (err) {
    emit("toast", { text: err?.message || "Não foi possível colocar a barreira.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

async function undoLastCustomBarrier() {
  if (barrierBusy.value) return
  barrierBusy.value = true
  try {
    const res = await nohesiBarriers.removeLastCustomBarrier()
    await refreshBarriersState()
    if (res == null || res === false || res?.ok === false) {
      emit("toast", {
        text: formatBarrierError(res?.error, "Não foi possível remover a última barreira."),
        kind: "error",
      })
      return
    }
    emit("toast", { text: "Última barreira removida.", kind: "success" })
  } catch (err) {
    emit("toast", { text: err?.message || "Não foi possível remover a última barreira.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

async function clearAllCustomBarriers() {
  if (barrierBusy.value) return
  barrierBusy.value = true
  try {
    const res = await nohesiBarriers.clearCustomBarriers()
    await refreshBarriersState()
    if (res == null || res === false || res?.ok === false) {
      emit("toast", {
        text: formatBarrierError(res?.error, "Não foi possível limpar barreiras extras."),
        kind: "error",
      })
      return
    }
    emit("toast", { text: "Barreiras extras limpas.", kind: "success" })
  } catch (err) {
    emit("toast", { text: err?.message || "Não foi possível limpar barreiras extras.", kind: "error" })
  } finally {
    barrierBusy.value = false
  }
}

onMounted(() => {
  events?.on?.("NoHesiBarriersUpdated", onBarriersUpdated)
  refreshBarriersState()
})

onUnmounted(() => {
  events?.off?.("NoHesiBarriersUpdated", onBarriersUpdated)
  setCEFTyping(false)
})

const otherPlayers = computed(() => {
  const players = toLuaArray(props.nohesi?.onlinePlayers)
  return players.filter(p => p && !p.isLocal && p.vehId !== undefined && p.vehId !== null)
})

const displaySpawnZones = computed(() => {
  const zones = toLuaArray(props.nohesi?.spawnZones)
  if (zones.length > 0) return zones
  return [{ id: "default", name: "Spawn Padrão da Autoestrada" }]
})

async function openInteractiveMap() {
  if (openingMap.value) return
  setCEFTyping(false)
  openingMap.value = true
  try {
    const res = await nohesiMap.open()
    if (res === false || res?.ok === false) {
      emit("toast", {
        text: res?.error || "Não foi possível abrir o Mapa Interativo.",
        kind: "error",
      })
    }
  } catch (err) {
    emit("toast", { text: "Não foi possível abrir o Mapa Interativo.", kind: "error" })
  } finally {
    openingMap.value = false
  }
}

async function teleportToFriend(player) {
  if (!player || teleportingFriendId.value !== null) return
  teleportingFriendId.value = player.vehId
  try {
    const res = await nohesiMain.teleportToPlayer(player.vehId)
    if (res === false || res?.ok === false) {
      emit("toast", {
        text: res?.error || `Não foi possível teleportar para ${player.name || "amigo"}.`,
        kind: "error",
      })
      return
    }
    emit("toast", { text: `Teleportado para ${player.name || "amigo"}.`, kind: "success" })
    emit("close")
  } catch (err) {
    emit("toast", {
      text: err?.message || `Não foi possível teleportar para ${player.name || "amigo"}.`,
      kind: "error",
    })
  } finally {
    teleportingFriendId.value = null
  }
}

async function teleportToSpawn(zoneId, zoneName) {
  try {
    const res = await nohesiMain.teleportToSpawn(zoneId)
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível teleportar.", kind: "error" })
      return
    }
    emit("toast", { text: `Teleportado para ${zoneName || zoneId}.`, kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível teleportar.", kind: "error" })
  }
}

async function saveCurrentSpawn() {
  const name = newSpawnName.value.trim()
  if (!name) {
    emit("toast", { text: "Escreve um nome para o novo local.", kind: "warn" })
    return
  }
  setCEFTyping(false)
  try {
    const res = await nohesiMain.saveCurrentSpawn(name)
    if (res === false || res?.ok === false) {
      emit("toast", { text: "Não foi possível guardar o local.", kind: "error" })
      return
    }
    newSpawnName.value = ""
    emit("toast", { text: `Local "${name}" guardado.`, kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível guardar o local.", kind: "error" })
  }
}
</script>

<style scoped>
.nh-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-spawns-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.nh-section-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex-shrink: 0;
}

.nh-map-shortcut-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid rgba(225, 29, 72, 0.55);
  background: rgba(225, 29, 72, 0.14);
  color: #f8fafc;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
  transform: translate3d(0, 0, 0);
  transition: transform 0.15s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.nh-map-shortcut-btn:hover:not(:disabled) {
  border-color: #e11d48;
  background: rgba(225, 29, 72, 0.25);
  color: #ffffff;
  transform: translate3d(0, -1px, 0);
}

.nh-map-shortcut-btn:active:not(:disabled) {
  transform: translate3d(0, 0, 0) scale(0.97);
  transition-duration: 0.07s;
}

.nh-map-shortcut-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-map-icon {
  color: #fb7185;
  flex-shrink: 0;
}

.nh-map-shortcut-btn kbd {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10.5px;
  font-weight: 800;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 4px;
  background: rgba(9, 11, 14, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #ffffff;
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
  animation: nh-spawns-dot-ping 2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  pointer-events: none;
}

@keyframes nh-spawns-dot-ping {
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

.nh-c1-card {
  background: #0d1117;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 9px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
}

.nh-c1-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.nh-c1-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-c1-title-wrap h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #f4f6f8;
  letter-spacing: -0.01em;
}

.nh-c1-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 3px 9px;
  border-radius: 4px;
  text-transform: uppercase;
  white-space: nowrap;
}

.nh-c1-pill.is-active {
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.38);
  color: #34d399;
}

.nh-c1-pill.is-off {
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #94a3b8;
}

.nh-c1-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nh-c1-toggle-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 8px 12px;
  border-radius: 7px;
  background: #0f1218;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #f4f6f8;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transform: translate3d(0, 0, 0);
  transition: transform 0.1s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.14s ease, background-color 0.14s ease;
}

.nh-c1-toggle-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.24);
  background: #141923;
}

.nh-c1-toggle-btn:active:not(:disabled) {
  transform: scale(0.99);
  transition-duration: 0.07s;
}

.nh-c1-toggle-btn.is-on {
  border-color: rgba(16, 185, 129, 0.36);
}

.nh-c1-toggle-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-c1-switch-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-c1-toggle-state {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #94a3b8;
  transition: color 0.16s ease;
}

.nh-c1-toggle-btn.is-on .nh-c1-toggle-state {
  color: #34d399;
}

.nh-switch-track {
  position: relative;
  width: 30px;
  height: 16px;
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

.nh-c1-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.nh-c1-place-btn {
  padding: 7px 13px;
  font-size: 12px;
}

.nh-c1-custom-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 4px;
  background: #0f1218;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #94a3b8;
}

.nh-c1-sub-btn {
  padding: 6px 11px;
  font-size: 12px;
}

.nh-c1-sub-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-friends-card {
  background: #131720;
  border: 1px solid rgba(16, 185, 129, 0.28);
  border-left: 2px solid #10b981;
  border-radius: 9px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
}

.nh-friends-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nh-friends-head h3 {
  margin: 1px 0 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #ffffff;
}

.nh-friends-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 4px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.4);
  color: #34d399;
}

.nh-friends-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 164px;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
}

.nh-friend-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 12px;
  border-radius: 7px;
  background: #0d1016;
  border: 1px solid rgba(255, 255, 255, 0.07);
  transform: translate3d(0, 0, 0);
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background-color 0.16s ease;
}

.nh-friend-row:hover {
  border-color: rgba(16, 185, 129, 0.34);
  background: #121721;
  transform: translate3d(2px, 0, 0);
}

.nh-friend-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.nh-friend-copy strong {
  font-size: 13px;
  font-weight: 700;
  color: #f4f6f8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-friend-copy span {
  font-size: 11.5px;
  color: #94a3b8;
}

.nh-friend-tp-btn {
  padding: 6px 13px;
  font-size: 12px;
  flex-shrink: 0;
}

.nh-save-spawn-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 9px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nh-save-spawn-bar input {
  flex: 1;
  height: 36px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0d1016;
  color: #f4f6f8;
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.1s ease;
}

.nh-save-spawn-bar input::placeholder {
  color: #64748b;
}

.nh-save-spawn-bar input:focus {
  border-color: rgba(255, 255, 255, 0.36);
}

.nh-spawn-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 6px;
}

.nh-spawn-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-left: 2px solid transparent;
  transform: translate3d(0, 0, 0);
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, background-color 0.16s ease;
}

.nh-spawn-row:hover {
  border-color: rgba(255, 255, 255, 0.24);
  border-left-color: #e11d48;
  background: #171d29;
  transform: translate3d(3px, 0, 0);
}

.nh-spawn-row.is-active {
  border-color: rgba(255, 255, 255, 0.18);
  border-left: 2px solid #e11d48;
}

.nh-spawn-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-spawn-copy strong {
  font-size: 13.5px;
  font-weight: 600;
  color: #f4f6f8;
}

.nh-spawn-copy span {
  font-size: 11.5px;
  color: #64748b;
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

.nh-primary-btn:hover:not(:disabled) {
  background: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-primary-btn:active:not(:disabled) {
  transform: scale(0.97);
  transition-duration: 0.07s;
}

.nh-primary-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-secondary-btn {
  padding: 7px 14px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #151a22;
  color: #f4f6f8;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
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

.nh-spawn-list::-webkit-scrollbar,
.nh-friends-list::-webkit-scrollbar {
  width: 6px;
}

.nh-spawn-list::-webkit-scrollbar-track,
.nh-friends-list::-webkit-scrollbar-track {
  background: transparent;
}

.nh-spawn-list::-webkit-scrollbar-thumb,
.nh-friends-list::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12);
  border-radius: 999px;
}
</style>
