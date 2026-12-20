import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { DoctrineIdSchema } from '@/lib/game/registries';
import {
  TerritoryActionError,
  updateTerritoryDoctrine,
} from '@/lib/game/territory-actions';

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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = DoctrineBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const result = await updateTerritoryDoctrine(
      db,
      user.id,
      id,
      parsed.data.doctrine
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof TerritoryActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
