<template>
  <div ref="rootRef" class="nh-main-root" @click="closeSpawnMenu">
    <!-- Full-Bleed Dynamic Crossfading Midnight Backdrop -->
    <div class="nh-bg-layer" aria-hidden="true">
      <img
        v-for="item in BACKDROP_LAYERS"
        :key="item.key"
        class="nh-bg-img"
        :class="{ 'is-active': activeBackdropKey === item.key && !showGradedCustomBackdrop }"
        :src="item.url"
        alt=""
        decoding="async"
        draggable="false"
      />
      <img
        v-if="showGradedCustomBackdrop"
        :key="selectedLevel.levelName"
        class="nh-bg-img nh-bg-img-custom is-active"
        :src="selectedLevel.preview"
        alt=""
        decoding="async"
        draggable="false"
        @error="markPreviewFailed(selectedLevel.preview)"
      />
      <!-- Exact Launcher v6.4 Dual Directional Carbon Scrim (Zero Blur) -->
      <div class="nh-bg-scrim-v" />
      <div class="nh-bg-scrim-h" />
    </div>

    <!-- 56px Top Bar (Launcher v6.4 TitleBar Mirror) -->
    <header class="nh-topbar">
      <span :key="sweepKey" class="nh-top-sweep nh-topbar-sweep" aria-hidden="true" />

      <div class="nh-topbar-brand">
        <span class="nh-brand-bar" aria-hidden="true" />
        <span class="nh-wordmark">NOHESI</span>
        <span class="nh-version-tag nh-mono">v6.5.0</span>
      </div>

      <nav class="nh-topbar-actions nh-gp-scope" aria-label="Ações de sistema">
        <button
          type="button"
          class="nh-top-btn"
          @click="openBeamMP('menu.beammp.servers')"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <path d="M12 3a14 14 0 0 1 3.6 9 14 14 0 0 1-3.6 9 14 14 0 0 1-3.6-9A14 14 0 0 1 12 3z" />
          </svg>
          <span>Servidores BeamMP</span>
        </button>

        <button
          type="button"
          class="nh-top-btn"
          @click="openOptions"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>Opções</span>
        </button>

        <button
          type="button"
          class="nh-top-btn"
          @click="openVanillaMenu"
        >
          <span>Menu Clássico</span>
        </button>

        <span class="nh-top-sep" aria-hidden="true" />

        <button
          type="button"
          class="nh-top-btn nh-top-quit"
          :class="{ 'is-confirming': confirmQuit }"
          @click="handleQuitClick"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            <line x1="12" y1="2" x2="12" y2="12" />
          </svg>
          <span>{{ confirmQuit ? "Confirmar Saída?" : "Sair" }}</span>
        </button>
      </nav>
    </header>

    <!-- Unified Viewport-Locked Editorial Stage (1:1 Launcher HomeScreen Mirror) -->
    <main class="nh-main-stage nh-gp-scope">
      <!-- Left Editorial Stage (UNBOXED over Midnight Backdrop) -->
      <div class="nh-editorial-col">
        <!-- Top/Mid Editorial Title & 1-Line Telemetry Strip -->
        <div class="nh-hero-block">
          <div class="nh-kicker-row">
            <span class="nh-kicker-bar" aria-hidden="true" />
            <span class="nh-kicker-text">AUTOESTRADA MULTIPLAYER · NOHESI OS</span>
          </div>

          <div class="nh-title-stack">
            <h1 class="nh-hero-title">
              {{ selectedLevel ? selectedLevel.title : (loadingLevels ? "A carregar mapas..." : "Autoestrada NoHesi") }}
            </h1>
            <p class="nh-hero-sub">{{ activeMapSubtitle }}</p>
          </div>

          <!-- Compact 1-Line Clickable Telemetry Strip (Spawn · Carro · BeamMP) -->
          <div class="nh-telemetry-strip" role="navigation" aria-label="Resumo rápido da sessão">
            <button
              type="button"
              class="nh-tele-item"
              title="Alterar ponto de spawn em Jogar Solo"
              @click="focusSoloSpawn"
            >
              <svg class="nh-tele-icon is-accent" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 1 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span class="nh-tele-label">{{ selectedSpawnLabel || "Spawn padrão" }}</span>
            </button>

            <button
              type="button"
              class="nh-tele-item"
              title="Alterar carro inicial em Jogar Solo"
              @click="setSection('solo')"
            >
              <svg class="nh-tele-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                <path d="M5 17h14M6 17l1.5-6h9L18 17M7.5 11l1.2-3.2A2 2 0 0 1 10.6 6.5h2.8a2 2 0 0 1 1.9 1.3L16.5 11" />
                <circle cx="7.5" cy="17" r="1.5" />
                <circle cx="16.5" cy="17" r="1.5" />
              </svg>
              <span class="nh-tele-label">{{ selectedStarterLabel }}</span>
            </button>

            <button
              type="button"
              class="nh-tele-item"
              title="Ir para ligação multiplayer BeamMP"
              @click="setSection('online')"
            >
              <span class="nh-status-dot" :class="beammpStatusClass" aria-hidden="true" />
              <span class="nh-tele-label">{{ beammpStatusLabel }}</span>
            </button>
          </div>
        </div>

        <!-- Bottom-Left 4-Map Dark Thumbnail Strip -->
        <div class="nh-strip-section">
          <div class="nh-strip-head">
            <span class="nh-kicker">MAPA DA SESSÃO</span>
            <button
              v-if="levels.length > 0"
              type="button"
              class="nh-all-maps-link"
              @click="openMapPicker"
            >
              Todos os mapas ({{ levels.length }}) →
            </button>
          </div>

          <div v-if="loadingLevels" class="nh-map-strip nh-map-strip-skeleton">
            <div v-for="n in 4" :key="n" class="nh-strip-placeholder" />
          </div>

          <div v-else-if="featuredLevels.length > 0" class="nh-map-strip" data-gp-inset>
            <button
              v-for="lvl in featuredLevels"
              :key="lvl.levelName"
              type="button"
              class="nh-strip-card"
              :class="{ 'is-selected': selectedLevel?.levelName === lvl.levelName }"
              :title="lvl.title"
              data-gp-inset
              @click="selectLevel(lvl)"
            >
              <img
                class="nh-strip-img"
                :class="{ 'is-graded': isGradedCardPreview(lvl) }"
                :src="getCardThumbUrl(lvl)"
                :alt="getShortMapLabel(lvl)"
                loading="lazy"
                decoding="async"
                @error="markPreviewFailed(lvl.preview)"
              />
              <span class="nh-strip-scrim" aria-hidden="true" />
              <span
                v-if="selectedLevel?.levelName === lvl.levelName"
                class="nh-strip-active-bar"
                aria-hidden="true"
              />
              <div class="nh-strip-copy">
                <span class="nh-strip-title">{{ getShortMapLabel(lvl) }}</span>
              </div>
            </button>
          </div>

          <div v-else class="nh-empty-strip">
            Nenhum mapa detetado. Abre o Menu Clássico para verificar os níveis.
          </div>
        </div>
      </div>

      <!-- Right Compact Floating Launch Card (380-420px) -->
      <aside class="nh-launch-card">
        <div class="nh-launch-head">
          <span class="nh-kicker">CENTRO DE LANÇAMENTO</span>
          <span class="nh-launch-meta nh-mono">
            {{ activeSection === "online" ? `:${serverPort || "30814"}` : `${currentSpawns.length || 1} spawn${currentSpawns.length === 1 ? "" : "s"}` }}
          </span>
        </div>

        <!-- Sliding Segmented Mode Switcher (Jogar Online · Jogar Solo) -->
        <div class="nh-seg-switch" role="tablist" aria-label="Modo de jogo">
          <span
            class="nh-seg-thumb"
            :style="{ transform: `translate3d(${activeSection === 'online' ? '0%' : '100%'}, 0, 0)` }"
            aria-hidden="true"
          />
          <button
            type="button"
            role="tab"
            class="nh-seg-btn"
            :class="{ 'is-active': activeSection === 'online' }"
            :aria-selected="activeSection === 'online'"
            @click="setSection('online')"
          >
            <span
              class="nh-seg-dot"
              :class="{ 'is-online': beammp.launcherConnected }"
              aria-hidden="true"
            />
            <span>Jogar Online</span>
          </button>

          <button
            type="button"
            role="tab"
            class="nh-seg-btn"
            :class="{ 'is-active': activeSection === 'solo' }"
            :aria-selected="activeSection === 'solo'"
            @click="setSection('solo')"
          >
            <span>Jogar Solo</span>
          </button>
        </div>

        <Transition name="nh-panel-glide" mode="out-in" @after-enter="focusActiveTab">
          <!-- ONLINE / BEAMMP MODE -->
          <div v-if="activeSection === 'online'" key="online" class="nh-card-body">
            <div class="nh-online-status-row">
              <div class="nh-status-tag" :class="beammpStatusClass">
                <span class="nh-status-dot" :class="beammpStatusClass" aria-hidden="true" />
                <span>{{ beammpStatusLabel }}</span>
              </div>
              <button
                type="button"
                class="nh-paste-chip"
                title="Ler IP:Porta ou convite da área de transferência"
                @click="pasteFromClipboard"
              >
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>Colar IP</span>
              </button>
            </div>

            <div class="nh-ip-row">
              <label class="nh-input-block nh-input-ip">
                <span class="nh-field-label">ENDEREÇO IP / DOMÍNIO</span>
                <input
                  v-model.trim="serverIp"
                  type="text"
                  class="nh-input nh-mono"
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
                  class="nh-input nh-mono"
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
                  {{ cancellingMp ? "A cancelar..." : "Cancelar" }}
                </button>
                <button
                  v-if="mpFeedback.showLoginHint && !joiningMp"
                  type="button"
                  class="nh-banner-action"
                  @click="openBeamMP('menu.beammp.login')"
                >
                  Conta →
                </button>
              </div>
            </div>

            <!-- Primary Pure White CTA -->
            <button
              type="button"
              class="nh-cta"
              data-gp-initial
              :disabled="connectingMp || joiningMp"
              @click="connectServer"
            >
              <span class="nh-cta-main">{{ mpCtaLabel }}</span>
              <span class="nh-cta-meta nh-mono">{{ displayAddress }}</span>
            </button>

            <!-- Compact 2-Button Footer Row -->
            <div class="nh-secondary-row">
              <button
                type="button"
                class="nh-sub-btn"
                @click="openBeamMP('menu.beammp.servers')"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <path d="M12 3a14 14 0 0 1 3.6 9 14 14 0 0 1-3.6 9 14 14 0 0 1-3.6-9A14 14 0 0 1 12 3z" />
                </svg>
                <span>Servidores</span>
              </button>

              <button
                type="button"
                class="nh-sub-btn"
                @click="openBeamMP('menu.beammp.login')"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>Conta BeamMP</span>
              </button>
            </div>
          </div>

          <!-- SOLO MODE -->
          <div v-else key="solo" class="nh-card-body">
            <!-- Spawn Point Picker (< Custom CEF Dropdown >) -->
            <div class="nh-field-group">
              <div class="nh-field-head">
                <span class="nh-field-label">PONTO DE SPAWN</span>
                <span v-if="currentSpawns.length > 1" class="nh-field-counter nh-mono">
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
                  <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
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
                        <span class="nh-dropdown-opt-idx nh-mono">{{ String(idx + 1).padStart(2, "0") }}</span>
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
                  <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                    <path d="M6 3.5L10.5 8L6 12.5" />
                  </svg>
                </button>
              </div>
            </div>

            <!-- Compact 2x3 Starter Car Grid -->
            <div class="nh-field-group">
              <span class="nh-field-label">CARRO INICIAL</span>
              <div class="nh-car-grid" role="radiogroup" aria-label="Carro Inicial">
                <button
                  v-for="car in STARTER_CARS"
                  :key="car.key"
                  type="button"
                  role="radio"
                  :aria-checked="selectedStarterCar === car.key"
                  class="nh-car-pill"
                  :class="{ 'is-active': selectedStarterCar === car.key }"
                  @click="selectedStarterCar = car.key"
                >
                  {{ car.label }}
                </button>
              </div>
            </div>

            <!-- Inline Solo Error Banner -->
            <div v-if="soloError" class="nh-banner nh-banner-error" role="alert">
              <span class="nh-banner-text">{{ soloError }}</span>
            </div>

            <!-- Primary Pure White CTA -->
            <button
              type="button"
              class="nh-cta"
              data-gp-initial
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
          </div>
        </Transition>
      </aside>
    </main>

    <!-- 40px Telemetry Footer (Launcher v6.4 StatusFooter Mirror) -->
    <footer class="nh-footer">
      <div class="nh-footer-left">
        <span class="nh-footer-status">
          <span class="nh-status-dot" :class="beammpStatusClass" aria-hidden="true" />
          <span class="nh-footer-status-text">{{ beammpStatusLabel }}</span>
        </span>
        <span class="nh-footer-sep" aria-hidden="true">·</span>
        <span class="nh-footer-hint">ESC / F9 · NoHesi OS em jogo</span>
      </div>

      <div v-if="inputMode !== 'keyboard'" class="nh-footer-gp" aria-label="Atalhos de comando ou volante">
        <span class="nh-gp-device">
          <span class="nh-gp-device-dot" aria-hidden="true" />
          <span>{{ inputMode === "g29" ? "Logitech G29" : "DualSense" }}</span>
        </span>
        <span class="nh-gp-chip"><kbd>D-Pad</kbd> Navegar</span>
        <span class="nh-gp-chip"><kbd>{{ inputMode === "g29" ? "L1/R1 · Patilhas" : "L1/R1" }}</kbd> Online · Solo</span>
        <span class="nh-gp-chip"><kbd>✕</kbd> Selecionar</span>
        <span class="nh-gp-chip"><kbd>○</kbd> Voltar</span>
      </div>

      <div v-else class="nh-footer-kb" aria-hidden="true">
        <span class="nh-kb-chip"><kbd>ENTER</kbd> Lançar</span>
        <span class="nh-footer-sep">·</span>
        <span class="nh-kb-chip"><kbd>ESC</kbd> Fechar Popups</span>
      </div>
    </footer>

    <!-- All Maps Carbon Modal -->
    <Transition name="nh-modal-fade">
      <div
        v-if="showAllMaps"
        class="nh-modal-backdrop"
        @click.self="closeMapPicker"
      >
        <div
          class="nh-modal-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Catálogo de Mapas"
          data-gp-modal
          @click.stop
        >
          <header class="nh-modal-head">
            <div>
              <span class="nh-kicker">CATÁLOGO DE NÍVEIS</span>
              <h2 class="nh-modal-title">Todos os Mapas ({{ levels.length }})</h2>
            </div>

            <button
              type="button"
              class="nh-modal-close"
              @click="closeMapPicker"
            >
              <span>Fechar</span>
              <kbd>{{ inputMode === "keyboard" ? "ESC" : "○" }}</kbd>
            </button>
          </header>

          <div class="nh-modal-search-bar">
            <svg class="nh-search-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
            </svg>
            <input
              ref="mapSearchInputRef"
              v-model="mapSearch"
              type="text"
              class="nh-search-input"
              placeholder="Pesquisar mapa por nome ou chave..."
              autocomplete="off"
              spellcheck="false"
              @focus="setCEFTyping(true)"
              @blur="setCEFTyping(false)"
            />
            <span class="nh-search-count nh-mono">
              {{ filteredAllLevels.length }}/{{ levels.length }}
            </span>
            <button
              v-if="mapSearch"
              type="button"
              class="nh-search-clear"
              @click="mapSearch = ''"
            >
              Limpar
            </button>
          </div>

          <div class="nh-modal-body">
            <div v-if="filteredAllLevels.length === 0" class="nh-empty-box">
              Nenhum mapa corresponde à pesquisa.
            </div>

            <div v-else class="nh-modal-grid" data-gp-inset>
              <button
                v-for="lvl in filteredAllLevels"
                :key="lvl.levelName"
                type="button"
                class="nh-modal-map-card"
                :class="{ 'is-selected': selectedLevel?.levelName === lvl.levelName }"
                data-gp-inset
                @click="chooseLevelFromList(lvl)"
              >
                <div class="nh-modal-thumb">
                  <img
                    :class="{ 'is-graded': isGradedCardPreview(lvl) }"
                    :src="getCardThumbUrl(lvl)"
                    :alt="lvl.title"
                    loading="lazy"
                    decoding="async"
                    @error="markPreviewFailed(lvl.preview)"
                  />
                  <span class="nh-modal-thumb-scrim" aria-hidden="true" />
                  <span
                    v-if="selectedLevel?.levelName === lvl.levelName"
                    class="nh-modal-active-tag"
                  >
                    ATIVO
                  </span>
                </div>
                <div class="nh-modal-card-info">
                  <span class="nh-modal-card-name">{{ lvl.title }}</span>
                  <span class="nh-modal-card-meta nh-mono">
                    {{ lvl.spawnPoints.length > 0 ? `${lvl.spawnPoints.length} spawns` : "Spawn padrão" }}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, onMounted, onUnmounted, ref } from "vue"
