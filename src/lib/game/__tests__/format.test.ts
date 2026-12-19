import { describe, expect, it } from 'vitest';
import {
  formatClockTimer,
  formatCompact,
  formatDelta,
  formatDuration,
  formatTimeToFull,
} from '@/lib/format';

describe('format helpers', () => {
  it('formats durations and clock timers cleanly', () => {
    expect(formatDuration(14)).toBe('14s');
    expect(formatDuration(135)).toBe('2m 15s');
    expect(formatDuration(3725)).toBe('1h 02m 05s');
    expect(formatClockTimer(0)).toBe('00:00');
    expect(formatClockTimer(75)).toBe('01:15');
    expect(formatClockTimer(3725)).toBe('1:02:05');
  });

  it('compacts large numbers with clean rollover guards', () => {
    expect(formatCompact(0)).toBe('0');
    expect(formatCompact(1240)).toBe('1,240');
    expect(formatCompact(9999)).toBe('9,999');
    expect(formatCompact(10000)).toBe('10.00K');
    expect(formatCompact(482500)).toBe('482.5K');
    expect(formatCompact(999950)).toBe('1.00M');
    expect(formatCompact(18420000)).toBe('18.42M');
    expect(formatCompact(999950000)).toBe('1.00B');
    expect(formatCompact(2480000000)).toBe('2.48B');
    expect(formatCompact(1420000000000)).toBe('1.42T');
  });

  it('formats signed deltas and time to full', () => {
    expect(formatDelta(12)).toBe('+12');
    expect(formatDelta(14200, '-')).toBe('-14.2K');
    expect(formatDelta(1200000)).toBe('+1.20M');
    expect(formatTimeToFull(750000, 750000, 200)).toBe('Full');
    expect(formatTimeToFull(400, 1000, 0)).toBe('Halted');
    expect(formatTimeToFull(482500, 750000, 24500)).toBe('10h 55m');
    expect(formatTimeToFull(0, 4000000000, 124000000)).toBe('1d 8h');
  });
});
