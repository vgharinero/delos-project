import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  AllianceActionError,
  contributeToAllianceTreasury,
} from '@/lib/game/alliance-actions';

const TreasurySchema = z.object({
  polisId: z.string().min(1),
  wood: z.number().int().nonnegative().optional(),
  stone: z.number().int().nonnegative().optional(),
  grain: z.number().int().nonnegative().optional(),
  gold: z.number().int().nonnegative().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const parsed = TreasurySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const result = await contributeToAllianceTreasury(
      db,
      user.id,
      id,
      parsed.data
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof AllianceActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
