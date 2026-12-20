import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  getCombatReportsForUser,
  MilitaryActionError,
} from '@/lib/game/military-actions';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const limitParam = Number(url.searchParams.get('limit') ?? '40');
  const limit = Number.isFinite(limitParam) ? limitParam : 40;

  try {
    const db = await ensureDatabaseReady();
    const reports = await getCombatReportsForUser(db, user.id, limit);
    return NextResponse.json({ reports });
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
