'use client';

import React, { useState } from 'react';

export type ReticleButtonVariant = 'primary' | 'secondary' | 'danger' | 'locked';
export type ReticleTone = 'gold' | 'rose' | 'emerald';

type ReticleButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'className'
> & {
  variant?: ReticleButtonVariant;
  size?: 'sm' | 'md';
  reticleTone?: ReticleTone;
  fullWidth?: boolean;
  className?: string;
  children: React.ReactNode;
};

const VARIANT_CLASS: Record<ReticleButtonVariant, string> = {
  primary: 'b2-primary',
  secondary: 'b2-secondary',
  danger: 'b2-danger',
  locked: 'b2-locked',
};

export function ReticleButton({
  variant = 'primary',
  size = 'md',
  reticleTone,
  fullWidth = false,
  disabled,
  className = '',
  onClick,
  type = 'button',
  children,
  ...rest
}: ReticleButtonProps) {
  const [pulseId, setPulseId] = useState(0);
  const isLocked = Boolean(disabled) || variant === 'locked';
  const showReticle = !isLocked;

  const resolvedReticleTone =
    reticleTone ?? (variant === 'danger' ? 'rose' : 'gold');
  const reticleToneClass =
    resolvedReticleTone === 'rose'
      ? 'reticle-rose'
      : resolvedReticleTone === 'emerald'
      ? 'reticle-emerald'
      : '';

  const sizeClass =
    size === 'sm' ? 'min-h-9 px-3.5 text-xs' : 'min-h-11 px-5 text-xs sm:text-sm';

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isLocked) return;
    setPulseId((n) => n + 1);
    onClick?.(e);
  };

  const buttonEl = (
    <button
      type={type}
      disabled={isLocked}
      onClick={handleClick}
      className={`b2-face ${VARIANT_CLASS[variant]} ${sizeClass} ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );

  if (!showReticle) {
    return buttonEl;
  }

  return (
    <span
      className={`reticle-host ${reticleToneClass} ${fullWidth ? 'flex w-full' : ''}`.trim()}
    >
      <span className="reticle-tick rt-tl" aria-hidden="true" />
      <span className="reticle-tick rt-tr" aria-hidden="true" />
      <span className="reticle-tick rt-bl" aria-hidden="true" />
      <span className="reticle-tick rt-br" aria-hidden="true" />
      {pulseId > 0 && (
        <span
          key={pulseId}
          className="pulse-ring"
          aria-hidden="true"
          onAnimationEnd={() => setPulseId(0)}
        />
      )}
      {buttonEl}
    </span>
  );
}
