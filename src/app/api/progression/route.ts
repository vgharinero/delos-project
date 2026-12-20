import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  getProgressionState,
  ProgressionActionError,
} from '@/lib/game/progression-actions';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const polisId = url.searchParams.get('polisId');

  try {
    const db = await ensureDatabaseReady();
    const state = await getProgressionState(db, user.id, polisId);
    return NextResponse.json(state);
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
