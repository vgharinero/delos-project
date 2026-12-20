import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  cancelMilitaryQueueItem,
  MilitaryActionError,
} from '@/lib/game/military-actions';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; queueId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id, queueId } = await context.params;

  try {
    const db = await ensureDatabaseReady();
    const result = await cancelMilitaryQueueItem(db, user.id, id, queueId);
    return NextResponse.json(result);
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
