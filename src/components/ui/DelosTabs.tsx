'use client';

import React from 'react';

export type DelosTabItem<T extends string = string> = {
  id: T;
  label: string;
  count?: number;
};

type DelosTabsProps<T extends string> = {
  items: DelosTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
};

export function DelosTabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  className = '',
}: DelosTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-[3px] bg-[#080a0e] border border-white/10 ${className}`.trim()}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`min-h-9 px-3 rounded-[2px] text-xs font-semibold tracking-wide transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              isActive
                ? 'bg-[#D9B664]/16 text-[#F3D98B] border border-[#D9B664]/45'
                : 'text-[#9CA3AF] hover:text-[#F8F7F4] border border-transparent hover:bg-white/[0.04]'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`font-mono tabular-nums text-[11px] px-1 py-0.2 rounded-[2px] ${
                  isActive
                    ? 'text-[#F3D98B] bg-[#D9B664]/15'
                    : 'text-[#6B7280] bg-white/[0.04]'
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
