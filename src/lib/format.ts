export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

export function formatClockTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs < 10_000) {
    return Math.round(value).toLocaleString('en-US');
  }
  const units = [
    { v: 1e3, s: 'K' },
    { v: 1e6, s: 'M' },
    { v: 1e9, s: 'B' },
    { v: 1e12, s: 'T' },
  ];
  let idx = 0;
  for (let i = units.length - 1; i >= 0; i--) {
    if (abs >= units[i].v) {
      idx = i;
      break;
    }
  }
  while (idx < units.length) {
    const scaled = value / units[idx].v;
    const decimals = Math.abs(scaled) >= 100 ? 1 : 2;
    const numStr = scaled.toFixed(decimals);
    // Promote cleanly on rounding rollover (e.g. 999.95K -> 1.00M, never 1,000K)
    if (Math.abs(Number(numStr)) >= 1000 && idx < units.length - 1) {
      idx++;
      continue;
    }
    return numStr + units[idx].s;
  }
  return Math.round(value).toLocaleString('en-US');
}

export function formatDelta(value: number, sign: '+' | '-' = '+'): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(abs / 1e9 >= 100 ? 1 : 2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(abs / 1e6 >= 100 ? 1 : 2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(abs / 1e3 >= 100 ? 0 : 1)}K`;
  return `${sign}${Math.round(abs)}`;
}

export function formatTimeToFull(
  stored: number,
  cap: number,
  hourlyRate: number,
  labels: { full: string; halted: string } = { full: 'Full', halted: 'Halted' }
): string {
  if (stored >= cap) return labels.full;
  if (hourlyRate <= 0) return labels.halted;
  const totalMinutes = Math.max(1, Math.round(((cap - stored) / hourlyRate) * 60));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}
