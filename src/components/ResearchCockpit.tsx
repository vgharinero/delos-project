'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Clock,
  Compass,
  Crown,
  Flame,
  FlaskConical,
  Lock,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import type { CoreResourceKey } from '@/lib/game/constants';
import type { TechBranch } from '@/lib/game/registries';
import { getGodPortraitPath } from '@/lib/game/art';
import {
  Badge,
  Button,
  Gauge,
  ResourceIcon,
  Surface,
  Tabs,
  type TabItem,
} from '@/components/ds';
import {
  DivinePowerModal,
  type DivinePowerViewItem,
} from './DivinePowerModal';
import { EraAscensionModal } from './EraAscensionModal';
import { usePolis } from './PolisProvider';

type MainTab = 'academy' | 'temple';
type BranchFilter = 'all' | TechBranch;
type PowerFilter = 'all' | 'owned';

const COST_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];
const BRANCH_ORDER: TechBranch[] = ['economy_logistics', 'warfare', 'sea_watch'];
const MINOR_ERAS = [2, 3, 4] as const;
const ERA_ROMAN: Record<2 | 3 | 4, 'II' | 'III' | 'IV'> = {
  2: 'II',
  3: 'III',
  4: 'IV',
};

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString();
}

export function ResearchCockpit() {
  const tProg = useTranslations('progression');
  const tGods = useTranslations('gods');
  const tCommon = useTranslations('common');
  const tRes = useTranslations('resources');
  const tBld = useTranslations('buildings');

  const {
    snapshot,
    progression,
    progressionLoading,
    liveResources,
    nowMs,
    busyAction,
    errorMsg,
    clearError,
    setHoverPreview,
    startScience,
    cancelScience,
    startDevotion,
    cancelDevotion,
  } = usePolis();

  const [mainTab, setMainTab] = useState<MainTab>('academy');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('all');
  const [powerFilter, setPowerFilter] = useState<PowerFilter>('all');
  const [selectedPowerId, setSelectedPowerId] = useState<string | null>(null);
  const [eraModalOpen, setEraModalOpen] = useState(false);

  const selectedPower: DivinePowerViewItem | null = useMemo(() => {
    if (!selectedPowerId || !progression) return null;
    return progression.divinePowers.find((p) => p.id === selectedPowerId) ?? null;
  }, [progression, selectedPowerId]);

  const scienceQueueItem = progression?.researchQueue.science ?? null;
  const devotionQueueItem = progression?.researchQueue.devotion ?? null;

  const mainTabItems: TabItem<MainTab>[] = useMemo(
    () => [
      {
        id: 'academy',
        label: tProg('researchPage.tabs.academy'),
        count: scienceQueueItem ? 1 : undefined,
      },
      {
        id: 'temple',
        label: tProg('researchPage.tabs.temple'),
        count: devotionQueueItem ? 1 : undefined,
      },
    ],
    [devotionQueueItem, scienceQueueItem, tProg]
  );

  const branchTabItems: TabItem<BranchFilter>[] = useMemo(() => {
    const count = (branch: TechBranch) =>
      progression?.techs.filter((t) => t.branch === branch).length ?? 0;
    return [
      {
        id: 'all',
        label: tProg('researchPage.allBranches'),
        count: progression?.techs.length ?? 0,
      },
      {
        id: 'economy_logistics',
        label: tProg('techBranches.economy_logistics.name'),
        count: count('economy_logistics'),
      },
      {
        id: 'warfare',
        label: tProg('techBranches.warfare.name'),
        count: count('warfare'),
      },
      {
        id: 'sea_watch',
        label: tProg('techBranches.sea_watch.name'),
        count: count('sea_watch'),
      },
    ];
  }, [progression?.techs, tProg]);

  const visibleBranches = useMemo(
    () => (branchFilter === 'all' ? BRANCH_ORDER : [branchFilter]),
    [branchFilter]
  );

  const sortedPowers = useMemo(() => {
    if (!progression) return [];
    const list =
      powerFilter === 'owned'
        ? progression.divinePowers.filter((p) => p.owned)
        : progression.divinePowers;
    return [...list].sort((a, b) => Number(b.owned) - Number(a.owned) || a.era - b.era);
  }, [powerFilter, progression]);

  const ownedPowerCount = useMemo(
    () => progression?.divinePowers.filter((p) => p.owned).length ?? 0,
    [progression?.divinePowers]
  );

  const renderQueueProgress = (
    item: NonNullable<typeof scienceQueueItem>,
    title: string,
    onCancel: (id: string) => void
  ) => {
    const startMs = new Date(item.startedAt).getTime();
    const endMs = new Date(item.completesAt).getTime();
    const totalSec = Math.max(1, Math.round((endMs - startMs) / 1000));
    const remSec = Math.max(0, Math.round((endMs - nowMs) / 1000));
    const pct = Math.min(100, Math.max(4, ((totalSec - remSec) / totalSec) * 100));
    const nameKey =
      item.track === 'science'
        ? `techs.${item.targetId}.name`
        : `devotions.${item.targetId}.name`;

    return (
      <Surface tier="gilded" elevation="surface" className="p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Badge tone="lapis" dot pulse>
              {title}
            </Badge>
            <span className="ds-title text-lg text-[var(--ds-ink)] truncate">
              {tProg(nameKey)} · {tBld('lvlShort')} {item.targetLevel}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="ds-num text-sm font-bold text-[var(--ds-gold-bright)] inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>{fmtDuration(remSec)}</span>
            </span>
            <Button
              variant="danger"
              size="sm"
              disabled={busyAction}
              onClick={() => onCancel(item.id)}
              className="min-h-[44px] sm:min-h-[32px]"
            >
              <X className="w-3.5 h-3.5" />
              <span>{tBld('cancelShort')}</span>
            </Button>
          </div>
        </div>
        <Gauge
          percent={pct}
          tone="lapis"
          size="sm"
          notches
          ariaLabel={title}
        />
      </Surface>
    );
  };

  if (!progression && progressionLoading) {
    return (
      <Surface tier="frame" elevation="surface" className="p-8 text-center">
        <p className="ds-body text-sm text-[var(--ds-ink-muted)]">
          {tCommon('loading')}
        </p>
      </Surface>
    );
  }

  return (
    <div className="space-y-4">
      {/* Screen Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5">
          <div className="ds-eyebrow text-[var(--ds-lapis-soft)]">
            {tProg('researchPage.eyebrow')}
          </div>
          <h1 className="ds-title text-3xl text-[var(--ds-ink)] leading-none">
            {tProg('researchPage.title')}
          </h1>
          <p className="ds-body text-xs sm:text-sm text-[var(--ds-ink-muted)] max-w-2xl pt-1">
            {tProg('researchPage.subtitle')}
          </p>
        </div>

        {progression && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="pewter">
              {tProg('researchPage.academyLevel', {
                level: progression.academyLevel,
              })}
            </Badge>
            <Badge tone="lapis">
              {tProg('researchPage.templeLevel', {
                level: progression.templeLevel,
              })}
            </Badge>
            <Badge tone="gold">{tProg('researchPage.accountWideBadge')}</Badge>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-xs sm:text-sm flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={clearError}
            className="ds-btn ds-btn-ghost min-h-[36px] sm:min-h-[28px] px-2.5 text-xs"
          >
            {tCommon('close')}
          </button>
        </div>
      )}

      {/* Primary Tabs: Academy (Science) vs Temple (Devotion & Powers) */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--ds-border-hairline)]">
        <Tabs
          ariaLabel={tProg('researchPage.title')}
          variant="primary"
          activeId={mainTab}
          onChange={(tab) => {
            setMainTab(tab);
            setHoverPreview(null);
          }}
          items={mainTabItems}
          className="border-b-0"
        />

        {mainTab === 'academy' && (
          <div className="pb-1">
            <Tabs
              ariaLabel={tProg('researchPage.branchFilterLabel')}
              variant="filter"
              activeId={branchFilter}
              onChange={(f) => {
                setBranchFilter(f);
                setHoverPreview(null);
              }}
              items={branchTabItems}
            />
          </div>
        )}
      </div>

      {/* TAB 1: ACADEMY — SCIENCE (3 Branches, physical resources) */}
      {mainTab === 'academy' && progression && (
        <div className="space-y-5">
          {scienceQueueItem &&
            renderQueueProgress(
              scienceQueueItem,
              tProg('researchPage.activeScience'),
              (id) => void cancelScience(id)
            )}

          {visibleBranches.map((branch) => {
            const branchTechs = progression.techs.filter((t) => t.branch === branch);
            return (
              <section key={branch} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5 border-b border-[var(--ds-border-hairline)]">
                  <h2 className="ds-title text-2xl text-[var(--ds-gold-bright)]">
                    {tProg(`techBranches.${branch}.name`)}
                  </h2>
                  <p className="text-xs text-[var(--ds-ink-subtle)]">
                    {tProg(`techBranches.${branch}.desc`)}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-stretch">
                  {branchTechs.map((tech) => {
                    const isMax = tech.level >= tech.maxLevel;
                    const affordable = COST_KEYS.every(
                      (k) => liveResources[k] >= tech.nextCost[k]
                    );
                    const canStartNow = Boolean(
                      tech.canResearch && affordable && !busyAction
                    );

                    const reqs: string[] = [];
                    if (snapshot.era < tech.minEra) {
                      reqs.push(
                        tProg('researchPage.requiresEra', { era: tech.minEra })
                      );
                    }
                    if (progression.academyLevel < tech.requiredAcademyLevel) {
                      reqs.push(
                        tProg('researchPage.requiresAcademy', {
                          level: tech.requiredAcademyLevel,
                        })
                      );
                    }
                    for (const prereq of tech.prerequisites) {
                      const have =
                        progression.techs.find((t) => t.id === prereq.techId)
                          ?.level ?? 0;
                      if (have < prereq.level) {
                        reqs.push(
                          tProg('researchPage.requiresPrereq', {
                            name: tProg(`techs.${prereq.techId}.name`),
                            level: prereq.level,
                          })
                        );
                      }
                    }

                    return (
                      <Surface
                        key={tech.id}
                        tier={tech.isQueued ? 'gilded' : 'frame'}
                        elevation="surface"
                        onMouseEnter={() => {
                          if (!isMax) setHoverPreview({ costs: tech.nextCost });
                        }}
                        onMouseLeave={() => setHoverPreview(null)}
                        className="p-4 flex flex-col justify-between gap-3.5 transition-colors hover:border-[var(--ds-border-gilded)]"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="ds-title text-xl text-[var(--ds-ink)] leading-tight">
                                {tProg(`techs.${tech.id}.name`)}
                              </div>
                              <div className="text-[11px] font-semibold text-[var(--ds-olive-soft)] mt-0.5">
                                {tProg(`techs.${tech.id}.effect`)}
                              </div>
                            </div>
                            <Badge
                              tone={
                                tech.isQueued
                                  ? 'lapis'
                                  : isMax
                                  ? 'gold'
                                  : 'pewter'
                              }
                            >
                              {tProg('researchPage.levelLabel', {
                                current: tech.level,
                                max: tech.maxLevel,
                              })}
                            </Badge>
                          </div>

                          <p className="text-xs text-[var(--ds-ink-muted)] leading-relaxed">
                            {tProg(`techs.${tech.id}.desc`)}
                          </p>

                          {reqs.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {reqs.map((req) => (
                                <Badge key={req} tone="ochre">
                                  <Lock className="w-3 h-3" />
                                  <span>{req}</span>
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-[var(--ds-border-hairline)] space-y-2.5">
                          {!isMax && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs ds-num">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                {COST_KEYS.map(
                                  (k) =>
                                    tech.nextCost[k] > 0 && (
                                      <span
                                        key={k}
                                        title={tRes(k)}
                                        className={`inline-flex items-center gap-1 font-medium ${
                                          liveResources[k] < tech.nextCost[k]
                                            ? 'text-[var(--ds-terracotta-soft)]'
                                            : 'text-[var(--ds-ink-muted)]'
                                        }`}
                                      >
                                        <ResourceIcon kind={k} size={13} />
                                        <span>{fmtNum(tech.nextCost[k])}</span>
                                      </span>
                                    )
                                )}
                              </div>
                              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ds-ink-subtle)]">
                                <Clock className="w-3 h-3" />
                                <span>{fmtDuration(tech.nextDurationSeconds)}</span>
                              </span>
                            </div>
                          )}

                          <Button
                            variant={canStartNow ? 'primary' : 'locked'}
                            size="sm"
                            fullWidth
                            disabled={!canStartNow}
                            loading={busyAction && tech.isQueued}
                            onClick={() => void startScience(tech.id)}
                            className="min-h-[44px] sm:min-h-[36px]"
                          >
                            {tech.isQueued ? (
                              <>
                                <FlaskConical className="w-3.5 h-3.5" />
                                <span>{tProg('researchPage.queuedBadge')}</span>
                              </>
                            ) : isMax ? (
                              <span>{tProg('researchPage.maxedBadge')}</span>
                            ) : !tech.canResearch ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>{tProg('researchPage.lockedBadge')}</span>
                              </>
                            ) : (
                              <>
                                <FlaskConical className="w-3.5 h-3.5" />
                                <span>{tProg('researchPage.researchCta')}</span>
                              </>
                            )}
                          </Button>
                        </div>
                      </Surface>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* TAB 2: TEMPLE — PANTHEON, DEVOTION TREE & DIVINE POWERS */}
      {mainTab === 'temple' && progression && (
        <div className="space-y-6">
          {/* Pantheon Header: 1 Major + 3 Minor Slots */}
          <Surface tier="gilded" elevation="surface" ornate className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="ds-eyebrow text-[var(--ds-gold)]">
                  {tProg('researchPage.pantheonTitle')}
                </div>
                <p className="text-xs text-[var(--ds-ink-muted)] mt-0.5">
                  {tProg('researchPage.pantheonSubtitle')}
                </p>
              </div>
              {snapshot.nextEra && (
                <Button
                  variant={snapshot.canAscendEra ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setEraModalOpen(true)}
                  className="min-h-[44px] sm:min-h-[34px]"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>{tProg('researchPage.ascendShortcut')}</span>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {/* Major God Card */}
              <div className="rounded-[3px] border border-[var(--ds-border-gilded)] bg-[var(--ds-recessed)] overflow-hidden flex flex-col">
                <div className="ds-art-fade-bottom h-24 relative shrink-0">
                  <img
                    src={getGodPortraitPath(progression.pantheon.majorGod)}
                    alt={tGods(`${progression.pantheon.majorGod}.name`)}
                    className="absolute inset-0 w-full h-full object-cover object-top"
                  />
                </div>
                <div className="p-3 space-y-1 flex-1">
                  <div className="ds-eyebrow text-[var(--ds-gold)]">
                    {tProg('researchPage.majorPatronLabel')}
                  </div>
                  <div className="ds-title text-xl text-[var(--ds-gold-bright)] leading-none">
                    {tGods(`${progression.pantheon.majorGod}.name`)}
                  </div>
                  <p className="text-[11px] text-[var(--ds-ink-muted)] pt-0.5">
                    {tGods(`${progression.pantheon.majorGod}.bonus`)}
                  </p>
                </div>
              </div>

              {/* 3 Minor God Slots (Eras II, III, IV) */}
              {MINOR_ERAS.map((era) => {
                const chosen = progression.pantheon.chosenMinorGods.find(
                  (m) => m.era === era
                );
                const pair = progression.pantheon.minorGodChoices[era];
                const roman = ERA_ROMAN[era];

                if (chosen) {
                  return (
                    <div
                      key={era}
                      className="rounded-[3px] border border-[var(--ds-border-gilded)] bg-[var(--ds-surface)] p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="ds-eyebrow text-[var(--ds-lapis-soft)]">
                            {tProg('researchPage.minorSlotLabel', { roman })}
                          </span>
                          <Badge tone="gold" dot>
                            {tProg('researchPage.ownedBadge')}
                          </Badge>
                        </div>
                        <div className="ds-title text-2xl text-[var(--ds-ink)] leading-tight">
                          {tProg(`minorGods.${chosen.minorGodId}.name`)}
                        </div>
                        <div className="text-[11px] text-[var(--ds-ink-subtle)]">
                          {tProg(`minorGods.${chosen.minorGodId}.title`)}
                        </div>
                      </div>
                      <div className="space-y-1.5 text-[11px] border-t border-[var(--ds-border-hairline)] pt-2">
                        <p className="text-[var(--ds-olive-soft)]">
                          {tProg(`minorGods.${chosen.minorGodId}.passive`)}
                        </p>
                        <p className="text-[var(--ds-ink-muted)] inline-flex items-center gap-1">
                          <Swords className="w-3 h-3 text-[var(--ds-ochre-soft)] shrink-0" />
                          <span>{tProg(`minorGods.${chosen.minorGodId}.mythicUnit`)}</span>
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={era}
                    className="rounded-[3px] border border-dashed border-[var(--ds-border-frame)] bg-[var(--ds-recessed)]/60 p-3.5 flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                          {tProg('researchPage.minorSlotLabel', { roman })}
                        </span>
                        <Lock className="w-3.5 h-3.5 text-[var(--ds-ink-subtle)]" />
                      </div>
                      <div className="ds-title text-lg text-[var(--ds-ink-muted)]">
                        {tProg('researchPage.minorSlotLocked', { roman })}
                      </div>
                    </div>
                    <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                      {tProg('researchPage.minorSlotChoices', {
                        a: tProg(`minorGods.${pair[0]}.name`),
                        b: tProg(`minorGods.${pair[1]}.name`),
                      })}
                    </p>
                  </div>
                );
              })}
            </div>
          </Surface>

          {/* Devotion Rites Tree (Faith-only) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--ds-border-hairline)]">
              <div>
                <h2 className="ds-title text-2xl text-[var(--ds-lapis-soft)]">
                  {tProg('researchPage.devotionTitle')}
                </h2>
                <p className="text-xs text-[var(--ds-ink-subtle)]">
                  {tProg('researchPage.devotionSubtitle')}
                </p>
              </div>
              <Badge tone="lapis">{tProg('researchPage.faithOnlyBadge')}</Badge>
            </div>

            {devotionQueueItem &&
              renderQueueProgress(
                devotionQueueItem,
                tProg('researchPage.activeDevotion'),
                (id) => void cancelDevotion(id)
              )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-stretch">
              {progression.devotions.map((dev) => {
                const isRealmKey = dev.id === 'REALM_CROSSING_RITE';
                const isMax = dev.level >= dev.maxLevel;
                const affordable = liveResources.faith >= dev.nextFaithCost;
                const canStartNow = Boolean(
                  dev.canResearch && affordable && !busyAction
                );

                const reqs: string[] = [];
                if (snapshot.era < dev.minEra) {
                  reqs.push(tProg('researchPage.requiresEra', { era: dev.minEra }));
                }
                if (progression.templeLevel < dev.requiredTempleLevel) {
                  reqs.push(
                    tProg('researchPage.requiresTemple', {
                      level: dev.requiredTempleLevel,
                    })
                  );
                }
                for (const prereq of dev.prerequisites) {
                  const have =
                    progression.devotions.find((d) => d.id === prereq.devotionId)
                      ?.level ?? 0;
                  if (have < prereq.level) {
                    reqs.push(
                      tProg('researchPage.requiresPrereq', {
                        name: tProg(`devotions.${prereq.devotionId}.name`),
                        level: prereq.level,
                      })
                    );
                  }
                }

                return (
                  <Surface
                    key={dev.id}
                    tier={isRealmKey || dev.isQueued ? 'gilded' : 'frame'}
                    ornate={isRealmKey}
                    elevation="surface"
                    className="p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          {isRealmKey && (
                            <Badge tone="gold" dot>
                              <Compass className="w-3 h-3" />
                              <span>{tProg('researchPage.realmCrossingKey')}</span>
                            </Badge>
                          )}
                          <div className="ds-title text-xl text-[var(--ds-ink)] leading-tight">
                            {tProg(`devotions.${dev.id}.name`)}
                          </div>
                          <div className="text-[11px] font-semibold text-[var(--ds-lapis-soft)]">
                            {tProg(`devotions.${dev.id}.effect`)}
                          </div>
                        </div>

                        <Badge
                          tone={
                            dev.isQueued ? 'lapis' : isMax ? 'gold' : 'pewter'
                          }
                        >
                          {tProg('researchPage.levelLabel', {
                            current: dev.level,
                            max: dev.maxLevel,
                          })}
                        </Badge>
                      </div>

                      <p className="text-xs text-[var(--ds-ink-muted)] leading-relaxed">
                        {tProg(`devotions.${dev.id}.desc`)}
                      </p>

                      {reqs.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {reqs.map((req) => (
                            <Badge key={req} tone="ochre">
                              <Lock className="w-3 h-3" />
                              <span>{req}</span>
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[var(--ds-border-hairline)] space-y-2.5">
                      {!isMax && (
                        <div className="flex items-center justify-between gap-2 text-xs ds-num">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              affordable
                                ? 'text-[var(--ds-lapis-soft)]'
                                : 'text-[var(--ds-terracotta-soft)]'
                            }`}
                          >
                            <ResourceIcon kind="faith" size={14} />
                            <span>{fmtNum(dev.nextFaithCost)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ds-ink-subtle)]">
                            <Clock className="w-3 h-3" />
                            <span>{fmtDuration(dev.nextDurationSeconds)}</span>
                          </span>
                        </div>
                      )}

                      <Button
                        variant={canStartNow ? 'primary' : 'locked'}
                        size="sm"
                        fullWidth
                        disabled={!canStartNow}
                        onClick={() => void startDevotion(dev.id)}
                        className="min-h-[44px] sm:min-h-[36px]"
                      >
                        {dev.isQueued ? (
                          <>
                            <Flame className="w-3.5 h-3.5" />
                            <span>{tProg('researchPage.queuedBadge')}</span>
                          </>
                        ) : isMax ? (
                          <span>{tProg('researchPage.maxedBadge')}</span>
                        ) : !dev.canResearch ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>{tProg('researchPage.lockedBadge')}</span>
                          </>
                        ) : (
                          <>
                            <Flame className="w-3.5 h-3.5" />
                            <span>{tProg('researchPage.performRiteCta')}</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </Surface>
                );
              })}
            </div>
          </section>

          {/* Divine Powers Panel */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3 pb-1.5 border-b border-[var(--ds-border-hairline)]">
              <div>
                <h2 className="ds-title text-2xl text-[var(--ds-gold-bright)]">
                  {tProg('researchPage.divinePowersTitle')}
                </h2>
                <p className="text-xs text-[var(--ds-ink-subtle)]">
                  {tProg('researchPage.divinePowersSubtitle')}
                </p>
              </div>
              <Tabs
                ariaLabel={tProg('researchPage.divinePowersTitle')}
                variant="filter"
                activeId={powerFilter}
                onChange={setPowerFilter}
                items={[
                  {
                    id: 'all',
                    label: tProg('researchPage.ownedFilter', {
                      count: progression.divinePowers.length,
                    }),
                  },
                  {
                    id: 'owned',
                    label: tProg('researchPage.ownedOnly', {
                      count: ownedPowerCount,
                    }),
                  },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-stretch">
              {sortedPowers.map((power) => {
                const isPolisBuff = power.effectMode === 'polis_buff';
                const activeEntry = snapshot.activeDivinePowers.find(
                  (a) => a.powerId === power.id
                );
                const activeRemSec = activeEntry
                  ? Math.max(
                      0,
                      Math.round((new Date(activeEntry.expiresAt).getTime() - nowMs) / 1000)
                    )
                  : 0;
                const cdRemSec = power.readyAt
                  ? Math.max(
                      0,
                      Math.round((new Date(power.readyAt).getTime() - nowMs) / 1000)
                    )
                  : 0;
                const onCooldownLive = cdRemSec > 0;
                const activeLive = activeRemSec > 0;
                const affordable = liveResources.faith >= power.faithCost;

                return (
                  <Surface
                    key={power.id}
                    tier={activeLive ? 'gilded' : power.owned ? 'frame' : 'hairline'}
                    elevation="surface"
                    className={`p-4 flex flex-col justify-between gap-3 ${
                      power.owned ? '' : 'opacity-75'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone={power.owned ? 'gold' : 'neutral'}>
                          {tProg(`minorGods.${power.minorGodId}.name`)}
                        </Badge>
                        {activeLive ? (
                          <Badge tone="olive" dot pulse>
                            {tProg('researchPage.activeBuffBadge', {
                              time: fmtDuration(activeRemSec),
                            })}
                          </Badge>
                        ) : onCooldownLive ? (
                          <Badge tone="ochre">
                            {tProg('researchPage.cooldownBadge', {
                              time: fmtDuration(cdRemSec),
                            })}
                          </Badge>
                        ) : !power.owned ? (
                          <Badge tone="neutral">
                            <Lock className="w-3 h-3" />
                            <span>{tProg('researchPage.unownedBadge')}</span>
                          </Badge>
                        ) : !isPolisBuff ? (
                          <Badge tone="pewter">
                            {tProg('researchPage.phase2Badge')}
                          </Badge>
                        ) : null}
                      </div>

                      <div>
                        <div className="ds-title text-xl text-[var(--ds-ink)] leading-tight">
                          {tProg(`divinePowers.${power.id}.name`)}
                        </div>
                        <div className="text-[11px] font-semibold text-[var(--ds-gold-bright)] mt-0.5">
                          {tProg(`divinePowers.${power.id}.effect`)}
                        </div>
                      </div>

                      <p className="text-xs text-[var(--ds-ink-muted)] leading-relaxed">
                        {tProg(`divinePowers.${power.id}.desc`)}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[var(--ds-border-hairline)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs ds-num">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            affordable
                              ? 'text-[var(--ds-lapis-soft)]'
                              : 'text-[var(--ds-terracotta-soft)]'
                          }`}
                        >
                          <ResourceIcon kind="faith" size={14} />
                          <span>{power.faithCost}</span>
                        </span>
                        <span className="text-[11px] text-[var(--ds-ink-subtle)]">
                          {power.durationSeconds > 0
                            ? tProg('researchPage.durationLabel', {
                                time: fmtDuration(power.durationSeconds),
                              })
                            : tProg('researchPage.instantLabel')}{' '}
                          ·{' '}
                          {tProg('researchPage.cooldownLabel', {
                            time: fmtDuration(power.cooldownSeconds),
                          })}
                        </span>
                      </div>

                      <Button
                        variant={
                          power.owned && isPolisBuff && !onCooldownLive && !activeLive && affordable
                            ? 'primary'
                            : power.owned
                            ? 'secondary'
                            : 'locked'
                        }
                        size="sm"
                        fullWidth
                        disabled={!power.owned}
                        onClick={() => setSelectedPowerId(power.id)}
                        className="min-h-[44px] sm:min-h-[36px]"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {power.owned && isPolisBuff
                            ? tProg('researchPage.invokeCta')
                            : tProg('researchPage.inspectCta')}
                        </span>
                      </Button>
                    </div>
                  </Surface>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <DivinePowerModal
        power={selectedPower}
        open={Boolean(selectedPower)}
        onClose={() => setSelectedPowerId(null)}
      />

      <EraAscensionModal
        open={eraModalOpen}
        onClose={() => setEraModalOpen(false)}
      />
    </div>
  );
}
