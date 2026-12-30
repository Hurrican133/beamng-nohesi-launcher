import React from 'react';
import { Flame, Gauge, Minus, Square, Users, X, Zap } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  detectActivePreset,
  getGameplayPreset,
  getGfxBackendShortLabel,
  getPerfProfileShortLabel,
} from '../constants/presets';
import { StatusBadge, type BadgeTone } from './StatusBadge';

const SERVER_STATUS_META: Record<
  'stopped' | 'starting' | 'running' | 'error',
  { label: string; tone: BadgeTone; pulse: boolean }
> = {
  stopped: { label: 'Servidor Parado', tone: 'slate', pulse: false },
  starting: { label: 'A Iniciar...', tone: 'amber', pulse: true },
  running: { label: 'Servidor Online', tone: 'emerald', pulse: true },
  error: { label: 'Erro no Servidor', tone: 'crimson', pulse: false },
};

export const TitleBar: React.FC = () => {
  const serverState = useAppStore((s) => s.serverState);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);
  const nohesiSettings = useAppStore((s) => s.config.nohesiSettings);
  const localPerf = useAppStore((s) => s.config.localPerformance);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const meta = SERVER_STATUS_META[serverState.status];
  const activePresetId = detectActivePreset(nohesiSettings);
  const activePreset = getGameplayPreset(activePresetId);

  const presetTone: BadgeTone = activePreset ? activePreset.accent : 'slate';
  const presetLabel = activePreset ? activePreset.label : 'Personalizado';

  const handleMinimize = () => {
    window.nohesi?.window.minimize();
  };

  const handleMaximize = () => {
    window.nohesi?.window.maximizeToggle();
  };

  const handleClose = () => {
    window.nohesi?.window.close();
  };

  return (
    <header className="app-drag glass-chrome relative z-20 flex h-11 shrink-0 items-center justify-between border-b border-slate-400/15 px-3 select-none">
      {/* Subtle neon hairline highlight at very bottom */}
      <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-px bg-gradient-to-r from-transparent via-[#00E5FF]/35 to-transparent" />

      {/* Brand mark */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#00E5FF]/40 bg-gradient-to-br from-[#00E5FF]/25 via-[#A855F7]/15 to-[#FF2E55]/25 shadow-sm shadow-[#00E5FF]/20">
          <Gauge className="h-4 w-4 text-[#00E5FF]" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-extrabold tracking-tight text-slate-100">
            NO<span className="text-[#00E5FF]">HESI</span>
          </span>
          <span className="telemetry-num rounded border border-[#A855F7]/35 bg-[#A855F7]/14 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#C084FC]">
            v2.0
          </span>
          <span className="hidden text-[10px] font-semibold tracking-widest text-slate-400 uppercase md:inline">
            Night Highway · BeamNG Launcher
          </span>
        </div>

        {isPreviewMode && (
          <span className="app-no-drag ml-1 rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
            Preview Browser
          </span>
        )}
      </div>

      {/* Center / right telemetry pills + Windows controls */}
      <div className="app-no-drag flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          {(localPerf.gfxBackend && localPerf.gfxBackend !== 'auto') || localPerf.useVulkan ? (
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              title={`Motor Gráfico: ${getGfxBackendShortLabel(localPerf.gfxBackend, localPerf.useVulkan)} · Perfil: ${getPerfProfileShortLabel(localPerf.perfProfile)}`}
              className="hidden items-center gap-1 rounded-full border border-[#A855F7]/40 bg-[#A855F7]/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#C084FC] uppercase transition-colors hover:brightness-125 lg:inline-flex"
            >
              <Zap className="h-2.5 w-2.5" />
              <span>{getGfxBackendShortLabel(localPerf.gfxBackend, localPerf.useVulkan)}</span>
            </button>
          ) : null}

          <div className="hidden sm:block">
            <StatusBadge
              label={presetLabel}
              tone={presetTone}
              size="xs"
              icon={<Flame className="h-3 w-3" />}
              onClick={() => setActiveTab('settings')}
              title="Preset de Tráfego ativo — clicar para personalizar"
            />
          </div>

          <StatusBadge
            label={meta.label}
            tone={meta.tone}
            pulse={meta.pulse}
            size="xs"
            onClick={() => setActiveTab('console')}
            title="Abrir Consola do Servidor"
          />

          {serverState.status === 'running' && (
            <button
              type="button"
              onClick={() => setActiveTab('console')}
              className="telemetry-num hidden items-center gap-1 rounded-full border border-slate-400/20 bg-[#101521]/90 px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:border-[#00E5FF]/45 hover:text-[#00E5FF] sm:inline-flex"
              title="Jogadores ativos no servidor"
            >
              <Users className="h-3 w-3 text-[#00E5FF]" />
              <span>{serverState.players.length}</span>
            </button>
          )}
        </div>

        <div className="mx-1 h-4 w-px bg-slate-400/20" />

        {/* Native-style Windows caption controls */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={handleMinimize}
            aria-label="Minimizar"
            className="flex h-8 w-9 items-center justify-center rounded text-slate-400 transition-colors hover:bg-[#171E2F] hover:text-slate-100"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleMaximize}
            aria-label="Maximizar ou Restaurar"
            className="flex h-8 w-9 items-center justify-center rounded text-slate-400 transition-colors hover:bg-[#171E2F] hover:text-slate-100"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar"
            className="flex h-8 w-9 items-center justify-center rounded text-slate-400 transition-colors hover:bg-[#FF2E55] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
