import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { ensureDatabaseReady } from '@/db';
import { polises } from '@/db/schema';
import { getCurrentUser } from '@/lib/auth';
import { syncPolisState } from '@/lib/game/sync';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = await ensureDatabaseReady();
  const userPolises = await db
    .select()
    .from(polises)
    .where(eq(polises.userId, user.id));

  if (userPolises.length === 0) {
    return NextResponse.json({ polises: [], active: null });
  }

  const capital = userPolises.find((p) => p.isCapital) ?? userPolises[0];
  const active = await syncPolisState(capital.id);

  return NextResponse.json({
    polises: userPolises.map((p) => ({
      id: p.id,
      name: p.name,
      isCapital: p.isCapital,
      realm: p.realm,
      q: p.q,
      r: p.r,
    })),
    active,
  });
}
