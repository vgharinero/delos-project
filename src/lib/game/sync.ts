import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { ensureDatabaseReady, withTransaction, type DelosDatabase } from '@/db';
import {
  activeDivinePowers,
  allianceMembers,
  buildingQueues,
  buildings,
  combatReports,
  divinePowerCooldowns,
  espionageReports,
  expeditions,
  marketOffers,
  polisDefenses,
  polises,
  polisUnits,
  researchQueues,
  sacGroups,
  serverConfig,
  territoryGarrisons,
  titanContributions,
  unitQueues,
  userDevotions,
  userMinorGods,
  userTechs,
  users,
  worldPois,
  worldTerritories,
  worldTitans,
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
  type UnitId,
} from '@/db/schema';
import {
  computeShrineDefenseMultiplier,
  computeTerritoryModifiers,
  doesTerritoryBenefitUser,
  generateNeutralTerritoryGarrison,
  generateRealmTerritories,
} from './territories';
import { computePolisCap } from './colonize';
import {
  buildShareableReport,
  generatePveGarrison,
  resolveCombat,
  resolvePveBonusRewards,
  resolveRuinsExploration,
} from './combat';
import { resolveEspionage } from './espionage';
import { generateRealmGrid } from './map-generator';
import {
  computeArmyWorkersUsed,
  countTotalUnits,
  normalizeArmyComposition,
  type ArmyComposition,
  type DefenseComposition,
} from './military';
import type { AxialPoint } from './pathfinding';
import { evaluateNightTruce } from './pvp-rules';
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
  computeTitanAttack,
  TITAN_TEMPLATES,
} from './titans';
import { syncWorldTitans } from './titan-actions';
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

async function replacePolisUnits(
  tx: DelosDatabase,
  polisId: string,
  units: ArmyComposition
): Promise<void> {
  await tx.delete(polisUnits).where(eq(polisUnits.polisId, polisId));
  await addUnitsToPolis(tx, polisId, units);
}

async function replacePolisDefenses(
  tx: DelosDatabase,
  polisId: string,
  defenses: DefenseComposition
): Promise<void> {
  await tx.delete(polisDefenses).where(eq(polisDefenses.polisId, polisId));
  for (const [rawId, rawCount] of Object.entries(defenses)) {
    const qty = Math.floor(rawCount ?? 0);
    if (qty > 0) {
      await addDefensesToPolis(tx, polisId, rawId, qty);
    }
  }
}

async function addUnitsToTerritoryGarrison(
  tx: DelosDatabase,
  territoryId: string,
  userId: string,
  units: ArmyComposition
): Promise<void> {
  for (const [rawId, rawCount] of Object.entries(units)) {
    const unitId = parseUnitId(rawId);
    const delta = Math.floor(rawCount ?? 0);
    if (!unitId || delta <= 0) continue;

    await tx
      .insert(territoryGarrisons)
      .values({
        id: crypto.randomUUID(),
        territoryId,
        userId,
        unitId,
        count: delta,
      })
      .onConflictDoUpdate({
        target: [
          territoryGarrisons.territoryId,
          territoryGarrisons.userId,
          territoryGarrisons.unitId,
        ],
        set: { count: sql`${territoryGarrisons.count} + ${delta}` },
      });
  }
}

async function replaceTerritoryGarrison(
  tx: DelosDatabase,
  territoryId: string,
  newOwnerUserId: string,
  units: ArmyComposition
): Promise<void> {
  await tx
    .delete(territoryGarrisons)
    .where(eq(territoryGarrisons.territoryId, territoryId));
  await addUnitsToTerritoryGarrison(tx, territoryId, newOwnerUserId, units);
}

async function loadTerritoryGarrisonUnits(
  tx: DelosDatabase,
  territoryId: string
): Promise<ArmyComposition> {
  const rows = await tx
    .select()
    .from(territoryGarrisons)
    .where(eq(territoryGarrisons.territoryId, territoryId));
  const combined: ArmyComposition = {};
  for (const row of rows) {
    const uid = parseUnitId(row.unitId);
    if (uid && row.count > 0) {
      combined[uid] = (combined[uid] ?? 0) + row.count;
    }
  }
  return combined;
}

async function getUserAllianceId(
  tx: DelosDatabase,
  userId: string
): Promise<string | null> {
  const [membership] = await tx
    .select({ allianceId: allianceMembers.allianceId })
    .from(allianceMembers)
    .where(eq(allianceMembers.userId, userId))
    .limit(1);
  return membership?.allianceId ?? null;
}

async function loadUserTerritoryModifiers(
  tx: DelosDatabase,
  userId: string,
  devotionLevels: DevotionLevelMap
) {
  const allianceId = await getUserAllianceId(tx, userId);
  const ownedTerritories = allianceId
    ? await tx
        .select()
        .from(worldTerritories)
        .where(
          or(
            eq(worldTerritories.ownerUserId, userId),
            eq(worldTerritories.ownerAllianceId, allianceId)
          )
        )
    : await tx
        .select()
        .from(worldTerritories)
        .where(eq(worldTerritories.ownerUserId, userId));

  const benefiting = ownedTerritories.filter((t) =>
    doesTerritoryBenefitUser(t, userId, allianceId)
  );
  return computeTerritoryModifiers(benefiting, { devotionLevels });
}

function splitUnitsProportionally(
  totalSurvivors: ArmyComposition,
  participants: Array<{ id: string; sentUnits: ArmyComposition; totalSent: number }>
): Map<string, ArmyComposition> {
  const result = new Map<string, ArmyComposition>();
  for (const p of participants) {
    result.set(p.id, {});
  }
  if (participants.length === 0) return result;

  for (const [rawUnitId, rawSurvivingCount] of Object.entries(totalSurvivors)) {
    const unitId = rawUnitId as UnitId;
    const totalToDistribute = Math.max(0, Math.floor(rawSurvivingCount ?? 0));
    if (totalToDistribute <= 0) continue;

    const unitContributors = participants
      .map((p) => ({
        id: p.id,
        contributed: Math.max(0, Math.floor(p.sentUnits[unitId] ?? 0)),
      }))
      .filter((c) => c.contributed > 0);

    const totalContributed = unitContributors.reduce((acc, c) => acc + c.contributed, 0);
    if (totalContributed <= 0) continue;

    let assigned = 0;
    const shares = unitContributors.map((c) => {
      const exact = (totalToDistribute * c.contributed) / totalContributed;
      const whole = Math.min(c.contributed, Math.floor(exact));
      assigned += whole;
      return { id: c.id, contributed: c.contributed, whole, remainder: exact - whole };
    });

    let leftover = totalToDistribute - assigned;
    shares.sort((a, b) => b.remainder - a.remainder || b.contributed - a.contributed);
    for (const share of shares) {
      if (leftover <= 0) break;
      if (share.whole < share.contributed) {
        share.whole += 1;
        leftover -= 1;
      }
    }

    for (const share of shares) {
      if (share.whole > 0) {
        const bucket = result.get(share.id)!;
        bucket[unitId] = (bucket[unitId] ?? 0) + share.whole;
      }
    }
  }

  return result;
}

function splitCargoProportionally(
  totalCargo: ExpeditionCargo,
  participants: Array<{ id: string; totalSent: number }>
): Map<string, ExpeditionCargo> {
  const result = new Map<string, ExpeditionCargo>();
  for (const p of participants) {
    result.set(p.id, emptyCargo());
  }
  const grandTotal = participants.reduce((acc, p) => acc + Math.max(0, p.totalSent), 0);
  if (grandTotal <= 0 || participants.length === 0) return result;

  const keys: Array<keyof ExpeditionCargo> = [
    'wood',
    'stone',
    'grain',
    'gold',
    'relics',
    'ambrosia',
  ];

  for (const key of keys) {
    const amount = Math.max(0, Math.floor(totalCargo[key] ?? 0));
    if (amount <= 0) continue;

    let assigned = 0;
    const shares = participants.map((p) => {
      const exact = (amount * Math.max(0, p.totalSent)) / grandTotal;
      const whole = Math.floor(exact);
      assigned += whole;
      return { id: p.id, sent: p.totalSent, whole, remainder: exact - whole };
    });

    let leftover = amount - assigned;
    shares.sort((a, b) => b.remainder - a.remainder || b.sent - a.sent);
    for (const share of shares) {
      if (leftover <= 0) break;
      share.whole += 1;
      leftover -= 1;
    }

    for (const share of shares) {
      if (share.whole > 0) {
        result.get(share.id)![key] = share.whole;
      }
    }
  }

  return result;
}

