'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Archive,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  ScrollText,
  Send,
  Shield,
  Swords,
  Unlock,
} from 'lucide-react';
import { Badge, Button, Surface, TextInput } from '@/components/ds';
import { getPlayerAvatarPath } from '@/lib/game/art';
import type { ForumCategory } from '@/lib/game/forum';
import { formatCanonicalCoord } from '@/lib/game/map-generator';
import type { GodType } from '@/db/schema';
import { CombatReportModal } from './CombatReportModal';
import { EspionageReportModal } from './EspionageReportModal';
import { usePolis } from './PolisProvider';
import { SafeMarkdown } from './SafeMarkdown';
import type { CombatReportView, EspionageReportView } from './military-types';

type ForumViewTab = ForumCategory | 'REPORTS_ARCHIVE';

type ThreadSummary = {
  id: string;
  category: ForumCategory;
  allianceId: string | null;
  authorUserId: string;
  authorUsername: string;
  authorEquippedTitle: string | null;
  authorEquippedFrame: string | null;
  title: string;
  pinned: boolean;
  locked: boolean;
  hidden: boolean;
  replyCount: number;
  lastPostAt: string;
  createdAt: string;
};

type ThreadPost = {
  id: string;
  threadId: string;
  authorUserId: string;
  authorUsername: string;
  authorGod: string;
  authorEquippedTitle: string | null;
  authorEquippedFrame: string | null;
  bodyMd: string;
  embeds: {
    reports: string[];
    espionage: string[];
    coords: string[];
  };
  hidden: boolean;
  createdAt: string;
  updatedAt: string;
};

type ThreadDetail = {
  thread: ThreadSummary;
  page: number;
  pageSize: number;
  hasMore: boolean;
  posts: ThreadPost[];
};

const PUBLIC_CATEGORIES: ForumCategory[] = [
  'ANNOUNCEMENTS',
  'DIPLOMACY',
  'HALL_OF_BATTLES',
  'MARKET',
  'TAVERN',
];

function parseCategoryParam(raw: string | null): ForumCategory | null {
  if (!raw) return null;
  const upper = raw.toUpperCase();
  if (
    upper === 'ANNOUNCEMENTS' ||
    upper === 'DIPLOMACY' ||
    upper === 'HALL_OF_BATTLES' ||
    upper === 'MARKET' ||
    upper === 'TAVERN' ||
    upper === 'ALLIANCE_PRIVATE'
  ) {
    return upper as ForumCategory;
  }
  return null;
}

