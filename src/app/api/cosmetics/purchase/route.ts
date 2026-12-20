import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  CosmeticActionError,
  purchaseCosmetic,
} from '@/lib/game/cosmetics-actions';

const PurchaseBodySchema = z.strictObject({
  cosmeticId: z.string().min(1).max(64),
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

  const parsed = PurchaseBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await purchaseCosmetic(db, user.id, parsed.data.cosmeticId);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof CosmeticActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
