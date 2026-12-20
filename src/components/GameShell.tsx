'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LogOut, ServerCog } from 'lucide-react';
import type { EraNumber } from '@/db/schema';
import { getBuildingArtPath, getPlayerAvatarPath } from '@/lib/game/art';
import type { ModifierBreakdownItem } from '@/lib/game/modifiers';
import {
  NavRail,
  PlayerIdentityBadge,
  PolisCrestButton,
  QueueDock,
  RadialPolisMenu,
  Surface,
  TopEconomyBar,
  type EconomyBreakdownRow,
  type MineralTone,
  type NavRailItem,
  type PolisNodeData,
  type PolisPulseStatus,
  type QueueChannel,
} from '@/components/ds';
import { AmbrosiaWardrobeModal } from './AmbrosiaWardrobeModal';
import { LanguageToggle } from './LanguageToggle';
import { LeaderboardProfileModal } from './LeaderboardProfileModal';
import { usePolis } from './PolisProvider';

type NavSectionId =
  | 'build'
  | 'research'
  | 'military'
  | 'map'
  | 'market'
  | 'alliance'
  | 'forum';

const ERA_ROMAN: Record<EraNumber, 'I' | 'II' | 'III' | 'IV'> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
};

const ERA_ID: Record<EraNumber, 'ARCHAIC' | 'CLASSICAL' | 'HEROIC' | 'MYTHIC'> = {
  1: 'ARCHAIC',
  2: 'CLASSICAL',
  3: 'HEROIC',
  4: 'MYTHIC',
};

