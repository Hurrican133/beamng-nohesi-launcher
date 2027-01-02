<template>
  <div
    v-if="isVisible"
    class="nh-load-root"
    :class="{ 'nh-load-fading': isFadingOut }"
    role="status"
    aria-live="polite"
    aria-label="A carregar sessão NoHesi"
  >
    <span :key="sweepKey" class="nh-top-sweep nh-load-top-sweep" aria-hidden="true"></span>

    <img
      v-if="!bgError"
      :key="effectiveBannerUrl"
      class="nh-load-bg"
      :src="effectiveBannerUrl"
      alt=""
      decoding="async"
      draggable="false"
      @error="onBannerError"
    />
    <div class="nh-load-scrim-v" aria-hidden="true"></div>
    <div class="nh-load-scrim-h" aria-hidden="true"></div>

    <div class="nh-load-shell">
      <header class="nh-load-top">
        <div class="nh-load-brand">
          <span class="nh-load-accent" aria-hidden="true"></span>
          <span class="nh-load-wordmark">NOHESI</span>
          <span class="nh-load-version">v6.5.0</span>
        </div>

        <div class="nh-load-top-right">
          <span class="nh-load-mode-pill" :class="modePillClass">
            <span class="nh-load-mode-dot" aria-hidden="true"></span>
            <span>{{ modeBadgeLabel }}</span>
          </span>

          <button
            v-if="showCancelButton"
            type="button"
            class="nh-load-cancel-btn"
            :disabled="cancelling"
            @click="cancelMultiplayerJoin"
          >
            {{ cancelling ? "A cancelar..." : "Cancelar Ligação" }}
          </button>
        </div>
      </header>

      <section class="nh-load-hero">
        <div class="nh-load-kicker">
          <span class="nh-load-kicker-bar" aria-hidden="true"></span>
          <span>{{ sessionKicker }}</span>
        </div>

        <h1 class="nh-load-title">{{ sessionTitle }}</h1>

        <div v-if="sessionMetaItems.length > 0" class="nh-load-meta-strip">
          <div
            v-for="meta in sessionMetaItems"
            :key="meta.label"
            class="nh-load-meta-item"
          >
            <span class="nh-load-meta-k">{{ meta.label }}</span>
            <span class="nh-load-meta-v" :class="{ 'nh-mono': meta.mono }">{{ meta.value }}</span>
          </div>
        </div>
      </section>

      <footer class="nh-load-bottom">
        <section class="nh-load-progress-col">
          <div class="nh-load-stage-head">
            <h2 class="nh-load-stage-title">{{ displayStage }}</h2>
            <span class="nh-load-percent">
              {{ hasDeterminateProgress ? `${progressPercent}%` : "A PREPARAR" }}
            </span>
          </div>

          <p class="nh-load-detail">{{ displayDetail }}</p>

          <div
            class="nh-load-track"
            role="progressbar"
            :aria-valuenow="hasDeterminateProgress ? progressPercent : undefined"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div
              v-if="hasDeterminateProgress"
              class="nh-load-fill"
              :style="{ transform: `scaleX(${Math.max(0, Math.min(1, progressPercent / 100))})` }"
            ></div>
            <div v-else class="nh-load-sweep"></div>
          </div>

          <ul v-if="!mpSyncActive" class="nh-load-stages" aria-label="Etapas de carregamento">
            <li
              v-for="stage in stageItems"
              :key="stage.key"
              class="nh-load-stage-item"
              :class="`is-${stage.state}`"
            >
              <span class="nh-load-stage-dot" aria-hidden="true"></span>
              <span class="nh-load-stage-label">{{ stage.label }}</span>
            </li>
          </ul>
        </section>

        <aside class="nh-load-tip-card">
          <div class="nh-load-tip-head">
            <span class="nh-load-tip-tag">DICA</span>
            <span class="nh-load-tip-index">{{ formattedTipIndex }}</span>
          </div>
          <Transition name="nh-tip-fade" mode="out-in">
            <p :key="currentTip" class="nh-load-tip-text">{{ currentTip }}</p>
          </Transition>
        </aside>
      </footer>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import * as screenCover from "@/services/screenCover"
import { nohesiOs } from "../shared/nohesiBridge.js"
import { MAP_BANNERS, useLoadingContext } from "../shared/loadingContext.js"

const COVER_CLASS = "nh-loading-cover"
const COVER_STYLE_ID = "nohesi-loading-cover-style"
const COVER_STYLE_CSS = [
  "body.nh-loading-cover dialog.loading-screen,",
  "body.nh-loading-cover dialog.loading-screen::backdrop,",
  "body.nh-loading-cover .loading-screen,",
  "body.nh-loading-cover .loading-screen-progress,",
  "body.nh-loading-cover .loading-screen-custom,",
  "body.nh-loading-cover #loadingScreen,",
  "body.nh-loading-cover dialog.loading-screen *,",
  "body.nh-loading-cover .loading-screen * {",
  "  opacity: 0 !important;",
  "  visibility: hidden !important;",
  "  pointer-events: none !important;",
  "  background: transparent !important;",
  "  background-color: transparent !important;",
  "  background-image: none !important;",
  "}",
].join("\n")

const TIP_INTERVAL_MS = 6000
const FADE_OUT_MS = 420
const COVER_POLL_MS = 200
const COVER_POLL_MAX_ATTEMPTS = 13

