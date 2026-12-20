'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles } from 'lucide-react';
import { RESOURCE_ART } from '@/lib/game/art';
import { Gauge } from './Gauge';
import { ResourceIcon, type GameResourceIconKind } from './GameIcons';
import { Surface } from './Surface';
import type { MineralTone } from './Badge';

export type DsResourceKey = 'wood' | 'stone' | 'grain' | 'gold';

const RES_LABEL: Record<DsResourceKey, string> = {
  wood: 'Madera',
  stone: 'Mármol',
  grain: 'Grano',
  gold: 'Dracmas',
};

const RES_FLAVOR: Record<DsResourceKey, string> = {
  wood: 'Cedro y pino para trirremes, vigas y andamiaje.',
  stone: 'Mármol pentélico para santuarios, bóvedas y murallas.',
  grain: 'Cebada y olivos para ciudadanos y campañas militares.',
  gold: 'Dracmas acuñados en el ágora para obras y flotas.',
};

const ACCENT_HEX: Record<MineralTone, string> = {
  neutral: 'var(--ds-ink-subtle)',
  gold: 'var(--ds-gold)',
  olive: 'var(--ds-olive)',
  lapis: 'var(--ds-lapis)',
  tyrian: 'var(--ds-tyrian)',
  ochre: 'var(--ds-ochre)',
  terracotta: 'var(--ds-terracotta)',
  pewter: 'var(--ds-pewter)',
};

const ACCENT_SOFT: Record<MineralTone, string> = {
  neutral: 'var(--ds-ink)',
  gold: 'var(--ds-gold-bright)',
  olive: 'var(--ds-olive-soft)',
  lapis: 'var(--ds-lapis-soft)',
  tyrian: 'var(--ds-tyrian-soft)',
  ochre: 'var(--ds-ochre-soft)',
  terracotta: 'var(--ds-terracotta-soft)',
  pewter: 'var(--ds-pewter-soft)',
};

const ACCENT_BORDER: Record<MineralTone, string> = {
  neutral: 'var(--ds-border-frame)',
  gold: 'rgba(198, 161, 86, 0.36)',
  olive: 'rgba(104, 153, 122, 0.44)',
  lapis: 'rgba(94, 142, 176, 0.46)',
  tyrian: 'rgba(148, 116, 171, 0.48)',
  ochre: 'rgba(194, 142, 72, 0.50)',
  terracotta: 'rgba(181, 83, 88, 0.58)',
  pewter: 'rgba(135, 146, 163, 0.42)',
};

const ACCENT_BORDER_HOVER: Record<MineralTone, string> = {
  neutral: 'rgba(226, 214, 189, 0.30)',
  gold: 'rgba(227, 200, 136, 0.62)',
  olive: 'rgba(154, 196, 168, 0.68)',
  lapis: 'rgba(143, 184, 212, 0.68)',
  tyrian: 'rgba(188, 161, 209, 0.68)',
  ochre: 'rgba(222, 180, 119, 0.72)',
  terracotta: 'rgba(217, 134, 139, 0.75)',
  pewter: 'rgba(178, 188, 203, 0.64)',
};

const ACCENT_TOP_BEVEL: Record<MineralTone, string> = {
  neutral: 'rgba(226, 214, 189, 0.08)',
  gold: 'rgba(227, 200, 136, 0.22)',
  olive: 'rgba(154, 196, 168, 0.22)',
  lapis: 'rgba(143, 184, 212, 0.24)',
  tyrian: 'rgba(188, 161, 209, 0.24)',
  ochre: 'rgba(222, 180, 119, 0.26)',
  terracotta: 'rgba(217, 134, 139, 0.26)',
  pewter: 'rgba(178, 188, 203, 0.20)',
};

export type EconomyPreview = {
  costs: Partial<Record<DsResourceKey, number>>;
  deltaWorkers?: number;
  deltaJoy?: number;
};

export type EconomyDeltaPopup = {
  id: number;
  key: DsResourceKey;
  text: string;
  isSpend: boolean;
};

export type ConstraintMetrics = {
  workersUsed: number;
  workersMax: number;
  joyBonusPct: number;
  faithCurrent: number;
  faithMax: number;
};

export type EconomyTelemetryMeta = {
  godName?: string;
  godBonuses?: Partial<Record<DsResourceKey, number>>;
  baseRates?: Partial<Record<DsResourceKey, number>>;
  faithRatePerHour?: number;
  joySummary?: string;
};

