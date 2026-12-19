import React from 'react';

export type VaultGaugeTone =
  | 'gold'
  | 'near-full'
  | 'iron'
  | 'emerald'
  | 'rose'
  | 'azure'
  | 'queue';

const TRACK_CLASS: Record<VaultGaugeTone, string> = {
  gold: 'vault-track-gold',
  'near-full': 'vault-track-gold',
  iron: 'vault-track-iron',
  emerald: 'vault-track-emerald',
  rose: 'vault-track-rose',
  azure: 'vault-track-azure',
  queue: 'vault-track-gold',
};

const FILL_CLASS: Record<VaultGaugeTone, string> = {
  gold: 'vault-fill fill-gold',
  'near-full': 'vault-fill fill-near-full',
  iron: 'vault-fill fill-iron',
  emerald: 'vault-fill fill-emerald',
  rose: 'vault-fill fill-rose',
  azure: 'vault-fill fill-azure',
  queue: 'queue-fill-gold',
};

const HEIGHT_CLASS = {
  xs: 'h-[4px]',
  sm: 'h-[6px]',
  md: 'h-[8px]',
};

type VaultGaugeProps = {
  percent: number;
  tone?: VaultGaugeTone;
  size?: 'xs' | 'sm' | 'md';
  notches?: boolean;
  className?: string;
};

export function VaultGauge({
  percent,
  tone = 'gold',
  size = 'sm',
  notches = false,
  className = '',
}: VaultGaugeProps) {
  const clamped = Math.min(100, Math.max(0, percent));

  return (
    <div
      className={`vault-track ${TRACK_CLASS[tone]} ${HEIGHT_CLASS[size]} ${className}`.trim()}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={FILL_CLASS[tone]} style={{ width: `${clamped}%` }} />
      {notches && <div className="vault-notches" aria-hidden="true" />}
    </div>
  );
}

export function DivineStrip() {
  return (
    <div className="divine-strip" aria-hidden="true">
      <span className="divine-pip" />
    </div>
  );
}
