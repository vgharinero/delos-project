import React from 'react';

export type SurfaceTier = 'hairline' | 'frame' | 'gilded';
export type SurfaceElevation = 'rail' | 'surface' | 'elevated' | 'recessed';

const TIER_CLASS: Record<SurfaceTier, string> = {
  hairline: 'ds-tier-hairline',
  frame: 'ds-tier-frame',
  gilded: 'ds-tier-gilded',
};

const ELEVATION_CLASS: Record<SurfaceElevation, string> = {
  rail: 'ds-surface-rail',
  surface: 'ds-surface-base',
  elevated: 'ds-surface-elevated',
  recessed: 'ds-surface-recessed',
};

type SurfaceProps = React.HTMLAttributes<HTMLDivElement> & {
  tier?: SurfaceTier;
  elevation?: SurfaceElevation;
  ornate?: boolean;
};

export function Surface({
  tier = 'frame',
  elevation = 'surface',
  ornate = false,
  className = '',
  children,
  ...rest
}: SurfaceProps) {
  return (
    <div
      className={`rounded-[3px] ${ELEVATION_CLASS[elevation]} ${TIER_CLASS[tier]} ${ornate ? 'ds-corner-marks' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