export type EconomyBreakdownRow = {
  label: string;
  value: string;
  tone?: MineralTone;
};

export type EconomyEraBadge = {
  roman: string;
  label: string;
  canAscend?: boolean;
  ascendHint?: string;
  onClick?: () => void;
};

export type EconomyRelicsBadge = {
  label: string;
  count: number;
  tooltip?: string;
  onClick?: () => void;
};

export type TopEconomyActivePower = {
  id: string;
  label: string;
  remainingText: string;
  summary?: string;
};

export type TopEconomyBarLabels = {
  resources?: Partial<Record<DsResourceKey, string>>;
  flavors?: Partial<Record<DsResourceKey | 'workers' | 'joy' | 'faith', string>>;
  workers?: string;
  joy?: string;
  faith?: string;
  stored?: string;
  basePerHour?: string;
  netPerHour?: string;
  fullRate?: string;
  fullShort?: string;
  fillIn?: string;
  vaultFull?: string;
  halted?: string;
  godBonus?: (godName: string) => string;
  civicJoy?: string;
  assigned?: string;
  workforceCap?: string;
  available?: string;
  utilization?: string;
  status?: string;
  prosperous?: string;
  unrest?: string;
  outputMod?: string;
  balance?: string;
  needsAmphitheater?: string;
  civicStable?: string;
  patronDeity?: string;
  currentPool?: string;
  generationPerHour?: string;
  maxed?: string;
  maxIn?: string;
};

type TopEconomyBarProps = {
  amounts: Record<DsResourceKey, number>;
  capacities: Record<DsResourceKey, number>;
  ratesPerHour: Record<DsResourceKey, number>;
  constraints: ConstraintMetrics;
  preview?: EconomyPreview | null;
  popups?: EconomyDeltaPopup[];
  telemetryMeta?: EconomyTelemetryMeta;
  eraBadge?: EconomyEraBadge;
  relicsBadge?: EconomyRelicsBadge;
  activePowers?: TopEconomyActivePower[];
  breakdowns?: Partial<
    Record<DsResourceKey | 'faith' | 'workers' | 'joy', EconomyBreakdownRow[]>
  >;
  labels?: TopEconomyBarLabels;
};

type TooltipRow = {
  label: string;
  value: string;
  highlight?: string;
};

type UnifiedPlaque = {
  id: GameResourceIconKind;
  label: string;
  flavor: string;
  artSrc: string;
  artPos: string;
  value: React.ReactNode;
  subText: string;
  subColor: string;
  valueColor: string;
  percent: number;
  tone: MineralTone;
  borderColor: string;
  hoverBorderColor: string;
  topBevelColor: string;
  notches?: boolean;
  previewSpendPercent?: number;
  previewInsufficient?: boolean;
  popups?: EconomyDeltaPopup[];
  tooltipRows: TooltipRow[];
};

const emptySubscribe = () => () => {};

