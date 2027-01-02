<template>
  <div class="nho-root" :class="{ 'is-menu-bg': !inMission }" @click="resMenuOpen = false">
    <div v-if="!inMission" class="nho-bg-layer" aria-hidden="true">
      <img class="nho-bg-img" :src="BG_MAIN_URL" alt="" decoding="async" />
      <div class="nho-bg-scrim" />
    </div>

    <div ref="shellRef" class="nho-shell" role="dialog" aria-label="Opções NoHesi OS" @click.stop="resMenuOpen = false">
      <!-- Header -->
      <header class="nho-header">
        <div class="nho-header-left">
          <div class="nho-brand">
            <span class="nho-brand-bar" aria-hidden="true" />
            <span class="nho-brand-title">NOHESI</span>
            <span class="nho-brand-sub">OPÇÕES</span>
          </div>

          <span class="nho-sep" aria-hidden="true" />

          <span v-if="inputMode !== 'keyboard'" class="nho-gp-bumper" aria-hidden="true">
            {{ inputMode === "g29" ? "L1/Patilha" : "L1" }}
          </span>

          <nav class="nho-tabs" aria-label="Categorias de Opções">
            <button
              v-for="tab in TABS"
              :key="tab.id"
              type="button"
              class="nho-tab"
              :class="{ 'is-active': !isSearching && activeTab === tab.id }"
              @click="selectTab(tab.id)"
            >
              {{ tab.label }}
            </button>
          </nav>

          <span v-if="inputMode !== 'keyboard'" class="nho-gp-bumper" aria-hidden="true">
            {{ inputMode === "g29" ? "R1/Patilha" : "R1" }}
          </span>
        </div>

        <button type="button" class="nho-close-btn" @click="goBack">
          <span>Voltar</span>
          <kbd>{{ inputMode === "keyboard" ? "ESC" : "○" }}</kbd>
        </button>
      </header>

      <!-- Instant Search Bar -->
      <div class="nho-search-strip">
        <div class="nho-search-inner">
          <div class="nho-search-box" :class="{ 'is-focused': searchFocused }">
            <svg
              class="nho-search-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.5 13.5L17 17" stroke-linecap="round" />
            </svg>
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="text"
              class="nho-search-input"
              placeholder="Pesquisar definição (ex: FPS, resolução, volume, minimapa)..."
              aria-label="Pesquisar definição"
              @focus="onSearchFocus"
              @blur="onSearchBlur"
            />
            <span v-if="isSearching" class="nho-search-count nho-num">
              {{ totalSearchMatches }} {{ totalSearchMatches === 1 ? "resultado" : "resultados" }}
            </span>
            <button
              v-if="searchQuery.length > 0"
              type="button"
              class="nho-search-clear"
              @click="clearSearch"
            >
              Limpar
            </button>
          </div>
        </div>
      </div>

      <!-- Content Stage -->
      <main class="nho-stage">
        <Transition name="opt-fade" mode="out-in" @after-enter="focusActiveTab">
          <div v-if="loading" key="loading" class="nho-empty">A carregar definições do BeamNG...</div>

          <div v-else-if="isSearching && totalSearchMatches === 0" key="empty-search" class="nho-empty-search">
            <p class="nho-empty-title">
              Nenhuma definição encontrada para <strong class="nho-white">"{{ searchQuery.trim() }}"</strong>
            </p>
            <p class="nho-empty-sub">
              Tenta termos como FPS, resolução, VSync, sombras, motor, minimapa, ABS, retrovisores ou BeamMP.
            </p>
            <button type="button" class="nho-ghost-btn" @click="clearSearch">
              Limpar pesquisa
            </button>
          </div>

          <div v-else :key="stageTransitionKey" class="nho-content-col">
          <!-- ==================== TAB 1: ECRÃ & GRÁFICOS ==================== -->
          <section v-if="showTabSection('display')" class="nho-section">
            <div v-if="isSearching" class="nho-search-cat-banner">
              <span class="nho-search-cat-dot" aria-hidden="true" />
              <span>Ecrã &amp; Gráficos</span>
            </div>

            <!-- Essential Group A: Ecrã & Monitor -->
            <div v-if="showGroup('display', 'screen')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">MONITOR &amp; JANELA</span>
                  <h3>Ecrã &amp; Resolução</h3>
                </div>
              </div>

              <div class="nho-group-body">
                <div v-if="displayList.length > 0 && isRowVisible('monitor')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Monitor (Ecrã)</strong>
                    <span>Escolhe em qual monitor o BeamNG é apresentado.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-pill-row">
                      <button
                        v-for="(disp, idx) in displayList"
                        :key="disp.key"
                        type="button"
                        class="nho-pill"
                        :class="{ 'is-active': form.GraphicDisplayDriver === disp.key }"
                        @click="form.GraphicDisplayDriver = disp.key"
                      >
                        {{ formatDisplayLabel(disp, idx) }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('displayMode')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Modo de Ecrã</strong>
                    <span>Ecrã Inteiro reduz latência; Sem Bordas facilita Alt+Tab.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-md">
                      <button
                        v-for="m in DISPLAY_MODES"
                        :key="m.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.GraphicDisplayModes === m.key }"
                        @click="form.GraphicDisplayModes = m.key"
                      >
                        {{ m.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('resolution')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Resolução</strong>
                    <span>Resolução de renderização da janela do jogo.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-dropdown-wrap" @click.stop>
                      <button
                        type="button"
                        class="nho-dropdown-trigger"
                        :class="{ 'is-open': resMenuOpen }"
                        @click="resMenuOpen = !resMenuOpen"
                      >
                        <span class="nho-num">{{ formatRes(form.GraphicDisplayResolutions) }}</span>
                        <span class="nho-caret" :class="{ 'is-open': resMenuOpen }">▾</span>
                      </button>
                      <Transition name="nho-drop-fade">
                        <div v-if="resMenuOpen && resolutionList.length > 0" class="nho-dropdown-menu" role="listbox" aria-label="Resoluções">
                          <button
                            v-for="r in resolutionList"
                            :key="r.key"
                            type="button"
                            class="nho-dropdown-opt nho-num"
                            :class="{ 'is-active': form.GraphicDisplayResolutions === r.key }"
                            @click="form.GraphicDisplayResolutions = r.key; resMenuOpen = false"
                          >
                            {{ formatRes(r.key) }}
                          </button>
                        </div>
                      </Transition>
                    </div>
                  </div>
                </div>

                <div v-if="refreshRateList.length > 0 && isRowVisible('refreshRate')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Taxa de Atualização (Hz)</strong>
                    <span>Frequência máxima do monitor em modo Ecrã Inteiro.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-pill-row">
                      <button
                        v-for="hz in refreshRateList.slice(0, 8)"
                        :key="hz.key"
                        type="button"
                        class="nho-pill nho-num"
                        :class="{ 'is-active': String(form.GraphicDisplayRefreshRates) === String(hz.key) }"
                        @click="form.GraphicDisplayRefreshRates = hz.key"
                      >
                        {{ hz.key }} Hz
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('vsync')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>VSync (Sincronização Vertical)</strong>
                    <span>Evita cortes na imagem; desliga para menor latência.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.vsync"
                      class="nho-switch"
                      :class="{ 'is-on': form.vsync }"
                      @click="form.vsync = !form.vsync"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>
              </div>

              <div class="nho-group-footer">
                <span class="nho-group-footer-hint">
                  Monitor, modo, resolução, Hz e VSync aplicam-se em conjunto.
                </span>
                <button
                  type="button"
                  class="nho-primary-btn"
                  :disabled="applyingDisplay"
                  @click="applyDisplay"
                >
                  {{ applyingDisplay ? "A aplicar ecrã..." : "Aplicar Monitor & Resolução" }}
                </button>
              </div>
            </div>

            <!-- Essential Group B: Performance & Upscaling -->
            <div v-if="showGroup('display', 'perf')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">OTIMIZADOR NOHESI 70+ FPS</span>
                  <h3>Performance &amp; Upscaling</h3>
                </div>
              </div>

              <div class="nho-group-body">
                <div v-if="isRowVisible('perfProfile')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Perfil de Performance</strong>
                    <span>Preset automático NoHesi equilibrando fluidez e nitidez visual.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="p in PERF_PROFILES"
                        :key="p.id"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': perf.profile === p.id }"
                        @click="setPerfProfile(p.id)"
                      >
                        {{ p.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('targetFps')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Alvo de FPS Adaptativo</strong>
                    <span>FPS mínimo que o otimizador tenta manter em tráfego denso.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="fps in TARGET_FPS_OPTIONS"
                        :key="fps"
                        type="button"
                        class="nho-seg-btn nho-num"
                        :class="{ 'is-active': Number(perf.targetFps) === fps }"
                        @click="setTargetFps(fps)"
                      >
                        {{ fps }} FPS
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('aa')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Upscaling / Anti-Aliasing</strong>
                    <span>Suavização de arestas ou upscaling inteligente para mais FPS.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="aa in aaOptions"
                        :key="aa.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.GraphicAntialiasType === aa.key }"
                        @click="updateOption('GraphicAntialiasType', aa.key, aa.toast)"
                      >
                        {{ aa.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  v-if="(form.GraphicAntialiasType === 'fsr3' || form.GraphicAntialiasType === 'dlss') && isRowVisible('upscalingQuality')"
                  class="nho-row"
                >
                  <div class="nho-row-copy">
                    <strong>
                      {{ form.GraphicAntialiasType === "dlss" ? "Qualidade NVIDIA DLSS" : "Qualidade AMD FSR 3" }}
                    </strong>
                    <span>Escala interna de renderização do upscaling selecionado.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-md">
                      <button
                        v-for="q in FSR_QUALITIES"
                        :key="q.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': isFsrQualityActive(q.key) }"
                        @click="updateOption('GraphicUpscalingQuality', q.key, `${form.GraphicAntialiasType === 'dlss' ? 'DLSS' : 'FSR 3'}: ${q.label}`)"
                      >
                        {{ q.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('restoreGraphics')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Restaurar Gráficos Originais</strong>
                    <span>Repõe o backup das tuas definições gráficas anteriores ao NoHesi.</span>
                  </div>
                  <div class="nho-row-control">
                    <button type="button" class="nho-ghost-btn" @click="restoreGraphics">
                      Restaurar Gráficos Originais
                    </button>
                  </div>
                </div>
              </div>

              <div v-if="isVulkanInMission" class="nho-vulkan-bar">
                <div class="nho-vulkan-note">
                  Modo Vulkan ativo em jogo: alterações de AA/Upscaling, Sombras e Malhas requerem o Menu Principal (proteção anti-crash GPU).
                </div>
              </div>
            </div>

            <!-- Collapsible Advanced: Qualidade Visual Avançada (8) -->
            <div v-if="showGroup('display', 'advanced')" class="nho-group nho-adv-group">
              <button
                v-if="!isSearching"
                type="button"
                class="nho-adv-toggle"
                :aria-expanded="advancedOpen.display"
                @click="advancedOpen.display = !advancedOpen.display"
              >
                <div class="nho-adv-toggle-left">
                  <div class="nho-adv-title-line">
                    <strong>Qualidade Visual Avançada (8)</strong>
                    <span class="nho-adv-pill">Opções Avançadas</span>
                  </div>
                  <span>Sombras, reflexos, malhas, iluminação, texturas, erva, SSAO e Motion Blur.</span>
                </div>
                <div class="nho-adv-toggle-right">
                  <span>{{ advancedOpen.display ? "Ocultar" : "Mostrar" }}</span>
                  <span class="nho-adv-chevron" :class="{ 'is-open': advancedOpen.display }" aria-hidden="true">▾</span>
                </div>
              </button>

              <div v-else class="nho-group-head nho-adv-search-head">
                <div>
                  <span class="nho-kicker">OPÇÕES AVANÇADAS</span>
                  <h3>Qualidade Visual Avançada</h3>
                </div>
              </div>

              <Transition name="nho-adv-reveal">
                <div v-if="isSearching || advancedOpen.display" class="nho-group-body nho-adv-body">
                <div v-if="isRowVisible('shadows')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Sombras</strong>
                    <span>Detalhe e alcance das sombras dinâmicas no cenário.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="s in SHADOW_OPTS"
                        :key="s.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.GraphicShadowsQuality === s.key }"
                        @click="updateOption('GraphicShadowsQuality', s.key, `Sombras: ${s.label}`)"
                      >
                        {{ s.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('reflections')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Reflexos Dinâmicos</strong>
                    <span>Reflexos em tempo real na carroçaria e superfícies.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="r in REFLECTION_OPTS"
                        :key="r.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.GraphicDynReflectionQuality === r.key }"
                        @click="updateOption('GraphicDynReflectionQuality', r.key, `Reflexos: ${r.label}`)"
                      >
                        {{ r.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('mesh')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Qualidade de Malhas</strong>
                    <span>Geometria e distância de detalhe dos carros e estradas.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="q in MESH_QUALITY_OPTS"
                        :key="q.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.GraphicMeshQuality === q.key }"
                        @click="updateOption('GraphicMeshQuality', q.key, `Malhas: ${q.label}`)"
                      >
                        {{ q.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('lighting')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Iluminação</strong>
                    <span>Qualidade de shaders de luz, faróis e iluminação global.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="q in QUALITY_3"
                        :key="q.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.GraphicLightingQuality === q.key }"
                        @click="updateOption('GraphicLightingQuality', q.key, `Iluminação: ${q.label}`)"
                      >
                        {{ q.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('textures')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Texturas</strong>
                    <span>Resolução de superfícies; consome mais memória VRAM.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-lg">
                      <button
                        v-for="q in QUALITY_3"
                        :key="q.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.GraphicTextureQuality === q.key }"
                        @click="updateOption('GraphicTextureQuality', q.key, `Texturas: ${q.label}`)"
                      >
                        {{ q.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('grass')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Densidade da Erva</strong>
                    <span>Quantidade de vegetação renderizada nas bermas da estrada.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-slider-ctrl">
                      <input
                        type="range"
                        class="nho-range"
                        min="0"
                        max="1"
                        step="0.1"
                        :value="form.GraphicGrassDensity"
                        @input="onSliderInput('GraphicGrassDensity', $event)"
                        @change="onSliderCommit('GraphicGrassDensity', $event, 'Densidade da erva atualizada')"
                      />
                      <span class="nho-num nho-val">{{ Math.round((form.GraphicGrassDensity || 0) * 100) }}%</span>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('ssao')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Oclusão Ambiente (SSAO)</strong>
                    <span>Sombras suaves de contacto; desligar ganha +10-15 FPS.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.PostFXSSAOGeneralEnabled"
                      class="nho-switch"
                      :class="{ 'is-on': form.PostFXSSAOGeneralEnabled }"
                      @click="toggleOption('PostFXSSAOGeneralEnabled', 'SSAO')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>

                <div v-if="isRowVisible('motionBlur')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Desfoque de Movimento (Motion Blur)</strong>
                    <span>Sensação de velocidade em alta rotação.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.PostFXMotionBlurEnabled"
                      class="nho-switch"
                      :class="{ 'is-on': form.PostFXMotionBlurEnabled }"
                      @click="toggleOption('PostFXMotionBlurEnabled', 'Motion Blur')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>
              </div>
              </Transition>

              <div
                v-if="isVulkanInMission && isSearching && !showGroup('display', 'perf') && (isRowVisible('shadows') || isRowVisible('mesh'))"
                class="nho-vulkan-bar"
              >
                <div class="nho-vulkan-note">
                  Modo Vulkan ativo em jogo: alterações de AA/Upscaling, Sombras e Malhas requerem o Menu Principal (proteção anti-crash GPU).
                </div>
              </div>
            </div>
          </section>

          <!-- ==================== TAB 2: ÁUDIO ==================== -->
          <section v-if="showTabSection('audio')" class="nho-section">
            <div v-if="isSearching" class="nho-search-cat-banner">
              <span class="nho-search-cat-dot" aria-hidden="true" />
              <span>Áudio</span>
            </div>

            <!-- Essential Audio (3) -->
            <div v-if="showGroup('audio', 'essential')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">MISTURA PRINCIPAL</span>
                  <h3>Áudio &amp; Motor</h3>
                </div>
              </div>

              <div class="nho-group-body">
                <div
                  v-for="item in visibleEssentialAudioSliders"
                  :key="item.key"
                  class="nho-row"
                >
                  <div class="nho-row-copy">
                    <strong>{{ item.label }}</strong>
                    <span>{{ item.desc }}</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-slider-ctrl">
                      <input
                        type="range"
                        class="nho-range"
                        min="0"
                        max="1.5"
                        step="0.05"
                        :value="form[item.key]"
                        @input="onSliderInput(item.key, $event)"
                        @change="onSliderCommit(item.key, $event, `${item.label} atualizado`)"
                      />
                      <span class="nho-num nho-val">{{ Math.round((form[item.key] || 0) * 100) }}%</span>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('resetAudio')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Reiniciar Motor de Áudio</strong>
                    <span>Reinicia o WebAudio da interface e o motor FMOD do BeamNG se o som falhar ou cortar.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      class="nho-ghost-btn"
                      :disabled="resettingAudio"
                      @click="resetAudioEngine"
                    >
                      {{ resettingAudio ? "A reiniciar som..." : "Reiniciar Som do Jogo" }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Collapsible Advanced: Mistura Avançada (5) -->
            <div v-if="showGroup('audio', 'advanced')" class="nho-group nho-adv-group">
              <button
                v-if="!isSearching"
                type="button"
                class="nho-adv-toggle"
                :aria-expanded="advancedOpen.audio"
                @click="advancedOpen.audio = !advancedOpen.audio"
              >
                <div class="nho-adv-toggle-left">
                  <div class="nho-adv-title-line">
                    <strong>Mistura Avançada (5)</strong>
                    <span class="nho-adv-pill">Opções Avançadas</span>
                  </div>
                  <span>Ambiente, UI, música, colisões e espacialização para auscultadores.</span>
                </div>
                <div class="nho-adv-toggle-right">
                  <span>{{ advancedOpen.audio ? "Ocultar" : "Mostrar" }}</span>
                  <span class="nho-adv-chevron" :class="{ 'is-open': advancedOpen.audio }" aria-hidden="true">▾</span>
                </div>
              </button>

              <div v-else class="nho-group-head nho-adv-search-head">
                <div>
                  <span class="nho-kicker">OPÇÕES AVANÇADAS</span>
                  <h3>Mistura Avançada</h3>
                </div>
              </div>

              <Transition name="nho-adv-reveal">
                <div v-if="isSearching || advancedOpen.audio" class="nho-group-body nho-adv-body">
                <div
                  v-for="item in visibleAdvancedAudioSliders"
                  :key="item.key"
                  class="nho-row"
                >
                  <div class="nho-row-copy">
                    <strong>{{ item.label }}</strong>
                    <span>{{ item.desc }}</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-slider-ctrl">
                      <input
                        type="range"
                        class="nho-range"
                        min="0"
                        max="1.5"
                        step="0.05"
                        :value="form[item.key]"
                        @input="onSliderInput(item.key, $event)"
                        @change="onSliderCommit(item.key, $event, `${item.label} atualizado`)"
                      />
                      <span class="nho-num nho-val">{{ Math.round((form[item.key] || 0) * 100) }}%</span>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('audioHeadphones')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Modo Auscultadores Estéreo</strong>
                    <span>Melhora a espacialização 3D dos carros de tráfego e escape.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.AudioEnableStereoHeadphones"
                      class="nho-switch"
                      :class="{ 'is-on': form.AudioEnableStereoHeadphones }"
                      @click="toggleOption('AudioEnableStereoHeadphones', 'Auscultadores Estéreo')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>
              </div>
              </Transition>
            </div>
          </section>

          <!-- ==================== TAB 3: JOGABILIDADE ==================== -->
          <section v-if="showTabSection('gameplay')" class="nho-section">
            <div v-if="isSearching" class="nho-search-cat-banner">
              <span class="nho-search-cat-dot" aria-hidden="true" />
              <span>Jogabilidade</span>
            </div>

            <!-- Essential Gameplay (4) -->
            <div v-if="showGroup('gameplay', 'essential')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">CONDUÇÃO &amp; ASSISTENTES</span>
                  <h3>Controlo do Veículo</h3>
                </div>
              </div>

              <div class="nho-group-body">
                <div v-if="isRowVisible('units')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Unidades de Velocidade</strong>
                    <span>Sistema de medida no velocímetro e telemetria HUD.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-md">
                      <button
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.uiUnitLength === 'metric' }"
                        @click="updateOption('uiUnitLength', 'metric', 'Unidades: km/h (Métrico)')"
                      >
                        km/h · Métrico
                      </button>
                      <button
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.uiUnitLength === 'imperial' }"
                        @click="updateOption('uiUnitLength', 'imperial', 'Unidades: mph (Imperial)')"
                      >
                        mph · Imperial
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('gearbox')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Caixa de Velocidades</strong>
                    <span>Passagem automática (Arcade) ou controlo manual realista.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-md">
                      <button
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.defaultGearboxBehavior === 'arcade' }"
                        @click="updateOption('defaultGearboxBehavior', 'arcade', 'Caixa: Automática')"
                      >
                        Automática (Arcade)
                      </button>
                      <button
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.defaultGearboxBehavior === 'realistic' }"
                        @click="updateOption('defaultGearboxBehavior', 'realistic', 'Caixa: Manual / Realista')"
                      >
                        Manual (Realista)
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('abs')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Travagem ABS</strong>
                    <span>Sistema antibloqueio das rodas em travagens de emergência.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-md">
                      <button
                        v-for="a in ASSIST_OPTS"
                        :key="a.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.absBehavior === a.key }"
                        @click="updateOption('absBehavior', a.key, `ABS: ${a.label}`)"
                      >
                        {{ a.label }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('esc')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Controlo de Estabilidade (ESC)</strong>
                    <span>Assistência eletrónica de tração e estabilidade em curva.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-md">
                      <button
                        v-for="a in ASSIST_OPTS"
                        :key="a.key"
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.escBehavior === a.key }"
                        @click="updateOption('escBehavior', a.key, `ESC: ${a.label}`)"
                      >
                        {{ a.label }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Collapsible Advanced: Interface no Mundo (5) -->
            <div v-if="showGroup('gameplay', 'advanced')" class="nho-group nho-adv-group">
              <button
                v-if="!isSearching"
                type="button"
                class="nho-adv-toggle"
                :aria-expanded="advancedOpen.gameplay"
                @click="advancedOpen.gameplay = !advancedOpen.gameplay"
              >
                <div class="nho-adv-toggle-left">
                  <div class="nho-adv-title-line">
                    <strong>Interface no Mundo (5)</strong>
                    <span class="nho-adv-pill">Opções Avançadas</span>
                  </div>
                  <span>Minimapa, recuperação inteligente e marcadores flutuantes de Freeroam.</span>
                </div>
                <div class="nho-adv-toggle-right">
                  <span>{{ advancedOpen.gameplay ? "Ocultar" : "Mostrar" }}</span>
                  <span class="nho-adv-chevron" :class="{ 'is-open': advancedOpen.gameplay }" aria-hidden="true">▾</span>
                </div>
              </button>

              <div v-else class="nho-group-head nho-adv-search-head">
                <div>
                  <span class="nho-kicker">OPÇÕES AVANÇADAS</span>
                  <h3>Interface no Mundo</h3>
                </div>
              </div>

              <Transition name="nho-adv-reveal">
                <div v-if="isSearching || advancedOpen.gameplay" class="nho-group-body nho-adv-body">
                <div v-if="isRowVisible('minimap')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Estilo do Minimapa</strong>
                    <span>Formato do radar de navegação no canto do ecrã.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-seg nho-seg-sm">
                      <button
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.minimapMode === 'circle' }"
                        @click="updateOption('minimapMode', 'circle', 'Minimapa circular')"
                      >
                        Circular
                      </button>
                      <button
                        type="button"
                        class="nho-seg-btn"
                        :class="{ 'is-active': form.minimapMode === 'rect' }"
                        @click="updateOption('minimapMode', 'rect', 'Minimapa retangular')"
                      >
                        Retangular
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('smartRecovery')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Recuperação Inteligente</strong>
                    <span>Mantém o carro seguro ao premir Insert / R.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.smartRecovery"
                      class="nho-switch"
                      :class="{ 'is-on': form.smartRecovery }"
                      @click="toggleOption('smartRecovery', 'Recuperação Inteligente')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>

                <div v-if="isRowVisible('missionMarkers')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Marcadores de Desafios no Mapa</strong>
                    <span>Desliga para uma autoestrada 100% limpa estilo NoHesi.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.showMissionMarkers"
                      class="nho-switch"
                      :class="{ 'is-on': form.showMissionMarkers }"
                      @click="toggleOption('showMissionMarkers', 'Marcadores de Desafios')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>

                <div v-if="isRowVisible('gasStations')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Marcadores de Postos de Combustível</strong>
                    <span>Ícones flutuantes nas estações de serviço.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.enableGasStationsInFreeroam"
                      class="nho-switch"
                      :class="{ 'is-on': form.enableGasStationsInFreeroam }"
                      @click="toggleOption('enableGasStationsInFreeroam', 'Postos de Combustível')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>

                <div v-if="isRowVisible('freeroamExtras')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Marcadores de Drift / Arranque</strong>
                    <span>Esconde ícones extras de Freeroam no mapa.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="form.enableDriftInFreeroam"
                      class="nho-switch"
                      :class="{ 'is-on': form.enableDriftInFreeroam }"
                      @click="toggleFreeroamExtras"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>
              </div>
              </Transition>
            </div>
          </section>

          <!-- ==================== TAB 4: CONTROLOS ==================== -->
          <section v-if="showTabSection('controls')" class="nho-section">
            <div v-if="isSearching" class="nho-search-cat-banner">
              <span class="nho-search-cat-dot" aria-hidden="true" />
              <span>Controlos</span>
            </div>

            <ControlsPanel
              v-if="!isSearching"
              @status="p => flashStatus(p?.msg, p?.kind)"
              @open-vanilla="openVanillaOptions"
            />

            <!-- Search-only FFB & Keybinds Results -->
            <template v-if="isSearching">
            <!-- Essential Controls: Force Feedback (Volante) -->
            <div v-if="showGroup('controls', 'ffb')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">VOLANTE &amp; DIREÇÃO</span>
                  <h3>Force Feedback (FFB)</h3>
                </div>
                <div class="nho-row-actions">
                  <span v-if="activeFfbDevice" class="nho-status-badge" :class="{ 'is-on': activeFfbDevice.isForceEnabled }">
                    <span class="nho-dot" :class="{ 'is-on': activeFfbDevice.isForceEnabled }" />
                    <span>{{ activeFfbDevice.name }}</span>
                  </span>
                  <button
                    type="button"
                    class="nho-ghost-btn"
                    :disabled="ffbRefreshing"
                    @click="refreshFfb"
                  >
                    {{ ffbRefreshing ? "A detetar..." : "Detetar Volante" }}
                  </button>
                </div>
              </div>

              <div v-if="ffbDevices.length === 0" class="nho-group-body">
                <div class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Nenhum volante ou comando de direção detetado</strong>
                    <span>Liga o teu volante USB (Logitech, Thrustmaster, Fanatec, Moza) e clica em Detetar Volante.</span>
                  </div>
                </div>
              </div>

              <div v-else-if="activeFfbDevice" class="nho-group-body">
                <div v-if="ffbDevices.length > 1" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Dispositivo Ativo</strong>
                    <span>Seleciona o volante ou comando cujos ajustes de Force Feedback queres editar.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-pill-row">
                      <button
                        v-for="dev in ffbDevices"
                        :key="dev.devname"
                        type="button"
                        class="nho-pill"
                        :class="{ 'is-active': selectedFfbDevname === dev.devname }"
                        @click="selectedFfbDevname = dev.devname"
                      >
                        {{ dev.name }}
                      </button>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('ffbEnabled')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Ativar Force Feedback</strong>
                    <span>Liga ou desliga o retorno de força no volante em tempo real.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="activeFfbDevice.isForceEnabled"
                      class="nho-switch"
                      :class="{ 'is-on': activeFfbDevice.isForceEnabled }"
                      @click="toggleFfbField('isForceEnabled', 'Force Feedback')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>

                <div v-if="isRowVisible('ffbStrength')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Força (Strength)</strong>
                    <span>Intensidade geral do Force Feedback na direção (0 – 600).</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-slider-ctrl">
                      <input
                        type="range"
                        class="nho-range"
                        min="0"
                        max="600"
                        step="5"
                        :value="activeFfbDevice.forceCoef"
                        @input="onFfbSliderInput('forceCoef', $event, true)"
                        @change="onFfbSliderCommit('forceCoef', $event, true, 'Força FFB')"
                      />
                      <span class="nho-num nho-val">{{ activeFfbDevice.forceCoef }}</span>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('ffbSmoothing')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Suavização (Smoothing)</strong>
                    <span>Filtra vibrações bruscas da estrada; valores mais baixos dão resposta mais direta.</span>
                  </div>
                  <div class="nho-row-control">
                    <div class="nho-slider-ctrl">
                      <input
                        type="range"
                        class="nho-range"
                        min="0"
                        max="500"
                        step="10"
                        :value="activeFfbDevice.smoothing"
                        @input="onFfbSliderInput('smoothing', $event, true)"
                        @change="onFfbSliderCommit('smoothing', $event, true, 'Suavização FFB')"
                      />
                      <span class="nho-num nho-val">{{ activeFfbDevice.smoothing }}</span>
                    </div>
                  </div>
                </div>

                <div v-if="isRowVisible('ffbInverted')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Inverter Force Feedback</strong>
                    <span>Ativa se o volante puxar para o lado errado em curvas (comum em vários modelos).</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="activeFfbDevice.isForceInverted"
                      class="nho-switch"
                      :class="{ 'is-on': activeFfbDevice.isForceInverted }"
                      @click="toggleFfbField('isForceInverted', 'Inverter FFB')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>

                <div v-if="isRowVisible('ffbLowSpeed')" class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Reduzir Força a Baixa Velocidade</strong>
                    <span>Evita vibração excessiva quando o carro está parado ou a manobrar em Tatsumi PA.</span>
                  </div>
                  <div class="nho-row-control">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="activeFfbDevice.lowspeedCoef"
                      class="nho-switch"
                      :class="{ 'is-on': activeFfbDevice.lowspeedCoef }"
                      @click="toggleFfbField('lowspeedCoef', 'Redução FFB a baixa velocidade')"
                    >
                      <span class="nho-switch-thumb" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Collapsible Advanced: Force Feedback Avançado (5) -->
            <div v-if="activeFfbDevice && showGroup('controls', 'ffbAdvanced')" class="nho-group nho-adv-group">
              <button
                v-if="!isSearching"
                type="button"
                class="nho-adv-toggle"
                :aria-expanded="advancedOpen.ffb"
                @click="advancedOpen.ffb = !advancedOpen.ffb"
              >
                <div class="nho-adv-toggle-left">
                  <div class="nho-adv-title-line">
                    <strong>Force Feedback Avançado (5)</strong>
                    <span class="nho-adv-pill">Opções Avançadas</span>
                  </div>
                  <span>Força lateral (G-Force), batente Soft Lock, ângulo de direção, taxa Hz e tipo de atualização.</span>
                </div>
                <div class="nho-adv-toggle-right">
                  <span>{{ advancedOpen.ffb ? "Ocultar" : "Mostrar" }}</span>
                  <span class="nho-adv-chevron" :class="{ 'is-open': advancedOpen.ffb }" aria-hidden="true">▾</span>
                </div>
              </button>

              <div v-else class="nho-group-head nho-adv-search-head">
                <div>
                  <span class="nho-kicker">OPÇÕES AVANÇADAS</span>
                  <h3>Force Feedback Avançado</h3>
                </div>
              </div>

              <Transition name="nho-adv-reveal">
                <div v-if="isSearching || advancedOpen.ffb" class="nho-group-body nho-adv-body">
                  <div v-if="isRowVisible('ffbGforce')" class="nho-row">
                    <div class="nho-row-copy">
                      <strong>Força Lateral / G-Force (Side Accel)</strong>
                      <span>Adiciona sensação de aceleração lateral no volante em curvas rápidas na C1.</span>
                    </div>
                    <div class="nho-row-control">
                      <div class="nho-slider-ctrl">
                        <input
                          type="range"
                          class="nho-range"
                          min="0"
                          max="0.20"
                          step="0.01"
                          :value="activeFfbDevice.gforceCoef"
                          @input="onFfbSliderInput('gforceCoef', $event, false)"
                          @change="onFfbSliderCommit('gforceCoef', $event, false, 'Força Lateral FFB')"
                        />
                        <span class="nho-num nho-val">{{ Math.round((activeFfbDevice.gforceCoef || 0) * 100) }}%</span>
                      </div>
                    </div>
                  </div>

                  <div v-if="isRowVisible('ffbSoftlock')" class="nho-row">
                    <div class="nho-row-copy">
                      <strong>Força de Batente (Soft Lock)</strong>
                      <span>Resistência ao atingir o limite de rotação do carro atual.</span>
                    </div>
                    <div class="nho-row-control">
                      <div class="nho-slider-ctrl">
                        <input
                          type="range"
                          class="nho-range"
                          min="0"
                          max="1"
                          step="0.05"
                          :value="activeFfbDevice.softlockForce"
                          @input="onFfbSliderInput('softlockForce', $event, false)"
                          @change="onFfbSliderCommit('softlockForce', $event, false, 'Soft Lock')"
                        />
                        <span class="nho-num nho-val">{{ Math.round((activeFfbDevice.softlockForce || 0) * 100) }}%</span>
                      </div>
                    </div>
                  </div>

                  <div v-if="isRowVisible('ffbAngle')" class="nho-row">
                    <div class="nho-row-copy">
                      <strong>Ângulo de Direção (°)</strong>
                      <span>Rotação total do volante (deve corresponder ao software Logitech/Thrustmaster/Moza).</span>
                    </div>
                    <div class="nho-row-control">
                      <div class="nho-seg nho-seg-lg">
                        <button
                          v-for="deg in FFB_ANGLE_OPTS"
                          :key="deg"
                          type="button"
                          class="nho-seg-btn nho-num"
                          :class="{ 'is-active': Number(activeFfbDevice.angle) === deg }"
                          @click="patchFfb({ angle: deg }, `Ângulo de direção: ${deg}°`)"
                        >
                          {{ deg }}°
                        </button>
                      </div>
                    </div>
                  </div>

                  <div v-if="isRowVisible('ffbFrequency')" class="nho-row">
                    <div class="nho-row-copy">
                      <strong>Taxa de Atualização FFB (Hz)</strong>
                      <span>Limite de frequência enviado ao volante; Auto recomenda-se para a maioria dos volantes.</span>
                    </div>
                    <div class="nho-row-control">
                      <div class="nho-pill-row">
                        <button
                          v-for="hz in FFB_FREQ_OPTS"
                          :key="hz.value"
                          type="button"
                          class="nho-pill nho-num"
                          :class="{ 'is-active': Number(activeFfbDevice.frequency) === hz.value }"
                          @click="patchFfb({ frequency: hz.value }, `Taxa FFB: ${hz.label}`)"
                        >
                          {{ hz.label }}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div v-if="isRowVisible('ffbUpdateType')" class="nho-row">
                    <div class="nho-row-copy">
                      <strong>Modo de Atualização FFB</strong>
                      <span>Rápido (padrão) reduz carga de CPU; Completo força atualização a cada passo físico.</span>
                    </div>
                    <div class="nho-row-control">
                      <div class="nho-seg nho-seg-sm">
                        <button
                          type="button"
                          class="nho-seg-btn"
                          :class="{ 'is-active': Number(activeFfbDevice.updateType) === 0 }"
                          @click="patchFfb({ updateType: 0 }, 'Atualização FFB: Rápido')"
                        >
                          Rápido
                        </button>
                        <button
                          type="button"
                          class="nho-seg-btn"
                          :class="{ 'is-active': Number(activeFfbDevice.updateType) === 1 }"
                          @click="patchFfb({ updateType: 1 }, 'Atualização FFB: Completo')"
                        >
                          Completo
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>

            <div v-if="visibleKeybinds.length > 0" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">TECLADO &amp; ATALHOS</span>
                  <h3>Atalhos NoHesi OS</h3>
                </div>
              </div>

              <div class="nho-group-body">
                <div
                  v-for="k in visibleKeybinds"
                  :key="Array.isArray(k.keys) ? k.keys.join('+') : k.keys"
                  class="nho-row nho-row-compact"
                >
                  <div class="nho-row-copy">
                    <strong>{{ k.label }}</strong>
                  </div>
                  <div class="nho-row-control nho-kbd-group">
                    <kbd
                      v-for="cap in (Array.isArray(k.keys) ? k.keys : [k.keys])"
                      :key="cap"
                      class="nho-kbd"
                    >
                      {{ cap }}
                    </kbd>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="isRowVisible('hardwareFfb')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">VOLANTE, COMANDO &amp; FORCE FEEDBACK</span>
                  <h3>Mapeamento Completo de Hardware</h3>
                </div>
              </div>

              <div class="nho-group-body">
                <div class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Controlos, Volante &amp; FFB Completo</strong>
                    <span>Remapeia botões (Logitech, Thrustmaster, Fanatec, Moza), pedais e curvas de Force Feedback.</span>
                  </div>
                  <div class="nho-row-control">
                    <button type="button" class="nho-primary-btn" @click="openVanillaOptions">
                      Abrir Controlos, Volante &amp; FFB Completo
                    </button>
                  </div>
                </div>
              </div>
            </div>
            </template>
          </section>

          <!-- ==================== TAB 5: BEAMMP ==================== -->
          <section v-if="showTabSection('beammp')" class="nho-section">
            <div v-if="isSearching" class="nho-search-cat-banner">
              <span class="nho-search-cat-dot" aria-hidden="true" />
              <span>BeamMP</span>
            </div>

            <div v-if="isRowVisible('beammpStatus')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">MULTIPLAYER</span>
                  <h3>Estado do BeamMP</h3>
                </div>
                <span class="nho-status-badge" :class="{ 'is-on': beammp.launcherConnected }">
                  <span class="nho-dot" :class="{ 'is-on': beammp.launcherConnected }" />
                  <span>
                    {{
                      !beammp.available
                        ? "Mod BeamMP não detetado"
                        : beammp.launcherConnected
                          ? (beammp.loggedIn ? "Ligado ao BeamMP-Launcher" : "Launcher ligado · Login pendente")
                          : "BeamMP-Launcher Offline"
                    }}
                  </span>
                </span>
              </div>

              <div class="nho-group-body">
                <div class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Lista de Servidores BeamMP</strong>
                    <span>
                      Último servidor guardado:
                      <span class="nho-num nho-white">{{ beammp.lastIp }}:{{ beammp.lastPort }}</span>
                    </span>
                  </div>
                  <div class="nho-row-control nho-row-actions">
                    <button type="button" class="nho-ghost-btn" @click="openBeamMP('menu.beammp.login')">
                      Conta &amp; Login
                    </button>
                    <button type="button" class="nho-primary-btn" @click="openBeamMP('menu.beammp.servers')">
                      Lista de Servidores
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="isRowVisible('beammpAdvanced')" class="nho-group">
              <div class="nho-group-head">
                <div>
                  <span class="nho-kicker">SISTEMA AVANÇADO</span>
                  <h3>Definições Avançadas BeamNG</h3>
                </div>
              </div>

              <div class="nho-group-body">
                <div class="nho-row">
                  <div class="nho-row-copy">
                    <strong>Painel Avançado BeamNG</strong>
                    <span>Nametags, chat, queue BeamMP ou câmara avançada no painel completo estilizado NoHesi OS.</span>
                  </div>
                  <div class="nho-row-control">
                    <button type="button" class="nho-ghost-btn" @click="openVanillaOptions">
                      Abrir Painel Avançado BeamNG
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
          </div>
        </Transition>
      </main>

      <!-- Footer -->
      <footer class="nho-footer">
        <div class="nho-footer-status">
          <Transition name="nho-toast-fade" mode="out-in">
            <span v-if="statusMsg" :key="statusMsg" class="nho-toast" :class="'is-' + statusKind" role="status">{{ statusMsg }}</span>
            <span v-else key="hint" class="nho-hint">Todas as alterações são guardadas automaticamente no BeamNG.</span>
          </Transition>
        </div>

        <div class="nho-footer-actions">
          <button type="button" class="nho-foot-btn" @click="openVanillaOptions">
            Opções Avançadas BeamNG
          </button>
          <button type="button" class="nho-foot-btn is-strong" @click="goBack">
            Concluído
          </button>
        </div>
      </footer>

      <!-- Auto-detected DualSense / G29 Prompt Bar -->
      <div v-if="inputMode !== 'keyboard'" class="nho-gp-bar" aria-hidden="true">
        <span class="nho-gp-device">
          <span class="nho-gp-device-dot" />
          {{ inputMode === "g29" ? "Logitech G29" : "DualSense" }}
        </span>
        <div class="nho-gp-hints">
          <span><kbd>D-Pad</kbd> Navegar</span>
          <span class="nho-dot-sep">·</span>
          <span><kbd>✕</kbd> Confirmar</span>
          <span class="nho-dot-sep">·</span>
          <span><kbd>○</kbd> Voltar</span>
          <span class="nho-dot-sep">·</span>
          <span><kbd>{{ inputMode === "g29" ? "L1/R1 · Patilhas" : "L1/R1" }}</kbd> Abas</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from "vue"
import { nohesiMain, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"
import { inputMode, useGamepadNav } from "../shared/useGamepadNav.js"
import { playUiTab, resetSharedAudio } from "../shared/uiSfx.js"
import ControlsPanel from "../components/ControlsPanel.vue"

const BG_MAIN_URL = "/ui/ui-vue/mods/NoHesiOS/assets/bg-main.jpg"

const TABS = [
  { id: "display", label: "Ecrã & Gráficos" },
  { id: "audio", label: "Áudio" },
  { id: "gameplay", label: "Jogabilidade" },
  { id: "controls", label: "Controlos" },
  { id: "beammp", label: "BeamMP" },
]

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

const FSR_QUALITIES = [
  { key: 0.588, label: "Desempenho" },
  { key: 0.667, label: "Equilibrado" },
  { key: 0.75, label: "Qualidade" },
]

const SHADOW_OPTS = [
  { key: "Disabled", label: "Off" },
  { key: "Lowest", label: "Mínimo" },
  { key: "Partial", label: "Parcial" },
  { key: "All", label: "Total" },
]

const REFLECTION_OPTS = [
  { key: "Disabled", label: "Off" },
  { key: "Low", label: "Baixo" },
  { key: "Medium", label: "Médio" },
  { key: "High", label: "Alto" },
]

const MESH_QUALITY_OPTS = [
  { key: "Lowest", label: "Mínimo" },
  { key: "Low", label: "Baixo" },
  { key: "Normal", label: "Normal" },
  { key: "High", label: "Alto" },
]

const QUALITY_3 = [
  { key: "Lowest", label: "Mínimo" },
  { key: "Low", label: "Baixo" },
  { key: "Normal", label: "Normal" },
  { key: "High", label: "Alto" },
]

const ASSIST_OPTS = [
  { key: "realistic", label: "Realista" },
  { key: "arcade", label: "Arcade" },
  { key: "off", label: "Desligado" },
]

const FFB_ANGLE_OPTS = [540, 720, 900, 1080]

const FFB_FREQ_OPTS = [
  { value: 0, label: "Auto" },
  { value: 200, label: "200 Hz" },
  { value: 333, label: "333 Hz" },
  { value: 500, label: "500 Hz" },
  { value: 1000, label: "1000 Hz" },
]

const ESSENTIAL_AUDIO_SLIDERS = [
  {
    id: "audioMaster",
    key: "AudioMasterVol",
    label: "Volume Geral",
    desc: "Nível mestre de todo o áudio do jogo.",
  },
  {
    id: "audioPower",
    key: "AudioPowerVol",
    label: "Motor & Escape",
    desc: "Destaque do ronco do motor e linha de escape.",
  },
  {
    id: "audioTurbo",
    key: "AudioForcedInductionVol",
    label: "Turbo & Supercharger",
    desc: "Intensidade do spool, blow-off (BOV) e compressor.",
  },
]

const ADVANCED_AUDIO_SLIDERS = [
  {
    id: "audioEnv",
    key: "AudioEnvironmentVol",
    label: "Ambiente & Tráfego",
    desc: "Vento, pneu no asfalto e carros à volta.",
  },
  {
    id: "audioUi",
    key: "AudioUiVol",
    label: "Interface (UI)",
    desc: "Cliques, notificações e efeitos dos menus.",
  },
  {
    id: "audioMusic",
    key: "AudioMusicVol",
    label: "Música",
    desc: "Volume da banda sonora do BeamNG.",
  },
  {
    id: "audioCollision",
    key: "AudioCollisionVol",
    label: "Colisões",
    desc: "Impactos, raspões e deformação de chapa.",
  },
]

const KEYBINDS = [
  {
    label: "Abrir / Fechar NoHesi OS",
    keys: "ESC / F9",
    keywords: "menu hub pause pausa nohesi f9 esc abrir fechar",
  },
  {
    keys: ["M"],
    label: "Abrir Mapa Interativo NoHesi OS (240 FPS)",
    keywords: "mapa interativo bigmap gps teleporte 240 fps navegacao tecla m",
  },
  {
    label: "Alternar Retrovisores Virtuais (3 Espelhos / Só Central / Off)",
    keys: "Alt + M",
    keywords: "retrovisor retrovisores espelho espelhos mirror triple central alt m",
  },
  {
    label: "Menu Radial (Ações Rápidas)",
    keys: "E",
    keywords: "radial acoes rapidas tecla e",
  },
  {
    label: "Reparar / Recuperar Carro",
    keys: "R / Insert",
    keywords: "reparar recuperar reset carro r insert",
  },
  {
    label: "Trocar de Câmara",
    keys: "C",
    keywords: "camara camera vista cockpit tecla c",
  },
  {
    label: "Faróis (Off / Médios / Máximos)",
    keys: "N",
    keywords: "farois luzes medios maximos tecla n",
  },
  {
    label: "Seletor de Peças & Tuning",
    keys: "Ctrl + W",
    keywords: "pecas tuning garagem configuracao ctrl w",
  },
  {
    label: "Seletor de Veículos Rápido",
    keys: "Ctrl + E",
    keywords: "veiculos carros spawn garagem ctrl e",
  },
]

const SEARCH_REGISTRY = [
  // Display — Screen
  { id: "monitor", tab: "display", group: "screen", text: "monitor ecra display tela janela" },
  { id: "displayMode", tab: "display", group: "screen", text: "modo de ecra fullscreen ecra inteiro sem bordas borderless janela window" },
  { id: "resolution", tab: "display", group: "screen", text: "resolucao resolution 1080p 1440p 4k ecra" },
  { id: "refreshRate", tab: "display", group: "screen", text: "taxa de atualizacao hz refresh rate hertz monitor" },
  { id: "vsync", tab: "display", group: "screen", text: "vsync sincronizacao vertical tearing latencia ecra" },
  // Display — Perf
  { id: "perfProfile", tab: "display", group: "perf", text: "perfil de performance auto qualidade 70 fps ultra otimizador graficos" },
  { id: "targetFps", tab: "display", group: "perf", text: "alvo de fps adaptativo 60 70 90 120 frames fluidez performance" },
  { id: "aa", tab: "display", group: "perf", text: "upscaling anti-aliasing aa fxaa smaa fsr fsr3 dlss amd nvidia vulkan" },
  { id: "upscalingQuality", tab: "display", group: "perf", text: "qualidade nvidia dlss amd fsr 3 desempenho equilibrado escala upscaling" },
  { id: "restoreGraphics", tab: "display", group: "perf", text: "restaurar graficos originais backup repor reset" },
  // Display — Advanced (8)
  { id: "shadows", tab: "display", group: "advanced", text: "sombras shadows qualidade visual avancada graficos" },
  { id: "reflections", tab: "display", group: "advanced", text: "reflexos dinamicos reflections carrocaria qualidade visual avancada" },
  { id: "mesh", tab: "display", group: "advanced", text: "qualidade de malhas mesh geometria detalhe carros estradas" },
  { id: "lighting", tab: "display", group: "advanced", text: "iluminacao lighting shaders luz farois graficos" },
  { id: "textures", tab: "display", group: "advanced", text: "texturas textures vram memoria video graficos" },
  { id: "grass", tab: "display", group: "advanced", text: "densidade da erva grass vegetacao relva graficos" },
  { id: "ssao", tab: "display", group: "advanced", text: "oclusao ambiente ssao sombras contacto fps postfx" },
  { id: "motionBlur", tab: "display", group: "advanced", text: "desfoque de movimento motion blur velocidade postfx" },
  // Audio — Essential (4)
  { id: "audioMaster", tab: "audio", group: "essential", text: "volume geral master som audio" },
  { id: "audioPower", tab: "audio", group: "essential", text: "motor escape engine exhaust ronco som audio volume" },
  { id: "audioTurbo", tab: "audio", group: "essential", text: "turbo supercharger bov blow off spool compressor som audio volume" },
  { id: "resetAudio", tab: "audio", group: "essential", text: "reiniciar som do jogo reset audio fmod webaudio motor sem som mudo recuperar" },
  // Audio — Advanced (5)
  { id: "audioEnv", tab: "audio", group: "advanced", text: "ambiente trafego vento pneus asfalto som audio volume mistura avancada" },
  { id: "audioUi", tab: "audio", group: "advanced", text: "interface ui menus cliques som audio volume" },
  { id: "audioMusic", tab: "audio", group: "advanced", text: "musica music banda sonora audio volume" },
  { id: "audioCollision", tab: "audio", group: "advanced", text: "colisoes impactos batidas choque audio volume" },
  { id: "audioHeadphones", tab: "audio", group: "advanced", text: "modo auscultadores estereo headphones fones 3d audio" },
  // Gameplay — Essential (4)
  { id: "units", tab: "gameplay", group: "essential", text: "unidades de velocidade km/h kmh mph metrico imperial velocimetro" },
  { id: "gearbox", tab: "gameplay", group: "essential", text: "caixa de velocidades cambio transmissao automatica manual arcade realista" },
  { id: "abs", tab: "gameplay", group: "essential", text: "travagem abs travoes freios antibloqueio assistente" },
  { id: "esc", tab: "gameplay", group: "essential", text: "controlo de estabilidade esc tracao assistente" },
  // Gameplay — Advanced (5)
  { id: "minimap", tab: "gameplay", group: "advanced", text: "estilo do minimapa mapa radar circular retangular hud interface mundo" },
  { id: "smartRecovery", tab: "gameplay", group: "advanced", text: "recuperacao inteligente smart recovery insert r seguro" },
  { id: "missionMarkers", tab: "gameplay", group: "advanced", text: "marcadores de desafios mapa missoes icones freeroam" },
  { id: "gasStations", tab: "gameplay", group: "advanced", text: "marcadores de postos de combustivel bombas gasolina estacoes freeroam" },
  { id: "freeroamExtras", tab: "gameplay", group: "advanced", text: "marcadores de drift arranque drag race freeroam icones" },
  // Controls — Force Feedback & Hardware
  { id: "ffbEnabled", tab: "controls", group: "ffb", text: "ativar force feedback ffb volante direcao ligar desligar" },
  { id: "ffbStrength", tab: "controls", group: "ffb", text: "forca strength force feedback ffb intensidade volante peso" },
  { id: "ffbSmoothing", tab: "controls", group: "ffb", text: "suavizacao smoothing force feedback ffb vibracao filtro volante" },
  { id: "ffbInverted", tab: "controls", group: "ffb", text: "inverter force feedback ffb direcao volante contrario" },
  { id: "ffbLowSpeed", tab: "controls", group: "ffb", text: "reduzir forca baixa velocidade parado force feedback ffb volante" },
  { id: "ffbGforce", tab: "controls", group: "ffbAdvanced", text: "forca lateral g-force side accel force feedback ffb curvas volante" },
  { id: "ffbSoftlock", tab: "controls", group: "ffbAdvanced", text: "batente soft lock limite rotacao force feedback ffb volante" },
  { id: "ffbAngle", tab: "controls", group: "ffbAdvanced", text: "angulo direcao graus 540 720 900 1080 rotacao volante ffb" },
  { id: "ffbFrequency", tab: "controls", group: "ffbAdvanced", text: "taxa atualizacao hz frequencia 200 333 500 1000 force feedback ffb" },
  { id: "ffbUpdateType", tab: "controls", group: "ffbAdvanced", text: "modo atualizacao rapido completo update type force feedback ffb" },
  { id: "hardwareFfb", tab: "controls", group: "hardware", text: "controlos volante comando force feedback ffb pedais logitech thrustmaster fanatec moza mapeamento" },
  // BeamMP
  { id: "beammpStatus", tab: "beammp", group: "status", text: "beammp multiplayer servidor lista servidores conta login launcher ip porta" },
  { id: "beammpAdvanced", tab: "beammp", group: "advanced", text: "painel avancado beamng beammp nametags chat queue camara opcoes" },
]

function normalizeSearchText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

const shellRef = ref(null)
const isOptionsOpen = ref(true)
const activeTab = ref("display")

function stepOptionsTab(delta) {
  const idx = TABS.findIndex(t => t.id === activeTab.value)
  const baseIdx = idx >= 0 ? idx : 0
  const nextIdx = (baseIdx + delta + TABS.length) % TABS.length
  selectTab(TABS[nextIdx].id)
  playUiTab()
}

const { focusActiveTab } = useGamepadNav({
  rootRef: shellRef,
  activeTabRef: activeTab,
  isOpenRef: isOptionsOpen,
  onTabStep: stepOptionsTab,
  onBack: () => {
    if (resMenuOpen.value) {
      resMenuOpen.value = false
      return
    }
    goBack()
  },
})
const loading = ref(true)
const inMission = ref(false)
const resMenuOpen = ref(false)
const applyingDisplay = ref(false)
const resettingAudio = ref(false)
const statusMsg = ref("")
const statusKind = ref("info")
let statusTimer = null

const searchInputRef = ref(null)
const searchQuery = ref("")
const searchFocused = ref(false)

const advancedOpen = reactive({
  display: false,
  audio: false,
  gameplay: false,
  ffb: false,
})

const ffbDevices = ref([])
const selectedFfbDevname = ref("")
const ffbRefreshing = ref(false)

const activeFfbDevice = computed(() => {
  if (!ffbDevices.value.length) return null
  return (
    ffbDevices.value.find(d => d.devname === selectedFfbDevname.value) ||
    ffbDevices.value[0]
  )
})

const displayList = ref([])
const resolutionList = ref([])
const refreshRateList = ref([])
const hardwareGpuName = ref("")
const adapterType = ref("")

const isVulkanInMission = computed(() => {
  if (!inMission.value) return false
  const low = String(adapterType.value || "").trim().toLowerCase()
  return low.includes("vulkan") || low === "vk"
})

const isDlssAvailable = computed(() => {
  if (String(form.GraphicAntialiasType || "").toLowerCase() === "dlss") return true
  return /\brtx\b/i.test(String(hardwareGpuName.value || ""))
})

const aaOptions = computed(() => {
  const list = [
    { key: "fxaa", label: "FXAA", toast: "FXAA ativado" },
    { key: "smaa", label: "SMAA", toast: "SMAA ativado" },
    { key: "fsr3", label: "FSR 3", toast: "AMD FSR 3 ativado" },
  ]
  if (isDlssAvailable.value) {
    list.push({ key: "dlss", label: "DLSS", toast: "NVIDIA DLSS ativado" })
  }
  return list
})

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
  GraphicShadowsQuality: "Partial",
  GraphicDynReflectionQuality: "Low",
  GraphicGrassDensity: 0.5,
  PostFXSSAOGeneralEnabled: false,
  PostFXMotionBlurEnabled: false,
  AudioMasterVol: 1.0,
  AudioPowerVol: 0.85,
  AudioForcedInductionVol: 0.85,
  AudioEnvironmentVol: 0.8,
  AudioUiVol: 0.8,
  AudioMusicVol: 0.6,
  AudioCollisionVol: 0.85,
  AudioEnableStereoHeadphones: false,
  uiUnitLength: "metric",
  defaultGearboxBehavior: "arcade",
  absBehavior: "realistic",
  escBehavior: "realistic",
  smartRecovery: true,
  showMissionMarkers: true,
  enableDragRaceInFreeroam: true,
  enableDriftInFreeroam: true,
  enableGasStationsInFreeroam: true,
  minimapMode: "circle",
})

const perf = reactive({
  profile: "auto",
  targetFps: 70,
})

const beammp = reactive({
  available: false,
  launcherConnected: false,
  loggedIn: false,
  lastIp: "127.0.0.1",
  lastPort: 30814,
})

// ==================== Instant Search Logic ====================

const normalizedQuery = computed(() => normalizeSearchText(searchQuery.value))
const isSearching = computed(() => normalizedQuery.value.length > 0)
const stageTransitionKey = computed(() => (isSearching.value ? "search" : activeTab.value))

const FFB_SETTING_IDS = new Set([
  "ffbEnabled",
  "ffbStrength",
  "ffbSmoothing",
  "ffbInverted",
  "ffbLowSpeed",
  "ffbGforce",
  "ffbSoftlock",
  "ffbAngle",
  "ffbFrequency",
  "ffbUpdateType",
])

function isSettingAvailable(id) {
  if (id === "monitor") return displayList.value.length > 0
  if (id === "refreshRate") return refreshRateList.value.length > 0
  if (id === "upscalingQuality") {
    return form.GraphicAntialiasType === "fsr3" || form.GraphicAntialiasType === "dlss"
  }
  if (FFB_SETTING_IDS.has(id)) return ffbDevices.value.length > 0
  return true
}

const matchedRegistryItems = computed(() => {
  if (!isSearching.value) return []
  const tokens = normalizedQuery.value.split(/\s+/).filter(Boolean)
  return SEARCH_REGISTRY.filter(item => {
    if (!isSettingAvailable(item.id)) return false
    const hay = normalizeSearchText(item.text)
    return tokens.every(tok => hay.includes(tok))
  })
})

const matchedIdSet = computed(() => {
  const s = new Set()
  for (let i = 0; i < matchedRegistryItems.value.length; i++) {
    s.add(matchedRegistryItems.value[i].id)
  }
  return s
})

const visibleEssentialAudioSliders = computed(() =>
  ESSENTIAL_AUDIO_SLIDERS.filter(item => isRowVisible(item.id)),
)

const visibleAdvancedAudioSliders = computed(() =>
  ADVANCED_AUDIO_SLIDERS.filter(item => isRowVisible(item.id)),
)

const visibleKeybinds = computed(() => {
  if (!isSearching.value) return KEYBINDS
  const tokens = normalizedQuery.value.split(/\s+/).filter(Boolean)
  return KEYBINDS.filter(k => {
    const keysText = Array.isArray(k.keys) ? k.keys.join(" ") : String(k.keys || "")
    const hay = normalizeSearchText(`${k.label} ${keysText} ${k.keywords || ""}`)
    return tokens.every(tok => hay.includes(tok))
  })
})

const totalSearchMatches = computed(() => {
  if (!isSearching.value) return 0
  return matchedRegistryItems.value.length + visibleKeybinds.value.length
})

function isRowVisible(id) {
  if (!isSearching.value) return true
  return matchedIdSet.value.has(id)
}

function showGroup(tabId, groupId) {
  if (!isSearching.value) return activeTab.value === tabId
  return matchedRegistryItems.value.some(item => item.tab === tabId && item.group === groupId)
}

function showTabSection(tabId) {
  if (!isSearching.value) return activeTab.value === tabId
  if (tabId === "controls") {
    return (
      visibleKeybinds.value.length > 0 ||
      matchedRegistryItems.value.some(item => item.tab === "controls")
    )
  }
  return matchedRegistryItems.value.some(item => item.tab === tabId)
}

function onSearchFocus() {
  searchFocused.value = true
  setCEFTyping(true)
}

function onSearchBlur() {
  searchFocused.value = false
  setCEFTyping(false)
}

function clearSearch() {
  searchQuery.value = ""
  resMenuOpen.value = false
  if (searchInputRef.value && typeof searchInputRef.value.blur === "function") {
    searchInputRef.value.blur()
  }
  setCEFTyping(false)
}

function selectTab(tabId) {
  activeTab.value = tabId
  resMenuOpen.value = false
  if (searchQuery.value) {
    searchQuery.value = ""
  }
  setCEFTyping(false)
}

// ==================== Existing Helpers & Bridge Logic ====================

function flashStatus(msg, kind = "info") {
  statusMsg.value = msg || ""
  statusKind.value = kind || "info"
  if (statusTimer) clearTimeout(statusTimer)
  if (statusMsg.value) {
    const duration = kind === "error" || kind === "warn" ? 5500 : 3200
    statusTimer = setTimeout(() => {
      statusMsg.value = ""
      statusKind.value = "info"
      statusTimer = null
    }, duration)
  }
}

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

async function loadOptions() {
  loading.value = true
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
        if (activeProfile) perf.profile = String(activeProfile)
        if (snap.perf.targetFps) perf.targetFps = Number(snap.perf.targetFps) || 70
        if (snap.perf.hardware && typeof snap.perf.hardware === "object") {
          hardwareGpuName.value = String(snap.perf.hardware.gpuName || "")
          adapterType.value = String(snap.perf.hardware.adapterType || "")
        }
      }
      if (snap.beammp && typeof snap.beammp === "object") {
        beammp.available = !!snap.beammp.available
        beammp.launcherConnected = !!snap.beammp.launcherConnected
        beammp.loggedIn = !!snap.beammp.loggedIn
        beammp.lastIp = snap.beammp.lastIp || "127.0.0.1"
        beammp.lastPort = snap.beammp.lastPort || 30814
      }
      applyFfbSnapshot(snap.ffb)
    }
  } catch (err) {
    flashStatus("Erro ao ler definições do BeamNG.", "error")
  } finally {
    loading.value = false
  }
}

async function updateOption(key, value, label) {
  const prev = form[key]
  form[key] = value
  try {
    const res = await nohesiOs.setOptionValue(key, value)
    if (res != null && res !== false && res?.ok !== false) {
      flashStatus(label || "Definição guardada", "info")
    } else {
      form[key] = prev
      flashStatus(res?.error || "Não foi possível aplicar a definição.", "error")
    }
  } catch (err) {
    form[key] = prev
    flashStatus(err?.message || "Falha ao aplicar definição.", "error")
  }
}

async function toggleOption(key, label) {
  const next = !form[key]
  await updateOption(key, next, `${label}: ${next ? "Ligado" : "Desligado"}`)
}

async function toggleFreeroamExtras() {
  const prevDrift = form.enableDriftInFreeroam
  const prevDrag = form.enableDragRaceInFreeroam
  const next = !prevDrift
  form.enableDriftInFreeroam = next
  form.enableDragRaceInFreeroam = next
  try {
    const [r1, r2] = await Promise.all([
      nohesiOs.setOptionValue("enableDriftInFreeroam", next),
      nohesiOs.setOptionValue("enableDragRaceInFreeroam", next),
    ])
    if (r1 === false || r1?.ok === false || r2 === false || r2?.ok === false) {
      form.enableDriftInFreeroam = prevDrift
      form.enableDragRaceInFreeroam = prevDrag
      flashStatus(r1?.error || r2?.error || "Não foi possível atualizar os marcadores extras.", "error")
      return
    }
    flashStatus(`Marcadores extras: ${next ? "Ligados" : "Ocultos"}`)
  } catch (err) {
    form.enableDriftInFreeroam = prevDrift
    form.enableDragRaceInFreeroam = prevDrag
    flashStatus("Falha ao atualizar marcadores extras.", "error")
  }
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
      flashStatus(`Monitor & ecrã aplicados (${formatRes(form.GraphicDisplayResolutions)})`, "info")
      await loadOptions()
    } else {
      flashStatus(res?.error || "Não foi possível aplicar o ecrã.", "error")
    }
  } catch (err) {
    flashStatus("Falha ao aplicar definições de ecrã.", "error")
  } finally {
    applyingDisplay.value = false
  }
}

async function setPerfProfile(id) {
  const prev = perf.profile
  perf.profile = id
  try {
    const res = await nohesiMain.setPerfProfile(id)
    if (res === false || res?.ok === false) {
      perf.profile = prev
      flashStatus(res?.error || "Não foi possível alterar o perfil de performance.", "error")
      return
    }
    flashStatus(`Perfil NoHesi: ${PERF_PROFILES.find(p => p.id === id)?.label || id}`)
  } catch (err) {
    perf.profile = prev
    flashStatus("Não foi possível alterar o perfil de performance.", "error")
  }
}

async function setTargetFps(fps) {
  const prev = perf.targetFps
  perf.targetFps = fps
  try {
    const res = await nohesiMain.setTargetFps(fps)
    if (res === false || res?.ok === false) {
      perf.targetFps = prev
      flashStatus(res?.error || "Não foi possível definir o alvo de FPS.", "error")
      return
    }
    flashStatus(`Alvo de FPS definido para ${fps} FPS`)
  } catch (err) {
    perf.targetFps = prev
    flashStatus("Não foi possível definir o alvo de FPS.", "error")
  }
}

function applyFfbSnapshot(ffbSnap) {
  const list = ffbSnap && typeof ffbSnap === "object" ? toLuaArray(ffbSnap.devices) : []
  ffbDevices.value = list
  if (list.length === 0) {
    selectedFfbDevname.value = ""
    return
  }
  if (!list.some(d => d.devname === selectedFfbDevname.value)) {
    selectedFfbDevname.value = list[0].devname
  }
}

async function refreshFfb() {
  if (ffbRefreshing.value) return
  ffbRefreshing.value = true
  try {
    const snap = await nohesiOs.getFfbSnapshot()
    applyFfbSnapshot(snap)
    if (ffbDevices.value.length > 0) {
      flashStatus(`Volante detetado: ${activeFfbDevice.value?.name || ffbDevices.value[0].devname}`)
    } else {
      flashStatus("Nenhum volante detetado. Verifica a ligação USB.", "warn")
    }
  } catch (err) {
    flashStatus("Erro ao detetar dispositivos de volante.", "error")
  } finally {
    ffbRefreshing.value = false
  }
}

async function patchFfb(patch, label) {
  const dev = activeFfbDevice.value
  if (!dev) return
  const payload = { ...patch, control: dev.control }
  try {
    const res = await nohesiOs.setFfbConfig(dev.devname, payload)
    if (res && res.ok !== false) {
      if (res.ffb) applyFfbSnapshot(res.ffb)
      flashStatus(label || "Force Feedback atualizado", "info")
    } else {
      flashStatus(res?.error || "Não foi possível guardar o Force Feedback.", "error")
      await refreshFfb()
    }
  } catch (err) {
    flashStatus(err?.message || "Falha ao aplicar Force Feedback.", "error")
    await refreshFfb()
  }
}

async function toggleFfbField(field, label) {
  const dev = activeFfbDevice.value
  if (!dev) return
  const next = !dev[field]
  dev[field] = next
  await patchFfb({ [field]: next }, `${label}: ${next ? "Ligado" : "Desligado"}`)
}

function onFfbSliderInput(field, event, isInt) {
  const dev = activeFfbDevice.value
  if (!dev) return
  const raw = parseFloat(event?.target?.value)
  if (!Number.isFinite(raw)) return
  dev[field] = isInt ? Math.round(raw) : raw
}

async function onFfbSliderCommit(field, event, isInt, label) {
  const raw = parseFloat(event?.target?.value)
  if (!Number.isFinite(raw)) return
  const val = isInt ? Math.round(raw) : raw
  const suffix =
    field === "gforceCoef" || field === "softlockForce"
      ? `${Math.round(val * 100)}%`
      : String(val)
  await patchFfb({ [field]: val }, `${label}: ${suffix}`)
}

async function restoreGraphics() {
  try {
    const res = await nohesiMain.restoreOriginalGraphics()
    if (res === false || res?.ok === false) {
      flashStatus(res?.error || "Sem backup gráfico para restaurar.", "error")
      return
    }
    flashStatus("Gráficos originais restaurados!")
    loadOptions()
  } catch (err) {
    flashStatus("Não foi possível restaurar os gráficos originais.", "error")
  }
}

async function resetAudioEngine() {
  if (resettingAudio.value) return
  resettingAudio.value = true
  try {
    resetSharedAudio()
    const res = await nohesiOs.resetAudioEngine()
    if (res === false || res?.ok === false) {
      flashStatus(res?.error || "WebAudio reiniciado, mas o motor FMOD reportou erro.", "warn")
      return
    }
    flashStatus(res?.message || "Som do jogo reiniciado com sucesso!", "info")
  } catch (err) {
    flashStatus("WebAudio reiniciado. Não foi possível contactar o motor FMOD.", "warn")
  } finally {
    resettingAudio.value = false
  }
}

async function openVanillaOptions() {
  setCEFTyping(false)
  try {
    await nohesiOs.openVanillaOptions()
  } catch (err) {
    // ignore
  }
}

async function openBeamMP(target) {
  setCEFTyping(false)
  try {
    await nohesiOs.openBeamMPMenu(target)
  } catch (err) {
    flashStatus("Menu BeamMP indisponível.", "error")
  }
}

async function goBack() {
  setCEFTyping(false)
  try {
    await nohesiOs.closeOptions()
  } catch (err) {
    // ignore
  }
}

function onKeyDown(event) {
  if (event.key !== "Escape") return
  event.preventDefault()
  if (resMenuOpen.value) {
    resMenuOpen.value = false
    return
  }
  const target = event.target
  const tag = String(target?.tagName || "").toUpperCase()
  const isTypingTarget =
    searchFocused.value ||
    target === searchInputRef.value ||
    (tag === "INPUT" && target?.type !== "range") ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    !!target?.isContentEditable
  if (isTypingTarget) {
    if (searchQuery.value.length > 0) {
      clearSearch()
    } else {
      target?.blur?.()
      searchInputRef.value?.blur?.()
      searchFocused.value = false
      setCEFTyping(false)
    }
    return
  }
  if (searchQuery.value.length > 0) {
    clearSearch()
    return
  }
  goBack()
}

onMounted(() => {
  window.addEventListener("keydown", onKeyDown)
  loadOptions()
})

onUnmounted(() => {
  window.removeEventListener("keydown", onKeyDown)
  if (statusTimer) clearTimeout(statusTimer)
  setCEFTyping(false)
})
</script>

<style scoped>
.nho-root {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(9, 11, 14, 0.78);
  color: #f4f6f8;
  font-family: "Inter", "Segoe UI", Roboto, Arial, sans-serif;
  user-select: none;
  pointer-events: all;
}

.nho-root.is-menu-bg {
  background: #090b0e;
}

.nho-root :deep(*::-webkit-scrollbar) {
  width: 5px;
  height: 5px;
}

.nho-root :deep(*::-webkit-scrollbar-track) {
  background: rgba(255, 255, 255, 0.03);
  border-radius: 999px;
}

.nho-root :deep(*::-webkit-scrollbar-thumb) {
  background: rgba(148, 163, 184, 0.28);
  border-radius: 999px;
}

.nho-root :deep(*::-webkit-scrollbar-thumb:hover) {
  background: rgba(225, 29, 72, 0.65);
}

.nho-bg-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.nho-bg-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.42;
}

.nho-bg-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(9, 11, 14, 0.65) 0%, rgba(9, 11, 14, 0.92) 100%);
}

.nho-shell {
  position: relative;
  z-index: 2;
  width: min(1100px, 92vw);
  height: min(760px, 86vh);
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0c0f14;
  overflow: hidden;
  animation: nho-shell-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes nho-shell-in {
  from {
    opacity: 0;
    transform: scale(0.985) translate3d(0, 6px, 0);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* ==================== Header ==================== */
.nho-header {
  height: 56px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: #090b0e;
  flex-shrink: 0;
}

.nho-header-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.nho-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.nho-brand-bar {
  width: 3px;
  height: 20px;
  border-radius: 2px;
  background: #e11d48;
}

.nho-brand-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: #ffffff;
}

.nho-brand-sub {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: #94a3b8;
  padding-left: 6px;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
}

.nho-sep {
  width: 1px;
  height: 22px;
  background: rgba(255, 255, 255, 0.09);
}

.nho-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
}

.nho-tab {
  height: 34px;
  padding: 0 13px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #94a3b8;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: color 130ms ease, background-color 130ms ease, border-color 130ms ease, transform 100ms ease;
}

.nho-tab:hover {
  color: #f4f6f8;
  background: rgba(255, 255, 255, 0.04);
}

.nho-tab:active {
  transform: scale(0.97);
}

.nho-tab.is-active {
  color: #ffffff;
  background: #141821;
  border-color: rgba(255, 255, 255, 0.12);
}

.nho-close-btn {
  height: 34px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 6px;
  background: #141821;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 130ms ease, border-color 130ms ease, color 130ms ease, transform 100ms ease;
}

.nho-close-btn:hover {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nho-close-btn:active {
  transform: scale(0.97);
}

.nho-close-btn kbd {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
  padding: 2px 5px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.1);
}

.nho-close-btn:hover kbd {
  background: rgba(9, 11, 14, 0.14);
}

/* ==================== Instant Search Bar ==================== */
.nho-search-strip {
  padding: 12px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  background: #0a0d12;
  flex-shrink: 0;
}

.nho-search-inner {
  max-width: 920px;
  margin: 0 auto;
}

.nho-search-box {
  height: 38px;
  padding: 0 10px 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: #10141c;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: border-color 120ms ease, background-color 120ms ease;
}

.nho-search-box.is-focused {
  border-color: rgba(225, 29, 72, 0.65);
  background: #121722;
}

.nho-search-icon {
  width: 15px;
  height: 15px;
  color: #64748b;
  flex-shrink: 0;
}

.nho-search-box.is-focused .nho-search-icon {
  color: #e11d48;
}

.nho-search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: #ffffff;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  user-select: text;
}

.nho-search-input::placeholder {
  color: #64748b;
}

.nho-search-count {
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
  white-space: nowrap;
  flex-shrink: 0;
}

.nho-search-clear {
  height: 24px;
  padding: 0 9px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #171d28;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 130ms ease, color 130ms ease, transform 100ms ease;
}

.nho-search-clear:hover {
  border-color: rgba(255, 255, 255, 0.35);
  color: #ffffff;
}

.nho-search-clear:active {
  transform: scale(0.96);
}

/* ==================== Stage & Clean 1-Column Layout ==================== */
.nho-stage {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px 28px;
}

/* GPU Category Switch Transition */
.opt-fade-enter-active {
  transition: opacity 140ms cubic-bezier(0.22, 1, 0.36, 1), transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
}

.opt-fade-leave-active {
  transition: opacity 100ms ease-in, transform 100ms ease-in;
}

.opt-fade-enter-from {
  opacity: 0;
  transform: translate3d(0, 6px, 0);
}

.opt-fade-leave-to {
  opacity: 0;
  transform: translate3d(0, -4px, 0);
}

.nho-stage::-webkit-scrollbar {
  width: 6px;
}

.nho-stage::-webkit-scrollbar-track {
  background: transparent;
}

.nho-stage::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12);
  border-radius: 999px;
}

.nho-content-col {
  max-width: 920px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.nho-empty {
  padding: 48px;
  text-align: center;
  color: #94a3b8;
  font-size: 13px;
}

.nho-empty-search {
  max-width: 480px;
  margin: 48px auto;
  padding: 28px 24px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #10141c;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.nho-empty-title {
  margin: 0;
  font-size: 13.5px;
  color: #cbd5e1;
}

.nho-empty-sub {
  margin: 0 0 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #64748b;
}

.nho-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.nho-search-cat-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #94a3b8;
  padding: 2px 2px 0;
}

.nho-search-cat-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #e11d48;
}

/* ==================== Clean Grouped Surface ==================== */
.nho-group {
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #10141c;
  display: flex;
  flex-direction: column;
  overflow: visible;
}

.nho-group-head {
  padding: 13px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.nho-group-head h3 {
  margin: 3px 0 0;
  font-size: 14px;
  font-weight: 600;
  color: #ffffff;
}

.nho-kicker {
  display: block;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: #64748b;
}

.nho-group-body {
  display: flex;
  flex-direction: column;
}

/* ==================== Structured Setting Rows ==================== */
.nho-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 13px 16px;
  min-height: 54px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  transition: background-color 130ms ease;
}

.nho-row:hover {
  background-color: rgba(255, 255, 255, 0.024);
}

.nho-group-body > .nho-row:first-child {
  border-top: 0;
}

.nho-row-compact {
  min-height: 44px;
  padding: 10px 16px;
}

.nho-row-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nho-row-copy strong {
  font-size: 13px;
  font-weight: 600;
  color: #f4f6f8;
  line-height: 1.3;
}

.nho-row-copy span {
  font-size: 11.5px;
  color: #8292a8;
  line-height: 1.35;
}

.nho-row-control {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.nho-row-actions {
  gap: 8px;
}

.nho-group-footer {
  padding: 12px 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  background: #0d1017;
  border-radius: 0 0 8px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.nho-group-footer-hint {
  font-size: 11.5px;
  color: #64748b;
}

/* ==================== Collapsible Advanced Disclosure ==================== */
.nho-adv-group {
  background: #0e1219;
}

.nho-adv-toggle {
  width: 100%;
  padding: 13px 16px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #f4f6f8;
  font-family: inherit;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  cursor: pointer;
  transition: background-color 120ms ease;
}

.nho-adv-toggle:hover {
  background: rgba(255, 255, 255, 0.025);
}

.nho-adv-toggle-left {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.nho-adv-title-line {
  display: flex;
  align-items: center;
  gap: 9px;
}

.nho-adv-title-line strong {
  font-size: 13.5px;
  font-weight: 600;
  color: #ffffff;
}

.nho-adv-pill {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 4px;
  background: #171d28;
  border: 1px solid rgba(255, 255, 255, 0.09);
  color: #94a3b8;
}

.nho-adv-toggle-left > span {
  font-size: 11.5px;
  color: #8292a8;
}

.nho-adv-toggle-right {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 600;
  color: #cbd5e1;
  flex-shrink: 0;
}

.nho-adv-chevron {
  display: inline-block;
  font-size: 12px;
  color: #94a3b8;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms ease;
}

.nho-adv-chevron.is-open {
  transform: rotate(180deg);
  color: #e11d48;
}

.nho-adv-body {
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.nho-adv-reveal-enter-active {
  transition: opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nho-adv-reveal-leave-active {
  transition: opacity 110ms ease-in, transform 110ms ease-in;
}

.nho-adv-reveal-enter-from,
.nho-adv-reveal-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0);
}

.nho-adv-search-head {
  background: #0d1017;
  border-radius: 8px 8px 0 0;
}

/* ==================== Compact Controls ==================== */
.nho-seg {
  display: flex;
  gap: 4px;
  background: #090b0e;
  padding: 3px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.nho-seg-sm {
  min-width: 220px;
}

.nho-seg-md {
  min-width: 300px;
}

.nho-seg-lg {
  min-width: 340px;
}

.nho-seg-btn {
  flex: 1;
  min-width: 0;
  height: 29px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #94a3b8;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background-color 130ms ease, color 130ms ease, transform 100ms ease;
}

.nho-seg-btn:hover {
  color: #f4f6f8;
}

.nho-seg-btn:active {
  transform: scale(0.97);
}

.nho-seg-btn.is-active {
  background: #ffffff;
  color: #090b0e;
}

.nho-pill-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  max-width: 440px;
}

.nho-pill {
  height: 28px;
  padding: 0 10px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #090b0e;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 130ms ease, background-color 130ms ease, color 130ms ease, transform 100ms ease;
}

.nho-pill:hover {
  border-color: rgba(255, 255, 255, 0.3);
  color: #ffffff;
}

.nho-pill:active {
  transform: scale(0.96);
}

.nho-pill.is-active {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nho-dropdown-wrap {
  position: relative;
  width: 240px;
}

.nho-dropdown-trigger {
  width: 100%;
  height: 34px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #090b0e;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.nho-dropdown-trigger.is-open {
  border-color: rgba(255, 255, 255, 0.45);
}

.nho-caret {
  display: inline-block;
  color: #94a3b8;
  transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), color 130ms ease;
}

.nho-caret.is-open {
  transform: rotate(180deg);
  color: #ffffff;
}

.nho-dropdown-menu {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  max-height: 220px;
  overflow-y: auto;
  padding: 4px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #090b0e;
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 40;
}

.nho-drop-fade-enter-active {
  transition: opacity 130ms cubic-bezier(0.22, 1, 0.36, 1), transform 130ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nho-drop-fade-leave-active {
  transition: opacity 100ms ease-in, transform 100ms ease-in;
}

.nho-drop-fade-enter-from,
.nho-drop-fade-leave-to {
  opacity: 0;
  transform: translate3d(0, -5px, 0) scale(0.98);
}

.nho-dropdown-opt {
  height: 30px;
  padding: 0 10px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.nho-dropdown-opt:hover {
  background: #141821;
  color: #ffffff;
}

.nho-dropdown-opt.is-active {
  background: #ffffff;
  color: #090b0e;
  font-weight: 700;
}

.nho-switch {
  width: 40px;
  height: 22px;
  padding: 2px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141821;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.nho-switch.is-on {
  background: #e11d48;
  border-color: #e11d48;
}

.nho-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  transform: translate3d(0, 0, 0);
  transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nho-switch.is-on .nho-switch-thumb {
  transform: translate3d(18px, 0, 0);
}

.nho-slider-ctrl {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 270px;
}

.nho-range {
  flex: 1;
  min-width: 0;
  accent-color: #e11d48;
  cursor: pointer;
}

.nho-val {
  width: 44px;
  text-align: right;
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
  flex-shrink: 0;
}

.nho-primary-btn {
  height: 36px;
  padding: 0 16px;
  border: 0;
  border-radius: 6px;
  background: #ffffff;
  color: #090b0e;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 130ms ease, opacity 130ms ease, transform 100ms ease;
}

.nho-primary-btn:hover:not(:disabled) {
  background: #e2e8f0;
}

.nho-primary-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.nho-primary-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nho-ghost-btn {
  height: 36px;
  padding: 0 14px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141821;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 130ms ease, background-color 130ms ease, transform 100ms ease;
}

.nho-ghost-btn:hover {
  border-color: rgba(255, 255, 255, 0.4);
  background: #1a202c;
}

.nho-ghost-btn:active {
  transform: scale(0.97);
}

.nho-kbd-group {
  gap: 6px;
}

.nho-kbd {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 9px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141821;
  color: #ffffff;
}

.nho-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 5px;
  background: #090b0e;
  border: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 11.5px;
  font-weight: 600;
  color: #cbd5e1;
}

.nho-status-badge.is-on {
  border-color: rgba(34, 197, 94, 0.35);
  color: #ffffff;
}

.nho-dot {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #64748b;
  flex-shrink: 0;
}

.nho-dot.is-on {
  background: #22c55e;
}

.nho-vulkan-bar {
  padding: 0 16px 14px;
}

.nho-vulkan-note {
  padding: 9px 12px;
  border-radius: 6px;
  background: rgba(225, 29, 72, 0.1);
  border: 1px solid rgba(225, 29, 72, 0.35);
  border-left: 2px solid #e11d48;
  font-size: 11.5px;
  line-height: 1.45;
  color: #fda4af;
}

.nho-white {
  color: #ffffff;
}

.nho-num {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-variant-numeric: tabular-nums;
}

/* ==================== Footer ==================== */
.nho-footer {
  height: 52px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: #090b0e;
  flex-shrink: 0;
}

.nho-toast {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  color: #ffffff;
}

.nho-toast-fade-enter-active {
  transition: opacity 140ms cubic-bezier(0.22, 1, 0.36, 1), transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nho-toast-fade-leave-active {
  transition: opacity 90ms ease-in, transform 90ms ease-in;
}

.nho-toast-fade-enter-from {
  opacity: 0;
  transform: translate3d(0, 4px, 0);
}

.nho-toast-fade-leave-to {
  opacity: 0;
  transform: translate3d(0, -3px, 0);
}

.nho-toast.is-error {
  color: #fda4af;
  padding: 4px 10px;
  border-radius: 5px;
  background: rgba(225, 29, 72, 0.14);
  border: 1px solid rgba(225, 29, 72, 0.45);
}

.nho-toast.is-warn {
  color: #fcd34d;
  padding: 4px 10px;
  border-radius: 5px;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.4);
}

.nho-hint {
  font-size: 11.5px;
  color: #64748b;
}

.nho-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nho-foot-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #141821;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 130ms ease, background-color 130ms ease, color 130ms ease, transform 100ms ease;
}

.nho-foot-btn:hover {
  border-color: rgba(255, 255, 255, 0.35);
  color: #ffffff;
}

.nho-foot-btn:active {
  transform: scale(0.97);
}

.nho-foot-btn.is-strong {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nho-foot-btn.is-strong:hover {
  background: #e2e8f0;
}

.nho-gp-bumper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  white-space: nowrap;
  flex-shrink: 0;
}

.nho-gp-bar {
  height: 28px;
  flex-shrink: 0;
  background: #07090c;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 11px;
  color: #94a3b8;
}

.nho-gp-device {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: #f4f6f8;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.nho-gp-device-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #e11d48;
}

.nho-gp-hints {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.nho-gp-hints kbd {
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.07);
  color: #f4f6f8;
  margin-right: 3px;
}

.nho-dot-sep {
  color: #334155;
}

.nho-shell :deep(.nh-gp-focus) {
  outline: 2px solid #e11d48;
  outline-offset: 2px;
  border-color: rgba(255, 255, 255, 0.72) !important;
}
</style>
