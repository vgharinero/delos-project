'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Anchor,
  Compass,
  Crosshair,
  Eye,
  Flag,
  Flame,
  Footprints,
  MapPin,
  Moon,
  Package,
  Shield,
  ShieldAlert,
  Swords,
  Truck,
} from 'lucide-react';
import type { DoctrineId, EraNumber, PoiType, RealmType } from '@/db/schema';
import { COLONIZATION_FOUNDING_COST } from '@/lib/game/colonize';
import type { CoreResourceKey } from '@/lib/game/constants';
import { formatCanonicalCoord, type TerrainType } from '@/lib/game/map-generator';
import { DOCTRINE_IDS } from '@/lib/game/registries';
import { Badge, Button, Modal, ResourceIcon, Surface } from '@/components/ds';
import { usePolis } from './PolisProvider';
import type {
  ColonizationSummaryView,
  ColonizationTier,
  ExpeditionMissionType,
  TitanKeyView,
  TitanStatusView,
} from './military-types';

const CARGO_KEYS: CoreResourceKey[] = ['wood', 'stone', 'grain', 'gold'];

export type DispatchTargetInfo = {
  kind: 'poi' | 'polis' | 'empty_hex' | 'expedition' | 'territory' | 'titan';
  poiId?: string;
  poiType?: PoiType;
  territoryId?: string;
  territoryType?: 'SACRED_SHRINE' | 'REALM_BASTION';
  titanId?: string;
  titanKey?: TitanKeyView;
  titanStatus?: TitanStatusView;
  sacGroupId?: string;
  sacWindowArrivesAt?: string;
  nameKey?: string;
  tier?: number;
  polisId?: string;
  polisName?: string;
  ownerUsername?: string;
  isOwnPolis?: boolean;
  era?: EraNumber;
  newbieProtected?: boolean;
  expeditionId?: string;
  expeditionOwnerUsername?: string | null;
  expeditionMissionType?: string;
  colonizationTier?: ColonizationTier;
  colonizationSummary?: ColonizationSummaryView | null;
  realm: RealmType;
  islandId: string;
  islandName: string | null;
  q: number;
  r: number;
  terrain: TerrainType;
  isSameIslandAsOrigin: boolean;
  isCrossRealm: boolean;
};

function getAvailableMissions(target: DispatchTargetInfo): ExpeditionMissionType[] {
  switch (target.kind) {
    case 'poi':
      return target.poiType === 'ANCIENT_RUINS'
        ? ['ATTACK_PVE', 'EXPLORE_RUINS']
        : ['ATTACK_PVE'];
    case 'polis':
      return target.isOwnPolis ? ['DEPLOY'] : ['ATTACK_PVP', 'RAID_PVP', 'SPY'];
    case 'empty_hex':
      return ['COLONIZE'];
    case 'expedition':
      return ['INTERCEPT'];
    case 'territory':
      if (target.sacGroupId) {
        return ['ATTACK_SAC', 'DEFEND_SAC'];
      }
      return ['CAPTURE_TERRITORY', 'GARRISON', 'ATTACK_SAC', 'DEFEND_SAC'];
    case 'titan':
      return ['ATTACK_TITAN'];
  }
}

