import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { serverConfig } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { NightTruceModeSchema } from '@/lib/game/registries';
import { getServerStatus } from '@/lib/game/server-state';

const patchSchema = z.object({
  universeName: z.string().trim().min(2).max(40).optional(),
  resourceSpeed: z.number().min(0.5).max(500).optional(),
  buildSpeed: z.number().min(0.5).max(500).optional(),
  fleetSpeed: z.number().min(0.5).max(200).optional(),
  nightTruceEnabled: z.boolean().optional(),
  nightTruceMode: NightTruceModeSchema.optional(),
  nightTruceStartHour: z.number().int().min(0).max(23).optional(),
  nightTruceEndHour: z.number().int().min(0).max(23).optional(),
  newbieProtectionEnabled: z.boolean().optional(),
  newbieProtectionMaxPoints: z.number().int().min(0).max(1000000).optional(),
  newbieProtectionRatio: z.number().min(0.01).max(1).optional(),
  antiBashingEnabled: z.boolean().optional(),
  antiBashingMaxAttacksPerDay: z.number().int().min(1).max(100).optional(),
  basePolisCap: z.number().int().min(1).max(20).optional(),
  maxPolisCap: z.number().int().min(1).max(50).optional(),
  marketMinRatio: z.number().min(0.1).max(1).optional(),
  marketMaxRatio: z.number().min(1).max(10).optional(),
  npcDailyCapPerMarketLevel: z.number().int().min(50).max(100000).optional(),
  antiPushingMaxDailyGift: z.number().int().min(0).max(1000000).optional(),
  universeMode: z.enum(['CONTINUOUS', 'SEASON']).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const status = await getServerStatus();
  if (!status.initialized || !status.config) {
    return NextResponse.json({ error: 'Not initialized' }, { status: 404 });
  }

  return NextResponse.json(status.config);
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid configuration', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updatePayload = { ...parsed.data };
  if (updatePayload.nightTruceMode !== undefined) {
    updatePayload.nightTruceEnabled = updatePayload.nightTruceMode !== 'OFF';
  } else if (updatePayload.nightTruceEnabled !== undefined) {
    updatePayload.nightTruceMode = updatePayload.nightTruceEnabled
      ? 'STRICT_BLOCK'
      : 'OFF';
  }

  const db = await ensureDatabaseReady();
  const [updated] = await db
    .update(serverConfig)
    .set(updatePayload)
    .where(eq(serverConfig.id, 'default'))
    .returning();

  return NextResponse.json(updated);
}
