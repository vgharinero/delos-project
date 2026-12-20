import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { ensureDatabaseReady, withTransaction, type DelosDatabase } from '@/db';
import {
  activeDivinePowers,
  buildingQueues,
  buildings,
  combatReports,
  divinePowerCooldowns,
  expeditions,
  polisDefenses,
  polises,
  polisUnits,
  researchQueues,
  serverConfig,
  unitQueues,
  userDevotions,
  userMinorGods,
  userTechs,
  users,
  worldPois,
  type BuildingType,
  type DevotionId,
  type DivinePowerId,
  type DoctrineId,
  type EraNumber,
  type GodType,
  type MinorGodId,
  type RealmType,
  type ResearchTrack,
  type TechId,
} from '@/db/schema';
import {
  buildShareableReport,
  generatePveGarrison,
  resolveCombat,
  resolvePveBonusRewards,
  resolveRuinsExploration,
} from './combat';
import { generateRealmGrid } from './map-generator';
import {
  computeArmyWorkersUsed,
  countTotalUnits,
  normalizeArmyComposition,
  type ArmyComposition,
} from './military';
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
  parseDefenseId,
  parseDevotionId,
  parseDivinePowerId,
  parseDoctrineId,
  parseTechId,
  parseUnitId,
  MinorGodIdSchema,
  POI_REGISTRY,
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
  relics: number;
  defensiveDoctrine: DoctrineId;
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
  unitQueueSummary: {
    activeCount: number;
    nextCompletesAt: string | null;
  };
  activeExpeditionsCount: number;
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

export type ExpeditionCargo = {
  wood: number;
  stone: number;
  grain: number;
  gold: number;
  relics: number;
  ambrosia: number;
};

