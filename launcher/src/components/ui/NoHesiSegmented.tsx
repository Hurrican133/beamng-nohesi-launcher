import React from 'react';

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  disabled?: boolean;
  title?: string;
}

export interface NoHesiSegmentedProps<T extends string = string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  variant?: 'white' | 'crimson';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function NoHesiSegmented<T extends string = string>({
  options,
  value,
  onChange,
  variant = 'white',
  size = 'md',
  fullWidth = true,
  disabled = false,
  ariaLabel,
  className = '',
}: NoHesiSegmentedProps<T>): React.ReactElement {
  const count = Math.max(1, options.length);
  const activeIndex = options.findIndex((opt) => opt.value === value);
  const hasActive = activeIndex >= 0;

  const heightClass = size === 'sm' ? 'h-7 text-[11px] px-2.5' : 'h-8 text-[12px] px-3';
  const thumbBg = variant === 'crimson' ? 'bg-[#E11D48]' : 'bg-[#FFFFFF]';
  const activeText =
    variant === 'crimson' ? 'text-[#FFFFFF] font-bold' : 'text-[#090B0E] font-bold';
  const activeBadgeClass =
    variant === 'crimson'
      ? 'bg-black/25 text-white'
      : 'bg-[#090B0E]/12 text-[#090B0E]';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`rounded-lg border border-white/[0.08] bg-[#0B0E14] p-[3px] select-none ${
        fullWidth ? 'w-full' : 'inline-block'
      } ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      <div
        className="relative grid"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 bottom-0 left-0 rounded-[5px] ${thumbBg} transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            hasActive ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            width: `${100 / count}%`,
            transform: hasActive ? `translate3d(${activeIndex * 100}%, 0, 0)` : 'translate3d(0, 0, 0)',
            willChange: 'transform',
          }}
        />

        {options.map((opt) => {
          const isSelected = opt.value === value;
          const isDisabled = disabled || Boolean(opt.disabled);

          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={isSelected}
              disabled={isDisabled}
              title={opt.title}
              onClick={() => {
                if (!isDisabled && opt.value !== value) {
                  onChange(opt.value);
                }
              }}
              className={`relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5 rounded-[5px] whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${heightClass} ${
                isSelected
                  ? activeText
                  : 'font-semibold text-[#94A3B8] hover:text-[#F4F6F8]'
              }`}
            >
              {opt.icon && <span className="inline-flex shrink-0 items-center">{opt.icon}</span>}
              <span className="truncate">{opt.label}</span>
              {opt.badge !== undefined && opt.badge !== '' && (
                <span
                  className={`telemetry-num inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] leading-none font-bold ${
                    isSelected
                      ? activeBadgeClass
                      : 'bg-white/[0.07] text-[#CBD5E1]'
                  }`}
                >
                  {opt.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
