<template>
  <div ref="rootRef" class="nh-main-root" @click="closeSpawnMenu">
    <!-- Static Full-Bleed Motorsport Backdrop -->
    <div class="nh-bg-layer" aria-hidden="true">
      <img
        v-if="bgImageVisible"
        class="nh-bg-img"
        :src="BG_MAIN_URL"
        alt=""
        decoding="async"
        @error="bgImageVisible = false"
      />
      <div class="nh-bg-scrim" />
    </div>

    <!-- Centered Ultrawide-Safe Editorial Layout -->
    <div class="nh-layout">
      <!-- Left Editorial Navigation Rail -->
      <aside class="nh-rail">
        <!-- Brand Header -->
        <div class="nh-brand">
          <span class="nh-brand-bar" aria-hidden="true" />
          <div class="nh-brand-copy">
            <h1 class="nh-wordmark">NOHESI</h1>
            <span class="nh-edition">BEAMNG.DRIVE EDITION</span>
          </div>
        </div>

        <!-- Primary & System Navigation -->
        <nav class="nh-nav" aria-label="Menu Principal">
          <span
            class="nh-nav-pill"
            :class="{ 'is-visible': navPill.visible, 'is-animated': navPill.animated }"
            :style="navPillStyle"
            aria-hidden="true"
          />

          <button
            ref="onlineNavRef"
            type="button"
            class="nh-nav-item nh-nav-primary"
            style="--nav-idx: 0"
            :class="{ 'is-active': activeSection === 'online' }"
            @click="setSection('online')"
          >
            <span class="nh-nav-label">Jogar Online</span>
            <span
              class="nh-mp-dot"
              :class="{ 'is-online': beammp.launcherConnected }"
              :title="beammpStatusLabel"
              aria-hidden="true"
            />
          </button>

          <button
            ref="soloNavRef"
            type="button"
            class="nh-nav-item nh-nav-primary"
            style="--nav-idx: 1"
            :class="{ 'is-active': activeSection === 'solo' }"
            @click="setSection('solo')"
          >
            <span class="nh-nav-label">Jogar Solo</span>
          </button>

          <div class="nh-nav-divider" role="separator" />

          <button
            type="button"
            class="nh-nav-item nh-nav-secondary"
            style="--nav-idx: 2"
            @click="openBeamMP('menu.beammp.servers')"
          >
            <span class="nh-nav-label">Servidores BeamMP</span>
            <svg class="nh-nav-chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M6 3.5L10.5 8L6 12.5" />
            </svg>
          </button>

          <button
            type="button"
            class="nh-nav-item nh-nav-secondary"
            style="--nav-idx: 3"
            @click="openOptions"
          >
            <span class="nh-nav-label">Opções</span>
            <svg class="nh-nav-chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M6 3.5L10.5 8L6 12.5" />
            </svg>
          </button>

          <button
            type="button"
            class="nh-nav-item nh-nav-secondary"
            style="--nav-idx: 4"
            @click="openVanillaMenu"
          >
            <span class="nh-nav-label">Menu Clássico</span>
            <svg class="nh-nav-chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M6 3.5L10.5 8L6 12.5" />
            </svg>
          </button>
        </nav>

        <!-- Rail Footer -->
        <div class="nh-rail-foot">
          <button
            type="button"
            class="nh-quit-btn"
            :class="{ 'is-confirming': confirmQuit }"
            @click="handleQuitClick"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
              <line x1="12" y1="2" x2="12" y2="12" />
            </svg>
            <span>{{ confirmQuit ? "Confirmar Saída?" : "Sair do Jogo" }}</span>
          </button>

          <p class="nh-rail-hint">ESC / F9 · NoHesi OS em jogo</p>

          <div v-if="inputMode !== 'keyboard'" class="nh-gp-prompt-bar" aria-label="Atalhos de comando ou volante">
            <span class="nh-gp-chip"><kbd>D-Pad</kbd> Navegar</span>
            <span class="nh-gp-chip"><kbd>{{ inputMode === "g29" ? "L1/R1 · Patilhas" : "L1/R1" }}</kbd> Online · Solo</span>
            <span class="nh-gp-chip"><kbd>✕</kbd> Selecionar</span>
            <span class="nh-gp-chip"><kbd>○</kbd> Voltar</span>
          </div>
        </div>
      </aside>

      <!-- Right Focused Stage -->
      <main class="nh-stage">
        <Transition name="nh-panel-glide" mode="out-in" @after-enter="focusActiveTab">
          <!-- SOLO SECTION -->
          <section v-if="activeSection === 'solo'" key="solo" class="nh-panel">
          <header class="nh-panel-head">
            <div class="nh-panel-title-wrap">
              <span class="nh-micro-label">JOGAR SOLO</span>
              <h2 class="nh-panel-title">
                {{ selectedLevel ? selectedLevel.title : (loadingLevels ? "A carregar mapas..." : "Selecionar Mapa") }}
              </h2>
            </div>

            <button
              v-if="levels.length > 0"
              type="button"
              class="nh-text-link"
              @click="toggleMapPicker"
            >
              {{ showAllMaps ? "Fechar lista" : `Todos os mapas (${levels.length})` }}
            </button>
          </header>

          <!-- Compact Inline Searchable Map List -->
          <div v-if="showAllMaps" class="nh-picker-view">
            <div class="nh-search-row">
              <svg class="nh-search-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <line x1="20" y1="20" x2="16.2" y2="16.2" />
              </svg>
              <input
                v-model="mapSearch"
                type="text"
                class="nh-search-input"
                placeholder="Pesquisar mapa por nome..."
                autocomplete="off"
                spellcheck="false"
                @focus="setCEFTyping(true)"
                @blur="setCEFTyping(false)"
              />
              <button
                v-if="mapSearch"
                type="button"
                class="nh-search-clear"
                @click="mapSearch = ''"
              >
                Limpar
              </button>
            </div>

            <div v-if="filteredAllLevels.length === 0" class="nh-empty-box">
              Nenhum mapa corresponde à pesquisa.
            </div>

            <div v-else class="nh-picker-list">
              <button
                v-for="lvl in filteredAllLevels"
                :key="lvl.levelName"
                type="button"
                class="nh-picker-row"
                :class="{ 'is-selected': selectedLevel?.levelName === lvl.levelName }"
                @click="chooseLevelFromList(lvl)"
              >
                <div class="nh-picker-thumb">
                  <img
                    :src="getSafePreview(lvl.preview)"
                    :alt="lvl.title"
                    loading="lazy"
                    decoding="async"
                    @error="markPreviewFailed(lvl.preview)"
                  />
                </div>
                <div class="nh-picker-info">
                  <span class="nh-picker-name">{{ lvl.title }}</span>
                  <span class="nh-picker-meta">
                    {{ lvl.spawnPoints.length > 0 ? `${lvl.spawnPoints.length} spawns` : "Spawn padrão" }}
                  </span>
                </div>
                <span v-if="selectedLevel?.levelName === lvl.levelName" class="nh-picker-check">
                  Selecionado
                </span>
              </button>
            </div>
          </div>

          <!-- Default Hero + 4-Map Strip -->
          <template v-else>
            <div v-if="loadingLevels" class="nh-hero-frame nh-hero-skeleton">
              <span class="nh-skeleton-text">A carregar catálogo de mapas...</span>
            </div>

            <div v-else-if="!selectedLevel" class="nh-hero-frame nh-hero-skeleton">
              <span class="nh-skeleton-text">Nenhum mapa detetado. Abre o Menu Clássico para verificar os níveis.</span>
            </div>

            <div v-else class="nh-hero-frame">
              <img
                :key="selectedLevel.levelName"
                class="nh-hero-img"
                :src="getSafePreview(selectedLevel.preview)"
                :alt="selectedLevel.title"
                decoding="async"
                @error="markPreviewFailed(selectedLevel.preview)"
              />
              <div class="nh-hero-caption">
                <span class="nh-hero-spawns">{{ heroSpawnCaption }}</span>
                <span v-if="selectedSpawnLabel" class="nh-hero-active-spawn">{{ selectedSpawnLabel }}</span>
              </div>
            </div>

            <!-- 4-Map Horizontal Switcher Strip -->
            <div v-if="featuredLevels.length > 0" class="nh-map-strip">
              <button
                v-for="lvl in featuredLevels"
                :key="lvl.levelName"
                type="button"
                class="nh-strip-card"
                :class="{ 'is-selected': selectedLevel?.levelName === lvl.levelName }"
                @click="selectLevel(lvl)"
              >
                <div class="nh-strip-thumb">
                  <img
                    :src="getSafePreview(lvl.preview)"
                    :alt="lvl.title"
                    loading="lazy"
                    decoding="async"
                    @error="markPreviewFailed(lvl.preview)"
                  />
                </div>
                <span class="nh-strip-title">{{ lvl.title }}</span>
              </button>
            </div>
          </template>

          <!-- 2-Row Solo Configuration -->
          <div class="nh-config-stack">
            <!-- Row 1: Custom CEF-Safe Spawn Point Picker (Dropdown + Prev/Next) -->
            <div class="nh-field-group">
              <div class="nh-field-head">
                <span class="nh-field-label">PONTO DE SPAWN</span>
                <span v-if="currentSpawns.length > 1" class="nh-field-counter">
                  {{ selectedSpawnIndex + 1 }} / {{ currentSpawns.length }}
                </span>
              </div>
              <div class="nh-spawn-control" @click.stop>
                <button
                  type="button"
                  class="nh-spawn-step"
                  :disabled="currentSpawns.length <= 1"
                  title="Spawn anterior"
                  aria-label="Spawn anterior"
                  @click="cycleSpawn(-1)"
                >
                  <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                    <path d="M10 3.5L5.5 8L10 12.5" />
                  </svg>
                </button>

                <div class="nh-dropdown-wrap">
                  <button
                    type="button"
                    class="nh-dropdown-trigger"
                    :class="{ 'is-open': spawnMenuOpen }"
                    :disabled="currentSpawns.length === 0"
                    :aria-expanded="spawnMenuOpen ? 'true' : 'false'"
                    aria-haspopup="listbox"
                    @click="toggleSpawnMenu"
                  >
                    <span class="nh-dropdown-value">
                      {{ selectedSpawnLabel || "Spawn padrão do mapa" }}
                    </span>
                    <svg
                      class="nh-dropdown-chevron"
                      :class="{ 'is-open': spawnMenuOpen }"
                      viewBox="0 0 16 16"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      aria-hidden="true"
                    >
                      <path d="M4 6L8 10L12 6" />
                    </svg>
                  </button>

                  <Transition name="nh-drop-pop">
                    <div
                      v-if="spawnMenuOpen && currentSpawns.length > 0"
                      class="nh-dropdown-menu"
                      role="listbox"
                      aria-label="Lista de pontos de spawn"
                    >
                      <button
                        v-for="(sp, idx) in currentSpawns"
                        :key="sp.objectname"
                        type="button"
                        role="option"
                        class="nh-dropdown-option"
                        :class="{ 'is-selected': selectedSpawn === sp.objectname }"
                        :aria-selected="selectedSpawn === sp.objectname ? 'true' : 'false'"
                        @click="chooseSpawn(sp.objectname)"
                      >
                        <span class="nh-dropdown-opt-idx">{{ String(idx + 1).padStart(2, "0") }}</span>
                        <span class="nh-dropdown-opt-label">{{ sp.title || sp.objectname }}</span>
                        <span v-if="selectedSpawn === sp.objectname" class="nh-dropdown-opt-check">ATIVO</span>
                      </button>
                    </div>
                  </Transition>
                </div>

                <button
                  type="button"
                  class="nh-spawn-step"
                  :disabled="currentSpawns.length <= 1"
                  title="Próximo spawn"
                  aria-label="Próximo spawn"
                  @click="cycleSpawn(1)"
                >
                  <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                    <path d="M6 3.5L10.5 8L6 12.5" />
                  </svg>
                </button>
              </div>
            </div>

            <!-- Row 2: Starter Car 6-Pill Row -->
            <div class="nh-field-group">
              <span class="nh-field-label">CARRO INICIAL</span>
              <div class="nh-car-pills" role="radiogroup" aria-label="Carro Inicial">
                <button
                  v-for="car in STARTER_CARS"
                  :key="car.key"
                  type="button"
                  class="nh-car-pill"
                  :class="{ 'is-active': selectedStarterCar === car.key }"
                  @click="selectedStarterCar = car.key"
                >
                  {{ car.label }}
                </button>
              </div>
            </div>
          </div>

          <!-- Inline Solo Error Banner -->
          <div v-if="soloError" class="nh-banner nh-banner-error" role="alert">
            <span>{{ soloError }}</span>
          </div>

          <!-- Primary Pure White CTA -->
          <button
            type="button"
            class="nh-cta"
            :disabled="!selectedLevel || launchingSolo"
            @click="launchSolo"
          >
            <span class="nh-cta-main">
              {{ launchingSolo ? "A CARREGAR MAPA..." : "CONDUZIR AGORA" }}
            </span>
            <span v-if="selectedLevel && !launchingSolo" class="nh-cta-meta">
              {{ selectedStarterLabel }}
            </span>
          </button>
        </section>

          <!-- ONLINE / BEAMMP SECTION -->
          <section v-else key="online" class="nh-panel">
          <header class="nh-panel-head">
            <div class="nh-panel-title-wrap">
              <span class="nh-micro-label">MULTIPLAYER · BEAMMP</span>
              <h2 class="nh-panel-title">Ligação Direta</h2>
            </div>

            <div class="nh-status-tag" :class="beammpStatusClass">
              <span class="nh-status-dot" aria-hidden="true" />
              <span>{{ beammpStatusLabel }}</span>
            </div>
          </header>

          <p class="nh-online-desc">
            Introduz o IP e a porta do servidor ou cola um convite do Discord para entrar diretamente na sessão.
          </p>

          <!-- Clean IP + Port + Colar IP Row -->
          <div class="nh-ip-row">
            <label class="nh-input-block nh-input-ip">
              <span class="nh-field-label">ENDEREÇO IP / DOMÍNIO</span>
              <input
                v-model.trim="serverIp"
                type="text"
                class="nh-input"
                placeholder="127.0.0.1 ou play.nohesi.pt"
                autocomplete="off"
                spellcheck="false"
                @input="userEditedServer = true"
                @focus="setCEFTyping(true)"
                @blur="setCEFTyping(false)"
                @paste="onIpPaste"
                @keydown.enter="connectServer"
              />
            </label>

            <label class="nh-input-block nh-input-port">
              <span class="nh-field-label">PORTA</span>
              <input
                v-model.trim="serverPort"
                type="text"
                class="nh-input nh-input-mono"
                inputmode="numeric"
                placeholder="30814"
                maxlength="5"
                autocomplete="off"
                spellcheck="false"
                @input="userEditedServer = true"
                @focus="setCEFTyping(true)"
                @blur="setCEFTyping(false)"
                @keydown.enter="connectServer"
              />
            </label>

            <div class="nh-paste-wrap">
              <span class="nh-field-label nh-label-spacer" aria-hidden="true">&nbsp;</span>
              <button
                type="button"
                class="nh-paste-btn"
                title="Ler IP:Porta da área de transferência"
                @click="pasteFromClipboard"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>Colar IP</span>
              </button>
            </div>
          </div>

          <!-- Inline Status / Error Feedback -->
          <div
            v-if="mpFeedback.text || joiningMp"
            class="nh-banner"
            :class="'nh-banner-' + mpFeedback.kind"
            role="status"
          >
            <span class="nh-banner-text">{{ mpFeedback.text || "A ligar ao servidor..." }}</span>
            <div v-if="joiningMp || mpFeedback.showLoginHint" class="nh-banner-actions">
              <button
                v-if="joiningMp"
                type="button"
                class="nh-banner-action nh-banner-cancel"
                :disabled="cancellingMp"
                @click="cancelMpJoin"
              >
                {{ cancellingMp ? "A cancelar..." : "Cancelar Ligação" }}
              </button>
              <button
                v-if="mpFeedback.showLoginHint && !joiningMp"
                type="button"
                class="nh-banner-action"
                @click="openBeamMP('menu.beammp.login')"
              >
                Conta BeamMP →
              </button>
            </div>
          </div>

          <!-- Primary Pure White CTA -->
          <button
            type="button"
            class="nh-cta"
            :disabled="connectingMp || joiningMp"
            @click="connectServer"
          >
            <span class="nh-cta-main">
              {{ mpCtaLabel }}
            </span>
            <span class="nh-cta-meta nh-mono">{{ displayAddress }}</span>
          </button>

          <!-- Compact Secondary 2-Button Row -->
          <div class="nh-secondary-row">
            <button
              type="button"
              class="nh-sub-btn"
              @click="openBeamMP('menu.beammp.servers')"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <path d="M12 3a14 14 0 0 1 3.6 9 14 14 0 0 1-3.6 9 14 14 0 0 1-3.6-9A14 14 0 0 1 12 3z" />
              </svg>
              <span>Lista de Servidores</span>
            </button>

            <button
              type="button"
              class="nh-sub-btn"
              @click="openBeamMP('menu.beammp.login')"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>Conta BeamMP</span>
            </button>
          </div>
        </section>
        </Transition>
      </main>
    </div>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"
