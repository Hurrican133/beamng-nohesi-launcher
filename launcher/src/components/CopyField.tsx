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
      className={`flex items-center justify-between gap-2.5 rounded-lg border bg-[#090B0E] transition-colors ${
        accent === 'cyan'
          ? 'border-white/[0.10] hover:border-white/[0.22]'
          : 'border-white/[0.08] hover:border-white/[0.20]'
      } ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2'}`}
    >
      <div className="min-w-0 flex-1">
        {label && (
          <div className="text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
            {label}
          </div>
        )}
        <div className="telemetry-num selectable truncate text-xs font-medium text-[#F4F6F8]">
          {value}
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        title="Copiar para a área de transferência"
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
          copied
            ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]'
            : 'border-white/[0.10] bg-[#141821] text-[#F4F6F8] hover:border-white/[0.22] hover:bg-[#1B212D]'
        }`}
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        <span>{copied ? 'Copiado' : 'Copiar'}</span>
      </button>
    </div>
  );
};
