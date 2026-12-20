import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { RealmIdSchema } from '@/lib/game/registries';
import { spawnWorldTitan, TitanActionError } from '@/lib/game/titan-actions';
import { TitanKeySchema } from '@/lib/game/titans';

const SpawnTitanBodySchema = z.object({
  titanKey: TitanKeySchema,
  realm: RealmIdSchema.optional(),
  q: z.number().int().optional(),
  r: z.number().int().optional(),
  maxHp: z.number().int().min(100).max(50_000_000).optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = SpawnTitanBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid titan payload', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const titan = await spawnWorldTitan(db, {
      titanKey: parsed.data.titanKey,
      realm: parsed.data.realm,
      q: parsed.data.q,
      r: parsed.data.r,
      maxHp: parsed.data.maxHp,
      startsAt: new Date(parsed.data.startsAt),
      endsAt: new Date(parsed.data.endsAt),
    });
    return NextResponse.json({ titan }, { status: 201 });
  } catch (err) {
    if (err instanceof TitanActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
