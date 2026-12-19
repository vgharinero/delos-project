'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { GodType } from '@/db/schema';
import { formatCompact, formatTimeToFull } from '@/lib/format';
import { RESOURCE_ART } from '@/lib/game/art';
import type { PolisConstraintsSummary } from '@/lib/game/engine';
import { TelemetryTooltip } from '@/components/ui/TelemetryTooltip';
import { DivineStrip, VaultGauge } from '@/components/ui/VaultGauge';

type ConstraintStripProps = {
  god: GodType;
  ambrosia: number;
  constraints: PolisConstraintsSummary;
  faithLive: number;
};

export function ConstraintStrip({
  god,
  ambrosia,
  constraints,
  faithLive,
}: ConstraintStripProps) {
  const tRes = useTranslations('resources');
  const tCon = useTranslations('constraints');
  const tGods = useTranslations('gods');
  const tTel = useTranslations('telemetry');
  const tCommon = useTranslations('common');

  const wUsed = constraints.workers.used;
  const wCap = Math.max(1, constraints.workers.max);
  const wPct = Math.min(100, Math.round((wUsed / wCap) * 100));
  const wOver = wUsed > constraints.workers.max;

  const joyPct = Math.min(
    100,
    Math.max(0, Math.round((constraints.joy.current / Math.max(1, constraints.joy.max)) * 100))
  );
  const joyDeltaPct = Math.round((constraints.joy.multiplier - 1) * 100);
  const joyDeficit = joyDeltaPct < 0;

  const fCap = Math.max(1, constraints.faith.max);
  const fVal = Math.min(fCap, Math.floor(faithLive));
  const fPct = Math.min(100, Math.round((fVal / fCap) * 100));
  const fRate = constraints.faith.ratePerHour;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {/* Ambrosia (Divine Currency — Violet) */}
      <TelemetryTooltip
        tone="violet"
        title={tRes('ambrosia')}
        subtitle={tTel('flavors.ambrosia')}
        className="cursor-help"
        rows={[
          { label: tTel('stored'), value: Math.round(ambrosia).toLocaleString('en-US') },
          { label: tTel('vaultCapacity'), value: tTel('uncapped') },
          { label: tTel('source'), value: tTel('ambrosiaSource') },
        ]}
      >
        <div className="relative h-10 bg-[#111318] border border-white/10 border-l-2 border-l-[#C084FC] px-2.5 flex items-center justify-between gap-2 overflow-hidden">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={RESOURCE_ART.ambrosia.src}
              alt={tRes('ambrosia')}
              className="w-6 h-6 rounded-[2px] object-cover shrink-0 border border-[#C084FC]/35"
            />
            <span className="font-sans text-xs font-medium text-[#D8B4FE] truncate">
              {tRes('ambrosia')}
            </span>
          </div>
          <span className="font-mono text-xs font-bold tabular-nums text-[#F5E8FF] shrink-0">
            {formatCompact(ambrosia)}
          </span>
          <div className="absolute bottom-0 left-0 right-0">
            <DivineStrip />
          </div>
        </div>
      </TelemetryTooltip>

      {/* Workers (Labor Constraint — Iron) */}
      <TelemetryTooltip
        tone={wOver ? 'rose' : 'iron'}
        title={tCon('workers')}
        subtitle={tTel('flavors.workers')}
        className="cursor-help"
        rows={[
          { label: tTel('assigned'), value: wUsed.toLocaleString('en-US') },
          { label: tTel('workforceCap'), value: constraints.workers.max.toLocaleString('en-US') },
          {
            label: tTel('availableIdle'),
            value: Math.max(0, constraints.workers.max - wUsed).toLocaleString('en-US'),
          },
          { label: tTel('utilization'), value: `${Math.round((wUsed / wCap) * 100)}%` },
        ]}
      >
        <div
          className={`relative h-10 bg-[#111318] border border-white/10 border-l-2 px-2.5 pb-1 flex items-center justify-between gap-2 overflow-hidden ${
            wOver ? 'border-l-[#FB7185]' : 'border-l-[#94A3B8]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={RESOURCE_ART.workers.src}
              alt={tCon('workers')}
              className="w-6 h-6 rounded-[2px] object-cover shrink-0 border border-slate-400/35"
            />
            <span className="font-sans text-xs font-medium text-[#CBD5E1] truncate">
              {tCon('workers')}
            </span>
          </div>
          <span
            className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
              wOver ? 'text-rose-300' : 'text-[#F1F5F9]'
            }`}
          >
            {formatCompact(wUsed)}
            <span className="text-[#94A3B8] font-medium">/{formatCompact(constraints.workers.max)}</span>
          </span>
          <div className="absolute bottom-0 left-0 right-0">
            <VaultGauge percent={wPct} tone={wOver ? 'rose' : 'iron'} size="xs" />
          </div>
        </div>
      </TelemetryTooltip>

      {/* Joy (Mood Constraint — Emerald / Rose) */}
      <TelemetryTooltip
        tone={joyDeficit ? 'rose' : 'emerald'}
        title={tCon('joy')}
        subtitle={tTel('flavors.joy')}
        className="cursor-help"
        rows={[
          { label: tTel('morale'), value: `${joyPct}%` },
          {
            label: tTel('outputModifier'),
            value: `${joyDeltaPct >= 0 ? '+' : ''}${joyDeltaPct}%`,
          },
          {
            label: tTel('status'),
            value: joyDeficit ? tTel('unrest') : tTel('prosperous'),
          },
        ]}
      >
        <div
          className={`relative h-10 bg-[#111318] border border-white/10 border-l-2 px-2.5 pb-1 flex items-center justify-between gap-2 overflow-hidden ${
            joyDeficit ? 'border-l-[#FB7185]' : 'border-l-[#34D399]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={RESOURCE_ART.joy.src}
              alt={tCon('joy')}
              className={`w-6 h-6 rounded-[2px] object-cover shrink-0 border ${
                joyDeficit ? 'border-rose-400/40' : 'border-emerald-400/35'
              }`}
            />
            <span
              className={`font-sans text-xs font-medium truncate ${
                joyDeficit ? 'text-[#FDA4AF]' : 'text-[#6EE7B7]'
              }`}
            >
              {tCon('joy')}
            </span>
          </div>
          <span
            className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
              joyDeficit ? 'text-rose-200' : 'text-emerald-200'
            }`}
          >
            {joyDeltaPct >= 0 ? '+' : ''}
            {joyDeltaPct}%
          </span>
          <div className="absolute bottom-0 left-0 right-0">
            <VaultGauge
              percent={joyPct}
              tone={joyDeficit ? 'rose' : 'emerald'}
              size="xs"
            />
          </div>
        </div>
      </TelemetryTooltip>

      {/* Faith (Divine Favor — Azure) */}
      <TelemetryTooltip
        tone="azure"
        title={`${tGods(`${god}.name`)} · ${tCon('faith')}`}
        subtitle={tTel('flavors.faith')}
        className="cursor-help"
        rows={[
          { label: tTel('patron'), value: tGods(`${god}.name`) },
          { label: tTel('stored'), value: `${fVal.toLocaleString('en-US')} / ${fCap.toLocaleString('en-US')}` },
          {
            label: tTel('favorRate'),
            value: fVal >= fCap ? tTel('maxed') : `+${Math.round(fRate)}${tCommon('perHour')}`,
          },
          {
            label: tTel('timeToMax'),
            value:
              fVal >= fCap
                ? tTel('maxed')
                : formatTimeToFull(fVal, fCap, fRate, {
                    full: tTel('maxed'),
                    halted: tTel('halted'),
                  }),
          },
        ]}
      >
        <div className="relative h-10 bg-[#111318] border border-white/10 border-l-2 border-l-[#38BDF8] px-2.5 pb-1 flex items-center justify-between gap-2 overflow-hidden">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={RESOURCE_ART.faith.src}
              alt={tCon('faith')}
              className="w-6 h-6 rounded-[2px] object-cover shrink-0 border border-sky-400/35"
            />
            <span className="font-sans text-xs font-medium text-[#7DD3FC] truncate">
              {tGods(`${god}.name`)} · {tCon('faith')}
            </span>
          </div>
          <span className="font-mono text-xs font-bold tabular-nums text-[#E0F2FE] shrink-0">
            {fVal}
            <span className="text-[#7DD3FC]/70 font-medium">/{fCap}</span>
          </span>
          <div className="absolute bottom-0 left-0 right-0">
            <VaultGauge percent={fPct} tone="azure" size="xs" />
          </div>
        </div>
      </TelemetryTooltip>
    </div>
  );
}
