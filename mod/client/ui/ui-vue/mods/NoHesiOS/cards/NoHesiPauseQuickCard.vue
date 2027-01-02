<template>
  <div class="nh-pause-card">
    <div class="nh-pc-header">
      <div class="nh-pc-brand">
        <span class="nh-pc-bar" aria-hidden="true" />
        <span class="nh-pc-wordmark">NOHESI</span>
      </div>
      <div class="nh-pc-title">Controlo Rápido</div>
      <div class="nh-pc-sub">Atalho em jogo: <kbd>ESC</kbd> / <kbd>F9</kbd></div>
    </div>

    <div class="nh-pc-actions">
      <button type="button" class="nh-pc-btn nh-pc-btn-primary" @click="openFullHub">
        Abrir NoHesi OS (ESC / F9)
      </button>
      <button type="button" class="nh-pc-btn" @click="applyHud">
        Reativar HUD + Velocímetro
      </button>
      <div class="nh-pc-row">
        <button type="button" class="nh-pc-btn nh-pc-btn-half" @click="spawnTraffic">
          Gerar Tráfego
        </button>
        <button type="button" class="nh-pc-btn nh-pc-btn-half nh-pc-btn-danger" @click="clearTraffic">
          Limpar Tráfego
        </button>
      </div>
      <div class="nh-pc-row">
        <button type="button" class="nh-pc-btn nh-pc-btn-half" @click="repairCar">
          Reparar Carro
        </button>
        <button type="button" class="nh-pc-btn nh-pc-btn-half" @click="respawnStarter">
          Carro da Sala
        </button>
      </div>
    </div>

    <div v-if="statusMsg" class="nh-pc-status" :class="{ 'is-error': statusError }">
      {{ statusMsg }}
    </div>
  </div>
</template>

<script setup>
import { onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { NOHESI_HUB_ROUTE } from "../shared/constants.js"
import { nohesiMain, nohesiOs } from "../shared/nohesiBridge.js"

const { lua } = useBridge()
const statusMsg = ref("")
const statusError = ref(false)
let statusTimer = null

function setStatus(message, isError = false) {
  statusMsg.value = message
  statusError.value = isError
  if (statusTimer) clearTimeout(statusTimer)
  statusTimer = setTimeout(() => {
    statusMsg.value = ""
    statusError.value = false
    statusTimer = null
  }, 2400)
}

async function openFullHub() {
  try {
    await nohesiOs.openHub()
  } catch (err) {
    try {
      await lua.extensions.ui_router.navigate(NOHESI_HUB_ROUTE, {})
    } catch (navErr) {
      setStatus("Não foi possível abrir o NoHesi OS.", true)
    }
  }
}

async function applyHud() {
  try {
    const res = await nohesiOs.applyNoHesiLayout()
    if (res === false || res?.ok === false) {
      setStatus("Não foi possível ativar o HUD.", true)
      return
    }
    setStatus("HUD NoHesi reativado.")
  } catch (err) {
    setStatus("Não foi possível ativar o HUD.", true)
  }
}

async function spawnTraffic() {
  try {
    const res = await nohesiMain.spawnTraffic()
    if (res === false || res?.ok === false) {
      setStatus("Não foi possível gerar tráfego.", true)
      return
    }
    setStatus("A gerar tráfego...")
  } catch (err) {
    setStatus("Não foi possível gerar tráfego.", true)
  }
}

async function clearTraffic() {
  try {
    const res = await nohesiMain.clearTraffic()
    if (res === false || res?.ok === false) {
      setStatus("Não foi possível limpar o tráfego.", true)
      return
    }
    setStatus("Tráfego limpo.")
  } catch (err) {
    setStatus("Não foi possível limpar o tráfego.", true)
  }
}

async function repairCar() {
  try {
    const res = await nohesiOs.repairInPlace()
    if (res === false || res?.ok === false) {
      setStatus("Não foi possível reparar o carro.", true)
      return
    }
    setStatus("Carro reparado.")
  } catch (err) {
    setStatus("Não foi possível reparar o carro.", true)
  }
}

async function respawnStarter() {
  try {
    const res = await nohesiMain.respawnStarterCar()
    if (res === false || res?.ok === false) {
      setStatus("Não foi possível restaurar o carro da sala.", true)
      return
    }
    setStatus("Carro da sala restaurado.")
  } catch (err) {
    setStatus("Não foi possível restaurar o carro da sala.", true)
  }
}

onUnmounted(() => {
  if (statusTimer) {
    clearTimeout(statusTimer)
    statusTimer = null
  }
})
</script>

<style scoped>
.nh-pause-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: 10px;
  background: #0f1218;
  border: 1px solid rgba(255, 255, 255, 0.09);
  color: #f4f6f8;
  font-family: "Segoe UI", "Inter", Roboto, Arial, sans-serif;
}

.nh-pc-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-pc-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 2px;
}

.nh-pc-bar {
  width: 2px;
  height: 14px;
  background: #e11d48;
  border-radius: 1px;
}

.nh-pc-wordmark {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: #94a3b8;
}

.nh-pc-title {
  font-size: 17px;
  font-weight: 700;
  color: #ffffff;
}

.nh-pc-sub {
  font-size: 12px;
  color: #64748b;
}

.nh-pc-sub kbd {
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #f4f6f8;
}

.nh-pc-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nh-pc-row {
  display: flex;
  gap: 8px;
}

.nh-pc-btn {
  padding: 9px 14px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #151a22;
  color: #e2e8f0;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  text-align: center;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-pc-btn:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: #1b222d;
  color: #ffffff;
}

.nh-pc-btn-primary {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
  font-size: 13px;
  font-weight: 700;
}

.nh-pc-btn-primary:hover {
  background: #e2e8f0;
  border-color: #e2e8f0;
  color: #090b0e;
}

.nh-pc-btn-danger {
  border-color: rgba(225, 29, 72, 0.38);
  background: rgba(225, 29, 72, 0.08);
  color: #fda4af;
}

.nh-pc-btn-danger:hover {
  background: rgba(225, 29, 72, 0.2);
  border-color: #e11d48;
  color: #ffffff;
}

.nh-pc-btn-half {
  flex: 1;
}

.nh-pc-status {
  font-size: 12px;
  font-weight: 600;
  color: #f4f6f8;
  padding: 7px 10px;
  border-radius: 6px;
  background: #151a22;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-left: 2px solid #10b981;
}

.nh-pc-status.is-error {
  border-left-color: #e11d48;
  color: #fda4af;
}
</style>
