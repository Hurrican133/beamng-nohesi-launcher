<template>
  <div class="nh-main-root">
    <!-- Ambient Night Highway Background -->
    <div class="nh-bg-layer" aria-hidden="true">
      <div class="nh-glow nh-glow-cyan" />
      <div class="nh-glow nh-glow-violet" />
      <div class="nh-glow nh-glow-crimson" />
      <div class="nh-grid-floor" />
    </div>

    <div class="nh-shell">
      <!-- Top Header -->
      <header class="nh-header">
        <div class="nh-brand-wrap">
          <div class="nh-logo-mark">
            <span class="nh-logo-bar" />
            <h1 class="nh-title">NOHESI <span>OS</span></h1>
          </div>
          <span class="nh-subtitle-badge">BEAMNG NIGHT HIGHWAY · v3.0</span>
        </div>

        <div class="nh-header-right">
          <div class="nh-status-pill" :class="beammpPillClass">
            <span class="nh-status-dot" />
            <span>{{ beammpStatusLabel }}</span>
          </div>
        </div>
      </header>

      <!-- Main 2-Column Stage -->
      <main class="nh-stage">
        <!-- LEFT COLUMN: Multiplayer BeamMP 1-Clique -->
        <section class="nh-card nh-card-mp">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker nh-kicker-cyan">MULTIPLAYER · BEAMMP 1-CLIQUE</span>
              <h2 class="nh-card-title">Entrar com Amigos</h2>
            </div>
            <button
              type="button"
              class="nh-chip-btn"
              title="Ler IP:Porta da área de transferência"
              @click="pasteFromClipboard"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>Colar IP</span>
            </button>
          </div>

          <p class="nh-card-desc">
            Cola um convite do Discord ou WhatsApp e entra diretamente na autoestrada com tráfego sincronizado.
          </p>

          <div class="nh-form-grid">
            <label class="nh-field nh-field-ip">
              <span>ENDEREÇO IP / DOMÍNIO</span>
              <input
                v-model.trim="serverIp"
                type="text"
                placeholder="ex: 127.0.0.1 ou play.nohesi.pt"
                autocomplete="off"
                spellcheck="false"
                @focus="setCEFTyping(true)"
                @blur="setCEFTyping(false)"
                @paste="onIpPaste"
                @keydown.enter="connectServer"
              />
            </label>
            <label class="nh-field nh-field-port">
              <span>PORTA</span>
              <input
                v-model.trim="serverPort"
                type="text"
                inputmode="numeric"
                placeholder="30814"
                maxlength="5"
                @focus="setCEFTyping(true)"
                @blur="setCEFTyping(false)"
                @keydown.enter="connectServer"
              />
            </label>
          </div>

          <!-- Inline feedback for clipboard / BeamMP connection -->
          <div v-if="mpFeedback.text" class="nh-alert" :class="'nh-alert-' + mpFeedback.kind">
            <span>{{ mpFeedback.text }}</span>
            <button
              v-if="mpFeedback.showLoginHint"
              type="button"
              class="nh-alert-link"
              @click="openBeamMP('menu.beammp.login')"
            >
              Abrir Login BeamMP →
            </button>
          </div>

          <!-- Giant Glowing Cyan CTA -->
          <button
            type="button"
            class="nh-cta nh-cta-cyan"
            :disabled="connectingMp"
            @click="connectServer"
          >
            <span class="nh-cta-label">
              {{ connectingMp ? "A LIGAR AO SERVIDOR..." : "ENTRAR NO SERVIDOR" }}
            </span>
            <span class="nh-cta-sub">{{ displayAddress }}</span>
          </button>

          <!-- Secondary BeamMP Actions -->
          <div class="nh-secondary-stack">
            <button
              type="button"
              class="nh-ghost-btn"
              @click="openBeamMP('menu.beammp.servers')"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>Lista de Servidores BeamMP</span>
            </button>

            <button
              type="button"
              class="nh-ghost-btn"
              @click="openBeamMP('menu.beammp.login')"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>Login / Conta BeamMP</span>
            </button>
          </div>

          <div class="nh-mp-tip">
            <span class="nh-keycap">F9</span>
            <span>Abre o <strong>NoHesi OS</strong> em qualquer altura dentro do jogo (Garagem, Tráfego, Ambiente e Ranking).</span>
          </div>
        </section>

        <!-- RIGHT COLUMN: Jogar Solo (Autoestradas NoHesi) -->
        <section class="nh-card nh-card-solo">
          <div class="nh-card-head">
            <div>
              <span class="nh-kicker nh-kicker-violet">JOGAR SOLO · AUTOESTRADAS NOHESI</span>
              <h2 class="nh-card-title">Escolhe o Mapa e Arranca</h2>
            </div>

            <button
              type="button"
              class="nh-chip-btn"
              :class="{ 'is-active': showAllMaps }"
              @click="showAllMaps = !showAllMaps"
            >
              <span>{{ showAllMaps ? "Só Autoestradas" : "Ver todos os mapas" }}</span>
              <span class="nh-count-pill">{{ levels.length }}</span>
            </button>
          </div>

          <!-- Maps Thumbnail Grid -->
          <div v-if="loadingLevels" class="nh-empty-state">
            A carregar catálogo de mapas...
          </div>

          <div v-else-if="visibleLevels.length === 0" class="nh-empty-state">
            Nenhum mapa encontrado. Clica em "Ver todos os mapas" ou abre o Menu Original.
          </div>

          <div v-else class="nh-map-grid">
            <button
              v-for="lvl in visibleLevels"
              :key="lvl.levelName"
              type="button"
              class="nh-map-card"
              :class="{
                'is-selected': selectedLevelName === lvl.levelName,
                'is-shutoko': lvl.isShutoko,
              }"
              @click="selectLevel(lvl)"
            >
              <div class="nh-map-thumb">
                <img
                  :src="lvl.preview || FALLBACK_IMG"
                  :alt="lvl.title"
                  loading="lazy"
                  @error="onImgError"
                />
                <div class="nh-map-overlay" />
                <div class="nh-map-badges">
                  <span v-if="lvl.isShutoko" class="nh-badge nh-badge-violet">SHUTOKO C1</span>
                  <span v-else-if="lvl.isHighway" class="nh-badge nh-badge-cyan">AUTOESTRADA</span>
                </div>
              </div>
              <div class="nh-map-info">
                <strong class="nh-map-title">{{ lvl.title }}</strong>
                <span class="nh-map-meta">
                  {{ (lvl.spawnPoints?.length || 0) > 0 ? `${lvl.spawnPoints.length} spawns` : "Spawn padrão" }}
                </span>
              </div>
            </button>
          </div>

          <!-- Solo Launch Dock: Spawn + Starter Car + CTA -->
          <div class="nh-solo-dock">
            <div class="nh-dock-selectors">
              <!-- Spawn Points -->
              <div class="nh-selector-block">
                <span class="nh-selector-label">PONTO DE SPAWN</span>
                <div v-if="currentSpawns.length > 0 && currentSpawns.length <= 5" class="nh-pill-row">
                  <button
                    v-for="sp in currentSpawns"
                    :key="sp.objectname"
                    type="button"
                    class="nh-sel-pill"
                    :class="{ 'is-selected': selectedSpawn === sp.objectname }"
                    @click="selectedSpawn = sp.objectname"
                  >
                    {{ sp.title || sp.objectname }}
                  </button>
                </div>
                <select
                  v-else-if="currentSpawns.length > 5"
                  v-model="selectedSpawn"
                  class="nh-select"
                >
                  <option
                    v-for="sp in currentSpawns"
                    :key="sp.objectname"
                    :value="sp.objectname"
                  >
                    {{ sp.title || sp.objectname }}
                  </option>
                </select>
                <div v-else class="nh-pill-row">
                  <span class="nh-sel-pill is-selected">Spawn Padrão do Mapa</span>
                </div>
              </div>

              <!-- Starter Car -->
              <div class="nh-selector-block">
                <span class="nh-selector-label">CARRO INICIAL</span>
                <div class="nh-pill-row">
                  <button
                    v-for="car in STARTER_CARS"
                    :key="car.key"
                    type="button"
                    class="nh-sel-pill"
                    :class="{ 'is-selected-violet': selectedStarterCar === car.key }"
                    @click="selectedStarterCar = car.key"
                  >
                    {{ car.label }}
                  </button>
                </div>
              </div>
            </div>

            <div v-if="soloError" class="nh-alert nh-alert-error">
              <span>{{ soloError }}</span>
            </div>

            <button
              type="button"
              class="nh-cta nh-cta-violet"
              :disabled="!selectedLevel || launchingSolo"
              @click="launchSolo"
            >
              <span class="nh-cta-label">
                {{ launchingSolo ? "A CARREGAR AUTOESTRADA..." : "CONDUZIR AGORA" }}
              </span>
              <span v-if="selectedLevel" class="nh-cta-sub">
                {{ selectedLevel.title }} · {{ selectedStarterLabel }}
              </span>
            </button>
          </div>
        </section>
      </main>

      <!-- Clean Footer Bar -->
      <footer class="nh-footer">
        <div class="nh-footer-left">
          <button type="button" class="nh-foot-btn" @click="openOptions">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Opções do BeamNG</span>
          </button>

          <button type="button" class="nh-foot-btn nh-foot-btn-escape" @click="openVanillaMenu">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>Menu Original do BeamNG</span>
          </button>
        </div>

        <div class="nh-footer-right">
          <button
            type="button"
            class="nh-foot-btn nh-foot-btn-danger"
            :class="{ 'is-confirming': confirmQuit }"
            @click="handleQuitClick"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
              <line x1="12" y1="2" x2="12" y2="12" />
            </svg>
            <span>{{ confirmQuit ? "Confirmar Saída?" : "Sair do Jogo" }}</span>
          </button>
        </div>
      </footer>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue"
import { nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

const FALLBACK_IMG = "/ui/images/appDefault.png"

const STARTER_CARS = [
  { key: "etkc", label: "ETK K-Series" },
  { key: "scintilla", label: "Scintilla" },
  { key: "bx", label: "BX-Series" },
  { key: "sunburst2", label: "Sunburst" },
  { key: "bastion", label: "Bastion" },
  { key: "etk800", label: "ETK 800" },
]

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
const connectingMp = ref(false)
const mpFeedback = ref({ kind: "info", text: "", showLoginHint: false })

// Solo state
const levels = ref([])
const loadingLevels = ref(true)
const showAllMaps = ref(false)
const selectedLevelName = ref("")
const selectedSpawn = ref("")
const selectedStarterCar = ref("etkc")
const launchingSolo = ref(false)
const soloError = ref("")
let soloErrorTimer = null

// Quit 2-click safety
const confirmQuit = ref(false)
let quitResetTimer = null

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
  if (!beammp.value.available) return "Modo Solo"
  if (!beammp.value.launcherConnected) return "BeamMP: Launcher Offline"
  if (!beammp.value.loggedIn) return "BeamMP: Login Pendente"
  return "BeamMP Pronto"
})

const beammpPillClass = computed(() => {
  if (beammp.value.available && beammp.value.launcherConnected && beammp.value.loggedIn) {
    return "is-ready"
  }
  if (beammp.value.available) {
    return "is-warn"
  }
  return "is-solo"
})

