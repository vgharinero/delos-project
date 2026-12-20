import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  dispatchExpedition,
  MilitaryActionError,
} from '@/lib/game/military-actions';
import { DoctrineIdSchema, RealmIdSchema } from '@/lib/game/registries';

const DispatchBodySchema = z.object({
  originPolisId: z.string().min(1),
  missionType: z.enum([
    'ATTACK_PVE',
    'EXPLORE_RUINS',
    'ATTACK_PVP',
    'RAID_PVP',
    'SPY',
    'COLONIZE',
    'DEPLOY',
    'INTERCEPT',
    'GARRISON',
    'CAPTURE_TERRITORY',
    'ATTACK_SAC',
    'DEFEND_SAC',
    'TRANSPORT',
    'ATTACK_TITAN',
  ]),
  doctrine: DoctrineIdSchema,
  units: z.record(z.string(), z.number().int().nonnegative()),
  targetPoiId: z.string().min(1).optional(),
  targetPolisId: z.string().min(1).optional(),
  targetTerritoryId: z.string().min(1).optional(),
  targetExpeditionId: z.string().min(1).optional(),
  targetTitanId: z.string().min(1).optional(),
  sacGroupId: z.string().min(1).optional(),
  targetRealm: RealmIdSchema.optional(),
  targetQ: z.number().int().optional(),
  targetR: z.number().int().optional(),
  cargo: z
    .object({
      wood: z.number().int().nonnegative().optional(),
      stone: z.number().int().nonnegative().optional(),
      grain: z.number().int().nonnegative().optional(),
      gold: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = DispatchBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await dispatchExpedition(db, user.id, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof MilitaryActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
