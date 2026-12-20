'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'locked';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'ds-btn-primary',
  secondary: 'ds-btn-secondary',
  ghost: 'ds-btn-ghost',
  danger: 'ds-btn-danger',
  locked: 'ds-btn-locked',
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-[13px]',
  lg: 'h-11 px-6 text-sm',
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled) || loading || variant === 'locked';
  const resolvedVariant = variant === 'locked' ? 'locked' : variant;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`ds-btn ${VARIANT_CLASS[resolvedVariant]} ${SIZE_CLASS[size]} ${fullWidth ? 'w-full' : ''} ${isDisabled && resolvedVariant !== 'locked' ? 'opacity-55 cursor-not-allowed' : ''} ${className}`.trim()}
      {...rest}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  variant?: Exclude<ButtonVariant, 'locked'>;
  size?: 'sm' | 'md';
};

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...rest
}: IconButtonProps) {
  const box = size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`ds-btn ${VARIANT_CLASS[variant]} ${box} p-0 shrink-0 ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