import { inputMode, useGamepadNav } from "../shared/useGamepadNav.js"
import { playUiTab } from "../shared/uiSfx.js"

const BG_MAIN_URL = "/ui/ui-vue/mods/NoHesiOS/assets/bg-main.jpg"
const FALLBACK_IMG = "/ui/images/appDefault.png"

const FEATURED_KEYS = ["west_coast_usa", "italy", "hirochi_raceway"]

const STARTER_CARS = [
  { key: "etkc", label: "ETK K-Series" },
  { key: "scintilla", label: "Scintilla" },
  { key: "bx", label: "BX-Series" },
  { key: "sunburst2", label: "Sunburst" },
  { key: "bastion", label: "Bastion" },
  { key: "etk800", label: "ETK 800" },
]

// Pause BeamNG's hidden background slideshow while NoHesi Main Menu is mounted
const mainBg = inject("mainBackground", null)

// Navigation & backdrop state
const rootRef = ref(null)
const isMainMenuOpen = ref(true)
const bgImageVisible = ref(true)
const activeSection = ref("solo")
let userSwitchedSection = false

const { focusActiveTab } = useGamepadNav({
  rootRef,
  isOpenRef: isMainMenuOpen,
  onTabStep: () => {
    setSection(activeSection.value === "online" ? "solo" : "online")
  },
  onBack: () => {
    if (joiningMp.value) {
      cancelMpJoin()
      return
    }
    if (spawnMenuOpen.value) {
      spawnMenuOpen.value = false
      return
    }
    if (showAllMaps.value) {
      closeMapPicker()
      return
    }
    if (confirmQuit.value) {
      confirmQuit.value = false
      if (quitResetTimer) {
        clearTimeout(quitResetTimer)
        quitResetTimer = null
      }
    }
  },
})

