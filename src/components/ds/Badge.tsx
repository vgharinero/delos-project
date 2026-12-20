import React from 'react';

export type MineralTone =
  | 'neutral'
  | 'gold'
  | 'olive'
  | 'lapis'
  | 'tyrian'
  | 'ochre'
  | 'terracotta'
  | 'pewter';

const TONE_STYLES: Record<MineralTone, React.CSSProperties> = {
  neutral: {
    color: 'var(--ds-ink-muted)',
    borderColor: 'var(--ds-border-frame)',
    backgroundColor: 'rgba(226, 214, 189, 0.05)',
  },
  gold: {
    color: 'var(--ds-gold-bright)',
    borderColor: 'rgba(198, 161, 86, 0.44)',
    backgroundColor: 'rgba(198, 161, 86, 0.11)',
  },
  olive: {
    color: 'var(--ds-olive-soft)',
    borderColor: 'rgba(104, 153, 122, 0.45)',
    backgroundColor: 'rgba(104, 153, 122, 0.12)',
  },
  lapis: {
    color: 'var(--ds-lapis-soft)',
    borderColor: 'rgba(94, 142, 176, 0.45)',
    backgroundColor: 'rgba(94, 142, 176, 0.12)',
  },
  tyrian: {
    color: 'var(--ds-tyrian-soft)',
    borderColor: 'rgba(148, 116, 171, 0.45)',
    backgroundColor: 'rgba(148, 116, 171, 0.13)',
  },
  ochre: {
    color: 'var(--ds-ochre-soft)',
    borderColor: 'rgba(194, 142, 72, 0.46)',
    backgroundColor: 'rgba(194, 142, 72, 0.13)',
  },
  terracotta: {
    color: 'var(--ds-terracotta-soft)',
    borderColor: 'rgba(181, 83, 88, 0.48)',
    backgroundColor: 'rgba(181, 83, 88, 0.14)',
  },
  pewter: {
    color: 'var(--ds-pewter-soft)',
    borderColor: 'rgba(135, 146, 163, 0.40)',
    backgroundColor: 'rgba(135, 146, 163, 0.10)',
  },
};

export const DOT_COLOR: Record<MineralTone, string> = {
  neutral: 'var(--ds-ink-subtle)',
  gold: 'var(--ds-gold-bright)',
  olive: 'var(--ds-olive)',
  lapis: 'var(--ds-lapis)',
  tyrian: 'var(--ds-tyrian)',
  ochre: 'var(--ds-ochre)',
  terracotta: 'var(--ds-terracotta)',
  pewter: 'var(--ds-pewter)',
};

type BadgeProps = {
  tone?: MineralTone;
  dot?: boolean;
  pulse?: boolean;
  className?: string;
  children: React.ReactNode;
};

export function Badge({
  tone = 'neutral',
  dot = false,
  pulse = false,
  className = '',
  children,
}: BadgeProps) {
  return (
    <span
      style={TONE_STYLES[tone]}
      className={`ds-num inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border text-[11px] font-semibold tracking-[0.03em] whitespace-nowrap ${className}`.trim()}
    >
      {dot && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: DOT_COLOR[tone] }}
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${pulse ? 'ds-calm-pulse' : ''}`}
        />
      )}
      {children}
    </span>
  );
}
