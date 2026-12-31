<template>
  <section class="nh-panel nh-scroll-panel">
    <div class="nh-section-head">
      <span class="nh-kicker">MENUS NATIVOS BEAMNG.DRIVE v0.41</span>
      <h2>Ferramentas &amp; Menus BeamNG</h2>
      <p>Acesso direto em 1 clique a todos os menus de tuning, controlos, HUD, câmara, replay e opções clássicas.</p>
    </div>

    <div class="nh-bng-grid">
      <button
        v-for="item in BEAMNG_MENUS"
        :key="item.id"
        type="button"
        class="nh-bng-card"
        :class="{ 'is-accent': item.accent }"
        :disabled="openingId === item.id"
        @click="openMenu(item)"
      >
        <div class="nh-bng-top">
          <span class="nh-bng-tag">{{ item.tag }}</span>
          <span class="nh-bng-arrow" aria-hidden="true">→</span>
        </div>
        <h3>{{ item.title }}</h3>
        <p>{{ item.desc }}</p>
      </button>
    </div>
  </section>
</template>

<script setup>
import { ref } from "vue"
import { nohesiOs, setCEFTyping } from "../shared/nohesiBridge.js"

const emit = defineEmits(["toast"])

const BEAMNG_MENUS = [
  {
    id: "parts",
    tag: "VEÍCULO",
    title: "Tuning & Peças",
    desc: "Motor, turbo, suspensão, jantes e pintura do veículo atual.",
    accent: true,
  },
  {
    id: "controls",
    tag: "CONTROLO",
    title: "Controlos & Volante / FFB",
    desc: "Teclas, comando, volante, pedais e force feedback.",
    accent: true,
  },
  {
    id: "hudApps",
    tag: "INTERFACE",
    title: "Editor de Apps HUD",
    desc: "Mover, redimensionar ou adicionar widgets ao ecrã de condução.",
  },
  {
    id: "photomode",
    tag: "FERRAMENTA",
    title: "Modo Foto",
    desc: "Câmara livre, profundidade de campo e capturas de ecrã.",
  },
  {
    id: "replay",
    tag: "FERRAMENTA",
    title: "Replay",
    desc: "Gravar, rever e exportar as tuas melhores voltas e desvios.",
  },
  {
    id: "bigmap",
    tag: "NAVEGAÇÃO",
    title: "Mapa & GPS",
    desc: "Mapa completo da autoestrada, pontos de interesse e rotas.",
  },
  {
    id: "mods",
    tag: "CONTEÚDO",
    title: "Gestor de Mods",
    desc: "Repositório BeamNG e gestão de mods ativos na sessão.",
  },
  {
    id: "options",
    tag: "NOHESI OS",
    title: "Opções NoHesi OS",
    desc: "Gráficos, monitor, resolução, áudio e jogabilidade rápida.",
    accent: true,
  },
  {
    id: "vanillaOptions",
    tag: "CLÁSSICO",
    title: "Opções Clássicas BeamNG",
    desc: "Menu completo de definições nativas do BeamNG.drive.",
  },
  {
    id: "vanillaPause",
    tag: "CLÁSSICO",
    title: "Pausa Clássica",
    desc: "Menu de pausa tradicional do BeamNG com atalhos originais.",
  },
  {
    id: "vanillaMenu",
    tag: "CLÁSSICO",
    title: "Menu Principal Clássico",
    desc: "Ecrã inicial nativo do BeamNG.drive.",
  },
]

const openingId = ref("")

async function openMenu(item) {
  if (!item || openingId.value) return
  setCEFTyping(false)
  openingId.value = item.id
  try {
    const res = await nohesiOs.openBeamNGMenu(item.id)
    if (res === false || res?.ok === false) {
      emit("toast", {
        text: res?.error || `Não foi possível abrir "${item.title}".`,
        kind: "error",
      })
    }
  } catch (err) {
    emit("toast", {
      text: `Não foi possível abrir "${item.title}".`,
      kind: "error",
    })
  } finally {
    openingId.value = ""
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

.nh-bng-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 11px;
}

.nh-bng-card {
  text-align: left;
  padding: 14px 15px;
  border-radius: 9px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-top: 2px solid transparent;
  color: #f4f6f8;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.1s ease, color 0.1s ease;
}

.nh-bng-card.is-accent {
  border-top-color: rgba(225, 29, 72, 0.65);
}

.nh-bng-card:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.34);
  border-top-color: #e11d48;
  background: #171d29;
}

.nh-bng-card:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-bng-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-bng-tag {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-bng-arrow {
  font-size: 13px;
  font-weight: 700;
  color: #64748b;
}

.nh-bng-card:hover .nh-bng-arrow {
  color: #ffffff;
}

.nh-bng-card h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #ffffff;
}

.nh-bng-card p {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: #94a3b8;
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

@media (max-width: 900px) {
  .nh-bng-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
