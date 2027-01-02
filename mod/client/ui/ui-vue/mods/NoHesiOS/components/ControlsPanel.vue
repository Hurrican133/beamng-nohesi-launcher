<template>
  <div
    v-if="!isSearching || totalSearchMatches > 0 || capturingAction"
    class="nhc-wrap"
    :class="{ 'is-searching': isSearching }"
  >
    <!-- Fixed Non-Scrolling Top Hardware Strip & 3 Sub-Tabs -->
    <div v-if="!isSearching" class="nhc-top-card">
      <div class="nhc-top-head">
        <div>
          <span class="nhc-kicker">HARDWARE, CALIBRAÇÃO &amp; FORCE FEEDBACK</span>
          <h3>Controlos &amp; Volante</h3>
        </div>

        <div class="nhc-top-actions">
          <button type="button" class="nhc-ghost-btn" :disabled="refreshing" @click="refreshAll">
            {{ refreshing ? "A detetar..." : "Detetar Hardware" }}
          </button>
          <button type="button" class="nhc-ghost-btn" @click="$emit('open-vanilla')">
            Painel Clássico →
          </button>
        </div>
      </div>

      <!-- Connected Devices Pills -->
      <div v-if="devices.length > 0" class="nhc-dev-strip">
        <span
          v-for="dev in devices"
          :key="dev.devname"
          class="nhc-dev-pill"
          :class="{ 'is-wheel': isWheelDevice(dev) }"
        >
          <span
            class="nhc-dot"
            :class="{ 'is-live': isWheelDevice(dev) || String(dev.devname || '').startsWith('gamepad') }"
            aria-hidden="true"
          />
          <span>{{ formatDeviceDisplayName(dev.name, dev.devname) }}</span>
          <em class="nhc-dev-id">{{ dev.devname }}</em>
        </span>
      </div>

      <!-- 3 Clean Sub-Tabs with GPU Sliding Pill -->
      <div class="nhc-subtabs" role="tablist" aria-label="Secções de Controlos" data-gp-inset>
        <span
          class="nhc-sub-pill"
          :style="{ transform: `translate3d(${activeSubTabIndex * 100}%, 0, 0)` }"
          aria-hidden="true"
        />
        <button
          v-for="tab in SUB_TABS"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeSubTab === tab.id"
          class="nhc-sub-btn"
          :class="{ 'is-active': activeSubTab === tab.id }"
          @click="selectSubTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <!-- Live Input Capture Banner (Pinned above scrolling body) -->
    <Transition name="nhc-fade">
      <div v-if="capturingAction" class="nhc-capture-banner" role="alert">
        <div class="nhc-capture-left">
          <span class="nhc-pulse-dot" aria-hidden="true" />
          <div>
            <strong>
              A escutar entrada para "{{ capturingAction.label }}"...
              <span class="nhc-num">({{ captureSecondsLeft }}s)</span>
            </strong>
            <span>Prime a tecla, botão do volante ou move o pedal/eixo (ESC ou Cancelar para sair).</span>
          </div>
        </div>
        <button type="button" class="nhc-danger-btn" @click="cancelCapture(true)">Cancelar</button>
      </div>
    </Transition>

    <!-- Scrollable Inner Body -->
    <div v-if="!isSearching || totalSearchMatches > 0" class="nhc-scroll-body">
      <!-- ==================== UNIFIED SEARCH RESULTS MODE ==================== -->
      <template v-if="isSearching">
        <template v-if="totalSearchMatches > 0">
          <!-- 1. Matching Bindings -->
          <div v-if="searchMatchedActions.length > 0" class="nhc-section">
            <div class="nhc-search-head">
              <span class="nhc-kicker">MAPEAMENTO DE TECLAS &amp; VOLANTE</span>
              <span class="nhc-count-pill nhc-num">{{ searchMatchedActions.length }}</span>
            </div>
            <div class="nhc-bind-list">
              <div
                v-for="act in searchMatchedActions"
                :key="act.id"
                class="nhc-bind-row"
                :class="{ 'is-capturing': capturingAction && capturingAction.id === act.id }"
              >
                <div class="nhc-bind-copy">
                  <strong>{{ act.label }}</strong>
                  <span>{{ act.desc }}</span>
                </div>

                <div class="nhc-bind-right">
                  <div class="nhc-chips">
                    <span v-if="getBindingsForAction(act.id).length === 0" class="nhc-chip is-empty">
                      Não atribuído
                    </span>
                    <span
                      v-for="b in getBindingsForAction(act.id)"
                      :key="`${b.devname}:${b.control}`"
                      class="nhc-chip"
                      :class="{ 'is-wheel': isWheelName(b.devname, b.devicetype) }"
                    >
                      <span class="nhc-chip-dev">{{ shortDevLabel(b.devname) }}</span>
                      <strong class="nhc-num">{{ formatControlLabel(b.control) }}</strong>
                      <button
                        type="button"
                        class="nhc-chip-x"
                        title="Remover ligação"
                        @click="unbindAction(b)"
                      >
                        ✕
                      </button>
                    </span>
                  </div>

                  <button
                    type="button"
                    class="nhc-bind-btn"
                    :class="{ 'is-active': capturingAction && capturingAction.id === act.id }"
                    @click="startCapture(act)"
                  >
                    {{ capturingAction && capturingAction.id === act.id ? "A escutar..." : "Alterar" }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- 2. Matching Calibration Axes -->
          <div v-if="searchMatchedAxes.length > 0 || matchesCalibrationMeta" class="nhc-card">
            <div class="nhc-card-head">
              <div>
                <span class="nhc-kicker">CALIBRAÇÃO &amp; EIXOS</span>
                <h4>Calibrar: {{ selectedAxisMeta.label }}</h4>
              </div>
              <span class="nhc-live-badge">
                <span class="nhc-dot is-live" aria-hidden="true" />
                <span>AO VIVO</span>
              </span>
            </div>

            <div class="nhc-cat-pills">
              <button
                v-for="axis in (searchMatchedAxes.length > 0 ? searchMatchedAxes : PRIMARY_AXES)"
                :key="axis.id"
                type="button"
                class="nhc-cat-btn"
                :class="{ 'is-active': selectedAxisId === axis.id }"
                @click="selectedAxisId = axis.id"
              >
                {{ axis.label }} ({{ formatAxisPct(axis.id) }})
              </button>
            </div>

            <div v-if="!selectedAxisBinding" class="nhc-empty-box">
              <strong>Nenhum eixo atribuído a "{{ selectedAxisMeta.label }}".</strong>
              <span>Atribui um eixo de volante ou pedal para configurar zona morta e linearidade.</span>
              <button type="button" class="nhc-primary-btn" @click="goBindSelectedAxis">
                Atribuir {{ selectedAxisMeta.label }} agora
              </button>
            </div>

            <div v-else class="nhc-cal-controls">
              <button
                type="button"
                role="switch"
                :aria-checked="selectedAxisBinding.isInverted"
                class="nhc-toggle-row"
                :class="{ 'is-on': selectedAxisBinding.isInverted }"
                @click="toggleAxisInverted"
              >
                <div>
                  <strong>Inverter Eixo</strong>
                  <span>Corrige pedais ou direção que funcionam ao contrário.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': selectedAxisBinding.isInverted }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>

              <div class="nhc-xy-grid">
                <div class="nhc-slider-block">
                  <div class="nhc-slider-head">
                    <span class="nhc-label">ZONA MORTA INICIAL</span>
                    <strong class="nhc-num">{{ Math.round((selectedAxisBinding.deadzoneResting || 0) * 100) }}%</strong>
                  </div>
                  <input
                    type="range"
                    class="nh-range"
                    min="0"
                    max="0.35"
                    step="0.01"
                    :value="selectedAxisBinding.deadzoneResting || 0"
                    :style="{ '--nh-range-progress': rangePct(selectedAxisBinding.deadzoneResting || 0, 0, 0.35) }"
                    @input="onAxisSliderInput('deadzoneResting', $event)"
                    @change="onAxisSliderCommit('deadzoneResting', $event, 'Zona morta inicial')"
                  />
                </div>

                <div class="nhc-slider-block">
                  <div class="nhc-slider-head">
                    <span class="nhc-label">ZONA MORTA FINAL</span>
                    <strong class="nhc-num">{{ Math.round((selectedAxisBinding.deadzoneEnd || 0) * 100) }}%</strong>
                  </div>
                  <input
                    type="range"
                    class="nh-range"
                    min="0"
                    max="0.35"
                    step="0.01"
                    :value="selectedAxisBinding.deadzoneEnd || 0"
                    :style="{ '--nh-range-progress': rangePct(selectedAxisBinding.deadzoneEnd || 0, 0, 0.35) }"
                    @input="onAxisSliderInput('deadzoneEnd', $event)"
                    @change="onAxisSliderCommit('deadzoneEnd', $event, 'Zona morta final')"
                  />
                </div>
              </div>

              <div class="nhc-slider-block">
                <div class="nhc-slider-head">
                  <span class="nhc-label">LINEARIDADE (SENSIBILIDADE)</span>
                  <strong class="nhc-num">{{ Number(selectedAxisBinding.linearity || 1).toFixed(2) }}</strong>
                </div>
                <input
                  type="range"
                  class="nh-range"
                  min="0.5"
                  max="3.0"
                  step="0.05"
                  :value="selectedAxisBinding.linearity || 1.0"
                  :style="{ '--nh-range-progress': rangePct(selectedAxisBinding.linearity || 1.0, 0.5, 3.0) }"
                  @input="onAxisSliderInput('linearity', $event)"
                  @change="onAxisSliderCommit('linearity', $event, 'Linearidade')"
                />
              </div>

              <div class="nhc-slider-block">
                <span class="nhc-label">FILTRO DE ENTRADA</span>
                <div class="nhc-seg nhc-seg-4" role="radiogroup" aria-label="Filtro de Entrada" data-gp-inset>
                  <span
                    class="nhc-seg-pill nhc-pill-4"
                    :style="{ transform: `translate3d(${filterTypeIndex * 100}%, 0, 0)` }"
                    aria-hidden="true"
                  />
                  <button
                    v-for="flt in FILTER_TYPES"
                    :key="flt.val"
                    type="button"
                    role="radio"
                    :aria-checked="Number(selectedAxisBinding.filterType) === flt.val"
                    class="nhc-seg-btn"
                    :class="{ 'is-active': Number(selectedAxisBinding.filterType) === flt.val }"
                    @click="commitAxisPatch({ filterType: flt.val }, `Filtro: ${flt.label}`)"
                  >
                    {{ flt.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- 3. Matching Force Feedback Settings -->
          <div v-if="searchMatchedFfbIds.size > 0" class="nhc-card">
            <div class="nhc-card-head">
              <div>
                <span class="nhc-kicker">RETORNO DE FORÇA · VOLANTE</span>
                <h4>Force Feedback (FFB)</h4>
              </div>
              <div class="nhc-top-actions">
                <span v-if="activeFfbDevice" class="nhc-live-badge" :class="{ 'is-off': !activeFfbDevice.isForceEnabled }">
                  <span class="nhc-dot" :class="{ 'is-live': activeFfbDevice.isForceEnabled }" aria-hidden="true" />
                  <span>{{ activeFfbDevice.name }}</span>
                </span>
                <button type="button" class="nhc-ghost-btn" :disabled="refreshing" @click="refreshAll">
                  {{ refreshing ? "A detetar..." : "Detetar Volante" }}
                </button>
              </div>
            </div>

            <div v-if="ffbDevices.length === 0" class="nhc-empty-box">
              <strong>Nenhum volante com Force Feedback detetado.</strong>
              <span>Liga o teu volante USB (Logitech, Thrustmaster, Fanatec, Moza) e clica em Detetar Volante.</span>
            </div>

            <div v-else-if="activeFfbDevice" class="nhc-cal-controls">
              <div v-if="ffbDevices.length > 1" class="nhc-cat-pills">
                <button
                  v-for="dev in ffbDevices"
                  :key="dev.devname"
                  type="button"
                  class="nhc-cat-btn"
                  :class="{ 'is-active': selectedFfbDevname === dev.devname }"
                  @click="selectedFfbDevname = dev.devname"
                >
                  {{ dev.name }}
                </button>
              </div>

              <button
                v-if="searchMatchedFfbIds.has('ffbEnabled')"
                type="button"
                role="switch"
                :aria-checked="activeFfbDevice.isForceEnabled"
                class="nhc-toggle-row"
                :class="{ 'is-on': activeFfbDevice.isForceEnabled }"
                @click="toggleFfbField('isForceEnabled', 'Force Feedback')"
              >
                <div>
                  <strong>Ativar Force Feedback</strong>
                  <span>Liga ou desliga o retorno de força no volante em tempo real.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': activeFfbDevice.isForceEnabled }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>

              <div v-if="searchMatchedFfbIds.has('ffbStrength') || searchMatchedFfbIds.has('ffbSmoothing')" class="nhc-xy-grid">
                <div v-if="searchMatchedFfbIds.has('ffbStrength')" class="nhc-slider-block">
                  <div class="nhc-slider-head">
                    <span class="nhc-label">FORÇA (STRENGTH)</span>
                    <strong class="nhc-num">{{ activeFfbDevice.forceCoef }}</strong>
                  </div>
                  <input
                    type="range"
                    class="nh-range"
                    min="0"
                    max="600"
                    step="5"
                    :value="activeFfbDevice.forceCoef"
                    :style="{ '--nh-range-progress': rangePct(activeFfbDevice.forceCoef, 0, 600) }"
                    @input="onFfbSliderInput('forceCoef', $event, true)"
                    @change="onFfbSliderCommit('forceCoef', $event, true, 'Força FFB')"
                  />
                </div>

                <div v-if="searchMatchedFfbIds.has('ffbSmoothing')" class="nhc-slider-block">
                  <div class="nhc-slider-head">
                    <span class="nhc-label">SUAVIZAÇÃO (SMOOTHING)</span>
                    <strong class="nhc-num">{{ activeFfbDevice.smoothing }}</strong>
                  </div>
                  <input
                    type="range"
                    class="nh-range"
                    min="0"
                    max="500"
                    step="10"
                    :value="activeFfbDevice.smoothing"
                    :style="{ '--nh-range-progress': rangePct(activeFfbDevice.smoothing, 0, 500) }"
                    @input="onFfbSliderInput('smoothing', $event, true)"
                    @change="onFfbSliderCommit('smoothing', $event, true, 'Suavização FFB')"
                  />
                </div>
              </div>

              <div v-if="searchMatchedFfbIds.has('ffbInverted') || searchMatchedFfbIds.has('ffbLowSpeed')" class="nhc-xy-grid">
                <button
                  v-if="searchMatchedFfbIds.has('ffbInverted')"
                  type="button"
                  role="switch"
                  :aria-checked="activeFfbDevice.isForceInverted"
                  class="nhc-toggle-row"
                  :class="{ 'is-on': activeFfbDevice.isForceInverted }"
                  @click="toggleFfbField('isForceInverted', 'Inverter FFB')"
                >
                  <div>
                    <strong>Inverter FFB</strong>
                    <span>Se o volante puxar ao contrário.</span>
                  </div>
                  <span class="nh-switch" :class="{ 'is-on': activeFfbDevice.isForceInverted }" aria-hidden="true">
                    <span class="nh-switch-thumb" />
                  </span>
                </button>

                <button
                  v-if="searchMatchedFfbIds.has('ffbLowSpeed')"
                  type="button"
                  role="switch"
                  :aria-checked="activeFfbDevice.lowspeedCoef"
                  class="nhc-toggle-row"
                  :class="{ 'is-on': activeFfbDevice.lowspeedCoef }"
                  @click="toggleFfbField('lowspeedCoef', 'Redução FFB a baixa velocidade')"
                >
                  <div>
                    <strong>Reduzir a Baixa Vel.</strong>
                    <span>Evita vibração parado em PA.</span>
                  </div>
                  <span class="nh-switch" :class="{ 'is-on': activeFfbDevice.lowspeedCoef }" aria-hidden="true">
                    <span class="nh-switch-thumb" />
                  </span>
                </button>
              </div>

              <div v-if="searchMatchedFfbIds.has('ffbGforce') || searchMatchedFfbIds.has('ffbSoftlock')" class="nhc-xy-grid">
                <div v-if="searchMatchedFfbIds.has('ffbGforce')" class="nhc-slider-block">
                  <div class="nhc-slider-head">
                    <span class="nhc-label">FORÇA LATERAL (G-FORCE)</span>
                    <strong class="nhc-num">{{ Math.round((activeFfbDevice.gforceCoef || 0) * 100) }}%</strong>
                  </div>
                  <input
                    type="range"
                    class="nh-range"
                    min="0"
                    max="0.20"
                    step="0.01"
                    :value="activeFfbDevice.gforceCoef"
                    :style="{ '--nh-range-progress': rangePct(activeFfbDevice.gforceCoef, 0, 0.2) }"
                    @input="onFfbSliderInput('gforceCoef', $event, false)"
                    @change="onFfbSliderCommit('gforceCoef', $event, false, 'Força Lateral FFB')"
                  />
                </div>

                <div v-if="searchMatchedFfbIds.has('ffbSoftlock')" class="nhc-slider-block">
                  <div class="nhc-slider-head">
                    <span class="nhc-label">BATENTE (SOFT LOCK)</span>
                    <strong class="nhc-num">{{ Math.round((activeFfbDevice.softlockForce || 0) * 100) }}%</strong>
                  </div>
                  <input
                    type="range"
                    class="nh-range"
                    min="0"
                    max="1"
                    step="0.05"
                    :value="activeFfbDevice.softlockForce"
                    :style="{ '--nh-range-progress': rangePct(activeFfbDevice.softlockForce, 0, 1) }"
                    @input="onFfbSliderInput('softlockForce', $event, false)"
                    @change="onFfbSliderCommit('softlockForce', $event, false, 'Soft Lock')"
                  />
                </div>
              </div>

              <div v-if="searchMatchedFfbIds.has('ffbAngle') || searchMatchedFfbIds.has('ffbFrequency')" class="nhc-xy-grid">
                <div v-if="searchMatchedFfbIds.has('ffbAngle')" class="nhc-slider-block">
                  <span class="nhc-label">ÂNGULO DE DIREÇÃO (°)</span>
                  <div class="nhc-seg nhc-seg-4" role="radiogroup" aria-label="Ângulo de Direção" data-gp-inset>
                    <span
                      v-if="ffbAngleIndex >= 0"
                      class="nhc-seg-pill nhc-pill-4"
                      :style="{ transform: `translate3d(${ffbAngleIndex * 100}%, 0, 0)` }"
                      aria-hidden="true"
                    />
                    <button
                      v-for="deg in FFB_ANGLE_OPTS"
                      :key="deg"
                      type="button"
                      role="radio"
                      :aria-checked="Number(activeFfbDevice.angle) === deg"
                      class="nhc-seg-btn nhc-num"
                      :class="{ 'is-active': Number(activeFfbDevice.angle) === deg }"
                      @click="patchFfb({ angle: deg }, `Ângulo: ${deg}°`)"
                    >
                      {{ deg }}°
                    </button>
                  </div>
                </div>

                <div v-if="searchMatchedFfbIds.has('ffbFrequency')" class="nhc-slider-block">
                  <span class="nhc-label">TAXA DE ATUALIZAÇÃO (Hz)</span>
                  <div class="nhc-seg nhc-seg-5" role="radiogroup" aria-label="Taxa de Atualização FFB" data-gp-inset>
                    <span
                      v-if="ffbFreqIndex >= 0"
                      class="nhc-seg-pill nhc-pill-5"
                      :style="{ transform: `translate3d(${ffbFreqIndex * 100}%, 0, 0)` }"
                      aria-hidden="true"
                    />
                    <button
                      v-for="hz in FFB_FREQ_OPTS"
                      :key="hz.value"
                      type="button"
                      role="radio"
                      :aria-checked="Number(activeFfbDevice.frequency) === hz.value"
                      class="nhc-seg-btn nhc-num"
                      :class="{ 'is-active': Number(activeFfbDevice.frequency) === hz.value }"
                      @click="patchFfb({ frequency: hz.value }, `Taxa FFB: ${hz.label}`)"
                    >
                      {{ hz.label }}
                    </button>
                  </div>
                </div>
              </div>

              <div v-if="searchMatchedFfbIds.has('ffbUpdateType')" class="nhc-slider-block">
                <span class="nhc-label">MODO DE ATUALIZAÇÃO FFB</span>
                <div class="nhc-seg nhc-seg-2" role="radiogroup" aria-label="Modo de Atualização FFB" data-gp-inset>
                  <span
                    class="nhc-seg-pill nhc-pill-2"
                    :style="{ transform: `translate3d(${ffbUpdateTypeIndex * 100}%, 0, 0)` }"
                    aria-hidden="true"
                  />
                  <button
                    v-for="opt in FFB_UPDATE_OPTS"
                    :key="opt.value"
                    type="button"
                    role="radio"
                    :aria-checked="Number(activeFfbDevice.updateType || 0) === opt.value"
                    class="nhc-seg-btn"
                    :class="{ 'is-active': Number(activeFfbDevice.updateType || 0) === opt.value }"
                    @click="patchFfb({ updateType: opt.value }, `Atualização FFB: ${opt.label}`)"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- 4. Matching Curated NoHesi Quick Keybinds -->
          <div v-if="searchMatchedKeybinds.length > 0" class="nhc-card">
            <div class="nhc-card-head">
              <div>
                <span class="nhc-kicker">TECLADO &amp; ATALHOS</span>
                <h4>Atalhos Rápidos NoHesi OS</h4>
              </div>
              <button type="button" class="nhc-ghost-btn" @click="$emit('open-vanilla')">
                Painel Clássico →
              </button>
            </div>
            <div class="nhc-keybinds-grid">
              <div
                v-for="kb in searchMatchedKeybinds"
                :key="kb.id"
                class="nhc-kb-row"
              >
                <span class="nhc-kb-label">{{ kb.label }}</span>
                <span class="nhc-kb-keys">
                  <kbd v-for="cap in kb.keys" :key="cap" class="nhc-kbd">{{ cap }}</kbd>
                </span>
              </div>
            </div>
          </div>
        </template>
      </template>

      <!-- ==================== SUB-TAB 1: MAPEAMENTO ==================== -->
      <div v-else-if="activeSubTab === 'bindings'" class="nhc-section">
        <div class="nhc-cat-bar">
          <div class="nhc-cat-pills">
            <button
              v-for="cat in BINDING_CATEGORIES"
              :key="cat.id"
              type="button"
              class="nhc-cat-btn"
              :class="{ 'is-active': activeCategory === cat.id }"
              @click="activeCategory = cat.id"
            >
              {{ cat.label }}
            </button>
          </div>

          <button
            type="button"
            class="nhc-danger-btn"
            :disabled="resetting"
            @click="confirmResetControls"
          >
            {{ resetConfirm ? "Confirmar Repor Padrão?" : "Repor Padrão" }}
          </button>
        </div>

        <div class="nhc-bind-list">
          <div
            v-for="act in visibleActions"
            :key="act.id"
            class="nhc-bind-row"
            :class="{ 'is-capturing': capturingAction && capturingAction.id === act.id }"
          >
            <div class="nhc-bind-copy">
              <strong>{{ act.label }}</strong>
              <span>{{ act.desc }}</span>
            </div>

            <div class="nhc-bind-right">
              <div class="nhc-chips">
                <span v-if="getBindingsForAction(act.id).length === 0" class="nhc-chip is-empty">
                  Não atribuído
                </span>
                <span
                  v-for="b in getBindingsForAction(act.id)"
                  :key="`${b.devname}:${b.control}`"
                  class="nhc-chip"
                  :class="{ 'is-wheel': isWheelName(b.devname, b.devicetype) }"
                >
                  <span class="nhc-chip-dev">{{ shortDevLabel(b.devname) }}</span>
                  <strong class="nhc-num">{{ formatControlLabel(b.control) }}</strong>
                  <button
                    type="button"
                    class="nhc-chip-x"
                    title="Remover ligação"
                    @click="unbindAction(b)"
                  >
                    ✕
                  </button>
                </span>
              </div>

              <button
                type="button"
                class="nhc-bind-btn"
                :class="{ 'is-active': capturingAction && capturingAction.id === act.id }"
                @click="startCapture(act)"
              >
                {{ capturingAction && capturingAction.id === act.id ? "A escutar..." : "Alterar" }}
              </button>
            </div>
          </div>
        </div>

        <!-- Collapsible NoHesi Quick Keybinds Reference -->
        <div class="nhc-adv nhc-keybinds-box">
          <button
            type="button"
            class="nhc-adv-btn"
            :aria-expanded="keybindsOpen"
            @click="keybindsOpen = !keybindsOpen"
          >
            <span class="nhc-adv-title">
              <span>Referência Rápida · Atalhos NoHesi OS</span>
              <span class="nhc-count-pill nhc-num">{{ NOHESI_KEYBINDS.length }}</span>
            </span>
            <span class="nhc-adv-toggle-lbl">{{ keybindsOpen ? "Ocultar ▴" : "Mostrar ▾" }}</span>
          </button>

          <div v-if="keybindsOpen" class="nhc-adv-body">
            <div class="nhc-keybinds-grid">
              <div
                v-for="kb in NOHESI_KEYBINDS"
                :key="kb.id"
                class="nhc-kb-row"
              >
                <span class="nhc-kb-label">{{ kb.label }}</span>
                <span class="nhc-kb-keys">
                  <kbd v-for="cap in kb.keys" :key="cap" class="nhc-kbd">{{ cap }}</kbd>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== SUB-TAB 2: CALIBRAÇÃO & EIXOS ==================== -->
      <div v-else-if="activeSubTab === 'calibration'" class="nhc-cal-grid">
        <!-- Left: Live Real-Time Axis Monitor -->
        <div class="nhc-card">
          <div class="nhc-card-head">
            <div>
              <span class="nhc-kicker">VERIFICAÇÃO EM TEMPO REAL</span>
              <h4>Monitor de Volante &amp; Pedais</h4>
            </div>
            <span class="nhc-live-badge">
              <span class="nhc-dot is-live" aria-hidden="true" />
              <span>AO VIVO</span>
            </span>
          </div>

          <p class="nhc-muted-hint">
            Roda o volante ou carrega nos pedais para verificar a resposta e detetar desvios ou eixos invertidos.
          </p>

          <div class="nhc-meter-list">
            <button
              v-for="axis in PRIMARY_AXES"
              :key="axis.id"
              type="button"
              class="nhc-meter-card"
              :class="{ 'is-selected': selectedAxisId === axis.id }"
              @click="selectedAxisId = axis.id"
            >
              <div class="nhc-meter-top">
                <div class="nhc-meter-title">
                  <strong>{{ axis.label }}</strong>
                  <span v-if="getPrimaryAxisBinding(axis.id)" class="nhc-meter-src">
                    {{ shortDevLabel(getPrimaryAxisBinding(axis.id).devname) }} · {{ formatControlLabel(getPrimaryAxisBinding(axis.id).control) }}
                  </span>
                  <span v-else class="nhc-meter-src is-missing">Sem eixo atribuído</span>
                </div>
                <strong class="nhc-num nhc-meter-val">{{ formatAxisPct(axis.id) }}</strong>
              </div>

              <!-- Centered bar for steering, 0..100 bar for pedals -->
              <div v-if="axis.centered" class="nhc-bar-track is-centered">
                <span class="nhc-bar-center-mark" aria-hidden="true" />
                <span class="nhc-bar-fill is-steer" :style="getSteerBarStyle()" />
              </div>
              <div v-else class="nhc-bar-track">
                <span
                  class="nhc-bar-fill"
                  :class="'is-' + axis.id"
                  :style="{ width: `${Math.round(clamp(liveAxisValues[axis.id] || 0, 0, 1) * 100)}%` }"
                />
              </div>
            </button>
          </div>

          <div v-if="lastRawSignal" class="nhc-raw-foot nhc-num">
            Último sinal: <strong>{{ lastRawSignal.devName }}</strong> · <code>{{ lastRawSignal.control }}</code> = {{ lastRawSignal.value.toFixed(2) }}
          </div>
        </div>

        <!-- Right: Per-Axis Calibration Controls -->
        <div class="nhc-card">
          <div class="nhc-card-head">
            <div>
              <span class="nhc-kicker">AJUSTE FINO DO EIXO</span>
              <h4>Calibrar: {{ selectedAxisMeta.label }}</h4>
            </div>
          </div>

          <div v-if="!selectedAxisBinding" class="nhc-empty-box">
            <strong>Nenhum eixo atribuído a "{{ selectedAxisMeta.label }}".</strong>
            <span>Vai ao separador Mapeamento e clica em Alterar para atribuir o volante ou pedal.</span>
            <button type="button" class="nhc-primary-btn" @click="goBindSelectedAxis">
              Atribuir {{ selectedAxisMeta.label }} agora
            </button>
          </div>

          <div v-else class="nhc-cal-controls">
            <!-- Invert Axis Toggle -->
            <button
              type="button"
              role="switch"
              :aria-checked="selectedAxisBinding.isInverted"
              class="nhc-toggle-row"
              :class="{ 'is-on': selectedAxisBinding.isInverted }"
              @click="toggleAxisInverted"
            >
              <div>
                <strong>Inverter Eixo</strong>
                <span>Corrige pedais ou direção que funcionam ao contrário (ex: Logitech/Thrustmaster).</span>
              </div>
              <span class="nh-switch" :class="{ 'is-on': selectedAxisBinding.isInverted }" aria-hidden="true">
                <span class="nh-switch-thumb" />
              </span>
            </button>

            <!-- Deadzone Resting -->
            <div class="nhc-slider-block">
              <div class="nhc-slider-head">
                <span class="nhc-label">ZONA MORTA INICIAL (REPOUSO)</span>
                <strong class="nhc-num">{{ Math.round((selectedAxisBinding.deadzoneResting || 0) * 100) }}%</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                min="0"
                max="0.35"
                step="0.01"
                :value="selectedAxisBinding.deadzoneResting || 0"
                :style="{ '--nh-range-progress': rangePct(selectedAxisBinding.deadzoneResting || 0, 0, 0.35) }"
                aria-label="Zona Morta Inicial"
                @input="onAxisSliderInput('deadzoneResting', $event)"
                @change="onAxisSliderCommit('deadzoneResting', $event, 'Zona morta inicial')"
              />
            </div>

            <!-- Deadzone End -->
            <div class="nhc-slider-block">
              <div class="nhc-slider-head">
                <span class="nhc-label">ZONA MORTA FINAL (FIM DE CURSO)</span>
                <strong class="nhc-num">{{ Math.round((selectedAxisBinding.deadzoneEnd || 0) * 100) }}%</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                min="0"
                max="0.35"
                step="0.01"
                :value="selectedAxisBinding.deadzoneEnd || 0"
                :style="{ '--nh-range-progress': rangePct(selectedAxisBinding.deadzoneEnd || 0, 0, 0.35) }"
                aria-label="Zona Morta Final"
                @input="onAxisSliderInput('deadzoneEnd', $event)"
                @change="onAxisSliderCommit('deadzoneEnd', $event, 'Zona morta final')"
              />
            </div>

            <!-- Linearity -->
            <div class="nhc-slider-block">
              <div class="nhc-slider-head">
                <span class="nhc-label">LINEARIDADE (SENSIBILIDADE)</span>
                <strong class="nhc-num">{{ Number(selectedAxisBinding.linearity || 1).toFixed(2) }}</strong>
              </div>
              <input
                type="range"
                class="nh-range"
                min="0.5"
                max="3.0"
                step="0.05"
                :value="selectedAxisBinding.linearity || 1.0"
                :style="{ '--nh-range-progress': rangePct(selectedAxisBinding.linearity || 1.0, 0.5, 3.0) }"
                aria-label="Linearidade"
                @input="onAxisSliderInput('linearity', $event)"
                @change="onAxisSliderCommit('linearity', $event, 'Linearidade')"
              />
            </div>

            <!-- Filter Type (Sliding White Pill) -->
            <div class="nhc-slider-block">
              <span class="nhc-label">FILTRO DE ENTRADA</span>
              <div class="nhc-seg nhc-seg-4" role="radiogroup" aria-label="Filtro de Entrada" data-gp-inset>
                <span
                  class="nhc-seg-pill nhc-pill-4"
                  :style="{ transform: `translate3d(${filterTypeIndex * 100}%, 0, 0)` }"
                  aria-hidden="true"
                />
                <button
                  v-for="flt in FILTER_TYPES"
                  :key="flt.val"
                  type="button"
                  role="radio"
                  :aria-checked="Number(selectedAxisBinding.filterType) === flt.val"
                  class="nhc-seg-btn"
                  :class="{ 'is-active': Number(selectedAxisBinding.filterType) === flt.val }"
                  @click="commitAxisPatch({ filterType: flt.val }, `Filtro: ${flt.label}`)"
                >
                  {{ flt.label }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== SUB-TAB 3: FORCE FEEDBACK ==================== -->
      <div v-else class="nhc-section">
        <div class="nhc-card">
          <div class="nhc-card-head">
            <div>
              <span class="nhc-kicker">RETORNO DE FORÇA · VOLANTE</span>
              <h4>Force Feedback (FFB)</h4>
            </div>
            <span v-if="activeFfbDevice" class="nhc-live-badge" :class="{ 'is-off': !activeFfbDevice.isForceEnabled }">
              <span class="nhc-dot" :class="{ 'is-live': activeFfbDevice.isForceEnabled }" aria-hidden="true" />
              <span>{{ activeFfbDevice.name }}</span>
            </span>
          </div>

          <div v-if="ffbDevices.length === 0" class="nhc-empty-box">
            <strong>Nenhum volante com Force Feedback detetado.</strong>
            <span>Liga o teu volante USB (Logitech, Thrustmaster, Fanatec, Moza) e clica em Detetar Hardware.</span>
          </div>

          <div v-else-if="activeFfbDevice" class="nhc-cal-controls">
            <div v-if="ffbDevices.length > 1" class="nhc-cat-pills">
              <button
                v-for="dev in ffbDevices"
                :key="dev.devname"
                type="button"
                class="nhc-cat-btn"
                :class="{ 'is-active': selectedFfbDevname === dev.devname }"
                @click="selectedFfbDevname = dev.devname"
              >
                {{ dev.name }}
              </button>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="activeFfbDevice.isForceEnabled"
              class="nhc-toggle-row"
              :class="{ 'is-on': activeFfbDevice.isForceEnabled }"
              @click="toggleFfbField('isForceEnabled', 'Force Feedback')"
            >
              <div>
                <strong>Ativar Force Feedback</strong>
                <span>Liga ou desliga o retorno de força no volante em tempo real.</span>
              </div>
              <span class="nh-switch" :class="{ 'is-on': activeFfbDevice.isForceEnabled }" aria-hidden="true">
                <span class="nh-switch-thumb" />
              </span>
            </button>

            <div class="nhc-xy-grid">
              <div class="nhc-slider-block">
                <div class="nhc-slider-head">
                  <span class="nhc-label">FORÇA (STRENGTH)</span>
                  <strong class="nhc-num">{{ activeFfbDevice.forceCoef }}</strong>
                </div>
                <input
                  type="range"
                  class="nh-range"
                  min="0"
                  max="600"
                  step="5"
                  :value="activeFfbDevice.forceCoef"
                  :style="{ '--nh-range-progress': rangePct(activeFfbDevice.forceCoef, 0, 600) }"
                  aria-label="Força Force Feedback"
                  @input="onFfbSliderInput('forceCoef', $event, true)"
                  @change="onFfbSliderCommit('forceCoef', $event, true, 'Força FFB')"
                />
              </div>

              <div class="nhc-slider-block">
                <div class="nhc-slider-head">
                  <span class="nhc-label">SUAVIZAÇÃO (SMOOTHING)</span>
                  <strong class="nhc-num">{{ activeFfbDevice.smoothing }}</strong>
                </div>
                <input
                  type="range"
                  class="nh-range"
                  min="0"
                  max="500"
                  step="10"
                  :value="activeFfbDevice.smoothing"
                  :style="{ '--nh-range-progress': rangePct(activeFfbDevice.smoothing, 0, 500) }"
                  aria-label="Suavização Force Feedback"
                  @input="onFfbSliderInput('smoothing', $event, true)"
                  @change="onFfbSliderCommit('smoothing', $event, true, 'Suavização FFB')"
                />
              </div>
            </div>

            <div class="nhc-xy-grid">
              <button
                type="button"
                role="switch"
                :aria-checked="activeFfbDevice.isForceInverted"
                class="nhc-toggle-row"
                :class="{ 'is-on': activeFfbDevice.isForceInverted }"
                @click="toggleFfbField('isForceInverted', 'Inverter FFB')"
              >
                <div>
                  <strong>Inverter FFB</strong>
                  <span>Se o volante puxar ao contrário.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': activeFfbDevice.isForceInverted }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                :aria-checked="activeFfbDevice.lowspeedCoef"
                class="nhc-toggle-row"
                :class="{ 'is-on': activeFfbDevice.lowspeedCoef }"
                @click="toggleFfbField('lowspeedCoef', 'Redução FFB a baixa velocidade')"
              >
                <div>
                  <strong>Reduzir a Baixa Vel.</strong>
                  <span>Evita vibração parado em PA.</span>
                </div>
                <span class="nh-switch" :class="{ 'is-on': activeFfbDevice.lowspeedCoef }" aria-hidden="true">
                  <span class="nh-switch-thumb" />
                </span>
              </button>
            </div>

            <!-- Collapsible Advanced FFB -->
            <div class="nhc-adv">
              <button
                type="button"
                class="nhc-adv-btn"
                :aria-expanded="advFfbOpen"
                @click="advFfbOpen = !advFfbOpen"
              >
                <span class="nhc-adv-title">
                  <span>Ajustes Avançados de FFB</span>
                  <span class="nhc-count-pill">G-Force · Soft Lock · Ângulo · Hz</span>
                </span>
                <span class="nhc-adv-toggle-lbl">{{ advFfbOpen ? "Ocultar ▴" : "Mostrar ▾" }}</span>
              </button>

              <div v-if="advFfbOpen" class="nhc-adv-body">
                <div class="nhc-xy-grid">
                  <div class="nhc-slider-block">
                    <div class="nhc-slider-head">
                      <span class="nhc-label">FORÇA LATERAL (G-FORCE)</span>
                      <strong class="nhc-num">{{ Math.round((activeFfbDevice.gforceCoef || 0) * 100) }}%</strong>
                    </div>
                    <input
                      type="range"
                      class="nh-range"
                      min="0"
                      max="0.20"
                      step="0.01"
                      :value="activeFfbDevice.gforceCoef"
                      :style="{ '--nh-range-progress': rangePct(activeFfbDevice.gforceCoef, 0, 0.2) }"
                      aria-label="Força Lateral G-Force"
                      @input="onFfbSliderInput('gforceCoef', $event, false)"
                      @change="onFfbSliderCommit('gforceCoef', $event, false, 'Força Lateral FFB')"
                    />
                  </div>

                  <div class="nhc-slider-block">
                    <div class="nhc-slider-head">
                      <span class="nhc-label">BATENTE (SOFT LOCK)</span>
                      <strong class="nhc-num">{{ Math.round((activeFfbDevice.softlockForce || 0) * 100) }}%</strong>
                    </div>
                    <input
                      type="range"
                      class="nh-range"
                      min="0"
                      max="1"
                      step="0.05"
                      :value="activeFfbDevice.softlockForce"
                      :style="{ '--nh-range-progress': rangePct(activeFfbDevice.softlockForce, 0, 1) }"
                      aria-label="Batente Soft Lock"
                      @input="onFfbSliderInput('softlockForce', $event, false)"
                      @change="onFfbSliderCommit('softlockForce', $event, false, 'Soft Lock')"
                    />
                  </div>
                </div>

                <div class="nhc-xy-grid">
                  <div class="nhc-slider-block">
                    <span class="nhc-label">ÂNGULO DE DIREÇÃO (°)</span>
                    <div class="nhc-seg nhc-seg-4" role="radiogroup" aria-label="Ângulo de Direção" data-gp-inset>
                      <span
                        v-if="ffbAngleIndex >= 0"
                        class="nhc-seg-pill nhc-pill-4"
                        :style="{ transform: `translate3d(${ffbAngleIndex * 100}%, 0, 0)` }"
                        aria-hidden="true"
                      />
                      <button
                        v-for="deg in FFB_ANGLE_OPTS"
                        :key="deg"
                        type="button"
                        role="radio"
                        :aria-checked="Number(activeFfbDevice.angle) === deg"
                        class="nhc-seg-btn nhc-num"
                        :class="{ 'is-active': Number(activeFfbDevice.angle) === deg }"
                        @click="patchFfb({ angle: deg }, `Ângulo: ${deg}°`)"
                      >
                        {{ deg }}°
                      </button>
                    </div>
                  </div>

                  <div class="nhc-slider-block">
                    <span class="nhc-label">TAXA DE ATUALIZAÇÃO (Hz)</span>
                    <div class="nhc-seg nhc-seg-5" role="radiogroup" aria-label="Taxa de Atualização FFB" data-gp-inset>
                      <span
                        v-if="ffbFreqIndex >= 0"
                        class="nhc-seg-pill nhc-pill-5"
                        :style="{ transform: `translate3d(${ffbFreqIndex * 100}%, 0, 0)` }"
                        aria-hidden="true"
                      />
                      <button
                        v-for="hz in FFB_FREQ_OPTS"
                        :key="hz.value"
                        type="button"
                        role="radio"
                        :aria-checked="Number(activeFfbDevice.frequency) === hz.value"
                        class="nhc-seg-btn nhc-num"
                        :class="{ 'is-active': Number(activeFfbDevice.frequency) === hz.value }"
                        @click="patchFfb({ frequency: hz.value }, `Taxa FFB: ${hz.label}`)"
                      >
                        {{ hz.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div class="nhc-slider-block">
                  <span class="nhc-label">MODO DE ATUALIZAÇÃO FFB</span>
                  <div class="nhc-seg nhc-seg-2" role="radiogroup" aria-label="Modo de Atualização FFB" data-gp-inset>
                    <span
                      class="nhc-seg-pill nhc-pill-2"
                      :style="{ transform: `translate3d(${ffbUpdateTypeIndex * 100}%, 0, 0)` }"
                      aria-hidden="true"
                    />
                    <button
                      v-for="opt in FFB_UPDATE_OPTS"
                      :key="opt.value"
                      type="button"
                      role="radio"
                      :aria-checked="Number(activeFfbDevice.updateType || 0) === opt.value"
                      class="nhc-seg-btn"
                      :class="{ 'is-active': Number(activeFfbDevice.updateType || 0) === opt.value }"
                      @click="patchFfb({ updateType: opt.value }, `Atualização FFB: ${opt.label}`)"
                    >
                      {{ opt.label }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { nohesiOs, toLuaArray } from "../shared/nohesiBridge.js"
import { setGamepadRebinding } from "../shared/useGamepadNav.js"

const props = defineProps({
  active: { type: Boolean, default: true },
  inMission: { type: Boolean, default: false },
  searchQuery: { type: String, default: "" },
})

const emit = defineEmits(["status", "open-vanilla", "search-count"])

const bridge = useBridge()
const events = bridge?.events

const SUB_TABS = [
  { id: "bindings", label: "Mapeamento" },
  { id: "calibration", label: "Calibração & Eixos" },
  { id: "ffb", label: "Force Feedback" },
]

const BINDING_CATEGORIES = [
  { id: "driving", label: "Condução" },
  { id: "gearbox", label: "Caixa" },
  { id: "camera", label: "Câmara & Luzes" },
  { id: "system", label: "Recuperação" },
]

const CURATED_ACTIONS = [
  { id: "steering", cat: "driving", label: "Direção (Eixo Volante)", desc: "Eixo principal do volante ou analógico esquerdo." },
  { id: "accelerate", cat: "driving", label: "Acelerador", desc: "Pedal de acelerador, gatilho ou tecla." },
  { id: "brake", cat: "driving", label: "Travão", desc: "Pedal de travão, gatilho ou tecla." },
  { id: "parkingbrake", cat: "driving", label: "Travão de Mão", desc: "Travão de mão ou drift." },
  { id: "clutch", cat: "gearbox", label: "Embraiagem", desc: "Pedal de embraiagem (caixa manual realista)." },
  { id: "shiftUp", cat: "gearbox", label: "Subir Mudança", desc: "Patilha direita ou botão para subir mudança." },
  { id: "shiftDown", cat: "gearbox", label: "Descer Mudança", desc: "Patilha esquerda ou botão para reduzir." },
  { id: "toggleShifterMode", cat: "gearbox", label: "Modo de Caixa (Auto/Manual)", desc: "Alterna entre caixa Arcade e Realista." },
  { id: "switch_camera_next", cat: "camera", label: "Trocar Câmara", desc: "Alterna entre cockpit, exterior e capô." },
  { id: "toggleHeadlights", cat: "camera", label: "Faróis (Off / Médios / Máximos)", desc: "Controla os faróis do veículo." },
  { id: "toggle_left_signal", cat: "camera", label: "Pisca Esquerdo", desc: "Sinaliza mudança de faixa à esquerda." },
  { id: "toggle_right_signal", cat: "camera", label: "Pisca Direito", desc: "Sinaliza mudança de faixa à direita." },
  { id: "toggle_hazard_signal", cat: "camera", label: "4 Piscas (Emergência)", desc: "Ativa ou desativa os 4 piscas." },
  { id: "horn", cat: "camera", label: "Buzina", desc: "Buzina do veículo." },
  { id: "recover_vehicle", cat: "system", label: "Recuperar para Estrada", desc: "Repõe o veículo na faixa de rodagem." },
  { id: "reset_physics", cat: "system", label: "Reparar no Local", desc: "Repara danos sem mover o veículo." },
  { id: "toggleBigMap", cat: "system", label: "Mapa Interativo NoHesi", desc: "Abre ou fecha o mapa vetorial (M)." },
  { id: "nohesi_toggle_hub", cat: "system", label: "Abrir / Fechar NoHesi OS", desc: "Alterna o menu principal NoHesi OS em jogo (ESC / F9)." },
  { id: "nohesi_cycle_mirrors", cat: "system", label: "Retrovisores Virtuais 3D", desc: "Alterna entre 3 Espelhos, Só Central e Desligado (Alt + M)." },
]

const NOHESI_KEYBINDS = [
  { id: "kb_hub", label: "Abrir / Fechar NoHesi OS", keys: ["ESC", "F9"], keywords: "menu hub pause pausa nohesi f9 esc abrir fechar" },
  { id: "kb_map", label: "Mapa Interativo NoHesi OS (240 FPS)", keys: ["M"], keywords: "mapa interativo bigmap gps teleporte 240 fps navegacao tecla m" },
  { id: "kb_mirrors", label: "Alternar Retrovisores Virtuais 3D", keys: ["Alt + M"], keywords: "retrovisor retrovisores espelho espelhos mirror triple central alt m" },
  { id: "kb_radial", label: "Menu Radial (Ações Rápidas)", keys: ["E"], keywords: "radial acoes rapidas tecla e" },
  { id: "kb_recover", label: "Reparar / Recuperar Carro", keys: ["R", "Insert"], keywords: "reparar recuperar reset carro r insert" },
  { id: "kb_cam", label: "Trocar de Câmara", keys: ["C"], keywords: "camara camera vista cockpit tecla c" },
  { id: "kb_lights", label: "Faróis (Off / Médios / Máximos)", keys: ["N"], keywords: "farois luzes medios maximos tecla n" },
  { id: "kb_parts", label: "Seletor de Peças & Tuning", keys: ["Ctrl + W"], keywords: "pecas tuning garagem configuracao ctrl w" },
  { id: "kb_veh", label: "Seletor de Veículos Rápido", keys: ["Ctrl + E"], keywords: "veiculos carros spawn garagem ctrl e" },
]

const FFB_SEARCH_ENTRIES = [
  { id: "ffbEnabled", text: "ativar force feedback ffb volante direcao ligar desligar retorno forca" },
  { id: "ffbStrength", text: "forca strength force feedback ffb intensidade volante peso" },
  { id: "ffbSmoothing", text: "suavizacao smoothing force feedback ffb vibracao filtro volante" },
  { id: "ffbInverted", text: "inverter force feedback ffb direcao volante contrario" },
  { id: "ffbLowSpeed", text: "reduzir forca baixa velocidade parado force feedback ffb volante pa" },
  { id: "ffbGforce", text: "forca lateral g-force gforce side accel force feedback ffb curvas volante" },
  { id: "ffbSoftlock", text: "batente soft lock softlock limite rotacao force feedback ffb volante" },
  { id: "ffbAngle", text: "angulo direcao graus 540 720 900 1080 rotacao volante ffb" },
  { id: "ffbFrequency", text: "taxa atualizacao hz frequencia 200 333 500 1000 force feedback ffb" },
  { id: "ffbUpdateType", text: "modo atualizacao rapido completo update type force feedback ffb" },
]

const PRIMARY_AXES = [
  { id: "steering", label: "Direção", centered: true, keywords: "direcao volante steering eixo virar" },
  { id: "accelerate", label: "Acelerador", centered: false, keywords: "acelerador pedal gas throttle acelerar" },
  { id: "brake", label: "Travão", centered: false, keywords: "travao freio brake pedal travar" },
  { id: "clutch", label: "Embraiagem", centered: false, keywords: "embraiagem clutch pedal manual" },
  { id: "parkingbrake", label: "Travão de Mão", centered: false, keywords: "travao mao handbrake drift parkingbrake" },
]

const CALIBRATION_META_TEXT =
  "calibracao calibrar eixos monitor volante pedais inverter eixo zona morta deadzone linearidade sensibilidade filtro entrada"

const FILTER_TYPES = [
  { val: -1, label: "Auto" },
  { val: 2, label: "Volante" },
  { val: 1, label: "Comando" },
  { val: 0, label: "Teclado" },
]

const FFB_ANGLE_OPTS = [540, 720, 900, 1080]
const FFB_FREQ_OPTS = [
  { value: 0, label: "Auto" },
  { value: 200, label: "200" },
  { value: 333, label: "333" },
  { value: 500, label: "500" },
  { value: 1000, label: "1k" },
]
const FFB_UPDATE_OPTS = [
  { value: 0, label: "Rápido" },
  { value: 1, label: "Completo" },
]

const activeSubTab = ref("bindings")
const activeCategory = ref("driving")
const selectedAxisId = ref("steering")
const advFfbOpen = ref(false)
const keybindsOpen = ref(false)
const refreshing = ref(false)
const resetting = ref(false)
const resetConfirm = ref(false)
let resetTimer = null

const devices = ref([])
const bindings = ref([])
const ffbDevices = ref([])
const selectedFfbDevname = ref("")

const CAPTURE_TIMEOUT_SEC = 12
const capturingAction = ref(null)
const captureSecondsLeft = ref(0)
const captureBaselines = new Map()
const lastRawSignal = ref(null)
let captureCountdownTimer = null
let suppressEscUntil = 0

const liveAxisValues = reactive({
  steering: 0,
  accelerate: 0,
  brake: 0,
  clutch: 0,
  parkingbrake: 0,
})

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function rangePct(val, min, max) {
  const span = Number(max) - Number(min)
  if (!Number.isFinite(span) || span <= 0) return "0%"
  const pct = clamp(((Number(val) - Number(min)) / span) * 100, 0, 100)
  return `${pct.toFixed(1)}%`
}

function normalizeSearchText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

const normalizedQuery = computed(() => normalizeSearchText(props.searchQuery))
const searchTokens = computed(() => normalizedQuery.value.split(/\s+/).filter(Boolean))
const isSearching = computed(() => searchTokens.value.length > 0)

function matchesTokens(haystack) {
  const norm = normalizeSearchText(haystack)
  return searchTokens.value.every(tok => norm.includes(tok))
}

const activeSubTabIndex = computed(() => Math.max(0, SUB_TABS.findIndex(t => t.id === activeSubTab.value)))
const visibleActions = computed(() => CURATED_ACTIONS.filter(a => a.cat === activeCategory.value))
const selectedAxisMeta = computed(() => PRIMARY_AXES.find(a => a.id === selectedAxisId.value) || PRIMARY_AXES[0])
const activeFfbDevice = computed(() => {
  if (!ffbDevices.value.length) return null
  return ffbDevices.value.find(d => d.devname === selectedFfbDevname.value) || ffbDevices.value[0]
})

const searchMatchedActions = computed(() => {
  if (!isSearching.value) return []
  return CURATED_ACTIONS.filter(act => {
    const catLabel = BINDING_CATEGORIES.find(c => c.id === act.cat)?.label || ""
    const boundText = getBindingsForAction(act.id)
      .map(b => `${shortDevLabel(b.devname)} ${b.devname} ${formatControlLabel(b.control)}`)
      .join(" ")
    return matchesTokens(`${act.label} ${act.desc} ${act.id} ${catLabel} ${boundText} mapeamento controlos atalhos`)
  })
})

const searchMatchedAxes = computed(() => {
  if (!isSearching.value) return []
  return PRIMARY_AXES.filter(axis => matchesTokens(`${axis.label} ${axis.id} ${axis.keywords}`))
})

const matchesCalibrationMeta = computed(() => {
  if (!isSearching.value) return false
  return matchesTokens(CALIBRATION_META_TEXT)
})

const searchMatchedFfbIds = computed(() => {
  const set = new Set()
  if (!isSearching.value) return set
  for (const entry of FFB_SEARCH_ENTRIES) {
    if (matchesTokens(entry.text)) {
      set.add(entry.id)
    }
  }
  return set
})

const searchMatchedKeybinds = computed(() => {
  if (!isSearching.value) return []
  return NOHESI_KEYBINDS.filter(kb =>
    matchesTokens(`${kb.label} ${kb.keys.join(" ")} ${kb.keywords} atalhos teclado`),
  )
})

const totalSearchMatches = computed(() => {
  if (!isSearching.value) return 0
  return (
    searchMatchedActions.value.length +
    (searchMatchedAxes.value.length > 0 ? searchMatchedAxes.value.length : matchesCalibrationMeta.value ? 1 : 0) +
    searchMatchedFfbIds.value.size +
    searchMatchedKeybinds.value.length
  )
})

watch(
  () => searchMatchedAxes.value,
  axes => {
    if (axes.length > 0 && !axes.some(a => a.id === selectedAxisId.value)) {
      selectedAxisId.value = axes[0].id
    }
  },
)

watch(
  () => totalSearchMatches.value,
  count => {
    emit("search-count", count)
  },
  { immediate: true },
)

watch(
  () => props.active,
  isAct => {
    if (!isAct) {
      cancelCapture(false)
    } else if (devices.value.length === 0) {
      refreshAll()
    }
  },
)

const filterTypeIndex = computed(() => {
  const cur = Number(selectedAxisBinding.value?.filterType)
  const idx = FILTER_TYPES.findIndex(f => f.val === cur)
  return idx >= 0 ? idx : 0
})

const ffbAngleIndex = computed(() =>
  FFB_ANGLE_OPTS.indexOf(Number(activeFfbDevice.value?.angle)),
)

const ffbFreqIndex = computed(() =>
  FFB_FREQ_OPTS.findIndex(h => h.value === Number(activeFfbDevice.value?.frequency)),
)

const ffbUpdateTypeIndex = computed(() =>
  Math.max(0, FFB_UPDATE_OPTS.findIndex(o => o.value === Number(activeFfbDevice.value?.updateType || 0))),
)

function isWheelName(devname, devtype) {
  const dn = String(devname || "").toLowerCase()
  const dt = String(devtype || "").toLowerCase()
  return dt === "wheel" || dn.includes("wheel") || dt === "joystick"
}

function isWheelDevice(dev) {
  return isWheelName(dev?.devname, dev?.devicetype)
}

function formatDeviceDisplayName(name, devname) {
  const raw = String(name || "").trim()
  const low = raw.toLowerCase()
  if (low === "device.name.dualsense" || low.includes("dualsense")) return "DualSense"
  if (low === "device.name.dualshock4" || low.includes("dualshock")) return "DualShock 4"
  if (low.startsWith("device.name.")) {
    const tail = raw.slice("device.name.".length)
    return tail.charAt(0).toUpperCase() + tail.slice(1)
  }
  return raw || String(devname || "Dispositivo")
}

function shortDevLabel(devname) {
  const d = String(devname || "").toLowerCase()
  if (d.startsWith("wheel")) return "Volante"
  if (d.startsWith("keyboard")) return "Teclado"
  if (d.startsWith("xinput") || d.startsWith("gamepad")) return "Comando"
  if (d.startsWith("mouse")) return "Rato"
  return devname || "Disp."
}

function formatControlLabel(ctrl) {
  const s = String(ctrl || "")
  if (!s) return "--"
  return s.replace(/^button/i, "BTN ").replace(/^axis/i, "AXIS ").toUpperCase()
}

function getBindingsForAction(actionId) {
  return bindings.value.filter(b => b.action === actionId)
}

function getPrimaryAxisBinding(actionId) {
  const list = getBindingsForAction(actionId)
  if (!list.length) return null
  return list.find(b => isWheelName(b.devname, b.devicetype)) || list[0]
}

const selectedAxisBinding = computed(() => getPrimaryAxisBinding(selectedAxisId.value))

function selectSubTab(id) {
  cancelCapture()
  activeSubTab.value = id
}

function applyControlsSnapshot(snap) {
  if (!snap || typeof snap !== "object") return
  devices.value = toLuaArray(snap.devices)
  bindings.value = toLuaArray(snap.bindings)
}

function applyFfbSnapshot(snap) {
  const list = snap && typeof snap === "object" ? toLuaArray(snap.devices) : []
  ffbDevices.value = list
  if (!list.length) {
    selectedFfbDevname.value = ""
    return
  }
  if (!list.some(d => d.devname === selectedFfbDevname.value)) {
    selectedFfbDevname.value = list[0].devname
  }
}

async function refreshAll() {
  if (refreshing.value) return
  refreshing.value = true
  try {
    const [cSnap, fSnap] = await Promise.all([
      nohesiOs.getControlsSnapshot(),
      nohesiOs.getFfbSnapshot(),
    ])
    applyControlsSnapshot(cSnap)
    applyFfbSnapshot(fSnap)
    emit("status", { msg: `Hardware detetado: ${devices.value.length} dispositivo(s)`, kind: "info" })
  } catch (err) {
    emit("status", { msg: "Erro ao ler dispositivos de controlo.", kind: "error" })
  } finally {
    refreshing.value = false
  }
}

// ==================== Interactive Rebinding ====================
function clearCaptureCountdown() {
  if (captureCountdownTimer) {
    clearInterval(captureCountdownTimer)
    captureCountdownTimer = null
  }
  captureSecondsLeft.value = 0
}

function onCaptureKeyDown(event) {
  if (event.key !== "Escape" && event.code !== "Escape") return
  if (capturingAction.value) {
    event.preventDefault()
    event.stopImmediatePropagation()
    event.stopPropagation()
    suppressEscUntil = performance.now() + 300
    cancelCapture(true)
    return
  }
  if (performance.now() < suppressEscUntil) {
    event.preventDefault()
    event.stopImmediatePropagation()
    event.stopPropagation()
  }
}

function startCapture(act) {
  clearCaptureCountdown()
  captureBaselines.clear()
  capturingAction.value = act
  captureSecondsLeft.value = CAPTURE_TIMEOUT_SEC
  setGamepadRebinding(true)
  captureCountdownTimer = setInterval(() => {
    if (!capturingAction.value) {
      clearCaptureCountdown()
      return
    }
    captureSecondsLeft.value -= 1
    if (captureSecondsLeft.value <= 0) {
      cancelCapture(false)
      emit("status", { msg: "Captura cancelada por tempo limite.", kind: "info" })
    }
  }, 1000)
  emit("status", { msg: `Prime a tecla/botão ou move o eixo para "${act.label}"...`, kind: "info" })
}

function cancelCapture(announce = false) {
  const wasCapturing = Boolean(capturingAction.value)
  clearCaptureCountdown()
  capturingAction.value = null
  captureBaselines.clear()
  setGamepadRebinding(false)
  if (announce && wasCapturing) {
    emit("status", { msg: "Captura cancelada.", kind: "info" })
  }
}

async function commitCapture(devName, control) {
  const act = capturingAction.value
  cancelCapture()
  if (!act) return
  try {
    const res = await nohesiOs.bindControlAction(devName, act.id, control, true)
    if (res && res.ok !== false) {
      if (res.controls) applyControlsSnapshot(res.controls)
      if (res.ffb) applyFfbSnapshot(res.ffb)
      emit("status", { msg: `"${act.label}" atribuído a ${shortDevLabel(devName)} · ${formatControlLabel(control)}`, kind: "info" })
    } else {
      emit("status", { msg: res?.error || "Não foi possível atribuir o controlo.", kind: "error" })
    }
  } catch (err) {
    emit("status", { msg: "Falha ao guardar atalho.", kind: "error" })
  }
}

async function unbindAction(b) {
  try {
    const res = await nohesiOs.unbindControlAction(b.devname, b.action, b.control)
    if (res && res.ok !== false) {
      if (res.controls) applyControlsSnapshot(res.controls)
      if (res.ffb) applyFfbSnapshot(res.ffb)
      emit("status", { msg: "Ligação removida.", kind: "info" })
    } else {
      emit("status", { msg: res?.error || "Não foi possível remover ligação.", kind: "error" })
    }
  } catch (err) {
    emit("status", { msg: "Falha ao remover ligação.", kind: "error" })
  }
}

async function confirmResetControls() {
  if (!resetConfirm.value) {
    resetConfirm.value = true
    if (resetTimer) clearTimeout(resetTimer)
    resetTimer = setTimeout(() => { resetConfirm.value = false }, 3500)
    return
  }
  resetConfirm.value = false
  if (resetTimer) clearTimeout(resetTimer)
  resetting.value = true
  try {
    const res = await nohesiOs.resetDeviceControls("")
    if (res && res.ok !== false) {
      if (res.controls) applyControlsSnapshot(res.controls)
      if (res.ffb) applyFfbSnapshot(res.ffb)
      emit("status", { msg: "Controlos repostos para os valores padrão.", kind: "info" })
    } else {
      emit("status", { msg: res?.error || "Falha ao repor controlos.", kind: "error" })
    }
  } catch (err) {
    emit("status", { msg: "Falha ao repor controlos.", kind: "error" })
  } finally {
    resetting.value = false
  }
}

function goBindSelectedAxis() {
  const act = CURATED_ACTIONS.find(a => a.id === selectedAxisId.value)
  if (!act) return
  activeCategory.value = act.cat
  activeSubTab.value = "bindings"
  startCapture(act)
}

// ==================== Live Raw Input Listener ====================
function onRawInputChanged(data) {
  if (!data || !data.devName || !data.control) return
  const devName = String(data.devName)
  const control = String(data.control)
  const val = Number(data.value)
  if (!Number.isFinite(val)) return

  // Ignore mouse pointer movement noise
  if (devName.toLowerCase().startsWith("mouse") && control.toLowerCase().includes("axis")) return

  lastRawSignal.value = { devName, control, value: val }

  // 1. Update live axis bars
  for (const axis of PRIMARY_AXES) {
    const b = getPrimaryAxisBinding(axis.id)
    if (b && b.devname === devName && b.control === control) {
      let norm = val
      if (axis.centered) {
        // Steering raw axis can be [0..1] or [-1..1] depending on driver
        if (norm >= 0 && norm <= 1 && (control.toLowerCase().includes("axis") || devName.toLowerCase().startsWith("wheel"))) {
          norm = (norm - 0.5) * 2.0
        }
        if (b.isInverted) norm = -norm
        liveAxisValues.steering = clamp(norm, -1, 1)
      } else {
        if (b.isInverted) norm = 1.0 - norm
        liveAxisValues[axis.id] = clamp(norm, 0, 1)
      }
    }
  }

  // 2. Capture mode for 1-click rebinding
  if (capturingAction.value) {
    // Ignore all mouse buttons/wheel during capture so clicking "Cancelar" never binds mouse0:button0
    if (devName.toLowerCase().startsWith("mouse")) return
    if (control.toLowerCase() === "escape" && val > 0.5) {
      suppressEscUntil = performance.now() + 300
      cancelCapture(true)
      return
    }
    const isAxis = String(data.controlType || "").toLowerCase() === "axis" || control.toLowerCase().includes("axis")
    if (isAxis) {
      const key = `${devName}:${control}`
      if (!captureBaselines.has(key)) {
        captureBaselines.set(key, val)
        return
      }
      if (Math.abs(val - captureBaselines.get(key)) >= 0.25) {
        commitCapture(devName, control)
      }
    } else if (val > 0.5) {
      commitCapture(devName, control)
    }
  }
}

function formatAxisPct(axisId) {
  if (axisId === "steering") {
    const v = Math.round((liveAxisValues.steering || 0) * 100)
    return v > 0 ? `+${v}%` : `${v}%`
  }
  return `${Math.round(clamp(liveAxisValues[axisId] || 0, 0, 1) * 100)}%`
}

function getSteerBarStyle() {
  const v = clamp(liveAxisValues.steering || 0, -1, 1)
  const w = Math.abs(v) * 50
  const left = v >= 0 ? 50 : 50 - w
  return { left: `${left}%`, width: `${w}%` }
}

// ==================== Axis Calibration ====================
function onAxisSliderInput(field, ev) {
  const b = selectedAxisBinding.value
  if (!b) return
  const val = parseFloat(ev?.target?.value)
  if (Number.isFinite(val)) b[field] = val
}

async function onAxisSliderCommit(field, ev, label) {
  const val = parseFloat(ev?.target?.value)
  if (!Number.isFinite(val)) return
  const display = field === "linearity" ? val.toFixed(2) : `${Math.round(val * 100)}%`
  await commitAxisPatch({ [field]: val }, `${label}: ${display}`)
}

async function toggleAxisInverted() {
  const b = selectedAxisBinding.value
  if (!b) return
  const next = !b.isInverted
  b.isInverted = next
  await commitAxisPatch({ isInverted: next }, `Inverter eixo: ${next ? "Ligado" : "Desligado"}`)
}

async function commitAxisPatch(patch, label) {
  const b = selectedAxisBinding.value
  if (!b) return
  try {
    const res = await nohesiOs.setAxisCalibration(b.devname, b.action, b.control, patch)
    if (res && res.ok !== false) {
      if (res.controls) applyControlsSnapshot(res.controls)
      if (res.ffb) applyFfbSnapshot(res.ffb)
      emit("status", { msg: label || "Calibração guardada.", kind: "info" })
    } else {
      emit("status", { msg: res?.error || "Falha ao guardar calibração.", kind: "error" })
    }
  } catch (err) {
    emit("status", { msg: "Falha ao guardar calibração.", kind: "error" })
  }
}

// ==================== Force Feedback ====================
async function patchFfb(patch, label) {
  const dev = activeFfbDevice.value
  if (!dev) return
  try {
    const res = await nohesiOs.setFfbConfig(dev.devname, { ...patch, control: dev.control })
    if (res && res.ok !== false) {
      if (res.ffb) applyFfbSnapshot(res.ffb)
      emit("status", { msg: label || "Force Feedback atualizado.", kind: "info" })
    } else {
      emit("status", { msg: res?.error || "Não foi possível guardar o Force Feedback.", kind: "error" })
    }
  } catch (err) {
    emit("status", { msg: "Falha ao aplicar Force Feedback.", kind: "error" })
  }
}

async function toggleFfbField(field, label) {
  const dev = activeFfbDevice.value
  if (!dev) return
  const next = !dev[field]
  dev[field] = next
  await patchFfb({ [field]: next }, `${label}: ${next ? "Ligado" : "Desligado"}`)
}

function onFfbSliderInput(field, ev, isInt) {
  const dev = activeFfbDevice.value
  if (!dev) return
  const raw = parseFloat(ev?.target?.value)
  if (!Number.isFinite(raw)) return
  dev[field] = isInt ? Math.round(raw) : raw
}

async function onFfbSliderCommit(field, ev, isInt, label) {
  const raw = parseFloat(ev?.target?.value)
  if (!Number.isFinite(raw)) return
  const val = isInt ? Math.round(raw) : raw
  const suffix = field === "gforceCoef" || field === "softlockForce" ? `${Math.round(val * 100)}%` : String(val)
  await patchFfb({ [field]: val }, `${label}: ${suffix}`)
}

onMounted(() => {
  refreshAll()
  window.addEventListener("keydown", onCaptureKeyDown, true)
  nohesiOs.setRawInputForwarding(true).catch(() => {})
  events?.on?.("RawInputChanged", onRawInputChanged)
})

onUnmounted(() => {
  cancelCapture(false)
  setGamepadRebinding(false)
  window.removeEventListener("keydown", onCaptureKeyDown, true)
  if (resetTimer) clearTimeout(resetTimer)
  events?.off?.("RawInputChanged", onRawInputChanged)
  nohesiOs.setRawInputForwarding(false).catch(() => {})
})
</script>

<style scoped>
@keyframes nhcIn {
  from { opacity: 0; transform: translate3d(0, 7px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.nhc-wrap {
  display: flex;
  flex-direction: column;
  flex: 1;
  height: 100%;
  min-height: 0;
  gap: 12px;
  animation: nhcIn 0.2s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

.nhc-wrap.is-searching {
  height: auto;
}

.nhc-top-card {
  position: sticky;
  top: 0;
  z-index: 6;
  flex-shrink: 0;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.nhc-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 3px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nhc-wrap.is-searching .nhc-scroll-body {
  overflow: visible;
  padding-right: 0;
}

.nhc-scroll-body::-webkit-scrollbar {
  width: 5px;
}

.nhc-scroll-body::-webkit-scrollbar-track {
  background: transparent;
}

.nhc-scroll-body::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.24);
  border-radius: 999px;
}

.nhc-scroll-body::-webkit-scrollbar-thumb:hover {
  background: rgba(225, 29, 72, 0.65);
}

.nhc-card {
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.nhc-top-head,
.nhc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nhc-top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nhc-kicker {
  display: block;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.13em;
  color: var(--nh-text-kicker, #64748b);
  text-transform: uppercase;
}

.nhc-top-head h3,
.nhc-card-head h4 {
  margin: 2px 0 0;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--nh-text-primary, #f4f6f8);
}

.nhc-num { font-variant-numeric: tabular-nums; }

.nhc-dev-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.nhc-dev-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  font-size: 11px;
  color: var(--nh-text-secondary, #cbd5e1);
}

.nhc-dev-pill.is-wheel {
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.08);
  color: var(--nh-text-primary, #f4f6f8);
}

.nhc-dev-id {
  font-style: normal;
  font-size: 10px;
  color: var(--nh-text-kicker, #64748b);
}

.nhc-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #64748b;
}

.nhc-dot.is-live { background: var(--nh-emerald, #10b981); }

/* Sub-tabs with sliding white pill */
.nhc-subtabs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  padding: 3px;
}

.nhc-sub-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  border-radius: 6px;
  background: var(--nh-cta, #ffffff);
  pointer-events: none;
  transition: transform 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nhc-sub-btn {
  position: relative;
  z-index: 1;
  height: 30px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: color 0.16s ease;
}

.nhc-sub-btn:hover { color: #ffffff; }
.nhc-sub-btn.is-active { color: var(--nh-floor, #090b0e); }

/* Capture Banner */
.nhc-capture-banner {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 9px;
  background: rgba(225, 29, 72, 0.14);
  border: 1px solid rgba(225, 29, 72, 0.55);
}

.nhc-capture-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.nhc-capture-left strong { display: block; font-size: 12.5px; color: #ffffff; }
.nhc-capture-left span { display: block; font-size: 11px; color: #fda4af; }

.nhc-pulse-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--nh-crimson, #e11d48);
  flex-shrink: 0;
}

/* Search Section Header */
.nhc-search-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 2px 0;
}

.nhc-count-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-muted, #94a3b8);
  font-size: 10px;
  font-weight: 700;
}

/* Buttons */
.nhc-ghost-btn,
.nhc-danger-btn,
.nhc-primary-btn,
.nhc-bind-btn {
  height: 29px;
  padding: 0 11px;
  border-radius: 6px;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.12s ease;
}

.nhc-ghost-btn {
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-secondary, #cbd5e1);
}

.nhc-ghost-btn:hover:not(:disabled) {
  background: var(--nh-hover-strong, #1e2636);
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: #ffffff;
}

.nhc-ghost-btn:disabled { opacity: 0.55; cursor: default; }

.nhc-danger-btn {
  background: rgba(225, 29, 72, 0.12);
  border: 1px solid rgba(225, 29, 72, 0.45);
  color: #fda4af;
}

.nhc-danger-btn:hover:not(:disabled) { background: rgba(225, 29, 72, 0.24); color: #ffffff; }
.nhc-danger-btn:disabled { opacity: 0.55; cursor: default; }

.nhc-primary-btn {
  background: var(--nh-cta, #ffffff);
  border: 1px solid var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
}

.nhc-primary-btn:hover { background: var(--nh-cta-hover, #e2e8f0); }

.nhc-bind-btn {
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border-strong, rgba(255, 255, 255, 0.14));
  color: #e2e8f0;
  flex-shrink: 0;
}

.nhc-bind-btn:hover,
.nhc-bind-btn.is-active {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  border-color: var(--nh-cta, #ffffff);
}

/* Bindings */
.nhc-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nhc-cat-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nhc-cat-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.nhc-cat-btn {
  height: 29px;
  padding: 0 11px;
  border-radius: 7px;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-muted, #94a3b8);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.nhc-cat-btn:hover {
  border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24));
  color: #ffffff;
}

.nhc-cat-btn.is-active {
  background: var(--nh-cta, #ffffff);
  color: var(--nh-floor, #090b0e);
  border-color: var(--nh-cta, #ffffff);
  font-weight: 700;
}

.nhc-bind-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nhc-bind-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 13px;
  border-radius: 8px;
  background: var(--nh-card, #0f1218);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nhc-bind-row:hover {
  background: var(--nh-elevated, #141821);
  border-color: var(--nh-border-strong, rgba(255, 255, 255, 0.14));
}

.nhc-bind-row.is-capturing {
  border-color: var(--nh-crimson, #e11d48);
  background: rgba(225, 29, 72, 0.1);
}

.nhc-bind-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.nhc-bind-copy strong { font-size: 12.5px; color: var(--nh-text-primary, #f4f6f8); }
.nhc-bind-copy span { font-size: 11px; color: var(--nh-text-label, #8292a8); }

.nhc-bind-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nhc-chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
}

.nhc-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--nh-control, #151a24);
  border: 1px solid var(--nh-border-default, rgba(255, 255, 255, 0.1));
  font-size: 11px;
  color: #e2e8f0;
}

.nhc-chip.is-wheel { border-color: rgba(16, 185, 129, 0.4); }
.nhc-chip.is-empty { color: var(--nh-text-kicker, #64748b); background: transparent; border-style: dashed; }
.nhc-chip-dev { font-size: 10px; color: var(--nh-text-label, #8292a8); }
.nhc-chip-x {
  background: transparent;
  border: none;
  color: var(--nh-text-kicker, #64748b);
  font-size: 10px;
  cursor: pointer;
  padding: 0 2px;
}
.nhc-chip-x:hover { color: #fb7185; }

/* Quick Keybinds Reference */
.nhc-keybinds-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
}

.nhc-kb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nhc-kb-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--nh-text-secondary, #cbd5e1);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nhc-kb-keys {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.nhc-kbd {
  font-family: var(--nh-mono, monospace);
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border-strong, rgba(255, 255, 255, 0.14));
  color: #ffffff;
}

/* Calibration Grid */
.nhc-cal-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.nhc-live-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.35);
  color: #34d399;
  font-size: 10px;
  font-weight: 700;
}

.nhc-live-badge.is-off {
  background: var(--nh-control, #151a24);
  border-color: var(--nh-border-default, rgba(255, 255, 255, 0.1));
  color: var(--nh-text-muted, #94a3b8);
}

.nhc-muted-hint {
  margin: 0;
  font-size: 11.5px;
  color: var(--nh-text-label, #8292a8);
}

.nhc-meter-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nhc-meter-card {
  width: 100%;
  text-align: left;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-primary, #f4f6f8);
  font-family: inherit;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nhc-meter-card:hover { border-color: var(--nh-border-hover, rgba(255, 255, 255, 0.24)); }
.nhc-meter-card.is-selected {
  border-color: var(--nh-crimson, #e11d48);
  background: rgba(225, 29, 72, 0.1);
}

.nhc-meter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nhc-meter-title { display: flex; align-items: baseline; gap: 7px; }
.nhc-meter-title strong { font-size: 12.5px; }
.nhc-meter-src { font-size: 10.5px; color: var(--nh-text-label, #8292a8); }
.nhc-meter-src.is-missing { color: #fb7185; }
.nhc-meter-val { font-size: 12px; color: #ffffff; }

.nhc-bar-track {
  position: relative;
  height: 7px;
  border-radius: 999px;
  background: var(--nh-well-deep, #0b0e14);
  overflow: hidden;
}

.nhc-bar-center-mark {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(255, 255, 255, 0.25);
}

.nhc-bar-fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  border-radius: 999px;
  background: #38bdf8;
}

.nhc-bar-fill.is-steer { background: #ffffff; }
.nhc-bar-fill.is-accelerate { background: var(--nh-emerald, #10b981); }
.nhc-bar-fill.is-brake { background: var(--nh-crimson, #e11d48); }
.nhc-bar-fill.is-clutch { background: var(--nh-amber, #f59e0b); }
.nhc-bar-fill.is-parkingbrake { background: #a855f7; }

.nhc-raw-foot {
  font-size: 10.5px;
  color: var(--nh-text-kicker, #64748b);
  padding-top: 2px;
}

.nhc-raw-foot strong { color: var(--nh-text-secondary, #cbd5e1); }

.nhc-empty-box {
  padding: 18px 15px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.nhc-empty-box strong { font-size: 12.5px; color: var(--nh-text-primary, #f4f6f8); }
.nhc-empty-box span { font-size: 11.5px; color: var(--nh-text-label, #8292a8); }

.nhc-cal-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nhc-xy-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.nhc-toggle-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  color: var(--nh-text-primary, #f4f6f8);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nhc-toggle-row:hover {
  background: var(--nh-hover, #1a2130);
  border-color: var(--nh-border-strong, rgba(255, 255, 255, 0.14));
}

.nhc-toggle-row.is-on { border-color: rgba(16, 185, 129, 0.38); }
.nhc-toggle-row strong { display: block; font-size: 12px; font-weight: 700; }
.nhc-toggle-row span { display: block; font-size: 10.5px; color: var(--nh-text-label, #8292a8); }

.nhc-slider-block {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--nh-elevated, #141821);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
}

.nhc-slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nhc-label {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.11em;
  color: var(--nh-text-label, #8292a8);
  text-transform: uppercase;
}

.nhc-slider-head strong { font-size: 11.5px; color: #ffffff; }

/* Unified Sliding White Pill Segmented Controls */
.nhc-seg {
  position: relative;
  display: grid;
  background: var(--nh-well-deep, #0b0e14);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  border-radius: 8px;
  padding: 3px;
}

.nhc-seg-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.nhc-seg-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.nhc-seg-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }

.nhc-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  border-radius: 6px;
  background: var(--nh-cta, #ffffff);
  pointer-events: none;
  transition: transform 0.22s var(--nh-ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.nhc-pill-2 { width: calc((100% - 6px) / 2); }
.nhc-pill-4 { width: calc((100% - 6px) / 4); }
.nhc-pill-5 { width: calc((100% - 6px) / 5); }

.nhc-seg-btn {
  position: relative;
  z-index: 1;
  height: 27px;
  padding: 0 4px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--nh-text-muted, #94a3b8);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: color 0.15s ease;
}

.nhc-seg-btn:hover { color: #ffffff; }

.nhc-seg-btn.is-active {
  color: var(--nh-floor, #090b0e);
  font-weight: 700;
}

/* Collapsible Drawers */
.nhc-adv {
  border-radius: 9px;
  background: var(--nh-modal, #0d1016);
  border: 1px solid var(--nh-border, rgba(255, 255, 255, 0.08));
  overflow: hidden;
}

.nhc-adv-btn {
  width: 100%;
  padding: 10px 13px;
  background: transparent;
  border: none;
  color: var(--nh-text-secondary, #cbd5e1);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.nhc-adv-btn:hover {
  background: rgba(255, 255, 255, 0.03);
  color: #ffffff;
}

.nhc-adv-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nhc-adv-toggle-lbl {
  font-size: 11px;
  color: var(--nh-text-muted, #94a3b8);
}

.nhc-adv-body {
  padding: 0 13px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nhc-fade-enter-active,
.nhc-fade-leave-active {
  transition: opacity 0.16s ease;
}

.nhc-fade-enter-from,
.nhc-fade-leave-to {
  opacity: 0;
}
</style>
