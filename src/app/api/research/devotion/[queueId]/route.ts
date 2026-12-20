import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  cancelDevotionResearch,
  ProgressionActionError,
} from '@/lib/game/progression-actions';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ queueId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { queueId } = await context.params;
  if (!queueId) {
    return NextResponse.json({ error: 'Invalid queue ID' }, { status: 400 });
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await cancelDevotionResearch(db, user.id, queueId);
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
