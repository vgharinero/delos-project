import { and, asc, eq, gte, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  activeDivinePowers,
  buildings,
  divinePowerCooldowns,
  polises,
  researchQueues,
  serverConfig,
  userMinorGods,
  users,
} from '@/db/schema';
import type { BuildingLevelMap } from './engine';
import { collectModifiersForContext } from './modifiers';
import {
  canCastDivinePower,
  canStartDevotionResearch,
  canStartTechResearch,
  evaluateEraAscension,
  getDevotionCancelRefund,
  getDevotionDurationSeconds,
  getDevotionFaithCost,
  getTechCancelRefund,
  getTechCost,
  getTechDurationSeconds,
  isDivinePowerOnCooldown,
  isMinorGodEra,
  type MinorGodChoiceMap,
  type MinorGodEra,
} from './progression';
import {
  ALL_DEVOTIONS,
  ALL_DIVINE_POWERS,
  ALL_TECHS,
  MAJOR_GOD_REGISTRY,
  MinorGodIdSchema,
  parseBuildingId,
  type CoreResourceKey,
  type DevotionId,
  type DivinePowerId,
  type EraNumber,
  type MinorGodId,
  type TechId,
} from './registries';
import {
  syncPolisState,
  syncUserProgression,
  type PolisSnapshot,
  type ResearchQueueItemSnapshot,
} from './sync';

export class ProgressionActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ProgressionActionError';
    this.status = status;
    this.code = code;
  }
}

function parseEra(value: number): EraNumber {
  if (value === 2 || value === 3 || value === 4) return value;
  return 1;
}

function statusForErrorCode(code: string | null): number {
  switch (code) {
    case 'QUEUE_FULL':
    case 'ON_COOLDOWN':
    case 'ALREADY_ACTIVE':
    case 'MINOR_GOD_ALREADY_CHOSEN':
      return 409;
    case 'MINOR_GOD_NOT_OWNED':
      return 403;
    case 'TARGET_SYSTEM_NOT_AVAILABLE':
      return 422;
    default:
      return 400;
  }
}

async function getServerBuildSpeed(db: DelosDatabase): Promise<number> {
  const [config] = await db
    .select({ buildSpeed: serverConfig.buildSpeed })
    .from(serverConfig)
    .where(eq(serverConfig.id, 'default'))
    .limit(1);
  return config?.buildSpeed ?? 1;
}

async function getBuildingLevels(
  db: DelosDatabase,
  polisId: string
): Promise<BuildingLevelMap> {
  const rows = await db
    .select()
    .from(buildings)
    .where(eq(buildings.polisId, polisId));
  const map: BuildingLevelMap = {};
  for (const row of rows) {
    const id = parseBuildingId(row.type);
    if (id) map[id] = row.level;
  }
  return map;
}

async function getMinorGodChoiceMap(
  db: DelosDatabase,
  userId: string
): Promise<MinorGodChoiceMap> {
  const rows = await db
    .select()
    .from(userMinorGods)
    .where(eq(userMinorGods.userId, userId));
  const map: MinorGodChoiceMap = {};
  for (const row of rows) {
    const parsed = MinorGodIdSchema.safeParse(row.minorGodId);
    if (parsed.success && (row.era === 2 || row.era === 3 || row.era === 4)) {
      map[row.era] = parsed.data;
    }
  }
  return map;
}

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === '23505' || candidate.cause?.code === '23505';
}