// Sliding crimson left indicator pill state
const NAV_PILL_HEIGHT = 24
const onlineNavRef = ref(null)
const soloNavRef = ref(null)
const navPill = ref({ y: 0, visible: false, animated: false })
let navPillRaf = null

const navPillStyle = computed(() => ({
  transform: `translate3d(0, ${navPill.value.y}px, 0)`,
}))

function updateNavPill(enableTransition = true) {
  const btn = activeSection.value === "online" ? onlineNavRef.value : soloNavRef.value
  if (!btn) return
  const h = btn.offsetHeight
  if (h <= 0) return
  const y = Math.round(btn.offsetTop + (h - NAV_PILL_HEIGHT) / 2)
  navPill.value = {
    y,
    visible: true,
    animated: enableTransition && navPill.value.visible,
  }
}

function scheduleNavPill(enableTransition = true) {
  if (navPillRaf !== null) {
    cancelAnimationFrame(navPillRaf)
  }
  navPillRaf = requestAnimationFrame(() => {
    navPillRaf = null
    updateNavPill(enableTransition)
  })
}

function onWindowResize() {
  scheduleNavPill(false)
}

watch(activeSection, () => {
  nextTick(() => updateNavPill(true))
})

// BeamMP bridge events & API
const bridge = useBridge()
const events = bridge?.events
const api = bridge?.api

// BeamMP state
const beammp = ref({
  available: false,
  launcherConnected: false,
  loggedIn: false,
  lastIp: "127.0.0.1",
  lastPort: 30814,
})
const serverIp = ref("127.0.0.1")
const serverPort = ref("30814")
let userEditedServer = false
const connectingMp = ref(false)
const joiningMp = ref(false)
const cancellingMp = ref(false)
let receivedLoadingInfoThisJoin = false
const mpFeedback = ref({ kind: "info", text: "", showLoginHint: false })

const JOIN_WATCHDOG_MS = 45000
const JOIN_POLL_MS = 1200
let joinWatchdogTimer = null
let joinPollTimer = null
let joinPollInFlight = false
let joinAttemptId = 0
let suppressCancelEchoUntil = 0
let isUnmounted = false

// Solo state
const levels = ref([])
const loadingLevels = ref(true)
const showAllMaps = ref(false)
const mapSearch = ref("")
const selectedLevelName = ref("")
const selectedSpawn = ref("")
const spawnMenuOpen = ref(false)
const selectedStarterCar = ref("etkc")
const launchingSolo = ref(false)
const soloError = ref("")
const failedPreviews = ref({})
let soloErrorTimer = null

// Quit 2-click confirmation
const confirmQuit = ref(false)
let quitResetTimer = null

function setSection(section) {
  if (activeSection.value !== section) {
    playUiTab()
  }
  userSwitchedSection = true
  activeSection.value = section
  spawnMenuOpen.value = false
  if (showAllMaps.value) {
    closeMapPicker()
  } else {
    setCEFTyping(false)
  }
}

function toggleMapPicker() {
  spawnMenuOpen.value = false
  if (showAllMaps.value) {
    closeMapPicker()
  } else {
    showAllMaps.value = true
    mapSearch.value = ""
  }
}

function closeSpawnMenu() {
  spawnMenuOpen.value = false
}

function toggleSpawnMenu() {
  if (currentSpawns.value.length === 0) return
  spawnMenuOpen.value = !spawnMenuOpen.value
}

function chooseSpawn(objectname) {
  selectedSpawn.value = objectname || ""
  spawnMenuOpen.value = false
}

function cycleSpawn(delta) {
  const list = currentSpawns.value
  if (list.length <= 1) return
  const curIdx = Math.max(0, list.findIndex(sp => sp.objectname === selectedSpawn.value))
  const nextIdx = (curIdx + delta + list.length) % list.length
  selectedSpawn.value = list[nextIdx].objectname || ""
}

function closeMapPicker() {
  showAllMaps.value = false
  mapSearch.value = ""
  setCEFTyping(false)
}

function setSoloError(message) {
  soloError.value = message || ""
  if (soloErrorTimer) {
    clearTimeout(soloErrorTimer)
    soloErrorTimer = null
  }
  if (soloError.value) {
    soloErrorTimer = setTimeout(() => {
      soloError.value = ""
      soloErrorTimer = null
    }, 5500)
  }
}

const beammpStatusLabel = computed(() => {
  if (!beammp.value.available) return "BeamMP Indisponível"
  if (!beammp.value.launcherConnected) return "Launcher Offline"
  if (!beammp.value.loggedIn) return "Login Pendente"
  return "BeamMP Online"
})

const beammpStatusClass = computed(() => {
  if (beammp.value.available && beammp.value.launcherConnected) {
    return beammp.value.loggedIn ? "is-ready" : "is-warn"
  }
  return "is-offline"
})

const displayAddress = computed(() => {
  const ip = serverIp.value || "127.0.0.1"
  const port = serverPort.value || "30814"
  return `${ip}:${port}`
})

const mpCtaLabel = computed(() => {
  if (connectingMp.value || joiningMp.value) return "A LIGAR AO SERVIDOR..."
  if (mpFeedback.value.kind === "error") return "TENTAR NOVAMENTE"
  return "ENTRAR NO SERVIDOR"
})

const featuredLevels = computed(() => {
  const all = levels.value
  if (all.length <= 4) return all

  const picks = []
  const used = new Set()

  const addPick = lvl => {
    if (!lvl || used.has(lvl.levelName)) return
    used.add(lvl.levelName)
    picks.push(lvl)
  }

  addPick(all.find(l => l.isShutoko))

  for (const key of FEATURED_KEYS) {
    if (picks.length >= 4) break
    addPick(all.find(l => String(l.levelName || "").toLowerCase() === key))
  }

  for (const lvl of all) {
    if (picks.length >= 4) break
    addPick(lvl)
  }

  return picks
})

const filteredAllLevels = computed(() => {
  const q = mapSearch.value.trim().toLowerCase()
  if (!q) return levels.value
  return levels.value.filter(lvl => {
    const title = String(lvl.title || "").toLowerCase()
    const name = String(lvl.levelName || "").toLowerCase()
    return title.includes(q) || name.includes(q)
  })
})

const selectedLevel = computed(() => {
  return (
    levels.value.find(l => l.levelName === selectedLevelName.value)
    || featuredLevels.value[0]
    || levels.value[0]
    || null
  )
})

const currentSpawns = computed(() => {
  return toLuaArray(selectedLevel.value?.spawnPoints)
})

