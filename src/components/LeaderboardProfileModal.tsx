'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Award,
  Crown,
  MapPin,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { Badge, Button, Modal, Surface, Tabs, type TabItem } from '@/components/ds';
import { getPlayerAvatarPath } from '@/lib/game/art';
import { formatCanonicalCoord } from '@/lib/game/map-generator';
import type { GodType, RealmType } from '@/db/schema';

type LeaderboardCategory = 'overall' | 'economy' | 'military' | 'glory' | 'alliances';

type PlayerRankEntry = {
  rank: number;
  userId: string;
  username: string;
  god: string;
  allianceId: string | null;
  allianceTag: string | null;
  equippedFrame: string | null;
  equippedTitle: string | null;
  polisCount: number;
  territoriesCount: number;
  glory: number;
  score: number;
};

type AllianceRankEntry = {
  rank: number;
  allianceId: string;
  name: string;
  tag: string;
  bannerKey: string;
  memberCount: number;
  totalPoints: number;
  totalGlory: number;
  territoriesCount: number;
  score: number;
};

type PublicPlayerProfile = {
  id: string;
  username: string;
  pantheon: {
    majorGod: string;
    minorGods: Array<{ era: number; minorGodId: string }>;
  };
  alliance: {
    id: string;
    name: string;
    tag: string;
    bannerKey: string;
    role: string;
  } | null;
  equippedFrame: string | null;
  equippedTitle: string | null;
  equippedTheme: string | null;
  glory: number;
  rank: number;
  totalPlayers: number;
  points: {
    overall: number;
    economy: number;
    military: number;
  };
  polisCount: number;
  polises: Array<{
    id: string;
    name: string;
    isCapital: boolean;
    realm: RealmType;
    era: number;
    q: number;
    r: number;
    skinId: string | null;
  }>;
  territoriesHeld: Array<{
    id: string;
    realm: RealmType;
    q: number;
    r: number;
    type: string;
    nameKey: string;
  }>;
  createdAt: string;
};

