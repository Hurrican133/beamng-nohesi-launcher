import React from 'react';

export type NoHesiCardPadding = 'none' | 'sm' | 'md';
export type NoHesiCardSurface = 'default' | 'alt' | 'modal';

export interface NoHesiCardProps {
  kicker?: string;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  delayMs?: number;
  padding?: NoHesiCardPadding;
  surface?: NoHesiCardSurface;
  interactive?: boolean;
  className?: string;
  bodyClassName?: string;
  children?: React.ReactNode;
}

const SURFACE_CLASSES: Record<NoHesiCardSurface, string> = {
  default: 'bg-[#0F1218]',
  alt: 'bg-[#10141C]',
  modal: 'bg-[#0D1016]',
};

const PADDING_CLASSES: Record<NoHesiCardPadding, string> = {
  none: 'p-0',
  sm: 'p-3.5',
  md: 'p-4',
};

export const NoHesiCard: React.FC<NoHesiCardProps> = ({
  kicker,
  title,
  subtitle,
  headerRight,
  delayMs,
  padding = 'md',
  surface = 'default',
  interactive = false,
  className = '',
  bodyClassName = '',
  children,
}) => {
  const hasHeader = Boolean(kicker || title || subtitle || headerRight);

  return (
    <section
      style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
      className={`nh-card-in rounded-[10px] border border-white/[0.08] ${SURFACE_CLASSES[surface]} ${
        PADDING_CLASSES[padding]
      } ${
        interactive
          ? 'transition-[border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[1.5px] hover:border-white/[0.22] hover:bg-[#141821]'
          : ''
      } ${className}`}
    >
      {hasHeader && (
        <header
          className={`flex items-start justify-between gap-3 ${
            padding === 'none'
              ? 'border-b border-white/[0.07] px-4 py-3.5'
              : 'mb-3'
          }`}
        >
          <div className="min-w-0 flex-1">
            {kicker && <span className="nh-kicker">{kicker}</span>}
            {title && (
              <h3 className="mt-0.5 text-[14px] font-bold tracking-tight text-[#F4F6F8]">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#94A3B8]">
                {subtitle}
              </p>
            )}
          </div>
          {headerRight && (
            <div className="flex shrink-0 items-center gap-2">{headerRight}</div>
          )}
        </header>
      )}

      {children !== undefined && (
        <div className={bodyClassName}>{children}</div>
      )}
    </section>
  );
};
