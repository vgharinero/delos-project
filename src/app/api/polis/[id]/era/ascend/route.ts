import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  ascendPolisEra,
  ProgressionActionError,
} from '@/lib/game/progression-actions';
import { MinorGodIdSchema } from '@/lib/game/registries';
import { userOwnsPolis } from '@/lib/game/server-state';

const ascendSchema = z.object({
  minorGodId: MinorGodIdSchema.optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: polisId } = await context.params;
  if (!(await userOwnsPolis(user.id, polisId))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: unknown = {};
  try {
    const rawText = await req.text();
    if (rawText.trim().length > 0) {
      body = JSON.parse(rawText);
    }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = ascendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid era ascension payload' },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await ascendPolisEra(
      db,
      user.id,
      polisId,
      parsed.data.minorGodId ?? null
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ProgressionActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
