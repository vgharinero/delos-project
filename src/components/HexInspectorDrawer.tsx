'use client';

import React, { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Anchor,
  Compass,
  Crosshair,
  Footprints,
  MapPin,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import type { RealmType } from '@/db/schema';
import {
  formatCanonicalCoord,
  formatReadableCoord,
  hexDistance,
  type HexTile,
} from '@/lib/game/map-generator';
import { Badge, Button, ResourceIcon, Surface } from '@/components/ds';
import type {
  ExpeditionMissionType,
  MapExpeditionView,
  MapIslandView,
  MapPoiView,
  MapPolisView,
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
  nearbyExpeditions,
  nowMs,
  onCenterHere,
  onDispatch,
}: {
  open: boolean;
  onClose: () => void;
  tile: HexTile | null;
  realm: RealmType;
  originPolis: { name: string; realm: RealmType; q: number; r: number };
  island: MapIslandView | null;
  polis: MapPolisView | null;
  poi: MapPoiView | null;
  nearbyExpeditions: MapExpeditionView[];
  nowMs: number;
  onCenterHere: (coord: { q: number; r: number }) => void;
  onDispatch: (mission: ExpeditionMissionType, poi: MapPoiView) => void;
}) {
  const tMap = useTranslations('map');
  const tMil = useTranslations('military');
  const tGods = useTranslations('gods');
  const tCommon = useTranslations('common');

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
              {polis
                ? polis.name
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

          {/* POLIS Entity Details */}
          {polis && (
            <Surface tier="frame" elevation="surface" className="p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={polis.isOwn ? 'gold' : 'terracotta'} dot>
                  {polis.isOwn
                    ? tMap('drawer.ownerYou')
                    : tMap('drawer.ownerRival')}
                </Badge>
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
                    {polis.username}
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
            </Surface>
          )}

          {/* POI Entity Details */}
          {poi && (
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

          {!polis && !poi && (
            <p className="text-xs text-[var(--ds-ink-subtle)] leading-relaxed">
              {tMap('drawer.noEntity')}
            </p>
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