const LOADING_STAGES = [
  { key: "Terrain", i18nKey: "engine.loading.stage.Terrain", pt: "Terreno" },
  { key: "Environment", i18nKey: "engine.loading.stage.Environment", pt: "Ambiente" },
  { key: "Forest", i18nKey: "engine.loading.stage.Forest", pt: "Floresta" },
  { key: "Meshes", i18nKey: "engine.loading.stage.Meshes", pt: "Malhas" },
  { key: "Roads", i18nKey: "engine.loading.stage.Roads", pt: "Estradas" },
]

const STAGE_PT_MAP = {
  terrain: "Terreno",
  "engine.loading.stage.terrain": "Terreno",
  environment: "Ambiente",
  "engine.loading.stage.environment": "Ambiente",
  forest: "Floresta",
  "engine.loading.stage.forest": "Floresta",
  meshes: "Malhas",
  "engine.loading.stage.meshes": "Malhas",
  roads: "Estradas",
  "engine.loading.stage.roads": "Estradas",
  loading: "A carregar...",
  "loading...": "A carregar...",
  "ui.loading": "A carregar...",
  "ui.loadingscreen.loading": "A carregar...",
}

const NOHESI_TIPS = [
  "Carrega em ESC ou Options (DualSense / G29) para abrir o Centro de Controlo NoHesi OS.",
  "Pressiona M ou Share (G29) para saltar diretamente para o Mapa Interativo e teletransportes.",
  "Ultrapassagens a menos de 1.6m em alta velocidade ativam o bónus Close Call e multiplicador.",
  "Usa Alt + M para alternar rapidamente os Retrovisores Virtuais 3D com aviso de ângulo morto.",
  "Na aba HUD & Espelhos podes posicionar qualquer widget e ajustar a escala até 200%.",
]

const { lua, events } = useBridge()
const loadingCtx = useLoadingContext()

const isVisible = ref(false)
const isActive = ref(false)
const isFadingOut = ref(false)
const bgError = ref(false)
const fallbackToHero = ref(false)
const sweepKey = ref(0)
const mapLoadingActive = ref(false)
const mpSyncActive = ref(false)

const infobox = ref("")
const cancelling = ref(false)

const rawStageName = ref("")
const rawSubDetail = ref("")
const progressPercent = ref(0)
const hasDeterminateProgress = ref(false)
const activeStageKey = ref("")
const completedStageKeys = ref([])

const tipIndex = ref(0)

let tipIntervalId = null
let fadeTimeoutId = null
let coverReleaseTimeoutId = null
let cancelFallbackTimerId = null
let domHydratePollTimerId = null
let mpSyncPollTimerId = null
let mpSyncIdleChecks = 0
let lastNetworkDownloadTs = 0
let stopScreenCoverWatch = null
let loadSessionCount = 0

const showCancelButton = computed(() => mpSyncActive.value || infobox.value === "multiplayer_cancel")

const effectiveBannerUrl = computed(() => {
  if (fallbackToHero.value) return MAP_BANNERS.hero
  return loadingCtx.value?.bannerUrl || MAP_BANNERS.hero
})

watch(
  () => loadingCtx.value?.bannerUrl,
  () => {
    bgError.value = false
    fallbackToHero.value = false
  },
)

function onBannerError() {
  if (!fallbackToHero.value && effectiveBannerUrl.value !== MAP_BANNERS.hero) {
    fallbackToHero.value = true
    return
  }
  bgError.value = true
}

const isMultiplayerContext = computed(() => {
  return (
    mpSyncActive.value ||
    infobox.value === "multiplayer_cancel" ||
    loadingCtx.value?.mode === "multiplayer"
  )
})

const isMenuReturnContext = computed(() => loadingCtx.value?.mode === "menu")

const modeBadgeLabel = computed(() => {
  if (isMultiplayerContext.value) return "MULTIPLAYER"
  if (isMenuReturnContext.value) return "MENU"
  return "SOLO"
})

const modePillClass = computed(() => {
  if (isMultiplayerContext.value) return "is-mp"
  if (isMenuReturnContext.value) return "is-menu"
  return "is-solo"
})

const sessionKicker = computed(() => {
  if (isMultiplayerContext.value) return "BEAMMP · SESSÃO MULTIPLAYER"
  if (isMenuReturnContext.value) return "NOHESI OS · TRANSIÇÃO"
  return "AUTOESTRADA · SESSÃO SOLO"
})

const sessionTitle = computed(() => {
  const ctx = loadingCtx.value || {}
  if (isMenuReturnContext.value) {
    return ctx.targetLabel || "Menu Principal NoHesi"
  }
  if (isMultiplayerContext.value) {
    return ctx.mapName || ctx.targetLabel || "Sessão BeamMP NoHesi"
  }
  return ctx.mapName || ctx.targetLabel || "Autoestrada NoHesi"
})

const sessionMetaItems = computed(() => {
  const ctx = loadingCtx.value || {}
  const items = []
  if (isMultiplayerContext.value) {
    if (ctx.targetLabel && ctx.targetLabel !== sessionTitle.value) {
      items.push({ label: "SERVIDOR", value: ctx.targetLabel, mono: true })
    }
    if (ctx.spawnName) {
      items.push({ label: "SPAWN", value: ctx.spawnName, mono: false })
    }
  } else if (!isMenuReturnContext.value) {
    if (ctx.spawnName) {
      items.push({ label: "SPAWN", value: ctx.spawnName, mono: false })
    }
    if (ctx.targetLabel && ctx.targetLabel !== sessionTitle.value) {
      items.push({ label: "VEÍCULO", value: ctx.targetLabel, mono: false })
    }
  }
  return items
})

