import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  allianceDiplomacy,
  allianceMembers,
  buildings,
  combatReports,
  expeditions,
  polisDefenses,
  polises,
  polisUnits,
  sacGroups,
  serverConfig,
  unitQueues,
  users,
  worldPois,
  worldTerritories,
  worldTitans,
} from '@/db/schema';
import {
  canonicalAlliancePair,
  validateSacJoinEligibility,
} from './alliances';
import {
  computeMerchantConvoyDurationSeconds,
  evaluateAntiPushing,
  getUtcDayKey,
} from './market';
import {
  getSentTodayValue,
  recordTransferLedgerEntry,
} from './market-actions';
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
import {
  COLONIZATION_FOUNDING_COST,
  validateColonization,
} from './colonize';
import { computeInterceptPoint } from './intercept';
import { generateRealmGrid } from './map-generator';
import { collectModifiersForContext, evaluateModifiers } from './modifiers';
import { computeTransitPlan, type AxialPoint } from './pathfinding';
import {
  getRecentPvpAttacksCount24h,
  getUserPointsSnapshot,
} from './pvp-actions';
import {
  evaluateAntiBashing,
  evaluateNewbieProtection,
  evaluateNightTruce,
} from './pvp-rules';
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
  syncWorldTitans,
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

export type DispatchMissionType =
  | 'ATTACK_PVE'
  | 'EXPLORE_RUINS'
  | 'ATTACK_PVP'
  | 'RAID_PVP'
  | 'SPY'
  | 'COLONIZE'
  | 'DEPLOY'
  | 'INTERCEPT'
  | 'GARRISON'
  | 'CAPTURE_TERRITORY'
  | 'ATTACK_SAC'
  | 'DEFEND_SAC'
  | 'TRANSPORT'
  | 'ATTACK_TITAN';