export async function getProgressionState(
  db: DelosDatabase,
  userId: string,
  preferredPolisId?: string | null,
  now: Date = new Date()
) {
  const userPolises = await db
    .select()
    .from(polises)
    .where(eq(polises.userId, userId))
    .orderBy(asc(polises.createdAt));

  if (userPolises.length === 0) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'No polis found for user');
  }

  let activePolisRow = userPolises.find((p) => p.isCapital) ?? userPolises[0];
  if (preferredPolisId) {
    const found = userPolises.find((p) => p.id === preferredPolisId);
    if (!found) {
      throw new ProgressionActionError(403, 'FORBIDDEN', 'Polis does not belong to user');
    }
    activePolisRow = found;
  }

  const polisSnapshot = await syncPolisState(activePolisRow.id, { db, now });
  if (!polisSnapshot) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  const progression = await syncUserProgression(userId, { db, now });
  const levels: BuildingLevelMap = {};
  for (const b of polisSnapshot.buildings) {
    levels[b.type] = b.level;
  }
  const academyLevel = levels.ACADEMY ?? 0;
  const templeLevel = levels.TEMPLE ?? 0;
  const scienceQueue = progression.researchQueue.filter((q) => q.track === 'science');
  const devotionQueue = progression.researchQueue.filter((q) => q.track === 'devotion');
  const activePowerIds = polisSnapshot.activeDivinePowers.map((p) => p.powerId);
  const modifiers = collectModifiersForContext({
    majorGod: polisSnapshot.god,
    minorGods: progression.minorGodIds,
    realm: polisSnapshot.realm,
    era: polisSnapshot.era,
    techLevels: progression.techLevels,
    devotionLevels: progression.devotionLevels,
    activeDivinePowers: activePowerIds,
  });

  const majorDef = MAJOR_GOD_REGISTRY[polisSnapshot.god];
  const nowMs = now.getTime();
  const cooldownMap = new Map(
    progression.divinePowerCooldowns.map((c) => [c.powerId, new Date(c.readyAt).getTime()])
  );
  const activeOnPolisSet = new Set(activePowerIds);

  const eraAscension = evaluateEraAscension({
    currentEra: polisSnapshot.era,
    levels,
    resources: {
      wood: polisSnapshot.resources.wood,
      stone: polisSnapshot.resources.stone,
      grain: polisSnapshot.resources.grain,
      gold: polisSnapshot.resources.gold,
    },
    majorGod: polisSnapshot.god,
    existingMinorGods: progression.minorGodsByEra,
    buildSpeed: polisSnapshot.serverSpeed.buildSpeed,
    validateChoice: false,
  });

  const techs = ALL_TECHS.map((def) => {
    const level = progression.techLevels[def.id] ?? 0;
    const targetLevel = Math.min(def.maxLevel, level + 1);
    const check = canStartTechResearch({
      techId: def.id,
      currentTechLevels: progression.techLevels,
      polisEra: polisSnapshot.era,
      academyLevel,
      resources: {
        wood: polisSnapshot.resources.wood,
        stone: polisSnapshot.resources.stone,
        grain: polisSnapshot.resources.grain,
        gold: polisSnapshot.resources.gold,
      },
      activeScienceQueueCount: scienceQueue.length,
    });
    const isQueued = scienceQueue.some((q) => q.targetId === def.id);
    return {
      id: def.id,
      branch: def.branch,
      level,
      maxLevel: def.maxLevel,
      minEra: def.minEra,
      requiredAcademyLevel: def.requiredAcademyLevel,
      prerequisites: def.prerequisites,
      modifiersPerLevel: def.modifiersPerLevel,
      nextCost: getTechCost(def.id, targetLevel),
      nextDurationSeconds: getTechDurationSeconds(
        def.id,
        targetLevel,
        academyLevel,
        polisSnapshot.serverSpeed.buildSpeed,
        modifiers
      ),
      canResearch: check.ok,
      blockedReason: check.ok ? null : check.errorCode,
      isQueued,
    };
  });

  const devotions = ALL_DEVOTIONS.map((def) => {
    const level = progression.devotionLevels[def.id] ?? 0;
    const targetLevel = Math.min(def.maxLevel, level + 1);
    const check = canStartDevotionResearch({
      devotionId: def.id,
      currentDevotionLevels: progression.devotionLevels,
      polisEra: polisSnapshot.era,
      templeLevel,
      currentFaith: polisSnapshot.resources.faith,
      activeDevotionQueueCount: devotionQueue.length,
    });
    const isQueued = devotionQueue.some((q) => q.targetId === def.id);
    return {
      id: def.id,
      level,
      maxLevel: def.maxLevel,
      minEra: def.minEra,
      requiredTempleLevel: def.requiredTempleLevel,
      prerequisites: def.prerequisites,
      modifiersPerLevel: def.modifiersPerLevel,
      unlocksInterRealmCrossing: Boolean(def.unlocksInterRealmCrossing),
      nextFaithCost: getDevotionFaithCost(def.id, targetLevel),
      nextDurationSeconds: getDevotionDurationSeconds(
        def.id,
        targetLevel,
        templeLevel,
        polisSnapshot.serverSpeed.buildSpeed,
        modifiers
      ),
      canResearch: check.ok,
      blockedReason: check.ok ? null : check.errorCode,
      isQueued,
    };
  });

  const divinePowers = ALL_DIVINE_POWERS.map((def) => {
    const owned = progression.minorGodIds.includes(def.minorGodId);
    const readyAtMs = cooldownMap.get(def.id) ?? null;
    const onCooldown = isDivinePowerOnCooldown(readyAtMs, nowMs);
    const active = activeOnPolisSet.has(def.id);
    const check = canCastDivinePower({
      powerId: def.id,
      ownedMinorGods: progression.minorGodIds,
      currentFaith: polisSnapshot.resources.faith,
      cooldownReadyAtMs: readyAtMs,
      nowMs,
      alreadyActiveOnPolis: active,
    });
    return {
      id: def.id,
      minorGodId: def.minorGodId,
      era: def.era,
      scope: def.scope,
      category: def.category,
      effectMode: def.effectMode,
      faithCost: def.faithCost,
      cooldownSeconds: def.cooldownSeconds,
      durationSeconds: def.durationSeconds,
      modifiers: def.modifiers,
      owned,
      onCooldown,
      readyAt: onCooldown && readyAtMs ? new Date(readyAtMs).toISOString() : null,
      activeOnPolis: active,
      canCast: check.ok,
      blockedReason: check.ok ? null : check.errorCode,
    };
  });

  return {
    polisId: polisSnapshot.id,
    era: polisSnapshot.era,
    eraAscension,
    pantheon: {
      majorGod: polisSnapshot.god,
      minorGodChoices: majorDef.minorGodChoices,
      chosenMinorGods: progression.minorGods,
    },
    techs,
    devotions,
    researchQueue: {
      science: scienceQueue[0] ?? null,
      devotion: devotionQueue[0] ?? null,
      all: progression.researchQueue,
    },
    divinePowers,
    activeDivinePowers: polisSnapshot.activeDivinePowers,
    cooldowns: progression.divinePowerCooldowns,
    resources: polisSnapshot.resources,
    academyLevel,
    templeLevel,
  };
}

