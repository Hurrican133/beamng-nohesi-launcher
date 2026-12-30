import React from 'react';
import { Minus, Square, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

const SERVER_INDICATOR: Record<
  'stopped' | 'starting' | 'running' | 'error',
  { label: string; dotClass: string; textClass: string }
> = {
  running: {
    label: 'Online',
    dotClass: 'bg-[#10B981]',
    textClass: 'text-[#F4F6F8]',
  },
  starting: {
    label: 'A iniciar',
    dotClass: 'bg-[#F59E0B] animate-pulse',
    textClass: 'text-[#94A3B8]',
  },
  error: {
    label: 'Erro',
    dotClass: 'bg-[#E11D48]',
    textClass: 'text-[#E11D48]',
  },
  stopped: {
    label: 'Offline',
    dotClass: 'bg-[#64748B]',
    textClass: 'text-[#94A3B8]',
  },
};

export const TitleBar: React.FC = () => {
  const serverState = useAppStore((s) => s.serverState);
  const updateState = useAppStore((s) => s.updateState);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const indicator = SERVER_INDICATOR[serverState.status];
  const rawVersion = updateState.currentVersion?.trim();
  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'LAUNCHER';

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
    <header className="app-drag relative z-20 flex h-11 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#090B0E] pr-2 pl-4 select-none">
      {/* Left: Monochrome NOHESI wordmark + 2px Racing Red bar + dynamic version */}
      <div className="flex items-center gap-2.5">
        <span className="h-[14px] w-[2px] shrink-0 rounded-full bg-[#E11D48]" />
        <span className="text-[13px] font-bold tracking-[0.18em] text-[#F4F6F8] uppercase">
          NOHESI
        </span>
        <span className="telemetry-num rounded border border-white/[0.08] bg-[#0F1218] px-1.5 py-0.5 text-[10px] font-medium tracking-wider text-[#94A3B8]">
          {versionLabel}
        </span>

        {isPreviewMode && (
          <span className="app-no-drag rounded border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[10px] font-medium tracking-wider text-[#64748B] uppercase">
            Preview
          </span>
        )}
      </div>

      {/* Right: Single subtle server indicator + window controls */}
      <div className="app-no-drag flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setActiveTab('console')}
          title="Abrir Consola do Servidor"
          className="inline-flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#0F1218] px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-white/[0.22]"
        >
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${indicator.dotClass}`} />
          <span className={indicator.textClass}>{indicator.label}</span>
        </button>

        <div className="h-4 w-px bg-white/[0.08]" />

        <div className="flex items-center">
          <button
            type="button"
            onClick={handleMinimize}
            aria-label="Minimizar"
            className="flex h-8 w-9 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#141821] hover:text-[#F4F6F8]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleMaximize}
            aria-label="Maximizar ou Restaurar"
            className="flex h-8 w-9 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#141821] hover:text-[#F4F6F8]"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar"
            className="flex h-8 w-9 items-center justify-center rounded text-[#94A3B8] transition-colors hover:bg-[#E11D48] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