export function DispatchExpeditionModal({
  target,
  initialMission = 'ATTACK_PVE',
  open,
  onClose,
  onDispatched,
}: {
  target: DispatchTargetInfo | null;
  initialMission?: ExpeditionMissionType;
  open: boolean;
  onClose: () => void;
  onDispatched?: () => void;
}) {
  const tMil = useTranslations('military');
  const tMap = useTranslations('map');
  const tRealms = useTranslations('realms');
  const tRes = useTranslations('resources');
  const tTitans = useTranslations('titans');
  const tCommon = useTranslations('common');

  const {
    snapshot,
    military,
    liveResources,
    nightTruceEnabled,
    busyAction,
    dispatchExpedition,
  } = usePolis();

  const targetIdentity = target
    ? `${target.kind}:${target.titanId ?? target.territoryId ?? target.poiId ?? target.polisId ?? target.expeditionId ?? `${target.realm}:${target.q}:${target.r}`}:${target.sacGroupId ?? ''}`
    : 'none';
  const resetKey = target ? `${targetIdentity}:${initialMission}:${open}` : 'closed';

  const [formKey, setFormKey] = useState(resetKey);
  const [missionType, setMissionType] =
    useState<ExpeditionMissionType>(initialMission);
  const [doctrine, setDoctrine] = useState<DoctrineId>('PHALANX');
  const [selectedUnits, setSelectedUnits] = useState<Record<string, number>>({});
  const [sacGroupIdInput, setSacGroupIdInput] = useState<string>(
    target?.sacGroupId ?? ''
  );
  const [cargo, setCargo] = useState<Record<CoreResourceKey, number>>({
    wood: 0,
    stone: 0,
    grain: 0,
    gold: 0,
  });
  const [localError, setLocalError] = useState<string | null>(null);

  if (formKey !== resetKey) {
    setFormKey(resetKey);
    if (open && target) {
      const allowed = getAvailableMissions(target);
      setMissionType(allowed.includes(initialMission) ? initialMission : allowed[0]);
      setSelectedUnits({});
      setSacGroupIdInput(target.sacGroupId ?? '');
      setCargo({ wood: 0, stone: 0, grain: 0, gold: 0 });
      setLocalError(null);
    }
  }

  const ownedUnitsList = useMemo(
    () => (military?.units ?? []).filter((u) => u.owned > 0),
    [military?.units]
  );

  // Simple UI capacity preview using unit metadata returned by /api/military
  const preview = useMemo(() => {
    let totalUnits = 0;
    let landUnits = 0;
    let navalUnits = 0;
    let colonyShips = 0;
    let scouts = 0;
    let usedSlots = 0;
    let totalSlots = 0;
    let cargoCap = 0;
    let slowestSpeed = Infinity;

    for (const u of ownedUnitsList) {
      const qty = Math.max(0, Math.floor(selectedUnits[u.id] ?? 0));
      if (qty <= 0) continue;
      totalUnits += qty;
      cargoCap += u.cargoCapacity * qty;
      slowestSpeed = Math.min(slowestSpeed, u.speed);
      if (u.role === 'colony') colonyShips += qty;
      if (u.role === 'scout') scouts += qty;
      if (u.isNaval) {
        navalUnits += qty;
        if (u.role === 'transport') {
          totalSlots += u.transportSlots * qty;
        }
      } else {
        landUnits += qty;
        usedSlots += u.transportWeight * qty;
      }
    }

    return {
      totalUnits,
      landUnits,
      navalUnits,
      colonyShips,
      scouts,
      usedSlots,
      totalSlots,
      cargoCap,
      slowestSpeed: Number.isFinite(slowestSpeed) ? slowestSpeed : null,
      hasEnoughTransports: usedSlots <= totalSlots,
    };
  }, [ownedUnitsList, selectedUnits]);

  if (!target) return null;

  const availableMissions = getAvailableMissions(target);
  const isIntercept = missionType === 'INTERCEPT';
  const isColonize = missionType === 'COLONIZE';
  const isDeploy = missionType === 'DEPLOY';
  const isSacMission =
    missionType === 'ATTACK_SAC' || missionType === 'DEFEND_SAC';
  const isHostilePvp =
    missionType === 'ATTACK_PVP' ||
    missionType === 'RAID_PVP' ||
    missionType === 'SPY' ||
    missionType === 'INTERCEPT' ||
    missionType === 'CAPTURE_TERRITORY' ||
    missionType === 'ATTACK_SAC';
  const isPvpAttack =
    missionType === 'ATTACK_PVP' ||
    missionType === 'RAID_PVP' ||
    missionType === 'CAPTURE_TERRITORY' ||
    missionType === 'ATTACK_SAC';
  const showCargoSection = isDeploy || isColonize;

  const requiresNaval =
    !isIntercept && (!target.isSameIslandAsOrigin || target.isCrossRealm);
  const canonicalCoord = formatCanonicalCoord({
    realm: target.realm,
    islandId: target.islandId,
    q: target.q,
    r: target.r,
  });

  const displayName =
    target.kind === 'titan'
      ? target.titanKey && tTitans.has(`${target.titanKey}.name`)
        ? tTitans(`${target.titanKey}.name`)
        : canonicalCoord
      : target.kind === 'polis'
      ? target.polisName ?? canonicalCoord
      : target.kind === 'territory'
      ? target.nameKey && tMap.has(`poiNames.${target.nameKey}`)
        ? tMap(`poiNames.${target.nameKey}`)
        : target.territoryType
        ? tMap(`poiTypes.${target.territoryType}`)
        : canonicalCoord
      : target.kind === 'expedition'
      ? tMil('dispatchModal.interceptTargetTitle', {
          owner:
            target.expeditionOwnerUsername ??
            tMil('dispatchModal.unknownCommander'),
        })
      : target.kind === 'empty_hex'
      ? tMap(`terrains.${target.terrain}`)
      : target.nameKey && tMap.has(`poiNames.${target.nameKey}`)
      ? tMap(`poiNames.${target.nameKey}`)
      : target.poiType
      ? tMap(`poiTypes.${target.poiType}`)
      : canonicalCoord;

  const totalCargoSelected =
    cargo.wood + cargo.stone + cargo.grain + cargo.gold;
  const maxAllowedCargo = isDeploy ? preview.cargoCap : Number.POSITIVE_INFINITY;
  const cargoExceedsCapacity =
    isDeploy && totalCargoSelected > preview.cargoCap;

  const colSummary = target.colonizationSummary;
  const colTier = target.colonizationTier ?? 'same_island';
  const polisCapReached = isColonize && Boolean(colSummary && !colSummary.canColonizeMore);
  const missingRealmCrossingRite =
    isColonize &&
    colTier === 'cross_realm' &&
    Boolean(colSummary && !colSummary.hasRealmCrossingRite);
  const missingColonyShip =
    isColonize &&
    (colTier === 'cross_island' || colTier === 'cross_realm') &&
    preview.totalUnits > 0 &&
    preview.colonyShips < 1;
  const missingLandColonizer =
    isColonize &&
    colTier === 'same_island' &&
    preview.totalUnits > 0 &&
    preview.landUnits < 1;

  const interceptCrossRealmBlocked = isIntercept && target.isCrossRealm;
  const targetNewbieBlocked = isHostilePvp && Boolean(target.newbieProtected);

  const hasEmptyArmy = preview.totalUnits <= 0;
  const navalMissingError =
    requiresNaval &&
    (preview.navalUnits <= 0 ||
      (preview.landUnits > 0 && !preview.hasEnoughTransports));
  const landShipError =
    !isIntercept &&
    !requiresNaval &&
    preview.landUnits <= 0 &&
    preview.navalUnits > 0;

  const foundingShort =
    isColonize &&
    CARGO_KEYS.some(
      (k) => liveResources[k] < COLONIZATION_FOUNDING_COST[k] + (cargo[k] ?? 0)
    );

  const canSubmit =
    !busyAction &&
    !hasEmptyArmy &&
    !navalMissingError &&
    !landShipError &&
    !cargoExceedsCapacity &&
    !polisCapReached &&
    !missingRealmCrossingRite &&
    !missingColonyShip &&
    !missingLandColonizer &&
    !interceptCrossRealmBlocked &&
    !targetNewbieBlocked;

  const setQty = (unitId: string, max: number, next: number) => {
    const clamped = Math.max(0, Math.min(max, Math.floor(next || 0)));
    setSelectedUnits((prev) => {
      if (clamped === 0) {
        const copy = { ...prev };
        delete copy[unitId];
        return copy;
      }
      return { ...prev, [unitId]: clamped };
    });
  };

  const setCargoQty = (key: CoreResourceKey, next: number) => {
    const reserve = isColonize ? COLONIZATION_FOUNDING_COST[key] : 0;
    const maxAvail = Math.max(0, Math.floor(liveResources[key] - reserve));
    const clamped = Math.max(0, Math.min(maxAvail, Math.floor(next || 0)));
    setCargo((prev) => ({ ...prev, [key]: clamped }));
  };

  const applyFleetSavePreset = () => {
    const nextUnits: Record<string, number> = {};
    let totalCap = 0;
    for (const u of ownedUnitsList) {
      if (requiresNaval && !u.isNaval) {
        // Still include land units only if transports can carry them; otherwise user can adjust
        nextUnits[u.id] = u.owned;
      } else {
        nextUnits[u.id] = u.owned;
      }
      totalCap += u.cargoCapacity * u.owned;
    }
    setSelectedUnits(nextUnits);

    let remainingCap = totalCap;
    const nextCargo: Record<CoreResourceKey, number> = {
      wood: 0,
      stone: 0,
      grain: 0,
      gold: 0,
    };
    for (const key of CARGO_KEYS) {
      if (remainingCap <= 0) break;
      const avail = Math.max(0, Math.floor(liveResources[key]));
      const take = Math.min(avail, remainingCap);
      nextCargo[key] = take;
      remainingCap -= take;
    }
    setCargo(nextCargo);
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setLocalError(null);

    const payload: Parameters<typeof dispatchExpedition>[0] = {
      originPolisId: snapshot.id,
      missionType,
      doctrine,
      units: selectedUnits,
    };

    if (target.kind === 'poi' && target.poiId) {
      payload.targetPoiId = target.poiId;
    } else if (target.kind === 'polis' && target.polisId) {
      payload.targetPolisId = target.polisId;
    } else if (target.kind === 'territory' && target.territoryId) {
      payload.targetTerritoryId = target.territoryId;
    } else if (target.kind === 'titan' && target.titanId) {
      payload.targetTitanId = target.titanId;
    } else if (target.kind === 'empty_hex') {
      payload.targetRealm = target.realm;
      payload.targetQ = target.q;
      payload.targetR = target.r;
    } else if (target.kind === 'expedition' && target.expeditionId) {
      payload.targetExpeditionId = target.expeditionId;
    }

    const trimmedSacId = (target.sacGroupId ?? sacGroupIdInput).trim();
    if (isSacMission && trimmedSacId) {
      payload.sacGroupId = trimmedSacId;
    }

    if (showCargoSection && totalCargoSelected > 0) {
      payload.cargo = {
        wood: cargo.wood,
        stone: cargo.stone,
        grain: cargo.grain,
        gold: cargo.gold,
      };
    }

    const res = await dispatchExpedition(payload);
    if (!res.ok) {
      setLocalError(res.errorMessage ?? tMil('errors.GENERIC'));
      return;
    }
    onDispatched?.();
    onClose();
  };

  const renderMissionIcon = (m: ExpeditionMissionType) => {
    switch (m) {
      case 'ATTACK_PVE':
      case 'ATTACK_PVP':
      case 'ATTACK_SAC':
        return <Swords className="w-4 h-4 shrink-0" />;
      case 'RAID_PVP':
      case 'TRANSPORT':
        return <Package className="w-4 h-4 shrink-0" />;
      case 'EXPLORE_RUINS':
        return <Compass className="w-4 h-4 shrink-0" />;
      case 'SPY':
        return <Eye className="w-4 h-4 shrink-0" />;
      case 'COLONIZE':
      case 'CAPTURE_TERRITORY':
        return <Flag className="w-4 h-4 shrink-0" />;
      case 'GARRISON':
      case 'DEFEND_SAC':
        return <Shield className="w-4 h-4 shrink-0" />;
      case 'DEPLOY':
        return <Truck className="w-4 h-4 shrink-0" />;
      case 'INTERCEPT':
        return <Crosshair className="w-4 h-4 shrink-0" />;
      case 'ATTACK_TITAN':
        return <Flame className="w-4 h-4 shrink-0" />;
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      eyebrow={tMil('dispatchModal.eyebrow')}
      title={tMil('dispatchModal.title')}
      subtitle={`${tMil('dispatchModal.originLabel')}: ${snapshot.name} (${tRealms(snapshot.realm)})`}
      closeLabel={tCommon('close')}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
          <div className="ds-num text-xs text-[var(--ds-ink-muted)]">
            {tMil('dispatchModal.selectedCount', { count: preview.totalUnits })}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="md"
              onClick={onClose}
              className="min-h-[44px]"
            >
              {tCommon('cancel')}
            </Button>
            <Button
              variant={canSubmit ? 'primary' : 'locked'}
              size="md"
              disabled={!canSubmit}
              loading={busyAction}
              onClick={() => void handleSubmit()}
              className="min-h-[44px]"
            >
              {renderMissionIcon(missionType)}
              <span>
                {busyAction
                  ? tMil('actions.dispatching')
                  : tMil('dispatchModal.confirmCta')}
              </span>
            </Button>
          </div>
        </div>
      }
    >
      {localError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)] flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{localError}</span>
        </div>
      )}

      {/* Fair-Play & Prerequisite Banners */}
      {isPvpAttack && nightTruceEnabled && (
        <div className="px-3.5 py-2.5 rounded-[3px] border border-[var(--ds-lapis)]/55 bg-[var(--ds-lapis)]/12 text-xs text-[var(--ds-lapis-soft)] flex items-start gap-2">
          <Moon className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{tMil('dispatchModal.nightTruceBanner')}</span>
        </div>
      )}

      {isHostilePvp && !targetNewbieBlocked && (
        <div className="px-3.5 py-2.5 rounded-[3px] border border-[var(--ds-ochre)]/55 bg-[var(--ds-ochre)]/10 text-xs text-[var(--ds-ochre-soft)] flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{tMil('dispatchModal.newbieBreakWarning')}</span>
        </div>
      )}

      {targetNewbieBlocked && (
        <div className="px-3.5 py-2.5 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)] flex items-start gap-2">
          <Shield className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{tMil('errors.NEWBIE_PROTECTION_ACTIVE')}</span>
        </div>
      )}

      {interceptCrossRealmBlocked && (
        <div className="px-3.5 py-2.5 rounded-[3px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{tMil('errors.INTERCEPT_CROSS_REALM_UNSUPPORTED')}</span>
        </div>
      )}

      {missionType === 'ATTACK_TITAN' && (
        <div className="px-3.5 py-2.5 rounded-[3px] border border-[var(--ds-terracotta)]/55 bg-[var(--ds-terracotta)]/12 text-xs text-[var(--ds-terracotta-soft)] flex items-start gap-2">
          <Flame className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{tMil('dispatchModal.titanTargetHint')}</span>
        </div>
      )}

      {/* Destination & Route Mode */}
      <Surface tier="gilded" elevation="surface" className="p-3.5 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <MapPin className="w-4 h-4 text-[var(--ds-gold-bright)] shrink-0" />
              <span className="ds-title text-xl text-[var(--ds-ink)]">
                {displayName}
              </span>
              {target.tier !== undefined && (
                <Badge tone="gold">
                  {tMap('inspector.tier', { tier: target.tier })}
                </Badge>
              )}
              {target.kind === 'polis' && target.era !== undefined && (
                <Badge tone="pewter">
                  {tMil('dispatchModal.eraBadge', { era: target.era })}
                </Badge>
              )}
            </div>
            <div className="ds-num text-xs text-[var(--ds-ink-muted)]">
              {canonicalCoord}
              {target.islandName ? ` · ${target.islandName}` : ''} ·{' '}
              {tMap(`terrains.${target.terrain}`)}
            </div>
            {target.kind === 'polis' && target.ownerUsername && !target.isOwnPolis && (
              <div className="text-[11px] text-[var(--ds-ink-subtle)]">
                {tMap('inspector.polisOwner')}:{' '}
                <strong className="text-[var(--ds-ink)]">
                  {target.ownerUsername}
                </strong>
              </div>
            )}
          </div>

          <Badge tone={requiresNaval ? 'lapis' : isIntercept ? 'ochre' : 'olive'}>
            {requiresNaval ? (
              <span className="inline-flex items-center gap-1">
                <Anchor className="w-3 h-3" />
                {target.isCrossRealm
                  ? tMil('dispatchModal.routeCrossRealm')
                  : tMil('dispatchModal.routeNaval')}
              </span>
            ) : isIntercept ? (
              <span className="inline-flex items-center gap-1">
                <Crosshair className="w-3 h-3" />
                {tMil('dispatchModal.routeIntercept')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Footprints className="w-3 h-3" />
                {tMil('dispatchModal.routeLand')}
              </span>
            )}
          </Badge>
        </div>

        <p className="text-[11px] text-[var(--ds-ink-subtle)] leading-snug">
          {tMap(`combatModifiers.${target.terrain}`)}
        </p>
      </Surface>

      {/* Colonization Tier & Founding Requirements */}
      {isColonize && (
        <Surface tier="frame" elevation="recessed" className="p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="ds-eyebrow text-[var(--ds-gold)]">
              {tMil(`dispatchModal.colonizeTiers.${colTier}`)}
            </span>
            {colSummary && (
              <Badge tone={colSummary.canColonizeMore ? 'olive' : 'terracotta'}>
                {tMil('dispatchModal.polisCapLabel', {
                  owned: colSummary.ownedPolisCount,
                  cap: colSummary.polisCap,
                })}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] ds-num">
            <span className="text-[var(--ds-ink-subtle)]">
              {tMil('dispatchModal.foundingCostLabel')}:
            </span>
            {CARGO_KEYS.map((k) => {
              const cost = COLONIZATION_FOUNDING_COST[k];
              const short = liveResources[k] < cost;
              return (
                <span
                  key={k}
                  className={`inline-flex items-center gap-1 font-semibold ${
                    short
                      ? 'text-[var(--ds-terracotta-soft)]'
                      : 'text-[var(--ds-ink)]'
                  }`}
                >
                  <ResourceIcon kind={k} size={13} />
                  <span>{cost.toLocaleString()}</span>
                </span>
              );
            })}
          </div>

          {polisCapReached && (
            <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{tMil('errors.POLIS_CAP_REACHED')}</span>
            </p>
          )}
          {missingRealmCrossingRite && (
            <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{tMil('errors.REALM_CROSSING_LOCKED')}</span>
            </p>
          )}
          {missingColonyShip && (
            <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{tMil('errors.COLONY_SHIP_REQUIRED')}</span>
            </p>
          )}
          {missingLandColonizer && (
            <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{tMil('errors.LAND_UNIT_REQUIRED')}</span>
            </p>
          )}
          {foundingShort && (
            <p className="text-[11px] text-[var(--ds-ochre-soft)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{tMil('dispatchModal.foundingCostShort')}</span>
            </p>
          )}
        </Surface>
      )}

      {/* Mission Selector */}
      <div className="space-y-1.5">
        <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
          {tMil('dispatchModal.missionLabel')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {availableMissions.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMissionType(m)}
              className={`min-h-[44px] px-3 py-2 rounded-[2px] border text-left text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                missionType === m
                  ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                  : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[var(--ds-ink-muted)] hover:border-[var(--ds-border-frame)]'
              }`}
            >
              {renderMissionIcon(m)}
              <span>{tMil(`dispatchModal.missions.${m}`)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* SAC Group Coordination Banner / Optional Link */}
      {isSacMission && (
        <Surface tier="gilded" elevation="recessed" className="p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="ds-eyebrow text-[var(--ds-gold-bright)]">
              {tMil('dispatchModal.sacLinkedLabel')}
            </span>
            {target.sacWindowArrivesAt && (
              <Badge tone="lapis">
                {tMil('dispatchModal.sacWindowLabel', {
                  time: new Date(target.sacWindowArrivesAt).toISOString().slice(11, 16) + ' UTC',
                })}
              </Badge>
            )}
          </div>
          {target.sacGroupId ? (
            <div className="ds-num text-xs text-[var(--ds-ink-muted)] truncate">
              {target.sacGroupId}
            </div>
          ) : (
            <input
              type="text"
              value={sacGroupIdInput}
              onChange={(e) => setSacGroupIdInput(e.target.value)}
              placeholder={tMil('dispatchModal.sacGroupPlaceholder')}
              className="w-full min-h-[44px] sm:min-h-[36px] px-3 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] placeholder:text-[var(--ds-ink-subtle)] ds-num focus:outline-none focus:border-[var(--ds-gold)]"
            />
          )}
        </Surface>
      )}

      {/* Fleet-Save Hint & Preset for DEPLOY */}
      {isDeploy && (
        <Surface tier="hairline" elevation="recessed" className="p-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-semibold text-[var(--ds-gold-bright)]">
              {tMil('dispatchModal.fleetSaveTitle')}
            </div>
            <p className="text-[11px] text-[var(--ds-ink-subtle)] leading-snug">
              {tMil('dispatchModal.fleetSaveHint')}
            </p>
          </div>
          {ownedUnitsList.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={applyFleetSavePreset}
              className="min-h-[44px] sm:min-h-[36px] shrink-0"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>{tMil('dispatchModal.fleetSavePresetCta')}</span>
            </Button>
          )}
        </Surface>
      )}

      {/* Unit Pickers */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="ds-eyebrow text-[var(--ds-ink-subtle)]">
            {tMil('dispatchModal.unitsTitle')}
          </span>
          {ownedUnitsList.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedUnits({})}
              className="text-[11px] font-semibold text-[var(--ds-ink-subtle)] hover:text-[var(--ds-gold-bright)] cursor-pointer min-h-[32px] px-2"
            >
              {tMil('actions.clear')}
            </button>
          )}
        </div>

        {ownedUnitsList.length === 0 ? (
          <Surface
            tier="hairline"
            elevation="recessed"
            className="p-4 text-xs text-[var(--ds-ink-subtle)] text-center"
          >
            {tMil('dispatchModal.noOwnedUnits')}
          </Surface>
        ) : (
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
            {ownedUnitsList.map((u) => {
              const val = selectedUnits[u.id] ?? 0;
              return (
                <div
                  key={u.id}
                  className="p-2.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--ds-ink)]">
                        {tMil(`units.${u.id}.name`)}
                      </span>
                      <Badge tone={u.isNaval ? 'lapis' : 'pewter'}>
                        {u.isNaval
                          ? u.transportSlots > 0
                            ? `${tMil('stats.slots')} ${u.transportSlots}`
                            : tMil(`roles.${u.role}`)
                          : `${tMil('stats.weight')} ${u.transportWeight}`}
                      </Badge>
                    </div>
                    <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)] mt-0.5">
                      {tMil('stats.owned')}: {u.owned} · {tMil('stats.cargo')}:{' '}
                      {u.cargoCapacity} · {tMil('stats.speed')}: {u.speed}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={u.owned}
                      value={val}
                      onChange={(e) =>
                        setQty(u.id, u.owned, Number(e.target.value))
                      }
                      aria-label={tMil(`units.${u.id}.name`)}
                      className="w-20 min-h-[44px] sm:min-h-[36px] px-2.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] ds-num text-right focus:outline-none focus:border-[var(--ds-gold)]"
                    />
                    <button
                      type="button"
                      onClick={() => setQty(u.id, u.owned, u.owned)}
                      className="ds-btn ds-btn-ghost min-h-[44px] sm:min-h-[36px] px-2.5 text-[11px] border border-[var(--ds-border-frame)]"
                    >
                      {tMil('actions.max')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Optional Cargo Inputs for DEPLOY / COLONIZE */}
      {showCargoSection && (
        <Surface tier="hairline" elevation="recessed" className="p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
              <span className="ds-eyebrow text-[var(--ds-gold)]">
                {isColonize
                  ? tMil('dispatchModal.extraCargoTitle')
                  : tMil('dispatchModal.cargoTitle')}
              </span>
            </div>
            {isDeploy && (
              <span
                className={`ds-num text-[11px] font-semibold ${
                  cargoExceedsCapacity
                    ? 'text-[var(--ds-terracotta-soft)]'
                    : 'text-[var(--ds-ink-subtle)]'
                }`}
              >
                {tMil('dispatchModal.cargoUsed', {
                  used: totalCargoSelected.toLocaleString(),
                  total: Math.floor(maxAllowedCargo).toLocaleString(),
                })}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CARGO_KEYS.map((key) => {
              const reserve = isColonize ? COLONIZATION_FOUNDING_COST[key] : 0;
              const avail = Math.max(0, Math.floor(liveResources[key] - reserve));
              return (
                <label
                  key={key}
                  className="p-2 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-surface)] space-y-1 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[var(--ds-ink-muted)] truncate">
                      <ResourceIcon kind={key} size={13} />
                      <span>{tRes(key)}</span>
                    </span>
                    <span className="ds-num text-[10px] text-[var(--ds-ink-subtle)]">
                      {avail.toLocaleString()}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={avail}
                    value={cargo[key]}
                    onChange={(e) => setCargoQty(key, Number(e.target.value))}
                    className="w-full min-h-[44px] sm:min-h-[34px] px-2 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-canvas)] text-xs text-[var(--ds-ink)] ds-num text-right focus:outline-none focus:border-[var(--ds-gold)]"
                  />
                </label>
              );
            })}
          </div>

          {cargoExceedsCapacity && (
            <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{tMil('errors.INSUFFICIENT_CARGO_CAPACITY')}</span>
            </p>
          )}
        </Surface>
      )}

      {/* Transport & Cargo Preview */}
      <Surface tier="hairline" elevation="recessed" className="p-3 space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 ds-num text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
              {tMil('dispatchModal.transportPreview')}
            </div>
            <div
              className={`font-semibold mt-0.5 ${
                requiresNaval && !preview.hasEnoughTransports && preview.landUnits > 0
                  ? 'text-[var(--ds-terracotta-soft)]'
                  : 'text-[var(--ds-ink)]'
              }`}
            >
              {tMil('dispatchModal.slotsUsed', {
                used: preview.usedSlots,
                total: preview.totalSlots,
              })}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
              {tMil('stats.cargo')}
            </div>
            <div className="font-semibold text-[var(--ds-gold-bright)] mt-0.5">
              {preview.cargoCap.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
              {tMil('stats.speed')}
            </div>
            <div className="font-semibold text-[var(--ds-ink)] mt-0.5">
              {preview.slowestSpeed ?? '—'}
            </div>
          </div>
        </div>

        {hasEmptyArmy && (
          <p className="text-[11px] text-[var(--ds-ink-subtle)]">
            {tMil('dispatchModal.emptyWarning')}
          </p>
        )}
        {!hasEmptyArmy && navalMissingError && (
          <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{tMil('dispatchModal.transportMissingWarning')}</span>
          </p>
        )}
        {!hasEmptyArmy && landShipError && (
          <p className="text-[11px] text-[var(--ds-terracotta-soft)] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{tMil('dispatchModal.landShipWarning')}</span>
          </p>
        )}
      </Surface>

      {/* Secret Tactical Doctrine */}
      {missionType !== 'SPY' && missionType !== 'COLONIZE' && missionType !== 'DEPLOY' && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[var(--ds-gold)]" />
            <span className="ds-eyebrow text-[var(--ds-ink-subtle)]">
              {tMil('dispatchModal.doctrineLabel')}
            </span>
          </div>
          <p className="text-[11px] text-[var(--ds-ink-subtle)]">
            {tMil('dispatchModal.doctrineHint')}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
            {DOCTRINE_IDS.map((docId) => {
              const active = doctrine === docId;
              return (
                <button
                  key={docId}
                  type="button"
                  onClick={() => setDoctrine(docId)}
                  className={`min-h-[44px] px-2.5 py-2 rounded-[2px] border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                      : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[var(--ds-ink-muted)] hover:border-[var(--ds-border-frame)]'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">
                    {tMil(`doctrines.${docId}.short`)}
                  </div>
                  <div className="text-[10px] text-[var(--ds-ink-subtle)] truncate mt-0.5">
                    {tMil(`doctrines.${docId}.strongAgainst`)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Modal>
  );
}
