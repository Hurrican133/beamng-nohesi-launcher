<template>
  <div
    ref="rootRef"
    class="nh-map-root"
    :class="{ 'is-embedded': embedded }"
    :role="embedded ? 'region' : 'dialog'"
    aria-label="NoHesi Mapa Interativo"
  >
    <!-- Fullscreen 240 FPS Vector Canvas Stage -->
    <div ref="stageRef" class="nh-map-stage">
      <canvas
        ref="canvasRef"
        class="nh-map-canvas"
        :class="{ 'is-grabbing': isDragging, 'is-pointer': isHoveringMarker && !isDragging }"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @pointerleave="onPointerLeave"
        @wheel.prevent="onWheel"
        @dblclick.prevent="onDoubleClick"
        @contextmenu.prevent="onContextMenu"
      ></canvas>
    </div>

    <!-- Top Floating Header Bar (Standalone Fullscreen Mode) -->
    <header v-if="!embedded" class="nh-map-header">
      <div class="nh-map-header-left">
        <div class="nh-map-brand">
          <span class="nh-brand-bar" aria-hidden="true" />
          <span class="nh-brand-wordmark">NOHESI</span>
          <span class="nh-brand-sep" aria-hidden="true">·</span>
          <span class="nh-brand-sub">MAPA INTERATIVO</span>
        </div>

        <span class="nh-v-sep" aria-hidden="true" />

        <div class="nh-level-meta">
          <span class="nh-level-badge">{{ levelTitle }}</span>
          <span v-if="isC1 && loopEnabled" class="nh-loop-pill">
            <span class="nh-pulse-dot nh-dot-emerald" aria-hidden="true" />
            <span>LOOP SHUTOKO</span>
          </span>
        </div>
      </div>

      <!-- Layer Filter Pills -->
      <nav class="nh-layer-pills" aria-label="Camadas do mapa">
        <button
          type="button"
          class="nh-pill"
          :class="{ 'is-on': layers.spawns }"
          @click="toggleLayer('spawns')"
        >
          <span class="nh-pill-dot nh-dot-white" aria-hidden="true" />
          <span>Spawns</span>
          <span class="nh-pill-count nh-num">{{ spawns.length }}</span>
        </button>

        <button
          type="button"
          class="nh-pill"
          :class="{ 'is-on': layers.friends, 'is-accent-emerald': isMultiplayer && friends.length > 0 }"
          @click="toggleLayer('friends')"
        >
          <span class="nh-pill-dot nh-dot-emerald" aria-hidden="true" />
          <span>Amigos</span>
          <span class="nh-pill-count nh-num">{{ friends.length }}</span>
        </button>

        <button
          type="button"
          class="nh-pill"
          :class="{ 'is-on': layers.traffic }"
          @click="toggleLayer('traffic')"
        >
          <span class="nh-pill-dot nh-dot-sky" aria-hidden="true" />
          <span>Tráfego</span>
          <span class="nh-pill-count nh-num">{{ trafficCount }}</span>
        </button>

        <button
          type="button"
          class="nh-pill"
          :class="{ 'is-on': layers.speedTraps }"
          @click="toggleLayer('speedTraps')"
        >
          <span class="nh-pill-dot nh-dot-amber" aria-hidden="true" />
          <span>Radares</span>
          <span class="nh-pill-count nh-num">{{ speedTraps.length }}</span>
        </button>

        <button
          type="button"
          class="nh-pill"
          :class="{ 'is-on': layers.barriers }"
          @click="toggleLayer('barriers')"
        >
          <span class="nh-pill-dot nh-dot-crimson" aria-hidden="true" />
          <span>Barreiras</span>
          <span class="nh-pill-count nh-num">{{ barriers.length }}</span>
        </button>
      </nav>

      <!-- Header Right Actions -->
      <div class="nh-map-header-right">
        <button
          type="button"
          class="nh-classic-btn"
          title="Abrir o mapa 3D clássico do BeamNG"
          @click="openVanillaBigMap"
        >
          Mapa 3D Clássico
        </button>

        <button type="button" class="nh-close-btn" @click="closeMap">
          <span>Fechar</span>
          <kbd>M</kbd>
          <kbd>ESC</kbd>
        </button>
      </div>
    </header>

    <!-- Compact Floating Top Bar (Embedded Mode inside NoHesi OS Shell) -->
    <div v-else class="nh-map-embedded-bar">
      <div class="nh-embedded-left">
        <span v-if="isC1 && loopEnabled" class="nh-loop-pill">
          <span class="nh-pulse-dot nh-dot-emerald" aria-hidden="true" />
          <span>LOOP SHUTOKO</span>
        </span>

        <nav class="nh-layer-pills" aria-label="Camadas do mapa">
          <button
            type="button"
            class="nh-pill"
            :class="{ 'is-on': layers.spawns }"
            @click="toggleLayer('spawns')"
          >
            <span class="nh-pill-dot nh-dot-white" aria-hidden="true" />
            <span>Spawns</span>
            <span class="nh-pill-count nh-num">{{ spawns.length }}</span>
          </button>

          <button
            type="button"
            class="nh-pill"
            :class="{ 'is-on': layers.friends, 'is-accent-emerald': isMultiplayer && friends.length > 0 }"
            @click="toggleLayer('friends')"
          >
            <span class="nh-pill-dot nh-dot-emerald" aria-hidden="true" />
            <span>Amigos</span>
            <span class="nh-pill-count nh-num">{{ friends.length }}</span>
          </button>

          <button
            type="button"
            class="nh-pill"
            :class="{ 'is-on': layers.traffic }"
            @click="toggleLayer('traffic')"
          >
            <span class="nh-pill-dot nh-dot-sky" aria-hidden="true" />
            <span>Tráfego</span>
            <span class="nh-pill-count nh-num">{{ trafficCount }}</span>
          </button>

          <button
            type="button"
            class="nh-pill"
            :class="{ 'is-on': layers.speedTraps }"
            @click="toggleLayer('speedTraps')"
          >
            <span class="nh-pill-dot nh-dot-amber" aria-hidden="true" />
            <span>Radares</span>
            <span class="nh-pill-count nh-num">{{ speedTraps.length }}</span>
          </button>

          <button
            type="button"
            class="nh-pill"
            :class="{ 'is-on': layers.barriers }"
            @click="toggleLayer('barriers')"
          >
            <span class="nh-pill-dot nh-dot-crimson" aria-hidden="true" />
            <span>Barreiras</span>
            <span class="nh-pill-count nh-num">{{ barriers.length }}</span>
          </button>
        </nav>
      </div>

      <button
        type="button"
        class="nh-classic-btn nh-classic-compact"
        title="Abrir o mapa 3D clássico do BeamNG"
        @click="openVanillaBigMap"
      >
        Mapa 3D
      </button>
    </div>

    <!-- Subtle Geometry Loading Pill -->
    <Transition name="nh-fade">
      <div v-if="loadingGeometry" class="nh-loading-pill" role="status">
        <span class="nh-pulse-dot nh-dot-sky" aria-hidden="true" />
        <span>A carregar mapa vetorial...</span>
      </div>
    </Transition>

    <!-- Compact Collapsible Left Quick-Jump Sidebar (260px) -->
    <aside class="nh-sidebar-wrap" :class="{ 'is-collapsed': sidebarCollapsed }">
      <div class="nh-sidebar">
        <div class="nh-sidebar-head">
          <div class="nh-search-box">
            <svg
              class="nh-search-ico"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
            </svg>
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="text"
              class="nh-search-input"
              placeholder="Pesquisar PA, amigo ou radar..."
              autocomplete="off"
              spellcheck="false"
              @focus="setCEFTyping(true)"
              @blur="setCEFTyping(false)"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="nh-search-clear"
              aria-label="Limpar pesquisa"
              @click="clearSearch"
            >
              ✕
            </button>
          </div>
        </div>

        <div class="nh-sidebar-body">
          <!-- Online Friends Group -->
          <section v-if="showFriendsSection" class="nh-jump-group">
            <div class="nh-group-head">
              <span class="nh-group-title">
                <span class="nh-pill-dot nh-dot-emerald" aria-hidden="true" />
                Amigos Online
              </span>
              <span class="nh-group-count nh-num">{{ filteredFriends.length }}</span>
            </div>

            <div v-if="filteredFriends.length === 0" class="nh-group-empty">
              Nenhum amigo encontrado.
            </div>
            <button
              v-for="fr in filteredFriends"
              :key="'fr-' + fr.vehId"
              type="button"
              class="nh-jump-item"
              :class="{ 'is-selected': isItemSelected('friend', fr.vehId) }"
              @click="jumpToEntity('friend', fr)"
            >
              <span class="nh-item-accent nh-accent-emerald" aria-hidden="true" />
              <div class="nh-item-copy">
                <strong class="nh-item-name">{{ fr.name || "Piloto" }}</strong>
                <span class="nh-item-sub nh-num">
                  {{ Math.round(fr.speedKmh || 0) }} km/h · {{ formatDistFromPlayer(fr.x, fr.y) }}
                </span>
              </div>
            </button>
          </section>

          <!-- Spawn Zones / PA Group -->
          <section class="nh-jump-group">
            <div class="nh-group-head">
              <span class="nh-group-title">
                <span class="nh-pill-dot nh-dot-white" aria-hidden="true" />
                Pontos de Spawn / PA
              </span>
              <div class="nh-group-meta">
                <button
                  v-if="!isSpawnSaveLocked"
                  type="button"
                  class="nh-save-spawn-btn"
                  :disabled="savingSpawn || actionBusy"
                  title="Guardar a posição atual do veículo como ponto de spawn"
                  @click="executeSaveCurrentSpawn"
                >
                  {{ savingSpawn ? "..." : "+ Guardar" }}
                </button>
                <span class="nh-group-count nh-num">{{ filteredSpawns.length }}</span>
              </div>
            </div>

            <div v-if="filteredSpawns.length === 0" class="nh-group-empty">
              Sem pontos de spawn disponíveis.
            </div>
            <button
              v-for="sp in filteredSpawns"
              :key="'sp-' + sp.id"
              type="button"
              class="nh-jump-item"
              :class="{
                'is-selected': isItemSelected('spawn', sp.id),
                'is-active-spawn': sp.isActive,
              }"
              @click="jumpToEntity('spawn', sp)"
            >
              <span
                class="nh-item-accent"
                :class="sp.isActive ? 'nh-accent-crimson' : sp.custom ? 'nh-accent-sky' : 'nh-accent-white'"
                aria-hidden="true"
              />
              <div class="nh-item-copy">
                <strong class="nh-item-name">{{ sp.name || sp.id }}</strong>
                <span class="nh-item-sub nh-num">
                  <template v-if="sp.isActive">Ativo · </template>
                  {{ formatDistFromPlayer(sp.x, sp.y) }}
                </span>
              </div>
            </button>
          </section>

          <!-- Speed Traps Group -->
          <section v-if="filteredSpeedTraps.length > 0 || speedTraps.length > 0" class="nh-jump-group">
            <div class="nh-group-head">
              <span class="nh-group-title">
                <span class="nh-pill-dot nh-dot-amber" aria-hidden="true" />
                Radares (Speed Traps)
              </span>
              <span class="nh-group-count nh-num">{{ filteredSpeedTraps.length }}</span>
            </div>

            <div v-if="filteredSpeedTraps.length === 0" class="nh-group-empty">
              Nenhum radar corresponde à pesquisa.
            </div>
            <button
              v-for="trap in filteredSpeedTraps"
              :key="'st-' + trap.id"
              type="button"
              class="nh-jump-item"
              :class="{ 'is-selected': isItemSelected('speedTrap', trap.id) }"
              @click="jumpToEntity('speedTrap', trap)"
            >
              <span class="nh-item-accent nh-accent-amber" aria-hidden="true" />
              <div class="nh-item-copy">
                <strong class="nh-item-name">{{ trap.name || trap.id }}</strong>
                <span class="nh-item-sub nh-num">
                  <template v-if="trap.recordKmh > 0">{{ Math.round(trap.recordKmh) }} km/h · </template>
                  <template v-else>Sem recorde · </template>
                  {{ formatDistFromPlayer(trap.x, trap.y) }}
                </span>
              </div>
            </button>
          </section>

          <!-- Active Barriers Group (when present) -->
          <section v-if="filteredBarriers.length > 0" class="nh-jump-group">
            <div class="nh-group-head">
              <span class="nh-group-title">
                <span class="nh-pill-dot nh-dot-crimson" aria-hidden="true" />
                Barreiras Ativas
              </span>
              <span class="nh-group-count nh-num">{{ filteredBarriers.length }}</span>
            </div>

            <button
              v-for="bar in filteredBarriers"
              :key="'bar-' + bar.id"
              type="button"
              class="nh-jump-item"
              :class="{ 'is-selected': isItemSelected('barrier', bar.id) }"
              @click="jumpToEntity('barrier', bar)"
            >
              <span class="nh-item-accent nh-accent-crimson" aria-hidden="true" />
              <div class="nh-item-copy">
                <strong class="nh-item-name">{{ bar.label || bar.id }}</strong>
                <span class="nh-item-sub nh-num">
                  {{ bar.isCustom ? "Extra" : "Loop Shutoko" }} · {{ formatDistFromPlayer(bar.x, bar.y) }}
                </span>
              </div>
            </button>
          </section>
        </div>

        <div class="nh-sidebar-foot">
          <span>Clique esquerdo: selecionar</span>
          <span>Clique direito: GPS rápido</span>
        </div>
      </div>

      <!-- Collapse / Expand Rail Handle -->
      <button
        type="button"
        class="nh-sidebar-toggle"
        :title="sidebarCollapsed ? 'Expandir lista rápida' : 'Recolher lista rápida'"
        @click="sidebarCollapsed = !sidebarCollapsed"
      >
        <svg
          class="nh-toggle-chevron"
          :class="{ 'is-flipped': sidebarCollapsed }"
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path d="M10 3.5L5.5 8L10 12.5" />
        </svg>
      </button>
    </aside>

    <!-- Anchored Bottom-Center Selection Action Card -->
    <Transition name="nh-card-pop">
      <section
        v-if="selectedDetails"
        class="nh-action-card"
        :class="'is-kind-' + selectedDetails.type"
        aria-live="polite"
      >
        <div class="nh-card-info">
          <div class="nh-card-kicker-row">
            <span class="nh-card-kicker">{{ selectedDetails.kicker }}</span>
            <span
              v-if="selectedDetails.badge"
              class="nh-card-badge nh-num"
              :class="selectedDetails.badgeClass"
            >
              {{ selectedDetails.badge }}
            </span>
          </div>
          <h3 class="nh-card-title">{{ selectedDetails.title }}</h3>
          <p class="nh-card-meta nh-num">{{ selectedDetails.subtitle }}</p>
        </div>

        <div class="nh-card-actions">
          <!-- Spawn Actions -->
          <template v-if="selectedDetails.type === 'spawn'">
            <button
              type="button"
              class="nh-btn-primary"
              :disabled="actionBusy"
              @click="executeTeleportToSpawn(selectedDetails.raw)"
            >
              Teleportar
            </button>
            <button
              type="button"
              class="nh-btn-gps"
              :disabled="actionBusy"
              @click="executeSetGps(selectedDetails.x, selectedDetails.y, selectedDetails.z, selectedDetails.title)"
            >
              Definir GPS
            </button>
          </template>

          <!-- Friend Actions -->
          <template v-else-if="selectedDetails.type === 'friend'">
            <button
              type="button"
              class="nh-btn-primary"
              :disabled="actionBusy"
              @click="executeTeleportToFriend(selectedDetails.raw)"
            >
              Ir para Amigo
            </button>
            <button
              type="button"
              class="nh-btn-gps"
              :disabled="actionBusy"
              @click="executeSetGps(selectedDetails.x, selectedDetails.y, selectedDetails.z, selectedDetails.title)"
            >
              Definir GPS
            </button>
          </template>

          <!-- Speed Trap Actions -->
          <template v-else-if="selectedDetails.type === 'speedTrap'">
            <button
              type="button"
              class="nh-btn-primary"
              :disabled="actionBusy"
              @click="executeSetGps(selectedDetails.x, selectedDetails.y, selectedDetails.z, selectedDetails.title)"
            >
              Definir GPS
            </button>
            <button
              type="button"
              class="nh-btn-secondary"
              :disabled="actionBusy"
              @click="executeTeleportToWorldPos(selectedDetails.x, selectedDetails.y, selectedDetails.z, selectedDetails.title)"
            >
              Teleportar Perto
            </button>
          </template>

          <!-- Barrier Actions -->
          <template v-else-if="selectedDetails.type === 'barrier'">
            <button
              type="button"
              class="nh-btn-primary"
              :disabled="actionBusy"
              @click="executeSetGps(selectedDetails.x, selectedDetails.y, selectedDetails.z, selectedDetails.title)"
            >
              Definir GPS
            </button>
            <button
              type="button"
              class="nh-btn-secondary"
              :disabled="actionBusy"
              @click="executeTeleportToWorldPos(selectedDetails.x, selectedDetails.y, selectedDetails.z, selectedDetails.title)"
            >
              Teleportar Perto
            </button>
          </template>

          <!-- Any Highway / Map Point Actions -->
          <template v-else>
            <button
              type="button"
              class="nh-btn-primary"
              :disabled="actionBusy"
              @click="executeSetGps(selectedDetails.x, selectedDetails.y, selectedDetails.z, 'Ponto no Mapa')"
            >
              Definir GPS
            </button>
            <button
              type="button"
              class="nh-btn-secondary"
              :disabled="actionBusy"
              @click="executeTeleportToWorldPos(selectedDetails.x, selectedDetails.y, selectedDetails.z, 'Ponto Selecionado')"
            >
              Teleportar Aqui
            </button>
          </template>

          <button
            type="button"
            class="nh-card-close"
            title="Fechar seleção"
            aria-label="Fechar seleção"
            @click="clearSelection"
          >
            ✕
          </button>
        </div>
      </section>
    </Transition>

    <!-- Subtle Gamepad / Wheel Hint Pill -->
    <Transition name="nh-fade">
      <div
        v-if="inputMode !== 'keyboard'"
        class="nh-gp-hint-pill"
        :class="{ 'is-pan-mode': mapPanMode, 'has-action-card': Boolean(selectedDetails) }"
        role="status"
      >
        <span class="nh-gp-hint-dot" aria-hidden="true" />
        <template v-if="mapPanMode">
          <span>MODO MAPA · D-Pad Mover · ✕ Teleportar · △ Centrar · □ Lista · L2/R2 Zoom</span>
        </template>
        <template v-else>
          <span>△ Centrar · □ Modo Mapa · L2/R2 Zoom</span>
        </template>
      </div>
    </Transition>

    <!-- Bottom-Right Navigation Controls -->
    <div class="nh-map-controls">
      <Transition name="nh-fade">
        <button
          v-if="hasGpsTarget"
          type="button"
          class="nh-ctrl-btn nh-ctrl-gps"
          :disabled="actionBusy"
          @click="executeClearGps"
        >
          <span class="nh-pulse-dot nh-dot-sky" aria-hidden="true" />
          <span>Limpar GPS</span>
          <span v-if="gpsDistanceLabel" class="nh-ctrl-meta nh-num">{{ gpsDistanceLabel }}</span>
        </button>
      </Transition>

      <button
        type="button"
        class="nh-ctrl-btn"
        title="Centrar câmara no teu veículo"
        @click="centerOnPlayer(false)"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="2" x2="12" y2="6" />
          <line x1="12" y1="18" x2="12" y2="22" />
          <line x1="2" y1="12" x2="6" y2="12" />
          <line x1="18" y1="12" x2="22" y2="12" />
        </svg>
        <span>Centrar em Mim</span>
        <span v-if="playerSpeedKmh > 0" class="nh-ctrl-meta nh-num">{{ playerSpeedKmh }} km/h</span>
      </button>

      <button
        type="button"
        class="nh-ctrl-btn"
        title="Enquadrar todo o mapa"
        @click="fitMapBounds(false)"
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
        <span>Ver Tudo</span>
      </button>

      <div class="nh-zoom-group" role="group" aria-label="Controlos de zoom">
        <button type="button" class="nh-zoom-btn" title="Aumentar zoom" @click="stepZoom(1.45)">
          +
        </button>
        <button type="button" class="nh-zoom-btn" title="Reduzir zoom" @click="stepZoom(1 / 1.45)">
          −
        </button>
      </div>
    </div>

    <!-- Subtle Action Toast -->
    <Transition name="nh-toast-pop">
      <div v-if="toast.visible" class="nh-toast" :class="'toast-' + toast.kind" role="status">
        {{ toast.text }}
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from "vue"
import { useBridge } from "@/bridge"
import { nohesiMain, nohesiMap, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"
import { inputMode, registerTabNavHandler, useGamepadNav } from "../shared/useGamepadNav.js"

const props = defineProps({
  embedded: { type: Boolean, default: false },
  canSaveSpawn: { type: Boolean, default: null },
})

const emit = defineEmits(["close"])

const { events } = useBridge()

// DOM Refs
const rootRef = ref(null)
const stageRef = ref(null)
const canvasRef = ref(null)
const searchInputRef = ref(null)
const isStandaloneOpen = ref(!props.embedded)
const standaloneMapTab = ref("map")

if (!props.embedded) {
  useGamepadNav({
    rootRef,
    activeTabRef: standaloneMapTab,
    isOpenRef: isStandaloneOpen,
    onBack: closeMap,
    onToggleMap: closeMap,
  })
}

// UI Chrome Reactive State (updated cleanly only on events/user actions — NEVER inside rAF)
const loadingGeometry = ref(true)
const levelTitle = ref("Mapa Interativo")
const isC1 = ref(false)
const loopEnabled = ref(false)
const isMultiplayer = ref(false)
const sidebarCollapsed = ref(false)
const sidebarOpen = computed(() => !sidebarCollapsed.value)
const searchQuery = ref("")
const actionBusy = ref(false)
const savingSpawn = ref(false)
const fallbackCanEditSpawns = ref(true)
let spawnPermissionFetched = false
const isDragging = ref(false)
const isHoveringMarker = ref(false)
const mapPanMode = ref(false)

const isSpawnSaveLocked = computed(() => {
  if (props.canSaveSpawn !== null) {
    return !props.canSaveSpawn
  }
  return isMultiplayer.value && !fallbackCanEditSpawns.value
})

const layers = reactive({
  spawns: true,
  friends: true,
  traffic: true,
  speedTraps: true,
  barriers: true,
})

const spawns = ref([])
const friends = ref([])
const speedTraps = ref([])
const barriers = ref([])
const trafficCount = ref(0)
const playerSpeedKmh = ref(0)
const playerPosSnap = ref({ valid: false, x: 0, y: 0, z: 0 })
const hasGpsTarget = ref(false)
const gpsPathLength = ref(0)
const selectedItem = ref(null) // { type: 'spawn'|'friend'|'speedTrap'|'barrier'|'point', id?, x, y, z, snapshot? }
const toast = ref({ visible: false, kind: "info", text: "" })

// ============================================================================
// High-Frequency 240 FPS Canvas State (Plain JS — ZERO Vue Reactivity Overhead)
// ============================================================================
let ctx = null
let resizeObserver = null
let rafId = 0
let isUnmounted = false
let closingMap = false
let toastTimer = null

// Viewport metrics (CSS pixels)
let viewW = 1280
let viewH = 720
let viewDpr = 1

// Offscreen 2-tier static road bitmap caches (eliminates per-frame Path2D tessellation!)
const roadAtlas = {
  canvas: null,
  ctx: null,
  ready: false,
  loopKey: false,
  minX: 0,
  maxX: 0,
  minY: 0,
  maxY: 0,
  zoom: 0.1,
}

const hiResCache = {
  canvas: null,
  ctx: null,
  ready: false,
  loopKey: false,
  camX: 0,
  camY: 0,
  zoom: 0.1,
  w: 0,
  h: 0,
  settleMs: 0,
}

const labelWidthCache = new Map()

// Camera state (world meters, Y+ = North = Screen UP)
let camX = 0
let camY = 0
let camZoom = 0.24
let targetX = 0
let targetY = 0
let targetZoom = 0.24
let minZoom = 0.025
let maxZoom = 2.6
let hasFramedInitial = false
let hasFramedOnPlayer = false
let userInteracted = false
let mountTimeMs = 0

// Map bounds
const bounds = {
  valid: false,
  minX: -2000,
  maxX: 2000,
  minY: -2000,
  maxY: 2000,
}

// Pre-baked Path2D geometry buckets (stored in world X, -world Y)
const baked = {
  ready: false,
  hasAny: false,
  unpaved: null,
  secondary: null,
  highway: null,
  polylineCount: 0,
}

// Live interpolated entity buffers for silky 240 FPS movement
const livePlayer = {
  valid: false,
  x: 0,
  y: 0,
  z: 0,
  yawRad: 0,
  tx: 0,
  ty: 0,
  tz: 0,
  tYaw: 0,
  speedKmh: 0,
}

const liveFriendsMap = new Map() // vehId -> { vehId, name, x, y, z, yawRad, tx, ty, tz, tYaw, speedKmh, model }
let liveTrafficX = new Float64Array(0)
let liveTrafficY = new Float64Array(0)
let targetTrafficX = new Float64Array(0)
let targetTrafficY = new Float64Array(0)
let liveTrafficLen = 0

let liveSpawns = []
let liveSpeedTraps = []
let liveBarriers = []
let liveGpsTarget = null // { x, y, z }
let liveGpsRoute = new Float64Array(0) // flat [x0, y0, x1, y1, ...]
let liveIsC1 = false
let liveLoopEnabled = false

// Pointer & Hover state
let activePointerId = null
let dragStartX = 0
let dragStartY = 0
let lastPointerX = 0
let lastPointerY = 0
let dragMoved = false
let pointerInside = false
let pointerWorldX = 0
let pointerWorldY = 0
let hoveredKey = "" // e.g. "spawn:tatsumi"
let selectedKey = "" // mirror of selectedItem for zero-overhead canvas lookup
let liveMapPanMode = false
let unregisterMapNav = null

// Label collision scratch buffer (flat [x0, y0, x1, y1, ...])
const placedBoxes = []

// ============================================================================
// Helpers
// ============================================================================
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function finiteNum(v, fallback = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (diff < -Math.PI) diff += Math.PI * 2
  return a + diff * t
}

function worldToScreenX(wx) {
  return viewW * 0.5 + (wx - camX) * camZoom
}

function worldToScreenY(wy) {
  return viewH * 0.5 - (wy - camY) * camZoom
}

function screenToWorldX(sx) {
  return camX + (sx - viewW * 0.5) / camZoom
}

function screenToWorldY(sy) {
  return camY - (sy - viewH * 0.5) / camZoom
}

function formatDistanceMeters(distM) {
  if (!Number.isFinite(distM) || distM < 0) return "--"
  if (distM < 1000) return `${Math.round(distM)} m`
  return `${(distM / 1000).toFixed(distM < 10000 ? 2 : 1)} km`
}

function formatDistFromPlayer(x, y) {
  if (!playerPosSnap.value.valid) return "--"
  const dx = finiteNum(x) - playerPosSnap.value.x
  const dy = finiteNum(y) - playerPosSnap.value.y
  return formatDistanceMeters(Math.hypot(dx, dy))
}

function showToast(text, kind = "info") {
  if (!text || isUnmounted) return
  toast.value = { visible: true, kind, text }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value.visible = false
    toastTimer = null
  }, 2400)
}

