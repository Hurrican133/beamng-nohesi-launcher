<template>
  <div class="nh-scrim" @click.self="closeHub">
    <div class="nh-shell" role="dialog" aria-label="NoHesi OS">
      <!-- Minimalist Header (56px) -->
      <header class="nh-header">
        <div class="nh-header-left">
          <div class="nh-brand">
            <span class="nh-brand-bar" aria-hidden="true" />
            <span class="nh-brand-wordmark">NOHESI</span>
          </div>

          <span class="nh-header-sep" aria-hidden="true" />

          <nav class="nh-tabs" aria-label="Navegação NoHesi OS">
            <button
              v-for="tab in TABS"
              :key="tab.id"
              type="button"
              class="nh-tab-btn"
              :class="{ 'is-active': activeTab === tab.id }"
              @click="selectTab(tab.id)"
            >
              <span>{{ tab.label }}</span>
            </button>
          </nav>
        </div>

        <div class="nh-header-right">
          <button type="button" class="nh-resume-btn" @click="closeHub">
            <span>Retomar</span>
            <kbd>ESC</kbd>
          </button>
        </div>
      </header>

      <!-- Main Body Stage -->
      <main class="nh-stage">
        <!-- TAB 1: GARAGEM -->
        <section v-if="activeTab === 'garage'" class="nh-panel nh-garage-panel">
          <!-- VIEW A: CAR MODELS CATALOG -->
          <template v-if="!selectedCar">
            <!-- Single Aligned Top Toolbar -->
            <div class="nh-garage-toolbar">
              <div class="nh-search-wrap">
                <svg
                  class="nh-search-icon"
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
                  v-model="garageSearch"
                  type="text"
                  placeholder="Pesquisar modelo ou marca..."
                  autocomplete="off"
                  spellcheck="false"
                  @focus="setCEFTyping(true)"
                  @blur="setCEFTyping(false)"
                />
                <button
                  v-if="garageSearch"
                  type="button"
                  class="nh-search-clear"
                  aria-label="Limpar pesquisa"
                  @click="garageSearch = ''"
                >
                  ×
                </button>
              </div>

              <div class="nh-filter-group" role="tablist" aria-label="Filtros da garagem">
                <button
                  v-for="cat in GARAGE_CATEGORIES"
                  :key="cat.id"
                  type="button"
                  class="nh-filter-pill"
                  :class="{ 'is-active': garageCategory === cat.id }"
                  @click="setGarageCategory(cat.id)"
                >
                  {{ cat.label }}
                </button>
              </div>

              <button
                type="button"
                class="nh-refresh-btn"
                :disabled="loadingVehicles"
                title="Atualizar lista de veículos"
                @click="loadVehicles(true)"
              >
                {{ loadingVehicles ? "A atualizar..." : "Atualizar" }}
              </button>
            </div>

            <!-- Full-Width 4-Column Car Grid -->
            <div class="nh-garage-scroll">
              <div v-if="loadingVehicles && vehicles.length === 0" class="nh-empty-box">
                A carregar catálogo de veículos...
              </div>

              <div v-else-if="filteredVehicles.length === 0" class="nh-empty-box">
                <template v-if="garageCategory === 'mods' && !garageSearch.trim()">
                  Nenhum mod de carro instalado ainda. No Launcher NoHesi, clica em 'Instalar Japan Pack' (ecrã inicial ou Definições → Mapas &amp; Carro) e reinicia o jogo/sala.
                </template>
                <template v-else>
                  Nenhum veículo encontrado para este filtro.
                </template>
              </div>

              <template v-else>
                <div class="nh-car-grid">
                  <button
                    v-for="car in displayedVehicles"
                    :key="car.key"
                    type="button"
                    class="nh-car-card"
                    @click="openCarConfigs(car)"
                  >
                    <div class="nh-car-thumb">
                      <img
                        :src="car.preview || FALLBACK_IMG"
                        :alt="car.name"
                        loading="lazy"
                        decoding="async"
                        @error="onImgError"
                      />
                    </div>
                    <div class="nh-car-meta">
                      <span class="nh-car-brand">
                        {{ car.brand || "BeamNG" }}{{ car.isMod ? " · Mod" : "" }}
                      </span>
                      <strong class="nh-car-name">{{ car.name }}</strong>
                    </div>
                  </button>
                </div>

                <div v-if="remainingVehiclesCount > 0" class="nh-load-more-wrap">
                  <button type="button" class="nh-load-more-btn" @click="showMoreVehicles">
                    Mostrar mais veículos (+{{ remainingVehiclesCount }})
                  </button>
                </div>
              </template>
            </div>
          </template>

          <!-- VIEW B: DEDICATED MODEL VARIANTS SHOWROOM (FULL-WIDTH) -->
          <template v-else>
            <!-- Compact Showroom Header Bar -->
            <div class="nh-showroom-bar">
              <div class="nh-showroom-left">
                <button
                  type="button"
                  class="nh-back-btn"
                  title="Voltar ao catálogo de modelos (Backspace)"
                  @click="closeCarDrawer"
                >
                  <span aria-hidden="true">←</span>
                  <span>Voltar</span>
                </button>

                <span class="nh-showroom-sep" aria-hidden="true" />

                <div class="nh-showroom-identity">
                  <span class="nh-showroom-brand">
                    {{ selectedCar.brand || "Veículo" }}{{ selectedCar.isMod ? " · Mod" : "" }}
                  </span>
                  <h2 class="nh-showroom-name" :title="selectedCar.name">
                    {{ selectedCar.name }}
                  </h2>
                </div>

                <span
                  class="nh-variant-count nh-num"
                  title="Variantes visíveis / total"
                >
                  {{ loadingConfigs ? "..." : `${filteredConfigs.length} / ${carConfigs.length}` }}
                </span>
              </div>

              <div class="nh-search-wrap nh-variant-search">
                <svg
                  class="nh-search-icon"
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
                  v-model="variantSearch"
                  type="text"
                  placeholder="Pesquisar variante (ex: Drift, Race, GT, Manual)..."
                  autocomplete="off"
                  spellcheck="false"
                  @focus="setCEFTyping(true)"
                  @blur="setCEFTyping(false)"
                />
                <button
                  v-if="variantSearch"
                  type="button"
                  class="nh-search-clear"
                  aria-label="Limpar pesquisa de variantes"
                  @click="variantSearch = ''"
                >
                  ×
                </button>
              </div>

              <button
                type="button"
                class="nh-primary-btn nh-showroom-cta"
                :disabled="spawningVehicle"
                @click="spawnVehicle(selectedCar.key, selectedCar.defaultPc || '')"
              >
                {{ spawningVehicle ? "A carregar..." : "Conduzir Padrão" }}
              </button>
            </div>

            <!-- Full-Width Large Variant Grid -->
            <div class="nh-variant-scroll">
              <div v-if="loadingConfigs" class="nh-empty-box">
                A carregar variantes de {{ selectedCar.name }}...
              </div>

              <div v-else-if="carConfigs.length === 0" class="nh-empty-box">
                Sem variantes adicionais. Usa "Conduzir Padrão" acima para entrar na estrada.
              </div>

              <div v-else-if="filteredConfigs.length === 0" class="nh-empty-box">
                Nenhuma variante encontrada para "{{ variantSearch.trim() }}".
              </div>

              <template v-else>
                <div class="nh-variant-grid">
                  <button
                    v-for="item in displayedConfigItems"
                    :key="item.cfg.key"
                    type="button"
                    class="nh-variant-card"
                    :disabled="spawningVehicle"
                    @click="spawnVehicle(selectedCar.key, item.cfg.key)"
                  >
                    <div class="nh-variant-thumb">
                      <img
                        :src="item.cfg.preview || selectedCar.preview || FALLBACK_IMG"
                        :alt="item.cfg.name"
                        loading="lazy"
                        decoding="async"
                        @error="onImgError"
                      />

                      <div
                        v-if="item.cfg.isDefault || item.isCustom || item.isPolice"
                        class="nh-variant-badges"
                        aria-hidden="true"
                      >
                        <span v-if="item.cfg.isDefault" class="nh-vbadge is-default">PADRÃO</span>
                        <span v-if="item.isCustom" class="nh-vbadge is-custom">CUSTOM</span>
                        <span v-if="item.isPolice" class="nh-vbadge is-police">POLÍCIA</span>
                      </div>

                      <span class="nh-variant-hover-pill" aria-hidden="true">Conduzir</span>
                    </div>

                    <div class="nh-variant-meta">
                      <strong class="nh-variant-name" :title="item.cfg.name">
                        {{ item.cfg.name }}
                      </strong>
                      <span
                        v-if="item.specs"
                        class="nh-variant-specs nh-num"
                        :title="item.specs"
                      >
                        {{ item.specs }}
                      </span>
                    </div>
                  </button>
                </div>

                <div v-if="remainingConfigsCount > 0" class="nh-load-more-wrap">
                  <button type="button" class="nh-load-more-btn" @click="showMoreConfigs">
                    Mostrar mais variantes (+{{ remainingConfigsCount }})
                  </button>
                </div>
              </template>
            </div>
          </template>

          <!-- Slim Bottom Quick Action Bar -->
          <div class="nh-garage-dock">
            <div class="nh-dock-group">
              <button type="button" class="nh-dock-btn" @click="repairInPlace">
                Reparar
              </button>
              <button type="button" class="nh-dock-btn" @click="recoverToRoad">
                Voltar à Estrada
              </button>
              <button type="button" class="nh-dock-btn" @click="respawnStarterCar">
                Carro da Sala
              </button>
            </div>

            <span class="nh-dock-divider" aria-hidden="true" />

            <div class="nh-dock-group nh-dock-right">
              <div class="nh-lights-control">
                <span class="nh-dock-label">Faróis</span>
                <div class="nh-seg-group">
                  <button
                    type="button"
                    class="nh-seg-btn"
                    :class="{ 'is-active': lightMode === 0 }"
                    @click="setLights(0)"
                  >
                    Off
                  </button>
                  <button
                    type="button"
                    class="nh-seg-btn"
                    :class="{ 'is-active': lightMode === 1 }"
                    @click="setLights(1)"
                  >
                    Médios
                  </button>
                  <button
                    type="button"
                    class="nh-seg-btn"
                    :class="{ 'is-active': lightMode === 2 }"
                    @click="setLights(2)"
                  >
                    Máximos
                  </button>
                </div>
              </div>

              <button type="button" class="nh-dock-btn" @click="toggleHazards">
                Piscas
              </button>
            </div>
          </div>
        </section>

        <!-- TAB 2: TRÁFEGO -->
        <section v-else-if="activeTab === 'traffic'" class="nh-panel nh-scroll-panel">
          <div class="nh-section-head">
            <span class="nh-kicker">TRÁFEGO DA AUTOESTRADA</span>
            <h2>Presets &amp; Controlo de Fluxo</h2>
            <p>Ajusta a densidade e velocidade do tráfego local. Em Multiplayer, as definições aplicam-se localmente na tua sessão.</p>
          </div>

          <div class="nh-preset-grid">
            <button
              v-for="preset in TRAFFIC_PRESETS"
              :key="preset.id"
              type="button"
              class="nh-preset-card"
              :class="{ 'is-active': nohesi.presetId === preset.id }"
              @click="applyPreset(preset.id, preset.title)"
            >
              <div class="nh-preset-top">
                <span class="nh-preset-tag">{{ preset.tag }}</span>
                <span v-if="nohesi.presetId === preset.id" class="nh-active-pill">ATIVO</span>
              </div>
              <h3>{{ preset.title }}</h3>
              <p>{{ preset.desc }}</p>
              <div class="nh-preset-specs nh-num">
                <span>{{ preset.cars }} carros</span>
                <span>{{ preset.speed }} km/h</span>
              </div>
            </button>
          </div>

          <div class="nh-stepper-grid">
            <div class="nh-surface-card">
              <span class="nh-field-label">QUANTIDADE DE TRÁFEGO</span>
              <div class="nh-stepper-row">
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(-2)">-2</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(-1)">-1</button>
                <div class="nh-step-readout nh-num">
                  <strong>{{ nohesi.configuredTrafficCount }}</strong>
                  <span>ativos: {{ nohesi.trafficCount }}</span>
                </div>
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(1)">+1</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(2)">+2</button>
              </div>
            </div>

            <div class="nh-surface-card">
              <span class="nh-field-label">VELOCIDADE DO TRÁFEGO</span>
              <div class="nh-stepper-row">
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(-20)">-20</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(-10)">-10</button>
                <div class="nh-step-readout nh-num">
                  <strong>{{ nohesi.trafficSpeedKmh }}</strong>
                  <span>km/h</span>
                </div>
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(10)">+10</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(20)">+20</button>
              </div>
            </div>
          </div>

          <div class="nh-surface-card nh-ai-rules-card">
            <div class="nh-ai-rules-head">
              <div class="nh-ai-rules-title-wrap">
                <span class="nh-ai-accent-bar" aria-hidden="true" />
                <div>
                  <span class="nh-kicker">REGRAS &amp; COMPORTAMENTO DA IA</span>
                  <h3>Condução Inteligente da Autoestrada</h3>
                </div>
              </div>
              <span class="nh-ai-style-badge">{{ currentAiStyleLabel }}</span>
            </div>

            <div class="nh-ai-style-block">
              <span class="nh-field-label">PERFIL DE CONDUÇÃO IA</span>
              <div class="nh-ai-seg-grid" role="radiogroup" aria-label="Perfil de Condução IA">
                <button
                  v-for="style in TRAFFIC_AI_STYLES"
                  :key="style.id"
                  type="button"
                  role="radio"
                  :aria-checked="nohesi.trafficAiStyle === style.id"
                  class="nh-ai-seg-btn"
                  :class="{ 'is-active': nohesi.trafficAiStyle === style.id }"
                  @click="setTrafficAiStyle(style)"
                >
                  <span class="nh-ai-seg-title">{{ style.label }}</span>
                  <span class="nh-ai-seg-desc">{{ style.desc }}</span>
                </button>
              </div>
            </div>

            <div class="nh-ai-toggle-grid">
              <button
                type="button"
                role="switch"
                :aria-checked="nohesi.modernTrafficFleet"
                :disabled="updatingFleet"
                class="nh-ai-toggle-card"
                :class="{ 'is-on': nohesi.modernTrafficFleet }"
                @click="toggleModernTrafficFleet"
              >
                <div class="nh-ai-toggle-top">
                  <strong>Frota Moderna</strong>
                  <span class="nh-ai-state-pill" :class="{ 'is-on': nohesi.modernTrafficFleet }">
                    {{ nohesi.modernTrafficFleet ? "ON" : "OFF" }}
                  </span>
                </div>
                <p>Carros modernos de autoestrada (sem clássicos dos anos 60)</p>
              </button>

              <button
                type="button"
                role="switch"
                :aria-checked="nohesi.trafficSignalsAndLights"
                class="nh-ai-toggle-card"
                :class="{ 'is-on': nohesi.trafficSignalsAndLights }"
                @click="toggleTrafficSignalsAndLights"
              >
                <div class="nh-ai-toggle-top">
                  <strong>Piscas &amp; Luzes IA</strong>
                  <span class="nh-ai-state-pill" :class="{ 'is-on': nohesi.trafficSignalsAndLights }">
                    {{ nohesi.trafficSignalsAndLights ? "ON" : "OFF" }}
                  </span>
                </div>
                <p>Piscas, 4 piscas em travagem/acidente e faróis automáticos</p>
              </button>

              <button
                type="button"
                role="switch"
                :aria-checked="nohesi.trafficPoliceEnabled"
                :disabled="updatingPolice"
                class="nh-ai-toggle-card nh-ai-police-card"
                :class="{ 'is-on': nohesi.trafficPoliceEnabled }"
                @click="toggleTrafficPolice"
              >
                <div class="nh-ai-toggle-top">
                  <strong>Polícia IA</strong>
                  <span class="nh-ai-state-pill" :class="{ 'is-on': nohesi.trafficPoliceEnabled }">
                    {{ nohesi.trafficPoliceEnabled ? "ON" : "OFF" }}
                  </span>
                </div>
                <p>Patrulhas modernas e perseguições opcionais</p>
              </button>
            </div>
          </div>

          <div class="nh-action-row">
            <button type="button" class="nh-primary-btn" @click="spawnTraffic">
              Gerar Tráfego
            </button>
            <button type="button" class="nh-danger-btn" @click="clearTraffic">
              Limpar
            </button>
            <button type="button" class="nh-secondary-btn" @click="resetRun">
              Reiniciar Run
            </button>
          </div>
        </section>

        <!-- TAB 3: AMBIENTE -->
        <section v-else-if="activeTab === 'environment'" class="nh-panel nh-scroll-panel">
          <div class="nh-section-head">
            <span class="nh-kicker">ATMOSFERA &amp; ILUMINAÇÃO</span>
            <h2>Ambiente &amp; Relógio</h2>
            <p>Seleciona uma condição atmosférica ou define manualmente a hora do dia na autoestrada.</p>
          </div>

          <div class="nh-env-grid">
            <button
              v-for="preset in ENV_PRESETS"
              :key="preset.id"
              type="button"
              class="nh-env-card"
              :class="['env-' + preset.id, { 'is-active': activeEnvPreset === preset.id }]"
              @click="applyEnvPreset(preset)"
            >
              <div class="nh-env-swatch" aria-hidden="true" />
              <div class="nh-env-body">
                <div class="nh-env-top">
                  <span class="nh-env-clock nh-num">{{ preset.clock }}</span>
                  <span v-if="activeEnvPreset === preset.id" class="nh-active-pill">ATIVO</span>
                </div>
                <h3>{{ preset.title }}</h3>
                <p>{{ preset.desc }}</p>
              </div>
            </button>
          </div>

          <div class="nh-surface-card nh-time-card">
            <div class="nh-time-head">
              <div>
                <span class="nh-field-label">HORA DA AUTOESTRADA (24H)</span>
                <div class="nh-clock-value nh-num">{{ formattedClock }}</div>
              </div>

              <button
                type="button"
                class="nh-toggle-pill"
                :class="{ 'is-on': env.play }"
                @click="toggleTimePlay"
              >
                <span class="nh-toggle-dot" aria-hidden="true" />
                <span>Tempo Dinâmico: {{ env.play ? "Ativo" : "Pausado" }}</span>
              </button>
            </div>

            <input
              v-model.number="env.hour24"
              type="range"
              class="nh-time-slider"
              min="0"
              max="23.95"
              step="0.05"
              aria-label="Hora do dia"
              @input="onTimeSliderInput"
              @change="onTimeSliderCommit"
            />

            <div class="nh-time-marks nh-num">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:59</span>
            </div>
          </div>
        </section>

        <!-- TAB 4: SPAWNS -->
        <section v-else-if="activeTab === 'spawns'" class="nh-panel nh-spawns-panel">
          <div class="nh-section-head">
            <span class="nh-kicker">ZONA DE TELEPORTE</span>
            <h2>Spawns &amp; Pontos de Encontro</h2>
            <p>Teleporta-te instantaneamente para qualquer zona ou guarda a tua posição atual.</p>
          </div>

          <div class="nh-save-spawn-bar">
            <input
              v-model.trim="newSpawnName"
              type="text"
              maxlength="32"
              placeholder="Nome do local (ex: Tatsumi PA, Reta Principal)..."
              autocomplete="off"
              spellcheck="false"
              @focus="setCEFTyping(true)"
              @blur="setCEFTyping(false)"
              @keydown.enter="saveCurrentSpawn"
            />
            <button type="button" class="nh-primary-btn" @click="saveCurrentSpawn">
              Guardar Local
            </button>
          </div>

          <div class="nh-spawn-list">
            <div
              v-for="zone in displaySpawnZones"
              :key="zone.id"
              class="nh-spawn-row"
              :class="{ 'is-active': nohesi.activeSpawnZoneId === zone.id }"
            >
              <div class="nh-spawn-copy">
                <strong>{{ zone.name }}</strong>
                <span>
                  {{ nohesi.activeSpawnZoneId === zone.id ? "Zona ativa da sessão" : `ID: ${zone.id}` }}
                </span>
              </div>
              <button
                type="button"
                class="nh-secondary-btn nh-tp-btn"
                @click="teleportToSpawn(zone.id, zone.name)"
              >
                Teleportar
              </button>
            </div>
          </div>
        </section>

        <!-- TAB 5: SISTEMA -->
        <section v-else-if="activeTab === 'system'" class="nh-panel nh-scroll-panel">
          <div class="nh-system-grid">
            <!-- Left Column: Performance & Hardware + HUD -->
            <div class="nh-system-col">
              <div class="nh-surface-card nh-perf-card">
                <div class="nh-card-head">
                  <div>
                    <span class="nh-kicker">DESEMPENHO &amp; HARDWARE · LOCAL</span>
                    <h3>Otimização &amp; HUD</h3>
                  </div>
                  <div class="nh-fps-readout nh-num" :class="fpsColorClass">
                    <strong>{{ nohesi.perf.fps || "--" }} FPS</strong>
                    <span>{{ nohesi.perf.boostTier > 0 ? `Boost N${nohesi.perf.boostTier}` : resolvedProfileLabel }}</span>
                  </div>
                </div>

                <div class="nh-hw-line">
                  <span class="nh-hw-spec nh-num" :title="hardwareTelemetryLine">
                    {{ hardwareTelemetryLine }}
                  </span>
                  <span
                    v-if="vramFreeLabel"
                    class="nh-hw-vram nh-num"
                    :class="vramStatusClass"
                  >
                    VRAM livre: {{ vramFreeLabel }}
                  </span>
                </div>

                <div class="nh-setting-block">
                  <div class="nh-field-row">
                    <span class="nh-field-label">PERFIL DE PERFORMANCE</span>
                    <span
                      v-if="nohesi.perf.perfProfile === 'auto' && resolvedProfileLabel"
                      class="nh-field-hint nh-num"
                    >
                      Auto → {{ resolvedProfileLabel }}
                    </span>
                  </div>
                  <div class="nh-cap-row" role="radiogroup" aria-label="Perfil de Performance">
                    <button
                      v-for="prof in PERF_PROFILES"
                      :key="prof.id"
                      type="button"
                      role="radio"
                      :aria-checked="nohesi.perf.perfProfile === prof.id"
                      :disabled="updatingPerfProfile"
                      class="nh-cap-btn"
                      :class="{ 'is-active': nohesi.perf.perfProfile === prof.id }"
                      @click="setPerfProfile(prof)"
                    >
                      {{ prof.label }}
                    </button>
                  </div>
                </div>

                <div class="nh-setting-block">
                  <span class="nh-field-label">ALVO FPS</span>
                  <div class="nh-cap-row" role="radiogroup" aria-label="Alvo FPS">
                    <button
                      v-for="fpsOpt in TARGET_FPS_OPTIONS"
                      :key="fpsOpt"
                      type="button"
                      role="radio"
                      :aria-checked="nohesi.perf.targetFps === fpsOpt"
                      :disabled="updatingTargetFps"
                      class="nh-cap-btn nh-num"
                      :class="{ 'is-active': nohesi.perf.targetFps === fpsOpt }"
                      @click="setTargetFps(fpsOpt)"
                    >
                      {{ fpsOpt }} FPS
                    </button>
                  </div>
                </div>

                <div class="nh-setting-row">
                  <div class="nh-setting-copy">
                    <strong>Auto-FPS Adaptativo</strong>
                    <span>Alvo: {{ nohesi.perf.targetFps }} FPS · Escalamento sem stutter</span>
                  </div>
                  <button
                    type="button"
                    class="nh-toggle-pill"
                    :class="{ 'is-on': nohesi.perf.adaptiveFpsEnabled }"
                    @click="toggleAdaptiveFps"
                  >
                    <span class="nh-toggle-dot" aria-hidden="true" />
                    <span>{{ nohesi.perf.adaptiveFpsEnabled ? "Ativo" : "Desligado" }}</span>
                  </button>
                </div>

                <div class="nh-setting-block">
                  <div class="nh-field-row">
                    <span class="nh-field-label">LIMITE LOCAL DE TRÁFEGO</span>
                    <span
                      v-if="nohesi.perf.localMaxTraffic === 0 && nohesi.perf.effectiveTrafficCap > 0"
                      class="nh-field-hint nh-num"
                    >
                      Auto → máx {{ nohesi.perf.effectiveTrafficCap }}
                    </span>
                  </div>
                  <div class="nh-cap-row">
                    <button
                      v-for="cap in TRAFFIC_CAPS"
                      :key="cap.val"
                      type="button"
                      class="nh-cap-btn"
                      :class="{ 'is-active': nohesi.perf.localMaxTraffic === cap.val }"
                      @click="setLocalTrafficCap(cap.val, cap.label)"
                    >
                      {{ cap.label }}
                    </button>
                  </div>
                </div>

                <div class="nh-system-actions">
                  <button type="button" class="nh-primary-btn" @click="applyNoHesiLayout">
                    Reativar HUD NoHesi
                  </button>
                  <button type="button" class="nh-danger-btn" @click="restoreOriginalGraphics">
                    Restaurar Gráficos Originais
                  </button>
                </div>
              </div>
            </div>

            <!-- Right Column: Live Session Stats + Top 5 Leaderboard -->
            <div class="nh-system-col">
              <div class="nh-stats-row">
                <div class="nh-stat-tile">
                  <span>SCORE</span>
                  <strong class="nh-num">{{ formatNumber(nohesi.score) }}</strong>
                </div>
                <div class="nh-stat-tile">
                  <span>MELHOR</span>
                  <strong class="nh-num">{{ formatNumber(nohesi.bestScore) }}</strong>
                </div>
                <div class="nh-stat-tile">
                  <span>COMBO</span>
                  <strong class="nh-num">{{ formatMult(nohesi.multiplier) }}</strong>
                </div>
                <div class="nh-stat-tile">
                  <span>NEAR MISSES</span>
                  <strong class="nh-num">{{ nohesi.nearMisses }}</strong>
                </div>
              </div>

              <div class="nh-surface-card nh-lb-card">
                <div class="nh-lb-head">
                  <div>
                    <span class="nh-kicker">CLASSIFICAÇÃO</span>
                    <h3>Top 5 da Sessão</h3>
                  </div>
                  <span class="nh-lb-count nh-num">{{ nohesi.leaderboard.length }} pilotos</span>
                </div>

                <div v-if="topLeaderboard.length === 0" class="nh-empty-compact">
                  Ainda sem registos no ranking. Acelera acima de {{ nohesi.minScoreSpeedKmh }} km/h.
                </div>

                <table v-else class="nh-lb-table">
                  <thead>
                    <tr>
                      <th class="col-rank">#</th>
                      <th>Piloto</th>
                      <th class="col-num">Melhor</th>
                      <th class="col-num">Combo</th>
                      <th class="col-num">Near-Miss</th>
                      <th class="col-num">Vel.</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(row, idx) in topLeaderboard"
                      :key="`${row.name || idx}-${idx}`"
                      :class="{ 'is-top': idx === 0, 'is-local': !!row.isLocal }"
                    >
                      <td class="col-rank nh-num">{{ idx + 1 }}</td>
                      <td class="col-name">{{ row.name || row.playerName || "Piloto" }}</td>
                      <td class="col-num nh-num">{{ formatNumber(row.bestScore ?? row.score) }}</td>
                      <td class="col-num nh-num">{{ formatMult(row.multiplier) }}</td>
                      <td class="col-num nh-num">{{ row.nearMisses || 0 }}</td>
                      <td class="col-num nh-num">{{ Math.floor(Number(row.speedKmh) || 0) }} km/h</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      </main>

      <!-- Minimalist Footer (44px) -->
      <footer class="nh-footer">
        <div class="nh-footer-status nh-num">
          <span>{{ nohesi.perf.fps || "--" }} FPS</span>
          <span class="nh-dot-sep">·</span>
          <span>Tráfego: {{ nohesi.trafficActive ? nohesi.trafficCount : "OFF" }}</span>
          <span class="nh-dot-sep">·</span>
          <span>{{ currentPresetLabel }}</span>
          <template v-if="nohesi.isMultiplayer">
            <span class="nh-dot-sep">·</span>
            <span>Multiplayer</span>
          </template>
        </div>

        <div class="nh-footer-actions">
          <button type="button" class="nh-foot-btn" @click="openBeamngOptions">
            Opções
          </button>
          <button
            type="button"
            class="nh-foot-btn"
            title="Abrir menu de pausa clássico do BeamNG (Controlos, HUD, Replay, Peças)"
            @click="openVanillaPause"
          >
            Pausa Clássica
          </button>
          <button type="button" class="nh-foot-btn" @click="openMainMenu">
            Menu Principal
          </button>
        </div>
      </footer>

      <!-- Subtle Action Toast -->
      <div v-if="toast.visible" class="nh-toast" :class="'toast-' + toast.kind" role="status">
        {{ toast.text }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useBridge } from "@/bridge"
