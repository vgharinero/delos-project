import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DelosDatabase } from '@/db';
import {
  allianceMembers,
  alliances,
  buildings,
  polisDefenses,
  polises,
  polisUnits,
  userDevotions,
  userMinorGods,
  userTechs,
  users,
  worldTerritories,
} from '@/db/schema';
import { computePlayerPoints } from './pvp-rules';
import {
  parseDefenseId,
  parseDevotionId,
  parseTechId,
  parseUnitId,
} from './registries';

export const LEADERBOARD_CATEGORIES = [
  'overall',
  'economy',
  'military',
  'glory',
  'alliances',
] as const;

export const LeaderboardCategorySchema = z.enum(LEADERBOARD_CATEGORIES);
export type LeaderboardCategory = z.infer<typeof LeaderboardCategorySchema>;

export class LeaderboardActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'LeaderboardActionError';
    this.status = status;
    this.code = code;
  }
}

type ComputedUserStats = {
  userId: string;
  username: string;
  god: string;
  equippedFrame: string | null;
  equippedTitle: string | null;
  equippedTheme: string | null;
  glory: number;
  allianceId: string | null;
  allianceTag: string | null;
  allianceName: string | null;
  polisCount: number;
  overallPoints: number;
  economyPoints: number;
  militaryPoints: number;
  breakdown: {
    buildings: number;
    research: number;
    devotions: number;
    army: number;
    defense: number;
  };
  territoriesCount: number;
  createdAt: Date;
};

async function computeAllUsersStats(db: DelosDatabase): Promise<ComputedUserStats[]> {
  const [
    allUsers,
    allPolises,
    allBuildings,
    allTechs,
    allDevotions,
    allUnits,
    allDefenses,
    allMemberships,
    allAlliances,
    allTerritories,
  ] = await Promise.all([
    db
      .select({
        id: users.id,
        username: users.username,
        god: users.god,
        equippedFrame: users.equippedFrame,
        equippedTitle: users.equippedTitle,
        equippedTheme: users.equippedTheme,
        glory: users.glory,
        createdAt: users.createdAt,
      })
      .from(users),
    db
      .select({
        id: polises.id,
        userId: polises.userId,
      })
      .from(polises),
    db
      .select({
        polisId: buildings.polisId,
        type: buildings.type,
        level: buildings.level,
      })
      .from(buildings),
    db
      .select({
        userId: userTechs.userId,
        techId: userTechs.techId,
        level: userTechs.level,
      })
      .from(userTechs),
    db
      .select({
        userId: userDevotions.userId,
        devotionId: userDevotions.devotionId,
        level: userDevotions.level,
      })
      .from(userDevotions),
    db
      .select({
        polisId: polisUnits.polisId,
        unitId: polisUnits.unitId,
        count: polisUnits.count,
      })
      .from(polisUnits),
    db
      .select({
        polisId: polisDefenses.polisId,
        defenseId: polisDefenses.defenseId,
        count: polisDefenses.count,
      })
      .from(polisDefenses),
    db
      .select({
        userId: allianceMembers.userId,
        allianceId: allianceMembers.allianceId,
      })
      .from(allianceMembers),
    db
      .select({
        id: alliances.id,
        name: alliances.name,
        tag: alliances.tag,
      })
      .from(alliances),
    db
      .select({
        ownerUserId: worldTerritories.ownerUserId,
        ownerAllianceId: worldTerritories.ownerAllianceId,
      })
      .from(worldTerritories),
  ]);

  const allianceById = new Map(allAlliances.map((a) => [a.id, a]));
  const membershipByUser = new Map(allMemberships.map((m) => [m.userId, m.allianceId]));

  const ownerByPolis = new Map<string, string>();
  const polisCountByUser = new Map<string, number>();
  for (const p of allPolises) {
    ownerByPolis.set(p.id, p.userId);
    polisCountByUser.set(p.userId, (polisCountByUser.get(p.userId) ?? 0) + 1);
  }

  const buildingsByUser = new Map<string, Array<{ type: string; level: number }>>();
  for (const b of allBuildings) {
    const uid = ownerByPolis.get(b.polisId);
    if (!uid) continue;
    const list = buildingsByUser.get(uid) ?? [];
    list.push({ type: b.type, level: b.level });
    buildingsByUser.set(uid, list);
  }

  const techsByUser = new Map<string, Array<{ techId: string; level: number }>>();
  for (const t of allTechs) {
    if (!parseTechId(t.techId) || t.level <= 0) continue;
    const list = techsByUser.get(t.userId) ?? [];
    list.push({ techId: t.techId, level: t.level });
    techsByUser.set(t.userId, list);
  }

  const devotionsByUser = new Map<
    string,
    Array<{ devotionId: string; level: number }>
  >();
  for (const d of allDevotions) {
    if (!parseDevotionId(d.devotionId) || d.level <= 0) continue;
    const list = devotionsByUser.get(d.userId) ?? [];
    list.push({ devotionId: d.devotionId, level: d.level });
    devotionsByUser.set(d.userId, list);
  }

  const unitsByUser = new Map<string, Record<string, number>>();
  for (const u of allUnits) {
    const uid = ownerByPolis.get(u.polisId);
    const unitId = parseUnitId(u.unitId);
    if (!uid || !unitId || u.count <= 0) continue;
    const map = unitsByUser.get(uid) ?? {};
    map[unitId] = (map[unitId] ?? 0) + u.count;
    unitsByUser.set(uid, map);
  }

  const defensesByUser = new Map<string, Record<string, number>>();
  for (const d of allDefenses) {
    const uid = ownerByPolis.get(d.polisId);
    const defenseId = parseDefenseId(d.defenseId);
    if (!uid || !defenseId || d.count <= 0) continue;
    const map = defensesByUser.get(uid) ?? {};
    map[defenseId] = (map[defenseId] ?? 0) + d.count;
    defensesByUser.set(uid, map);
  }

  const territoriesByUser = new Map<string, number>();
  for (const t of allTerritories) {
    if (t.ownerUserId) {
      territoriesByUser.set(
        t.ownerUserId,
        (territoriesByUser.get(t.ownerUserId) ?? 0) + 1
      );
    }
  }

  return allUsers.map((u) => {
    const pts = computePlayerPoints({
      buildings: buildingsByUser.get(u.id) ?? [],
      techs: techsByUser.get(u.id) ?? [],
      devotions: devotionsByUser.get(u.id) ?? [],
      units: unitsByUser.get(u.id) ?? {},
      defenses: defensesByUser.get(u.id) ?? {},
    });
    const allianceId = membershipByUser.get(u.id) ?? null;
    const alliance = allianceId ? allianceById.get(allianceId) ?? null : null;

    return {
      userId: u.id,
      username: u.username,
      god: u.god,
      equippedFrame: u.equippedFrame,
      equippedTitle: u.equippedTitle,
      equippedTheme: u.equippedTheme,
      glory: u.glory,
      allianceId,
      allianceTag: alliance?.tag ?? null,
      allianceName: alliance?.name ?? null,
      polisCount: polisCountByUser.get(u.id) ?? 0,
      overallPoints: pts.total,
      economyPoints:
        pts.breakdown.buildings + pts.breakdown.research + pts.breakdown.devotions,
      militaryPoints: pts.breakdown.army + pts.breakdown.defense,
      breakdown: pts.breakdown,
      territoriesCount: territoriesByUser.get(u.id) ?? 0,
      createdAt: u.createdAt,
    };
  });
}

