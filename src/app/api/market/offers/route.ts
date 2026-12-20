import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { CoreResourceKeySchema } from '@/lib/game/market';
import {
  createMarketOffer,
  listMarketOffers,
  MarketActionError,
} from '@/lib/game/market-actions';

const CreateOfferSchema = z.object({
  sellerPolisId: z.string().min(1),
  offerResource: CoreResourceKeySchema,
  offerAmount: z.number().int().positive(),
  requestResource: CoreResourceKeySchema,
  requestAmount: z.number().int().positive(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await ensureDatabaseReady();
  const data = await listMarketOffers(db, user.id);
  return NextResponse.json(data);
}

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

  const parsed = CreateOfferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await createMarketOffer(db, user.id, parsed.data);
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
