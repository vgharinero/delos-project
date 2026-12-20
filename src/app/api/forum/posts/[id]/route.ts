import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  ForumActionError,
  updateForumPost,
} from '@/lib/game/forum-actions';
import { MAX_MARKDOWN_LENGTH } from '@/lib/game/markdown';

const PatchPostBodySchema = z
  .object({
    bodyMd: z.string().min(1).max(MAX_MARKDOWN_LENGTH).optional(),
    hidden: z.boolean().optional(),
  })
  .refine((v) => v.bodyMd !== undefined || v.hidden !== undefined, {
    message: 'Must provide bodyMd or hidden',
  });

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

  const parsed = PatchPostBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const updated = await updateForumPost(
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
