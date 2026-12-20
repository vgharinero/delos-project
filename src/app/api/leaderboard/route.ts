import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  getLeaderboard,
  LeaderboardCategorySchema,
} from '@/lib/game/leaderboard-actions';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawCategory = searchParams.get('category') ?? 'overall';
  const parsedCategory = LeaderboardCategorySchema.safeParse(rawCategory);
  if (!parsedCategory.success) {
    return NextResponse.json(
      { error: 'Invalid leaderboard category' },
      { status: 400 }
    );
  }

  const rawLimit = Number(searchParams.get('limit') ?? 50);
  const limit = Number.isFinite(rawLimit) ? rawLimit : 50;

  const db = await ensureDatabaseReady();
  const result = await getLeaderboard(db, {
    category: parsedCategory.data,
    limit,
  });
  return NextResponse.json(result);
}