function fmtRemaining(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

function toneForSource(source: ModifierBreakdownItem['source'], isNegative: boolean): MineralTone {
  if (isNegative) return 'terracotta';
  switch (source) {
    case 'major_god':
    case 'minor_god':
      return 'gold';
    case 'divine_power':
    case 'devotion':
      return 'lapis';
    case 'tech':
    case 'realm':
      return 'olive';
    case 'era':
      return 'ochre';
    default:
      return 'pewter';
  }
}

export function GameShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const tNav = useTranslations('nav');
  const tRealms = useTranslations('realms');
  const tGods = useTranslations('gods');
  const tBld = useTranslations('buildings');
  const tRes = useTranslations('resources');
  const tConstraints = useTranslations('constraints');
  const tTel = useTranslations('telemetry');
  const tCommon = useTranslations('common');
  const tShell = useTranslations('shell');
  const tProg = useTranslations('progression');
  const tMil = useTranslations('military');

  const {
    snapshot,
    military,
    expeditions,
    allPolises,
    liveResources,
    resourcePopups,
    nowMs,
    userRole,
    username,
    playerStats,
    nightTruceEnabled,
    hoverPreview,
    busyAction,
    feedbackToast,
    pushToast,
    selectPolis,
    cancelQueueItem,
    cancelScience,
    cancelDevotion,
    cancelMilitaryQueue,
  } = usePolis();

  const [radialOpen, setRadialOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const activeNavId: NavSectionId = pathname.startsWith('/game/research')
    ? 'research'
    : pathname.startsWith('/game/military')
    ? 'military'
    : pathname.startsWith('/game/map')
    ? 'map'
    : pathname.startsWith('/game/market')
    ? 'market'
    : pathname.startsWith('/game/alliance')
    ? 'alliance'
    : pathname.startsWith('/game/forum')
    ? 'forum'
    : 'build';

  // Tab shortcut opens Astrolabe polis switcher
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
        return;
      }
      if (allPolises.length <= 1) return;
      e.preventDefault();
      setRadialOpen((open) => !open);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allPolises.length]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const clockText = new Date(nowMs).toISOString().slice(11, 16);
  const godName = tGods(`${snapshot.god}.name`);
  const godBonus = tGods(`${snapshot.god}.bonus`);
  const eraRoman = ERA_ROMAN[snapshot.era];
  const eraName = tProg(`eras.${ERA_ID[snapshot.era]}.name`);

  // Format server-authoritative modifier pipeline breakdowns (ZERO client economy math)
  const formatModifierRows = useMemo(() => {
    const formatItem = (item: ModifierBreakdownItem): EconomyBreakdownRow => {
      let label = item.sourceId;
      if (item.sourceId === 'civic_joy') {
        label = tTel('sourceLabels.civic_joy');
      } else if (item.sourceId === 'civic_workers') {
        label = tTel('sourceLabels.civic_workers');
      } else if (item.source === 'server_config') {
        label = tTel('sourceLabels.server_config');
      } else if (item.source === 'major_god') {
        const name = tGods.has(`${item.sourceId}.name`)
          ? tGods(`${item.sourceId}.name`)
          : item.sourceId;
        label = tTel('sourceLabels.major_god', { name });
      } else if (item.source === 'minor_god') {
        const name = tProg.has(`minorGods.${item.sourceId}.name`)
          ? tProg(`minorGods.${item.sourceId}.name`)
          : item.sourceId;
        label = tTel('sourceLabels.minor_god', { name });
      } else if (item.source === 'realm') {
        const name = tRealms.has(item.sourceId) ? tRealms(item.sourceId) : item.sourceId;
        label = tTel('sourceLabels.realm', { name });
      } else if (item.source === 'era') {
        const name = tProg.has(`eras.${item.sourceId}.name`)
          ? tProg(`eras.${item.sourceId}.name`)
          : item.sourceId;
        label = tTel('sourceLabels.era', { name });
      } else if (item.source === 'tech') {
        const name = tProg.has(`techs.${item.sourceId}.name`)
          ? tProg(`techs.${item.sourceId}.name`)
          : item.sourceId;
        label = tTel('sourceLabels.tech', { name });
      } else if (item.source === 'devotion') {
        const name = tProg.has(`devotions.${item.sourceId}.name`)
          ? tProg(`devotions.${item.sourceId}.name`)
          : item.sourceId;
        label = tTel('sourceLabels.devotion', { name });
      } else if (item.source === 'divine_power') {
        const name = tProg.has(`divinePowers.${item.sourceId}.name`)
          ? tProg(`divinePowers.${item.sourceId}.name`)
          : item.sourceId;
        label = tTel('sourceLabels.divine_power', { name });
      }

      if (item.operation === 'mul') {
        const pct = Math.round((item.value - 1) * 100);
        const isNeg = pct < 0;
        return {
          label,
          value: item.source === 'server_config' ? `${item.value}×` : `${pct >= 0 ? '+' : ''}${pct}%`,
          tone: toneForSource(item.source, isNeg),
        };
      }

      const rounded = Math.round(item.value * 100) / 100;
      const isNeg = rounded < 0;
      return {
        label,
        value: `${rounded >= 0 ? '+' : ''}${rounded}`,
        tone: toneForSource(item.source, isNeg),
      };
    };

    const bd = snapshot.economyBreakdowns;
    return {
      wood: bd.ratesPerHour.wood.breakdown.map(formatItem),
      stone: bd.ratesPerHour.stone.breakdown.map(formatItem),
      grain: bd.ratesPerHour.grain.breakdown.map(formatItem),
      gold: bd.ratesPerHour.gold.breakdown.map(formatItem),
      faith: bd.ratesPerHour.faith.breakdown.map(formatItem),
      workers: bd.maxWorkers.breakdown.map(formatItem),
      joy: bd.joy.breakdown.map(formatItem),
      baseRates: {
        wood: Math.round(bd.ratesPerHour.wood.base),
        stone: Math.round(bd.ratesPerHour.stone.base),
        grain: Math.round(bd.ratesPerHour.grain.base),
        gold: Math.round(bd.ratesPerHour.gold.base),
      },
    };
  }, [snapshot.economyBreakdowns, tGods, tProg, tRealms, tTel]);

  const amphLevel =
    snapshot.buildings.find((b) => b.type === 'AMPHITHEATER')?.level ?? 0;
  const joyBonusPct = Math.round((snapshot.constraints.joy.multiplier - 1) * 100);

  const economyTelemetry = useMemo(
    () => ({
      godName,
      baseRates: formatModifierRows.baseRates,
      faithRatePerHour: Math.round(snapshot.constraints.faith.ratePerHour),
      joySummary:
        amphLevel > 0
          ? tShell('joyAmphitheater', { level: amphLevel })
          : joyBonusPct < 0
          ? tShell('joyNeedsAmphitheater')
          : tShell('joyStable'),
    }),
    [
      amphLevel,
      formatModifierRows.baseRates,
      godName,
      joyBonusPct,
      snapshot.constraints.faith.ratePerHour,
      tShell,
    ]
  );

  const activePowerBadges = useMemo(
    () =>
      snapshot.activeDivinePowers.map((power) => {
        const remSec = Math.max(
          0,
          Math.round((new Date(power.expiresAt).getTime() - nowMs) / 1000)
        );
        return {
          id: power.id,
          label: tProg(`divinePowers.${power.powerId}.name`),
          remainingText: fmtRemaining(remSec),
          summary: tProg(`divinePowers.${power.powerId}.effect`),
        };
      }),
    [nowMs, snapshot.activeDivinePowers, tProg]
  );

  const topBarLabels = useMemo(
    () => ({
      resources: {
        wood: tRes('wood'),
        stone: tRes('stone'),
        grain: tRes('grain'),
        gold: tRes('gold'),
      },
      flavors: {
        wood: tTel('flavors.wood'),
        stone: tTel('flavors.stone'),
        grain: tTel('flavors.grain'),
        gold: tTel('flavors.gold'),
        workers: tTel('flavors.workers'),
        joy: tTel('flavors.joy'),
        faith: tTel('flavors.faith'),
      },
      workers: tConstraints('workers'),
      joy: tConstraints('joy'),
      faith: tConstraints('faith'),
      stored: tTel('stored'),
      basePerHour: tTel('baseRate'),
      netPerHour: tTel('netRate'),
      fullRate: tTel('fullHalted'),
      fullShort: tTel('full'),
      fillIn: tTel('timeToFull'),
      vaultFull: tTel('vaultFull'),
      halted: tTel('halted'),
      godBonus: (name: string) => tTel('godBonus', { god: name }),
      civicJoy: tTel('civicJoy'),
      assigned: tTel('assigned'),
      workforceCap: tTel('workforceCap'),
      available: tTel('availableIdle'),
      utilization: tTel('utilization'),
      status: tTel('status'),
      prosperous: tTel('prosperous'),
      unrest: tTel('unrest'),
      outputMod: tTel('outputModifier'),
      balance: tTel('balance'),
      needsAmphitheater: tTel('needsAmphitheater'),
      civicStable: tTel('civicStable'),
      patronDeity: tTel('patron'),
      currentPool: tTel('stored'),
      generationPerHour: tTel('favorRate'),
      maxed: tTel('maxed'),
      maxIn: tTel('timeToMax'),
    }),
    [tConstraints, tRes, tTel]
  );

  // Build PolisNodeData list for Astrolabe & Crest
  const polisNodes = useMemo<PolisNodeData[]>(() => {
    const isAnyFull =
      liveResources.wood >= snapshot.storageCapacity.wood ||
      liveResources.stone >= snapshot.storageCapacity.stone ||
      liveResources.grain >= snapshot.storageCapacity.grain ||
      liveResources.gold >= snapshot.storageCapacity.gold;
    const activeStatus: PolisPulseStatus = isAnyFull
      ? 'full'
      : snapshot.queue.length === 0
      ? 'idle'
      : 'stable';

    return allPolises.map((p) => {
      const pEra = p.id === snapshot.id ? snapshot.era : (p.era ?? 1);
      const roman = ERA_ROMAN[pEra];
      return {
        id: p.id,
        name: p.name,
        realm: tRealms(p.realm),
        coords: `(${p.q}, ${p.r})`,
        godName,
        capital: p.isCapital,
        eraRoman: roman,
        eraLabel: tShell('eraShort', { roman }),
        status: p.id === snapshot.id ? activeStatus : 'stable',
        artSrc: getBuildingArtPath('AGORA'),
      };
    });
  }, [
    allPolises,
    godName,
    liveResources,
    snapshot.era,
    snapshot.id,
    snapshot.queue.length,
    snapshot.storageCapacity,
    tRealms,
    tShell,
  ]);

  const activePolisNode =
    polisNodes.find((p) => p.id === snapshot.id) ?? polisNodes[0];

  const activeExpeditionsCount = useMemo(
    () =>
      expeditions.filter(
        (e) =>
          e.status === 'OUTBOUND' ||
          e.status === 'RETURNING' ||
          e.status === 'RECALLED'
      ).length,
    [expeditions]
  );

  const militaryNavCount =
    (military?.queue.length ?? snapshot.unitQueueSummary.activeCount) +
    activeExpeditionsCount;

  const navItems: NavRailItem<NavSectionId>[] = [
    { id: 'build', label: tNav('buildings'), icon: 'build', count: snapshot.queue.length },
    {
      id: 'research',
      label: tNav('research'),
      icon: 'research',
      count: snapshot.researchQueue.length,
    },
    {
      id: 'military',
      label: tNav('military'),
      icon: 'military',
      count: militaryNavCount,
    },
    { id: 'map', label: tNav('map'), icon: 'map' },
    { id: 'market', label: tNav('market'), icon: 'market' },
    { id: 'alliance', label: tNav('alliance'), icon: 'alliance' },
    { id: 'forum', label: tNav('forum'), icon: 'forum' },
  ];

  const handleNavChange = (id: NavSectionId) => {
    if (id === 'build') {
      router.push('/game/buildings');
      return;
    }
    if (id === 'research') {
      router.push('/game/research');
      return;
    }
    if (id === 'military') {
      router.push('/game/military');
      return;
    }
    if (id === 'map') {
      router.push('/game/map');
      return;
    }
    if (id === 'market') {
      router.push('/game/market');
      return;
    }
    if (id === 'alliance') {
      router.push('/game/alliance');
      return;
    }
    if (id === 'forum') {
      router.push('/game/forum');
      return;
    }
    const labels: Record<NavSectionId, string> = {
      build: tNav('buildings'),
      research: tNav('research'),
      military: tNav('militaryFull'),
      map: tNav('map'),
      market: tNav('market'),
      alliance: tNav('alliance'),
      forum: tNav('forum'),
    };
    pushToast(tShell('moduleSoon', { section: labels[id] }), 'info');
  };

  const queueChannels: QueueChannel[] = useMemo(() => {
    const buildItems = snapshot.queue.map((item) => {
      const startMs = new Date(item.startedAt).getTime();
      const endMs = new Date(item.completesAt).getTime();
      return {
        id: item.id,
        label: `${tBld(`items.${item.buildingType}.name`)} · ${tBld('lvlShort')} ${item.targetLevel}`,
        meta: snapshot.name,
        totalSec: Math.max(1, Math.round((endMs - startMs) / 1000)),
        remainingSec: Math.max(0, Math.round((endMs - nowMs) / 1000)),
        artSrc: getBuildingArtPath(item.buildingType),
        cancelable: !busyAction,
      };
    });

    const researchItems = snapshot.researchQueue.map((item) => {
      const startMs = new Date(item.startedAt).getTime();
      const endMs = new Date(item.completesAt).getTime();
      const isScience = item.track === 'science';
      const nameKey = isScience
        ? `techs.${item.targetId}.name`
        : `devotions.${item.targetId}.name`;
      const name = tProg.has(nameKey) ? tProg(nameKey) : item.targetId;
      return {
        id: item.id,
        label: `${name} · ${tBld('lvlShort')} ${item.targetLevel}`,
        meta: isScience ? tShell('scienceTrack') : tShell('devotionTrack'),
        badge: isScience ? tShell('scienceTrack') : tShell('devotionTrack'),
        totalSec: Math.max(1, Math.round((endMs - startMs) / 1000)),
        remainingSec: Math.max(0, Math.round((endMs - nowMs) / 1000)),
        artSrc: getBuildingArtPath(isScience ? 'ACADEMY' : 'TEMPLE'),
        cancelable: !busyAction,
      };
    });

    const armyItems = [];
    const fleetQueueItems = [];
    if (military?.queue) {
      for (const qItem of military.queue) {
        const startMs = new Date(qItem.startedAt).getTime();
        const endMs = new Date(qItem.completesAt).getTime();
        const isDefense = qItem.queueKind === 'defense';
        const nameKey = isDefense
          ? `defenses.${qItem.entityId}.name`
          : `units.${qItem.entityId}.name`;
        const name = tMil.has(nameKey) ? tMil(nameKey) : qItem.entityId;
        const isShip = qItem.buildingId === 'SHIPYARD';
        const entry = {
          id: qItem.id,
          label: `${qItem.remainingCount}× ${name}`,
          meta: `${qItem.completedCount}/${qItem.quantity} · ${snapshot.name}`,
          badge: isDefense
            ? tMil('tabs.defenses')
            : isShip
            ? tMil('tabs.shipyard')
            : tShell('armyQueueUnit'),
          totalSec: Math.max(1, Math.round((endMs - startMs) / 1000)),
          remainingSec: Math.max(0, Math.round((endMs - nowMs) / 1000)),
          artSrc: getBuildingArtPath(
            (qItem.buildingId as Parameters<typeof getBuildingArtPath>[0]) ||
              'BARRACKS'
          ),
          cancelable: !busyAction,
        };
        if (isShip) {
          fleetQueueItems.push(entry);
        } else {
          armyItems.push(entry);
        }
      }
    }

    const activeExpEntries = expeditions
      .filter(
        (e) =>
          e.status === 'OUTBOUND' ||
          e.status === 'RETURNING' ||
          e.status === 'RECALLED'
      )
      .map((e) => {
        const startMs = new Date(e.departedAt).getTime();
        const targetTimeIso =
          e.status === 'OUTBOUND' ? e.arrivesAt : e.returnAt ?? e.arrivesAt;
        const endMs = new Date(targetTimeIso).getTime();
        const statusLabel =
          e.status === 'OUTBOUND'
            ? tShell('expeditionOutbound')
            : e.status === 'RETURNING'
            ? tShell('expeditionReturning')
            : tShell('expeditionRecalled');
        const missionLabel = tMil.has(`movements.missions.${e.missionType}`)
          ? tMil(`movements.missions.${e.missionType}`)
          : e.missionType === 'EXPLORE_RUINS'
          ? tMil('movements.missionExplore')
          : tMil('movements.missionAttack');
        return {
          id: `exp:${e.id}`,
          label: `${missionLabel} · ${statusLabel}`,
          meta: `${tRealms(e.targetRealm)} (${e.targetQ}, ${e.targetR})`,
          badge: e.isNaval ? tMil('movements.navalTag') : tMil('movements.landTag'),
          totalSec: Math.max(1, Math.round((endMs - startMs) / 1000)),
          remainingSec: Math.max(0, Math.round((endMs - nowMs) / 1000)),
          artSrc: getBuildingArtPath(e.isNaval ? 'SHIPYARD' : 'BARRACKS'),
          cancelable: false,
        };
      })
      .sort((a, b) => a.remainingSec - b.remainingSec);

    return [
      { kind: 'build', title: tShell('queues.build'), tone: 'gold', items: buildItems },
      {
        kind: 'research',
        title: tShell('queues.research'),
        tone: 'lapis',
        items: researchItems,
      },
      { kind: 'troops', title: tShell('queues.troops'), tone: 'ochre', items: armyItems },
      {
        kind: 'fleets',
        title: tShell('queues.fleets'),
        tone: 'pewter',
        items: [...activeExpEntries, ...fleetQueueItems],
      },
    ];
  }, [
    busyAction,
    expeditions,
    military,
    nowMs,
    snapshot.name,
    snapshot.queue,
    snapshot.researchQueue,
    tBld,
    tMil,
    tProg,
    tRealms,
    tShell,
  ]);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-[228px_minmax(0,1fr)] bg-[var(--ds-canvas)] text-[var(--ds-ink)]">
      {/* Left Command Column */}
      <NavRail
        items={navItems}
        activeId={activeNavId}
        onChange={handleNavChange}
        clockText={clockText}
        truceLabel={nightTruceEnabled ? tShell('truceActive') : tShell('truceOpen')}
        playerSlot={
          <PlayerIdentityBadge
            layout="sidebar"
            username={username}
            godName={godName}
            godBonus={godBonus}
            rank={playerStats.rank}
            totalPlayers={playerStats.totalPlayers}
            points={playerStats.points}
            pointsToNextRank={playerStats.pointsToNextRank}
            ambrosia={snapshot.ambrosia}
            avatarSrc={getPlayerAvatarPath(snapshot.god)}
            breakdown={playerStats.breakdown}
            onOpenProfile={() => setLeaderboardOpen(true)}
            onOpenWardrobe={() => setWardrobeOpen(true)}
            labels={{
              buildings: tShell('playerCard.buildings'),
              research: tShell('playerCard.research'),
              army: tShell('playerCard.army'),
              fleet: tShell('playerCard.fleet'),
              defense: tShell('playerCard.defense'),
              leader: tShell('playerCard.leader'),
              leaderOf: (count) => tShell('playerCard.leaderOf', { count }),
              tiedWith: (r) => tShell('playerCard.tiedWith', { rank: r }),
              gapToNext: (pts, r) =>
                tShell('playerCard.gapToNext', { points: pts, rank: r }),
              patronDeity: tShell('playerCard.patronDeity'),
              pointsBreakdown: tShell('playerCard.pointsBreakdown'),
              total: tShell('playerCard.total'),
              pts: tShell('playerCard.pts'),
              ambrosia: tShell('ambrosiaLabel'),
              stored: tShell('playerCard.stored'),
              capacity: tShell('playerCard.capacity'),
              unlimited: tShell('playerCard.unlimited'),
              source: tShell('playerCard.source'),
              sourceValue: tShell('playerCard.sourceValue'),
              openRankingAria: tShell('openLeaderboardAria'),
              openWardrobeAria: tShell('openWardrobeAria'),
              openWardrobeHint: tShell('playerCard.openWardrobeHint'),
              openRankingHint: tShell('playerCard.openRankingHint'),
            }}
          />
        }
        polisSlot={
          activePolisNode ? (
            <PolisCrestButton
              fullWidth
              activePolis={activePolisNode}
              allPolises={polisNodes}
              ariaLabel={tShell('switchPolisAria', {
                name: activePolisNode.name,
                count: polisNodes.length,
              })}
              countLabel={tShell('polisCount', { count: polisNodes.length })}
              onClick={() => setRadialOpen(true)}
            />
          ) : null
        }
        footerActions={
          <>
            {userRole === 'ADMIN' && (
              <Link
                href="/admin"
                aria-label={tNav('archon')}
                title={tNav('archon')}
                className="w-7 h-7 rounded-[2px] inline-flex items-center justify-center text-[var(--ds-gold)] hover:text-[var(--ds-gold-bright)] hover:bg-white/[0.05] transition-colors shrink-0"
              >
                <ServerCog className="w-3.5 h-3.5" />
              </Link>
            )}
            <LanguageToggle micro />
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              aria-label={tCommon('logout')}
              title={tCommon('logout')}
              className="w-7 h-7 rounded-[2px] inline-flex items-center justify-center text-[var(--ds-ink-subtle)] hover:text-[var(--ds-terracotta-soft)] hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </>
        }
      />

      {/* Right Workspace Column */}
      <div className="flex flex-col flex-1 min-w-0 lg:min-h-0">
        <header className="ds-surface-rail border-b border-[var(--ds-border-hairline)] px-3 py-2 shrink-0">
          <TopEconomyBar
            amounts={{
              wood: liveResources.wood,
              stone: liveResources.stone,
              grain: liveResources.grain,
              gold: liveResources.gold,
            }}
            capacities={{
              wood: snapshot.storageCapacity.wood,
              stone: snapshot.storageCapacity.stone,
              grain: snapshot.storageCapacity.grain,
              gold: snapshot.storageCapacity.gold,
            }}
            ratesPerHour={{
              wood: snapshot.ratesPerHour.wood,
              stone: snapshot.ratesPerHour.stone,
              grain: snapshot.ratesPerHour.grain,
              gold: snapshot.ratesPerHour.gold,
            }}
            constraints={{
              workersUsed: snapshot.constraints.workers.used,
              workersMax: snapshot.constraints.workers.max,
              joyBonusPct,
              faithCurrent: liveResources.faith,
              faithMax: snapshot.storageCapacity.faith,
            }}
            preview={hoverPreview}
            popups={resourcePopups}
            telemetryMeta={economyTelemetry}
            eraBadge={{
              roman: eraRoman,
              label: `${tShell('eraShort', { roman: eraRoman })} · ${eraName}`,
              canAscend: snapshot.canAscendEra,
              ascendHint: tShell('eraReadyBadge'),
              onClick: () => router.push('/game/buildings?ascend=1'),
            }}
            relicsBadge={{
              label: tShell('relicsLabel'),
              count: military?.relics ?? snapshot.relics,
              tooltip: tShell('relicsTooltip'),
              onClick: () => router.push('/game/military?tab=barracks'),
            }}
            activePowers={activePowerBadges}
            breakdowns={{
              wood: formatModifierRows.wood,
              stone: formatModifierRows.stone,
              grain: formatModifierRows.grain,
              gold: formatModifierRows.gold,
              faith: formatModifierRows.faith,
              workers: formatModifierRows.workers,
              joy: formatModifierRows.joy,
            }}
            labels={topBarLabels}
          />
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 flex flex-col">
          {children}
        </main>

        <footer className="shrink-0">
          <QueueDock
            channels={queueChannels}
            labels={{
              close: tShell('queueDock.close'),
              cancelRefund: tShell('queueDock.cancelRefund'),
              idleSuffix: tShell('queueDock.idle'),
              progressAriaPrefix: tShell('queueDock.progressOf'),
            }}
            onCancel={(kind, entryId) => {
              if (kind === 'build') {
                void cancelQueueItem(entryId);
              } else if (kind === 'research') {
                const entry = snapshot.researchQueue.find((r) => r.id === entryId);
                if (entry?.track === 'science') {
                  void cancelScience(entryId);
                } else if (entry?.track === 'devotion') {
                  void cancelDevotion(entryId);
                }
              } else if (kind === 'troops' || kind === 'fleets') {
                if (!entryId.startsWith('exp:')) {
                  void cancelMilitaryQueue(entryId);
                }
              }
            }}
            onJumpIdle={(kind) => {
              if (kind === 'build') {
                router.push('/game/buildings');
              } else if (kind === 'research') {
                router.push('/game/research');
              } else if (kind === 'troops') {
                router.push('/game/military?tab=barracks');
              } else if (kind === 'fleets') {
                router.push('/game/military?tab=shipyard');
              }
            }}
          />
        </footer>
      </div>

      <RadialPolisMenu
        open={radialOpen}
        polises={polisNodes}
        activeId={snapshot.id}
        onSelect={(id) => {
          void selectPolis(id);
        }}
        onClose={() => setRadialOpen(false)}
      />

      <LeaderboardProfileModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
      />

      <AmbrosiaWardrobeModal
        open={wardrobeOpen}
        onClose={() => setWardrobeOpen(false)}
      />

      {feedbackToast && (
        <div
          key={feedbackToast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] ds-reveal-up max-w-[92vw]"
        >
          <Surface
            tier="gilded"
            elevation="elevated"
            className="px-4 py-2 text-xs sm:text-[13px] font-semibold text-[var(--ds-ink)] whitespace-nowrap"
          >
            {feedbackToast.text}
          </Surface>
        </div>
      )}
    </div>
  );
}