const displayAddress = computed(() => {
  const ip = serverIp.value || "127.0.0.1"
  const port = serverPort.value || "30814"
  return `${ip}:${port}`
})

const visibleLevels = computed(() => {
  if (showAllMaps.value) return levels.value
  const highways = levels.value.filter(l => l.isHighway || l.isShutoko)
  return highways.length > 0 ? highways : levels.value
})

const selectedLevel = computed(() => {
  return levels.value.find(l => l.levelName === selectedLevelName.value) || visibleLevels.value[0] || null
})

const currentSpawns = computed(() => {
  return toLuaArray(selectedLevel.value?.spawnPoints)
})

const selectedStarterLabel = computed(() => {
  const found = STARTER_CARS.find(c => c.key === selectedStarterCar.value)
  return found ? found.label : selectedStarterCar.value
})

function onImgError(event) {
  const img = event?.currentTarget
  if (!img) return
  img.onerror = null
  img.src = FALLBACK_IMG
}

function pickBestDefaultSpawn(lvl) {
  const spawns = toLuaArray(lvl?.spawnPoints)
  if (spawns.length === 0) return ""
  const preferred = spawns.find(sp => {
    const label = `${sp.objectname || ""} ${sp.title || ""}`.toLowerCase()
    return /tatsumi|shibaura|daikoku|highway|autoestrada|autostrada|c1/.test(label)
  })
  return (preferred || spawns[0]).objectname || ""
}

function selectLevel(lvl) {
  if (!lvl) return
  selectedLevelName.value = lvl.levelName
  selectedSpawn.value = pickBestDefaultSpawn(lvl)
  setSoloError("")
}

