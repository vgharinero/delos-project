'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowRight, ArrowUp, Clock, Crown, Lock, Shield, X } from 'lucide-react';
import type { BuildingType, DoctrineId, EraNumber } from '@/db/schema';
import { EraAscensionModal } from '@/components/EraAscensionModal';
import { getBuildingArtPath, RESOURCE_ART } from '@/lib/game/art';
import { DOCTRINE_IDS } from '@/lib/game/registries';
import {
  BUILDINGS,
  GODS,
  MAX_BUILDING_QUEUE_ITEMS,
  type BuildingCategory,
  type CoreResourceKey,
} from '@/lib/game/constants';
import {
  getUpgradeCost,
  getUpgradeDurationSeconds,
} from '@/lib/game/engine';
import {
  Badge,
  Button,
  Gauge,
  ResourceIcon,
  Surface,
  Tabs,
  type TabItem,
} from '@/components/ds';
import { usePolis } from '@/components/PolisProvider';

type StageTab = 'edificios' | 'investigacion' | 'produccion';
type FilterCategory = 'all' | BuildingCategory;

const COST_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

const RES_LABEL_ES: Record<CoreResourceKey, string> = {
  wood: 'Madera',
  stone: 'Mármol',
  grain: 'Grano',
  gold: 'Dracmas',
};

const CAT_LABEL_KEY: Record<BuildingCategory, string> = {
  resource: 'categories.resource',
  civic: 'categories.civic',
  knowledge: 'categories.knowledge',
  military: 'categories.military',
};

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString('es-ES');
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

function fmtFillTime(current: number, cap: number, ratePerHour: number): string {
  if (current >= cap) return 'Lleno';
  if (ratePerHour <= 0) return '—';
  const hours = (cap - current) / ratePerHour;
  if (hours < 1) return `~${Math.max(1, Math.round(hours * 60))}m`;
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return m > 0 ? `~${h}h ${String(m).padStart(2, '0')}m` : `~${h}h`;
}

function buildingMetric(type: BuildingType, level: number): { label: string; value: string } {
  const def = BUILDINGS[type];
  if (def.baseProductionPerHour > 0) {
    const prod =
      level <= 0
        ? 0
        : Math.round(def.baseProductionPerHour * Math.pow(def.productionFactor, level - 1));
    return { label: 'Base / hora', value: `${fmtNum(prod)}/h` };
  }
  if (def.storageBonusPerLevel > 0) {
    const pct = Math.round(def.protectedStorageRatio * 100);
    return {
      label: pct > 0 ? `Capacidad (${pct}% prot.)` : 'Capacidad extra',
      value: `+${fmtNum(level * def.storageBonusPerLevel)}`,
    };
  }
  if (def.faithRatePerLevel > 0) {
    return { label: 'Devoción base', value: `+${fmtNum(level * def.faithRatePerLevel)}/h` };
  }
  if (def.workersCapacityPerLevel > 0) {
    return {
      label: 'Capacidad trab.',
      value: `+${fmtNum(level * def.workersCapacityPerLevel)}`,
    };
  }
  if (def.defenseBonusPerLevel > 0) {
    return {
      label: 'Defensa muralla',
      value: `+${Math.round(level * def.defenseBonusPerLevel * 100)}%`,
    };
  }
  if (def.joyPerLevel !== 0) {
    return {
      label: 'Júbilo cívico',
      value: `${def.joyPerLevel > 0 ? '+' : ''}${level * def.joyPerLevel}`,
    };
  }
  return {
    label: 'Nivel operativo',
    value: level > 0 ? `Niv. ${level}` : 'Sin construir',
  };
}

