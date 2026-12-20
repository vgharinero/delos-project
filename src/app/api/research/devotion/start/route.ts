import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  ProgressionActionError,
  startDevotionResearch,
} from '@/lib/game/progression-actions';
import { DevotionIdSchema } from '@/lib/game/registries';
import { userOwnsPolis } from '@/lib/game/server-state';

const startDevotionSchema = z.object({
  polisId: z.string().min(1),
  devotionId: DevotionIdSchema,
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

  const parsed = startDevotionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid devotion research request' },
      { status: 400 }
    );
  }

  if (!(await userOwnsPolis(user.id, parsed.data.polisId))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await startDevotionResearch(
      db,
      user.id,
      parsed.data.polisId,
      parsed.data.devotionId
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
