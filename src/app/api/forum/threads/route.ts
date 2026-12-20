import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureDatabaseReady } from '@/db';
import { getCurrentUser } from '@/lib/auth';
import {
  ForumCategorySchema,
  MAX_FORUM_TITLE_LENGTH,
  MIN_FORUM_TITLE_LENGTH,
} from '@/lib/game/forum';
import {
  createForumThread,
  ForumActionError,
  listForumThreads,
} from '@/lib/game/forum-actions';
import { MAX_MARKDOWN_LENGTH } from '@/lib/game/markdown';

const CreateThreadBodySchema = z.object({
  category: ForumCategorySchema,
  allianceId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(MIN_FORUM_TITLE_LENGTH).max(MAX_FORUM_TITLE_LENGTH),
  bodyMd: z.string().min(1).max(MAX_MARKDOWN_LENGTH),
});

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawCategory = searchParams.get('category');
  let category: z.infer<typeof ForumCategorySchema> | null = null;
  if (rawCategory) {
    const parsedCat = ForumCategorySchema.safeParse(rawCategory);
    if (!parsedCat.success) {
      return NextResponse.json(
        { error: 'Invalid forum category' },
        { status: 400 }
      );
    }
    category = parsedCat.data;
  }

  const allianceId = searchParams.get('allianceId');
  const page = searchParams.get('page');
  const pageSize = searchParams.get('pageSize');

  try {
    const db = await ensureDatabaseReady();
    const result = await listForumThreads(
      db,
      { id: user.id, role: user.role },
      { category, allianceId, page, pageSize }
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

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = CreateThreadBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const db = await ensureDatabaseReady();
    const result = await createForumThread(
      db,
      { id: user.id, role: user.role },
      parsed.data
    );
    return NextResponse.json(result, { status: 201 });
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
