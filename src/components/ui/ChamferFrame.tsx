import React from 'react';

export type ChamferTone =
  | 'gold'
  | 'violet'
  | 'iron'
  | 'emerald'
  | 'rose'
  | 'azure'
  | 'muted';

const TONE_CLASS: Record<ChamferTone, string> = {
  gold: 'border-delos-gold',
  violet: 'border-delos-violet',
  iron: 'border-delos-iron',
  emerald: 'border-delos-emerald',
  rose: 'border-delos-rose',
  azure: 'border-delos-azure',
  muted: 'border-delos-muted',
};

type ChamferFrameProps = {
  tone?: ChamferTone;
  className?: string;
  coreClassName?: string;
  children: React.ReactNode;
};

export function ChamferFrame({
  tone = 'gold',
  className = '',
  coreClassName = '',
  children,
}: ChamferFrameProps) {
  return (
    <div className={`chamfer-shell ${TONE_CLASS[tone]} ${className}`.trim()}>
      <div className={`chamfer-core ${coreClassName}`.trim()}>{children}</div>
    </div>
  );
}