const heroSpawnCaption = computed(() => {
  const count = currentSpawns.value.length
  if (count === 0) return "Spawn padrão do mapa"
  if (count === 1) return "1 ponto de spawn"
  return `${count} pontos de spawn`
})

const selectedSpawnIndex = computed(() => {
  const idx = currentSpawns.value.findIndex(sp => sp.objectname === selectedSpawn.value)
  return idx >= 0 ? idx : 0
})

const selectedSpawnLabel = computed(() => {
  const found = currentSpawns.value.find(sp => sp.objectname === selectedSpawn.value)
  return found ? (found.title || found.objectname) : ""
})

const selectedStarterLabel = computed(() => {
  const found = STARTER_CARS.find(c => c.key === selectedStarterCar.value)
  return found ? found.label : selectedStarterCar.value
})

function getSafePreview(url) {
  if (!url || failedPreviews.value[url]) return FALLBACK_IMG
  return url
}

function markPreviewFailed(url) {
  if (!url || url === FALLBACK_IMG || failedPreviews.value[url]) return
  failedPreviews.value = {
    ...failedPreviews.value,
    [url]: true,
  }
}

function pickBestDefaultSpawn(lvl) {
  const spawns = toLuaArray(lvl?.spawnPoints)
  if (spawns.length === 0) return ""
  const tatsumi = spawns.find(sp => {
    const label = `${sp.objectname || ""} ${sp.title || ""}`
    return /tatsumi|spawn_parking/i.test(label)
  })
  if (tatsumi) return tatsumi.objectname || ""
  const preferred = spawns.find(sp => {
    const label = `${sp.objectname || ""} ${sp.title || ""}`.toLowerCase()
    return /shibaura|daikoku|highway|autoestrada|autostrada|c1/.test(label)
  })
  return (preferred || spawns[0]).objectname || ""
}

function selectLevel(lvl) {
  if (!lvl) return
  selectedLevelName.value = lvl.levelName
  selectedSpawn.value = pickBestDefaultSpawn(lvl)
  spawnMenuOpen.value = false
  setSoloError("")
}

function chooseLevelFromList(lvl) {
  selectLevel(lvl)
  closeMapPicker()
}

