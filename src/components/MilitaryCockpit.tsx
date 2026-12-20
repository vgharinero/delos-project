'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Anchor,
  Clock,
  Compass,
  Eye,
  FlaskConical,
  Lock,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import type { DoctrineId } from '@/db/schema';
import type { TerrainType } from '@/lib/game/map-generator';
import { DOCTRINE_IDS } from '@/lib/game/registries';
import {
  Badge,
  Button,
  Gauge,
  ResourceIcon,
  Surface,
  Tabs,
  type TabItem,
} from '@/components/ds';
import { CombatReportModal } from './CombatReportModal';
import { EspionageReportModal } from './EspionageReportModal';
import { usePolis } from './PolisProvider';
import type {
  CombatReportView,
  CombatSimulationResultView,
  EspionageReportView,
  MilitaryDefenseView,
  MilitaryUnitView,
} from './military-types';

type MilitaryTab =
  | 'barracks'
  | 'mythic'
  | 'shipyard'
  | 'defenses'
  | 'movements'
  | 'espionage'
  | 'simulator';

const ALL_TERRAINS: TerrainType[] = [
  'PLAINS',
  'FOREST',
  'MOUNTAIN',
  'BEACH',
  'SACRED_GROVE',
  'COASTAL_SEA',
  'DEEP_SEA',
];

const COST_KEYS = ['wood', 'stone', 'grain', 'gold', 'faith', 'relics'] as const;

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

function parseTabParam(raw: string | null): MilitaryTab {
  switch (raw) {
    case 'mythic':
    case 'shipyard':
    case 'defenses':
    case 'movements':
    case 'espionage':
    case 'simulator':
      return raw;
    default:
      return 'barracks';
  }
}