const currentTip = computed(() => NOHESI_TIPS[tipIndex.value % NOHESI_TIPS.length])

const formattedTipIndex = computed(() => {
  const idx = (tipIndex.value % NOHESI_TIPS.length) + 1
  return `${String(idx).padStart(2, "0")} / ${String(NOHESI_TIPS.length).padStart(2, "0")}`
})

function bngTranslate(value) {
  if (!value) return ""
  try {
    const tt = typeof window !== "undefined"
      ? window.bngVue?.app?.config?.globalProperties?.$tt
      : null
    if (typeof tt === "function") {
      const translated = tt(value)
      if (typeof translated === "string" && translated.trim()) {
        return translated.trim()
      }
    }
  } catch (err) {
    // ignore i18n lookup failure
  }
  return typeof value === "string" ? value.trim() : ""
}

function matchStageKey(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) return ""
  const lower = rawText.trim().toLowerCase()
  for (const stage of LOADING_STAGES) {
    const keyLower = stage.key.toLowerCase()
    if (lower === keyLower || lower === stage.i18nKey.toLowerCase() || lower.includes(keyLower)) {
      return stage.key
    }
  }
  return ""
}

function translateStageText(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return "A carregar..."
  }

  const trimmed = rawText.trim()
  const matchedKey = matchStageKey(trimmed)
  if (matchedKey) {
    const stageDef = LOADING_STAGES.find(s => s.key === matchedKey)
    const translated = bngTranslate(stageDef.i18nKey)
    const translatedLower = translated.toLowerCase()
    if (
      translated &&
      translatedLower !== stageDef.i18nKey.toLowerCase() &&
      translatedLower !== stageDef.key.toLowerCase()
    ) {
      return translated
    }
    return stageDef.pt
  }

  const lower = trimmed.toLowerCase()
  if (STAGE_PT_MAP[lower]) {
    return STAGE_PT_MAP[lower]
  }

  const translated = bngTranslate(trimmed)
  const translatedLower = translated.toLowerCase()
  if (STAGE_PT_MAP[translatedLower]) {
    return STAGE_PT_MAP[translatedLower]
  }
  if (translatedLower.startsWith("engine.loading.") || translatedLower.startsWith("ui.loading")) {
    return "A carregar..."
  }
  return translated || "A carregar..."
}

function translateDetailText(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) return ""
  const trimmed = rawText.trim()
  const translated = bngTranslate(trimmed)
  const lower = translated.toLowerCase()
  if (STAGE_PT_MAP[lower]) {
    return STAGE_PT_MAP[lower]
  }
  if (lower.startsWith("engine.loading.") || lower.startsWith("ui.loading")) {
    return ""
  }
  return translated
}

const displayStage = computed(() => translateStageText(rawStageName.value))

const displayDetail = computed(() => {
  const detail = translateDetailText(rawSubDetail.value)
  if (detail && detail.toLowerCase() !== displayStage.value.toLowerCase()) {
    return detail
  }
  if (showCancelButton.value) {
    return "A sincronizar sessão multiplayer e recursos do servidor"
  }
  if (isMenuReturnContext.value) {
    return "A encerrar sessão atual e a preparar o menu inicial"
  }
  return "A carregar mapa, física e recursos da autoestrada"
})

const stageItems = computed(() => {
  const doneSet = new Set(completedStageKeys.value)
  const activeKey = activeStageKey.value
  return LOADING_STAGES.map(stage => {
    let state = "pending"
    if (stage.key === activeKey) {
      state = "active"
    } else if (doneSet.has(stage.key)) {
      state = "done"
    }
    return {
      key: stage.key,
      label: stage.pt,
      state,
    }
  })
})

function ensureCoverStyleTag() {
  if (typeof document === "undefined") return
  let styleEl = document.getElementById(COVER_STYLE_ID)
  if (!styleEl) {
    styleEl = document.createElement("style")
    styleEl.id = COVER_STYLE_ID
    styleEl.textContent = COVER_STYLE_CSS
    document.head.appendChild(styleEl)
  } else if (styleEl.textContent !== COVER_STYLE_CSS) {
    styleEl.textContent = COVER_STYLE_CSS
  }
}

function removeCoverStyleTag() {
  if (typeof document === "undefined") return
  const styleEl = document.getElementById(COVER_STYLE_ID)
  if (styleEl && styleEl.parentNode) {
    styleEl.parentNode.removeChild(styleEl)
  }
}

function setBodyCover(enabled) {
  if (typeof document === "undefined" || !document.body) return
  if (enabled) {
    ensureCoverStyleTag()
  }
  document.body.classList.toggle(COVER_CLASS, Boolean(enabled))
}

function clearFadeTimer() {
  if (fadeTimeoutId !== null) {
    clearTimeout(fadeTimeoutId)
    fadeTimeoutId = null
  }
}

function clearCoverReleaseTimer() {
  if (coverReleaseTimeoutId !== null) {
    clearTimeout(coverReleaseTimeoutId)
    coverReleaseTimeoutId = null
  }
}

