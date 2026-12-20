import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  getTerritoryDetail,
  TerritoryActionError,
} from '@/lib/game/territory-actions';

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
    const detail = await getTerritoryDetail(db, id, user.id);
    return NextResponse.json(detail);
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
