import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  CosmeticActionError,
  MAX_POLIS_NOTES_LENGTH,
  updatePolisNotes,
} from '@/lib/game/cosmetics-actions';

const NotesBodySchema = z.strictObject({
  notes: z.string().max(MAX_POLIS_NOTES_LENGTH),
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

  const parsed = NotesBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid notes', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const updated = await updatePolisNotes(db, user.id, id, parsed.data.notes);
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
