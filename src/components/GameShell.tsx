'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LogOut, ServerCog } from 'lucide-react';
import { getBuildingArtPath, getPlayerAvatarPath } from '@/lib/game/art';
import { GODS, type CoreResourceKey } from '@/lib/game/constants';
import { computePolisEconomy } from '@/lib/game/engine';
import {
  NavRail,
  PlayerIdentityBadge,
  PolisCrestButton,
  QueueDock,
  RadialPolisMenu,
  Surface,
  TopEconomyBar,
  type NavRailItem,
  type PolisNodeData,
  type PolisPulseStatus,
  type QueueChannel,
} from '@/components/ds';
import { LanguageToggle } from './LanguageToggle';
import { usePolis } from './PolisProvider';

type NavSectionId = 'polis' | 'build' | 'military' | 'map' | 'alliance' | 'forum';

export function GameShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const tNav = useTranslations('nav');
  const tRealms = useTranslations('realms');
  const tGods = useTranslations('gods');
  const tBld = useTranslations('buildings');
  const tCommon = useTranslations('common');
  const tShell = useTranslations('shell');

  const {
    snapshot,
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
  } = usePolis();

  const [radialOpen, setRadialOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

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
  const godDef = GODS[snapshot.god];
  const godName = tGods(`${snapshot.god}.name`);
  const godBonus = tGods(`${snapshot.god}.bonus`);

  // Compute exact base rates and bonuses for tooltips
  const economyTelemetry = useMemo(() => {
    const levelMap: Partial<Record<(typeof snapshot.buildings)[number]['type'], number>> = {};
    for (const b of snapshot.buildings) {
      levelMap[b.type] = b.level;
    }
    const econ = computePolisEconomy(
      levelMap,
      snapshot.god,
      { resourceSpeed: snapshot.serverSpeed.resourceSpeed },
      liveResources.faith,
      { realm: snapshot.realm }
    );
    const speed = Math.max(0.1, snapshot.serverSpeed.resourceSpeed);
    const keys: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];
    const baseRates: Partial<Record<CoreResourceKey, number>> = {};
    const godBonuses: Partial<Record<CoreResourceKey, number>> = {};
    for (const k of keys) {
      baseRates[k] = Math.round(econ.baseRatesPerHour[k] * speed);
      const bonusPct = Math.round((godDef.resourceBonuses[k] - 1) * 100);
      if (bonusPct !== 0) godBonuses[k] = bonusPct;
    }
    const amphLevel = levelMap.AMPHITHEATER ?? 0;
    const joyBonusPct = Math.round((snapshot.constraints.joy.multiplier - 1) * 100);
    return {
      godName,
      godBonuses,
      baseRates,
      faithRatePerHour: Math.round(snapshot.constraints.faith.ratePerHour),
      joyBonusPct,
      joySummary:
        amphLevel > 0
          ? tShell('joyAmphitheater', { level: amphLevel })
          : joyBonusPct < 0
          ? tShell('joyNeedsAmphitheater')
          : tShell('joyStable'),
    };
  }, [godDef, godName, liveResources.faith, snapshot, tShell]);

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

    return allPolises.map((p) => ({
      id: p.id,
      name: p.name,
      realm: tRealms(p.realm),
      coords: `(${p.q}, ${p.r})`,
      godName,
      capital: p.isCapital,
      status: p.id === snapshot.id ? activeStatus : 'stable',
      artSrc: getBuildingArtPath('AGORA'),
    }));
  }, [allPolises, godName, liveResources, snapshot.id, snapshot.queue.length, snapshot.storageCapacity, tRealms]);

  const activePolisNode =
    polisNodes.find((p) => p.id === snapshot.id) ?? polisNodes[0];

  const navItems: NavRailItem<NavSectionId>[] = [
    { id: 'build', label: tNav('buildings'), icon: 'build', count: snapshot.queue.length },
    { id: 'military', label: tNav('military'), icon: 'military' },
    { id: 'map', label: tNav('map'), icon: 'map' },
    { id: 'alliance', label: tNav('alliance'), icon: 'alliance' },
    { id: 'forum', label: tNav('forum'), icon: 'forum' },
  ];

  const handleNavChange = (id: NavSectionId) => {
    if (id === 'build' || id === 'polis') {
      router.push('/game/buildings');
      return;
    }
    const labels: Record<NavSectionId, string> = {
      polis: tNav('polis'),
      build: tNav('buildings'),
      military: tNav('militaryFull'),
      map: tNav('map'),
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

    return [
      { kind: 'build', title: tShell('queues.build'), tone: 'gold', items: buildItems },
      { kind: 'research', title: tShell('queues.research'), tone: 'lapis', items: [] },
      { kind: 'troops', title: tShell('queues.troops'), tone: 'ochre', items: [] },
      { kind: 'fleets', title: tShell('queues.fleets'), tone: 'pewter', items: [] },
    ];
  }, [busyAction, nowMs, snapshot.name, snapshot.queue, tBld, tShell]);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-[228px_minmax(0,1fr)] bg-[var(--ds-canvas)] text-[var(--ds-ink)]">
      {/* Left Command Column: Player Portrait + Ambrosía + Polis Crest + Nav + World Clock & Utility */}
      <NavRail
        items={navItems}
        activeId="build"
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
          />
        }
        polisSlot={
          activePolisNode ? (
            <PolisCrestButton
              fullWidth
              activePolis={activePolisNode}
              allPolises={polisNodes}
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

      {/* Right Workspace Column: Sticky Economy Bar + Scrollable Stage + Persistent Queue Dock */}
      <div className="flex flex-col flex-1 min-w-0 lg:min-h-0">
        {/* Top Economy Header */}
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
              joyBonusPct: economyTelemetry.joyBonusPct,
              faithCurrent: liveResources.faith,
              faithMax: snapshot.storageCapacity.faith,
            }}
            preview={hoverPreview}
            popups={resourcePopups}
            telemetryMeta={economyTelemetry}
          />
        </header>

        {/* Scrollable Stage */}
        <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 flex flex-col">
          {children}
        </main>

        {/* Living 4-Channel Queue Dock */}
        <footer className="shrink-0">
          <QueueDock
            channels={queueChannels}
            onCancel={(kind, entryId) => {
              if (kind === 'build') {
                void cancelQueueItem(entryId);
              }
            }}
            onJumpIdle={(kind) => {
              if (kind === 'build') {
                router.push('/game/buildings');
              } else {
                pushToast(tShell('queueChannelSoon'), 'info');
              }
            }}
          />
        </footer>
      </div>

      {/* Animated Astrolabe Polis Switcher */}
      <RadialPolisMenu
        open={radialOpen}
        polises={polisNodes}
        activeId={snapshot.id}
        onSelect={(id) => {
          void selectPolis(id);
        }}
        onClose={() => setRadialOpen(false)}
      />

      {/* Calm Gilded Toast */}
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
