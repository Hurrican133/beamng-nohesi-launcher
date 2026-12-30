<template>
  <div class="nh-pause-card">
    <div class="nh-pc-header">
      <div class="nh-pc-badge">NOHESI OS</div>
      <div class="nh-pc-title">Controlo Rápido NoHesi</div>
      <div class="nh-pc-sub">Atalho rápido dentro do jogo: <strong>F9</strong></div>
    </div>

    <div class="nh-pc-actions">
      <button type="button" class="nh-pc-btn nh-pc-btn-primary" @click="openFullHub">
        Abrir NoHesi OS Fullscreen (F9)
      </button>
      <button type="button" class="nh-pc-btn" @click="applyHud">
        Ativar HUD + Velocímetro NoHesi
      </button>
      <div class="nh-pc-row">
        <button type="button" class="nh-pc-btn nh-pc-btn-half" @click="spawnTraffic">
          Arrancar Tráfego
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

    <div v-if="statusMsg" class="nh-pc-status">{{ statusMsg }}</div>
  </div>
</template>

<script setup>
import { ref } from "vue"
import { useBridge } from "@/bridge"
import { NOHESI_HUB_ROUTE } from "../shared/constants.js"

const { lua, api } = useBridge()
const statusMsg = ref("")

async function openFullHub() {
  try {
    await lua.extensions.ui_router.navigate(NOHESI_HUB_ROUTE, {})
  } catch (err) {
    api.engineLua("if extensions.nohesi_os then extensions.nohesi_os.openHub() end")
  }
}

async function applyHud() {
  api.engineLua("if extensions.nohesi_os then extensions.nohesi_os.applyNoHesiLayout() end")
  statusMsg.value = "HUD NoHesi ativado!"
}

function spawnTraffic() {
  api.engineLua("if extensions.nohesi_main then extensions.nohesi_main.spawnTraffic() end")
  statusMsg.value = "A gerar tráfego inteligente..."
}

function clearTraffic() {
  api.engineLua("if extensions.nohesi_main then extensions.nohesi_main.clearTraffic() end")
  statusMsg.value = "Tráfego limpo."
}

function repairCar() {
  api.engineLua("if extensions.nohesi_os then extensions.nohesi_os.repairInPlace() end")
  statusMsg.value = "Carro reparado!"
}

function respawnStarter() {
  api.engineLua("if extensions.nohesi_main then extensions.nohesi_main.respawnStarterCar() end")
  statusMsg.value = "Carro da sala carregado!"
}
</script>

<style scoped>
.nh-pause-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: 14px;
  background: linear-gradient(160deg, rgba(10, 14, 24, 0.94) 0%, rgba(17, 22, 36, 0.92) 100%);
  border: 1px solid rgba(0, 229, 255, 0.35);
  color: #EDF3FF;
  font-family: 'Segoe UI', Roboto, Arial, sans-serif;
}

.nh-pc-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-pc-badge {
  align-self: flex-start;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 1.6px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(0, 229, 255, 0.16);
  border: 1px solid rgba(0, 229, 255, 0.55);
  color: #00E5FF;
}

.nh-pc-title {
  font-size: 19px;
  font-weight: 800;
  color: #FFFFFF;
}

.nh-pc-sub {
  font-size: 12px;
  color: #94A3B8;
}

.nh-pc-sub strong {
  color: #00E5FF;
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
  padding: 10px 14px;
  border-radius: 9px;
  border: 1px solid rgba(100, 116, 139, 0.5);
  background: rgba(24, 33, 52, 0.9);
  color: #E2ECFF;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  text-align: center;
  transition: all 0.15s ease;
}

.nh-pc-btn:hover {
  border-color: #00E5FF;
  background: rgba(0, 229, 255, 0.16);
  color: #FFFFFF;
}

.nh-pc-btn-primary {
  background: linear-gradient(135deg, rgba(0, 229, 255, 0.28) 0%, rgba(168, 85, 247, 0.36) 100%);
  border-color: #00E5FF;
  color: #FFFFFF;
  font-size: 14px;
  box-shadow: 0 0 16px rgba(0, 229, 255, 0.28);
}

.nh-pc-btn-danger {
  border-color: rgba(255, 46, 85, 0.55);
  color: #FDA4AF;
}

.nh-pc-btn-danger:hover {
  background: rgba(255, 46, 85, 0.22);
  border-color: #FF2E55;
  color: #FFFFFF;
}

.nh-pc-btn-half {
  flex: 1;
}

.nh-pc-status {
  font-size: 12px;
  font-weight: 700;
  color: #6EE7B7;
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.4);
}
</style>
