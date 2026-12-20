import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  dispatchMarketTransport,
  MarketActionError,
} from '@/lib/game/market-actions';

const TransportSchema = z.object({
  originPolisId: z.string().min(1),
  targetPolisId: z.string().min(1),
  cargo: z.object({
    wood: z.number().int().nonnegative().optional(),
    stone: z.number().int().nonnegative().optional(),
    grain: z.number().int().nonnegative().optional(),
    gold: z.number().int().nonnegative().optional(),
  }),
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

  const parsed = TransportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await dispatchMarketTransport(db, user.id, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof MarketActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
