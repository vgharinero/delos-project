'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ChamferFrame, type ChamferTone } from './ChamferFrame';

export type TelemetryRow = {
  label: string;
  value: string;
};

const ACCENT_CLASS: Record<ChamferTone, string> = {
  gold: 'text-[#F3D98B]',
  violet: 'text-[#D8B4FE]',
  iron: 'text-[#E2E8F0]',
  emerald: 'text-[#6EE7B7]',
  rose: 'text-[#FDA4AF]',
  azure: 'text-[#7DD3FC]',
  muted: 'text-[#F8F7F4]',
};

const emptySubscribe = () => () => {};

type TelemetryTooltipProps = {
  tone?: ChamferTone;
  title: string;
  subtitle?: string;
  rows: TelemetryRow[];
  className?: string;
  children: React.ReactNode;
};

export function TelemetryTooltip({
  tone = 'gold',
  title,
  subtitle,
  rows,
  className = '',
  children,
}: TelemetryTooltipProps) {
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);

  const clampPosition = (x: number, y: number) => {
    const width = 248;
    const estHeight = 56 + rows.length * 24;
    const pad = 12;
    const left =
      x + 14 + width > window.innerWidth - pad
        ? Math.max(pad, x - width - 14)
        : x + 14;
    const top =
      y + 14 + estHeight > window.innerHeight - pad
        ? Math.max(pad, y - estHeight - 14)
        : y + 14;
    return { left, top };
  };

  return (
    <div
      className={`outline-none focus-visible:ring-2 focus-visible:ring-[#F3D98B]/70 rounded-[2px] ${className}`.trim()}
      tabIndex={0}
      onMouseEnter={(e) => setCoords(clampPosition(e.clientX, e.clientY))}
      onMouseMove={(e) => setCoords(clampPosition(e.clientX, e.clientY))}
      onMouseLeave={() => setCoords(null)}
      onFocus={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setCoords(clampPosition(rect.left + rect.width / 2 - 12, rect.bottom));
      }}
      onBlur={() => setCoords(null)}
    >
      {children}
      {isClient &&
        coords &&
        createPortal(
          <div
            role="tooltip"
            className="fixed z-[999] pointer-events-none w-[248px]"
            style={{ left: coords.left, top: coords.top }}
          >
            <ChamferFrame tone={tone} coreClassName="bg-[#0d1016] p-3 space-y-2 shadow-2xl">
              <div className="pb-1.5 border-b border-white/10">
                <div className={`text-sm font-bold leading-tight ${ACCENT_CLASS[tone]}`}>
                  {title}
                </div>
                {subtitle && (
                  <div className="text-xs text-[#9CA3AF] leading-snug mt-0.5">
                    {subtitle}
                  </div>
                )}
              </div>
              <div className="space-y-1.5 text-xs">
                {rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="text-[#9CA3AF] whitespace-nowrap">
                      {row.label}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#F8F7F4] whitespace-nowrap">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </ChamferFrame>
          </div>,
          document.body
        )}
    </div>
  );
}