function makeItemKey(type, id) {
  if (!type) return ""
  if (type === "point") return "point"
  return `${type}:${String(id)}`
}

// ============================================================================
// Computed Sidebar Lists & Live Selected Action Card
// ============================================================================
const normalizedQuery = computed(() => searchQuery.value.trim().toLowerCase())

const showFriendsSection = computed(() => isMultiplayer.value || friends.value.length > 0)

const filteredFriends = computed(() => {
  const q = normalizedQuery.value
  const list = friends.value
  if (!q) return list
  return list.filter(fr => String(fr.name || "").toLowerCase().includes(q))
})

const filteredSpawns = computed(() => {
  const q = normalizedQuery.value
  const list = spawns.value
  if (!q) return list
  return list.filter(
    sp =>
      String(sp.name || "").toLowerCase().includes(q) ||
      String(sp.id || "").toLowerCase().includes(q),
  )
})

const filteredSpeedTraps = computed(() => {
  const q = normalizedQuery.value
  const list = speedTraps.value
  if (!q) return list
  return list.filter(
    st =>
      String(st.name || "").toLowerCase().includes(q) ||
      String(st.recordHolder || "").toLowerCase().includes(q),
  )
})

const filteredBarriers = computed(() => {
  const q = normalizedQuery.value
  const list = barriers.value
  if (!q) return list
  return list.filter(
    b =>
      String(b.label || "").toLowerCase().includes(q) ||
      String(b.id || "").toLowerCase().includes(q),
  )
})

const gpsDistanceLabel = computed(() => {
  if (!hasGpsTarget.value) return ""
  if (gpsPathLength.value > 1) return formatDistanceMeters(gpsPathLength.value)
  if (liveGpsTarget && playerPosSnap.value.valid) {
    const d = Math.hypot(liveGpsTarget.x - playerPosSnap.value.x, liveGpsTarget.y - playerPosSnap.value.y)
    return formatDistanceMeters(d)
  }
  return ""
})

const selectedDetails = computed(() => {
  const sel = selectedItem.value
  if (!sel) return null

  if (sel.type === "spawn") {
    const live = spawns.value.find(s => String(s.id) === String(sel.id)) || sel.snapshot
    if (!live) return null
    const x = finiteNum(live.x)
    const y = finiteNum(live.y)
    const z = finiteNum(live.z)
    const dist = formatDistFromPlayer(x, y)
    return {
      type: "spawn",
      id: live.id,
      raw: live,
      x,
      y,
      z,
      kicker: live.custom ? "ZONA GUARDADA · SPAWN" : "ZONA DE SPAWN / PA",
      badge: live.isActive ? "ATIVA" : null,
      badgeClass: live.isActive ? "badge-crimson" : "",
      title: live.name || String(live.id),
      subtitle: `X ${Math.round(x)} · Y ${Math.round(y)} · ${dist}`,
    }
  }

  if (sel.type === "friend") {
    const live = friends.value.find(f => String(f.vehId) === String(sel.id)) || sel.snapshot
    if (!live) return null
    const x = finiteNum(live.x)
    const y = finiteNum(live.y)
    const z = finiteNum(live.z)
    const spd = Math.round(finiteNum(live.speedKmh))
    const dist = formatDistFromPlayer(x, y)
    return {
      type: "friend",
      id: live.vehId,
      raw: live,
      x,
      y,
      z,
      kicker: "AMIGO ONLINE · MULTIPLAYER",
      badge: `${spd} KM/H`,
      badgeClass: "badge-emerald",
      title: live.name || "Piloto",
      subtitle: `Distância: ${dist} · X ${Math.round(x)} · Y ${Math.round(y)}`,
    }
  }

  if (sel.type === "speedTrap") {
    const live = speedTraps.value.find(t => String(t.id) === String(sel.id)) || sel.snapshot
    if (!live) return null
    const x = finiteNum(live.x)
    const y = finiteNum(live.y)
    const z = finiteNum(live.z)
    const rec = Math.round(finiteNum(live.recordKmh))
    const holder = String(live.recordHolder || "").trim()
    const dist = formatDistFromPlayer(x, y)
    const recordText =
      rec > 0 ? `${rec} KM/H${holder ? " · " + holder : ""}` : "Sem recorde registado"
    return {
      type: "speedTrap",
      id: live.id,
      raw: live,
      x,
      y,
      z,
      kicker: "RADAR DE VELOCIDADE",
      badge: rec > 0 ? `${rec} KM/H` : "NOVO",
      badgeClass: "badge-amber",
      title: live.name || String(live.id),
      subtitle: `${recordText} · ${dist}`,
    }
  }

  if (sel.type === "barrier") {
    const live = barriers.value.find(b => String(b.id) === String(sel.id)) || sel.snapshot
    if (!live) return null
    const x = finiteNum(live.x)
    const y = finiteNum(live.y)
    const z = finiteNum(live.z)
    const dist = formatDistFromPlayer(x, y)
    const widthM = finiteNum(live.width, 0)
    return {
      type: "barrier",
      id: live.id,
      raw: live,
      x,
      y,
      z,
      kicker: live.isCustom ? "BARREIRA PERSONALIZADA" : "BARREIRA LOOP SHUTOKO",
      badge: live.isCustom ? "EXTRA" : "BLOQUEADA",
      badgeClass: "badge-crimson",
      title: live.label || String(live.id),
      subtitle: `${widthM > 0 ? `Largura ${widthM.toFixed(1)}m · ` : ""}X ${Math.round(x)} · Y ${Math.round(y)} · ${dist}`,
    }
  }

  // Generic clicked highway / map point
  const x = finiteNum(sel.x)
  const y = finiteNum(sel.y)
  const z = sel.z != null && Number.isFinite(Number(sel.z)) ? Number(sel.z) : null
  const dist = formatDistFromPlayer(x, y)
  return {
    type: "point",
    id: "point",
    raw: sel,
    x,
    y,
    z,
    kicker: "PONTO NA AUTOESTRADA",
    badge: dist !== "--" ? dist : null,
    badgeClass: "badge-sky",
    title: `X ${Math.round(x)} · Y ${Math.round(y)}`,
    subtitle: "Snap automático à estrada e altitude mais próxima",
  }
})

