import { and, desc, eq, gte, inArray, or } from 'drizzle-orm';
import type { DelosDatabase } from '@/db';
import {
  buildings,
  combatReports,
  espionageReports,
  expeditions,
  polisDefenses,
  polises,
  polisUnits,
  serverConfig,
  userDevotions,
  userTechs,
  users,
} from '@/db/schema';
import { computePolisCap } from './colonize';
import {
  computeOracleRange,
  scanMovementsInOracleRange,
  type OracleDetectedMovement,
} from './espionage';
import type { AxialPoint } from './pathfinding';
import {
  computePlayerPoints,
  isAccountNewbieProtected,
} from './pvp-rules';
import {
  parseDefenseId,
  parseDevotionId,
  parseTechId,
  parseUnitId,
  type EraNumber,
  type RealmId,
} from './registries';
import {
  syncPolisState,
  syncUserExpeditions,
  syncUserProgression,
} from './sync';

export class PvpActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'PvpActionError';
    this.status = status;
    this.code = code;
  }
}

function parseJsonObject<T>(raw: string, fallback: T): T {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function parseEra(value: number): EraNumber {
  if (value === 2 || value === 3 || value === 4) return value;
  return 1;
}

export async function getUserPointsSnapshot(
  db: DelosDatabase,
  userId: string
) {
  const userPolises = await db
    .select({ id: polises.id })
    .from(polises)
    .where(eq(polises.userId, userId));
  const polisIds = userPolises.map((p) => p.id);

  const [bRows, techRows, devRows, unitRows, defRows] = await Promise.all([
    polisIds.length > 0
      ? db
          .select({ type: buildings.type, level: buildings.level })
          .from(buildings)
          .where(inArray(buildings.polisId, polisIds))
      : Promise.resolve([]),
    db.select().from(userTechs).where(eq(userTechs.userId, userId)),
    db.select().from(userDevotions).where(eq(userDevotions.userId, userId)),
    polisIds.length > 0
      ? db
          .select({ unitId: polisUnits.unitId, count: polisUnits.count })
          .from(polisUnits)
          .where(inArray(polisUnits.polisId, polisIds))
      : Promise.resolve([]),
    polisIds.length > 0
      ? db
          .select({
            defenseId: polisDefenses.defenseId,
            count: polisDefenses.count,
          })
          .from(polisDefenses)
          .where(inArray(polisDefenses.polisId, polisIds))
      : Promise.resolve([]),
  ]);

  const techs: Partial<Record<NonNullable<ReturnType<typeof parseTechId>>, number>> = {};
  for (const t of techRows) {
    const id = parseTechId(t.techId);
    if (id && t.level > 0) techs[id] = t.level;
  }

  const devotions: Partial<Record<NonNullable<ReturnType<typeof parseDevotionId>>, number>> = {};
  for (const d of devRows) {
    const id = parseDevotionId(d.devotionId);
    if (id && d.level > 0) devotions[id] = d.level;
  }

  const units: Partial<Record<NonNullable<ReturnType<typeof parseUnitId>>, number>> = {};
  for (const u of unitRows) {
    const id = parseUnitId(u.unitId);
    if (id && u.count > 0) units[id] = (units[id] ?? 0) + u.count;
  }

  const defenses: Partial<Record<NonNullable<ReturnType<typeof parseDefenseId>>, number>> = {};
  for (const d of defRows) {
    const id = parseDefenseId(d.defenseId);
    if (id && d.count > 0) defenses[id] = (defenses[id] ?? 0) + d.count;
  }

  return computePlayerPoints({
    buildings: bRows,
    techs,
    devotions,
    units,
    defenses,
  });
}

export async function getRecentPvpAttacksCount24h(
  db: DelosDatabase,
  attackerUserId: string,
  defenderPolisId: string,
  now: Date
): Promise<number> {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [reports, activeInbound] = await Promise.all([
    db
      .select({ id: combatReports.id })
      .from(combatReports)
      .where(
        and(
          eq(combatReports.attackerUserId, attackerUserId),
          eq(combatReports.defenderPolisId, defenderPolisId),
          inArray(combatReports.missionType, ['ATTACK_PVP', 'RAID_PVP']),
          gte(combatReports.createdAt, since)
        )
      ),
    db
      .select({ id: expeditions.id })
      .from(expeditions)
      .where(
        and(
          eq(expeditions.userId, attackerUserId),
          eq(expeditions.targetId, defenderPolisId),
          eq(expeditions.status, 'OUTBOUND'),
          inArray(expeditions.missionType, ['ATTACK_PVP', 'RAID_PVP']),
          gte(expeditions.createdAt, since)
        )
      ),
  ]);

  return reports.length + activeInbound.length;
}

export async function getPointsAndProtectionByUserIds(
  db: DelosDatabase,
  userIds: string[]
): Promise<Map<string, { points: number; newbieProtected: boolean }>> {
  const result = new Map<string, { points: number; newbieProtected: boolean }>();
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) return result;

  const [config] = await db
    .select()
    .from(serverConfig)
    .where(eq(serverConfig.id, 'default'))
    .limit(1);

  const userRows = await db
    .select({
      id: users.id,
      newbieProtectionBrokenAt: users.newbieProtectionBrokenAt,
    })
    .from(users)
    .where(inArray(users.id, uniqueIds));

  for (const u of userRows) {
    const pts = await getUserPointsSnapshot(db, u.id);
    const newbieProtected = isAccountNewbieProtected(
      config ?? {},
      pts.total,
      u.newbieProtectionBrokenAt
    );
    result.set(u.id, { points: pts.total, newbieProtected });
  }

  return result;
}