export function ForumCockpit() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('forum');
  const tCos = useTranslations('cosmetics');
  const tRealms = useTranslations('realms');
  const tMap = useTranslations('map');
  const { snapshot, userRole, username, pushToast } = usePolis();

  const isAdmin = userRole === 'ADMIN';

  const deepLinkCategory = useMemo(
    () => parseCategoryParam(searchParams.get('category')),
    [searchParams]
  );
  const deepLinkEmbed = searchParams.get('embed');

  const [activeTab, setActiveTab] = useState<ForumViewTab>(
    deepLinkCategory ?? 'HALL_OF_BATTLES'
  );
  const [hasAlliance, setHasAlliance] = useState(false);

  // Thread list state
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [listPage, setListPage] = useState(1);
  const [listHasMore, setListHasMore] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Thread detail state
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadDetail, setThreadDetail] = useState<ThreadDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // New Thread composer state
  const [composerOpen, setComposerOpen] = useState(Boolean(deepLinkEmbed));
  const [composerCategory, setComposerCategory] = useState<ForumCategory>(
    deepLinkCategory ?? 'HALL_OF_BATTLES'
  );
  const [composerTitle, setComposerTitle] = useState('');
  const [composerBody, setComposerBody] = useState(() => {
    if (deepLinkEmbed) {
      return `[[${deepLinkEmbed}]]\n\n`;
    }
    return '';
  });
  const [composerPreview, setComposerPreview] = useState(false);
  const [submittingThread, setSubmittingThread] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [embedMenuOpen, setEmbedMenuOpen] = useState(false);

  // Reply composer state
  const [replyBody, setReplyBody] = useState('');
  const [replyPreview, setReplyPreview] = useState(false);
  const [submittingReply, setSubmittingReply] = useState(false);

  // Inline post edit state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostBody, setEditPostBody] = useState('');
  const [savingPostEdit, setSavingPostEdit] = useState(false);

  // Report archive state
  const [combatReports, setCombatReports] = useState<CombatReportView[]>([]);
  const [espionageReports, setEspionageReports] = useState<EspionageReportView[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);

  // Embed modals
  const [openCombatReportId, setOpenCombatReportId] = useState<string | null>(null);
  const [openEspionageReportId, setOpenEspionageReportId] = useState<string | null>(null);

  const [modBusy, setModBusy] = useState(false);

  const resolveError = useCallback(
    (payload: { code?: string; error?: string } | null) => {
      if (payload?.code && t.has(`errors.${payload.code}`)) {
        return t(`errors.${payload.code}`);
      }
      return payload?.error || t('errors.GENERIC');
    },
    [t]
  );

  // Check if player belongs to an alliance so ALLIANCE_PRIVATE tab appears
  useEffect(() => {
    let active = true;
    fetch('/api/alliances', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setHasAlliance(Boolean(data.ownAlliance?.allianceId));
      })
      .catch(() => {
        // Ignore non-critical alliance check failure
      });
    return () => {
      active = false;
    };
  }, []);

  // Load caller's reports for Archive tab and Quick Embed helper
  const fetchReportArchive = useCallback(async () => {
    setArchiveLoading(true);
    try {
      const [cRes, eRes] = await Promise.all([
        fetch('/api/reports?limit=30', { cache: 'no-store' }),
        fetch('/api/espionage?limit=30', { cache: 'no-store' }),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCombatReports((cData.reports ?? []) as CombatReportView[]);
      }
      if (eRes.ok) {
        const eData = await eRes.json();
        setEspionageReports((eData.reports ?? []) as EspionageReportView[]);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/reports?limit=30', { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/api/espionage?limit=30', { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([cData, eData]) => {
        if (!active) return;
        if (cData) setCombatReports((cData.reports ?? []) as CombatReportView[]);
        if (eData) setEspionageReports((eData.reports ?? []) as EspionageReportView[]);
      })
      .catch(() => {
        // Ignore transient errors
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchThreads = useCallback(
    async (category: ForumCategory, page: number) => {
      setListLoading(true);
      setListError(null);
      try {
        const res = await fetch(
          `/api/forum/threads?category=${encodeURIComponent(category)}&page=${page}&pageSize=20`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (!res.ok) {
          setListError(resolveError(data));
          setThreads([]);
          setListHasMore(false);
          return;
        }
        setThreads((data.threads ?? []) as ThreadSummary[]);
        setListHasMore(Boolean(data.hasMore));
      } catch {
        setListError(t('errors.GENERIC'));
      } finally {
        setListLoading(false);
      }
    },
    [resolveError, t]
  );

  useEffect(() => {
    if (activeTab === 'REPORTS_ARCHIVE') return;
    let active = true;
    fetch(
      `/api/forum/threads?category=${encodeURIComponent(activeTab)}&page=${listPage}&pageSize=20`,
      { cache: 'no-store' }
    )
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setListError(resolveError(data));
          setThreads([]);
          setListHasMore(false);
          return;
        }
        setListError(null);
        setThreads((data.threads ?? []) as ThreadSummary[]);
        setListHasMore(Boolean(data.hasMore));
      })
      .catch(() => {
        if (active) setListError(t('errors.GENERIC'));
      });
    return () => {
      active = false;
    };
  }, [activeTab, listPage, resolveError, t]);

  const fetchThreadDetail = useCallback(
    async (threadId: string) => {
      setDetailLoading(true);
      setDetailError(null);
      try {
        const res = await fetch(
          `/api/forum/threads/${encodeURIComponent(threadId)}?page=1&pageSize=50`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (!res.ok) {
          setDetailError(resolveError(data));
          setThreadDetail(null);
          return;
        }
        setThreadDetail(data as ThreadDetail);
      } catch {
        setDetailError(t('errors.GENERIC'));
      } finally {
        setDetailLoading(false);
      }
    },
    [resolveError, t]
  );

  const openThread = (threadId: string) => {
    setSelectedThreadId(threadId);
    setComposerOpen(false);
    setEditingPostId(null);
    setReplyBody('');
    setReplyPreview(false);
    void fetchThreadDetail(threadId);
  };

  const handleSelectTab = (tab: ForumViewTab) => {
    setActiveTab(tab);
    setSelectedThreadId(null);
    setThreadDetail(null);
    setListPage(1);
    setComposerOpen(false);
    if (tab !== 'REPORTS_ARCHIVE') {
      setComposerCategory(tab);
    }
  };

  const activePolisCoord = formatCanonicalCoord({
    realm: snapshot.realm,
    islandId: '01',
    q: snapshot.q,
    r: snapshot.r,
  });

  const handleInsertCoord = (target: 'composer' | 'reply') => {
    const token = `[[coord:${activePolisCoord}]]`;
    if (target === 'composer') {
      setComposerBody((prev) => `${prev}${prev && !prev.endsWith('\n') ? ' ' : ''}${token} `);
    } else {
      setReplyBody((prev) => `${prev}${prev && !prev.endsWith('\n') ? ' ' : ''}${token} `);
    }
  };

  const handleInsertReport = (reportId: string, kind: 'report' | 'espionage' = 'report') => {
    const token = `[[${kind}:${reportId}]]`;
    setComposerBody((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${token}\n`);
    setEmbedMenuOpen(false);
  };

  const handlePostReportToHall = (reportId: string, kind: 'report' | 'espionage' = 'report') => {
    setActiveTab('HALL_OF_BATTLES');
    setSelectedThreadId(null);
    setThreadDetail(null);
    setComposerCategory('HALL_OF_BATTLES');
    setComposerTitle('');
    setComposerBody(`[[${kind}:${reportId}]]\n\n`);
    setComposerPreview(false);
    setComposerError(null);
    setComposerOpen(true);
  };

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingThread) return;
    setSubmittingThread(true);
    setComposerError(null);
    try {
      const res = await fetch('/api/forum/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: composerCategory,
          title: composerTitle,
          bodyMd: composerBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComposerError(resolveError(data));
        return;
      }
      pushToast(t('toasts.threadCreated'), 'success');
      setComposerOpen(false);
      setComposerTitle('');
      setComposerBody('');
      setComposerPreview(false);
      setActiveTab(composerCategory);
      setListPage(1);
      // Clear deep-link query params cleanly after publishing
      if (deepLinkEmbed) {
        router.replace('/game/forum');
      }
      await fetchThreads(composerCategory, 1);
      if (data.thread?.id) {
        openThread(data.thread.id as string);
      }
    } catch {
      setComposerError(t('errors.GENERIC'));
    } finally {
      setSubmittingThread(false);
    }
  };

  const handleCreateReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThreadId || submittingReply || !replyBody.trim()) return;
    setSubmittingReply(true);
    try {
      const res = await fetch(
        `/api/forum/threads/${encodeURIComponent(selectedThreadId)}/posts`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bodyMd: replyBody }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast(resolveError(data), 'warning');
        return;
      }
      pushToast(t('toasts.replyPosted'), 'success');
      setReplyBody('');
      setReplyPreview(false);
      await fetchThreadDetail(selectedThreadId);
    } catch {
      pushToast(t('errors.GENERIC'), 'warning');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleSavePostEdit = async (postId: string) => {
    if (!selectedThreadId || savingPostEdit || !editPostBody.trim()) return;
    setSavingPostEdit(true);
    try {
      const res = await fetch(
        `/api/forum/posts/${encodeURIComponent(postId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bodyMd: editPostBody }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast(resolveError(data), 'warning');
        return;
      }
      pushToast(t('toasts.postUpdated'), 'success');
      setEditingPostId(null);
      setEditPostBody('');
      await fetchThreadDetail(selectedThreadId);
    } catch {
      pushToast(t('errors.GENERIC'), 'warning');
    } finally {
      setSavingPostEdit(false);
    }
  };

  const handleModerateThread = async (flags: {
    pinned?: boolean;
    locked?: boolean;
    hidden?: boolean;
  }) => {
    if (!selectedThreadId || modBusy || !isAdmin) return;
    setModBusy(true);
    try {
      const res = await fetch(
        `/api/forum/threads/${encodeURIComponent(selectedThreadId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(flags),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast(resolveError(data), 'warning');
        return;
      }
      pushToast(t('toasts.threadUpdated'), 'success');
      await fetchThreadDetail(selectedThreadId);
      if (activeTab !== 'REPORTS_ARCHIVE') {
        await fetchThreads(activeTab, listPage);
      }
    } catch {
      pushToast(t('errors.GENERIC'), 'warning');
    } finally {
      setModBusy(false);
    }
  };

  const handleTogglePostHidden = async (postId: string, nextHidden: boolean) => {
    if (!selectedThreadId || modBusy || !isAdmin) return;
    setModBusy(true);
    try {
      const res = await fetch(
        `/api/forum/posts/${encodeURIComponent(postId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hidden: nextHidden }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast(resolveError(data), 'warning');
        return;
      }
      pushToast(t('toasts.postVisibilityUpdated'), 'success');
      await fetchThreadDetail(selectedThreadId);
    } catch {
      pushToast(t('errors.GENERIC'), 'warning');
    } finally {
      setModBusy(false);
    }
  };

  const categoryTabs: ForumViewTab[] = [
    ...PUBLIC_CATEGORIES,
    ...(hasAlliance || isAdmin ? (['ALLIANCE_PRIVATE'] as ForumViewTab[]) : []),
    'REPORTS_ARCHIVE',
  ];

  const cosmeticTitleName = (id: string | null) => {
    if (!id) return null;
    return tCos.has(`${id}.name`) ? tCos(`${id}.name`) : id;
  };

  const canPostInCurrentTab =
    activeTab !== 'REPORTS_ARCHIVE' &&
    (activeTab !== 'ANNOUNCEMENTS' || isAdmin) &&
    (activeTab !== 'ALLIANCE_PRIVATE' || hasAlliance || isAdmin);

  const canReplyInThread = (th: ThreadSummary) => {
    if (isAdmin) return true;
    if (th.category === 'ANNOUNCEMENTS') return false;
    if (th.locked) return false;
    return true;
  };

  const formatRepliesLabel = (count: number) => {
    if (count === 0) return t('threadList.noReplies');
    if (count === 1) return t('threadList.singleReply');
    return t('threadList.repliesCount', { count });
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto w-full">
      {/* Header */}
      <Surface tier="frame" elevation="surface" className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="ds-eyebrow text-[var(--ds-gold)]">{t('eyebrow')}</div>
          <h1 className="ds-display text-2xl sm:text-3xl text-[var(--ds-ink)] flex items-center gap-2.5 leading-tight">
            <ScrollText className="w-6 h-6 text-[var(--ds-gold)] shrink-0" />
            <span>{t('title')}</span>
          </h1>
          <p className="text-xs text-[var(--ds-ink-subtle)]">{t('subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (activeTab === 'REPORTS_ARCHIVE') {
                void fetchReportArchive();
              } else if (selectedThreadId) {
                void fetchThreadDetail(selectedThreadId);
              } else {
                void fetchThreads(activeTab, listPage);
              }
            }}
            aria-label={t('actions.refresh')}
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] p-0 border border-[var(--ds-border-frame)]"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
          {canPostInCurrentTab && !selectedThreadId && (
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setComposerCategory(activeTab);
                setComposerOpen((v) => !v);
                setComposerError(null);
              }}
              className="min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>
                {composerOpen ? t('actions.cancelComposer') : t('actions.newThread')}
              </span>
            </Button>
          )}
        </div>
      </Surface>

      {/* Main Split Layout: Categories Rail + Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)] gap-4 items-start">
        {/* Categories Sidebar */}
        <Surface tier="frame" elevation="surface" className="p-2.5">
          <nav
            aria-label={t('categoriesAria')}
            className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-0.5 lg:pb-0"
          >
            {categoryTabs.map((tabId) => {
              const active = activeTab === tabId;
              const isArchive = tabId === 'REPORTS_ARCHIVE';
              const isPrivate = tabId === 'ALLIANCE_PRIVATE';
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => handleSelectTab(tabId)}
                  className={`min-h-[44px] px-3 rounded-[2px] border text-left text-xs font-semibold flex items-center justify-between gap-2 whitespace-nowrap shrink-0 lg:w-full transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                      : 'border-transparent text-[var(--ds-ink-muted)] hover:bg-white/[0.03] hover:text-[var(--ds-ink)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {isArchive ? (
                      <Archive className="w-3.5 h-3.5 shrink-0" />
                    ) : isPrivate ? (
                      <Shield className="w-3.5 h-3.5 shrink-0" />
                    ) : tabId === 'HALL_OF_BATTLES' ? (
                      <Swords className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">{t(`categories.${tabId}`)}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </Surface>

        {/* Workspace Area */}
        <div className="space-y-4 min-w-0">
          {/* Category Hint */}
          <p className="text-xs text-[var(--ds-ink-subtle)] px-1">
            {t(`categoryHints.${activeTab}`)}
          </p>

          {/* New Thread Composer */}
          {composerOpen && activeTab !== 'REPORTS_ARCHIVE' && !selectedThreadId && (
            <Surface tier="gilded" elevation="surface" ornate className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="ds-title text-xl text-[var(--ds-gold-bright)]">
                  {t('composer.title')}
                </h2>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant={!composerPreview ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setComposerPreview(false)}
                    className="min-h-[38px]"
                  >
                    {t('actions.write')}
                  </Button>
                  <Button
                    variant={composerPreview ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setComposerPreview(true)}
                    className="min-h-[38px]"
                  >
                    {t('actions.preview')}
                  </Button>
                </div>
              </div>

              {deepLinkEmbed && (
                <div className="p-2.5 rounded-[2px] border border-[var(--ds-gold)]/45 bg-[var(--ds-gold)]/10 text-xs text-[var(--ds-gold-bright)]">
                  {t('composer.prefilledBanner')}
                </div>
              )}

              {composerError && (
                <div
                  role="alert"
                  className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]"
                >
                  {composerError}
                </div>
              )}

              <form onSubmit={handleCreateThread} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-3">
                  <TextInput
                    label={t('composer.threadTitleLabel')}
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={composerTitle}
                    onChange={(e) => setComposerTitle(e.target.value)}
                    placeholder={t('composer.threadTitlePlaceholder')}
                  />
                  <label className="block space-y-1.5">
                    <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                      {t('composer.categoryLabel')}
                    </span>
                    <select
                      value={composerCategory}
                      onChange={(e) =>
                        setComposerCategory(e.target.value as ForumCategory)
                      }
                      className="w-full min-h-[44px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                    >
                      {PUBLIC_CATEGORIES.filter(
                        (cat) => cat !== 'ANNOUNCEMENTS' || isAdmin
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {t(`categories.${cat}`)}
                        </option>
                      ))}
                      {(hasAlliance || isAdmin) && (
                        <option value="ALLIANCE_PRIVATE">
                          {t('categories.ALLIANCE_PRIVATE')}
                        </option>
                      )}
                    </select>
                  </label>
                </div>

                {/* Quick Embed Helper Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                    {t('composer.embedPickerTitle')}:
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEmbedMenuOpen((v) => !v)}
                    className="min-h-[36px] border border-[var(--ds-border-frame)]"
                  >
                    <Swords className="w-3.5 h-3.5 text-[var(--ds-terracotta-soft)]" />
                    <span>{t('actions.embedReport')}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleInsertCoord('composer')}
                    className="min-h-[36px] border border-[var(--ds-border-frame)]"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[var(--ds-gold-bright)]" />
                    <span>
                      {t('actions.embedCoord')} ({activePolisCoord})
                    </span>
                  </Button>
                </div>

                {embedMenuOpen && (
                  <Surface tier="hairline" elevation="recessed" className="p-2.5 space-y-1.5 max-h-48 overflow-y-auto">
                    {combatReports.length === 0 ? (
                      <p className="text-xs text-[var(--ds-ink-subtle)]">
                        {t('composer.noReportsToEmbed')}
                      </p>
                    ) : (
                      combatReports.slice(0, 12).map((rep) => (
                        <button
                          key={rep.id}
                          type="button"
                          onClick={() => handleInsertReport(rep.id, 'report')}
                          className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[2px] flex items-center justify-between gap-2 text-left text-xs hover:bg-white/[0.05] transition-colors cursor-pointer"
                        >
                          <span className="truncate text-[var(--ds-ink)]">
                            {rep.targetNameKey && tMap.has(`poiNames.${rep.targetNameKey}`)
                              ? tMap(`poiNames.${rep.targetNameKey}`)
                              : `${tRealms(rep.targetRealm)} (${rep.targetQ}, ${rep.targetR})`}
                          </span>
                          <Badge
                            tone={
                              rep.winner === 'attacker'
                                ? 'olive'
                                : rep.winner === 'defender'
                                ? 'terracotta'
                                : 'ochre'
                            }
                          >
                            {t(`badges.${rep.winner === 'attacker' ? 'victory' : rep.winner === 'defender' ? 'defeat' : 'draw'}`)}
                          </Badge>
                        </button>
                      ))
                    )}
                  </Surface>
                )}

                {composerPreview ? (
                  <Surface tier="hairline" elevation="recessed" className="p-4 min-h-[140px]">
                    <SafeMarkdown
                      markdown={composerBody}
                      onReportClick={(id) => setOpenCombatReportId(id)}
                      onEspionageClick={(id) => setOpenEspionageReportId(id)}
                    />
                  </Surface>
                ) : (
                  <label className="block space-y-1.5">
                    <span className="ds-eyebrow text-[var(--ds-ink-muted)] block">
                      {t('composer.bodyLabel')}
                    </span>
                    <textarea
                      rows={7}
                      required
                      maxLength={10000}
                      value={composerBody}
                      onChange={(e) => setComposerBody(e.target.value)}
                      placeholder={t('composer.bodyPlaceholder')}
                      className="w-full px-3.5 py-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-subtle)] outline-none focus:border-[var(--ds-border-gilded)] resize-y"
                    />
                    <span className="text-[11px] text-[var(--ds-ink-subtle)] block">
                      {t('composer.helperHint')}
                    </span>
                  </label>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="md"
                    onClick={() => setComposerOpen(false)}
                    className="min-h-[44px]"
                  >
                    {t('actions.cancelComposer')}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={submittingThread}
                    className="min-h-[44px]"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {submittingThread
                        ? t('actions.publishing')
                        : t('actions.publishThread')}
                    </span>
                  </Button>
                </div>
              </form>
            </Surface>
          )}

          {/* REPORTS ARCHIVE TAB */}
          {activeTab === 'REPORTS_ARCHIVE' && (
            <div className="space-y-4">
              {archiveLoading ? (
                <Surface
                  tier="hairline"
                  elevation="recessed"
                  className="p-8 text-center text-sm text-[var(--ds-ink-muted)]"
                >
                  {t('archive.loading')}
                </Surface>
              ) : (
                <>
                  <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
                    <h2 className="ds-title text-xl text-[var(--ds-ink)] flex items-center gap-2">
                      <Swords className="w-4 h-4 text-[var(--ds-terracotta-soft)]" />
                      <span>{t('archive.combatTitle')}</span>
                    </h2>
                    {combatReports.length === 0 ? (
                      <p className="text-xs text-[var(--ds-ink-subtle)]">
                        {t('archive.emptyCombat')}
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--ds-border-hairline)]">
                        {combatReports.map((rep) => {
                          const targetLabel =
                            rep.targetNameKey &&
                            tMap.has(`poiNames.${rep.targetNameKey}`)
                              ? tMap(`poiNames.${rep.targetNameKey}`)
                              : `${tRealms(rep.targetRealm)} (${rep.targetQ}, ${rep.targetR})`;
                          return (
                            <div
                              key={rep.id}
                              className="py-3 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-[var(--ds-ink)] truncate">
                                    {targetLabel}
                                  </span>
                                  <Badge
                                    tone={
                                      rep.winner === 'attacker'
                                        ? 'olive'
                                        : rep.winner === 'defender'
                                        ? 'terracotta'
                                        : 'ochre'
                                    }
                                  >
                                    {t(
                                      `badges.${
                                        rep.winner === 'attacker'
                                          ? 'victory'
                                          : rep.winner === 'defender'
                                          ? 'defeat'
                                          : 'draw'
                                      }`
                                    )}
                                  </Badge>
                                  {typeof rep.summary?.glory === 'number' &&
                                    rep.summary.glory > 0 && (
                                      <Badge tone="gold">
                                        {t('archive.gloryGain', {
                                          glory: Math.round(rep.summary.glory),
                                        })}
                                      </Badge>
                                    )}
                                </div>
                                <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                                  {new Date(rep.createdAt).toLocaleString()} · {rep.embedTag}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setOpenCombatReportId(rep.id)}
                                  className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
                                >
                                  {t('actions.openReport')}
                                </Button>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() =>
                                    handlePostReportToHall(rep.id, 'report')
                                  }
                                  className="min-h-[44px] sm:min-h-[36px]"
                                >
                                  <ScrollText className="w-3.5 h-3.5" />
                                  <span>{t('actions.postToHall')}</span>
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Surface>

                  <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
                    <h2 className="ds-title text-xl text-[var(--ds-ink)] flex items-center gap-2">
                      <Eye className="w-4 h-4 text-[var(--ds-lapis-soft)]" />
                      <span>{t('archive.espionageTitle')}</span>
                    </h2>
                    {espionageReports.length === 0 ? (
                      <p className="text-xs text-[var(--ds-ink-subtle)]">
                        {t('archive.emptyEspionage')}
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--ds-border-hairline)]">
                        {espionageReports.map((rep) => (
                          <div
                            key={rep.id}
                            className="py-3 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-[var(--ds-ink)]">
                                  {tRealms(rep.targetRealm)} ({rep.targetQ}, {rep.targetR})
                                </span>
                                <Badge tone={rep.success ? 'lapis' : 'terracotta'}>
                                  {rep.success
                                    ? t('badges.espionageSuccess')
                                    : t('badges.espionageFailed')}
                                </Badge>
                                <Badge tone="pewter">
                                  {t('archive.tierLabel', { tier: rep.intelTier })}
                                </Badge>
                              </div>
                              <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                                {new Date(rep.createdAt).toLocaleString()}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setOpenEspionageReportId(rep.id)}
                                className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
                              >
                                {t('actions.openReport')}
                              </Button>
                              {rep.success && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    handlePostReportToHall(rep.id, 'espionage')
                                  }
                                  className="min-h-[44px] sm:min-h-[36px]"
                                >
                                  <ScrollText className="w-3.5 h-3.5" />
                                  <span>{t('actions.postToHall')}</span>
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Surface>
                </>
              )}
            </div>
          )}

          {/* THREAD DETAIL VIEW */}
          {activeTab !== 'REPORTS_ARCHIVE' && selectedThreadId && (
            <div className="space-y-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedThreadId(null);
                  setThreadDetail(null);
                }}
                className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t('actions.backToList')}</span>
              </Button>

              {detailLoading ? (
                <Surface
                  tier="hairline"
                  elevation="recessed"
                  className="p-8 text-center text-sm text-[var(--ds-ink-muted)]"
                >
                  {t('detail.loading')}
                </Surface>
              ) : detailError || !threadDetail ? (
                <div
                  role="alert"
                  className="p-4 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]"
                >
                  {detailError || t('detail.notFound')}
                </div>
              ) : (
                <>
                  {/* Thread Header + Admin Moderation Controls */}
                  <Surface tier="gilded" elevation="surface" className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="gold">
                            {t(`categories.${threadDetail.thread.category}`)}
                          </Badge>
                          {threadDetail.thread.pinned && (
                            <Badge tone="ochre">
                              <Pin className="w-3 h-3" />
                              <span>{t('badges.pinned')}</span>
                            </Badge>
                          )}
                          {threadDetail.thread.locked && (
                            <Badge tone="terracotta">
                              <Lock className="w-3 h-3" />
                              <span>{t('badges.locked')}</span>
                            </Badge>
                          )}
                          {threadDetail.thread.hidden && (
                            <Badge tone="pewter">
                              <EyeOff className="w-3 h-3" />
                              <span>{t('badges.hidden')}</span>
                            </Badge>
                          )}
                        </div>
                        <h2 className="ds-title text-2xl sm:text-3xl text-[var(--ds-ink)] leading-tight">
                          {threadDetail.thread.title}
                        </h2>
                        <div className="ds-num text-xs text-[var(--ds-ink-subtle)] flex flex-wrap items-center gap-2">
                          <span>
                            {t('threadList.byAuthor', {
                              author: threadDetail.thread.authorUsername,
                            })}
                          </span>
                          <span>·</span>
                          <span>
                            {new Date(threadDetail.thread.createdAt).toLocaleString()}
                          </span>
                          <span>·</span>
                          <span>{formatRepliesLabel(threadDetail.thread.replyCount)}</span>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={modBusy}
                            onClick={() =>
                              void handleModerateThread({
                                pinned: !threadDetail.thread.pinned,
                              })
                            }
                            className="min-h-[38px] border border-[var(--ds-border-frame)]"
                          >
                            <Pin className="w-3.5 h-3.5" />
                            <span>
                              {threadDetail.thread.pinned
                                ? t('actions.unpin')
                                : t('actions.pin')}
                            </span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={modBusy}
                            onClick={() =>
                              void handleModerateThread({
                                locked: !threadDetail.thread.locked,
                              })
                            }
                            className="min-h-[38px] border border-[var(--ds-border-frame)]"
                          >
                            {threadDetail.thread.locked ? (
                              <Unlock className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {threadDetail.thread.locked
                                ? t('actions.unlock')
                                : t('actions.lock')}
                            </span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={modBusy}
                            onClick={() =>
                              void handleModerateThread({
                                hidden: !threadDetail.thread.hidden,
                              })
                            }
                            className="min-h-[38px] border border-[var(--ds-border-frame)]"
                          >
                            {threadDetail.thread.hidden ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {threadDetail.thread.hidden
                                ? t('actions.unhide')
                                : t('actions.hide')}
                            </span>
                          </Button>
                        </div>
                      )}
                    </div>
                  </Surface>

                  {/* Posts List */}
                  <div className="space-y-3">
                    {threadDetail.posts.map((post, idx) => {
                      const canEdit =
                        isAdmin ||
                        (!post.hidden &&
                          !threadDetail.thread.locked &&
                          post.authorUsername === username);
                      const isEditing = editingPostId === post.id;
                      const edited = post.updatedAt !== post.createdAt;
                      const titleBadge = cosmeticTitleName(post.authorEquippedTitle);

                      return (
                        <Surface
                          key={post.id}
                          tier={idx === 0 ? 'frame' : 'hairline'}
                          elevation="surface"
                          className={`p-4 space-y-3 ${post.hidden ? 'opacity-70' : ''}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--ds-border-hairline)]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={getPlayerAvatarPath(post.authorGod as GodType)}
                                alt={post.authorUsername}
                                className="w-9 h-9 rounded-full object-cover object-top border border-[var(--ds-border-gilded)] shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-semibold text-[var(--ds-ink)]">
                                    {post.authorUsername}
                                  </span>
                                  {titleBadge && (
                                    <Badge tone="tyrian">{titleBadge}</Badge>
                                  )}
                                  {post.hidden && (
                                    <Badge tone="pewter">{t('badges.hidden')}</Badge>
                                  )}
                                </div>
                                <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)] flex items-center gap-1.5">
                                  <span>
                                    {idx === 0
                                      ? t('detail.originalPost')
                                      : t('detail.replyNumber', { num: idx })}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {new Date(post.createdAt).toLocaleString()}
                                  </span>
                                  {edited && (
                                    <>
                                      <span>·</span>
                                      <span className="italic">{t('badges.edited')}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {canEdit && !isEditing && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditingPostId(post.id);
                                    setEditPostBody(post.bodyMd);
                                  }}
                                  className="min-h-[36px] border border-[var(--ds-border-frame)]"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>{t('actions.edit')}</span>
                                </Button>
                              )}
                              {isAdmin && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={modBusy}
                                  onClick={() =>
                                    void handleTogglePostHidden(post.id, !post.hidden)
                                  }
                                  className="min-h-[36px] border border-[var(--ds-border-frame)]"
                                >
                                  {post.hidden ? (
                                    <Eye className="w-3.5 h-3.5" />
                                  ) : (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {post.hidden
                                      ? t('actions.unhide')
                                      : t('actions.hide')}
                                  </span>
                                </Button>
                              )}
                            </div>
                          </div>

                          {post.hidden && (
                            <p className="text-[11px] text-[var(--ds-ochre-soft)] italic">
                              {t('detail.postHiddenNotice')}
                            </p>
                          )}

                          {isEditing ? (
                            <div className="space-y-2.5">
                              <textarea
                                rows={5}
                                maxLength={10000}
                                value={editPostBody}
                                onChange={(e) => setEditPostBody(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)] resize-y"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditingPostId(null);
                                    setEditPostBody('');
                                  }}
                                  className="min-h-[38px]"
                                >
                                  {t('actions.cancelEdit')}
                                </Button>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  loading={savingPostEdit}
                                  onClick={() => void handleSavePostEdit(post.id)}
                                  className="min-h-[38px]"
                                >
                                  {t('actions.saveEdit')}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <SafeMarkdown
                              markdown={post.bodyMd}
                              onReportClick={(id) => setOpenCombatReportId(id)}
                              onEspionageClick={(id) => setOpenEspionageReportId(id)}
                            />
                          )}
                        </Surface>
                      );
                    })}
                  </div>

                  {/* Reply Composer */}
                  {canReplyInThread(threadDetail.thread) ? (
                    <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="ds-title text-lg text-[var(--ds-ink)]">
                          {t('detail.replyTitle')}
                        </h3>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleInsertCoord('reply')}
                            className="min-h-[36px] border border-[var(--ds-border-frame)]"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[var(--ds-gold-bright)]" />
                            <span>{t('actions.embedCoord')}</span>
                          </Button>
                          <Button
                            variant={replyPreview ? 'secondary' : 'ghost'}
                            size="sm"
                            onClick={() => setReplyPreview((v) => !v)}
                            className="min-h-[36px]"
                          >
                            {replyPreview ? t('actions.write') : t('actions.preview')}
                          </Button>
                        </div>
                      </div>

                      <form onSubmit={handleCreateReply} className="space-y-3">
                        {replyPreview ? (
                          <Surface tier="hairline" elevation="recessed" className="p-3.5 min-h-[96px]">
                            <SafeMarkdown
                              markdown={replyBody}
                              onReportClick={(id) => setOpenCombatReportId(id)}
                              onEspionageClick={(id) => setOpenEspionageReportId(id)}
                            />
                          </Surface>
                        ) : (
                          <textarea
                            rows={4}
                            required
                            maxLength={10000}
                            value={replyBody}
                            onChange={(e) => setReplyBody(e.target.value)}
                            placeholder={t('detail.replyPlaceholder')}
                            className="w-full px-3.5 py-2.5 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-sm text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-subtle)] outline-none focus:border-[var(--ds-border-gilded)] resize-y"
                          />
                        )}
                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            variant="primary"
                            size="md"
                            loading={submittingReply}
                            disabled={submittingReply || !replyBody.trim()}
                            className="min-h-[44px]"
                          >
                            <Send className="w-4 h-4" />
                            <span>
                              {submittingReply
                                ? t('actions.replying')
                                : t('actions.replyCta')}
                            </span>
                          </Button>
                        </div>
                      </form>
                    </Surface>
                  ) : (
                    <Surface
                      tier="hairline"
                      elevation="recessed"
                      className="p-3.5 text-xs text-[var(--ds-ink-subtle)] flex items-center gap-2"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        {threadDetail.thread.category === 'ANNOUNCEMENTS'
                          ? t('detail.announcementsLockedBanner')
                          : t('detail.lockedBanner')}
                      </span>
                    </Surface>
                  )}
                </>
              )}
            </div>
          )}

          {/* THREAD LIST VIEW */}
          {activeTab !== 'REPORTS_ARCHIVE' && !selectedThreadId && (
            <div className="space-y-3">
              {listLoading ? (
                <Surface
                  tier="hairline"
                  elevation="recessed"
                  className="p-8 text-center text-sm text-[var(--ds-ink-muted)]"
                >
                  {t('threadList.loading')}
                </Surface>
              ) : listError ? (
                <div
                  role="alert"
                  className="p-4 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]"
                >
                  {listError}
                </div>
              ) : threads.length === 0 ? (
                <Surface
                  tier="frame"
                  elevation="recessed"
                  className="p-8 text-center space-y-2"
                >
                  <div className="ds-title text-xl text-[var(--ds-ink)]">
                    {t('threadList.emptyTitle')}
                  </div>
                  <p className="text-xs text-[var(--ds-ink-subtle)] max-w-md mx-auto">
                    {t('threadList.emptyBody')}
                  </p>
                </Surface>
              ) : (
                <Surface tier="frame" elevation="surface" className="divide-y divide-[var(--ds-border-hairline)] overflow-hidden">
                  {threads.map((th) => {
                    const authorTitle = cosmeticTitleName(th.authorEquippedTitle);
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => openThread(th.id)}
                        className={`w-full text-left p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer ${
                          th.hidden ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {th.pinned && (
                              <Badge tone="ochre">
                                <Pin className="w-3 h-3" />
                                <span>{t('badges.pinned')}</span>
                              </Badge>
                            )}
                            {th.locked && (
                              <Badge tone="terracotta">
                                <Lock className="w-3 h-3" />
                                <span>{t('badges.locked')}</span>
                              </Badge>
                            )}
                            {th.hidden && (
                              <Badge tone="pewter">
                                <EyeOff className="w-3 h-3" />
                                <span>{t('badges.hidden')}</span>
                              </Badge>
                            )}
                            <span className="ds-title text-lg text-[var(--ds-ink)] truncate">
                              {th.title}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--ds-ink-subtle)] flex flex-wrap items-center gap-2">
                            <span>
                              {t('threadList.byAuthor', { author: th.authorUsername })}
                            </span>
                            {authorTitle && (
                              <Badge tone="tyrian">{authorTitle}</Badge>
                            )}
                            <span className="ds-num">
                              · {new Date(th.lastPostAt).toLocaleString()}
                            </span>
                          </div>
                        </div>
                        <div className="ds-num text-xs font-semibold text-[var(--ds-gold-bright)] shrink-0">
                          {formatRepliesLabel(th.replyCount)}
                        </div>
                      </button>
                    );
                  })}
                </Surface>
              )}

              {/* Pagination */}
              {threads.length > 0 && (listPage > 1 || listHasMore) && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={listPage <= 1 || listLoading}
                    onClick={() => setListPage((p) => Math.max(1, p - 1))}
                    className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{t('actions.prevPage')}</span>
                  </Button>
                  <span className="ds-num text-xs text-[var(--ds-ink-subtle)]">
                    {t('threadList.pageLabel', { page: listPage })}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!listHasMore || listLoading}
                    onClick={() => setListPage((p) => p + 1)}
                    className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
                  >
                    <span>{t('actions.nextPage')}</span>
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Report Embed Modals */}
      <CombatReportModal
        reportId={openCombatReportId}
        open={Boolean(openCombatReportId)}
        onClose={() => setOpenCombatReportId(null)}
      />
      <EspionageReportModal
        reportId={openEspionageReportId}
        open={Boolean(openEspionageReportId)}
        onClose={() => setOpenEspionageReportId(null)}
      />
    </div>
  );
}