function combineArmies(armies: ArmyComposition[]): ArmyComposition {
  const combined: ArmyComposition = {};
  for (const army of armies) {
    for (const [rawId, rawCount] of Object.entries(army)) {
      const uid = parseUnitId(rawId);
      const qty = Math.max(0, Math.floor(rawCount ?? 0));
      if (!uid || qty <= 0) continue;
      combined[uid] = (combined[uid] ?? 0) + qty;
    }
  }
  return combined;
}

async function loadModifierContextAtTime(
  tx: DelosDatabase,
  userId: string,
  polisId: string | null,
  realm: RealmType,
  era: EraNumber,
  atDate: Date
) {
  const [owner, minorRows, techRows, devRows, powerRows] = await Promise.all([
    tx
      .select({ god: users.god })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then((rows) => rows[0]),
    tx
      .select()
      .from(userMinorGods)
      .where(eq(userMinorGods.userId, userId)),
    tx.select().from(userTechs).where(eq(userTechs.userId, userId)),
    tx.select().from(userDevotions).where(eq(userDevotions.userId, userId)),
    tx
      .select()
      .from(activeDivinePowers)
      .where(
        and(
          eq(activeDivinePowers.userId, userId),
          gt(activeDivinePowers.expiresAt, atDate)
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
    .filter((r) => r.polisId === null || (polisId !== null && r.polisId === polisId))
    .map((r) => parseDivinePowerId(r.powerId))
    .filter((v): v is DivinePowerId => v !== null);

  const territoryMods = await loadUserTerritoryModifiers(tx, userId, devotionLevels);

  return {
    majorGod: owner?.god ?? 'ZEUS',
    minorGods,
    realm,
    era,
    techLevels,
    devotionLevels,
    activeDivinePowers: activePowers,
    extraModifiers: territoryMods,
  };
}

async function loadPolisCombatState(tx: DelosDatabase, polisId: string) {
  const [bRows, uRows, dRows] = await Promise.all([
    tx.select().from(buildings).where(eq(buildings.polisId, polisId)),
    tx.select().from(polisUnits).where(eq(polisUnits.polisId, polisId)),
    tx.select().from(polisDefenses).where(eq(polisDefenses.polisId, polisId)),
  ]);

  const bLevels: BuildingLevelMap = {};
  for (const b of bRows) {
    const bid = parseBuildingId(b.type);
    if (bid) bLevels[bid] = b.level;
  }

  const units: ArmyComposition = {};
  for (const u of uRows) {
    const uid = parseUnitId(u.unitId);
    if (uid && u.count > 0) units[uid] = u.count;
  }

  const defenses: DefenseComposition = {};
  for (const d of dRows) {
    const did = parseDefenseId(d.defenseId);
    if (did && d.count > 0) defenses[did] = d.count;
  }

  return { buildingLevels: bLevels, units, defenses };
}

function emptyCargo(): ExpeditionCargo {
  return { wood: 0, stone: 0, grain: 0, gold: 0, relics: 0, ambrosia: 0 };
}

function scaleCargoBySurvivors(
  cargo: Partial<ExpeditionCargo>,
  sentTotal: number,
  survivingTotal: number
): ExpeditionCargo {
  if (sentTotal <= 0 || survivingTotal <= 0) return emptyCargo();
  const ratio = Math.min(1, survivingTotal / sentTotal);
  return {
    wood: Math.floor(Math.max(0, cargo.wood ?? 0) * ratio),
    stone: Math.floor(Math.max(0, cargo.stone ?? 0) * ratio),
    grain: Math.floor(Math.max(0, cargo.grain ?? 0) * ratio),
    gold: Math.floor(Math.max(0, cargo.gold ?? 0) * ratio),
    relics: Math.floor(Math.max(0, cargo.relics ?? 0) * ratio),
    ambrosia: Math.floor(Math.max(0, cargo.ambrosia ?? 0) * ratio),
  };
}

export { syncWorldTitans };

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

/**
 * Lazily seeds deterministic SACRED_SHRINE (3–4) and REALM_BASTION (1) rows for a realm if missing.
 * Idempotent and safe under concurrent calls.
 */
export async function ensureRealmTerritoriesSeeded(
  realm: RealmType,
  options?: { db?: DelosDatabase; mapSeed?: string }
): Promise<void> {
  const db = options?.db ?? (await ensureDatabaseReady());

  const existing = await db
    .select({ id: worldTerritories.id })
    .from(worldTerritories)
    .where(eq(worldTerritories.realm, realm))
    .limit(1);

  if (existing.length > 0) return;

  let seed = options?.mapSeed;
  if (!seed) {
    const [config] = await db
      .select({ mapSeed: serverConfig.mapSeed })
      .from(serverConfig)
      .where(eq(serverConfig.id, 'default'))
      .limit(1);
    seed = config?.mapSeed ?? 'delos-default';
  }

  const seeded = generateRealmTerritories(seed, realm);
  if (seeded.length === 0) return;

  await db
    .insert(worldTerritories)
    .values(
      seeded.map((t) => ({
        id: t.id,
        realm: t.realm,
        q: t.q,
        r: t.r,
        type: t.type,
        nameKey: t.nameKey,
        ownerUserId: null,
        ownerAllianceId: null,
        defensiveDoctrine: 'PHALANX' as const,
        bonusJson: t.bonusJson,
        capturedAt: null,
      }))
    )
    .onConflictDoNothing();
}

/**
 * Lazily expires stale OPEN market offers and atomically refunds seller escrow.
 */
export async function expireStaleMarketOffers(
  db: DelosDatabase,
  now: Date = new Date()
): Promise<number> {
  const staleOffers = await db
    .select()
    .from(marketOffers)
    .where(
      and(eq(marketOffers.status, 'OPEN'), lte(marketOffers.expiresAt, now))
    );

  let expiredCount = 0;

  for (const offer of staleOffers) {
    const refunded = await withTransaction(db, async (tx) => {
      const claimed = await tx
        .update(marketOffers)
        .set({ status: 'EXPIRED' })
        .where(
          and(eq(marketOffers.id, offer.id), eq(marketOffers.status, 'OPEN'))
        )
        .returning();

      if (claimed.length === 0) return false;

      const amt = Math.max(0, Math.floor(offer.offerAmount));
      if (amt > 0) {
        if (offer.offerResource === 'wood') {
          await tx
            .update(polises)
            .set({ wood: sql`${polises.wood} + ${amt}` })
            .where(eq(polises.id, offer.sellerPolisId));
        } else if (offer.offerResource === 'stone') {
          await tx
            .update(polises)
            .set({ stone: sql`${polises.stone} + ${amt}` })
            .where(eq(polises.id, offer.sellerPolisId));
        } else if (offer.offerResource === 'grain') {
          await tx
            .update(polises)
            .set({ grain: sql`${polises.grain} + ${amt}` })
            .where(eq(polises.id, offer.sellerPolisId));
        } else if (offer.offerResource === 'gold') {
          await tx
            .update(polises)
            .set({ gold: sql`${polises.gold} + ${amt}` })
            .where(eq(polises.id, offer.sellerPolisId));
        }
      }

      return true;
    });

    if (refunded) expiredCount += 1;
  }

  return expiredCount;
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
  let touchedTitan = false;

  // Ensure titan lifecycle is fresh before resolving arriving ATTACK_TITAN strikes
  await syncWorldTitans(db, now);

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
    // Handle SAC joint attack groups first when ready
    if (exp.missionType === 'ATTACK_SAC' && exp.sacGroupId) {
      const [group] = await db
        .select()
        .from(sacGroups)
        .where(eq(sacGroups.id, exp.sacGroupId))
        .limit(1);

      if (!group || group.status !== 'OPEN') {
        continue;
      }

      const groupOutbound = await db
        .select()
        .from(expeditions)
        .where(
          and(
            eq(expeditions.sacGroupId, group.id),
            eq(expeditions.missionType, 'ATTACK_SAC'),
            eq(expeditions.status, 'OUTBOUND')
          )
        )
        .orderBy(asc(expeditions.arrivesAt));

      const allArrived =
        groupOutbound.length > 0 &&
        groupOutbound.every((e) => e.arrivesAt.getTime() <= now.getTime());
      const windowPassed = group.windowArrivesAt.getTime() <= now.getTime();

      if (!allArrived && !windowPassed) {
        continue;
      }

      // If attacking a personal polis, sync defender polis before the atomic tx
      if (group.targetType === 'polis' && group.targetId) {
        await syncPolisState(group.targetId, {
          db,
          now: group.windowArrivesAt,
          skipExpeditions: true,
        });
      }

      const resolvedSac = await withTransaction(db, async (tx) => {
        const claimedGroup = await tx
          .update(sacGroups)
          .set({ status: 'RESOLVED' })
          .where(and(eq(sacGroups.id, group.id), eq(sacGroups.status, 'OPEN')))
          .returning();
        if (claimedGroup.length === 0) return 0;

        const dueGroupExps = await tx
          .select()
          .from(expeditions)
          .where(
            and(
              eq(expeditions.sacGroupId, group.id),
              eq(expeditions.missionType, 'ATTACK_SAC'),
              eq(expeditions.status, 'OUTBOUND'),
              lte(expeditions.arrivesAt, now)
            )
          )
          .orderBy(asc(expeditions.arrivesAt));

        if (dueGroupExps.length === 0) return 0;

        const claimedIds: string[] = [];
        for (const memberExp of dueGroupExps) {
          const c = await tx
            .update(expeditions)
            .set({ status: 'RETURNING' })
            .where(
              and(
                eq(expeditions.id, memberExp.id),
                eq(expeditions.status, 'OUTBOUND')
              )
            )
            .returning();
          if (c.length > 0) claimedIds.push(memberExp.id);
        }

        const participating = dueGroupExps.filter((e) => claimedIds.includes(e.id));
        if (participating.length === 0) return 0;

        const participantEntries = participating.map((e) => {
          const sentUnits = normalizeArmyComposition(
            parseJsonObject<ArmyComposition>(e.unitsJson, {})
          );
          return {
            exp: e,
            id: e.id,
            sentUnits,
            totalSent: countTotalUnits(sentUnits),
          };
        });

        const combinedAttackers = combineArmies(
          participantEntries.map((p) => p.sentUnits)
        );
        const leadEntry = [...participantEntries].sort(
          (a, b) => b.totalSent - a.totalSent
        )[0];

        const [leadOriginPolis] = await tx
          .select()
          .from(polises)
          .where(eq(polises.id, leadEntry.exp.originPolisId))
          .limit(1);

        const atkModCtx = await loadModifierContextAtTime(
          tx,
          leadEntry.exp.userId,
          leadEntry.exp.originPolisId,
          leadOriginPolis?.realm ?? leadEntry.exp.originRealm,
          parseEraNumber(leadOriginPolis?.era ?? 1),
          group.windowArrivesAt
        );

        const grid = generateRealmGrid(mapSeed, group.targetRealm);
        const tile = grid.find(
          (t) => t.q === group.targetQ && t.r === group.targetR
        );
        const terrain = tile?.terrain ?? 'PLAINS';
        const isNaval = participating.some((e) => e.isNaval);
        const combatSeed = `sac:${group.id}:${group.windowArrivesAt.toISOString()}`;

        let defenderDoctrine: DoctrineId = 'PHALANX';
        let defenderUserId: string | null = null;
        let defenderPolisId: string | null = null;
        let targetNameKey = group.targetId;
        let winner: 'attacker' | 'defender' | 'draw' = 'defender';
        let combatRes: ReturnType<typeof resolveCombat> | null = null;
        let totalLoot = emptyCargo();

        if (group.targetType === 'territory') {
          const [territory] = await tx
            .select()
            .from(worldTerritories)
            .where(eq(worldTerritories.id, group.targetId))
            .limit(1);

          if (territory) {
            targetNameKey = territory.nameKey;
            defenderDoctrine = parseDoctrineId(territory.defensiveDoctrine) ?? 'PHALANX';
            defenderUserId = territory.ownerUserId;

            const isNeutral = !territory.ownerUserId && !territory.ownerAllianceId;
            const stationedUnits = await loadTerritoryGarrisonUnits(tx, territory.id);
            const defendingUnits = isNeutral
              ? combineArmies([
                  generateNeutralTerritoryGarrison(territory.type),
                  stationedUnits,
                ])
              : stationedUnits;

            let defModCtx = undefined;
            if (territory.ownerUserId) {
              const rawDefCtx = await loadModifierContextAtTime(
                tx,
                territory.ownerUserId,
                null,
                territory.realm,
                2,
                group.windowArrivesAt
              );
              const shrineDefMult = computeShrineDefenseMultiplier(
                rawDefCtx.devotionLevels
              );
              defModCtx = {
                ...rawDefCtx,
                extraModifiers: [
                  ...(rawDefCtx.extraModifiers ?? []),
                  ...(shrineDefMult > 1
                    ? [
                        {
                          source: 'shrine' as const,
                          sourceId: territory.id,
                          target: 'defensive_moral' as const,
                          operation: 'mul' as const,
                          value: shrineDefMult,
                        },
                      ]
                    : []),
                ],
              };
            }

            combatRes = resolveCombat({
              seed: combatSeed,
              terrain,
              isNaval,
              attacker: {
                units: combinedAttackers,
                doctrine: leadEntry.exp.doctrine,
                modifierContext: atkModCtx,
              },
              defender: {
                units: defendingUnits,
                doctrine: defenderDoctrine,
                modifierContext: defModCtx,
              },
            });
            winner = combatRes.winner;

            if (winner === 'attacker') {
              await tx
                .update(worldTerritories)
                .set({
                  ownerUserId: group.creatorUserId,
                  ownerAllianceId: group.allianceId,
                  capturedAt: now,
                })
                .where(eq(worldTerritories.id, territory.id));

              await replaceTerritoryGarrison(
                tx,
                territory.id,
                group.creatorUserId,
                combatRes.attackerFinalUnits
              );
            } else {
              if (!isNeutral && territory.ownerUserId) {
                await replaceTerritoryGarrison(
                  tx,
                  territory.id,
                  territory.ownerUserId,
                  combatRes.defenderFinalUnits
                );
              }
            }
          }
        } else if (group.targetType === 'polis') {
          const [defenderPolis] = await tx
            .select()
            .from(polises)
            .where(eq(polises.id, group.targetId))
            .limit(1);

          if (defenderPolis) {
            targetNameKey = defenderPolis.name;
            defenderUserId = defenderPolis.userId;
            defenderPolisId = defenderPolis.id;
            defenderDoctrine =
              parseDoctrineId(defenderPolis.defensiveDoctrine) ?? 'PHALANX';

            const [defModCtx, defState] = await Promise.all([
              loadModifierContextAtTime(
                tx,
                defenderPolis.userId,
                defenderPolis.id,
                defenderPolis.realm,
                parseEraNumber(defenderPolis.era),
                group.windowArrivesAt
              ),
              loadPolisCombatState(tx, defenderPolis.id),
            ]);

            const nightTruce = evaluateNightTruce(
              config ?? {
                nightTruceMode: 'OFF',
                nightTruceStartHour: 0,
                nightTruceEndHour: 7,
              },
              group.windowArrivesAt,
              { isPersonalPolis: true }
            );
            const defExtraMods = [
              ...(defModCtx.extraModifiers ?? []),
              ...(nightTruce.defenderBonusMultiplier > 1
                ? [
                    {
                      source: 'server_config' as const,
                      sourceId: 'night_truce_defense',
                      target: 'defensive_moral' as const,
                      operation: 'mul' as const,
                      value: nightTruce.defenderBonusMultiplier,
                    },
                  ]
                : []),
            ];

            const defEconomy = computePolisEconomy(
              defState.buildingLevels,
              defModCtx.majorGod,
              { resourceSpeed: config?.resourceSpeed ?? 1 },
              defenderPolis.faith,
              {
                realm: defenderPolis.realm,
                era: parseEraNumber(defenderPolis.era),
                minorGods: defModCtx.minorGods,
                techLevels: defModCtx.techLevels,
                devotionLevels: defModCtx.devotionLevels,
                activeDivinePowers: defModCtx.activeDivinePowers,
                extraModifiers: defModCtx.extraModifiers,
              }
            );

            combatRes = resolveCombat({
              seed: combatSeed,
              terrain,
              isNaval,
              attacker: {
                units: combinedAttackers,
                doctrine: leadEntry.exp.doctrine,
                modifierContext: atkModCtx,
              },
              defender: {
                units: defState.units,
                defenses: defState.defenses,
                doctrine: defenderDoctrine,
                wallLevel: defState.buildingLevels.WALL ?? 0,
                modifierContext: { ...defModCtx, extraModifiers: defExtraMods },
                resources: {
                  wood: defenderPolis.wood,
                  stone: defenderPolis.stone,
                  grain: defenderPolis.grain,
                  gold: defenderPolis.gold,
                },
                storageCapacity: defEconomy.storageCapacity.wood,
                protectedStorageRatio: defEconomy.protectedStorageRatio,
              },
            });
            winner = combatRes.winner;

            // Personal polises are ALWAYS unconquerable
            await replacePolisUnits(
              tx,
              defenderPolis.id,
              combatRes.defenderFinalUnits
            );
            await replacePolisDefenses(
              tx,
              defenderPolis.id,
              combatRes.defenderFinalDefenses
            );

            const lootWood = Math.min(defenderPolis.wood, Math.max(0, combatRes.loot.wood));
            const lootStone = Math.min(defenderPolis.stone, Math.max(0, combatRes.loot.stone));
            const lootGrain = Math.min(defenderPolis.grain, Math.max(0, combatRes.loot.grain));
            const lootGold = Math.min(defenderPolis.gold, Math.max(0, combatRes.loot.gold));

            if (lootWood > 0 || lootStone > 0 || lootGrain > 0 || lootGold > 0) {
              await tx
                .update(polises)
                .set({
                  wood: Math.max(0, defenderPolis.wood - lootWood),
                  stone: Math.max(0, defenderPolis.stone - lootStone),
                  grain: Math.max(0, defenderPolis.grain - lootGrain),
                  gold: Math.max(0, defenderPolis.gold - lootGold),
                })
                .where(eq(polises.id, defenderPolis.id));
            }

            totalLoot = {
              wood: lootWood,
              stone: lootStone,
              grain: lootGrain,
              gold: lootGold,
              relics: 0,
              ambrosia: 0,
            };
          }
        }

        const capturedTerritory = group.targetType === 'territory' && winner === 'attacker';
        const distributedSurvivors = combatRes
          ? splitUnitsProportionally(
              combatRes.attackerFinalUnits,
              participantEntries
            )
          : new Map<string, ArmyComposition>();
        const distributedLoot = splitCargoProportionally(totalLoot, participantEntries);

        for (const p of participantEntries) {
          const newReportId = crypto.randomUUID();
          if (combatRes) {
            const reportPayload = buildShareableReport(combatRes, {
              reportId: newReportId,
              tokenSeed: `${combatSeed}:${p.id}:share`,
            });
            await tx.insert(combatReports).values({
              id: newReportId,
              seed: combatSeed,
              attackerUserId: p.exp.userId,
              attackerPolisId: p.exp.originPolisId,
              defenderUserId,
              defenderPolisId,
              targetRealm: group.targetRealm,
              targetQ: group.targetQ,
              targetR: group.targetR,
              targetType: group.targetType,
              targetNameKey,
              missionType: 'ATTACK_SAC',
              winner,
              attackerDoctrine: p.exp.doctrine,
              defenderDoctrine,
              terrain,
              isNaval,
              summaryJson: JSON.stringify({
                ...reportPayload.summary,
                sacGroupId: group.id,
                participantCount: participantEntries.length,
                capturedTerritory,
              }),
              shareToken: reportPayload.shareToken,
              createdAt: now,
            });
          }

          if (capturedTerritory) {
            // Surviving units are now garrisoned in the captured territory
            await tx
              .update(expeditions)
              .set({
                status: 'COMPLETED',
                unitsJson: JSON.stringify({}),
                cargoJson: JSON.stringify({}),
                reportId: combatRes ? newReportId : null,
                returnAt: now,
              })
              .where(eq(expeditions.id, p.id));
          } else {
            const surv = distributedSurvivors.get(p.id) ?? {};
            const hasSurv = countTotalUnits(surv) > 0;
            const pLoot = distributedLoot.get(p.id) ?? emptyCargo();
            const outboundMs = Math.max(
              1000,
              p.exp.arrivesAt.getTime() - p.exp.departedAt.getTime()
            );
            const retAt = new Date(p.exp.arrivesAt.getTime() + outboundMs);

            await tx
              .update(expeditions)
              .set({
                status: hasSurv ? 'RETURNING' : 'COMPLETED',
                unitsJson: JSON.stringify(surv),
                cargoJson: JSON.stringify(hasSurv ? pLoot : {}),
                reportId: combatRes ? newReportId : null,
                returnAt: hasSurv ? retAt : p.exp.arrivesAt,
              })
              .where(eq(expeditions.id, p.id));
          }
        }

        return participantEntries.length;
      });

      resolvedOutbound += resolvedSac;
      continue;
    }

    // Sync defender polis resources & queues BEFORE entering the atomic PvP/SPY transaction
    if (
      (exp.missionType === 'ATTACK_PVP' ||
        exp.missionType === 'RAID_PVP' ||
        exp.missionType === 'SPY' ||
        exp.missionType === 'TRADE' ||
        exp.missionType === 'TRANSPORT') &&
      exp.targetType === 'polis' &&
      exp.targetId
    ) {
      await syncPolisState(exp.targetId, {
        db,
        now: exp.arrivesAt,
        skipExpeditions: true,
      });
    }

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
      const sentCargo = parseJsonObject<Partial<ExpeditionCargo>>(exp.cargoJson, {});
      const outboundDurationMs = Math.max(
        1000,
        exp.arrivesAt.getTime() - exp.departedAt.getTime()
      );
      const returnAt = new Date(exp.arrivesAt.getTime() + outboundDurationMs);

      let survivingUnits: ArmyComposition = { ...sentUnits };
      let cargo: ExpeditionCargo = emptyCargo();
      let reportId: string | null = null;
      let completeImmediately = false;
      let forceReturnWithoutUnits = false;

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
      } else if (
        (exp.missionType === 'ATTACK_PVP' || exp.missionType === 'RAID_PVP') &&
        exp.targetType === 'polis' &&
        exp.targetId
      ) {
        const [defenderPolis] = await tx
          .select()
          .from(polises)
          .where(eq(polises.id, exp.targetId))
          .limit(1);

        if (defenderPolis && defenderPolis.userId !== userId) {
          const [originPolis] = await tx
            .select()
            .from(polises)
            .where(eq(polises.id, exp.originPolisId))
            .limit(1);

          const [atkModCtx, defModCtx, defState] = await Promise.all([
            loadModifierContextAtTime(
              tx,
              userId,
              exp.originPolisId,
              originPolis?.realm ?? exp.originRealm,
              parseEraNumber(originPolis?.era ?? 1),
              exp.arrivesAt
            ),
            loadModifierContextAtTime(
              tx,
              defenderPolis.userId,
              defenderPolis.id,
              defenderPolis.realm,
              parseEraNumber(defenderPolis.era),
              exp.arrivesAt
            ),
            loadPolisCombatState(tx, defenderPolis.id),
          ]);

          const nightTruce = evaluateNightTruce(
            config ?? { nightTruceMode: 'OFF', nightTruceStartHour: 0, nightTruceEndHour: 7 },
            exp.arrivesAt,
            { isPersonalPolis: true }
          );

          const defExtraMods =
            nightTruce.defenderBonusMultiplier > 1
              ? [
                  {
                    source: 'server_config' as const,
                    sourceId: 'night_truce_defense',
                    target: 'defensive_moral' as const,
                    operation: 'mul' as const,
                    value: nightTruce.defenderBonusMultiplier,
                  },
                ]
              : [];

          const defEconomy = computePolisEconomy(
            defState.buildingLevels,
            defModCtx.majorGod,
            { resourceSpeed: config?.resourceSpeed ?? 1 },
            defenderPolis.faith,
            {
              realm: defenderPolis.realm,
              era: parseEraNumber(defenderPolis.era),
              minorGods: defModCtx.minorGods,
              techLevels: defModCtx.techLevels,
              devotionLevels: defModCtx.devotionLevels,
              activeDivinePowers: defModCtx.activeDivinePowers,
            }
          );

          const grid = generateRealmGrid(mapSeed, exp.targetRealm);
          const tile = grid.find(
            (t) => t.q === exp.targetQ && t.r === exp.targetR
          );
          const terrain = tile?.terrain ?? 'PLAINS';
          const combatSeed = `${exp.id}:${exp.arrivesAt.toISOString()}`;
          const defenderDoctrine =
            parseDoctrineId(defenderPolis.defensiveDoctrine) ?? 'PHALANX';

          const combatRes = resolveCombat({
            seed: combatSeed,
            terrain,
            isNaval: exp.isNaval,
            attacker: {
              units: sentUnits,
              doctrine: exp.doctrine,
              modifierContext: atkModCtx,
            },
            defender: {
              units: defState.units,
              defenses: defState.defenses,
              doctrine: defenderDoctrine,
              wallLevel: defState.buildingLevels.WALL ?? 0,
              modifierContext: {
                ...defModCtx,
                extraModifiers: defExtraMods,
              },
              resources: {
                wood: defenderPolis.wood,
                stone: defenderPolis.stone,
                grain: defenderPolis.grain,
                gold: defenderPolis.gold,
              },
              storageCapacity: defEconomy.storageCapacity.wood,
              protectedStorageRatio: defEconomy.protectedStorageRatio,
            },
          });

          // Personal polises are 100% unconquerable — only units, defenses & unprotected loot change
          await replacePolisUnits(
            tx,
            defenderPolis.id,
            combatRes.defenderFinalUnits
          );
          await replacePolisDefenses(
            tx,
            defenderPolis.id,
            combatRes.defenderFinalDefenses
          );

          const lootWood = Math.min(defenderPolis.wood, Math.max(0, combatRes.loot.wood));
          const lootStone = Math.min(defenderPolis.stone, Math.max(0, combatRes.loot.stone));
          const lootGrain = Math.min(defenderPolis.grain, Math.max(0, combatRes.loot.grain));
          const lootGold = Math.min(defenderPolis.gold, Math.max(0, combatRes.loot.gold));

          if (lootWood > 0 || lootStone > 0 || lootGrain > 0 || lootGold > 0) {
            await tx
              .update(polises)
              .set({
                wood: Math.max(0, defenderPolis.wood - lootWood),
                stone: Math.max(0, defenderPolis.stone - lootStone),
                grain: Math.max(0, defenderPolis.grain - lootGrain),
                gold: Math.max(0, defenderPolis.gold - lootGold),
              })
              .where(eq(polises.id, defenderPolis.id));
          }

          survivingUnits = combatRes.attackerFinalUnits;
          cargo = {
            wood: lootWood,
            stone: lootStone,
            grain: lootGrain,
            gold: lootGold,
            relics: 0,
            ambrosia: 0,
          };

          const newReportId = crypto.randomUUID();
          const reportPayload = buildShareableReport(combatRes, {
            reportId: newReportId,
            tokenSeed: `${combatSeed}:share`,
          });

          await tx.insert(combatReports).values({
            id: newReportId,
            seed: combatSeed,
            attackerUserId: userId,
            attackerPolisId: exp.originPolisId,
            defenderUserId: defenderPolis.userId,
            defenderPolisId: defenderPolis.id,
            targetRealm: exp.targetRealm,
            targetQ: exp.targetQ,
            targetR: exp.targetR,
            targetType: 'polis',
            targetNameKey: defenderPolis.name,
            missionType: exp.missionType,
            winner: combatRes.winner,
            attackerDoctrine: exp.doctrine,
            defenderDoctrine,
            terrain,
            isNaval: exp.isNaval,
            summaryJson: JSON.stringify({
              ...reportPayload.summary,
              nightTruceActive: nightTruce.active,
              nightTruceMode: nightTruce.mode,
              defenderBonusMultiplier: nightTruce.defenderBonusMultiplier,
            }),
            shareToken: reportPayload.shareToken,
            createdAt: exp.arrivesAt,
          });
          reportId = newReportId;
        }
      } else if (
        exp.missionType === 'SPY' &&
        exp.targetType === 'polis' &&
        exp.targetId
      ) {
        const [defenderPolis] = await tx
          .select()
          .from(polises)
          .where(eq(polises.id, exp.targetId))
          .limit(1);

        if (defenderPolis && defenderPolis.userId !== userId) {
          const [originPolis] = await tx
            .select()
            .from(polises)
            .where(eq(polises.id, exp.originPolisId))
            .limit(1);

          const [atkModCtx, defModCtx, defState] = await Promise.all([
            loadModifierContextAtTime(
              tx,
              userId,
              exp.originPolisId,
              originPolis?.realm ?? exp.originRealm,
              parseEraNumber(originPolis?.era ?? 1),
              exp.arrivesAt
            ),
            loadModifierContextAtTime(
              tx,
              defenderPolis.userId,
              defenderPolis.id,
              defenderPolis.realm,
              parseEraNumber(defenderPolis.era),
              exp.arrivesAt
            ),
            loadPolisCombatState(tx, defenderPolis.id),
          ]);

          const espRes = resolveEspionage({
            seed: `${exp.id}:${exp.arrivesAt.toISOString()}`,
            attackerUnits: sentUnits,
            attackerModifierContext: atkModCtx,
            defenderUnits: defState.units,
            defenderDefenses: defState.defenses,
            defenderModifierContext: defModCtx,
            defenderSnapshot: {
              resources: {
                wood: defenderPolis.wood,
                stone: defenderPolis.stone,
                grain: defenderPolis.grain,
                gold: defenderPolis.gold,
                faith: defenderPolis.faith,
              },
              units: defState.units,
              defenses: defState.defenses,
              buildings: defState.buildingLevels,
              techs: defModCtx.techLevels,
              defensiveDoctrine:
                parseDoctrineId(defenderPolis.defensiveDoctrine) ?? 'PHALANX',
            },
          });

          survivingUnits = espRes.survivingUnits;
          const espReportId = crypto.randomUUID();

          await tx.insert(espionageReports).values({
            id: espReportId,
            attackerUserId: userId,
            attackerPolisId: exp.originPolisId,
            defenderUserId: espRes.detected ? defenderPolis.userId : null,
            defenderPolisId: defenderPolis.id,
            targetRealm: exp.targetRealm,
            targetQ: exp.targetQ,
            targetR: exp.targetR,
            success: espRes.success,
            intelTier: espRes.intelTier,
            doctrineRevealed: espRes.doctrineRevealed,
            payloadJson: JSON.stringify(espRes.payload),
            scoutsLost: espRes.scoutsLost,
            shareToken: espRes.shareToken,
            createdAt: exp.arrivesAt,
          });
          reportId = espReportId;
        }
      } else if (
        exp.missionType === 'DEPLOY' &&
        exp.targetType === 'polis' &&
        exp.targetId
      ) {
        const [destPolis] = await tx
          .select()
          .from(polises)
          .where(and(eq(polises.id, exp.targetId), eq(polises.userId, userId)))
          .limit(1);

        if (destPolis) {
          await addUnitsToPolis(tx, destPolis.id, sentUnits);
          const wood = Math.max(0, Math.floor(sentCargo.wood ?? 0));
          const stone = Math.max(0, Math.floor(sentCargo.stone ?? 0));
          const grain = Math.max(0, Math.floor(sentCargo.grain ?? 0));
          const gold = Math.max(0, Math.floor(sentCargo.gold ?? 0));

          if (wood > 0 || stone > 0 || grain > 0 || gold > 0) {
            const [owner] = await tx
              .select({ god: users.god })
              .from(users)
              .where(eq(users.id, userId))
              .limit(1);
            const bRows = await tx
              .select()
              .from(buildings)
              .where(eq(buildings.polisId, destPolis.id));
            const bLevels: BuildingLevelMap = {};
            for (const b of bRows) {
              const bid = parseBuildingId(b.type);
              if (bid) bLevels[bid] = b.level;
            }
            const destEcon = computePolisEconomy(
              bLevels,
              owner?.god ?? 'ZEUS',
              { resourceSpeed: config?.resourceSpeed ?? 1 },
              destPolis.faith,
              { realm: destPolis.realm, era: parseEraNumber(destPolis.era) }
            );
            await tx
              .update(polises)
              .set({
                wood: Math.min(
                  Math.max(destPolis.wood, destEcon.storageCapacity.wood),
                  destPolis.wood + wood
                ),
                stone: Math.min(
                  Math.max(destPolis.stone, destEcon.storageCapacity.stone),
                  destPolis.stone + stone
                ),
                grain: Math.min(
                  Math.max(destPolis.grain, destEcon.storageCapacity.grain),
                  destPolis.grain + grain
                ),
                gold: Math.min(
                  Math.max(destPolis.gold, destEcon.storageCapacity.gold),
                  destPolis.gold + gold
                ),
              })
              .where(eq(polises.id, destPolis.id));
          }
          completeImmediately = true;
        } else {
          // Bounce safely with cargo intact
          cargo = {
            wood: Math.max(0, Math.floor(sentCargo.wood ?? 0)),
            stone: Math.max(0, Math.floor(sentCargo.stone ?? 0)),
            grain: Math.max(0, Math.floor(sentCargo.grain ?? 0)),
            gold: Math.max(0, Math.floor(sentCargo.gold ?? 0)),
            relics: 0,
            ambrosia: 0,
          };
        }
      } else if (exp.missionType === 'COLONIZE') {
        const [existingPolis, existingPoi, ownedPolises, atkModCtx] =
          await Promise.all([
            tx
              .select({ id: polises.id })
              .from(polises)
              .where(
                and(
                  eq(polises.realm, exp.targetRealm),
                  eq(polises.q, exp.targetQ),
                  eq(polises.r, exp.targetR)
                )
              )
              .limit(1)
              .then((rows) => rows[0]),
            tx
              .select({ id: worldPois.id })
              .from(worldPois)
              .where(
                and(
                  eq(worldPois.realm, exp.targetRealm),
                  eq(worldPois.q, exp.targetQ),
                  eq(worldPois.r, exp.targetR)
                )
              )
              .limit(1)
              .then((rows) => rows[0]),
            tx
              .select({ id: polises.id, era: polises.era })
              .from(polises)
              .where(eq(polises.userId, userId)),
            loadModifierContextAtTime(
              tx,
              userId,
              exp.originPolisId,
              exp.originRealm,
              1,
              exp.arrivesAt
            ),
          ]);

        const polisCap = computePolisCap({
          basePolisCap: config?.basePolisCap ?? 2,
          maxPolisCap: config?.maxPolisCap ?? 8,
          techLevels: atkModCtx.techLevels,
          majorGod: atkModCtx.majorGod,
          minorGods: atkModCtx.minorGods,
          realm: exp.originRealm,
        });

        const grid = generateRealmGrid(mapSeed, exp.targetRealm);
        const targetTile = grid.find(
          (t) => t.q === exp.targetQ && t.r === exp.targetR
        );
        const canFound =
          !existingPolis &&
          !existingPoi &&
          Boolean(targetTile?.buildable) &&
          ownedPolises.length < polisCap;

        if (canFound) {
          const newPolisId = crypto.randomUUID();
          const colonyIndex = ownedPolises.length + 1;
          await tx.insert(polises).values({
            id: newPolisId,
            userId,
            name: `Colony ${colonyIndex}`,
            isCapital: false,
            realm: exp.targetRealm,
            era: 1,
            defensiveDoctrine: 'PHALANX',
            q: exp.targetQ,
            r: exp.targetR,
            wood: Math.max(0, Math.floor(sentCargo.wood ?? 0)),
            stone: Math.max(0, Math.floor(sentCargo.stone ?? 0)),
            grain: Math.max(0, Math.floor(sentCargo.grain ?? 0)),
            gold: Math.max(0, Math.floor(sentCargo.gold ?? 0)),
            faith: 10,
            lastSyncedAt: exp.arrivesAt,
            createdAt: exp.arrivesAt,
          });

          const starterLevels: Record<string, number> = {
            AGORA: 1,
            WAREHOUSE: 1,
            HOUSING: 1,
          };
          await tx.insert(buildings).values(
            ALL_BUILDINGS.map((def) => ({
              id: `${newPolisId}:${def.id}`,
              polisId: newPolisId,
              type: def.id,
              level: starterLevels[def.id] ?? 0,
            }))
          );

          // Consume 1 COLONY_SHIP if naval colonization
          const stationedUnits: ArmyComposition = { ...sentUnits };
          if ((stationedUnits.COLONY_SHIP ?? 0) > 0) {
            const left = (stationedUnits.COLONY_SHIP ?? 0) - 1;
            if (left <= 0) {
              delete stationedUnits.COLONY_SHIP;
            } else {
              stationedUnits.COLONY_SHIP = left;
            }
          }
          await addUnitsToPolis(tx, newPolisId, stationedUnits);
          completeImmediately = true;
        } else {
          // Hex became occupied or cap reached mid-flight: bounce back safely with cargo intact
          cargo = {
            wood: Math.max(0, Math.floor(sentCargo.wood ?? 0)),
            stone: Math.max(0, Math.floor(sentCargo.stone ?? 0)),
            grain: Math.max(0, Math.floor(sentCargo.grain ?? 0)),
            gold: Math.max(0, Math.floor(sentCargo.gold ?? 0)),
            relics: 0,
            ambrosia: 0,
          };
        }
      } else if (exp.missionType === 'INTERCEPT' && exp.targetExpeditionId) {
        // Atomically claim the target expedition so two concurrent syncs cannot double-resolve the clash
        const [targetExp] = await tx
          .select()
          .from(expeditions)
          .where(
            and(
              eq(expeditions.id, exp.targetExpeditionId),
              inArray(expeditions.status, ['OUTBOUND', 'RETURNING', 'RECALLED'])
            )
          )
          .limit(1);

        if (targetExp) {
          const targetClaimed = await tx
            .update(expeditions)
            .set({ status: 'RETURNING' })
            .where(
              and(
                eq(expeditions.id, targetExp.id),
                inArray(expeditions.status, ['OUTBOUND', 'RETURNING', 'RECALLED'])
              )
            )
            .returning();

          if (targetClaimed.length > 0) {
            const targetUnits = normalizeArmyComposition(
              parseJsonObject<ArmyComposition>(targetExp.unitsJson, {})
            );
            const targetCargo = parseJsonObject<Partial<ExpeditionCargo>>(
              targetExp.cargoJson,
              {}
            );

            const [atkOrigin, defOrigin] = await Promise.all([
              tx
                .select({ realm: polises.realm, era: polises.era })
                .from(polises)
                .where(eq(polises.id, exp.originPolisId))
                .limit(1)
                .then((rows) => rows[0]),
              tx
                .select({ realm: polises.realm, era: polises.era })
                .from(polises)
                .where(eq(polises.id, targetExp.originPolisId))
                .limit(1)
                .then((rows) => rows[0]),
            ]);

            const [atkModCtx, defModCtx] = await Promise.all([
              loadModifierContextAtTime(
                tx,
                userId,
                exp.originPolisId,
                atkOrigin?.realm ?? exp.originRealm,
                parseEraNumber(atkOrigin?.era ?? 1),
                exp.arrivesAt
              ),
              loadModifierContextAtTime(
                tx,
                targetExp.userId,
                targetExp.originPolisId,
                defOrigin?.realm ?? targetExp.originRealm,
                parseEraNumber(defOrigin?.era ?? 1),
                exp.arrivesAt
              ),
            ]);

            const interceptHex = exp.interceptHexJson
              ? parseJsonObject<AxialPoint>(exp.interceptHexJson, {
                  q: exp.targetQ,
                  r: exp.targetR,
                })
              : { q: exp.targetQ, r: exp.targetR };

            const grid = generateRealmGrid(mapSeed, exp.targetRealm);
            const tile = grid.find(
              (t) => t.q === interceptHex.q && t.r === interceptHex.r
            );
            const terrain = tile?.terrain ?? 'DEEP_SEA';
            const isNavalClash = exp.isNaval || targetExp.isNaval;
            const combatSeed = `intercept:${exp.id}:${targetExp.id}:${exp.arrivesAt.toISOString()}`;

            const combatRes = resolveCombat({
              seed: combatSeed,
              terrain,
              isNaval: isNavalClash,
              attacker: {
                units: sentUnits,
                doctrine: exp.doctrine,
                modifierContext: atkModCtx,
              },
              defender: {
                units: targetUnits,
                doctrine: targetExp.doctrine,
                modifierContext: defModCtx,
              },
            });

            survivingUnits = combatRes.attackerFinalUnits;
            const targetSurvivors = combatRes.defenderFinalUnits;
            const targetSentCount = countTotalUnits(targetUnits);
            const targetSurvivingCount = countTotalUnits(targetSurvivors);
            const remainingTargetCargo = scaleCargoBySurvivors(
              targetCargo,
              targetSentCount,
              targetSurvivingCount
            );

            const newReportId = crypto.randomUUID();
            const reportPayload = buildShareableReport(combatRes, {
              reportId: newReportId,
              tokenSeed: `${combatSeed}:share`,
            });

            await tx.insert(combatReports).values({
              id: newReportId,
              seed: combatSeed,
              attackerUserId: userId,
              attackerPolisId: exp.originPolisId,
              defenderUserId: targetExp.userId,
              defenderPolisId: targetExp.originPolisId,
              targetRealm: exp.targetRealm,
              targetQ: interceptHex.q,
              targetR: interceptHex.r,
              targetType: 'hex',
              targetNameKey: 'route_interception',
              missionType: 'INTERCEPT',
              winner: combatRes.winner,
              attackerDoctrine: exp.doctrine,
              defenderDoctrine: targetExp.doctrine,
              terrain,
              isNaval: isNavalClash,
              summaryJson: JSON.stringify(reportPayload.summary),
              shareToken: reportPayload.shareToken,
              createdAt: exp.arrivesAt,
            });
            reportId = newReportId;

            const targetOutboundMs = Math.max(
              1000,
              targetExp.arrivesAt.getTime() - targetExp.departedAt.getTime()
            );
            const targetReturnAt = new Date(
              exp.arrivesAt.getTime() + targetOutboundMs
            );

            await tx
              .update(expeditions)
              .set({
                status: targetSurvivingCount > 0 ? 'RETURNING' : 'COMPLETED',
                unitsJson: JSON.stringify(targetSurvivors),
                cargoJson: JSON.stringify(remainingTargetCargo),
                reportId: newReportId,
                returnAt:
                  targetSurvivingCount > 0 ? targetReturnAt : exp.arrivesAt,
              })
              .where(eq(expeditions.id, targetExp.id));
          }
        }
      } else if (
        (exp.missionType === 'TRADE' || exp.missionType === 'TRANSPORT') &&
        exp.targetType === 'polis' &&
        exp.targetId
      ) {
        const [destPolis] = await tx
          .select()
          .from(polises)
          .where(eq(polises.id, exp.targetId))
          .limit(1);

        if (destPolis) {
          const wood = Math.max(0, Math.floor(sentCargo.wood ?? 0));
          const stone = Math.max(0, Math.floor(sentCargo.stone ?? 0));
          const grain = Math.max(0, Math.floor(sentCargo.grain ?? 0));
          const gold = Math.max(0, Math.floor(sentCargo.gold ?? 0));

          if (wood > 0 || stone > 0 || grain > 0 || gold > 0) {
            const [destOwner] = await tx
              .select({ god: users.god })
              .from(users)
              .where(eq(users.id, destPolis.userId))
              .limit(1);
            const bRows = await tx
              .select()
              .from(buildings)
              .where(eq(buildings.polisId, destPolis.id));
            const bLevels: BuildingLevelMap = {};
            for (const b of bRows) {
              const bid = parseBuildingId(b.type);
              if (bid) bLevels[bid] = b.level;
            }
            const destEcon = computePolisEconomy(
              bLevels,
              destOwner?.god ?? 'ZEUS',
              { resourceSpeed: config?.resourceSpeed ?? 1 },
              destPolis.faith,
              { realm: destPolis.realm, era: parseEraNumber(destPolis.era) }
            );
            await tx
              .update(polises)
              .set({
                wood: Math.min(
                  Math.max(destPolis.wood, destEcon.storageCapacity.wood),
                  destPolis.wood + wood
                ),
                stone: Math.min(
                  Math.max(destPolis.stone, destEcon.storageCapacity.stone),
                  destPolis.stone + stone
                ),
                grain: Math.min(
                  Math.max(destPolis.grain, destEcon.storageCapacity.grain),
                  destPolis.grain + grain
                ),
                gold: Math.min(
                  Math.max(destPolis.gold, destEcon.storageCapacity.gold),
                  destPolis.gold + gold
                ),
              })
              .where(eq(polises.id, destPolis.id));
          }
          // Merchant convoy delivers cargo and returns home
          cargo = emptyCargo();
          forceReturnWithoutUnits = true;
        } else {
          // Bounce safely with cargo intact
          cargo = {
            wood: Math.max(0, Math.floor(sentCargo.wood ?? 0)),
            stone: Math.max(0, Math.floor(sentCargo.stone ?? 0)),
            grain: Math.max(0, Math.floor(sentCargo.grain ?? 0)),
            gold: Math.max(0, Math.floor(sentCargo.gold ?? 0)),
            relics: 0,
            ambrosia: 0,
          };
          forceReturnWithoutUnits = true;
        }
      } else if (
        (exp.missionType === 'GARRISON' || exp.missionType === 'DEFEND_SAC') &&
        exp.targetType === 'territory' &&
        exp.targetId
      ) {
        const [territory] = await tx
          .select()
          .from(worldTerritories)
          .where(eq(worldTerritories.id, exp.targetId))
          .limit(1);

        const senderAllianceId = await getUserAllianceId(tx, userId);
        const isFriendly =
          territory &&
          (territory.ownerUserId === userId ||
            (territory.ownerAllianceId !== null &&
              senderAllianceId !== null &&
              territory.ownerAllianceId === senderAllianceId));

        if (territory && isFriendly) {
          await addUnitsToTerritoryGarrison(tx, territory.id, userId, sentUnits);
          completeImmediately = true;
        }
      } else if (
        exp.missionType === 'CAPTURE_TERRITORY' &&
        exp.targetType === 'territory' &&
        exp.targetId
      ) {
        const [territory] = await tx
          .select()
          .from(worldTerritories)
          .where(eq(worldTerritories.id, exp.targetId))
          .limit(1);

        if (territory) {
          const [originPolis, senderAllianceId] = await Promise.all([
            tx
              .select()
              .from(polises)
              .where(eq(polises.id, exp.originPolisId))
              .limit(1)
              .then((rows) => rows[0]),
            getUserAllianceId(tx, userId),
          ]);

          const isAlreadyFriendly =
            territory.ownerUserId === userId ||
            (territory.ownerAllianceId !== null &&
              senderAllianceId !== null &&
              territory.ownerAllianceId === senderAllianceId);

          if (isAlreadyFriendly) {
            // Reinforce own/allied territory instead of attacking it
            await addUnitsToTerritoryGarrison(tx, territory.id, userId, sentUnits);
            completeImmediately = true;
          } else {
            const isNeutral = !territory.ownerUserId && !territory.ownerAllianceId;
            const stationedUnits = await loadTerritoryGarrisonUnits(tx, territory.id);
            const defendingUnits = isNeutral
              ? combineArmies([
                  generateNeutralTerritoryGarrison(territory.type),
                  stationedUnits,
                ])
              : stationedUnits;

            const atkModCtx = await loadModifierContextAtTime(
              tx,
              userId,
              exp.originPolisId,
              originPolis?.realm ?? exp.originRealm,
              parseEraNumber(originPolis?.era ?? 1),
              exp.arrivesAt
            );

            let defModCtx = undefined;
            if (territory.ownerUserId) {
              const rawDefCtx = await loadModifierContextAtTime(
                tx,
                territory.ownerUserId,
                null,
                territory.realm,
                2,
                exp.arrivesAt
              );
              const shrineDefMult = computeShrineDefenseMultiplier(
                rawDefCtx.devotionLevels
              );
              defModCtx = {
                ...rawDefCtx,
                extraModifiers: [
                  ...(rawDefCtx.extraModifiers ?? []),
                  ...(shrineDefMult > 1
                    ? [
                        {
                          source: 'shrine' as const,
                          sourceId: territory.id,
                          target: 'defensive_moral' as const,
                          operation: 'mul' as const,
                          value: shrineDefMult,
                        },
                      ]
                    : []),
                ],
              };
            }

            const grid = generateRealmGrid(mapSeed, exp.targetRealm);
            const tile = grid.find(
              (t) => t.q === exp.targetQ && t.r === exp.targetR
            );
            const terrain = tile?.terrain ?? 'PLAINS';
            const defenderDoctrine =
              parseDoctrineId(territory.defensiveDoctrine) ?? 'PHALANX';
            const combatSeed = `territory:${exp.id}:${territory.id}:${exp.arrivesAt.toISOString()}`;

            const combatRes = resolveCombat({
              seed: combatSeed,
              terrain,
              isNaval: exp.isNaval,
              attacker: {
                units: sentUnits,
                doctrine: exp.doctrine,
                modifierContext: atkModCtx,
              },
              defender: {
                units: defendingUnits,
                doctrine: defenderDoctrine,
                modifierContext: defModCtx,
              },
            });

            const newReportId = crypto.randomUUID();
            const reportPayload = buildShareableReport(combatRes, {
              reportId: newReportId,
              tokenSeed: `${combatSeed}:share`,
            });

            await tx.insert(combatReports).values({
              id: newReportId,
              seed: combatSeed,
              attackerUserId: userId,
              attackerPolisId: exp.originPolisId,
              defenderUserId: territory.ownerUserId,
              defenderPolisId: null,
              targetRealm: exp.targetRealm,
              targetQ: exp.targetQ,
              targetR: exp.targetR,
              targetType: 'territory',
              targetNameKey: territory.nameKey,
              missionType: exp.missionType,
              winner: combatRes.winner,
              attackerDoctrine: exp.doctrine,
              defenderDoctrine,
              terrain,
              isNaval: exp.isNaval,
              summaryJson: JSON.stringify({
                ...reportPayload.summary,
                territoryId: territory.id,
                territoryType: territory.type,
                capturedTerritory: combatRes.winner === 'attacker',
              }),
              shareToken: reportPayload.shareToken,
              createdAt: exp.arrivesAt,
            });
            reportId = newReportId;

            if (combatRes.winner === 'attacker') {
              await tx
                .update(worldTerritories)
                .set({
                  ownerUserId: userId,
                  ownerAllianceId: senderAllianceId,
                  capturedAt: exp.arrivesAt,
                })
                .where(eq(worldTerritories.id, territory.id));

              await replaceTerritoryGarrison(
                tx,
                territory.id,
                userId,
                combatRes.attackerFinalUnits
              );
              survivingUnits = {};
              completeImmediately = true;
            } else {
              survivingUnits = combatRes.attackerFinalUnits;
              if (!isNeutral && territory.ownerUserId) {
                await replaceTerritoryGarrison(
                  tx,
                  territory.id,
                  territory.ownerUserId,
                  combatRes.defenderFinalUnits
                );
              }
            }
          }
        }
      } else if (exp.missionType === 'ATTACK_TITAN' && exp.targetId) {
        const [titan] = await tx
          .select()
          .from(worldTitans)
          .where(eq(worldTitans.id, exp.targetId))
          .limit(1);

        if (
          titan &&
          titan.status === 'ACTIVE' &&
          titan.currentHp > 0 &&
          exp.arrivesAt.getTime() >= titan.startsAt.getTime() &&
          exp.arrivesAt.getTime() <= titan.endsAt.getTime()
        ) {
          const [originPolis, senderAllianceId] = await Promise.all([
            tx
              .select()
              .from(polises)
              .where(eq(polises.id, exp.originPolisId))
              .limit(1)
              .then((rows) => rows[0]),
            getUserAllianceId(tx, userId),
          ]);

          const atkModCtx = await loadModifierContextAtTime(
            tx,
            userId,
            exp.originPolisId,
            originPolis?.realm ?? exp.originRealm,
            parseEraNumber(originPolis?.era ?? 1),
            exp.arrivesAt
          );

          const combatSeed = `titan:${exp.id}:${titan.id}:${exp.arrivesAt.toISOString()}`;
          const strike = computeTitanAttack({
            titanKey: titan.titanKey,
            titanCurrentHp: titan.currentHp,
            units: sentUnits,
            era: parseEraNumber(originPolis?.era ?? 1),
            modifierContext: atkModCtx,
            seed: combatSeed,
          });

          // Atomic HP deduction guarded by status='ACTIVE' AND current_hp > 0
          const updatedTitan = await tx
            .update(worldTitans)
            .set({
              currentHp: sql`GREATEST(0, ${worldTitans.currentHp} - ${strike.actualHpDeducted})`,
              status: sql`CASE WHEN ${worldTitans.currentHp} - ${strike.actualHpDeducted} <= 0 THEN 'DEFEATED' ELSE ${worldTitans.status} END`,
            })
            .where(
              and(
                eq(worldTitans.id, titan.id),
                eq(worldTitans.status, 'ACTIVE'),
                gt(worldTitans.currentHp, 0)
              )
            )
            .returning();

          if (updatedTitan.length > 0) {
            const actualDealt = Math.max(
              0,
              titan.currentHp - updatedTitan[0].currentHp
            );
            const killedNow =
              updatedTitan[0].status === 'DEFEATED' ||
              updatedTitan[0].currentHp === 0;
            const gloryGain =
              Math.max(1, Math.round(actualDealt * 0.05)) +
              (killedNow ? 150 : 0);

            await tx
              .insert(titanContributions)
              .values({
                id: crypto.randomUUID(),
                titanId: titan.id,
                userId,
                allianceId: senderAllianceId,
                damage: actualDealt,
                attacksCount: 1,
                updatedAt: exp.arrivesAt,
              })
              .onConflictDoUpdate({
                target: [titanContributions.titanId, titanContributions.userId],
                set: {
                  allianceId: senderAllianceId,
                  damage: sql`${titanContributions.damage} + ${actualDealt}`,
                  attacksCount: sql`${titanContributions.attacksCount} + 1`,
                  updatedAt: exp.arrivesAt,
                },
              });

            if (gloryGain > 0) {
              await tx
                .update(users)
                .set({ glory: sql`${users.glory} + ${gloryGain}` })
                .where(eq(users.id, userId));
            }

            survivingUnits = strike.survivingUnits;
            const hasSurvivors = countTotalUnits(survivingUnits) > 0;
            const winner: 'attacker' | 'defender' | 'draw' = killedNow
              ? 'attacker'
              : hasSurvivors
                ? 'draw'
                : 'defender';

            const newReportId = crypto.randomUUID();
            const shareToken = `${combatSeed}:share`
              .replace(/[^a-zA-Z0-9_-]/g, '_')
              .slice(0, 64) + `_${newReportId.slice(0, 8)}`;

            const template = TITAN_TEMPLATES[titan.titanKey];
            await tx.insert(combatReports).values({
              id: newReportId,
              seed: combatSeed,
              attackerUserId: userId,
              attackerPolisId: exp.originPolisId,
              defenderUserId: null,
              defenderPolisId: null,
              targetRealm: titan.realm,
              targetQ: titan.q,
              targetR: titan.r,
              targetType: 'hex',
              targetNameKey: template?.nameKey ?? `titans.${titan.titanKey}.name`,
              missionType: 'ATTACK_TITAN',
              winner,
              attackerDoctrine: exp.doctrine,
              defenderDoctrine: 'PHALANX',
              terrain: 'PLAINS',
              isNaval: exp.isNaval,
              summaryJson: JSON.stringify({
                titanId: titan.id,
                titanKey: titan.titanKey,
                damageDealt: actualDealt,
                titanRemainingHp: updatedTitan[0].currentHp,
                titanMaxHp: updatedTitan[0].maxHp,
                killingBlow: killedNow,
                gloryGained: gloryGain,
                eraMultiplier: strike.eraMultiplier,
                titanDamageMultiplier: strike.titanDamageMultiplier,
                attackerTotalLosses: strike.losses,
                attackerFinalUnits: strike.survivingUnits,
              }),
              shareToken,
              createdAt: exp.arrivesAt,
            });
            reportId = newReportId;
            if (killedNow) {
              touchedTitan = true;
            }
          }
        }
      }

      if (completeImmediately) {
        await tx
          .update(expeditions)
          .set({
            status: 'COMPLETED',
            reportId,
            returnAt: exp.arrivesAt,
          })
          .where(eq(expeditions.id, exp.id));
      } else {
        const hasSurvivors =
          forceReturnWithoutUnits || countTotalUnits(survivingUnits) > 0;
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
      }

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

  // Trigger lazy idempotent reward distribution immediately if a strike killed a Titan
  if (touchedTitan) {
    await syncWorldTitans(db, now);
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
  options?: { db?: DelosDatabase; now?: Date; skipExpeditions?: boolean }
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

  const [owner, config, progression, buildingRows, queueRows, userAllianceRow] =
    await Promise.all([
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
      db
        .select({ allianceId: allianceMembers.allianceId })
        .from(allianceMembers)
        .where(eq(allianceMembers.userId, polis.userId))
        .limit(1)
        .then((rows) => rows[0]),
    ]);

  const userAllianceId = userAllianceRow?.allianceId ?? null;
  const ownedTerritoryRows = userAllianceId
    ? await db
        .select()
        .from(worldTerritories)
        .where(
          or(
            eq(worldTerritories.ownerUserId, polis.userId),
            eq(worldTerritories.ownerAllianceId, userAllianceId)
          )
        )
    : await db
        .select()
        .from(worldTerritories)
        .where(eq(worldTerritories.ownerUserId, polis.userId));

  const territoryExtraModifiers = computeTerritoryModifiers(
    ownedTerritoryRows.filter((t) =>
      doesTerritoryBenefitUser(t, polis.userId, userAllianceId)
    ),
    { devotionLevels: progression.devotionLevels }
  );

  // Lazily complete unit queues & arrived/returned expeditions before reading refreshed snapshot
  await syncUnitQueues(polis.id, { db, now });
  if (!options?.skipExpeditions) {
    await syncUserExpeditions(polis.userId, { db, now });
  }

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
    extraModifiers: territoryExtraModifiers,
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
