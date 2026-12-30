import React from 'react';
import { Gauge, Minus, Square, Users, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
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
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const meta = SERVER_STATUS_META[serverState.status];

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
    <header className="app-drag flex h-11 shrink-0 items-center justify-between border-b border-[#242C3D] bg-[#0B0D12]/95 px-3 select-none">
      {/* Brand mark */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#00E5FF]/40 bg-gradient-to-br from-[#00E5FF]/20 via-[#12161F] to-[#FF2E55]/20 shadow-sm shadow-[#00E5FF]/15">
          <Gauge className="h-4 w-4 text-[#00E5FF]" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold tracking-tight text-slate-100">
            NO<span className="text-[#00E5FF]">HESI</span>
          </span>
          <span className="hidden text-[10px] font-semibold tracking-widest text-slate-400 uppercase sm:inline">
            BeamNG Multiplayer Launcher
          </span>
        </div>

        {isPreviewMode && (
          <span className="app-no-drag ml-1 rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
            Preview Browser
          </span>
        )}
      </div>

      {/* Center / right telemetry pill + Windows controls */}
      <div className="app-no-drag flex items-center gap-2">
        <div className="flex items-center gap-2">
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
              className="telemetry-num hidden items-center gap-1 rounded-full border border-[#242C3D] bg-[#12161F] px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:border-[#00E5FF]/40 hover:text-[#00E5FF] sm:inline-flex"
              title="Jogadores ativos no servidor"
            >
              <Users className="h-3 w-3 text-[#00E5FF]" />
              <span>{serverState.players.length}</span>
            </button>
          )}
        </div>

        <div className="mx-1 h-4 w-px bg-[#242C3D]" />

        {/* Native-style Windows caption controls */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={handleMinimize}
            aria-label="Minimizar"
            className="flex h-8 w-9 items-center justify-center rounded text-slate-400 transition-colors hover:bg-[#191F2C] hover:text-slate-100"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleMaximize}
            aria-label="Maximizar ou Restaurar"
            className="flex h-8 w-9 items-center justify-center rounded text-slate-400 transition-colors hover:bg-[#191F2C] hover:text-slate-100"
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