function isItemSelected(type, id) {
  const sel = selectedItem.value
  return Boolean(sel && sel.type === type && String(sel.id) === String(id))
}

function setSelection(next) {
  selectedItem.value = next
  selectedKey = next ? makeItemKey(next.type, next.id) : ""
}

function clearSelection() {
  setSelection(null)
}

// ============================================================================
// Geometry Pre-Baking (Supports BOTH Tuple & Object Polyline Shapes)
// ============================================================================
function extractFlatCoords(rawPts) {
  if (!Array.isArray(rawPts) || rawPts.length === 0) return null
  const first = rawPts[0]
  if (typeof first === "number") {
    return rawPts.length >= 4 ? rawPts : null
  }
  // Defensive support if points are [{x,y}, ...] or [[x,y], ...]
  const flat = []
  for (let i = 0; i < rawPts.length; i++) {
    const p = rawPts[i]
    if (Array.isArray(p) && p.length >= 2) {
      const x = Number(p[0])
      const y = Number(p[1])
      if (Number.isFinite(x) && Number.isFinite(y)) {
        flat.push(x, y)
      }
    } else if (p && typeof p === "object") {
      const x = Number(p.x)
      const y = Number(p.y)
      if (Number.isFinite(x) && Number.isFinite(y)) {
        flat.push(x, y)
      }
    }
  }
  return flat.length >= 4 ? flat : null
}

function parsePolylineEntry(entry) {
  if (!entry) return null
  if (Array.isArray(entry)) {
    // Tuple: [widthM, oneWay01, paved01, [x0, y0, ...]]
    const widthM = finiteNum(entry[0], 6)
    const oneWay = Boolean(entry[1])
    const paved = entry[2] !== undefined ? Boolean(entry[2]) : true
    const pts = extractFlatCoords(entry[3])
    if (!pts) return null
    return { widthM, oneWay, paved, pts }
  }
  if (typeof entry === "object") {
    // Object: { widthM, oneWay, paved, pts }
    const widthM = finiteNum(entry.widthM ?? entry.width, 6)
    const oneWay = Boolean(entry.oneWay ?? entry.oneWay01)
    const pavedRaw = entry.paved ?? entry.paved01
    const paved = pavedRaw !== undefined ? Boolean(pavedRaw) : true
    const pts = extractFlatCoords(entry.pts ?? entry.points)
    if (!pts) return null
    return { widthM, oneWay, paved, pts }
  }
  return null
}

function appendPolylineToPath(path, pts) {
  const x0 = pts[0]
  const y0 = pts[1]
  if (!Number.isFinite(x0) || !Number.isFinite(y0)) return
  path.moveTo(x0, -y0)
  for (let i = 2; i < pts.length; i += 2) {
    const x = pts[i]
    const y = pts[i + 1]
    if (Number.isFinite(x) && Number.isFinite(y)) {
      path.lineTo(x, -y)
    }
  }
}

function bakeGeometry(geo) {
  if (!geo || typeof geo !== "object") return

  const rawTitle = String(geo.levelTitle || geo.levelId || "Mapa Interativo").trim()
  levelTitle.value = rawTitle || "Mapa Interativo"

  const c1Flag = Boolean(geo.isC1 || String(geo.levelId || "").toLowerCase() === "c1")
  isC1.value = c1Flag
  liveIsC1 = c1Flag

  const rawLines = toLuaArray(geo.polylines)
  const parsed = []
  let calcMinX = Infinity
  let calcMaxX = -Infinity
  let calcMinY = Infinity
  let calcMaxY = -Infinity
  let highwayCount = 0

  for (let i = 0; i < rawLines.length; i++) {
    const item = parsePolylineEntry(rawLines[i])
    if (!item) continue
    parsed.push(item)
    if (item.paved && (item.oneWay || item.widthM >= 10.5)) {
      highwayCount++
    }
    const pts = item.pts
    for (let j = 0; j < pts.length; j += 2) {
      const x = pts[j]
      const y = pts[j + 1]
      if (x < calcMinX) calcMinX = x
      if (x > calcMaxX) calcMaxX = x
      if (y < calcMinY) calcMinY = y
      if (y > calcMaxY) calcMaxY = y
    }
  }

  // Fallback promotion on two-way circuit/rural maps with zero oneWay expressways
  const promoteThreshold = highwayCount > 0 ? 10.5 : 7.5

  const pUnpaved = new Path2D()
  const pSecondary = new Path2D()
  const pHighway = new Path2D()

  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i]
    if (!item.paved) {
      appendPolylineToPath(pUnpaved, item.pts)
    } else if (item.oneWay || item.widthM >= promoteThreshold) {
      appendPolylineToPath(pHighway, item.pts)
    } else {
      appendPolylineToPath(pSecondary, item.pts)
    }
  }

  baked.unpaved = pUnpaved
  baked.secondary = pSecondary
  baked.highway = pHighway
  baked.polylineCount = parsed.length
  baked.hasAny = parsed.length > 0
  baked.ready = true

  // Update bounds
  const b = geo.bounds
  const bMinX = Number(b?.minX)
  const bMaxX = Number(b?.maxX)
  const bMinY = Number(b?.minY)
  const bMaxY = Number(b?.maxY)

  if (
    Number.isFinite(bMinX) &&
    Number.isFinite(bMaxX) &&
    Number.isFinite(bMinY) &&
    Number.isFinite(bMaxY) &&
    bMaxX > bMinX &&
    bMaxY > bMinY
  ) {
    bounds.minX = bMinX
    bounds.maxX = bMaxX
    bounds.minY = bMinY
    bounds.maxY = bMaxY
    bounds.valid = true
  } else if (Number.isFinite(calcMinX) && calcMaxX > calcMinX && calcMaxY > calcMinY) {
    bounds.minX = calcMinX
    bounds.maxX = calcMaxX
    bounds.minY = calcMinY
    bounds.maxY = calcMaxY
    bounds.valid = true
  }

  recomputeZoomLimits()
  rebuildRoadAtlas()
  invalidateHiResCache()

  if (!hasFramedInitial) {
    if (livePlayer.valid) {
      centerOnPlayer(true)
    } else if (bounds.valid) {
      fitMapBounds(true)
    }
  }
}

function recomputeZoomLimits() {
  if (!bounds.valid) {
    minZoom = 0.025
    maxZoom = 2.6
    return
  }
  const spanX = Math.max(400, bounds.maxX - bounds.minX)
  const spanY = Math.max(400, bounds.maxY - bounds.minY)
  const fitX = (viewW * 0.78) / spanX
  const fitY = (viewH * 0.78) / spanY
  const fitAll = Math.min(fitX, fitY)
  minZoom = clamp(fitAll * 0.62, 0.008, 0.25)
  maxZoom = 2.8
  targetZoom = clamp(targetZoom, minZoom, maxZoom)
  camZoom = clamp(camZoom, minZoom, maxZoom)
}

function getComfortablePlayerZoom() {
  const base = liveIsC1 ? 0.22 : 0.34
  return clamp(base, Math.max(minZoom * 1.35, 0.08), 0.55)
}

function centerOnPlayer(instant = false) {
  if (!livePlayer.valid) {
    fitMapBounds(instant)
    return
  }
  const nextZoom = getComfortablePlayerZoom()
  targetX = livePlayer.tx
  targetY = livePlayer.ty
  targetZoom = nextZoom
  hasFramedInitial = true
  hasFramedOnPlayer = true
  if (instant) {
    camX = targetX
    camY = targetY
    // Subtle micro zoom-in reveal on instant open
    camZoom = clamp(nextZoom * 0.88, minZoom, maxZoom)
  }
}

function fitMapBounds(instant = false) {
  if (!bounds.valid) return
  const cx = (bounds.minX + bounds.maxX) * 0.5
  const cy = (bounds.minY + bounds.maxY) * 0.5
  const spanX = Math.max(400, bounds.maxX - bounds.minX)
  const spanY = Math.max(400, bounds.maxY - bounds.minY)
  const padLeft = sidebarCollapsed.value ? 60 : 280
  const availW = Math.max(320, viewW - padLeft - 80)
  const availH = Math.max(240, viewH - 150)
  const fitZoom = clamp(Math.min(availW / spanX, availH / spanY) * 0.92, minZoom, maxZoom)

  // Slight horizontal offset when sidebar is expanded so map centers visually in open stage
  const visualOffsetWorldX = sidebarCollapsed.value ? 0 : -(120 / fitZoom)
  targetX = cx + visualOffsetWorldX
  targetY = cy
  targetZoom = fitZoom
  hasFramedInitial = true
  if (instant) {
    camX = targetX
    camY = targetY
    camZoom = targetZoom
  }
}

function focusWorldPoint(wx, wy, desiredZoom = null) {
  userInteracted = true
  const z = clamp(desiredZoom ?? Math.max(targetZoom, 0.44), minZoom, maxZoom)
  targetX = wx
  targetY = wy
  targetZoom = z
}

function stepZoom(factor) {
  userInteracted = true
  targetZoom = clamp(targetZoom * factor, minZoom, maxZoom)
}

function setMapPanMode(enabled) {
  const next = Boolean(enabled)
  mapPanMode.value = next
  liveMapPanMode = next
}

function findNearestSpawnToCenter(maxScreenRadiusPx = 75) {
  if (!liveSpawns.length) return null
  const cx = viewW * 0.5
  const cy = viewH * 0.5
  let best = null
  let bestDistSq = maxScreenRadiusPx * maxScreenRadiusPx
  for (let i = 0; i < liveSpawns.length; i++) {
    const sp = liveSpawns[i]
    const dx = worldToScreenX(sp.x) - cx
    const dy = worldToScreenY(sp.y) - cy
    const dSq = dx * dx + dy * dy
    if (dSq <= bestDistSq) {
      bestDistSq = dSq
      best = sp
    }
  }
  return best
}

function handleMapGamepadNav(evt) {
  if (!evt || isUnmounted) return false
  const action = evt.action
  const alt = evt.alt

  // L2/R2 or dedicated zoom actions work in both sidebar mode and map pan mode
  if (action === "zoom_in" || alt === "zoom_in") {
    stepZoom(evt.repeatCount > 0 ? 1.18 : 1.28)
    return true
  }
  if (action === "zoom_out" || alt === "zoom_out") {
    stepZoom(1 / (evt.repeatCount > 0 ? 1.18 : 1.28))
    return true
  }

  // △ -> Center map on player
  if (action === "action_y") {
    centerOnPlayer(false)
    return true
  }

  // □ -> Toggle between sidebar focus mode and map pan mode
  if (action === "action_x") {
    setMapPanMode(!mapPanMode.value)
    showToast(
      mapPanMode.value
        ? "Modo Mapa: D-Pad move, ✕ teleporta"
        : "Modo Lista: navegação por botões",
      "info",
    )
    return true
  }

  // In map pan mode, D-Pad smoothly pans the canvas and ✕ teleports to nearest spawn / selected point
  if (mapPanMode.value) {
    if (action === "up" || action === "down" || action === "left" || action === "right") {
      userInteracted = true
      const panPx = evt.repeatCount > 0 ? 96 : 128
      const panWorld = panPx / Math.max(0.015, camZoom)
      if (action === "up") targetY += panWorld
      else if (action === "down") targetY -= panWorld
      else if (action === "left") targetX -= panWorld
      else if (action === "right") targetX += panWorld
      return true
    }

    if (action === "confirm") {
      const sel = selectedDetails.value
      if (sel) {
        if (sel.type === "spawn") {
          executeTeleportToSpawn(sel.raw)
        } else if (sel.type === "friend") {
          executeTeleportToFriend(sel.raw)
        } else {
          executeTeleportToWorldPos(sel.x, sel.y, sel.z, sel.title)
        }
        return true
      }

      const nearSpawn = findNearestSpawnToCenter(75)
      if (nearSpawn) {
        executeTeleportToSpawn(nearSpawn)
        return true
      }

      executeTeleportToWorldPos(
        camX,
        camY,
        livePlayer.valid ? livePlayer.z : null,
        "Ponto do Mapa",
      )
      return true
    }

    if (action === "back") {
      setMapPanMode(false)
      return true
    }
  }

  return false
}

