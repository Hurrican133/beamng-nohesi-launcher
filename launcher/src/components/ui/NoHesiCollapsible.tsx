import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface NoHesiCollapsibleProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  badge?: string | number;
  actionLabelClosed?: string;
  actionLabelOpen?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const NoHesiCollapsible: React.FC<NoHesiCollapsibleProps> = ({
  title,
  summary,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  badge,
  actionLabelClosed = 'Avançado',
  actionLabelOpen = 'Ocultar',
  icon,
  disabled = false,
  className = '',
  bodyClassName = '',
  children,
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const handleToggle = () => {
    if (disabled) return;
    const next = !isOpen;
    if (!isControlled) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  return (
    <div
      className={`overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#10141C] transition-colors duration-150 hover:border-white/[0.15] ${
        disabled ? 'opacity-55' : ''
      } ${className}`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        onClick={handleToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.02] disabled:cursor-not-allowed"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {icon && <span className="inline-flex shrink-0 text-[#94A3B8]">{icon}</span>}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-bold text-[#F4F6F8]">{title}</span>
              {badge !== undefined && badge !== '' && (
                <span className="telemetry-num inline-flex items-center rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] leading-none font-semibold text-[#CBD5E1]">
                  {badge}
                </span>
              )}
            </div>
            {summary && !isOpen && (
              <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">{summary}</p>
            )}
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border border-white/[0.08] bg-[#151A24] px-2.5 py-1 text-[11px] font-semibold text-[#CBD5E1]">
          <span>{isOpen ? actionLabelOpen : actionLabelClosed}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </span>
      </button>

      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className={`border-t border-white/[0.07] px-4 py-3.5 ${bodyClassName}`}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