export async function getUserColonizeSummary(
  db: DelosDatabase,
  userId: string
): Promise<{
  ownedPolisCount: number;
  polisCap: number;
  canColonizeMore: boolean;
  hasRealmCrossingRite: boolean;
}> {
  const [config, userPolises, progression, owner] = await Promise.all([
    db
      .select()
      .from(serverConfig)
      .where(eq(serverConfig.id, 'default'))
      .limit(1)
      .then((rows) => rows[0]),
    db
      .select({ id: polises.id, realm: polises.realm, era: polises.era })
      .from(polises)
      .where(eq(polises.userId, userId)),
    syncUserProgression(userId, { db }),
    db
      .select({ god: users.god })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then((rows) => rows[0]),
  ]);

  const polisCap = computePolisCap({
    basePolisCap: config?.basePolisCap ?? 2,
    maxPolisCap: config?.maxPolisCap ?? 8,
    techLevels: progression.techLevels,
    majorGod: owner?.god,
    minorGods: progression.minorGodIds,
    realm: userPolises[0]?.realm,
    era: userPolises[0] ? parseEra(userPolises[0].era) : 1,
  });

  return {
    ownedPolisCount: userPolises.length,
    polisCap,
    canColonizeMore: userPolises.length < polisCap,
    hasRealmCrossingRite: (progression.devotionLevels.REALM_CROSSING_RITE ?? 0) >= 1,
  };
}

