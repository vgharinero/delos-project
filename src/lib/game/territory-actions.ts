import { and, eq, inArray } from 'drizzle-orm';
import type { DelosDatabase } from '@/db';
import {
  allianceMembers,
  alliances,
  territoryGarrisons,
  users,
  worldTerritories,
} from '@/db/schema';
import { canAllianceRolePerform } from './alliances';
import { parseDoctrineId, type DoctrineId, type RealmId } from './registries';
import { ensureRealmTerritoriesSeeded } from './sync';
import {
  generateNeutralTerritoryGarrison,
  getRealmHegemonAllianceId,
  parseTerritoryBonus,
} from './territories';

export class TerritoryActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'TerritoryActionError';
    this.status = status;
    this.code = code;
  }
}

export async function getRealmTerritoriesSummary(
  db: DelosDatabase,
  realm: RealmId,
  mapSeed?: string
) {
  await ensureRealmTerritoriesSeeded(realm, { db, mapSeed });

  const rows = await db
    .select()
    .from(worldTerritories)
    .where(eq(worldTerritories.realm, realm));

  const ownerUserIds = Array.from(
    new Set(rows.map((r) => r.ownerUserId).filter((id): id is string => Boolean(id)))
  );
  const ownerAllianceIds = Array.from(
    new Set(
      rows
        .map((r) => r.ownerAllianceId)
        .filter((id): id is string => Boolean(id))
    )
  );
  const territoryIds = rows.map((r) => r.id);

  const [userRows, allianceRows, garrisonRows] = await Promise.all([
    ownerUserIds.length > 0
      ? db
          .select({ id: users.id, username: users.username })
          .from(users)
          .where(inArray(users.id, ownerUserIds))
      : Promise.resolve([]),
    ownerAllianceIds.length > 0
      ? db
          .select({
            id: alliances.id,
            name: alliances.name,
            tag: alliances.tag,
          })
          .from(alliances)
          .where(inArray(alliances.id, ownerAllianceIds))
      : Promise.resolve([]),
    territoryIds.length > 0
      ? db
          .select()
          .from(territoryGarrisons)
          .where(inArray(territoryGarrisons.territoryId, territoryIds))
      : Promise.resolve([]),
  ]);

  const userMap = new Map(userRows.map((u) => [u.id, u.username]));
  const allianceMap = new Map(allianceRows.map((a) => [a.id, a]));
  const garrisonTotalByTerritory = new Map<string, number>();
  for (const g of garrisonRows) {
    garrisonTotalByTerritory.set(
      g.territoryId,
      (garrisonTotalByTerritory.get(g.territoryId) ?? 0) + g.count
    );
  }

  const hegemonAllianceId = getRealmHegemonAllianceId(realm, rows);
  const hegemonAlliance = hegemonAllianceId
    ? allianceMap.get(hegemonAllianceId) ?? null
    : null;

  const territories = rows.map((row) => {
    const alliance = row.ownerAllianceId
      ? allianceMap.get(row.ownerAllianceId) ?? null
      : null;
    const isNeutral = !row.ownerUserId && !row.ownerAllianceId;
    const neutralGarrison = isNeutral
      ? generateNeutralTerritoryGarrison(row.type)
      : {};
    const neutralCount = Object.values(neutralGarrison).reduce(
      (acc, v) => acc + (v ?? 0),
      0
    );

    return {
      id: row.id,
      realm: row.realm,
      q: row.q,
      r: row.r,
      type: row.type,
      nameKey: row.nameKey,
      ownerUserId: row.ownerUserId,
      ownerUsername: row.ownerUserId ? userMap.get(row.ownerUserId) ?? null : null,
      ownerAllianceId: row.ownerAllianceId,
      ownerAllianceName: alliance?.name ?? null,
      ownerAllianceTag: alliance?.tag ?? null,
      isHegemonBastion: row.type === 'REALM_BASTION' && Boolean(row.ownerAllianceId),
      bonus: parseTerritoryBonus(row.bonusJson),
      garrisonCount: (garrisonTotalByTerritory.get(row.id) ?? 0) + neutralCount,
      capturedAt: row.capturedAt ? row.capturedAt.toISOString() : null,
    };
  });

  return {
    realm,
    hegemon: hegemonAlliance
      ? {
          allianceId: hegemonAlliance.id,
          name: hegemonAlliance.name,
          tag: hegemonAlliance.tag,
        }
      : null,
    territories,
  };
}

