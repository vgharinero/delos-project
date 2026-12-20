import { NextResponse } from 'next/server';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  getEspionageReportById,
  PvpActionError,
} from '@/lib/game/pvp-actions';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(req.url);
  const shareToken = url.searchParams.get('token');

  const user = await getCurrentUser();
  if (!user && !shareToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = await ensureDatabaseReady();
    const report = await getEspionageReportById(
      db,
      id,
      user?.id ?? null,
      shareToken
    );
    return NextResponse.json({ report });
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
