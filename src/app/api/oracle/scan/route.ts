import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import { PvpActionError, scanOracleMovements } from '@/lib/game/pvp-actions';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const polisId = url.searchParams.get('polisId')?.trim();
  if (!polisId) {
    return NextResponse.json(
      { error: 'polisId query parameter is required', code: 'POLIS_ID_REQUIRED' },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await scanOracleMovements(db, user.id, polisId);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PvpActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
