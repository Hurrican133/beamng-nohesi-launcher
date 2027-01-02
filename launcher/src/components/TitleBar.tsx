import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Square, X } from 'lucide-react';
import { useAppStore, type NavTab } from '../store/useAppStore';
import { StatusDot, type StatusDotTone } from './ui';

type PrimaryTabId = 'home' | 'console' | 'content' | 'settings';

interface NavTabItem {
  id: PrimaryTabId;
  label: string;
}

const NAV_TABS: ReadonlyArray<NavTabItem> = [
  { id: 'home', label: 'Jogar' },
  { id: 'console', label: 'Sala' },
  { id: 'content', label: 'Conteúdo' },
  { id: 'settings', label: 'Definições' },
];

function normalizeTab(tab: NavTab): PrimaryTabId {
  if (tab === 'setup') return 'settings';
  return tab;
}

export const TitleBar: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const serverState = useAppStore((s) => s.serverState);
  const detection = useAppStore((s) => s.detection);
  const isInitialized = useAppStore((s) => s.isInitialized);
  const mapInstallState = useAppStore((s) => s.mapInstallState);
  const carPackInstallState = useAppStore((s) => s.carPackInstallState);
  const officialCarPackState = useAppStore((s) => s.officialCarPackState);
  const updateState = useAppStore((s) => s.updateState);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);

  const currentTab = normalizeTab(activeTab);

  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Partial<Record<PrimaryTabId, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{
    x: number;
    w: number;
    visible: boolean;
    animated: boolean;
  }>({ x: 0, w: 0, visible: false, animated: false });

  const measureIndicator = useCallback(
    (allowAnimation: boolean) => {
      const btn = tabRefs.current[currentTab];
      if (!btn) return;
      const x = btn.offsetLeft;
      const w = btn.offsetWidth;
      if (w <= 0) return;
      setIndicator((prev) => ({
        x,
        w,
        visible: true,
        animated: allowAnimation && prev.visible,
      }));
    },
    [currentTab]
  );

  useLayoutEffect(() => {
    measureIndicator(true);
  }, [measureIndicator]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;

    const handleResize = () => measureIndicator(false);
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measureIndicator(false));
      observer.observe(navEl);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [measureIndicator]);

  const rawVersion = updateState.currentVersion?.trim();
  const versionLabel = rawVersion
    ? rawVersion.startsWith('v')
      ? rawVersion
      : `v${rawVersion}`
    : 'v6.4.0';

  const isDownloadingContent =
    mapInstallState.status === 'downloading' ||
    mapInstallState.status === 'installing' ||
    mapInstallState.status === 'browsing-hub' ||
    carPackInstallState.status === 'downloading' ||
    carPackInstallState.status === 'installing' ||
    carPackInstallState.status === 'browsing-hub' ||
    officialCarPackState.status === 'downloading' ||
    officialCarPackState.status === 'installing';

  const missingCriticalPaths =
    isInitialized &&
    (!detection.beamngInstallDir.found || !detection.beamngUserDir.found);

  const getTabDot = (tabId: PrimaryTabId): { tone: StatusDotTone; pulse?: boolean; title: string } | null => {
    if (tabId === 'console') {
      if (serverState.status === 'running') {
        return { tone: 'online', title: 'Servidor online' };
      }
      if (serverState.status === 'starting') {
        return { tone: 'warning', pulse: true, title: 'Servidor a iniciar' };
      }
      if (serverState.status === 'error') {
        return { tone: 'error', title: 'Erro no servidor' };
      }
      return null;
    }

    if (tabId === 'content' && isDownloadingContent) {
      return { tone: 'online', pulse: true, title: 'Transferência em curso' };
    }

    if (tabId === 'settings' && missingCriticalPaths) {
      return { tone: 'warning', title: 'Caminhos essenciais em falta' };
    }

    return null;
  };

  const handleMinimize = () => {
    void window.nohesi?.window.minimize();
  };

  const handleMaximize = () => {
    void window.nohesi?.window.maximizeToggle();
  };

  const handleClose = () => {
    void window.nohesi?.window.close();
  };

  return (
    <header className="app-drag relative z-20 flex h-14 shrink-0 items-center border-b border-white/[0.08] bg-[#0B0E13] pr-2 pl-5 select-none">
      {/* Left: Brand Wordmark + Version + Divider */}
      <div className="flex shrink-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="h-[18px] w-[3px] shrink-0 rounded-[1px] bg-[#E11D48]"
        />
        <span className="text-[14px] font-extrabold tracking-[0.18em] text-[#F4F6F8] uppercase">
          NOHESI
        </span>
        <span className="telemetry-num text-[10.5px] font-medium text-[#64748B]">
          {versionLabel}
        </span>
        {isPreviewMode && (
          <span className="rounded-[4px] border border-white/[0.08] bg-[#141821] px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.08em] text-[#94A3B8] uppercase">
            PREVIEW
          </span>
        )}
      </div>

      <span
        aria-hidden="true"
        className="mx-4 h-5 w-px shrink-0 bg-white/[0.08]"
      />

      {/* Primary 4-Tab Horizontal Navigation with GPU-Sliding Crimson Underline */}
      <nav
        ref={navRef}
        role="tablist"
        aria-label="Navegação principal"
        className="app-no-drag relative flex h-full shrink-0 items-stretch gap-1"
      >
        {NAV_TABS.map(({ id, label }) => {
          const active = currentTab === id;
          const dot = getTabDot(id);

          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(id)}
              className={`relative flex h-full items-center gap-2 px-3.5 text-[13px] font-semibold tracking-[0.01em] whitespace-nowrap transition-[color,transform] duration-150 active:scale-[0.97] ${
                active
                  ? 'text-[#FFFFFF]'
                  : 'text-[#94A3B8] hover:text-[#F4F6F8]'
              }`}
            >
              <span>{label}</span>
              {dot && (
                <span title={dot.title} className="inline-flex items-center">
                  <StatusDot status={dot.tone} pulse={dot.pulse} />
                </span>
              )}
            </button>
          );
        })}

        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#E11D48] ${
            indicator.visible ? 'opacity-100' : 'opacity-0'
          } ${
            indicator.animated
              ? 'transition-[transform,width,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
              : ''
          }`}
          style={{
            transform: `translate3d(${indicator.x}px, 0, 0)`,
            width: `${indicator.w}px`,
            willChange: 'transform, width',
          }}
        />
      </nav>

      {/* Frameless Drag Region Spacer */}
      <div className="app-drag h-full min-w-[24px] flex-1" aria-hidden="true" />

      {/* Right: Frameless Window Controls Only */}
      <div className="app-no-drag flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimizar"
          className="flex h-8 w-9 items-center justify-center rounded-[5px] text-[#94A3B8] transition-colors hover:bg-[#1A2130] hover:text-[#FFFFFF]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleMaximize}
          aria-label="Maximizar ou Restaurar"
          className="flex h-8 w-9 items-center justify-center rounded-[5px] text-[#94A3B8] transition-colors hover:bg-[#1A2130] hover:text-[#FFFFFF]"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Fechar"
          className="flex h-8 w-9 items-center justify-center rounded-[5px] text-[#94A3B8] transition-colors hover:bg-[#E11D48] hover:text-[#FFFFFF]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
};
