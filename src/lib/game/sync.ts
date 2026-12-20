import { and, asc, eq } from 'drizzle-orm';
import { ensureDatabaseReady } from '@/db';
import {
  buildingQueues,
  buildings,
  polises,
  serverConfig,
  users,
  type BuildingType,
  type EraNumber,
  type GodType,
  type RealmType,
} from '@/db/schema';
import {
  ALL_BUILDINGS,
  MAX_BUILDING_QUEUE_ITEMS,
  type CoreResourceKey,
  type ResourceKey,
} from './constants';
import {
  advanceResources,
  canMeetPrerequisites,
  computePolisEconomy,
  getUpgradeCost,
  getUpgradeDurationSeconds,
  type BuildingLevelMap,
  type PolisConstraintsSummary,
  type ResourcePoolState,
} from './engine';
import { parseBuildingId } from './registries';

export type BuildingSnapshot = {
  type: BuildingType;
  level: number;
  minEra: EraNumber;
  eraMet: boolean;
  nextCost: Record<CoreResourceKey, number>;
  nextDurationSeconds: number;
  canBuild: boolean;
  prerequisiteMet: boolean;
  isQueued: boolean;
};

export type QueueItemSnapshot = {
  id: string;
  buildingType: BuildingType;
  targetLevel: number;
  startedAt: string;
  completesAt: string;
};

export type PolisSnapshot = {
  id: string;
  name: string;
  isCapital: boolean;
  realm: RealmType;
  era: EraNumber;
  q: number;
  r: number;
  god: GodType;
  ambrosia: number;
  lastSyncedAt: string;
  resources: Record<ResourceKey, number>;
  ratesPerHour: Record<ResourceKey, number>;
  storageCapacity: Record<ResourceKey, number>;
  protectedStorage: Record<CoreResourceKey, number>;
  protectedStorageRatio: number;
  constraints: PolisConstraintsSummary;
  buildings: BuildingSnapshot[];
  queue: QueueItemSnapshot[];
  serverSpeed: {
    universeName: string;
    resourceSpeed: number;
    buildSpeed: number;
    fleetSpeed: number;
  };
};

