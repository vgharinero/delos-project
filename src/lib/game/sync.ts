import { and, asc, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { ensureDatabaseReady, type DelosDatabase } from '@/db';
import {
  activeDivinePowers,
  buildingQueues,
  buildings,
  divinePowerCooldowns,
  polises,
  researchQueues,
  serverConfig,
  userDevotions,
  userMinorGods,
  userTechs,
  users,
  type BuildingType,
  type DevotionId,
  type DivinePowerId,
  type EraNumber,
  type GodType,
  type MinorGodId,
  type RealmType,
  type ResearchTrack,
  type TechId,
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
  type PolisEconomyBreakdowns,
  type PolisEconomyOptions,
  type ResourcePoolState,
} from './engine';
import {
  evaluateEraAscension,
  type DevotionLevelMap,
  type MinorGodChoiceMap,
  type MinorGodEra,
  type TechLevelMap,
} from './progression';
import {
  parseBuildingId,
  parseDevotionId,
  parseDivinePowerId,
  parseTechId,
  MinorGodIdSchema,
} from './registries';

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

export type ResearchQueueItemSnapshot = {
  id: string;
  polisId: string;
  track: ResearchTrack;
  targetId: string;
  targetLevel: number;
  startedAt: string;
  completesAt: string;
};

export type ActiveDivinePowerSnapshot = {
  id: string;
  polisId: string | null;
  powerId: DivinePowerId;
  startedAt: string;
  expiresAt: string;
};

export type DivinePowerCooldownSnapshot = {
  powerId: DivinePowerId;
  readyAt: string;
};

export type UserMinorGodSnapshot = {
  era: MinorGodEra;
  minorGodId: MinorGodId;
  chosenAt: string;
};

export type UserProgressionState = {
  minorGods: UserMinorGodSnapshot[];
  minorGodsByEra: MinorGodChoiceMap;
  minorGodIds: MinorGodId[];
  techLevels: TechLevelMap;
  devotionLevels: DevotionLevelMap;
  researchQueue: ResearchQueueItemSnapshot[];
  activeDivinePowers: ActiveDivinePowerSnapshot[];
  divinePowerCooldowns: DivinePowerCooldownSnapshot[];
};

export type PolisSnapshot = {
  id: string;
  name: string;
  isCapital: boolean;
  realm: RealmType;
  era: EraNumber;
  canAscendEra: boolean;
  nextEra: EraNumber | null;
  q: number;
  r: number;
  god: GodType;
  minorGods: MinorGodId[];
  ambrosia: number;
  lastSyncedAt: string;
  resources: Record<ResourceKey, number>;
  ratesPerHour: Record<ResourceKey, number>;
  storageCapacity: Record<ResourceKey, number>;
  protectedStorage: Record<CoreResourceKey, number>;
  protectedStorageRatio: number;
  constraints: PolisConstraintsSummary;
  economyBreakdowns: PolisEconomyBreakdowns;
  buildings: BuildingSnapshot[];
  queue: QueueItemSnapshot[];
  researchQueue: ResearchQueueItemSnapshot[];
  activeDivinePowers: ActiveDivinePowerSnapshot[];
  serverSpeed: {
    universeName: string;
    resourceSpeed: number;
    buildSpeed: number;
    fleetSpeed: number;
  };
};

function parseEraNumber(value: number): EraNumber {
  if (value === 2 || value === 3 || value === 4) return value;
  return 1;
}

function parseMinorGodId(value: string): MinorGodId | null {
  const result = MinorGodIdSchema.safeParse(value);
  return result.success ? result.data : null;
}

export async function syncUserProgression(
  userId: string,
  options?: { db?: DelosDatabase; now?: Date }
): Promise<UserProgressionState> {
  const db = options?.db ?? (await ensureDatabaseReady());
  const now = options?.now ?? new Date();

  // 1. Lazily complete due research queues (idempotent conditional delete)
  const dueQueueRows = await db
    .select()
    .from(researchQueues)
    .where(
      and(eq(researchQueues.userId, userId), lte(researchQueues.completesAt, now))
    )
    .orderBy(asc(researchQueues.completesAt));

  for (const item of dueQueueRows) {
    const deleted = await db
      .delete(researchQueues)
      .where(
        and(eq(researchQueues.id, item.id), lte(researchQueues.completesAt, now))
      )
      .returning();

    if (deleted.length === 0) continue;

    if (item.track === 'science') {
      const techId = parseTechId(item.targetId);
      if (!techId) continue;

      const [existing] = await db
        .select()
        .from(userTechs)
        .where(and(eq(userTechs.userId, userId), eq(userTechs.techId, techId)))
        .limit(1);

      if (existing) {
        const nextLevel = Math.max(existing.level, item.targetLevel);
        await db
          .update(userTechs)
          .set({ level: nextLevel, updatedAt: now })
          .where(eq(userTechs.id, existing.id));
      } else {
        await db
          .insert(userTechs)
          .values({
            id: crypto.randomUUID(),
            userId,
            techId,
            level: item.targetLevel,
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
    } else if (item.track === 'devotion') {
      const devotionId = parseDevotionId(item.targetId);
      if (!devotionId) continue;

      const [existing] = await db
        .select()
        .from(userDevotions)
        .where(
          and(
            eq(userDevotions.userId, userId),
            eq(userDevotions.devotionId, devotionId)
          )
        )
        .limit(1);

      if (existing) {
        const nextLevel = Math.max(existing.level, item.targetLevel);
        await db
          .update(userDevotions)
          .set({ level: nextLevel, updatedAt: now })
          .where(eq(userDevotions.id, existing.id));
      } else {
        await db
          .insert(userDevotions)
          .values({
            id: crypto.randomUUID(),
            userId,
            devotionId,
            level: item.targetLevel,
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
    }
  }

  // 2. Lazily expire divine power buffs and cooldowns
  await db
    .delete(activeDivinePowers)
    .where(
      and(
        eq(activeDivinePowers.userId, userId),
        lte(activeDivinePowers.expiresAt, now)
      )
    );

  await db
    .delete(divinePowerCooldowns)
    .where(
      and(
        eq(divinePowerCooldowns.userId, userId),
        lte(divinePowerCooldowns.readyAt, now)
      )
    );

  // 3. Load current progression state
  const [
    minorGodRows,
    techRows,
    devotionRows,
    activeQueueRows,
    activePowerRows,
    cooldownRows,
  ] = await Promise.all([
    db
      .select()
      .from(userMinorGods)
      .where(eq(userMinorGods.userId, userId))
      .orderBy(asc(userMinorGods.era)),
    db.select().from(userTechs).where(eq(userTechs.userId, userId)),
    db.select().from(userDevotions).where(eq(userDevotions.userId, userId)),
    db
      .select()
      .from(researchQueues)
      .where(eq(researchQueues.userId, userId))
      .orderBy(asc(researchQueues.completesAt)),
    db
      .select()
      .from(activeDivinePowers)
      .where(eq(activeDivinePowers.userId, userId))
      .orderBy(asc(activeDivinePowers.expiresAt)),
    db
      .select()
      .from(divinePowerCooldowns)
      .where(eq(divinePowerCooldowns.userId, userId))
      .orderBy(asc(divinePowerCooldowns.readyAt)),
  ]);

  const minorGods: UserMinorGodSnapshot[] = [];
  const minorGodsByEra: MinorGodChoiceMap = {};
  const minorGodIds: MinorGodId[] = [];

  for (const row of minorGodRows) {
    const validMinor = parseMinorGodId(row.minorGodId);
    if (!validMinor) continue;
    if (row.era !== 2 && row.era !== 3 && row.era !== 4) continue;
    minorGods.push({
      era: row.era,
      minorGodId: validMinor,
      chosenAt: row.chosenAt.toISOString(),
    });
    minorGodsByEra[row.era] = validMinor;
    minorGodIds.push(validMinor);
  }

  const techLevels: TechLevelMap = {};
  for (const row of techRows) {
    const validTech = parseTechId(row.techId);
    if (validTech && row.level > 0) {
      techLevels[validTech as TechId] = row.level;
    }
  }

  const devotionLevels: DevotionLevelMap = {};
  for (const row of devotionRows) {
    const validDevotion = parseDevotionId(row.devotionId);
    if (validDevotion && row.level > 0) {
      devotionLevels[validDevotion as DevotionId] = row.level;
    }
  }

  const researchQueue: ResearchQueueItemSnapshot[] = activeQueueRows.map((q) => ({
    id: q.id,
    polisId: q.polisId,
    track: q.track,
    targetId: q.targetId,
    targetLevel: q.targetLevel,
    startedAt: q.startedAt.toISOString(),
    completesAt: q.completesAt.toISOString(),
  }));

  const activePowers: ActiveDivinePowerSnapshot[] = [];
  for (const row of activePowerRows) {
    const validPower = parseDivinePowerId(row.powerId);
    if (!validPower) continue;
    activePowers.push({
      id: row.id,
      polisId: row.polisId,
      powerId: validPower,
      startedAt: row.startedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    });
  }

  const cooldowns: DivinePowerCooldownSnapshot[] = [];
  for (const row of cooldownRows) {
    const validPower = parseDivinePowerId(row.powerId);
    if (!validPower) continue;
    cooldowns.push({
      powerId: validPower,
      readyAt: row.readyAt.toISOString(),
    });
  }

  return {
    minorGods,
    minorGodsByEra,
    minorGodIds,
    techLevels,
    devotionLevels,
    researchQueue,
    activeDivinePowers: activePowers,
    divinePowerCooldowns: cooldowns,
  };
}

export async function syncPolisState(
  polisId: string,
  options?: { db?: DelosDatabase; now?: Date }
): Promise<PolisSnapshot | null> {
  const db = options?.db ?? (await ensureDatabaseReady());
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();

  const [polis] = await db
    .select()
    .from(polises)
    .where(eq(polises.id, polisId))
    .limit(1);

  if (!polis) return null;

  // Read any divine powers overlapping (lastSyncedAt, now] BEFORE cleanup deletes expired ones
  const overlappingPowerRows = await db
    .select()
    .from(activeDivinePowers)
    .where(
      and(
        eq(activeDivinePowers.userId, polis.userId),
        or(
          eq(activeDivinePowers.polisId, polis.id),
          isNull(activeDivinePowers.polisId)
        ),
        gt(activeDivinePowers.expiresAt, polis.lastSyncedAt)
      )
    );

  const overlappingPowers = overlappingPowerRows
    .map((row) => {
      const powerId = parseDivinePowerId(row.powerId);
      if (!powerId) return null;
      return {
        powerId,
        startedAtMs: row.startedAt.getTime(),
        expiresAtMs: row.expiresAt.getTime(),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const [owner, config, progression, buildingRows, queueRows] = await Promise.all([
    db
      .select()
      .from(users)
      .where(eq(users.id, polis.userId))
      .limit(1)
      .then((rows) => rows[0]),
    db
      .select()
      .from(serverConfig)
      .where(eq(serverConfig.id, 'default'))
      .limit(1)
      .then((rows) => rows[0]),
    syncUserProgression(polis.userId, { db, now }),
    db.select().from(buildings).where(eq(buildings.polisId, polis.id)),
    db
      .select()
      .from(buildingQueues)
      .where(eq(buildingQueues.polisId, polis.id))
      .orderBy(asc(buildingQueues.completesAt)),
  ]);

  const speedConfig = {
    universeName: config?.universeName ?? 'Delos I',
    resourceSpeed: config?.resourceSpeed ?? 1,
    buildSpeed: config?.buildSpeed ?? 1,
    fleetSpeed: config?.fleetSpeed ?? 1,
  };

  const god = owner?.god ?? 'ZEUS';
  const polisEra = parseEraNumber(polis.era);

  const levels: BuildingLevelMap = {};
  for (const row of buildingRows) {
    const validId = parseBuildingId(row.type);
    if (validId) {
      levels[validId] = row.level;
    }
  }

  const activePowersAt = (timestampMs: number): DivinePowerId[] =>
    overlappingPowers
      .filter((p) => p.startedAtMs <= timestampMs && p.expiresAtMs > timestampMs)
      .map((p) => p.powerId);

  const buildEconomyOptions = (
    activePowers: DivinePowerId[]
  ): PolisEconomyOptions => ({
    realm: polis.realm,
    era: polisEra,
    minorGods: progression.minorGodIds,
    techLevels: progression.techLevels,
    devotionLevels: progression.devotionLevels,
    activeDivinePowers: activePowers,
  });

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
  const dueBuildsByMs = new Map<number, typeof queueRows>();

  for (const item of queueRows) {
    const validType = parseBuildingId(item.buildingType);
    if (!validType) {
      remainingQueue.push(item);
      continue;
    }
    const completeMs = item.completesAt.getTime();
    if (completeMs <= nowMs) {
      const bucket = dueBuildsByMs.get(completeMs) ?? [];
      bucket.push(item);
      dueBuildsByMs.set(completeMs, bucket);
    } else {
      remainingQueue.push(item);
    }
  }

  const breakpointSet = new Set<number>();
  for (const ms of dueBuildsByMs.keys()) {
    if (ms > cursorMs && ms <= nowMs) {
      breakpointSet.add(ms);
    }
  }
  for (const power of overlappingPowers) {
    if (power.expiresAtMs > cursorMs && power.expiresAtMs <= nowMs) {
      breakpointSet.add(power.expiresAtMs);
    }
  }
  const breakpoints = Array.from(breakpointSet).sort((a, b) => a - b);

  // Apply any builds already past cursorMs before advancing
  const preCursorKeys = Array.from(dueBuildsByMs.keys())
    .filter((ms) => ms <= cursorMs)
    .sort((a, b) => a - b);
  let hasCompletedItems = false;

  const applyCompletedBuilds = async (items: typeof queueRows) => {
    for (const item of items) {
      const validType = parseBuildingId(item.buildingType);
      if (!validType) continue;
      hasCompletedItems = true;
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
        await db
          .insert(buildings)
          .values({
            id: crypto.randomUUID(),
            polisId: polis.id,
            type: validType,
            level: nextLevel,
          })
          .onConflictDoNothing();
      }
      await db.delete(buildingQueues).where(eq(buildingQueues.id, item.id));
    }
  };

  for (const ms of preCursorKeys) {
    await applyCompletedBuilds(dueBuildsByMs.get(ms) ?? []);
  }

  for (const bpMs of breakpoints) {
    if (bpMs > cursorMs) {
      const economyAtStep = computePolisEconomy(
        levels,
        god,
        speedConfig,
        pool.faith,
        buildEconomyOptions(activePowersAt(cursorMs))
      );
      pool = advanceResources(
        pool,
        economyAtStep.ratesPerHour,
        economyAtStep.storageCapacity,
        bpMs - cursorMs
      );
      cursorMs = bpMs;
    }

    const buildsAtBp = dueBuildsByMs.get(bpMs);
    if (buildsAtBp && buildsAtBp.length > 0) {
      await applyCompletedBuilds(buildsAtBp);
    }
  }

  if (nowMs > cursorMs) {
    const economyAtTail = computePolisEconomy(
      levels,
      god,
      speedConfig,
      pool.faith,
      buildEconomyOptions(activePowersAt(cursorMs))
    );
    pool = advanceResources(
      pool,
      economyAtTail.ratesPerHour,
      economyAtTail.storageCapacity,
      nowMs - cursorMs
    );
  }

  const currentPolisPowers = progression.activeDivinePowers.filter(
    (p) => p.polisId === null || p.polisId === polis.id
  );
  const currentPolisPowerIds = currentPolisPowers.map((p) => p.powerId);
  const currentEconomyOptions = buildEconomyOptions(currentPolisPowerIds);

  // Persist synchronized resources whenever elapsed time >= 1s or queue completed
  if (hasCompletedItems || nowMs - polis.lastSyncedAt.getTime() >= 1000) {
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
    currentEconomyOptions
  );
  const agoraLevel = levels.AGORA ?? 1;

  const eraEvaluation = evaluateEraAscension({
    currentEra: polisEra,
    levels,
    resources: {
      wood: pool.wood,
      stone: pool.stone,
      grain: pool.grain,
      gold: pool.gold,
    },
    majorGod: god,
    existingMinorGods: progression.minorGodsByEra,
    buildSpeed: speedConfig.buildSpeed,
    validateChoice: false,
  });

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
        currentEconomyOptions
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
    canAscendEra: eraEvaluation.canAscend,
    nextEra: eraEvaluation.nextEra,
    q: polis.q,
    r: polis.r,
    god,
    minorGods: progression.minorGodIds,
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
    economyBreakdowns: updatedEconomy.breakdowns,
    buildings: buildingSnapshots,
    queue: remainingQueue.map((q) => ({
      id: q.id,
      buildingType: q.buildingType,
      targetLevel: q.targetLevel,
      startedAt: q.startedAt.toISOString(),
      completesAt: q.completesAt.toISOString(),
    })),
    researchQueue: progression.researchQueue,
    activeDivinePowers: currentPolisPowers,
    serverSpeed: speedConfig,
  };
}
