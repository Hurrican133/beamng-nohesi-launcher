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
  cyan: 'border-white/[0.14] bg-[#141821] text-[#F4F6F8]',
  emerald: 'border-white/[0.08] bg-[#141821] text-[#F4F6F8]',
  crimson: 'border-[#E11D48]/35 bg-[#E11D48]/[0.10] text-[#FDA4AF]',
  amber: 'border-[#F59E0B]/30 bg-[#F59E0B]/[0.08] text-[#F59E0B]',
  violet: 'border-white/[0.12] bg-[#141821] text-[#CBD5E1]',
  slate: 'border-white/[0.08] bg-[#0F1218] text-[#94A3B8]',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  cyan: 'bg-white',
  emerald: 'bg-[#10B981]',
  crimson: 'bg-[#E11D48]',
  amber: 'bg-[#F59E0B]',
  violet: 'bg-[#94A3B8]',
  slate: 'bg-[#64748B]',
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
  const baseClass = `inline-flex items-center gap-1.5 rounded-md border font-medium tracking-wide transition-colors ${
    size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
  } ${TONE_CLASSES[tone]} ${
    onClick ? 'cursor-pointer hover:border-white/[0.22] hover:text-[#FFFFFF]' : ''
  }`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={title} className={baseClass}>
        {icon ?? (
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASSES[tone]} ${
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
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASSES[tone]} ${
            pulse ? 'animate-pulse' : ''
          }`}
        />
      )}
      <span>{label}</span>
    </span>
  );
};
