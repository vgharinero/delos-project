'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Settings } from 'lucide-react';
import { NavIcon, type GameNavIconKind } from './GameIcons';

export function DelosSigil({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="18" cy="18" r="16" stroke="rgba(198,161,86,0.52)" strokeWidth="1" />
      <circle
        cx="18"
        cy="18"
        r="12.5"
        stroke="rgba(226,214,189,0.12)"
        strokeWidth="1"
        strokeDasharray="2 3"
      />
      <path
        d="M18 9.5L25.5 23.5H10.5L18 9.5Z"
        stroke="var(--ds-gold-bright)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="18.8" r="1.4" fill="var(--ds-gold-bright)" />
    </svg>
  );
}

export type NavRailItem<T extends string = string> = {
  id: T;
  label: string;
  icon: GameNavIconKind;
  count?: number;
};

type NavRailProps<T extends string> = {
  items: NavRailItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  clockText: string;
  truceLabel?: string;
  playerSlot?: React.ReactNode;
  polisSlot?: React.ReactNode;
  footerActions?: React.ReactNode;
  onSettingsClick?: () => void;
};

export function NavRail<T extends string>({
  items,
  activeId,
  onChange,
  clockText,
  truceLabel = 'Tregua',
  playerSlot,
  polisSlot,
  footerActions,
  onSettingsClick,
}: NavRailProps<T>) {
  const navRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [indicator, setIndicator] = useState({ top: 0, height: 0, ready: false });

  const measure = useCallback(() => {
    const container = navRef.current;
    const activeBtn = btnRefs.current.get(activeId);
    if (!container || !activeBtn) return;
    const cRect = container.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    setIndicator({
      top: bRect.top - cRect.top,
      height: bRect.height,
      ready: true,
    });
  }, [activeId]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [measure, items.length]);

  const setBtnRef = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) btnRefs.current.set(id, el);
    else btnRefs.current.delete(id);
  };

  return (
    <aside className="ds-surface-rail border-b lg:border-b-0 lg:border-r border-[var(--ds-border-hairline)] flex flex-col justify-between w-full lg:w-[228px] shrink-0 lg:h-full">
      <div className="flex flex-col lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
        {/* Zone 1: Player Identity (flush full-bleed portrait card) */}
        {playerSlot && (
          <div className="border-b border-[var(--ds-border-hairline)] shrink-0">
            {playerSlot}
          </div>
        )}

        {/* Zone 2: Active Polis Crest (opens Astrolabe) */}
        {polisSlot && (
          <div className="px-2.5 py-2.5 border-b border-[var(--ds-border-hairline)]">
            {polisSlot}
          </div>
        )}

        {/* Zone 3: Noble Horizontal Navigation Rows */}
        <nav
          ref={navRef}
          aria-label="Navegación principal"
          className="relative flex lg:flex-col gap-0.5 p-2 overflow-x-auto"
        >
          {/* Quiet obsidian elevation glide + left vertical bronze hairline (NO yellow wash) */}
          <span
            aria-hidden="true"
            className="ds-glide hidden lg:block pointer-events-none absolute left-2 right-2 rounded-[2px]"
            style={{
              top: 0,
              height: `${indicator.height}px`,
              transform: `translateY(${indicator.top}px)`,
              opacity: indicator.ready ? 1 : 0,
              backgroundColor: 'rgba(226, 214, 189, 0.055)',
            }}
          >
            <span
              className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, var(--ds-gold-bright) 28%, var(--ds-gold-bright) 72%, transparent 100%)',
              }}
            />
          </span>

          {items.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                ref={setBtnRef(item.id)}
                type="button"
                onClick={() => onChange(item.id)}
                className={`relative z-10 h-10 px-3 rounded-[2px] flex items-center justify-between gap-2.5 cursor-pointer transition-colors shrink-0 lg:w-full focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] ${
                  active
                    ? 'text-[var(--ds-ink)] font-semibold'
                    : 'text-[var(--ds-ink-subtle)] hover:text-[var(--ds-ink-muted)] font-medium'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <NavIcon
                    kind={item.icon}
                    className={`w-[18px] h-[18px] transition-colors ${
                      active ? 'text-[var(--ds-gold-bright)]' : 'text-[var(--ds-ink-subtle)]'
                    }`}
                  />
                  <span className="text-[13px] tracking-[0.015em] whitespace-nowrap">
                    {item.label}
                  </span>
                </span>

                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`ds-num text-[11px] font-medium px-1.5 py-0.5 rounded-[2px] ${
                      active
                        ? 'text-[var(--ds-gold-bright)] bg-white/[0.06]'
                        : 'text-[var(--ds-ink-subtle)]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}

                {/* Subtle mobile bottom hairline */}
                <span
                  aria-hidden="true"
                  className="lg:hidden absolute bottom-0 inset-x-2 h-[1.5px] transition-opacity"
                  style={{
                    opacity: active ? 1 : 0,
                    backgroundColor: 'var(--ds-gold-bright)',
                  }}
                />
              </button>
            );
          })}
        </nav>
      </div>

      {/* Zone 4: Integrated World Clock, Night Truce & Settings */}
      <div className="hidden lg:flex items-center justify-between gap-2 px-3 py-2.5 border-t border-[var(--ds-border-hairline)] text-xs shrink-0">
        <div
          title="Hora del universo · Tregua nocturna activa"
          className="inline-flex items-center gap-2 min-w-0"
        >
          <Moon className="w-3.5 h-3.5 text-[var(--ds-lapis-soft)] shrink-0" />
          <div className="leading-tight">
            <div className="ds-num font-semibold text-[var(--ds-ink-muted)] leading-none">
              {clockText} UTC
            </div>
            <div className="text-[10px] font-semibold tracking-[0.1em] uppercase text-[var(--ds-lapis-soft)]/80 mt-0.5 leading-none">
              {truceLabel}
            </div>
          </div>
        </div>

        {footerActions ? (
          <div className="flex items-center gap-1 shrink-0">{footerActions}</div>
        ) : onSettingsClick ? (
          <button
            type="button"
            onClick={onSettingsClick}
            aria-label="Ajustes"
            title="Ajustes"
            className="w-7 h-7 rounded-[2px] inline-flex items-center justify-center text-[var(--ds-ink-subtle)] hover:text-[var(--ds-gold-bright)] hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)]"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>
    </aside>
  );
}
