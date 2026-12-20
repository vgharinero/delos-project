'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Crosshair,
  Eye,
  Minus,
  Plus,
  RefreshCw,
  Swords,
} from 'lucide-react';
import type { RealmType } from '@/db/schema';
import {
  formatCanonicalCoord,
  generateRealmGrid,
  hexKey,
  type HexTile,
} from '@/lib/game/map-generator';
import { REALM_IDS, REALM_REGISTRY } from '@/lib/game/registries';
import { Badge, Button, Surface } from '@/components/ds';
import {
  DispatchExpeditionModal,
  type DispatchTargetInfo,
} from './DispatchExpeditionModal';
import { HexInspectorDrawer } from './HexInspectorDrawer';
import { HexMapCanvas, type MapLayerFilters } from './HexMapCanvas';
import { usePolis } from './PolisProvider';
import type {
  ExpeditionMissionType,
  MapApiResponse,
  MapPoiView,
} from './military-types';

export function WorldMapCockpit() {
  const router = useRouter();
  const tMap = useTranslations('map');
  const tRealms = useTranslations('realms');

  const { snapshot, nowMs } = usePolis();

  const [realm, setRealm] = useState<RealmType>(snapshot.realm);
  const [mapData, setMapData] = useState<MapApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(1.05);
  const [focusCoord, setFocusCoord] = useState<{ q: number; r: number } | null>({
    q: snapshot.q,
    r: snapshot.r,
  });
  const [selectedTile, setSelectedTile] = useState<HexTile | null>(null);
  const [hoveredTile, setHoveredTile] = useState<HexTile | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filters, setFilters] = useState<MapLayerFilters>({
    islands: true,
    pois: true,
    polises: true,
    expeditions: true,
  });
  const [dispatchState, setDispatchState] = useState<{
    target: DispatchTargetInfo;
    mission: ExpeditionMissionType;
  } | null>(null);

  const fetchMap = useCallback(async (targetRealm: RealmType) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/map?realm=${encodeURIComponent(targetRealm)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = (await res.json()) as MapApiResponse;
      setMapData(data);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/map?realm=${encodeURIComponent(realm)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as MapApiResponse;
        if (active) setMapData(data);
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, [realm]);

  const originGrid = useMemo(() => {
    if (!mapData) return null;
    return generateRealmGrid(mapData.mapSeed, snapshot.realm);
  }, [mapData, snapshot.realm]);

  const originIslandId = useMemo(() => {
    if (!originGrid) return null;
    const found = originGrid.find(
      (t) => t.q === snapshot.q && t.r === snapshot.r
    );
    return found?.islandId ?? null;
  }, [originGrid, snapshot.q, snapshot.r]);

  const selectedPolis = useMemo(() => {
    if (!selectedTile || !mapData) return null;
    return (
      mapData.polises.find(
        (p) => p.q === selectedTile.q && p.r === selectedTile.r
      ) ?? null
    );
  }, [mapData, selectedTile]);

  const selectedPoi = useMemo(() => {
    if (!selectedTile || !mapData) return null;
    return (
      mapData.pois.find(
        (p) => p.q === selectedTile.q && p.r === selectedTile.r
      ) ?? null
    );
  }, [mapData, selectedTile]);

  const selectedIsland = useMemo(() => {
    if (!selectedTile || !mapData || selectedTile.islandId === '00') return null;
    return (
      mapData.islands.find((i) => i.id === selectedTile.islandId) ?? null
    );
  }, [mapData, selectedTile]);

  const nearbyExpeditions = useMemo(() => {
    if (!selectedTile || !mapData) return [];
    const targetKey = hexKey(selectedTile.q, selectedTile.r);
    return mapData.expeditions.filter((exp) =>
      exp.path.some((pt) => hexKey(pt.q, pt.r) === targetKey)
    );
  }, [mapData, selectedTile]);

  const activeDisplayTile = hoveredTile ?? selectedTile;
  const canonicalDisplay = activeDisplayTile
    ? formatCanonicalCoord({
        realm,
        islandId: activeDisplayTile.islandId,
        q: activeDisplayTile.q,
        r: activeDisplayTile.r,
      })
    : null;

  const toggleFilter = (key: keyof MapLayerFilters) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleRealmChange = (nextRealm: RealmType) => {
    setRealm(nextRealm);
    setSelectedTile(null);
    setDrawerOpen(false);
    if (nextRealm === snapshot.realm) {
      setFocusCoord({ q: snapshot.q, r: snapshot.r });
    } else {
      setFocusCoord(null);
    }
  };

  const handleOpenDispatch = (
    mission: ExpeditionMissionType,
    poi: MapPoiView
  ) => {
    if (!selectedTile) return;
    const isCrossRealm = realm !== snapshot.realm;
    const isSameIsland =
      !isCrossRealm &&
      originIslandId !== null &&
      selectedTile.islandId !== '00' &&
      selectedTile.islandId === originIslandId;

    setDispatchState({
      mission,
      target: {
        poiId: poi.id,
        poiType: poi.type,
        nameKey: poi.nameKey,
        tier: poi.tier,
        realm,
        islandId: selectedTile.islandId,
        islandName: selectedTile.islandName,
        q: poi.q,
        r: poi.r,
        terrain: selectedTile.terrain,
        isSameIslandAsOrigin: isSameIsland,
        isCrossRealm,
      },
    });
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3">
      {/* Top Toolbar: Realm Switcher + Controls */}
      <Surface tier="frame" elevation="surface" className="p-3 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="ds-title text-xl sm:text-2xl text-[var(--ds-ink)] leading-tight">
              {tMap('title')}
            </h1>
            <p className="text-[11px] text-[var(--ds-ink-subtle)] truncate">
              {tMap('subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push('/game/military')}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>{tMap('actions.viewMilitary')}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRealm(snapshot.realm);
                setFocusCoord({ q: snapshot.q, r: snapshot.r });
              }}
              className="min-h-[44px] sm:min-h-[36px] border border-[var(--ds-border-frame)]"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{tMap('centerCapital')}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={() => void fetchMap(realm)}
              aria-label={tMap('refresh')}
              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] p-0 border border-[var(--ds-border-frame)]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
            </Button>
          </div>
        </div>

        {/* 6 Realms Switcher */}
        <div
          role="tablist"
          aria-label={tMap('realmSwitcherAria')}
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          {REALM_IDS.map((rId) => {
            const meta = REALM_REGISTRY[rId];
            const active = realm === rId;
            return (
              <button
                key={rId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleRealmChange(rId)}
                className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-[2px] border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-elevated)] text-[var(--ds-gold-bright)]'
                    : 'border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[var(--ds-ink-muted)] hover:border-[var(--ds-border-frame)]'
                }`}
              >
                <span className="ds-num text-[10px] opacity-75">
                  {meta.code}:
                </span>
                <span>{tRealms(rId)}</span>
                {rId === snapshot.realm && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[var(--ds-gold-bright)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Layer Filter Toggles + Live Canonical Coord Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--ds-border-hairline)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)] mr-1">
              <Eye className="w-3 h-3" />
              <span>{tMap('filters.label')}</span>
            </span>
            {(
              [
                ['islands', tMap('filters.islands')],
                ['pois', tMap('filters.pois')],
                ['polises', tMap('filters.polises')],
                ['expeditions', tMap('filters.expeditions')],
              ] as const
            ).map(([key, label]) => {
              const on = filters[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleFilter(key)}
                  className={`min-h-[38px] sm:min-h-[30px] px-2.5 rounded-[2px] border text-[11px] font-semibold transition-colors cursor-pointer ${
                    on
                      ? 'border-[var(--ds-border-gilded)] bg-[var(--ds-surface)] text-[var(--ds-gold-bright)]'
                      : 'border-[var(--ds-border-hairline)] bg-transparent text-[var(--ds-ink-subtle)] hover:text-[var(--ds-ink-muted)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--ds-ink-subtle)]">
              {tMap('coordLabel')}:
            </span>
            {canonicalDisplay ? (
              <Badge tone="gold">
                <span className="ds-num">
                  {canonicalDisplay}
                  {activeDisplayTile?.islandName
                    ? ` · ${activeDisplayTile.islandName}`
                    : ''}
                </span>
              </Badge>
            ) : (
              <span className="text-[11px] text-[var(--ds-ink-subtle)]">
                {tMap('hoverPrompt')}
              </span>
            )}
          </div>
        </div>
      </Surface>

      {/* Main Canvas Stage */}
      <Surface
        tier="gilded"
        elevation="surface"
        className="relative flex-1 min-h-[420px] lg:min-h-0 overflow-hidden"
      >
        {mapData ? (
          <HexMapCanvas
            seed={mapData.mapSeed}
            realm={realm}
            polises={mapData.polises}
            pois={mapData.pois}
            islands={mapData.islands}
            expeditions={mapData.expeditions}
            filters={filters}
            selectedCoord={
              selectedTile ? { q: selectedTile.q, r: selectedTile.r } : null
            }
            focusCoord={focusCoord}
            zoom={zoom}
            onZoomChange={setZoom}
            onSelectTile={(tile) => {
              setSelectedTile(tile);
              setDrawerOpen(true);
            }}
            onHoverTile={setHoveredTile}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[var(--ds-ink-muted)] bg-[var(--ds-recessed)]">
            {tMap('title')}…
          </div>
        )}

        {/* Zoom Controls Overlay */}
        <div className="absolute bottom-3 right-3 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
            aria-label={tMap('zoomIn')}
            className="ds-btn ds-btn-secondary min-h-[44px] min-w-[44px] p-0 shadow-lg"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
            aria-label={tMap('zoomOut')}
            className="ds-btn ds-btn-secondary min-h-[44px] min-w-[44px] p-0 shadow-lg"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* Classic Mineral Legend */}
        <div className="absolute bottom-3 left-3 z-20 px-3 py-2 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-rail)]/92 backdrop-blur-[2px] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--ds-ink-muted)] max-w-[72vw]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ds-gold-bright)]" />
            <span>{tMap('legend.ownPolis')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ds-terracotta)]" />
            <span>{tMap('legend.otherPolis')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rotate-45 bg-[var(--ds-gold-bright)]" />
            <span>{tMap('expeditionsLegend.land')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rotate-45 bg-[var(--ds-lapis-soft)]" />
            <span>{tMap('expeditionsLegend.naval')}</span>
          </span>
        </div>
      </Surface>

      {/* Contextual Hex Inspector Slide-Over Drawer */}
      <HexInspectorDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        tile={selectedTile}
        realm={realm}
        originPolis={{
          name: snapshot.name,
          realm: snapshot.realm,
          q: snapshot.q,
          r: snapshot.r,
        }}
        island={selectedIsland}
        polis={selectedPolis}
        poi={selectedPoi}
        nearbyExpeditions={nearbyExpeditions}
        nowMs={nowMs}
        onCenterHere={(coord) => setFocusCoord(coord)}
        onDispatch={handleOpenDispatch}
      />

      {/* Dispatch Expedition Modal */}
      <DispatchExpeditionModal
        target={dispatchState?.target ?? null}
        initialMission={dispatchState?.mission ?? 'ATTACK_PVE'}
        open={Boolean(dispatchState)}
        onClose={() => setDispatchState(null)}
        onDispatched={() => {
          void fetchMap(realm);
        }}
      />
    </div>
  );
}