import { useBridge } from "@/bridge"
import { nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"
import {
  clearLoadingContext,
  MAP_BANNERS,
  resolveMapBanner,
  setLoadingContext,
} from "../shared/loadingContext.js"
import { inputMode, useGamepadNav } from "../shared/useGamepadNav.js"
import { playUiTab } from "../shared/uiSfx.js"

const FALLBACK_IMG = MAP_BANNERS.hero

const BACKDROP_LAYERS = [
  { key: "hero", url: MAP_BANNERS.hero },
  { key: "shutoko", url: MAP_BANNERS.shutoko },
  { key: "west_coast_usa", url: MAP_BANNERS.west_coast_usa },
  { key: "italy", url: MAP_BANNERS.italy },
  { key: "hirochi_raceway", url: MAP_BANNERS.hirochi_raceway },
]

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
const mapSearchInputRef = ref(null)
const isMainMenuOpen = ref(true)
const activeSection = ref("solo")
const sweepKey = ref(0)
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

function resolveLevelBannerKey(lvl) {
  if (!lvl) return "hero"
  if (lvl.isShutoko) return "shutoko"
  const resolved = resolveMapBanner(lvl.levelName || lvl.title || "")
  if (resolved === MAP_BANNERS.shutoko) return "shutoko"
  if (resolved === MAP_BANNERS.west_coast_usa) return "west_coast_usa"
  if (resolved === MAP_BANNERS.italy) return "italy"
  if (resolved === MAP_BANNERS.hirochi_raceway) return "hirochi_raceway"
  return "hero"
}

function getLevelBannerUrl(lvl) {
  const key = resolveLevelBannerKey(lvl)
  return MAP_BANNERS[key] || MAP_BANNERS.hero
}

function isGradedCardPreview(lvl) {
  if (!lvl) return false
  const key = resolveLevelBannerKey(lvl)
  if (key !== "hero") return false
  return Boolean(lvl.preview && !failedPreviews.value[lvl.preview])
}

function getCardThumbUrl(lvl) {
  if (!lvl) return FALLBACK_IMG
  const key = resolveLevelBannerKey(lvl)
  if (key !== "hero") return MAP_BANNERS[key]
  if (lvl.preview && !failedPreviews.value[lvl.preview]) {
    return lvl.preview
  }
  return FALLBACK_IMG
}

function getShortMapLabel(lvl) {
  if (!lvl) return ""
  const key = resolveLevelBannerKey(lvl)
  if (key === "shutoko") return "Shutoko C1"
  if (key === "west_coast_usa") return "West Coast"
  if (key === "italy") return "Italy"
  if (key === "hirochi_raceway") return "Hirochi"
  return lvl.title || lvl.levelName || ""
}

function setSection(section) {
  if (activeSection.value !== section) {
    playUiTab()
    sweepKey.value += 1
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

function focusSoloSpawn() {
  setSection("solo")
  if (currentSpawns.value.length > 0) {
    nextTick(() => {
      spawnMenuOpen.value = true
    })
  }
}

function openMapPicker() {
  spawnMenuOpen.value = false
  showAllMaps.value = true
  mapSearch.value = ""
  nextTick(() => {
    if (inputMode.value === "keyboard") {
      mapSearchInputRef.value?.focus?.()
    } else {
      focusActiveTab()
    }
  })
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
  nextTick(() => focusActiveTab())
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

const activeBackdropKey = computed(() => resolveLevelBannerKey(selectedLevel.value))

const showGradedCustomBackdrop = computed(() => {
  const lvl = selectedLevel.value
  if (!lvl) return false
  return (
    activeBackdropKey.value === "hero" &&
    Boolean(lvl.preview) &&
    !failedPreviews.value[lvl.preview]
  )
})

const currentSpawns = computed(() => {
  return toLuaArray(selectedLevel.value?.spawnPoints)
})

const heroSpawnCaption = computed(() => {
  const count = currentSpawns.value.length
  if (count === 0) return "Spawn padrão do mapa"
  if (count === 1) return "1 ponto de spawn disponível"
  return `${count} pontos de spawn disponíveis`
})

const activeMapSubtitle = computed(() => {
  const lvl = selectedLevel.value
  if (!lvl) return "Autoestrada de alta densidade com telemetria em tempo real"
  const key = resolveLevelBannerKey(lvl)
  if (key === "shutoko") {
    return "Autoestrada elevada de Tóquio · Alta velocidade & cortes noturnos"
  }
  if (key === "west_coast_usa") {
    return "Autoestrada costeira, túneis urbanos e vias rápidas na Califórnia"
  }
  if (key === "italy") {
    return "Estradas costeiras de alta velocidade e autoestrada mediterrânica"
  }
  if (key === "hirochi_raceway") {
    return "Circuito técnico de alta velocidade e retas para testes de desempenho"
  }
  return `Sessão BeamNG personalizada · ${heroSpawnCaption.value}`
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
    clearLoadingContext()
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

  const lvl = selectedLevel.value
  setLoadingContext({
    reset: true,
    levelKey: lvl ? (lvl.isShutoko ? "shutoko" : lvl.levelName) : "",
    mapName: lvl?.title || "",
    spawnName: "",
    mode: "multiplayer",
    targetLabel: `${finalIp}:${finalPort}`,
    bannerUrl: lvl ? getLevelBannerUrl(lvl) : MAP_BANNERS.hero,
  })

  armJoinWatchdog(JOIN_WATCHDOG_MS)
  startJoinPoll()

  try {
    const res = await nohesiOs.connectBeamMP(finalIp, finalPort, "NoHesi Server")
    if (!res?.ok) {
      clearJoinTimers()
      joiningMp.value = false
      clearLoadingContext()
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
    clearLoadingContext()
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

  setLoadingContext({
    reset: true,
    levelKey: lvl.isShutoko ? "shutoko" : lvl.levelName,
    mapName: lvl.title || lvl.levelName,
    spawnName: selectedSpawnLabel.value || "",
    mode: "solo",
    targetLabel: selectedStarterLabel.value || "",
    bannerUrl: getLevelBannerUrl(lvl),
  })

  try {
    const res = await nohesiOs.startSolo(
      lvl.levelName,
      selectedSpawn.value || "",
      selectedStarterCar.value || "etkc",
    )
    if (res?.ok === false) {
      clearLoadingContext()
      setSoloError(res.error || "Não foi possível iniciar o mapa selecionado.")
    }
  } catch (err) {
    clearLoadingContext()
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

  // Pre-entry menu stays mounted cleanly on idle ESC (never closes the pre-entry route)
  setCEFTyping(false)
}

onMounted(() => {
  mainBg?.value?.pause?.()
  window.addEventListener("keydown", onKeyDown)
  events?.on?.("LoadingInfo", onBeamMPLoadingInfo)
  events?.on?.("onBeamMPDownloadSecurityPrompt", onBeamMPDownloadSecurityPrompt)
  events?.on?.("onBeamMPServerJoined", onBeamMPServerJoined)
  events?.on?.("onBeamMPLauncherConnectionLost", onBeamMPLauncherConnectionLost)
  loadInitialData()
})

onUnmounted(() => {
  isUnmounted = true
  clearJoinTimers()
  mainBg?.value?.play?.()
  window.removeEventListener("keydown", onKeyDown)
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
  display: flex;
  flex-direction: column;
  pointer-events: all;
  box-sizing: border-box;
  overflow: hidden;
  background-color: #090b0e;
  color: #f4f6f8;
  font-family: var(--nh-font, "Inter", "Segoe UI", Roboto, Arial, sans-serif);
  user-select: none;
}

.nh-main-root *,
.nh-main-root *::before,
.nh-main-root *::after {
  box-sizing: border-box;
}

/* ==================== Dynamic Full-Bleed Backdrop ==================== */
.nh-bg-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  background-color: #090b0e;
  z-index: 0;
}

.nh-bg-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
  opacity: 0;
  will-change: opacity;
  transition: opacity 450ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-bg-img.is-active {
  opacity: 1;
}

.nh-bg-img-custom {
  filter: brightness(0.46) contrast(1.1) saturate(0.72);
}

.nh-bg-scrim-v {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(9, 11, 14, 0.42) 0%,
    rgba(9, 11, 14, 0.12) 28%,
    rgba(9, 11, 14, 0.22) 65%,
    rgba(9, 11, 14, 0.84) 100%
  );
}

.nh-bg-scrim-h {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    #090b0e 0%,
    rgba(9, 11, 14, 0.86) 34%,
    rgba(9, 11, 14, 0.4) 68%,
    rgba(9, 11, 14, 0.72) 100%
  );
}

/* ==================== 56px Top Bar (Launcher v6.4 Mirror) ==================== */
.nh-topbar {
  position: relative;
  z-index: 20;
  height: 56px;
  flex-shrink: 0;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background-color: #0b0e13;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.nh-topbar-sweep {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 2;
}

.nh-topbar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.nh-brand-bar {
  width: 3px;
  height: 18px;
  border-radius: 1px;
  background-color: #e11d48;
  flex-shrink: 0;
}

.nh-wordmark {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.18em;
  line-height: 1;
  color: #f4f6f8;
  text-transform: uppercase;
}

.nh-version-tag {
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #141821;
  font-size: 10.5px;
  font-weight: 600;
  color: #94a3b8;
}

.nh-topbar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.nh-top-btn {
  height: 34px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background-color: #10141c;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-top-btn:hover {
  border-color: rgba(255, 255, 255, 0.24);
  background-color: #161c28;
  color: #ffffff;
}

.nh-top-btn:active {
  transform: scale(0.97);
}

.nh-top-sep {
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background-color: rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nh-top-quit {
  border-color: rgba(255, 255, 255, 0.08);
  background-color: transparent;
  color: #94a3b8;
}

.nh-top-quit:hover {
  border-color: rgba(225, 29, 72, 0.45);
  background-color: rgba(225, 29, 72, 0.14);
  color: #fecdd3;
}

.nh-top-quit.is-confirming {
  border-color: #e11d48;
  background-color: rgba(225, 29, 72, 0.22);
  color: #ffffff;
}

/* ==================== Unified Stage (clamp(1120px, 88vw, 1760px)) ==================== */
.nh-main-stage {
  position: relative;
  z-index: 10;
  flex: 1;
  min-height: 0;
  width: clamp(1120px, 88vw, 1760px);
  max-width: calc(100% - 48px);
  margin: 0 auto;
  padding: clamp(20px, 3vh, 36px) 0;
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: clamp(28px, 3vw, 56px);
}

/* ==================== Left Editorial Stage (Unboxed) ==================== */
.nh-editorial-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
}

.nh-hero-block {
  margin: auto 0;
  max-width: 740px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}

.nh-kicker-row {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.nh-kicker-bar {
  width: 3px;
  height: 14px;
  border-radius: 1px;
  background-color: #e11d48;
  flex-shrink: 0;
}

.nh-kicker-text {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #cbd5e1;
}

.nh-title-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: 100%;
}

.nh-hero-title {
  margin: 0;
  font-size: clamp(36px, 2.8vw, 44px);
  font-weight: 900;
  line-height: 1.06;
  letter-spacing: -0.025em;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nh-hero-sub {
  margin: 0;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.4;
  color: #cbd5e1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Single Compact 1-Line Telemetry Strip */
.nh-telemetry-strip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0d1016;
}

.nh-tele-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 7px 12px;
  border: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  background: transparent;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.nh-tele-item:first-child {
  border-left: 0;
  color: #f4f6f8;
}

.nh-tele-item:hover {
  background-color: #161c28;
  color: #ffffff;
}

.nh-tele-icon {
  flex-shrink: 0;
  color: #94a3b8;
}

.nh-tele-icon.is-accent {
  color: #e11d48;
}

.nh-tele-label {
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Bottom-Left 4-Map Dark Thumbnail Strip */
.nh-strip-section {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 9px;
  max-width: 780px;
}

.nh-strip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nh-all-maps-link {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0d1016;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.nh-all-maps-link:hover {
  border-color: rgba(255, 255, 255, 0.28);
  background-color: #161c28;
  color: #ffffff;
}

.nh-map-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.nh-strip-placeholder {
  height: clamp(86px, 9.5vh, 108px);
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #0f1218;
}

.nh-strip-card {
  position: relative;
  height: clamp(86px, 9.5vh, 108px);
  width: 100%;
  padding: 0;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0f1218;
  color: #ffffff;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 150ms ease, transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-strip-card:hover {
  border-color: rgba(255, 255, 255, 0.36);
}

.nh-strip-card:active {
  transform: scale(0.985);
}

.nh-strip-card.is-selected {
  border-color: #ffffff;
}

.nh-strip-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
  pointer-events: none;
  transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-strip-img.is-graded {
  filter: brightness(0.55) contrast(1.12) saturate(0.75);
}

.nh-strip-card:hover .nh-strip-img {
  transform: scale(1.06);
}

.nh-strip-scrim {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    rgba(9, 11, 14, 0.08) 0%,
    rgba(9, 11, 14, 0.45) 55%,
    rgba(9, 11, 14, 0.94) 100%
  );
}

.nh-strip-active-bar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background-color: #e11d48;
  pointer-events: none;
}

.nh-strip-copy {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 0 10px 8px;
}

.nh-strip-title {
  display: block;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nh-empty-strip {
  padding: 18px 16px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #0d1016;
  font-size: 12.5px;
  color: #94a3b8;
}

/* ==================== Right Compact Floating Launch Card ==================== */
.nh-launch-card {
  width: clamp(380px, 24vw, 420px);
  flex-shrink: 0;
  margin: auto 0;
  padding: 20px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background-color: #0d1016;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.nh-launch-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nh-launch-meta {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
}

/* Sliding Segmented Switcher */
.nh-seg-switch {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: 3px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #090b0e;
}

.nh-seg-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 6px;
  background-color: #ffffff;
  will-change: transform;
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.nh-seg-btn {
  position: relative;
  z-index: 1;
  height: 34px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #94a3b8;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: pointer;
  transition: color 160ms ease;
}

.nh-seg-btn:hover:not(.is-active) {
  color: #f4f6f8;
}

.nh-seg-btn.is-active {
  color: #090b0e;
}

.nh-seg-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: #64748b;
  flex-shrink: 0;
}

.nh-seg-dot.is-online {
  background-color: #10b981;
}

.nh-card-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Smooth GPU Transition inside Launch Card */
.nh-panel-glide-enter-active {
  transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-panel-glide-leave-active {
  transition: opacity 100ms ease-in, transform 100ms ease-in;
}

.nh-panel-glide-enter-from {
  opacity: 0;
  transform: translate3d(0, 6px, 0);
}

.nh-panel-glide-leave-to {
  opacity: 0;
  transform: translate3d(0, -4px, 0);
}

/* Online Controls inside Launch Card */
.nh-online-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.nh-status-tag {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border-radius: 9999px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #0b0e13;
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
}

.nh-status-tag.is-ready {
  border-color: rgba(16, 185, 129, 0.32);
  color: #f4f6f8;
}

.nh-status-tag.is-warn {
  border-color: rgba(245, 158, 11, 0.32);
  color: #fde68a;
}

.nh-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: #64748b;
  flex-shrink: 0;
}

.nh-status-dot.is-ready {
  background-color: #10b981;
}

.nh-status-dot.is-warn {
  background-color: #f59e0b;
}

.nh-paste-chip {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background-color: #151a24;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, transform 110ms ease;
}

.nh-paste-chip:hover {
  border-color: rgba(255, 255, 255, 0.28);
  background-color: #1e2636;
}

.nh-paste-chip:active {
  transform: scale(0.97);
}

.nh-ip-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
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
  width: 88px;
  flex-shrink: 0;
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
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #8292a8;
}

.nh-field-counter {
  font-size: 10.5px;
  font-weight: 600;
  color: #94a3b8;
}

.nh-input {
  width: 100%;
  height: 40px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0b0e13;
  color: #ffffff;
  font-size: 13px;
  font-weight: 500;
  outline: none;
  user-select: text;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.nh-input::placeholder {
  color: #64748b;
}

.nh-input:focus {
  border-color: rgba(255, 255, 255, 0.36);
  background-color: #10141c;
}

/* Solo Spawn Picker */
.nh-spawn-control {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}

.nh-spawn-step {
  width: 36px;
  height: 38px;
  padding: 0;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0b0e13;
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
  background-color: #151a24;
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
  height: 38px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0b0e13;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  outline: none;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.nh-dropdown-trigger:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.28);
  background-color: #141821;
}

.nh-dropdown-trigger.is-open {
  border-color: rgba(255, 255, 255, 0.52);
  background-color: #141821;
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
  transition: transform 150ms ease, color 140ms ease;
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
  max-height: 224px;
  overflow-y: auto;
  padding: 5px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background-color: #0b0e13;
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
  min-height: 34px;
  padding: 6px 9px;
  border-radius: 5px;
  border: 1px solid transparent;
  background-color: transparent;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 9px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}

.nh-dropdown-option:hover {
  background-color: #161c28;
  border-color: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.nh-dropdown-option.is-selected {
  background-color: #1a2130;
  border-color: rgba(255, 255, 255, 0.32);
  color: #ffffff;
}

.nh-dropdown-opt-idx {
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
  flex-shrink: 0;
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

/* Compact 2x3 Starter Car Grid */
.nh-car-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.nh-car-pill {
  height: 36px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background-color: #0b0e13;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-car-pill:hover {
  border-color: rgba(255, 255, 255, 0.26);
  background-color: #161c28;
  color: #ffffff;
}

.nh-car-pill:active {
  transform: scale(0.97);
}

.nh-car-pill.is-active {
  border-color: #ffffff;
  background-color: #ffffff;
  color: #090b0e;
  font-weight: 800;
}

/* Inline Feedback Banner */
.nh-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left-width: 2px;
  background-color: #0b0e13;
  font-size: 12px;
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
  gap: 6px;
  flex-shrink: 0;
}

.nh-banner-action {
  padding: 4px 8px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: transparent;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.nh-banner-action:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.34);
  background-color: rgba(255, 255, 255, 0.06);
}

.nh-banner-cancel {
  border-color: rgba(225, 29, 72, 0.45);
  background-color: rgba(225, 29, 72, 0.14);
  color: #fecdd3;
}

.nh-banner-cancel:hover:not(:disabled) {
  border-color: #e11d48;
  background-color: rgba(225, 29, 72, 0.28);
  color: #ffffff;
}

/* Primary Pure White CTA */
.nh-cta {
  width: 100%;
  min-height: 48px;
  padding: 11px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1px solid #ffffff;
  border-radius: 8px;
  background-color: #ffffff;
  color: #090b0e;
  font-family: inherit;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease, transform 110ms ease;
}

.nh-cta:hover:not(:disabled) {
  background-color: #e2e8f0;
  border-color: #e2e8f0;
}

.nh-cta:active:not(:disabled) {
  transform: scale(0.985);
}

.nh-cta:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.nh-cta-main {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}

.nh-cta-meta {
  font-size: 11.5px;
  font-weight: 700;
  color: #334155;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-secondary-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.nh-sub-btn {
  height: 36px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background-color: #0b0e13;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease, transform 110ms ease;
}

.nh-sub-btn:hover {
  border-color: rgba(255, 255, 255, 0.24);
  background-color: #161c28;
  color: #ffffff;
}

.nh-sub-btn:active {
  transform: scale(0.98);
}

/* ==================== 40px Telemetry Footer ==================== */
.nh-footer {
  position: relative;
  z-index: 20;
  height: 40px;
  flex-shrink: 0;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background-color: #090b0e;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 11px;
}

.nh-footer-left {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  color: #94a3b8;
}

.nh-footer-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #cbd5e1;
  font-weight: 600;
  white-space: nowrap;
}

.nh-footer-sep {
  color: #334155;
}

.nh-footer-hint {
  color: #64748b;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.nh-footer-gp,
.nh-footer-kb {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.nh-gp-device {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: #f4f6f8;
  white-space: nowrap;
}

.nh-gp-device-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: #e11d48;
}

.nh-gp-chip,
.nh-kb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  font-weight: 600;
  color: #94a3b8;
  white-space: nowrap;
}

.nh-gp-chip kbd,
.nh-kb-chip kbd {
  font-family: var(--nh-mono, Consolas, monospace);
  font-size: 9.5px;
  font-weight: 700;
  padding: 2px 5px;
  border-radius: 4px;
  background-color: #141821;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #f4f6f8;
}

/* ==================== All Maps Carbon Modal ==================== */
.nh-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  background-color: rgba(9, 11, 14, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.nh-modal-sheet {
  width: min(820px, 92vw);
  max-height: 82vh;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background-color: #0d1016;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.nh-modal-head {
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #0b0e13;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.nh-modal-title {
  margin: 4px 0 0;
  font-size: 16px;
  font-weight: 700;
  color: #ffffff;
}

.nh-modal-close {
  height: 32px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background-color: #141821;
  color: #f4f6f8;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.nh-modal-close:hover {
  background-color: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nh-modal-close kbd {
  font-family: var(--nh-mono, Consolas, monospace);
  font-size: 9.5px;
  padding: 1px 5px;
  border-radius: 3px;
  background-color: rgba(255, 255, 255, 0.1);
}

.nh-modal-close:hover kbd {
  background-color: rgba(9, 11, 14, 0.14);
}

.nh-modal-search-bar {
  position: relative;
  padding: 12px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #0b0e13;
  display: flex;
  align-items: center;
  gap: 10px;
}

.nh-search-icon {
  color: #64748b;
  flex-shrink: 0;
}

.nh-search-input {
  flex: 1;
  min-width: 0;
  height: 34px;
  border: 0;
  outline: none;
  background: transparent;
  color: #ffffff;
  font-family: inherit;
  font-size: 13px;
  user-select: text;
}

.nh-search-input::placeholder {
  color: #64748b;
}

.nh-search-count {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
  flex-shrink: 0;
}

.nh-search-clear {
  height: 26px;
  padding: 0 9px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background-color: #141821;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.nh-search-clear:hover {
  border-color: rgba(255, 255, 255, 0.3);
  color: #ffffff;
}

.nh-modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 20px 20px;
}

.nh-modal-body::-webkit-scrollbar,
.nh-dropdown-menu::-webkit-scrollbar {
  width: 5px;
}

.nh-modal-body::-webkit-scrollbar-track,
.nh-dropdown-menu::-webkit-scrollbar-track {
  background: transparent;
}

.nh-modal-body::-webkit-scrollbar-thumb,
.nh-dropdown-menu::-webkit-scrollbar-thumb {
  background-color: rgba(255, 255, 255, 0.16);
  border-radius: 9999px;
}

.nh-modal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.nh-modal-map-card {
  padding: 0;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background-color: #0f1218;
  color: #f4f6f8;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  transition: border-color 140ms ease, background-color 140ms ease, transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-modal-map-card:hover {
  border-color: rgba(255, 255, 255, 0.3);
  background-color: #141821;
}

.nh-modal-map-card.is-selected {
  border-color: #ffffff;
  background-color: #141821;
}

.nh-modal-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background-color: #090b0e;
}

.nh-modal-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-modal-thumb img.is-graded {
  filter: brightness(0.55) contrast(1.12) saturate(0.75);
}

.nh-modal-map-card:hover .nh-modal-thumb img {
  transform: scale(1.05);
}

.nh-modal-thumb-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(9, 11, 14, 0.05) 0%, rgba(9, 11, 14, 0.72) 100%);
  pointer-events: none;
}

.nh-modal-active-tag {
  position: absolute;
  top: 7px;
  right: 7px;
  padding: 2px 6px;
  border-radius: 4px;
  background-color: #e11d48;
  color: #ffffff;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.12em;
}

.nh-modal-card-info {
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nh-modal-card-name {
  font-size: 12.5px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nh-modal-card-meta {
  font-size: 10.5px;
  color: #64748b;
}

.nh-empty-box {
  padding: 36px 16px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: #0f1218;
  color: #64748b;
  font-size: 13px;
  text-align: center;
}

.nh-modal-fade-enter-active {
  transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.nh-modal-fade-leave-active {
  transition: opacity 110ms ease-in;
}

.nh-modal-fade-enter-from,
.nh-modal-fade-leave-to {
  opacity: 0;
}

/* ==================== Responsive Breakpoints ==================== */
@media (max-width: 1180px) {
  .nh-main-stage {
    gap: 24px;
  }

  .nh-launch-card {
    width: 364px;
    padding: 18px;
  }

  .nh-modal-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-height: 760px) {
  .nh-main-stage {
    padding: 16px 0;
  }

  .nh-launch-card {
    padding: 16px;
    gap: 12px;
  }

  .nh-card-body {
    gap: 11px;
  }
}
</style>
