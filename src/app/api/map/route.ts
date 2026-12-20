import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { ensureDatabaseReady } from '@/db';
import { polises, users, worldPois, type RealmType } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { REALMS } from '@/lib/game/constants';
import { getRealmIslands } from '@/lib/game/map-generator';
import { getActiveMapExpeditions } from '@/lib/game/military-actions';
import {
  getPointsAndProtectionByUserIds,
  getUserColonizeSummary,
} from '@/lib/game/pvp-actions';
import { RealmIdSchema } from '@/lib/game/registries';
import { getServerStatus } from '@/lib/game/server-state';
import { syncRealmPoiRespawns } from '@/lib/game/sync';
import { getRealmTerritoriesSummary } from '@/lib/game/territory-actions';
import { getActiveRealmTitan } from '@/lib/game/titan-actions';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const status = await getServerStatus();
  if (!status.initialized || !status.config) {
    return NextResponse.json({ error: 'Server not initialized' }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const requestedRealm = searchParams.get('realm') ?? 'OLYMPUS';
  const parsedRealm = RealmIdSchema.safeParse(requestedRealm);
  const realm: RealmType = parsedRealm.success ? parsedRealm.data : 'OLYMPUS';

  const db = await ensureDatabaseReady();
  const now = new Date();

  // Lazily restore respawning POIs and advance any due active expeditions
  await syncRealmPoiRespawns(realm, { db, now });
  const [activeExpeditions, realmTitan] = await Promise.all([
    getActiveMapExpeditions(db, realm, now),
    getActiveRealmTitan(db, realm, now),
  ]);

  const realmPolises = await db
    .select({
      id: polises.id,
      name: polises.name,
      isCapital: polises.isCapital,
      era: polises.era,
      skinId: polises.skinId,
      q: polises.q,
      r: polises.r,
      userId: polises.userId,
      username: users.username,
      god: users.god,
    })
    .from(polises)
    .innerJoin(users, eq(polises.userId, users.id))
    .where(eq(polises.realm, realm));

  const [protectionMap, colonizeSummary, realmPois, territorySummary] =
    await Promise.all([
      getPointsAndProtectionByUserIds(
        db,
        realmPolises.map((p) => p.userId)
      ),
      getUserColonizeSummary(db, user.id),
      db.select().from(worldPois).where(eq(worldPois.realm, realm)),
      getRealmTerritoriesSummary(db, realm, status.config.mapSeed),
    ]);

  const islands = getRealmIslands(status.config.mapSeed, realm).map((island) => ({
    id: island.islandId,
    name: island.name,
    size: island.size,
    centroid: island.centroid,
  }));

  return NextResponse.json({
    realm,
    realmMeta: REALMS[realm],
    mapSeed: status.config.mapSeed,
    fleetSpeed: status.config.fleetSpeed,
    canColonize: colonizeSummary.canColonizeMore,
    colonization: colonizeSummary,
    islands,
    polises: realmPolises.map((p) => {
      const meta = protectionMap.get(p.userId);
      return {
        ...p,
        ownerUsername: p.username,
        isOwn: p.userId === user.id,
        newbieProtected: meta?.newbieProtected ?? false,
      };
    }),
    pois: realmPois,
    territories: territorySummary.territories,
    hegemon: territorySummary.hegemon,
    titan: realmTitan,
    expeditions: activeExpeditions,
  });
}
