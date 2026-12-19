'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Clock, Hammer, Lock, X } from 'lucide-react';
import { formatClockTimer, formatCompact, formatDuration } from '@/lib/format';
import { getBuildingArtPath, RESOURCE_ART } from '@/lib/game/art';
import {
  BUILDINGS,
  MAX_BUILDING_QUEUE_ITEMS,
  type CoreResourceKey,
} from '@/lib/game/constants';
import type { BuildingSnapshot, QueueItemSnapshot } from '@/lib/game/sync';
import { ReticleButton } from '@/components/ui/ReticleButton';

const COST_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

type BuildingInspectorProps = {
  building: BuildingSnapshot;
  queue: QueueItemSnapshot[];
  liveResources: Record<CoreResourceKey, number>;
  nowMs: number;
  busyAction: boolean;
  onUpgrade: () => void;
  onCancelQueue: (queueId: string) => void;
};

export function BuildingInspector({
  building,
  queue,
  liveResources,
  nowMs,
  busyAction,
  onUpgrade,
  onCancelQueue,
}: BuildingInspectorProps) {
  const tBld = useTranslations('buildings');
  const tRes = useTranslations('resources');
  const tCon = useTranslations('constraints');

  const def = BUILDINGS[building.type];
  const isMax = building.level >= def.maxLevel;
  const queuedItems = queue.filter((q) => q.buildingType === building.type);
  const activeQueueItem =
    queue[0]?.buildingType === building.type ? queue[0] : null;
  const queueFull = queue.length >= MAX_BUILDING_QUEUE_ITEMS;
  const highestQueuedTarget =
    queuedItems.length > 0
      ? Math.max(...queuedItems.map((q) => q.targetLevel))
      : null;
  const nextTargetLevel = highestQueuedTarget
    ? highestQueuedTarget + 1
    : building.level + 1;

  const missingKey = COST_KEYS.find(
    (k) => liveResources[k] < building.nextCost[k]
  );
  const affordable = !missingKey;

  const activeRemainingSec = activeQueueItem
    ? Math.max(
        0,
        Math.ceil((new Date(activeQueueItem.completesAt).getTime() - nowMs) / 1000)
      )
    : 0;

  let effectBadge: string | null = null;
  if (def.baseProductionPerHour > 0) {
    effectBadge = tBld('productionEffect', { value: def.baseProductionPerHour });
  } else if (def.storageBonusPerLevel > 0) {
    effectBadge = tBld('storageEffect', {
      value: def.storageBonusPerLevel.toLocaleString('en-US'),
    });
  } else if (def.faithRatePerLevel > 0) {
    effectBadge = tBld('faithEffect', { value: def.faithRatePerLevel });
  } else if (def.joyPerLevel > 0) {
    effectBadge = tBld('joyEffect', { value: `+${def.joyPerLevel}` });
  }

  return (
    <section
      key={building.type}
      className="relative inspector-enter min-h-[268px] md:h-[252px] bg-[#0e1117] overflow-hidden flex items-center"
    >
      {/* Left Feathered Painting */}
      <div className="inspector-art absolute inset-0 md:right-[34%] pointer-events-none overflow-hidden">
        <img
          src={getBuildingArtPath(building.type)}
          alt={tBld(`items.${building.type}.name`)}
          className={`w-full h-full object-cover ${
            !building.prerequisiteMet ? 'grayscale opacity-45' : ''
          }`}
        />
      </div>

      {/* Right Command Panel — Fixed Rhythm */}
      <div className="relative z-10 w-full px-5 sm:px-6 py-5 md:pl-[38%] xl:pl-[40%] flex flex-col justify-center gap-3">
        {/* Meta Line: Category · Level · Single Effect */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D9B664]">
            {tBld(`categories.${def.category}`)}
          </span>
          <span className="text-[#4B5563]" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-black/55 border border-white/15 font-mono text-[11px] font-bold tabular-nums text-[#F8F7F4]">
            {tBld('lvlShort')}
            {building.level}
            {highestQueuedTarget !== null && (
              <span className="text-[#F3D98B]">
                {' '}↗ {highestQueuedTarget}
              </span>
            )}
          </span>
          {effectBadge && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-emerald-500/12 border border-emerald-400/30 font-mono text-[11px] tabular-nums text-emerald-300">
              {effectBadge}
            </span>
          )}
        </div>

        {/* Title & Concise Description */}
        <div className="space-y-1">
          <h1 className="font-crest text-2xl sm:text-[30px] font-bold tracking-[0.03em] text-[#F8F7F4] leading-tight">
            {tBld(`items.${building.type}.name`)}
          </h1>
          <p className="font-sans text-sm text-[#B4BCC8] max-w-xl line-clamp-2 leading-snug">
            {tBld(`items.${building.type}.desc`)}
          </p>
        </div>

        {/* Framed Painted Cost Pills + Worker & Duration */}
        {!isMax && (
          <div className="flex flex-wrap items-center gap-1.5">
            {COST_KEYS.filter((k) => building.nextCost[k] > 0).map((key) => {
              const cost = building.nextCost[key];
              const lacks = liveResources[key] < cost;
              const art = RESOURCE_ART[key];
              return (
                <span
                  key={key}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-black/50 border font-mono text-xs tabular-nums ${
                    lacks
                      ? 'border-rose-400/45 text-rose-300'
                      : 'border-white/12 text-[#F3F4F6]'
                  }`}
                >
                  <img
                    src={art.src}
                    alt={tRes(key)}
                    className="w-[18px] h-[18px] rounded-[2px] object-cover shrink-0"
                    style={{ objectPosition: art.objectPosition }}
                  />
                  <span>{formatCompact(cost)}</span>
                </span>
              );
            })}

            {def.workersPerLevel > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-black/50 border border-slate-400/25 font-mono text-xs tabular-nums text-[#CBD5E1]">
                <img
                  src={RESOURCE_ART.workers.src}
                  alt={tCon('workers')}
                  className="w-[18px] h-[18px] rounded-[2px] object-cover shrink-0"
                />
                <span>+{def.workersPerLevel}</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-black/40 border border-white/10 font-mono text-xs tabular-nums text-[#9CA3AF]">
              <Clock className="w-3.5 h-3.5" />
              <span>{formatDuration(building.nextDurationSeconds)}</span>
            </span>
          </div>
        )}

        {/* Action Row — Reticle STRICTLY on clickable actions only */}
        <div className="pt-1 flex flex-wrap items-center gap-2.5">
          {isMax ? (
            <ReticleButton variant="locked" disabled>
              {tBld('maxLevelReached')}
            </ReticleButton>
          ) : !building.prerequisiteMet && def.prerequisite ? (
            <ReticleButton variant="locked" disabled>
              <Lock className="w-3.5 h-3.5" />
              <span>
                {tBld('requires', {
                  building: tBld(`items.${def.prerequisite.type}.name`),
                  level: def.prerequisite.level,
                })}
              </span>
            </ReticleButton>
          ) : activeQueueItem ? (
            <>
              <div className="min-h-10 px-3.5 inline-flex items-center gap-2 rounded-[2px] border border-[#D9B664]/45 bg-[#D9B664]/12 font-mono text-xs font-bold tabular-nums text-[#F3D98B]">
                <Hammer className="w-3.5 h-3.5" />
                <span>
                  {tBld('constructing', { level: activeQueueItem.targetLevel })} ·{' '}
                  {formatClockTimer(activeRemainingSec)}
                </span>
              </div>
              <ReticleButton
                variant="danger"
                size="sm"
                disabled={busyAction}
                onClick={() => onCancelQueue(activeQueueItem.id)}
              >
                <X className="w-3.5 h-3.5" />
                <span>{tBld('cancelShort')}</span>
              </ReticleButton>
            </>
          ) : queueFull ? (
            <ReticleButton variant="locked" disabled>
              {tBld('queueFullShort', { max: MAX_BUILDING_QUEUE_ITEMS })}
            </ReticleButton>
          ) : !affordable && missingKey ? (
            <ReticleButton variant="locked" disabled>
              {tBld('missingResource', { resource: tRes(missingKey) })}
            </ReticleButton>
          ) : (
            <ReticleButton
              variant="primary"
              disabled={busyAction || !building.canBuild}
              onClick={onUpgrade}
            >
              <Hammer className="w-3.5 h-3.5" />
              <span>
                {busyAction
                  ? tBld('upgrading')
                  : tBld('upgradeTo', { level: nextTargetLevel })}
              </span>
            </ReticleButton>
          )}
        </div>
      </div>
    </section>
  );
}