export async function getLeaderboard(
  db: DelosDatabase,
  params: {
    category?: LeaderboardCategory;
    limit?: number;
  } = {}
) {
  const category: LeaderboardCategory = params.category ?? 'overall';
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 50)));

  const stats = await computeAllUsersStats(db);

  if (category === 'alliances') {
    const [allAlliances, allTerritories] = await Promise.all([
      db
        .select({
          id: alliances.id,
          name: alliances.name,
          tag: alliances.tag,
          bannerKey: alliances.bannerKey,
        })
        .from(alliances),
      db
        .select({
          ownerAllianceId: worldTerritories.ownerAllianceId,
        })
        .from(worldTerritories),
    ]);

    const territoriesByAlliance = new Map<string, number>();
    for (const t of allTerritories) {
      if (t.ownerAllianceId) {
        territoriesByAlliance.set(
          t.ownerAllianceId,
          (territoriesByAlliance.get(t.ownerAllianceId) ?? 0) + 1
        );
      }
    }

    const agg = new Map<
      string,
      {
        allianceId: string;
        name: string;
        tag: string;
        bannerKey: string;
        memberCount: number;
        totalPoints: number;
        totalGlory: number;
        territoriesCount: number;
      }
    >();

    for (const a of allAlliances) {
      agg.set(a.id, {
        allianceId: a.id,
        name: a.name,
        tag: a.tag,
        bannerKey: a.bannerKey,
        memberCount: 0,
        totalPoints: 0,
        totalGlory: 0,
        territoriesCount: territoriesByAlliance.get(a.id) ?? 0,
      });
    }

    for (const u of stats) {
      if (!u.allianceId) continue;
      const bucket = agg.get(u.allianceId);
      if (!bucket) continue;
      bucket.memberCount += 1;
      bucket.totalPoints += u.overallPoints;
      bucket.totalGlory += u.glory;
    }

    const rankedAlliances = Array.from(agg.values())
      .sort(
        (a, b) =>
          b.totalPoints - a.totalPoints ||
          b.territoriesCount - a.territoriesCount ||
          a.tag.localeCompare(b.tag)
      )
      .slice(0, limit)
      .map((entry, idx) => ({
        rank: idx + 1,
        ...entry,
        score: entry.totalPoints,
      }));

    return {
      category,
      totalEntries: agg.size,
      entries: rankedAlliances,
    };
  }

  const scoreOf = (u: ComputedUserStats): number => {
    if (category === 'economy') return u.economyPoints;
    if (category === 'military') return u.militaryPoints;
    if (category === 'glory') return u.glory;
    return u.overallPoints;
  };

  const ranked = [...stats]
    .sort((a, b) => scoreOf(b) - scoreOf(a) || a.username.localeCompare(b.username))
    .slice(0, limit)
    .map((u, idx) => ({
      rank: idx + 1,
      userId: u.userId,
      username: u.username,
      god: u.god,
      allianceId: u.allianceId,
      allianceTag: u.allianceTag,
      equippedFrame: u.equippedFrame,
      equippedTitle: u.equippedTitle,
      polisCount: u.polisCount,
      territoriesCount: u.territoriesCount,
      glory: u.glory,
      score: scoreOf(u),
    }));

  return {
    category,
    totalEntries: stats.length,
    entries: ranked,
  };
}