function extractAddressFromText(rawText) {
  const text = String(rawText || "").trim()
  if (!text) return null

  const ipv4Port = text.match(/\b((?:\d{1,3}\.){3}\d{1,3})\s*:\s*(\d{2,5})\b/)
  if (ipv4Port) {
    return { ip: ipv4Port[1], port: ipv4Port[2] }
  }

  const hostPort = text.match(/\b([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)\s*:\s*(\d{2,5})\b/)
  if (hostPort) {
    return { ip: hostPort[1], port: hostPort[2] }
  }

  const ipv4Only = text.match(/\b((?:\d{1,3}\.){3}\d{1,3})\b/)
  if (ipv4Only) {
    return { ip: ipv4Only[1], port: null }
  }

  const localPort = text.match(/\b(localhost)\s*:\s*(\d{2,5})\b/i)
  if (localPort) {
    return { ip: localPort[1], port: localPort[2] }
  }

  const bareFqdn = text.match(/\b([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,24})\b/)
  if (bareFqdn) {
    return { ip: bareFqdn[1], port: null }
  }

  return null
}

function applyParsedAddress(rawText, announce = true) {
  const parsed = extractAddressFromText(rawText)
  if (!parsed) {
    if (announce) {
      mpFeedback.value = {
        kind: "warn",
        text: "Nenhum endereço IP:Porta encontrado na área de transferência.",
        showLoginHint: false,
      }
    }
    return false
  }

  userEditedServer = true
  serverIp.value = parsed.ip
  if (parsed.port) {
    serverPort.value = parsed.port
  }
  if (announce) {
    mpFeedback.value = {
      kind: "success",
      text: `IP detetado: ${serverIp.value}:${serverPort.value || "30814"}`,
      showLoginHint: false,
    }
  }
  return true
}

function onIpPaste(event) {
  const text = event?.clipboardData?.getData("text") || ""
  if (text.includes(":") || text.includes(" ")) {
    const parsed = extractAddressFromText(text)
    if (parsed) {
      event.preventDefault()
      applyParsedAddress(text, true)
    }
  }
}

async function pasteFromClipboard() {
  try {
    const clip = await nohesiOs.getClipboardText()
    applyParsedAddress(clip, true)
  } catch (err) {
    mpFeedback.value = {
      kind: "warn",
      text: "Não foi possível ler a área de transferência.",
      showLoginHint: false,
    }
  }
}

function clearJoinWatchdog() {
  if (joinWatchdogTimer) {
    clearTimeout(joinWatchdogTimer)
    joinWatchdogTimer = null
  }
}

function clearJoinPoll() {
  if (joinPollTimer) {
    clearInterval(joinPollTimer)
    joinPollTimer = null
  }
  joinPollInFlight = false
}

function clearJoinTimers() {
  joinAttemptId += 1
  clearJoinWatchdog()
  clearJoinPoll()
}

function armJoinWatchdog(timeoutMs = JOIN_WATCHDOG_MS) {
  clearJoinWatchdog()
  const attemptId = joinAttemptId
  joinWatchdogTimer = setTimeout(async () => {
    joinWatchdogTimer = null
    if (isUnmounted || !joiningMp.value || attemptId !== joinAttemptId) return
    // Never abort a healthy BeamMP mod copy/activation session!
    try {
      const liveState = await nohesiOs.getBeamMPJoinState()
      if (isUnmounted || !joiningMp.value || attemptId !== joinAttemptId) return
      if (liveState?.inMission === true) {
        clearJoinTimers()
        joiningMp.value = false
        connectingMp.value = false
        cancellingMp.value = false
        return
      }
      if (liveState?.isGoingMpSession === true && liveState?.launcherConnected !== false) {
        armJoinWatchdog(JOIN_WATCHDOG_MS)
        return
      }
    } catch (err) {
      // If bridge briefly failed during NoHesi.zip hot-reload, give BeamMP another window instead of aborting
      if (!isUnmounted && joiningMp.value && attemptId === joinAttemptId) {
        armJoinWatchdog(JOIN_WATCHDOG_MS)
      }
      return
    }
    clearJoinTimers()
    suppressCancelEchoUntil = Date.now() + 2500
    joiningMp.value = false
    connectingMp.value = false
    cancellingMp.value = false
    mpFeedback.value = {
      kind: "error",
      text: "A ligação ao servidor não respondeu a tempo. Verifica se o servidor está ativo e tenta novamente.",
      showLoginHint: beammp.value.available,
    }
    nohesiOs.cancelMultiplayerJoin().catch(() => {})
  }, timeoutMs)
}

async function pollBeamMPJoinState() {
  if (isUnmounted || !joiningMp.value || joinPollInFlight) return
  const attemptId = joinAttemptId
  joinPollInFlight = true
  try {
    const state = await nohesiOs.getBeamMPJoinState()
    if (isUnmounted || !joiningMp.value || attemptId !== joinAttemptId) return
    if (!state || typeof state !== "object") return

    if (state.inMission === true) {
      clearJoinTimers()
      joiningMp.value = false
      cancellingMp.value = false
      return
    }

    if (state.launcherConnected === false) {
      clearJoinTimers()
      joiningMp.value = false
      cancellingMp.value = false
      beammp.value.launcherConnected = false
      mpFeedback.value = {
        kind: "error",
        text: "Ligação ao BeamMP-Launcher perdida. Reinicia pelo Launcher NoHesi.",
        showLoginHint: false,
      }
      return
    }

    // Keep watchdog alive while BeamMP is actively copying/activating cached server mods
    if (state.isGoingMpSession === true) {
      armJoinWatchdog(JOIN_WATCHDOG_MS)
      if (state.totalServerMods > 0 && state.syncedMods >= 0) {
        const pct = Math.min(99, Math.round((state.syncedMods / state.totalServerMods) * 100))
        const modLabel = state.lastModName ? ` · ${state.lastModName}` : ""
        mpFeedback.value = {
          kind: "info",
          text: `A preparar mods do servidor (${state.syncedMods}/${state.totalServerMods} · ${pct}%)${modLabel}`,
          showLoginHint: false,
        }
      }
    }

    if (typeof state.available === "boolean") {
      beammp.value.available = state.available
    }
    if (typeof state.launcherConnected === "boolean") {
      beammp.value.launcherConnected = state.launcherConnected
    }
    if (typeof state.loggedIn === "boolean") {
      beammp.value.loggedIn = state.loggedIn
    }
  } catch (err) {
    // ignore transient bridge errors while polling join state
  } finally {
    joinPollInFlight = false
  }
}

function startJoinPoll() {
  if (joinPollTimer) return
  joinPollTimer = setInterval(() => {
    pollBeamMPJoinState()
  }, JOIN_POLL_MS)
}

function formatBeamMPError(msg, lower) {
  if (/\b(timeout|timed out|unreachable)\b/i.test(lower)) {
    return "Não foi possível alcançar o servidor (tempo esgotado). Verifica o IP, a porta e se o servidor está ativo."
  }
  if (/\b(refused|cannot|could not|unable)\b/i.test(lower)) {
    return "Não foi possível ligar ao servidor. Verifica o endereço IP/porta e se o servidor está online."
  }
  if (/\b(terminated|aborted|closed|disconnected|lost)\b/i.test(lower)) {
    return "A ligação ao servidor foi encerrada ou interrompida. Tenta novamente."
  }
  if (/\b(version|mismatch)\b/i.test(lower)) {
    return `Incompatibilidade de versão com o servidor (${msg}).`
  }
  if (/\bfull\b/i.test(lower)) {
    return "O servidor está cheio neste momento. Tenta novamente mais tarde."
  }
  if (/\bbanned\b/i.test(lower)) {
    return "Ligação recusada: acesso bloqueado neste servidor."
  }
  if (/\b(kick|kicked)\b/i.test(lower)) {
    return "Foste desconectado do servidor."
  }
  if (/\b(denied|rejected|wrong|invalid)\b/i.test(lower)) {
    return `Ligação recusada pelo servidor (${msg}).`
  }
  if (/\bnot found\b/i.test(lower)) {
    return "Servidor ou recursos não encontrados. Verifica o endereço e tenta novamente."
  }
  return `Erro na ligação ao servidor: ${msg}`
}

function onBeamMPLoadingInfo(payload) {
  if (isUnmounted) return
  const rawMsg = typeof payload === "string" ? payload : (payload?.message || "")
  const msg = String(rawMsg || "").trim()
  if (!msg) return

  if (joiningMp.value) {
    receivedLoadingInfoThisJoin = true
  }

  const lower = msg.toLowerCase()
  if (lower === "done") {
    clearJoinTimers()
    joiningMp.value = false
    cancellingMp.value = false
    mpFeedback.value = {
      kind: "success",
      text: "Recursos sincronizados — a carregar mapa...",
      showLoginHint: false,
    }
    return
  }

  const dlMatch = msg.match(/^Downloading Resource\s+(\d+\/\d+):\s*(.+?)\s*\((\d+(?:\.\d+)?)%\)(?:\s+at\s+(.+))?$/i)
  if (dlMatch) {
    const [, idx, modName, pctStr, speed] = dlMatch
    const pctNum = Number(pctStr)
    const pctText = Number.isFinite(pctNum) ? `${Math.round(pctNum)}%` : `${pctStr}%`
    const speedSuffix = speed ? ` · ${speed.trim()}` : ""
    joiningMp.value = true
    armJoinWatchdog(JOIN_WATCHDOG_MS)
    startJoinPoll()
    mpFeedback.value = {
      kind: "info",
      text: `A transferir recurso ${idx}: ${modName.trim()} (${pctText})${speedSuffix}`,
      showLoginHint: false,
    }
    return
  }

  if (lower.startsWith("downloading resource") && !/\b(error|failed|cancel|cancelled|canceled|aborted|timeout|timed out)\b/i.test(lower)) {
    joiningMp.value = true
    armJoinWatchdog(JOIN_WATCHDOG_MS)
    startJoinPoll()
    mpFeedback.value = {
      kind: "info",
      text: msg.replace(/^downloading resource/i, "A transferir recurso"),
      showLoginHint: false,
    }
    return
  }

  const isErrorOrCancel = /\b(error|failed|fail|not found|cancel|cancelled|canceled|denied|rejected|disconnected|lost|timeout|timed out|refused|kick|kicked|banned|full|invalid|mismatch|terminated|aborted|closed|unreachable|unable|cannot|could not|version|wrong)\b/i.test(lower)
  if (isErrorOrCancel) {
    if (!joiningMp.value && Date.now() < suppressCancelEchoUntil) {
      return
    }
    clearJoinTimers()
    joiningMp.value = false
    cancellingMp.value = false
    const isCancel = /\b(cancel|cancelled|canceled)\b/i.test(lower)
    mpFeedback.value = {
      kind: isCancel ? "warn" : "error",
      text: isCancel ? "Ligação cancelada." : formatBeamMPError(msg, lower),
      showLoginHint: !isCancel && beammp.value.available,
    }
    return
  }

  if (lower === "start") {
    const wasJoining = joiningMp.value
    joiningMp.value = true
    if (!wasJoining && !joinWatchdogTimer) {
      armJoinWatchdog(JOIN_WATCHDOG_MS)
    }
    startJoinPoll()
    mpFeedback.value = {
      kind: "info",
      text: "A iniciar ligação e verificação de recursos...",
      showLoginHint: false,
    }
    return
  }

  joiningMp.value = true
  let cleanText = msg
  let isMeaningfulProgress = false
  if (lower.startsWith("checking resources")) {
    cleanText = "A verificar recursos do servidor..."
    isMeaningfulProgress = true
  } else if (lower.startsWith("syncing")) {
    cleanText = "A sincronizar mods do servidor..."
    isMeaningfulProgress = true
  } else if (lower.startsWith("connecting")) {
    cleanText = "A ligar ao servidor..."
  } else if (lower.startsWith("loading")) {
    cleanText = msg.replace(/^loading/i, "A carregar")
    isMeaningfulProgress = true
  } else if (lower.startsWith("checking")) {
    cleanText = msg.replace(/^checking/i, "A verificar")
    isMeaningfulProgress = true
  } else if (lower.startsWith("downloading")) {
    cleanText = msg.replace(/^downloading/i, "A transferir")
    isMeaningfulProgress = true
  }

  if (isMeaningfulProgress || !joinWatchdogTimer) {
    armJoinWatchdog(JOIN_WATCHDOG_MS)
  }
  startJoinPoll()

  mpFeedback.value = {
    kind: "info",
    text: cleanText,
    showLoginHint: false,
  }
}

function onBeamMPDownloadSecurityPrompt() {
  try {
    if (typeof api?.engineLua === "function") {
      api.engineLua("if MPCoreNetwork and MPCoreNetwork.approveModDownload then MPCoreNetwork.approveModDownload() end")
    }
  } catch (err) {
    // ignore defensive mod download auto-approval errors
  }
}

function onBeamMPServerJoined() {
  clearJoinTimers()
  joiningMp.value = false
  cancellingMp.value = false
}

function onBeamMPLauncherConnectionLost() {
  beammp.value.launcherConnected = false
  clearJoinTimers()
  if (joiningMp.value) {
    joiningMp.value = false
    cancellingMp.value = false
    mpFeedback.value = {
      kind: "error",
      text: "Ligação ao BeamMP-Launcher perdida. Reinicia pelo Launcher NoHesi.",
      showLoginHint: false,
    }
  }
}

async function cancelMpJoin() {
  if (cancellingMp.value) return
  cancellingMp.value = true
  clearJoinTimers()
  suppressCancelEchoUntil = Date.now() + 2500
  try {
    await nohesiOs.cancelMultiplayerJoin()
  } catch (err) {
    // ignore cancel RPC errors and still reset local UI state cleanly
  } finally {
    clearJoinTimers()
    joiningMp.value = false
    connectingMp.value = false
    cancellingMp.value = false
    mpFeedback.value = {
      kind: "warn",
      text: "Ligação cancelada.",
      showLoginHint: false,
    }
  }
}

async function connectServer() {
  if (connectingMp.value || joiningMp.value) return

  const rawIp = serverIp.value.trim()
  if (!rawIp) {
    mpFeedback.value = {
      kind: "warn",
      text: "Introduz o endereço IP do servidor ou clica em 'Colar IP'.",
      showLoginHint: false,
    }
    return
  }

  let finalIp = rawIp
  let finalPort = parseInt(serverPort.value, 10) || 30814
  if (rawIp.includes(":")) {
    const parsed = extractAddressFromText(rawIp)
    if (parsed) {
      finalIp = parsed.ip
      serverIp.value = parsed.ip
      if (parsed.port) {
        finalPort = parseInt(parsed.port, 10) || 30814
        serverPort.value = String(finalPort)
      }
    }
  }

  setCEFTyping(false)
  clearJoinTimers()
  suppressCancelEchoUntil = 0
  connectingMp.value = true
  joiningMp.value = true
  cancellingMp.value = false
  receivedLoadingInfoThisJoin = false
  mpFeedback.value = {
    kind: "info",
    text: `A ligar a ${finalIp}:${finalPort}...`,
    showLoginHint: false,
  }

  armJoinWatchdog(JOIN_WATCHDOG_MS)
  startJoinPoll()

  try {
    const res = await nohesiOs.connectBeamMP(finalIp, finalPort, "NoHesi Server")
    if (!res?.ok) {
      clearJoinTimers()
      joiningMp.value = false
      mpFeedback.value = {
        kind: "error",
        text: res?.error || "Não foi possível ligar ao servidor BeamMP.",
        showLoginHint: beammp.value.available,
      }
    } else if (!receivedLoadingInfoThisJoin && joiningMp.value) {
      mpFeedback.value = {
        kind: "info",
        text: `Ligação iniciada para ${finalIp}:${finalPort} — a aguardar servidor e recursos...`,
        showLoginHint: false,
      }
    }
  } catch (err) {
    clearJoinTimers()
    joiningMp.value = false
    mpFeedback.value = {
      kind: "error",
      text: err?.message || "Erro ao comunicar com o módulo BeamMP.",
      showLoginHint: beammp.value.available,
    }
  } finally {
    connectingMp.value = false
  }
}

async function openBeamMP(target) {
  setCEFTyping(false)
  try {
    await nohesiOs.openBeamMPMenu(target)
  } catch (err) {
    mpFeedback.value = {
      kind: "warn",
      text: "Menu BeamMP indisponível — certifica-te de que o mod BeamMP está ativo.",
      showLoginHint: false,
    }
  }
}

async function launchSolo() {
  const lvl = selectedLevel.value
  if (!lvl || launchingSolo.value) return
  setCEFTyping(false)
  setSoloError("")
  launchingSolo.value = true
  try {
    const res = await nohesiOs.startSolo(
      lvl.levelName,
      selectedSpawn.value || "",
      selectedStarterCar.value || "etkc",
    )
    if (res?.ok === false) {
      setSoloError(res.error || "Não foi possível iniciar o mapa selecionado.")
    }
  } catch (err) {
    setSoloError(err?.message || "Erro ao iniciar o modo Solo.")
  } finally {
    launchingSolo.value = false
  }
}

async function openOptions() {
  setCEFTyping(false)
  try {
    await nohesiOs.openBeamngOptions()
  } catch (err) {
    // ignore
  }
}

async function openVanillaMenu() {
  setCEFTyping(false)
  try {
    await nohesiOs.openVanillaMenu()
  } catch (err) {
    // ignore
  }
}

async function handleQuitClick() {
  if (!confirmQuit.value) {
    confirmQuit.value = true
    if (quitResetTimer) clearTimeout(quitResetTimer)
    quitResetTimer = setTimeout(() => {
      confirmQuit.value = false
      quitResetTimer = null
    }, 3500)
    return
  }

  setCEFTyping(false)
  try {
    await nohesiOs.quitGame()
  } catch (err) {
    // ignore
  }
}

async function loadBeamMPStatus() {
  try {
    const mpStatus = await nohesiOs.getBeamMPStatus().catch(() => null)
    if (mpStatus && typeof mpStatus === "object") {
      beammp.value = {
        available: !!mpStatus.available,
        launcherConnected: !!mpStatus.launcherConnected,
        loggedIn: !!mpStatus.loggedIn,
        lastIp: mpStatus.lastIp || "127.0.0.1",
        lastPort: mpStatus.lastPort || 30814,
      }
      if (!userEditedServer) {
        serverIp.value = String(beammp.value.lastIp || "127.0.0.1")
        serverPort.value = String(beammp.value.lastPort || 30814)
      }

      if (beammp.value.launcherConnected && !userSwitchedSection) {
        activeSection.value = "online"
      }
    }
  } catch (err) {
    // ignore BeamMP status fetch failure
  }
}

async function loadLevelCatalog() {
  loadingLevels.value = true
  try {
    const levelList = await nohesiOs.getLevelCatalog().catch(() => [])

    const normalizedLevels = toLuaArray(levelList).map(lvl => ({
      ...lvl,
      spawnPoints: toLuaArray(lvl?.spawnPoints),
    }))

    levels.value = normalizedLevels.sort((a, b) => {
      const pa = Number(a?.priority ?? 50)
      const pb = Number(b?.priority ?? 50)
      if (pa !== pb) return pa - pb
      return String(a?.title || "").localeCompare(String(b?.title || ""))
    })

    const first = featuredLevels.value[0] || levels.value[0]
    if (first) selectLevel(first)
  } catch (err) {
    levels.value = []
  } finally {
    loadingLevels.value = false
  }
}

function loadInitialData() {
  loadBeamMPStatus()
  loadLevelCatalog()
}

function onKeyDown(event) {
  if (event.key !== "Escape") return
  const target = event.target
  const tag = String(target?.tagName || "").toUpperCase()
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
    target?.blur?.()
    setCEFTyping(false)
    return
  }

  event.preventDefault()

  if (joiningMp.value) {
    cancelMpJoin()
    return
  }

  if (spawnMenuOpen.value) {
    spawnMenuOpen.value = false
    return
  }

  if (showAllMaps.value) {
    closeMapPicker()
    return
  }

  if (confirmQuit.value) {
    confirmQuit.value = false
    if (quitResetTimer) {
      clearTimeout(quitResetTimer)
      quitResetTimer = null
    }
    return
  }

  if ((!joiningMp.value && mpFeedback.value.text) || soloError.value) {
    if (!joiningMp.value) {
      mpFeedback.value = { kind: "info", text: "", showLoginHint: false }
    }
    setSoloError("")
    return
  }

  setCEFTyping(false)
  nohesiOs.closeHub().catch(() => {})
}