function clearCancelFallbackTimer() {
  if (cancelFallbackTimerId !== null) {
    clearTimeout(cancelFallbackTimerId)
    cancelFallbackTimerId = null
  }
}

function stopDomHydratePoll() {
  if (domHydratePollTimerId !== null) {
    clearInterval(domHydratePollTimerId)
    domHydratePollTimerId = null
  }
}

function hasOpenVanillaLoadingDialog() {
  if (typeof document === "undefined") return false
  return Boolean(
    document.querySelector(
      "dialog.loading-screen[open], dialog.loading-screen.loading-screen-progress, .loading-screen-progress, #loadingScreen[open]"
    )
  )
}

function isScreenCoverActive() {
  try {
    const ls = getScreenCoverRef()
    const state = ls && typeof ls === "object" && "value" in ls ? ls.value : ls
    return Boolean(state?.active)
  } catch (_) {
    return false
  }
}

function stopTipTimer() {
  if (tipIntervalId !== null) {
    clearInterval(tipIntervalId)
    tipIntervalId = null
  }
}

function startTipTimer() {
  stopTipTimer()
  tipIntervalId = setInterval(() => {
    if (!isActive.value) {
      stopTipTimer()
      return
    }
    tipIndex.value = (tipIndex.value + 1) % NOHESI_TIPS.length
  }, TIP_INTERVAL_MS)
}

function scheduleBodyCoverRelease(attempt = 0) {
  clearCoverReleaseTimer()
  if (isActive.value || isVisible.value) return

  const vanillaStillPresent = hasOpenVanillaLoadingDialog()

  if (!vanillaStillPresent || attempt >= COVER_POLL_MAX_ATTEMPTS) {
    setBodyCover(false)
    return
  }

  coverReleaseTimeoutId = setTimeout(() => {
    coverReleaseTimeoutId = null
    scheduleBodyCoverRelease(attempt + 1)
  }, COVER_POLL_MS)
}

function resetProgressState() {
  rawStageName.value = ""
  rawSubDetail.value = ""
  progressPercent.value = 0
  hasDeterminateProgress.value = false
  activeStageKey.value = ""
  completedStageKeys.value = []
  cancelling.value = false
}

function activateOverlay(nextInfobox = "") {
  clearFadeTimer()
  clearCoverReleaseTimer()

  const wasInactive = !isActive.value
  if (wasInactive) {
    resetProgressState()
    sweepKey.value += 1
    if (loadSessionCount > 0) {
      tipIndex.value = (tipIndex.value + 1) % NOHESI_TIPS.length
    }
    loadSessionCount += 1
  }

  infobox.value = typeof nextInfobox === "string" ? nextInfobox : ""
  isActive.value = true
  isFadingOut.value = false
  isVisible.value = true
  setBodyCover(true)

  if (wasInactive || tipIntervalId === null) {
    startTipTimer()
  }
}

function stopMpSyncPoll() {
  if (mpSyncPollTimerId !== null) {
    clearInterval(mpSyncPollTimerId)
    mpSyncPollTimerId = null
  }
  mpSyncIdleChecks = 0
}

function applyMpModCountProgress(state) {
  if (!state || typeof state !== "object") return
  const total = Number(state.totalServerMods) || 0
  const synced = Number(state.syncedMods) || 0
  if (total <= 0) return
  // Don't clobber an active TCP network download percentage updated within the last 3s
  if (Date.now() - lastNetworkDownloadTs < 3000) return
  const clamped = Math.max(0, Math.min(total, synced))
  const pct = Math.min(99, Math.round((clamped / total) * 100))
  rawStageName.value = `A preparar mods (${clamped}/${total})`
  rawSubDetail.value = state.lastModName
    ? `Ativo: ${state.lastModName}`
    : "A carregar cache local de carros e mapa..."
  progressPercent.value = pct
  hasDeterminateProgress.value = true
}

function startMpSyncPoll() {
  if (mpSyncPollTimerId !== null) return
  mpSyncIdleChecks = 0
  mpSyncPollTimerId = setInterval(async () => {
    if (!mpSyncActive.value || mapLoadingActive.value) {
      stopMpSyncPoll()
      return
    }
    try {
      const state = await nohesiOs.getBeamMPJoinState()
      if (!mpSyncActive.value || mapLoadingActive.value) {
        stopMpSyncPoll()
        return
      }
      if (!state || typeof state !== "object") return
      if (state.inMission === true) {
        mpSyncActive.value = false
        stopMpSyncPoll()
        deactivateOverlay()
        return
      }
      if (state.isGoingMpSession === true) {
        mpSyncIdleChecks = 0
        applyMpModCountProgress(state)
        return
      }
      mpSyncIdleChecks += 1
      if (mpSyncIdleChecks >= 3) {
        mpSyncActive.value = false
        stopMpSyncPoll()
        if (!mapLoadingActive.value) {
          deactivateOverlay()
        }
      }
    } catch (err) {
      // ignore transient Lua bridge polling errors while mods reload
    }
  }, 850)
}

