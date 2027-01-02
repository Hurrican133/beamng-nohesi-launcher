import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Minus, Plus, Search, X } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*                                ActionButton                                */
/* -------------------------------------------------------------------------- */

export type ActionButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ActionButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ActionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  rightMeta?: React.ReactNode;
  fullWidth?: boolean;
  children?: React.ReactNode;
}

const BUTTON_VARIANT_CLASSES: Record<ActionButtonVariant, string> = {
  primary:
    'border-[#FFFFFF] bg-[#FFFFFF] text-[#090B0E] font-bold hover:border-[#E2E8F0] hover:bg-[#E2E8F0]',
  secondary:
    'border-white/[0.10] bg-[#151A24] text-[#F4F6F8] font-semibold hover:border-white/[0.22] hover:bg-[#1E2636]',
  ghost:
    'border-white/[0.08] bg-transparent text-[#94A3B8] font-semibold hover:border-white/[0.22] hover:bg-white/[0.04] hover:text-[#F4F6F8]',
  danger:
    'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FDA4AF] font-semibold hover:border-[#E11D48]/55 hover:bg-[#E11D48]/20 hover:text-[#FECDD3]',
};

const BUTTON_SIZE_CLASSES: Record<ActionButtonSize, string> = {
  xs: 'h-7 rounded-[6px] px-2.5 text-[11px] gap-1.5',
  sm: 'h-8 rounded-[6px] px-3 text-[12px] gap-1.5',
  md: 'h-9 rounded-[7px] px-3.5 text-[12.5px] gap-2',
  lg: 'min-h-[50px] rounded-[8px] px-5 text-[13.5px] font-extrabold tracking-[0.12em] uppercase gap-2.5',
};

export const ActionButton: React.FC<ActionButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  loading = false,
  icon,
  rightMeta,
  fullWidth = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center border whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 ${
        BUTTON_VARIANT_CLASSES[variant]
      } ${BUTTON_SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
      ) : (
        icon && <span className="inline-flex shrink-0 items-center">{icon}</span>
      )}
      {children !== undefined && <span className="truncate">{children}</span>}
      {rightMeta !== undefined && rightMeta !== null && (
        <span
          className={`ml-auto inline-flex shrink-0 items-center text-[11.5px] font-semibold tracking-normal normal-case ${
            variant === 'primary' ? 'text-[#334155]' : 'text-[#94A3B8]'
          }`}
        >
          {rightMeta}
        </span>
      )}
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/*                                 StatusDot                                  */
/* -------------------------------------------------------------------------- */

export type StatusDotTone = 'online' | 'warning' | 'error' | 'idle';