onMounted(() => {
  mainBg?.value?.pause?.()
  window.addEventListener("keydown", onKeyDown)
  window.addEventListener("resize", onWindowResize)
  events?.on?.("LoadingInfo", onBeamMPLoadingInfo)
  events?.on?.("onBeamMPDownloadSecurityPrompt", onBeamMPDownloadSecurityPrompt)
  events?.on?.("onBeamMPServerJoined", onBeamMPServerJoined)
  events?.on?.("onBeamMPLauncherConnectionLost", onBeamMPLauncherConnectionLost)
  nextTick(() => {
    updateNavPill(false)
    scheduleNavPill(false)
  })
  loadInitialData()
})

onUnmounted(() => {
  isUnmounted = true
  clearJoinTimers()
  mainBg?.value?.play?.()
  window.removeEventListener("keydown", onKeyDown)
  window.removeEventListener("resize", onWindowResize)
  if (navPillRaf !== null) {
    cancelAnimationFrame(navPillRaf)
    navPillRaf = null
  }
  events?.off?.("LoadingInfo", onBeamMPLoadingInfo)
  events?.off?.("onBeamMPDownloadSecurityPrompt", onBeamMPDownloadSecurityPrompt)
  events?.off?.("onBeamMPServerJoined", onBeamMPServerJoined)
  events?.off?.("onBeamMPLauncherConnectionLost", onBeamMPLauncherConnectionLost)
  setCEFTyping(false)
  if (quitResetTimer) {
    clearTimeout(quitResetTimer)
    quitResetTimer = null
  }
  if (soloErrorTimer) {
    clearTimeout(soloErrorTimer)
    soloErrorTimer = null
  }
})
</script>

<style scoped>
.nh-main-root {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  z-index: 50;
  pointer-events: all;
  box-sizing: border-box;
  overflow: hidden;
  background-color: #090b0e;
  color: #f4f6f8;
  font-family: "Inter", "Segoe UI", Roboto, Arial, sans-serif;
  user-select: none;
}

.nh-main-root *,
.nh-main-root *::before,
.nh-main-root *::after {
  box-sizing: border-box;
}

/* Full-Bleed Static Background + Directional Carbon Gradient */
.nh-bg-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  background-color: #090b0e;
}

.nh-bg-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
}

.nh-bg-scrim {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(9, 11, 14, 0.36) 0%, rgba(9, 11, 14, 0) 24%, rgba(9, 11, 14, 0) 76%, rgba(9, 11, 14, 0.65) 100%),
    linear-gradient(90deg, #090b0e 0%, rgba(9, 11, 14, 0.88) 32%, rgba(9, 11, 14, 0.42) 68%, rgba(9, 11, 14, 0.68) 100%);
}

