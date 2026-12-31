<template>
  <div class="nho-root" :class="{ 'is-menu-bg': !inMission }" @click="resMenuOpen = false">
    <div v-if="!inMission" class="nho-bg-layer" aria-hidden="true">
      <img class="nho-bg-img" :src="BG_MAIN_URL" alt="" decoding="async" />
      <div class="nho-bg-scrim" />
    </div>

    <div class="nho-shell" role="dialog" aria-label="Opções NoHesi OS" @click.stop="resMenuOpen = false">
      <!-- Header -->
      <header class="nho-header">
        <div class="nho-header-left">
          <div class="nho-brand">
            <span class="nho-brand-bar" aria-hidden="true" />
            <span class="nho-brand-title">NOHESI</span>
            <span class="nho-brand-sub">OPÇÕES</span>
          </div>

          <span class="nho-sep" aria-hidden="true" />

          <nav class="nho-tabs" aria-label="Categorias de Opções">
            <button
              v-for="tab in TABS"
              :key="tab.id"
              type="button"
              class="nho-tab"
              :class="{ 'is-active': activeTab === tab.id }"
              @click="activeTab = tab.id; resMenuOpen = false"
            >
              {{ tab.label }}
            </button>
          </nav>
        </div>

        <button type="button" class="nho-close-btn" @click="goBack">
          <span>Voltar</span>
          <kbd>ESC</kbd>
        </button>
      </header>

      <!-- Content Stage -->
      <main class="nho-stage">
        <div v-if="loading" class="nho-empty">A carregar definições do BeamNG...</div>

        <!-- TAB 1: ECRÃ & GRÁFICOS -->
        <section v-else-if="activeTab === 'display'" class="nho-section">
          <div class="nho-grid-2">
            <!-- Display & Resolution -->
            <div class="nho-card">
              <div class="nho-card-head">
                <span class="nho-kicker">MONITOR &amp; JANELA</span>
                <h3>Ecrã &amp; Resolução</h3>
              </div>

              <div v-if="displayList.length > 0" class="nho-field">
                <span class="nho-label">Monitor (Ecrã)</span>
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

              <div class="nho-field">
                <span class="nho-label">Modo de Ecrã</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Resolução</span>
                <div class="nho-dropdown-wrap" @click.stop>
                  <button
                    type="button"
                    class="nho-dropdown-trigger"
                    :class="{ 'is-open': resMenuOpen }"
                    @click="resMenuOpen = !resMenuOpen"
                  >
                    <span class="nho-num">{{ formatRes(form.GraphicDisplayResolutions) }}</span>
                    <span class="nho-caret">▾</span>
                  </button>
                  <div v-if="resMenuOpen && resolutionList.length > 0" class="nho-dropdown-menu">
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
                </div>
              </div>

              <div v-if="refreshRateList.length > 0" class="nho-field">
                <span class="nho-label">Taxa de Atualização (Hz)</span>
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

              <div class="nho-toggle-row">
                <div>
                  <strong>VSync (Sincronização Vertical)</strong>
                  <span>Evita cortes na imagem; desliga para menor latência.</span>
                </div>
                <button
                  type="button"
                  class="nho-switch"
                  :class="{ 'is-on': form.vsync }"
                  @click="form.vsync = !form.vsync"
                >
                  <span class="nho-switch-thumb" />
                </button>
              </div>

              <button
                type="button"
                class="nho-primary-btn"
                :disabled="applyingDisplay"
                @click="applyDisplay"
              >
                {{ applyingDisplay ? "A aplicar ecrã..." : "Aplicar Monitor & Resolução" }}
              </button>
            </div>

            <!-- NoHesi Performance Engine -->
            <div class="nho-card">
              <div class="nho-card-head">
                <span class="nho-kicker">OTIMIZADOR NOHESI 70+ FPS</span>
                <h3>Perfil de Performance</h3>
              </div>

              <div class="nho-field">
                <span class="nho-label">Perfil Ativo</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Alvo de FPS Adaptativo</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Upscaling / Anti-Aliasing</span>
                <div class="nho-seg">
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

              <div v-if="form.GraphicAntialiasType === 'fsr3' || form.GraphicAntialiasType === 'dlss'" class="nho-field">
                <span class="nho-label">
                  {{ form.GraphicAntialiasType === 'dlss' ? 'Qualidade NVIDIA DLSS' : 'Qualidade AMD FSR 3' }}
                </span>
                <div class="nho-seg">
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

              <div v-if="isVulkanInMission" class="nho-vulkan-note">
                Modo Vulkan ativo em jogo: alterações de AA/Upscaling, Sombras e Malhas requerem o Menu Principal (proteção anti-crash GPU).
              </div>

              <div class="nho-actions-inline">
                <button type="button" class="nho-ghost-btn" @click="restoreGraphics">
                  Restaurar Gráficos Originais
                </button>
              </div>
            </div>
          </div>

          <!-- Detailed Graphics Quality -->
          <div class="nho-card">
            <div class="nho-card-head">
              <span class="nho-kicker">MOTOR GRÁFICO BEAMNG</span>
              <h3>Qualidade Visual</h3>
            </div>

            <div class="nho-quality-grid">
              <div class="nho-field">
                <span class="nho-label">Sombras</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Reflexos Dinâmicos</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Qualidade de Malhas</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Iluminação</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Texturas</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <div class="nho-slider-head">
                  <span class="nho-label">Densidade da Erva</span>
                  <span class="nho-num nho-val">{{ Math.round((form.GraphicGrassDensity || 0) * 100) }}%</span>
                </div>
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
              </div>
            </div>

            <div class="nho-toggle-grid">
              <div class="nho-toggle-row">
                <div>
                  <strong>Oclusão Ambiente (SSAO)</strong>
                  <span>Sombras suaves de contacto; desligar ganha +10-15 FPS.</span>
                </div>
                <button
                  type="button"
                  class="nho-switch"
                  :class="{ 'is-on': form.PostFXSSAOGeneralEnabled }"
                  @click="toggleOption('PostFXSSAOGeneralEnabled', 'SSAO')"
                >
                  <span class="nho-switch-thumb" />
                </button>
              </div>

              <div class="nho-toggle-row">
                <div>
                  <strong>Desfoque de Movimento (Motion Blur)</strong>
                  <span>Sensação de velocidade em alta rotação.</span>
                </div>
                <button
                  type="button"
                  class="nho-switch"
                  :class="{ 'is-on': form.PostFXMotionBlurEnabled }"
                  @click="toggleOption('PostFXMotionBlurEnabled', 'Motion Blur')"
                >
                  <span class="nho-switch-thumb" />
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 2: ÁUDIO -->
        <section v-else-if="activeTab === 'audio'" class="nho-section">
          <div class="nho-card">
            <div class="nho-card-head">
              <span class="nho-kicker">MISTURA DE SOM</span>
              <h3>Áudio &amp; Motor</h3>
            </div>

            <div class="nho-audio-grid">
              <div v-for="item in AUDIO_SLIDERS" :key="item.key" class="nho-slider-row">
                <div class="nho-slider-head">
                  <span class="nho-label">{{ item.label }}</span>
                  <span class="nho-num nho-val">{{ Math.round((form[item.key] || 0) * 100) }}%</span>
                </div>
                <input
                  type="range"
                  class="nho-range"
                  min="0"
                  max="1"
                  step="0.05"
                  :value="form[item.key]"
                  @input="onSliderInput(item.key, $event)"
                  @change="onSliderCommit(item.key, $event, `${item.label} atualizado`)"
                />
              </div>
            </div>

            <div class="nho-toggle-row nho-mt">
              <div>
                <strong>Modo Auscultadores Estéreo</strong>
                <span>Melhora a espacialização 3D dos carros de tráfego e escape.</span>
              </div>
              <button
                type="button"
                class="nho-switch"
                :class="{ 'is-on': form.AudioEnableStereoHeadphones }"
                @click="toggleOption('AudioEnableStereoHeadphones', 'Auscultadores Estéreo')"
              >
                <span class="nho-switch-thumb" />
              </button>
            </div>
          </div>
        </section>

        <!-- TAB 3: JOGABILIDADE -->
        <section v-else-if="activeTab === 'gameplay'" class="nho-section">
          <div class="nho-grid-2">
            <div class="nho-card">
              <div class="nho-card-head">
                <span class="nho-kicker">CONDUÇÃO &amp; ASSISTENTES</span>
                <h3>Controlo do Veículo</h3>
              </div>

              <div class="nho-field">
                <span class="nho-label">Unidades de Velocidade</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Caixa de Velocidades</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Travagem ABS</span>
                <div class="nho-seg">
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

              <div class="nho-field">
                <span class="nho-label">Controlo de Estabilidade (ESC)</span>
                <div class="nho-seg">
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

            <div class="nho-card">
              <div class="nho-card-head">
                <span class="nho-kicker">MAPA &amp; FREEROAM</span>
                <h3>Interface no Mundo</h3>
              </div>

              <div class="nho-field">
                <span class="nho-label">Estilo do Minimapa</span>
                <div class="nho-seg">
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

              <div class="nho-toggle-row">
                <div>
                  <strong>Recuperação Inteligente</strong>
                  <span>Mantém o carro seguro ao premir Insert / R.</span>
                </div>
                <button
                  type="button"
                  class="nho-switch"
                  :class="{ 'is-on': form.smartRecovery }"
                  @click="toggleOption('smartRecovery', 'Recuperação Inteligente')"
                >
                  <span class="nho-switch-thumb" />
                </button>
              </div>

              <div class="nho-toggle-row">
                <div>
                  <strong>Marcadores de Desafios no Mapa</strong>
                  <span>Desliga para uma autoestrada 100% limpa estilo NoHesi.</span>
                </div>
                <button
                  type="button"
                  class="nho-switch"
                  :class="{ 'is-on': form.showMissionMarkers }"
                  @click="toggleOption('showMissionMarkers', 'Marcadores de Desafios')"
                >
                  <span class="nho-switch-thumb" />
                </button>
              </div>

              <div class="nho-toggle-row">
                <div>
                  <strong>Marcadores de Postos de Combustível</strong>
                  <span>Ícones flutuantes nas estações de serviço.</span>
                </div>
                <button
                  type="button"
                  class="nho-switch"
                  :class="{ 'is-on': form.enableGasStationsInFreeroam }"
                  @click="toggleOption('enableGasStationsInFreeroam', 'Postos de Combustível')"
                >
                  <span class="nho-switch-thumb" />
                </button>
              </div>

              <div class="nho-toggle-row">
                <div>
                  <strong>Marcadores de Drift / Arranque</strong>
                  <span>Esconde ícones extras de Freeroam no mapa.</span>
                </div>
                <button
                  type="button"
                  class="nho-switch"
                  :class="{ 'is-on': form.enableDriftInFreeroam }"
                  @click="toggleFreeroamExtras"
                >
                  <span class="nho-switch-thumb" />
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 4: CONTROLOS -->
        <section v-else-if="activeTab === 'controls'" class="nho-section">
          <div class="nho-grid-2">
            <div class="nho-card">
              <div class="nho-card-head">
                <span class="nho-kicker">TECLADO &amp; ATALHOS</span>
                <h3>Atalhos NoHesi OS</h3>
              </div>

              <div class="nho-keys-list">
                <div v-for="k in KEYBINDS" :key="k.keys" class="nho-key-row">
                  <span>{{ k.label }}</span>
                  <kbd>{{ k.keys }}</kbd>
                </div>
              </div>
            </div>

            <div class="nho-card nho-card-justify">
              <div>
                <div class="nho-card-head">
                  <span class="nho-kicker">VOLANTE, COMANDO &amp; FORCE FEEDBACK</span>
                  <h3>Mapeamento Completo de Hardware</h3>
                </div>
                <p class="nho-copy">
                  Para remapear botões de volante (Logitech, Thrustmaster, Fanatec, Moza), ajustar curvas de Force Feedback ou calibrar pedais, abre o configurador de hardware do BeamNG — já estilizado com o tema escuro NoHesi OS.
                </p>
              </div>

              <div class="nho-stack-btns">
                <button type="button" class="nho-primary-btn" @click="openVanillaOptions">
                  Abrir Controlos, Volante &amp; FFB Completo
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 5: BEAMMP -->
        <section v-else-if="activeTab === 'beammp'" class="nho-section">
          <div class="nho-grid-2">
            <div class="nho-card">
              <div class="nho-card-head">
                <span class="nho-kicker">MULTIPLAYER</span>
                <h3>Estado do BeamMP</h3>
              </div>

              <div class="nho-status-line">
                <span class="nho-dot" :class="{ 'is-on': beammp.launcherConnected }" />
                <strong>
                  {{
                    !beammp.available
                      ? "Mod BeamMP não detetado"
                      : beammp.launcherConnected
                        ? (beammp.loggedIn ? "Ligado ao BeamMP-Launcher" : "Launcher ligado · Login pendente")
                        : "BeamMP-Launcher Offline"
                  }}
                </strong>
              </div>

              <p class="nho-copy">
                Último servidor guardado: <span class="nho-num nho-white">{{ beammp.lastIp }}:{{ beammp.lastPort }}</span>
              </p>

              <div class="nho-stack-btns">
                <button type="button" class="nho-primary-btn" @click="openBeamMP('menu.beammp.servers')">
                  Abrir Lista de Servidores BeamMP
                </button>
                <button type="button" class="nho-ghost-btn" @click="openBeamMP('menu.beammp.login')">
                  Conta &amp; Login BeamMP
                </button>
              </div>
            </div>

            <div class="nho-card nho-card-justify">
              <div>
                <div class="nho-card-head">
                  <span class="nho-kicker">SISTEMA AVANÇADO</span>
                  <h3>Definições Avançadas BeamNG</h3>
                </div>
                <p class="nho-copy">
                  Precisas de uma definição específica do BeamMP (nametags, chat, queue) ou de câmara avançada? Podes abrir o painel completo a qualquer momento sem perder o visual escuro do NoHesi OS.
                </p>
              </div>

              <button type="button" class="nho-ghost-btn" @click="openVanillaOptions">
                Abrir Painel Avançado BeamNG
              </button>
            </div>
          </div>
        </section>
      </main>

      <!-- Footer -->
      <footer class="nho-footer">
        <div class="nho-footer-status">
          <span v-if="statusMsg" class="nho-toast" :class="'is-' + statusKind" role="status">{{ statusMsg }}</span>
          <span v-else class="nho-hint">Todas as alterações são guardadas automaticamente no BeamNG.</span>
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
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from "vue"
import { nohesiMain, nohesiOs, setCEFTyping, toLuaArray } from "../shared/nohesiBridge.js"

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