function deactivateOverlay() {
  isActive.value = false
  mpSyncActive.value = false
  mapLoadingActive.value = false
  stopTipTimer()
  stopMpSyncPoll()
  stopDomHydratePoll()
  clearCancelFallbackTimer()
  cancelling.value = false
  infobox.value = ""

  if (!isVisible.value) {
    scheduleBodyCoverRelease()
    return
  }

  clearFadeTimer()
  isFadingOut.value = true
  fadeTimeoutId = setTimeout(() => {
    fadeTimeoutId = null
    isVisible.value = false
    isFadingOut.value = false
    scheduleBodyCoverRelease()
  }, FADE_OUT_MS)
}

function onLoadingScreen(data) {
  if (!data || typeof data !== "object") {
    mapLoadingActive.value = false
    if (!mpSyncActive.value && (isActive.value || isVisible.value)) {
      deactivateOverlay()
    }
    return
  }
  // Scope strictly to progress loading; let custom fade-to-black screens pass through untouched,
  // but always deactivate our overlay first if it was active/visible to prevent permanent deadlock.
  if (data.custom) {
    mapLoadingActive.value = false
    if (!mpSyncActive.value && (isActive.value || isVisible.value)) {
      deactivateOverlay()
    }
    return
  }

  if (data.active) {
    mapLoadingActive.value = true
    mpSyncActive.value = false
    stopMpSyncPoll()
    activateOverlay(data.infobox)
  } else {
    mapLoadingActive.value = false
    if (!mpSyncActive.value) {
      deactivateOverlay()
    }
  }
}

function onBeamMpLoadingInfo(payload) {
  if (mapLoadingActive.value) return
  const rawMsg = typeof payload === "string" ? payload : (payload?.message || "")
  const msg = String(rawMsg || "").trim()
  if (!msg) return

  const lower = msg.toLowerCase()

  const isErrorOrCancel =
    /\b(error|failed|fail|not found|cancel|cancelled|canceled|denied|rejected|disconnected|lost|timeout|timed out|refused|kick|kicked|banned|full|invalid|mismatch|terminated|aborted|closed|unreachable|unable|cannot|could not|version|wrong)\b/i.test(
      lower
    )
  if (isErrorOrCancel) {
    mpSyncActive.value = false
    stopMpSyncPoll()
    if (!mapLoadingActive.value && (isActive.value || isVisible.value)) {
      deactivateOverlay()
    }
    return
  }

  if (lower === "done") {
    mpSyncActive.value = true
    mpSyncIdleChecks = 0
    activateOverlay("multiplayer_cancel")
    rawStageName.value = "Recursos sincronizados"
    rawSubDetail.value = "A ativar mods do servidor e a preparar o mapa..."
    progressPercent.value = 100
    hasDeterminateProgress.value = true
    startMpSyncPoll()
    return
  }

  const dlMatch = msg.match(
    /^Downloading Resource\s+(\d+\/\d+):\s*(.+?)\s*\((\d+(?:\.\d+)?)%\)(?:\s+at\s+(.+))?$/i
  )
  if (dlMatch) {
    const [, idx, modName, pctStr, speed] = dlMatch
    const pctNum = Number(pctStr)
    lastNetworkDownloadTs = Date.now()
    mpSyncActive.value = true
    mpSyncIdleChecks = 0
    activateOverlay("multiplayer_cancel")
    rawStageName.value = `A transferir mods (${idx})`
    rawSubDetail.value = speed ? `${modName.trim()} · ${speed.trim()}` : modName.trim()
    if (Number.isFinite(pctNum)) {
      progressPercent.value = Math.max(0, Math.min(100, Math.round(pctNum)))
      hasDeterminateProgress.value = true
    }
    startMpSyncPoll()
    return
  }

  mpSyncActive.value = true
  mpSyncIdleChecks = 0
  activateOverlay("multiplayer_cancel")
  if (lower === "start" || lower.startsWith("connecting")) {
    rawStageName.value = "A ligar ao servidor"
    rawSubDetail.value = "A autenticar sessão BeamMP e a verificar recursos..."
    hasDeterminateProgress.value = false
  } else if (lower.startsWith("checking resources") || lower.startsWith("checking")) {
    rawStageName.value = "A verificar recursos"
    rawSubDetail.value = "A comparar mods em cache com o servidor..."
    hasDeterminateProgress.value = false
  } else if (lower.startsWith("syncing")) {
    rawStageName.value = "A sincronizar mods"
    rawSubDetail.value = "A carregar o Pack Oficial NoHesi e mapa do servidor..."
    hasDeterminateProgress.value = false
  } else if (lower.startsWith("downloading resource")) {
    rawStageName.value = "A transferir recursos"
    rawSubDetail.value = msg.replace(/^downloading resource/i, "Recurso")
    hasDeterminateProgress.value = false
  } else {
    rawStageName.value = "A sincronizar servidor"
    rawSubDetail.value = msg
    hasDeterminateProgress.value = false
  }
  startMpSyncPoll()
}

function onBeamMpServerJoined() {
  mpSyncActive.value = false
  stopMpSyncPoll()
  if (!mapLoadingActive.value && (isActive.value || isVisible.value)) {
    deactivateOverlay()
  }
}

function onBeamMpServerLeave() {
  mpSyncActive.value = false
  stopMpSyncPoll()
  if (!mapLoadingActive.value && (isActive.value || isVisible.value)) {
    deactivateOverlay()
  }
}