// ============================================================================
// Live Entities & GPS Stream Ingestion
// ============================================================================
function applyEntitiesPayload(data) {
  if (!data || typeof data !== "object" || isUnmounted) return

  if (data.isC1 !== undefined) {
    const c1Val = Boolean(data.isC1)
    isC1.value = c1Val
    liveIsC1 = c1Val
  }
  if (data.loopEnabled !== undefined) {
    const lpVal = Boolean(data.loopEnabled)
    loopEnabled.value = lpVal
    if (liveLoopEnabled !== lpVal) {
      liveLoopEnabled = lpVal
      if (baked.hasAny) {
        rebuildRoadAtlas()
        invalidateHiResCache()
      }
    }
  }
  if (data.isMultiplayer !== undefined) {
    const nextMp = Boolean(data.isMultiplayer)
    isMultiplayer.value = nextMp
    if (nextMp && props.canSaveSpawn === null && !spawnPermissionFetched) {
      syncSpawnSavePermission()
    }
  }

  // Player
  if (data.player && typeof data.player === "object") {
    const px = Number(data.player.x)
    const py = Number(data.player.y)
    const pz = Number(data.player.z)
    if (Number.isFinite(px) && Number.isFinite(py)) {
      const yaw = finiteNum(data.player.yawRad, livePlayer.tYaw)
      const spd = Math.max(0, finiteNum(data.player.speedKmh, 0))
      const jumped = !livePlayer.valid || Math.hypot(px - livePlayer.x, py - livePlayer.y) > 140
      livePlayer.tx = px
      livePlayer.ty = py
      livePlayer.tz = Number.isFinite(pz) ? pz : 0
      livePlayer.tYaw = yaw
      livePlayer.speedKmh = spd
      if (jumped) {
        livePlayer.x = px
        livePlayer.y = py
        livePlayer.z = livePlayer.tz
        livePlayer.yawRad = yaw
      }
      livePlayer.valid = true

      playerSpeedKmh.value = Math.round(spd)
      playerPosSnap.value = { valid: true, x: px, y: py, z: livePlayer.tz }

      // Initial framing onto player if user hasn't dragged yet
      if (!hasFramedOnPlayer && !userInteracted && performance.now() - mountTimeMs < 2000) {
        centerOnPlayer(!hasFramedInitial)
      }
    }
  }

  // Friends (smoothly interpolated per vehId)
  if (data.friends !== undefined) {
    const rawFriends = toLuaArray(data.friends)
    const normalizedFriends = []
    const activeIds = new Set()

    for (let i = 0; i < rawFriends.length; i++) {
      const f = rawFriends[i]
      if (!f || typeof f !== "object") continue
      const x = Number(f.x)
      const y = Number(f.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      const vehId = f.vehId ?? f.id ?? i
      const key = String(vehId)
      const z = finiteNum(f.z, 0)
      const yawRad = finiteNum(f.yawRad, 0)
      const speedKmh = Math.max(0, finiteNum(f.speedKmh, 0))
      const name = String(f.name || "Piloto")
      const model = String(f.model || f.vehicleModel || "")

      activeIds.add(key)
      const existing = liveFriendsMap.get(key)
      if (existing && Math.hypot(x - existing.x, y - existing.y) < 160) {
        existing.tx = x
        existing.ty = y
        existing.tz = z
        existing.tYaw = yawRad
        existing.speedKmh = speedKmh
        existing.name = name
        existing.model = model
      } else {
        liveFriendsMap.set(key, {
          vehId,
          name,
          model,
          x,
          y,
          z,
          yawRad,
          tx: x,
          ty: y,
          tz: z,
          tYaw: yawRad,
          speedKmh,
        })
      }

      normalizedFriends.push({ vehId, name, model, x, y, z, yawRad, speedKmh })
    }

    for (const k of liveFriendsMap.keys()) {
      if (!activeIds.has(k)) liveFriendsMap.delete(k)
    }
    friends.value = normalizedFriends
  }

  // AI Traffic (flat [x1, y1, z1, ...] or defensive object list)
  if (data.traffic !== undefined) {
    const rawTraffic = toLuaArray(data.traffic)
    let count = 0
    if (rawTraffic.length > 0 && typeof rawTraffic[0] === "number") {
      count = Math.floor(rawTraffic.length / 3)
      if (targetTrafficX.length !== count) {
        const nextLiveX = new Float64Array(count)
        const nextLiveY = new Float64Array(count)
        const nextTargetX = new Float64Array(count)
        const nextTargetY = new Float64Array(count)
        for (let i = 0; i < count; i++) {
          const x = finiteNum(rawTraffic[i * 3])
          const y = finiteNum(rawTraffic[i * 3 + 1])
          nextLiveX[i] = x
          nextLiveY[i] = y
          nextTargetX[i] = x
          nextTargetY[i] = y
        }
        liveTrafficX = nextLiveX
        liveTrafficY = nextLiveY
        targetTrafficX = nextTargetX
        targetTrafficY = nextTargetY
      } else {
        for (let i = 0; i < count; i++) {
          const x = finiteNum(rawTraffic[i * 3])
          const y = finiteNum(rawTraffic[i * 3 + 1])
          targetTrafficX[i] = x
          targetTrafficY[i] = y
          // Snap immediately if traffic vehicle recycled/reordered (> 65m jump in 0.25s)
          if (Math.hypot(x - liveTrafficX[i], y - liveTrafficY[i]) > 65) {
            liveTrafficX[i] = x
            liveTrafficY[i] = y
          }
        }
      }
    } else if (rawTraffic.length > 0 && typeof rawTraffic[0] === "object") {
      count = rawTraffic.length
      if (targetTrafficX.length !== count) {
        liveTrafficX = new Float64Array(count)
        liveTrafficY = new Float64Array(count)
        targetTrafficX = new Float64Array(count)
        targetTrafficY = new Float64Array(count)
        for (let i = 0; i < count; i++) {
          const x = finiteNum(rawTraffic[i]?.x)
          const y = finiteNum(rawTraffic[i]?.y)
          liveTrafficX[i] = x
          liveTrafficY[i] = y
          targetTrafficX[i] = x
          targetTrafficY[i] = y
        }
      } else {
        for (let i = 0; i < count; i++) {
          const x = finiteNum(rawTraffic[i]?.x)
          const y = finiteNum(rawTraffic[i]?.y)
          targetTrafficX[i] = x
          targetTrafficY[i] = y
          if (Math.hypot(x - liveTrafficX[i], y - liveTrafficY[i]) > 65) {
            liveTrafficX[i] = x
            liveTrafficY[i] = y
          }
        }
      }
    } else {
      count = 0
      liveTrafficX = new Float64Array(0)
      liveTrafficY = new Float64Array(0)
      targetTrafficX = new Float64Array(0)
      targetTrafficY = new Float64Array(0)
    }
    liveTrafficLen = count
    trafficCount.value = count
  }

  // Spawns
  if (data.spawns !== undefined) {
    const rawSpawns = toLuaArray(data.spawns)
    const list = []
    for (let i = 0; i < rawSpawns.length; i++) {
      const s = rawSpawns[i]
      if (!s || typeof s !== "object") continue
      const x = Number(s.x)
      const y = Number(s.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      list.push({
        id: s.id ?? `spawn_${i}`,
        name: String(s.name || s.id || "Spawn"),
        x,
        y,
        z: finiteNum(s.z, 0),
        isActive: Boolean(s.isActive),
        custom: Boolean(s.custom),
      })
    }
    liveSpawns = list
    spawns.value = list
  }

  // Speed Traps
  if (data.speedTraps !== undefined) {
    const rawTraps = toLuaArray(data.speedTraps)
    const list = []
    for (let i = 0; i < rawTraps.length; i++) {
      const t = rawTraps[i]
      if (!t || typeof t !== "object") continue
      const x = Number(t.x)
      const y = Number(t.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      list.push({
        id: t.id ?? `trap_${i}`,
        name: String(t.name || t.id || "Radar"),
        x,
        y,
        z: finiteNum(t.z, 0),
        recordKmh: Math.max(0, finiteNum(t.recordKmh, 0)),
        recordHolder: String(t.recordHolder || ""),
      })
    }
    liveSpeedTraps = list
    speedTraps.value = list
  }

  // Barriers
  if (data.barriers !== undefined) {
    const rawBarriers = toLuaArray(data.barriers)
    const list = []
    for (let i = 0; i < rawBarriers.length; i++) {
      const b = rawBarriers[i]
      if (!b || typeof b !== "object") continue
      const x = Number(b.x)
      const y = Number(b.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      list.push({
        id: b.id ?? `barrier_${i}`,
        label: String(b.label || b.id || "Barreira"),
        x,
        y,
        z: finiteNum(b.z, 0),
        width: Math.max(2, finiteNum(b.width, 8)),
        hx: finiteNum(b.hx, 0),
        hy: finiteNum(b.hy, 1),
        isCustom: Boolean(b.isCustom),
      })
    }
    liveBarriers = list
    barriers.value = list
  }

  // GPS Target & Path Length
  if (data.gpsTarget !== undefined) {
    if (
      data.gpsTarget &&
      typeof data.gpsTarget === "object" &&
      Number.isFinite(Number(data.gpsTarget.x)) &&
      Number.isFinite(Number(data.gpsTarget.y))
    ) {
      liveGpsTarget = {
        x: Number(data.gpsTarget.x),
        y: Number(data.gpsTarget.y),
        z: finiteNum(data.gpsTarget.z, 0),
      }
      hasGpsTarget.value = true
    } else {
      liveGpsTarget = null
      liveGpsRoute = new Float64Array(0)
      hasGpsTarget.value = false
    }
  }

  if (data.gpsPathLength !== undefined) {
    gpsPathLength.value = Math.max(0, finiteNum(data.gpsPathLength, 0))
  }
}

function onMapEntities(data) {
  applyEntitiesPayload(data)
}

function onGroundMarkersUpdate(data) {
  if (isUnmounted) return
  const raw = Array.isArray(data) ? data : data?.markers
  if (!Array.isArray(raw) || raw.length < 4) {
    if (!liveGpsTarget) {
      liveGpsRoute = new Float64Array(0)
    }
    return
  }
  const flat = extractFlatCoords(raw)
  if (!flat || flat.length < 4) {
    liveGpsRoute = new Float64Array(0)
    return
  }
  const arr = new Float64Array(flat.length)
  for (let i = 0; i < flat.length; i++) {
    arr[i] = flat[i]
  }
  liveGpsRoute = arr
  // If BeamNG already had a route before entities reported gpsTarget, sync target endpoint
  if (!liveGpsTarget && arr.length >= 4) {
    liveGpsTarget = {
      x: arr[arr.length - 2],
      y: arr[arr.length - 1],
      z: livePlayer.valid ? livePlayer.z : 0,
    }
    hasGpsTarget.value = true
  }
}

// ============================================================================
// Hit Testing & Pointer Interactions
// ============================================================================
function hitTestMarkers(sx, sy) {
  let best = null
  let bestDistSq = Infinity

  // 1. Friends (highest priority)
  if (layers.friends && liveFriendsMap.size > 0) {
    const rSq = 19 * 19
    for (const fr of liveFriendsMap.values()) {
      const dx = worldToScreenX(fr.x) - sx
      const dy = worldToScreenY(fr.y) - sy
      const dSq = dx * dx + dy * dy
      if (dSq <= rSq && dSq < bestDistSq) {
        bestDistSq = dSq
        best = { type: "friend", id: fr.vehId, x: fr.x, y: fr.y, z: fr.z, snapshot: { ...fr } }
      }
    }
    if (best) return best
  }

  // 2. Spawns
  if (layers.spawns && liveSpawns.length > 0) {
    const rSq = 19 * 19
    for (let i = 0; i < liveSpawns.length; i++) {
      const sp = liveSpawns[i]
      const dx = worldToScreenX(sp.x) - sx
      const dy = worldToScreenY(sp.y) - sy
      const dSq = dx * dx + dy * dy
      if (dSq <= rSq && dSq < bestDistSq) {
        bestDistSq = dSq
        best = { type: "spawn", id: sp.id, x: sp.x, y: sp.y, z: sp.z, snapshot: sp }
      }
    }
    if (best) return best
  }

  // 3. Speed Traps
  if (layers.speedTraps && liveSpeedTraps.length > 0) {
    const rSq = 17 * 17
    for (let i = 0; i < liveSpeedTraps.length; i++) {
      const st = liveSpeedTraps[i]
      const dx = worldToScreenX(st.x) - sx
      const dy = worldToScreenY(st.y) - sy
      const dSq = dx * dx + dy * dy
      if (dSq <= rSq && dSq < bestDistSq) {
        bestDistSq = dSq
        best = { type: "speedTrap", id: st.id, x: st.x, y: st.y, z: st.z, snapshot: st }
      }
    }
    if (best) return best
  }

  // 4. Barriers (adaptive hit radius so ~100 overview micro-ticks don't hijack empty highway clicks)
  if (layers.barriers && liveBarriers.length > 0) {
    const baseR = camZoom >= 0.22 ? 17 : camZoom >= 0.09 ? 13 : 9
    const baseRSq = baseR * baseR
    const hiRSq = 17 * 17
    for (let i = 0; i < liveBarriers.length; i++) {
      const b = liveBarriers[i]
      const dx = worldToScreenX(b.x) - sx
      const dy = worldToScreenY(b.y) - sy
      const dSq = dx * dx + dy * dy
      const limSq = b.isCustom || selectedKey === makeItemKey("barrier", b.id) ? hiRSq : baseRSq
      if (dSq <= limSq && dSq < bestDistSq) {
        bestDistSq = dSq
        best = { type: "barrier", id: b.id, x: b.x, y: b.y, z: b.z, snapshot: b }
      }
    }
    if (best) return best
  }

  return null
}

function getCanvasPoint(event) {
  const rect = canvasRef.value?.getBoundingClientRect()
  if (!rect) return { sx: 0, sy: 0 }
  return {
    sx: event.clientX - rect.left,
    sy: event.clientY - rect.top,
  }
}

function onPointerDown(event) {
  if (event.button !== 0) return
  if (document.activeElement === searchInputRef.value) {
    searchInputRef.value?.blur?.()
    setCEFTyping(false)
  }
  const { sx, sy } = getCanvasPoint(event)
  activePointerId = event.pointerId
  dragStartX = sx
  dragStartY = sy
  lastPointerX = sx
  lastPointerY = sy
  dragMoved = false
  isDragging.value = true
  try {
    canvasRef.value?.setPointerCapture?.(event.pointerId)
  } catch (err) {
    // ignore pointer capture issues
  }
}

function onPointerMove(event) {
  const { sx, sy } = getCanvasPoint(event)
  pointerInside = true
  pointerWorldX = screenToWorldX(sx)
  pointerWorldY = screenToWorldY(sy)

  if (activePointerId === event.pointerId && isDragging.value) {
    const dx = sx - lastPointerX
    const dy = sy - lastPointerY
    lastPointerX = sx
    lastPointerY = sy

    if (!dragMoved && Math.hypot(sx - dragStartX, sy - dragStartY) > 5) {
      dragMoved = true
      userInteracted = true
    }

    if (dragMoved) {
      targetX -= dx / camZoom
      targetY += dy / camZoom
    }
    return
  }

  const hit = hitTestMarkers(sx, sy)
  const nextKey = hit ? makeItemKey(hit.type, hit.id) : ""
  hoveredKey = nextKey
  const hovering = Boolean(nextKey)
  if (isHoveringMarker.value !== hovering) {
    isHoveringMarker.value = hovering
  }
}

function onPointerUp(event) {
  if (activePointerId !== event.pointerId) return
  const wasDrag = dragMoved
  const { sx, sy } = getCanvasPoint(event)
  activePointerId = null
  isDragging.value = false
  dragMoved = false
  try {
    canvasRef.value?.releasePointerCapture?.(event.pointerId)
  } catch (err) {
    // ignore
  }

  if (wasDrag) return

  userInteracted = true
  const hit = hitTestMarkers(sx, sy)
  if (hit) {
    setSelection(hit)
    return
  }

  // Clicked empty map / highway -> drop reticle & open highway Action Card
  const wx = screenToWorldX(sx)
  const wy = screenToWorldY(sy)
  setSelection({
    type: "point",
    id: "point",
    x: wx,
    y: wy,
    z: livePlayer.valid ? livePlayer.z : null,
  })
}

function onPointerCancel(event) {
  if (activePointerId === event.pointerId) {
    activePointerId = null
    isDragging.value = false
    dragMoved = false
  }
}

function onPointerLeave() {
  pointerInside = false
  hoveredKey = ""
  if (isHoveringMarker.value) {
    isHoveringMarker.value = false
  }
}

function onWheel(event) {
  userInteracted = true
  const { sx, sy } = getCanvasPoint(event)
  const cx = viewW * 0.5
  const cy = viewH * 0.5

  // Cursor-anchored world coordinate using target state so rapid wheel ticks never drift
  const anchorWorldX = targetX + (sx - cx) / targetZoom
  const anchorWorldY = targetY - (sy - cy) / targetZoom

  const normDelta = clamp(event.deltaY, -240, 240)
  const factor = Math.exp(-normDelta * 0.0018)
  const nextZoom = clamp(targetZoom * factor, minZoom, maxZoom)

  targetX = anchorWorldX - (sx - cx) / nextZoom
  targetY = anchorWorldY + (sy - cy) / nextZoom
  targetZoom = nextZoom
}

function onDoubleClick(event) {
  userInteracted = true
  const { sx, sy } = getCanvasPoint(event)
  const hit = hitTestMarkers(sx, sy)
  if (hit) {
    setSelection(hit)
    focusWorldPoint(hit.x, hit.y, Math.max(targetZoom * 1.6, 0.55))
    return
  }
  const wx = screenToWorldX(sx)
  const wy = screenToWorldY(sy)
  focusWorldPoint(wx, wy, clamp(targetZoom * 1.85, minZoom, maxZoom))
}

function onContextMenu(event) {
  const { sx, sy } = getCanvasPoint(event)
  const hit = hitTestMarkers(sx, sy)
  if (hit) {
    setSelection(hit)
    const label =
      hit.snapshot?.name || hit.snapshot?.label || "Destino Selecionado"
    executeSetGps(hit.x, hit.y, hit.z, label)
    return
  }
  const wx = screenToWorldX(sx)
  const wy = screenToWorldY(sy)
  const hintZ = livePlayer.valid ? livePlayer.z : null
  setSelection({ type: "point", id: "point", x: wx, y: wy, z: hintZ })
  executeSetGps(wx, wy, hintZ, "Ponto no Mapa")
}

// ============================================================================
// Sidebar & Action Card Commands
// ============================================================================
function toggleLayer(key) {
  if (key in layers) {
    layers[key] = !layers[key]
  }
}

function clearSearch() {
  searchQuery.value = ""
  searchInputRef.value?.focus?.()
}

function jumpToEntity(type, item) {
  if (!item) return
  if (type === "spawn" && !layers.spawns) layers.spawns = true
  if (type === "friend" && !layers.friends) layers.friends = true
  if (type === "speedTrap" && !layers.speedTraps) layers.speedTraps = true
  if (type === "barrier" && !layers.barriers) layers.barriers = true

  const id = type === "friend" ? item.vehId : item.id
  setSelection({
    type,
    id,
    x: finiteNum(item.x),
    y: finiteNum(item.y),
    z: finiteNum(item.z, 0),
    snapshot: item,
  })
  focusWorldPoint(finiteNum(item.x), finiteNum(item.y), Math.max(targetZoom, 0.45))
}

async function syncSpawnSavePermission() {
  if (props.canSaveSpawn !== null || spawnPermissionFetched) return
  spawnPermissionFetched = true
  try {
    const snap = await nohesiOs.getHubSnapshot()
    if (!isUnmounted && snap?.nohesi) {
      const n = snap.nohesi
      if (n.isMultiplayer) {
        fallbackCanEditSpawns.value = Boolean(n.isAdmin === true || n.isHost === true)
      } else {
        fallbackCanEditSpawns.value = true
      }
    }
  } catch (err) {
    // Lua saveCurrentSpawn still enforces requireAdminOrBlock()
  }
}

async function executeSaveCurrentSpawn() {
  if (isSpawnSaveLocked.value || savingSpawn.value || actionBusy.value) return
  savingSpawn.value = true
  setCEFTyping(false)
  try {
    const res = await nohesiMain.saveCurrentSpawn("")
    if (res === false || res?.ok === false) {
      showToast(res?.error || "Entra num veículo antes de guardar um spawn.", "error")
      return
    }
    showToast(
      isMultiplayer.value
        ? "Spawn enviado para sincronização com a sala."
        : "Spawn atual guardado no mapa!",
      "success",
    )
    try {
      const ent = await nohesiMap.getEntities()
      if (!isUnmounted && ent) {
        applyEntitiesPayload(ent)
      }
    } catch (_) {
      // 4 Hz stream will populate the saved spawn
    }
  } catch (err) {
    showToast(err?.message || "Não foi possível guardar o spawn atual.", "error")
  } finally {
    savingSpawn.value = false
  }
}

async function executeTeleportToSpawn(spawn) {
  if (!spawn || actionBusy.value) return
  actionBusy.value = true
  setCEFTyping(false)
  try {
    const tpFn =
      typeof nohesiOs?.teleportToSpawn === "function"
        ? nohesiOs.teleportToSpawn
        : nohesiMain?.teleportToSpawn
    if (typeof tpFn !== "function") {
      showToast("Teleporte de spawn indisponível.", "error")
      return
    }
    const res = await tpFn(spawn.id)
    if (res === false || res?.ok === false) {
      showToast(res?.error || "Não foi possível teleportar para este spawn.", "error")
      return
    }
    await closeMap()
  } catch (err) {
    showToast(err?.message || "Não foi possível teleportar para este spawn.", "error")
  } finally {
    actionBusy.value = false
  }
}

async function executeTeleportToFriend(friend) {
  if (!friend || actionBusy.value) return
  actionBusy.value = true
  setCEFTyping(false)
  try {
    const res = await nohesiMain.teleportToPlayer(friend.vehId)
    if (res === false || res?.ok === false) {
      showToast(res?.error || `Não foi possível ir para ${friend.name || "amigo"}.`, "error")
      return
    }
    await closeMap()
  } catch (err) {
    showToast(err?.message || `Não foi possível ir para ${friend.name || "amigo"}.`, "error")
  } finally {
    actionBusy.value = false
  }
}

async function executeTeleportToWorldPos(x, y, hintZ, label) {
  if (actionBusy.value) return
  actionBusy.value = true
  setCEFTyping(false)
  try {
    const res = await nohesiMap.teleportToWorldPos(x, y, hintZ)
    if (res === false || res?.ok === false) {
      showToast(res?.error || `Não foi possível teleportar para ${label || "este ponto"}.`, "error")
      return
    }
    // Backend closes nohesiBigMap on success; call closeMap defensively if still mounted
    if (!isUnmounted) {
      await closeMap()
    }
  } catch (err) {
    showToast(err?.message || "Não foi possível teleportar para este ponto.", "error")
  } finally {
    actionBusy.value = false
  }
}

async function executeSetGps(x, y, hintZ, label) {
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    const res = await nohesiMap.setGpsTarget(x, y, hintZ)
    if (res === false || res?.ok === false) {
      showToast(res?.error || "Não foi possível definir o destino GPS.", "error")
      return
    }
    const snappedX = Number.isFinite(Number(res?.x)) ? Number(res.x) : finiteNum(x)
    const snappedY = Number.isFinite(Number(res?.y)) ? Number(res.y) : finiteNum(y)
    const snappedZ = Number.isFinite(Number(res?.z)) ? Number(res.z) : finiteNum(hintZ, 0)
    liveGpsTarget = { x: snappedX, y: snappedY, z: snappedZ }
    if (selectedItem.value?.type === "point") {
      selectedItem.value = {
        ...selectedItem.value,
        x: snappedX,
        y: snappedY,
        z: snappedZ,
      }
    }
    hasGpsTarget.value = true
    showToast(`GPS definido para ${label || "destino"}.`, "success")
  } catch (err) {
    showToast(err?.message || "Não foi possível definir o destino GPS.", "error")
  } finally {
    actionBusy.value = false
  }
}

async function executeClearGps() {
  if (actionBusy.value) return
  actionBusy.value = true
  try {
    await nohesiMap.clearGpsTarget()
    liveGpsTarget = null
    liveGpsRoute = new Float64Array(0)
    hasGpsTarget.value = false
    gpsPathLength.value = 0
    showToast("Rota GPS limpa.", "info")
  } catch (err) {
    showToast(err?.message || "Não foi possível limpar o GPS.", "error")
  } finally {
    actionBusy.value = false
  }
}

async function openVanillaBigMap() {
  setCEFTyping(false)
  try {
    await nohesiMap.openVanillaBigMap()
  } catch (err) {
    showToast("Não foi possível abrir o Mapa 3D Clássico.", "error")
  }
}

async function closeMap() {
  if (closingMap) return
  closingMap = true
  setCEFTyping(false)
  try {
    if (props.embedded) {
      emit("close")
      return
    }
    isStandaloneOpen.value = false
    await nohesiMap.close()
  } catch (err) {
    if (!props.embedded && !isUnmounted) {
      isStandaloneOpen.value = true
    }
  } finally {
    closingMap = false
  }
}

// ============================================================================
// 240 FPS Canvas Renderer
// ============================================================================
function syncCanvasSize() {
  const stage = stageRef.value
  const canvas = canvasRef.value
  if (!stage || !canvas) return

  const rect = stage.getBoundingClientRect()
  const w = Math.max(1, Math.round(rect.width))
  const h = Math.max(1, Math.round(rect.height))
  // Cap DPR to 1 on high-res displays (>= 1440p / ultrawide) so CEF Canvas2D stays locked at native 1:1 pixels
  const rawDpr = window.devicePixelRatio || 1
  const dpr = w * h >= 2000000 ? 1 : Math.min(rawDpr, 1.5)

  viewW = w
  viewH = h
  viewDpr = dpr

  const targetW = Math.round(w * dpr)
  const targetH = Math.round(h * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }

  if (!ctx) {
    ctx = canvas.getContext("2d", { alpha: false, desynchronized: true })
  }

  invalidateHiResCache()
  recomputeZoomLimits()
}

function invalidateHiResCache() {
  hiResCache.ready = false
  hiResCache.settleMs = 0
}

function strokeRoadPaths(c, zoom) {
  c.lineCap = "round"
  c.lineJoin = "round"

  // Bucket 1: Unpaved / trails
  if (baked.unpaved) {
    c.strokeStyle = "rgba(71, 85, 105, 0.35)"
    c.lineWidth = clamp(4.0, 0.9 / zoom, 4.2 / zoom)
    c.stroke(baked.unpaved)
  }

  // Bucket 2: Secondary paved roads
  if (baked.secondary) {
    c.strokeStyle = "rgba(148, 163, 184, 0.45)"
    c.lineWidth = clamp(6.5, 1.35 / zoom, 7.2 / zoom)
    c.stroke(baked.secondary)
  }

  // Bucket 3: Main one-way highways / C1 Expressways
  if (baked.highway) {
    const hwW = clamp(10.5, 2.3 / zoom, 12.5 / zoom)
    c.strokeStyle = "rgba(6, 8, 12, 0.88)"
    c.lineWidth = hwW + 2.2 / zoom
    c.stroke(baked.highway)

    c.strokeStyle = "rgba(226, 232, 240, 0.82)"
    c.lineWidth = hwW
    c.stroke(baked.highway)
  }

  // Full 209.72 km Shutoko Infinite Loop Highlight (C1, Wangan, Yokohane, Daikoku, Bay Bridge, Minato Mirai)
  if (liveIsC1 && liveLoopEnabled && baked.highway) {
    const loopW = clamp(11.5, 2.8 / zoom, 13.5 / zoom)
    c.strokeStyle = "rgba(255, 255, 255, 0.14)"
    c.lineWidth = loopW + 4.5 / zoom
    c.stroke(baked.highway)

    c.strokeStyle = "rgba(255, 255, 255, 0.94)"
    c.lineWidth = loopW
    c.stroke(baked.highway)
  }
}

function rebuildRoadAtlas() {
  if (!baked.hasAny || !bounds.valid) {
    roadAtlas.ready = false
    return
  }
  const ATLAS_SIZE = 2048
  if (!roadAtlas.canvas) {
    roadAtlas.canvas = document.createElement("canvas")
    roadAtlas.canvas.width = ATLAS_SIZE
    roadAtlas.canvas.height = ATLAS_SIZE
    roadAtlas.ctx = roadAtlas.canvas.getContext("2d")
  }
  const ac = roadAtlas.ctx
  if (!ac) return

  const spanX = Math.max(400, bounds.maxX - bounds.minX)
  const spanY = Math.max(400, bounds.maxY - bounds.minY)
  const padX = spanX * 0.06
  const padY = spanY * 0.06
  const minX = bounds.minX - padX
  const maxX = bounds.maxX + padX
  const minY = bounds.minY - padY
  const maxY = bounds.maxY + padY
  const totalSpan = Math.max(maxX - minX, maxY - minY)
  const cx = (minX + maxX) * 0.5
  const cy = (minY + maxY) * 0.5
  const half = totalSpan * 0.5
  const atlasZoom = ATLAS_SIZE / totalSpan

  roadAtlas.minX = cx - half
  roadAtlas.maxX = cx + half
  roadAtlas.minY = cy - half
  roadAtlas.maxY = cy + half
  roadAtlas.zoom = atlasZoom
  roadAtlas.loopKey = liveLoopEnabled

  ac.setTransform(1, 0, 0, 1, 0, 0)
  ac.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE)
  ac.save()
  ac.translate(ATLAS_SIZE * 0.5, ATLAS_SIZE * 0.5)
  ac.scale(atlasZoom, atlasZoom)
  ac.translate(-cx, cy)
  strokeRoadPaths(ac, atlasZoom)
  ac.restore()

  roadAtlas.ready = true
}

function rebuildHiResCache() {
  if (!baked.hasAny) {
    hiResCache.ready = false
    return
  }
  const cw = Math.min(Math.max(1, Math.round(viewW * 1.15)), 1920)
  const ch = Math.min(Math.max(1, Math.round(viewH * 1.15)), 1080)
  const scaleRatio = cw / Math.max(1, viewW)

  if (!hiResCache.canvas) {
    hiResCache.canvas = document.createElement("canvas")
    hiResCache.ctx = hiResCache.canvas.getContext("2d")
  }
  if (hiResCache.canvas.width !== cw || hiResCache.canvas.height !== ch) {
    hiResCache.canvas.width = cw
    hiResCache.canvas.height = ch
  }
  const hc = hiResCache.ctx
  if (!hc) return

  const effZoom = camZoom * scaleRatio
  hc.setTransform(1, 0, 0, 1, 0, 0)
  hc.clearRect(0, 0, cw, ch)
  hc.save()
  hc.translate(cw * 0.5, ch * 0.5)
  hc.scale(effZoom, effZoom)
  hc.translate(-camX, camY)
  strokeRoadPaths(hc, effZoom)
  hc.restore()

  hiResCache.camX = camX
  hiResCache.camY = camY
  hiResCache.zoom = camZoom
  hiResCache.w = viewW
  hiResCache.h = viewH
  hiResCache.loopKey = liveLoopEnabled
  hiResCache.ready = true
}

function chooseGridStepMeters(zoom) {
  const candidates = [25, 50, 100, 250, 500, 1000, 2000, 5000]
  for (let i = 0; i < candidates.length; i++) {
    const px = candidates[i] * zoom
    if (px >= 72) return candidates[i]
  }
  return 5000
}

function drawTacticalGrid(c) {
  const step = chooseGridStepMeters(camZoom)
  const leftWorld = screenToWorldX(0)
  const rightWorld = screenToWorldX(viewW)
  const topWorld = screenToWorldY(0)
  const bottomWorld = screenToWorldY(viewH)

  const startX = Math.floor(leftWorld / step) * step
  const startY = Math.floor(bottomWorld / step) * step
  const majorStep = step * 4

  c.lineWidth = 1
  c.beginPath()
  for (let wx = startX; wx <= rightWorld; wx += step) {
    if (Math.abs(wx % majorStep) < 0.01) continue
    const sx = Math.round(worldToScreenX(wx)) + 0.5
    c.moveTo(sx, 0)
    c.lineTo(sx, viewH)
  }
  for (let wy = startY; wy <= topWorld; wy += step) {
    if (Math.abs(wy % majorStep) < 0.01) continue
    const sy = Math.round(worldToScreenY(wy)) + 0.5
    c.moveTo(0, sy)
    c.lineTo(viewW, sy)
  }
  c.strokeStyle = "rgba(255, 255, 255, 0.03)"
  c.stroke()

  // Subtle major grid lines every 4 cells
  c.beginPath()
  for (let wx = startX; wx <= rightWorld; wx += step) {
    if (Math.abs(wx % majorStep) >= 0.01) continue
    const sx = Math.round(worldToScreenX(wx)) + 0.5
    c.moveTo(sx, 0)
    c.lineTo(sx, viewH)
  }
  for (let wy = startY; wy <= topWorld; wy += step) {
    if (Math.abs(wy % majorStep) >= 0.01) continue
    const sy = Math.round(worldToScreenY(wy)) + 0.5
    c.moveTo(0, sy)
    c.lineTo(viewW, sy)
  }
  c.strokeStyle = "rgba(255, 255, 255, 0.055)"
  c.stroke()
}

function worldLineWidth(baseMeters, minPx, maxPx) {
  return clamp(baseMeters, minPx / camZoom, maxPx / camZoom)
}

function drawVectorRoads(c) {
  if (!baked.hasAny) return

  // Fast Path 1: Blit pre-rendered full-map atlas (~0.25ms vs ~60ms Path2D re-tessellation!)
  if (roadAtlas.ready && roadAtlas.canvas) {
    const x0 = worldToScreenX(roadAtlas.minX)
    const y0 = worldToScreenY(roadAtlas.maxY)
    const x1 = worldToScreenX(roadAtlas.maxX)
    const y1 = worldToScreenY(roadAtlas.minY)
    const dw = x1 - x0
    const dh = y1 - y0
    if (dw > 1 && dh > 1) {
      // If a crisp zoomed-in tile cache is valid and covers the current view, blit it directly
      if (
        hiResCache.ready &&
        hiResCache.canvas &&
        hiResCache.loopKey === liveLoopEnabled &&
        camZoom > roadAtlas.zoom * 1.25
      ) {
        const zRatio = camZoom / hiResCache.zoom
        if (zRatio >= 0.55 && zRatio <= 1.85) {
          const halfWorldW = (hiResCache.w * 0.5) / hiResCache.zoom
          const halfWorldH = (hiResCache.h * 0.5) / hiResCache.zoom
          const hx0 = worldToScreenX(hiResCache.camX - halfWorldW)
          const hy0 = worldToScreenY(hiResCache.camY + halfWorldH)
          const hx1 = worldToScreenX(hiResCache.camX + halfWorldW)
          const hy1 = worldToScreenY(hiResCache.camY - halfWorldH)
          const coversAll = hx0 <= 2 && hy0 <= 2 && hx1 >= viewW - 2 && hy1 >= viewH - 2
          if (!coversAll) {
            c.drawImage(roadAtlas.canvas, x0, y0, dw, dh)
          }
          c.drawImage(hiResCache.canvas, hx0, hy0, hx1 - hx0, hy1 - hy0)
          return
        }
      }
      c.drawImage(roadAtlas.canvas, x0, y0, dw, dh)
      return
    }
  }

  // Fallback if bounds were unavailable
  c.save()
  c.translate(viewW * 0.5, viewH * 0.5)
  c.scale(camZoom, camZoom)
  c.translate(-camX, camY)
  strokeRoadPaths(c, camZoom)
  c.restore()
}

function drawGpsLayer(c, timeSec) {
  if (liveGpsRoute.length >= 4) {
    c.save()
    c.lineCap = "round"
    c.lineJoin = "round"

    c.beginPath()
    c.moveTo(worldToScreenX(liveGpsRoute[0]), worldToScreenY(liveGpsRoute[1]))
    for (let i = 2; i < liveGpsRoute.length; i += 2) {
      c.lineTo(worldToScreenX(liveGpsRoute[i]), worldToScreenY(liveGpsRoute[i + 1]))
    }

    // Soft electric-sky glow stroke
    c.strokeStyle = "rgba(14, 165, 233, 0.28)"
    c.lineWidth = 7.5
    c.stroke()

    // Crisp solid cyan core
    c.strokeStyle = "#0EA5E9"
    c.lineWidth = 3.2
    c.stroke()

    // Animated flowing directional pulse dashes
    c.strokeStyle = "#BAE6FD"
    c.lineWidth = 1.6
    c.setLineDash([8, 12])
    c.lineDashOffset = -(timeSec * 42)
    c.stroke()
    c.restore()
  }

  if (liveGpsTarget) {
    const sx = worldToScreenX(liveGpsTarget.x)
    const sy = worldToScreenY(liveGpsTarget.y)
    if (sx > -40 && sx < viewW + 40 && sy > -40 && sy < viewH + 40) {
      const pulse = (timeSec * 0.85) % 1
      const ringR = 8 + pulse * 18
      const ringAlpha = (1 - pulse) * 0.65

      c.beginPath()
      c.arc(sx, sy, ringR, 0, Math.PI * 2)
      c.strokeStyle = `rgba(56, 189, 248, ${ringAlpha.toFixed(3)})`
      c.lineWidth = 1.6
      c.stroke()

      // Diamond GPS destination beacon
      c.save()
      c.translate(sx, sy)
      c.rotate(Math.PI * 0.25)
      c.fillStyle = "#06080C"
      c.strokeStyle = "#38BDF8"
      c.lineWidth = 2.2
      c.fillRect(-6, -6, 12, 12)
      c.strokeRect(-6, -6, 12, 12)
      c.fillStyle = "#E0F2FE"
      c.fillRect(-2.5, -2.5, 5, 5)
      c.restore()
    }
  }
}

function drawTrafficLayer(c) {
  if (!layers.traffic || liveTrafficLen === 0) return

  const haloR = clamp(3.5 + camZoom * 4.5, 4.4, 7.2)
  const coreR = clamp(2.0 + camZoom * 2.2, 2.3, 3.8)

  // Batch 1: soft glowing halo (1 draw call for all AI traffic cars!)
  c.beginPath()
  for (let i = 0; i < liveTrafficLen; i++) {
    const sx = worldToScreenX(liveTrafficX[i])
    const sy = worldToScreenY(liveTrafficY[i])
    if (sx < -12 || sx > viewW + 12 || sy < -12 || sy > viewH + 12) continue
    c.moveTo(sx + haloR, sy)
    c.arc(sx, sy, haloR, 0, Math.PI * 2)
  }
  c.fillStyle = "rgba(56, 189, 248, 0.2)"
  c.fill()

  // Batch 2: crisp slate-blue core dots
  c.beginPath()
  for (let i = 0; i < liveTrafficLen; i++) {
    const sx = worldToScreenX(liveTrafficX[i])
    const sy = worldToScreenY(liveTrafficY[i])
    if (sx < -12 || sx > viewW + 12 || sy < -12 || sy > viewH + 12) continue
    c.moveTo(sx + coreR, sy)
    c.arc(sx, sy, coreR, 0, Math.PI * 2)
  }
  c.fillStyle = "rgba(56, 189, 248, 0.72)"
  c.fill()
}

function canPlaceLabel(x0, y0, x1, y1, force) {
  if (force) {
    placedBoxes.push(x0, y0, x1, y1)
    return true
  }
  for (let i = 0; i < placedBoxes.length; i += 4) {
    if (
      x0 < placedBoxes[i + 2] &&
      x1 > placedBoxes[i] &&
      y0 < placedBoxes[i + 3] &&
      y1 > placedBoxes[i + 1]
    ) {
      return false
    }
  }
  placedBoxes.push(x0, y0, x1, y1)
  return true
}

function traceRoundedRect(c, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5)
  c.beginPath()
  if (typeof c.roundRect === "function") {
    c.roundRect(x, y, w, h, rad)
    return
  }
  c.moveTo(x + rad, y)
  c.lineTo(x + w - rad, y)
  c.quadraticCurveTo(x + w, y, x + w, y + rad)
  c.lineTo(x + w, y + h - rad)
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  c.lineTo(x + rad, y + h)
  c.quadraticCurveTo(x, y + h, x, y + h - rad)
  c.lineTo(x, y + rad)
  c.quadraticCurveTo(x, y, x + rad, y)
  c.closePath()
}

function drawPillTag(
  c,
  sx,
  sy,
  text,
  bgColor,
  borderColor,
  textColor,
  force = false,
  offsetAbove = 12,
  offsetBelow = 14,
) {
  c.font = '600 11px "Segoe UI", "Inter", Roboto, Arial, sans-serif'
  let textW = labelWidthCache.get(text)
  if (textW === undefined) {
    textW = c.measureText(text).width
    if (labelWidthCache.size > 256) labelWidthCache.clear()
    labelWidthCache.set(text, textW)
  }
  const padX = 7
  const boxW = textW + padX * 2
  const boxH = 20

  const topSafeY = props.embedded ? 66 : 74
  const bottomSafeY = viewH - 64
  const leftSafeX = sidebarOpen.value ? 286 : 14
  const rightSafeX = viewW - 14

  // Skip non-forced labels for markers hidden completely behind the expanded left sidebar
  if (!force && sidebarOpen.value && sx < leftSafeX - 20) {
    return false
  }

  let x0 = Math.round(sx - boxW * 0.5)
  const rightEdgeMax = Math.max(10, Math.min(viewW - boxW - 10, rightSafeX - boxW))
  const minX = sidebarOpen.value && sx >= leftSafeX - 20 ? Math.min(leftSafeX, rightEdgeMax) : 10
  x0 = Math.max(minX, Math.min(rightEdgeMax, x0))

  let y0 = Math.round(sy - offsetAbove - boxH)
  if (y0 < topSafeY) {
    y0 = Math.round(sy + offsetBelow)
  }
  const maxY = Math.max(topSafeY, bottomSafeY - boxH)
  y0 = Math.max(topSafeY, Math.min(maxY, y0))

  if (!canPlaceLabel(x0 - 3, y0 - 2, x0 + boxW + 3, y0 + boxH + 2, force)) {
    return false
  }

  c.fillStyle = bgColor
  c.strokeStyle = borderColor
  c.lineWidth = 1
  traceRoundedRect(c, x0, y0, boxW, boxH, 4)
  c.fill()
  c.stroke()

  c.fillStyle = textColor
  c.textAlign = "center"
  c.textBaseline = "middle"
  c.fillText(text, x0 + boxW * 0.5, y0 + boxH * 0.5 + 0.5)
  return true
}

function drawBarriersLayer(c, timeSec) {
  if (!layers.barriers || liveBarriers.length === 0) return

  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.2)
  const haloAlpha = 0.16 + pulse * 0.22
  const closeDetail = camZoom >= 0.22
  const mediumDetail = camZoom >= 0.09

  for (let i = 0; i < liveBarriers.length; i++) {
    const b = liveBarriers[i]
    const sx = worldToScreenX(b.x)
    const sy = worldToScreenY(b.y)
    if (sx < -32 || sx > viewW + 32 || sy < -32 || sy > viewH + 32) continue

    const key = makeItemKey("barrier", b.id)
    const isSel = selectedKey === key
    const isHov = hoveredKey === key
    const prominent = isSel || isHov || b.isCustom

    // Tier 1 (Overview < 0.09): ultra-clean crimson micro-ticks so ~103 barriers never clutter full Shutoko
    if (!mediumDetail && !prominent) {
      c.beginPath()
      c.arc(sx, sy, 2.3, 0, Math.PI * 2)
      c.fillStyle = "rgba(225, 29, 72, 0.82)"
      c.fill()
      continue
    }

    // Tier 2 (Medium 0.09..0.22): compact oriented ramp tick + crisp center cap (zero oversized blobs)
    if (!closeDetail && !prominent) {
      const hx = b.hx || 0
      const hy = b.hy || 1
      const len = Math.hypot(hx, hy) || 1
      const px = -hy / len
      const py = hx / len
      const halfPx = clamp(b.width * 0.5 * camZoom, 3.6, 8.5)
      c.beginPath()
      c.moveTo(sx - px * halfPx, sy + py * halfPx)
      c.lineTo(sx + px * halfPx, sy - py * halfPx)
      c.strokeStyle = "rgba(225, 29, 72, 0.92)"
      c.lineWidth = 2.4
      c.lineCap = "round"
      c.stroke()

      c.beginPath()
      c.arc(sx, sy, 2.6, 0, Math.PI * 2)
      c.fillStyle = "#16080D"
      c.fill()
      c.strokeStyle = "#FDA4AF"
      c.lineWidth = 1.1
      c.stroke()
      continue
    }

    // Tier 3 (Close >= 0.22, or Selected / Hovered / Custom): full oriented barrier bar + warning disc
    if (closeDetail || prominent) {
      const hx = b.hx || 0
      const hy = b.hy || 1
      const len = Math.hypot(hx, hy) || 1
      // Perpendicular across road in world XY -> screen (px, -py)
      const px = -hy / len
      const py = hx / len
      const halfPx = clamp(b.width * 0.5 * camZoom, 7, 26)
      c.beginPath()
      c.moveTo(sx - px * halfPx, sy + py * halfPx)
      c.lineTo(sx + px * halfPx, sy - py * halfPx)
      c.strokeStyle = "rgba(225, 29, 72, 0.9)"
      c.lineWidth = 3
      c.lineCap = "round"
      c.stroke()
    }

    // Pulsing crimson warning ring
    c.beginPath()
    c.arc(sx, sy, isSel || isHov ? 14 : 10.5 + pulse * 2.5, 0, Math.PI * 2)
    c.fillStyle = `rgba(225, 29, 72, ${haloAlpha.toFixed(3)})`
    c.fill()

    // Crisp dark warning disc + X icon
    const r = isSel || isHov ? 8.5 : 6.8
    c.beginPath()
    c.arc(sx, sy, r, 0, Math.PI * 2)
    c.fillStyle = "#16080D"
    c.fill()
    c.strokeStyle = isSel ? "#FFFFFF" : "#E11D48"
    c.lineWidth = isSel || isHov ? 2 : 1.6
    c.stroke()

    const xOff = r * 0.42
    c.beginPath()
    c.moveTo(sx - xOff, sy - xOff)
    c.lineTo(sx + xOff, sy + xOff)
    c.moveTo(sx + xOff, sy - xOff)
    c.lineTo(sx - xOff, sy + xOff)
    c.strokeStyle = "#FDA4AF"
    c.lineWidth = 1.6
    c.lineCap = "round"
    c.stroke()

    if (isSel || isHov || camZoom >= 0.52) {
      drawPillTag(
        c,
        sx,
        sy,
        b.label,
        "rgba(20, 8, 13, 0.94)",
        "rgba(225, 29, 72, 0.55)",
        "#FECDD3",
        isSel || isHov,
        13,
        14,
      )
    }
  }
}