export async function syncPolisState(
  polisId: string
): Promise<PolisSnapshot | null> {
  const db = await ensureDatabaseReady();

  const [polis] = await db
    .select()
    .from(polises)
    .where(eq(polises.id, polisId))
    .limit(1);

  if (!polis) return null;

  const [owner] = await db
    .select()
    .from(users)
    .where(eq(users.id, polis.userId))
    .limit(1);

  const [config] = await db
    .select()
    .from(serverConfig)
    .where(eq(serverConfig.id, 'default'))
    .limit(1);

  const speedConfig = {
    universeName: config?.universeName ?? 'Delos I',
    resourceSpeed: config?.resourceSpeed ?? 1,
    buildSpeed: config?.buildSpeed ?? 1,
    fleetSpeed: config?.fleetSpeed ?? 1,
  };

  const god = owner?.god ?? 'ZEUS';
  const polisEra: EraNumber =
    polis.era === 2 || polis.era === 3 || polis.era === 4 ? polis.era : 1;
  const economyOptions = { realm: polis.realm };

  const buildingRows = await db
    .select()
    .from(buildings)
    .where(eq(buildings.polisId, polis.id));

  const levels: BuildingLevelMap = {};
  for (const row of buildingRows) {
    const validId = parseBuildingId(row.type);
    if (validId) {
      levels[validId] = row.level;
    }
  }

  const queueRows = await db
    .select()
    .from(buildingQueues)
    .where(eq(buildingQueues.polisId, polis.id))
    .orderBy(asc(buildingQueues.completesAt));

  const now = new Date();
  let cursorMs = polis.lastSyncedAt.getTime();
  let pool: ResourcePoolState = {
    wood: polis.wood,
    woodFraction: polis.woodFraction,
    stone: polis.stone,
    stoneFraction: polis.stoneFraction,
    grain: polis.grain,
    grainFraction: polis.grainFraction,
    gold: polis.gold,
    goldFraction: polis.goldFraction,
    faith: polis.faith,
    faithFraction: polis.faithFraction,
  };

  const remainingQueue: typeof queueRows = [];
  let hasCompletedItems = false;

  for (const item of queueRows) {
    const validType = parseBuildingId(item.buildingType);
    if (!validType) {
      remainingQueue.push(item);
      continue;
    }

    const completeMs = item.completesAt.getTime();
    if (completeMs <= now.getTime()) {
      hasCompletedItems = true;
      const economyAtStep = computePolisEconomy(
        levels,
        god,
        speedConfig,
        pool.faith,
        economyOptions
      );
      if (completeMs > cursorMs) {
        pool = advanceResources(
          pool,
          economyAtStep.ratesPerHour,
          economyAtStep.storageCapacity,
          completeMs - cursorMs
        );
        cursorMs = completeMs;
      }

      const nextLevel = Math.max(levels[validType] ?? 0, item.targetLevel);
      levels[validType] = nextLevel;

      const existing = buildingRows.find((b) => b.type === validType);
      if (existing) {
        await db
          .update(buildings)
          .set({ level: nextLevel })
          .where(
            and(eq(buildings.polisId, polis.id), eq(buildings.type, validType))
          );
      } else {
        await db.insert(buildings).values({
          id: crypto.randomUUID(),
          polisId: polis.id,
          type: validType,
          level: nextLevel,
        });
      }

      await db.delete(buildingQueues).where(eq(buildingQueues.id, item.id));
    } else {
      remainingQueue.push(item);
    }
  }

  const finalEconomy = computePolisEconomy(
    levels,
    god,
    speedConfig,
    pool.faith,
    economyOptions
  );
  if (now.getTime() > cursorMs) {
    pool = advanceResources(
      pool,
      finalEconomy.ratesPerHour,
      finalEconomy.storageCapacity,
      now.getTime() - cursorMs
    );
  }

  // Persist synchronized resources whenever elapsed time >= 1s or queue completed
  if (hasCompletedItems || now.getTime() - polis.lastSyncedAt.getTime() >= 1000) {
    await db
      .update(polises)
      .set({
        wood: pool.wood,
        woodFraction: pool.woodFraction,
        stone: pool.stone,
        stoneFraction: pool.stoneFraction,
        grain: pool.grain,
        grainFraction: pool.grainFraction,
        gold: pool.gold,
        goldFraction: pool.goldFraction,
        faith: pool.faith,
        faithFraction: pool.faithFraction,
        lastSyncedAt: now,
      })
      .where(eq(polises.id, polis.id));
  }

  const updatedEconomy = computePolisEconomy(
    levels,
    god,
    speedConfig,
    pool.faith,
    economyOptions
  );
  const agoraLevel = levels.AGORA ?? 1;

  const buildingSnapshots: BuildingSnapshot[] = ALL_BUILDINGS.map((def) => {
    const currentLevel = levels[def.id] ?? 0;
    const queuedForBuilding = remainingQueue.filter(
      (q) => q.buildingType === def.id
    );
    const highestQueuedLevel =
      queuedForBuilding.length > 0
        ? Math.max(...queuedForBuilding.map((q) => q.targetLevel))
        : currentLevel;
    const targetLevel = highestQueuedLevel + 1;
    const nextCost = getUpgradeCost(def.id, targetLevel);
    const prerequisiteMet = canMeetPrerequisites(def.id, levels);
    const eraMet = polisEra >= def.minEra;

    const affordable =
      pool.wood >= nextCost.wood &&
      pool.stone >= nextCost.stone &&
      pool.grain >= nextCost.grain &&
      pool.gold >= nextCost.gold;

    return {
      type: def.id,
      level: currentLevel,
      minEra: def.minEra,
      eraMet,
      nextCost,
      nextDurationSeconds: getUpgradeDurationSeconds(
        def.id,
        targetLevel,
        god,
        speedConfig.buildSpeed,
        agoraLevel,
        economyOptions
      ),
      canBuild:
        eraMet &&
        prerequisiteMet &&
        affordable &&
        targetLevel <= def.maxLevel &&
        remainingQueue.length < MAX_BUILDING_QUEUE_ITEMS,
      prerequisiteMet,
      isQueued: queuedForBuilding.length > 0,
    };
  });

  return {
    id: polis.id,
    name: polis.name,
    isCapital: polis.isCapital,
    realm: polis.realm,
    era: polisEra,
    q: polis.q,
    r: polis.r,
    god,
    ambrosia: owner?.ambrosia ?? 50,
    lastSyncedAt: now.toISOString(),
    resources: {
      wood: pool.wood,
      stone: pool.stone,
      grain: pool.grain,
      gold: pool.gold,
      faith: pool.faith,
    },
    ratesPerHour: updatedEconomy.ratesPerHour,
    storageCapacity: updatedEconomy.storageCapacity,
    protectedStorage: updatedEconomy.protectedStorage,
    protectedStorageRatio: updatedEconomy.protectedStorageRatio,
    constraints: updatedEconomy.constraints,
    buildings: buildingSnapshots,
    queue: remainingQueue.map((q) => ({
      id: q.id,
      buildingType: q.buildingType,
      targetLevel: q.targetLevel,
      startedAt: q.startedAt.toISOString(),
      completesAt: q.completesAt.toISOString(),
    })),
    serverSpeed: speedConfig,
  };
}