import { nohesiMain, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

const { events } = useBridge()

const FALLBACK_IMG = "/ui/images/appDefault.png"
const NOHESI_UPDATE_THROTTLE_MS = 400
const INITIAL_VISIBLE_CARS = 20
const VEHICLES_PAGE_STEP = 20
const INITIAL_VISIBLE_CONFIGS = 32
const CONFIGS_PAGE_STEP = 32

const HIGHWAY_FALLBACK_KEYS = new Set([
  "etkc",
  "scintilla",
  "bx",
  "sunburst2",
  "sunburst",
  "bastion",
  "etk800",
  "sbr",
  "bolide",
  "vivace",
  "etki",
  "pessima",
  "midsize",
  "covet",
])

const VEHICLE_CACHE_VERSION = 2

const fallbackVehicleCache = {
  version: VEHICLE_CACHE_VERSION,
  loaded: false,
  vehicles: [],
  configs: Object.create(null),
}

function getVehicleCache() {
  if (typeof window !== "undefined") {
    const existing = window.__nohesiVehicleCacheV2
    if (
      !existing ||
      typeof existing !== "object" ||
      existing.version !== VEHICLE_CACHE_VERSION
    ) {
      window.__nohesiVehicleCacheV2 = {
        version: VEHICLE_CACHE_VERSION,
        loaded: false,
        vehicles: [],
        configs: Object.create(null),
      }
    }
    if (
      !window.__nohesiVehicleCacheV2.configs ||
      typeof window.__nohesiVehicleCacheV2.configs !== "object"
    ) {
      window.__nohesiVehicleCacheV2.configs = Object.create(null)
    }
    return window.__nohesiVehicleCacheV2
  }
  return fallbackVehicleCache
}

const TABS = [
  { id: "garage", label: "Garagem" },
  { id: "traffic", label: "Tráfego" },
  { id: "environment", label: "Ambiente" },
  { id: "spawns", label: "Spawns" },
  { id: "system", label: "Sistema" },
]

const GARAGE_CATEGORIES = [
  { id: "highway", label: "Autoestrada" },
  { id: "sport", label: "Desportivos" },
  { id: "jdm", label: "JDM" },
  { id: "mods", label: "Mods" },
  { id: "all", label: "Todos" },
]

const TRAFFIC_PRESETS = [
  {
    id: "chill_cruise",
    title: "Chill Cruise",
    tag: "FLUIDO",
    cars: 8,
    speed: 90,
    aiStyle: "realistic",
    desc: "Tráfego leve para condução noturna sem pressão. Batidas não apagam o combo.",
  },
  {
    id: "nohesi_classic",
    title: "NoHesi Classic",
    tag: "EQUILIBRADO",
    cars: 12,
    speed: 110,
    aiStyle: "highway_flow",
    desc: "Ritmo clássico de autoestrada para ultrapassagens limpas em velocidade.",
  },
  {
    id: "insane_traffic",
    title: "Insane Traffic",
    tag: "DENSO",
    cars: 18,
    speed: 135,
    aiStyle: "highway_flow",
    desc: "Espaços curtos, velocidades elevadas e margem mínima de erro.",
  },
  {
    id: "wrong_way_chaos",
    title: "Wrong-Way Chaos",
    tag: "EXTREMO",
    cars: 20,
    speed: 150,
    aiStyle: "aggressive",
    desc: "Tráfego agressivo e imprevisível. Máximo risco e intensidade.",
  },
]

const TRAFFIC_AI_STYLES = [
  {
    id: "realistic",
    label: "Realista",
    desc: "Faixas rigorosas, semáforos e limites",
  },
  {
    id: "highway_flow",
    label: "Fluido Autoestrada",
    desc: "Fluxo rápido e previsível na Shutoko",
  },
  {
    id: "aggressive",
    label: "Agressivo",
    desc: "Mais velocidade e trocas de faixa sinalizadas",
  },
]

const ENV_PRESETS = [
  {
    id: "midnight",
    title: "Meia-Noite",
    clock: "00:00",
    hour: 0.0,
    desc: "Autoestrada noturna com foco em faróis e iluminação urbana.",
  },
  {
    id: "sunset",
    title: "Pôr do Sol",
    clock: "18:00",
    hour: 18.0,
    desc: "Luz rasante dourada com reflexos quentes no asfalto.",
  },
  {
    id: "day",
    title: "Dia Claro",
    clock: "12:00",
    hour: 12.0,
    desc: "Céu limpo e visibilidade total para velocidade máxima.",
  },
  {
    id: "rain",
    title: "Chuva",
    clock: "23:30",
    hour: 23.5,
    desc: "Céu carregado com nuvens densas e neblina atmosférica.",
  },
]

const TRAFFIC_CAPS = [
  { val: 0, label: "Auto" },
  { val: 6, label: "6" },
  { val: 8, label: "8" },
  { val: 12, label: "12" },
]

const PERF_PROFILES = [
  { id: "auto", label: "Auto" },
  { id: "quality", label: "Qualidade" },
  { id: "balanced_70", label: "70+ FPS" },
  { id: "ultra_fps", label: "Ultra FPS" },
]

const TARGET_FPS_OPTIONS = [60, 70, 90, 120]

const initialCache = getVehicleCache()

const activeTab = ref("garage")
const lightMode = ref(1)
const newSpawnName = ref("")
const activeEnvPreset = ref("")

// Live NoHesi state
const nohesi = ref({
  active: true,
  score: 0,
  bestScore: 0,
  multiplier: 1.0,
  speedKmh: 0,
  minScoreSpeedKmh: 80,
  nearMisses: 0,
  closeCalls: 0,
  trafficActive: false,
  trafficCount: 0,
  configuredTrafficCount: 12,
  trafficSpeedKmh: 110,
  trafficAiStyle: "highway_flow",
  modernTrafficFleet: true,
  trafficSignalsAndLights: true,
  trafficPoliceEnabled: false,
  presetId: "nohesi_classic",
  activeSpawnZoneId: "default",
  isMultiplayer: false,
  spawnZones: [],
  leaderboard: [],
  perf: {
    fps: 0,
    boostTier: 0,
    perfProfile: "auto",
    resolvedProfile: "balanced_70",
    adaptiveFpsEnabled: true,
    targetFps: 70,
    localMaxTraffic: 0,
    effectiveTrafficCap: 0,
    hasBackup: false,
    hardware: {
      gpuName: "",
      gpuMemoryMB: 0,
      cpuCores: 0,
      ramGB: 0,
      adapterType: "",
      vramAvailableMB: 0,
      recommendedProfile: "",
    },
  },
})

// Environment state
const env = ref({
  hour24: 0,
  play: false,
  time: 0.5,
})

// Garage state (hydrated synchronously from persistent cache when available)
const vehicles = ref(initialCache.loaded ? initialCache.vehicles : [])
const vehiclesLoaded = ref(initialCache.loaded && initialCache.vehicles.length > 0)
const loadingVehicles = ref(false)
const garageSearch = ref("")
const garageCategory = ref("highway")
const visibleCarLimit = ref(INITIAL_VISIBLE_CARS)

const selectedCar = ref(null)
const carConfigs = ref([])
const variantSearch = ref("")
const visibleConfigLimit = ref(INITIAL_VISIBLE_CONFIGS)
const loadingConfigs = ref(false)
const spawningVehicle = ref(false)
const updatingAiStyle = ref(false)
const updatingFleet = ref(false)
const updatingSignals = ref(false)
const updatingPolice = ref(false)
const updatingPerfProfile = ref(false)
const updatingTargetFps = ref(false)

// Toast state
const toast = ref({ visible: false, kind: "info", text: "" })

// Internal timers & throttle state
let toastTimer = null
let timeSliderTimer = null
let noHesiThrottleTimer = null
let lastNoHesiUpdateAt = 0
let pendingNoHesiPayload = null
let latestRawPayload = null
let closingHub = false

function showToast(text, kind = "info") {
  toast.value = { visible: true, kind, text }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value.visible = false
    toastTimer = null
  }, 2400)
}