function drawSpeedTrapsLayer(c) {
  if (!layers.speedTraps || liveSpeedTraps.length === 0) return

  for (let i = 0; i < liveSpeedTraps.length; i++) {
    const t = liveSpeedTraps[i]
    const sx = worldToScreenX(t.x)
    const sy = worldToScreenY(t.y)
    if (sx < -32 || sx > viewW + 32 || sy < -32 || sy > viewH + 32) continue

    const key = makeItemKey("speedTrap", t.id)
    const isSel = selectedKey === key
    const isHov = hoveredKey === key
    const size = isSel || isHov ? 7.5 : 6

    // Amber radar diamond
    c.save()
    c.translate(sx, sy)
    c.rotate(Math.PI * 0.25)
    c.fillStyle = "#141008"
    c.strokeStyle = isSel ? "#FFFFFF" : "#F59E0B"
    c.lineWidth = isSel || isHov ? 2.1 : 1.7
    c.fillRect(-size, -size, size * 2, size * 2)
    c.strokeRect(-size, -size, size * 2, size * 2)

    c.fillStyle = "#FBBF24"
    c.fillRect(-2.2, -2.2, 4.4, 4.4)
    c.restore()

    // Record speed label at medium/close zoom or hover/selected
    if (isSel || isHov || camZoom >= 0.19) {
      const rec = Math.round(t.recordKmh || 0)
      const label =
        isSel || isHov || camZoom >= 0.42
          ? rec > 0
            ? `${t.name} · ${rec} KM/H`
            : t.name
          : rec > 0
            ? `${rec} KM/H`
            : t.name
      drawPillTag(
        c,
        sx,
        sy,
        label,
        "rgba(18, 14, 7, 0.94)",
        "rgba(245, 158, 11, 0.48)",
        "#FDE68A",
        isSel || isHov,
        13,
        14,
      )
    }
  }
}

