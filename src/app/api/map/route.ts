import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { ensureDatabaseReady } from '@/db';
import { polises, users, worldPois, type RealmType } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { ALL_REALMS, REALMS } from '@/lib/game/constants';
import { getServerStatus } from '@/lib/game/server-state';

const VALID_REALMS = new Set<string>(ALL_REALMS.map((r) => r.id));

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
  const realm: RealmType = VALID_REALMS.has(requestedRealm)
    ? (requestedRealm as RealmType)
    : 'OLYMPUS';

  const db = await ensureDatabaseReady();

  const realmPolises = await db
    .select({
      id: polises.id,
      name: polises.name,
      isCapital: polises.isCapital,
      q: polises.q,
      r: polises.r,
      userId: polises.userId,
      username: users.username,
      god: users.god,
    })
    .from(polises)
    .innerJoin(users, eq(polises.userId, users.id))
    .where(eq(polises.realm, realm));

  const realmPois = await db
    .select()
    .from(worldPois)
    .where(eq(worldPois.realm, realm));

  return NextResponse.json({
    realm,
    realmMeta: REALMS[realm],
    mapSeed: status.config.mapSeed,
    fleetSpeed: status.config.fleetSpeed,
    polises: realmPolises.map((p) => ({
      ...p,
      isOwn: p.userId === user.id,
    })),
    pois: realmPois,
  });
}
