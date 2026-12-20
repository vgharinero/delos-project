'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Anchor,
  Compass,
  Footprints,
  MapPin,
  Shield,
  Swords,
} from 'lucide-react';
import type { DoctrineId, PoiType, RealmType } from '@/db/schema';
import { formatCanonicalCoord, type TerrainType } from '@/lib/game/map-generator';
import { DOCTRINE_IDS } from '@/lib/game/registries';
import { Badge, Button, Modal, Surface } from '@/components/ds';
import { usePolis } from './PolisProvider';
import type { ExpeditionMissionType } from './military-types';

export type DispatchTargetInfo = {
  poiId: string;
  poiType: PoiType;
  nameKey: string;
  tier: number;
  realm: RealmType;
  islandId: string;
  islandName: string | null;
  q: number;
  r: number;
  terrain: TerrainType;
  isSameIslandAsOrigin: boolean;
  isCrossRealm: boolean;
};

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
  const tCommon = useTranslations('common');

  const { snapshot, military, busyAction, dispatchExpedition } = usePolis();

  const resetKey = target ? `${target.poiId}:${initialMission}:${open}` : 'closed';
  const [formKey, setFormKey] = useState(resetKey);
  const [missionType, setMissionType] = useState<ExpeditionMissionType>(initialMission);
  const [doctrine, setDoctrine] = useState<DoctrineId>('PHALANX');
  const [selectedUnits, setSelectedUnits] = useState<Record<string, number>>({});
  const [localError, setLocalError] = useState<string | null>(null);

  if (formKey !== resetKey) {
    setFormKey(resetKey);
    if (open && target) {
      setMissionType(
        target.poiType === 'ANCIENT_RUINS' && initialMission === 'EXPLORE_RUINS'
          ? 'EXPLORE_RUINS'
          : 'ATTACK_PVE'
      );
      setSelectedUnits({});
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
      usedSlots,
      totalSlots,
      cargoCap,
      slowestSpeed: Number.isFinite(slowestSpeed) ? slowestSpeed : null,
      hasEnoughTransports: usedSlots <= totalSlots,
    };
  }, [ownedUnitsList, selectedUnits]);

  if (!target) return null;

  const requiresNaval = !target.isSameIslandAsOrigin || target.isCrossRealm;
  const canExploreRuins = target.poiType === 'ANCIENT_RUINS';
  const canonicalCoord = formatCanonicalCoord({
    realm: target.realm,
    islandId: target.islandId,
    q: target.q,
    r: target.r,
  });

  const displayName = tMap.has(`poiNames.${target.nameKey}`)
    ? tMap(`poiNames.${target.nameKey}`)
    : tMap(`poiTypes.${target.poiType}`);

  const hasEmptyArmy = preview.totalUnits <= 0;
  const navalMissingError =
    requiresNaval &&
    (preview.navalUnits <= 0 ||
      (preview.landUnits > 0 && !preview.hasEnoughTransports));
  const landShipError =
    !requiresNaval && preview.landUnits <= 0 && preview.navalUnits > 0;

  const canSubmit =
    !busyAction && !hasEmptyArmy && !navalMissingError && !landShipError;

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

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setLocalError(null);
    const res = await dispatchExpedition({
      originPolisId: snapshot.id,
      missionType,
      doctrine,
      units: selectedUnits,
      targetPoiId: target.poiId,
    });
    if (!res.ok) {
      setLocalError(res.errorMessage ?? tMil('errors.GENERIC'));
      return;
    }
    onDispatched?.();
    onClose();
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
              <Swords className="w-4 h-4" />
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

      {/* Destination & Route Mode */}
      <Surface tier="gilded" elevation="surface" className="p-3.5 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <MapPin className="w-4 h-4 text-[var(--ds-gold-bright)] shrink-0" />
              <span className="ds-title text-xl text-[var(--ds-ink)]">
                {displayName}
              </span>
              <Badge tone="gold">{tMap('inspector.tier', { tier: target.tier })}</Badge>
            </div>
            <div className="ds-num text-xs text-[var(--ds-ink-muted)]">
              {canonicalCoord}
              {target.islandName ? ` · ${target.islandName}` : ''} ·{' '}
              {tMap(`terrains.${target.terrain}`)}
            </div>
          </div>

          <Badge tone={requiresNaval ? 'lapis' : 'olive'}>
            {requiresNaval ? (
              <span className="inline-flex items-center gap-1">
                <Anchor className="w-3 h-3" />
                {target.isCrossRealm
                  ? tMil('dispatchModal.routeCrossRealm')
                  : tMil('dispatchModal.routeNaval')}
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

      {/* Mission Selector */}
      <div className="space-y-1.5">
        <div className="ds-eyebrow text-[var(--ds-ink-subtle)]">
          {tMil('dispatchModal.missionLabel')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMissionType('ATTACK_PVE')}
            className={`min-h-[44px] px-3 py-2 rounded-[2px] border text-left text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              missionType === 'ATTACK_PVE'
                ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[var(--ds-ink-muted)] hover:border-[var(--ds-border-frame)]'
            }`}
          >
            <Swords className="w-4 h-4 shrink-0" />
            <span>{tMil('dispatchModal.attackPve')}</span>
          </button>

          {canExploreRuins && (
            <button
              type="button"
              onClick={() => setMissionType('EXPLORE_RUINS')}
              className={`min-h-[44px] px-3 py-2 rounded-[2px] border text-left text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                missionType === 'EXPLORE_RUINS'
                  ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                  : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[var(--ds-ink-muted)] hover:border-[var(--ds-border-frame)]'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>{tMil('dispatchModal.exploreRuins')}</span>
            </button>
          )}
        </div>
      </div>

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
          <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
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
    </Modal>
  );
}