function drawSpawnsLayer(c, timeSec) {
  if (!layers.spawns || liveSpawns.length === 0) return

  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.2)

  for (let i = 0; i < liveSpawns.length; i++) {
    const s = liveSpawns[i]
    const sx = worldToScreenX(s.x)
    const sy = worldToScreenY(s.y)
    if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) continue

    const key = makeItemKey("spawn", s.id)
    const isSel = selectedKey === key
    const isHov = hoveredKey === key
    const active = Boolean(s.isActive)

    if (active) {
      c.beginPath()
      c.arc(sx, sy, 11 + pulse * 3, 0, Math.PI * 2)
      c.fillStyle = `rgba(225, 29, 72, ${(0.14 + pulse * 0.16).toFixed(3)})`
      c.fill()
    }

    const r = isSel || isHov ? 7.8 : active ? 7.0 : 5.8
    c.beginPath()
    c.arc(sx, sy, r, 0, Math.PI * 2)
    c.fillStyle = "#0B0E14"
    c.fill()
    c.strokeStyle = active ? "#E11D48" : s.custom ? "#38BDF8" : "#FFFFFF"
    c.lineWidth = isSel || isHov ? 2.4 : 1.8
    c.stroke()

    c.beginPath()
    c.arc(sx, sy, 2.4, 0, Math.PI * 2)
    c.fillStyle = active ? "#FDA4AF" : "#FFFFFF"
    c.fill()

    // Spawn / PA readable label (HUD-safe clamped & auto-flips below marker near top bar)
    const spawnLabelZoom = liveIsC1 ? 0.018 : 0.11
    if (isSel || isHov || active || camZoom >= spawnLabelZoom) {
      drawPillTag(
        c,
        sx,
        sy,
        s.name,
        active ? "rgba(22, 10, 15, 0.95)" : "rgba(11, 14, 20, 0.93)",
        active
          ? "rgba(225, 29, 72, 0.6)"
          : isSel || isHov
            ? "rgba(255, 255, 255, 0.52)"
            : "rgba(255, 255, 255, 0.16)",
        active ? "#FFE4E6" : "#F4F6F8",
        isSel || isHov || active,
        12,
        14,
      )
    }
  }
}

function drawDirectionalChevron(c, sx, sy, yawRad, size, fillStyle, strokeStyle) {
  c.save()
  c.translate(sx, sy)
  // World +Y = Screen -Y, so rotate by -yawRad for tip pointing along (+X, 0)
  c.rotate(-yawRad)
  c.beginPath()
  c.moveTo(size * 1.25, 0)
  c.lineTo(-size * 0.85, -size * 0.78)
  c.lineTo(-size * 0.42, 0)
  c.lineTo(-size * 0.85, size * 0.78)
  c.closePath()
  c.fillStyle = fillStyle
  c.fill()
  c.strokeStyle = strokeStyle
  c.lineWidth = 1.6
  c.lineJoin = "round"
  c.stroke()
  c.restore()
}

function drawFriendsLayer(c, timeSec) {
  if (!layers.friends || liveFriendsMap.size === 0) return

  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.8)

  for (const fr of liveFriendsMap.values()) {
    const sx = worldToScreenX(fr.x)
    const sy = worldToScreenY(fr.y)
    if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) continue

    const key = makeItemKey("friend", fr.vehId)
    const isSel = selectedKey === key
    const isHov = hoveredKey === key

    // Pulsing emerald aura
    c.beginPath()
    c.arc(sx, sy, 10 + pulse * 3.5, 0, Math.PI * 2)
    c.fillStyle = `rgba(16, 185, 129, ${(0.14 + pulse * 0.14).toFixed(3)})`
    c.fill()

    drawDirectionalChevron(
      c,
      sx,
      sy,
      fr.yawRad,
      isSel || isHov ? 10 : 8.5,
      "#10B981",
      "#06080C",
    )

    const spd = Math.round(fr.speedKmh || 0)
    const tag = isSel || isHov || camZoom >= 0.32 ? `${fr.name} · ${spd} km/h` : fr.name
    drawPillTag(
      c,
      sx,
      sy,
      tag,
      "rgba(7, 22, 17, 0.94)",
      "rgba(16, 185, 129, 0.55)",
      "#A7F3D0",
      true,
      14,
      15,
    )
  }
}