async function hydrateMpSyncState() {
  if (mapLoadingActive.value) return
  try {
    const state = await nohesiOs.getBeamMPJoinState()
    if (mapLoadingActive.value) return
    if (state && state.isGoingMpSession === true && state.inMission !== true) {
      mpSyncActive.value = true
      mpSyncIdleChecks = 0
      activateOverlay("multiplayer_cancel")
      if (state.totalServerMods > 0) {
        applyMpModCountProgress(state)
      } else if (!rawStageName.value) {
        rawStageName.value = "A preparar mods do servidor"
        rawSubDetail.value = "A carregar carros oficiais e mapa da sessão BeamMP..."
      }
      startMpSyncPoll()
    }
  } catch (err) {
    // ignore startup hydration error
  }
}

function normalizeProgress(rawProgress) {
  const num = Number(rawProgress)
  if (!Number.isFinite(num) || num <= 0) {
    return null
  }
  if (num > 1) {
    return Math.min(100, Math.round(num))
  }
  return Math.max(1, Math.min(100, Math.round(num * 100)))
}

function onProgressUpdate(payload) {
  if (!payload || typeof payload !== "object") return

  const currentEntries = Array.isArray(payload.currentEntries) ? payload.currentEntries : []
  const historyEntries = Array.isArray(payload.historyEntries) ? payload.historyEntries : []

  const doneSet = new Set(completedStageKeys.value)
  for (const entry of historyEntries) {
    const key = matchStageKey(entry?.name) || matchStageKey(entry?.message)
    if (key) doneSet.add(key)
  }

  const primary = currentEntries[0] || null
  let nextActiveKey = ""

  for (const entry of currentEntries) {
    const key = matchStageKey(entry?.name) || matchStageKey(entry?.message)
    if (key) {
      nextActiveKey = key
      break
    }
  }

  if (activeStageKey.value && nextActiveKey && activeStageKey.value !== nextActiveKey) {
    doneSet.add(activeStageKey.value)
  }

  activeStageKey.value = nextActiveKey
  completedStageKeys.value = Array.from(doneSet)

  if (primary) {
    if (typeof primary.name === "string" && primary.name.trim()) {
      rawStageName.value = primary.name.trim()
    } else if (typeof primary.message === "string" && primary.message.trim()) {
      rawStageName.value = primary.message.trim()
    }

    if (typeof primary.message === "string" && primary.message.trim()) {
      rawSubDetail.value = primary.message.trim()
    } else if (historyEntries.length > 0) {
      const lastHist = historyEntries[historyEntries.length - 1]
      rawSubDetail.value = (lastHist?.message || lastHist?.name || "").trim()
    }

    const pct = normalizeProgress(primary.progress)
    if (pct !== null) {
      progressPercent.value = pct
      hasDeterminateProgress.value = true
    } else {
      progressPercent.value = 0
      hasDeterminateProgress.value = false
    }
  } else if (historyEntries.length > 0) {
    const lastHist = historyEntries[historyEntries.length - 1]
    if (!rawStageName.value && lastHist?.name) {
      rawStageName.value = String(lastHist.name).trim()
    }
    rawSubDetail.value = String(lastHist?.message || lastHist?.name || "").trim()
  }
}

async function cancelMultiplayerJoin() {
  if (cancelling.value) return
  cancelling.value = true
  clearCancelFallbackTimer()
  cancelFallbackTimerId = setTimeout(() => {
    cancelFallbackTimerId = null
    cancelling.value = false
  }, 4500)

  let cancelled = false
  try {
    const res = await nohesiOs.cancelMultiplayerJoin()
    if (res && typeof res === "object") {
      cancelled = res.ok !== false
    } else {
      cancelled = res !== false && res !== undefined && res !== null
    }
  } catch (err) {
    console.warn("[NoHesiLoading] nohesiOs.cancelMultiplayerJoin failed:", err)
    try {
      const fallbackFn = lua?.extensions?.multiplayer_sessionManager?.cancelJoiningSession
      if (typeof fallbackFn === "function") {
        const res = await fallbackFn()
        cancelled = res !== false
      }
    } catch (fallbackErr) {
      console.warn("[NoHesiLoading] cancelJoiningSession fallback failed:", fallbackErr)
    }
  }

  if (cancelled) {
    mpSyncActive.value = false
    stopMpSyncPoll()
    if (!mapLoadingActive.value) {
      deactivateOverlay()
    }
  } else {
    clearCancelFallbackTimer()
    cancelling.value = false
  }
}

function getScreenCoverRef() {
  const sc = screenCover?.default || screenCover
  return sc?.loadingScreen || screenCover?.loadingScreen || null
}

function onWorldReadyState(payload) {
  const readyState = typeof payload === "number"
    ? payload
    : Number(payload?.readyState ?? payload?.state ?? payload?.value)
  if (readyState === 2) {
    mapLoadingActive.value = false
    stopDomHydratePoll()
    if (!mpSyncActive.value && (isActive.value || isVisible.value)) {
      deactivateOverlay()
    } else if (!mpSyncActive.value) {
      scheduleBodyCoverRelease()
    }
  }
}

