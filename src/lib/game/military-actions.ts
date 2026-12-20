import { and, asc, desc, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  buildings,
  combatReports,
  expeditions,
  polisDefenses,
  polises,
  polisUnits,
  serverConfig,
  unitQueues,
  users,
  worldPois,
} from '@/db/schema';
import type { BuildingLevelMap } from './engine';
import {
  canAffordMilitaryCost,
  computeArmyGrainUpkeep,
  computeArmyWorkersUsed,
  computeFleetCapacity,
  getRecruitmentCost,
  getUnitDurationSeconds,
  getUnitQueueCancelRefund,
  normalizeArmyComposition,
  validateCompositionForMission,
  validateDefensePrerequisites,
  validateUnitPrerequisites,
  type ArmyComposition,
  type DefenseComposition,
  type RecruitmentKind,
} from './military';
import { collectModifiersForContext } from './modifiers';
import { computeTransitPlan, type AxialPoint } from './pathfinding';
import {
  ALL_DEFENSES,
  ALL_DOCTRINES,
  ALL_UNITS,
  DEFENSE_REGISTRY,
  parseBuildingId,
  parseDefenseId,
  parseDoctrineId,
  parseUnitId,
  UNIT_REGISTRY,
  type DefenseId,
  type DoctrineId,
  type EraNumber,
  type RealmId,
  type UnitId,
} from './registries';
import {
  syncPolisState,
  syncUnitQueues,
  syncUserExpeditions,
  syncUserProgression,
  type ExpeditionCargo,
} from './sync';

export class MilitaryActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'MilitaryActionError';
    this.status = status;
    this.code = code;
  }
}

function parseEra(value: number): EraNumber {
  if (value === 2 || value === 3 || value === 4) return value;
  return 1;
}

