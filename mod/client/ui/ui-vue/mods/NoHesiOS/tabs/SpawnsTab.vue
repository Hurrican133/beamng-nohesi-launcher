<template>
  <section class="nh-panel nh-spawns-panel">
    <div class="nh-section-head">
      <span class="nh-kicker">ZONA DE TELEPORTE</span>
      <h2>Spawns &amp; Pontos de Encontro</h2>
      <p>Teleporta-te instantaneamente para qualquer zona ou guarda a tua posição atual.</p>
    </div>

    <!-- Multiplayer Friends Direct Teleport -->
    <div v-if="nohesi.isMultiplayer && otherPlayers.length > 0" class="nh-friends-card">
      <div class="nh-friends-head">
        <div>
          <span class="nh-kicker">MULTIPLAYER · CONVÓIO DIRETO</span>
          <h3>Jogadores na Sala (Teleporte Direto)</h3>
        </div>
        <span class="nh-friends-badge nh-num">{{ otherPlayers.length }} online</span>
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
import { computed, ref } from "vue"
import { nohesiMain, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
})

const emit = defineEmits(["toast", "close"])

const newSpawnName = ref("")
const teleportingFriendId = ref(null)

const otherPlayers = computed(() => {
  const players = toLuaArray(props.nohesi?.onlinePlayers)
  return players.filter(p => p && !p.isLocal && p.vehId !== undefined && p.vehId !== null)
})

const displaySpawnZones = computed(() => {
  const zones = toLuaArray(props.nohesi?.spawnZones)
  if (zones.length > 0) return zones
  return [{ id: "default", name: "Spawn Padrão da Autoestrada" }]
})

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

.nh-section-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex-shrink: 0;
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
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 8px;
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
  padding-right: 2px;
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
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 4px;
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
  transition: border-color 0.1s ease;
}

.nh-spawn-row:hover {
  border-color: rgba(255, 255, 255, 0.22);
  background: #171c27;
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
  transition: color 0.1s ease, border-color 0.1s ease;
}

.nh-primary-btn:hover:not(:disabled) {
  background: #e2e8f0;
  border-color: #e2e8f0;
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
  transition: border-color 0.1s ease, color 0.1s ease;
}

.nh-secondary-btn:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: #1b222d;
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