/* Centered Ultrawide-Balanced Container */
.nh-layout {
  position: relative;
  z-index: 2;
  max-width: 1440px;
  width: 100%;
  height: 100%;
  margin: 0 auto;
  padding: 48px 56px;
  display: flex;
  justify-content: space-between;
  align-items: stretch;
  gap: 48px;
}

/* Left Editorial Navigation Rail */
.nh-rail {
  width: 280px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 8px 0;
}

.nh-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  animation: nh-nav-enter 200ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}

.nh-brand-bar {
  width: 2px;
  height: 36px;
  background-color: #e11d48;
  flex-shrink: 0;
}

.nh-brand-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-wordmark {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.24em;
  color: #f4f6f8;
}

.nh-edition {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.2em;
  color: #64748b;
  text-transform: uppercase;
}

/* Editorial Nav Stack */
.nh-nav {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-nav-pill {
  position: absolute;
  left: 0;
  top: 0;
  width: 3px;
  height: 24px;
  border-radius: 999px;
  background-color: #e11d48;
  pointer-events: none;
  z-index: 2;
  opacity: 0;
  will-change: transform;
}

.nh-nav-pill.is-visible {
  opacity: 1;
}

.nh-nav-pill.is-animated {
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease;
}

@keyframes nh-nav-enter {
  from {
    opacity: 0;
    transform: translate3d(-8px, 0, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.nh-nav-item {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px 13px 18px;
  margin: 0;
  border: 0;
  border-radius: 6px;
  background-color: transparent;
  color: #94a3b8;
  font-family: inherit;
  font-size: 17px;
  font-weight: 500;
  letter-spacing: 0.01em;
  text-align: left;
  cursor: pointer;
  animation: nh-nav-enter 220ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--nav-idx, 0) * 35ms) backwards;
  transition: background-color 140ms ease, color 140ms ease, transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-nav-item:hover {
  color: #f4f6f8;
  background-color: rgba(255, 255, 255, 0.04);
  transform: translate3d(3px, 0, 0);
}

.nh-nav-item:active {
  transform: translate3d(1px, 0, 0) scale(0.985);
}

.nh-nav-item:focus-visible {
  outline: 1px solid rgba(255, 255, 255, 0.45);
  outline-offset: 2px;
}

.nh-nav-label {
  transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-nav-primary.is-active {
  background-color: rgba(255, 255, 255, 0.055);
  color: #ffffff;
  font-weight: 600;
  transform: translate3d(0, 0, 0);
}

.nh-nav-primary.is-active:hover {
  transform: translate3d(0, 0, 0);
}

.nh-nav-primary.is-active:hover .nh-nav-label {
  transform: translate3d(3px, 0, 0);
}

.nh-nav-secondary {
  font-size: 15px;
  font-weight: 400;
  padding: 11px 16px 11px 18px;
  color: #94a3b8;
}

.nh-nav-chevron {
  opacity: 0.35;
  flex-shrink: 0;
  transition: opacity 140ms ease, transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-nav-secondary:hover .nh-nav-chevron {
  opacity: 0.85;
  transform: translate3d(3px, 0, 0);
}

.nh-mp-dot {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #64748b;
  flex-shrink: 0;
  transition: background-color 140ms ease;
}

.nh-mp-dot.is-online {
  background-color: #10b981;
}

.nh-nav-divider {
  height: 1px;
  background-color: rgba(255, 255, 255, 0.08);
  margin: 14px 0;
}

/* Rail Bottom Actions */
.nh-rail-foot {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  animation: nh-nav-enter 220ms cubic-bezier(0.22, 1, 0.36, 1) 175ms backwards;
}

.nh-quit-btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  width: fit-content;
  padding: 8px 12px 8px 4px;
  border: 0;
  border-radius: 6px;
  background-color: transparent;
  color: #94a3b8;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease, transform 110ms ease;
}

.nh-quit-btn:hover {
  color: #f4f6f8;
}

.nh-quit-btn:active {
  transform: scale(0.97);
}

.nh-quit-btn.is-confirming {
  padding-left: 10px;
  background-color: rgba(225, 29, 72, 0.14);
  color: #fda4af;
}

.nh-rail-hint {
  margin: 0;
  font-size: 11px;
  letter-spacing: 0.06em;
  color: #64748b;
}

.nh-gp-prompt-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 6px;
  background-color: rgba(15, 19, 27, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.09);
}

.nh-gp-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 600;
  color: #94a3b8;
  white-space: nowrap;
}

.nh-gp-chip kbd {
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: #19202e;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #f4f6f8;
}

.nh-main-root :deep(.nh-gp-focus) {
  outline: 2px solid #e11d48;
  outline-offset: 2px;
}

/* Right Focused Stage */
.nh-stage {
  width: min(640px, 100%);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
}

.nh-panel {
  width: 100%;
  max-height: 100%;
  overflow-y: auto;
  background-color: rgba(13, 16, 22, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 10px;
  padding: 28px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* Smooth GPU Panel Transition between Online & Solo */
.nh-panel-glide-enter-active {
  transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-panel-glide-leave-active {
  transition: opacity 110ms ease-in, transform 110ms ease-in;
}

.nh-panel-glide-enter-from {
  opacity: 0;
  transform: translate3d(0, 8px, 0) scale(0.992);
}

.nh-panel-glide-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0) scale(0.994);
}

.nh-panel::-webkit-scrollbar,
.nh-picker-list::-webkit-scrollbar {
  width: 5px;
}

.nh-panel::-webkit-scrollbar-track,
.nh-picker-list::-webkit-scrollbar-track {
  background: transparent;
}

.nh-panel::-webkit-scrollbar-thumb,
.nh-picker-list::-webkit-scrollbar-thumb {
  background-color: rgba(255, 255, 255, 0.14);
  border-radius: 3px;
}

.nh-panel-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.nh-panel-title-wrap {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.nh-micro-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #64748b;
}

.nh-panel-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
  color: #f4f6f8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-text-link {
  flex-shrink: 0;
  padding: 5px 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  background-color: #0f1218;
  color: #94a3b8;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-text-link:hover {
  border-color: rgba(255, 255, 255, 0.24);
  background-color: #151a22;
  color: #f4f6f8;
}

.nh-text-link:active {
  transform: scale(0.97);
}

/* Solo Hero Preview */
.nh-hero-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 7px;
  overflow: hidden;
  background-color: #0f1218;
  border: 1px solid rgba(255, 255, 255, 0.08);
  contain: layout style paint;
}

.nh-hero-skeleton {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.nh-skeleton-text {
  font-size: 13px;
  color: #64748b;
  text-align: center;
}

.nh-hero-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.nh-hero-caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 28px 14px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: linear-gradient(180deg, rgba(9, 11, 14, 0) 0%, rgba(9, 11, 14, 0.88) 100%);
}

.nh-hero-spawns {
  font-size: 12px;
  font-weight: 500;
  color: #cbd5e1;
}

.nh-hero-active-spawn {
  font-size: 11px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 4-Map Horizontal Switcher Strip */
.nh-map-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.nh-strip-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  overflow: hidden;
  background-color: #0f1218;
  color: #94a3b8;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  contain: layout style paint;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-strip-card:hover {
  border-color: rgba(255, 255, 255, 0.28);
  color: #f4f6f8;
  transform: translate3d(0, -2px, 0);
}

.nh-strip-card:active {
  transform: translate3d(0, 0, 0) scale(0.98);
}

.nh-strip-card.is-selected {
  border-color: #ffffff;
  background-color: #151a22;
  color: #ffffff;
}

.nh-strip-thumb {
  width: 100%;
  aspect-ratio: 16 / 9;
  background-color: #090b0e;
  overflow: hidden;
}

.nh-strip-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-strip-card:hover .nh-strip-thumb img {
  transform: scale(1.04);
}

.nh-strip-title {
  padding: 6px 8px;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Inline Searchable Map Picker */
.nh-picker-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nh-search-row {
  position: relative;
  display: flex;
  align-items: center;
}

.nh-search-icon {
  position: absolute;
  left: 12px;
  color: #64748b;
  pointer-events: none;
}

.nh-search-input {
  width: 100%;
  height: 40px;
  padding: 0 72px 0 36px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  background-color: #0f1218;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 13px;
  outline: none;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.nh-search-input::placeholder {
  color: #64748b;
}

.nh-search-input:focus {
  border-color: rgba(255, 255, 255, 0.36);
  background-color: #151a22;
}

.nh-search-clear {
  position: absolute;
  right: 8px;
  padding: 4px 8px;
  border: 0;
  border-radius: 4px;
  background-color: transparent;
  color: #94a3b8;
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: color 140ms ease;
}

.nh-search-clear:hover {
  color: #f4f6f8;
}

.nh-empty-box {
  padding: 36px 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  background-color: #0f1218;
  color: #64748b;
  font-size: 13px;
  text-align: center;
}

.nh-picker-list {
  max-height: 290px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-right: 2px;
}

.nh-picker-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 7px 10px 7px 7px;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 6px;
  background-color: #0f1218;
  color: #f4f6f8;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  contain: layout style paint;
  transition: border-color 140ms ease, background-color 140ms ease, transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-picker-row:hover {
  border-color: rgba(255, 255, 255, 0.24);
  background-color: #151a22;
  transform: translate3d(0, -2px, 0);
}

.nh-picker-row:active {
  transform: translate3d(0, 0, 0) scale(0.99);
}

.nh-picker-row.is-selected {
  border-color: #ffffff;
  background-color: #151a22;
}

.nh-picker-thumb {
  width: 68px;
  height: 38px;
  border-radius: 4px;
  overflow: hidden;
  background-color: #090b0e;
  flex-shrink: 0;
}

.nh-picker-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.nh-picker-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-picker-name {
  font-size: 13px;
  font-weight: 500;
  color: #f4f6f8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-picker-meta {
  font-size: 11px;
  color: #64748b;
}

.nh-picker-check {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #ffffff;
  flex-shrink: 0;
}

/* Solo Configuration Rows */
.nh-config-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.nh-field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nh-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-field-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: #64748b;
}

.nh-field-counter {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
}

.nh-spawn-control {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}

.nh-spawn-step {
  width: 38px;
  height: 40px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 6px;
  background-color: #0f1218;
  color: #cbd5e1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-spawn-step:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.28);
  background-color: #151a22;
  color: #ffffff;
}

.nh-spawn-step:active:not(:disabled) {
  transform: scale(0.96);
}

.nh-spawn-step:disabled {
  opacity: 0.35;
  cursor: default;
}

.nh-dropdown-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
}

.nh-dropdown-trigger {
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 6px;
  background-color: #0f1218;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  outline: none;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.nh-dropdown-trigger:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.26);
  background-color: #141821;
}

.nh-dropdown-trigger.is-open {
  border-color: rgba(255, 255, 255, 0.52);
  background-color: #151a22;
}

.nh-dropdown-trigger:disabled {
  color: #64748b;
  cursor: default;
}

.nh-dropdown-value {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-dropdown-chevron {
  color: #94a3b8;
  flex-shrink: 0;
  transition: transform 140ms ease, color 140ms ease;
}

.nh-dropdown-chevron.is-open {
  transform: rotate(180deg);
  color: #ffffff;
}

.nh-dropdown-menu {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 6px);
  max-height: 232px;
  overflow-y: auto;
  padding: 5px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 6px;
  background-color: #0d1016;
  display: flex;
  flex-direction: column;
  gap: 3px;
  z-index: 60;
}

.nh-drop-pop-enter-active {
  transition: opacity 130ms cubic-bezier(0.22, 1, 0.36, 1), transform 130ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-drop-pop-leave-active {
  transition: opacity 100ms ease-in, transform 100ms ease-in;
}

.nh-drop-pop-enter-from,
.nh-drop-pop-leave-to {
  opacity: 0;
  transform: translate3d(0, 6px, 0) scale(0.98);
}

.nh-dropdown-option {
  width: 100%;
  min-height: 36px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 5px;
  background-color: transparent;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}

.nh-dropdown-option:hover {
  background-color: #161b24;
  border-color: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.nh-dropdown-option.is-selected {
  background-color: #1a202c;
  border-color: rgba(255, 255, 255, 0.32);
  color: #ffffff;
}

.nh-dropdown-opt-idx {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.nh-dropdown-option.is-selected .nh-dropdown-opt-idx {
  color: #e11d48;
}

.nh-dropdown-opt-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-dropdown-opt-check {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #ffffff;
  flex-shrink: 0;
}

.nh-car-pills {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
}

.nh-car-pill {
  height: 36px;
  padding: 0 6px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  background-color: #0f1218;
  color: #94a3b8;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-car-pill:hover {
  border-color: rgba(255, 255, 255, 0.24);
  background-color: #151a22;
  color: #f4f6f8;
}

.nh-car-pill:active {
  transform: scale(0.97);
}

.nh-car-pill.is-active {
  border-color: #ffffff;
  background-color: #ffffff;
  color: #090b0e;
  font-weight: 700;
}

/* Online / BeamMP Panel Controls */
.nh-status-tag {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  background-color: #0f1218;
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
  flex-shrink: 0;
}

.nh-status-dot {
  position: relative;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #64748b;
  flex-shrink: 0;
}

.nh-status-tag.is-ready {
  color: #f4f6f8;
}

.nh-status-tag.is-ready .nh-status-dot {
  background-color: #10b981;
}

.nh-status-tag.is-warn .nh-status-dot {
  background-color: #f59e0b;
}

.nh-online-desc {
  margin: -4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: #94a3b8;
}

.nh-ip-row {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.nh-input-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nh-input-ip {
  flex: 1;
  min-width: 0;
}

.nh-input-port {
  width: 108px;
  flex-shrink: 0;
}

.nh-input {
  width: 100%;
  height: 42px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  background-color: #0f1218;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 14px;
  outline: none;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.nh-input::placeholder {
  color: #64748b;
}

.nh-input:focus {
  border-color: rgba(255, 255, 255, 0.42);
  background-color: #151a22;
}

.nh-input-mono,
.nh-mono {
  font-family: "Cascadia Mono", "Consolas", ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
}

.nh-paste-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}

.nh-label-spacer {
  visibility: hidden;
}

.nh-paste-btn {
  height: 42px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  background-color: #151a22;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-paste-btn:hover {
  border-color: rgba(255, 255, 255, 0.28);
  background-color: #1c222d;
}

.nh-paste-btn:active {
  transform: scale(0.97);
}

/* Inline Feedback Banner */
.nh-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left-width: 2px;
  background-color: #0f1218;
  font-size: 12.5px;
  line-height: 1.4;
  color: #cbd5e1;
}

.nh-banner-info {
  border-left-color: #94a3b8;
}

.nh-banner-success {
  border-left-color: #10b981;
  color: #d1fae5;
}

.nh-banner-warn {
  border-left-color: #f59e0b;
  color: #fde68a;
}

.nh-banner-error {
  border-left-color: #e11d48;
  background-color: rgba(225, 29, 72, 0.09);
  color: #fecdd3;
}

.nh-banner-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.nh-banner-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-banner-action {
  flex-shrink: 0;
  padding: 4px 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 4px;
  background-color: transparent;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.nh-banner-action:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.32);
  background-color: rgba(255, 255, 255, 0.06);
}

.nh-banner-action:disabled {
  opacity: 0.5;
  cursor: default;
}

.nh-banner-cancel {
  border-color: rgba(225, 29, 72, 0.45);
  background-color: rgba(225, 29, 72, 0.12);
  color: #fecdd3;
}

.nh-banner-cancel:hover:not(:disabled) {
  border-color: rgba(225, 29, 72, 0.78);
  background-color: rgba(225, 29, 72, 0.24);
  color: #ffffff;
}

/* Primary Pure White CTA */
.nh-cta {
  width: 100%;
  min-height: 50px;
  padding: 12px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 1px solid #ffffff;
  border-radius: 7px;
  background-color: #ffffff;
  color: #090b0e;
  font-family: inherit;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease, transform 140ms ease;
}

.nh-cta:hover:not(:disabled) {
  background-color: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-cta:active:not(:disabled) {
  transform: scale(0.98);
}

.nh-cta:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.nh-cta-main {
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.nh-cta-meta {
  font-size: 12px;
  font-weight: 600;
  color: #334155;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Online Secondary 2-Button Row */
.nh-secondary-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.nh-sub-btn {
  height: 42px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  background-color: #0f1218;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-sub-btn:hover {
  border-color: rgba(255, 255, 255, 0.24);
  background-color: #151a22;
  color: #f4f6f8;
}

.nh-sub-btn:active {
  transform: scale(0.98);
}

/* Compact Viewport Safety (1080p / 720p) */
@media (max-height: 820px) {
  .nh-layout {
    padding: 28px 40px;
    gap: 32px;
  }

  .nh-panel {
    padding: 22px;
    gap: 14px;
  }

  .nh-hero-frame {
    aspect-ratio: 21 / 10;
  }
}

@media (max-width: 1040px) {
  .nh-layout {
    padding: 28px 28px;
    gap: 28px;
  }

  .nh-rail {
    width: 232px;
  }

  .nh-car-pills {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
