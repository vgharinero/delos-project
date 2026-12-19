'use client';

import React from 'react';
import { formatCompact } from '@/lib/format';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

type DigitRollerProps = {
  value: number;
  className?: string;
};

export function DigitRoller({ value, className = '' }: DigitRollerProps) {
  const formatted = formatCompact(value);

  return (
    <span className={`roller-group ${className}`.trim()} aria-label={Math.round(value).toLocaleString('en-US')}>
      {formatted.split('').map((ch, idx) => {
        if (ch === ',') {
          return (
            <span key={`c-${idx}`} className="digit-comma" aria-hidden="true">
              ,
            </span>
          );
        }
        if (ch === '.') {
          return (
            <span key={`d-${idx}`} className="digit-dot" aria-hidden="true">
              .
            </span>
          );
        }
        if (/[KMBT]/.test(ch)) {
          return (
            <span key={`s-${idx}`} className="digit-suffix" aria-hidden="true">
              {ch}
            </span>
          );
        }
        const digit = Number(ch);
        return (
          <span key={`n-${idx}-${formatted.length}`} className="digit-window" aria-hidden="true">
            <span
              className="digit-strip"
              style={{ transform: `translateY(-${digit * 10}%)` }}
            >
              {DIGITS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
