<template>
  <section class="nh-panel">
    <div class="nh-race-grid">
      <!-- LEFT COLUMN: SESSÃO, DUELOS, RANKING & RADARES -->
      <div class="nh-col">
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

        <!-- Room Timed Duel (compact in Solo, interactive in Multiplayer) -->
        <div class="nh-card" :class="{ 'is-duel-live': duelState.active }">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">MULTIPLAYER · COMPETIÇÃO</span>
              <h3>Desafio Rápido da Sala</h3>
            </div>
            <span v-if="duelState.active" class="nh-duel-timer nh-num">
              <span class="nh-dot is-crimson" aria-hidden="true" />
              <span>{{ formatDuelTimer(duelState.remainingSec) }}</span>
            </span>
            <span v-else-if="!nohesi.isMultiplayer" class="nh-pill-muted">Apenas Multiplayer</span>
            <span v-else-if="isDuelLocked" class="nh-pill-locked">Apenas Host</span>
            <span v-else class="nh-pill-live">Pronto</span>
          </div>

          <div v-if="duelState.active" class="nh-duel-row">
            <span class="nh-duel-info nh-num">
              #1 <strong>{{ duelState.leaderName || "A disputar..." }}</strong>
              <template v-if="duelState.leaderScore > 0"> · {{ formatNumber(duelState.leaderScore) }} pts</template>
            </span>
            <span v-if="isDuelLocked" class="nh-duel-lock-note">Apenas o Host pode iniciar ou parar duelos.</span>
            <button v-else type="button" class="nh-btn-danger" @click="stopDuel">Parar</button>
          </div>

          <div v-else-if="nohesi.isMultiplayer" class="nh-duel-row">
            <span class="nh-duel-info">
              <template v-if="duelState.winnerName">
                Último vencedor: <strong>{{ duelState.winnerName }}</strong> ({{ formatNumber(duelState.winnerScore) }} pts)
              </template>
              <template v-else-if="isDuelLocked">Apenas o Host pode iniciar ou parar duelos.</template>
              <template v-else>Lança um duelo cronometrado com todos na sala.</template>
            </span>
            <div v-if="!isDuelLocked" class="nh-duel-btns">
              <button type="button" class="nh-btn-primary" @click="startDuel(2)">2 min</button>
              <button type="button" class="nh-btn-ghost" @click="startDuel(5)">5 min</button>
            </div>
            <span v-else-if="duelState.winnerName" class="nh-duel-lock-note">Apenas o Host pode iniciar ou parar duelos.</span>
          </div>
        </div>

        <!-- Top 5 Leaderboard -->
        <div class="nh-card">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">CLASSIFICAÇÃO</span>
              <h3>Top 5 da Sessão</h3>
            </div>
            <span class="nh-pill-muted nh-num">{{ nohesi.leaderboard.length }} pilotos</span>
          </div>

          <div v-if="topLeaderboard.length === 0" class="nh-empty">
            Acelera acima de {{ nohesi.minScoreSpeedKmh }} km/h para registar pontuação.
          </div>

          <table v-else class="nh-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Piloto</th>
                <th class="col-num">Melhor</th>
                <th class="col-num">Combo</th>
                <th class="col-num">Vel.</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, idx) in topLeaderboard"
                :key="`${row.name || idx}-${idx}`"
                :class="{ 'is-top': idx === 0 }"
              >
                <td class="nh-num">{{ idx + 1 }}</td>
                <td class="col-name">{{ row.name || row.playerName || "Piloto" }}</td>
                <td class="col-num nh-num">{{ formatNumber(row.bestScore ?? row.score) }}</td>
                <td class="col-num nh-num">{{ formatMult(row.multiplier) }}</td>
                <td class="col-num nh-num">{{ Math.floor(Number(row.speedKmh) || 0) }} km/h</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Speed Traps Records -->
        <div class="nh-card">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">RADARES DA AUTOESTRADA</span>
              <h3>Recordes de Speed Traps</h3>
            </div>
            <span class="nh-pill-muted nh-num">{{ speedTrapsList.length }} radares</span>
          </div>

          <div v-if="speedTrapsList.length === 0" class="nh-empty">
            Passa acima de 150 km/h nos radares para registar recordes.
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

      <!-- RIGHT COLUMN: APENAS AS 5 FERRAMENTAS ÚNICAS DO BEAMNG (ZERO DUPLICADOS!) -->
      <div class="nh-col">
        <div class="nh-card nh-tools-card">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker">FERRAMENTAS NATIVAS BEAMNG</span>
              <h3>Atalhos Únicos</h3>
            </div>
          </div>

          <div class="nh-tools-list">
            <button
              v-for="item in UNIQUE_BEAMNG_TOOLS"
              :key="item.id"
              type="button"
              class="nh-tool-row"
              :class="{ 'is-accent': item.accent }"
              :disabled="openingId === item.id"
              @click="openMenu(item)"
            >
              <div class="nh-tool-copy">
                <span class="nh-tool-tag">{{ item.tag }}</span>
                <strong>{{ item.title }}</strong>
                <p>{{ item.desc }}</p>
              </div>
              <span class="nh-tool-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { nohesiMain, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

