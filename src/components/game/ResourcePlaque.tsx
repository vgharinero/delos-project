'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { formatDelta, formatTimeToFull } from '@/lib/format';
import { RESOURCE_ART } from '@/lib/game/art';
import type { CoreResourceKey } from '@/lib/game/constants';
import { ChamferFrame } from '@/components/ui/ChamferFrame';
import { DigitRoller } from '@/components/ui/DigitRoller';
import { TelemetryTooltip } from '@/components/ui/TelemetryTooltip';
import { VaultGauge } from '@/components/ui/VaultGauge';

export type ResourcePopupEvent = {
  id: number;
  key: CoreResourceKey;
  amount: number;
  isSpend: boolean;
};

type ResourcePlaqueProps = {
  resourceKey: CoreResourceKey;
  amount: number;
  capacity: number;
  ratePerHour: number;
  popups?: ResourcePopupEvent[];
};

export function ResourcePlaque({
  resourceKey,
  amount,
  capacity,
  ratePerHour,
  popups = [],
}: ResourcePlaqueProps) {
  const tRes = useTranslations('resources');
  const tTel = useTranslations('telemetry');
  const tCommon = useTranslations('common');

  const safeCap = Math.max(1, capacity);
  const pct = Math.min(100, Math.round((amount / safeCap) * 100));
  const isFull = amount >= safeCap;
  const isNearFull = !isFull && pct >= 90;

  const statusText = isFull
    ? tTel('fullRate')
    : `${formatDelta(ratePerHour)}${tCommon('perHour')}`;
  const statusClass = isFull
    ? 'text-rose-300'
    : isNearFull
    ? 'text-amber-300'
    : 'text-emerald-300';

  const art = RESOURCE_ART[resourceKey];

  return (
    <TelemetryTooltip
      tone="gold"
      title={tRes(resourceKey)}
      subtitle={tTel(`flavors.${resourceKey}`)}
      className="cursor-help"
      rows={[
        { label: tTel('stored'), value: Math.round(amount).toLocaleString('en-US') },
        { label: tTel('vaultCapacity'), value: safeCap.toLocaleString('en-US') },
        { label: tTel('vaultFill'), value: `${pct}%` },
        {
          label: tTel('hourlyOutput'),
          value: isFull
            ? tTel('fullHalted')
            : `+${Math.round(ratePerHour).toLocaleString('en-US')}${tCommon('perHour')}`,
        },
        {
          label: tTel('timeToFull'),
          value: formatTimeToFull(amount, safeCap, isFull ? 0 : ratePerHour, {
            full: tTel('full'),
            halted: tTel('halted'),
          }),
        },
      ]}
    >
      <ChamferFrame tone="gold">
        <div className="flex h-[72px] bg-[#111318]">
          <div className="art-feather">
            <img
              src={art.src}
              alt={tRes(resourceKey)}
              style={{ objectPosition: art.objectPosition }}
            />
          </div>
          <div className="flex-1 min-w-0 px-2.5 py-1.5 flex flex-col justify-center">
            <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.09em] text-[#D9B664]/90 leading-tight truncate">
              {tRes(resourceKey)}
            </span>
            <div className="relative inline-flex items-center w-fit max-w-full mt-1">
              <DigitRoller value={amount} className="text-[#F8F7F4]" />
              {popups.map((p) => (
                <span
                  key={p.id}
                  className={`harvest-popup ${p.isSpend ? 'is-spend' : ''}`.trim()}
                >
                  {formatDelta(p.amount, p.isSpend ? '-' : '+')}
                </span>
              ))}
            </div>
            <span
              className={`font-mono text-[11px] tabular-nums leading-tight truncate mt-0.5 ${statusClass}`}
            >
              {statusText}
            </span>
          </div>
        </div>
        <div className="px-2 pb-1.5 pt-1 bg-[#111318]">
          <VaultGauge
            percent={pct}
            tone={isFull || isNearFull ? 'near-full' : 'gold'}
            size="sm"
            notches
          />
        </div>
      </ChamferFrame>
    </TelemetryTooltip>
  );
}
