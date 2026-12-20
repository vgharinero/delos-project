import React from 'react';
import type { MineralTone } from './Badge';

const FILL_GRADIENT: Record<MineralTone, string> = {
  neutral: 'linear-gradient(90deg, #4b5563 0%, #8792a3 100%)',
  gold: 'linear-gradient(90deg, #6e5424 0%, #c6a156 68%, #e3c888 100%)',
  olive: 'linear-gradient(90deg, #3c5c48 0%, #68997a 68%, #9ac4a8 100%)',
  lapis: 'linear-gradient(90deg, #335066 0%, #5e8eb0 68%, #8fb8d4 100%)',
  tyrian: 'linear-gradient(90deg, #533e63 0%, #9474ab 68%, #bca1d1 100%)',
  ochre: 'linear-gradient(90deg, #6e4e22 0%, #c28e48 68%, #deb477 100%)',
  terracotta: 'linear-gradient(90deg, #662a2e 0%, #b55358 68%, #d9868b 100%)',
  pewter: 'linear-gradient(90deg, #4a5360 0%, #8792a3 72%, #b2bccb 100%)',
};

const HEIGHT_CLASS = {
  xs: 'h-[3px]',
  sm: 'h-[5px]',
  md: 'h-[7px]',
};

type GaugeProps = {
  percent: number;
  tone?: MineralTone;
  size?: 'xs' | 'sm' | 'md';
  notches?: boolean;
  /** Percentage of total bar capacity that will be spent (for live hover-preview) */
  previewSpendPercent?: number;
  previewInsufficient?: boolean;
  ariaLabel?: string;
  className?: string;
};

export function Gauge({
  percent,
  tone = 'gold',
  size = 'sm',
  notches = false,
  previewSpendPercent = 0,
  previewInsufficient = false,
  ariaLabel,
  className = '',
}: GaugeProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  const clampedSpend = Math.min(clamped, Math.max(0, previewSpendPercent));
  const remaining = Math.max(0, clamped - clampedSpend);
  const hasPreview = previewSpendPercent > 0;

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`relative w-full overflow-hidden rounded-[1px] ds-surface-recessed border border-[var(--ds-border-hairline)] ${HEIGHT_CLASS[size]} ${className}`.trim()}
    >
      {/* Main remaining fill */}
      <div
        className="h-full transition-[width] duration-300 ease-out"
        style={{
          width: `${hasPreview ? (previewInsufficient ? clamped : remaining) : clamped}%`,
          background: previewInsufficient
            ? FILL_GRADIENT.terracotta
            : FILL_GRADIENT[tone],
        }}
      />

      {/* Preview spend slice */}
      {hasPreview && !previewInsufficient && clampedSpend > 0 && (
        <div
          className="absolute top-0 bottom-0 transition-all duration-200 ease-out"
          style={{
            left: `${remaining}%`,
            width: `${clampedSpend}%`,
            background:
              'repeating-linear-gradient(-45deg, rgba(222,180,119,0.9) 0px, rgba(222,180,119,0.9) 3px, rgba(122,95,43,0.95) 3px, rgba(122,95,43,0.95) 6px)',
          }}
        />
      )}

      {notches && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none ds-gauge-notches"
        />
      )}
    </div>
  );
}
