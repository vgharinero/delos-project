import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  cancelMarketOffer,
  MarketActionError,
} from '@/lib/game/market-actions';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const result = await cancelMarketOffer(db, user.id, id);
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
