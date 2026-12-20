import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  CosmeticActionError,
  MAX_POLIS_NAME_LENGTH,
  MIN_POLIS_NAME_LENGTH,
  renamePolis,
} from '@/lib/game/cosmetics-actions';

const RenameBodySchema = z.strictObject({
  name: z.string().trim().min(MIN_POLIS_NAME_LENGTH).max(MAX_POLIS_NAME_LENGTH),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = RenameBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid polis name', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const updated = await renamePolis(db, user.id, id, parsed.data.name);
    return NextResponse.json(updated);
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
