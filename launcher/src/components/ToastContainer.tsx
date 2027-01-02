import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useAppStore, type ToastItem } from '../store/useAppStore';

const STYLE_MAP: Record<
  ToastItem['kind'],
  { borderLeft: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    borderLeft: 'border-l-[#10B981]',
    iconColor: 'text-[#10B981]',
    Icon: CheckCircle2,
  },
  error: {
    borderLeft: 'border-l-[#E11D48]',
    iconColor: 'text-[#E11D48]',
    Icon: XCircle,
  },
  warning: {
    borderLeft: 'border-l-[#F59E0B]',
    iconColor: 'text-[#F59E0B]',
    Icon: AlertTriangle,
  },
  info: {
    borderLeft: 'border-l-[#FFFFFF]',
    iconColor: 'text-[#F4F6F8]',
    Icon: Info,
  },
};

export const ToastContainer: React.FC = () => {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-live="polite"
      aria-label="Notificações"
      className="pointer-events-none fixed right-4 bottom-12 z-50 flex w-[348px] max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {toasts.map((toast) => {
        const { borderLeft, iconColor, Icon } = STYLE_MAP[toast.kind];
        return (
          <div
            key={toast.id}
            className={`animate-toast-in pointer-events-auto relative flex items-start gap-2.5 overflow-hidden rounded-[8px] border border-white/[0.10] border-l-[3px] bg-[#0F1218] py-3 pr-3 pl-3.5 ${borderLeft}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-[#F4F6F8]">{toast.title}</div>
              {toast.message && (
                <div className="mt-0.5 break-words text-[11px] leading-relaxed text-[#94A3B8]">
                  {toast.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Fechar notificação"
              className="rounded p-0.5 text-[#8292A8] transition-colors hover:bg-[#1A2130] hover:text-[#F4F6F8]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
