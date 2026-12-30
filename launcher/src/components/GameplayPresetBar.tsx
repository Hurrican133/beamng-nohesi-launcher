import React from 'react';
import { Flame, Gauge, Shield, Sliders, Zap } from 'lucide-react';
import type { GameplayPresetId } from '../types/ipc';
import {
  GAMEPLAY_PRESETS,
  type GameplayPresetDef,
  type PresetAccent,
} from '../constants/presets';

interface GameplayPresetBarProps {
  activePresetId: GameplayPresetId | 'custom';
  onSelect: (presetId: GameplayPresetId) => void;
  disabled?: boolean;
  compact?: boolean;
}

const ACCENT_STYLES: Record<
  PresetAccent,
  {
    activeCard: string;
    idleCard: string;
    icon: string;
    tag: string;
  }
> = {
  emerald: {
    activeCard:
      'border-emerald-400/75 bg-gradient-to-br from-emerald-500/20 via-[#101521]/95 to-emerald-500/8 text-slate-50 glow-emerald',
    idleCard:
      'border-slate-400/15 bg-[#0A0D14]/75 text-slate-300 hover:border-emerald-400/40 hover:bg-emerald-500/[0.06]',
    icon: 'text-emerald-400',
    tag: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  cyan: {
    activeCard:
      'border-[#00E5FF]/80 bg-gradient-to-br from-[#00E5FF]/20 via-[#101521]/95 to-[#00E5FF]/8 text-slate-50 animate-border-glow',
    idleCard:
      'border-slate-400/15 bg-[#0A0D14]/75 text-slate-300 hover:border-[#00E5FF]/40 hover:bg-[#00E5FF]/[0.06]',
    icon: 'text-[#00E5FF]',
    tag: 'bg-[#00E5FF]/15 text-[#00E5FF] border-[#00E5FF]/35',
  },
  violet: {
    activeCard:
      'border-[#A855F7]/80 bg-gradient-to-br from-[#A855F7]/22 via-[#101521]/95 to-[#A855F7]/10 text-slate-50 glow-violet',
    idleCard:
      'border-slate-400/15 bg-[#0A0D14]/75 text-slate-300 hover:border-[#A855F7]/45 hover:bg-[#A855F7]/[0.07]',
    icon: 'text-[#C084FC]',
    tag: 'bg-[#A855F7]/18 text-[#C084FC] border-[#A855F7]/35',
  },
  crimson: {
    activeCard:
      'border-[#FF2E55]/80 bg-gradient-to-br from-[#FF2E55]/22 via-[#101521]/95 to-[#FF2E55]/10 text-slate-50 glow-crimson',
    idleCard:
      'border-slate-400/15 bg-[#0A0D14]/75 text-slate-300 hover:border-[#FF2E55]/45 hover:bg-[#FF2E55]/[0.07]',
    icon: 'text-[#FF5C7A]',
    tag: 'bg-[#FF2E55]/18 text-[#FF5C7A] border-[#FF2E55]/35',
  },
};

function renderPresetIcon(id: GameplayPresetId, className: string) {
  switch (id) {
    case 'chill_cruise':
      return <Shield className={className} />;
    case 'nohesi_classic':
      return <Gauge className={className} />;
    case 'insane_traffic':
      return <Zap className={className} />;
    case 'wrong_way_chaos':
      return <Flame className={className} />;
  }
}

export const GameplayPresetBar: React.FC<GameplayPresetBarProps> = ({
  activePresetId,
  onSelect,
  disabled = false,
  compact = false,
}) => {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
            Presets de Tráfego 1-Clique
          </span>
          {activePresetId === 'custom' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              <Sliders className="h-2.5 w-2.5" />
              <span>Personalizado</span>
            </span>
          )}
        </div>
        <span className="text-[10px] text-slate-500">
          Aplica densidade, velocidade, risco IA e regras de combo instantaneamente
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {GAMEPLAY_PRESETS.map((preset: GameplayPresetDef) => {
          const isActive = activePresetId === preset.id;
          const style = ACCENT_STYLES[preset.accent];
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(preset.id)}
              title={preset.description}
              className={`group relative flex flex-col justify-between rounded-xl border text-left transition-all disabled:cursor-not-allowed disabled:opacity-55 ${
                compact ? 'px-3 py-2.5' : 'p-3'
              } ${isActive ? style.activeCard : style.idleCard}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  {renderPresetIcon(preset.id, `h-3.5 w-3.5 shrink-0 ${style.icon}`)}
                  <span className="truncate text-xs font-bold">{preset.label}</span>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${style.tag}`}
                >
                  {preset.tag}
                </span>
              </div>

              <div className="telemetry-num mt-1.5 flex items-center justify-between gap-1 text-[10px] text-slate-400">
                <span>
                  {preset.values.trafficCount} carros · {preset.values.trafficSpeedKmh} km/h
                </span>
                <span className="text-slate-500">
                  {preset.values.trafficAiMode === 'random' ? 'Chaos AI' : 'Faixas'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