function parseJsonObject<T>(raw: string, fallback: T): T {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

async function getOwnedPolisOrThrow(
  db: DelosDatabase,
  userId: string,
  polisId: string
) {
  const [polis] = await db
    .select()
    .from(polises)
    .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
    .limit(1);

  if (!polis) {
    throw new MilitaryActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }
  return polis;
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

async function getPolisUnitsMap(
  db: DelosDatabase,
  polisId: string
): Promise<ArmyComposition> {
  const rows = await db
    .select()
    .from(polisUnits)
    .where(eq(polisUnits.polisId, polisId));
  const map: ArmyComposition = {};
  for (const row of rows) {
    const id = parseUnitId(row.unitId);
    if (id && row.count > 0) map[id] = row.count;
  }
  return map;
}

async function getPolisDefensesMap(
  db: DelosDatabase,
  polisId: string
): Promise<DefenseComposition> {
  const rows = await db
    .select()
    .from(polisDefenses)
    .where(eq(polisDefenses.polisId, polisId));
  const map: DefenseComposition = {};
  for (const row of rows) {
    const id = parseDefenseId(row.defenseId);
    if (id && row.count > 0) map[id] = row.count;
  }
  return map;
}

export async function getMilitaryState(
  db: DelosDatabase,
  userId: string,
  polisId?: string | null,
  now: Date = new Date()
) {
  let targetPolisId = polisId ?? null;
  if (!targetPolisId) {
    const [capital] = await db
      .select({ id: polises.id })
      .from(polises)
      .where(and(eq(polises.userId, userId), eq(polises.isCapital, true)))
      .limit(1);
    targetPolisId = capital?.id ?? null;
  }
  if (!targetPolisId) {
    const [anyPolis] = await db
      .select({ id: polises.id })
      .from(polises)
      .where(eq(polises.userId, userId))
      .limit(1);
    targetPolisId = anyPolis?.id ?? null;
  }
  if (!targetPolisId) {
    throw new MilitaryActionError(404, 'POLIS_NOT_FOUND', 'No polis found');
  }

  const owned = await getOwnedPolisOrThrow(db, userId, targetPolisId);
  const snapshot = await syncPolisState(owned.id, { db, now });
  if (!snapshot) {
    throw new MilitaryActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  const [config, progression, buildingLevels, unitsMap, defensesMap, queueRows] =
    await Promise.all([
      db
        .select()
        .from(serverConfig)
        .where(eq(serverConfig.id, 'default'))
        .limit(1)
        .then((rows) => rows[0]),
      syncUserProgression(userId, { db, now }),
      getBuildingLevels(db, owned.id),
      getPolisUnitsMap(db, owned.id),
      getPolisDefensesMap(db, owned.id),
      db
        .select()
        .from(unitQueues)
        .where(eq(unitQueues.polisId, owned.id))
        .orderBy(asc(unitQueues.startedAt)),
    ]);

  const buildSpeed = config?.buildSpeed ?? 1;
  const activePowerIds = snapshot.activeDivinePowers.map((p) => p.powerId);
  const modifiers = collectModifiersForContext({
    majorGod: snapshot.god,
    minorGods: progression.minorGodIds,
    realm: snapshot.realm,
    era: snapshot.era,
    techLevels: progression.techLevels,
    devotionLevels: progression.devotionLevels,
    activeDivinePowers: activePowerIds,
  });

  const units = ALL_UNITS.map((def) => {
    const check = validateUnitPrerequisites({
      unitId: def.id,
      polisEra: snapshot.era,
      buildingLevels,
      techLevels: progression.techLevels,
      devotionLevels: progression.devotionLevels,
      majorGod: snapshot.god,
      minorGods: progression.minorGodIds,
    });
    const afford = canAffordMilitaryCost(
      {
        wood: snapshot.resources.wood,
        stone: snapshot.resources.stone,
        grain: snapshot.resources.grain,
        gold: snapshot.resources.gold,
        faith: snapshot.resources.faith,
        relics: snapshot.relics,
      },
      def.cost
    );
    return {
      ...def,
      owned: unitsMap[def.id] ?? 0,
      unlocked: check.ok,
      missingRequirements: check.ok ? [] : check.missing,
      unitDurationSeconds: getUnitDurationSeconds({
        kind: 'unit',
        entityId: def.id,
        buildingLevels,
        buildSpeed,
        modifiers,
      }),
      canAffordOne: afford.ok,
    };
  });

  const defenses = ALL_DEFENSES.map((def) => {
    const check = validateDefensePrerequisites({
      defenseId: def.id,
      polisEra: snapshot.era,
      buildingLevels,
      techLevels: progression.techLevels,
      devotionLevels: progression.devotionLevels,
      majorGod: snapshot.god,
      minorGods: progression.minorGodIds,
    });
    const afford = canAffordMilitaryCost(
      {
        wood: snapshot.resources.wood,
        stone: snapshot.resources.stone,
        grain: snapshot.resources.grain,
        gold: snapshot.resources.gold,
        faith: snapshot.resources.faith,
        relics: snapshot.relics,
      },
      def.cost
    );
    return {
      ...def,
      owned: defensesMap[def.id] ?? 0,
      unlocked: check.ok,
      missingRequirements: check.ok ? [] : check.missing,
      unitDurationSeconds: getUnitDurationSeconds({
        kind: 'defense',
        entityId: def.id,
        buildingLevels,
        buildSpeed,
        modifiers,
      }),
      canAffordOne: afford.ok,
    };
  });

  return {
    polisId: owned.id,
    realm: snapshot.realm,
    era: snapshot.era,
    defensiveDoctrine: snapshot.defensiveDoctrine,
    relics: snapshot.relics,
    resources: snapshot.resources,
    armyWorkersUsed: computeArmyWorkersUsed(unitsMap),
    armyGrainUpkeepPerHour: computeArmyGrainUpkeep(unitsMap),
    fleetCapacity: computeFleetCapacity(unitsMap),
    units,
    defenses,
    doctrines: ALL_DOCTRINES,
    queue: queueRows.map((q) => ({
      id: q.id,
      queueKind: q.queueKind,
      buildingId: q.buildingId,
      entityId: q.entityId,
      quantity: q.quantity,
      completedCount: q.completedCount,
      remainingCount: Math.max(0, q.quantity - q.completedCount),
      startedAt: q.startedAt.toISOString(),
      unitDurationSeconds: q.unitDurationSeconds,
      completesAt: q.completesAt.toISOString(),
    })),
  };
}

export async function recruitMilitaryEntity(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  input: {
    kind: RecruitmentKind;
    entityId: string;
    quantity: number;
  },
  now: Date = new Date()
) {
  const quantity = Math.floor(input.quantity);
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 500) {
    throw new MilitaryActionError(
      400,
      'INVALID_QUANTITY',
      'Quantity must be between 1 and 500'
    );
  }

  const parsedEntityId =
    input.kind === 'unit'
      ? parseUnitId(input.entityId)
      : parseDefenseId(input.entityId);

  if (!parsedEntityId) {
    throw new MilitaryActionError(
      400,
      'INVALID_ENTITY',
      `Unknown ${input.kind} id: ${input.entityId}`
    );
  }

  await getOwnedPolisOrThrow(db, userId, polisId);
  await syncPolisState(polisId, { db, now });

  return withTransaction(db, async (tx) => {
    const [polis] = await tx
      .select()
      .from(polises)
      .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
      .limit(1);
    if (!polis) {
      throw new MilitaryActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
    }

    const [owner] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!owner) {
      throw new MilitaryActionError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const [config] = await tx
      .select()
      .from(serverConfig)
      .where(eq(serverConfig.id, 'default'))
      .limit(1);

    const [progression, buildingLevels] = await Promise.all([
      syncUserProgression(userId, { db: tx, now }),
      getBuildingLevels(tx, polisId),
    ]);

    const polisEra = parseEra(polis.era);

    const prereqCheck =
      input.kind === 'unit'
        ? validateUnitPrerequisites({
            unitId: parsedEntityId as UnitId,
            polisEra,
            buildingLevels,
            techLevels: progression.techLevels,
            devotionLevels: progression.devotionLevels,
            majorGod: owner.god,
            minorGods: progression.minorGodIds,
          })
        : validateDefensePrerequisites({
            defenseId: parsedEntityId as DefenseId,
            polisEra,
            buildingLevels,
            techLevels: progression.techLevels,
            devotionLevels: progression.devotionLevels,
            majorGod: owner.god,
            minorGods: progression.minorGodIds,
          });

    if (!prereqCheck.ok) {
      throw new MilitaryActionError(
        400,
        prereqCheck.errorCode,
        prereqCheck.errorMessage
      );
    }

    const totalCost = getRecruitmentCost(input.kind, parsedEntityId, quantity);
    const afford = canAffordMilitaryCost(
      {
        wood: polis.wood,
        stone: polis.stone,
        grain: polis.grain,
        gold: polis.gold,
        faith: polis.faith,
        relics: owner.relics,
      },
      totalCost
    );
    if (!afford.ok) {
      throw new MilitaryActionError(400, afford.errorCode, afford.errorMessage);
    }

    // Atomic resource deduction
    const updatedPolis = await tx
      .update(polises)
      .set({
        wood: sql`${polises.wood} - ${totalCost.wood}`,
        stone: sql`${polises.stone} - ${totalCost.stone}`,
        grain: sql`${polises.grain} - ${totalCost.grain}`,
        gold: sql`${polises.gold} - ${totalCost.gold}`,
        faith: sql`${polises.faith} - ${totalCost.faith}`,
      })
      .where(
        and(
          eq(polises.id, polisId),
          gte(polises.wood, totalCost.wood),
          gte(polises.stone, totalCost.stone),
          gte(polises.grain, totalCost.grain),
          gte(polises.gold, totalCost.gold),
          gte(polises.faith, totalCost.faith)
        )
      )
      .returning();

    if (updatedPolis.length === 0) {
      throw new MilitaryActionError(
        409,
        'INSUFFICIENT_RESOURCES',
        'Insufficient resources or faith'
      );
    }

    if (totalCost.relics > 0) {
      const updatedUser = await tx
        .update(users)
        .set({ relics: sql`${users.relics} - ${totalCost.relics}` })
        .where(and(eq(users.id, userId), gte(users.relics, totalCost.relics)))
        .returning();

      if (updatedUser.length === 0) {
        throw new MilitaryActionError(
          409,
          'INSUFFICIENT_RELICS',
          'Insufficient relics'
        );
      }
    }

    const buildingId =
      input.kind === 'unit'
        ? UNIT_REGISTRY[parsedEntityId as UnitId].building
        : DEFENSE_REGISTRY[parsedEntityId as DefenseId].building;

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

    const unitDurationSeconds = getUnitDurationSeconds({
      kind: input.kind,
      entityId: parsedEntityId,
      buildingLevels,
      buildSpeed: config?.buildSpeed ?? 1,
      modifiers,
    });

    // Chain behind any existing queue item for the same building
    const existingForBuilding = await tx
      .select()
      .from(unitQueues)
      .where(
        and(eq(unitQueues.polisId, polisId), eq(unitQueues.buildingId, buildingId))
      )
      .orderBy(desc(unitQueues.completesAt))
      .limit(1);

    const lastCompletesAt = existingForBuilding[0]?.completesAt;
    const startedAt =
      lastCompletesAt && lastCompletesAt.getTime() > now.getTime()
        ? lastCompletesAt
        : now;
    const completesAt = new Date(
      startedAt.getTime() + unitDurationSeconds * quantity * 1000
    );

    const [created] = await tx
      .insert(unitQueues)
      .values({
        id: crypto.randomUUID(),
        polisId,
        queueKind: input.kind,
        buildingId,
        entityId: parsedEntityId,
        quantity,
        completedCount: 0,
        startedAt,
        unitDurationSeconds,
        completesAt,
      })
      .returning();

    return {
      queueItem: {
        id: created.id,
        queueKind: created.queueKind,
        buildingId: created.buildingId,
        entityId: created.entityId,
        quantity: created.quantity,
        completedCount: created.completedCount,
        remainingCount: created.quantity - created.completedCount,
        startedAt: created.startedAt.toISOString(),
        unitDurationSeconds: created.unitDurationSeconds,
        completesAt: created.completesAt.toISOString(),
      },
      cost: totalCost,
    };
  });
}

export async function cancelMilitaryQueueItem(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  queueId: string,
  now: Date = new Date()
) {
  await getOwnedPolisOrThrow(db, userId, polisId);
  // First lazily complete any units already finished before canceling the remainder
  await syncUnitQueues(polisId, { db, now });

  return withTransaction(db, async (tx) => {
    const [deleted] = await tx
      .delete(unitQueues)
      .where(and(eq(unitQueues.id, queueId), eq(unitQueues.polisId, polisId)))
      .returning();

    if (!deleted) {
      throw new MilitaryActionError(
        404,
        'QUEUE_ITEM_NOT_FOUND',
        'Queue item not found or already completed'
      );
    }

    const remainingCount = Math.max(0, deleted.quantity - deleted.completedCount);
    const entityId =
      deleted.queueKind === 'unit'
        ? parseUnitId(deleted.entityId)
        : parseDefenseId(deleted.entityId);

    const refund =
      entityId && remainingCount > 0
        ? getRecruitmentCost(deleted.queueKind, entityId, 0)
        : { wood: 0, stone: 0, grain: 0, gold: 0, faith: 0, relics: 0 };

    const computedRefund =
      entityId && remainingCount > 0
        ? getUnitQueueCancelRefund(deleted.queueKind, entityId, remainingCount)
        : refund;

    if (
      computedRefund.wood > 0 ||
      computedRefund.stone > 0 ||
      computedRefund.grain > 0 ||
      computedRefund.gold > 0 ||
      computedRefund.faith > 0
    ) {
      await tx
        .update(polises)
        .set({
          wood: sql`${polises.wood} + ${computedRefund.wood}`,
          stone: sql`${polises.stone} + ${computedRefund.stone}`,
          grain: sql`${polises.grain} + ${computedRefund.grain}`,
          gold: sql`${polises.gold} + ${computedRefund.gold}`,
          faith: sql`${polises.faith} + ${computedRefund.faith}`,
        })
        .where(eq(polises.id, polisId));
    }

    if (computedRefund.relics > 0) {
      await tx
        .update(users)
        .set({ relics: sql`${users.relics} + ${computedRefund.relics}` })
        .where(eq(users.id, userId));
    }

    return {
      canceledQueueId: deleted.id,
      completedBeforeCancel: deleted.completedCount,
      remainingCanceled: remainingCount,
      refunded: computedRefund,
    };
  });
}

export async function setPolisDefensiveDoctrine(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  doctrine: DoctrineId
) {
  const valid = parseDoctrineId(doctrine);
  if (!valid) {
    throw new MilitaryActionError(
      400,
      'INVALID_DOCTRINE',
      `Unknown doctrine: ${doctrine}`
    );
  }

  const [updated] = await db
    .update(polises)
    .set({ defensiveDoctrine: valid })
    .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
    .returning();

  if (!updated) {
    throw new MilitaryActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  return {
    id: updated.id,
    defensiveDoctrine: updated.defensiveDoctrine,
  };
}

export async function dispatchExpedition(
  db: DelosDatabase,
  userId: string,
  input: {
    originPolisId: string;
    missionType: 'ATTACK_PVE' | 'EXPLORE_RUINS';
    doctrine: DoctrineId;
    units: ArmyComposition;
    targetPoiId?: string;
    targetRealm?: RealmId;
    targetQ?: number;
    targetR?: number;
  },
  now: Date = new Date()
) {
  const doctrine = parseDoctrineId(input.doctrine);
  if (!doctrine) {
    throw new MilitaryActionError(400, 'INVALID_DOCTRINE', 'Invalid doctrine');
  }

  const units = normalizeArmyComposition(input.units);
  await getOwnedPolisOrThrow(db, userId, input.originPolisId);
  await syncPolisState(input.originPolisId, { db, now });

  return withTransaction(db, async (tx) => {
    const [originPolis] = await tx
      .select()
      .from(polises)
      .where(
        and(eq(polises.id, input.originPolisId), eq(polises.userId, userId))
      )
      .limit(1);
    if (!originPolis) {
      throw new MilitaryActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
    }

    const [owner] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const [config] = await tx
      .select()
      .from(serverConfig)
      .where(eq(serverConfig.id, 'default'))
      .limit(1);
    if (!config) {
      throw new MilitaryActionError(
        400,
        'SERVER_NOT_INITIALIZED',
        'Server not initialized'
      );
    }

    let targetRealm: RealmId;
    let targetQ: number;
    let targetR: number;
    let targetId: string | null = null;

    if (input.targetPoiId) {
      const [poi] = await tx
        .select()
        .from(worldPois)
        .where(eq(worldPois.id, input.targetPoiId))
        .limit(1);
      if (!poi) {
        throw new MilitaryActionError(404, 'POI_NOT_FOUND', 'Target POI not found');
      }
      if (poi.respawnsAt && poi.respawnsAt.getTime() > now.getTime()) {
        throw new MilitaryActionError(
          409,
          'POI_RESPAWNING',
          'Target POI is currently respawning'
        );
      }
      if (
        input.missionType === 'EXPLORE_RUINS' &&
        poi.type !== 'ANCIENT_RUINS'
      ) {
        throw new MilitaryActionError(
          400,
          'INVALID_TARGET',
          'EXPLORE_RUINS can only target ANCIENT_RUINS'
        );
      }
      if (
        input.missionType === 'ATTACK_PVE' &&
        poi.type !== 'BARBARIAN_CAMP' &&
        poi.type !== 'MONSTER_LAIR' &&
        poi.type !== 'ANCIENT_RUINS'
      ) {
        throw new MilitaryActionError(
          400,
          'INVALID_TARGET',
          'ATTACK_PVE targets PvE POIs only'
        );
      }
      targetRealm = poi.realm;
      targetQ = poi.q;
      targetR = poi.r;
      targetId = poi.id;
    } else {
      throw new MilitaryActionError(
        400,
        'TARGET_REQUIRED',
        'targetPoiId is required for PvE expeditions'
      );
    }

    const [progression, ownedUnits] = await Promise.all([
      syncUserProgression(userId, { db: tx, now }),
      getPolisUnitsMap(tx, originPolis.id),
    ]);

    const activePowerIds = progression.activeDivinePowers
      .filter((p) => p.polisId === null || p.polisId === originPolis.id)
      .map((p) => p.powerId);

    const transit = computeTransitPlan({
      seed: config.mapSeed,
      originRealm: originPolis.realm,
      targetRealm,
      origin: { q: originPolis.q, r: originPolis.r },
      target: { q: targetQ, r: targetR },
      fleetUnits: units,
      fleetSpeed: config.fleetSpeed,
      godId: owner?.god ?? 'ZEUS',
      minorGods: progression.minorGodIds,
      era: parseEra(originPolis.era),
      techLevels: progression.techLevels,
      devotionLevels: progression.devotionLevels,
      activeDivinePowers: activePowerIds,
    });

    if (!transit.ok) {
      throw new MilitaryActionError(
        400,
        transit.reason,
        `Cannot plot route: ${transit.reason}`
      );
    }

    const compositionCheck = validateCompositionForMission({
      units,
      ownedUnits,
      requiresNaval: transit.isNaval,
      isCrossRealm: transit.isCrossRealm,
      devotionLevels: progression.devotionLevels,
    });

    if (!compositionCheck.ok) {
      throw new MilitaryActionError(
        400,
        compositionCheck.errorCode,
        compositionCheck.errorMessage
      );
    }

    if (originPolis.grain < transit.grainCost) {
      throw new MilitaryActionError(
        400,
        'INSUFFICIENT_GRAIN',
        `Need ${transit.grainCost} grain for travel fuel`
      );
    }

    // Atomically deduct grain fuel
    if (transit.grainCost > 0) {
      const grainUpdated = await tx
        .update(polises)
        .set({ grain: sql`${polises.grain} - ${transit.grainCost}` })
        .where(
          and(
            eq(polises.id, originPolis.id),
            gte(polises.grain, transit.grainCost)
          )
        )
        .returning();
      if (grainUpdated.length === 0) {
        throw new MilitaryActionError(
          409,
          'INSUFFICIENT_GRAIN',
          'Insufficient grain for travel fuel'
        );
      }
    }

    // Atomically deduct sent units from origin polis
    for (const [rawId, rawQty] of Object.entries(units)) {
      const unitId = parseUnitId(rawId);
      const qty = Math.floor(rawQty ?? 0);
      if (!unitId || qty <= 0) continue;

      const updated = await tx
        .update(polisUnits)
        .set({ count: sql`${polisUnits.count} - ${qty}` })
        .where(
          and(
            eq(polisUnits.polisId, originPolis.id),
            eq(polisUnits.unitId, unitId),
            gte(polisUnits.count, qty)
          )
        )
        .returning();

      if (updated.length === 0) {
        throw new MilitaryActionError(
          409,
          'INSUFFICIENT_UNITS',
          `Insufficient ${unitId} units`
        );
      }
    }

    const arrivesAt = new Date(now.getTime() + transit.durationSeconds * 1000);
    const returnAt = new Date(arrivesAt.getTime() + transit.durationSeconds * 1000);

    const [created] = await tx
      .insert(expeditions)
      .values({
        id: crypto.randomUUID(),
        userId,
        originPolisId: originPolis.id,
        originRealm: originPolis.realm,
        targetRealm,
        targetQ,
        targetR,
        targetType: 'poi',
        targetId,
        missionType: input.missionType,
        doctrine,
        isNaval: transit.isNaval,
        pathJson: JSON.stringify(transit.path),
        departedAt: now,
        arrivesAt,
        returnAt,
        unitsJson: JSON.stringify(units),
        cargoJson: JSON.stringify({}),
        grainSpent: transit.grainCost,
        status: 'OUTBOUND',
        reportId: null,
        createdAt: now,
      })
      .returning();

    return {
      expedition: formatExpeditionRow(created),
      transit,
    };
  });
}

export async function recallExpedition(
  db: DelosDatabase,
  userId: string,
  expeditionId: string,
  now: Date = new Date()
) {
  // First lazily resolve anything that already arrived before now
  await syncUserExpeditions(userId, { db, now });

  return withTransaction(db, async (tx) => {
    const [existing] = await tx
      .select()
      .from(expeditions)
      .where(and(eq(expeditions.id, expeditionId), eq(expeditions.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new MilitaryActionError(
        404,
        'EXPEDITION_NOT_FOUND',
        'Expedition not found'
      );
    }

    if (existing.status !== 'OUTBOUND') {
      throw new MilitaryActionError(
        409,
        'CANNOT_RECALL',
        'Only outbound expeditions can be recalled'
      );
    }

    const elapsedMs = Math.max(
      1000,
      Math.min(
        now.getTime() - existing.departedAt.getTime(),
        existing.arrivesAt.getTime() - existing.departedAt.getTime()
      )
    );
    const totalMs = Math.max(
      1000,
      existing.arrivesAt.getTime() - existing.departedAt.getTime()
    );
    const progress = Math.min(1, Math.max(0, elapsedMs / totalMs));

    const path = parseJsonObject<AxialPoint[]>(existing.pathJson, []);
    const reversedPath = Array.isArray(path) && path.length > 0
      ? path.slice(0, Math.max(1, Math.round(progress * (path.length - 1)) + 1)).reverse()
      : [];

    const returnAt = new Date(now.getTime() + elapsedMs);

    const updated = await tx
      .update(expeditions)
      .set({
        status: 'RECALLED',
        pathJson: JSON.stringify(reversedPath),
        departedAt: now,
        returnAt,
      })
      .where(
        and(eq(expeditions.id, expeditionId), eq(expeditions.status, 'OUTBOUND'))
      )
      .returning();

    if (updated.length === 0) {
      throw new MilitaryActionError(
        409,
        'CANNOT_RECALL',
        'Expedition already arrived or recalled'
      );
    }

    return {
      expedition: formatExpeditionRow(updated[0]),
    };
  });
}

function formatExpeditionRow(row: typeof expeditions.$inferSelect) {
  return {
    id: row.id,
    userId: row.userId,
    originPolisId: row.originPolisId,
    originRealm: row.originRealm,
    targetRealm: row.targetRealm,
    targetQ: row.targetQ,
    targetR: row.targetR,
    targetType: row.targetType,
    targetId: row.targetId,
    missionType: row.missionType,
    doctrine: row.doctrine,
    isNaval: row.isNaval,
    path: parseJsonObject<AxialPoint[]>(row.pathJson, []),
    departedAt: row.departedAt.toISOString(),
    arrivesAt: row.arrivesAt.toISOString(),
    returnAt: row.returnAt ? row.returnAt.toISOString() : null,
    units: parseJsonObject<ArmyComposition>(row.unitsJson, {}),
    cargo: parseJsonObject<Partial<ExpeditionCargo>>(row.cargoJson, {}),
    grainSpent: row.grainSpent,
    status: row.status,
    reportId: row.reportId,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getUserExpeditions(
  db: DelosDatabase,
  userId: string,
  now: Date = new Date()
) {
  await syncUserExpeditions(userId, { db, now });

  const rows = await db
    .select()
    .from(expeditions)
    .where(eq(expeditions.userId, userId))
    .orderBy(desc(expeditions.createdAt))
    .limit(50);

  return rows.map(formatExpeditionRow);
}

export async function getActiveMapExpeditions(
  db: DelosDatabase,
  realm: RealmId,
  now: Date = new Date()
) {
  // Lazily sync any users who have due expeditions touching this realm
  const dueUsers = await db
    .select({ userId: expeditions.userId })
    .from(expeditions)
    .where(
      and(
        or(
          eq(expeditions.originRealm, realm),
          eq(expeditions.targetRealm, realm)
        ),
        inArray(expeditions.status, ['OUTBOUND', 'RETURNING', 'RECALLED'])
      )
    );
  const uniqueUserIds = Array.from(new Set(dueUsers.map((r) => r.userId)));
  for (const uid of uniqueUserIds) {
    await syncUserExpeditions(uid, { db, now });
  }

  const activeRows = await db
    .select({
      id: expeditions.id,
      userId: expeditions.userId,
      originRealm: expeditions.originRealm,
      targetRealm: expeditions.targetRealm,
      pathJson: expeditions.pathJson,
      departedAt: expeditions.departedAt,
      arrivesAt: expeditions.arrivesAt,
      returnAt: expeditions.returnAt,
      status: expeditions.status,
      isNaval: expeditions.isNaval,
      missionType: expeditions.missionType,
    })
    .from(expeditions)
    .where(
      and(
        or(
          eq(expeditions.originRealm, realm),
          eq(expeditions.targetRealm, realm)
        ),
        inArray(expeditions.status, ['OUTBOUND', 'RETURNING', 'RECALLED'])
      )
    );

  // Never expose secret doctrine or exact army composition on public map feed
  return activeRows.map((row) => ({
    id: row.id,
    userId: row.userId,
    originRealm: row.originRealm,
    targetRealm: row.targetRealm,
    path: parseJsonObject<AxialPoint[]>(row.pathJson, []),
    departedAt: row.departedAt.toISOString(),
    arrivesAt: row.arrivesAt.toISOString(),
    returnAt: row.returnAt ? row.returnAt.toISOString() : null,
    status: row.status,
    isNaval: row.isNaval,
    missionType: row.missionType,
  }));
}

export async function getCombatReportsForUser(
  db: DelosDatabase,
  userId: string,
  limit = 40
) {
  const rows = await db
    .select()
    .from(combatReports)
    .where(
      or(
        eq(combatReports.attackerUserId, userId),
        eq(combatReports.defenderUserId, userId)
      )
    )
    .orderBy(desc(combatReports.createdAt))
    .limit(Math.min(100, Math.max(1, limit)));

  return rows.map(formatCombatReportRow);
}

export async function getCombatReportById(
  db: DelosDatabase,
  reportId: string,
  viewerUserId: string | null,
  shareToken?: string | null
) {
  const [row] = await db
    .select()
    .from(combatReports)
    .where(eq(combatReports.id, reportId))
    .limit(1);

  if (!row) {
    throw new MilitaryActionError(404, 'REPORT_NOT_FOUND', 'Report not found');
  }

  const isOwner =
    viewerUserId !== null &&
    (row.attackerUserId === viewerUserId || row.defenderUserId === viewerUserId);
  const hasValidToken =
    Boolean(shareToken) && shareToken === row.shareToken;

  if (!isOwner && !hasValidToken) {
    throw new MilitaryActionError(403, 'FORBIDDEN', 'Access denied');
  }

  return formatCombatReportRow(row);
}

function formatCombatReportRow(row: typeof combatReports.$inferSelect) {
  return {
    id: row.id,
    seed: row.seed,
    attackerUserId: row.attackerUserId,
    attackerPolisId: row.attackerPolisId,
    defenderUserId: row.defenderUserId,
    defenderPolisId: row.defenderPolisId,
    targetRealm: row.targetRealm,
    targetQ: row.targetQ,
    targetR: row.targetR,
    targetType: row.targetType,
    targetNameKey: row.targetNameKey,
    missionType: row.missionType,
    winner: row.winner,
    attackerDoctrine: row.attackerDoctrine,
    defenderDoctrine: row.defenderDoctrine,
    terrain: row.terrain,
    isNaval: row.isNaval,
    summary: parseJsonObject<Record<string, unknown>>(row.summaryJson, {}),
    shareToken: row.shareToken,
    embedTag: `[[report:${row.id}]]`,
    createdAt: row.createdAt.toISOString(),
  };
}
