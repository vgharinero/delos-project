import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  MilitaryActionError,
  setPolisDefensiveDoctrine,
} from '@/lib/game/military-actions';
import { DoctrineIdSchema } from '@/lib/game/registries';

const DoctrineBodySchema = z.object({
  doctrine: DoctrineIdSchema,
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

  const parsed = DoctrineBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid doctrine', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const updated = await setPolisDefensiveDoctrine(
      db,
      user.id,
      id,
      parsed.data.doctrine
    );
    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof MilitaryActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