function fmtNum(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(1)}k`;
  return `${sign}${Math.round(abs).toLocaleString('es-ES')}`;
}

function fmtExact(n: number): string {
  return Math.round(n).toLocaleString('es-ES');
}

function fmtTimeToTarget(
  current: number,
  max: number,
  ratePerHour: number,
  fullText = 'Bóveda llena',
  haltedText = 'Detenido'
): string {
  if (current >= max) return fullText;
  if (ratePerHour <= 0) return haltedText;
  const hours = (max - current) / ratePerHour;
  if (hours < 1) {
    return `~${Math.max(1, Math.round(hours * 60))}m`;
  }
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (h >= 48) {
    return `~${Math.round(hours / 24)}d ${h % 24}h`;
  }
  return m > 0 ? `~${h}h ${String(m).padStart(2, '0')}m` : `~${h}h`;
}

function PlaqueCard({ plaque }: { plaque: UnifiedPlaque }) {
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);
  const [hovered, setHovered] = useState(false);

  const openFromEl = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const width = 264;
    const estHeight = 112 + plaque.tooltipRows.length * 24;
    const pad = 12;

    const centeredLeft = rect.left + rect.width / 2 - width / 2;
    const left = Math.max(pad, Math.min(window.innerWidth - width - pad, centeredLeft));

    const belowTop = rect.bottom + 10;
    const aboveTop = rect.top - estHeight - 10;
    const top = belowTop + estHeight > window.innerHeight - pad ? Math.max(pad, aboveTop) : belowTop;

    setHovered(true);
    setCoords({ left, top });
  };

  return (
    <div
      tabIndex={0}
      onMouseEnter={(e) => openFromEl(e.currentTarget)}
      onMouseLeave={() => {
        setHovered(false);
        setCoords(null);
      }}
      onFocus={(e) => openFromEl(e.currentTarget)}
      onBlur={() => {
        setHovered(false);
        setCoords(null);
      }}
      className="group relative rounded-[3px] border transition-colors min-w-0 cursor-help focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)] focus-visible:outline-offset-1"
      style={{
        borderColor: hovered ? plaque.hoverBorderColor : plaque.borderColor,
        boxShadow: `inset 0 1px 0 ${plaque.topBevelColor}, 0 4px 12px rgba(0,0,0,0.24)`,
        backgroundColor: 'var(--ds-surface)',
      }}
    >
      {plaque.popups?.map((pop) => (
        <span
          key={pop.id}
          className="ds-delta-float ds-num absolute left-1/2 -top-2.5 z-30 pointer-events-none px-1.5 py-0.5 rounded-[2px] text-[11px] font-semibold whitespace-nowrap border"
          style={{
            backgroundColor: 'var(--ds-elevated)',
            borderColor: pop.isSpend ? 'var(--ds-terracotta)' : 'var(--ds-olive)',
            color: pop.isSpend ? 'var(--ds-terracotta-soft)' : 'var(--ds-olive-soft)',
          }}
        >
          {pop.text}
        </span>
      ))}

      <div className="ds-art-plaque relative h-[54px] rounded-[2px] flex flex-col justify-between">
        <img
          src={plaque.artSrc}
          alt={plaque.label}
          className="ds-art-zoom absolute inset-0 w-full h-full object-cover"
          style={{ objectPosition: plaque.artPos }}
        />

        <div className="relative z-10 flex-1 pl-2 pr-2.5 pt-1.5 pb-1 flex flex-col justify-center items-end text-right leading-tight min-w-0">
          <div className="flex items-center gap-1.5 max-w-full">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ds-ink-muted)] truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
              {plaque.label}
            </span>
            {plaque.subText && (
              <span
                className="ds-num text-[11px] font-semibold shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                style={{ color: plaque.subColor }}
              >
                {plaque.subText}
              </span>
            )}
          </div>

          <div
            className="ds-num text-[15px] font-bold tracking-[0.01em] mt-0.5 whitespace-nowrap drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
            style={{ color: plaque.valueColor }}
          >
            {plaque.value}
          </div>
        </div>

        <div className="relative z-10 px-1.5 pb-1">
          <Gauge
            percent={plaque.percent}
            tone={plaque.tone}
            size="xs"
            notches={plaque.notches}
            previewSpendPercent={plaque.previewSpendPercent}
            previewInsufficient={plaque.previewInsufficient}
            ariaLabel={plaque.label}
          />
        </div>
      </div>

      {isClient &&
        coords &&
        createPortal(
          <div
            role="tooltip"
            className="fixed z-[999] pointer-events-none w-[264px] ds-reveal-up"
            style={{ left: coords.left, top: coords.top }}
          >
            <Surface tier="gilded" elevation="elevated" className="overflow-hidden">
              <div
                aria-hidden="true"
                className="h-[2px] w-full"
                style={{ backgroundColor: ACCENT_HEX[plaque.tone] }}
              />
              <div className="p-3 space-y-2.5">
                <div className="flex items-start gap-2.5 pb-2 border-b border-[var(--ds-border-hairline)]">
                  <div
                    className="w-7 h-7 rounded-[2px] flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor: 'var(--ds-recessed)',
                      borderColor: ACCENT_BORDER[plaque.tone],
                    }}
                  >
                    <ResourceIcon kind={plaque.id} size={16} />
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div
                      className="ds-title text-[17px] leading-none"
                      style={{ color: ACCENT_SOFT[plaque.tone] }}
                    >
                      {plaque.label}
                    </div>
                    <p className="text-[11px] text-[var(--ds-ink-subtle)] mt-1 leading-snug">
                      {plaque.flavor}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  {plaque.tooltipRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="text-[var(--ds-ink-muted)] truncate">
                        {row.label}
                      </span>
                      <span
                        className="ds-num font-semibold whitespace-nowrap"
                        style={{ color: row.highlight ?? 'var(--ds-ink)' }}
                      >
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Surface>
          </div>,
          document.body
        )}
    </div>
  );
}

export function TopEconomyBar({
  amounts,
  capacities,
  ratesPerHour,
  constraints,
  preview,
  popups = [],
  telemetryMeta,
  eraBadge,
  relicsBadge,
  activePowers = [],
  breakdowns,
  labels,
}: TopEconomyBarProps) {
  const keys: DsResourceKey[] = ['wood', 'stone', 'grain', 'gold'];
  const godName = telemetryMeta?.godName ?? 'Zeus';
  const joyPctText = `${constraints.joyBonusPct >= 0 ? '+' : ''}${constraints.joyBonusPct}%`;
  const vaultFullText = labels?.vaultFull ?? 'Bóveda llena';
  const haltedText = labels?.halted ?? 'Detenido';

  const materialPlaques: UnifiedPlaque[] = keys.map((key) => {
    const val = amounts[key];
    const cap = Math.max(1, capacities[key]);
    const rate = ratesPerHour[key];
    const pct = Math.min(100, (val / cap) * 100);
    const roundedPct = Math.round(pct);
    const isFull = val >= cap;
    const isNearFull = !isFull && pct >= 88;
    const cost = preview?.costs[key] ?? 0;
    const hasCost = cost > 0;
    const lacks = hasCost && val < cost;
    const spendPct = hasCost ? Math.min(pct, (cost / cap) * 100) : 0;

    const tone: MineralTone = lacks
      ? 'terracotta'
      : isFull
      ? 'terracotta'
      : isNearFull
      ? 'ochre'
      : 'gold';

    const frameTone: MineralTone = lacks ? 'terracotta' : hasCost ? 'ochre' : tone;
    const borderColor = ACCENT_BORDER[frameTone];
    const hoverBorderColor = ACCENT_BORDER_HOVER[frameTone];
    const topBevelColor = ACCENT_TOP_BEVEL[frameTone];

    const godBonusPct = telemetryMeta?.godBonuses?.[key] ?? 0;
    const baseRate =
      telemetryMeta?.baseRates?.[key] ??
      Math.round(
        rate /
          Math.max(0.5, (1 + godBonusPct / 100) * (1 + constraints.joyBonusPct / 100))
      );

    const tooltipRows: TooltipRow[] = [
      {
        label: labels?.stored ?? 'Almacenado',
        value: `${fmtExact(val)} / ${fmtExact(cap)} · ${roundedPct}%`,
      },
      { label: labels?.basePerHour ?? 'Base / hora', value: `${fmtExact(baseRate)}/h` },
    ];

    const serverRows = breakdowns?.[key];
    if (serverRows && serverRows.length > 0) {
      for (const row of serverRows) {
        tooltipRows.push({
          label: row.label,
          value: row.value,
          highlight: row.tone ? ACCENT_SOFT[row.tone] : undefined,
        });
      }
    } else {
      if (godBonusPct !== 0) {
        tooltipRows.push({
          label: labels?.godBonus ? labels.godBonus(godName) : `Bono ${godName}`,
          value: `${godBonusPct > 0 ? '+' : ''}${godBonusPct}%`,
          highlight: ACCENT_SOFT.lapis,
        });
      }

      tooltipRows.push({
        label: labels?.civicJoy ?? 'Júbilo cívico',
        value: joyPctText,
        highlight: constraints.joyBonusPct < 0 ? ACCENT_SOFT.terracotta : ACCENT_SOFT.olive,
      });
    }

    tooltipRows.push(
      {
        label: labels?.netPerHour ?? 'Neto / hora',
        value: isFull ? (labels?.fullRate ?? '0/h (Detenido)') : `+${fmtExact(rate)}/h`,
        highlight: isFull ? ACCENT_SOFT.terracotta : ACCENT_SOFT.gold,
      },
      {
        label: labels?.fillIn ?? 'Llenado en',
        value: fmtTimeToTarget(val, cap, isFull ? 0 : rate, vaultFullText, haltedText),
      }
    );

    return {
      id: key,
      label: labels?.resources?.[key] ?? RES_LABEL[key],
      flavor: labels?.flavors?.[key] ?? RES_FLAVOR[key],
      artSrc: RESOURCE_ART[key].src,
      artPos: RESOURCE_ART[key].objectPosition,
      value: fmtNum(val),
      subText: hasCost
        ? `−${fmtNum(cost)}`
        : isFull
        ? (labels?.fullShort ?? 'Lleno')
        : `+${fmtNum(rate)}`,
      subColor: hasCost
        ? lacks
          ? ACCENT_SOFT.terracotta
          : ACCENT_SOFT.ochre
        : isFull
        ? ACCENT_SOFT.terracotta
        : ACCENT_SOFT.olive,
      valueColor: lacks ? ACCENT_SOFT.terracotta : 'var(--ds-ink)',
      percent: pct,
      tone,
      borderColor,
      hoverBorderColor,
      topBevelColor,
      notches: true,
      previewSpendPercent: spendPct,
      previewInsufficient: lacks,
      popups: popups.filter((p) => p.key === key),
      tooltipRows,
    };
  });

  const nextWorkersUsed = constraints.workersUsed + (preview?.deltaWorkers ?? 0);
  const workersCap = Math.max(1, constraints.workersMax);
  const workersPct = Math.min(100, Math.round((constraints.workersUsed / workersCap) * 100));
  const workersDeltaPct = preview?.deltaWorkers
    ? Math.round((preview.deltaWorkers / workersCap) * 100)
    : 0;
  const workersOver = nextWorkersUsed > constraints.workersMax;
  const workersIdle = Math.max(0, constraints.workersMax - constraints.workersUsed);

  const joyDeltaDisplay = preview?.deltaJoy ? preview.deltaJoy * 2 : 0;
  const joyFillPct = Math.round(((constraints.joyBonusPct + 30) / 50) * 100);
  const joyNegative = constraints.joyBonusPct < 0;

  const faithCap = Math.max(1, constraints.faithMax);
  const faithPct = Math.min(100, Math.round((constraints.faithCurrent / faithCap) * 100));
  const faithRate = telemetryMeta?.faithRatePerHour ?? 8;

  const workersFrameTone: MineralTone = workersOver
    ? 'terracotta'
    : preview?.deltaWorkers
    ? 'ochre'
    : 'pewter';
  const joyFrameTone: MineralTone = joyNegative ? 'terracotta' : 'olive';

  const faithTooltipRows: TooltipRow[] = [
    { label: labels?.patronDeity ?? 'Deidad patrona', value: godName, highlight: ACCENT_SOFT.gold },
    {
      label: labels?.currentPool ?? 'Reserva actual',
      value: `${fmtExact(constraints.faithCurrent)} / ${fmtExact(constraints.faithMax)}`,
    },
  ];
  const faithServerRows = breakdowns?.faith;
  if (faithServerRows && faithServerRows.length > 0) {
    for (const row of faithServerRows) {
      faithTooltipRows.push({
        label: row.label,
        value: row.value,
        highlight: row.tone ? ACCENT_SOFT[row.tone] : undefined,
      });
    }
  }
  faithTooltipRows.push(
    {
      label: labels?.generationPerHour ?? 'Generación / hora',
      value:
        constraints.faithCurrent >= constraints.faithMax
          ? (labels?.maxed ?? 'Máximo')
          : `+${fmtExact(faithRate)}/h`,
      highlight: ACCENT_SOFT.lapis,
    },
    {
      label: labels?.maxIn ?? 'Máximo en',
      value: fmtTimeToTarget(
        constraints.faithCurrent,
        constraints.faithMax,
        faithRate,
        labels?.maxed ?? 'Máximo',
        haltedText
      ),
    }
  );

  const workersTooltipRows: TooltipRow[] = [
    { label: labels?.assigned ?? 'Asignados', value: fmtExact(constraints.workersUsed) },
    { label: labels?.workforceCap ?? 'Capacidad laboral', value: fmtExact(constraints.workersMax) },
    {
      label: labels?.available ?? 'Disponibles',
      value: fmtExact(workersIdle),
      highlight: workersIdle === 0 ? ACCENT_SOFT.ochre : ACCENT_SOFT.olive,
    },
    { label: labels?.utilization ?? 'Ocupación', value: `${workersPct}%` },
  ];
  if (breakdowns?.workers) {
    for (const row of breakdowns.workers) {
      workersTooltipRows.push({
        label: row.label,
        value: row.value,
        highlight: row.tone ? ACCENT_SOFT[row.tone] : undefined,
      });
    }
  }

  const joyTooltipRows: TooltipRow[] = [
    {
      label: labels?.status ?? 'Estado',
      value: joyNegative ? (labels?.unrest ?? 'Descontento') : (labels?.prosperous ?? 'Próspera'),
      highlight: joyNegative ? ACCENT_SOFT.terracotta : ACCENT_SOFT.olive,
    },
    {
      label: labels?.outputMod ?? 'Modificador prod.',
      value: joyPctText,
      highlight: joyNegative ? ACCENT_SOFT.terracotta : ACCENT_SOFT.olive,
    },
    {
      label: labels?.balance ?? 'Balance',
      value:
        telemetryMeta?.joySummary ??
        (joyNegative
          ? (labels?.needsAmphitheater ?? 'Requiere anfiteatro')
          : (labels?.civicStable ?? 'Cívico estable')),
    },
  ];
  if (breakdowns?.joy) {
    for (const row of breakdowns.joy) {
      joyTooltipRows.push({
        label: row.label,
        value: row.value,
        highlight: row.tone ? ACCENT_SOFT[row.tone] : undefined,
      });
    }
  }

  const constraintPlaques: UnifiedPlaque[] = [
    {
      id: 'workers',
      label: labels?.workers ?? 'Trabajadores',
      flavor:
        labels?.flavors?.workers ??
        'Mano de obra asignada en minas, bosques y templos.',
      artSrc: RESOURCE_ART.workers.src,
      artPos: '50% 50%',
      value: (
        <>
          {constraints.workersUsed}
          <span className="text-[11px] font-normal text-[var(--ds-ink-muted)]">
            /{constraints.workersMax}
          </span>
        </>
      ),
      subText: preview?.deltaWorkers ? `+${preview.deltaWorkers}` : '',
      subColor: workersOver ? ACCENT_SOFT.terracotta : ACCENT_SOFT.ochre,
      valueColor: workersOver ? ACCENT_SOFT.terracotta : 'var(--ds-ink)',
      percent: Math.min(
        100,
        workersPct + (preview?.deltaWorkers && !workersOver ? workersDeltaPct : 0)
      ),
      tone: workersOver ? 'terracotta' : 'pewter',
      borderColor: ACCENT_BORDER[workersFrameTone],
      hoverBorderColor: ACCENT_BORDER_HOVER[workersFrameTone],
      topBevelColor: ACCENT_TOP_BEVEL[workersFrameTone],
      previewSpendPercent: workersOver ? 0 : workersDeltaPct,
      previewInsufficient: workersOver,
      tooltipRows: workersTooltipRows,
    },
    {
      id: 'joy',
      label: labels?.joy ?? 'Júbilo',
      flavor:
        labels?.flavors?.joy ??
        'Moral cívica que multiplica o penaliza la producción.',
      artSrc: RESOURCE_ART.joy.src,
      artPos: '50% 50%',
      value: joyPctText,
      subText:
        joyDeltaDisplay !== 0
          ? `${joyDeltaDisplay > 0 ? '+' : ''}${joyDeltaDisplay}%`
          : '',
      subColor: joyDeltaDisplay < 0 ? ACCENT_SOFT.terracotta : ACCENT_SOFT.olive,
      valueColor: joyNegative ? ACCENT_SOFT.terracotta : ACCENT_SOFT.olive,
      percent: joyFillPct,
      tone: joyFrameTone,
      borderColor: ACCENT_BORDER[joyFrameTone],
      hoverBorderColor: ACCENT_BORDER_HOVER[joyFrameTone],
      topBevelColor: ACCENT_TOP_BEVEL[joyFrameTone],
      tooltipRows: joyTooltipRows,
    },
    {
      id: 'faith',
      label: labels?.faith ?? 'Devoción',
      flavor:
        labels?.flavors?.faith ??
        'Fervor acumulado para poderes divinos y unidades míticas.',
      artSrc: RESOURCE_ART.faith.src,
      artPos: '50% 22%',
      value: (
        <>
          {Math.round(constraints.faithCurrent)}
          <span className="text-[11px] font-normal text-[var(--ds-ink-muted)]">
            /{constraints.faithMax}
          </span>
        </>
      ),
      subText: '',
      subColor: ACCENT_SOFT.lapis,
      valueColor: ACCENT_SOFT.lapis,
      percent: faithPct,
      tone: 'lapis',
      borderColor: ACCENT_BORDER.lapis,
      hoverBorderColor: ACCENT_BORDER_HOVER.lapis,
      topBevelColor: ACCENT_TOP_BEVEL.lapis,
      tooltipRows: faithTooltipRows,
    },
  ];

  const hasMetaStrip =
    Boolean(eraBadge) || Boolean(relicsBadge) || activePowers.length > 0;

  return (
    <div className="w-full space-y-1.5">
      {hasMetaStrip && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {eraBadge &&
              (eraBadge.onClick ? (
                <button
                  type="button"
                  onClick={eraBadge.onClick}
                  className="ds-num inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[var(--ds-border-gilded)] bg-[var(--ds-surface)] hover:bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)] font-semibold transition-colors cursor-pointer min-h-[28px]"
                >
                  <span>{eraBadge.label}</span>
                  {eraBadge.canAscend && (
                    <span className="inline-flex items-center gap-1 text-[var(--ds-olive-soft)] font-semibold">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[var(--ds-olive)] ds-calm-pulse"
                      />
                      {eraBadge.ascendHint}
                    </span>
                  )}
                </button>
              ) : (
                <span className="ds-num inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[var(--ds-border-gilded)] bg-[var(--ds-surface)] text-[var(--ds-gold-bright)] font-semibold">
                  {eraBadge.label}
                </span>
              ))}

            {relicsBadge &&
              (relicsBadge.onClick ? (
                <button
                  type="button"
                  onClick={relicsBadge.onClick}
                  title={relicsBadge.tooltip}
                  className="ds-num inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[rgba(194,142,72,0.5)] bg-[rgba(194,142,72,0.1)] hover:bg-[rgba(194,142,72,0.18)] text-[var(--ds-ochre-soft)] font-semibold transition-colors cursor-pointer min-h-[28px]"
                >
                  <ResourceIcon kind="relics" size={14} />
                  <span>{relicsBadge.count.toLocaleString()}</span>
                  <span className="text-[var(--ds-ink-muted)] font-medium">
                    {relicsBadge.label}
                  </span>
                </button>
              ) : (
                <span
                  title={relicsBadge.tooltip}
                  className="ds-num inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[rgba(194,142,72,0.5)] bg-[rgba(194,142,72,0.1)] text-[var(--ds-ochre-soft)] font-semibold min-h-[28px]"
                >
                  <ResourceIcon kind="relics" size={14} />
                  <span>{relicsBadge.count.toLocaleString()}</span>
                  <span className="text-[var(--ds-ink-muted)] font-medium">
                    {relicsBadge.label}
                  </span>
                </span>
              ))}
          </div>

          {activePowers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activePowers.map((power) => (
                <span
                  key={power.id}
                  title={power.summary}
                  className="ds-num inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border border-[var(--ds-lapis)]/55 bg-[var(--ds-lapis)]/12 text-[var(--ds-lapis-soft)] font-semibold"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[140px]">{power.label}</span>
                  <span className="text-[var(--ds-gold-bright)]">
                    {power.remainingText}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="w-full grid grid-cols-1 xl:grid-cols-[minmax(0,4fr)_20px_minmax(0,3fr)] items-stretch gap-2 xl:gap-0">
        {/* 4 Production Resources */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 min-w-0">
          {materialPlaques.map((p) => (
            <PlaqueCard key={p.id} plaque={p} />
          ))}
        </div>

        {/* Architectural Separator: Hairline + Gold Diamond Pip */}
        <div
          aria-hidden="true"
          className="hidden xl:flex flex-col items-center justify-center px-1.5"
        >
          <span
            className="w-px flex-1"
            style={{
              background:
                'linear-gradient(180deg, transparent 0%, var(--ds-border-frame) 100%)',
            }}
          />
          <span
            className="w-[5px] h-[5px] rotate-45 my-1.5 shrink-0 border"
            style={{
              backgroundColor: 'var(--ds-gold)',
              borderColor: 'var(--ds-gold-bright)',
              opacity: 0.8,
            }}
          />
          <span
            className="w-px flex-1"
            style={{
              background:
                'linear-gradient(180deg, var(--ds-border-frame) 0%, transparent 100%)',
            }}
          />
        </div>

        {/* 3 Constraints */}
        <div className="grid grid-cols-3 gap-2 min-w-0">
          {constraintPlaques.map((p) => (
            <PlaqueCard key={p.id} plaque={p} />
          ))}
        </div>
      </div>
    </div>
  );
}
