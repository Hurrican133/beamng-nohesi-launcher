import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export type NoHesiModalMaxWidth = 'sm' | 'md' | 'lg' | 'xl';

export interface NoHesiModalProps {
  open: boolean;
  onClose: () => void;
  kicker?: string;
  title: string;
  subtitle?: string;
  maxWidth?: NoHesiModalMaxWidth;
  footer?: React.ReactNode;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  hideCloseButton?: boolean;
  className?: string;
  children: React.ReactNode;
}

const MAX_WIDTH_CLASSES: Record<NoHesiModalMaxWidth, string> = {
  sm: 'max-w-[420px]',
  md: 'max-w-[540px]',
  lg: 'max-w-[680px]',
  xl: 'max-w-[820px]',
};

export const NoHesiModal: React.FC<NoHesiModalProps> = ({
  open,
  onClose,
  kicker,
  title,
  subtitle,
  maxWidth = 'md',
  footer,
  closeOnBackdrop = true,
  closeOnEscape = true,
  hideCloseButton = false,
  className = '',
  children,
}) => {
  useEffect(() => {
    if (!open || !closeOnEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, closeOnEscape, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="nh-scrim-in fixed inset-0 z-50 flex items-center justify-center bg-[#05070A]/80 p-5"
    >
      <div
        className={`nh-modal-in relative flex max-h-[85vh] w-full flex-col overflow-hidden rounded-[12px] border border-white/[0.12] bg-[#0D1016] text-[#F4F6F8] ${MAX_WIDTH_CLASSES[maxWidth]} ${className}`}
      >
        <div aria-hidden="true" className="nh-top-sweep shrink-0" />

        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] bg-[#0B0E13] px-5 py-4">
          <div className="min-w-0 flex-1">
            {kicker && <span className="nh-kicker">{kicker}</span>}
            <h2 className="mt-0.5 text-[15px] font-bold tracking-tight text-[#FFFFFF]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-[12px] leading-relaxed text-[#94A3B8]">{subtitle}</p>
            )}
          </div>

          {!hideCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-white/[0.08] bg-[#151A24] text-[#94A3B8] transition-colors hover:border-white/[0.22] hover:bg-[#1E2636] hover:text-[#FFFFFF]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.08] bg-[#090B0E] px-5 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
};
