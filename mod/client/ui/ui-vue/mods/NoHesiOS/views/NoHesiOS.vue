<template>
  <div class="nh-hub-root">
    <!-- Top Header Bar -->
    <header class="nh-topbar">
      <div class="nh-top-left">
        <div class="nh-brand-badge">
          <span class="nh-brand-dot" />
          <span class="nh-brand-text">NOHESI <strong>OS</strong></span>
        </div>
        <span class="nh-mode-pill" :class="nohesi.isMultiplayer ? 'is-mp' : 'is-solo'">
          {{ nohesi.isMultiplayer ? "MULTIPLAYER" : "MODO SOLO" }}
        </span>
      </div>

      <!-- Live Telemetry Readout -->
      <div class="nh-telemetry-strip">
        <div class="nh-tel-item">
          <span class="nh-tel-label">FPS</span>
          <strong class="nh-tel-val" :class="fpsColorClass">{{ nohesi.perf.fps || "--" }}</strong>
        </div>
        <div class="nh-tel-divider" />
        <div class="nh-tel-item">
          <span class="nh-tel-label">BOOST</span>
          <strong class="nh-tel-pill" :class="'boost-' + nohesi.perf.boostTier">
            {{ nohesi.perf.boostTier > 0 ? `N${nohesi.perf.boostTier}` : "OFF" }}
          </strong>
        </div>
        <div class="nh-tel-divider" />
        <div class="nh-tel-item">
          <span class="nh-tel-label">SCORE</span>
          <strong class="nh-tel-val nh-cyan">{{ formatNumber(nohesi.score) }}</strong>
        </div>
        <div class="nh-tel-divider" />
        <div class="nh-tel-item">
          <span class="nh-tel-label">MELHOR</span>
          <strong class="nh-tel-val">{{ formatNumber(nohesi.bestScore) }}</strong>
        </div>
        <div class="nh-tel-divider" />
        <div class="nh-tel-item">
          <span class="nh-tel-label">COMBO</span>
          <strong class="nh-tel-val nh-violet">{{ formatMult(nohesi.multiplier) }}</strong>
        </div>
      </div>

      <!-- Top Right Navigation -->
      <div class="nh-top-actions">
        <button
          type="button"
          class="nh-top-btn nh-top-btn-pause"
          title="Abrir menu de pausa clássico do BeamNG (Controlos, HUD, Replay, Peças)"
          @click="openVanillaPause"
        >
          Pausa Clássica BeamNG
        </button>
        <button type="button" class="nh-top-btn" @click="openMainMenu">
          Menu Principal
        </button>
        <button type="button" class="nh-top-btn" @click="openBeamngOptions">
          Opções BeamNG
        </button>
        <button type="button" class="nh-resume-btn" @click="closeHub">
          <span>Voltar à Estrada</span>
          <kbd>F9 / ESC</kbd>
        </button>
      </div>
    </header>

    <!-- Main Body: Left Sidebar + Right Stage -->
    <div class="nh-body">
      <aside class="nh-sidebar">
        <nav class="nh-nav-list">
          <button
            v-for="tab in TABS"
            :key="tab.id"
            type="button"
            class="nh-nav-btn"
            :class="{ 'is-active': activeTab === tab.id }"
            @click="selectTab(tab.id)"
          >
            <span class="nh-nav-icon" v-html="tab.icon" />
            <span class="nh-nav-copy">
              <strong>{{ tab.label }}</strong>
              <small>{{ tab.sub }}</small>
            </span>
          </button>
        </nav>

        <div class="nh-side-footer">
          <div class="nh-side-stat">
            <span>Tráfego Ativo</span>
            <strong>{{ nohesi.trafficActive ? `${nohesi.trafficCount} carros` : "Desligado" }}</strong>
          </div>
          <div class="nh-side-stat">
            <span>Preset Atual</span>
            <strong class="nh-cyan">{{ activePresetLabel }}</strong>
          </div>
        </div>
      </aside>

      <main class="nh-content">
        <!-- TAB 1: GARAGEM RÁPIDA -->
        <section v-if="activeTab === 'garage'" class="nh-panel nh-garage-panel">
          <!-- Quick Car Actions Strip -->
          <div class="nh-action-strip">
            <button type="button" class="nh-quick-btn nh-quick-cyan" @click="respawnStarterCar">
              Carro da Sala
            </button>
            <button type="button" class="nh-quick-btn" @click="repairInPlace">
              Reparar no Sítio
            </button>
            <button type="button" class="nh-quick-btn" @click="recoverToRoad">
              Voltar à Estrada
            </button>

            <div class="nh-lights-group">
              <span class="nh-lights-label">FARÓIS</span>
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

            <button type="button" class="nh-quick-btn nh-quick-amber" @click="toggleHazards">
              Piscas
            </button>
          </div>

          <!-- Search + Category Filters -->
          <div class="nh-garage-toolbar">
            <div class="nh-search-wrap">
              <input
                v-model="garageSearch"
                type="text"
                placeholder="Pesquisar carro ou marca (ex: ETK, Scintilla, BX)..."
                autocomplete="off"
                spellcheck="false"
                @focus="setCEFTyping(true)"
                @blur="setCEFTyping(false)"
              />
              <button
                v-if="garageSearch"
                type="button"
                class="nh-clear-btn"
                @click="garageSearch = ''"
              >
                ×
              </button>
            </div>

            <div class="nh-cat-pills">
              <button
                v-for="cat in GARAGE_CATEGORIES"
                :key="cat.id"
                type="button"
                class="nh-cat-btn"
                :class="{ 'is-active': garageCategory === cat.id }"
                @click="garageCategory = cat.id"
              >
                {{ cat.label }}
              </button>
            </div>
          </div>

          <!-- Garage Grid + Slide-In Config Drawer -->
          <div class="nh-garage-split" :class="{ 'has-drawer': !!selectedCar }">
            <div v-if="loadingVehicles" class="nh-empty-box">
              A carregar veículos da garagem...
            </div>

            <div v-else-if="filteredVehicles.length === 0" class="nh-empty-box">
              Nenhum veículo encontrado com este filtro.
            </div>

            <div v-else class="nh-car-grid">
              <button
                v-for="car in filteredVehicles"
                :key="car.key"
                type="button"
                class="nh-car-card"
                :class="{ 'is-selected': selectedCar?.key === car.key }"
                @click="openCarConfigs(car)"
              >
                <div class="nh-car-thumb">
                  <img
                    :src="car.preview || FALLBACK_IMG"
                    :alt="car.name"
                    loading="lazy"
                    @error="onImgError"
                  />
                  <div class="nh-car-tags">
                    <span v-if="car.isMod" class="nh-tag nh-tag-violet">MOD</span>
                    <span v-else-if="isJdmCar(car)" class="nh-tag nh-tag-crimson">JDM</span>
                    <span v-else-if="isSportCar(car)" class="nh-tag nh-tag-cyan">SPORT</span>
                  </div>
                </div>
                <div class="nh-car-meta">
                  <span class="nh-car-brand">{{ car.brand || "BeamNG" }}</span>
                  <strong class="nh-car-name">{{ car.name }}</strong>
                </div>
              </button>
            </div>

            <!-- Config Drawer -->
            <aside v-if="selectedCar" class="nh-config-drawer">
              <div class="nh-drawer-head">
                <div>
                  <span class="nh-drawer-brand">{{ selectedCar.brand || "Veículo" }}</span>
                  <h3 class="nh-drawer-title">{{ selectedCar.name }}</h3>
                </div>
                <button type="button" class="nh-icon-close" @click="selectedCar = null">×</button>
              </div>

              <div class="nh-drawer-hero">
                <img
                  :src="selectedCar.preview || FALLBACK_IMG"
                  :alt="selectedCar.name"
                  @error="onImgError"
                />
              </div>

              <button
                type="button"
                class="nh-drive-now-btn"
                :disabled="spawningVehicle"
                @click="spawnVehicle(selectedCar.key, selectedCar.defaultPc || '')"
              >
                {{ spawningVehicle ? "A CARREGAR CARRO..." : "CONDUZIR AGORA (PADRÃO)" }}
              </button>

              <div class="nh-drawer-subhead">
                <span>CONFIGURAÇÕES DISPONÍVEIS</span>
                <span>{{ carConfigs.length }}</span>
              </div>

              <div v-if="loadingConfigs" class="nh-drawer-loading">
                A carregar versões...
              </div>

              <div v-else class="nh-config-list">
                <button
                  v-for="cfg in carConfigs"
                  :key="cfg.key"
                  type="button"
                  class="nh-config-row"
                  :disabled="spawningVehicle"
                  @click="spawnVehicle(selectedCar.key, cfg.key)"
                >
                  <img
                    :src="cfg.preview || selectedCar.preview || FALLBACK_IMG"
                    :alt="cfg.name"
                    loading="lazy"
                    @error="onImgError"
                  />
                  <div class="nh-config-copy">
                    <strong>{{ cfg.name }}</strong>
                    <span v-if="cfg.isDefault">Configuração padrão</span>
                  </div>
                  <span class="nh-config-go">Conduzir</span>
                </button>
              </div>
            </aside>
          </div>
        </section>

        <!-- TAB 2: TRÁFEGO & MODO -->
        <section v-else-if="activeTab === 'traffic'" class="nh-panel">
          <div class="nh-section-head">
            <h2>Presets de Tráfego &amp; Dificuldade</h2>
            <p>Escolhe o ritmo da autoestrada. Em Multiplayer, o preset aplica-se localmente (sincroniza apenas se fores o host).</p>
          </div>

          <div class="nh-preset-grid">
            <button
              v-for="p in TRAFFIC_PRESETS"
              :key="p.id"
              type="button"
              class="nh-preset-card"
              :class="['accent-' + p.accent, { 'is-active': nohesi.presetId === p.id }]"
              @click="applyPreset(p.id, p.title)"
            >
              <div class="nh-preset-top">
                <span class="nh-preset-tag">{{ p.tag }}</span>
                <span v-if="nohesi.presetId === p.id" class="nh-active-dot">ATIVO</span>
              </div>
              <h3>{{ p.title }}</h3>
              <p>{{ p.desc }}</p>
              <div class="nh-preset-specs">
                <span>{{ p.cars }} carros</span>
                <span>{{ p.speed }} km/h</span>
              </div>
            </button>
          </div>

          <div class="nh-control-row">
            <div class="nh-control-card">
              <span class="nh-control-label">QUANTIDADE DE TRÁFEGO</span>
              <div class="nh-stepper-big">
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(-2)">-2</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(-1)">-1</button>
                <div class="nh-step-readout">
                  <strong>{{ nohesi.configuredTrafficCount }}</strong>
                  <span>ativos: {{ nohesi.trafficCount }}</span>
                </div>
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(1)">+1</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficCount(2)">+2</button>
              </div>
            </div>

            <div class="nh-control-card">
              <span class="nh-control-label">VELOCIDADE DO TRÁFEGO</span>
              <div class="nh-stepper-big">
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(-20)">-20</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(-10)">-10</button>
                <div class="nh-step-readout">
                  <strong>{{ nohesi.trafficSpeedKmh }}</strong>
                  <span>km/h</span>
                </div>
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(10)">+10</button>
                <button type="button" class="nh-step-btn" @click="adjustTrafficSpeed(20)">+20</button>
              </div>
            </div>
          </div>

          <div class="nh-traffic-actions">
            <button type="button" class="nh-big-btn nh-big-cyan" @click="spawnTraffic">
              Recarregar Tráfego
            </button>
            <button type="button" class="nh-big-btn nh-big-danger" @click="clearTraffic">
              Limpar Tráfego
            </button>
            <button type="button" class="nh-big-btn" @click="resetRun">
              Reset Pontuação
            </button>
          </div>
        </section>

        <!-- TAB 3: AMBIENTE & HORA -->
        <section v-else-if="activeTab === 'environment'" class="nh-panel">
          <div class="nh-section-head">
            <h2>Ambiente &amp; Hora do Dia</h2>
            <p>Transição suave de iluminação, céu, neblina e faróis da autoestrada com 1 clique.</p>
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
              <div class="nh-env-visual" />
              <div class="nh-env-copy">
                <span class="nh-env-time">{{ preset.clock }}</span>
                <h3>{{ preset.title }}</h3>
                <p>{{ preset.desc }}</p>
              </div>
            </button>
          </div>

          <div class="nh-time-card">
            <div class="nh-time-head">
              <div>
                <span class="nh-control-label">RELÓGIO DA AUTOESTRADA (24H)</span>
                <div class="nh-clock-display">{{ formattedClock }}</div>
              </div>

              <button
                type="button"
                class="nh-big-btn"
                :class="env.play ? 'nh-big-emerald' : ''"
                @click="toggleTimePlay"
              >
                {{ env.play ? "Tempo a Correr (Pausar)" : "Tempo Pausado (Avançar)" }}
              </button>
            </div>

            <input
              v-model.number="env.hour24"
              type="range"
              class="nh-time-slider"
              min="0"
              max="23.95"
              step="0.05"
              @input="onTimeSliderInput"
              @change="onTimeSliderCommit"
            />

            <div class="nh-time-marks">
              <span>00:00 Meia-Noite</span>
              <span>06:00 Amanhecer</span>
              <span>12:00 Meio-Dia</span>
              <span>18:00 Pôr do Sol</span>
              <span>23:59 Noite</span>
            </div>
          </div>
        </section>

        <!-- TAB 4: SPAWNS & TELEPORTE -->
        <section v-else-if="activeTab === 'spawns'" class="nh-panel">
          <div class="nh-section-head">
            <h2>Spawns &amp; Teleporte Instantâneo</h2>
            <p>Salta para qualquer Parking Area ou guarda a tua posição atual como ponto de encontro da sala.</p>
          </div>

          <!-- Save Current Spawn Card -->
          <div class="nh-save-spawn-card">
            <div class="nh-save-spawn-copy">
              <h3>Guardar Posição Atual como Spawn da Sala</h3>
              <p>Em BeamMP, o novo ponto fica disponível para todos os amigos da sala.</p>
            </div>
            <div class="nh-save-spawn-form">
              <input
                v-model.trim="newSpawnName"
                type="text"
                maxlength="32"
                placeholder="Ex: Tatsumi PA, Reta Principal..."
                @focus="setCEFTyping(true)"
                @blur="setCEFTyping(false)"
                @keydown.enter="saveCurrentSpawn"
              />
              <button type="button" class="nh-big-btn nh-big-violet" @click="saveCurrentSpawn">
                Guardar Spawn
              </button>
            </div>
          </div>

          <!-- Spawn Zones List -->
          <div class="nh-spawn-list">
            <div
              v-for="zone in displaySpawnZones"
              :key="zone.id"
              class="nh-spawn-row"
              :class="{ 'is-active': nohesi.activeSpawnZoneId === zone.id }"
            >
              <div class="nh-spawn-info">
                <strong>{{ zone.name }}</strong>
                <span>
                  {{ nohesi.activeSpawnZoneId === zone.id ? "Zona ativa da sala" : `ID: ${zone.id}` }}
                </span>
              </div>
              <button
                type="button"
                class="nh-tp-btn"
                @click="teleportToSpawn(zone.id, zone.name)"
              >
                Teleportar
              </button>
            </div>
          </div>
        </section>

        <!-- TAB 5: RANKING & PC FRACO -->
        <section v-else-if="activeTab === 'ranking'" class="nh-panel nh-ranking-panel">
          <div class="nh-ranking-grid">
            <!-- Left: Leaderboard + Personal Stats -->
            <div class="nh-rank-col">
              <div class="nh-stats-strip">
                <div class="nh-stat-box">
                  <span>SCORE ATUAL</span>
                  <strong class="nh-cyan">{{ formatNumber(nohesi.score) }}</strong>
                </div>
                <div class="nh-stat-box">
                  <span>MELHOR SCORE</span>
                  <strong>{{ formatNumber(nohesi.bestScore) }}</strong>
                </div>
                <div class="nh-stat-box">
                  <span>NEAR-MISSES</span>
                  <strong class="nh-violet">{{ nohesi.nearMisses }}</strong>
                </div>
                <div class="nh-stat-box">
                  <span>CLOSE CALLS</span>
                  <strong class="nh-crimson">{{ nohesi.closeCalls }}</strong>
                </div>
              </div>

              <div class="nh-lb-card">
                <div class="nh-lb-head">
                  <h3>Ranking ao Vivo da Sessão</h3>
                  <span>{{ nohesi.leaderboard.length }} jogadores</span>
                </div>

                <div v-if="nohesi.leaderboard.length === 0" class="nh-empty-box nh-empty-compact">
                  Ainda sem registos no ranking. Acelera acima de {{ nohesi.minScoreSpeedKmh }} km/h!
                </div>

                <div v-else class="nh-lb-table-wrap">
                  <table class="nh-lb-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Jogador</th>
                        <th class="num">Melhor Score</th>
                        <th class="num">Combo</th>
                        <th class="num">Near-Miss</th>
                        <th class="num">Velocidade</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="(row, idx) in nohesi.leaderboard"
                        :key="`${row.name || idx}-${idx}`"
                        :class="{ 'is-top': idx === 0, 'is-local': !!row.isLocal }"
                      >
                        <td class="num rank-cell">#{{ idx + 1 }}</td>
                        <td class="name-cell">{{ row.name || row.playerName || "Piloto" }}</td>
                        <td class="num score-cell">{{ formatNumber(row.bestScore ?? row.score) }}</td>
                        <td class="num mult-cell">{{ formatMult(row.multiplier) }}</td>
                        <td class="num">{{ row.nearMisses || 0 }}</td>
                        <td class="num">{{ Math.floor(Number(row.speedKmh) || 0) }} km/h</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <!-- Right: Local PC Optimization & HUD Layout -->
            <div class="nh-perf-col">
              <div class="nh-perf-card">
                <div class="nh-perf-head">
                  <div>
                    <span class="nh-control-label">DESEMPENHO LOCAL (PC FRACO)</span>
                    <h3>Otimização Adaptativa</h3>
                  </div>
                  <div class="nh-fps-badge" :class="fpsColorClass">
                    {{ nohesi.perf.fps || "--" }} FPS
                  </div>
                </div>

                <p class="nh-perf-desc">
                  Afeta apenas o teu computador. Mantém o jogo fluido sem alterar o tráfego dos outros jogadores.
                </p>

                <!-- Auto-FPS Toggle -->
                <div class="nh-perf-row">
                  <div>
                    <strong>Auto-FPS Adaptativo</strong>
                    <small>Alvo: {{ nohesi.perf.targetFps }} FPS · Boost atual: N{{ nohesi.perf.boostTier }}</small>
                  </div>
                  <button
                    type="button"
                    class="nh-toggle-btn"
                    :class="{ 'is-on': nohesi.perf.adaptiveFpsEnabled }"
                    @click="toggleAdaptiveFps"
                  >
                    {{ nohesi.perf.adaptiveFpsEnabled ? "ATIVADO" : "DESLIGADO" }}
                  </button>
                </div>

                <!-- Local Traffic Cap -->
                <div class="nh-perf-block">
                  <span class="nh-control-label">LIMITE LOCAL DE TRÁFEGO</span>
                  <div class="nh-cap-pills">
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

                <!-- Restore Graphics & Apply NoHesi HUD -->
                <div class="nh-perf-actions">
                  <button type="button" class="nh-big-btn nh-big-cyan" @click="applyNoHesiLayout">
                    Ativar Esquema HUD NoHesi
                  </button>
                  <button type="button" class="nh-big-btn nh-big-danger" @click="restoreOriginalGraphics">
                    Restaurar Gráficos Originais
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>

    <!-- Subtle Action Toast -->
    <div v-if="toast.visible" class="nh-toast" :class="'toast-' + toast.kind">
      {{ toast.text }}
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { nohesiMain, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

const { events } = useBridge()

const FALLBACK_IMG = "/ui/images/appDefault.png"

const TABS = [
  {
    id: "garage",
    label: "Garagem Rápida",
    sub: "Carros, reparo & faróis",
    icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="17.5" r="2.5"/></svg>',
  },
  {
    id: "traffic",
    label: "Tráfego & Modo",
    sub: "Presets, fluxo & velocidade",
    icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M5 6l7-4 7 4M5 18l7 4 7-4"/></svg>',
  },
  {
    id: "environment",
    label: "Ambiente & Hora",
    sub: "Noite, pôr do sol & chuva",
    icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  },
  {
    id: "spawns",
    label: "Spawns & Teleporte",
    sub: "Zonas da sala & PAs",
    icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  },
  {
    id: "ranking",
    label: "Ranking & PC Fraco",
    sub: "Placar, FPS & HUD",
    icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>',
  },
]

const GARAGE_CATEGORIES = [
  { id: "all", label: "Todos" },
  { id: "sport", label: "Desportivos" },
  { id: "jdm", label: "JDM" },
  { id: "mods", label: "Mods" },
]

const TRAFFIC_PRESETS = [
  {
    id: "chill_cruise",
    title: "Chill Cruise",
    tag: "RELAXADO",
    accent: "emerald",
    cars: 8,
    speed: 90,
    desc: "Tráfego leve para passeio noturno. Batidas não apagam o teu combo.",
  },
  {
    id: "nohesi_classic",
    title: "NoHesi Classic",
    tag: "RECOMENDADO",
    accent: "cyan",
    cars: 12,
    speed: 110,
    desc: "O equilíbrio original de cortar tráfego na autoestrada com precisão.",
  },
  {
    id: "insane_traffic",
    title: "Tráfego Insano",
    tag: "ALTA DENSIDADE",
    accent: "violet",
    cars: 18,
    speed: 135,
    desc: "Espaços curtos, velocidades altas e reflexos no limite.",
  },
  {
    id: "wrong_way_chaos",
    title: "Wrong-Way Chaos",
    tag: "CAOS TOTAL",
    accent: "crimson",
    cars: 20,
    speed: 150,
    desc: "Tráfego agressivo e imprevisível. Máximo risco e adrenalina.",
  },
]

const ENV_PRESETS = [
  {
    id: "midnight",
    title: "Meia-Noite",
    clock: "00:00",
    hour: 0.0,
    desc: "Night Highway com faróis acesos e luzes urbanas.",
  },
  {
    id: "sunset",
    title: "Pôr do Sol",
    clock: "18:00",
    hour: 18.0,
    desc: "Golden Hour quente com reflexos dourados no asfalto.",
  },
  {
    id: "day",
    title: "Dia Limpo",
    clock: "12:00",
    hour: 12.0,
    desc: "Céu limpo e máxima visibilidade para velocidade pura.",
  },
  {
    id: "rain",
    title: "Chuva / Nevoeiro",
    clock: "23:30",
    hour: 23.5,
    desc: "Atmosfera densa com nuvens carregadas e neblina.",
  },
]

const TRAFFIC_CAPS = [
  { val: 0, label: "Auto" },
  { val: 6, label: "6" },
  { val: 8, label: "8" },
  { val: 12, label: "12" },
]

const JDM_KEYS = new Set(["bx", "sunburst2", "covet", "pessima", "midsize", "miramar", "hopper"])
const SPORT_KEYS = new Set(["scintilla", "bolide", "etkc", "sbr", "bastion", "etk800", "vivace", "moonhawk", "barstow", "nine"])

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
  presetId: "nohesi_classic",
  activeSpawnZoneId: "default",
  isMultiplayer: false,
  spawnZones: [],
  leaderboard: [],
  perf: {
    fps: 0,
    boostTier: 0,
    adaptiveFpsEnabled: true,
    targetFps: 40,
    localMaxTraffic: 0,
    hasBackup: false,
  },
})