export async function getTerritoryDetail(
  db: DelosDatabase,
  territoryId: string,
  viewerUserId: string
) {
  const [row] = await db
    .select()
    .from(worldTerritories)
    .where(eq(worldTerritories.id, territoryId))
    .limit(1);

  if (!row) {
    throw new TerritoryActionError(404, 'TERRITORY_NOT_FOUND', 'Territory not found');
  }

  const [ownerUser, ownerAlliance, viewerMembership, garrisonRows] =
    await Promise.all([
      row.ownerUserId
        ? db
            .select({ id: users.id, username: users.username })
            .from(users)
            .where(eq(users.id, row.ownerUserId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      row.ownerAllianceId
        ? db
            .select({
              id: alliances.id,
              name: alliances.name,
              tag: alliances.tag,
            })
            .from(alliances)
            .where(eq(alliances.id, row.ownerAllianceId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      db
        .select()
        .from(allianceMembers)
        .where(eq(allianceMembers.userId, viewerUserId))
        .limit(1)
        .then((r) => r[0] ?? null),
      db
        .select()
        .from(territoryGarrisons)
        .where(eq(territoryGarrisons.territoryId, row.id)),
    ]);

  const isOwner = row.ownerUserId === viewerUserId;
  const isSameAlliance =
    Boolean(row.ownerAllianceId) &&
    viewerMembership?.allianceId === row.ownerAllianceId;
  const canManageDoctrine =
    isOwner ||
    (isSameAlliance &&
      viewerMembership !== null &&
      canAllianceRolePerform(viewerMembership.role, 'setTerritoryDoctrine'));

  const canSeeFullGarrison = isOwner || isSameAlliance;
  const isNeutral = !row.ownerUserId && !row.ownerAllianceId;
  const neutralUnits = isNeutral ? generateNeutralTerritoryGarrison(row.type) : {};
  const stationedByUnit: Record<string, number> = {};
  let totalStationed = 0;

  for (const g of garrisonRows) {
    stationedByUnit[g.unitId] = (stationedByUnit[g.unitId] ?? 0) + g.count;
    totalStationed += g.count;
  }
  const neutralTotal = Object.values(neutralUnits).reduce(
    (acc, v) => acc + (v ?? 0),
    0
  );

  return {
    id: row.id,
    realm: row.realm,
    q: row.q,
    r: row.r,
    type: row.type,
    nameKey: row.nameKey,
    ownerUserId: row.ownerUserId,
    ownerUsername: ownerUser?.username ?? null,
    ownerAllianceId: row.ownerAllianceId,
    ownerAllianceName: ownerAlliance?.name ?? null,
    ownerAllianceTag: ownerAlliance?.tag ?? null,
    defensiveDoctrine: canSeeFullGarrison ? row.defensiveDoctrine : null,
    canManageDoctrine,
    bonus: parseTerritoryBonus(row.bonusJson),
    garrisonTotal: totalStationed + neutralTotal,
    garrisonUnits: canSeeFullGarrison ? stationedByUnit : null,
    neutralGarrisonUnits: isNeutral ? neutralUnits : null,
    capturedAt: row.capturedAt ? row.capturedAt.toISOString() : null,
  };
}

export async function updateTerritoryDoctrine(
  db: DelosDatabase,
  userId: string,
  territoryId: string,
  doctrine: DoctrineId
) {
  const validDoctrine = parseDoctrineId(doctrine);
  if (!validDoctrine) {
    throw new TerritoryActionError(400, 'INVALID_DOCTRINE', 'Invalid doctrine');
  }

  const [territory] = await db
    .select()
    .from(worldTerritories)
    .where(eq(worldTerritories.id, territoryId))
    .limit(1);

  if (!territory) {
    throw new TerritoryActionError(404, 'TERRITORY_NOT_FOUND', 'Territory not found');
  }

  const isOwner = territory.ownerUserId === userId;
  let hasAllianceOfficerPerm = false;

  if (territory.ownerAllianceId) {
    const [membership] = await db
      .select()
      .from(allianceMembers)
      .where(
        and(
          eq(allianceMembers.userId, userId),
          eq(allianceMembers.allianceId, territory.ownerAllianceId)
        )
      )
      .limit(1);
    if (
      membership &&
      canAllianceRolePerform(membership.role, 'setTerritoryDoctrine')
    ) {
      hasAllianceOfficerPerm = true;
    }
  }

  if (!isOwner && !hasAllianceOfficerPerm) {
    throw new TerritoryActionError(
      403,
      'FORBIDDEN',
      'Only the territory owner or an alliance officer/leader can set its doctrine'
    );
  }

  const [updated] = await db
    .update(worldTerritories)
    .set({ defensiveDoctrine: validDoctrine })
    .where(eq(worldTerritories.id, territoryId))
    .returning();

  return {
    id: updated.id,
    defensiveDoctrine: updated.defensiveDoctrine,
  };
}
