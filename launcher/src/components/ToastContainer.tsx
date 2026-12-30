import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useAppStore, type ToastItem } from '../store/useAppStore';

const STYLE_MAP: Record<
  ToastItem['kind'],
  { border: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    border: 'border-emerald-500/40 bg-[#12161F]/95',
    iconColor: 'text-emerald-400',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-[#FF2E55]/45 bg-[#12161F]/95',
    iconColor: 'text-[#FF2E55]',
    Icon: XCircle,
  },
  warning: {
    border: 'border-amber-500/40 bg-[#12161F]/95',
    iconColor: 'text-amber-400',
    Icon: AlertTriangle,
  },
  info: {
    border: 'border-[#00E5FF]/40 bg-[#12161F]/95',
    iconColor: 'text-[#00E5FF]',
    Icon: Info,
  },
};

export const ToastContainer: React.FC = () => {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((toast) => {
        const { border, iconColor, Icon } = STYLE_MAP[toast.kind];
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3 shadow-2xl shadow-black/60 backdrop-blur-md ${border}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-100">{toast.title}</div>
              {toast.message && (
                <div className="mt-0.5 break-words text-[11px] leading-relaxed text-slate-300">
                  {toast.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Fechar notificação"
              className="rounded p-0.5 text-slate-400 transition-colors hover:bg-[#191F2C] hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