export type ProgressionStateSnapshot = Awaited<
  ReturnType<typeof getProgressionState>
>;

export async function ascendPolisEra(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  minorGodId?: MinorGodId | null,
  now: Date = new Date()
): Promise<{
  polis: PolisSnapshot;
  era: EraNumber;
  chosenMinorGod: { era: MinorGodEra; minorGodId: MinorGodId } | null;
}> {
  const synced = await syncPolisState(polisId, { db, now });
  if (!synced) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  const chosenMinorGod = await withTransaction(db, async (tx) => {
    const [polis] = await tx
      .select()
      .from(polises)
      .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
      .limit(1);

    if (!polis) {
      throw new ProgressionActionError(403, 'FORBIDDEN', 'Forbidden');
    }

    const [owner] = await tx
      .select({ god: users.god })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!owner) {
      throw new ProgressionActionError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const [levels, existingMinorGods, buildSpeed] = await Promise.all([
      getBuildingLevels(tx, polisId),
      getMinorGodChoiceMap(tx, userId),
      getServerBuildSpeed(tx),
    ]);

    const currentEra = parseEra(polis.era);
    const evaluation = evaluateEraAscension({
      currentEra,
      levels,
      resources: {
        wood: polis.wood,
        stone: polis.stone,
        grain: polis.grain,
        gold: polis.gold,
      },
      majorGod: owner.god,
      existingMinorGods,
      buildSpeed,
      requestedMinorGodId: minorGodId ?? null,
      validateChoice: true,
    });

    if (!evaluation.canAscend || !evaluation.nextEra || !evaluation.requirements) {
      throw new ProgressionActionError(
        statusForErrorCode(evaluation.errorCode),
        evaluation.errorCode ?? 'CANNOT_ASCEND',
        evaluation.errorMessage ?? 'Cannot ascend era'
      );
    }

    const cost = evaluation.requirements.cost;
    const updatedRows = await tx
      .update(polises)
      .set({
        era: evaluation.nextEra,
        wood: sql`${polises.wood} - ${cost.wood}`,
        stone: sql`${polises.stone} - ${cost.stone}`,
        grain: sql`${polises.grain} - ${cost.grain}`,
        gold: sql`${polises.gold} - ${cost.gold}`,
        lastSyncedAt: now,
      })
      .where(
        and(
          eq(polises.id, polisId),
          eq(polises.userId, userId),
          eq(polises.era, currentEra),
          gte(polises.wood, cost.wood),
          gte(polises.stone, cost.stone),
          gte(polises.grain, cost.grain),
          gte(polises.gold, cost.gold)
        )
      )
      .returning();

    if (updatedRows.length === 0) {
      throw new ProgressionActionError(
        409,
        'CONCURRENT_UPDATE',
        'Era ascension failed due to concurrent state change'
      );
    }

    let insertedChoice: { era: MinorGodEra; minorGodId: MinorGodId } | null = null;
    if (
      isMinorGodEra(evaluation.nextEra) &&
      evaluation.needsMinorGodChoice &&
      evaluation.chosenMinorGodId
    ) {
      try {
        await tx.insert(userMinorGods).values({
          id: crypto.randomUUID(),
          userId,
          era: evaluation.nextEra,
          minorGodId: evaluation.chosenMinorGodId,
          chosenAt: now,
        });
        insertedChoice = {
          era: evaluation.nextEra,
          minorGodId: evaluation.chosenMinorGodId,
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new ProgressionActionError(
            409,
            'MINOR_GOD_ALREADY_CHOSEN',
            'Minor god for this era was already selected'
          );
        }
        throw err;
      }
    }

    return { era: evaluation.nextEra, chosen: insertedChoice };
  });

  const updatedPolis = await syncPolisState(polisId, { db, now });
  if (!updatedPolis) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return {
    polis: updatedPolis,
    era: chosenMinorGod.era,
    chosenMinorGod: chosenMinorGod.chosen,
  };
}