export interface StatusDotProps {
  status: StatusDotTone;
  pulse?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

const DOT_COLOR_CLASSES: Record<StatusDotTone, string> = {
  online: 'bg-[#10B981]',
  warning: 'bg-[#F59E0B]',
  error: 'bg-[#E11D48]',
  idle: 'bg-[#64748B]',
};

export const StatusDot: React.FC<StatusDotProps> = ({
  status,
  pulse = false,
  size = 'sm',
  className = '',
}) => {
  const sizeClass = size === 'md' ? 'h-2 w-2' : 'h-1.5 w-1.5';
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full ${sizeClass} ${DOT_COLOR_CLASSES[status]} ${
        pulse ? 'animate-pulse' : ''
      } ${className}`}
    />
  );
};

/* -------------------------------------------------------------------------- */
/*                                ToggleSwitch                                */
/* -------------------------------------------------------------------------- */

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  accent?: 'emerald' | 'crimson';
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  accent = 'emerald',
  disabled = false,
  id,
  ariaLabel,
  className = '',
}) => {
  const activeTrack = accent === 'crimson' ? 'bg-[#E11D48] border-[#E11D48]' : 'bg-[#10B981] border-[#10B981]';

  const switchPill = (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 ${
        checked ? activeTrack : 'border-white/[0.10] bg-[#1E2636]'
      }`}
    >
      <span
        className={`h-3.5 w-3.5 rounded-full bg-[#FFFFFF] transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          checked ? 'translate-x-[17px]' : 'translate-x-[2px]'
        }`}
      />
    </span>
  );

  if (!label) {
    return (
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`inline-flex items-center rounded-full disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
      >
        {switchPill}
      </button>
    );
  }

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`flex w-full items-center justify-between gap-3 rounded-[8px] border border-white/[0.08] bg-[#141821] px-3.5 py-2.5 text-left transition-colors hover:border-white/[0.16] hover:bg-[#1A2130] disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-semibold text-[#F4F6F8]">{label}</div>
        {description && (
          <div className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">{description}</div>
        )}
      </div>
      {switchPill}
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/*                                SliderField                                 */
/* -------------------------------------------------------------------------- */

export interface SliderFieldProps {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  formatValue?: (value: number) => string;
  onChange: (value: number) => void;
  accent?: 'crimson' | 'white';
  disabled?: boolean;
  id?: string;
  className?: string;
}

export const SliderField: React.FC<SliderFieldProps> = ({
  label,
  description,
  value,
  min,
  max,
  step = 1,
  unit,
  formatValue,
  onChange,
  accent = 'crimson',
  disabled = false,
  id,
  className = '',
}) => {
  const autoId = useId();
  const inputId = id ?? autoId;

  const span = max - min;
  const pct = span > 0 ? Math.max(0, Math.min(100, ((value - min) / span) * 100)) : 0;
  const displayValue = formatValue
    ? formatValue(value)
    : `${value}${unit ? ` ${unit}` : ''}`;

  return (
    <div className={`space-y-2 ${disabled ? 'opacity-50' : ''} ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <label
            htmlFor={inputId}
            className="block text-[12.5px] font-semibold text-[#F4F6F8]"
          >
            {label}
          </label>
          {description && (
            <p className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">{description}</p>
          )}
        </div>
        <span className="telemetry-num shrink-0 rounded-[5px] border border-white/[0.08] bg-[#0B0E13] px-2 py-0.5 text-[11.5px] font-semibold text-[#F4F6F8]">
          {displayValue}
        </span>
      </div>

      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--slider-progress': `${pct}%` } as React.CSSProperties}
        className={`nohesi-slider ${accent === 'crimson' ? 'crimson' : ''}`}
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                                StepperField                                */
/* -------------------------------------------------------------------------- */

export interface StepperFieldProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
}

function roundToStep(val: number, step: number): number {
  const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0;
  return Number(val.toFixed(decimals));
}

export const StepperField: React.FC<StepperFieldProps> = ({
  value,
  onChange,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  step = 1,
  unit,
  label,
  description,
  disabled = false,
  id,
  ariaLabel,
  className = '',
}) => {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [text, setText] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(String(value));
    }
  }, [value, focused]);

  const clampValue = (next: number): number => {
    const bounded = Math.max(min, Math.min(max, next));
    return roundToStep(bounded, step);
  };

  const commitText = (raw: string) => {
    const cleaned = raw.trim().replace(',', '.');
    const parsed = Number(cleaned);
    if (!cleaned || !Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    const clamped = clampValue(parsed);
    setText(String(clamped));
    if (clamped !== value) {
      onChange(clamped);
    }
  };

  const bump = (delta: number) => {
    if (disabled) return;
    const next = clampValue(value + delta);
    setText(String(next));
    if (next !== value) {
      onChange(next);
    }
  };

  const canDec = !disabled && value > min;
  const canInc = !disabled && value < max;

  const control = (
    <div
      className={`inline-flex h-9 items-center overflow-hidden rounded-[7px] border border-white/[0.10] bg-[#0B0E13] focus-within:border-white/[0.32] ${
        disabled ? 'opacity-45' : ''
      } ${!label ? className : ''}`}
    >
      <button
        type="button"
        disabled={!canDec}
        aria-label={`Diminuir ${label || ariaLabel || 'valor'}`}
        onClick={() => bump(-step)}
        className="flex h-full w-8 shrink-0 items-center justify-center border-r border-white/[0.08] text-[#94A3B8] transition-colors hover:bg-[#151A24] hover:text-[#FFFFFF] active:bg-[#1E2636] disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>

      <div className="flex min-w-0 flex-1 items-center justify-center px-2">
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          aria-label={ariaLabel || label}
          disabled={disabled}
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            commitText(text);
          }}
          onChange={(e) => {
            const next = e.target.value;
            if (/^-?\d*[.,]?\d*$/.test(next)) {
              setText(next);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitText(text);
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setText(String(value));
              e.currentTarget.blur();
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              bump(step);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              bump(-step);
            }
          }}
          className="telemetry-num w-16 min-w-0 bg-transparent text-center text-[12.5px] font-semibold text-[#F4F6F8] outline-none"
        />
        {unit && (
          <span className="telemetry-num ml-1 shrink-0 text-[10.5px] font-medium text-[#64748B]">
            {unit}
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={!canInc}
        aria-label={`Aumentar ${label || ariaLabel || 'valor'}`}
        onClick={() => bump(step)}
        className="flex h-full w-8 shrink-0 items-center justify-center border-l border-white/[0.08] text-[#94A3B8] transition-colors hover:bg-[#151A24] hover:text-[#FFFFFF] active:bg-[#1E2636] disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  if (!label) return control;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div>
        <label htmlFor={inputId} className="nh-label">
          {label}
        </label>
        {description && (
          <p className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">{description}</p>
        )}
      </div>
      {control}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                               CustomDropdown                               */
/* -------------------------------------------------------------------------- */

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  sublabel?: string;
  badge?: string;
  disabled?: boolean;
}

export interface CustomDropdownProps<T extends string = string> {
  options: ReadonlyArray<DropdownOption<T>>;
  value: T;
  onChange: (value: T) => void;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
  className?: string;
}

export function CustomDropdown<T extends string = string>({
  options,
  value,
  onChange,
  placeholder = 'Selecionar...',
  label,
  disabled = false,
  id,
  ariaLabel,
  align = 'left',
  className = '',
}: CustomDropdownProps<T>): React.ReactElement {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  useEffect(() => {
    if (!open) return;
    const currentIdx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIdx(currentIdx >= 0 ? currentIdx : options.findIndex((o) => !o.disabled));

    const handleMouseDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, options, value]);

  const moveHighlight = (delta: 1 | -1) => {
    if (options.length === 0) return;
    let next = highlightedIdx;
    for (let i = 0; i < options.length; i++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) {
        setHighlightedIdx(next);
        return;
      }
    }
  };

  const selectOption = (opt: DropdownOption<T>) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label htmlFor={triggerId} className="nh-label mb-1.5">
          {label}
        </label>
      )}

      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || label}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!open) setOpen(true);
            else moveHighlight(1);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) setOpen(true);
            else moveHighlight(-1);
          } else if (e.key === 'Enter' && open && highlightedIdx >= 0) {
            e.preventDefault();
            const target = options[highlightedIdx];
            if (target) selectOption(target);
          }
        }}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-[7px] border bg-[#0B0E13] px-3 text-left text-[12.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
          open
            ? 'border-white/[0.34] text-[#FFFFFF]'
            : 'border-white/[0.10] text-[#F4F6F8] hover:border-white/[0.24]'
        }`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={`truncate font-medium ${
              selectedOption ? 'text-[#F4F6F8]' : 'text-[#64748B]'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span className="telemetry-num shrink-0 rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] leading-none font-semibold text-[#CBD5E1]">
              {selectedOption.badge}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#94A3B8] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#FFFFFF]' : 'rotate-0'
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-labelledby={triggerId}
          className={`nh-modal-in absolute top-[calc(100%+5px)] z-50 max-h-64 min-w-full overflow-y-auto rounded-[8px] border border-white/[0.14] bg-[#0D1016] p-1 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.length === 0 ? (
            <div className="px-3 py-2 text-[11.5px] text-[#64748B]">Sem opções disponíveis</div>
          ) : (
            options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIdx;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setHighlightedIdx(idx)}
                  onClick={() => selectOption(opt)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-[6px] px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    isSelected
                      ? 'bg-[#151A24] text-[#FFFFFF]'
                      : isHighlighted
                        ? 'bg-[#1A2130] text-[#F4F6F8]'
                        : 'text-[#CBD5E1] hover:bg-[#151A24] hover:text-[#F4F6F8]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[12px] font-semibold">{opt.label}</span>
                      {opt.badge && (
                        <span className="telemetry-num shrink-0 rounded bg-white/[0.07] px-1.5 py-0.5 text-[9.5px] leading-none font-semibold text-[#94A3B8]">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {opt.sublabel && (
                      <div className="mt-0.5 truncate text-[10.5px] text-[#64748B]">
                        {opt.sublabel}
                      </div>
                    )}
                  </div>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#FFFFFF]" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               ConfirmAction                                */
/* -------------------------------------------------------------------------- */

export interface ConfirmActionProps {
  label: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  variant?: 'danger' | 'secondary';
  size?: 'xs' | 'sm';
  icon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  timeoutMs?: number;
  className?: string;
}

export const ConfirmAction: React.FC<ConfirmActionProps> = ({
  label,
  confirmLabel = 'Confirmar?',
  onConfirm,
  variant = 'danger',
  size = 'xs',
  icon,
  loading = false,
  disabled = false,
  timeoutMs = 4500,
  className = '',
}) => {
  const [armed, setArmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  useEffect(() => {
    if (disabled || loading) {
      clearTimer();
      setArmed(false);
    }
  }, [disabled, loading]);

  const handleArm = () => {
    if (disabled || loading) return;
    setArmed(true);
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setArmed(false);
      timerRef.current = null;
    }, timeoutMs);
  };

  const handleCancel = () => {
    clearTimer();
    setArmed(false);
  };

  const handleConfirm = async () => {
    clearTimer();
    setArmed(false);
    await onConfirm();
  };

  if (armed && !loading) {
    const hClass = size === 'sm' ? 'h-8 text-[12px]' : 'h-7 text-[11px]';
    const wIcon = size === 'sm' ? 'h-8 w-8' : 'h-7 w-7';
    return (
      <div className={`inline-flex items-center gap-1 ${className}`}>
        <button
          type="button"
          onClick={() => void handleConfirm()}
          className={`inline-flex items-center gap-1.5 rounded-[6px] border border-[#E11D48] bg-[#E11D48] px-2.5 font-bold text-[#FFFFFF] whitespace-nowrap transition-colors hover:bg-[#BE123C] active:scale-[0.97] ${hClass}`}
        >
          {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
          <span>{confirmLabel}</span>
        </button>
        <button
          type="button"
          onClick={handleCancel}
          aria-label="Cancelar"
          className={`inline-flex items-center justify-center rounded-[6px] border border-white/[0.10] bg-[#151A24] text-[#94A3B8] transition-colors hover:border-white/[0.24] hover:text-[#FFFFFF] ${wIcon}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <ActionButton
      variant={variant}
      size={size}
      icon={icon}
      loading={loading}
      disabled={disabled}
      onClick={handleArm}
      className={className}
    >
      {label}
    </ActionButton>
  );
};

/* -------------------------------------------------------------------------- */
/*                                SearchInput                                 */
/* -------------------------------------------------------------------------- */

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  ariaLabel?: string;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Pesquisar...',
  inputRef,
  ariaLabel,
  className = '',
}) => {
  return (
    <div
      className={`relative flex h-9 items-center rounded-[7px] border border-white/[0.10] bg-[#0B0E13] px-3 transition-colors focus-within:border-white/[0.32] ${className}`}
    >
      <Search className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        aria-label={ariaLabel || placeholder}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            onChange('');
          }
        }}
        className="w-full min-w-0 bg-transparent px-2.5 text-[12px] text-[#F4F6F8] placeholder-[#64748B] outline-none"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpar pesquisa"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#64748B] transition-colors hover:bg-[#151A24] hover:text-[#F4F6F8]"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
};
