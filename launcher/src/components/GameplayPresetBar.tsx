import React from 'react';
import { Flame, Gauge, Shield, Sliders, Zap } from 'lucide-react';
import type { GameplayPresetId } from '../types/ipc';
import { GAMEPLAY_PRESETS, type GameplayPresetDef } from '../constants/presets';

interface GameplayPresetBarProps {
  activePresetId: GameplayPresetId | 'custom';
  onSelect: (presetId: GameplayPresetId) => void;
  disabled?: boolean;
  compact?: boolean;
}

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
      {activePresetId === 'custom' && (
        <div className="flex items-center justify-end">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#141821] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
            <Sliders className="h-2.5 w-2.5 text-[#E11D48]" />
            <span>Personalizado</span>
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {GAMEPLAY_PRESETS.map((preset: GameplayPresetDef) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(preset.id)}
              title={preset.description}
              className={`group relative flex flex-col justify-between overflow-hidden rounded-lg border text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
              } ${
                isActive
                  ? 'border-white/80 bg-[#141821] text-[#FFFFFF]'
                  : 'border-white/[0.08] bg-[#0F1218] text-[#94A3B8] hover:border-white/[0.22] hover:bg-[#141821] hover:text-[#F4F6F8]'
              }`}
            >
              {isActive && (
                <span className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-[#E11D48]" />
              )}

              <div className="flex items-center gap-1.5">
                {renderPresetIcon(
                  preset.id,
                  `h-3.5 w-3.5 shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#FFFFFF]'
                      : 'text-[#64748B] group-hover:text-[#94A3B8]'
                  }`
                )}
                <span
                  className={`truncate text-xs font-semibold ${
                    isActive ? 'text-[#FFFFFF]' : 'text-[#F4F6F8]'
                  }`}
                >
                  {preset.label}
                </span>
              </div>

              <div
                className={`telemetry-num mt-1.5 truncate text-[11px] ${
                  isActive ? 'text-[#94A3B8]' : 'text-[#64748B]'
                }`}
              >
                {preset.values.trafficCount} carros · {preset.values.trafficSpeedKmh} km/h
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