const props = defineProps({
  nohesi: { type: Object, required: true },
})

const emit = defineEmits(["toast"])

const bridge = useBridge()
const events = bridge?.events

const fallbackIsAdmin = ref(null)

const resolvedIsAdmin = computed(() => {
  if (typeof props.nohesi?.isAdmin === "boolean") return props.nohesi.isAdmin
  if (typeof fallbackIsAdmin.value === "boolean") return fallbackIsAdmin.value
  return props.nohesi?.isMultiplayer ? false : true
})

const isDuelLocked = computed(() => Boolean(props.nohesi?.isMultiplayer && resolvedIsAdmin.value === false))

const UNIQUE_BEAMNG_TOOLS = [
  {
    id: "parts",
    tag: "VEÍCULO",
    title: "Tuning & Peças",
    desc: "Motor, turbo, suspensão, jantes e pintura do veículo atual.",
    accent: true,
  },
  {
    id: "photomode",
    tag: "CÂMARA",
    title: "Modo Foto",
    desc: "Câmara livre, profundidade de campo e capturas de ecrã.",
  },
  {
    id: "replay",
    tag: "GRAVAÇÃO",
    title: "Replay",
    desc: "Gravar, rever e exportar as tuas melhores voltas e desvios.",
  },
  {
    id: "hudApps",
    tag: "INTERFACE",
    title: "Editor de Apps HUD",
    desc: "Mover, redimensionar ou adicionar widgets ao ecrã de condução.",
  },
  {
    id: "mods",
    tag: "CONTEÚDO",
    title: "Gestor de Mods",
    desc: "Repositório BeamNG e gestão de mods ativos na sessão.",
  },
]

const openingId = ref("")

const duelState = computed(() => props.nohesi?.duel || { active: false, remainingSec: 0 })

const topLeaderboard = computed(() => {
  const list = toLuaArray(props.nohesi?.leaderboard)
  return list.slice(0, 5)
})

const speedTrapsList = computed(() => {
  const raw = props.nohesi?.speedTraps
  if (!raw) return []
  const arr = Array.isArray(raw) ? raw : Object.values(raw)
  return arr
    .filter(t => t && Number(t.speedKmh) > 0)
    .map((t, idx) => ({
      id: t.id || `trap_${idx}`,
      trapName: t.trapName || t.name || `Radar #${idx + 1}`,
      holder: t.holder || t.playerName || "Piloto",
      vehicle: t.vehicle || "",
      speedKmh: Math.round(Number(t.speedKmh) || 0),
    }))
    .sort((a, b) => b.speedKmh - a.speedKmh)
    .slice(0, 5)
})

function formatNumber(n) {
  return Math.floor(Number(n) || 0).toLocaleString("pt-PT")
}

function formatMult(m) {
  const v = Number(m)
  return `x${(Number.isFinite(v) ? v : 1).toFixed(1)}`
}