function extractAddressFromText(rawText) {
  const text = String(rawText || "").trim()
  if (!text) return null

  // Match IPv4:Port anywhere inside invite text (Discord/WhatsApp/etc.)
  const ipv4Port = text.match(/\b((?:\d{1,3}\.){3}\d{1,3})\s*:\s*(\d{2,5})\b/)
  if (ipv4Port) {
    return { ip: ipv4Port[1], port: ipv4Port[2] }
  }

  // Match domain.tld:Port
  const hostPort = text.match(/\b([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)\s*:\s*(\d{2,5})\b/)
  if (hostPort) {
    return { ip: hostPort[1], port: hostPort[2] }
  }

  // Match standalone IPv4
  const ipv4Only = text.match(/\b((?:\d{1,3}\.){3}\d{1,3})\b/)
  if (ipv4Only) {
    return { ip: ipv4Only[1], port: null }
  }

  // Match bare hostname:port like localhost:30814
  const localPort = text.match(/\b(localhost)\s*:\s*(\d{2,5})\b/i)
  if (localPort) {
    return { ip: localPort[1], port: localPort[2] }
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

async function connectServer() {
  const rawIp = serverIp.value.trim()
  if (!rawIp) {
    mpFeedback.value = {
      kind: "warn",
      text: "Introduz o endereço IP do servidor ou clica em 'Colar IP'.",
      showLoginHint: false,
    }
    return
  }

  // Handle user typing ip:port directly into IP input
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
  connectingMp.value = true
  mpFeedback.value = {
    kind: "info",
    text: `A ligar a ${finalIp}:${finalPort}...`,
    showLoginHint: false,
  }

  try {
    const res = await nohesiOs.connectBeamMP(finalIp, finalPort, "NoHesi Server")
    if (!res?.ok) {
      mpFeedback.value = {
        kind: "error",
        text: res?.error || "Não foi possível ligar ao servidor BeamMP.",
        showLoginHint: beammp.value.available,
      }
    } else {
      mpFeedback.value = {
        kind: "success",
        text: `Ligação iniciada para ${finalIp}:${finalPort}...`,
        showLoginHint: false,
      }
    }
  } catch (err) {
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

async function loadInitialData() {
  loadingLevels.value = true
  try {
    const [mpStatus, levelList] = await Promise.all([
      nohesiOs.getBeamMPStatus().catch(() => null),
      nohesiOs.getLevelCatalog().catch(() => []),
    ])

    if (mpStatus && typeof mpStatus === "object") {
      beammp.value = {
        available: !!mpStatus.available,
        launcherConnected: !!mpStatus.launcherConnected,
        loggedIn: !!mpStatus.loggedIn,
        lastIp: mpStatus.lastIp || "127.0.0.1",
        lastPort: mpStatus.lastPort || 30814,
      }
      serverIp.value = String(beammp.value.lastIp || "127.0.0.1")
      serverPort.value = String(beammp.value.lastPort || 30814)
    }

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

    const first = visibleLevels.value[0] || levels.value[0]
    if (first) selectLevel(first)
  } catch (err) {
    levels.value = []
  } finally {
    loadingLevels.value = false
  }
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
  if (confirmQuit.value) {
    confirmQuit.value = false
    if (quitResetTimer) {
      clearTimeout(quitResetTimer)
      quitResetTimer = null
    }
    return
  }

  if (mpFeedback.value.text || soloError.value) {
    mpFeedback.value = { kind: "info", text: "", showLoginHint: false }
    setSoloError("")
    return
  }

  openVanillaMenu()
}

onMounted(() => {
  window.addEventListener("keydown", onKeyDown)
  loadInitialData()
})

onUnmounted(() => {
  window.removeEventListener("keydown", onKeyDown)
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
  color: #edf3ff;
  font-family: "Segoe UI", Roboto, "Inter", Arial, sans-serif;
  background: radial-gradient(circle at 50% 0%, rgba(15, 23, 42, 0.88), rgba(7, 9, 14, 0.96) 72%);
  user-select: none;
}

.nh-main-root * {
  box-sizing: border-box;
}

/* Ambient Animated Glows */
.nh-bg-layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.nh-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(110px);
  opacity: 0.42;
  animation: nhFloatGlow 14s ease-in-out infinite alternate;
}

.nh-glow-cyan {
  width: 520px;
  height: 520px;
  top: -160px;
  left: -80px;
  background: radial-gradient(circle, rgba(0, 229, 255, 0.55), transparent 70%);
}

.nh-glow-violet {
  width: 600px;
  height: 600px;
  top: -120px;
  right: -120px;
  background: radial-gradient(circle, rgba(168, 85, 247, 0.52), transparent 70%);
  animation-delay: -5s;
}

.nh-glow-crimson {
  width: 440px;
  height: 440px;
  bottom: -180px;
  left: 38%;
  opacity: 0.22;
  background: radial-gradient(circle, rgba(255, 46, 85, 0.55), transparent 70%);
  animation-delay: -9s;
}

.nh-grid-floor {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(0, 229, 255, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(168, 85, 247, 0.035) 1px, transparent 1px);
  background-size: 56px 56px;
  mask-image: radial-gradient(ellipse at 50% 35%, rgba(0, 0, 0, 0.7), transparent 82%);
}

@keyframes nhFloatGlow {
  0% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  100% {
    transform: translate3d(34px, 24px, 0) scale(1.08);
  }
}

/* Main Shell */
.nh-shell {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  max-width: 1480px;
  margin: 0 auto;
  padding: 24px 32px 20px;
  gap: 18px;
}

/* Header */
.nh-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-shrink: 0;
}

.nh-brand-wrap {
  display: flex;
  align-items: center;
  gap: 14px;
}

.nh-logo-mark {
  display: flex;
  align-items: center;
  gap: 12px;
}

.nh-logo-bar {
  width: 5px;
  height: 34px;
  border-radius: 99px;
  background: linear-gradient(180deg, #00e5ff 0%, #a855f7 100%);
  box-shadow: 0 0 18px rgba(0, 229, 255, 0.8);
}

.nh-title {
  margin: 0;
  font-size: 30px;
  font-weight: 900;
  letter-spacing: 3px;
  line-height: 1;
  color: #ffffff;
  text-shadow: 0 0 22px rgba(0, 229, 255, 0.4);
}

.nh-title span {
  color: #00e5ff;
  text-shadow: 0 0 24px rgba(0, 229, 255, 0.78);
}

.nh-subtitle-badge {
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1.4px;
  color: #d8b4fe;
  background: rgba(168, 85, 247, 0.16);
  border: 1px solid rgba(168, 85, 247, 0.42);
}

.nh-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.4px;
  background: rgba(12, 16, 28, 0.84);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(148, 163, 184, 0.28);
  color: #cbd5e1;
}

.nh-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
}

.nh-status-pill.is-ready {
  border-color: rgba(16, 185, 129, 0.55);
  color: #6ee7b7;
}

.nh-status-pill.is-ready .nh-status-dot {
  background: #10b981;
  box-shadow: 0 0 10px #10b981;
}

.nh-status-pill.is-warn {
  border-color: rgba(245, 158, 11, 0.55);
  color: #fde68a;
}

.nh-status-pill.is-warn .nh-status-dot {
  background: #f59e0b;
  box-shadow: 0 0 10px #f59e0b;
}

.nh-status-pill.is-solo {
  border-color: rgba(0, 229, 255, 0.38);
  color: #93f4ff;
}

.nh-status-pill.is-solo .nh-status-dot {
  background: #00e5ff;
  box-shadow: 0 0 10px #00e5ff;
}

/* 2-Column Main Stage */
.nh-stage {
  display: grid;
  grid-template-columns: minmax(340px, 430px) 1fr;
  gap: 20px;
  flex: 1;
  min-height: 0;
}

.nh-card {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 22px;
  border-radius: 18px;
  background: rgba(12, 16, 28, 0.84);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(148, 163, 184, 0.16);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  gap: 14px;
}

.nh-card-mp {
  border-color: rgba(0, 229, 255, 0.24);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.55), 0 0 28px rgba(0, 229, 255, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

.nh-card-solo {
  border-color: rgba(168, 85, 247, 0.26);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.55), 0 0 28px rgba(168, 85, 247, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

.nh-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.nh-kicker {
  display: block;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 1.4px;
  margin-bottom: 4px;
}

.nh-kicker-cyan {
  color: #00e5ff;
}

.nh-kicker-violet {
  color: #c084fc;
}

.nh-card-title {
  margin: 0;
  font-size: 21px;
  font-weight: 800;
  color: #ffffff;
  letter-spacing: 0.2px;
}

.nh-card-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: #94a3b8;
}

.nh-chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid rgba(0, 229, 255, 0.36);
  background: rgba(0, 229, 255, 0.1);
  color: #7df6ff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.16s ease;
}

.nh-chip-btn:hover {
  background: rgba(0, 229, 255, 0.2);
  border-color: #00e5ff;
  color: #ffffff;
}

.nh-chip-btn.is-active {
  background: rgba(168, 85, 247, 0.22);
  border-color: #a855f7;
  color: #f3e8ff;
}

.nh-count-pill {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

/* Form */
.nh-form-grid {
  display: grid;
  grid-template-columns: 1fr 104px;
  gap: 10px;
}

.nh-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nh-field span {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #94a3b8;
}

.nh-field input {
  width: 100%;
  height: 44px;
  padding: 0 13px;
  border-radius: 11px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(7, 9, 14, 0.85);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  font-family: Consolas, "Courier New", monospace;
  font-variant-numeric: tabular-nums;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.nh-field input:focus {
  border-color: #00e5ff;
  box-shadow: 0 0 0 3px rgba(0, 229, 255, 0.16);
}

/* Alerts */
.nh-alert {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 12.5px;
  line-height: 1.4;
  border: 1px solid transparent;
}

.nh-alert-info {
  background: rgba(0, 229, 255, 0.1);
  border-color: rgba(0, 229, 255, 0.35);
  color: #aef7ff;
}

.nh-alert-success {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.45);
  color: #6ee7b7;
}

.nh-alert-warn {
  background: rgba(245, 158, 11, 0.14);
  border-color: rgba(245, 158, 11, 0.45);
  color: #fde68a;
}

.nh-alert-error {
  background: rgba(255, 46, 85, 0.16);
  border-color: rgba(255, 46, 85, 0.5);
  color: #fecdd3;
}

.nh-alert-link {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  color: #00e5ff;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  text-decoration: underline;
}

/* Giant CTAs */
.nh-cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  width: 100%;
  min-height: 62px;
  padding: 12px 20px;
  border-radius: 14px;
  border: none;
  color: #07090e;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease;
}

.nh-cta:hover:not(:disabled) {
  transform: translateY(-1px);
  filter: brightness(1.08);
}

.nh-cta:active:not(:disabled) {
  transform: translateY(0);
}

.nh-cta:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.nh-cta-cyan {
  background: linear-gradient(135deg, #00e5ff 0%, #38bdf8 100%);
  box-shadow: 0 10px 30px rgba(0, 229, 255, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.55);
}

.nh-cta-violet {
  color: #ffffff;
  background: linear-gradient(135deg, #a855f7 0%, #00e5ff 100%);
  box-shadow: 0 10px 32px rgba(168, 85, 247, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.nh-cta-label {
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 1.4px;
}

.nh-cta-sub {
  font-size: 11.5px;
  font-weight: 700;
  opacity: 0.85;
  font-variant-numeric: tabular-nums;
}

/* Secondary MP buttons */
.nh-secondary-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nh-ghost-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 11px 14px;
  border-radius: 11px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(15, 23, 42, 0.65);
  color: #dbeafe;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
}

.nh-ghost-btn:hover {
  border-color: rgba(0, 229, 255, 0.6);
  background: rgba(0, 229, 255, 0.12);
  color: #ffffff;
}

.nh-mp-tip {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 13px;
  border-radius: 12px;
  background: rgba(7, 9, 14, 0.62);
  border: 1px solid rgba(148, 163, 184, 0.14);
  font-size: 12px;
  line-height: 1.4;
  color: #94a3b8;
}

.nh-mp-tip strong {
  color: #00e5ff;
}

.nh-keycap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 26px;
  padding: 0 7px;
  border-radius: 6px;
  background: rgba(0, 229, 255, 0.16);
  border: 1px solid rgba(0, 229, 255, 0.55);
  color: #00e5ff;
  font-size: 11px;
  font-weight: 900;
  font-family: Consolas, "Courier New", monospace;
  flex-shrink: 0;
}

/* Solo Maps Grid */
.nh-empty-state {
  flex: 1;
  display: grid;
  place-items: center;
  color: #94a3b8;
  font-size: 14px;
  border-radius: 12px;
  border: 1px dashed rgba(148, 163, 184, 0.25);
  background: rgba(7, 9, 14, 0.4);
}

.nh-map-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 12px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
  align-content: start;
}

.nh-map-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  border-radius: 13px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(7, 9, 14, 0.78);
  color: #edf3ff;
  text-align: left;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.nh-map-card:hover {
  transform: translateY(-2px);
  border-color: rgba(0, 229, 255, 0.55);
}

.nh-map-card.is-selected {
  border-color: #00e5ff;
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.3), 0 10px 24px rgba(0, 229, 255, 0.2);
}

.nh-map-card.is-shutoko.is-selected {
  border-color: #a855f7;
  box-shadow: 0 0 0 2px rgba(168, 85, 247, 0.35), 0 10px 24px rgba(168, 85, 247, 0.25);
}

.nh-map-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #0f172a;
}

.nh-map-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.25s ease;
}

.nh-map-card:hover .nh-map-thumb img {
  transform: scale(1.05);
}

.nh-map-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(7, 9, 14, 0.1) 30%, rgba(7, 9, 14, 0.78) 100%);
}

