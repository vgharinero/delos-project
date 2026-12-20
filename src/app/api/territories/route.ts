import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { RealmIdSchema, type RealmId } from '@/lib/game/registries';
import { getServerStatus } from '@/lib/game/server-state';
import { getRealmTerritoriesSummary } from '@/lib/game/territory-actions';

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
  const realm: RealmId = parsedRealm.success ? parsedRealm.data : 'OLYMPUS';

  const db = await ensureDatabaseReady();
  const summary = await getRealmTerritoriesSummary(
    db,
    realm,
    status.config.mapSeed
  );

  return NextResponse.json(summary);
}