function formatNumber(num) {
  const n = Math.floor(Number(num) || 0)
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function formatMult(val) {
  const m = Number(val)
  return `x${(Number.isFinite(m) && m >= 1 ? m : 1).toFixed(1)}`
}

const fpsColorClass = computed(() => {
  const fps = Number(nohesi.value.perf.fps) || 0
  if (fps <= 0) return ""
  const target = Math.max(30, Number(nohesi.value.perf.targetFps) || 70)
  if (fps >= Math.min(60, target - 5)) return "fps-good"
  if (fps >= 40) return "fps-mid"
  return "fps-low"
})

const resolvedProfileLabel = computed(() => {
  const resolved = nohesi.value.perf.resolvedProfile || nohesi.value.perf.perfProfile || "auto"
  if (resolved === "quality") return "Qualidade"
  if (resolved === "balanced_70") return "70+ FPS"
  if (resolved === "ultra_fps") return "Ultra FPS"
  return "Base"
})

function formatAdapterShort(raw) {
  const s = String(raw || "").trim()
  if (!s) return ""
  const low = s.toLowerCase()
  if (low.includes("d3d12") || low.includes("direct3d12") || low.includes("dx12")) return "D3D12"
  if (low.includes("d3d11") || low.includes("direct3d11") || low.includes("dx11")) return "D3D11"
  if (low.includes("vk") || low.includes("vulkan")) return "Vulkan"
  return s
}

const hardwareTelemetryLine = computed(() => {
  const hw = nohesi.value.perf.hardware || {}
  const parts = []
  if (hw.gpuName) {
    parts.push(hw.gpuName.replace(/^NVIDIA\s+GeForce\s+/i, "NVIDIA "))
  }
  if (hw.gpuMemoryMB > 0) {
    const gb = hw.gpuMemoryMB >= 1024 ? `${Math.round(hw.gpuMemoryMB / 1024)} GB VRAM` : `${hw.gpuMemoryMB} MB VRAM`
    parts.push(gb)
  }
  if (hw.cpuCores > 0 && hw.ramGB > 0) {
    parts.push(`${hw.cpuCores}C / ${hw.ramGB} GB RAM`)
  } else if (hw.cpuCores > 0) {
    parts.push(`${hw.cpuCores}C CPU`)
  } else if (hw.ramGB > 0) {
    parts.push(`${hw.ramGB} GB RAM`)
  }
  const adapter = formatAdapterShort(hw.adapterType)
  if (adapter) {
    parts.push(adapter)
  }
  return parts.length > 0 ? parts.join(" · ") : "Hardware a detetar..."
})

const vramFreeLabel = computed(() => {
  const avail = Number(nohesi.value.perf.hardware?.vramAvailableMB) || 0
  if (avail <= 0) return ""
  if (avail >= 1024) return `${(avail / 1024).toFixed(1)} GB`
  return `${Math.round(avail)} MB`
})

const vramStatusClass = computed(() => {
  const avail = Number(nohesi.value.perf.hardware?.vramAvailableMB) || 0
  if (avail <= 0) return ""
  if (avail < 450) return "is-low"
  if (avail < 900) return "is-mid"
  return "is-good"
})

const currentPresetLabel = computed(() => {
  const found = TRAFFIC_PRESETS.find(p => p.id === nohesi.value.presetId)
  return found ? found.title : nohesi.value.presetId
})

const currentAiStyleLabel = computed(() => {
  const found = TRAFFIC_AI_STYLES.find(s => s.id === nohesi.value.trafficAiStyle)
  return found ? found.label : "Fluido Autoestrada"
})

const formattedClock = computed(() => {
  const raw = Number(env.value.hour24) || 0
  const wrapped = ((raw % 24) + 24) % 24
  const hh = Math.floor(wrapped)
  const mm = Math.floor((wrapped - hh) * 60)
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
})

const displaySpawnZones = computed(() => {
  const zones = toLuaArray(nohesi.value.spawnZones)
  if (zones.length > 0) return zones
  return [{ id: "default", name: "Spawn Padrão da Autoestrada" }]
})

const topLeaderboard = computed(() => toLuaArray(nohesi.value.leaderboard).slice(0, 5))

function isHighwayCar(car) {
  if (!car) return false
  if (car.isHighwayPick === true || car.isMod === true) return true
  if (car.isHighwayPick === false) return false
  return HIGHWAY_FALLBACK_KEYS.has(String(car.key || "").toLowerCase())
}

const filteredVehicles = computed(() => {
  const q = garageSearch.value.trim().toLowerCase()
  const cat = garageCategory.value
  return vehicles.value.filter(car => {
    if (cat === "highway" && !isHighwayCar(car)) return false
    if (cat === "sport" && String(car.category || "").toLowerCase() !== "sport") return false
    if (cat === "jdm" && String(car.category || "").toLowerCase() !== "jdm") return false
    if (cat === "mods" && !car.isMod) return false

    if (q) {
      const hay = `${car.name || ""} ${car.brand || ""} ${car.key || ""}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

const displayedVehicles = computed(() => filteredVehicles.value.slice(0, visibleCarLimit.value))

const remainingVehiclesCount = computed(() =>
  Math.max(0, filteredVehicles.value.length - displayedVehicles.value.length)
)

function isCustomConfig(cfg) {
  return String(cfg?.configType || "").trim().toLowerCase() === "custom"
}

function isPoliceConfig(cfg) {
  return String(cfg?.configType || "").trim().toLowerCase() === "police"
}

function formatVariantSpecs(cfg) {
  if (!cfg || typeof cfg !== "object") return ""
  const parts = []
  const power = Number(cfg.power)
  if (Number.isFinite(power) && power > 0) {
    parts.push(`${Math.round(power)} cv`)
  }
  const drivetrain = String(cfg.drivetrain || "").trim()
  if (drivetrain) {
    parts.push(drivetrain)
  }
  const transmission = String(cfg.transmission || "").trim()
  if (transmission) {
    parts.push(transmission)
  }
  return parts.join(" · ")
}

const filteredConfigs = computed(() => {
  const q = variantSearch.value.trim().toLowerCase()
  if (!q) return carConfigs.value
  return carConfigs.value.filter(cfg => {
    const powerLabel = Number(cfg?.power) > 0 ? `${Math.round(Number(cfg.power))} cv` : ""
    const hay = `${cfg.name || ""} ${cfg.key || ""} ${cfg.drivetrain || ""} ${cfg.transmission || ""} ${cfg.configType || ""} ${powerLabel}`.toLowerCase()
    return hay.includes(q)
  })
})

const displayedConfigItems = computed(() =>
  filteredConfigs.value.slice(0, visibleConfigLimit.value).map(cfg => ({
    cfg,
    specs: formatVariantSpecs(cfg),
    isCustom: isCustomConfig(cfg),
    isPolice: isPoliceConfig(cfg),
  }))
)

const remainingConfigsCount = computed(() =>
  Math.max(0, filteredConfigs.value.length - displayedConfigItems.value.length)
)

watch(garageSearch, () => {
  visibleCarLimit.value = INITIAL_VISIBLE_CARS
})

watch(variantSearch, () => {
  visibleConfigLimit.value = INITIAL_VISIBLE_CONFIGS
})

function setGarageCategory(catId) {
  garageCategory.value = catId
  visibleCarLimit.value = INITIAL_VISIBLE_CARS
}

function showMoreVehicles() {
  visibleCarLimit.value += VEHICLES_PAGE_STEP
}

function showMoreConfigs() {
  visibleConfigLimit.value += CONFIGS_PAGE_STEP
}

function onImgError(event) {
  const img = event?.currentTarget
  if (!img || img.dataset.fallbackApplied === "1") return
  img.dataset.fallbackApplied = "1"
  img.src = FALLBACK_IMG
}

function applyNoHesiPayload(data, options = {}) {
  if (!data || typeof data !== "object") return

  const state = nohesi.value
  state.active = data.active !== false
  state.score = Math.floor(Number(data.score) || 0)
  state.bestScore = Math.floor(Number(data.bestScore) || 0)
  state.multiplier = Number.isFinite(Number(data.multiplier)) ? Number(data.multiplier) : 1.0
  state.speedKmh = Math.floor(Number(data.speedKmh) || 0)
  state.minScoreSpeedKmh = Math.floor(Number(data.minScoreSpeedKmh) || 80)
  state.nearMisses = Math.floor(Number(data.nearMisses) || 0)
  state.closeCalls = Math.floor(Number(data.closeCalls) || 0)
  state.trafficActive = !!data.trafficActive
  state.trafficCount = Math.floor(Number(data.trafficCount) || 0)
  state.configuredTrafficCount = Math.floor(Number(data.configuredTrafficCount) || 12)
  state.trafficSpeedKmh = Math.floor(Number(data.trafficSpeedKmh) || 110)
  if (!updatingAiStyle.value && typeof data.trafficAiStyle === "string" && data.trafficAiStyle) {
    state.trafficAiStyle = data.trafficAiStyle
  }
  if (!updatingFleet.value && data.modernTrafficFleet !== undefined) {
    state.modernTrafficFleet = data.modernTrafficFleet !== false
  }
  if (!updatingSignals.value && data.trafficSignalsAndLights !== undefined) {
    state.trafficSignalsAndLights = data.trafficSignalsAndLights !== false
  }
  if (!updatingPolice.value && data.trafficPoliceEnabled !== undefined) {
    state.trafficPoliceEnabled = !!data.trafficPoliceEnabled
  }
  state.presetId = data.presetId || "nohesi_classic"
  state.activeSpawnZoneId = data.activeSpawnZoneId || "default"
  state.isMultiplayer = !!data.isMultiplayer

  const forceLists = options.forceLists === true
  if (data.spawnZones !== undefined && (forceLists || activeTab.value === "spawns")) {
    state.spawnZones = toLuaArray(data.spawnZones)
  }
  if (data.leaderboard !== undefined && (forceLists || activeTab.value === "system")) {
    state.leaderboard = toLuaArray(data.leaderboard)
  }

  if (data.perf && typeof data.perf === "object") {
    state.perf.fps = Math.floor(Number(data.perf.fps) || 0)
    state.perf.boostTier = Math.floor(Number(data.perf.boostTier) || 0)
    if (
      !updatingPerfProfile.value &&
      typeof data.perf.perfProfile === "string" &&
      data.perf.perfProfile
    ) {
      state.perf.perfProfile = data.perf.perfProfile
    }
    if (typeof data.perf.resolvedProfile === "string" && data.perf.resolvedProfile) {
      state.perf.resolvedProfile = data.perf.resolvedProfile
    }
    state.perf.adaptiveFpsEnabled = data.perf.adaptiveFpsEnabled !== false
    if (
      !updatingTargetFps.value &&
      Number.isFinite(Number(data.perf.targetFps)) &&
      Number(data.perf.targetFps) > 0
    ) {
      state.perf.targetFps = Math.floor(Number(data.perf.targetFps))
    }
    state.perf.localMaxTraffic = Math.floor(Number(data.perf.localMaxTraffic) || 0)
    state.perf.effectiveTrafficCap = Math.floor(Number(data.perf.effectiveTrafficCap) || 0)
    state.perf.hasBackup = !!data.perf.hasBackup
    if (data.perf.hardware && typeof data.perf.hardware === "object") {
      const hw = data.perf.hardware
      state.perf.hardware = {
        gpuName: typeof hw.gpuName === "string" ? hw.gpuName : "",
        gpuMemoryMB: Math.floor(Number(hw.gpuMemoryMB) || 0),
        cpuCores: Math.floor(Number(hw.cpuCores) || 0),
        ramGB: Math.floor(Number(hw.ramGB) || 0),
        adapterType: typeof hw.adapterType === "string" ? hw.adapterType : "",
        vramAvailableMB: Math.floor(Number(hw.vramAvailableMB) || 0),
        recommendedProfile: typeof hw.recommendedProfile === "string" ? hw.recommendedProfile : "",
      }
    }
  }
}

function onNoHesiUpdate(data) {
  if (!data || typeof data !== "object") return
  latestRawPayload = data

  const now = Date.now()
  const elapsed = now - lastNoHesiUpdateAt
  if (elapsed >= NOHESI_UPDATE_THROTTLE_MS) {
    lastNoHesiUpdateAt = now
    pendingNoHesiPayload = null
    if (noHesiThrottleTimer) {
      clearTimeout(noHesiThrottleTimer)
      noHesiThrottleTimer = null
    }
    applyNoHesiPayload(data)
    return
  }

  pendingNoHesiPayload = data
  if (!noHesiThrottleTimer) {
    noHesiThrottleTimer = setTimeout(() => {
      noHesiThrottleTimer = null
      if (!pendingNoHesiPayload) return
      const payload = pendingNoHesiPayload
      pendingNoHesiPayload = null
      lastNoHesiUpdateAt = Date.now()
      applyNoHesiPayload(payload)
    }, NOHESI_UPDATE_THROTTLE_MS - elapsed)
  }
}

async function selectTab(tabId) {
  setCEFTyping(false)
  activeTab.value = tabId

  if (tabId === "spawns" && latestRawPayload?.spawnZones !== undefined) {
    nohesi.value.spawnZones = toLuaArray(latestRawPayload.spawnZones)
  } else if (tabId === "system" && latestRawPayload?.leaderboard !== undefined) {
    nohesi.value.leaderboard = toLuaArray(latestRawPayload.leaderboard)
  }

  if (tabId === "garage" && !vehiclesLoaded.value) {
    await loadVehicles(false)
  } else if (tabId === "environment") {
    await refreshEnvironment()
  }
}

// Navigation
async function closeHub() {
  if (closingHub) return
  closingHub = true
  setCEFTyping(false)
  try {
    await nohesiOs.closeHub()
  } catch (err) {
    // ignore
  } finally {
    closingHub = false
  }
}

async function openVanillaPause() {
  setCEFTyping(false)
  try {
    await nohesiOs.openVanillaPause()
  } catch (err) {
    showToast("Não foi possível abrir a Pausa Clássica.", "error")
  }
}

async function openMainMenu() {
  setCEFTyping(false)
  try {
    await nohesiOs.openMainMenu()
  } catch (err) {
    // ignore
  }
}

async function openBeamngOptions() {
  setCEFTyping(false)
  try {
    await nohesiOs.openBeamngOptions()
  } catch (err) {
    // ignore
  }
}

// Garage
async function loadVehicles(forceRefresh = false) {
  const cache = getVehicleCache()
  if (!forceRefresh && cache.loaded && cache.vehicles.length > 0) {
    vehicles.value = cache.vehicles
    vehiclesLoaded.value = true
    return
  }

  if (loadingVehicles.value) return
  loadingVehicles.value = true
  try {
    const list = await nohesiOs.getVehicleCatalog(forceRefresh)
    const normalized = toLuaArray(list)
    if (normalized.length > 0) {
      cache.vehicles = normalized
      cache.loaded = true
    }
    if (forceRefresh) {
      cache.configs = Object.create(null)
      closeCarDrawer()
    }
    vehicles.value = normalized
    vehiclesLoaded.value = normalized.length > 0
    if (forceRefresh) {
      showToast(`Garagem atualizada (${normalized.length} veículos).`, "info")
    }
  } catch (err) {
    if (!cache.loaded) {
      vehicles.value = []
    }
    if (forceRefresh) {
      showToast("Não foi possível atualizar a garagem.", "error")
    }
  } finally {
    loadingVehicles.value = false
  }
}

function closeCarDrawer() {
  setCEFTyping(false)
  selectedCar.value = null
  carConfigs.value = []
  variantSearch.value = ""
  visibleConfigLimit.value = INITIAL_VISIBLE_CONFIGS
  loadingConfigs.value = false
}

async function openCarConfigs(car) {
  if (!car) return
  setCEFTyping(false)
  selectedCar.value = car
  variantSearch.value = ""
  visibleConfigLimit.value = INITIAL_VISIBLE_CONFIGS

  const cache = getVehicleCache()
  const cachedConfigs = cache.configs[car.key]
  if (Array.isArray(cachedConfigs)) {
    carConfigs.value = cachedConfigs
    loadingConfigs.value = false
    return
  }

  carConfigs.value = []
  loadingConfigs.value = true
  const targetKey = car.key
  try {
    const list = await nohesiOs.getVehicleConfigs(targetKey)
    const normalized = toLuaArray(list)
    cache.configs[targetKey] = normalized
    if (selectedCar.value?.key === targetKey) {
      carConfigs.value = normalized
    }
  } catch (err) {
    if (selectedCar.value?.key === targetKey) {
      carConfigs.value = []
    }
  } finally {
    if (selectedCar.value?.key === targetKey) {
      loadingConfigs.value = false
    }
  }
}

async function spawnVehicle(modelKey, configKey) {
  if (spawningVehicle.value) return
  spawningVehicle.value = true
  try {
    const res = await nohesiOs.spawnVehicle(modelKey, configKey || "")
    if (res !== false && (!res || res.ok !== false)) {
      await closeHub()
    } else {
      showToast(res?.error || "Não foi possível trocar de veículo.", "error")
    }
  } catch (err) {
    showToast(err?.message || "Não foi possível trocar de veículo.", "error")
  } finally {
    spawningVehicle.value = false
  }
}

// Quick Car Actions
async function respawnStarterCar() {
  try {
    const res = await nohesiMain.respawnStarterCar()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível restaurar o carro da sala.", "error")
      return
    }
    showToast("Carro da sala restaurado.", "success")
  } catch (err) {
    showToast("Não foi possível restaurar o carro da sala.", "error")
  }
}

async function repairInPlace() {
  try {
    const res = await nohesiOs.repairInPlace()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível reparar o veículo.", "error")
      return
    }
    showToast("Veículo reparado.", "success")
  } catch (err) {
    showToast("Não foi possível reparar o veículo.", "error")
  }
}

async function recoverToRoad() {
  try {
    const res = await nohesiOs.recoverToRoad()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível recuperar o veículo.", "error")
      return
    }
    showToast("Recuperado para a estrada.", "info")
  } catch (err) {
    showToast("Não foi possível recuperar o veículo.", "error")
  }
}

async function setLights(mode) {
  const prev = lightMode.value
  lightMode.value = mode
  const labels = ["Faróis desligados", "Médios ligados", "Máximos ligados"]
  try {
    const res = await nohesiOs.setLights(mode)
    if (res === false || res?.ok === false) {
      lightMode.value = prev
      showToast("Não foi possível alterar os faróis.", "error")
      return
    }
    showToast(labels[mode] || "Faróis atualizados.", "info")
  } catch (err) {
    lightMode.value = prev
    showToast("Não foi possível alterar os faróis.", "error")
  }
}

async function toggleHazards() {
  try {
    const res = await nohesiOs.toggleHazards()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível alternar os piscas.", "error")
      return
    }
    showToast("Piscas alternados.", "info")
  } catch (err) {
    showToast("Não foi possível alternar os piscas.", "error")
  }
}

// Traffic
async function applyPreset(presetId, title) {
  const prevPresetId = nohesi.value.presetId
  const prevAiStyle = nohesi.value.trafficAiStyle
  const preset = TRAFFIC_PRESETS.find(p => p.id === presetId)
  nohesi.value.presetId = presetId
  if (preset?.aiStyle) {
    nohesi.value.trafficAiStyle = preset.aiStyle
  }
  try {
    const res = await nohesiMain.applyPreset(presetId)
    if (res === false || res?.ok === false) {
      nohesi.value.presetId = prevPresetId
      nohesi.value.trafficAiStyle = prevAiStyle
      showToast("Não foi possível aplicar o preset.", "error")
      return
    }
    showToast(`Preset aplicado: ${title}`, "success")
  } catch (err) {
    nohesi.value.presetId = prevPresetId
    nohesi.value.trafficAiStyle = prevAiStyle
    showToast("Não foi possível aplicar o preset.", "error")
  }
}

async function setTrafficAiStyle(style) {
  if (!style || updatingAiStyle.value || nohesi.value.trafficAiStyle === style.id) return
  const prev = nohesi.value.trafficAiStyle
  nohesi.value.trafficAiStyle = style.id
  updatingAiStyle.value = true
  try {
    const res = await nohesiMain.setTrafficAiStyle(style.id)
    if (res === false || res?.ok === false) {
      nohesi.value.trafficAiStyle = prev
      showToast("Não foi possível alterar o perfil da IA.", "error")
      return
    }
    showToast(`Perfil IA: ${style.label}`, "success")
  } catch (err) {
    nohesi.value.trafficAiStyle = prev
    showToast("Não foi possível alterar o perfil da IA.", "error")
  } finally {
    updatingAiStyle.value = false
  }
}

async function toggleModernTrafficFleet() {
  if (updatingFleet.value) return
  const prev = nohesi.value.modernTrafficFleet
  const next = !prev
  const wasActive = nohesi.value.trafficActive
  nohesi.value.modernTrafficFleet = next
  updatingFleet.value = true
  if (wasActive) {
    showToast(
      next
        ? "Frota Moderna ativada — a atualizar tráfego..."
        : "Frota Moderna desativada — a atualizar tráfego...",
      "info"
    )
  }
  try {
    const res = await nohesiMain.setModernTrafficFleet(next)
    if (res === false || res?.ok === false) {
      nohesi.value.modernTrafficFleet = prev
      showToast("Não foi possível atualizar a Frota Moderna.", "error")
      return
    }
    if (!wasActive) {
      showToast(next ? "Frota Moderna ativada" : "Frota Moderna desativada", next ? "success" : "info")
    }
  } catch (err) {
    nohesi.value.modernTrafficFleet = prev
    showToast("Não foi possível atualizar a Frota Moderna.", "error")
  } finally {
    updatingFleet.value = false
  }
}

async function toggleTrafficSignalsAndLights() {
  if (updatingSignals.value) return
  const prev = nohesi.value.trafficSignalsAndLights
  const next = !prev
  nohesi.value.trafficSignalsAndLights = next
  updatingSignals.value = true
  try {
    const res = await nohesiMain.setTrafficSignalsAndLights(next)
    if (res === false || res?.ok === false) {
      nohesi.value.trafficSignalsAndLights = prev
      showToast("Não foi possível atualizar Piscas & Luzes IA.", "error")
      return
    }
    showToast(
      next ? "Piscas & Luzes IA ativados" : "Piscas & Luzes IA desativados",
      next ? "success" : "info"
    )
  } catch (err) {
    nohesi.value.trafficSignalsAndLights = prev
    showToast("Não foi possível atualizar Piscas & Luzes IA.", "error")
  } finally {
    updatingSignals.value = false
  }
}

async function toggleTrafficPolice() {
  if (updatingPolice.value) return
  const prev = nohesi.value.trafficPoliceEnabled
  const next = !prev
  const wasActive = nohesi.value.trafficActive
  nohesi.value.trafficPoliceEnabled = next
  updatingPolice.value = true
  if (wasActive) {
    showToast(
      next
        ? "Polícia IA ativada — a atualizar tráfego..."
        : "Polícia IA desativada — a atualizar tráfego...",
      "info"
    )
  }
  try {
    const res = await nohesiMain.setTrafficPolice(next)
    if (res === false || res?.ok === false) {
      nohesi.value.trafficPoliceEnabled = prev
      showToast("Não foi possível atualizar a Polícia IA.", "error")
      return
    }
    if (!wasActive) {
      showToast(next ? "Polícia IA ativada" : "Polícia IA desativada", next ? "success" : "info")
    }
  } catch (err) {
    nohesi.value.trafficPoliceEnabled = prev
    showToast("Não foi possível atualizar a Polícia IA.", "error")
  } finally {
    updatingPolice.value = false
  }
}

async function adjustTrafficCount(delta) {
  try {
    await nohesiMain.adjustTrafficCount(delta)
  } catch (err) {
    // ignore
  }
}

async function adjustTrafficSpeed(delta) {
  try {
    await nohesiMain.adjustTrafficSpeed(delta)
  } catch (err) {
    // ignore
  }
}

async function spawnTraffic() {
  try {
    const res = await nohesiMain.spawnTraffic()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível gerar o tráfego.", "error")
      return
    }
    showToast("A gerar tráfego...", "info")
  } catch (err) {
    showToast("Não foi possível gerar o tráfego.", "error")
  }
}

async function clearTraffic() {
  try {
    const res = await nohesiMain.clearTraffic()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível limpar o tráfego.", "error")
      return
    }
    showToast("Tráfego limpo.", "info")
  } catch (err) {
    showToast("Não foi possível limpar o tráfego.", "error")
  }
}

async function resetRun() {
  try {
    const res = await nohesiMain.resetRun()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível reiniciar a run.", "error")
      return
    }
    showToast("Run reiniciada.", "info")
  } catch (err) {
    showToast("Não foi possível reiniciar a run.", "error")
  }
}

// Environment
async function refreshEnvironment() {
  try {
    const state = await nohesiOs.getEnvironmentState()
    if (state && typeof state === "object") {
      env.value.hour24 = Number.isFinite(Number(state.hour24)) ? Number(state.hour24) : 0
      env.value.play = !!state.play
      env.value.time = Number.isFinite(Number(state.time)) ? Number(state.time) : 0.5
    }
  } catch (err) {
    // ignore
  }
}

async function applyEnvPreset(preset) {
  activeEnvPreset.value = preset.id
  env.value.hour24 = preset.hour
  env.value.play = false
  try {
    const nextEnv = await nohesiOs.applyEnvironmentPreset(preset.id)
    if (nextEnv === false || nextEnv?.ok === false) {
      showToast("Não foi possível alterar o ambiente.", "error")
      return
    }
    if (nextEnv && typeof nextEnv === "object") {
      if (Number.isFinite(Number(nextEnv.hour24))) env.value.hour24 = Number(nextEnv.hour24)
      if (typeof nextEnv.play === "boolean") env.value.play = nextEnv.play
      if (Number.isFinite(Number(nextEnv.time))) env.value.time = Number(nextEnv.time)
    }
    showToast(`Ambiente: ${preset.title}`, "success")
  } catch (err) {
    showToast("Não foi possível alterar o ambiente.", "error")
  }
}

function sendTimeHour() {
  activeEnvPreset.value = ""
  nohesiOs.setTimeHour(Number(env.value.hour24) || 0, !!env.value.play).catch(() => {})
}

function onTimeSliderInput() {
  if (timeSliderTimer) return
  timeSliderTimer = setTimeout(() => {
    timeSliderTimer = null
    sendTimeHour()
  }, 60)
}

function onTimeSliderCommit() {
  if (timeSliderTimer) {
    clearTimeout(timeSliderTimer)
    timeSliderTimer = null
  }
  sendTimeHour()
}

async function toggleTimePlay() {
  const prev = env.value.play
  env.value.play = !prev
  try {
    const res = await nohesiOs.setTimeHour(Number(env.value.hour24) || 0, env.value.play)
    if (res === false || res?.ok === false) {
      env.value.play = prev
      showToast("Não foi possível alterar o tempo dinâmico.", "error")
      return
    }
    showToast(env.value.play ? "Tempo dinâmico ativado." : "Tempo pausado.", "info")
  } catch (err) {
    env.value.play = prev
    showToast("Não foi possível alterar o tempo dinâmico.", "error")
  }
}

// Spawns
async function teleportToSpawn(zoneId, zoneName) {
  try {
    const res = await nohesiMain.teleportToSpawn(zoneId)
    if (res === false || res?.ok === false) {
      showToast("Não foi possível teleportar.", "error")
      return
    }
    showToast(`Teleportado para ${zoneName || zoneId}.`, "success")
  } catch (err) {
    showToast("Não foi possível teleportar.", "error")
  }
}

async function saveCurrentSpawn() {
  const name = newSpawnName.value.trim()
  if (!name) {
    showToast("Escreve um nome para o novo local.", "warn")
    return
  }
  setCEFTyping(false)
  try {
    const res = await nohesiMain.saveCurrentSpawn(name)
    if (res === false || res?.ok === false) {
      showToast("Não foi possível guardar o local.", "error")
      return
    }
    newSpawnName.value = ""
    showToast(`Local "${name}" guardado.`, "success")
  } catch (err) {
    showToast("Não foi possível guardar o local.", "error")
  }
}

// System / Performance / HUD
async function setPerfProfile(prof) {
  if (!prof || updatingPerfProfile.value) return
  const prev = nohesi.value.perf.perfProfile
  nohesi.value.perf.perfProfile = prof.id
  updatingPerfProfile.value = true
  try {
    const res = await nohesiMain.setPerfProfile(prof.id)
    if (res === false || res?.ok === false) {
      nohesi.value.perf.perfProfile = prev
      showToast("Não foi possível alterar o perfil de performance.", "error")
      return
    }
    showToast(`Perfil de performance: ${prof.label}`, "success")
  } catch (err) {
    nohesi.value.perf.perfProfile = prev
    showToast("Não foi possível alterar o perfil de performance.", "error")
  } finally {
    updatingPerfProfile.value = false
  }
}

async function setTargetFps(fps) {
  const next = Math.floor(Number(fps) || 70)
  if (updatingTargetFps.value || nohesi.value.perf.targetFps === next) return
  const prev = nohesi.value.perf.targetFps
  nohesi.value.perf.targetFps = next
  updatingTargetFps.value = true
  try {
    const res = await nohesiMain.setTargetFps(next)
    if (res === false || res?.ok === false) {
      nohesi.value.perf.targetFps = prev
      showToast("Não foi possível definir o alvo de FPS.", "error")
      return
    }
    showToast(`Alvo de FPS definido para ${next} FPS`, "info")
  } catch (err) {
    nohesi.value.perf.targetFps = prev
    showToast("Não foi possível definir o alvo de FPS.", "error")
  } finally {
    updatingTargetFps.value = false
  }
}

async function toggleAdaptiveFps() {
  try {
    await nohesiMain.toggleAdaptiveFps()
  } catch (err) {
    // ignore
  }
}

async function setLocalTrafficCap(val, label) {
  try {
    const res = await nohesiMain.setLocalTrafficCap(val)
    if (res === false || res?.ok === false) {
      showToast("Não foi possível alterar o limite local de tráfego.", "error")
      return
    }
    showToast(`Limite local de tráfego: ${label}`, "info")
  } catch (err) {
    showToast("Não foi possível alterar o limite local de tráfego.", "error")
  }
}

async function restoreOriginalGraphics() {
  try {
    const res = await nohesiMain.restoreOriginalGraphics()
    if (res === false || res?.ok === false) {
      showToast("Sem backup gráfico para restaurar.", "error")
      return
    }
    showToast("Gráficos originais restaurados.", "success")
  } catch (err) {
    showToast("Não foi possível restaurar os gráficos.", "error")
  }
}

async function applyNoHesiLayout() {
  try {
    const res = await nohesiOs.applyNoHesiLayout()
    if (res === false || res?.ok === false) {
      showToast("Não foi possível reativar o HUD NoHesi.", "error")
      return
    }
    showToast("HUD NoHesi reativado.", "success")
  } catch (err) {
    showToast("Não foi possível reativar o HUD NoHesi.", "error")
  }
}

async function loadSnapshot() {
  try {
    const snap = await nohesiOs.getHubSnapshot()
    if (snap && typeof snap === "object") {
      if (snap.nohesi) {
        latestRawPayload = snap.nohesi
        applyNoHesiPayload(snap.nohesi, { forceLists: true })
      }
      if (snap.env && typeof snap.env === "object") {
        env.value.hour24 = Number.isFinite(Number(snap.env.hour24)) ? Number(snap.env.hour24) : 0
        env.value.play = !!snap.env.play
        env.value.time = Number.isFinite(Number(snap.env.time)) ? Number(snap.env.time) : 0.5
      }
    }
  } catch (err) {
    // ignore
  }
}

function onKeyDown(event) {
  const target = event.target
  const tag = String(target?.tagName || "").toUpperCase()
  const isTypingTarget =
    tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || !!target?.isContentEditable

  if (event.key === "Backspace" && !isTypingTarget) {
    if (activeTab.value === "garage" && selectedCar.value) {
      event.preventDefault()
      closeCarDrawer()
    }
    return
  }

  if (event.key !== "Escape") return
  if (isTypingTarget) {
    event.preventDefault()
    target?.blur?.()
    setCEFTyping(false)
    return
  }
  event.preventDefault()
  closeHub()
}

onMounted(() => {
  events.on("NoHesiUpdate", onNoHesiUpdate)
  window.addEventListener("keydown", onKeyDown)
  loadSnapshot()
  if (!vehiclesLoaded.value) {
    loadVehicles(false)
  }
})

onUnmounted(() => {
  events.off("NoHesiUpdate", onNoHesiUpdate)
  window.removeEventListener("keydown", onKeyDown)
  setCEFTyping(false)
  if (toastTimer) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  if (timeSliderTimer) {
    clearTimeout(timeSliderTimer)
    timeSliderTimer = null
  }
  if (noHesiThrottleTimer) {
    clearTimeout(noHesiThrottleTimer)
    noHesiThrottleTimer = null
  }
})
</script>

<style scoped>
/* Fullscreen Scrim & Centered Floating Command Shell */
.nh-scrim {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(7, 9, 12, 0.86);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px;
  pointer-events: all;
  user-select: none;
  box-sizing: border-box;
}

.nh-scrim * {
  box-sizing: border-box;
}

.nh-shell {
  position: relative;
  width: min(1160px, 92vw);
  height: min(760px, 84vh);
  background: #0d1015;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #f4f6f8;
  font-family: "Segoe UI", "Inter", Roboto, Arial, sans-serif;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.52);
}

.nh-num {
  font-variant-numeric: tabular-nums;
}

/* Header (56px) */
.nh-header {
  height: 56px;
  flex-shrink: 0;
  background: #0b0e13;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.nh-header-left {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 100%;
  min-width: 0;
}

.nh-brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  flex-shrink: 0;
}

.nh-brand-bar {
  width: 2px;
  height: 18px;
  background: #e11d48;
  border-radius: 1px;
}

.nh-brand-wordmark {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: #f4f6f8;
}

.nh-header-sep {
  width: 1px;
  height: 20px;
  background: rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nh-tabs {
  display: flex;
  align-items: stretch;
  gap: 4px;
  height: 100%;
}

.nh-tab-btn {
  position: relative;
  border: none;
  background: transparent;
  color: #94a3b8;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.01em;
  padding: 0 14px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  border-bottom: 2px solid transparent;
  transition: color 0.14s ease, border-color 0.14s ease, background-color 0.14s ease;
}

.nh-tab-btn:hover {
  color: #f4f6f8;
  background-color: rgba(255, 255, 255, 0.03);
}

.nh-tab-btn.is-active {
  color: #ffffff;
  border-bottom-color: #e11d48;
}

.nh-header-right {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.nh-resume-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #090b0e;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}

.nh-resume-btn:hover {
  background: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-resume-btn:active {
  transform: translateY(1px);
}

.nh-resume-btn kbd {
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(9, 11, 14, 0.12);
  color: #334155;
}

/* Main Stage */
.nh-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 18px 20px 14px;
}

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

/* Typography Helpers */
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

.nh-field-label {
  display: block;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
  text-transform: uppercase;
}

.nh-muted-copy {
  margin: 0;
  font-size: 12.5px;
  color: #94a3b8;
  line-height: 1.45;
}

.nh-surface-card {
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 9px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Shared Buttons */
.nh-primary-btn {
  padding: 9px 16px;
  border-radius: 7px;
  border: 1px solid #ffffff;
  background: #ffffff;
  color: #090b0e;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
}

.nh-primary-btn:hover:not(:disabled) {
  background: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-primary-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.nh-secondary-btn {
  padding: 9px 15px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #151a22;
  color: #f4f6f8;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-secondary-btn:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: #1b222d;
}

.nh-danger-btn {
  padding: 9px 15px;
  border-radius: 7px;
  border: 1px solid rgba(225, 29, 72, 0.38);
  background: rgba(225, 29, 72, 0.09);
  color: #fda4af;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-danger-btn:hover {
  border-color: #e11d48;
  background: rgba(225, 29, 72, 0.2);
  color: #ffffff;
}

/* ==================== TAB 1: GARAGEM ==================== */
.nh-garage-panel {
  gap: 12px;
}

.nh-garage-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.nh-search-wrap {
  position: relative;
  flex: 1;
  min-width: 180px;
  display: flex;
  align-items: center;
}

.nh-search-icon {
  position: absolute;
  left: 11px;
  color: #64748b;
  pointer-events: none;
}

.nh-search-wrap input {
  width: 100%;
  height: 34px;
  padding: 0 30px 0 32px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: #131720;
  color: #f4f6f8;
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nh-search-wrap input::placeholder {
  color: #64748b;
}

.nh-search-wrap input:focus {
  border-color: rgba(255, 255, 255, 0.36);
  background: #161b25;
}

.nh-search-clear {
  position: absolute;
  right: 7px;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #94a3b8;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  transition: color 0.14s ease, background-color 0.14s ease;
}

.nh-search-clear:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.08);
}

.nh-filter-group {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 7px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  gap: 2px;
  flex-shrink: 0;
}

.nh-filter-pill {
  border: none;
  background: transparent;
  color: #94a3b8;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 5px;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.nh-filter-pill:hover {
  color: #f4f6f8;
}

.nh-filter-pill.is-active {
  background: #ffffff;
  color: #090b0e;
}

.nh-refresh-btn {
  height: 34px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #131720;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}

.nh-refresh-btn:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.28);
  color: #f4f6f8;
  background: #181e29;
}

.nh-refresh-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-garage-scroll {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.nh-car-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.nh-car-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  text-align: left;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  contain: layout style paint;
  content-visibility: auto;
  contain-intrinsic-size: 240px 175px;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nh-car-card:hover {
  border-color: rgba(255, 255, 255, 0.32);
  background-color: #161b26;
}

.nh-car-thumb {
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #0a0d12;
  overflow: hidden;
}

.nh-car-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.nh-car-meta {
  padding: 9px 11px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-car-brand {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-car-name {
  font-size: 13px;
  font-weight: 600;
  color: #f4f6f8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-load-more-wrap {
  display: flex;
  justify-content: center;
  padding: 14px 0 4px;
}

.nh-load-more-btn {
  padding: 8px 18px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #131720;
  color: #f4f6f8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nh-load-more-btn:hover {
  border-color: rgba(255, 255, 255, 0.36);
  background: #181e29;
}

/* Dedicated Model Variants Showroom (Full-Width) */
.nh-showroom-bar {
  min-height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}

.nh-showroom-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 0 1 auto;
  max-width: 44%;
}

.nh-back-btn {
  height: 34px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: #131720;
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  flex-shrink: 0;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-back-btn:hover {
  border-color: rgba(255, 255, 255, 0.36);
  background: #181e29;
  color: #ffffff;
}

.nh-showroom-sep {
  width: 1px;
  height: 22px;
  background: rgba(255, 255, 255, 0.09);
  flex-shrink: 0;
}

.nh-showroom-identity {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.nh-showroom-brand {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-showroom-name {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: -0.01em;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-variant-count {
  padding: 3px 8px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #131720;
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}

.nh-variant-search {
  flex: 1 1 220px;
  min-width: 180px;
}

.nh-showroom-cta {
  height: 34px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  white-space: nowrap;
}

.nh-variant-scroll {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.nh-variant-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.nh-variant-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  text-align: left;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  contain: layout style paint;
  content-visibility: auto;
  contain-intrinsic-size: 255px 196px;
  transition: border-color 0.14s ease, background-color 0.14s ease, opacity 0.14s ease;
}

.nh-variant-card:hover:not(:disabled),
.nh-variant-card:focus-visible {
  border-color: rgba(255, 255, 255, 0.38);
  background-color: #171d29;
  outline: none;
}

.nh-variant-card:disabled {
  opacity: 0.55;
  cursor: default;
}

.nh-variant-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #090b0e;
  overflow: hidden;
}

.nh-variant-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.nh-variant-badges {
  position: absolute;
  top: 7px;
  left: 7px;
  display: flex;
  align-items: center;
  gap: 4px;
  pointer-events: none;
}

.nh-vbadge {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.09em;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 4px;
  text-transform: uppercase;
}

.nh-vbadge.is-default {
  background: #e11d48;
  color: #ffffff;
}

.nh-vbadge.is-custom {
  background: rgba(9, 11, 14, 0.9);
  color: #f4f6f8;
  border: 1px solid rgba(255, 255, 255, 0.24);
}

.nh-vbadge.is-police {
  background: rgba(9, 11, 14, 0.92);
  color: #fda4af;
  border: 1px solid rgba(225, 29, 72, 0.65);
}

.nh-variant-hover-pill {
  position: absolute;
  top: 7px;
  right: 7px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  padding: 4px 8px;
  border-radius: 4px;
  background: #ffffff;
  color: #090b0e;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.14s ease;
}

.nh-variant-card:hover:not(:disabled) .nh-variant-hover-pill,
.nh-variant-card:focus-visible .nh-variant-hover-pill {
  opacity: 1;
}

.nh-variant-meta {
  padding: 9px 11px 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.nh-variant-name {
  font-size: 12.5px;
  font-weight: 700;
  color: #f4f6f8;
  line-height: 1.25;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.nh-variant-specs {
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 980px) {
  .nh-car-grid,
  .nh-variant-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* Slim Garage Bottom Action Bar */
.nh-garage-dock {
  flex-shrink: 0;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-dock-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nh-dock-right {
  gap: 10px;
}

.nh-dock-divider {
  width: 1px;
  height: 20px;
  background: rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nh-dock-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #131720;
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-dock-btn:hover {
  border-color: rgba(255, 255, 255, 0.34);
  background: #1a212d;
  color: #ffffff;
}

.nh-lights-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nh-dock-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #64748b;
}

.nh-seg-group {
  display: inline-flex;
  padding: 2px;
  border-radius: 6px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  gap: 2px;
}

.nh-seg-btn {
  border: none;
  background: transparent;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.nh-seg-btn:hover {
  color: #f4f6f8;
}

.nh-seg-btn.is-active {
  background: #ffffff;
  color: #090b0e;
}

.nh-empty-box {
  padding: 48px 20px;
  text-align: center;
  border-radius: 8px;
  border: 1px dashed rgba(255, 255, 255, 0.1);
  background: #11151d;
  color: #94a3b8;
  font-size: 13px;
}

/* ==================== TAB 2: TRÁFEGO ==================== */
.nh-preset-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.nh-preset-card {
  position: relative;
  text-align: left;
  padding: 15px 15px 14px;
  border-radius: 9px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-top: 2px solid transparent;
  color: #f4f6f8;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nh-preset-card:hover {
  border-color: rgba(255, 255, 255, 0.28);
  background: #171c27;
}

.nh-preset-card.is-active {
  border-color: rgba(255, 255, 255, 0.82);
  border-top-color: #e11d48;
  background: #171d29;
}

.nh-preset-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-preset-tag {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
}

.nh-active-pill {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  padding: 2px 6px;
  border-radius: 4px;
  background: #e11d48;
  color: #ffffff;
}

.nh-preset-card h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
}

.nh-preset-card p {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: #94a3b8;
  flex: 1;
}

.nh-preset-specs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  font-size: 11.5px;
  font-weight: 600;
  color: #cbd5e1;
}

.nh-stepper-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.nh-stepper-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nh-step-btn {
  width: 44px;
  height: 36px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #171d28;
  color: #e2e8f0;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-step-btn:hover {
  border-color: rgba(255, 255, 255, 0.35);
  background: #1e2634;
  color: #ffffff;
}

.nh-step-readout {
  flex: 1;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.nh-step-readout strong {
  font-size: 22px;
  font-weight: 700;
  color: #ffffff;
  line-height: 1.1;
}

.nh-step-readout span {
  font-size: 11px;
  color: #64748b;
}

.nh-action-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* Regras & Comportamento da IA */
.nh-ai-rules-card {
  gap: 12px;
  padding: 14px 16px;
}

.nh-ai-rules-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-ai-rules-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.nh-ai-accent-bar {
  width: 2px;
  height: 28px;
  background: #e11d48;
  border-radius: 1px;
  flex-shrink: 0;
}

.nh-ai-rules-head h3 {
  margin: 1px 0 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: -0.01em;
}

.nh-ai-style-badge {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 3px 9px;
  border-radius: 5px;
  background: #141821;
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #cbd5e1;
  flex-shrink: 0;
}

.nh-ai-style-block {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nh-ai-seg-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  background: #0d1015;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.nh-ai-seg-btn {
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #cbd5e1;
  padding: 8px 11px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 2px;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.nh-ai-seg-btn:hover {
  background: #141821;
  color: #ffffff;
}

.nh-ai-seg-btn.is-active {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nh-ai-seg-title {
  font-size: 12.5px;
  font-weight: 700;
  color: inherit;
  line-height: 1.25;
}

.nh-ai-seg-desc {
  font-size: 11px;
  line-height: 1.3;
  color: #64748b;
}

.nh-ai-seg-btn:hover .nh-ai-seg-desc {
  color: #94a3b8;
}

.nh-ai-seg-btn.is-active .nh-ai-seg-desc {
  color: #334155;
}

.nh-ai-toggle-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.nh-ai-toggle-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 11px 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-top: 2px solid transparent;
  background: #0d1015;
  color: #f4f6f8;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, opacity 0.14s ease;
}

.nh-ai-toggle-card:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.28);
  background: #141821;
}

.nh-ai-toggle-card.is-on {
  border-color: rgba(255, 255, 255, 0.26);
  background: #141821;
}

.nh-ai-police-card.is-on {
  border-color: rgba(225, 29, 72, 0.45);
  border-top-color: #e11d48;
}

.nh-ai-toggle-card:disabled {
  opacity: 0.6;
  cursor: default;
}

.nh-ai-toggle-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-ai-toggle-top strong {
  font-size: 12.5px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-ai-state-pill {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #151a24;
  color: #64748b;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.nh-ai-state-pill.is-on {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nh-ai-toggle-card p {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.4;
  color: #94a3b8;
}

/* ==================== TAB 3: AMBIENTE ==================== */
.nh-env-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.nh-env-card {
  padding: 0;
  text-align: left;
  border-radius: 9px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #f4f6f8;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nh-env-card:hover {
  border-color: rgba(255, 255, 255, 0.3);
  background: #171d28;
}

.nh-env-card.is-active {
  border-color: #ffffff;
  background: #181f2c;
}

.nh-env-swatch {
  height: 44px;
  width: 100%;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.env-midnight .nh-env-swatch {
  background: linear-gradient(135deg, #070a12 0%, #141e33 100%);
}

.env-sunset .nh-env-swatch {
  background: linear-gradient(135deg, #271722 0%, #8c3f2b 58%, #c77b38 100%);
}

.env-day .nh-env-swatch {
  background: linear-gradient(135deg, #233a54 0%, #567d9e 100%);
}

.env-rain .nh-env-swatch {
  background: linear-gradient(135deg, #12171e 0%, #2c3745 100%);
}

.nh-env-body {
  padding: 13px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.nh-env-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nh-env-clock {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #94a3b8;
}

.nh-env-body h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
}

.nh-env-body p {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: #94a3b8;
}

.nh-time-card {
  gap: 14px;
}

.nh-time-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-clock-value {
  font-size: 28px;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: 0.02em;
  margin-top: 2px;
}

.nh-toggle-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 13px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #171d28;
  color: #cbd5e1;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-toggle-pill:hover {
  border-color: rgba(255, 255, 255, 0.34);
  color: #ffffff;
}

.nh-toggle-pill.is-on {
  border-color: rgba(255, 255, 255, 0.45);
  background: #1c2432;
  color: #ffffff;
}

.nh-toggle-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #64748b;
  transition: background-color 0.14s ease;
}

.nh-toggle-pill.is-on .nh-toggle-dot {
  background: #10b981;
}

.nh-time-slider {
  width: 100%;
  height: 6px;
  appearance: none;
  background: #1f2735;
  border-radius: 999px;
  outline: none;
  cursor: pointer;
}

.nh-time-slider::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  border: 2px solid #0d1015;
  cursor: pointer;
}

.nh-time-marks {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #64748b;
}

/* ==================== TAB 4: SPAWNS ==================== */
.nh-spawns-panel {
  overflow: hidden;
}

.nh-save-spawn-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 9px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nh-save-spawn-bar input {
  flex: 1;
  height: 36px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0d1016;
  color: #f4f6f8;
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.14s ease;
}

.nh-save-spawn-bar input::placeholder {
  color: #64748b;
}

.nh-save-spawn-bar input:focus {
  border-color: rgba(255, 255, 255, 0.36);
}

.nh-spawn-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 4px;
}

.nh-spawn-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-left: 2px solid transparent;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.nh-spawn-row:hover {
  border-color: rgba(255, 255, 255, 0.22);
  background: #171c27;
}

.nh-spawn-row.is-active {
  border-color: rgba(255, 255, 255, 0.18);
  border-left: 2px solid #e11d48;
}

.nh-spawn-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-spawn-copy strong {
  font-size: 13.5px;
  font-weight: 600;
  color: #f4f6f8;
}

.nh-spawn-copy span {
  font-size: 11.5px;
  color: #64748b;
}

.nh-tp-btn {
  padding: 7px 14px;
  flex-shrink: 0;
}

/* ==================== TAB 5: SISTEMA ==================== */
.nh-system-grid {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 16px;
  align-items: start;
}

.nh-system-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.nh-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.nh-card-head h3,
.nh-lb-head h3 {
  margin: 2px 0 0;
  font-size: 16px;
  font-weight: 700;
  color: #ffffff;
}

.nh-fps-readout {
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.nh-fps-readout strong {
  font-size: 16px;
  font-weight: 700;
  color: #f4f6f8;
}

.nh-fps-readout span {
  font-size: 10.5px;
  color: #64748b;
}

.nh-fps-readout.fps-good strong {
  color: #10b981;
}

.nh-fps-readout.fps-mid strong {
  color: #f59e0b;
}

.nh-fps-readout.fps-low strong {
  color: #fb7185;
}

.nh-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 12px;
  border-radius: 7px;
  background: #0f131b;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.nh-setting-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-setting-copy strong {
  font-size: 13px;
  font-weight: 600;
  color: #f4f6f8;
}

.nh-setting-copy span {
  font-size: 11.5px;
  color: #64748b;
}

.nh-setting-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nh-field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.nh-field-hint {
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
}

.nh-hw-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 7px;
  background: #0d1016;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left: 2px solid #e11d48;
}

.nh-hw-spec {
  font-size: 11.5px;
  font-weight: 600;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.nh-hw-vram {
  flex-shrink: 0;
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 4px;
  background: #171d28;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
}

.nh-hw-vram.is-good {
  color: #10b981;
  border-color: rgba(16, 185, 129, 0.35);
}

.nh-hw-vram.is-mid {
  color: #f59e0b;
  border-color: rgba(245, 158, 11, 0.35);
}

.nh-hw-vram.is-low {
  color: #fb7185;
  border-color: rgba(225, 29, 72, 0.45);
}

.nh-cap-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.nh-cap-btn {
  height: 34px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: #0f131b;
  color: #94a3b8;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.nh-cap-btn:hover {
  border-color: rgba(255, 255, 255, 0.3);
  color: #f4f6f8;
}

.nh-cap-btn.is-active {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nh-system-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding-top: 4px;
}

/* Session Stats + Top 5 Leaderboard */
.nh-stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.nh-stat-tile {
  padding: 12px;
  border-radius: 8px;
  background: #131720;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-stat-tile span {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #64748b;
}

.nh-stat-tile strong {
  font-size: 17px;
  font-weight: 700;
  color: #ffffff;
}

.nh-lb-card {
  gap: 12px;
}

.nh-lb-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
}

.nh-lb-count {
  font-size: 11.5px;
  color: #64748b;
}

.nh-empty-compact {
  padding: 24px 14px;
  text-align: center;
  border-radius: 7px;
  background: #0f131b;
  border: 1px dashed rgba(255, 255, 255, 0.09);
  font-size: 12.5px;
  color: #94a3b8;
}

.nh-lb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.nh-lb-table th {
  text-align: left;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #64748b;
  padding: 0 8px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.nh-lb-table td {
  padding: 9px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  color: #cbd5e1;
}

.nh-lb-table tr:last-child td {
  border-bottom: none;
}

.nh-lb-table th.col-num,
.nh-lb-table td.col-num {
  text-align: right;
}

.nh-lb-table .col-rank {
  width: 30px;
  font-weight: 700;
  color: #64748b;
}

.nh-lb-table tr.is-top .col-rank {
  color: #e11d48;
}

.nh-lb-table tr.is-local td {
  color: #ffffff;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.03);
}

.nh-lb-table .col-name {
  color: #f4f6f8;
  font-weight: 600;
  max-width: 160px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Footer (44px) */
.nh-footer {
  height: 44px;
  flex-shrink: 0;
  background: #090b0e;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.nh-footer-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-dot-sep {
  color: #334155;
}

.nh-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nh-foot-btn {
  padding: 5px 11px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: transparent;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}

.nh-foot-btn:hover {
  border-color: rgba(255, 255, 255, 0.26);
  background: rgba(255, 255, 255, 0.04);
  color: #f4f6f8;
}

/* Subtle Toast */
.nh-toast {
  position: absolute;
  left: 50%;
  bottom: 56px;
  transform: translateX(-50%);
  padding: 8px 14px;
  border-radius: 7px;
  background: #151a22;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-left: 3px solid #ffffff;
  color: #f4f6f8;
  font-size: 12px;
  font-weight: 600;
  pointer-events: none;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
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

/* Custom Slim Scrollbars */
.nh-garage-scroll::-webkit-scrollbar,
.nh-variant-scroll::-webkit-scrollbar,
.nh-spawn-list::-webkit-scrollbar,
.nh-scroll-panel::-webkit-scrollbar {
  width: 6px;
}

.nh-garage-scroll::-webkit-scrollbar-track,
.nh-variant-scroll::-webkit-scrollbar-track,
.nh-spawn-list::-webkit-scrollbar-track,
.nh-scroll-panel::-webkit-scrollbar-track {
  background: transparent;
}

.nh-garage-scroll::-webkit-scrollbar-thumb,
.nh-variant-scroll::-webkit-scrollbar-thumb,
.nh-spawn-list::-webkit-scrollbar-thumb,
.nh-scroll-panel::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12);
  border-radius: 999px;
}

.nh-garage-scroll::-webkit-scrollbar-thumb:hover,
.nh-variant-scroll::-webkit-scrollbar-thumb:hover,
.nh-spawn-list::-webkit-scrollbar-thumb:hover,
.nh-scroll-panel::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.24);
}
</style>
