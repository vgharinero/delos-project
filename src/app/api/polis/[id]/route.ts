import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { userOwnsPolis } from '@/lib/game/server-state';
import { syncPolisState } from '@/lib/game/sync';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!(await userOwnsPolis(user.id, id))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const snapshot = await syncPolisState(id);
  if (!snapshot) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json(snapshot);
}