export default function BuildingsPage() {
  const router = useRouter();
  const tBld = useTranslations('buildings');
  const tCommon = useTranslations('common');
  const tGods = useTranslations('gods');
  const tProg = useTranslations('progression');
  const tMil = useTranslations('military');

  const {
    snapshot,
    progression,
    liveResources,
    nowMs,
    busyAction,
    errorMsg,
    clearError,
    setHoverPreview,
    upgradeBuilding,
    cancelQueueItem,
    setDefensiveDoctrine,
  } = usePolis();

  const [stageTab, setStageTab] = useState<StageTab>('edificios');
  const [category, setCategory] = useState<FilterCategory>('all');
  const [expandedType, setExpandedType] = useState<BuildingType | null>(null);
  const [eraModalOpen, setEraModalOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('ascend') === '1') {
      const raf = window.requestAnimationFrame(() => setEraModalOpen(true));
      return () => window.cancelAnimationFrame(raf);
    }
  }, []);

  const eraIdByNum: Record<EraNumber, 'ARCHAIC' | 'CLASSICAL' | 'HEROIC' | 'MYTHIC'> = {
    1: 'ARCHAIC',
    2: 'CLASSICAL',
    3: 'HEROIC',
    4: 'MYTHIC',
  };
  const currentEraId = eraIdByNum[snapshot.era];
  const nextEraId = snapshot.nextEra ? eraIdByNum[snapshot.nextEra] : null;
  const eraEval = progression?.eraAscension;

  const stageTabItems: TabItem<StageTab>[] = useMemo(
    () => [
      { id: 'edificios', label: tBld('all') === 'All' ? 'Buildings' : 'Edificios', count: snapshot.buildings.length },
      { id: 'investigacion', label: 'Investigación' },
      { id: 'produccion', label: 'Producción' },
    ],
    [snapshot.buildings.length, tBld]
  );

  const filterItems: TabItem<FilterCategory>[] = useMemo(() => {
    const countFor = (cat: BuildingCategory) =>
      snapshot.buildings.filter((b) => BUILDINGS[b.type].category === cat).length;
    return [
      { id: 'all', label: tBld('all'), count: snapshot.buildings.length },
      { id: 'resource', label: tBld(CAT_LABEL_KEY.resource), count: countFor('resource') },
      { id: 'civic', label: tBld(CAT_LABEL_KEY.civic), count: countFor('civic') },
      { id: 'knowledge', label: tBld(CAT_LABEL_KEY.knowledge), count: countFor('knowledge') },
      { id: 'military', label: tBld(CAT_LABEL_KEY.military), count: countFor('military') },
    ];
  }, [snapshot.buildings, tBld]);

  const visibleBuildings = useMemo(
    () =>
      snapshot.buildings.filter((b) => {
        if (category === 'all') return true;
        return BUILDINGS[b.type].category === category;
      }),
    [category, snapshot.buildings]
  );

  const agoraLevel = snapshot.buildings.find((b) => b.type === 'AGORA')?.level ?? 1;
  const queueFull = snapshot.queue.length >= MAX_BUILDING_QUEUE_ITEMS;
  const godDef = GODS[snapshot.god];
  const joyBonusPct = Math.round((snapshot.constraints.joy.multiplier - 1) * 100);

  const renderUpgradePreview = (type: BuildingType, nextCost: Record<CoreResourceKey, number>) => {
    const def = BUILDINGS[type];
    setHoverPreview({
      costs: nextCost,
      deltaWorkers: def.workersPerLevel > 0 ? def.workersPerLevel : undefined,
      deltaJoy: def.joyPerLevel !== 0 ? def.joyPerLevel : undefined,
    });
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-xs sm:text-sm flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={clearError}
            className="ds-btn ds-btn-ghost h-7 px-2.5 text-xs"
          >
            {tCommon('close')}
          </button>
        </div>
      )}

      {/* Primary Stage Tabs + Quiet Filter Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--ds-border-hairline)]">
        <Tabs
          ariaLabel="Secciones de la polis"
          variant="primary"
          activeId={stageTab}
          onChange={(tab) => {
            setStageTab(tab);
            setHoverPreview(null);
          }}
          items={stageTabItems}
          className="border-b-0"
        />

        {stageTab === 'edificios' && (
          <div className="pb-1">
            <Tabs
              ariaLabel="Filtrar edificios"
              variant="filter"
              activeId={category}
              onChange={(f) => {
                setCategory(f);
                setExpandedType(null);
                setHoverPreview(null);
              }}
              items={filterItems}
            />
          </div>
        )}
      </div>

      {/* TAB 1: EDIFICIOS — Era Banner + Art-forward cards + In-place expansion */}
      {stageTab === 'edificios' && (
        <div className="space-y-3.5">
          {/* Agora Era Ascension Banner */}
          <Surface
            tier={snapshot.canAscendEra ? 'gilded' : 'frame'}
            elevation="surface"
            className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[2px] border border-[var(--ds-border-gilded)] bg-[var(--ds-recessed)] flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5 text-[var(--ds-gold-bright)]" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ds-eyebrow text-[var(--ds-gold)]">
                    {tProg('eraBanner.eyebrow')}
                  </span>
                  {nextEraId ? (
                    <Badge
                      tone={snapshot.canAscendEra ? 'olive' : 'ochre'}
                      dot
                      pulse={snapshot.canAscendEra}
                    >
                      {snapshot.canAscendEra
                        ? tProg('eraBanner.readyBadge')
                        : tProg('eraBanner.needsReqs')}
                    </Badge>
                  ) : (
                    <Badge tone="gold">{tProg('eraBanner.maxReached')}</Badge>
                  )}
                </div>
                <div className="ds-title text-xl text-[var(--ds-ink)] leading-tight">
                  {tProg('eraBanner.currentLabel', {
                    roman: tProg(`eras.${currentEraId}.roman`),
                    name: tProg(`eras.${currentEraId}.name`),
                  })}
                  {nextEraId && (
                    <span className="text-[var(--ds-ink-muted)] text-base font-normal ml-2">
                      ·{' '}
                      {tProg('eraBanner.nextLabel', {
                        roman: tProg(`eras.${nextEraId}.roman`),
                        name: tProg(`eras.${nextEraId}.name`),
                      })}
                    </span>
                  )}
                </div>
                {eraEval?.needsMinorGodChoice && nextEraId && (
                  <p className="text-[11px] text-[var(--ds-gold-bright)]">
                    {tProg('eraModal.minorGodSubtitle', {
                      majorGod: tGods(`${snapshot.god}.name`),
                      roman: tProg(`eras.${nextEraId}.roman`),
                    })}
                  </p>
                )}
              </div>
            </div>

            <Button
              variant={snapshot.canAscendEra ? 'primary' : 'secondary'}
              size="md"
              onClick={() => setEraModalOpen(true)}
              className="min-h-[44px] shrink-0"
            >
              <Crown className="w-4 h-4" />
              <span>
                {nextEraId
                  ? tProg('eraBanner.openModal')
                  : tProg('eraBanner.viewEra')}
              </span>
            </Button>
          </Surface>

          {/* Defensive Doctrine Selector */}
          <Surface
            tier="frame"
            elevation="surface"
            className="p-3.5 sm:p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-recessed)] flex items-center justify-center shrink-0">
                  <Shield className="w-4 h-4 text-[var(--ds-gold-bright)]" />
                </div>
                <div className="min-w-0">
                  <div className="ds-eyebrow text-[var(--ds-gold)]">
                    {tMil('doctrineSelector.eyebrow')}
                  </div>
                  <div className="ds-title text-lg text-[var(--ds-ink)] leading-tight">
                    {tMil('doctrineSelector.title')}
                  </div>
                  <p className="text-[11px] text-[var(--ds-ink-subtle)] leading-snug mt-0.5">
                    {tMil('doctrineSelector.subtitle')}
                  </p>
                </div>
              </div>
              <Badge tone="gold">
                {tMil(`doctrines.${snapshot.defensiveDoctrine}.name`)}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {DOCTRINE_IDS.map((docId: DoctrineId) => {
                const isActive = snapshot.defensiveDoctrine === docId;
                return (
                  <button
                    key={docId}
                    type="button"
                    disabled={busyAction || isActive}
                    onClick={() => void setDefensiveDoctrine(docId)}
                    className={`min-h-[44px] text-left p-2.5 rounded-[2px] border transition-colors flex flex-col justify-between gap-1.5 ${
                      isActive
                        ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] cursor-default'
                        : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] hover:border-[var(--ds-border-gilded)]/70 hover:bg-[var(--ds-surface)] cursor-pointer'
                    } disabled:opacity-80`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-xs font-semibold truncate ${
                          isActive
                            ? 'text-[var(--ds-gold-bright)]'
                            : 'text-[var(--ds-ink)]'
                        }`}
                      >
                        {tMil(`doctrines.${docId}.name`)}
                      </span>
                      {isActive && (
                        <Badge tone="olive" dot>
                          {tMil('doctrineSelector.activeBadge')}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[10px] text-[var(--ds-ink-subtle)] leading-snug">
                      <span className="text-[var(--ds-olive-soft)]">
                        {tMil('doctrineSelector.strongVs')}:
                      </span>{' '}
                      {tMil(`doctrines.${docId}.strongAgainst`)}
                    </p>
                  </button>
                );
              })}
            </div>
          </Surface>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-stretch">
          {visibleBuildings.map((b) => {
            const def = BUILDINGS[b.type];
            const name = tBld(`items.${b.type}.name`);
            const desc = tBld(`items.${b.type}.desc`);
            const artSrc = getBuildingArtPath(b.type);
            const queuedForThis = snapshot.queue.filter((q) => q.buildingType === b.type);
            const highestQueuedLevel =
              queuedForThis.length > 0
                ? Math.max(...queuedForThis.map((q) => q.targetLevel))
                : b.level;
            const targetLevel = highestQueuedLevel + 1;
            const isMax = b.level >= def.maxLevel;
            const affordable = COST_KEYS.every((k) => liveResources[k] >= b.nextCost[k]);
            const unlocked = b.eraMet && b.prerequisiteMet;
            const canQueueNow = !isMax && unlocked && affordable && !queueFull && !busyAction;
            const isExpanded = expandedType === b.type;
            const missingPrereqs = def.prerequisites.filter(
              (req) =>
                (snapshot.buildings.find((item) => item.type === req.type)?.level ?? 0) <
                req.level
            );
            const requirementTexts = [
              ...(!b.eraMet ? [tBld('requiresEra', { era: def.minEra })] : []),
              ...missingPrereqs.map((req) =>
                tBld('requires', {
                  building: tBld(`items.${req.type}.name`),
                  level: req.level,
                })
              ),
            ];

            const activeQueueItem = queuedForThis[0];
            const activeRemainingSec = activeQueueItem
              ? Math.max(0, Math.round((new Date(activeQueueItem.completesAt).getTime() - nowMs) / 1000))
              : 0;

            const currentMetric = buildingMetric(b.type, b.level);
            const nextMetric = buildingMetric(b.type, targetLevel);

            /* IN-PLACE EXPANDED INSPECTOR CARD (NO DUPLICATE SIDE PANEL) */
            if (isExpanded) {
              const projectedLevels = [targetLevel, targetLevel + 1, targetLevel + 2].filter(
                (lvl) => lvl <= def.maxLevel
              );
              const totalCost =
                b.nextCost.wood + b.nextCost.stone + b.nextCost.grain + b.nextCost.gold;
              const currentProd =
                def.baseProductionPerHour > 0 && b.level > 0
                  ? def.baseProductionPerHour * Math.pow(def.productionFactor, b.level - 1)
                  : 0;
              const nextProd =
                def.baseProductionPerHour > 0
                  ? def.baseProductionPerHour * Math.pow(def.productionFactor, targetLevel - 1)
                  : 0;
              const prodGain = Math.max(0, Math.round((nextProd - currentProd) * snapshot.serverSpeed.resourceSpeed));
              const paybackHours =
                prodGain > 0 ? Math.round((totalCost / prodGain) * 10) / 10 : null;

              return (
                <Surface
                  key={b.type}
                  tier="gilded"
                  elevation="elevated"
                  ornate
                  className="md:col-span-2 overflow-hidden flex flex-col lg:flex-row ds-reveal-up"
                >
                  {/* Pure Unobstructed Artwork Side */}
                  <div className="ds-art-fade-side relative lg:w-[40%] h-48 lg:h-auto shrink-0">
                    <img
                      src={artSrc}
                      alt={name}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  </div>

                  {/* Solid Obsidian Inspector Body */}
                  <div className="flex-1 p-4 sm:p-5 bg-[var(--ds-elevated)] flex flex-col justify-between gap-4 min-w-0">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="ds-eyebrow text-[var(--ds-gold)]">
                              {tBld(CAT_LABEL_KEY[def.category])}
                            </span>
                            <span className="text-[var(--ds-ink-subtle)]" aria-hidden="true">·</span>
                            <span className="ds-num text-xs font-semibold text-[var(--ds-ink-muted)]">
                              Nivel {b.level} / {def.maxLevel}
                            </span>
                            {queuedForThis.length > 0 && (
                              <Badge tone="gold" dot>
                                En obra ({fmtDuration(activeRemainingSec)})
                              </Badge>
                            )}
                          </div>
                          <h2 className="ds-title text-[28px] text-[var(--ds-ink)] leading-tight">
                            {name}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedType(null);
                            setHoverPreview(null);
                          }}
                          aria-label="Contraer ficha"
                          className="ds-btn ds-btn-ghost w-8 h-8 p-0 rounded-[2px] border border-[var(--ds-border-frame)] shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="ds-body text-xs sm:text-[13px] text-[var(--ds-ink-muted)]">
                        {desc}
                      </p>

                      {!unlocked && requirementTexts.length > 0 && (
                        <div className="px-3 py-2 rounded-[2px] border border-[var(--ds-ochre)]/45 bg-[var(--ds-ochre)]/10 text-xs text-[var(--ds-ochre-soft)] flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>{requirementTexts.join(' · ')}</span>
                        </div>
                      )}

                      {/* Actual → Next Summary */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[2px] p-2.5">
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                            {currentMetric.label}
                          </div>
                          <div className="ds-num text-xs font-semibold text-[var(--ds-ink)] mt-0.5">
                            {currentMetric.value}
                            {!isMax && (
                              <span className="text-[var(--ds-olive-soft)]"> → {nextMetric.value}</span>
                            )}
                          </div>
                        </div>

                        <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[2px] p-2.5">
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                            Trabajadores
                          </div>
                          <div className="ds-num text-xs font-semibold text-[var(--ds-ink)] mt-0.5">
                            {def.workersPerLevel > 0 ? `+${def.workersPerLevel}` : '0'}
                          </div>
                        </div>

                        <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[2px] p-2.5">
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                            Júbilo
                          </div>
                          <div
                            className={`ds-num text-xs font-semibold mt-0.5 ${
                              def.joyPerLevel < 0
                                ? 'text-[var(--ds-terracotta-soft)]'
                                : def.joyPerLevel > 0
                                ? 'text-[var(--ds-olive-soft)]'
                                : 'text-[var(--ds-ink-muted)]'
                            }`}
                          >
                            {def.joyPerLevel > 0 ? `+${def.joyPerLevel}` : def.joyPerLevel}
                          </div>
                        </div>

                        <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[2px] p-2.5">
                          <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                            {paybackHours !== null ? 'Amortización' : 'Tiempo obra'}
                          </div>
                          <div className="ds-num text-xs font-semibold text-[var(--ds-gold-bright)] mt-0.5">
                            {paybackHours !== null ? `~${paybackHours} h` : fmtDuration(b.nextDurationSeconds)}
                          </div>
                        </div>
                      </div>

                      {/* 3-Level Projection */}
                      {projectedLevels.length > 0 && (
                        <div className="pt-1 space-y-1">
                          <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                            Proyección de próximos niveles
                          </div>
                          <div className="ds-surface-recessed border border-[var(--ds-border-hairline)] rounded-[2px] divide-y divide-[var(--ds-border-hairline)] text-xs">
                            {projectedLevels.map((lvl) => {
                              const c = getUpgradeCost(b.type, lvl);
                              const dur = getUpgradeDurationSeconds(
                                b.type,
                                lvl,
                                snapshot.god,
                                snapshot.serverSpeed.buildSpeed,
                                agoraLevel
                              );
                              return (
                                <div
                                  key={lvl}
                                  className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
                                >
                                  <span className="ds-num font-semibold text-[var(--ds-gold-bright)]">
                                    Niv. {lvl}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2.5 ds-num">
                                    {COST_KEYS.map(
                                      (k) =>
                                        c[k] > 0 && (
                                          <span
                                            key={k}
                                            className="inline-flex items-center gap-1 text-[var(--ds-ink-muted)]"
                                          >
                                            <ResourceIcon kind={k} size={12} />
                                            <span>{fmtNum(c[k])}</span>
                                          </span>
                                        )
                                    )}
                                  </div>
                                  <span className="ds-num text-[var(--ds-ink-subtle)]">
                                    {fmtDuration(dur)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="pt-3 border-t border-[var(--ds-border-hairline)] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 ds-num text-xs">
                        {!isMax &&
                          COST_KEYS.map(
                            (k) =>
                              b.nextCost[k] > 0 && (
                                <span
                                  key={k}
                                  title={RES_LABEL_ES[k]}
                                  className={`inline-flex items-center gap-1.5 font-semibold ${
                                    liveResources[k] < b.nextCost[k]
                                      ? 'text-[var(--ds-terracotta-soft)]'
                                      : 'text-[var(--ds-ink)]'
                                  }`}
                                >
                                  <ResourceIcon kind={k} size={14} />
                                  <span>{fmtNum(b.nextCost[k])}</span>
                                </span>
                              )
                          )}
                      </div>

                      <div className="flex items-center gap-2">
                        {activeQueueItem && (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busyAction}
                            onClick={() => void cancelQueueItem(activeQueueItem.id)}
                          >
                            {tBld('cancelShort')}
                          </Button>
                        )}
                        <Button
                          variant={canQueueNow ? 'primary' : 'locked'}
                          size="sm"
                          disabled={!canQueueNow}
                          loading={busyAction}
                          onMouseEnter={() => {
                            if (!isMax) renderUpgradePreview(b.type, b.nextCost);
                          }}
                          onMouseLeave={() => setHoverPreview(null)}
                          onClick={() => void upgradeBuilding(b.type)}
                        >
                          {isMax ? (
                            <span>{tBld('maxLevelReached')}</span>
                          ) : !unlocked ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              <span>Bloqueado</span>
                            </>
                          ) : queueFull ? (
                            <span>{tBld('queueFull')}</span>
                          ) : (
                            <>
                              <ArrowUp className="w-3.5 h-3.5" />
                              <span>
                                Mejorar Niv. {targetLevel} · {fmtDuration(b.nextDurationSeconds)}
                              </span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                </Surface>
              );
            }

            /* DEFAULT COMPACT ART-FORWARD BUILDING CARD */
            return (
              <Surface
                key={b.type}
                tier={queuedForThis.length > 0 ? 'gilded' : 'frame'}
                elevation="surface"
                className="group overflow-hidden flex flex-col justify-between transition-colors hover:border-[var(--ds-border-gilded)]"
              >
                {/* Clickable Artwork + Title on Solid Obsidian Body */}
                <button
                  type="button"
                  onClick={() => {
                    setExpandedType(b.type);
                    if (!isMax) renderUpgradePreview(b.type, b.nextCost);
                  }}
                  className="text-left cursor-pointer flex-1 flex flex-col focus-visible:outline-2 focus-visible:outline-[var(--ds-gold-bright)]"
                >
                  <div className="ds-art-fade-bottom h-40 w-full shrink-0">
                    <img
                      src={artSrc}
                      alt={name}
                      className="ds-art-zoom absolute inset-0 w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-3.5 pt-1 pb-2.5 bg-[var(--ds-surface)] space-y-1 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="ds-eyebrow text-[var(--ds-gold)]/90 truncate">
                        {tBld(CAT_LABEL_KEY[def.category])}
                      </span>
                      <span className="ds-num text-xs font-semibold text-[var(--ds-ink-muted)] shrink-0">
                        {queuedForThis.length > 0
                          ? `Niv. ${b.level} → ${activeQueueItem.targetLevel}`
                          : `Niv. ${b.level}`}
                      </span>
                    </div>
                    <div className="ds-title text-[22px] text-[var(--ds-ink)] leading-tight group-hover:text-[var(--ds-gold-bright)] transition-colors">
                      {name}
                    </div>
                    {!unlocked && requirementTexts.length > 0 && (
                      <div className="inline-flex items-center gap-1 text-[11px] text-[var(--ds-ochre-soft)] pt-0.5">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{requirementTexts.join(' · ')}</span>
                      </div>
                    )}
                  </div>
                </button>

                {/* Crisp Resource Costs + Quiet Action Footer */}
                <div className="px-3 py-2.5 border-t border-[var(--ds-border-hairline)] bg-[var(--ds-surface)] flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 ds-num text-[11px] min-w-0">
                    {isMax ? (
                      <span className="text-[var(--ds-gold)] font-semibold">
                        {tBld('maxLevelReached')}
                      </span>
                    ) : (
                      COST_KEYS.map(
                        (k) =>
                          b.nextCost[k] > 0 && (
                            <span
                              key={k}
                              title={`${RES_LABEL_ES[k]}: ${fmtNum(b.nextCost[k])}`}
                              className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                                liveResources[k] < b.nextCost[k]
                                  ? 'text-[var(--ds-terracotta-soft)]'
                                  : 'text-[var(--ds-ink-muted)]'
                              }`}
                            >
                              <ResourceIcon kind={k} size={13} />
                              <span>{fmtNum(b.nextCost[k])}</span>
                            </span>
                          )
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isMax && (
                      <span className="ds-num inline-flex items-center gap-1 text-[11px] text-[var(--ds-ink-subtle)] whitespace-nowrap">
                        <Clock className="w-3 h-3 opacity-75" />
                        <span>{fmtDuration(b.nextDurationSeconds)}</span>
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!canQueueNow}
                      title={
                        isMax
                          ? tBld('maxLevelReached')
                          : !unlocked
                          ? requirementTexts.join(' · ') || 'Requisitos pendientes'
                          : queueFull
                          ? tBld('queueFull')
                          : `Mejorar a Niv. ${targetLevel}`
                      }
                      aria-label={
                        canQueueNow
                          ? `Mejorar ${name} a nivel ${targetLevel}`
                          : `${name} no disponible`
                      }
                      onMouseEnter={() => {
                        if (!isMax) renderUpgradePreview(b.type, b.nextCost);
                      }}
                      onMouseLeave={() => setHoverPreview(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        void upgradeBuilding(b.type);
                      }}
                      className={`ds-btn h-7 w-7 p-0 shrink-0 ${
                        canQueueNow ? 'ds-btn-primary' : 'ds-btn-locked'
                      }`}
                    >
                      {!unlocked || isMax ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUp className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </Surface>
            );
          })}
          </div>
        </div>
      )}

      {/* TAB 2: INVESTIGACIÓN — Localized bridge to /game/research */}
      {stageTab === 'investigacion' && (
        <Surface tier="gilded" elevation="surface" className="p-8 text-center space-y-3">
          <div className="ds-eyebrow text-[var(--ds-lapis-soft)]">
            {tProg('researchPage.eyebrow')}
          </div>
          <h2 className="ds-title text-2xl text-[var(--ds-ink)]">
            {tProg('researchPage.bridgeTitle')}
          </h2>
          <p className="ds-body text-sm text-[var(--ds-ink-muted)] max-w-lg mx-auto">
            {tProg('researchPage.bridgeDesc')}
          </p>
          <div className="pt-1">
            <Button
              variant="primary"
              size="md"
              onClick={() => router.push('/game/research')}
              className="min-h-[44px]"
            >
              <span>{tProg('researchPage.bridgeCta')}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Surface>
      )}

      {/* TAB 3: PRODUCCIÓN — Illustrated Economic Ledger */}
      {stageTab === 'produccion' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {COST_KEYS.map((key) => {
              const val = liveResources[key];
              const cap = snapshot.storageCapacity[key];
              const rate = snapshot.ratesPerHour[key];
              const pct = Math.min(100, (val / Math.max(1, cap)) * 100);
              const godBonusPct = Math.round((godDef.resourceBonuses[key] - 1) * 100);
              const buildingType: BuildingType =
                key === 'wood'
                  ? 'LUMBER_MILL'
                  : key === 'stone'
                  ? 'STONE_QUARRY'
                  : key === 'grain'
                  ? 'GRAIN_FARM'
                  : 'GOLD_MINE';
              const level = snapshot.buildings.find((b) => b.type === buildingType)?.level ?? 0;

              return (
                <Surface
                  key={key}
                  tier="frame"
                  elevation="surface"
                  className="overflow-hidden flex"
                >
                  <div className="ds-art-fade-side relative w-28 sm:w-32 shrink-0">
                    <img
                      src={RESOURCE_ART[key].src}
                      alt={RES_LABEL_ES[key]}
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: RESOURCE_ART[key].objectPosition }}
                    />
                  </div>
                  <div className="flex-1 p-3.5 bg-[var(--ds-surface)] space-y-2.5 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ResourceIcon kind={key} size={18} />
                        <div className="min-w-0">
                          <div className="ds-title text-xl text-[var(--ds-ink)] leading-none">
                            {RES_LABEL_ES[key]}
                          </div>
                          <div className="text-[11px] text-[var(--ds-ink-subtle)] mt-0.5 truncate">
                            {tBld(`items.${buildingType}.name`)} Niv. {level}
                          </div>
                        </div>
                      </div>
                      <span className="ds-num text-sm font-bold text-[var(--ds-olive-soft)] whitespace-nowrap">
                        +{fmtNum(rate)}/h
                      </span>
                    </div>

                    <Gauge
                      percent={pct}
                      tone={pct >= 98 ? 'terracotta' : pct >= 85 ? 'ochre' : 'gold'}
                      size="sm"
                      notches
                      ariaLabel={`Almacén de ${RES_LABEL_ES[key]}`}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs ds-num text-[var(--ds-ink-muted)]">
                      <span>
                        {fmtNum(val)} / {fmtNum(cap)} ({Math.round(pct)}%)
                      </span>
                      <span className="flex items-center gap-2">
                        {godBonusPct !== 0 && (
                          <span className="text-[var(--ds-lapis-soft)]">
                            {tGods(`${snapshot.god}.name`)} {godBonusPct > 0 ? '+' : ''}
                            {godBonusPct}%
                          </span>
                        )}
                        <span className={joyBonusPct < 0 ? 'text-[var(--ds-terracotta-soft)]' : 'text-[var(--ds-olive-soft)]'}>
                          Júbilo {joyBonusPct >= 0 ? '+' : ''}
                          {joyBonusPct}%
                        </span>
                        <span className="text-[var(--ds-ink-subtle)]">
                          {fmtFillTime(val, cap, rate)}
                        </span>
                      </span>
                    </div>
                  </div>
                </Surface>
              );
            })}
          </div>

          <Surface tier="hairline" elevation="surface" className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <ResourceIcon kind="faith" size={16} />
              <span className="text-[var(--ds-ink-muted)]">Devoción generada</span>
              <span className="ds-num font-semibold text-[var(--ds-lapis-soft)]">
                +{fmtNum(snapshot.constraints.faith.ratePerHour)}/h
              </span>
            </div>
            <div className="flex items-center gap-2 ds-num text-[var(--ds-ink-subtle)]">
              <span>Velocidad del universo:</span>
              <span className="font-semibold text-[var(--ds-gold-bright)]">
                {snapshot.serverSpeed.universeName} · {snapshot.serverSpeed.resourceSpeed}x
              </span>
            </div>
          </Surface>
        </div>
      )}

      <EraAscensionModal
        open={eraModalOpen}
        onClose={() => setEraModalOpen(false)}
      />
    </div>
  );
}
