import { and, eq } from 'drizzle-orm';
import { ensureDatabaseReady } from '@/db';
import {
  buildings,
  polises,
  serverConfig,
  users,
  worldPois,
  type GodType,
  type RealmType,
} from '@/db/schema';
import {
  ALL_BUILDINGS,
  BUILDINGS,
  GODS,
  STARTER_BUILDING_LEVELS,
} from './constants';
import { getUpgradeCost } from './engine';
import { findSpawnHex, hexKey } from './map-generator';

export async function getServerStatus() {
  const db = await ensureDatabaseReady();
  const [config] = await db
    .select()
    .from(serverConfig)
    .where(eq(serverConfig.id, 'default'))
    .limit(1);

  if (!config) {
    return { initialized: false as const, config: null };
  }

  return { initialized: true as const, config };
}

export async function createCapitalPolisForUser(params: {
  userId: string;
  username: string;
  god: GodType;
  polisName?: string;
  mapSeed: string;
}): Promise<{ id: string; realm: RealmType; q: number; r: number }> {
  const db = await ensureDatabaseReady();
  const realm = GODS[params.god].realm;

  const [existingPolises, existingPois] = await Promise.all([
    db
      .select({ q: polises.q, r: polises.r })
      .from(polises)
      .where(eq(polises.realm, realm)),
    db
      .select({ q: worldPois.q, r: worldPois.r })
      .from(worldPois)
      .where(eq(worldPois.realm, realm)),
  ]);

  const occupied = new Set<string>();
  for (const p of existingPolises) occupied.add(hexKey(p.q, p.r));
  for (const p of existingPois) occupied.add(hexKey(p.q, p.r));

  const { q, r } = findSpawnHex(params.mapSeed, realm, occupied, params.username);
  const polisId = crypto.randomUUID();

  await db.insert(polises).values({
    id: polisId,
    userId: params.userId,
    name: params.polisName?.trim() || `${params.username}'s Polis`,
    isCapital: true,
    realm,
    era: 1,
    q,
    r,
    wood: 500,
    stone: 400,
    grain: 500,
    gold: 150,
    faith: 25,
    lastSyncedAt: new Date(),
  });

  await db.insert(buildings).values(
    ALL_BUILDINGS.map((def) => ({
      id: crypto.randomUUID(),
      polisId,
      type: def.id,
      level: STARTER_BUILDING_LEVELS[def.id] ?? 0,
    }))
  );

  return { id: polisId, realm, q, r };
}

export async function countUsersAndPolises() {
  const db = await ensureDatabaseReady();
  const allUsers = await db.select({ id: users.id }).from(users);
  const allPolises = await db.select({ id: polises.id }).from(polises);
  return {
    playerCount: allUsers.length,
    polisCount: allPolises.length,
  };
}

export async function userOwnsPolis(userId: string, polisId: string) {
  const db = await ensureDatabaseReady();
  const [row] = await db
    .select({ id: polises.id })
    .from(polises)
    .where(and(eq(polises.id, polisId), eq(polises.userId, userId)))
    .limit(1);
  return Boolean(row);
}

export type PlayerRankingSummary = {
  rank: number;
  totalPlayers: number;
  points: number;
  pointsToNextRank: number | null;
  breakdown: {
    buildings: number;
    research: number;
    army: number;
    fleet: number;
    defense: number;
  };
};

export async function computePlayerRanking(
  userId: string
): Promise<PlayerRankingSummary> {
  const db = await ensureDatabaseReady();

  const [allUsers, allPolises, allBuildings] = await Promise.all([
    db.select({ id: users.id }).from(users),
    db.select({ id: polises.id, userId: polises.userId }).from(polises),
    db
      .select({
        polisId: buildings.polisId,
        type: buildings.type,
        level: buildings.level,
      })
      .from(buildings),
  ]);

  const ownerByPolis = new Map<string, string>();
  for (const p of allPolises) {
    ownerByPolis.set(p.id, p.userId);
  }

  const buildingPointsByUser = new Map<string, number>();
  for (const u of allUsers) {
    buildingPointsByUser.set(u.id, 0);
  }

  for (const b of allBuildings) {
    const ownerId = ownerByPolis.get(b.polisId);
    if (!ownerId || b.level <= 0 || !(b.type in BUILDINGS)) continue;

    let costSum = 0;
    for (let lvl = 1; lvl <= b.level; lvl++) {
      const c = getUpgradeCost(b.type, lvl);
      costSum += c.wood + c.stone + c.grain + c.gold;
    }
    buildingPointsByUser.set(
      ownerId,
      (buildingPointsByUser.get(ownerId) ?? 0) + costSum
    );
  }

  const ranked = allUsers
    .map((u) => {
      const buildingPts = Math.floor((buildingPointsByUser.get(u.id) ?? 0) / 100);
      return {
        userId: u.id,
        buildings: buildingPts,
        total: buildingPts,
      };
    })
    .sort((a, b) => b.total - a.total || a.userId.localeCompare(b.userId));

  const idx = ranked.findIndex((entry) => entry.userId === userId);
  const current = idx >= 0 ? ranked[idx] : { buildings: 0, total: 0 };
  const rank = idx >= 0 ? idx + 1 : ranked.length + 1;
  const above = idx > 0 ? ranked[idx - 1] : null;

  return {
    rank,
    totalPlayers: Math.max(1, ranked.length),
    points: current.total,
    pointsToNextRank: above ? Math.max(0, above.total - current.total) : null,
    breakdown: {
      buildings: current.buildings,
      research: 0,
      army: 0,
      fleet: 0,
      defense: 0,
    },
  };
}