function drawSelectionOverlay(c, timeSec) {
  const sel = selectedItem.value
  if (!sel) return

  let wx = sel.x
  let wy = sel.y
  let accent = "#38BDF8"

  if (sel.type === "friend") {
    const live = liveFriendsMap.get(String(sel.id))
    if (live) {
      wx = live.x
      wy = live.y
    }
    accent = "#10B981"
  } else if (sel.type === "spawn") {
    accent = "#FFFFFF"
  } else if (sel.type === "speedTrap") {
    accent = "#F59E0B"
  } else if (sel.type === "barrier") {
    accent = "#E11D48"
  }

  const sx = worldToScreenX(wx)
  const sy = worldToScreenY(wy)
  if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) return

  const pulse = (timeSec * 0.9) % 1
  const bracketR = 14 + Math.sin(timeSec * 5) * 1.4

  // Expanding ping ring
  c.beginPath()
  c.arc(sx, sy, 9 + pulse * 18, 0, Math.PI * 2)
  c.strokeStyle =
    sel.type === "point"
      ? `rgba(56, 189, 248, ${((1 - pulse) * 0.6).toFixed(3)})`
      : `rgba(255, 255, 255, ${((1 - pulse) * 0.45).toFixed(3)})`
  c.lineWidth = 1.4
  c.stroke()

  // Tactical 4-corner reticle brackets
  const arm = 5.5
  c.strokeStyle = accent
  c.lineWidth = 1.8
  c.beginPath()
  // Top-left
  c.moveTo(sx - bracketR, sy - bracketR + arm)
  c.lineTo(sx - bracketR, sy - bracketR)
  c.lineTo(sx - bracketR + arm, sy - bracketR)
  // Top-right
  c.moveTo(sx + bracketR - arm, sy - bracketR)
  c.lineTo(sx + bracketR, sy - bracketR)
  c.lineTo(sx + bracketR, sy - bracketR + arm)
  // Bottom-right
  c.moveTo(sx + bracketR, sy + bracketR - arm)
  c.lineTo(sx + bracketR, sy + bracketR)
  c.lineTo(sx + bracketR - arm, sy + bracketR)
  // Bottom-left
  c.moveTo(sx - bracketR + arm, sy + bracketR)
  c.lineTo(sx - bracketR, sy + bracketR)
  c.lineTo(sx - bracketR, sy + bracketR - arm)
  c.stroke()

  if (sel.type === "point") {
    // Center crosshair dot
    c.beginPath()
    c.moveTo(sx - 5, sy)
    c.lineTo(sx + 5, sy)
    c.moveTo(sx, sy - 5)
    c.lineTo(sx, sy + 5)
    c.strokeStyle = "#FFFFFF"
    c.lineWidth = 1.4
    c.stroke()
  }
}

function drawPlayerMarker(c, timeSec) {
  if (!livePlayer.valid) return

  const sx = worldToScreenX(livePlayer.x)
  const sy = worldToScreenY(livePlayer.y)
  if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) return

  // Expanding radar ping ring
  const ping = (timeSec * 0.52) % 1
  const pingEase = 1 - (1 - ping) * (1 - ping)
  const pingR = 9 + pingEase * 28
  const pingAlpha = (1 - ping) * 0.52

  c.beginPath()
  c.arc(sx, sy, pingR, 0, Math.PI * 2)
  c.strokeStyle = `rgba(16, 185, 129, ${pingAlpha.toFixed(3)})`
  c.lineWidth = 1.6
  c.stroke()

  // Soft core halo
  c.beginPath()
  c.arc(sx, sy, 13, 0, Math.PI * 2)
  c.fillStyle = "rgba(255, 255, 255, 0.14)"
  c.fill()

  // Crisp player directional chevron
  drawDirectionalChevron(c, sx, sy, livePlayer.yawRad, 10.5, "#FFFFFF", "#06080C")

  // Inner emerald telemetry dot
  c.beginPath()
  c.arc(sx, sy, 2.2, 0, Math.PI * 2)
  c.fillStyle = "#10B981"
  c.fill()
}

function drawCanvasTelemetryHud(c) {
  // Subtle tactical distance scale bar + cursor coordinates in bottom-left (shifted right of sidebar)
  const baseLeft = sidebarCollapsed.value ? 26 : 292
  const baseBottom = viewH - 22

  // Compute crisp round scale distance (50m..5km) targeting ~90px bar
  const targetMeters = 90 / camZoom
  const niceSteps = [25, 50, 100, 200, 250, 500, 1000, 2000, 5000]
  let chosenM = niceSteps[niceSteps.length - 1]
  for (let i = 0; i < niceSteps.length; i++) {
    if (niceSteps[i] >= targetMeters * 0.72) {
      chosenM = niceSteps[i]
      break
    }
  }
  const barPx = clamp(chosenM * camZoom, 46, 150)
  const scaleLabel = chosenM >= 1000 ? `${chosenM / 1000} KM` : `${chosenM} M`

  c.save()
  c.strokeStyle = "rgba(226, 232, 240, 0.55)"
  c.lineWidth = 1.5
  c.beginPath()
  c.moveTo(baseLeft, baseBottom - 5)
  c.lineTo(baseLeft, baseBottom)
  c.lineTo(baseLeft + barPx, baseBottom)
  c.lineTo(baseLeft + barPx, baseBottom - 5)
  c.stroke()

  c.font = '600 10.5px "Segoe UI", "Inter", Roboto, Arial, sans-serif'
  c.fillStyle = "rgba(148, 163, 184, 0.85)"
  c.textAlign = "left"
  c.textBaseline = "bottom"
  c.fillText(scaleLabel, baseLeft, baseBottom - 8)

  if (pointerInside) {
    const coordText = `X ${Math.round(pointerWorldX)}  ·  Y ${Math.round(pointerWorldY)}`
    c.fillStyle = "rgba(148, 163, 184, 0.65)"
    c.fillText(coordText, baseLeft + barPx + 14, baseBottom - 1)
  }

  // Subtle North indicator top-right below header
  const nx = viewW - 28
  const ny = props.embedded ? 74 : 78
  c.beginPath()
  c.arc(nx, ny, 14, 0, Math.PI * 2)
  c.fillStyle = "rgba(11, 14, 19, 0.9)"
  c.fill()
  c.strokeStyle = "rgba(255, 255, 255, 0.12)"
  c.lineWidth = 1
  c.stroke()

  c.beginPath()
  c.moveTo(nx, ny - 9)
  c.lineTo(nx + 3.5, ny - 2)
  c.lineTo(nx - 3.5, ny - 2)
  c.closePath()
  c.fillStyle = "#E11D48"
  c.fill()

  c.font = '700 9px "Segoe UI", "Inter", Roboto, Arial, sans-serif'
  c.fillStyle = "#E2E8F0"
  c.textAlign = "center"
  c.textBaseline = "middle"
  c.fillText("N", nx, ny + 4.5)
  // Subtle center crosshair reticle when in Gamepad/Wheel Map Pan Mode
  if (liveMapPanMode) {
    const cx = viewW * 0.5
    const cy = viewH * 0.5
    c.beginPath()
    c.arc(cx, cy, 11, 0, Math.PI * 2)
    c.strokeStyle = "rgba(225, 29, 72, 0.85)"
    c.lineWidth = 1.6
    c.stroke()

    c.beginPath()
    c.moveTo(cx - 17, cy)
    c.lineTo(cx - 6, cy)
    c.moveTo(cx + 6, cy)
    c.lineTo(cx + 17, cy)
    c.moveTo(cx, cy - 17)
    c.lineTo(cx, cy - 6)
    c.moveTo(cx, cy + 6)
    c.lineTo(cx, cy + 17)
    c.strokeStyle = "#FFFFFF"
    c.lineWidth = 1.4
    c.stroke()
  }

  c.restore()
}

let lastFrameTs = 0
let lastIdleDrawTs = 0

function renderFrame(now) {
  if (isUnmounted) return
  rafId = requestAnimationFrame(renderFrame)

  const camMoving =
    isDragging.value ||
    Math.abs(targetX - camX) > 0.25 ||
    Math.abs(targetY - camY) > 0.25 ||
    Math.abs(targetZoom - camZoom) > 0.0005

  // When map camera is idle, throttle canvas redraws to ~12 FPS (83ms) so CEF
  // does not upload a full-screen texture to D3D12 180 times/sec; full 180 FPS on drag/zoom.
  if (!camMoving && lastIdleDrawTs > 0 && now - lastIdleDrawTs < 83) {
    return
  }
  lastIdleDrawTs = now

  const dt = lastFrameTs > 0 ? clamp((now - lastFrameTs) / 1000, 0.001, 0.05) : 1 / 144
  lastFrameTs = now
  const timeSec = now * 0.001

  // Direct 1:1 cursor tracking while dragging; silky exponential glide on wheel zoom & jump animations
  if (isDragging.value) {
    camX = targetX
    camY = targetY
  } else {
    const panAlpha = 1 - Math.exp(-dt * 16)
    camX += (targetX - camX) * panAlpha
    camY += (targetY - camY) * panAlpha
  }
  const zoomAlpha = 1 - Math.exp(-dt * 16)
  camZoom += (targetZoom - camZoom) * zoomAlpha

  // Bake crisp zoomed-in viewport cache once camera settles (NEVER during active drag/zoom)
  if (roadAtlas.ready && camZoom > roadAtlas.zoom * 1.35 && !isDragging.value) {
    const settled =
      Math.abs(targetX - camX) * camZoom < 0.8 &&
      Math.abs(targetY - camY) * camZoom < 0.8 &&
      Math.abs(targetZoom - camZoom) / Math.max(0.001, camZoom) < 0.006
    if (settled) {
      const needsHiRes =
        !hiResCache.ready ||
        hiResCache.loopKey !== liveLoopEnabled ||
        Math.abs(camZoom - hiResCache.zoom) / Math.max(0.001, hiResCache.zoom) > 0.12 ||
        Math.abs(camX - hiResCache.camX) * camZoom > viewW * 0.06 ||
        Math.abs(camY - hiResCache.camY) * camZoom > viewH * 0.06
      if (needsHiRes) {
        hiResCache.settleMs += dt * 1000
        if (hiResCache.settleMs >= 75) {
          hiResCache.settleMs = 0
          rebuildHiResCache()
        }
      }
    } else {
      hiResCache.settleMs = 0
    }
  }

  // Smooth 240 FPS entity interpolation between 4 Hz Lua entity ticks
  const entAlpha = 1 - Math.exp(-dt * 14)
  if (livePlayer.valid) {
    livePlayer.x += (livePlayer.tx - livePlayer.x) * entAlpha
    livePlayer.y += (livePlayer.ty - livePlayer.y) * entAlpha
    livePlayer.yawRad = lerpAngle(livePlayer.yawRad, livePlayer.tYaw, entAlpha)
  }
  if (liveFriendsMap.size > 0) {
    for (const fr of liveFriendsMap.values()) {
      fr.x += (fr.tx - fr.x) * entAlpha
      fr.y += (fr.ty - fr.y) * entAlpha
      fr.yawRad = lerpAngle(fr.yawRad, fr.tYaw, entAlpha)
    }
  }
  if (liveTrafficLen > 0) {
    const trAlpha = 1 - Math.exp(-dt * 10)
    for (let i = 0; i < liveTrafficLen; i++) {
      liveTrafficX[i] += (targetTrafficX[i] - liveTrafficX[i]) * trAlpha
      liveTrafficY[i] += (targetTrafficY[i] - liveTrafficY[i]) * trAlpha
    }
  }

  if (!ctx) return

  ctx.setTransform(viewDpr, 0, 0, viewDpr, 0, 0)

  // 1. Solid Obsidian Background (zero per-pixel radial gradient overhead in CEF Skia)
  ctx.fillStyle = "#07090D"
  ctx.fillRect(0, 0, viewW, viewH)

  // 2. Tactical Coordinate Grid
  drawTacticalGrid(ctx)

  // 3. Pre-baked Vector Road Network
  drawVectorRoads(ctx)

  // 4. Active GPS Route & Destination Pin
  drawGpsLayer(ctx, timeSec)

  // 5. AI Traffic Waves
  drawTrafficLayer(ctx)

  // Clear label collision scratch buffer for this frame
  placedBoxes.length = 0

  // 6. C1 Loop & Custom Barriers
  drawBarriersLayer(ctx, timeSec)

  // 7. Speed Traps
  drawSpeedTrapsLayer(ctx)

  // 8. Spawn Zones / PA
  drawSpawnsLayer(ctx, timeSec)

  // 9. Online MP Friends
  drawFriendsLayer(ctx, timeSec)

  // 10. Selected Item / Dropped Reticle
  drawSelectionOverlay(ctx, timeSec)

  // 11. Player Vehicle (always top priority)
  drawPlayerMarker(ctx, timeSec)

  // 12. Scale Bar, Coordinates & North Indicator
  drawCanvasTelemetryHud(ctx)
}

// ============================================================================
// Keyboard Handling (Escape ONLY — NEVER capture M, handled by NormalActionMap!)
// ============================================================================
function onKeyDown(event) {
  if (props.embedded) return
  const target = event.target
  const tag = String(target?.tagName || "").toUpperCase()
  const isTyping =
    tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable)

  if (event.key === "Escape") {
    if (isTyping) {
      event.preventDefault()
      target?.blur?.()
      setCEFTyping(false)
      return
    }
    event.preventDefault()
    closeMap()
    return
  }

  if (isTyping) return

  if (event.key === "+" || event.key === "=") {
    event.preventDefault()
    stepZoom(1.35)
  } else if (event.key === "-" || event.key === "_") {
    event.preventDefault()
    stepZoom(1 / 1.35)
  }
}

// ============================================================================
// Initial Load & Lifecycle
// ============================================================================
function loadInitialMapData() {
  loadingGeometry.value = true

  // Fetch entities and geometry independently in parallel for fastest possible first-paint
  Promise.resolve()
    .then(() => nohesiMap.getEntities())
    .then(ent => {
      if (!isUnmounted && ent) {
        applyEntitiesPayload(ent)
      }
    })
    .catch(() => {
      // live NoHesiMapEntities stream will populate entities
    })

  Promise.resolve()
    .then(() => nohesiMap.getGeometry())
    .then(geo => {
      if (!isUnmounted && geo) {
        bakeGeometry(geo)
      }
    })
    .catch(() => {
      // fallback gracefully with grid + markers
    })
    .finally(() => {
      if (!isUnmounted) {
        loadingGeometry.value = false
      }
    })
}

onMounted(() => {
  isUnmounted = false
  mountTimeMs = performance.now()

  syncCanvasSize()

  if (typeof ResizeObserver !== "undefined" && stageRef.value) {
    resizeObserver = new ResizeObserver(() => {
      syncCanvasSize()
    })
    resizeObserver.observe(stageRef.value)
  }
  window.addEventListener("resize", syncCanvasSize)
  if (!props.embedded) {
    window.addEventListener("keydown", onKeyDown)
  }

  events?.on?.("NoHesiMapEntities", onMapEntities)
  events?.on?.("NavigationGroundMarkersUpdate", onGroundMarkersUpdate)
  unregisterMapNav = registerTabNavHandler("map", handleMapGamepadNav)

  lastFrameTs = 0
  rafId = requestAnimationFrame(renderFrame)

  loadInitialMapData()
})

onUnmounted(() => {
  isUnmounted = true
  setCEFTyping(false)
  setMapPanMode(false)
  if (typeof unregisterMapNav === "function") {
    unregisterMapNav()
    unregisterMapNav = null
  }

  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  window.removeEventListener("resize", syncCanvasSize)
  window.removeEventListener("keydown", onKeyDown)
  events?.off?.("NoHesiMapEntities", onMapEntities)
  events?.off?.("NavigationGroundMarkersUpdate", onGroundMarkersUpdate)

  if (toastTimer) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  if (roadAtlas.canvas) {
    roadAtlas.canvas.width = 0
    roadAtlas.canvas.height = 0
    roadAtlas.canvas = null
    roadAtlas.ctx = null
    roadAtlas.ready = false
  }
  if (hiResCache.canvas) {
    hiResCache.canvas.width = 0
    hiResCache.canvas.height = 0
    hiResCache.canvas = null
    hiResCache.ctx = null
    hiResCache.ready = false
  }
  labelWidthCache.clear()
})
</script>

