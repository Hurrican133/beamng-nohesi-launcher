import React, { useEffect, useState } from 'react';
import {
  Car,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Map,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
} from 'lucide-react';
import type { NoHesiSettings, ServerConfig } from '../types/ipc';
import { MAP_PRESETS, useAppStore } from '../store/useAppStore';

export const SettingsScreen: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const isBusy = useAppStore((s) => s.isBusy);
  const saveAllSettings = useAppStore((s) => s.saveAllSettings);
  const openExternalUrl = useAppStore((s) => s.openExternalUrl);

  const [nohesiDraft, setNohesiDraft] = useState<NoHesiSettings>(config.nohesiSettings);
  const [serverDraft, setServerDraft] = useState<ServerConfig>(config.serverConfig);
  const [showAuthKey, setShowAuthKey] = useState(false);

  // Sync draft when persisted config updates from Electron init/save
  useEffect(() => {
    setNohesiDraft(config.nohesiSettings);
    setServerDraft(config.serverConfig);
  }, [config.nohesiSettings, config.serverConfig]);

  const isDirty =
    JSON.stringify(nohesiDraft) !== JSON.stringify(config.nohesiSettings) ||
    JSON.stringify(serverDraft) !== JSON.stringify(config.serverConfig);

  const handleReset = () => {
    setNohesiDraft(config.nohesiSettings);
    setServerDraft(config.serverConfig);
  };

  const handleSave = async (syncAfter: boolean) => {
    const normalizedNearMiss = Math.max(nohesiDraft.nearMissDistanceM, nohesiDraft.closeCallDistanceM + 0.3);
    const cleanedNoHesi: NoHesiSettings = {
      ...nohesiDraft,
      nearMissDistanceM: Number(normalizedNearMiss.toFixed(1)),
    };
    const cleanedServer: ServerConfig = {
      ...serverDraft,
      port: Math.min(65535, Math.max(1024, Number(serverDraft.port) || 30814)),
      maxPlayers: Math.min(64, Math.max(1, Number(serverDraft.maxPlayers) || 10)),
      maxCars: Math.min(100, Math.max(1, Number(serverDraft.maxCars) || 20)),
    };
    await saveAllSettings(cleanedServer, cleanedNoHesi, syncAfter);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Scrollable Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[1180px] space-y-5 pb-6">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-50">
                Definições NoHesi & Servidor
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Personaliza o mapa, densidade do tráfego IA local, regras de pontuação Near-Miss e
                identidade do servidor BeamMP.
              </p>
            </div>

            {isDirty && (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/12 px-3 py-1 text-[11px] font-semibold text-amber-300">
                Alterações por guardar
              </span>
            )}
          </div>

          {/* Section 1: Mapa NoHesi */}
          <section className="panel-card rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Map className="h-4 w-4 text-[#00E5FF]" />
              <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                Mapa NoHesi
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Escolhe um mapa oficial do BeamNG ou indica o caminho de um mapa custom (ex: Shutoko
              Revival Project / C1).
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {MAP_PRESETS.map((preset) => {
                const selected = nohesiDraft.mapId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setNohesiDraft((prev) => ({
                        ...prev,
                        mapId: preset.id,
                      }))
                    }
                    className={`group relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-[#00E5FF] bg-[#00E5FF]/10 shadow-lg shadow-[#00E5FF]/10'
                        : 'border-[#242C3D] bg-[#0B0D12]/80 hover:border-[#374460] hover:bg-[#191F2C]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                          preset.accent === 'cyan'
                            ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                            : preset.accent === 'crimson'
                              ? 'bg-[#FF2E55]/15 text-[#FF5C7A]'
                              : preset.accent === 'amber'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-slate-600/25 text-slate-300'
                        }`}
                      >
                        {preset.badge}
                      </span>

                      {selected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#00E5FF] text-[#0B0D12]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <div className="mt-3">
                      <div className="text-sm font-bold text-slate-100">{preset.label}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{preset.subtitle}</div>
                    </div>

                    {preset.mapPath && (
                      <div className="telemetry-num mt-2.5 truncate text-[10px] text-slate-500">
                        {preset.mapPath}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {nohesiDraft.mapId === 'custom' && (
              <div className="mt-4 rounded-xl border border-[#00E5FF]/35 bg-[#0B0D12]/90 p-3.5">
                <label className="block text-xs font-semibold text-slate-200">
                  Caminho do Mapa Custom (formato BeamMP)
                </label>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Exemplo: <code className="text-[#00E5FF]">/levels/shutoko_revival_project/info.json</code>{' '}
                  ou <code className="text-[#00E5FF]">/levels/c1_shuto/info.json</code>
                </p>
                <input
                  type="text"
                  value={nohesiDraft.customMapPath}
                  onChange={(e) =>
                    setNohesiDraft((prev) => ({ ...prev, customMapPath: e.target.value }))
                  }
                  placeholder="/levels/nome_mapa/info.json"
                  className="telemetry-num mt-2 w-full rounded-lg border border-[#242C3D] bg-[#12161F] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                />
              </div>
            )}
          </section>

          {/* Section 2 & 3: Tráfego IA + Regras de Pontuação */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Tráfego & IA Local */}
            <section className="panel-card rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Car className="h-4 w-4 text-[#00E5FF]" />
                <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                  Tráfego & IA Local
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Cada cliente gera o seu tráfego IA localmente para manter FPS e ping estáveis.
              </p>

              <div className="mt-5 space-y-5">
                {/* Traffic Count */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Densidade de Tráfego</span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.trafficCount} carros
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={24}
                    step={1}
                    value={nohesiDraft.trafficCount}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, trafficCount: Number(e.target.value) }))
                    }
                    className="nohesi-slider"
                  />
                  <div className="telemetry-num mt-1 flex justify-between text-[10px] text-slate-500">
                    <span>2 (Leve)</span>
                    <span>12 (Equilibrado)</span>
                    <span>24 (Extremo)</span>
                  </div>
                </div>

                {/* Traffic Target Speed */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Velocidade Alvo do Tráfego</span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.trafficSpeedKmh} km/h
                    </span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={180}
                    step={5}
                    value={nohesiDraft.trafficSpeedKmh}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, trafficSpeedKmh: Number(e.target.value) }))
                    }
                    className="nohesi-slider"
                  />
                  <div className="telemetry-num mt-1 flex justify-between text-[10px] text-slate-500">
                    <span>60 km/h</span>
                    <span>120 km/h</span>
                    <span>180 km/h</span>
                  </div>
                </div>

                {/* AI Risk */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Agressividade / Risco IA</span>
                    <span className="telemetry-num rounded-md border border-[#FF2E55]/40 bg-[#FF2E55]/12 px-2 py-0.5 font-bold text-[#FF5C7A]">
                      {nohesiDraft.trafficRisk.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.0}
                    step={0.05}
                    value={nohesiDraft.trafficRisk}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, trafficRisk: Number(e.target.value) }))
                    }
                    className="nohesi-slider crimson"
                  />
                  <div className="telemetry-num mt-1 flex justify-between text-[10px] text-slate-500">
                    <span>0.10 (Calmo)</span>
                    <span>0.55 (Autoestrada)</span>
                    <span>1.00 (Caótico)</span>
                  </div>
                </div>

                {/* AI Mode */}
                <div>
                  <div className="mb-2 text-xs font-semibold text-slate-200">Modo de Comportamento IA</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          value: 'traffic',
                          title: 'Traffic (Faixas)',
                          desc: 'Segue faixas e fluxo realista',
                        },
                        {
                          value: 'random',
                          title: 'Random (Livre)',
                          desc: 'Movimento mais imprevisível',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = nohesiDraft.trafficAiMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setNohesiDraft((p) => ({ ...p, trafficAiMode: opt.value }))
                          }
                          className={`rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-[#00E5FF] bg-[#00E5FF]/10 text-slate-100'
                              : 'border-[#242C3D] bg-[#0B0D12]/80 text-slate-400 hover:border-[#374460]'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto Spawn Traffic Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#242C3D] bg-[#0B0D12]/80 px-3.5 py-3 transition-colors hover:border-[#00E5FF]/40">
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      Gerar tráfego automaticamente ao entrar no mapa
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Nem tu nem os teus amigos precisam de clicar em nada dentro do BeamNG — o
                      tráfego IA e o NoHesi arrancam sozinhos.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={nohesiDraft.autoSpawnTraffic}
                    onClick={() =>
                      setNohesiDraft((p) => ({ ...p, autoSpawnTraffic: !p.autoSpawnTraffic }))
                    }
                    className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                      nohesiDraft.autoSpawnTraffic
                        ? 'border-[#00E5FF] bg-[#00E5FF]'
                        : 'border-[#242C3D] bg-[#191F2C]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-[#0B0D12] transition-transform ${
                        nohesiDraft.autoSpawnTraffic ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </section>

            {/* Regras de Pontuação NoHesi */}
            <section className="panel-card rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-[#FF2E55]" />
                <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                  Regras de Pontuação NoHesi
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Define a exigência de velocidade e proximidade para somar combos e Close-Calls.
              </p>

              <div className="mt-5 space-y-5">
                {/* Min Score Speed */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Velocidade Mínima para Pontuar</span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.minScoreSpeedKmh} km/h
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={160}
                    step={5}
                    value={nohesiDraft.minScoreSpeedKmh}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, minScoreSpeedKmh: Number(e.target.value) }))
                    }
                    className="nohesi-slider"
                  />
                </div>

                {/* Near Miss Distance */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Distância Near-Miss</span>
                    <span className="telemetry-num rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-0.5 font-bold text-[#00E5FF]">
                      {nohesiDraft.nearMissDistanceM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={5.0}
                    step={0.1}
                    value={nohesiDraft.nearMissDistanceM}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setNohesiDraft((p) => ({
                        ...p,
                        nearMissDistanceM: val,
                        closeCallDistanceM: Math.min(p.closeCallDistanceM, Number((val - 0.3).toFixed(1))),
                      }));
                    }}
                    className="nohesi-slider"
                  />
                </div>

                {/* Close Call Distance */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Distância Close-Call (Bónus)</span>
                    <span className="telemetry-num rounded-md border border-[#FF2E55]/40 bg-[#FF2E55]/12 px-2 py-0.5 font-bold text-[#FF5C7A]">
                      {nohesiDraft.closeCallDistanceM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={3.5}
                    step={0.1}
                    value={nohesiDraft.closeCallDistanceM}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setNohesiDraft((p) => ({
                        ...p,
                        closeCallDistanceM: val,
                        nearMissDistanceM: Math.max(p.nearMissDistanceM, Number((val + 0.3).toFixed(1))),
                      }));
                    }}
                    className="nohesi-slider crimson"
                  />
                </div>

                {/* Combo Decay */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">Tempo de Decay do Combo</span>
                    <span className="telemetry-num rounded-md border border-[#242C3D] bg-[#0B0D12] px-2 py-0.5 font-bold text-slate-200">
                      {nohesiDraft.multiplierDecaySec.toFixed(1)} seg
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={15}
                    step={0.5}
                    value={nohesiDraft.multiplierDecaySec}
                    onChange={(e) =>
                      setNohesiDraft((p) => ({ ...p, multiplierDecaySec: Number(e.target.value) }))
                    }
                    className="nohesi-slider"
                  />
                </div>

                {/* Crash Resets Combo Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#242C3D] bg-[#0B0D12]/80 px-3.5 py-3 transition-colors hover:border-[#374460]">
                  <div>
                    <div className="text-xs font-bold text-slate-100">Colisão reseta combo</div>
                    <div className="text-[11px] text-slate-400">
                      Se bateres num carro ou rail, o multiplicador volta a x1.0.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={nohesiDraft.crashResetsCombo}
                    onClick={() =>
                      setNohesiDraft((p) => ({ ...p, crashResetsCombo: !p.crashResetsCombo }))
                    }
                    className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                      nohesiDraft.crashResetsCombo
                        ? 'border-[#FF2E55] bg-[#FF2E55]'
                        : 'border-[#242C3D] bg-[#191F2C]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                        nohesiDraft.crashResetsCombo ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Section 4: Identidade do Servidor BeamMP */}
          <section className="panel-card rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#00E5FF]" />
              <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                Identidade do Servidor BeamMP
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Estes dados são escritos automaticamente em{' '}
              <code className="text-slate-300">ServerConfig.toml</code> quando inicias o servidor.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Nome do Servidor
                </label>
                <input
                  type="text"
                  value={serverDraft.name}
                  onChange={(e) => setServerDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="NoHesi PT · Autoestrada"
                  className="w-full rounded-lg border border-[#242C3D] bg-[#0B0D12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Descrição
                </label>
                <input
                  type="text"
                  value={serverDraft.description}
                  onChange={(e) => setServerDraft((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Tráfego denso & Leaderboard NoHesi"
                  className="w-full rounded-lg border border-[#242C3D] bg-[#0B0D12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                />
              </div>

              {/* Port / MaxPlayers / MaxCars */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">Porta</label>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={serverDraft.port}
                    onChange={(e) =>
                      setServerDraft((p) => ({ ...p, port: Number(e.target.value) }))
                    }
                    className="telemetry-num w-full rounded-lg border border-[#242C3D] bg-[#0B0D12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Max Jogadores
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={serverDraft.maxPlayers}
                    onChange={(e) =>
                      setServerDraft((p) => ({ ...p, maxPlayers: Number(e.target.value) }))
                    }
                    className="telemetry-num w-full rounded-lg border border-[#242C3D] bg-[#0B0D12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Max Carros
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={serverDraft.maxCars}
                    onChange={(e) =>
                      setServerDraft((p) => ({ ...p, maxCars: Number(e.target.value) }))
                    }
                    className="telemetry-num w-full rounded-lg border border-[#242C3D] bg-[#0B0D12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>

              {/* Private / Public + Debug */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setServerDraft((p) => ({ ...p, isPrivate: !p.isPrivate }))}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    serverDraft.isPrivate
                      ? 'border-[#00E5FF]/45 bg-[#00E5FF]/10'
                      : 'border-[#242C3D] bg-[#0B0D12]/80'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                      <Shield className="h-3.5 w-3.5 text-[#00E5FF]" />
                      <span>{serverDraft.isPrivate ? 'Privado' : 'Público'}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {serverDraft.isPrivate ? 'Só Direct Connect' : 'Listado no BeamMP'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setServerDraft((p) => ({ ...p, debug: !p.debug }))}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    serverDraft.debug
                      ? 'border-amber-500/45 bg-amber-500/10'
                      : 'border-[#242C3D] bg-[#0B0D12]/80'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      Logs Debug: {serverDraft.debug ? 'ON' : 'OFF'}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      Diagnóstico detalhado
                    </div>
                  </div>
                </button>
              </div>

              {/* AuthKey */}
              <div className="md:col-span-2">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <KeyRound className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>BeamMP AuthKey (Keymaster)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => openExternalUrl('https://keymaster.beammp.com/')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00E5FF] hover:underline"
                  >
                    <span>Obter chave grátis no Keymaster</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                <div className="relative flex items-center">
                  <input
                    type={showAuthKey ? 'text' : 'password'}
                    value={serverDraft.authKey}
                    onChange={(e) => setServerDraft((p) => ({ ...p, authKey: e.target.value }))}
                    placeholder="Cola aqui a tua AuthKey gerada em keymaster.beammp.com"
                    className="telemetry-num w-full rounded-lg border border-[#242C3D] bg-[#0B0D12] py-2 pr-10 pl-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthKey((v) => !v)}
                    aria-label={showAuthKey ? 'Ocultar AuthKey' : 'Mostrar AuthKey'}
                    className="absolute right-2 rounded p-1 text-slate-400 transition-colors hover:bg-[#191F2C] hover:text-slate-100"
                  >
                    {showAuthKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Sticky Footer Action Bar */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#242C3D] bg-[#12161F]/95 px-6 py-3 backdrop-blur-md">
        <div className="text-xs text-slate-400">
          {isDirty ? (
            <span className="text-amber-300">
              Tens alterações não guardadas. Guarda e sincroniza para aplicar no jogo.
            </span>
          ) : (
            <span>Todas as definições estão guardadas.</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#242C3D] bg-[#191F2C] px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:text-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Repor</span>
            </button>
          )}

          <button
            type="button"
            disabled={isBusy.saving || isBusy.syncing}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#242C3D] bg-[#191F2C] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF] disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Guardar</span>
          </button>

          <button
            type="button"
            disabled={isBusy.saving || isBusy.syncing}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#0B0D12] shadow-lg shadow-[#00E5FF]/20 transition-all hover:bg-[#33ECFF] disabled:opacity-45"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isBusy.syncing ? 'animate-spin' : ''}`} />
            <span>
              {isBusy.syncing ? 'A sincronizar...' : 'Guardar & Sincronizar Mod'}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
};
