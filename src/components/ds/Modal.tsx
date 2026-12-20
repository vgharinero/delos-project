'use client';

import React, { useEffect, useId, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Surface } from './Surface';

const emptySubscribe = () => () => {};

type ModalSize = 'md' | 'lg' | 'xl';

const SIZE_CLASS: Record<ModalSize, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  size?: ModalSize;
  closeLabel?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
};

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  size = 'lg',
  closeLabel = 'Close',
  footer,
  children,
}: ModalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const titleId = useId();

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!isClient || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${SIZE_CLASS[size]} ds-reveal-up`}
      >
        <Surface
          tier="gilded"
          elevation="elevated"
          ornate
          className="overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Classical Header */}
          <div className="px-4 sm:px-6 py-4 border-b border-[var(--ds-border-hairline)] bg-[var(--ds-rail)] flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0 space-y-1">
              {eyebrow && (
                <div className="ds-eyebrow text-[var(--ds-gold)]">{eyebrow}</div>
              )}
              <h2
                id={titleId}
                className="ds-title text-2xl sm:text-[28px] text-[var(--ds-ink)] leading-tight"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="ds-body text-xs sm:text-sm text-[var(--ds-ink-muted)] leading-snug">
                  {subtitle}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="ds-btn ds-btn-ghost min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] p-0 border border-[var(--ds-border-frame)] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="px-4 sm:px-6 py-4 sm:py-5 overflow-y-auto max-h-[72vh] space-y-4">
            {children}
          </div>

          {/* Optional Sticky Footer */}
          {footer && (
            <div className="px-4 sm:px-6 py-3.5 border-t border-[var(--ds-border-hairline)] bg-[var(--ds-rail)] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              {footer}
            </div>
          )}
        </Surface>
      </div>
    </div>,
    document.body
  );
}
