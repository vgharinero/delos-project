'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Lock, Plus } from 'lucide-react';
import { getBuildingArtPath } from '@/lib/game/art';
import {
  BUILDINGS,
  MAX_BUILDING_QUEUE_ITEMS,
  type CoreResourceKey,
} from '@/lib/game/constants';
import type { BuildingSnapshot, QueueItemSnapshot } from '@/lib/game/sync';

const COST_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

type BuildingMosaicTileProps = {
  building: BuildingSnapshot;
  queue: QueueItemSnapshot[];
  liveResources: Record<CoreResourceKey, number>;
  nowMs: number;
  selected: boolean;
  busyAction: boolean;
  onSelect: () => void;
  onQuickUpgrade: () => void;
};

export function BuildingMosaicTile({
  building,
  queue,
  liveResources,
  nowMs,
  selected,
  busyAction,
  onSelect,
  onQuickUpgrade,
}: BuildingMosaicTileProps) {
  const tBld = useTranslations('buildings');
  const def = BUILDINGS[building.type];

  const queuedItems = queue.filter((q) => q.buildingType === building.type);
  const activeQueueItem =
    queue[0]?.buildingType === building.type ? queue[0] : null;
  const queueFull = queue.length >= MAX_BUILDING_QUEUE_ITEMS;
  const isMax = building.level >= def.maxLevel;
  const affordable = COST_KEYS.every(
    (k) => liveResources[k] >= building.nextCost[k]
  );
  const canQuickUpgrade =
    !isMax &&
    building.prerequisiteMet &&
    building.canBuild &&
    affordable &&
    !queueFull &&
    !busyAction;

  let progressPct = 0;
  if (activeQueueItem) {
    const startMs = new Date(activeQueueItem.startedAt).getTime();
    const endMs = new Date(activeQueueItem.completesAt).getTime();
    progressPct = Math.min(
      100,
      Math.max(0, ((nowMs - startMs) / Math.max(1000, endMs - startMs)) * 100)
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group relative h-[118px] overflow-hidden bg-[#0c0e13] border cursor-pointer transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[#F3D98B] ${
        selected
          ? 'border-[#F3D98B] shadow-[inset_0_0_0_1px_rgba(243,217,139,0.35)]'
          : activeQueueItem
          ? 'border-[#D9B664]/60'
          : 'border-white/10 hover:border-[#D9B664]/45'
      }`}
    >
      <img
        src={getBuildingArtPath(building.type)}
        alt={tBld(`items.${building.type}.name`)}
        className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] ${
          !building.prerequisiteMet ? 'grayscale opacity-40' : ''
        }`}
      />

      {/* Quiet bottom readability vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(9,11,15,0.22) 0%, transparent 42%, rgba(9,11,15,0.92) 96%)',
        }}
      />

      {/* Top-right Quick Upgrade '+' or Prerequisite Lock */}
      {canQuickUpgrade ? (
        <button
          type="button"
          aria-label={tBld('quickUpgrade', {
            building: tBld(`items.${building.type}.name`),
          })}
          onClick={(e) => {
            e.stopPropagation();
            onQuickUpgrade();
          }}
          className="absolute top-2 right-2 z-10 w-[26px] h-[26px] flex items-center justify-center rounded-[2px] bg-[#D9B664] hover:bg-[#F3D98B] text-[#161108] border border-[#FFF5CD]/70 transition-transform active:scale-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>
      ) : !building.prerequisiteMet ? (
        <span
          className="absolute top-2 right-2 z-10 w-6 h-6 flex items-center justify-center rounded-[2px] bg-[#090b0f]/82 border border-white/12 text-[#9CA3AF]"
          aria-hidden="true"
        >
          <Lock className="w-3 h-3" />
        </span>
      ) : null}

      {/* Bottom Label & Sleek Engraved Lv.X */}
      <div className="absolute bottom-2 left-2.5 right-2.5 z-10 flex items-baseline justify-between gap-2">
        <span className="font-sans text-xs font-semibold text-[#F8F7F4] truncate leading-tight">
          {tBld(`items.${building.type}.name`)}
        </span>
        <span
          className={`font-mono text-[11px] font-bold tabular-nums shrink-0 leading-tight ${
            queuedItems.length > 0 ? 'text-[#F3D98B]' : 'text-[#C7CDD6]'
          }`}
        >
          {tBld('lvlShort')}
          {building.level}
          {queuedItems.length > 0 ? '↗' : ''}
        </span>
      </div>

      {/* Calm 2px construction hairline */}
      {activeQueueItem && (
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black/75 z-10">
          <div className="queue-fill-gold" style={{ width: `${progressPct}%` }} />
        </div>
      )}
    </div>
  );
}
