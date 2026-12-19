'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { BuildingType } from '@/db/schema';
import {
  BUILDINGS,
  MAX_BUILDING_QUEUE_ITEMS,
  type BuildingCategory,
  type CoreResourceKey,
} from '@/lib/game/constants';
import { usePolis } from '@/components/PolisProvider';
import { BuildingInspector } from '@/components/game/BuildingInspector';
import { BuildingMosaicTile } from '@/components/game/BuildingMosaicTile';
import { OperationsStrip } from '@/components/game/OperationsStrip';
import { DelosTabs, type DelosTabItem } from '@/components/ui/DelosTabs';

type FilterCategory = 'all' | BuildingCategory;
const COST_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

export default function BuildingsPage() {
  const tBld = useTranslations('buildings');
  const tCommon = useTranslations('common');

  const {
    snapshot,
    liveResources,
    nowMs,
    busyAction,
    errorMsg,
    clearError,
    upgradeBuilding,
    cancelQueueItem,
  } = usePolis();

  const [category, setCategory] = useState<FilterCategory>('all');
  const [readyOnly, setReadyOnly] = useState(false);
  const [selectedType, setSelectedType] = useState<BuildingType>(
    () => snapshot.queue[0]?.buildingType ?? 'STONE_QUARRY'
  );

  const tabItems = useMemo<DelosTabItem<FilterCategory>[]>(() => {
    const countFor = (cat: BuildingCategory) =>
      snapshot.buildings.filter((b) => BUILDINGS[b.type].category === cat).length;
    return [
      { id: 'all', label: tBld('all'), count: snapshot.buildings.length },
      { id: 'resource', label: tBld('categories.resource'), count: countFor('resource') },
      { id: 'civic', label: tBld('categories.civic'), count: countFor('civic') },
      { id: 'military', label: tBld('categories.military'), count: countFor('military') },
    ];
  }, [snapshot.buildings, tBld]);

  const visibleBuildings = useMemo(() => {
    const queueFull = snapshot.queue.length >= MAX_BUILDING_QUEUE_ITEMS;
    return snapshot.buildings.filter((b) => {
      const def = BUILDINGS[b.type];
      if (category !== 'all' && def.category !== category) return false;
      if (readyOnly) {
        const isMax = b.level >= def.maxLevel;
        const affordable = COST_KEYS.every((k) => liveResources[k] >= b.nextCost[k]);
        return !isMax && b.prerequisiteMet && b.canBuild && affordable && !queueFull;
      }
      return true;
    });
  }, [category, liveResources, readyOnly, snapshot.buildings, snapshot.queue.length]);

  const selectedBuilding =
    snapshot.buildings.find((b) => b.type === selectedType) ??
    snapshot.buildings[0];

  // Keyboard shortcuts: 1-4 category filter, Left/Right cycle building
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const keyMap: Record<string, FilterCategory> = {
        '1': 'all',
        '2': 'resource',
        '3': 'civic',
        '4': 'military',
      };
      if (keyMap[e.key]) {
        setCategory(keyMap[e.key]);
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (visibleBuildings.length === 0) return;
        const idx = visibleBuildings.findIndex((b) => b.type === selectedType);
        const step = e.key === 'ArrowRight' ? 1 : -1;
        const nextIdx =
          idx === -1
            ? 0
            : (idx + step + visibleBuildings.length) % visibleBuildings.length;
        setSelectedType(visibleBuildings[nextIdx].type);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedType, visibleBuildings]);

  return (
    <div className="flex-1 flex flex-col">
      {errorMsg && (
        <div
          role="alert"
          className="px-5 py-2.5 bg-rose-950/70 border-b border-rose-400/45 text-rose-100 text-xs sm:text-sm flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={clearError}
            className="min-h-8 px-2.5 rounded-[2px] border border-rose-300/35 hover:bg-rose-900/50 text-xs cursor-pointer"
          >
            {tCommon('close')}
          </button>
        </div>
      )}

      {/* A. Fixed-Height Hero Building Inspector */}
      {selectedBuilding && (
        <BuildingInspector
          building={selectedBuilding}
          queue={snapshot.queue}
          liveResources={liveResources}
          nowMs={nowMs}
          busyAction={busyAction}
          onUpgrade={() => upgradeBuilding(selectedBuilding.type)}
          onCancelQueue={cancelQueueItem}
        />
      )}

      {/* B. Calm 3-Pillar Living Operations Strip */}
      <OperationsStrip
        queue={snapshot.queue}
        nowMs={nowMs}
        busyAction={busyAction}
        onCancelQueue={cancelQueueItem}
      />

      {/* C. Clean Segmented Filter Tabs + 5-Column Monument Mosaic */}
      <section className="flex-1 flex flex-col">
        <div className="px-4 sm:px-5 py-3 border-b border-white/10 bg-[#0c0f15] flex flex-wrap items-center justify-between gap-3">
          <DelosTabs
            items={tabItems}
            activeId={category}
            onChange={setCategory}
            ariaLabel={tBld('title')}
          />

          <label className="inline-flex items-center gap-2 min-h-9 px-3 rounded-[2px] bg-[#080a0e] border border-white/10 font-sans text-xs text-[#C7CDD6] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={readyOnly}
              onChange={(e) => setReadyOnly(e.target.checked)}
              className="accent-[#D9B664]"
            />
            <span>{tBld('readyOnly')}</span>
          </label>
        </div>

        <div className="p-4 sm:p-5">
          {visibleBuildings.length === 0 ? (
            <div className="py-12 text-center font-sans text-sm text-[#6B7280] border border-dashed border-white/10 bg-black/20">
              {tBld('noneReady')}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {visibleBuildings.map((b) => (
                <BuildingMosaicTile
                  key={b.type}
                  building={b}
                  queue={snapshot.queue}
                  liveResources={liveResources}
                  nowMs={nowMs}
                  selected={b.type === selectedBuilding?.type}
                  busyAction={busyAction}
                  onSelect={() => setSelectedType(b.type)}
                  onQuickUpgrade={() => {
                    setSelectedType(b.type);
                    void upgradeBuilding(b.type);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