function formatEspionageReportRow(
  row: typeof espionageReports.$inferSelect,
  viewerUserId: string | null,
  hasShareToken: boolean
) {
  const isAttacker = viewerUserId !== null && row.attackerUserId === viewerUserId;
  const isDefenderOnly =
    !isAttacker &&
    !hasShareToken &&
    viewerUserId !== null &&
    row.defenderUserId === viewerUserId;

  // Defenders only see a counter-espionage alert, never the attacker's collected intel
  return {
    id: row.id,
    attackerUserId: row.attackerUserId,
    attackerPolisId: row.attackerPolisId,
    defenderUserId: row.defenderUserId,
    defenderPolisId: row.defenderPolisId,
    targetRealm: row.targetRealm,
    targetQ: row.targetQ,
    targetR: row.targetR,
    success: row.success,
    intelTier: isDefenderOnly ? 0 : row.intelTier,
    doctrineRevealed: isDefenderOnly ? false : row.doctrineRevealed,
    payload: isDefenderOnly
      ? {}
      : parseJsonObject<Record<string, unknown>>(row.payloadJson, {}),
    scoutsLost: row.scoutsLost,
    shareToken: isDefenderOnly ? null : row.shareToken,
    embedTag: isDefenderOnly ? null : `[[espionage:${row.id}]]`,
    role: isAttacker ? 'attacker' : isDefenderOnly ? 'defender' : 'shared',
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getEspionageReportsForUser(
  db: DelosDatabase,
  userId: string,
  limit = 40
) {
  const rows = await db
    .select()
    .from(espionageReports)
    .where(
      or(
        eq(espionageReports.attackerUserId, userId),
        eq(espionageReports.defenderUserId, userId)
      )
    )
    .orderBy(desc(espionageReports.createdAt))
    .limit(Math.min(100, Math.max(1, limit)));

  return rows.map((row) => formatEspionageReportRow(row, userId, false));
}

export async function getEspionageReportById(
  db: DelosDatabase,
  reportId: string,
  viewerUserId: string | null,
  shareToken?: string | null
) {
  const [row] = await db
    .select()
    .from(espionageReports)
    .where(eq(espionageReports.id, reportId))
    .limit(1);

  if (!row) {
    throw new PvpActionError(
      404,
      'ESPIONAGE_REPORT_NOT_FOUND',
      'Espionage report not found'
    );
  }

  const isParticipant =
    viewerUserId !== null &&
    (row.attackerUserId === viewerUserId || row.defenderUserId === viewerUserId);
  const hasValidToken = Boolean(shareToken) && shareToken === row.shareToken;

  if (!isParticipant && !hasValidToken) {
    throw new PvpActionError(403, 'FORBIDDEN', 'Access denied');
  }

  return formatEspionageReportRow(row, viewerUserId, hasValidToken);
}

export async function scanOracleMovements(
  db: DelosDatabase,
  userId: string,
  polisId: string,
  now: Date = new Date()
): Promise<{
  polisId: string;
  realm: RealmId;
  q: number;
  r: number;
  oracleRange: number;
  movements: OracleDetectedMovement[];
}> {
  const [polis] = await db
    .select()
    .from(polises)
    .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
    .limit(1);

  if (!polis) {
    throw new PvpActionError(404, 'POLIS_NOT_FOUND', 'Polis not found');
  }

  const snapshot = await syncPolisState(polis.id, { db, now });
  const [owner, progression] = await Promise.all([
    db
      .select({ god: users.god })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then((rows) => rows[0]),
    syncUserProgression(userId, { db, now }),
  ]);

  const activePowerIds = (snapshot?.activeDivinePowers ?? []).map((p) => p.powerId);
  const oracleRange = computeOracleRange({
    majorGod: owner?.god ?? 'ZEUS',
    minorGods: progression.minorGodIds,
    realm: polis.realm,
    era: parseEra(polis.era),
    techLevels: progression.techLevels,
    devotionLevels: progression.devotionLevels,
    activeDivinePowers: activePowerIds,
  });

  if (oracleRange <= 0) {
    return {
      polisId: polis.id,
      realm: polis.realm,
      q: polis.q,
      r: polis.r,
      oracleRange: 0,
      movements: [],
    };
  }

  // Sync active expeditions touching this realm before scanning
  const activeRows = await db
    .select({
      id: expeditions.id,
      userId: expeditions.userId,
      ownerUsername: users.username,
      originRealm: expeditions.originRealm,
      targetRealm: expeditions.targetRealm,
      targetQ: expeditions.targetQ,
      targetR: expeditions.targetR,
      missionType: expeditions.missionType,
      status: expeditions.status,
      isNaval: expeditions.isNaval,
      pathJson: expeditions.pathJson,
      departedAt: expeditions.departedAt,
      arrivesAt: expeditions.arrivesAt,
      returnAt: expeditions.returnAt,
    })
    .from(expeditions)
    .innerJoin(users, eq(expeditions.userId, users.id))
    .where(
      and(
        or(
          eq(expeditions.originRealm, polis.realm),
          eq(expeditions.targetRealm, polis.realm)
        ),
        inArray(expeditions.status, ['OUTBOUND', 'RETURNING', 'RECALLED'])
      )
    );

  const uniqueUserIds = Array.from(new Set(activeRows.map((r) => r.userId)));
  for (const uid of uniqueUserIds) {
    await syncUserExpeditions(uid, { db, now });
  }

  const refreshedRows = await db
    .select({
      id: expeditions.id,
      userId: expeditions.userId,
      ownerUsername: users.username,
      originRealm: expeditions.originRealm,
      targetRealm: expeditions.targetRealm,
      targetQ: expeditions.targetQ,
      targetR: expeditions.targetR,
      missionType: expeditions.missionType,
      status: expeditions.status,
      isNaval: expeditions.isNaval,
      pathJson: expeditions.pathJson,
      departedAt: expeditions.departedAt,
      arrivesAt: expeditions.arrivesAt,
      returnAt: expeditions.returnAt,
    })
    .from(expeditions)
    .innerJoin(users, eq(expeditions.userId, users.id))
    .where(
      and(
        or(
          eq(expeditions.originRealm, polis.realm),
          eq(expeditions.targetRealm, polis.realm)
        ),
        inArray(expeditions.status, ['OUTBOUND', 'RETURNING', 'RECALLED'])
      )
    );

  const movements = scanMovementsInOracleRange({
    polisHex: { q: polis.q, r: polis.r },
    oracleRange,
    realm: polis.realm,
    scannerUserId: userId,
    now,
    expeditions: refreshedRows.map((row) => ({
      id: row.id,
      userId: row.userId,
      ownerUsername: row.ownerUsername,
      originRealm: row.originRealm,
      targetRealm: row.targetRealm,
      targetQ: row.targetQ,
      targetR: row.targetR,
      missionType: row.missionType,
      status: row.status,
      isNaval: row.isNaval,
      path: parseJsonObject<AxialPoint[]>(row.pathJson, []),
      departedAt: row.departedAt,
      arrivesAt: row.arrivesAt,
      returnAt: row.returnAt,
    })),
  });

  return {
    polisId: polis.id,
    realm: polis.realm,
    q: polis.q,
    r: polis.r,
    oracleRange,
    movements,
  };
}