// Environment state
const env = ref({
  hour24: 0,
  play: false,
  time: 0.5,
})
let timeSliderTimer = null

// Garage state
const vehicles = ref([])
const vehiclesLoaded = ref(false)
const loadingVehicles = ref(false)
const garageSearch = ref("")
const garageCategory = ref("all")
const selectedCar = ref(null)
const carConfigs = ref([])
const loadingConfigs = ref(false)
const spawningVehicle = ref(false)

// Toast
const toast = ref({ visible: false, kind: "info", text: "" })
let toastTimer = null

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
  if (fps >= 45) return "fps-good"
  if (fps >= 30) return "fps-mid"
  return "fps-low"
})

const activePresetLabel = computed(() => {
  const found = TRAFFIC_PRESETS.find(p => p.id === nohesi.value.presetId)
  return found ? found.title : nohesi.value.presetId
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
  if (zones.length > 0) {
    return zones
  }
  return [{ id: "default", name: "Spawn Padrão da Autoestrada" }]
})

function isJdmCar(car) {
  const cat = String(car?.category || "").toLowerCase()
  const country = String(car?.country || "").toLowerCase()
  const key = String(car?.key || "").toLowerCase()
  return cat === "jdm" || country === "japan" || JDM_KEYS.has(key)
}

function isSportCar(car) {
  const cat = String(car?.category || "").toLowerCase()
  const key = String(car?.key || "").toLowerCase()
  return cat.includes("sport") || cat.includes("super") || SPORT_KEYS.has(key)
}