export async function dispatchExpedition(
  db: DelosDatabase,
  userId: string,
  input: {
    originPolisId: string;
    missionType: DispatchMissionType;
    doctrine: DoctrineId;
    units: ArmyComposition;
    targetPoiId?: string;
    targetPolisId?: string;
    targetTerritoryId?: string;
    targetExpeditionId?: string;
    targetTitanId?: string;
    sacGroupId?: string;
    targetRealm?: RealmId;
    targetQ?: number;
    targetR?: number;
    cargo?: {
      wood?: number;
      stone?: number;
      grain?: number;
      gold?: number;
    };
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

    const [progression, ownedUnits] = await Promise.all([
      syncUserProgression(userId, { db: tx, now }),
      getPolisUnitsMap(tx, originPolis.id),
    ]);

    const activePowerIds = progression.activeDivinePowers
      .filter((p) => p.polisId === null || p.polisId === originPolis.id)
      .map((p) => p.powerId);

    const resolveTargetPolis = async () => {
      if (input.targetPolisId) {
        const [p] = await tx
          .select()
          .from(polises)
          .where(eq(polises.id, input.targetPolisId))
          .limit(1);
        return p ?? null;
      }
      if (
        input.targetRealm !== undefined &&
        input.targetQ !== undefined &&
        input.targetR !== undefined
      ) {
        const [p] = await tx
          .select()
          .from(polises)
          .where(
            and(
              eq(polises.realm, input.targetRealm),
              eq(polises.q, input.targetQ),
              eq(polises.r, input.targetR)
            )
          )
          .limit(1);
        return p ?? null;
      }
      return null;
    };

    const mission = input.missionType;
    let targetRealm: RealmId;
    let targetQ: number;
    let targetR: number;
    let targetType: 'poi' | 'polis' | 'territory' | 'hex' = 'poi';
    let targetId: string | null = null;
    let targetExpeditionId: string | null = null;
    let interceptHexJson: string | null = null;
    let sacGroupId: string | null = null;
    let defenderUserForFairPlay: typeof users.$inferSelect | null = null;
    let cargoToDeduct = { wood: 0, stone: 0, grain: 0, gold: 0 };
    let cargoToStore: ExpeditionCargo = {
      wood: 0,
      stone: 0,
      grain: 0,
      gold: 0,
      relics: 0,
      ambrosia: 0,
    };

    if (mission === 'ATTACK_PVE' || mission === 'EXPLORE_RUINS') {
      if (!input.targetPoiId) {
        throw new MilitaryActionError(
          400,
          'TARGET_REQUIRED',
          'targetPoiId is required for PvE expeditions'
        );
      }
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
      if (mission === 'EXPLORE_RUINS' && poi.type !== 'ANCIENT_RUINS') {
        throw new MilitaryActionError(
          400,
          'INVALID_TARGET',
          'EXPLORE_RUINS can only target ANCIENT_RUINS'
        );
      }
      if (
        mission === 'ATTACK_PVE' &&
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
      targetType = 'poi';
      targetId = poi.id;
    } else if (mission === 'ATTACK_PVP' || mission === 'RAID_PVP' || mission === 'SPY') {
      const targetPolis = await resolveTargetPolis();
      if (!targetPolis) {
        throw new MilitaryActionError(
          404,
          'TARGET_POLIS_NOT_FOUND',
          'Target polis not found'
        );
      }
      if (targetPolis.userId === userId) {
        throw new MilitaryActionError(
          400,
          'CANNOT_TARGET_SELF',
          'Cannot target your own polis with hostile missions'
        );
      }
      const [defUser] = await tx
        .select()
        .from(users)
        .where(eq(users.id, targetPolis.userId))
        .limit(1);
      if (!defUser) {
        throw new MilitaryActionError(404, 'DEFENDER_NOT_FOUND', 'Defender not found');
      }
      defenderUserForFairPlay = defUser;

      // Newbie protection check (PvP attacks, raids, and spying)
      const [atkPts, defPts] = await Promise.all([
        getUserPointsSnapshot(tx, userId),
        getUserPointsSnapshot(tx, defUser.id),
      ]);
      const newbieCheck = evaluateNewbieProtection(
        config,
        atkPts.total,
        defPts.total,
        defUser.newbieProtectionBrokenAt,
        defUser.createdAt
      );
      if (newbieCheck.protected) {
        throw new MilitaryActionError(
          403,
          'NEWBIE_PROTECTION_ACTIVE',
          'Target player is under newbie protection'
        );
      }

      if (mission === 'ATTACK_PVP' || mission === 'RAID_PVP') {
        const recentAttacks = await getRecentPvpAttacksCount24h(
          tx,
          userId,
          targetPolis.id,
          now
        );
        const bashCheck = evaluateAntiBashing(config, recentAttacks);
        if (bashCheck.blocked) {
          throw new MilitaryActionError(
            429,
            'ANTI_BASHING_LIMIT',
            `Anti-bashing limit reached (${bashCheck.recentAttacksCount24h}/${bashCheck.maxPerDay} attacks in 24h)`
          );
        }
      }

      targetRealm = targetPolis.realm;
      targetQ = targetPolis.q;
      targetR = targetPolis.r;
      targetType = 'polis';
      targetId = targetPolis.id;
    } else if (mission === 'DEPLOY') {
      const targetPolis = await resolveTargetPolis();
      if (!targetPolis || targetPolis.userId !== userId) {
        throw new MilitaryActionError(
          404,
          'TARGET_POLIS_NOT_FOUND',
          'DEPLOY must target one of your own polises'
        );
      }
      if (targetPolis.id === originPolis.id) {
        throw new MilitaryActionError(
          400,
          'SAME_POLIS',
          'Cannot deploy to the same origin polis'
        );
      }
      targetRealm = targetPolis.realm;
      targetQ = targetPolis.q;
      targetR = targetPolis.r;
      targetType = 'polis';
      targetId = targetPolis.id;
      cargoToDeduct = {
        wood: Math.max(0, Math.floor(input.cargo?.wood ?? 0)),
        stone: Math.max(0, Math.floor(input.cargo?.stone ?? 0)),
        grain: Math.max(0, Math.floor(input.cargo?.grain ?? 0)),
        gold: Math.max(0, Math.floor(input.cargo?.gold ?? 0)),
      };
      cargoToStore = { ...cargoToDeduct, relics: 0, ambrosia: 0 };
    } else if (mission === 'COLONIZE') {
      if (
        input.targetRealm === undefined ||
        input.targetQ === undefined ||
        input.targetR === undefined
      ) {
        throw new MilitaryActionError(
          400,
          'TARGET_REQUIRED',
          'targetRealm, targetQ, and targetR are required for COLONIZE'
        );
      }
      targetRealm = input.targetRealm;
      targetQ = input.targetQ;
      targetR = input.targetR;
      targetType = 'hex';
      targetId = null;

      const extraCargo = {
        wood: Math.max(0, Math.floor(input.cargo?.wood ?? 0)),
        stone: Math.max(0, Math.floor(input.cargo?.stone ?? 0)),
        grain: Math.max(0, Math.floor(input.cargo?.grain ?? 0)),
        gold: Math.max(0, Math.floor(input.cargo?.gold ?? 0)),
      };
      cargoToDeduct = {
        wood: COLONIZATION_FOUNDING_COST.wood + extraCargo.wood,
        stone: COLONIZATION_FOUNDING_COST.stone + extraCargo.stone,
        grain: COLONIZATION_FOUNDING_COST.grain + extraCargo.grain,
        gold: COLONIZATION_FOUNDING_COST.gold + extraCargo.gold,
      };
      cargoToStore = { ...cargoToDeduct, relics: 0, ambrosia: 0 };
    } else if (mission === 'TRANSPORT') {
      const targetPolis = await resolveTargetPolis();
      if (!targetPolis) {
        throw new MilitaryActionError(
          404,
          'TARGET_POLIS_NOT_FOUND',
          'Target polis not found'
        );
      }
      if (targetPolis.id === originPolis.id) {
        throw new MilitaryActionError(
          400,
          'SAME_POLIS',
          'Cannot transport to the same origin polis'
        );
      }

      const bLevels = await getBuildingLevels(tx, originPolis.id);
      if (parseEra(originPolis.era) < 2 || (bLevels.MARKET ?? 0) < 1) {
        throw new MilitaryActionError(
          400,
          'MARKET_BUILDING_REQUIRED',
          'Market level 1+ (Era II+) is required for TRANSPORT missions'
        );
      }

      const wood = Math.max(0, Math.floor(input.cargo?.wood ?? 0));
      const stone = Math.max(0, Math.floor(input.cargo?.stone ?? 0));
      const grain = Math.max(0, Math.floor(input.cargo?.grain ?? 0));
      const gold = Math.max(0, Math.floor(input.cargo?.gold ?? 0));
      const totalCargo = wood + stone + grain + gold;
      if (totalCargo <= 0) {
        throw new MilitaryActionError(
          400,
          'EMPTY_CARGO',
          'TRANSPORT must carry at least 1 resource'
        );
      }

      const isGiftToOtherPlayer = targetPolis.userId !== userId;
      const dayKey = getUtcDayKey(now);

      if (isGiftToOtherPlayer) {
        const [senderPts, receiverPts, sentToday] = await Promise.all([
          getUserPointsSnapshot(tx, userId),
          getUserPointsSnapshot(tx, targetPolis.userId),
          getSentTodayValue(tx, userId, targetPolis.userId, dayKey),
        ]);
        const pushCheck = evaluateAntiPushing({
          senderPoints: senderPts.total,
          receiverPoints: receiverPts.total,
          transferValue: totalCargo,
          sentTodayValue: sentToday,
          maxDailyGift: config.antiPushingMaxDailyGift,
        });
        if (!pushCheck.allowed) {
          throw new MilitaryActionError(
            403,
            'ANTI_PUSHING_LIMIT',
            `Transfer exceeds daily anti-pushing gift limit (${pushCheck.remainingDailyAllowance}/${pushCheck.maxDailyGift} remaining)`
          );
        }
      }

      const resUpdated = await tx
        .update(polises)
        .set({
          wood: sql`${polises.wood} - ${wood}`,
          stone: sql`${polises.stone} - ${stone}`,
          grain: sql`${polises.grain} - ${grain}`,
          gold: sql`${polises.gold} - ${gold}`,
        })
        .where(
          and(
            eq(polises.id, originPolis.id),
            gte(polises.wood, wood),
            gte(polises.stone, stone),
            gte(polises.grain, grain),
            gte(polises.gold, gold)
          )
        )
        .returning();
      if (resUpdated.length === 0) {
        throw new MilitaryActionError(
          409,
          'INSUFFICIENT_RESOURCES',
          'Insufficient resources for transport convoy'
        );
      }

      if (isGiftToOtherPlayer) {
        await recordTransferLedgerEntry(
          tx,
          userId,
          targetPolis.userId,
          dayKey,
          totalCargo,
          now
        );
      }

      const convoyTransit = computeMerchantConvoyDurationSeconds({
        originRealm: originPolis.realm,
        targetRealm: targetPolis.realm,
        origin: { q: originPolis.q, r: originPolis.r },
        target: { q: targetPolis.q, r: targetPolis.r },
        fleetSpeed: config.fleetSpeed,
      });
      const arrivesAt = new Date(now.getTime() + convoyTransit.durationSeconds * 1000);
      const returnAt = new Date(arrivesAt.getTime() + convoyTransit.durationSeconds * 1000);
      const [created] = await tx
        .insert(expeditions)
        .values({
          id: crypto.randomUUID(),
          userId,
          originPolisId: originPolis.id,
          originRealm: originPolis.realm,
          targetRealm: targetPolis.realm,
          targetQ: targetPolis.q,
          targetR: targetPolis.r,
          targetType: 'polis',
          targetId: targetPolis.id,
          missionType: 'TRANSPORT',
          doctrine,
          isNaval: convoyTransit.isCrossRealm,
          pathJson: JSON.stringify([
            { q: originPolis.q, r: originPolis.r },
            { q: targetPolis.q, r: targetPolis.r },
          ]),
          departedAt: now,
          arrivesAt,
          returnAt,
          unitsJson: '{}',
          cargoJson: JSON.stringify({ wood, stone, grain, gold, relics: 0, ambrosia: 0 }),
          grainSpent: 0,
          status: 'OUTBOUND',
          reportId: null,
          createdAt: now,
        })
        .returning();

      return {
        expedition: formatExpeditionRow(created),
        transit: {
          ok: true as const,
          path: [
            { q: originPolis.q, r: originPolis.r },
            { q: targetPolis.q, r: targetPolis.r },
          ],
          distance: convoyTransit.distance,
          isNaval: convoyTransit.isCrossRealm,
          crossedSea: convoyTransit.isCrossRealm,
          isCrossRealm: convoyTransit.isCrossRealm,
          durationSeconds: convoyTransit.durationSeconds,
          grainCost: 0,
        },
      };
    } else if (mission === 'GARRISON' || mission === 'CAPTURE_TERRITORY') {
      if (!input.targetTerritoryId) {
        throw new MilitaryActionError(
          400,
          'TARGET_REQUIRED',
          'targetTerritoryId is required for territory missions'
        );
      }
      const [territory] = await tx
        .select()
        .from(worldTerritories)
        .where(eq(worldTerritories.id, input.targetTerritoryId))
        .limit(1);
      if (!territory) {
        throw new MilitaryActionError(
          404,
          'TERRITORY_NOT_FOUND',
          'Target territory not found'
        );
      }

      if (mission === 'GARRISON') {
        const [membership] = await tx
          .select({ allianceId: allianceMembers.allianceId })
          .from(allianceMembers)
          .where(eq(allianceMembers.userId, userId))
          .limit(1);
        const isFriendly =
          territory.ownerUserId === userId ||
          (territory.ownerAllianceId !== null &&
            membership?.allianceId === territory.ownerAllianceId);
        if (!isFriendly) {
          throw new MilitaryActionError(
            403,
            'TERRITORY_NOT_OWNED',
            'You can only garrison territories owned by you or your alliance'
          );
        }
      }

      targetRealm = territory.realm;
      targetQ = territory.q;
      targetR = territory.r;
      targetType = 'territory';
      targetId = territory.id;
    } else if (mission === 'ATTACK_SAC' || mission === 'DEFEND_SAC') {
      if (!input.sacGroupId) {
        throw new MilitaryActionError(
          400,
          'SAC_GROUP_REQUIRED',
          'sacGroupId is required for SAC missions'
        );
      }
      const [group] = await tx
        .select()
        .from(sacGroups)
        .where(eq(sacGroups.id, input.sacGroupId))
        .limit(1);
      if (!group) {
        throw new MilitaryActionError(
          404,
          'SAC_GROUP_NOT_FOUND',
          'SAC group not found'
        );
      }
      if (group.missionType !== mission) {
        throw new MilitaryActionError(
          400,
          'SAC_MISSION_MISMATCH',
          `SAC group requires missionType ${group.missionType}`
        );
      }

      const [membership] = await tx
        .select({ allianceId: allianceMembers.allianceId })
        .from(allianceMembers)
        .where(eq(allianceMembers.userId, userId))
        .limit(1);
      const userAllianceId = membership?.allianceId ?? null;
      let diplomacyStatus: 'ALLY' | 'NAP' | 'WAR' | null = null;
      if (userAllianceId && userAllianceId !== group.allianceId) {
        const [aId, bId] = canonicalAlliancePair(userAllianceId, group.allianceId);
        const [dip] = await tx
          .select({ status: allianceDiplomacy.status })
          .from(allianceDiplomacy)
          .where(
            and(
              eq(allianceDiplomacy.allianceAId, aId),
              eq(allianceDiplomacy.allianceBId, bId)
            )
          )
          .limit(1);
        diplomacyStatus = dip?.status ?? null;
      }

      // Compute transit first so we can check SAC window arrival eligibility
      const sacTransitPreview = computeTransitPlan({
        seed: config.mapSeed,
        originRealm: originPolis.realm,
        targetRealm: group.targetRealm,
        origin: { q: originPolis.q, r: originPolis.r },
        target: { q: group.targetQ, r: group.targetR },
        fleetUnits: units,
        fleetSpeed: config.fleetSpeed,
        godId: owner?.god ?? 'ZEUS',
        minorGods: progression.minorGodIds,
        era: parseEra(originPolis.era),
        techLevels: progression.techLevels,
        devotionLevels: progression.devotionLevels,
        activeDivinePowers: activePowerIds,
      });
      if (!sacTransitPreview.ok) {
        throw new MilitaryActionError(
          400,
          sacTransitPreview.reason,
          `Cannot plot route: ${sacTransitPreview.reason}`
        );
      }
      const expectedArrivalAt = new Date(
        now.getTime() + sacTransitPreview.durationSeconds * 1000
      );
      const eligibility = validateSacJoinEligibility({
        userAllianceId,
        sacAllianceId: group.allianceId,
        diplomacyWithSacAlliance: diplomacyStatus,
        sacStatus: group.status,
        expectedArrivalAt,
        windowArrivesAt: group.windowArrivesAt,
      });
      if (!eligibility.ok) {
        throw new MilitaryActionError(
          eligibility.code === 'SAC_MEMBERSHIP_REQUIRED' ? 403 : 400,
          eligibility.code,
          eligibility.message
        );
      }

      sacGroupId = group.id;
      targetRealm = group.targetRealm;
      targetQ = group.targetQ;
      targetR = group.targetR;
      targetType = group.targetType;
      targetId = group.targetId;
    } else if (mission === 'INTERCEPT') {
      if (!input.targetExpeditionId) {
        throw new MilitaryActionError(
          400,
          'TARGET_REQUIRED',
          'targetExpeditionId is required for INTERCEPT'
        );
      }
      const [targetExp] = await tx
        .select()
        .from(expeditions)
        .where(eq(expeditions.id, input.targetExpeditionId))
        .limit(1);
      if (
        !targetExp ||
        targetExp.status === 'COMPLETED'
      ) {
        throw new MilitaryActionError(
          404,
          'TARGET_EXPEDITION_NOT_FOUND',
          'Active target expedition not found'
        );
      }
      if (targetExp.userId === userId) {
        throw new MilitaryActionError(
          400,
          'CANNOT_TARGET_SELF',
          'Cannot intercept your own expedition'
        );
      }
      if (targetExp.targetRealm !== originPolis.realm) {
        throw new MilitaryActionError(
          400,
          'INTERCEPT_CROSS_REALM_UNSUPPORTED',
          'Interceptor must launch from the same realm as the target expedition'
        );
      }

      const [defUser] = await tx
        .select()
        .from(users)
        .where(eq(users.id, targetExp.userId))
        .limit(1);
      if (defUser) {
        defenderUserForFairPlay = defUser;
        const [atkPts, defPts] = await Promise.all([
          getUserPointsSnapshot(tx, userId),
          getUserPointsSnapshot(tx, defUser.id),
        ]);
        const newbieCheck = evaluateNewbieProtection(
          config,
          atkPts.total,
          defPts.total,
          defUser.newbieProtectionBrokenAt,
          defUser.createdAt
        );
        if (newbieCheck.protected) {
          throw new MilitaryActionError(
            403,
            'NEWBIE_PROTECTION_ACTIVE',
            'Target player is under newbie protection'
          );
        }
      }

      const capacity = computeFleetCapacity(units);
      if (capacity.totalUnits <= 0) {
        throw new MilitaryActionError(
          400,
          'EMPTY_ARMY',
          'Expedition must include at least one unit'
        );
      }
      for (const [rawId, count] of Object.entries(units)) {
        const qty = Math.floor(count ?? 0);
        if (qty <= 0) continue;
        const owned = Math.floor(ownedUnits[rawId as UnitId] ?? 0);
        if (owned < qty) {
          throw new MilitaryActionError(
            400,
            'INSUFFICIENT_UNITS',
            `Not enough ${rawId} units (need ${qty}, have ${owned})`
          );
        }
      }

      const speedEval = evaluateModifiers({
        target: 'fleet_speed',
        base: Math.max(0.25, capacity.slowestSpeed),
        modifiers: [
          ...collectModifiersForContext({
            majorGod: owner?.god ?? 'ZEUS',
            minorGods: progression.minorGodIds,
            realm: originPolis.realm,
            era: parseEra(originPolis.era),
            techLevels: progression.techLevels,
            devotionLevels: progression.devotionLevels,
            activeDivinePowers: activePowerIds,
          }),
          {
            source: 'server_config',
            sourceId: 'server_fleet_speed',
            target: 'fleet_speed',
            operation: 'mul',
            value: Math.max(0.1, config.fleetSpeed),
          },
        ],
        clamp: { min: 0.1 },
      });

      const grid = generateRealmGrid(config.mapSeed, originPolis.realm);
      const targetPath = parseJsonObject<AxialPoint[]>(targetExp.pathJson, []);
      const interceptPlan = computeInterceptPoint(
        { q: originPolis.q, r: originPolis.r },
        {
          path: targetPath,
          departedAt: targetExp.departedAt,
          arrivesAt: targetExp.arrivesAt,
          returnAt: targetExp.returnAt,
          status: targetExp.status,
        },
        speedEval.final,
        grid,
        {
          now,
          isNaval: capacity.hasAnyNavalUnit,
        }
      );

      if (!interceptPlan) {
        throw new MilitaryActionError(
          409,
          'INTERCEPT_IMPOSSIBLE',
          'Fleet cannot reach any waypoint before the target completes its journey'
        );
      }

      const interceptIsNaval = capacity.hasAnyNavalUnit || targetExp.isNaval;
      const grainCost = Math.max(
        capacity.totalUnits > 0 && interceptPlan.distance > 0 ? 1 : 0,
        Math.ceil(
          Object.entries(units).reduce((acc, [rawId, qty]) => {
            const def = UNIT_REGISTRY[rawId as UnitId];
            return acc + (def ? def.travelGrainPerHex * (qty ?? 0) * interceptPlan.distance : 0);
          }, 0)
        )
      );

      if (originPolis.grain < grainCost) {
        throw new MilitaryActionError(
          400,
          'INSUFFICIENT_GRAIN',
          `Need ${grainCost} grain for travel fuel`
        );
      }

      if (grainCost > 0) {
        const grainUpdated = await tx
          .update(polises)
          .set({ grain: sql`${polises.grain} - ${grainCost}` })
          .where(
            and(eq(polises.id, originPolis.id), gte(polises.grain, grainCost))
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

      // Break attacker newbie protection atomically on initiating INTERCEPT
      await tx
        .update(users)
        .set({ newbieProtectionBrokenAt: now })
        .where(and(eq(users.id, userId), isNull(users.newbieProtectionBrokenAt)));

      targetRealm = originPolis.realm;
      targetQ = interceptPlan.hex.q;
      targetR = interceptPlan.hex.r;
      targetType = 'hex';
      targetExpeditionId = targetExp.id;
      interceptHexJson = JSON.stringify(interceptPlan.hex);

      const arrivesAt = interceptPlan.interceptAt;
      const returnAt = new Date(
        arrivesAt.getTime() + interceptPlan.travelDurationSeconds * 1000
      );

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
          targetType,
          targetId: null,
          targetExpeditionId,
          interceptHexJson,
          missionType: 'INTERCEPT',
          doctrine,
          isNaval: interceptIsNaval,
          pathJson: JSON.stringify(interceptPlan.path),
          departedAt: now,
          arrivesAt,
          returnAt,
          unitsJson: JSON.stringify(units),
          cargoJson: JSON.stringify({}),
          grainSpent: grainCost,
          status: 'OUTBOUND',
          reportId: null,
          createdAt: now,
        })
        .returning();

      return {
        expedition: formatExpeditionRow(created),
        transit: {
          ok: true as const,
          path: interceptPlan.path,
          distance: interceptPlan.distance,
          isNaval: interceptIsNaval,
          crossedSea: interceptIsNaval,
          isCrossRealm: false,
          durationSeconds: interceptPlan.travelDurationSeconds,
          grainCost,
        },
        interceptPlan,
      };
    } else if (mission === 'ATTACK_TITAN') {
      if (!input.targetTitanId) {
        throw new MilitaryActionError(
          400,
          'TARGET_REQUIRED',
          'targetTitanId is required for ATTACK_TITAN'
        );
      }
      await syncWorldTitans(tx, now);
      const [titan] = await tx
        .select()
        .from(worldTitans)
        .where(eq(worldTitans.id, input.targetTitanId))
        .limit(1);
      if (!titan) {
        throw new MilitaryActionError(
          404,
          'TITAN_NOT_FOUND',
          'World Titan not found'
        );
      }
      if (titan.status !== 'ACTIVE' || titan.currentHp <= 0) {
        throw new MilitaryActionError(
          409,
          'TITAN_NOT_ACTIVE',
          `World Titan is not active (status: ${titan.status})`
        );
      }
      targetRealm = titan.realm;
      targetQ = titan.q;
      targetR = titan.r;
      targetType = 'hex';
      targetId = titan.id;
    } else {
      throw new MilitaryActionError(
        400,
        'INVALID_MISSION',
        `Unsupported mission type: ${String(mission)}`
      );
    }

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

    if (mission === 'COLONIZE') {
      const originGrid = generateRealmGrid(config.mapSeed, originPolis.realm);
      const targetGrid =
        originPolis.realm === targetRealm
          ? originGrid
          : generateRealmGrid(config.mapSeed, targetRealm);
      const originTile = originGrid.find(
        (t) => t.q === originPolis.q && t.r === originPolis.r
      );
      const targetTile = targetGrid.find(
        (t) => t.q === targetQ && t.r === targetR
      );

      const [existingPolis, existingPoi, ownedPolises] = await Promise.all([
        tx
          .select({ id: polises.id })
          .from(polises)
          .where(
            and(
              eq(polises.realm, targetRealm),
              eq(polises.q, targetQ),
              eq(polises.r, targetR)
            )
          )
          .limit(1)
          .then((rows) => rows[0]),
        tx
          .select({ id: worldPois.id })
          .from(worldPois)
          .where(
            and(
              eq(worldPois.realm, targetRealm),
              eq(worldPois.q, targetQ),
              eq(worldPois.r, targetR)
            )
          )
          .limit(1)
          .then((rows) => rows[0]),
        tx
          .select({ id: polises.id })
          .from(polises)
          .where(eq(polises.userId, userId)),
      ]);

      const colCheck = validateColonization({
        basePolisCap: config.basePolisCap,
        maxPolisCap: config.maxPolisCap,
        ownedPolisCount: ownedPolises.length,
        originRealm: originPolis.realm,
        originTile: originTile ?? { islandId: '00' },
        targetRealm,
        targetTile: targetTile ?? null,
        isOccupied: Boolean(existingPolis || existingPoi),
        units,
        resources: {
          wood: originPolis.wood,
          stone: originPolis.stone,
          grain: originPolis.grain,
          gold: originPolis.gold,
        },
        techLevels: progression.techLevels,
        devotionLevels: progression.devotionLevels,
        isNavalPath: transit.isNaval,
        majorGod: owner?.god ?? 'ZEUS',
        minorGods: progression.minorGodIds,
        era: parseEra(originPolis.era),
      });

      if (!colCheck.ok) {
        throw new MilitaryActionError(
          colCheck.errorCode === 'HEX_OCCUPIED' || colCheck.errorCode === 'POLIS_CAP_REACHED'
            ? 409
            : 400,
          colCheck.errorCode,
          colCheck.errorMessage
        );
      }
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

    // Validate cargo against capacity and available resources
    const totalCargoSend =
      cargoToDeduct.wood +
      cargoToDeduct.stone +
      cargoToDeduct.grain +
      cargoToDeduct.gold;
    if (
      mission === 'DEPLOY' &&
      totalCargoSend > compositionCheck.capacity.totalCargoCapacity
    ) {
      throw new MilitaryActionError(
        400,
        'INSUFFICIENT_CARGO_CAPACITY',
        `Cargo (${totalCargoSend}) exceeds fleet capacity (${compositionCheck.capacity.totalCargoCapacity})`
      );
    }

    const totalGrainNeeded = transit.grainCost + cargoToDeduct.grain;
    if (
      originPolis.wood < cargoToDeduct.wood ||
      originPolis.stone < cargoToDeduct.stone ||
      originPolis.grain < totalGrainNeeded ||
      originPolis.gold < cargoToDeduct.gold
    ) {
      throw new MilitaryActionError(
        400,
        cargoToDeduct.wood === 0 && cargoToDeduct.stone === 0 && cargoToDeduct.gold === 0
          ? 'INSUFFICIENT_GRAIN'
          : 'INSUFFICIENT_RESOURCES',
        `Insufficient resources for expedition and travel fuel (need ${totalGrainNeeded} grain)`
      );
    }

    const arrivesAt = new Date(now.getTime() + transit.durationSeconds * 1000);
    const returnAt =
      mission === 'DEPLOY' ||
      mission === 'COLONIZE' ||
      mission === 'GARRISON' ||
      mission === 'DEFEND_SAC'
        ? arrivesAt
        : new Date(arrivesAt.getTime() + transit.durationSeconds * 1000);

    // Night truce STRICT_BLOCK check for PvP attacks & raids arriving at personal polises
    if (mission === 'ATTACK_PVP' || mission === 'RAID_PVP') {
      const truceCheck = evaluateNightTruce(config, arrivesAt, {
        isPersonalPolis: true,
      });
      if (truceCheck.blocked) {
        throw new MilitaryActionError(
          403,
          'NIGHT_TRUCE_BLOCKED',
          'PvP attacks cannot arrive during the Night Truce window'
        );
      }
    }

    // Atomically deduct grain fuel + cargo
    if (
      totalGrainNeeded > 0 ||
      cargoToDeduct.wood > 0 ||
      cargoToDeduct.stone > 0 ||
      cargoToDeduct.gold > 0
    ) {
      const resUpdated = await tx
        .update(polises)
        .set({
          wood: sql`${polises.wood} - ${cargoToDeduct.wood}`,
          stone: sql`${polises.stone} - ${cargoToDeduct.stone}`,
          grain: sql`${polises.grain} - ${totalGrainNeeded}`,
          gold: sql`${polises.gold} - ${cargoToDeduct.gold}`,
        })
        .where(
          and(
            eq(polises.id, originPolis.id),
            gte(polises.wood, cargoToDeduct.wood),
            gte(polises.stone, cargoToDeduct.stone),
            gte(polises.grain, totalGrainNeeded),
            gte(polises.gold, cargoToDeduct.gold)
          )
        )
        .returning();
      if (resUpdated.length === 0) {
        throw new MilitaryActionError(
          409,
          'INSUFFICIENT_RESOURCES',
          'Insufficient resources for expedition and travel fuel'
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

    // Break attacker's newbie protection permanently on initiating hostile PvP action
    if (
      defenderUserForFairPlay &&
      (mission === 'ATTACK_PVP' || mission === 'RAID_PVP' || mission === 'SPY')
    ) {
      await tx
        .update(users)
        .set({ newbieProtectionBrokenAt: now })
        .where(and(eq(users.id, userId), isNull(users.newbieProtectionBrokenAt)));
    }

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
        targetType,
        targetId,
        targetExpeditionId,
        interceptHexJson,
        sacGroupId,
        missionType: mission,
        doctrine,
        isNaval: transit.isNaval,
        pathJson: JSON.stringify(transit.path),
        departedAt: now,
        arrivesAt,
        returnAt,
        unitsJson: JSON.stringify(units),
        cargoJson: JSON.stringify(cargoToStore),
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
    targetExpeditionId: row.targetExpeditionId,
    sacGroupId: row.sacGroupId,
    interceptHex: row.interceptHexJson
      ? parseJsonObject<AxialPoint>(row.interceptHexJson, { q: row.targetQ, r: row.targetR })
      : null,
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