const AUDIO_SLIDERS = [
  { key: "AudioMasterVol", label: "Volume Geral" },
  { key: "AudioPowerVol", label: "Motor & Escape" },
  { key: "AudioForcedInductionVol", label: "Turbo & Supercharger" },
  { key: "AudioEnvironmentVol", label: "Ambiente & Tráfego" },
  { key: "AudioUiVol", label: "Interface (UI)" },
  { key: "AudioMusicVol", label: "Música" },
  { key: "AudioCollisionVol", label: "Colisões" },
]

const KEYBINDS = [
  { label: "Abrir / Fechar NoHesi OS", keys: "ESC / F9" },
  { label: "Menu Radial (Ações Rápidas)", keys: "E" },
  { label: "Reparar / Recuperar Carro", keys: "R / Insert" },
  { label: "Trocar de Câmara", keys: "C" },
  { label: "Faróis (Off / Médios / Máximos)", keys: "N" },
  { label: "Seletor de Peças & Tuning", keys: "Ctrl + W" },
  { label: "Seletor de Veículos Rápido", keys: "Ctrl + E" },
]

const activeTab = ref("display")
const loading = ref(true)
const inMission = ref(false)
const resMenuOpen = ref(false)
const applyingDisplay = ref(false)
const statusMsg = ref("")
const statusKind = ref("info")
let statusTimer = null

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
  width: min(1160px, 92vw);
  height: min(760px, 86vh);
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0c0f14;
  overflow: hidden;
}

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
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}

