<template>
  <section class="nh-video-panel" @click="resMenuOpen = false">
    <div v-if="loading" class="nh-video-loading">
      A carregar definições de vídeo e performance...
    </div>

    <div v-else class="nh-video-grid">
      <!-- LEFT COLUMN: ECRÃ & PERFORMANCE -->
      <div class="nh-video-col nh-stagger-1">
        <!-- Card 1: Ecrã & Monitor -->
        <div class="nh-card">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">MONITOR &amp; JANELA</span>
              <h3>Ecrã &amp; Resolução</h3>
            </div>
            <button
              type="button"
              class="nh-primary-btn"
              :disabled="applyingDisplay"
              @click.stop="applyDisplay"
            >
              {{ applyingDisplay ? "A aplicar..." : "Aplicar Ecrã" }}
            </button>
          </div>

          <div v-if="displayList.length > 0" class="nh-field">
            <span class="nh-label">MONITOR</span>
            <div class="nh-pill-row">
              <button
                v-for="(disp, idx) in displayList"
                :key="disp.key"
                type="button"
                class="nh-pill"
                :class="{ 'is-active': form.GraphicDisplayDriver === disp.key }"
                @click="form.GraphicDisplayDriver = disp.key"
              >
                {{ formatDisplayLabel(disp, idx) }}
              </button>
            </div>
          </div>

          <div class="nh-field">
            <span class="nh-label">MODO DE ECRÃ</span>
            <div class="nh-seg nh-seg-3" role="radiogroup" aria-label="Modo de Ecrã">
              <span
                class="nh-seg-pill nh-pill-3"
                :style="{ transform: `translate3d(${displayModeIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="m in DISPLAY_MODES"
                :key="m.key"
                type="button"
                role="radio"
                :aria-checked="form.GraphicDisplayModes === m.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.GraphicDisplayModes === m.key }"
                @click="form.GraphicDisplayModes = m.key"
              >
                {{ m.label }}
              </button>
            </div>
          </div>

          <div class="nh-inline-split">
            <div class="nh-field nh-res-field">
              <span class="nh-label">RESOLUÇÃO</span>
              <div class="nh-dropdown-wrap" @click.stop>
                <button
                  type="button"
                  class="nh-dropdown-trigger"
                  :class="{ 'is-open': resMenuOpen }"
                  @click="resMenuOpen = !resMenuOpen"
                >
                  <span class="nh-num">{{ formatRes(form.GraphicDisplayResolutions) }}</span>
                  <span class="nh-caret" :class="{ 'is-open': resMenuOpen }">▾</span>
                </button>
                <Transition name="nh-drop-fade">
                  <div v-if="resMenuOpen && resolutionList.length > 0" class="nh-dropdown-menu" role="listbox" aria-label="Resoluções">
                    <button
                      v-for="r in resolutionList"
                      :key="r.key"
                      type="button"
                      class="nh-dropdown-opt nh-num"
                      :class="{ 'is-active': form.GraphicDisplayResolutions === r.key }"
                      @click="selectResolution(r.key)"
                    >
                      {{ formatRes(r.key) }}
                    </button>
                  </div>
                </Transition>
              </div>
            </div>

            <div class="nh-field nh-vsync-field">
              <span class="nh-label">VSYNC</span>
              <button
                type="button"
                role="switch"
                :aria-checked="form.vsync"
                class="nh-compact-switch-btn"
                :class="{ 'is-on': form.vsync }"
                @click="form.vsync = !form.vsync"
              >
                <span>{{ form.vsync ? "Ligado" : "Desligado" }}</span>
                <span class="nh-sw" :class="{ 'is-on': form.vsync }"><span class="nh-sw-thumb" /></span>
              </button>
            </div>
          </div>

          <div v-if="refreshRateList.length > 0" class="nh-field">
            <span class="nh-label">TAXA DE ATUALIZAÇÃO (HZ)</span>
            <div class="nh-pill-row">
              <button
                v-for="hz in refreshRateList.slice(0, 8)"
                :key="hz.key"
                type="button"
                class="nh-pill nh-num"
                :class="{ 'is-active': String(form.GraphicDisplayRefreshRates) === String(hz.key) }"
                @click="form.GraphicDisplayRefreshRates = hz.key"
              >
                {{ hz.key }} Hz
              </button>
            </div>
          </div>
        </div>

        <!-- Card 2: Performance & Upscaling -->
        <div class="nh-card">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">OTIMIZADOR NOHESI 70+ FPS</span>
              <h3>Performance &amp; Upscaling</h3>
            </div>
            <div class="nh-head-right">
              <div v-if="liveFps > 0" class="nh-fps-badge" :class="fpsColorClass">
                <span class="nh-gpu-bars" aria-hidden="true">
                  <i class="nh-gpu-bar b1" />
                  <i class="nh-gpu-bar b2" />
                  <i class="nh-gpu-bar b3" />
                  <i class="nh-gpu-bar b4" />
                </span>
                <strong class="nh-fps nh-num">{{ liveFps }} FPS</strong>
              </div>
              <button
                type="button"
                class="nh-mini-btn"
                title="Repor backup das definições gráficas originais"
                @click="restoreGraphics"
              >
                Restaurar Originais
              </button>
            </div>
          </div>

          <div v-if="isUnsafeLowVramBackend" class="nh-vulkan-banner" role="note">
            <span class="nh-vulkan-dot" aria-hidden="true" />
            <span>
              GPU de 4 GB em {{ isVulkan ? "Vulkan" : "DirectX 12" }} detetada (mínimo D3D12 no BeamNG v0.41: 5.5 GB) — usa <strong>DirectX 11</strong> nas Definições do Launcher para <strong>75–100+ FPS</strong> sem bugs de carros/ruas.
            </span>
          </div>

          <div v-if="pendingRestartBanner" class="nh-restart-banner" role="status">
            <span class="nh-restart-dot" aria-hidden="true" />
            <span>
              <strong>Reinício necessário (Vulkan):</strong> reinicia o BeamNG uma vez para aplicar o perfil gráfico.
            </span>
          </div>

          <div class="nh-field">
            <span class="nh-label">PERFIL PERFORMANCE</span>
            <div class="nh-seg nh-seg-4" role="radiogroup" aria-label="Perfil de Performance">
              <span
                class="nh-seg-pill nh-pill-4"
                :style="{ transform: `translate3d(${perfProfileIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="p in PERF_PROFILES"
                :key="p.id"
                type="button"
                role="radio"
                :aria-checked="perf.profile === p.id"
                class="nh-seg-btn"
                :class="{ 'is-active': perf.profile === p.id }"
                @click="setPerfProfile(p.id)"
              >
                {{ p.label }}
              </button>
            </div>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">ALVO DE FPS</span>
              <span class="nh-hint" :class="{ 'is-warn-hint': isLowVramGpu && Number(perf.targetFps) > 70 }">
                4 GB VRAM: recomenda-se 60 ou 70 FPS
              </span>
            </div>
            <div class="nh-seg nh-seg-4" role="radiogroup" aria-label="Alvo de FPS">
              <span
                v-if="targetFpsIndex >= 0"
                class="nh-seg-pill nh-pill-4"
                :style="{ transform: `translate3d(${targetFpsIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="fps in TARGET_FPS_OPTIONS"
                :key="fps"
                type="button"
                role="radio"
                :aria-checked="Number(perf.targetFps) === fps"
                class="nh-seg-btn nh-num"
                :class="{ 'is-active': Number(perf.targetFps) === fps }"
                @click="setTargetFps(fps)"
              >
                {{ fps }} FPS
              </button>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            :aria-checked="adaptiveFpsEnabled"
            class="nh-toggle-row"
            :class="{ 'is-on': adaptiveFpsEnabled }"
            @click="toggleAdaptiveFps"
          >
            <div class="nh-toggle-copy">
              <strong>Auto-FPS Adaptativo</strong>
              <span>Mantém fluidez automática em tráfego denso (alvo {{ perf.targetFps }} FPS)</span>
            </div>
            <span class="nh-sw" :class="{ 'is-on': adaptiveFpsEnabled }"><span class="nh-sw-thumb" /></span>
          </button>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">LIMITE LOCAL DE TRÁFEGO</span>
              <span class="nh-hint">Menos IA = +FPS (4 GB VRAM: 2–4 ou Off)</span>
            </div>
            <div class="nh-seg nh-seg-6" role="radiogroup" aria-label="Limite Local de Tráfego">
              <span
                v-if="trafficCapIndex >= 0"
                class="nh-seg-pill nh-pill-6"
                :style="{ transform: `translate3d(${trafficCapIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="cap in TRAFFIC_CAP_OPTIONS"
                :key="cap.val"
                type="button"
                role="radio"
                :aria-checked="Number(perf.localMaxTraffic) === cap.val"
                class="nh-seg-btn nh-num"
                :class="{ 'is-active': Number(perf.localMaxTraffic) === cap.val }"
                @click="setLocalTrafficCap(cap)"
              >
                {{ cap.label }}
              </button>
            </div>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">MINIMAPA EM CONDUÇÃO</span>
              <span class="nh-hint">Alternância instantânea na HUD</span>
            </div>
            <div class="nh-seg nh-seg-2" role="radiogroup" aria-label="Minimapa em Condução">
              <span
                class="nh-seg-pill nh-pill-2"
                :style="{ transform: `translate3d(${minimapHidden ? 100 : 0}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                type="button"
                role="radio"
                :aria-checked="!minimapHidden"
                class="nh-seg-btn"
                :class="{ 'is-active': !minimapHidden }"
                @click="setMinimapHidden(false)"
              >
                Ligado
              </button>
              <button
                type="button"
                role="radio"
                :aria-checked="minimapHidden"
                class="nh-seg-btn"
                :class="{ 'is-active': minimapHidden }"
                @click="setMinimapHidden(true)"
              >
                Oculto (+FPS)
              </button>
            </div>
          </div>

          <div class="nh-field">
            <span class="nh-label">UPSCALING / ANTI-ALIASING</span>
            <div
              class="nh-seg"
              :class="aaOptions.length === 4 ? 'nh-seg-4' : aaOptions.length === 2 ? 'nh-seg-2' : 'nh-seg-3'"
              role="radiogroup"
              aria-label="Upscaling e Anti-Aliasing"
            >
              <span
                class="nh-seg-pill"
                :class="aaOptions.length === 4 ? 'nh-pill-4' : aaOptions.length === 2 ? 'nh-pill-2' : 'nh-pill-3'"
                :style="{ transform: `translate3d(${aaOptionIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="aa in aaOptions"
                :key="aa.key"
                type="button"
                role="radio"
                :aria-checked="form.GraphicAntialiasType === aa.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.GraphicAntialiasType === aa.key }"
                @click="updateOption('GraphicAntialiasType', aa.key, aa.toast)"
              >
                {{ aa.label }}
              </button>
            </div>
          </div>

          <div v-if="showRenderScaleControl" class="nh-field">
            <span class="nh-label">
              {{
                form.GraphicAntialiasType === "dlss"
                  ? "QUALIDADE NVIDIA DLSS"
                  : form.GraphicAntialiasType === "fsr3"
                    ? "QUALIDADE AMD FSR 3"
                    : "ESCALA DE RENDERIZAÇÃO (3D)"
              }}
            </span>
            <div
              class="nh-seg"
              :class="activeRenderScaleOpts.length === 4 ? 'nh-seg-4' : 'nh-seg-3'"
              role="radiogroup"
              aria-label="Qualidade de Upscaling"
            >
              <span
                class="nh-seg-pill"
                :class="activeRenderScaleOpts.length === 4 ? 'nh-pill-4' : 'nh-pill-3'"
                :style="{ transform: `translate3d(${fsrQualityIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="q in activeRenderScaleOpts"
                :key="q.key"
                type="button"
                role="radio"
                :aria-checked="isFsrQualityActive(q.key)"
                class="nh-seg-btn"
                :class="{ 'is-active': isFsrQualityActive(q.key) }"
                @click="updateOption('GraphicUpscalingQuality', q.key, `Escala 3D: ${q.label}`)"
              >
                {{ q.label }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT COLUMN: QUALIDADE GRÁFICA -->
      <div class="nh-video-col nh-stagger-2">
        <div class="nh-card nh-quality-card">
          <div class="nh-card-head">
            <div class="nh-head-title">
              <span class="nh-kicker">MOTOR GRÁFICO · BEAMNG</span>
              <h3>Qualidade Gráfica</h3>
            </div>
            <span v-if="hardwareBadge" class="nh-hw-badge">{{ hardwareBadge }}</span>
          </div>

          <div v-if="isVulkanInMission" class="nh-vulkan-banner" role="note">
            <span class="nh-vulkan-dot" aria-hidden="true" />
            <span>
              <strong>Modo Vulkan ativo em jogo:</strong> alterações de AA/Upscaling, Sombras e Malhas requerem o Menu Principal (proteção anti-crash GPU).
            </span>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">SOMBRAS</span>
              <span class="nh-hint">Detalhe das sombras dinâmicas</span>
            </div>
            <div class="nh-seg nh-seg-4" role="radiogroup" aria-label="Sombras">
              <span
                class="nh-seg-pill nh-pill-4"
                :style="{ transform: `translate3d(${shadowIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="s in SHADOW_OPTS"
                :key="s.key"
                type="button"
                role="radio"
                :aria-checked="form.GraphicShadowsQuality === s.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.GraphicShadowsQuality === s.key }"
                @click="updateOption('GraphicShadowsQuality', s.key, `Sombras: ${s.label}`)"
              >
                {{ s.label }}
              </button>
            </div>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">REFLEXOS DINÂMICOS</span>
              <span class="nh-hint">Reflexos em tempo real na carroçaria</span>
            </div>
            <div class="nh-seg nh-seg-4" role="radiogroup" aria-label="Reflexos Dinâmicos">
              <span
                class="nh-seg-pill nh-pill-4"
                :style="{ transform: `translate3d(${reflectionIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="r in REFLECTION_OPTS"
                :key="r.key"
                type="button"
                role="radio"
                :aria-checked="form.GraphicDynReflectionQuality === r.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.GraphicDynReflectionQuality === r.key }"
                @click="updateOption('GraphicDynReflectionQuality', r.key, `Reflexos: ${r.label}`)"
              >
                {{ r.label }}
              </button>
            </div>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">MALHAS (GEOMETRIA)</span>
              <span class="nh-hint" :class="{ 'is-warn-hint': form.GraphicMeshQuality === 'Lowest' }">
                {{ form.GraphicMeshQuality === "Lowest" ? "Usa 'Baixo' para evitar carros/ruas invisíveis" : "Detalhe de veículos e estradas (mín. Baixo)" }}
              </span>
            </div>
            <div class="nh-seg nh-seg-4" role="radiogroup" aria-label="Malhas">
              <span
                class="nh-seg-pill nh-pill-4"
                :style="{ transform: `translate3d(${meshIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="q in QUALITY_4"
                :key="q.key"
                type="button"
                role="radio"
                :aria-checked="form.GraphicMeshQuality === q.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.GraphicMeshQuality === q.key }"
                @click="updateOption('GraphicMeshQuality', q.key, `Malhas: ${q.label}`)"
              >
                {{ q.label }}
              </button>
            </div>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">ILUMINAÇÃO</span>
              <span class="nh-hint">Shaders de luz, faróis e túneis</span>
            </div>
            <div class="nh-seg nh-seg-4" role="radiogroup" aria-label="Iluminação">
              <span
                class="nh-seg-pill nh-pill-4"
                :style="{ transform: `translate3d(${lightingIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="q in QUALITY_4"
                :key="q.key"
                type="button"
                role="radio"
                :aria-checked="form.GraphicLightingQuality === q.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.GraphicLightingQuality === q.key }"
                @click="updateOption('GraphicLightingQuality', q.key, `Iluminação: ${q.label}`)"
              >
                {{ q.label }}
              </button>
            </div>
          </div>

          <div class="nh-field">
            <div class="nh-field-head">
              <span class="nh-label">TEXTURAS</span>
              <span class="nh-hint">Resolução de superfícies (VRAM)</span>
            </div>
            <div class="nh-seg nh-seg-4" role="radiogroup" aria-label="Texturas">
              <span
                class="nh-seg-pill nh-pill-4"
                :style="{ transform: `translate3d(${textureIndex * 100}%, 0, 0)` }"
                aria-hidden="true"
              />
              <button
                v-for="q in QUALITY_4"
                :key="q.key"
                type="button"
                role="radio"
                :aria-checked="form.GraphicTextureQuality === q.key"
                class="nh-seg-btn"
                :class="{ 'is-active': form.GraphicTextureQuality === q.key }"
                @click="updateOption('GraphicTextureQuality', q.key, `Texturas: ${q.label}`)"
              >
                {{ q.label }}
              </button>
            </div>
          </div>

          <div class="nh-slider-box">
            <div class="nh-field-head">
              <span class="nh-label">DENSIDADE DA ERVA</span>
              <strong class="nh-num nh-val">{{ Math.round((form.GraphicGrassDensity || 0) * 100) }}%</strong>
            </div>
            <input
              type="range"
              class="nh-range"
              min="0"
              max="1"
              step="0.1"
              :value="form.GraphicGrassDensity"
              @input="onSliderInput('GraphicGrassDensity', $event)"
              @change="onSliderCommit('GraphicGrassDensity', $event, 'Densidade da erva atualizada')"
            />
          </div>

          <div class="nh-switches-grid">
            <button
              type="button"
              role="switch"
              :aria-checked="form.PostFXSSAOGeneralEnabled"
              class="nh-toggle-row"
              :class="{ 'is-on': form.PostFXSSAOGeneralEnabled }"
              @click="toggleOption('PostFXSSAOGeneralEnabled', 'SSAO')"
            >
              <div class="nh-toggle-copy">
                <strong>SSAO</strong>
                <span>Oclusão ambiente</span>
              </div>
              <span class="nh-sw" :class="{ 'is-on': form.PostFXSSAOGeneralEnabled }"><span class="nh-sw-thumb" /></span>
            </button>

            <button
              type="button"
              role="switch"
              :aria-checked="form.PostFXMotionBlurEnabled"
              class="nh-toggle-row"
              :class="{ 'is-on': form.PostFXMotionBlurEnabled }"
              @click="toggleOption('PostFXMotionBlurEnabled', 'Motion Blur')"
            >
              <div class="nh-toggle-copy">
                <strong>Motion Blur</strong>
                <span>Desfoque de velocidade</span>
              </div>
              <span class="nh-sw" :class="{ 'is-on': form.PostFXMotionBlurEnabled }"><span class="nh-sw-thumb" /></span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue"
import { nohesiMain, nohesiOs, toLuaArray } from "../shared/nohesiBridge.js"
import { registerTabNavHandler } from "../shared/useGamepadNav.js"

const props = defineProps({
  nohesi: { type: Object, default: () => ({}) },
})

const emit = defineEmits(["toast", "patch-nohesi", "lock-field"])

const MINIMAP_HIDDEN_STORAGE_KEY = "nohesi_minimap_hidden"

const DISPLAY_MODES = [
  { key: "Fullscreen", label: "Ecrã Inteiro" },
  { key: "Borderless", label: "Sem Bordas" },
  { key: "Window", label: "Janela" },
]

const PERF_PROFILES = [
  { id: "auto", label: "Auto" },
  { id: "quality", label: "Qualidade" },
  { id: "balanced_70", label: "70+ FPS" },
  { id: "ultra_fps", label: "Ultra FPS" },
]

const TARGET_FPS_OPTIONS = [60, 70, 90, 120]

const TRAFFIC_CAP_OPTIONS = [
  { val: 0, label: "Auto" },
  { val: -1, label: "Off" },
  { val: 2, label: "2" },
  { val: 4, label: "4" },
  { val: 6, label: "6" },
  { val: 8, label: "8" },
]

const FSR_QUALITIES = [
  { key: 0.588, label: "Desempenho" },
  { key: 0.667, label: "Equilibrado" },
  { key: 0.75, label: "Qualidade" },
]

const BILINEAR_SCALES = [
  { key: 0.65, label: "65%" },
  { key: 0.72, label: "72%" },
  { key: 0.85, label: "85%" },
  { key: 1.0, label: "100%" },
]

const SHADOW_OPTS = [
  { key: "Disabled", label: "Off" },
  { key: "Lowest", label: "Mínimo" },
  { key: "Low", label: "Baixo" },
  { key: "High", label: "Alto" },
]

const REFLECTION_OPTS = [
  { key: "Disabled", label: "Off" },
  { key: "Low", label: "Baixo" },
  { key: "Medium", label: "Médio" },
  { key: "High", label: "Alto" },
]

const QUALITY_4 = [
  { key: "Lowest", label: "Mínimo" },
  { key: "Low", label: "Baixo" },
  { key: "Normal", label: "Normal" },
  { key: "High", label: "Alto" },
]

const loading = ref(true)
const inMission = ref(false)
const resMenuOpen = ref(false)
const applyingDisplay = ref(false)

const displayList = ref([])
const resolutionList = ref([])
const refreshRateList = ref([])
const hardwareGpuName = ref("")
const hardwareGpuMemoryMB = ref(0)
const adapterType = ref("")
const pendingRestartBanner = ref(false)

function readMinimapHiddenPref() {
  try {
    return window.localStorage?.getItem(MINIMAP_HIDDEN_STORAGE_KEY) === "1"
  } catch (_) {
    return false
  }
}

const minimapHidden = ref(readMinimapHiddenPref())

const form = reactive({
  GraphicDisplayDriver: "",
  GraphicDisplayModes: "Fullscreen",
  GraphicDisplayResolutions: "1920 1080",
  GraphicDisplayRefreshRates: "60",
  vsync: false,
  GraphicAntialiasType: "smaa",
  GraphicUpscalingQuality: 0.667,
  GraphicMeshQuality: "Normal",
  GraphicTextureQuality: "Normal",
  GraphicLightingQuality: "Normal",
  GraphicShadowsQuality: "Low",
  GraphicDynReflectionQuality: "Low",
  GraphicGrassDensity: 0.5,
  PostFXSSAOGeneralEnabled: false,
  PostFXMotionBlurEnabled: false,
})

const perf = reactive({
  profile: "auto",
  targetFps: 70,
  localMaxTraffic: Number(props.nohesi?.perf?.localMaxTraffic) || 0,
})

const adaptiveFpsEnabled = ref(Boolean(props.nohesi?.perf?.adaptiveFpsEnabled))

watch(
  () => props.nohesi?.perf?.adaptiveFpsEnabled,
  next => {
    if (typeof next === "boolean") {
      adaptiveFpsEnabled.value = next
    }
  },
)

watch(
  () => props.nohesi?.perf?.localMaxTraffic,
  next => {
    if (Number.isFinite(Number(next))) {
      perf.localMaxTraffic = Math.floor(Number(next))
    }
  },
)

watch(
  () => props.nohesi?.perf?.perfProfile,
  next => {
    if (typeof next === "string" && next) {
      perf.profile = next
    }
  },
)

watch(
  () => props.nohesi?.perf?.targetFps,
  next => {
    if (Number.isFinite(Number(next)) && Number(next) > 0) {
      perf.targetFps = Math.floor(Number(next))
    }
  },
)

const liveFps = computed(() => Number(props.nohesi?.perf?.fps) || 0)

const fpsColorClass = computed(() => {
  const fps = liveFps.value
  if (fps <= 0) return ""
  const target = Number(perf.targetFps) || 70
  if (fps >= target) return "is-good"
  if (fps >= target - 12) return "is-warn"
  return "is-low"
})

const gpuMemoryMB = computed(() => {
  const localMem = Number(hardwareGpuMemoryMB.value) || 0
  if (localMem > 0) return localMem
  return Number(props.nohesi?.perf?.hardware?.gpuMemoryMB) || 0
})

const resolvedAdapterType = computed(() =>
  String(adapterType.value || props.nohesi?.perf?.hardware?.adapterType || "").trim(),
)

const isVulkan = computed(() => {
  const low = resolvedAdapterType.value.toLowerCase()
  return low.includes("vulkan") || low === "vk"
})

const isD3D12 = computed(() => {
  const low = resolvedAdapterType.value.toLowerCase()
  return low.includes("direct3d12") || low.includes("d3d12")
})

const isDx11 = computed(() => {
  const low = resolvedAdapterType.value.toLowerCase()
  return low.includes("direct3d11") || low.includes("d3d11") || low === "dx11"
})

const isLowVramGpu = computed(() => gpuMemoryMB.value > 0 && gpuMemoryMB.value <= 4600)
const isUnsafeLowVramBackend = computed(() => isLowVramGpu.value && (isVulkan.value || isD3D12.value))
const isVulkanInMission = computed(() => inMission.value && isVulkan.value)

const isTemporalUpscalerSelected = computed(
  () => form.GraphicAntialiasType === "fsr3" || form.GraphicAntialiasType === "dlss",
)
const showRenderScaleControl = computed(() => {
  const t = String(form.GraphicAntialiasType || "").toLowerCase()
  return t === "fsr3" || t === "dlss" || t === "fxaa" || t === "smaa"
})
const activeRenderScaleOpts = computed(() =>
  isTemporalUpscalerSelected.value ? FSR_QUALITIES : BILINEAR_SCALES,
)

const isDlssAvailable = computed(() => {
  if (isDx11.value) return false
  if (String(form.GraphicAntialiasType || "").toLowerCase() === "dlss") return true
  return /\brtx\b/i.test(String(hardwareGpuName.value || ""))
})

const aaOptions = computed(() => {
  const list = [
    { key: "fxaa", label: "FXAA", toast: "FXAA ativado" },
    { key: "smaa", label: "SMAA", toast: "SMAA ativado" },
  ]
  if (!isDx11.value) {
    list.push({ key: "fsr3", label: "FSR 3", toast: "AMD FSR 3 ativado" })
  }
  if (isDlssAvailable.value) {
    list.push({ key: "dlss", label: "DLSS", toast: "NVIDIA DLSS ativado" })
  }
  return list
})

const hardwareBadge = computed(() => {
  const parts = []
  if (hardwareGpuName.value) parts.push(hardwareGpuName.value)
  if (adapterType.value) parts.push(adapterType.value)
  return parts.join(" · ")
})

// Sliding pill indices
const displayModeIndex = computed(() =>
  Math.max(0, DISPLAY_MODES.findIndex(m => m.key === form.GraphicDisplayModes)),
)
const perfProfileIndex = computed(() =>
  Math.max(0, PERF_PROFILES.findIndex(p => p.id === perf.profile)),
)
const targetFpsIndex = computed(() =>
  TARGET_FPS_OPTIONS.indexOf(Number(perf.targetFps)),
)
const trafficCapIndex = computed(() =>
  TRAFFIC_CAP_OPTIONS.findIndex(c => c.val === Number(perf.localMaxTraffic)),
)
const aaOptionIndex = computed(() =>
  Math.max(0, aaOptions.value.findIndex(a => a.key === form.GraphicAntialiasType)),
)
const fsrQualityIndex = computed(() =>
  Math.max(0, activeRenderScaleOpts.value.findIndex(q => isFsrQualityActive(q.key))),
)
const shadowIndex = computed(() =>
  Math.max(0, SHADOW_OPTS.findIndex(s => s.key === form.GraphicShadowsQuality)),
)
const reflectionIndex = computed(() =>
  Math.max(0, REFLECTION_OPTS.findIndex(r => r.key === form.GraphicDynReflectionQuality)),
)
const meshIndex = computed(() =>
  Math.max(0, QUALITY_4.findIndex(q => q.key === form.GraphicMeshQuality)),
)
const lightingIndex = computed(() =>
  Math.max(0, QUALITY_4.findIndex(q => q.key === form.GraphicLightingQuality)),
)
const textureIndex = computed(() =>
  Math.max(0, QUALITY_4.findIndex(q => q.key === form.GraphicTextureQuality)),
)

function normalizeDisplayCompareKey(raw) {
  return String(raw || "").trim().replace(/\\/g, "/").toLowerCase()
}

function formatRes(raw) {
  const s = String(raw || "").trim()
  if (!s) return "Auto"
  return s.replace(/\s+/, " × ")
}

function formatDisplayLabel(disp, idx) {
  const rawLabel = String(disp?.label || "").trim()
  if (rawLabel && rawLabel !== disp?.key) {
    return `Monitor ${idx + 1} · ${rawLabel}`
  }
  const numMatch = String(disp?.key || "").match(/DISPLAY(\d+)/i)
  return numMatch ? `Monitor ${numMatch[1]}` : `Monitor ${idx + 1}`
}

function normalizeFsrQuality(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw
  const s = String(raw || "").trim().toLowerCase()
  if (s === "performance") return 0.588
  if (s === "balanced") return 0.667
  if (s === "quality") return 0.75
  const parsed = Number(s)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0.667
}

function isFsrQualityActive(key) {
  const cur = Number(form.GraphicUpscalingQuality)
  return Number.isFinite(cur) && Math.abs(cur - key) < 0.03
}

function selectResolution(key) {
  form.GraphicDisplayResolutions = key
  resMenuOpen.value = false
}

async function loadOptions(silent = false) {
  if (!silent) loading.value = true
  try {
    const snap = await nohesiOs.getOptionsSnapshot()
    if (snap && typeof snap === "object") {
      inMission.value = !!snap.inMission
      if (snap.values && typeof snap.values === "object") {
        Object.keys(form).forEach(k => {
          if (snap.values[k] !== undefined) {
            form[k] = k === "GraphicUpscalingQuality"
              ? normalizeFsrQuality(snap.values[k])
              : snap.values[k]
          }
        })
      }
      displayList.value = toLuaArray(snap.displays)
      resolutionList.value = toLuaArray(snap.resolutions)
      refreshRateList.value = toLuaArray(snap.refreshRates)
      if (displayList.value.length > 0 && form.GraphicDisplayDriver) {
        const exactMatch = displayList.value.find(d => d.key === form.GraphicDisplayDriver)
        if (!exactMatch) {
          const normCur = normalizeDisplayCompareKey(form.GraphicDisplayDriver)
          const fallbackMatch = displayList.value.find(d => normalizeDisplayCompareKey(d.key) === normCur)
          if (fallbackMatch) {
            form.GraphicDisplayDriver = fallbackMatch.key
          }
        }
      }
      if (snap.perf && typeof snap.perf === "object") {
        const activeProfile = snap.perf.perfProfile || snap.perf.profile
        const perfPatch = {}
        if (activeProfile) {
          perf.profile = String(activeProfile)
          perfPatch.perfProfile = perf.profile
        }
        if (typeof snap.perf.resolvedProfile === "string" && snap.perf.resolvedProfile) {
          perfPatch.resolvedProfile = snap.perf.resolvedProfile
        }
        if (snap.perf.targetFps) {
          perf.targetFps = Number(snap.perf.targetFps) || 70
          perfPatch.targetFps = perf.targetFps
        }
        if (snap.perf.localMaxTraffic !== undefined && Number.isFinite(Number(snap.perf.localMaxTraffic))) {
          perf.localMaxTraffic = Math.floor(Number(snap.perf.localMaxTraffic))
          perfPatch.localMaxTraffic = perf.localMaxTraffic
        }
        if (typeof snap.perf.adaptiveFpsEnabled === "boolean") {
          adaptiveFpsEnabled.value = snap.perf.adaptiveFpsEnabled
          perfPatch.adaptiveFpsEnabled = snap.perf.adaptiveFpsEnabled
        }
        if (snap.perf.hardware && typeof snap.perf.hardware === "object") {
          hardwareGpuName.value = String(snap.perf.hardware.gpuName || "")
          hardwareGpuMemoryMB.value = Math.floor(Number(snap.perf.hardware.gpuMemoryMB) || 0)
          adapterType.value = String(snap.perf.hardware.adapterType || "")
        }
        if (Object.keys(perfPatch).length > 0) {
          emit("patch-nohesi", { perf: perfPatch })
        }
      }
    }
  } catch (err) {
    if (!silent) {
      emit("toast", { text: "Erro ao ler definições de vídeo.", kind: "error" })
    }
  } finally {
    if (!silent) loading.value = false
  }
}

async function updateOption(key, value, label) {
  const prev = form[key]
  form[key] = value
  try {
    const res = await nohesiOs.setOptionValue(key, value)
    if (res != null && res !== false && res?.ok !== false) {
      emit("toast", { text: label || "Definição guardada.", kind: "info" })
    } else {
      form[key] = prev
      emit("toast", { text: res?.error || "Não foi possível aplicar a definição.", kind: "error" })
    }
  } catch (err) {
    form[key] = prev
    emit("toast", { text: err?.message || "Falha ao aplicar definição.", kind: "error" })
  }
}

async function toggleOption(key, label) {
  const next = !form[key]
  await updateOption(key, next, `${label}: ${next ? "Ligado" : "Desligado"}`)
}

function onSliderInput(key, event) {
  const val = parseFloat(event?.target?.value)
  if (Number.isFinite(val)) {
    form[key] = val
  }
}

async function onSliderCommit(key, event, label) {
  const val = parseFloat(event?.target?.value)
  if (!Number.isFinite(val)) return
  await updateOption(key, val, label)
}

async function applyDisplay() {
  if (applyingDisplay.value) return
  applyingDisplay.value = true
  resMenuOpen.value = false
  try {
    const res = await nohesiOs.applyDisplaySettings(
      form.GraphicDisplayModes,
      form.GraphicDisplayResolutions,
      form.GraphicDisplayRefreshRates,
      !!form.vsync,
      form.GraphicDisplayDriver || "",
    )
    if (res !== false && res?.ok !== false) {
      emit("toast", { text: `Ecrã aplicado (${formatRes(form.GraphicDisplayResolutions)})`, kind: "success" })
      await loadOptions()
    } else {
      emit("toast", { text: res?.error || "Não foi possível aplicar o ecrã.", kind: "error" })
    }
  } catch (err) {
    emit("toast", { text: "Falha ao aplicar definições de ecrã.", kind: "error" })
  } finally {
    applyingDisplay.value = false
  }
}

async function setPerfProfile(id) {
  const prev = perf.profile
  perf.profile = id
  emit("lock-field", { field: "perfProfile", locked: true })
  emit("patch-nohesi", { perf: { perfProfile: id } })
  try {
    const res = await nohesiMain.setPerfProfile(id)
    if (res === false || res?.ok === false) {
      perf.profile = prev
      emit("patch-nohesi", { perf: { perfProfile: prev } })
      emit("toast", { text: res?.error || "Não foi possível alterar o perfil.", kind: "error" })
      return
    }
    const nextProfile = String(res?.perfProfile || res?.profile || id)
    const nextResolved = typeof res?.resolvedProfile === "string" && res.resolvedProfile
      ? res.resolvedProfile
      : undefined
    perf.profile = nextProfile
    const perfPatch = { perfProfile: nextProfile }
    if (nextResolved) perfPatch.resolvedProfile = nextResolved
    emit("patch-nohesi", { perf: perfPatch })

    const needsRestart = Boolean(res?.restartRequired || res?.pendingVulkanKeys)
    pendingRestartBanner.value = needsRestart
    if (needsRestart) {
      emit("toast", {
        text: "Perfil guardado (Vulkan): reinicia o BeamNG uma vez para aplicar as novas definições.",
        kind: "warn",
      })
    } else {
      const label = PERF_PROFILES.find(p => p.id === nextProfile)?.label || nextProfile
      emit("toast", { text: `Perfil NoHesi: ${label}`, kind: "info" })
    }
    await loadOptions(true)
  } catch (err) {
    perf.profile = prev
    emit("patch-nohesi", { perf: { perfProfile: prev } })
    emit("toast", { text: err?.message || "Não foi possível alterar o perfil.", kind: "error" })
  } finally {
    emit("lock-field", { field: "perfProfile", locked: false })
  }
}

async function setTargetFps(fps) {
  const prev = perf.targetFps
  perf.targetFps = fps
  emit("lock-field", { field: "targetFps", locked: true })
  emit("patch-nohesi", { perf: { targetFps: fps } })
  try {
    const res = await nohesiMain.setTargetFps(fps)
    if (res === false || res?.ok === false) {
      perf.targetFps = prev
      emit("patch-nohesi", { perf: { targetFps: prev } })
      emit("toast", { text: res?.error || "Não foi possível definir o alvo de FPS.", kind: "error" })
      return
    }
    emit("toast", { text: `Alvo de FPS definido para ${fps} FPS`, kind: "info" })
  } catch (err) {
    perf.targetFps = prev
    emit("patch-nohesi", { perf: { targetFps: prev } })
    emit("toast", { text: err?.message || "Não foi possível definir o alvo de FPS.", kind: "error" })
  } finally {
    emit("lock-field", { field: "targetFps", locked: false })
  }
}

async function toggleAdaptiveFps() {
  const prev = adaptiveFpsEnabled.value
  const optimisticNext = !prev
  adaptiveFpsEnabled.value = optimisticNext
  emit("lock-field", { field: "adaptiveFpsEnabled", locked: true })
  emit("patch-nohesi", { perf: { adaptiveFpsEnabled: optimisticNext } })
  try {
    const res = await nohesiMain.toggleAdaptiveFps()
    if (res && typeof res === "object") {
      if (res.ok === false) {
        adaptiveFpsEnabled.value = prev
        emit("patch-nohesi", { perf: { adaptiveFpsEnabled: prev } })
        emit("toast", { text: res.error || "Não foi possível alterar Auto-FPS Adaptativo.", kind: "error" })
        return
      }
      const resolved = typeof res.enabled === "boolean" ? res.enabled : optimisticNext
      adaptiveFpsEnabled.value = resolved
      emit("patch-nohesi", { perf: { adaptiveFpsEnabled: resolved } })
      emit("toast", {
        text: resolved ? "Auto-FPS Adaptativo ativado." : "Auto-FPS Adaptativo desligado.",
        kind: "info",
      })
      return
    }
    if (typeof res === "boolean") {
      adaptiveFpsEnabled.value = res
      emit("patch-nohesi", { perf: { adaptiveFpsEnabled: res } })
      emit("toast", {
        text: res ? "Auto-FPS Adaptativo ativado." : "Auto-FPS Adaptativo desligado.",
        kind: "info",
      })
      return
    }
    adaptiveFpsEnabled.value = prev
    emit("patch-nohesi", { perf: { adaptiveFpsEnabled: prev } })
    emit("toast", { text: "Não foi possível alterar Auto-FPS Adaptativo.", kind: "error" })
  } catch (err) {
    adaptiveFpsEnabled.value = prev
    emit("patch-nohesi", { perf: { adaptiveFpsEnabled: prev } })
    emit("toast", {
      text: err?.message || "Falha ao alterar Auto-FPS Adaptativo.",
      kind: "error",
    })
  } finally {
    emit("lock-field", { field: "adaptiveFpsEnabled", locked: false })
  }
}

async function setLocalTrafficCap(opt) {
  const val = Math.floor(Number(opt?.val) || 0)
  const prev = perf.localMaxTraffic
  perf.localMaxTraffic = val
  emit("lock-field", { field: "localMaxTraffic", locked: true })
  emit("patch-nohesi", { perf: { localMaxTraffic: val } })
  try {
    const res = await nohesiMain.setLocalMaxTraffic(val)
    if (res === false || res?.ok === false) {
      perf.localMaxTraffic = prev
      emit("patch-nohesi", { perf: { localMaxTraffic: prev } })
      emit("toast", { text: res?.error || "Não foi possível definir o limite local de tráfego.", kind: "error" })
      return
    }
    const appliedVal = typeof res === "number" && Number.isFinite(res)
      ? Math.floor(res)
      : (typeof res?.cap === "number" && Number.isFinite(res.cap) ? Math.floor(res.cap) : val)
    perf.localMaxTraffic = appliedVal
    emit("patch-nohesi", { perf: { localMaxTraffic: appliedVal } })
    const msg = appliedVal < 0
      ? "Tráfego IA local desligado (+FPS)."
      : appliedVal === 0
        ? "Limite local de tráfego: Automático."
        : `Limite local de tráfego: máx. ${appliedVal} carros.`
    emit("toast", { text: msg, kind: "info" })
  } catch (err) {
    perf.localMaxTraffic = prev
    emit("patch-nohesi", { perf: { localMaxTraffic: prev } })
    emit("toast", { text: err?.message || "Falha ao definir limite local de tráfego.", kind: "error" })
  } finally {
    emit("lock-field", { field: "localMaxTraffic", locked: false })
  }
}

function setMinimapHidden(hidden) {
  const nextHidden = Boolean(hidden)
  minimapHidden.value = nextHidden
  try {
    window.localStorage?.setItem(MINIMAP_HIDDEN_STORAGE_KEY, nextHidden ? "1" : "0")
  } catch (_) {}
  try {
    window.dispatchEvent(new CustomEvent("nohesi-minimap-visibility", { detail: { hidden: nextHidden } }))
  } catch (_) {}
  emit("toast", {
    text: nextHidden ? "Minimapa oculto em condução (+FPS)." : "Minimapa em condução ligado.",
    kind: "info",
  })
}

function onMinimapStorageSync(ev) {
  if (ev && ev.key && ev.key !== MINIMAP_HIDDEN_STORAGE_KEY) return
  minimapHidden.value = readMinimapHiddenPref()
}

function onMinimapVisibilitySync(ev) {
  const detail = ev?.detail
  if (typeof detail === "boolean") {
    minimapHidden.value = detail
  } else if (detail && typeof detail === "object" && typeof detail.hidden === "boolean") {
    minimapHidden.value = detail.hidden
  } else {
    minimapHidden.value = readMinimapHiddenPref()
  }
}

async function restoreGraphics() {
  try {
    const res = await nohesiMain.restoreOriginalGraphics()
    if (res === false || res?.ok === false) {
      emit("toast", { text: res?.error || "Sem backup gráfico para restaurar.", kind: "error" })
      return
    }
    pendingRestartBanner.value = false
    emit("toast", { text: "Gráficos originais restaurados!", kind: "success" })
    await loadOptions(true)
  } catch (err) {
    emit("toast", { text: "Não foi possível restaurar os gráficos originais.", kind: "error" })
  }
}

let unregisterVideoNav = null

function handleVideoGamepadNav(evt) {
  if (!evt) return false
  if (evt.action === "back" && resMenuOpen.value) {
    resMenuOpen.value = false
    return true
  }
  return false
}

function onVideoKeyDown(event) {
  if (event.key !== "Escape") return
  if (resMenuOpen.value) {
    event.preventDefault()
    event.stopImmediatePropagation()
    event.stopPropagation()
    resMenuOpen.value = false
  }
}

onMounted(() => {
  minimapHidden.value = readMinimapHiddenPref()
  window.addEventListener("storage", onMinimapStorageSync)
  window.addEventListener("nohesi-minimap-visibility", onMinimapVisibilitySync)
  window.addEventListener("keydown", onVideoKeyDown, true)
  unregisterVideoNav = registerTabNavHandler("video", handleVideoGamepadNav)
  loadOptions(false)
})

onUnmounted(() => {
  window.removeEventListener("storage", onMinimapStorageSync)
  window.removeEventListener("nohesi-minimap-visibility", onMinimapVisibilitySync)
  window.removeEventListener("keydown", onVideoKeyDown, true)
  if (typeof unregisterVideoNav === "function") {
    unregisterVideoNav()
    unregisterVideoNav = null
  }
})
</script>

<style scoped>
@keyframes nhCardIn {
  from { opacity: 0; transform: translate3d(0, 8px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.nh-video-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.nh-video-loading {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  font-size: 13px;
}

.nh-video-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.nh-video-col {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  padding-right: 2px;
  animation: nhCardIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.nh-stagger-1 { animation-delay: 0ms; }
.nh-stagger-2 { animation-delay: 45ms; }

.nh-video-col::-webkit-scrollbar {
  width: 5px;
}

.nh-video-col::-webkit-scrollbar-track {
  background: transparent;
}

.nh-video-col::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.24);
  border-radius: 999px;
}

.nh-video-col::-webkit-scrollbar-thumb:hover {
  background: rgba(225, 29, 72, 0.65);
}

.nh-card {
  background: #10141c;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nh-quality-card {
  flex: 1;
}

.nh-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nh-head-right {
  display: flex;
  align-items: center;
  gap: 8px;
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
  font-size: 14px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-num { font-variant-numeric: tabular-nums; }

.nh-hw-badge {
  max-width: 240px;
  padding: 3px 8px;
  border-radius: 5px;
  background: #161c28;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #94a3b8;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-primary-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #07090d;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.14s ease, transform 0.1s ease;
}

.nh-primary-btn:hover:not(:disabled) {
  background: #e2e8f0;
  transform: translate3d(0, -1px, 0);
}

.nh-primary-btn:active:not(:disabled) { transform: scale(0.97); }
.nh-primary-btn:disabled { opacity: 0.55; cursor: default; }

.nh-mini-btn {
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  background: #161c28;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.nh-mini-btn:hover {
  background: #1e2636;
  border-color: rgba(255, 255, 255, 0.28);
  color: #ffffff;
  transform: translate3d(0, -1px, 0);
}

.nh-mini-btn:active { transform: scale(0.97); }

.nh-fps { font-size: 13.5px; font-weight: 700; color: currentColor; }
.nh-fps.is-good { color: #34d399; }
.nh-fps.is-warn { color: #fbbf24; }
.nh-fps.is-low { color: #fb7185; }

.nh-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.nh-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-label {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.11em;
  color: #8292a8;
  text-transform: uppercase;
}

.nh-hint {
  font-size: 10.5px;
  color: #64748b;
}

.nh-hint.is-warn-hint {
  color: #fbbf24;
  font-weight: 600;
}

.nh-inline-split {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.85fr);
  gap: 10px;
}

/* Sliding Segmented Controls */
.nh-seg {
  position: relative;
  display: grid;
  background: #0b0e14;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  padding: 3px;
}

.nh-seg-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.nh-seg-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.nh-seg-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.nh-seg-6 { grid-template-columns: repeat(6, minmax(0, 1fr)); }

.nh-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  border-radius: 6px;
  background: #ffffff;
  pointer-events: none;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-pill-2 { width: calc((100% - 6px) / 2); }
.nh-pill-3 { width: calc((100% - 6px) / 3); }
.nh-pill-4 { width: calc((100% - 6px) / 4); }
.nh-pill-6 { width: calc((100% - 6px) / 6); }

.nh-seg-btn {
  position: relative;
  z-index: 1;
  height: 27px;
  padding: 0 4px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #94a3b8;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: color 0.15s ease, transform 0.1s ease;
}

.nh-seg-btn:hover { color: #ffffff; }
.nh-seg-btn:active { transform: scale(0.97); }
.nh-seg-btn.is-active { color: #07090d; font-weight: 700; }

/* Pills (Monitor / Hz) */
.nh-pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.nh-pill {
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0b0e14;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.nh-pill:hover {
  border-color: rgba(255, 255, 255, 0.32);
  color: #ffffff;
}

.nh-pill:active { transform: scale(0.96); }

.nh-pill.is-active {
  background: #ffffff;
  border-color: #ffffff;
  color: #07090d;
  font-weight: 700;
}

/* Custom Dark Dropdown (no native select) */
.nh-dropdown-wrap {
  position: relative;
  width: 100%;
}

.nh-dropdown-trigger {
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0b0e14;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  transition: border-color 0.14s ease;
}

.nh-dropdown-trigger:hover,
.nh-dropdown-trigger.is-open {
  border-color: rgba(255, 255, 255, 0.38);
}

.nh-caret {
  display: inline-block;
  color: #94a3b8;
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), color 0.14s ease;
}

.nh-caret.is-open {
  transform: rotate(180deg);
  color: #e11d48;
}

.nh-dropdown-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  max-height: 196px;
  overflow-y: auto;
  z-index: 20;
  padding: 4px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #0d1118;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-dropdown-menu::-webkit-scrollbar { width: 5px; }
.nh-dropdown-menu::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.3);
  border-radius: 999px;
}

.nh-dropdown-opt {
  width: 100%;
  height: 28px;
  padding: 0 9px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.nh-dropdown-opt:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
}

.nh-dropdown-opt.is-active {
  background: #ffffff;
  color: #07090d;
  font-weight: 700;
}

.nh-drop-fade-enter-active {
  transition: opacity 0.14s cubic-bezier(0.22, 1, 0.36, 1), transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-drop-fade-leave-active {
  transition: opacity 0.1s ease-in, transform 0.1s ease-in;
}

.nh-drop-fade-enter-from,
.nh-drop-fade-leave-to {
  opacity: 0;
  transform: translate3d(0, -4px, 0);
}

/* Switches */
.nh-compact-switch-btn {
  height: 32px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #0b0e14;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease;
}

.nh-compact-switch-btn.is-on {
  border-color: rgba(16, 185, 129, 0.4);
  color: #ffffff;
}

.nh-toggle-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #141923;
  border: 1px solid rgba(255, 255, 255, 0.07);
  color: #f4f6f8;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.12s ease;
}

.nh-toggle-row:hover {
  background: #19202e;
  transform: translate3d(0, -1px, 0);
}

.nh-toggle-row:active { transform: scale(0.99); }
.nh-toggle-row.is-on { border-color: rgba(16, 185, 129, 0.38); }

.nh-toggle-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.nh-toggle-copy strong { font-size: 12px; font-weight: 700; color: #f4f6f8; }
.nh-toggle-copy span { font-size: 10.5px; color: #8292a8; }

.nh-switches-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.nh-sw {
  width: 34px;
  height: 18px;
  border-radius: 999px;
  background: #283244;
  position: relative;
  flex-shrink: 0;
  transition: background-color 0.18s ease;
}

.nh-sw.is-on { background: #10b981; }

.nh-sw-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-sw.is-on .nh-sw-thumb { transform: translate3d(16px, 0, 0); }

/* Slider */
.nh-slider-box {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #141923;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.nh-val {
  font-size: 11px;
  font-weight: 700;
  color: #ffffff;
}

.nh-range {
  width: 100%;
  accent-color: #e11d48;
  cursor: pointer;
  margin: 0;
}

/* Vulkan Notice Banner */
.nh-vulkan-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.32);
  color: #fde68a;
  font-size: 11px;
  line-height: 1.4;
}

.nh-vulkan-banner strong {
  color: #fef3c7;
  font-weight: 700;
}

.nh-restart-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  background: rgba(225, 29, 72, 0.12);
  border: 1px solid rgba(225, 29, 72, 0.38);
  color: #fecdd3;
  font-size: 11px;
  line-height: 1.4;
}

.nh-restart-banner strong {
  color: #fff1f2;
  font-weight: 700;
}

.nh-restart-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #e11d48;
  margin-top: 5px;
  flex-shrink: 0;
}

.nh-fps-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #f4f6f8;
}

.nh-fps-badge.is-good { color: #34d399; }
.nh-fps-badge.is-warn { color: #fbbf24; }
.nh-fps-badge.is-low { color: #fb7185; }

.nh-gpu-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}

.nh-gpu-bar {
  display: block;
  width: 2.5px;
  height: 12px;
  border-radius: 1px;
  background: currentColor;
  transform-origin: bottom center;
}

.nh-gpu-bar.b1 { transform: scaleY(0.42); opacity: 0.65; }
.nh-gpu-bar.b2 { transform: scaleY(0.72); opacity: 0.82; }
.nh-gpu-bar.b3 { transform: scaleY(0.58); opacity: 0.75; }
.nh-gpu-bar.b4 { transform: scaleY(1); opacity: 1; }

.nh-vulkan-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #f59e0b;
  margin-top: 5px;
  flex-shrink: 0;
}
</style>
