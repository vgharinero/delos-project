'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

export type TabItem<T extends string = string> = {
  id: T;
  label: string;
  count?: number;
};

type TabsVariant = 'primary' | 'filter' | 'underline' | 'segmented';

type TabsProps<T extends string> = {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  variant?: TabsVariant;
  ariaLabel: string;
  className?: string;
};

type IndicatorRect = {
  left: number;
  width: number;
  ready: boolean;
};

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  variant = 'primary',
  ariaLabel,
  className = '',
}: TabsProps<T>) {
  const isFilter = variant === 'filter' || variant === 'segmented';
  const listRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [indicator, setIndicator] = useState<IndicatorRect>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const container = listRef.current;
    const activeBtn = btnRefs.current.get(activeId);
    if (!container || !activeBtn) return;
    const cRect = container.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    setIndicator({
      left: bRect.left - cRect.left + container.scrollLeft,
      width: bRect.width,
      ready: true,
    });
  }, [activeId]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(measure);
    const container = listRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return () => window.cancelAnimationFrame(raf);
    }
    const observer = new ResizeObserver(() => measure());
    observer.observe(container);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, items.length]);

  const setBtnRef = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) btnRefs.current.set(id, el);
    else btnRefs.current.delete(id);
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative flex items-center overflow-x-auto ${
        isFilter
          ? 'gap-1'
          : 'gap-1 border-b border-[var(--ds-border-hairline)]'
      } ${className}`.trim()}
    >
      {/* Unified gliding bottom hairline indicator for BOTH primary & filter tabs */}
      <span
        aria-hidden="true"
        className="ds-glide pointer-events-none absolute bottom-0 left-0"
        style={{
          width: `${indicator.width}px`,
          transform: `translateX(${indicator.left}px)`,
          opacity: indicator.ready ? 1 : 0,
        }}
      >
        <span
          className="block w-full"
          style={{
            height: isFilter ? '1.5px' : '2px',
            background: isFilter
              ? 'linear-gradient(90deg, transparent 0%, rgba(241,236,225,0.75) 20%, rgba(241,236,225,0.75) 80%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, var(--ds-gold-bright) 18%, var(--ds-gold-bright) 82%, transparent 100%)',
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
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative z-10 inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] focus-visible:outline-offset-2 ${
              isFilter
                ? `h-8 px-2.5 text-xs tracking-[0.02em] ${
                    active
                      ? 'text-[var(--ds-ink)] font-semibold'
                      : 'text-[var(--ds-ink-subtle)] hover:text-[var(--ds-ink-muted)] font-medium'
                  }`
                : `h-10 px-3.5 text-[13px] font-semibold tracking-[0.02em] ${
                    active
                      ? 'text-[var(--ds-gold-bright)]'
                      : 'text-[var(--ds-ink-muted)] hover:text-[var(--ds-ink)]'
                  }`
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`ds-num text-[11px] font-medium transition-colors ${
                  active
                    ? isFilter
                      ? 'text-[var(--ds-ink-muted)]'
                      : 'text-[var(--ds-gold-bright)]/80'
                    : 'text-[var(--ds-ink-subtle)]'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
