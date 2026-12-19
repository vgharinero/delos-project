import { NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { ensureDatabaseReady } from '@/db';
import { buildingQueues, polises } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { getUpgradeCost } from '@/lib/game/engine';
import { userOwnsPolis } from '@/lib/game/server-state';
import { syncPolisState } from '@/lib/game/sync';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; queueId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: polisId, queueId } = await context.params;
  if (!(await userOwnsPolis(user.id, polisId))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const snapshot = await syncPolisState(polisId);
  if (!snapshot) {
    return NextResponse.json({ error: 'Polis not found' }, { status: 404 });
  }

  const db = await ensureDatabaseReady();
  const [queueItem] = await db
    .select()
    .from(buildingQueues)
    .where(
      and(eq(buildingQueues.id, queueId), eq(buildingQueues.polisId, polisId))
    )
    .limit(1);

  if (!queueItem) {
    return NextResponse.json(
      { error: 'Queue item not found' },
      { status: 404 }
    );
  }

  const cost = getUpgradeCost(queueItem.buildingType, queueItem.targetLevel);
  const refundWood = Math.floor(cost.wood * 0.8);
  const refundStone = Math.floor(cost.stone * 0.8);
  const refundGrain = Math.floor(cost.grain * 0.8);
  const refundGold = Math.floor(cost.gold * 0.8);

  const canceledDurationMs =
    queueItem.completesAt.getTime() - queueItem.startedAt.getTime();

  await db.delete(buildingQueues).where(eq(buildingQueues.id, queueId));

  // Shift any subsequent queued item forward
  const remaining = await db
    .select()
    .from(buildingQueues)
    .where(eq(buildingQueues.polisId, polisId))
    .orderBy(asc(buildingQueues.completesAt));

  for (const item of remaining) {
    if (item.startedAt.getTime() > queueItem.startedAt.getTime()) {
      await db
        .update(buildingQueues)
        .set({
          startedAt: new Date(item.startedAt.getTime() - canceledDurationMs),
          completesAt: new Date(item.completesAt.getTime() - canceledDurationMs),
        })
        .where(eq(buildingQueues.id, item.id));
    }
  }

  await db
    .update(polises)
    .set({
      wood: Math.min(
        snapshot.storageCapacity.wood,
        snapshot.resources.wood + refundWood
      ),
      stone: Math.min(
        snapshot.storageCapacity.stone,
        snapshot.resources.stone + refundStone
      ),
      grain: Math.min(
        snapshot.storageCapacity.grain,
        snapshot.resources.grain + refundGrain
      ),
      gold: Math.min(
        snapshot.storageCapacity.gold,
        snapshot.resources.gold + refundGold
      ),
    })
    .where(eq(polises.id, polisId));

  const updated = await syncPolisState(polisId);
  return NextResponse.json(updated);
}
