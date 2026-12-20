import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  AllianceActionError,
  reviewAllianceApplication,
} from '@/lib/game/alliance-actions';

const ReviewSchema = z.object({
  decision: z.enum(['ACCEPT', 'REJECT']),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; appId: string }> }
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

  const parsed = ReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id, appId } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const result = await reviewAllianceApplication(
      db,
      user.id,
      id,
      appId,
      parsed.data.decision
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