.nh-map-badges {
  position: absolute;
  top: 8px;
  left: 8px;
  display: flex;
  gap: 5px;
}

.nh-badge {
  padding: 3px 7px;
  border-radius: 6px;
  font-size: 9.5px;
  font-weight: 900;
  letter-spacing: 0.9px;
}

.nh-badge-violet {
  background: rgba(168, 85, 247, 0.9);
  color: #ffffff;
  box-shadow: 0 0 12px rgba(168, 85, 247, 0.7);
}

.nh-badge-cyan {
  background: rgba(0, 229, 255, 0.88);
  color: #07090e;
}

.nh-map-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
}

.nh-map-title {
  font-size: 13.5px;
  font-weight: 800;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-map-meta {
  font-size: 11px;
  color: #94a3b8;
}

/* Solo Launch Dock */
.nh-solo-dock {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(148, 163, 184, 0.15);
  flex-shrink: 0;
}

.nh-dock-selectors {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.nh-selector-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.nh-selector-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.1px;
  color: #94a3b8;
}

.nh-pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.nh-sel-pill {
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(7, 9, 14, 0.72);
  color: #cbd5e1;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.14s ease;
}

.nh-sel-pill:hover {
  border-color: rgba(0, 229, 255, 0.55);
  color: #ffffff;
}

.nh-sel-pill.is-selected {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.18);
  color: #00e5ff;
}

