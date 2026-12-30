import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

interface CopyFieldProps {
  label?: string;
  value: string;
  toastLabel?: string;
  compact?: boolean;
  accent?: 'cyan' | 'slate';
}

export const CopyField: React.FC<CopyFieldProps> = ({
  label,
  value,
  toastLabel,
  compact = false,
  accent = 'cyan',
}) => {
  const copyToClipboard = useAppStore((s) => s.copyToClipboard);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    await copyToClipboard(value, toastLabel || label || 'Endereço');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-xl border bg-[#07090E]/85 backdrop-blur-md ${
        accent === 'cyan'
          ? 'border-slate-400/15 hover:border-[#00E5FF]/45'
          : 'border-slate-400/15 hover:border-slate-400/25'
      } ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2'} transition-colors`}
    >
      <div className="min-w-0 flex-1">
        {label && (
          <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            {label}
          </div>
        )}
        <div className="telemetry-num selectable truncate text-xs font-medium text-slate-100">
          {value}
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        title="Copiar para a área de transferência"
        className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-all ${
          copied
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            : 'border-slate-400/15 bg-[#171E2F]/90 text-slate-200 hover:border-[#00E5FF]/50 hover:text-[#00E5FF]'
        }`}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{copied ? 'Copiado' : 'Copiar'}</span>
      </button>
    </div>
  );
};
