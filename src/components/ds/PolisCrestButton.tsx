'use client';

import React from 'react';
import { DOT_COLOR, type MineralTone } from './Badge';

export type PolisPulseStatus = 'stable' | 'idle' | 'full' | 'attack';

export type PolisNodeData = {
  id: string;
  name: string;
  realm: string;
  coords: string;
  godName: string;
  capital?: boolean;
  eraRoman?: string;
  eraLabel?: string;
  status: PolisPulseStatus;
  artSrc: string;
};

export const STATUS_TONE: Record<PolisPulseStatus, MineralTone> = {
  stable: 'olive',
  idle: 'lapis',
  full: 'ochre',
  attack: 'terracotta',
};

export const STATUS_LABEL: Record<PolisPulseStatus, string> = {
  stable: 'Estable',
  idle: 'Cola libre',
  full: 'Almacén lleno',
  attack: 'Alerta naval',
};

type PolisCrestButtonProps = {
  activePolis: PolisNodeData;
  allPolises: PolisNodeData[];
  onClick: () => void;
  fullWidth?: boolean;
  ariaLabel?: string;
  countLabel?: string;
};

export function PolisCrestButton({
  activePolis,
  allPolises,
  onClick,
  fullWidth = false,
  ariaLabel,
  countLabel,
}: PolisCrestButtonProps) {
  const count = Math.max(1, allPolises.length);
  const ringR = 23;
  const cx = 26;
  const cy = 26;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        ariaLabel ?? `Cambiar polis (${activePolis.name}, ${count} en tu imperio)`
      }
      className={`ds-crest-btn group flex items-center gap-2.5 pr-3 pl-1 py-1 min-h-[44px] rounded-[3px] cursor-pointer transition-colors hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] focus-visible:outline-offset-2 ${
        fullWidth ? 'w-full' : 'shrink-0'
      }`}
    >
      <div className="relative w-[50px] h-[50px] shrink-0 flex items-center justify-center">
        <svg
          viewBox="0 0 52 52"
          className="ds-orbital-ring absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx={cx}
            cy={cy}
            r={ringR}
            fill="none"
            stroke="rgba(198,161,86,0.34)"
            strokeWidth="1"
          />
          {allPolises.map((p, idx) => {
            const angle = (-90 + (360 / count) * idx) * (Math.PI / 180);
            const px = cx + Math.cos(angle) * ringR;
            const py = cy + Math.sin(angle) * ringR;
            const isCurrent = p.id === activePolis.id;
            return (
              <circle
                key={p.id}
                cx={px}
                cy={py}
                r={isCurrent ? 3 : 2.2}
                fill={isCurrent ? 'var(--ds-gold-bright)' : DOT_COLOR[STATUS_TONE[p.status]]}
                stroke="var(--ds-rail)"
                strokeWidth="1"
              />
            );
          })}
        </svg>

        <div className="relative w-[36px] h-[36px] rounded-full overflow-hidden border border-[var(--ds-border-gilded)] shadow-[0_0_12px_rgba(198,161,86,0.16)]">
          <img
            src={activePolis.artSrc}
            alt={activePolis.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </div>
      </div>

      <div className="text-left leading-tight min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="ds-title text-[19px] text-[var(--ds-gold-bright)] truncate">
            {activePolis.name}
          </span>
          {activePolis.capital && (
            <span
              className="w-1.5 h-1.5 rotate-45 shrink-0"
              style={{ backgroundColor: 'var(--ds-gold)' }}
              aria-hidden="true"
            />
          )}
        </div>
        <div className="ds-num text-[11px] text-[var(--ds-ink-muted)] truncate flex items-center gap-1.5 mt-0.5">
          <span>{activePolis.realm}</span>
          {(activePolis.eraLabel || activePolis.eraRoman) && (
            <>
              <span className="text-[var(--ds-ink-subtle)]">·</span>
              <span className="text-[var(--ds-gold-bright)] font-semibold">
                {activePolis.eraLabel ?? `Era ${activePolis.eraRoman}`}
              </span>
            </>
          )}
          <span className="text-[var(--ds-ink-subtle)]">·</span>
          <span className="text-[var(--ds-ink-subtle)]">
            {countLabel ?? `${count} polis`}
          </span>
        </div>
      </div>
    </button>
  );
}
