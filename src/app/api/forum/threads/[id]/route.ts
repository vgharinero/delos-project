import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  ForumActionError,
  getForumThreadDetail,
  moderateForumThread,
} from '@/lib/game/forum-actions';

const ModerateThreadBodySchema = z.object({
  pinned: z.boolean().optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const page = searchParams.get('page');
  const pageSize = searchParams.get('pageSize');

  try {
    const db = await ensureDatabaseReady();
    const result = await getForumThreadDetail(
      db,
      { id: user.id, role: user.role },
      id,
      { page, pageSize }
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ForumActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = ModerateThreadBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const updated = await moderateForumThread(
      db,
      { id: user.id, role: user.role },
      id,
      parsed.data
    );
    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof ForumActionError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    throw err;
  }
}
