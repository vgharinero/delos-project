import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { withTransaction, type DelosDatabase } from '@/db';
import {
  allianceMembers,
  alliances,
  forumPosts,
  forumThreads,
  users,
} from '@/db/schema';
import {
  canCreateThreadInCategory,
  canEditForumPost,
  canModerateForum,
  canReplyToThread,
  canViewForumCategory,
  MAX_FORUM_TITLE_LENGTH,
  MIN_FORUM_TITLE_LENGTH,
  normalizeForumTitle,
  normalizePagination,
  prepareForumPostContent,
  type ForumCategory,
  type ForumEmbeds,
  type ForumUserRole,
} from './forum';

export class ForumActionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ForumActionError';
    this.status = status;
    this.code = code;
  }
}

export type ForumViewer = {
  id: string;
  role: ForumUserRole;
};

function parseEmbeds(raw: string): ForumEmbeds {
  try {
    const parsed = JSON.parse(raw);
    return {
      reports: Array.isArray(parsed?.reports) ? parsed.reports : [],
      espionage: Array.isArray(parsed?.espionage) ? parsed.espionage : [],
      coords: Array.isArray(parsed?.coords) ? parsed.coords : [],
    };
  } catch {
    return { reports: [], espionage: [], coords: [] };
  }
}

async function getUserAlliance(
  db: DelosDatabase,
  userId: string
): Promise<{ id: string; tag: string; name: string } | null> {
  const [row] = await db
    .select({
      id: alliances.id,
      tag: alliances.tag,
      name: alliances.name,
    })
    .from(allianceMembers)
    .innerJoin(alliances, eq(allianceMembers.allianceId, alliances.id))
    .where(eq(allianceMembers.userId, userId))
    .limit(1);

  return row ?? null;
}