export async function startScienceResearch(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  techId: TechId,
  now: Date = new Date()
): Promise<{ queueItem: ResearchQueueItemSnapshot; polis: PolisSnapshot }> {
  await syncPolisState(polisId, { db, now });

  const inserted = await withTransaction(db, async (tx) => {
    const [polis] = await tx
      .select()
      .from(polises)
      .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
      .limit(1);

    if (!polis) {
      throw new ProgressionActionError(403, 'FORBIDDEN', 'Forbidden');
    }

    const [owner] = await tx
      .select({ god: users.god })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!owner) {
      throw new ProgressionActionError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const [levels, progression, buildSpeed] = await Promise.all([
      getBuildingLevels(tx, polisId),
      syncUserProgression(userId, { db: tx, now }),
      getServerBuildSpeed(tx),
    ]);

    const academyLevel = levels.ACADEMY ?? 0;
    const polisEra = parseEra(polis.era);
    const activeScience = progression.researchQueue.filter(
      (q) => q.track === 'science'
    );

    const check = canStartTechResearch({
      techId,
      currentTechLevels: progression.techLevels,
      polisEra,
      academyLevel,
      resources: {
        wood: polis.wood,
        stone: polis.stone,
        grain: polis.grain,
        gold: polis.gold,
      },
      activeScienceQueueCount: activeScience.length,
    });

    if (!check.ok) {
      throw new ProgressionActionError(
        statusForErrorCode(check.errorCode),
        check.errorCode,
        check.errorMessage
      );
    }

    const activePowerIds = progression.activeDivinePowers
      .filter((p) => p.polisId === null || p.polisId === polisId)
      .map((p) => p.powerId);

    const modifiers = collectModifiersForContext({
      majorGod: owner.god,
      minorGods: progression.minorGodIds,
      realm: polis.realm,
      era: polisEra,
      techLevels: progression.techLevels,
      devotionLevels: progression.devotionLevels,
      activeDivinePowers: activePowerIds,
    });

    const durationSeconds = getTechDurationSeconds(
      techId,
      check.targetLevel,
      academyLevel,
      buildSpeed,
      modifiers
    );
    const completesAt = new Date(now.getTime() + durationSeconds * 1000);

    const deducted = await tx
      .update(polises)
      .set({
        wood: sql`${polises.wood} - ${check.cost.wood}`,
        stone: sql`${polises.stone} - ${check.cost.stone}`,
        grain: sql`${polises.grain} - ${check.cost.grain}`,
        gold: sql`${polises.gold} - ${check.cost.gold}`,
        lastSyncedAt: now,
      })
      .where(
        and(
          eq(polises.id, polisId),
          eq(polises.userId, userId),
          gte(polises.wood, check.cost.wood),
          gte(polises.stone, check.cost.stone),
          gte(polises.grain, check.cost.grain),
          gte(polises.gold, check.cost.gold)
        )
      )
      .returning();

    if (deducted.length === 0) {
      throw new ProgressionActionError(
        409,
        'INSUFFICIENT_RESOURCES',
        'Insufficient resources due to concurrent spend'
      );
    }

    const queueId = crypto.randomUUID();
    try {
      await tx.insert(researchQueues).values({
        id: queueId,
        userId,
        polisId,
        track: 'science',
        targetId: techId,
        targetLevel: check.targetLevel,
        startedAt: now,
        completesAt,
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new ProgressionActionError(
          409,
          'QUEUE_FULL',
          'Science research queue is full'
        );
      }
      throw err;
    }

    return {
      id: queueId,
      polisId,
      track: 'science' as const,
      targetId: techId,
      targetLevel: check.targetLevel,
      startedAt: now.toISOString(),
      completesAt: completesAt.toISOString(),
    };
  });

  const updatedPolis = await syncPolisState(polisId, { db, now });
  if (!updatedPolis) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return { queueItem: inserted, polis: updatedPolis };
}

export async function cancelScienceResearch(
  db: DelosDatabase,
  userId: string,
  queueId: string,
  now: Date = new Date()
): Promise<{
  refunded: Record<CoreResourceKey, number>;
  polis: PolisSnapshot;
}> {
  // Complete any finished queue items first so completed research cannot be refunded
  await syncUserProgression(userId, { db, now });

  const result = await withTransaction(db, async (tx) => {
    const deleted = await tx
      .delete(researchQueues)
      .where(
        and(
          eq(researchQueues.id, queueId),
          eq(researchQueues.userId, userId),
          eq(researchQueues.track, 'science')
        )
      )
      .returning();

    if (deleted.length === 0) {
      throw new ProgressionActionError(
        404,
        'QUEUE_ITEM_NOT_FOUND',
        'Science queue item not found'
      );
    }

    const item = deleted[0];
    const refund = getTechCancelRefund(item.targetId as TechId, item.targetLevel);
    const snapshotBefore = await syncPolisState(item.polisId, { db: tx, now });
    if (!snapshotBefore) {
      throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
    }

    await tx
      .update(polises)
      .set({
        wood: Math.min(
          snapshotBefore.storageCapacity.wood,
          snapshotBefore.resources.wood + refund.wood
        ),
        stone: Math.min(
          snapshotBefore.storageCapacity.stone,
          snapshotBefore.resources.stone + refund.stone
        ),
        grain: Math.min(
          snapshotBefore.storageCapacity.grain,
          snapshotBefore.resources.grain + refund.grain
        ),
        gold: Math.min(
          snapshotBefore.storageCapacity.gold,
          snapshotBefore.resources.gold + refund.gold
        ),
        lastSyncedAt: now,
      })
      .where(eq(polises.id, item.polisId));

    return { polisId: item.polisId, refund };
  });

  const updatedPolis = await syncPolisState(result.polisId, { db, now });
  if (!updatedPolis) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return { refunded: result.refund, polis: updatedPolis };
}

export async function startDevotionResearch(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  devotionId: DevotionId,
  now: Date = new Date()
): Promise<{ queueItem: ResearchQueueItemSnapshot; polis: PolisSnapshot }> {
  await syncPolisState(polisId, { db, now });

  const inserted = await withTransaction(db, async (tx) => {
    const [polis] = await tx
      .select()
      .from(polises)
      .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
      .limit(1);

    if (!polis) {
      throw new ProgressionActionError(403, 'FORBIDDEN', 'Forbidden');
    }

    const [owner] = await tx
      .select({ god: users.god })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!owner) {
      throw new ProgressionActionError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const [levels, progression, buildSpeed] = await Promise.all([
      getBuildingLevels(tx, polisId),
      syncUserProgression(userId, { db: tx, now }),
      getServerBuildSpeed(tx),
    ]);

    const templeLevel = levels.TEMPLE ?? 0;
    const polisEra = parseEra(polis.era);
    const activeDevotion = progression.researchQueue.filter(
      (q) => q.track === 'devotion'
    );

    const check = canStartDevotionResearch({
      devotionId,
      currentDevotionLevels: progression.devotionLevels,
      polisEra,
      templeLevel,
      currentFaith: polis.faith,
      activeDevotionQueueCount: activeDevotion.length,
    });

    if (!check.ok) {
      throw new ProgressionActionError(
        statusForErrorCode(check.errorCode),
        check.errorCode,
        check.errorMessage
      );
    }

    const activePowerIds = progression.activeDivinePowers
      .filter((p) => p.polisId === null || p.polisId === polisId)
      .map((p) => p.powerId);

    const modifiers = collectModifiersForContext({
      majorGod: owner.god,
      minorGods: progression.minorGodIds,
      realm: polis.realm,
      era: polisEra,
      techLevels: progression.techLevels,
      devotionLevels: progression.devotionLevels,
      activeDivinePowers: activePowerIds,
    });

    const durationSeconds = getDevotionDurationSeconds(
      devotionId,
      check.targetLevel,
      templeLevel,
      buildSpeed,
      modifiers
    );
    const completesAt = new Date(now.getTime() + durationSeconds * 1000);

    const deducted = await tx
      .update(polises)
      .set({
        faith: sql`${polises.faith} - ${check.faithCost}`,
        lastSyncedAt: now,
      })
      .where(
        and(
          eq(polises.id, polisId),
          eq(polises.userId, userId),
          gte(polises.faith, check.faithCost)
        )
      )
      .returning();

    if (deducted.length === 0) {
      throw new ProgressionActionError(
        409,
        'INSUFFICIENT_FAITH',
        'Insufficient faith due to concurrent spend'
      );
    }

    const queueId = crypto.randomUUID();
    try {
      await tx.insert(researchQueues).values({
        id: queueId,
        userId,
        polisId,
        track: 'devotion',
        targetId: devotionId,
        targetLevel: check.targetLevel,
        startedAt: now,
        completesAt,
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new ProgressionActionError(
          409,
          'QUEUE_FULL',
          'Devotion research queue is full'
        );
      }
      throw err;
    }

    return {
      id: queueId,
      polisId,
      track: 'devotion' as const,
      targetId: devotionId,
      targetLevel: check.targetLevel,
      startedAt: now.toISOString(),
      completesAt: completesAt.toISOString(),
    };
  });

  const updatedPolis = await syncPolisState(polisId, { db, now });
  if (!updatedPolis) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return { queueItem: inserted, polis: updatedPolis };
}

export async function cancelDevotionResearch(
  db: DelosDatabase,
  userId: string,
  queueId: string,
  now: Date = new Date()
): Promise<{ refundedFaith: number; polis: PolisSnapshot }> {
  await syncUserProgression(userId, { db, now });

  const result = await withTransaction(db, async (tx) => {
    const deleted = await tx
      .delete(researchQueues)
      .where(
        and(
          eq(researchQueues.id, queueId),
          eq(researchQueues.userId, userId),
          eq(researchQueues.track, 'devotion')
        )
      )
      .returning();

    if (deleted.length === 0) {
      throw new ProgressionActionError(
        404,
        'QUEUE_ITEM_NOT_FOUND',
        'Devotion queue item not found'
      );
    }

    const item = deleted[0];
    const refundedFaith = getDevotionCancelRefund(
      item.targetId as DevotionId,
      item.targetLevel
    );
    const snapshotBefore = await syncPolisState(item.polisId, { db: tx, now });
    if (!snapshotBefore) {
      throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
    }

    await tx
      .update(polises)
      .set({
        faith: Math.min(
          snapshotBefore.storageCapacity.faith,
          snapshotBefore.resources.faith + refundedFaith
        ),
        lastSyncedAt: now,
      })
      .where(eq(polises.id, item.polisId));

    return { polisId: item.polisId, refundedFaith };
  });

  const updatedPolis = await syncPolisState(result.polisId, { db, now });
  if (!updatedPolis) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return { refundedFaith: result.refundedFaith, polis: updatedPolis };
}

export async function castDivinePower(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  powerId: DivinePowerId,
  now: Date = new Date()
): Promise<{
  activePower: {
    id: string;
    polisId: string;
    powerId: DivinePowerId;
    startedAt: string;
    expiresAt: string;
  };
  readyAt: string;
  polis: PolisSnapshot;
}> {
  await syncPolisState(polisId, { db, now });
  const nowMs = now.getTime();

  const castResult = await withTransaction(db, async (tx) => {
    const [polis] = await tx
      .select()
      .from(polises)
      .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
      .limit(1);

    if (!polis) {
      throw new ProgressionActionError(403, 'FORBIDDEN', 'Forbidden');
    }

    const progression = await syncUserProgression(userId, { db: tx, now });
    const cooldownEntry = progression.divinePowerCooldowns.find(
      (c) => c.powerId === powerId
    );
    const alreadyActive = progression.activeDivinePowers.some(
      (p) =>
        p.powerId === powerId && (p.polisId === null || p.polisId === polisId)
    );

    const check = canCastDivinePower({
      powerId,
      ownedMinorGods: progression.minorGodIds,
      currentFaith: polis.faith,
      cooldownReadyAtMs: cooldownEntry
        ? new Date(cooldownEntry.readyAt).getTime()
        : null,
      nowMs,
      alreadyActiveOnPolis: alreadyActive,
    });

    if (!check.ok) {
      throw new ProgressionActionError(
        statusForErrorCode(check.errorCode),
        check.errorCode,
        check.errorMessage
      );
    }

    const deducted = await tx
      .update(polises)
      .set({
        faith: sql`${polises.faith} - ${check.faithCost}`,
        lastSyncedAt: now,
      })
      .where(
        and(
          eq(polises.id, polisId),
          eq(polises.userId, userId),
          gte(polises.faith, check.faithCost)
        )
      )
      .returning();

    if (deducted.length === 0) {
      throw new ProgressionActionError(
        409,
        'INSUFFICIENT_FAITH',
        'Insufficient faith to cast divine power'
      );
    }

    const expiresAt = new Date(check.expiresAtMs);
    const readyAt = new Date(check.readyAtMs);
    const buffId = crypto.randomUUID();

    await tx.insert(activeDivinePowers).values({
      id: buffId,
      userId,
      polisId,
      powerId,
      startedAt: now,
      expiresAt,
    });

    const [existingCooldown] = await tx
      .select()
      .from(divinePowerCooldowns)
      .where(
        and(
          eq(divinePowerCooldowns.userId, userId),
          eq(divinePowerCooldowns.powerId, powerId)
        )
      )
      .limit(1);

    if (existingCooldown) {
      await tx
        .update(divinePowerCooldowns)
        .set({ readyAt })
        .where(eq(divinePowerCooldowns.id, existingCooldown.id));
    } else {
      await tx.insert(divinePowerCooldowns).values({
        id: crypto.randomUUID(),
        userId,
        powerId,
        readyAt,
      });
    }

    return {
      activePower: {
        id: buffId,
        polisId,
        powerId,
        startedAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
      },
      readyAt: readyAt.toISOString(),
    };
  });

  const updatedPolis = await syncPolisState(polisId, { db, now });
  if (!updatedPolis) {
    throw new ProgressionActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return {
    activePower: castResult.activePower,
    readyAt: castResult.readyAt,
    polis: updatedPolis,
  };
}
