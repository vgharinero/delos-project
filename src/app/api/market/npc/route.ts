import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { CoreResourceKeySchema } from '@/lib/game/market';
import {
  executeNpcMarketExchange,
  MarketActionError,
} from '@/lib/game/market-actions';

const NpcExchangeSchema = z.object({
  polisId: z.string().min(1),
  giveResource: CoreResourceKeySchema,
  giveAmount: z.number().int().positive(),
  receiveResource: CoreResourceKeySchema,
  rate: z.number().min(2.5).max(3.0).optional(),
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

  const parsed = NpcExchangeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await executeNpcMarketExchange(db, user.id, parsed.data);
    return NextResponse.json(result);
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