<style scoped>
.nh-map-root {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: #06080c;
  color: #f4f6f8;
  font-family: "Segoe UI", "Inter", Roboto, Arial, sans-serif;
  overflow: hidden;
  user-select: none;
  pointer-events: all;
  box-sizing: border-box;
  animation: nh-map-enter 160ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.nh-map-root.is-embedded {
  position: relative;
  width: 100%;
  height: 100%;
  flex: 1;
  min-height: 0;
  border-radius: 0;
  border: none;
  inset: auto;
  z-index: auto;
}

.nh-map-root * {
  box-sizing: border-box;
}

@keyframes nh-map-enter {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

/* Fullscreen Canvas Stage */
.nh-map-stage {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.nh-map-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: none;
}

.nh-map-canvas.is-grabbing {
  cursor: grabbing;
}

.nh-map-canvas.is-pointer {
  cursor: pointer;
}

/* Top Floating Header Bar */
.nh-map-header {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  min-height: 54px;
  padding: 6px 18px;
  background: rgba(11, 14, 19, 0.95);
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  z-index: 10;
}

.nh-map-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.nh-map-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-brand-bar {
  width: 3px;
  height: 18px;
  background: #e11d48;
  border-radius: 1px;
}

.nh-brand-wordmark {
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: #f4f6f8;
}

.nh-brand-sep {
  color: #475569;
  font-weight: 700;
}

.nh-brand-sub {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #94a3b8;
}

.nh-v-sep {
  width: 1px;
  height: 20px;
  background: rgba(255, 255, 255, 0.09);
  flex-shrink: 0;
}

.nh-level-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.nh-level-badge {
  font-size: 12px;
  font-weight: 600;
  color: #e2e8f0;
  padding: 4px 9px;
  border-radius: 5px;
  background: #121721;
  border: 1px solid rgba(255, 255, 255, 0.09);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 210px;
}

.nh-loop-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 5px;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.36);
  color: #34d399;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  white-space: nowrap;
}

/* Layer Filter Pills */
.nh-layer-pills {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.nh-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #0f131b;
  color: #64748b;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.12s ease, background-color 0.12s ease, color 0.12s ease, transform 0.1s ease;
}

.nh-pill:hover {
  border-color: rgba(255, 255, 255, 0.24);
  color: #e2e8f0;
}

.nh-pill:active {
  transform: scale(0.97);
}

.nh-pill.is-on {
  background: #151b26;
  border-color: rgba(255, 255, 255, 0.2);
  color: #f4f6f8;
}

.nh-pill.is-on.is-accent-emerald {
  border-color: rgba(16, 185, 129, 0.44);
}

.nh-pill-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  opacity: 0.35;
}

.nh-pill.is-on .nh-pill-dot,
.nh-group-title .nh-pill-dot {
  opacity: 1;
}

.nh-dot-white {
  background: #ffffff;
}

.nh-dot-emerald {
  background: #10b981;
}

.nh-dot-sky {
  background: #38bdf8;
}

.nh-dot-amber {
  background: #f59e0b;
}

.nh-dot-crimson {
  background: #e11d48;
}

.nh-pill-count {
  font-size: 10.5px;
  font-weight: 700;
  color: #64748b;
}

.nh-pill.is-on .nh-pill-count {
  color: #94a3b8;
}

/* Compact Floating Top Bar (Embedded Mode) */
.nh-map-embedded-bar {
  position: absolute;
  top: 10px;
  left: 12px;
  right: 12px;
  min-height: 40px;
  padding: 5px 10px;
  border-radius: 8px;
  background: rgba(11, 14, 19, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  z-index: 10;
}

.nh-embedded-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  min-width: 0;
}

.nh-classic-compact {
  height: 26px;
  padding: 0 10px;
  font-size: 11px;
  flex-shrink: 0;
}

.nh-map-root.is-embedded .nh-pill {
  height: 26px;
  padding: 0 8px;
  gap: 5px;
  font-size: 11px;
}

.nh-map-root.is-embedded .nh-loading-pill,
.nh-map-root.is-embedded .nh-toast {
  top: 58px;
}

.nh-map-root.is-embedded .nh-sidebar-wrap {
  top: 58px;
  left: 12px;
  bottom: 12px;
}

.nh-map-root.is-embedded .nh-action-card {
  bottom: 14px;
  max-width: calc(100% - 310px);
}

.nh-map-root.is-embedded .nh-map-controls {
  right: 12px;
  bottom: 14px;
}

/* Header Right Actions */
.nh-map-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-classic-btn {
  height: 32px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.12s ease, background-color 0.12s ease, color 0.12s ease, transform 0.1s ease;
}

.nh-classic-btn:hover {
  border-color: rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.05);
  color: #f4f6f8;
}

.nh-classic-btn:active {
  transform: scale(0.97);
}

.nh-close-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #090b0e;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, transform 0.1s ease;
}

.nh-close-btn:hover {
  background: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-close-btn:active {
  transform: scale(0.97);
}

.nh-close-btn kbd {
  font-family: inherit;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(9, 11, 14, 0.13);
  color: #334155;
}

/* Status Dot (0 idle repaints) */
.nh-pulse-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

/* Loading Pill */
.nh-loading-pill {
  position: absolute;
  top: 68px;
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 13px;
  border-radius: 999px;
  background: rgba(13, 17, 23, 0.94);
  border: 1px solid rgba(56, 189, 248, 0.32);
  color: #cbd5e1;
  font-size: 11.5px;
  font-weight: 600;
  z-index: 9;
  pointer-events: none;
}

/* Collapsible Left Quick-Jump Sidebar (260px) */
.nh-sidebar-wrap {
  position: absolute;
  top: 68px;
  left: 14px;
  bottom: 18px;
  width: 260px;
  z-index: 8;
  display: flex;
  align-items: flex-start;
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.nh-sidebar-wrap.is-collapsed {
  transform: translate3d(-274px, 0, 0);
}

.nh-sidebar {
  width: 260px;
  height: 100%;
  background: rgba(11, 14, 19, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: all;
}

.nh-sidebar-toggle {
  position: absolute;
  top: 12px;
  right: -30px;
  width: 26px;
  height: 44px;
  border-radius: 0 7px 7px 0;
  border: 1px solid rgba(255, 255, 255, 0.11);
  border-left: none;
  background: rgba(11, 14, 19, 0.95);
  color: #94a3b8;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: all;
  transition: color 0.12s ease, background-color 0.12s ease;
}

.nh-sidebar-toggle:hover {
  color: #ffffff;
  background: #161c26;
}

.nh-toggle-chevron {
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-toggle-chevron.is-flipped {
  transform: rotate(180deg);
}

.nh-sidebar-head {
  padding: 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nh-search-box {
  position: relative;
  display: flex;
  align-items: center;
}

.nh-search-ico {
  position: absolute;
  left: 10px;
  color: #64748b;
  pointer-events: none;
}

.nh-search-input {
  width: 100%;
  height: 34px;
  padding: 0 28px 0 30px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #080b10;
  color: #f4f6f8;
  font-size: 12px;
  outline: none;
  transition: border-color 0.12s ease;
}

.nh-search-input::placeholder {
  color: #64748b;
}

.nh-search-input:focus {
  border-color: rgba(255, 255, 255, 0.34);
}

.nh-search-clear {
  position: absolute;
  right: 6px;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #94a3b8;
  font-size: 11px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nh-search-clear:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.08);
}

.nh-sidebar-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nh-sidebar-body::-webkit-scrollbar {
  width: 5px;
}

.nh-sidebar-body::-webkit-scrollbar-track {
  background: transparent;
}

.nh-sidebar-body::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12);
  border-radius: 999px;
}

.nh-jump-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 6px 4px;
}

.nh-group-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #94a3b8;
}

.nh-group-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.nh-save-spawn-btn {
  height: 20px;
  padding: 0 7px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #151a24;
  color: #f4f6f8;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease, transform 0.1s ease;
}

.nh-save-spawn-btn:hover:not(:disabled) {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nh-save-spawn-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.nh-save-spawn-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.nh-group-count {
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
}

.nh-group-empty {
  padding: 6px 8px;
  font-size: 11.5px;
  color: #64748b;
}

.nh-jump-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: #f4f6f8;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.1s ease, border-color 0.1s ease, transform 0.12s ease;
}

.nh-jump-item:hover {
  background: #151b26;
  border-color: rgba(255, 255, 255, 0.1);
  transform: translate3d(2px, 0, 0);
}

.nh-jump-item.is-selected {
  background: #18202e;
  border-color: rgba(255, 255, 255, 0.24);
}

.nh-item-accent {
  width: 3px;
  height: 22px;
  border-radius: 2px;
  flex-shrink: 0;
}

.nh-accent-white {
  background: #cbd5e1;
}

.nh-accent-crimson {
  background: #e11d48;
}

.nh-accent-emerald {
  background: #10b981;
}

.nh-accent-amber {
  background: #f59e0b;
}

.nh-accent-sky {
  background: #38bdf8;
}

.nh-item-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.nh-item-name {
  font-size: 12.5px;
  font-weight: 600;
  color: #f4f6f8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-item-sub {
  font-size: 11px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-sidebar-foot {
  padding: 8px 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  background: #090c11;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 10.5px;
  color: #64748b;
  flex-shrink: 0;
}

/* Bottom-Center Action Card */
.nh-action-card {
  position: absolute;
  left: 50%;
  bottom: 20px;
  transform: translate3d(-50%, 0, 0);
  min-width: 340px;
  max-width: min(620px, calc(100vw - 360px));
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(13, 17, 23, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-top: 2px solid #ffffff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  z-index: 9;
}

.nh-action-card.is-kind-friend {
  border-top-color: #10b981;
}

.nh-action-card.is-kind-speedTrap {
  border-top-color: #f59e0b;
}

.nh-action-card.is-kind-barrier {
  border-top-color: #e11d48;
}

.nh-action-card.is-kind-point {
  border-top-color: #38bdf8;
}

.nh-card-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-card-kicker-row {
  display: flex;
  align-items: center;
  gap: 7px;
}

.nh-card-kicker {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.13em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-card-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  letter-spacing: 0.06em;
}

.badge-crimson {
  background: rgba(225, 29, 72, 0.16);
  border: 1px solid rgba(225, 29, 72, 0.44);
  color: #fda4af;
}

.badge-emerald {
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(16, 185, 129, 0.42);
  color: #34d399;
}

.badge-amber {
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.42);
  color: #fcd34d;
}

.badge-sky {
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.38);
  color: #7dd3fc;
}

.nh-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-card-meta {
  margin: 0;
  font-size: 11.5px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-btn-primary {
  height: 34px;
  padding: 0 14px;
  border-radius: 7px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #090b0e;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, transform 0.1s ease;
}

.nh-btn-primary:hover:not(:disabled) {
  background: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-btn-primary:active:not(:disabled) {
  transform: scale(0.97);
}

.nh-btn-primary:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-btn-gps {
  height: 34px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid rgba(56, 189, 248, 0.42);
  background: rgba(14, 165, 233, 0.14);
  color: #e0f2fe;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.12s ease, background-color 0.12s ease, transform 0.1s ease;
}

.nh-btn-gps:hover:not(:disabled) {
  border-color: rgba(56, 189, 248, 0.72);
  background: rgba(14, 165, 233, 0.24);
}

.nh-btn-gps:active:not(:disabled) {
  transform: scale(0.97);
}

.nh-btn-gps:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-btn-secondary {
  height: 34px;
  padding: 0 13px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #151b26;
  color: #f4f6f8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.12s ease, background-color 0.12s ease, transform 0.1s ease;
}

.nh-btn-secondary:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.36);
  background: #1b2230;
}

.nh-btn-secondary:active:not(:disabled) {
  transform: scale(0.97);
}

.nh-btn-secondary:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-card-close {
  width: 30px;
  height: 30px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: #94a3b8;
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: color 0.12s ease, border-color 0.12s ease, background-color 0.12s ease;
}

.nh-card-close:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.06);
}

/* Subtle Gamepad / Wheel Hint Pill */
.nh-gp-hint-pill {
  position: absolute;
  left: 50%;
  bottom: 18px;
  transform: translate3d(-50%, 0, 0);
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(11, 14, 19, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.03em;
  white-space: nowrap;
  pointer-events: none;
  z-index: 8;
  transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-gp-hint-pill.has-action-card {
  transform: translate3d(-50%, -94px, 0);
}

.nh-map-root.is-embedded .nh-gp-hint-pill.has-action-card {
  transform: translate3d(-50%, -88px, 0);
}

.nh-gp-hint-pill.is-pan-mode {
  border-color: rgba(225, 29, 72, 0.72);
  background: rgba(24, 11, 16, 0.95);
  color: #f8fafc;
}

.nh-gp-hint-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #e11d48;
  flex-shrink: 0;
}

/* Bottom-Right Map Controls */
.nh-map-controls {
  position: absolute;
  right: 16px;
  bottom: 20px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  z-index: 9;
}

.nh-ctrl-btn {
  height: 34px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(11, 14, 19, 0.94);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.12s ease, background-color 0.12s ease, color 0.12s ease, transform 0.1s ease;
}

.nh-ctrl-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.32);
  background: #161c26;
  color: #ffffff;
}

.nh-ctrl-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.nh-ctrl-gps {
  border-color: rgba(56, 189, 248, 0.42);
  color: #e0f2fe;
}

.nh-ctrl-gps:hover:not(:disabled) {
  border-color: rgba(56, 189, 248, 0.78);
  background: #0d1d2b;
}

.nh-ctrl-meta {
  font-size: 10.5px;
  font-weight: 700;
  color: #94a3b8;
  padding-left: 4px;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
}

.nh-zoom-group {
  display: flex;
  flex-direction: column;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(11, 14, 19, 0.94);
}

.nh-zoom-btn {
  width: 36px;
  height: 34px;
  border: none;
  background: transparent;
  color: #e2e8f0;
  font-size: 17px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.1s ease, color 0.1s ease;
}

.nh-zoom-btn + .nh-zoom-btn {
  border-top: 1px solid rgba(255, 255, 255, 0.09);
}

.nh-zoom-btn:hover {
  background: #18202d;
  color: #ffffff;
}

.nh-zoom-btn:active {
  background: #202a3b;
}

/* Action Toast */
.nh-toast {
  position: absolute;
  top: 68px;
  left: 50%;
  transform: translate3d(-50%, 0, 0);
  padding: 8px 14px;
  border-radius: 7px;
  background: #131821;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-left: 3px solid #ffffff;
  color: #f4f6f8;
  font-size: 12px;
  font-weight: 600;
  pointer-events: none;
  z-index: 12;
}

.nh-toast.toast-success {
  border-left-color: #10b981;
}

.nh-toast.toast-warn {
  border-left-color: #f59e0b;
}

.nh-toast.toast-error {
  border-left-color: #e11d48;
}

/* Pure GPU Transitions (transform + opacity ONLY) */
.nh-card-pop-enter-active,
.nh-card-pop-leave-active {
  transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-card-pop-enter-from,
.nh-card-pop-leave-to {
  opacity: 0;
  transform: translate3d(-50%, 10px, 0);
}

.nh-toast-pop-enter-active,
.nh-toast-pop-leave-active {
  transition: opacity 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-toast-pop-enter-from,
.nh-toast-pop-leave-to {
  opacity: 0;
  transform: translate3d(-50%, -8px, 0);
}

.nh-fade-enter-active,
.nh-fade-leave-active {
  transition: opacity 140ms ease;
}

.nh-fade-enter-from,
.nh-fade-leave-to {
  opacity: 0;
}

.nh-map-root:not(.is-embedded) :deep(.nh-gp-focus),
.nh-map-root:not(.is-embedded) .nh-gp-focus {
  outline: 2px solid #e11d48;
  outline-offset: 2px;
  border-color: rgba(255, 255, 255, 0.72) !important;
}

@media (max-width: 1380px) {
  .nh-map-header {
    padding: 0 12px;
    gap: 10px;
  }

  .nh-brand-sep,
  .nh-brand-sub {
    display: none;
  }

  .nh-level-badge {
    max-width: 145px;
  }

  .nh-pill {
    padding: 0 8px;
    gap: 5px;
  }
}
</style>
