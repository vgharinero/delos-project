import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { getTitansOverview } from '@/lib/game/titan-actions';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await ensureDatabaseReady();
  const overview = await getTitansOverview(db, user.id, new Date());
  return NextResponse.json(overview);
}