export function MilitaryCockpit() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tMil = useTranslations('military');
  const tMap = useTranslations('map');
  const tBld = useTranslations('buildings');
  const tProg = useTranslations('progression');
  const tGods = useTranslations('gods');
  const tRealms = useTranslations('realms');
  const tCommon = useTranslations('common');

  const {
    snapshot,
    military,
    militaryLoading,
    expeditions,
    reports,
    liveResources,
    nowMs,
    busyAction,
    errorMsg,
    clearError,
    recruitMilitary,
    cancelMilitaryQueue,
    recallExpedition,
  } = usePolis();

  const [tabOverride, setTabOverride] = useState<MilitaryTab | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [openReport, setOpenReport] = useState<CombatReportView | null>(null);
  const [manualDeepLinkReport, setManualDeepLinkReport] = useState<{
    id: string;
    token: string | null;
  } | null>(null);
  const [dismissedUrlReportId, setDismissedUrlReportId] = useState<string | null>(null);

  const [espionageReports, setEspionageReports] = useState<EspionageReportView[]>([]);
  const [espionageLoading, setEspionageLoading] = useState(false);
  const [openEspionage, setOpenEspionage] = useState<EspionageReportView | null>(null);
  const [manualDeepLinkEspionage, setManualDeepLinkEspionage] = useState<{
    id: string;
    token: string | null;
  } | null>(null);
  const [dismissedUrlEspionageId, setDismissedUrlEspionageId] = useState<string | null>(null);

  const urlReportId = searchParams.get('report');
  const urlEspionageId = searchParams.get('espionage');
  const urlToken = searchParams.get('token');
  const tab: MilitaryTab =
    tabOverride ?? (urlEspionageId ? 'espionage' : parseTabParam(searchParams.get('tab')));
  const deepLinkReport =
    manualDeepLinkReport ??
    (urlReportId && urlReportId !== dismissedUrlReportId
      ? { id: urlReportId, token: urlToken }
      : null);
  const deepLinkEspionage =
    manualDeepLinkEspionage ??
    (urlEspionageId && urlEspionageId !== dismissedUrlEspionageId
      ? { id: urlEspionageId, token: urlToken }
      : null);

  const fetchEspionageReports = useCallback(async () => {
    setEspionageLoading(true);
    try {
      const res = await fetch('/api/espionage?limit=40', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { reports?: EspionageReportView[] };
      setEspionageReports(data.reports ?? []);
    } catch {
      // Ignore transient network errors
    } finally {
      setEspionageLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/espionage?limit=40', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as { reports?: EspionageReportView[] };
        if (active) setEspionageReports(data.reports ?? []);
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, []);

  // Simulator state
  const [simTerrain, setSimTerrain] = useState<TerrainType>('PLAINS');
  const [simIsNaval, setSimIsNaval] = useState(false);
  const [simWallLevel, setSimWallLevel] = useState(0);
  const [simAtkDoc, setSimAtkDoc] = useState<DoctrineId>('PHALANX');
  const [simDefDoc, setSimDefDoc] = useState<DoctrineId>('PHALANX');
  const [simAtkUnits, setSimAtkUnits] = useState<Record<string, number>>({
    HOPLITE: 10,
  });
  const [simDefUnits, setSimDefUnits] = useState<Record<string, number>>({
    MILITIA: 12,
  });
  const [simDefDefenses, setSimDefDefenses] = useState<Record<string, number>>({});
  const [simResult, setSimResult] = useState<CombatSimulationResultView | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const activeExpeditions = useMemo(
    () =>
      expeditions.filter(
        (e) =>
          e.status === 'OUTBOUND' ||
          e.status === 'RETURNING' ||
          e.status === 'RECALLED'
      ),
    [expeditions]
  );

  const tabItems: TabItem<MilitaryTab>[] = useMemo(
    () => [
      { id: 'barracks', label: tMil('tabs.barracks') },
      { id: 'mythic', label: tMil('tabs.mythic') },
      { id: 'shipyard', label: tMil('tabs.shipyard') },
      { id: 'defenses', label: tMil('tabs.defenses') },
      {
        id: 'movements',
        label: tMil('tabs.movements'),
        count: activeExpeditions.length,
      },
      {
        id: 'espionage',
        label: tMil('tabs.espionage'),
        count: espionageReports.length,
      },
      { id: 'simulator', label: tMil('tabs.simulator') },
    ],
    [activeExpeditions.length, espionageReports.length, tMil]
  );

  const groupedUnits = useMemo(() => {
    const all = military?.units ?? [];
    return {
      human: all.filter((u) => u.family === 'human'),
      hero: all.filter((u) => u.family === 'hero'),
      majorMythic: all.filter(
        (u) => u.family === 'mythic' && Boolean(u.prerequisites.majorGod)
      ),
      minorMythic: all.filter(
        (u) => u.family === 'mythic' && Boolean(u.prerequisites.minorGod)
      ),
      naval: all.filter((u) => u.family === 'naval'),
    };
  }, [military?.units]);

  const formatPrereqToken = (token: string): string => {
    const parts = token.split(':');
    const kind = parts[0];
    if (kind === 'ERA') {
      return tMil('prereqs.era', { era: parts[1] ?? '' });
    }
    if (kind === 'BUILDING') {
      const bldId = parts[1] ?? '';
      const name = tBld.has(`items.${bldId}.name`)
        ? tBld(`items.${bldId}.name`)
        : bldId;
      return tMil('prereqs.building', { name, level: parts[2] ?? '1' });
    }
    if (kind === 'TECH') {
      const techId = parts[1] ?? '';
      const name = tProg.has(`techs.${techId}.name`)
        ? tProg(`techs.${techId}.name`)
        : techId;
      return tMil('prereqs.tech', { name, level: parts[2] ?? '1' });
    }
    if (kind === 'DEVOTION') {
      const devId = parts[1] ?? '';
      const name = tProg.has(`devotions.${devId}.name`)
        ? tProg(`devotions.${devId}.name`)
        : devId;
      return tMil('prereqs.devotion', { name, level: parts[2] ?? '1' });
    }
    if (kind === 'MAJOR_GOD') {
      const gId = parts[1] ?? '';
      const name = tGods.has(`${gId}.name`) ? tGods(`${gId}.name`) : gId;
      return tMil('prereqs.majorGod', { name });
    }
    if (kind === 'MINOR_GOD') {
      const mId = parts[1] ?? '';
      const name = tProg.has(`minorGods.${mId}.name`)
        ? tProg(`minorGods.${mId}.name`)
        : mId;
      return tMil('prereqs.minorGod', { name });
    }
    return token;
  };

  const getQty = (id: string) => Math.max(1, Math.min(500, quantities[id] ?? 1));

  const getAvailable = (key: (typeof COST_KEYS)[number]): number => {
    if (key === 'relics') return military?.relics ?? snapshot.relics;
    return liveResources[key];
  };

  const renderCostPills = (cost: Record<(typeof COST_KEYS)[number], number>, qty: number) => (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 ds-num text-[11px]">
      {COST_KEYS.map((k) => {
        const needed = cost[k] * qty;
        if (needed <= 0) return null;
        const short = getAvailable(k) < needed;
        return (
          <span
            key={k}
            className={`inline-flex items-center gap-1 font-medium ${
              short ? 'text-[var(--ds-terracotta-soft)]' : 'text-[var(--ds-ink-muted)]'
            }`}
          >
            <ResourceIcon kind={k} size={13} />
            <span>{fmtNum(needed)}</span>
          </span>
        );
      })}
    </div>
  );

  const renderUnitCard = (u: MilitaryUnitView) => {
    const qty = getQty(u.id);
    const affordable = COST_KEYS.every((k) => getAvailable(k) >= u.cost[k] * qty);
    const canRecruit = u.unlocked && affordable && !busyAction;
    const totalSec = u.unitDurationSeconds * qty;

    return (
      <Surface
        key={u.id}
        tier={u.unlocked ? 'frame' : 'hairline'}
        elevation="surface"
        className="p-3.5 sm:p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ds-eyebrow text-[var(--ds-gold)]">
                  {tMil(`roles.${u.role}`)}
                </span>
                {u.isNaval && (
                  <Badge tone="lapis">{tMil('families.naval')}</Badge>
                )}
              </div>
              <h3 className="ds-title text-xl text-[var(--ds-ink)] leading-tight mt-0.5">
                {tMil(`units.${u.id}.name`)}
              </h3>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                {tMil('stats.owned')}
              </div>
              <div className="ds-num text-base font-bold text-[var(--ds-gold-bright)]">
                {u.owned.toLocaleString()}
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--ds-ink-muted)] leading-snug">
            {tMil(`units.${u.id}.desc`)}
          </p>

          {/* Compact Stat Strip */}
          <div className="grid grid-cols-4 gap-1.5 ds-num text-[11px]">
            <div className="px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
              <span className="text-[9px] uppercase text-[var(--ds-ink-subtle)] block">
                {tMil('stats.attack')}
              </span>
              <span className="font-semibold text-[var(--ds-ink)]">{u.attack}</span>
            </div>
            <div className="px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
              <span className="text-[9px] uppercase text-[var(--ds-ink-subtle)] block">
                {tMil('stats.defense')}
              </span>
              <span className="font-semibold text-[var(--ds-ink)]">{u.defense}</span>
            </div>
            <div className="px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
              <span className="text-[9px] uppercase text-[var(--ds-ink-subtle)] block">
                {tMil('stats.hp')}
              </span>
              <span className="font-semibold text-[var(--ds-ink)]">{u.hp}</span>
            </div>
            <div className="px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
              <span className="text-[9px] uppercase text-[var(--ds-ink-subtle)] block">
                {tMil('stats.speed')}
              </span>
              <span className="font-semibold text-[var(--ds-ink)]">{u.speed}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 ds-num text-[11px] text-[var(--ds-ink-subtle)]">
            <span>
              {tMil('stats.cargo')}: {u.cargoCapacity}
            </span>
            {u.transportSlots > 0 ? (
              <span className="text-[var(--ds-lapis-soft)]">
                {tMil('stats.slots')}: {u.transportSlots}
              </span>
            ) : !u.isNaval ? (
              <span>
                {tMil('stats.weight')}: {u.transportWeight}
              </span>
            ) : null}
            <span>
              {tMil('stats.upkeep')}: {u.grainUpkeepPerHour}/h
            </span>
            <span>
              {tMil('stats.workers')}: {u.workersCost}
            </span>
          </div>

          {!u.unlocked && u.missingRequirements.length > 0 && (
            <div className="px-2.5 py-2 rounded-[2px] border border-[var(--ds-ochre)]/45 bg-[var(--ds-ochre)]/10 text-[11px] text-[var(--ds-ochre-soft)] flex items-start gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{u.missingRequirements.map(formatPrereqToken).join(' · ')}</span>
            </div>
          )}
        </div>

        <div className="pt-2.5 border-t border-[var(--ds-border-hairline)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renderCostPills(u.cost, qty)}
            <span className="ds-num inline-flex items-center gap-1 text-[11px] text-[var(--ds-ink-subtle)] shrink-0">
              <Clock className="w-3 h-3" />
              <span>{tMil('stats.totalTime', { time: fmtDuration(totalSec) })}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--ds-ink-subtle)] shrink-0">
              <span>{tMil('actions.quantityLabel')}</span>
              <input
                type="number"
                min={1}
                max={500}
                value={qty}
                onChange={(e) =>
                  setQuantities((prev) => ({
                    ...prev,
                    [u.id]: Math.max(1, Math.min(500, Math.floor(Number(e.target.value) || 1))),
                  }))
                }
                className="w-20 min-h-[44px] px-2.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] ds-num text-right focus:outline-none focus:border-[var(--ds-gold)]"
              />
            </label>
            <Button
              variant={canRecruit ? 'primary' : 'locked'}
              size="md"
              disabled={!canRecruit}
              loading={busyAction}
              onClick={() => void recruitMilitary('unit', u.id, qty)}
              className="flex-1 min-h-[44px]"
            >
              {u.unlocked ? tMil('actions.recruit') : tMil('prereqs.locked')}
            </Button>
          </div>
        </div>
      </Surface>
    );
  };

  const renderDefenseCard = (d: MilitaryDefenseView) => {
    const qty = getQty(d.id);
    const affordable = COST_KEYS.every((k) => getAvailable(k) >= d.cost[k] * qty);
    const canBuild = d.unlocked && affordable && !busyAction;
    const totalSec = d.unitDurationSeconds * qty;

    return (
      <Surface
        key={d.id}
        tier={d.unlocked ? 'frame' : 'hairline'}
        elevation="surface"
        className="p-3.5 sm:p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={d.isCoastal ? 'lapis' : 'ochre'}>
                  {d.isCoastal ? tMil('stats.coastal') : tMil('stats.inland')}
                </Badge>
                <Badge tone="olive">
                  {tMil('stats.rebuildRatio', {
                    pct: Math.round(d.rebuildRatio * 100),
                  })}
                </Badge>
              </div>
              <h3 className="ds-title text-xl text-[var(--ds-ink)] leading-tight mt-1">
                {tMil(`defenses.${d.id}.name`)}
              </h3>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                {tMil('stats.owned')}
              </div>
              <div className="ds-num text-base font-bold text-[var(--ds-gold-bright)]">
                {d.owned.toLocaleString()}
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--ds-ink-muted)] leading-snug">
            {tMil(`defenses.${d.id}.desc`)}
          </p>

          <div className="grid grid-cols-3 gap-1.5 ds-num text-[11px]">
            <div className="px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
              <span className="text-[9px] uppercase text-[var(--ds-ink-subtle)] block">
                {tMil('stats.attack')}
              </span>
              <span className="font-semibold text-[var(--ds-ink)]">{d.attack}</span>
            </div>
            <div className="px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
              <span className="text-[9px] uppercase text-[var(--ds-ink-subtle)] block">
                {tMil('stats.defense')}
              </span>
              <span className="font-semibold text-[var(--ds-ink)]">{d.defense}</span>
            </div>
            <div className="px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
              <span className="text-[9px] uppercase text-[var(--ds-ink-subtle)] block">
                {tMil('stats.hp')}
              </span>
              <span className="font-semibold text-[var(--ds-ink)]">{d.hp}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 ds-num text-[11px] text-[var(--ds-ink-subtle)]">
            <span>{tMil('stats.antiNaval', { mult: d.antiNavalMultiplier })}</span>
            <span>{tMil('stats.antiLand', { mult: d.antiLandMultiplier })}</span>
          </div>

          {!d.unlocked && d.missingRequirements.length > 0 && (
            <div className="px-2.5 py-2 rounded-[2px] border border-[var(--ds-ochre)]/45 bg-[var(--ds-ochre)]/10 text-[11px] text-[var(--ds-ochre-soft)] flex items-start gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{d.missingRequirements.map(formatPrereqToken).join(' · ')}</span>
            </div>
          )}
        </div>

        <div className="pt-2.5 border-t border-[var(--ds-border-hairline)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renderCostPills(d.cost, qty)}
            <span className="ds-num inline-flex items-center gap-1 text-[11px] text-[var(--ds-ink-subtle)] shrink-0">
              <Clock className="w-3 h-3" />
              <span>{tMil('stats.totalTime', { time: fmtDuration(totalSec) })}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--ds-ink-subtle)] shrink-0">
              <span>{tMil('actions.quantityLabel')}</span>
              <input
                type="number"
                min={1}
                max={500}
                value={qty}
                onChange={(e) =>
                  setQuantities((prev) => ({
                    ...prev,
                    [d.id]: Math.max(1, Math.min(500, Math.floor(Number(e.target.value) || 1))),
                  }))
                }
                className="w-20 min-h-[44px] px-2.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] ds-num text-right focus:outline-none focus:border-[var(--ds-gold)]"
              />
            </label>
            <Button
              variant={canBuild ? 'primary' : 'locked'}
              size="md"
              disabled={!canBuild}
              loading={busyAction}
              onClick={() => void recruitMilitary('defense', d.id, qty)}
              className="flex-1 min-h-[44px]"
            >
              {d.unlocked ? tMil('actions.buildDefense') : tMil('prereqs.locked')}
            </Button>
          </div>
        </div>
      </Surface>
    );
  };

  const handleRunSimulation = async () => {
    setSimBusy(true);
    setSimError(null);
    try {
      const res = await fetch('/api/combat/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seed: `sim-${Date.now()}`,
          terrain: simTerrain,
          isNaval: simIsNaval,
          attacker: {
            units: simAtkUnits,
            doctrine: simAtkDoc,
          },
          defender: {
            units: simDefUnits,
            defenses: simDefDefenses,
            doctrine: simDefDoc,
            wallLevel: simWallLevel,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSimError(data.error || tMil('errors.GENERIC'));
        return;
      }
      setSimResult(data as CombatSimulationResultView);
    } catch {
      setSimError(tMil('errors.GENERIC'));
    } finally {
      setSimBusy(false);
    }
  };

  const simUnitOptions = military?.units ?? [];
  const simDefenseOptions = military?.defenses ?? [];

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <Surface
        tier="gilded"
        elevation="surface"
        className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="space-y-1 min-w-0">
          <div className="ds-eyebrow text-[var(--ds-gold)]">
            {tMil('eyebrow')}
          </div>
          <h1 className="ds-title text-2xl sm:text-3xl text-[var(--ds-ink)] leading-tight">
            {tMil('title')}
          </h1>
          <p className="ds-body text-xs sm:text-sm text-[var(--ds-ink-muted)] max-w-2xl">
            {tMil('subtitle')}
          </p>
        </div>

        <Button
          variant="secondary"
          size="md"
          onClick={() => router.push('/game/map')}
          className="min-h-[44px] shrink-0"
        >
          <Compass className="w-4 h-4" />
          <span>{tMil('openMapCta')}</span>
        </Button>
      </Surface>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Surface tier="hairline" elevation="recessed" className="p-3">
          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
            {tMil('summary.workersUsed')}
          </div>
          <div className="ds-num text-lg font-bold text-[var(--ds-ink)] mt-0.5">
            {military?.armyWorkersUsed ?? 0}
          </div>
        </Surface>
        <Surface tier="hairline" elevation="recessed" className="p-3">
          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
            {tMil('summary.grainUpkeep')}
          </div>
          <div className="ds-num text-lg font-bold text-[var(--ds-ochre-soft)] mt-0.5">
            {tMil('summary.perHour', {
              value: military?.armyGrainUpkeepPerHour ?? 0,
            })}
          </div>
        </Surface>
        <Surface tier="hairline" elevation="recessed" className="p-3">
          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
            {tMil('summary.cargoCap')}
          </div>
          <div className="ds-num text-lg font-bold text-[var(--ds-gold-bright)] mt-0.5">
            {(military?.fleetCapacity.totalCargoCapacity ?? 0).toLocaleString()}
          </div>
        </Surface>
        <Surface tier="hairline" elevation="recessed" className="p-3">
          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
            {tMil('summary.activeMovements')}
          </div>
          <div className="ds-num text-lg font-bold text-[var(--ds-lapis-soft)] mt-0.5">
            {activeExpeditions.length}
          </div>
        </Surface>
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
            className="ds-btn ds-btn-ghost min-h-[36px] px-2.5 text-xs"
          >
            {tCommon('close')}
          </button>
        </div>
      )}

      {/* Active Recruitment Queue Strip */}
      {military && military.queue.length > 0 && (
        <Surface tier="frame" elevation="surface" className="p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="ds-eyebrow text-[var(--ds-gold)]">
              {tMil('sections.activeQueue')} ({military.queue.length})
            </span>
            <span className="text-[11px] text-[var(--ds-ink-subtle)]">
              {tMil('queue.refundHint')}
            </span>
          </div>
          <div className="space-y-2">
            {military.queue.map((q) => {
              const startMs = new Date(q.startedAt).getTime();
              const endMs = new Date(q.completesAt).getTime();
              const totalSec = Math.max(1, (endMs - startMs) / 1000);
              const remSec = Math.max(0, (endMs - nowMs) / 1000);
              const pct = Math.min(100, Math.max(2, ((totalSec - remSec) / totalSec) * 100));
              const nameKey =
                q.queueKind === 'unit'
                  ? `units.${q.entityId}.name`
                  : `defenses.${q.entityId}.name`;
              const label = tMil.has(nameKey) ? tMil(nameKey) : q.entityId;
              return (
                <div
                  key={q.id}
                  className="p-2.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-semibold text-[var(--ds-ink)]">
                        {q.remainingCount}× {label}
                      </span>
                      <span className="text-[11px] text-[var(--ds-ink-subtle)] ds-num">
                        {tMil('queue.progress', {
                          done: q.completedCount,
                          total: q.quantity,
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="ds-num font-semibold text-[var(--ds-gold-bright)]">
                        {fmtDuration(remSec)}
                      </span>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void cancelMilitaryQueue(q.id)}
                        className="ds-btn ds-btn-danger min-h-[36px] px-2.5 text-[11px]"
                      >
                        <X className="w-3 h-3" />
                        <span>{tMil('actions.cancelRefund')}</span>
                      </button>
                    </div>
                  </div>
                  <Gauge
                    percent={pct}
                    tone={q.buildingId === 'SHIPYARD' ? 'pewter' : 'ochre'}
                    size="xs"
                    ariaLabel={label}
                  />
                </div>
              );
            })}
          </div>
        </Surface>
      )}

      {/* 6 Canonical Tabs */}
      <div className="border-b border-[var(--ds-border-hairline)] overflow-x-auto">
        <Tabs
          ariaLabel={tMil('title')}
          variant="primary"
          activeId={tab}
          onChange={(next) => setTabOverride(next)}
          items={tabItems}
          className="border-b-0 min-w-max"
        />
      </div>

      {militaryLoading && !military && (
        <Surface tier="hairline" elevation="recessed" className="p-8 text-center text-sm text-[var(--ds-ink-muted)]">
          {tCommon('loading')}
        </Surface>
      )}

      {/* TAB 1: BARRACKS */}
      {tab === 'barracks' && military && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Swords className="w-4 h-4 text-[var(--ds-gold)]" />
              <h2 className="ds-eyebrow text-[var(--ds-gold)]">
                {tMil('sections.humanUnits')}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {groupedUnits.human.map(renderUnitCard)}
            </div>
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--ds-ochre-soft)]" />
              <h2 className="ds-eyebrow text-[var(--ds-ochre-soft)]">
                {tMil('sections.heroes')}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {groupedUnits.hero.map(renderUnitCard)}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: MYTHIC TEMPLE */}
      {tab === 'mythic' && military && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--ds-lapis-soft)]" />
              <h2 className="ds-eyebrow text-[var(--ds-lapis-soft)]">
                {tMil('sections.majorMythic')}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {groupedUnits.majorMythic.map(renderUnitCard)}
            </div>
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--ds-gold)]" />
              <h2 className="ds-eyebrow text-[var(--ds-gold)]">
                {tMil('sections.minorMythic')}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {groupedUnits.minorMythic.map(renderUnitCard)}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: SHIPYARD */}
      {tab === 'shipyard' && military && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Anchor className="w-4 h-4 text-[var(--ds-lapis-soft)]" />
            <h2 className="ds-eyebrow text-[var(--ds-lapis-soft)]">
              {tMil('sections.navalFleet')}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {groupedUnits.naval.map(renderUnitCard)}
          </div>
        </section>
      )}

      {/* TAB 4: WALL & DEFENSES */}
      {tab === 'defenses' && military && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[var(--ds-pewter-soft)]" />
            <h2 className="ds-eyebrow text-[var(--ds-pewter-soft)]">
              {tMil('sections.fixedDefenses')}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {military.defenses.map(renderDefenseCard)}
          </div>
        </section>
      )}

      {/* TAB 5: ACTIVE MOVEMENTS & REPORTS */}
      {tab === 'movements' && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <h2 className="ds-eyebrow text-[var(--ds-gold)]">
              {tMil('tabs.movements')} ({activeExpeditions.length})
            </h2>

            {activeExpeditions.length === 0 ? (
              <Surface tier="hairline" elevation="recessed" className="p-6 text-center space-y-2">
                <p className="text-sm text-[var(--ds-ink-muted)]">
                  {tMil('movements.empty')}
                </p>
                <p className="text-xs text-[var(--ds-ink-subtle)]">
                  {tMil('movements.emptyHint')}
                </p>
                <div className="pt-1">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => router.push('/game/map')}
                    className="min-h-[44px]"
                  >
                    <Compass className="w-4 h-4" />
                    <span>{tMil('openMapCta')}</span>
                  </Button>
                </div>
              </Surface>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {activeExpeditions.map((exp) => {
                  const targetIso =
                    exp.status === 'OUTBOUND'
                      ? exp.arrivesAt
                      : exp.returnAt ?? exp.arrivesAt;
                  const remSec = Math.max(
                    0,
                    Math.round((new Date(targetIso).getTime() - nowMs) / 1000)
                  );
                  const missionLabel = tMil.has(
                    `movements.missions.${exp.missionType}`
                  )
                    ? tMil(`movements.missions.${exp.missionType}`)
                    : exp.missionType === 'EXPLORE_RUINS'
                    ? tMil('movements.missionExplore')
                    : tMil('movements.missionAttack');
                  const unitChips = Object.entries(exp.units).filter(
                    ([, qty]) => (qty ?? 0) > 0
                  );

                  return (
                    <Surface
                      key={exp.id}
                      tier="gilded"
                      elevation="surface"
                      className="p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              tone={
                                exp.status === 'OUTBOUND'
                                  ? 'gold'
                                  : exp.status === 'RECALLED'
                                  ? 'ochre'
                                  : 'olive'
                              }
                              dot
                            >
                              {tMil(`movements.status.${exp.status}`)}
                            </Badge>
                            <Badge tone={exp.isNaval ? 'lapis' : 'pewter'}>
                              {exp.isNaval
                                ? tMil('movements.navalTag')
                                : tMil('movements.landTag')}
                            </Badge>
                          </div>
                          <div className="ds-title text-lg text-[var(--ds-ink)]">
                            {missionLabel}
                          </div>
                          <div className="ds-num text-xs text-[var(--ds-ink-subtle)]">
                            {tMil('movements.targetLabel')}: {tRealms(exp.targetRealm)} ({exp.targetQ}, {exp.targetR}) ·{' '}
                            {tMil(`doctrines.${exp.doctrine}.name`)}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                            {exp.status === 'OUTBOUND'
                              ? tMil('movements.etaLabel')
                              : tMil('movements.returnLabel')}
                          </div>
                          <div className="ds-num text-lg font-bold text-[var(--ds-gold-bright)]">
                            {fmtDuration(remSec)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {unitChips.map(([id, qty]) => (
                          <span
                            key={id}
                            className="ds-num px-2 py-0.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[11px] text-[var(--ds-ink-muted)]"
                          >
                            {qty}× {tMil.has(`units.${id}.name`) ? tMil(`units.${id}.name`) : id}
                          </span>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-[var(--ds-border-hairline)] flex flex-wrap items-center justify-between gap-2">
                        <span className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                          {tMil('movements.grainSpent', { amount: exp.grainSpent })}
                        </span>

                        <div className="flex items-center gap-2">
                          {exp.reportId && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setManualDeepLinkReport({ id: exp.reportId!, token: null })
                              }
                              className="min-h-[44px] sm:min-h-[36px]"
                            >
                              <ScrollText className="w-3.5 h-3.5" />
                              <span>{tMil('actions.viewReport')}</span>
                            </Button>
                          )}
                          {exp.status === 'OUTBOUND' && (
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={busyAction}
                              onClick={() => void recallExpedition(exp.id)}
                              className="min-h-[44px] sm:min-h-[36px]"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{tMil('actions.recall')}</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </Surface>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: ESPIONAGE REPORTS */}
      {tab === 'espionage' && (
        <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[var(--ds-gold)]" />
              <h2 className="ds-eyebrow text-[var(--ds-gold)]">
                {tMil('sections.espionageReports')} ({espionageReports.length})
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={espionageLoading}
              onClick={() => void fetchEspionageReports()}
              className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${espionageLoading ? 'animate-spin' : ''}`}
              />
              <span>{tMil('actions.refresh')}</span>
            </Button>
          </div>

          {espionageLoading && espionageReports.length === 0 ? (
            <p className="text-xs text-[var(--ds-ink-subtle)]">{tCommon('loading')}</p>
          ) : espionageReports.length === 0 ? (
            <div className="p-6 text-center rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] space-y-1.5">
              <p className="text-sm text-[var(--ds-ink-muted)]">
                {tMil('espionageModal.empty')}
              </p>
              <p className="text-xs text-[var(--ds-ink-subtle)]">
                {tMil('espionageModal.emptyHint')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--ds-border-hairline)]">
              {espionageReports.map((rep) => {
                const isDef = rep.role === 'defender';
                return (
                  <div
                    key={rep.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            isDef
                              ? 'ochre'
                              : rep.success
                              ? 'olive'
                              : 'terracotta'
                          }
                          dot
                        >
                          {isDef
                            ? tMil('espionageModal.roleDefender')
                            : rep.success
                            ? tMil('espionageModal.outcomeSuccess')
                            : tMil('espionageModal.outcomeFailed')}
                        </Badge>
                        <span className="font-semibold text-[var(--ds-ink)] ds-num">
                          {tRealms(rep.targetRealm)} ({rep.targetQ}, {rep.targetR})
                        </span>
                        {!isDef && (
                          <Badge tone="pewter">
                            {tMil('espionageModal.tierBadge', {
                              tier: rep.intelTier,
                            })}
                          </Badge>
                        )}
                        {!isDef && rep.doctrineRevealed && (
                          <Badge tone="gold">
                            {tMil('espionageModal.doctrineRevealedTag')}
                          </Badge>
                        )}
                      </div>
                      <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                        {tMil('espionageModal.scoutsLost', {
                          count: rep.scoutsLost,
                        })}{' '}
                        · {new Date(rep.createdAt).toLocaleString()}
                      </div>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setOpenEspionage(rep)}
                      className="min-h-[44px] sm:min-h-[36px] shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{tMil('actions.viewReport')}</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Surface>
      )}

      {/* TAB 6: APPROXIMATE COMBAT SIMULATOR */}
      {tab === 'simulator' && (
        <div className="space-y-4">
          {/* Disclaimer */}
          <div className="p-3.5 rounded-[3px] border border-[var(--ds-ochre)]/55 bg-[var(--ds-ochre)]/10 flex items-start gap-2.5 text-xs text-[var(--ds-ochre-soft)]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                {tMil('simulator.disclaimerTitle')}
              </div>
              <p className="mt-0.5 leading-snug opacity-90">
                {tMil('simulator.disclaimerBody')}
              </p>
            </div>
          </div>

          <Surface tier="frame" elevation="surface" className="p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 text-xs">
                <span className="ds-eyebrow text-[var(--ds-ink-subtle)] block">
                  {tMil('simulator.terrainLabel')}
                </span>
                <select
                  value={simTerrain}
                  onChange={(e) => setSimTerrain(e.target.value as TerrainType)}
                  className="w-full min-h-[44px] px-2.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-[var(--ds-ink)] text-xs focus:outline-none focus:border-[var(--ds-gold)]"
                >
                  {ALL_TERRAINS.map((ter) => (
                    <option key={ter} value={ter}>
                      {tMap(`terrains.${ter}`)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="ds-eyebrow text-[var(--ds-ink-subtle)] block">
                  {tMil('simulator.wallLabel')}
                </span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={simWallLevel}
                  onChange={(e) =>
                    setSimWallLevel(Math.max(0, Math.min(20, Math.floor(Number(e.target.value) || 0))))
                  }
                  className="w-full min-h-[44px] px-2.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-[var(--ds-ink)] ds-num text-xs focus:outline-none focus:border-[var(--ds-gold)]"
                />
              </label>

              <label className="flex items-center gap-2.5 p-2.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] cursor-pointer min-h-[44px] self-end">
                <input
                  type="checkbox"
                  checked={simIsNaval}
                  onChange={(e) => setSimIsNaval(e.target.checked)}
                  className="w-4 h-4 accent-[var(--ds-gold)]"
                />
                <span className="text-xs text-[var(--ds-ink)] leading-tight">
                  <span className="font-semibold block">{tMil('simulator.navalToggle')}</span>
                  <span className="text-[10px] text-[var(--ds-ink-subtle)]">
                    {tMil('simulator.navalDesc')}
                  </span>
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Attacker */}
              <Surface tier="hairline" elevation="recessed" className="p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="ds-title text-lg text-[var(--ds-gold-bright)]">
                    {tMil('simulator.attackerTitle')}
                  </h3>
                  <select
                    value={simAtkDoc}
                    onChange={(e) => setSimAtkDoc(e.target.value as DoctrineId)}
                    aria-label={tMil('simulator.doctrineLabel')}
                    className="min-h-[38px] px-2 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)]"
                  >
                    {DOCTRINE_IDS.map((d) => (
                      <option key={d} value={d}>
                        {tMil(`doctrines.${d}.name`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                  {simUnitOptions.map((u) => (
                    <label
                      key={u.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[2px] bg-[var(--ds-surface)] border border-[var(--ds-border-hairline)] text-[11px]"
                    >
                      <span className="truncate text-[var(--ds-ink-muted)]">
                        {tMil(`units.${u.id}.name`)}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={9999}
                        value={simAtkUnits[u.id] ?? 0}
                        onChange={(e) => {
                          const v = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          setSimAtkUnits((prev) => ({ ...prev, [u.id]: v }));
                        }}
                        className="w-16 min-h-[34px] px-1.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] ds-num text-right"
                      />
                    </label>
                  ))}
                </div>
              </Surface>

              {/* Defender */}
              <Surface tier="hairline" elevation="recessed" className="p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="ds-title text-lg text-[var(--ds-lapis-soft)]">
                    {tMil('simulator.defenderTitle')}
                  </h3>
                  <select
                    value={simDefDoc}
                    onChange={(e) => setSimDefDoc(e.target.value as DoctrineId)}
                    aria-label={tMil('simulator.doctrineLabel')}
                    className="min-h-[38px] px-2 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)]"
                  >
                    {DOCTRINE_IDS.map((d) => (
                      <option key={d} value={d}>
                        {tMil(`doctrines.${d}.name`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[190px] overflow-y-auto pr-1">
                  {simUnitOptions.map((u) => (
                    <label
                      key={u.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[2px] bg-[var(--ds-surface)] border border-[var(--ds-border-hairline)] text-[11px]"
                    >
                      <span className="truncate text-[var(--ds-ink-muted)]">
                        {tMil(`units.${u.id}.name`)}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={9999}
                        value={simDefUnits[u.id] ?? 0}
                        onChange={(e) => {
                          const v = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          setSimDefUnits((prev) => ({ ...prev, [u.id]: v }));
                        }}
                        className="w-16 min-h-[34px] px-1.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] ds-num text-right"
                      />
                    </label>
                  ))}
                </div>

                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-1.5">
                  <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)] block">
                    {tMil('simulator.defensesLabel')}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {simDefenseOptions.map((d) => (
                      <label
                        key={d.id}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[2px] bg-[var(--ds-surface)] border border-[var(--ds-border-hairline)] text-[11px]"
                      >
                        <span className="truncate text-[var(--ds-ink-muted)]">
                          {tMil(`defenses.${d.id}.name`)}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={9999}
                          value={simDefDefenses[d.id] ?? 0}
                          onChange={(e) => {
                            const v = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            setSimDefDefenses((prev) => ({ ...prev, [d.id]: v }));
                          }}
                          className="w-16 min-h-[34px] px-1.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] ds-num text-right"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </Surface>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="ghost"
                size="md"
                onClick={() => {
                  setSimAtkUnits({ HOPLITE: 10 });
                  setSimDefUnits({ MILITIA: 12 });
                  setSimDefDefenses({});
                  setSimResult(null);
                  setSimError(null);
                }}
                className="min-h-[44px]"
              >
                {tMil('actions.resetSim')}
              </Button>
              <Button
                variant="primary"
                size="md"
                loading={simBusy}
                onClick={() => void handleRunSimulation()}
                className="min-h-[44px]"
              >
                <FlaskConical className="w-4 h-4" />
                <span>
                  {simBusy
                    ? tMil('actions.simulating')
                    : tMil('actions.simulate')}
                </span>
              </Button>
            </div>

            {simError && (
              <div className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]">
                {simError}
              </div>
            )}
          </Surface>

          {/* Simulator Result */}
          <Surface tier="gilded" elevation="surface" className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="ds-title text-xl text-[var(--ds-ink)]">
                {tMil('simulator.resultTitle')}
              </h3>
              {simResult && (
                <Badge
                  tone={
                    simResult.winner === 'attacker'
                      ? 'olive'
                      : simResult.winner === 'defender'
                      ? 'terracotta'
                      : 'ochre'
                  }
                  dot
                >
                  {tMil(`movements.winner.${simResult.winner}`)}
                </Badge>
              )}
            </div>

            {!simResult ? (
              <p className="text-xs text-[var(--ds-ink-subtle)]">
                {tMil('simulator.noResultYet')}
              </p>
            ) : (
              <div className="space-y-3">
                {simResult.navalPhase.transportsSunk && (
                  <div className="p-3 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)]">
                    {tMil('simulator.sunkWarning')}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5 ds-num text-xs">
                  <div className="p-2.5 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
                    <div className="text-[10px] uppercase text-[var(--ds-ink-subtle)]">
                      {tMil('simulator.navalRounds')}
                    </div>
                    <div className="font-bold text-base text-[var(--ds-lapis-soft)]">
                      {simResult.navalPhase.rounds.length}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
                    <div className="text-[10px] uppercase text-[var(--ds-ink-subtle)]">
                      {tMil('simulator.landRounds')}
                    </div>
                    <div className="font-bold text-base text-[var(--ds-gold-bright)]">
                      {simResult.landPhase.rounds.length}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]">
                    <div className="text-[10px] uppercase text-[var(--ds-ink-subtle)]">
                      {tMil('simulator.gloryLabel')}
                    </div>
                    <div className="font-bold text-base text-[var(--ds-olive-soft)]">
                      +{simResult.glory}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-terracotta-soft)]">
                      {tMil('simulator.attackerLosses')}
                    </div>
                    <div className="flex flex-wrap gap-1.5 ds-num">
                      {Object.entries(simResult.attackerTotalLosses)
                        .filter(([, q]) => (q ?? 0) > 0)
                        .map(([id, q]) => (
                          <span
                            key={id}
                            className="px-2 py-0.5 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]"
                          >
                            {q}× {tMil.has(`units.${id}.name`) ? tMil(`units.${id}.name`) : id}
                          </span>
                        ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-olive-soft)]">
                      {tMil('simulator.defenderLosses')}
                    </div>
                    <div className="flex flex-wrap gap-1.5 ds-num">
                      {Object.entries(simResult.defenderTotalLosses)
                        .filter(([, q]) => (q ?? 0) > 0)
                        .map(([id, q]) => (
                          <span
                            key={id}
                            className="px-2 py-0.5 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]"
                          >
                            {q}× {tMil.has(`units.${id}.name`) ? tMil(`units.${id}.name`) : id}
                          </span>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Surface>
        </div>
      )}

      {/* Recent Battle Reports List (always accessible below main tab panel) */}
      <Surface tier="frame" elevation="surface" className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-[var(--ds-gold)]" />
            <h2 className="ds-eyebrow text-[var(--ds-gold)]">
              {tMil('sections.recentReports')} ({reports.length})
            </h2>
          </div>
        </div>

        {reports.length === 0 ? (
          <p className="text-xs text-[var(--ds-ink-subtle)]">
            {tMil('movements.noReports')}
          </p>
        ) : (
          <div className="divide-y divide-[var(--ds-border-hairline)]">
            {reports.map((rep) => {
              const targetLabel =
                rep.targetNameKey && tMap.has(`poiNames.${rep.targetNameKey}`)
                  ? tMap(`poiNames.${rep.targetNameKey}`)
                  : `${tRealms(rep.targetRealm)} (${rep.targetQ}, ${rep.targetR})`;
              return (
                <div
                  key={rep.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          rep.winner === 'attacker'
                            ? 'olive'
                            : rep.winner === 'defender'
                            ? 'terracotta'
                            : 'ochre'
                        }
                        dot
                      >
                        {tMil(`movements.winner.${rep.winner}`)}
                      </Badge>
                      <span className="font-semibold text-[var(--ds-ink)] truncate">
                        {targetLabel}
                      </span>
                      <Badge tone={rep.isNaval ? 'lapis' : 'pewter'}>
                        {rep.isNaval
                          ? tMil('movements.navalTag')
                          : tMil('movements.landTag')}
                      </Badge>
                    </div>
                    <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                      {tMap(`terrains.${rep.terrain}`)} ·{' '}
                      {new Date(rep.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setOpenReport(rep)}
                    className="min-h-[44px] sm:min-h-[36px] shrink-0"
                  >
                    <ScrollText className="w-3.5 h-3.5" />
                    <span>{tMil('actions.viewReport')}</span>
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Surface>

      {/* Direct report modal (from recent list) */}
      <CombatReportModal
        report={openReport}
        open={Boolean(openReport)}
        onClose={() => setOpenReport(null)}
      />

      {/* Deep-link or expedition report modal (fetches by ID + optional share token) */}
      <CombatReportModal
        reportId={deepLinkReport?.id ?? null}
        shareToken={deepLinkReport?.token ?? null}
        open={Boolean(deepLinkReport)}
        onClose={() => {
          if (manualDeepLinkReport) {
            setManualDeepLinkReport(null);
          } else if (urlReportId) {
            setDismissedUrlReportId(urlReportId);
          }
        }}
      />

      {/* Direct espionage report modal */}
      <EspionageReportModal
        report={openEspionage}
        open={Boolean(openEspionage)}
        onClose={() => setOpenEspionage(null)}
      />

      {/* Deep-link espionage report modal */}
      <EspionageReportModal
        reportId={deepLinkEspionage?.id ?? null}
        shareToken={deepLinkEspionage?.token ?? null}
        open={Boolean(deepLinkEspionage)}
        onClose={() => {
          if (manualDeepLinkEspionage) {
            setManualDeepLinkEspionage(null);
          } else if (urlEspionageId) {
            setDismissedUrlEspionageId(urlEspionageId);
          }
        }}
      />
    </div>
  );
}
