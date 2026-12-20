'use client';

import React from 'react';

type TextInputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
  error?: string;
};

export function TextInput({
  label,
  hint,
  error,
  id,
  className = '',
  ...rest
}: TextInputProps) {
  const inputEl = (
    <input
      id={id}
      className={`w-full h-10 px-3.5 rounded-[2px] ds-surface-recessed border text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-subtle)] transition-colors outline-none focus:border-[var(--ds-border-gilded)] ${
        error ? 'border-[var(--ds-terracotta)]' : 'border-[var(--ds-border-frame)]'
      } ${className}`.trim()}
      {...rest}
    />
  );

  if (!label && !hint && !error) return inputEl;

  return (
    <label className="block space-y-1.5">
      {label && (
        <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
          {label}
        </span>
      )}
      {inputEl}
      {error ? (
        <span className="block text-xs text-[var(--ds-terracotta-soft)]">
          {error}
        </span>
      ) : hint ? (
        <span className="block text-xs text-[var(--ds-ink-subtle)]">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

type GameSwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
};

export function GameSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: GameSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`group flex items-center justify-between gap-3 w-full text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-[var(--ds-ink)] leading-snug">
          {label}
        </div>
        {description && (
          <div className="text-xs text-[var(--ds-ink-subtle)] leading-snug mt-0.5">
            {description}
          </div>
        )}
      </div>
      <span
        aria-hidden="true"
        className="relative w-10 h-5 shrink-0 rounded-[2px] border transition-colors duration-200 ds-surface-recessed"
        style={{
          borderColor: checked
            ? 'var(--ds-border-gilded)'
            : 'var(--ds-border-frame)',
        }}
      >
        <span
          className="absolute top-[2px] w-3.5 h-3.5 rounded-[1px] transition-all duration-200"
          style={{
            left: checked ? '21px' : '2px',
            background: checked
              ? 'linear-gradient(180deg, #e3c888 0%, #b89146 100%)'
              : '#4b5563',
            boxShadow: checked
              ? '0 0 8px rgba(198,161,86,0.35)'
              : 'none',
          }}
        />
      </span>
    </button>
  );
}