const filteredVehicles = computed(() => {
  const q = garageSearch.value.trim().toLowerCase()
  return vehicles.value.filter(car => {
    if (garageCategory.value === "mods" && !car.isMod) return false
    if (garageCategory.value === "jdm" && !isJdmCar(car)) return false
    if (garageCategory.value === "sport" && !isSportCar(car)) return false

    if (q) {
      const hay = `${car.name || ""} ${car.brand || ""} ${car.key || ""}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

function onImgError(event) {
  const img = event?.currentTarget
  if (!img) return
  img.onerror = null
  img.src = FALLBACK_IMG
}

function applyNoHesiPayload(data) {
  if (!data || typeof data !== "object") return

  nohesi.value.active = data.active !== false
  nohesi.value.score = Math.floor(Number(data.score) || 0)
  nohesi.value.bestScore = Math.floor(Number(data.bestScore) || 0)
  nohesi.value.multiplier = Number.isFinite(Number(data.multiplier)) ? Number(data.multiplier) : 1.0
  nohesi.value.speedKmh = Math.floor(Number(data.speedKmh) || 0)
  nohesi.value.minScoreSpeedKmh = Math.floor(Number(data.minScoreSpeedKmh) || 80)
  nohesi.value.nearMisses = Math.floor(Number(data.nearMisses) || 0)
  nohesi.value.closeCalls = Math.floor(Number(data.closeCalls) || 0)
  nohesi.value.trafficActive = !!data.trafficActive
  nohesi.value.trafficCount = Math.floor(Number(data.trafficCount) || 0)
  nohesi.value.configuredTrafficCount = Math.floor(Number(data.configuredTrafficCount) || 12)
  nohesi.value.trafficSpeedKmh = Math.floor(Number(data.trafficSpeedKmh) || 110)
  nohesi.value.presetId = data.presetId || "nohesi_classic"
  nohesi.value.activeSpawnZoneId = data.activeSpawnZoneId || "default"
  nohesi.value.isMultiplayer = !!data.isMultiplayer

  if (data.spawnZones !== undefined) {
    nohesi.value.spawnZones = toLuaArray(data.spawnZones)
  }
  if (data.leaderboard !== undefined) {
    nohesi.value.leaderboard = toLuaArray(data.leaderboard)
  }

  if (data.perf && typeof data.perf === "object") {
    nohesi.value.perf.fps = Math.floor(Number(data.perf.fps) || 0)
    nohesi.value.perf.boostTier = Math.floor(Number(data.perf.boostTier) || 0)
    nohesi.value.perf.adaptiveFpsEnabled = data.perf.adaptiveFpsEnabled !== false
    nohesi.value.perf.targetFps = Math.floor(Number(data.perf.targetFps) || 40)
    nohesi.value.perf.localMaxTraffic = Math.floor(Number(data.perf.localMaxTraffic) || 0)
    nohesi.value.perf.hasBackup = !!data.perf.hasBackup
  }
}

function onNoHesiUpdate(data) {
  applyNoHesiPayload(data)
}

async function selectTab(tabId) {
  setCEFTyping(false)
  activeTab.value = tabId
  if (tabId === "garage" && !vehiclesLoaded.value) {
    await loadVehicles()
  } else if (tabId === "environment") {
    await refreshEnvironment()
  }
}

// Navigation
let closingHub = false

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
async function loadVehicles() {
  if (loadingVehicles.value) return
  loadingVehicles.value = true
  try {
    const list = await nohesiOs.getVehicleCatalog()
    vehicles.value = toLuaArray(list)
    vehiclesLoaded.value = true
  } catch (err) {
    vehicles.value = []
  } finally {
    loadingVehicles.value = false
  }
}

async function openCarConfigs(car) {
  selectedCar.value = car
  carConfigs.value = []
  loadingConfigs.value = true
  try {
    const list = await nohesiOs.getVehicleConfigs(car.key)
    carConfigs.value = toLuaArray(list)
  } catch (err) {
    carConfigs.value = []
  } finally {
    loadingConfigs.value = false
  }
}

async function spawnVehicle(modelKey, configKey) {
  if (spawningVehicle.value) return
  spawningVehicle.value = true
  try {
    const res = await nohesiOs.spawnVehicle(modelKey, configKey || "")
    if (res && res.ok === false) {
      showToast(res.error || "Não foi possível trocar de veículo.", "error")
    } else {
      showToast("Veículo carregado na estrada!", "success")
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
    await nohesiMain.respawnStarterCar()
    showToast("Carro da sala restaurado!", "success")
  } catch (err) {
    showToast("Não foi possível restaurar o carro da sala.", "error")
  }
}

async function repairInPlace() {
  try {
    await nohesiOs.repairInPlace()
    showToast("Carro reparado no sítio!", "success")
  } catch (err) {
    showToast("Não foi possível reparar o carro.", "error")
  }
}

async function recoverToRoad() {
  try {
    await nohesiOs.recoverToRoad()
    showToast("Recuperado para a estrada!", "info")
  } catch (err) {
    showToast("Não foi possível recuperar o carro.", "error")
  }
}

async function setLights(mode) {
  lightMode.value = mode
  const labels = ["Faróis desligados", "Médios ligados", "Máximos ligados"]
  try {
    await nohesiOs.setLights(mode)
    showToast(labels[mode] || "Faróis atualizados", "info")
  } catch (err) {
    // ignore
  }
}

async function toggleHazards() {
  try {
    await nohesiOs.toggleHazards()
    showToast("Piscas alternados", "info")
  } catch (err) {
    // ignore
  }
}

// Traffic & Mode
async function applyPreset(presetId, title) {
  nohesi.value.presetId = presetId
  try {
    await nohesiMain.applyPreset(presetId)
    showToast(`Modo aplicado: ${title}`, "success")
  } catch (err) {
    showToast("Não foi possível aplicar o preset.", "error")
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
    await nohesiMain.spawnTraffic()
    showToast("A recarregar tráfego...", "info")
  } catch (err) {
    showToast("Não foi possível recarregar o tráfego.", "error")
  }
}

async function clearTraffic() {
  try {
    await nohesiMain.clearTraffic()
    showToast("Tráfego limpo.", "info")
  } catch (err) {
    showToast("Não foi possível limpar o tráfego.", "error")
  }
}

async function resetRun() {
  try {
    await nohesiMain.resetRun()
    showToast("Pontuação reiniciada.", "info")
  } catch (err) {
    showToast("Não foi possível reiniciar a pontuação.", "error")
  }
}

// Environment & Time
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
  env.value.play = !env.value.play
  try {
    await nohesiOs.setTimeHour(Number(env.value.hour24) || 0, env.value.play)
    showToast(env.value.play ? "Relógio em movimento" : "Relógio pausado", "info")
  } catch (err) {
    // ignore
  }
}

// Spawns
async function teleportToSpawn(zoneId, zoneName) {
  try {
    await nohesiMain.teleportToSpawn(zoneId)
    showToast(`Teleportado para ${zoneName || zoneId}`, "success")
  } catch (err) {
    showToast("Não foi possível teleportar.", "error")
  }
}

async function saveCurrentSpawn() {
  const name = newSpawnName.value.trim()
  if (!name) {
    showToast("Escreve um nome para o novo spawn.", "warn")
    return
  }
  setCEFTyping(false)
  try {
    await nohesiMain.saveCurrentSpawn(name)
    newSpawnName.value = ""
    showToast(`Spawn "${name}" guardado!`, "success")
  } catch (err) {
    showToast("Não foi possível guardar o spawn.", "error")
  }
}

// Performance & HUD Layout
async function toggleAdaptiveFps() {
  try {
    await nohesiMain.toggleAdaptiveFps()
  } catch (err) {
    // ignore
  }
}

async function setLocalTrafficCap(val, label) {
  try {
    await nohesiMain.setLocalTrafficCap(val)
    showToast(`Limite local de tráfego: ${label}`, "info")
  } catch (err) {
    // ignore
  }
}

async function restoreOriginalGraphics() {
  try {
    await nohesiMain.restoreOriginalGraphics()
    showToast("Gráficos originais restaurados!", "success")
  } catch (err) {
    showToast("Não foi possível restaurar os gráficos.", "error")
  }
}

async function applyNoHesiLayout() {
  try {
    await nohesiOs.applyNoHesiLayout()
    showToast("Esquema HUD NoHesi ativado!", "success")
  } catch (err) {
    showToast("Não foi possível ativar o esquema HUD NoHesi.", "error")
  }
}

async function loadSnapshot() {
  try {
    const snap = await nohesiOs.getHubSnapshot()
    if (snap && typeof snap === "object") {
      if (snap.nohesi) applyNoHesiPayload(snap.nohesi)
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
  if (event.key !== "Escape") return
  const target = event.target
  const tag = String(target?.tagName || "").toUpperCase()
  if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) {
    return
  }
  event.preventDefault()
  closeHub()
}

onMounted(() => {
  events.on("NoHesiUpdate", onNoHesiUpdate)
  window.addEventListener("keydown", onKeyDown)
  loadSnapshot()
  loadVehicles()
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
})
</script>

<style scoped>
.nh-hub-root {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  z-index: 50;
  pointer-events: all;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 16px 22px;
  gap: 14px;
  color: #edf3ff;
  font-family: "Segoe UI", Roboto, "Inter", Arial, sans-serif;
  background:
    radial-gradient(circle at 12% 0%, rgba(0, 229, 255, 0.14), transparent 36%),
    radial-gradient(circle at 90% 4%, rgba(168, 85, 247, 0.16), transparent 38%),
    rgba(7, 9, 14, 0.78);
  backdrop-filter: blur(14px);
  user-select: none;
  overflow: hidden;
}

.nh-hub-root * {
  box-sizing: border-box;
}

/* Top Bar */
.nh-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 76px 10px 16px;
  border-radius: 15px;
  background: rgba(12, 16, 28, 0.86);
  border: 1px solid rgba(0, 229, 255, 0.24);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  flex-shrink: 0;
}

.nh-top-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.nh-brand-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nh-brand-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #00e5ff;
  box-shadow: 0 0 12px #00e5ff;
}

.nh-brand-text {
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 2px;
  color: #ffffff;
}

.nh-brand-text strong {
  color: #00e5ff;
  text-shadow: 0 0 14px rgba(0, 229, 255, 0.7);
}

.nh-mode-pill {
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 1px;
}

.nh-mode-pill.is-mp {
  background: rgba(168, 85, 247, 0.22);
  border: 1px solid rgba(168, 85, 247, 0.6);
  color: #e9d5ff;
}

.nh-mode-pill.is-solo {
  background: rgba(0, 229, 255, 0.14);
  border: 1px solid rgba(0, 229, 255, 0.42);
  color: #8cf5ff;
}

/* Live Telemetry Strip */
.nh-telemetry-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 5px 14px;
  border-radius: 10px;
  background: rgba(7, 9, 14, 0.7);
  border: 1px solid rgba(148, 163, 184, 0.16);
  font-variant-numeric: tabular-nums;
}

.nh-tel-item {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.nh-tel-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.9px;
  color: #7e8fa9;
}

.nh-tel-val {
  font-size: 14px;
  font-weight: 900;
  font-family: Consolas, "Courier New", monospace;
  color: #ffffff;
}

.nh-tel-pill {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 900;
  font-family: Consolas, "Courier New", monospace;
  background: rgba(148, 163, 184, 0.16);
  color: #cbd5e1;
}

.nh-tel-pill.boost-1 {
  background: rgba(16, 185, 129, 0.22);
  color: #6ee7b7;
}

.nh-tel-pill.boost-2 {
  background: rgba(245, 158, 11, 0.24);
  color: #fde68a;
}

.nh-tel-divider {
  width: 1px;
  height: 16px;
  background: rgba(148, 163, 184, 0.2);
}

.nh-cyan { color: #00e5ff !important; }
.nh-violet { color: #c084fc !important; }
.nh-crimson { color: #ff2e55 !important; }
.fps-good { color: #10b981 !important; }
.fps-mid { color: #f59e0b !important; }
.fps-low { color: #ff2e55 !important; }

/* Top Right Actions */
.nh-top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nh-top-btn {
  padding: 8px 12px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(15, 23, 42, 0.72);
  color: #dbeafe;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.14s ease;
}

.nh-top-btn:hover {
  border-color: rgba(0, 229, 255, 0.65);
  color: #ffffff;
}

.nh-top-btn-pause {
  border-color: rgba(168, 85, 247, 0.55);
  background: rgba(168, 85, 247, 0.16);
  color: #e9d5ff;
}

.nh-top-btn-pause:hover {
  border-color: #a855f7;
  background: rgba(168, 85, 247, 0.28);
  color: #ffffff;
}

.nh-resume-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 10px;
  border: none;
  background: linear-gradient(135deg, #00e5ff 0%, #38bdf8 100%);
  color: #07090e;
  font-size: 12.5px;
  font-weight: 900;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 0 20px rgba(0, 229, 255, 0.42);
  transition: transform 0.14s ease, filter 0.14s ease;
}

.nh-resume-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.08);
}

.nh-resume-btn kbd {
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(7, 9, 14, 0.2);
  font-family: Consolas, "Courier New", monospace;
  font-size: 10px;
  font-weight: 900;
}

/* Main Body */
.nh-body {
  display: grid;
  grid-template-columns: 248px 1fr;
  gap: 14px;
  flex: 1;
  min-height: 0;
}

/* Sidebar */
.nh-sidebar {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 12px;
  border-radius: 15px;
  background: rgba(12, 16, 28, 0.84);
  border: 1px solid rgba(148, 163, 184, 0.16);
  min-height: 0;
}

.nh-nav-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nh-nav-btn {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid transparent;
  background: transparent;
  color: #94a3b8;
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;
}

.nh-nav-btn:hover {
  background: rgba(255, 255, 255, 0.04);
  color: #edf3ff;
}

.nh-nav-btn.is-active {
  background: linear-gradient(135deg, rgba(0, 229, 255, 0.16), rgba(168, 85, 247, 0.14));
  border-color: rgba(0, 229, 255, 0.55);
  color: #ffffff;
  box-shadow: 0 0 18px rgba(0, 229, 255, 0.16);
}

.nh-nav-icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: rgba(7, 9, 14, 0.65);
  color: #00e5ff;
  flex-shrink: 0;
}

.nh-nav-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nh-nav-copy strong {
  font-size: 13.5px;
  font-weight: 800;
}

.nh-nav-copy small {
  font-size: 11px;
  color: #7e8fa9;
}

.nh-side-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 11px;
  background: rgba(7, 9, 14, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.14);
}

.nh-side-stat {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
}

.nh-side-stat span {
  color: #7e8fa9;
}

.nh-side-stat strong {
  color: #edf3ff;
  font-weight: 800;
}

/* Content Stage */
.nh-content {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 18px 20px;
  border-radius: 15px;
  background: rgba(12, 16, 28, 0.84);
  border: 1px solid rgba(148, 163, 184, 0.16);
  overflow: hidden;
}

.nh-panel {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 14px;
}

.nh-section-head h2 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 800;
  color: #ffffff;
}

.nh-section-head p {
  margin: 0;
  font-size: 13px;
  color: #94a3b8;
}

/* GARAGE TAB */
.nh-action-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(7, 9, 14, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.nh-quick-btn {
  padding: 8px 13px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(15, 23, 42, 0.85);
  color: #edf3ff;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.14s ease;
}

.nh-quick-btn:hover {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.16);
}

.nh-quick-cyan {
  border-color: rgba(0, 229, 255, 0.6);
  background: rgba(0, 229, 255, 0.16);
  color: #8cf5ff;
}

.nh-quick-amber {
  border-color: rgba(245, 158, 11, 0.5);
  color: #fde68a;
}

.nh-lights-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px 3px 10px;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.24);
  margin-left: auto;
}

.nh-lights-label {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.9px;
  color: #7e8fa9;
  margin-right: 4px;
}

.nh-seg-btn {
  padding: 5px 9px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
}

.nh-seg-btn.is-active {
  background: rgba(0, 229, 255, 0.22);
  border-color: #00e5ff;
  color: #00e5ff;
}

.nh-garage-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.nh-search-wrap {
  position: relative;
  flex: 1;
  min-width: 240px;
}

.nh-search-wrap input {
  width: 100%;
  height: 40px;
  padding: 0 34px 0 14px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(7, 9, 14, 0.82);
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.nh-search-wrap input:focus {
  border-color: #00e5ff;
}

.nh-clear-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
  cursor: pointer;
}

.nh-cat-pills {
  display: flex;
  gap: 6px;
}

.nh-cat-btn {
  padding: 8px 13px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(7, 9, 14, 0.72);
  color: #94a3b8;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.nh-cat-btn.is-active {
  border-color: #a855f7;
  background: rgba(168, 85, 247, 0.22);
  color: #f3e8ff;
}

.nh-garage-split {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
  flex: 1;
  min-height: 0;
}

.nh-garage-split.has-drawer {
  grid-template-columns: 1fr 330px;
}

.nh-car-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 11px;
  overflow-y: auto;
  padding-right: 4px;
  align-content: start;
}

.nh-car-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(7, 9, 14, 0.76);
  color: #edf3ff;
  text-align: left;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease;
}

.nh-car-card:hover {
  transform: translateY(-2px);
  border-color: rgba(0, 229, 255, 0.6);
}

.nh-car-card.is-selected {
  border-color: #00e5ff;
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.28);
}

.nh-car-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: #0f172a;
  overflow: hidden;
}

.nh-car-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.nh-car-tags {
  position: absolute;
  top: 6px;
  left: 6px;
  display: flex;
  gap: 4px;
}

.nh-tag {
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.7px;
}

.nh-tag-violet { background: rgba(168, 85, 247, 0.9); color: #ffffff; }
.nh-tag-crimson { background: rgba(255, 46, 85, 0.9); color: #ffffff; }
.nh-tag-cyan { background: rgba(0, 229, 255, 0.9); color: #07090e; }

.nh-car-meta {
  display: flex;
  flex-direction: column;
  padding: 8px 10px;
  gap: 2px;
}

.nh-car-brand {
  font-size: 10px;
  font-weight: 700;
  color: #7e8fa9;
  text-transform: uppercase;
}

.nh-car-name {
  font-size: 13px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Config Drawer */
.nh-config-drawer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 13px;
  background: rgba(7, 9, 14, 0.88);
  border: 1px solid rgba(0, 229, 255, 0.35);
  min-height: 0;
  overflow: hidden;
}

.nh-drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.nh-drawer-brand {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #00e5ff;
  text-transform: uppercase;
}

.nh-drawer-title {
  margin: 2px 0 0;
  font-size: 17px;
  font-weight: 800;
}

.nh-icon-close {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: transparent;
  color: #cbd5e1;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.nh-drawer-hero {
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  overflow: hidden;
  background: #0f172a;
  flex-shrink: 0;
}

.nh-drawer-hero img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.nh-drive-now-btn {
  width: 100%;
  padding: 11px 14px;
  border-radius: 10px;
  border: none;
  background: linear-gradient(135deg, #00e5ff 0%, #a855f7 100%);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 900;
  letter-spacing: 0.9px;
  cursor: pointer;
  flex-shrink: 0;
}

.nh-drive-now-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.nh-drawer-subhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.8px;
  color: #7e8fa9;
}

.nh-drawer-loading {
  padding: 20px;
  text-align: center;
  font-size: 12.5px;
  color: #94a3b8;
}

.nh-config-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
  padding-right: 2px;
}

.nh-config-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 9px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(15, 23, 42, 0.65);
  color: #edf3ff;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}

.nh-config-row:hover {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.12);
}

.nh-config-row img {
  width: 54px;
  height: 34px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}

.nh-config-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.nh-config-copy strong {
  font-size: 12px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-config-copy span {
  font-size: 10px;
  color: #7e8fa9;
}

.nh-config-go {
  font-size: 11px;
  font-weight: 800;
  color: #00e5ff;
  flex-shrink: 0;
}

/* TRAFFIC TAB */
.nh-preset-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.nh-preset-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 18px;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(7, 9, 14, 0.72);
  color: #edf3ff;
  text-align: left;
  cursor: pointer;
  transition: all 0.16s ease;
}

.nh-preset-card:hover {
  transform: translateY(-2px);
}

.nh-preset-card.accent-emerald.is-active {
  border-color: #10b981;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.28), 0 0 26px rgba(16, 185, 129, 0.18);
}

.nh-preset-card.accent-cyan.is-active {
  border-color: #00e5ff;
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.28), 0 0 26px rgba(0, 229, 255, 0.2);
}

.nh-preset-card.accent-violet.is-active {
  border-color: #a855f7;
  box-shadow: 0 0 0 2px rgba(168, 85, 247, 0.3), 0 0 26px rgba(168, 85, 247, 0.22);
}

.nh-preset-card.accent-crimson.is-active {
  border-color: #ff2e55;
  box-shadow: 0 0 0 2px rgba(255, 46, 85, 0.3), 0 0 26px rgba(255, 46, 85, 0.22);
}

.nh-preset-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nh-preset-tag {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 1.1px;
  color: #94a3b8;
}

.nh-active-dot {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(0, 229, 255, 0.2);
  color: #00e5ff;
  font-size: 10px;
  font-weight: 900;
}

.nh-preset-card h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
}

.nh-preset-card p {
  margin: 0;
  font-size: 12.5px;
  color: #94a3b8;
  line-height: 1.4;
}

.nh-preset-specs {
  display: flex;
  gap: 10px;
  margin-top: auto;
  font-size: 12px;
  font-weight: 800;
  font-family: Consolas, "Courier New", monospace;
  color: #cbd5e1;
}

.nh-control-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.nh-control-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 13px;
  background: rgba(7, 9, 14, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.nh-control-label {
  font-size: 10.5px;
  font-weight: 900;
  letter-spacing: 1.1px;
  color: #7e8fa9;
}

.nh-stepper-big {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nh-step-btn {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(15, 23, 42, 0.85);
  color: #ffffff;
  font-size: 14px;
  font-weight: 900;
  cursor: pointer;
}

.nh-step-btn:hover {
  border-color: #00e5ff;
  color: #00e5ff;
}

.nh-step-readout {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-variant-numeric: tabular-nums;
}

.nh-step-readout strong {
  font-size: 26px;
  font-weight: 900;
  font-family: Consolas, "Courier New", monospace;
  line-height: 1;
}

.nh-step-readout span {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 3px;
}

.nh-traffic-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.nh-big-btn {
  padding: 12px 18px;
  border-radius: 11px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(15, 23, 42, 0.85);
  color: #edf3ff;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.15s ease;
}

.nh-big-btn:hover {
  border-color: #00e5ff;
  color: #ffffff;
}

.nh-big-cyan {
  border-color: rgba(0, 229, 255, 0.6);
  background: rgba(0, 229, 255, 0.18);
  color: #8cf5ff;
}

.nh-big-violet {
  border-color: rgba(168, 85, 247, 0.65);
  background: rgba(168, 85, 247, 0.24);
  color: #f3e8ff;
}

.nh-big-emerald {
  border-color: rgba(16, 185, 129, 0.65);
  background: rgba(16, 185, 129, 0.22);
  color: #6ee7b7;
}

.nh-big-danger {
  border-color: rgba(255, 46, 85, 0.55);
  background: rgba(255, 46, 85, 0.16);
  color: #fda4af;
}

/* ENVIRONMENT TAB */
.nh-env-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.nh-env-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(7, 9, 14, 0.78);
  color: #edf3ff;
  text-align: left;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease;
}

.nh-env-card:hover {
  transform: translateY(-2px);
  border-color: rgba(0, 229, 255, 0.6);
}

.nh-env-card.is-active {
  border-color: #00e5ff;
  box-shadow: 0 0 0 2px rgba(0, 229, 255, 0.28);
}

.nh-env-visual {
  height: 84px;
  width: 100%;
}

.env-midnight .nh-env-visual {
  background: linear-gradient(135deg, #050816 0%, #1e1b4b 55%, #00e5ff 135%);
}

.env-sunset .nh-env-visual {
  background: linear-gradient(135deg, #4c1d95 0%, #db2777 52%, #f59e0b 100%);
}

.env-day .nh-env-visual {
  background: linear-gradient(135deg, #0284c7 0%, #38bdf8 60%, #fef08a 115%);
}

.env-rain .nh-env-visual {
  background: linear-gradient(135deg, #0f172a 0%, #334155 58%, #64748b 100%);
}

.nh-env-copy {
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nh-env-time {
  font-size: 11px;
  font-weight: 900;
  font-family: Consolas, "Courier New", monospace;
  color: #00e5ff;
}

.nh-env-copy h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.nh-env-copy p {
  margin: 0;
  font-size: 12px;
  color: #94a3b8;
  line-height: 1.4;
}

.nh-time-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  border-radius: 14px;
  background: rgba(7, 9, 14, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.nh-time-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.nh-clock-display {
  font-size: 38px;
  font-weight: 900;
  font-family: Consolas, "Courier New", monospace;
  font-variant-numeric: tabular-nums;
  color: #ffffff;
  text-shadow: 0 0 18px rgba(0, 229, 255, 0.45);
}

.nh-time-slider {
  width: 100%;
  accent-color: #00e5ff;
  cursor: pointer;
}

.nh-time-marks {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #7e8fa9;
}

/* SPAWNS TAB */
.nh-save-spawn-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 18px;
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.14), rgba(0, 229, 255, 0.08));
  border: 1px solid rgba(168, 85, 247, 0.35);
  flex-wrap: wrap;
}

.nh-save-spawn-copy h3 {
  margin: 0 0 3px;
  font-size: 15.5px;
  font-weight: 800;
}

.nh-save-spawn-copy p {
  margin: 0;
  font-size: 12px;
  color: #cbd5e1;
}

.nh-save-spawn-form {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nh-save-spawn-form input {
  width: 240px;
  height: 42px;
  padding: 0 13px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(7, 9, 14, 0.85);
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.nh-save-spawn-form input:focus {
  border-color: #a855f7;
}

.nh-spawn-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.nh-spawn-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 12px;
  background: rgba(7, 9, 14, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.nh-spawn-row.is-active {
  border-color: rgba(0, 229, 255, 0.55);
  background: rgba(0, 229, 255, 0.08);
}

.nh-spawn-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-spawn-info strong {
  font-size: 14px;
  font-weight: 800;
}

.nh-spawn-info span {
  font-size: 11.5px;
  color: #7e8fa9;
}

.nh-tp-btn {
  padding: 8px 16px;
  border-radius: 9px;
  border: 1px solid rgba(0, 229, 255, 0.55);
  background: rgba(0, 229, 255, 0.16);
  color: #8cf5ff;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.nh-tp-btn:hover {
  background: #00e5ff;
  color: #07090e;
}

/* RANKING & PERF TAB */
.nh-ranking-grid {
  display: grid;
  grid-template-columns: 1.35fr 0.95fr;
  gap: 14px;
  flex: 1;
  min-height: 0;
}

.nh-rank-col,
.nh-perf-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.nh-stats-strip {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.nh-stat-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(7, 9, 14, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  font-variant-numeric: tabular-nums;
}

.nh-stat-box span {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.8px;
  color: #7e8fa9;
}

.nh-stat-box strong {
  font-size: 20px;
  font-weight: 900;
  font-family: Consolas, "Courier New", monospace;
}

.nh-lb-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  min-height: 0;
  padding: 15px 16px;
  border-radius: 13px;
  background: rgba(7, 9, 14, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.nh-lb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nh-lb-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.nh-lb-head span {
  font-size: 12px;
  color: #7e8fa9;
}

.nh-lb-table-wrap {
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

.nh-lb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.nh-lb-table th {
  text-align: left;
  padding: 8px 10px;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: #7e8fa9;
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
}

.nh-lb-table td {
  padding: 10px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
}

.nh-lb-table th.num,
.nh-lb-table td.num {
  text-align: right;
  font-family: Consolas, "Courier New", monospace;
}

.nh-lb-table tr.is-top .rank-cell,
.nh-lb-table tr.is-top .score-cell {
  color: #00e5ff;
  font-weight: 900;
}

.nh-lb-table tr.is-local {
  background: rgba(0, 229, 255, 0.08);
}

.name-cell {
  font-weight: 700;
}

.mult-cell {
  color: #c084fc;
  font-weight: 800;
}

/* Perf Card */
.nh-perf-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: 13px;
  background: rgba(7, 9, 14, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  flex: 1;
}

.nh-perf-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.nh-perf-head h3 {
  margin: 4px 0 0;
  font-size: 18px;
  font-weight: 800;
}

.nh-fps-badge {
  padding: 6px 12px;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.25);
  font-family: Consolas, "Courier New", monospace;
  font-size: 15px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}

.nh-perf-desc {
  margin: 0;
  font-size: 12.5px;
  color: #94a3b8;
  line-height: 1.45;
}

.nh-perf-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 11px;
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.nh-perf-row strong {
  display: block;
  font-size: 13.5px;
}

.nh-perf-row small {
  font-size: 11.5px;
  color: #94a3b8;
}

.nh-toggle-btn {
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(15, 23, 42, 0.9);
  color: #94a3b8;
  font-size: 11.5px;
  font-weight: 900;
  cursor: pointer;
}

.nh-toggle-btn.is-on {
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.24);
  color: #6ee7b7;
}

.nh-perf-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nh-cap-pills {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.nh-cap-btn {
  padding: 10px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(15, 23, 42, 0.72);
  color: #cbd5e1;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.nh-cap-btn.is-active {
  border-color: #00e5ff;
  background: rgba(0, 229, 255, 0.2);
  color: #00e5ff;
}

.nh-perf-actions {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin-top: auto;
}

/* Empty & Toast */
.nh-empty-box {
  flex: 1;
  display: grid;
  place-items: center;
  padding: 28px;
  color: #94a3b8;
  font-size: 13.5px;
  border-radius: 12px;
  border: 1px dashed rgba(148, 163, 184, 0.24);
  background: rgba(7, 9, 14, 0.45);
}

.nh-empty-compact {
  padding: 22px;
}

.nh-toast {
  position: fixed;
  right: 26px;
  bottom: 24px;
  z-index: 90;
  padding: 10px 16px;
  border-radius: 11px;
  font-size: 13px;
  font-weight: 800;
  background: rgba(12, 16, 28, 0.94);
  border: 1px solid rgba(0, 229, 255, 0.6);
  color: #edf3ff;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
}

.nh-toast.toast-success {
  border-color: #10b981;
  color: #6ee7b7;
}

.nh-toast.toast-warn {
  border-color: #f59e0b;
  color: #fde68a;
}

.nh-toast.toast-error {
  border-color: #ff2e55;
  color: #fecdd3;
}

/* Scrollbars */
.nh-car-grid::-webkit-scrollbar,
.nh-config-list::-webkit-scrollbar,
.nh-spawn-list::-webkit-scrollbar,
.nh-lb-table-wrap::-webkit-scrollbar {
  width: 6px;
}

.nh-car-grid::-webkit-scrollbar-thumb,
.nh-config-list::-webkit-scrollbar-thumb,
.nh-spawn-list::-webkit-scrollbar-thumb,
.nh-lb-table-wrap::-webkit-scrollbar-thumb {
  background: rgba(0, 229, 255, 0.32);
  border-radius: 99px;
}

@media (max-width: 1380px) {
  .nh-telemetry-strip {
    display: none;
  }
}

@media (max-width: 1180px) {
  .nh-env-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .nh-ranking-grid {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
}
</style>
