'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { FlaskConical, Hammer, Swords, X } from 'lucide-react';
import { formatClockTimer } from '@/lib/format';
import { MAX_BUILDING_QUEUE_ITEMS } from '@/lib/game/constants';
import type { QueueItemSnapshot } from '@/lib/game/sync';
import { VaultGauge } from '@/components/ui/VaultGauge';

type OperationsStripProps = {
  queue: QueueItemSnapshot[];
  nowMs: number;
  busyAction: boolean;
  onCancelQueue: (queueId: string) => void;
};

export function OperationsStrip({
  queue,
  nowMs,
  busyAction,
  onCancelQueue,
}: OperationsStripProps) {
  const tBld = useTranslations('buildings');

  const active = queue[0];
  let progressPct = 0;
  let remainingSec = 0;
  if (active) {
    const startMs = new Date(active.startedAt).getTime();
    const endMs = new Date(active.completesAt).getTime();
    remainingSec = Math.max(0, Math.ceil((endMs - nowMs) / 1000));
    progressPct = Math.min(
      100,
      Math.max(0, ((nowMs - startMs) / Math.max(1000, endMs - startMs)) * 100)
    );
  }

  return (
    <section className="border-y border-white/10 bg-[#0b0e14] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10">
      {/* Bay 1: Live Construction */}
      <div className="px-4 sm:px-5 py-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D9B664] inline-flex items-center gap-1.5">
            <Hammer className="w-3.5 h-3.5" />
            <span>{tBld('queueTitle')}</span>
          </span>
          <span className="font-mono text-[11px] tabular-nums text-[#9CA3AF]">
            {queue.length}/{MAX_BUILDING_QUEUE_ITEMS}
          </span>
        </div>

        {active ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-sans font-semibold text-[#F8F7F4] truncate">
                {tBld(`items.${active.buildingType}.name`)}{' '}
                <span className="font-mono text-[#F3D98B]">
                  {tBld('lvlShort')}
                  {active.targetLevel}
                </span>
              </span>
              <span className="font-mono tabular-nums font-bold text-[#F3D98B] shrink-0">
                {formatClockTimer(remainingSec)}
              </span>
            </div>
            <VaultGauge percent={progressPct} tone="queue" size="sm" />
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-mono tabular-nums text-[#6B7280]">
                {Math.round(progressPct)}%
              </span>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => onCancelQueue(active.id)}
                className="font-sans text-[11px] font-semibold text-rose-300/90 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <X className="w-3 h-3" />
                <span>{tBld('cancelShort')}</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="font-sans text-xs text-[#6B7280] py-1">
            {tBld('idleQueue')}
          </p>
        )}
      </div>

      {/* Bay 2: Research (Quiet Milestone 2 Slot) */}
      <div className="px-4 sm:px-5 py-3.5 space-y-2 opacity-65">
        <div className="flex items-center justify-between gap-2">
          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7DD3FC] inline-flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{tBld('researchTitle')}</span>
          </span>
        </div>
        <p className="font-sans text-xs text-[#6B7280] py-1">
          {tBld('unlocksSoon')}
        </p>
      </div>

      {/* Bay 3: Troops & Fleet (Quiet Milestone 2 Slot) */}
      <div className="px-4 sm:px-5 py-3.5 space-y-2 opacity-65">
        <div className="flex items-center justify-between gap-2">
          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#CBD5E1] inline-flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5" />
            <span>{tBld('troopsTitle')}</span>
          </span>
        </div>
        <p className="font-sans text-xs text-[#6B7280] py-1">
          {tBld('unlocksSoon')}
        </p>
      </div>
    </section>
  );
}
