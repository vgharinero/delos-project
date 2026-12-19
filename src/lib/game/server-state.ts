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
import { ALL_BUILDINGS, GODS, STARTER_BUILDING_LEVELS } from './constants';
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
