'use client';

import React, { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Anchor,
  Compass,
  Crosshair,
  Crown,
  Eye,
  Flag,
  Flame,
  Footprints,
  Lock,
  MapPin,
  Package,
  Radar,
  Shield,
  Sparkles,
  Swords,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type { DoctrineId, RealmType } from '@/db/schema';
import {
  formatCanonicalCoord,
  formatReadableCoord,
  hexDistance,
  type HexTile,
} from '@/lib/game/map-generator';
import { DOCTRINE_IDS } from '@/lib/game/registries';
import { Badge, Button, Gauge, ResourceIcon, Surface } from '@/components/ds';
import type {
  ColonizationSummaryView,
  ColonizationTier,
  ExpeditionMissionType,
  MapExpeditionView,
  MapIslandView,
  MapPoiView,
  MapPolisView,
  MapTerritoryView,
  OracleMovementView,
  TerritoryBonusView,
  TerritoryDetailView,
  TitansOverviewResponse,
  WorldTitanView,
} from './military-types';

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

export function HexInspectorDrawer({
  open,
  onClose,
  tile,
  realm,
  originPolis,
  island,
  polis,
  poi,
  territory = null,
  territoryDetail = null,
  territoryLoading = false,
  titan = null,
  titanOverview = null,
  nearbyExpeditions,
  oracleMovements = [],
  colonizationSummary = null,
  colonizationTier = 'same_island',
  nowMs,
  onCenterHere,
  onDispatch,
  onDispatchPolis,
  onDispatchTerritory,
  onDispatchTitan,
  onUpdateTerritoryDoctrine,
  onDispatchColonize,
  onDispatchIntercept,
}: {
  open: boolean;
  onClose: () => void;
  tile: HexTile | null;
  realm: RealmType;
  originPolis: { id: string; name: string; realm: RealmType; q: number; r: number };
  island: MapIslandView | null;
  polis: MapPolisView | null;
  poi: MapPoiView | null;
  territory?: MapTerritoryView | null;
  territoryDetail?: TerritoryDetailView | null;
  territoryLoading?: boolean;
  titan?: WorldTitanView | null;
  titanOverview?: TitansOverviewResponse | null;
  nearbyExpeditions: MapExpeditionView[];
  oracleMovements?: OracleMovementView[];
  colonizationSummary?: ColonizationSummaryView | null;
  colonizationTier?: ColonizationTier;
  nowMs: number;
  onCenterHere: (coord: { q: number; r: number }) => void;
  onDispatch: (mission: ExpeditionMissionType, poi: MapPoiView) => void;
  onDispatchPolis?: (mission: ExpeditionMissionType, targetPolis: MapPolisView) => void;
  onDispatchTerritory?: (
    mission: ExpeditionMissionType,
    territory: MapTerritoryView
  ) => void;
  onDispatchTitan?: (titan: WorldTitanView) => void;
  onUpdateTerritoryDoctrine?: (
    territoryId: string,
    doctrine: DoctrineId
  ) => Promise<boolean>;
  onDispatchColonize?: (targetTile: HexTile, tier: ColonizationTier) => void;
  onDispatchIntercept?: (movement: OracleMovementView) => void;
}) {
  const tMap = useTranslations('map');
  const tMil = useTranslations('military');
  const tGods = useTranslations('gods');
  const tTitans = useTranslations('titans');
  const tCos = useTranslations('cosmetics');
  const tCommon = useTranslations('common');
  const [savingDoctrine, setSavingDoctrine] = React.useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !tile) return null;

  const canonical = formatCanonicalCoord({
    realm,
    islandId: tile.islandId,
    q: tile.q,
    r: tile.r,
  });
  const readable = formatReadableCoord(
    {
      realm,
      islandId: tile.islandId,
      q: tile.q,
      r: tile.r,
    },
    tMap('islandLabel', { id: tile.islandId }).replace(` ${tile.islandId}`, '')
  );

  const dist =
    realm === originPolis.realm
      ? hexDistance({ q: originPolis.q, r: originPolis.r }, { q: tile.q, r: tile.r })
      : null;

  const respawnsAtMs = poi?.respawnsAt ? new Date(poi.respawnsAt).getTime() : 0;
  const isRespawning = Boolean(poi && respawnsAtMs > nowMs);
  const respawnSec = isRespawning ? Math.max(0, Math.round((respawnsAtMs - nowMs) / 1000)) : 0;

  const isPveTarget = Boolean(
    poi &&
      (poi.type === 'BARBARIAN_CAMP' ||
        poi.type === 'MONSTER_LAIR' ||
        poi.type === 'ANCIENT_RUINS')
  );
  const canExploreRuins = poi?.type === 'ANCIENT_RUINS';

  const isActiveOwnPolis = Boolean(polis && polis.id === originPolis.id);
  const isOtherOwnPolis = Boolean(polis && polis.isOwn && polis.id !== originPolis.id);
  const isEnemyPolis = Boolean(polis && !polis.isOwn);

  const isEmptyBuildable = !polis && !poi && !territory && !titan && tile.buildable;
  const activeBonus: TerritoryBonusView = territoryDetail?.bonus ?? territory?.bonus ?? {};
  const bonusRows: Array<{ label: string; value: string }> = [];
  if (activeBonus.faithProductionMul && activeBonus.faithProductionMul > 1) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.faith'),
      value: `+${Math.round((activeBonus.faithProductionMul - 1) * 100)}%`,
    });
  }
  if (activeBonus.woodProductionMul && activeBonus.woodProductionMul > 1) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.wood'),
      value: `+${Math.round((activeBonus.woodProductionMul - 1) * 100)}%`,
    });
  }
  if (activeBonus.stoneProductionMul && activeBonus.stoneProductionMul > 1) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.stone'),
      value: `+${Math.round((activeBonus.stoneProductionMul - 1) * 100)}%`,
    });
  }
  if (activeBonus.grainProductionMul && activeBonus.grainProductionMul > 1) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.grain'),
      value: `+${Math.round((activeBonus.grainProductionMul - 1) * 100)}%`,
    });
  }
  if (activeBonus.goldProductionMul && activeBonus.goldProductionMul > 1) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.gold'),
      value: `+${Math.round((activeBonus.goldProductionMul - 1) * 100)}%`,
    });
  }
  if (activeBonus.expeditionAttackMul && activeBonus.expeditionAttackMul > 1) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.attack'),
      value: `+${Math.round((activeBonus.expeditionAttackMul - 1) * 100)}%`,
    });
  }
  if (activeBonus.wallDefenseMul && activeBonus.wallDefenseMul > 1) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.wallDefense'),
      value: `+${Math.round((activeBonus.wallDefenseMul - 1) * 100)}%`,
    });
  }
  if (activeBonus.shrineDefenseBonus && activeBonus.shrineDefenseBonus > 0) {
    bonusRows.push({
      label: tMap('territoryDrawer.bonusLabels.shrineDefense'),
      value: `+${Math.round(activeBonus.shrineDefenseBonus * 100)}%`,
    });
  }
  const capReached = Boolean(
    colonizationSummary && !colonizationSummary.canColonizeMore
  );
  const realmCrossingLocked =
    colonizationTier === 'cross_realm' &&
    Boolean(colonizationSummary && !colonizationSummary.hasRealmCrossingRite);

  return (
    <div className="fixed inset-y-0 right-0 z-[100] w-full sm:w-[380px] max-w-full flex flex-col ds-reveal-up pointer-events-auto">
      <Surface
        tier="gilded"
        elevation="elevated"
        className="h-full rounded-none sm:rounded-l-[4px] flex flex-col border-l border-[var(--ds-border-gilded)]"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[var(--ds-border-hairline)] bg-[var(--ds-rail)] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <div className="ds-eyebrow text-[var(--ds-gold)]">
              {tMap('drawer.eyebrow')}
            </div>
            <h2 className="ds-title text-2xl text-[var(--ds-ink)] leading-tight truncate">
              {titan
                ? tTitans.has(`${titan.titanKey}.name`)
                  ? tTitans(`${titan.titanKey}.name`)
                  : titan.titanKey
                : polis
                ? polis.name
                : territory
                ? tMap.has(`poiNames.${territory.nameKey}`)
                  ? tMap(`poiNames.${territory.nameKey}`)
                  : tMap(`poiTypes.${territory.type}`)
                : poi
                ? tMap.has(`poiNames.${poi.nameKey}`)
                  ? tMap(`poiNames.${poi.nameKey}`)
                  : tMap(`poiTypes.${poi.type}`)
                : tMap(`terrains.${tile.terrain}`)}
            </h2>
            <div className="ds-num text-xs font-semibold text-[var(--ds-gold-bright)]">
              {canonical}
            </div>
            <div className="text-[11px] text-[var(--ds-ink-subtle)] truncate">
              {readable}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={tMap('actions.closeDrawer')}
            className="ds-btn ds-btn-ghost min-h-[44px] min-w-[44px] p-0 border border-[var(--ds-border-frame)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Terrain & Combat Modifier Summary */}
          <Surface tier="hairline" elevation="recessed" className="p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[var(--ds-gold)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--ds-ink)]">
                  {tMap(`terrains.${tile.terrain}`)}
                </span>
              </div>
              <Badge tone={tile.buildable ? 'olive' : 'pewter'}>
                {tile.buildable
                  ? tMap('drawer.buildableShort')
                  : tMap('drawer.unbuildableShort')}
              </Badge>
            </div>

            <div className="text-[11px] text-[var(--ds-ink-muted)] leading-snug">
              <span className="text-[var(--ds-gold-bright)] font-semibold block mb-0.5">
                {tMap('combatModifiers.title')}
              </span>
              {tMap(`combatModifiers.${tile.terrain}`)}
            </div>

            <div className="pt-2 border-t border-[var(--ds-border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px] ds-num text-[var(--ds-ink-subtle)]">
              <span>
                {island
                  ? `${island.name} · ${tMap('islandLabel', { id: island.id })} (${tMap('islandSize', { count: island.size })})`
                  : tMap('openSea')}
              </span>
              {dist !== null && (
                <span>
                  {tMap('inspector.distanceLabel')}:{' '}
                  <strong className="text-[var(--ds-ink)]">
                    {tMap('drawer.distanceShort', { count: dist })}
                  </strong>
                </span>
              )}
            </div>
          </Surface>

          {/* World Titan Details */}
          {titan && (
            <Surface tier="gilded" elevation="surface" className="p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  tone={
                    titan.status === 'ACTIVE'
                      ? 'terracotta'
                      : titan.status === 'ANNOUNCED'
                      ? 'ochre'
                      : 'pewter'
                  }
                  dot
                >
                  {tTitans(`status.${titan.status}`)}
                </Badge>
                <span className="ds-num text-[11px] font-semibold text-[var(--ds-gold-bright)]">
                  {titan.status === 'ANNOUNCED'
                    ? tTitans('startsIn', {
                        time: fmtDuration(
                          Math.max(0, Math.round((new Date(titan.startsAt).getTime() - nowMs) / 1000))
                        ),
                      })
                    : titan.status === 'ACTIVE'
                    ? tTitans('endsIn', {
                        time: fmtDuration(
                          Math.max(0, Math.round((new Date(titan.endsAt).getTime() - nowMs) / 1000))
                        ),
                      })
                    : ''}
                </span>
              </div>

              <p className="text-xs text-[var(--ds-ink-muted)] leading-snug">
                {tTitans.has(`${titan.titanKey}.desc`)
                  ? tTitans(`${titan.titanKey}.desc`)
                  : ''}
              </p>

              {/* HP Gauge */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs ds-num">
                  <span className="text-[var(--ds-ink-subtle)]">
                    {tTitans('hpLabel')}
                  </span>
                  <span className="font-bold text-[var(--ds-terracotta-soft)]">
                    {titan.currentHp.toLocaleString()} / {titan.maxHp.toLocaleString()}
                  </span>
                </div>
                <Gauge
                  percent={(titan.currentHp / Math.max(1, titan.maxHp)) * 100}
                  tone={titan.status === 'ACTIVE' ? 'terracotta' : 'ochre'}
                  size="md"
                />
              </div>

              {/* Reward Pool Preview */}
              <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-gold)]">
                  {tTitans('rewardsTitle')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="ochre">
                    {tTitans('relicsReward', { count: titan.rewardPool.relics })}
                  </Badge>
                  <Badge tone="tyrian">
                    {tTitans('ambrosiaReward', { count: titan.rewardPool.ambrosia })}
                  </Badge>
                  <Badge tone="gold">
                    {tTitans('gloryReward', { count: titan.rewardPool.glory })}
                  </Badge>
                </div>
                {titan.titleCosmeticId && (
                  <div className="text-[11px] text-[var(--ds-ink-subtle)]">
                    {tTitans('titleReward')}:{' '}
                    <strong className="text-[var(--ds-gold-bright)]">
                      {tCos.has(`${titan.titleCosmeticId}.name`)
                        ? tCos(`${titan.titleCosmeticId}.name`)
                        : titan.titleCosmeticId}
                    </strong>
                  </div>
                )}
              </div>

              {/* My Contribution / Claimed Reward */}
              {titanOverview?.myContribution && (
                <div className="p-2 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-xs ds-num text-[var(--ds-gold-bright)]">
                  {tTitans('myContribution', {
                    damage: titanOverview.myContribution.damage.toLocaleString(),
                    attacks: titanOverview.myContribution.attacksCount,
                  })}
                </div>
              )}
              {titanOverview?.myClaimedReward && (
                <div className="p-2 rounded-[2px] border border-[var(--ds-olive)]/50 bg-[var(--ds-olive)]/12 text-xs ds-num text-[var(--ds-olive-soft)]">
                  {tTitans('claimedReward', {
                    relics: titanOverview.myClaimedReward.relicsAwarded,
                    ambrosia: titanOverview.myClaimedReward.ambrosiaAwarded,
                  })}
                </div>
              )}

              {/* Damage Leaderboards */}
              {titanOverview && titanOverview.currentTitan?.id === titan.id && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-2.5">
                  <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                    {tTitans('leadersTitle')}
                  </div>

                  {titanOverview.playerLeaderboard.length === 0 ? (
                    <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                      {tTitans('noContributions')}
                    </p>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <div className="text-[10px] text-[var(--ds-gold)] font-semibold">
                          {tTitans('playerLeaders')}
                        </div>
                        {titanOverview.playerLeaderboard.slice(0, 5).map((entry) => (
                          <div
                            key={entry.userId}
                            className="flex items-center justify-between text-[11px] ds-num px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]"
                          >
                            <span className="truncate text-[var(--ds-ink)]">
                              #{entry.rank}{' '}
                              {entry.allianceTag ? `[${entry.allianceTag}] ` : ''}
                              {entry.username}
                            </span>
                            <span className="font-semibold text-[var(--ds-terracotta-soft)] shrink-0">
                              {tTitans('damageLabel', {
                                damage: entry.damage.toLocaleString(),
                              })}
                            </span>
                          </div>
                        ))}
                      </div>

                      {titanOverview.allianceLeaderboard.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] text-[var(--ds-lapis-soft)] font-semibold">
                            {tTitans('allianceLeaders')}
                          </div>
                          {titanOverview.allianceLeaderboard.slice(0, 3).map((entry) => (
                            <div
                              key={entry.allianceId}
                              className="flex items-center justify-between text-[11px] ds-num px-2 py-1 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)]"
                            >
                              <span className="truncate text-[var(--ds-ink)]">
                                #{entry.rank} [{entry.allianceTag}] {entry.allianceName}
                              </span>
                              <span className="font-semibold text-[var(--ds-gold-bright)] shrink-0">
                                {tTitans('damageLabel', {
                                  damage: entry.totalDamage.toLocaleString(),
                                })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[var(--ds-ink-subtle)] leading-snug">
                {tTitans('eraScaleHint')}
              </p>

              {onDispatchTitan && (
                titan.status === 'ACTIVE' && titan.currentHp > 0 ? (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => onDispatchTitan(titan)}
                    className="w-full min-h-[44px]"
                  >
                    <Flame className="w-4 h-4" />
                    <span>{tTitans('attackCta')}</span>
                  </Button>
                ) : (
                  <Button
                    variant="locked"
                    size="md"
                    disabled
                    className="w-full min-h-[44px]"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{tTitans('notActiveHint')}</span>
                  </Button>
                )
              )}
            </Surface>
          )}

          {/* POLIS Entity Details & PvP / Fleet-Save Actions */}
          {polis && (
            <Surface tier="frame" elevation="surface" className="p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={polis.isOwn ? 'gold' : 'terracotta'} dot>
                    {polis.isOwn
                      ? tMap('drawer.ownerYou')
                      : tMap('drawer.ownerRival')}
                  </Badge>
                  {polis.era !== undefined && (
                    <Badge tone="lapis">
                      {tMap('drawer.eraBadge', { era: polis.era })}
                    </Badge>
                  )}
                  {polis.newbieProtected && (
                    <Badge tone="olive">
                      {tMap('drawer.newbieProtectedBadge')}
                    </Badge>
                  )}
                </div>
                <Badge tone="pewter">
                  {polis.isCapital
                    ? tMap('drawer.capitalBadge')
                    : tMap('drawer.colonyBadge')}
                </Badge>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ds-ink-subtle)]">
                    {tMap('inspector.polisOwner')}
                  </span>
                  <span className="font-semibold text-[var(--ds-ink)]">
                    {polis.ownerUsername ?? polis.username}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ds-ink-subtle)]">
                    {tMap('inspector.patronLabel')}
                  </span>
                  <span className="font-semibold text-[var(--ds-gold-bright)]">
                    {tGods(`${polis.god}.name`)}
                  </span>
                </div>
              </div>

              {isEnemyPolis && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-2">
                  <p className="text-[11px] text-[var(--ds-ink-subtle)] flex items-start gap-1.5 leading-snug">
                    <Shield className="w-3.5 h-3.5 text-[var(--ds-gold)] shrink-0 mt-0.5" />
                    <span>{tMap('drawer.unconquerableNote')}</span>
                  </p>

                  {polis.newbieProtected && (
                    <p className="text-[11px] text-[var(--ds-olive-soft)] flex items-start gap-1.5 leading-snug">
                      <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{tMap('drawer.newbieProtectedNote')}</span>
                    </p>
                  )}

                  {onDispatchPolis && (
                    <div className="flex flex-col gap-2">
                      <Button
                        variant={polis.newbieProtected ? 'locked' : 'primary'}
                        size="md"
                        disabled={Boolean(polis.newbieProtected)}
                        onClick={() => onDispatchPolis('ATTACK_PVP', polis)}
                        className="w-full min-h-[44px]"
                      >
                        <Swords className="w-4 h-4" />
                        <span>{tMap('actions.attackPvp')}</span>
                      </Button>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant={polis.newbieProtected ? 'locked' : 'secondary'}
                          size="md"
                          disabled={Boolean(polis.newbieProtected)}
                          onClick={() => onDispatchPolis('RAID_PVP', polis)}
                          className="w-full min-h-[44px]"
                        >
                          <Package className="w-4 h-4" />
                          <span>{tMap('actions.raidPvp')}</span>
                        </Button>
                        <Button
                          variant={polis.newbieProtected ? 'locked' : 'secondary'}
                          size="md"
                          disabled={Boolean(polis.newbieProtected)}
                          onClick={() => onDispatchPolis('SPY', polis)}
                          className="w-full min-h-[44px]"
                        >
                          <Eye className="w-4 h-4" />
                          <span>{tMap('actions.spy')}</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isOtherOwnPolis && onDispatchPolis && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-2">
                  <p className="text-[11px] text-[var(--ds-ink-subtle)] leading-snug">
                    {tMap('drawer.deployHint')}
                  </p>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => onDispatchPolis('DEPLOY', polis)}
                    className="w-full min-h-[44px]"
                  >
                    <Truck className="w-4 h-4" />
                    <span>{tMap('actions.deploy')}</span>
                  </Button>
                </div>
              )}

              {isActiveOwnPolis && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)]">
                  <Badge tone="gold" dot>
                    {tMap('drawer.activeOriginBadge')}
                  </Badge>
                </div>
              )}
            </Surface>
          )}

          {/* Contestable Territory Details (SACRED_SHRINE / REALM_BASTION) */}
          {territory && (
            <Surface tier="gilded" elevation="surface" className="p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  tone={territory.type === 'REALM_BASTION' ? 'gold' : 'lapis'}
                  dot
                >
                  {tMap(`poiTypes.${territory.type}`)}
                </Badge>
                {territory.isHegemonBastion && (
                  <Badge tone="gold">
                    <Crown className="w-3 h-3" />
                    <span>{tMap('territoryDrawer.hegemonBadge')}</span>
                  </Badge>
                )}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ds-ink-subtle)]">
                    {tMap('territoryDrawer.controllerLabel')}
                  </span>
                  <span className="font-semibold text-[var(--ds-ink)] truncate">
                    {territory.ownerAllianceTag
                      ? `[${territory.ownerAllianceTag}] ${territory.ownerAllianceName ?? ''}`
                      : territory.ownerUsername
                      ? territory.ownerUsername
                      : tMap('territoryDrawer.neutralOwner')}
                  </span>
                </div>
                {territory.ownerUsername && territory.ownerAllianceTag && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ds-ink-subtle)]">
                      {tMap('territoryDrawer.guardianLabel')}
                    </span>
                    <span className="text-[var(--ds-ink-muted)] truncate">
                      {territory.ownerUsername}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ds-ink-subtle)]">
                    {tMap('territoryDrawer.garrisonLabel')}
                  </span>
                  <span className="ds-num font-semibold text-[var(--ds-gold-bright)]">
                    {territoryLoading
                      ? '…'
                      : tMap('territoryDrawer.garrisonCount', {
                          count: territoryDetail?.garrisonTotal ?? territory.garrisonCount,
                        })}
                  </span>
                </div>
              </div>

              {/* Territory Bonuses */}
              {bonusRows.length > 0 && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-1.5">
                  <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                    {tMap('territoryDrawer.bonusesTitle')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {bonusRows.map((row) => (
                      <Badge key={row.label} tone="gold">
                        {row.label} {row.value}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Garrison Breakdown (Authorized or Neutral) */}
              {territoryDetail && (territoryDetail.garrisonUnits || territoryDetail.neutralGarrisonUnits) && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-1.5">
                  <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                    {territoryDetail.garrisonUnits
                      ? tMap('territoryDrawer.stationedUnitsTitle')
                      : tMap('territoryDrawer.neutralUnitsTitle')}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] ds-num">
                    {Object.entries(
                      territoryDetail.garrisonUnits ??
                        territoryDetail.neutralGarrisonUnits ??
                        {}
                    )
                      .filter(([, count]) => count > 0)
                      .map(([unitId, count]) => (
                        <div
                          key={unitId}
                          className="px-2 py-1 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex items-center justify-between gap-1"
                        >
                          <span className="text-[var(--ds-ink-muted)] truncate">
                            {tMil.has(`units.${unitId}.name`)
                              ? tMil(`units.${unitId}.name`)
                              : unitId}
                          </span>
                          <span className="font-semibold text-[var(--ds-ink)]">
                            {count}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Defensive Doctrine (Visible/Editable when authorized) */}
              {territoryDetail?.defensiveDoctrine && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                      {tMap('territoryDrawer.doctrineLabel')}
                    </span>
                    <Badge tone="olive">
                      {tMil(`doctrines.${territoryDetail.defensiveDoctrine}.short`)}
                    </Badge>
                  </div>
                  {territoryDetail.canManageDoctrine && onUpdateTerritoryDoctrine && (
                    <select
                      disabled={savingDoctrine}
                      value={territoryDetail.defensiveDoctrine}
                      aria-label={tMap('territoryDrawer.doctrineLabel')}
                      onChange={async (e) => {
                        const next = e.target.value as DoctrineId;
                        setSavingDoctrine(true);
                        try {
                          await onUpdateTerritoryDoctrine(territory.id, next);
                        } finally {
                          setSavingDoctrine(false);
                        }
                      }}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 rounded-[2px] ds-surface-recessed border border-[var(--ds-border-frame)] text-xs text-[var(--ds-ink)] outline-none focus:border-[var(--ds-border-gilded)]"
                    >
                      {DOCTRINE_IDS.map((docId) => (
                        <option key={docId} value={docId}>
                          {tMil(`doctrines.${docId}.short`)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[var(--ds-ink-subtle)] leading-snug">
                {territory.type === 'REALM_BASTION'
                  ? tMap('drawer.bastionHint')
                  : tMap('drawer.shrineHint')}
              </p>

              {/* Territory Campaign Actions */}
              {onDispatchTerritory && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] grid grid-cols-1 gap-2">
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => onDispatchTerritory('CAPTURE_TERRITORY', territory)}
                    className="w-full min-h-[44px]"
                  >
                    <Flag className="w-4 h-4" />
                    <span>{tMap('actions.captureTerritory')}</span>
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => onDispatchTerritory('GARRISON', territory)}
                      className="w-full min-h-[44px]"
                    >
                      <Shield className="w-4 h-4" />
                      <span>{tMap('actions.garrison')}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => onDispatchTerritory('ATTACK_SAC', territory)}
                      className="w-full min-h-[44px]"
                    >
                      <Swords className="w-4 h-4" />
                      <span>{tMap('actions.attackSac')}</span>
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    size="md"
                    onClick={() => onDispatchTerritory('DEFEND_SAC', territory)}
                    className="w-full min-h-[44px] border border-[var(--ds-border-frame)]"
                  >
                    <Users className="w-4 h-4" />
                    <span>{tMap('actions.defendSac')}</span>
                  </Button>
                </div>
              )}
            </Surface>
          )}

          {/* POI Entity Details */}
          {poi && !territory && (
            <Surface tier="frame" elevation="surface" className="p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  tone={
                    poi.type === 'MONSTER_LAIR'
                      ? 'terracotta'
                      : poi.type === 'BARBARIAN_CAMP'
                      ? 'ochre'
                      : poi.type === 'SACRED_SHRINE'
                      ? 'lapis'
                      : 'gold'
                  }
                >
                  {tMap(`poiTypes.${poi.type}`)}
                </Badge>
                <Badge tone="pewter">
                  {tMap('inspector.tier', { tier: poi.tier })}
                </Badge>
              </div>

              {isRespawning ? (
                <div className="p-2.5 rounded-[2px] border border-[var(--ds-ochre)]/45 bg-[var(--ds-ochre)]/10 text-xs text-[var(--ds-ochre-soft)]">
                  <div className="font-semibold">{tMap('respawningLabel')}</div>
                  <div className="ds-num mt-0.5">
                    {tMap('respawningIn', { time: fmtDuration(respawnSec) })}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--ds-ink-subtle)]">
                    {tMap('inspector.poiPower')}
                  </span>
                  <span className="ds-num font-bold text-[var(--ds-terracotta-soft)]">
                    {poi.power.toLocaleString()}
                  </span>
                </div>
              )}

              {/* Rewards Preview */}
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
                  {tMap('inspector.poiRewards')}
                </div>
                <div className="grid grid-cols-3 gap-1.5 ds-num text-[11px]">
                  {(
                    [
                      ['wood', poi.rewardWood],
                      ['stone', poi.rewardStone],
                      ['grain', poi.rewardGrain],
                      ['gold', poi.rewardGold],
                      ['ambrosia', poi.rewardAmbrosia],
                    ] as const
                  ).map(([kind, amt]) => (
                    <div
                      key={kind}
                      className="px-2 py-1.5 rounded-[2px] bg-[var(--ds-recessed)] border border-[var(--ds-border-hairline)] flex items-center gap-1.5"
                    >
                      <ResourceIcon kind={kind} size={13} />
                      <span className="text-[var(--ds-ink)] font-semibold">
                        {amt.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {poi.type === 'SACRED_SHRINE' && (
                <p className="text-[11px] text-[var(--ds-lapis-soft)] flex items-start gap-1.5 leading-snug">
                  <Shield className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{tMap('drawer.shrineHint')}</span>
                </p>
              )}
              {poi.type === 'REALM_BASTION' && (
                <p className="text-[11px] text-[var(--ds-gold-bright)] flex items-start gap-1.5 leading-snug">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{tMap('drawer.bastionHint')}</span>
                </p>
              )}

              {/* Direct Expedition Actions */}
              {isPveTarget && !isRespawning && (
                <div className="pt-2 border-t border-[var(--ds-border-hairline)] space-y-2">
                  <p className="text-[11px] text-[var(--ds-ink-subtle)]">
                    {tMap('drawer.pveReady', { polis: originPolis.name })}
                  </p>
                  <div className="flex flex-col gap-2">
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => onDispatch('ATTACK_PVE', poi)}
                      className="w-full min-h-[44px]"
                    >
                      <Swords className="w-4 h-4" />
                      <span>{tMap('actions.attackPve')}</span>
                    </Button>
                    {canExploreRuins && (
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => onDispatch('EXPLORE_RUINS', poi)}
                        className="w-full min-h-[44px]"
                      >
                        <Compass className="w-4 h-4" />
                        <span>{tMap('actions.exploreRuins')}</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </Surface>
          )}

          {/* Empty Buildable Hex — 3-Tier Colonization */}
          {isEmptyBuildable && (
            <Surface tier="frame" elevation="surface" className="p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  tone={
                    colonizationTier === 'cross_realm'
                      ? 'gold'
                      : colonizationTier === 'cross_island'
                      ? 'lapis'
                      : 'olive'
                  }
                >
                  {tMap(`colonization.tiers.${colonizationTier}`)}
                </Badge>
                {colonizationSummary && (
                  <Badge tone={capReached ? 'terracotta' : 'pewter'}>
                    {tMap('colonization.capLabel', {
                      owned: colonizationSummary.ownedPolisCount,
                      cap: colonizationSummary.polisCap,
                    })}
                  </Badge>
                )}
              </div>

              <p className="text-[11px] text-[var(--ds-ink-muted)] leading-snug">
                {tMap(`colonization.hints.${colonizationTier}`)}
              </p>

              {capReached && (
                <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-start gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{tMap('colonization.capReached')}</span>
                </p>
              )}
              {realmCrossingLocked && (
                <p className="text-[11px] text-[var(--ds-ochre-soft)] flex items-start gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{tMap('colonization.riteRequired')}</span>
                </p>
              )}

              {onDispatchColonize && (
                <Button
                  variant={capReached || realmCrossingLocked ? 'locked' : 'primary'}
                  size="md"
                  disabled={capReached || realmCrossingLocked}
                  onClick={() => onDispatchColonize(tile, colonizationTier)}
                  className="w-full min-h-[44px]"
                >
                  <Flag className="w-4 h-4" />
                  <span>{tMap('actions.colonize')}</span>
                </Button>
              )}
            </Surface>
          )}

          {!polis && !poi && !territory && !titan && !tile.buildable && (
            <p className="text-xs text-[var(--ds-ink-subtle)] leading-relaxed">
              {tMap('drawer.noEntity')}
            </p>
          )}

          {/* Oracle-Detected Moving Enemy Expeditions Near This Hex */}
          {oracleMovements.length > 0 && (
            <Surface tier="gilded" elevation="recessed" className="p-3 space-y-2">
              <div className="flex items-center gap-1.5 ds-eyebrow text-[var(--ds-gold-bright)]">
                <Radar className="w-3.5 h-3.5" />
                <span>
                  {tMap('oracle.drawerTitle')} ({oracleMovements.length})
                </span>
              </div>
              <div className="space-y-2">
                {oracleMovements.map((mov) => {
                  const etaIso =
                    mov.status === 'OUTBOUND'
                      ? mov.arrivesAt
                      : mov.returnAt ?? mov.arrivesAt;
                  const etaSec = Math.max(
                    0,
                    Math.round((new Date(etaIso).getTime() - nowMs) / 1000)
                  );
                  return (
                    <div
                      key={mov.expeditionId}
                      className="p-2.5 rounded-[2px] bg-[var(--ds-surface)] border border-[var(--ds-border-frame)] space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--ds-ink)] truncate">
                          {mov.ownerUsername ?? tMap('oracle.unknownFleet')}
                        </span>
                        <Badge tone={mov.isNaval ? 'lapis' : 'ochre'}>
                          {tMil(`movements.status.${mov.status}`)}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-[11px] ds-num text-[var(--ds-ink-subtle)]">
                        <span>
                          {tMil.has(`movements.missions.${mov.missionType}`)
                            ? tMil(`movements.missions.${mov.missionType}`)
                            : mov.missionType}
                        </span>
                        <span>
                          {tMap('oracle.etaShort', { time: fmtDuration(etaSec) })}
                        </span>
                      </div>
                      {onDispatchIntercept && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onDispatchIntercept(mov)}
                          className="w-full min-h-[44px] sm:min-h-[36px]"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          <span>{tMap('actions.intercept')}</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </Surface>
          )}

          {/* Active Expeditions Passing Near This Hex (No Secret Info!) */}
          {nearbyExpeditions.length > 0 && (
            <Surface tier="hairline" elevation="recessed" className="p-3 space-y-2">
              <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
                {tMap('expeditionDrawer.title')} ({nearbyExpeditions.length})
              </div>
              <div className="space-y-1.5">
                {nearbyExpeditions.map((exp) => {
                  const etaIso =
                    exp.status === 'OUTBOUND'
                      ? exp.arrivesAt
                      : exp.returnAt ?? exp.arrivesAt;
                  const etaSec = Math.max(
                    0,
                    Math.round((new Date(etaIso).getTime() - nowMs) / 1000)
                  );
                  return (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-2 text-xs px-2 py-1.5 rounded-[2px] bg-[var(--ds-surface)] border border-[var(--ds-border-hairline)]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {exp.isNaval ? (
                          <Anchor className="w-3.5 h-3.5 text-[var(--ds-lapis-soft)] shrink-0" />
                        ) : (
                          <Footprints className="w-3.5 h-3.5 text-[var(--ds-gold-bright)] shrink-0" />
                        )}
                        <span className="truncate text-[var(--ds-ink)]">
                          {exp.isNaval
                            ? tMap('expeditionDrawer.navalVoyage')
                            : tMap('expeditionDrawer.landMarch')}
                        </span>
                      </div>
                      <span className="ds-num text-[11px] text-[var(--ds-ink-subtle)] shrink-0">
                        {tMil(`movements.status.${exp.status}`)} · {fmtDuration(etaSec)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Surface>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[var(--ds-border-hairline)] bg-[var(--ds-rail)] flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="md"
            onClick={() => onCenterHere({ q: tile.q, r: tile.r })}
            className="flex-1 min-h-[44px]"
          >
            <Crosshair className="w-4 h-4" />
            <span>{tMap('actions.centerHere')}</span>
          </Button>
          <Button
            variant="ghost"
            size="md"
            onClick={onClose}
            className="min-h-[44px]"
          >
            {tCommon('close')}
          </Button>
        </div>
      </Surface>
    </div>
  );
}
