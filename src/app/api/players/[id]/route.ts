import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  getPublicPlayerProfile,
  LeaderboardActionError,
} from '@/lib/game/leaderboard-actions';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const db = await ensureDatabaseReady();
    const profile = await getPublicPlayerProfile(db, id);
    return NextResponse.json(profile);
  } catch (err) {
    if (err instanceof LeaderboardActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