function formatDuelTimer(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0))
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`
}

async function startDuel(minutes) {
  if (isDuelLocked.value) return
  try {
    const res = await nohesiMain.startDuel(minutes)
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível iniciar o duelo.", kind: "error" })
      return
    }
    emit("toast", { text: `Duelo de ${minutes} min iniciado!`, kind: "success" })
  } catch (err) {
    emit("toast", { text: "Não foi possível iniciar o duelo.", kind: "error" })
  }
}

async function stopDuel() {
  if (isDuelLocked.value) return
  try {
    const res = await nohesiMain.stopDuel()
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Não foi possível parar o duelo.", kind: "error" })
      return
    }
    emit("toast", { text: "Duelo terminado.", kind: "info" })
  } catch (err) {
    emit("toast", { text: "Não foi possível parar o duelo.", kind: "error" })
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
  if (!props.nohesi?.isMultiplayer) {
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
  refreshRoleState()
  if (events && typeof events.on === "function") {
    events.on("NoHesiUpdate", onNoHesiRoleUpdate)
  }
})

onUnmounted(() => {
  if (events && typeof events.off === "function") {
    events.off("NoHesiUpdate", onNoHesiRoleUpdate)
  }
})

async function openMenu(item) {
  if (!item || openingId.value) return
  setCEFTyping(false)
  openingId.value = item.id
  try {
    const res = await nohesiOs.openBeamNGMenu(item.id)
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || `Não foi possível abrir "${item.title}".`, kind: "error" })
    }
  } catch (err) {
    emit("toast", { text: `Não foi possível abrir "${item.title}".`, kind: "error" })
  } finally {
    openingId.value = ""
  }
}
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
}

.nh-race-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.9fr);
  gap: 14px;
}

.nh-col {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  padding-right: 4px;
}

.nh-stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  animation: nhCardIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.nh-stat-tile {
  background: #10141c;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 9px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease;
}

.nh-stat-tile:hover {
  border-color: rgba(255, 255, 255, 0.2);
  transform: translate3d(0, -1.5px, 0);
}

.nh-stat-tile span {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
}

.nh-stat-tile strong {
  font-size: 18px;
  font-weight: 700;
  color: #ffffff;
}

.nh-card {
  background: #10141c;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  animation: nhCardIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) 40ms both;
}

.nh-card.is-duel-live {
  border-color: rgba(225, 29, 72, 0.5);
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
  color: #64748b;
  text-transform: uppercase;
}

.nh-card-head h3 {
  margin: 1px 0 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-pill-muted,
.nh-pill-live,
.nh-duel-timer {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
}

.nh-pill-muted {
  color: #8292a8;
  background: #161c28;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.nh-pill-live {
  color: #34d399;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.35);
}

.nh-pill-locked {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
}

.nh-duel-lock-note {
  font-size: 11px;
  font-weight: 600;
  color: #fbbf24;
  flex-shrink: 0;
}

.nh-duel-timer {
  color: #fda4af;
  background: rgba(225, 29, 72, 0.14);
  border: 1px solid rgba(225, 29, 72, 0.45);
}

.nh-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #e11d48;
}

.nh-duel-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nh-duel-info {
  font-size: 12px;
  color: #94a3b8;
}

.nh-duel-info strong {
  color: #ffffff;
}

.nh-duel-btns {
  display: flex;
  gap: 6px;
}

.nh-btn-primary,
.nh-btn-danger,
.nh-btn-ghost {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.nh-btn-primary {
  background: #ffffff;
  color: #07090d;
  border: 1px solid #ffffff;
}

.nh-btn-danger {
  background: rgba(225, 29, 72, 0.14);
  color: #fda4af;
  border: 1px solid rgba(225, 29, 72, 0.45);
}

.nh-btn-ghost {
  background: #151a24;
  color: #cbd5e1;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.nh-empty {
  padding: 12px;
  border-radius: 7px;
  background: #151a24;
  color: #8292a8;
  font-size: 12px;
  text-align: center;
}

.nh-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.nh-table th {
  text-align: left;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #64748b;
  padding: 4px 6px 6px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}

.nh-table td {
  padding: 6px;
  color: #cbd5e1;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.nh-table tr.is-top td {
  color: #ffffff;
  font-weight: 700;
}

.col-num {
  text-align: right;
}

.col-name {
  font-weight: 600;
  color: #f4f6f8;
}

.nh-traps-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.nh-trap-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 7px;
  background: #151a24;
}

.nh-trap-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.nh-trap-copy strong {
  font-size: 12px;
  color: #f4f6f8;
}

.nh-trap-copy span {
  font-size: 10.5px;
  color: #8292a8;
}

.nh-trap-speed {
  font-size: 12.5px;
  font-weight: 700;
  color: #fbbf24;
}

/* Unique BeamNG Tools List */
.nh-tools-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nh-tool-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 13px;
  border-radius: 8px;
  background: #151a24;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left: 2.5px solid transparent;
  color: #f4f6f8;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
}

.nh-tool-row.is-accent {
  border-left-color: #e11d48;
}

.nh-tool-row:hover:not(:disabled) {
  background: #1a2130;
  border-color: rgba(255, 255, 255, 0.28);
  border-left-color: #e11d48;
  transform: translate3d(2px, 0, 0);
}

.nh-tool-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-tool-tag {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.11em;
  color: #64748b;
}

.nh-tool-copy strong {
  font-size: 13.5px;
  font-weight: 700;
  color: #ffffff;
}

.nh-tool-copy p {
  margin: 0;
  font-size: 11.5px;
  color: #8292a8;
  line-height: 1.35;
}

.nh-tool-arrow {
  font-size: 14px;
  font-weight: 700;
  color: #64748b;
  flex-shrink: 0;
  transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms ease;
}

.nh-tool-row:hover:not(:disabled) .nh-tool-arrow {
  color: #ffffff;
  transform: translate3d(4px, 0, 0);
}

.nh-stat-tile {
  position: relative;
  overflow: hidden;
  transition: border-color 160ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-stat-tile::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: #e11d48;
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-stat-tile:hover {
  border-color: rgba(255, 255, 255, 0.22);
  transform: translate3d(0, -2px, 0);
}

.nh-stat-tile:hover::before {
  transform: scaleX(1);
}
</style>
