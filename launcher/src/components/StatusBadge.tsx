import React from 'react';

export type BadgeTone = 'cyan' | 'emerald' | 'crimson' | 'amber' | 'violet' | 'slate';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  pulse?: boolean;
  size?: 'xs' | 'sm';
  icon?: React.ReactNode;
  onClick?: () => void;
  title?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  cyan: 'bg-[#00E5FF]/12 text-[#00E5FF] border-[#00E5FF]/35',
  emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/35',
  crimson: 'bg-[#FF2E55]/14 text-[#FF5C7A] border-[#FF2E55]/40',
  amber: 'bg-amber-500/14 text-amber-300 border-amber-500/35',
  violet: 'bg-[#A855F7]/14 text-[#C084FC] border-[#A855F7]/40',
  slate: 'bg-slate-500/12 text-slate-300 border-slate-400/20',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  cyan: 'bg-[#00E5FF]',
  emerald: 'bg-emerald-400',
  crimson: 'bg-[#FF2E55]',
  amber: 'bg-amber-400',
  violet: 'bg-[#A855F7]',
  slate: 'bg-slate-400',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'slate',
  pulse = false,
  size = 'sm',
  icon,
  onClick,
  title,
}) => {
  const baseClass = `inline-flex items-center gap-1.5 rounded-full border font-medium tracking-wide transition-colors ${
    size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
  } ${TONE_CLASSES[tone]} ${onClick ? 'cursor-pointer hover:brightness-125' : ''}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={title} className={baseClass}>
        {icon ?? (
          <span
            className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]} ${
              pulse ? 'animate-pulse' : ''
            }`}
          />
        )}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span title={title} className={baseClass}>
      {icon ?? (
        <span
          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]} ${
            pulse ? 'animate-pulse' : ''
          }`}
        />
      )}
      <span>{label}</span>
    </span>
  );
};