function hydrateInitialState() {
  try {
    const ls = getScreenCoverRef()
    const state = ls && typeof ls === "object" && "value" in ls ? ls.value : ls
    const active = Boolean(state?.active)
    const openDialog = typeof document !== "undefined"
      ? document.querySelector("dialog.loading-screen[open], dialog.loading-screen.loading-screen-progress")
      : null
    const isCustomOnly = Boolean(state?.custom) &&
      !document.querySelector("dialog.loading-screen.loading-screen-progress")

    if ((active && !isCustomOnly) || (Boolean(openDialog) && !isCustomOnly)) {
      mapLoadingActive.value = true
      mpSyncActive.value = false
      activateOverlay(state?.infobox || "")

      // If hydrated purely from an already-open DOM <dialog> before screenCover synced,
      // poll lightly so we always fade out cleanly once the dialog closes and never deadlock.
      if (!active && openDialog) {
        stopDomHydratePoll()
        let emptyTicks = 0
        domHydratePollTimerId = setInterval(() => {
          if (!mapLoadingActive.value || mpSyncActive.value) {
            stopDomHydratePoll()
            return
          }
          if (hasOpenVanillaLoadingDialog() || isScreenCoverActive()) {
            emptyTicks = 0
            return
          }
          emptyTicks += 1
          if (emptyTicks >= 2) {
            stopDomHydratePoll()
            mapLoadingActive.value = false
            if (!mpSyncActive.value) {
              deactivateOverlay()
            }
          }
        }, 400)
      }
    }
  } catch (err) {
    // ignore screenCover hydration errors
  }
}

function setupScreenCoverWatcher() {
  try {
    const ls = getScreenCoverRef()
    if (!ls || typeof ls !== "object") return
    stopScreenCoverWatch = watch(
      () => ("value" in ls ? ls.value : ls),
      (state) => {
        if (!state || typeof state !== "object" || state.custom || !state.active) {
          mapLoadingActive.value = false
          if (!mpSyncActive.value && (isActive.value || isVisible.value)) {
            deactivateOverlay()
          }
        } else if (state.active && !state.custom && !mapLoadingActive.value) {
          mapLoadingActive.value = true
          mpSyncActive.value = false
          stopMpSyncPoll()
          activateOverlay(state.infobox || "")
        }
      },
      { deep: true }
    )
  } catch (err) {
    // ignore non-reactive screenCover guard errors
  }
}

onMounted(() => {
  ensureCoverStyleTag()
  events.on("LoadingScreen", onLoadingScreen)
  events.on("WorldReadyState", onWorldReadyState)
  events.on("worldReadyState", onWorldReadyState)
  events.on("UpdateLoadingProgressV2", onProgressUpdate)
  events.on("LoadingInfo", onBeamMpLoadingInfo)
  events.on("onBeamMPServerJoined", onBeamMpServerJoined)
  events.on("onBeamMPServerLeave", onBeamMpServerLeave)
  hydrateInitialState()
  hydrateMpSyncState()
  setupScreenCoverWatcher()
})

onUnmounted(() => {
  stopTipTimer()
  stopMpSyncPoll()
  stopDomHydratePoll()
  clearFadeTimer()
  clearCoverReleaseTimer()
  clearCancelFallbackTimer()
  if (typeof stopScreenCoverWatch === "function") {
    stopScreenCoverWatch()
    stopScreenCoverWatch = null
  }
  events.off("LoadingScreen", onLoadingScreen)
  events.off("WorldReadyState", onWorldReadyState)
  events.off("worldReadyState", onWorldReadyState)
  events.off("UpdateLoadingProgressV2", onProgressUpdate)
  events.off("LoadingInfo", onBeamMpLoadingInfo)
  events.off("onBeamMPServerJoined", onBeamMpServerJoined)
  events.off("onBeamMPServerLeave", onBeamMpServerLeave)
  setBodyCover(false)
  removeCoverStyleTag()
})
</script>

<style scoped>
.nh-load-root {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  background-color: #090b0e;
  color: #f4f6f8;
  font-family: var(--nh-font, "Inter", "Segoe UI", Roboto, Arial, sans-serif);
  padding: 0 24px;
  box-sizing: border-box;
  overflow: hidden;
  opacity: 1;
  pointer-events: auto;
  user-select: none;
  transition: opacity 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-load-root.nh-load-fading {
  opacity: 0;
  pointer-events: none;
}

.nh-load-top-sweep {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 3;
}

.nh-load-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  pointer-events: none;
}

.nh-load-scrim-v {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(9, 11, 14, 0.44) 0%,
    rgba(9, 11, 14, 0.16) 30%,
    rgba(9, 11, 14, 0.36) 64%,
    rgba(9, 11, 14, 0.94) 100%
  );
  pointer-events: none;
}

.nh-load-scrim-h {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    #090b0e 0%,
    rgba(9, 11, 14, 0.84) 34%,
    rgba(9, 11, 14, 0.38) 68%,
    rgba(9, 11, 14, 0.72) 100%
  );
  pointer-events: none;
}

/* Unified Ultrawide-Safe Grid (Matches Boot Splash & Main Menu) */
.nh-load-shell {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  width: clamp(1120px, 84vw, 1680px);
  max-width: 100%;
  height: 100%;
  margin: 0 auto;
  padding: clamp(28px, 4vh, 52px) 0 clamp(32px, 5vh, 58px);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.nh-load-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.nh-load-brand {
  display: flex;
  align-items: center;
  gap: 11px;
}

.nh-load-accent {
  width: 3px;
  height: 20px;
  border-radius: 1px;
  background-color: #e11d48;
  flex-shrink: 0;
}

.nh-load-wordmark {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.2em;
  line-height: 1;
  color: #ffffff;
  text-transform: uppercase;
}

.nh-load-version {
  padding: 3px 7px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0f1218;
  font-family: var(--nh-mono, Consolas, monospace);
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #94a3b8;
}

.nh-load-top-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.nh-load-mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background-color: #0d1016;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #f4f6f8;
}