.nho-tab:hover {
  color: #f4f6f8;
  background: rgba(255, 255, 255, 0.04);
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
}

.nho-close-btn:hover {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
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

.nho-stage {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 22px 24px;
}

.nho-empty {
  padding: 48px;
  text-align: center;
  color: #94a3b8;
  font-size: 13px;
}

.nho-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.nho-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.nho-card {
  padding: 18px 20px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #0f1218;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.nho-card-justify {
  justify-content: space-between;
}

.nho-card-head h3 {
  margin: 4px 0 0;
  font-size: 15px;
  font-weight: 600;
  color: #ffffff;
}

.nho-kicker {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #64748b;
}

.nho-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nho-label {
  font-size: 11px;
  font-weight: 600;
  color: #cbd5e1;
}

.nho-seg {
  display: flex;
  gap: 5px;
  background: #090b0e;
  padding: 3px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.nho-seg-btn {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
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
}

.nho-seg-btn:hover {
  color: #f4f6f8;
}

.nho-seg-btn.is-active {
  background: #ffffff;
  color: #090b0e;
}

.nho-pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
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
}

.nho-pill:hover {
  border-color: rgba(255, 255, 255, 0.3);
  color: #ffffff;
}

.nho-pill.is-active {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nho-dropdown-wrap {
  position: relative;
}

.nho-dropdown-trigger {
  width: 100%;
  height: 36px;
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
  color: #94a3b8;
}

.nho-dropdown-menu {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  max-height: 210px;
  overflow-y: auto;
  padding: 4px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #090b0e;
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 40;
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

.nho-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: #090b0e;
}

.nho-toggle-row strong {
  display: block;
  font-size: 12.5px;
  font-weight: 600;
  color: #f4f6f8;
}

.nho-toggle-row span {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: #64748b;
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
  transform: translateX(0);
  transition: transform 140ms ease;
}

.nho-switch.is-on .nho-switch-thumb {
  transform: translateX(18px);
}

.nho-quality-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.nho-toggle-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.nho-audio-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 24px;
}

.nho-slider-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.nho-slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nho-val {
  font-size: 11.5px;
  font-weight: 700;
  color: #ffffff;
}

.nho-range {
  width: 100%;
  accent-color: #e11d48;
  cursor: pointer;
}

.nho-mt {
  margin-top: 6px;
}

.nho-primary-btn {
  height: 40px;
  padding: 0 16px;
  border: 0;
  border-radius: 6px;
  background: #ffffff;
  color: #090b0e;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.nho-primary-btn:hover:not(:disabled) {
  background: #e2e8f0;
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
  cursor: pointer;
}

.nho-ghost-btn:hover {
  border-color: rgba(255, 255, 255, 0.4);
  background: #1a202c;
}

.nho-actions-inline,
.nho-stack-btns {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nho-keys-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nho-key-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-radius: 6px;
  background: #090b0e;
  border: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 12.5px;
  color: #cbd5e1;
}

.nho-key-row kbd {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141821;
  color: #ffffff;
}

.nho-copy {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: #94a3b8;
}

.nho-status-line {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  background: #090b0e;
  border: 1px solid rgba(255, 255, 255, 0.07);
  font-size: 12.5px;
}

.nho-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
}

.nho-dot.is-on {
  background: #22c55e;
}

.nho-white {
  color: #ffffff;
}

.nho-num {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-variant-numeric: tabular-nums;
}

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

.nho-vulkan-note {
  padding: 8px 11px;
  border-radius: 6px;
  background: rgba(225, 29, 72, 0.1);
  border: 1px solid rgba(225, 29, 72, 0.35);
  border-left: 2px solid #e11d48;
  font-size: 11px;
  line-height: 1.45;
  color: #fda4af;
}

.nho-toast {
  font-size: 12px;
  font-weight: 600;
  color: #ffffff;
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
}

.nho-foot-btn:hover {
  border-color: rgba(255, 255, 255, 0.35);
  color: #ffffff;
}

.nho-foot-btn.is-strong {
  background: #ffffff;
  border-color: #ffffff;
  color: #090b0e;
}

.nho-foot-btn.is-strong:hover {
  background: #e2e8f0;
}
</style>