/**
 * Returns ONLY public profile fields for a player.
 * Never leaks email, passwordHash, private resources, troops, defenses,
 * defensiveDoctrine, notes, or research levels.
 */
export async function getPublicPlayerProfile(
  db: DelosDatabase,
  userId: string
) {
  const [targetUser] = await db
    .select({
      id: users.id,
      username: users.username,
      god: users.god,
      equippedFrame: users.equippedFrame,
      equippedTitle: users.equippedTitle,
      equippedTheme: users.equippedTheme,
      glory: users.glory,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!targetUser) {
    throw new LeaderboardActionError(404, 'PLAYER_NOT_FOUND', 'Player not found');
  }

  const [allStats, minorGodRows, publicPolises, allianceRow, territoryRows] =
    await Promise.all([
      computeAllUsersStats(db),
      db
        .select({
          era: userMinorGods.era,
          minorGodId: userMinorGods.minorGodId,
        })
        .from(userMinorGods)
        .where(eq(userMinorGods.userId, userId))
        .orderBy(asc(userMinorGods.era)),
      db
        .select({
          id: polises.id,
          name: polises.name,
          isCapital: polises.isCapital,
          realm: polises.realm,
          era: polises.era,
          q: polises.q,
          r: polises.r,
          skinId: polises.skinId,
        })
        .from(polises)
        .where(eq(polises.userId, userId))
        .orderBy(asc(polises.createdAt)),
      db
        .select({
          id: alliances.id,
          name: alliances.name,
          tag: alliances.tag,
          bannerKey: alliances.bannerKey,
          role: allianceMembers.role,
        })
        .from(allianceMembers)
        .innerJoin(alliances, eq(allianceMembers.allianceId, alliances.id))
        .where(eq(allianceMembers.userId, userId))
        .limit(1)
        .then((rows) => rows[0] ?? null),
      db
        .select({
          id: worldTerritories.id,
          realm: worldTerritories.realm,
          q: worldTerritories.q,
          r: worldTerritories.r,
          type: worldTerritories.type,
          nameKey: worldTerritories.nameKey,
        })
        .from(worldTerritories)
        .where(eq(worldTerritories.ownerUserId, userId)),
    ]);

  const ranked = [...allStats].sort(
    (a, b) => b.overallPoints - a.overallPoints || a.username.localeCompare(b.username)
  );
  const rankIdx = ranked.findIndex((s) => s.userId === userId);
  const selfStats = rankIdx >= 0 ? ranked[rankIdx] : null;

  return {
    id: targetUser.id,
    username: targetUser.username,
    pantheon: {
      majorGod: targetUser.god,
      minorGods: minorGodRows.slice(0, 3).map((m) => ({
        era: m.era,
        minorGodId: m.minorGodId,
      })),
    },
    alliance: allianceRow,
    equippedFrame: targetUser.equippedFrame,
    equippedTitle: targetUser.equippedTitle,
    equippedTheme: targetUser.equippedTheme,
    glory: targetUser.glory,
    rank: rankIdx >= 0 ? rankIdx + 1 : ranked.length + 1,
    totalPlayers: Math.max(1, ranked.length),
    points: {
      overall: selfStats?.overallPoints ?? 0,
      economy: selfStats?.economyPoints ?? 0,
      military: selfStats?.militaryPoints ?? 0,
    },
    polisCount: publicPolises.length,
    polises: publicPolises,
    territoriesHeld: territoryRows,
    createdAt: targetUser.createdAt.toISOString(),
  };
}
