import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { buildingQueues, polises, type BuildingType } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { BUILDINGS, MAX_BUILDING_QUEUE_ITEMS } from '@/lib/game/constants';
import {
  canAffordCost,
  getUpgradeCost,
  getUpgradeDurationSeconds,
} from '@/lib/game/engine';
import { BuildingIdSchema } from '@/lib/game/registries';
import { userOwnsPolis } from '@/lib/game/server-state';
import { syncPolisState } from '@/lib/game/sync';

const upgradeSchema = z.object({
  buildingType: BuildingIdSchema,
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: polisId } = await context.params;
  if (!(await userOwnsPolis(user.id, polisId))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = upgradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid building type' }, { status: 400 });
  }

  const buildingType = parsed.data.buildingType as BuildingType;

  // First sync polis state so completed builds and accrued resources are up to date
  const snapshot = await syncPolisState(polisId);
  if (!snapshot) {
    return NextResponse.json({ error: 'Polis not found' }, { status: 404 });
  }

  const db = await ensureDatabaseReady();
  const existingQueue = await db
    .select()
    .from(buildingQueues)
    .where(eq(buildingQueues.polisId, polisId))
    .orderBy(asc(buildingQueues.completesAt));

  if (existingQueue.length >= MAX_BUILDING_QUEUE_ITEMS) {
    return NextResponse.json(
      { error: 'Building queue is full' },
      { status: 409 }
    );
  }

  const currentBuilding = snapshot.buildings.find((b) => b.type === buildingType);
  if (!currentBuilding) {
    return NextResponse.json({ error: 'Unknown building' }, { status: 400 });
  }

  if (!currentBuilding.eraMet) {
    return NextResponse.json(
      { error: 'Era requirement not met' },
      { status: 400 }
    );
  }

  if (!currentBuilding.prerequisiteMet) {
    return NextResponse.json(
      { error: 'Prerequisites not met' },
      { status: 400 }
    );
  }

  const queuedSameType = existingQueue.filter(
    (q) => q.buildingType === buildingType
  );
  const highestQueued =
    queuedSameType.length > 0
      ? Math.max(...queuedSameType.map((q) => q.targetLevel))
      : currentBuilding.level;

  const targetLevel = highestQueued + 1;
  const def = BUILDINGS[buildingType];
  if (targetLevel > def.maxLevel) {
    return NextResponse.json({ error: 'Max level reached' }, { status: 400 });
  }

  const cost = getUpgradeCost(buildingType, targetLevel);
  if (!canAffordCost(snapshot.resources, cost)) {
    return NextResponse.json(
      { error: 'Insufficient resources' },
      { status: 400 }
    );
  }

  const agoraLevel =
    snapshot.buildings.find((b) => b.type === 'AGORA')?.level ?? 1;
  const durationSeconds = getUpgradeDurationSeconds(
    buildingType,
    targetLevel,
    snapshot.god,
    snapshot.serverSpeed.buildSpeed,
    agoraLevel,
    { realm: snapshot.realm }
  );

  const now = new Date();
  const lastCompletesAt =
    existingQueue.length > 0
      ? existingQueue[existingQueue.length - 1].completesAt
      : now;
  const startedAt =
    lastCompletesAt.getTime() > now.getTime() ? lastCompletesAt : now;
  const completesAt = new Date(startedAt.getTime() + durationSeconds * 1000);

  await db
    .update(polises)
    .set({
      wood: snapshot.resources.wood - cost.wood,
      stone: snapshot.resources.stone - cost.stone,
      grain: snapshot.resources.grain - cost.grain,
      gold: snapshot.resources.gold - cost.gold,
      lastSyncedAt: now,
    })
    .where(eq(polises.id, polisId));

  await db.insert(buildingQueues).values({
    id: crypto.randomUUID(),
    polisId,
    buildingType,
    targetLevel,
    startedAt,
    completesAt,
  });

  const updated = await syncPolisState(polisId);
  return NextResponse.json(updated);
}