function parseJsonObject<T>(raw: string, fallback: T): T {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

async function addUnitsToPolis(
  tx: DelosDatabase,
  polisId: string,
  units: ArmyComposition
): Promise<void> {
  for (const [rawId, rawCount] of Object.entries(units)) {
    const unitId = parseUnitId(rawId);
    const delta = Math.floor(rawCount ?? 0);
    if (!unitId || delta <= 0) continue;

    const [existing] = await tx
      .select()
      .from(polisUnits)
      .where(and(eq(polisUnits.polisId, polisId), eq(polisUnits.unitId, unitId)))
      .limit(1);

    if (existing) {
      await tx
        .update(polisUnits)
        .set({ count: existing.count + delta })
        .where(eq(polisUnits.id, existing.id));
    } else {
      await tx
        .insert(polisUnits)
        .values({
          id: crypto.randomUUID(),
          polisId,
          unitId,
          count: delta,
        })
        .onConflictDoUpdate({
          target: [polisUnits.polisId, polisUnits.unitId],
          set: { count: sql`${polisUnits.count} + ${delta}` },
        });
    }
  }
}

async function addDefensesToPolis(
  tx: DelosDatabase,
  polisId: string,
  defenseId: string,
  delta: number
): Promise<void> {
  const validId = parseDefenseId(defenseId);
  if (!validId || delta <= 0) return;

  const [existing] = await tx
    .select()
    .from(polisDefenses)
    .where(
      and(eq(polisDefenses.polisId, polisId), eq(polisDefenses.defenseId, validId))
    )
    .limit(1);

  if (existing) {
    await tx
      .update(polisDefenses)
      .set({ count: existing.count + delta })
      .where(eq(polisDefenses.id, existing.id));
  } else {
    await tx
      .insert(polisDefenses)
      .values({
        id: crypto.randomUUID(),
        polisId,
        defenseId: validId,
        count: delta,
      })
      .onConflictDoUpdate({
        target: [polisDefenses.polisId, polisDefenses.defenseId],
        set: { count: sql`${polisDefenses.count} + ${delta}` },
      });
  }
}

export async function syncRealmPoiRespawns(
  realm: RealmType,
  options?: { db?: DelosDatabase; now?: Date }
): Promise<void> {
  const db = options?.db ?? (await ensureDatabaseReady());
  const now = options?.now ?? new Date();

  await db
    .update(worldPois)
    .set({ respawnsAt: null })
    .where(
      and(
        eq(worldPois.realm, realm),
        isNotNull(worldPois.respawnsAt),
        lte(worldPois.respawnsAt, now)
      )
    );
}

export async function syncUnitQueues(
  polisId: string,
  options?: { db?: DelosDatabase; now?: Date }
): Promise<number> {
  const db = options?.db ?? (await ensureDatabaseReady());
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();

  const rows = await db
    .select()
    .from(unitQueues)
    .where(eq(unitQueues.polisId, polisId))
    .orderBy(asc(unitQueues.startedAt));

  let totalCredited = 0;

  for (const item of rows) {
    const startedMs = item.startedAt.getTime();
    const completesMs = item.completesAt.getTime();
    if (nowMs <= startedMs) continue;

    const unitMs = Math.max(1000, item.unitDurationSeconds * 1000);
    const expectedCompleted =
      nowMs >= completesMs
        ? item.quantity
        : Math.min(item.quantity, Math.floor((nowMs - startedMs) / unitMs));

    const delta = expectedCompleted - item.completedCount;
    if (delta <= 0) continue;

    await withTransaction(db, async (tx) => {
      if (expectedCompleted >= item.quantity) {
        const deleted = await tx
          .delete(unitQueues)
          .where(
            and(
              eq(unitQueues.id, item.id),
              eq(unitQueues.completedCount, item.completedCount)
            )
          )
          .returning();
        if (deleted.length === 0) return;
      } else {
        const updated = await tx
          .update(unitQueues)
          .set({ completedCount: expectedCompleted })
          .where(
            and(
              eq(unitQueues.id, item.id),
              eq(unitQueues.completedCount, item.completedCount)
            )
          )
          .returning();
        if (updated.length === 0) return;
      }

      if (item.queueKind === 'unit') {
        const unitId = parseUnitId(item.entityId);
        if (unitId) {
          await addUnitsToPolis(tx, polisId, { [unitId]: delta });
          totalCredited += delta;
        }
      } else if (item.queueKind === 'defense') {
        await addDefensesToPolis(tx, polisId, item.entityId, delta);
        totalCredited += delta;
      }
    });
  }

  return totalCredited;
}

export async function syncUserExpeditions(
  userId: string,
  options?: { db?: DelosDatabase; now?: Date }
): Promise<{ resolvedOutbound: number; completedReturns: number }> {
  const db = options?.db ?? (await ensureDatabaseReady());
  const now = options?.now ?? new Date();

  const [config] = await db
    .select()
    .from(serverConfig)
    .where(eq(serverConfig.id, 'default'))
    .limit(1);
  const mapSeed = config?.mapSeed ?? 'delos-default';

  let resolvedOutbound = 0;
  let completedReturns = 0;

  // Step A: Lazily resolve arrived OUTBOUND expeditions
  const dueOutbound = await db
    .select()
    .from(expeditions)
    .where(
      and(
        eq(expeditions.userId, userId),
        eq(expeditions.status, 'OUTBOUND'),
        lte(expeditions.arrivesAt, now)
      )
    )
    .orderBy(asc(expeditions.arrivesAt));

  for (const exp of dueOutbound) {
    const resolved = await withTransaction(db, async (tx) => {
      // Atomic claim prevents double payout across concurrent sync requests
      const claimed = await tx
        .update(expeditions)
        .set({ status: 'RETURNING' })
        .where(
          and(eq(expeditions.id, exp.id), eq(expeditions.status, 'OUTBOUND'))
        )
        .returning();

      if (claimed.length === 0) return false;

      const sentUnits = normalizeArmyComposition(
        parseJsonObject<ArmyComposition>(exp.unitsJson, {})
      );
      const outboundDurationMs = Math.max(
        1000,
        exp.arrivesAt.getTime() - exp.departedAt.getTime()
      );
      const returnAt = new Date(exp.arrivesAt.getTime() + outboundDurationMs);

      let survivingUnits: ArmyComposition = { ...sentUnits };
      let cargo: ExpeditionCargo = {
        wood: 0,
        stone: 0,
        grain: 0,
        gold: 0,
        relics: 0,
        ambrosia: 0,
      };
      let reportId: string | null = null;

      if (
        (exp.missionType === 'ATTACK_PVE' || exp.missionType === 'EXPLORE_RUINS') &&
        exp.targetType === 'poi' &&
        exp.targetId
      ) {
        const [poi] = await tx
          .select()
          .from(worldPois)
          .where(eq(worldPois.id, exp.targetId))
          .limit(1);

        const poiAvailable =
          poi &&
          (!poi.respawnsAt || poi.respawnsAt.getTime() <= exp.arrivesAt.getTime());

        if (poi && poiAvailable) {
          const [owner] = await tx
            .select()
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
          const [originPolis] = await tx
            .select()
            .from(polises)
            .where(eq(polises.id, exp.originPolisId))
            .limit(1);
          const [minorRows, techRows, devRows, powerRows] = await Promise.all([
            tx
              .select()
              .from(userMinorGods)
              .where(eq(userMinorGods.userId, userId)),
            tx.select().from(userTechs).where(eq(userTechs.userId, userId)),
            tx
              .select()
              .from(userDevotions)
              .where(eq(userDevotions.userId, userId)),
            tx
              .select()
              .from(activeDivinePowers)
              .where(
                and(
                  eq(activeDivinePowers.userId, userId),
                  gt(activeDivinePowers.expiresAt, exp.arrivesAt)
                )
              ),
          ]);

          const minorGods = minorRows
            .map((r) => parseMinorGodId(r.minorGodId))
            .filter((v): v is MinorGodId => v !== null);
          const techLevels: TechLevelMap = {};
          for (const r of techRows) {
            const id = parseTechId(r.techId);
            if (id && r.level > 0) techLevels[id] = r.level;
          }
          const devotionLevels: DevotionLevelMap = {};
          for (const r of devRows) {
            const id = parseDevotionId(r.devotionId);
            if (id && r.level > 0) devotionLevels[id] = r.level;
          }
          const activePowers = powerRows
            .filter(
              (r) => r.polisId === null || r.polisId === exp.originPolisId
            )
            .map((r) => parseDivinePowerId(r.powerId))
            .filter((v): v is DivinePowerId => v !== null);

          const modifierContext = {
            majorGod: owner?.god ?? 'ZEUS',
            minorGods,
            realm: originPolis?.realm ?? exp.originRealm,
            era: parseEraNumber(originPolis?.era ?? 1),
            techLevels,
            devotionLevels,
            activeDivinePowers: activePowers,
          };

          const grid = generateRealmGrid(mapSeed, exp.targetRealm);
          const tile = grid.find(
            (t) => t.q === exp.targetQ && t.r === exp.targetR
          );
          const terrain = tile?.terrain ?? 'PLAINS';
          const combatSeed = `${exp.id}:${exp.arrivesAt.toISOString()}`;
          const poiDef = POI_REGISTRY[poi.type];

          const newReportId = crypto.randomUUID();

          if (exp.missionType === 'EXPLORE_RUINS') {
            const ruinsRes = resolveRuinsExploration({
              poi,
              units: sentUnits,
              seed: combatSeed,
              modifierContext,
            });
            survivingUnits = ruinsRes.survivingUnits;
            cargo = { ...ruinsRes.rewards };

            const fakeCombat = resolveCombat({
              seed: combatSeed,
              terrain,
              isNaval: exp.isNaval,
              attacker: {
                units: sentUnits,
                doctrine: exp.doctrine,
                modifierContext,
              },
              defender: { units: {}, doctrine: 'PHALANX' },
            });
            const reportPayload = buildShareableReport(
              {
                ...fakeCombat,
                winner: ruinsRes.winner,
                attackerTotalLosses: ruinsRes.losses,
                attackerFinalUnits: ruinsRes.survivingUnits,
                loot: {
                  wood: ruinsRes.rewards.wood,
                  stone: ruinsRes.rewards.stone,
                  grain: ruinsRes.rewards.grain,
                  gold: ruinsRes.rewards.gold,
                  relics: ruinsRes.rewards.relics,
                  ambrosia: ruinsRes.rewards.ambrosia,
                  cargoCapacity: fakeCombat.loot.cargoCapacity,
                  totalLooted:
                    ruinsRes.rewards.wood +
                    ruinsRes.rewards.stone +
                    ruinsRes.rewards.grain +
                    ruinsRes.rewards.gold,
                },
              },
              {
                reportId: newReportId,
                tokenSeed: `${combatSeed}:share`,
                ruinsOutcome: ruinsRes.outcome,
              }
            );

            await tx.insert(combatReports).values({
              id: newReportId,
              seed: combatSeed,
              attackerUserId: userId,
              attackerPolisId: exp.originPolisId,
              defenderUserId: null,
              defenderPolisId: null,
              targetRealm: exp.targetRealm,
              targetQ: exp.targetQ,
              targetR: exp.targetR,
              targetType: exp.targetType,
              targetNameKey: poi.nameKey,
              missionType: exp.missionType,
              winner: ruinsRes.winner,
              attackerDoctrine: exp.doctrine,
              defenderDoctrine: 'PHALANX',
              terrain,
              isNaval: exp.isNaval,
              summaryJson: JSON.stringify(reportPayload.summary),
              shareToken: reportPayload.shareToken,
              createdAt: exp.arrivesAt,
            });
            reportId = newReportId;

            if (poiDef.respawnSeconds > 0) {
              await tx
                .update(worldPois)
                .set({
                  respawnsAt: new Date(
                    exp.arrivesAt.getTime() + poiDef.respawnSeconds * 1000
                  ),
                })
                .where(eq(worldPois.id, poi.id));
            }
          } else {
            const garrison = generatePveGarrison(poi, combatSeed);
            const combatRes = resolveCombat({
              seed: combatSeed,
              terrain,
              isNaval: exp.isNaval,
              attacker: {
                units: sentUnits,
                doctrine: exp.doctrine,
                modifierContext,
              },
              defender: {
                units: garrison.units,
                doctrine: garrison.doctrine,
                resources: {
                  wood: poi.rewardWood,
                  stone: poi.rewardStone,
                  grain: poi.rewardGrain,
                  gold: poi.rewardGold,
                },
              },
            });

            const bonus = resolvePveBonusRewards({
              poi,
              winner: combatRes.winner,
              modifierContext,
              seed: combatSeed,
            });
            combatRes.loot.relics = bonus.relics;
            combatRes.loot.ambrosia = bonus.ambrosia;

            survivingUnits = combatRes.attackerFinalUnits;
            cargo = {
              wood: combatRes.loot.wood,
              stone: combatRes.loot.stone,
              grain: combatRes.loot.grain,
              gold: combatRes.loot.gold,
              relics: combatRes.loot.relics,
              ambrosia: combatRes.loot.ambrosia,
            };

            const reportPayload = buildShareableReport(combatRes, {
              reportId: newReportId,
              tokenSeed: `${combatSeed}:share`,
            });

            await tx.insert(combatReports).values({
              id: newReportId,
              seed: combatSeed,
              attackerUserId: userId,
              attackerPolisId: exp.originPolisId,
              defenderUserId: null,
              defenderPolisId: null,
              targetRealm: exp.targetRealm,
              targetQ: exp.targetQ,
              targetR: exp.targetR,
              targetType: exp.targetType,
              targetNameKey: poi.nameKey,
              missionType: exp.missionType,
              winner: combatRes.winner,
              attackerDoctrine: exp.doctrine,
              defenderDoctrine: garrison.doctrine,
              terrain,
              isNaval: exp.isNaval,
              summaryJson: JSON.stringify(reportPayload.summary),
              shareToken: reportPayload.shareToken,
              createdAt: exp.arrivesAt,
            });
            reportId = newReportId;

            if (combatRes.winner === 'attacker' && poiDef.respawnSeconds > 0) {
              await tx
                .update(worldPois)
                .set({
                  respawnsAt: new Date(
                    exp.arrivesAt.getTime() + poiDef.respawnSeconds * 1000
                  ),
                })
                .where(eq(worldPois.id, poi.id));
            }
          }
        }
      }

      const hasSurvivors = countTotalUnits(survivingUnits) > 0;
      await tx
        .update(expeditions)
        .set({
          status: hasSurvivors ? 'RETURNING' : 'COMPLETED',
          unitsJson: JSON.stringify(survivingUnits),
          cargoJson: JSON.stringify(hasSurvivors ? cargo : {}),
          reportId,
          returnAt: hasSurvivors ? returnAt : exp.arrivesAt,
        })
        .where(eq(expeditions.id, exp.id));

      return true;
    });

    if (resolved) resolvedOutbound += 1;
  }

  // Step B: Lazily complete returned RETURNING / RECALLED expeditions
  const dueReturns = await db
    .select()
    .from(expeditions)
    .where(
      and(
        eq(expeditions.userId, userId),
        inArray(expeditions.status, ['RETURNING', 'RECALLED']),
        isNotNull(expeditions.returnAt),
        lte(expeditions.returnAt, now)
      )
    )
    .orderBy(asc(expeditions.returnAt));

  for (const exp of dueReturns) {
    const completed = await withTransaction(db, async (tx) => {
      // Atomic claim guarantees units and loot are NEVER double-credited
      const claimed = await tx
        .update(expeditions)
        .set({ status: 'COMPLETED' })
        .where(
          and(
            eq(expeditions.id, exp.id),
            inArray(expeditions.status, ['RETURNING', 'RECALLED'])
          )
        )
        .returning();

      if (claimed.length === 0) return false;

      const survivingUnits = normalizeArmyComposition(
        parseJsonObject<ArmyComposition>(exp.unitsJson, {})
      );
      await addUnitsToPolis(tx, exp.originPolisId, survivingUnits);

      const cargo = parseJsonObject<Partial<ExpeditionCargo>>(exp.cargoJson, {});
      const wood = Math.max(0, Math.floor(cargo.wood ?? 0));
      const stone = Math.max(0, Math.floor(cargo.stone ?? 0));
      const grain = Math.max(0, Math.floor(cargo.grain ?? 0));
      const gold = Math.max(0, Math.floor(cargo.gold ?? 0));
      const relics = Math.max(0, Math.floor(cargo.relics ?? 0));
      const ambrosia = Math.max(0, Math.floor(cargo.ambrosia ?? 0));

      if (wood > 0 || stone > 0 || grain > 0 || gold > 0) {
        const [originPolis] = await tx
          .select()
          .from(polises)
          .where(eq(polises.id, exp.originPolisId))
          .limit(1);

        if (originPolis) {
          const [owner] = await tx
            .select()
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
          const bRows = await tx
            .select()
            .from(buildings)
            .where(eq(buildings.polisId, originPolis.id));
          const bLevels: BuildingLevelMap = {};
          for (const b of bRows) {
            const bid = parseBuildingId(b.type);
            if (bid) bLevels[bid] = b.level;
          }
          const econ = computePolisEconomy(
            bLevels,
            owner?.god ?? 'ZEUS',
            { resourceSpeed: config?.resourceSpeed ?? 1 },
            originPolis.faith,
            { realm: originPolis.realm, era: parseEraNumber(originPolis.era) }
          );

          await tx
            .update(polises)
            .set({
              wood: Math.min(
                Math.max(originPolis.wood, econ.storageCapacity.wood),
                originPolis.wood + wood
              ),
              stone: Math.min(
                Math.max(originPolis.stone, econ.storageCapacity.stone),
                originPolis.stone + stone
              ),
              grain: Math.min(
                Math.max(originPolis.grain, econ.storageCapacity.grain),
                originPolis.grain + grain
              ),
              gold: Math.min(
                Math.max(originPolis.gold, econ.storageCapacity.gold),
                originPolis.gold + gold
              ),
            })
            .where(eq(polises.id, originPolis.id));
        }
      }

      if (relics > 0 || ambrosia > 0) {
        await tx
          .update(users)
          .set({
            relics: sql`${users.relics} + ${relics}`,
            ambrosia: sql`${users.ambrosia} + ${ambrosia}`,
          })
          .where(eq(users.id, userId));
      }

      return true;
    });

    if (completed) completedReturns += 1;
  }

  return { resolvedOutbound, completedReturns };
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

  // Lazily complete unit queues & arrived/returned expeditions before reading refreshed snapshot
  await syncUnitQueues(polis.id, { db, now });
  await syncUserExpeditions(polis.userId, { db, now });

  const [refreshedPolisRow, refreshedOwner, unitQueueRows, unitRows, activeExpRows] =
    await Promise.all([
      db
        .select()
        .from(polises)
        .where(eq(polises.id, polis.id))
        .limit(1)
        .then((rows) => rows[0] ?? polis),
      db
        .select()
        .from(users)
        .where(eq(users.id, polis.userId))
        .limit(1)
        .then((rows) => rows[0] ?? owner),
      db
        .select()
        .from(unitQueues)
        .where(eq(unitQueues.polisId, polis.id))
        .orderBy(asc(unitQueues.completesAt)),
      db.select().from(polisUnits).where(eq(polisUnits.polisId, polis.id)),
      db
        .select({ id: expeditions.id })
        .from(expeditions)
        .where(
          and(
            eq(expeditions.userId, polis.userId),
            inArray(expeditions.status, ['OUTBOUND', 'RETURNING', 'RECALLED'])
          )
        ),
    ]);

  const unitCounts: ArmyComposition = {};
  for (const row of unitRows) {
    const uid = parseUnitId(row.unitId);
    if (uid && row.count > 0) unitCounts[uid] = row.count;
  }
  const unitWorkersUsed = computeArmyWorkersUsed(unitCounts);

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
    unitWorkersUsed,
  });

  let cursorMs = polis.lastSyncedAt.getTime();
  let pool: ResourcePoolState = {
    wood: refreshedPolisRow.wood,
    woodFraction: refreshedPolisRow.woodFraction,
    stone: refreshedPolisRow.stone,
    stoneFraction: refreshedPolisRow.stoneFraction,
    grain: refreshedPolisRow.grain,
    grainFraction: refreshedPolisRow.grainFraction,
    gold: refreshedPolisRow.gold,
    goldFraction: refreshedPolisRow.goldFraction,
    faith: refreshedPolisRow.faith,
    faithFraction: refreshedPolisRow.faithFraction,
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
    ambrosia: refreshedOwner?.ambrosia ?? 50,
    relics: refreshedOwner?.relics ?? 0,
    defensiveDoctrine:
      parseDoctrineId(refreshedPolisRow.defensiveDoctrine) ?? 'PHALANX',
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
    unitQueueSummary: {
      activeCount: unitQueueRows.length,
      nextCompletesAt:
        unitQueueRows.length > 0
          ? unitQueueRows[0].completesAt.toISOString()
          : null,
    },
    activeExpeditionsCount: activeExpRows.length,
    serverSpeed: speedConfig,
  };
}