.nh-sel-pill.is-selected-violet {
  border-color: #a855f7;
  background: rgba(168, 85, 247, 0.24);
  color: #f3e8ff;
}

.nh-select {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(7, 9, 14, 0.9);
  color: #edf3ff;
  font-size: 12.5px;
  font-weight: 700;
  outline: none;
}

.nh-select:focus {
  border-color: #00e5ff;
}

/* Footer */
.nh-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  padding-top: 4px;
}

.nh-footer-left,
.nh-footer-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.nh-foot-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 15px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(12, 16, 28, 0.84);
  backdrop-filter: blur(12px);
  color: #cbd5e1;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
}

.nh-foot-btn:hover {
  border-color: rgba(0, 229, 255, 0.55);
  color: #ffffff;
  background: rgba(20, 28, 46, 0.92);
}

.nh-foot-btn-escape {
  border-color: rgba(168, 85, 247, 0.35);
  color: #e9d5ff;
}

.nh-foot-btn-escape:hover {
  border-color: #a855f7;
  background: rgba(168, 85, 247, 0.2);
}

.nh-foot-btn-danger {
  border-color: rgba(255, 46, 85, 0.38);
  color: #fda4af;
}

.nh-foot-btn-danger:hover,
.nh-foot-btn-danger.is-confirming {
  border-color: #ff2e55;
  background: rgba(255, 46, 85, 0.26);
  color: #ffffff;
}

/* Scrollbar */
.nh-map-grid::-webkit-scrollbar {
  width: 6px;
}

.nh-map-grid::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.04);
  border-radius: 99px;
}

.nh-map-grid::-webkit-scrollbar-thumb {
  background: rgba(0, 229, 255, 0.32);
  border-radius: 99px;
}

@media (max-width: 1120px) {
  .nh-stage {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }

  .nh-dock-selectors {
    grid-template-columns: 1fr;
  }
}
</style>