export async function listForumThreads(
  db: DelosDatabase,
  viewer: ForumViewer,
  params: {
    category?: ForumCategory | null;
    allianceId?: string | null;
    page?: number | string | null;
    pageSize?: number | string | null;
  }
) {
  const userAlliance = await getUserAlliance(db, viewer.id);
  const isMod = canModerateForum(viewer.role);
  const { page, pageSize, offset } = normalizePagination({
    page: params.page,
    pageSize: params.pageSize,
  });

  if (params.category === 'ALLIANCE_PRIVATE') {
    const targetAllianceId = params.allianceId ?? userAlliance?.id ?? null;
    if (!targetAllianceId) {
      if (!isMod) {
        throw new ForumActionError(
          403,
          'ALLIANCE_MEMBERSHIP_REQUIRED',
          'You must belong to an alliance to view the private alliance forum'
        );
      }
    } else if (!isMod && targetAllianceId !== userAlliance?.id) {
      throw new ForumActionError(
        403,
        'FORBIDDEN',
        'Cannot view another alliance private forum'
      );
    }

    const conditions = [eq(forumThreads.category, 'ALLIANCE_PRIVATE')];
    if (targetAllianceId) {
      conditions.push(eq(forumThreads.allianceId, targetAllianceId));
    }
    if (!isMod) {
      conditions.push(eq(forumThreads.hidden, false));
    }

    const rows = await db
      .select({
        id: forumThreads.id,
        category: forumThreads.category,
        allianceId: forumThreads.allianceId,
        authorUserId: forumThreads.authorUserId,
        authorUsername: users.username,
        authorEquippedTitle: users.equippedTitle,
        authorEquippedFrame: users.equippedFrame,
        title: forumThreads.title,
        pinned: forumThreads.pinned,
        locked: forumThreads.locked,
        hidden: forumThreads.hidden,
        replyCount: forumThreads.replyCount,
        lastPostAt: forumThreads.lastPostAt,
        createdAt: forumThreads.createdAt,
      })
      .from(forumThreads)
      .innerJoin(users, eq(forumThreads.authorUserId, users.id))
      .where(and(...conditions))
      .orderBy(desc(forumThreads.pinned), desc(forumThreads.lastPostAt))
      .limit(pageSize + 1)
      .offset(offset);

    const hasMore = rows.length > pageSize;
    const sliced = hasMore ? rows.slice(0, pageSize) : rows;

    return {
      page,
      pageSize,
      hasMore,
      threads: sliced.map((r) => ({
        ...r,
        lastPostAt: r.lastPostAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  const conditions = [];
  if (params.category) {
    conditions.push(eq(forumThreads.category, params.category));
  } else {
    // Public index omits private alliance threads unless explicitly requested
    conditions.push(sql`${forumThreads.category} <> 'ALLIANCE_PRIVATE'`);
  }
  if (!isMod) {
    conditions.push(eq(forumThreads.hidden, false));
  }

  const rows = await db
    .select({
      id: forumThreads.id,
      category: forumThreads.category,
      allianceId: forumThreads.allianceId,
      authorUserId: forumThreads.authorUserId,
      authorUsername: users.username,
      authorEquippedTitle: users.equippedTitle,
      authorEquippedFrame: users.equippedFrame,
      title: forumThreads.title,
      pinned: forumThreads.pinned,
      locked: forumThreads.locked,
      hidden: forumThreads.hidden,
      replyCount: forumThreads.replyCount,
      lastPostAt: forumThreads.lastPostAt,
      createdAt: forumThreads.createdAt,
    })
    .from(forumThreads)
    .innerJoin(users, eq(forumThreads.authorUserId, users.id))
    .where(and(...conditions))
    .orderBy(desc(forumThreads.pinned), desc(forumThreads.lastPostAt))
    .limit(pageSize + 1)
    .offset(offset);

  const hasMore = rows.length > pageSize;
  const sliced = hasMore ? rows.slice(0, pageSize) : rows;

  return {
    page,
    pageSize,
    hasMore,
    threads: sliced.map((r) => ({
      ...r,
      lastPostAt: r.lastPostAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function createForumThread(
  db: DelosDatabase,
  user: ForumViewer,
  input: {
    category: ForumCategory;
    allianceId?: string | null;
    title: string;
    bodyMd: string;
  },
  now: Date = new Date()
) {
  const userAlliance = await getUserAlliance(db, user.id);
  const access = canCreateThreadInCategory({
    category: input.category,
    userRole: user.role,
    userAllianceId: userAlliance?.id ?? null,
    requestedAllianceId: input.allianceId ?? null,
  });

  if (!access.ok) {
    throw new ForumActionError(access.status, access.code, access.message);
  }

  const title = normalizeForumTitle(input.title);
  if (title.length < MIN_FORUM_TITLE_LENGTH || title.length > MAX_FORUM_TITLE_LENGTH) {
    throw new ForumActionError(
      400,
      'INVALID_TITLE',
      `Title must be between ${MIN_FORUM_TITLE_LENGTH} and ${MAX_FORUM_TITLE_LENGTH} characters`
    );
  }

  const content = prepareForumPostContent(input.bodyMd);
  if (!content.bodyMd) {
    throw new ForumActionError(400, 'EMPTY_BODY', 'Post body cannot be empty');
  }

  return withTransaction(db, async (tx) => {
    const threadId = crypto.randomUUID();
    const postId = crypto.randomUUID();

    const [thread] = await tx
      .insert(forumThreads)
      .values({
        id: threadId,
        category: input.category,
        allianceId: access.allianceId,
        authorUserId: user.id,
        title,
        pinned: false,
        locked: false,
        hidden: false,
        replyCount: 0,
        lastPostAt: now,
        createdAt: now,
      })
      .returning();

    const [firstPost] = await tx
      .insert(forumPosts)
      .values({
        id: postId,
        threadId,
        authorUserId: user.id,
        bodyMd: content.bodyMd,
        embedsJson: JSON.stringify(content.embeds),
        hidden: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return {
      thread: {
        ...thread,
        lastPostAt: thread.lastPostAt.toISOString(),
        createdAt: thread.createdAt.toISOString(),
      },
      firstPost: {
        id: firstPost.id,
        threadId: firstPost.threadId,
        authorUserId: firstPost.authorUserId,
        bodyMd: firstPost.bodyMd,
        embeds: content.embeds,
        hidden: firstPost.hidden,
        createdAt: firstPost.createdAt.toISOString(),
        updatedAt: firstPost.updatedAt.toISOString(),
      },
    };
  });
}

export async function getForumThreadDetail(
  db: DelosDatabase,
  viewer: ForumViewer,
  threadId: string,
  params?: {
    page?: number | string | null;
    pageSize?: number | string | null;
  }
) {
  const [thread] = await db
    .select({
      id: forumThreads.id,
      category: forumThreads.category,
      allianceId: forumThreads.allianceId,
      authorUserId: forumThreads.authorUserId,
      authorUsername: users.username,
      authorEquippedTitle: users.equippedTitle,
      authorEquippedFrame: users.equippedFrame,
      title: forumThreads.title,
      pinned: forumThreads.pinned,
      locked: forumThreads.locked,
      hidden: forumThreads.hidden,
      replyCount: forumThreads.replyCount,
      lastPostAt: forumThreads.lastPostAt,
      createdAt: forumThreads.createdAt,
    })
    .from(forumThreads)
    .innerJoin(users, eq(forumThreads.authorUserId, users.id))
    .where(eq(forumThreads.id, threadId))
    .limit(1);

  if (!thread) {
    throw new ForumActionError(404, 'THREAD_NOT_FOUND', 'Thread not found');
  }

  const userAlliance = await getUserAlliance(db, viewer.id);
  const allowed = canViewForumCategory({
    category: thread.category,
    userRole: viewer.role,
    userAllianceId: userAlliance?.id ?? null,
    threadAllianceId: thread.allianceId,
    hidden: thread.hidden,
  });

  if (!allowed) {
    throw new ForumActionError(
      thread.hidden ? 404 : 403,
      thread.hidden ? 'THREAD_NOT_FOUND' : 'FORBIDDEN',
      thread.hidden ? 'Thread not found' : 'Access denied'
    );
  }

  const isMod = canModerateForum(viewer.role);
  const { page, pageSize, offset } = normalizePagination({
    page: params?.page,
    pageSize: params?.pageSize,
  });

  const conditions = [eq(forumPosts.threadId, threadId)];
  if (!isMod) {
    conditions.push(eq(forumPosts.hidden, false));
  }

  const rows = await db
    .select({
      id: forumPosts.id,
      threadId: forumPosts.threadId,
      authorUserId: forumPosts.authorUserId,
      authorUsername: users.username,
      authorGod: users.god,
      authorEquippedTitle: users.equippedTitle,
      authorEquippedFrame: users.equippedFrame,
      bodyMd: forumPosts.bodyMd,
      embedsJson: forumPosts.embedsJson,
      hidden: forumPosts.hidden,
      createdAt: forumPosts.createdAt,
      updatedAt: forumPosts.updatedAt,
    })
    .from(forumPosts)
    .innerJoin(users, eq(forumPosts.authorUserId, users.id))
    .where(and(...conditions))
    .orderBy(asc(forumPosts.createdAt))
    .limit(pageSize + 1)
    .offset(offset);

  const hasMore = rows.length > pageSize;
  const sliced = hasMore ? rows.slice(0, pageSize) : rows;

  return {
    thread: {
      ...thread,
      lastPostAt: thread.lastPostAt.toISOString(),
      createdAt: thread.createdAt.toISOString(),
    },
    page,
    pageSize,
    hasMore,
    posts: sliced.map((p) => ({
      id: p.id,
      threadId: p.threadId,
      authorUserId: p.authorUserId,
      authorUsername: p.authorUsername,
      authorGod: p.authorGod,
      authorEquippedTitle: p.authorEquippedTitle,
      authorEquippedFrame: p.authorEquippedFrame,
      bodyMd: p.bodyMd,
      embeds: parseEmbeds(p.embedsJson),
      hidden: p.hidden,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    })),
  };
}

export async function createForumPost(
  db: DelosDatabase,
  user: ForumViewer,
  threadId: string,
  input: { bodyMd: string },
  now: Date = new Date()
) {
  const userAlliance = await getUserAlliance(db, user.id);
  const content = prepareForumPostContent(input.bodyMd);
  if (!content.bodyMd) {
    throw new ForumActionError(400, 'EMPTY_BODY', 'Post body cannot be empty');
  }

  return withTransaction(db, async (tx) => {
    const [thread] = await tx
      .select()
      .from(forumThreads)
      .where(eq(forumThreads.id, threadId))
      .limit(1);

    if (!thread) {
      throw new ForumActionError(404, 'THREAD_NOT_FOUND', 'Thread not found');
    }

    const access = canReplyToThread({
      category: thread.category,
      userRole: user.role,
      userAllianceId: userAlliance?.id ?? null,
      threadAllianceId: thread.allianceId,
      locked: thread.locked,
      hidden: thread.hidden,
    });

    if (!access.ok) {
      throw new ForumActionError(access.status, access.code, access.message);
    }

    const [created] = await tx
      .insert(forumPosts)
      .values({
        id: crypto.randomUUID(),
        threadId,
        authorUserId: user.id,
        bodyMd: content.bodyMd,
        embedsJson: JSON.stringify(content.embeds),
        hidden: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await tx
      .update(forumThreads)
      .set({
        replyCount: sql`${forumThreads.replyCount} + 1`,
        lastPostAt: now,
      })
      .where(eq(forumThreads.id, threadId));

    return {
      id: created.id,
      threadId: created.threadId,
      authorUserId: created.authorUserId,
      bodyMd: created.bodyMd,
      embeds: content.embeds,
      hidden: created.hidden,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  });
}

export async function moderateForumThread(
  db: DelosDatabase,
  user: ForumViewer,
  threadId: string,
  input: {
    pinned?: boolean;
    locked?: boolean;
    hidden?: boolean;
  }
) {
  if (!canModerateForum(user.role)) {
    throw new ForumActionError(
      403,
      'FORBIDDEN',
      'Only administrators can moderate forum threads'
    );
  }

  const updateSet: Partial<{
    pinned: boolean;
    locked: boolean;
    hidden: boolean;
  }> = {};
  if (input.pinned !== undefined) updateSet.pinned = input.pinned;
  if (input.locked !== undefined) updateSet.locked = input.locked;
  if (input.hidden !== undefined) updateSet.hidden = input.hidden;

  if (Object.keys(updateSet).length === 0) {
    throw new ForumActionError(
      400,
      'NO_CHANGES',
      'At least one moderation flag must be provided'
    );
  }

  const [updated] = await db
    .update(forumThreads)
    .set(updateSet)
    .where(eq(forumThreads.id, threadId))
    .returning();

  if (!updated) {
    throw new ForumActionError(404, 'THREAD_NOT_FOUND', 'Thread not found');
  }

  return {
    ...updated,
    lastPostAt: updated.lastPostAt.toISOString(),
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function updateForumPost(
  db: DelosDatabase,
  user: ForumViewer,
  postId: string,
  input: {
    bodyMd?: string;
    hidden?: boolean;
  },
  now: Date = new Date()
) {
  const isMod = canModerateForum(user.role);

  const [post] = await db
    .select()
    .from(forumPosts)
    .where(eq(forumPosts.id, postId))
    .limit(1);

  if (!post) {
    throw new ForumActionError(404, 'POST_NOT_FOUND', 'Post not found');
  }

  const [thread] = await db
    .select()
    .from(forumThreads)
    .where(eq(forumThreads.id, post.threadId))
    .limit(1);

  if (!thread) {
    throw new ForumActionError(404, 'THREAD_NOT_FOUND', 'Thread not found');
  }

  if (input.hidden !== undefined && !isMod) {
    throw new ForumActionError(
      403,
      'FORBIDDEN',
      'Only administrators can hide or unhide posts'
    );
  }

  if (input.bodyMd !== undefined) {
    const canEdit = canEditForumPost({
      authorUserId: post.authorUserId,
      viewerUserId: user.id,
      userRole: user.role,
      postHidden: post.hidden,
      threadLocked: thread.locked,
    });
    if (!canEdit) {
      throw new ForumActionError(
        403,
        'FORBIDDEN',
        'You do not have permission to edit this post'
      );
    }
  }

  const updateSet: {
    bodyMd?: string;
    embedsJson?: string;
    hidden?: boolean;
    updatedAt: Date;
  } = {
    updatedAt: now,
  };

  let embeds = parseEmbeds(post.embedsJson);
  if (input.bodyMd !== undefined) {
    const content = prepareForumPostContent(input.bodyMd);
    if (!content.bodyMd) {
      throw new ForumActionError(400, 'EMPTY_BODY', 'Post body cannot be empty');
    }
    updateSet.bodyMd = content.bodyMd;
    updateSet.embedsJson = JSON.stringify(content.embeds);
    embeds = content.embeds;
  }

  if (input.hidden !== undefined) {
    updateSet.hidden = input.hidden;
  }

  const [updated] = await db
    .update(forumPosts)
    .set(updateSet)
    .where(eq(forumPosts.id, postId))
    .returning();

  return {
    id: updated.id,
    threadId: updated.threadId,
    authorUserId: updated.authorUserId,
    bodyMd: updated.bodyMd,
    embeds,
    hidden: updated.hidden,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}
