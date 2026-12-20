import { z } from 'zod';
import {
  extractDelosEmbeds,
  MAX_MARKDOWN_LENGTH,
  sanitizeMarkdown,
} from './markdown';

export const FORUM_CATEGORIES = [
  'ANNOUNCEMENTS',
  'DIPLOMACY',
  'HALL_OF_BATTLES',
  'MARKET',
  'TAVERN',
  'ALLIANCE_PRIVATE',
] as const;

export const ForumCategorySchema = z.enum(FORUM_CATEGORIES);
export type ForumCategory = z.infer<typeof ForumCategorySchema>;

export const MAX_FORUM_TITLE_LENGTH = 120;
export const MIN_FORUM_TITLE_LENGTH = 3;
export const MAX_FORUM_PAGE_SIZE = 50;
export const DEFAULT_FORUM_PAGE_SIZE = 20;

export type ForumUserRole = 'ADMIN' | 'PLAYER';

export type ForumEmbeds = {
  reports: string[];
  espionage: string[];
  coords: string[];
};

export function canModerateForum(userRole: ForumUserRole): boolean {
  return userRole === 'ADMIN';
}

export function canViewForumCategory(params: {
  category: ForumCategory;
  userRole: ForumUserRole;
  userAllianceId: string | null;
  threadAllianceId?: string | null;
  hidden?: boolean;
}): boolean {
  if (params.hidden && !canModerateForum(params.userRole)) {
    return false;
  }
  if (params.category === 'ALLIANCE_PRIVATE') {
    if (canModerateForum(params.userRole)) {
      return true;
    }
    if (!params.userAllianceId) {
      return false;
    }
    if (params.threadAllianceId !== undefined) {
      return (
        params.threadAllianceId !== null &&
        params.threadAllianceId === params.userAllianceId
      );
    }
    return true;
  }
  return true;
}

export function canCreateThreadInCategory(params: {
  category: ForumCategory;
  userRole: ForumUserRole;
  userAllianceId: string | null;
  requestedAllianceId?: string | null;
}): { ok: true; allianceId: string | null } | { ok: false; status: number; code: string; message: string } {
  if (params.category === 'ANNOUNCEMENTS') {
    if (!canModerateForum(params.userRole)) {
      return {
        ok: false,
        status: 403,
        code: 'ANNOUNCEMENTS_ADMIN_ONLY',
        message: 'Only administrators can post in Announcements',
      };
    }
    return { ok: true, allianceId: null };
  }

  if (params.category === 'ALLIANCE_PRIVATE') {
    if (!params.userAllianceId) {
      return {
        ok: false,
        status: 403,
        code: 'ALLIANCE_MEMBERSHIP_REQUIRED',
        message: 'You must belong to an alliance to post in the private alliance forum',
      };
    }
    if (
      params.requestedAllianceId &&
      params.requestedAllianceId !== params.userAllianceId
    ) {
      return {
        ok: false,
        status: 403,
        code: 'ALLIANCE_MISMATCH',
        message: 'Cannot post to another alliance private forum',
      };
    }
    return { ok: true, allianceId: params.userAllianceId };
  }

  return { ok: true, allianceId: null };
}

export function canReplyToThread(params: {
  category: ForumCategory;
  userRole: ForumUserRole;
  userAllianceId: string | null;
  threadAllianceId: string | null;
  locked: boolean;
  hidden: boolean;
}): { ok: true } | { ok: false; status: number; code: string; message: string } {
  const isMod = canModerateForum(params.userRole);

  if (params.hidden && !isMod) {
    return {
      ok: false,
      status: 404,
      code: 'THREAD_NOT_FOUND',
      message: 'Thread not found',
    };
  }

  if (params.category === 'ALLIANCE_PRIVATE' && !isMod) {
    if (!params.userAllianceId || params.userAllianceId !== params.threadAllianceId) {
      return {
        ok: false,
        status: 403,
        code: 'ALLIANCE_MEMBERSHIP_REQUIRED',
        message: 'Only members of this alliance can reply in this thread',
      };
    }
  }

  if (params.category === 'ANNOUNCEMENTS' && !isMod) {
    // Announcements threads remain writable only by admins
    return {
      ok: false,
      status: 403,
      code: 'ANNOUNCEMENTS_ADMIN_ONLY',
      message: 'Only administrators can reply in Announcements',
    };
  }

  if (params.locked && !isMod) {
    return {
      ok: false,
      status: 403,
      code: 'THREAD_LOCKED',
      message: 'This thread is locked',
    };
  }

  return { ok: true };
}

export function canEditForumPost(params: {
  authorUserId: string;
  viewerUserId: string;
  userRole: ForumUserRole;
  postHidden: boolean;
  threadLocked: boolean;
}): boolean {
  if (canModerateForum(params.userRole)) return true;
  if (params.postHidden || params.threadLocked) return false;
  return params.authorUserId === params.viewerUserId;
}

export function normalizeForumTitle(raw: string): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function prepareForumPostContent(rawBodyMd: string): {
  bodyMd: string;
  embeds: ForumEmbeds;
} {
  const safe = sanitizeMarkdown(rawBodyMd).slice(0, MAX_MARKDOWN_LENGTH);
  const embeds = extractDelosEmbeds(safe);
  return {
    bodyMd: safe,
    embeds,
  };
}

export function normalizePagination(params: {
  page?: number | string | null;
  pageSize?: number | string | null;
}): { page: number; pageSize: number; offset: number } {
  const rawPage = Number(params.page ?? 1);
  const rawPageSize = Number(params.pageSize ?? DEFAULT_FORUM_PAGE_SIZE);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(MAX_FORUM_PAGE_SIZE, Math.floor(rawPageSize))
      : DEFAULT_FORUM_PAGE_SIZE;
  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}