export function LeaderboardProfileModal({
  open,
  onClose,
  initialPlayerId = null,
}: {
  open: boolean;
  onClose: () => void;
  initialPlayerId?: string | null;
}) {
  const router = useRouter();
  const t = useTranslations('leaderboard');
  const tGods = useTranslations('gods');
  const tProg = useTranslations('progression');
  const tRealms = useTranslations('realms');
  const tMap = useTranslations('map');
  const tCos = useTranslations('cosmetics');
  const tCommon = useTranslations('common');

  const [category, setCategory] = useState<LeaderboardCategory>('overall');
  const [boardState, setBoardState] = useState<{
    key: string;
    players: PlayerRankEntry[];
    alliances: AllianceRankEntry[];
    error: string | null;
  } | null>(null);

  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(initialPlayerId);
  const [profileState, setProfileState] = useState<{
    id: string;
    data: PublicPlayerProfile | null;
    error: string | null;
  } | null>(null);

  const [openKey, setOpenKey] = useState(`${open}:${initialPlayerId ?? ''}`);
  const nextOpenKey = `${open}:${initialPlayerId ?? ''}`;
  if (openKey !== nextOpenKey) {
    setOpenKey(nextOpenKey);
    if (open) {
      setSelectedPlayerId(initialPlayerId);
    }
  }

  const boardKey = open && !selectedPlayerId ? category : null;
  const boardLoading = Boolean(boardKey && boardState?.key !== boardKey);

  useEffect(() => {
    if (!boardKey) return;
    let active = true;
    fetch(`/api/leaderboard?category=${encodeURIComponent(boardKey)}&limit=50`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setBoardState({
            key: boardKey,
            players: [],
            alliances: [],
            error: data.error || t('profileError'),
          });
          return;
        }
        if (boardKey === 'alliances') {
          setBoardState({
            key: boardKey,
            players: [],
            alliances: (data.entries ?? []) as AllianceRankEntry[],
            error: null,
          });
        } else {
          setBoardState({
            key: boardKey,
            players: (data.entries ?? []) as PlayerRankEntry[],
            alliances: [],
            error: null,
          });
        }
      })
      .catch(() => {
        if (active) {
          setBoardState({
            key: boardKey,
            players: [],
            alliances: [],
            error: t('profileError'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [boardKey, t]);

  const profileKey = open && selectedPlayerId ? selectedPlayerId : null;
  const profileLoading = Boolean(profileKey && profileState?.id !== profileKey);

  useEffect(() => {
    if (!profileKey) return;
    let active = true;
    fetch(`/api/players/${encodeURIComponent(profileKey)}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setProfileState({
            id: profileKey,
            data: null,
            error: data.error || t('profileError'),
          });
          return;
        }
        setProfileState({
          id: profileKey,
          data: data as PublicPlayerProfile,
          error: null,
        });
      })
      .catch(() => {
        if (active) {
          setProfileState({
            id: profileKey,
            data: null,
            error: t('profileError'),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [profileKey, t]);

  const tabs: TabItem<LeaderboardCategory>[] = [
    { id: 'overall', label: t('tabs.overall') },
    { id: 'economy', label: t('tabs.economy') },
    { id: 'military', label: t('tabs.military') },
    { id: 'glory', label: t('tabs.glory') },
    { id: 'alliances', label: t('tabs.alliances') },
  ];

  const activeProfile =
    profileKey && profileState?.id === profileKey ? profileState.data : null;
  const profileError =
    profileKey && profileState?.id === profileKey ? profileState.error : null;

  const cosmeticName = (id: string | null) => {
    if (!id) return null;
    return tCos.has(`${id}.name`) ? tCos(`${id}.name`) : id;
  };

  const formatGodName = (godId: string) =>
    tGods.has(`${godId}.name`) ? tGods(`${godId}.name`) : godId;

  const formatMinorGodName = (minorId: string) =>
    tProg.has(`minorGods.${minorId}.name`)
      ? tProg(`minorGods.${minorId}.name`)
      : minorId;

  const handleLocateCoord = (realm: RealmType, q: number, r: number) => {
    const coord = formatCanonicalCoord({ realm, islandId: '01', q, r });
    onClose();
    router.push(`/game/map?coord=${encodeURIComponent(coord)}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      eyebrow={activeProfile ? t('profile.eyebrow') : t('eyebrow')}
      title={activeProfile ? activeProfile.username : t('title')}
      subtitle={
        activeProfile
          ? t('profile.rankLabel', {
              rank: activeProfile.rank,
              total: activeProfile.totalPlayers,
            })
          : t('subtitle')
      }
      closeLabel={tCommon('close')}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          {selectedPlayerId ? (
            <Button
              variant="secondary"
              size="md"
              onClick={() => setSelectedPlayerId(null)}
              className="min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('profile.backCta')}</span>
            </Button>
          ) : (
            <span className="text-[11px] text-[var(--ds-ink-subtle)]">
              {t('clickHint')}
            </span>
          )}
          <Button
            variant="primary"
            size="md"
            onClick={onClose}
            className="min-h-[44px]"
          >
            {tCommon('close')}
          </Button>
        </div>
      }
    >
      {/* Profile Detail View */}
      {selectedPlayerId ? (
        <div className="space-y-4">
          {profileLoading && (
            <Surface
              tier="hairline"
              elevation="recessed"
              className="p-8 text-center text-sm text-[var(--ds-ink-muted)]"
            >
              {t('loading')}
            </Surface>
          )}

          {!profileLoading && profileError && (
            <div
              role="alert"
              className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]"
            >
              {profileError}
            </div>
          )}

          {!profileLoading && activeProfile && (
            <>
              <Surface
                tier="gilded"
                elevation="surface"
                className="p-4 flex flex-wrap items-center gap-4"
              >
                <div
                  className="w-16 h-16 rounded-full overflow-hidden border-2 shrink-0 bg-[var(--ds-recessed)]"
                  style={{
                    borderColor: activeProfile.equippedFrame
                      ? 'var(--ds-gold-bright)'
                      : 'var(--ds-border-gilded)',
                  }}
                >
                  <img
                    src={getPlayerAvatarPath(activeProfile.pantheon.majorGod as GodType)}
                    alt={activeProfile.username}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="ds-title text-2xl text-[var(--ds-ink)] leading-none">
                      {activeProfile.username}
                    </span>
                    {activeProfile.alliance ? (
                      <Badge tone="gold">
                        [{activeProfile.alliance.tag}] {activeProfile.alliance.name}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">{t('profile.noAlliance')}</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeProfile.equippedTitle && (
                      <Badge tone="tyrian">
                        <Award className="w-3 h-3" />
                        <span>{cosmeticName(activeProfile.equippedTitle)}</span>
                      </Badge>
                    )}
                    {activeProfile.equippedFrame && (
                      <Badge tone="ochre">
                        <Sparkles className="w-3 h-3" />
                        <span>{cosmeticName(activeProfile.equippedFrame)}</span>
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                    {t('profile.gloryLabel')}
                  </div>
                  <div className="ds-num text-xl font-bold text-[var(--ds-gold-bright)]">
                    {activeProfile.glory.toLocaleString()}
                  </div>
                </div>
              </Surface>

              {/* Points Grid */}
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    [t('profile.overallPoints'), activeProfile.points.overall, 'text-[var(--ds-gold-bright)]'],
                    [t('profile.economyPoints'), activeProfile.points.economy, 'text-[var(--ds-olive-soft)]'],
                    [t('profile.militaryPoints'), activeProfile.points.military, 'text-[var(--ds-terracotta-soft)]'],
                  ] as const
                ).map(([label, val, colorClass]) => (
                  <Surface
                    key={label}
                    tier="hairline"
                    elevation="recessed"
                    className="p-3 text-center"
                  >
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                      {label}
                    </div>
                    <div className={`ds-num text-lg font-bold mt-1 ${colorClass}`}>
                      {val.toLocaleString()}
                    </div>
                  </Surface>
                ))}
              </div>

              {/* Public Pantheon */}
              <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[var(--ds-gold)]" />
                  <h3 className="ds-eyebrow text-[var(--ds-gold)]">
                    {t('profile.pantheonTitle')}
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-[2px] border border-[var(--ds-border-gilded)] bg-[var(--ds-recessed)] space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-gold)]">
                      {t('profile.majorGod')}
                    </div>
                    <div className="ds-title text-lg text-[var(--ds-ink)]">
                      {formatGodName(activeProfile.pantheon.majorGod)}
                    </div>
                  </div>
                  <div className="p-3 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] space-y-1.5">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                      {t('profile.minorGods')}
                    </div>
                    {activeProfile.pantheon.minorGods.length === 0 ? (
                      <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                        {t('profile.noMinorGods')}
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {activeProfile.pantheon.minorGods.map((m) => (
                          <Badge key={`${m.era}-${m.minorGodId}`} tone="lapis">
                            {t('profile.eraLabel', { era: m.era })} ·{' '}
                            {formatMinorGodName(m.minorGodId)}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Surface>

              {/* Public Polises & Territories */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Surface tier="frame" elevation="surface" className="p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[var(--ds-gold)]" />
                    <h3 className="ds-eyebrow text-[var(--ds-gold)]">
                      {t('profile.polisesTitle', { count: activeProfile.polises.length })}
                    </h3>
                  </div>
                  <div className="space-y-1.5">
                    {activeProfile.polises.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[var(--ds-ink)] truncate">
                              {p.name}
                            </span>
                            <Badge tone={p.isCapital ? 'gold' : 'pewter'}>
                              {p.isCapital
                                ? t('profile.capitalBadge')
                                : t('profile.colonyBadge')}
                            </Badge>
                          </div>
                          <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)] mt-0.5">
                            {tRealms(p.realm)} · ({p.q}, {p.r}) ·{' '}
                            {t('profile.eraLabel', { era: p.era })}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLocateCoord(p.realm, p.q, p.r)}
                          className="ds-btn ds-btn-ghost min-h-[36px] px-2 text-[11px] border border-[var(--ds-border-frame)] shrink-0"
                        >
                          {t('profile.viewOnMap')}
                        </button>
                      </div>
                    ))}
                  </div>
                </Surface>

                <Surface tier="frame" elevation="surface" className="p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[var(--ds-lapis-soft)]" />
                    <h3 className="ds-eyebrow text-[var(--ds-lapis-soft)]">
                      {t('profile.territoriesTitle', {
                        count: activeProfile.territoriesHeld.length,
                      })}
                    </h3>
                  </div>
                  {activeProfile.territoriesHeld.length === 0 ? (
                    <p className="text-xs text-[var(--ds-ink-subtle)]">
                      {t('profile.noTerritories')}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {activeProfile.territoriesHeld.map((terr) => (
                        <div
                          key={terr.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--ds-ink)] truncate">
                              {tMap.has(`poiNames.${terr.nameKey}`)
                                ? tMap(`poiNames.${terr.nameKey}`)
                                : tMap.has(`poiTypes.${terr.type}`)
                                ? tMap(`poiTypes.${terr.type}`)
                                : terr.type}
                            </div>
                            <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                              {tRealms(terr.realm)} · ({terr.q}, {terr.r})
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleLocateCoord(terr.realm, terr.q, terr.r)}
                            className="ds-btn ds-btn-ghost min-h-[36px] px-2 text-[11px] border border-[var(--ds-border-frame)] shrink-0"
                          >
                            {t('profile.viewOnMap')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </Surface>
              </div>

              <p className="text-[11px] text-[var(--ds-ink-subtle)] italic">
                {t('profile.privacyNote')}
              </p>
            </>
          )}
        </div>
      ) : (
        /* Leaderboard Table View */
        <div className="space-y-4">
          <Tabs
            items={tabs}
            activeId={category}
            onChange={(next) => setCategory(next)}
            ariaLabel={t('tabsAria')}
          />

          {boardLoading && (
            <Surface
              tier="hairline"
              elevation="recessed"
              className="p-8 text-center text-sm text-[var(--ds-ink-muted)]"
            >
              {t('loading')}
            </Surface>
          )}

          {!boardLoading && boardState?.key === category && boardState.error && (
            <div
              role="alert"
              className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]"
            >
              {boardState.error}
            </div>
          )}

          {!boardLoading &&
            boardState?.key === category &&
            !boardState.error &&
            category === 'alliances' && (
              <div className="overflow-x-auto">
                {boardState.alliances.length === 0 ? (
                  <p className="text-sm text-[var(--ds-ink-subtle)] py-6 text-center">
                    {t('empty')}
                  </p>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)] border-b border-[var(--ds-border-hairline)]">
                        <th className="py-2 pr-3 text-left">{t('columns.rank')}</th>
                        <th className="py-2 px-2 text-left">{t('columns.alliance')}</th>
                        <th className="py-2 px-2 text-right">{t('columns.members')}</th>
                        <th className="py-2 px-2 text-right">{t('columns.territories')}</th>
                        <th className="py-2 px-2 text-right">{t('columns.glory')}</th>
                        <th className="py-2 pl-2 text-right">{t('columns.score')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ds-border-hairline)] ds-num">
                      {boardState.alliances.map((a) => (
                        <tr
                          key={a.allianceId}
                          className="hover:bg-white/[0.025] transition-colors"
                        >
                          <td className="py-2.5 pr-3 font-bold text-[var(--ds-gold-bright)]">
                            #{a.rank}
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-[var(--ds-ink)]">
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
                              <span className="text-[var(--ds-gold-bright)]">[{a.tag}]</span>
                              <span>{a.name}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right text-[var(--ds-ink-muted)]">
                            {a.memberCount}
                          </td>
                          <td className="py-2.5 px-2 text-right text-[var(--ds-lapis-soft)]">
                            {a.territoriesCount}
                          </td>
                          <td className="py-2.5 px-2 text-right text-[var(--ds-ink-muted)]">
                            {a.totalGlory.toLocaleString()}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-bold text-[var(--ds-ink)]">
                            {a.score.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

          {!boardLoading &&
            boardState?.key === category &&
            !boardState.error &&
            category !== 'alliances' && (
              <div className="overflow-x-auto">
                {boardState.players.length === 0 ? (
                  <p className="text-sm text-[var(--ds-ink-subtle)] py-6 text-center">
                    {t('empty')}
                  </p>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)] border-b border-[var(--ds-border-hairline)]">
                        <th className="py-2 pr-3 text-left">{t('columns.rank')}</th>
                        <th className="py-2 px-2 text-left">{t('columns.commander')}</th>
                        <th className="py-2 px-2 text-left">{t('columns.god')}</th>
                        <th className="py-2 px-2 text-right">{t('columns.polises')}</th>
                        <th className="py-2 px-2 text-right">{t('columns.territories')}</th>
                        <th className="py-2 px-2 text-right">{t('columns.glory')}</th>
                        <th className="py-2 pl-2 text-right">{t('columns.score')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ds-border-hairline)] ds-num">
                      {boardState.players.map((p) => (
                        <tr
                          key={p.userId}
                          onClick={() => setSelectedPlayerId(p.userId)}
                          className="hover:bg-white/[0.04] transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 pr-3 font-bold text-[var(--ds-gold-bright)]">
                            {p.rank === 1 ? (
                              <span className="inline-flex items-center gap-1">
                                <Trophy className="w-3.5 h-3.5" />
                                #1
                              </span>
                            ) : (
                              `#${p.rank}`
                            )}
                          </td>
                          <td className="py-2.5 px-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPlayerId(p.userId);
                              }}
                              className="text-left min-h-[36px] flex flex-col justify-center cursor-pointer group"
                            >
                              <span className="flex items-center gap-1.5">
                                {p.allianceTag && (
                                  <span className="text-[var(--ds-gold)] font-semibold">
                                    [{p.allianceTag}]
                                  </span>
                                )}
                                <span className="font-semibold text-[var(--ds-ink)] group-hover:text-[var(--ds-gold-bright)] transition-colors">
                                  {p.username}
                                </span>
                              </span>
                              {p.equippedTitle && (
                                <span className="text-[10px] text-[var(--ds-tyrian-soft)]">
                                  {cosmeticName(p.equippedTitle)}
                                </span>
                              )}
                            </button>
                          </td>
                          <td className="py-2.5 px-2 text-[var(--ds-ink-muted)]">
                            {formatGodName(p.god)}
                          </td>
                          <td className="py-2.5 px-2 text-right text-[var(--ds-ink-muted)]">
                            {p.polisCount}
                          </td>
                          <td className="py-2.5 px-2 text-right text-[var(--ds-lapis-soft)]">
                            {p.territoriesCount}
                          </td>
                          <td className="py-2.5 px-2 text-right text-[var(--ds-ink-muted)]">
                            {p.glory.toLocaleString()}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-bold text-[var(--ds-ink)]">
                            {p.score.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
        </div>
      )}
    </Modal>
  );
}