.nh-load-mode-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: #ffffff;
  flex-shrink: 0;
}

.nh-load-mode-pill.is-mp {
  border-color: rgba(16, 185, 129, 0.35);
  color: #d1fae5;
}

.nh-load-mode-pill.is-mp .nh-load-mode-dot {
  background-color: #10b981;
}

.nh-load-mode-pill.is-solo .nh-load-mode-dot {
  background-color: #e11d48;
}

.nh-load-mode-pill.is-menu .nh-load-mode-dot {
  background-color: #94a3b8;
}

.nh-load-cancel-btn {
  pointer-events: all !important;
  cursor: pointer;
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid rgba(225, 29, 72, 0.45);
  background-color: #141821;
  color: #fecdd3;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}

.nh-load-cancel-btn:hover:not(:disabled) {
  border-color: #e11d48;
  background-color: rgba(225, 29, 72, 0.22);
  color: #ffffff;
}

.nh-load-cancel-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

/* Mid-Left Editorial Session Context */
.nh-load-hero {
  margin: auto 0;
  max-width: 780px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.nh-load-kicker {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #cbd5e1;
}

.nh-load-kicker-bar {
  width: 3px;
  height: 13px;
  border-radius: 1px;
  background-color: #e11d48;
  flex-shrink: 0;
}

.nh-load-title {
  margin: 0;
  font-size: clamp(32px, 3vw, 46px);
  font-weight: 900;
  letter-spacing: -0.025em;
  line-height: 1.06;
  color: #ffffff;
}

.nh-load-meta-strip {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  margin-top: 4px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0d1016;
  overflow: hidden;
}

.nh-load-meta-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-left: 1px solid rgba(255, 255, 255, 0.08);
}

.nh-load-meta-item:first-child {
  border-left: 0;
}

.nh-load-meta-k {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #64748b;
}

.nh-load-meta-v {
  font-size: 12px;
  font-weight: 600;
  color: #f4f6f8;
}

.nh-load-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.85fr);
  gap: clamp(28px, 3.5vw, 56px);
  align-items: end;
}

.nh-load-progress-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.nh-load-stage-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

.nh-load-stage-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.2;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nh-load-percent {
  flex-shrink: 0;
  font-family: var(--nh-mono, Consolas, monospace);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
  color: #ffffff;
}

.nh-load-detail {
  margin: 5px 0 0;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.4;
  color: #94a3b8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nh-load-track {
  position: relative;
  width: 100%;
  height: 3px;
  margin-top: 16px;
  border-radius: 9999px;
  background-color: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}

.nh-load-fill {
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, #e11d48 0%, #ffffff 100%);
  transform-origin: left center;
  will-change: transform;
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-load-sweep {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 32%;
  background: linear-gradient(
    90deg,
    rgba(225, 29, 72, 0) 0%,
    #e11d48 45%,
    #ffffff 100%
  );
  will-change: transform;
  animation: nhLoadingSweep 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

@keyframes nhLoadingSweep {
  0% {
    transform: translateX(-110%);
  }
  100% {
    transform: translateX(410%);
  }
}

.nh-load-stages {
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
}

.nh-load-stage-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.nh-load-stage-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.18);
  transition: background-color 180ms ease;
}

.nh-load-stage-label {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #64748b;
  transition: color 180ms ease;
}

.nh-load-stage-item.is-done .nh-load-stage-dot {
  background-color: #ffffff;
}

.nh-load-stage-item.is-done .nh-load-stage-label {
  color: #94a3b8;
}

.nh-load-stage-item.is-active .nh-load-stage-dot {
  background-color: #e11d48;
  animation: nhStagePulse 1.4s ease-in-out infinite;
}

.nh-load-stage-item.is-active .nh-load-stage-label {
  color: #ffffff;
  font-weight: 700;
}

@keyframes nhStagePulse {
  0%, 100% {
    opacity: 0.7;
    transform: scale(0.9);
  }
  50% {
    opacity: 1;
    transform: scale(1.45);
  }
}

.nh-tip-fade-enter-active {
  transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-tip-fade-leave-active {
  transition: opacity 160ms ease-in, transform 160ms ease-in;
}

.nh-tip-fade-enter-from {
  opacity: 0;
  transform: translate3d(0, 6px, 0);
}

.nh-tip-fade-leave-to {
  opacity: 0;
  transform: translate3d(0, -5px, 0);
}

.nh-load-tip-card {
  box-sizing: border-box;
  padding: 18px 20px;
  border-radius: 10px;
  background-color: #0d1016;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.nh-load-tip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-load-tip-tag {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: #e11d48;
}

.nh-load-tip-index {
  font-family: var(--nh-mono, Consolas, monospace);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
  color: #64748b;
}

.nh-load-tip-text {
  margin: 8px 0 0;
  min-height: 40px;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.55;
  color: #cbd5e1;
}

@media (max-width: 960px) {
  .nh-load-bottom {
    grid-template-columns: 1fr;
    gap: 24px;
  }
}
</style>
