'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Anchor,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Footprints,
  Minus,
  Plus,
  Radar,
  RefreshCw,
  Swords,
  X,
} from 'lucide-react';
import type { DoctrineId, RealmType } from '@/db/schema';
import {
  formatCanonicalCoord,
  generateRealmGrid,
  hexKey,
  type HexTile,
} from '@/lib/game/map-generator';
import { getRealmByCode, REALM_IDS, REALM_REGISTRY } from '@/lib/game/registries';
import { Badge, Button, Gauge, Surface } from '@/components/ds';
import {
  DispatchExpeditionModal,
  type DispatchTargetInfo,
} from './DispatchExpeditionModal';
import { HexInspectorDrawer } from './HexInspectorDrawer';
import {
  HexMapCanvas,
  type MapLayerFilters,
  type OracleOverlayData,
} from './HexMapCanvas';
import { usePolis } from './PolisProvider';
import type {
  ColonizationTier,
  ExpeditionMissionType,
  MapApiResponse,
  MapPoiView,
  MapPolisView,
  MapTerritoryView,
  OracleMovementView,
  OracleScanResponse,
  TerritoryDetailView,
  TitansOverviewResponse,
  WorldTitanView,
} from './military-types';

function parseCoordParam(
  raw: string | null
): { realm: RealmType; q: number; r: number } | null {
  if (!raw) return null;
  const match = /^\s*([1-6]):\d{2,3}:\(?\s*(-?\d+)\s*,\s*(-?\d+)\s*\)?\s*$/.exec(
    raw
  );
  if (!match) return null;
  const realmMeta = getRealmByCode(Number(match[1]));
  if (!realmMeta) return null;
  return { realm: realmMeta.id, q: Number(match[2]), r: Number(match[3]) };
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

export function WorldMapCockpit() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tMap = useTranslations('map');
  const tMil = useTranslations('military');
  const tRealms = useTranslations('realms');
  const tTitans = useTranslations('titans');

  const { snapshot, nowMs, pushToast } = usePolis();

  const initialCoord = useMemo(
    () => parseCoordParam(searchParams.get('coord')),
    [searchParams]
  );

  const [realm, setRealm] = useState<RealmType>(
    initialCoord?.realm ?? snapshot.realm
  );
  const [mapData, setMapData] = useState<MapApiResponse | null>(null);
  const [titanOverview, setTitanOverview] =
    useState<TitansOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(1.05);
  const [focusCoord, setFocusCoord] = useState<{ q: number; r: number } | null>(
    initialCoord
      ? { q: initialCoord.q, r: initialCoord.r }
      : { q: snapshot.q, r: snapshot.r }
  );
  const [selectedTile, setSelectedTile] = useState<HexTile | null>(null);
  const [hoveredTile, setHoveredTile] = useState<HexTile | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [territoryDetail, setTerritoryDetail] =
    useState<TerritoryDetailView | null>(null);
  const [territoryLoadedId, setTerritoryLoadedId] = useState<string | null>(
    null
  );
  const [filters, setFilters] = useState<MapLayerFilters>({
    islands: true,
    pois: true,
    polises: true,
    territories: true,
    expeditions: true,
  });

  // Oracle Watchtower Radar state
  const [oracleActive, setOracleActive] = useState(false);
  const [oracleLoading, setOracleLoading] = useState(false);
  const [oracleData, setOracleData] = useState<OracleScanResponse | null>(null);
  const [oracleError, setOracleError] = useState<string | null>(null);

  const [dispatchState, setDispatchState] = useState<{
    target: DispatchTargetInfo;
    mission: ExpeditionMissionType;
  } | null>(null);

  const fetchTitans = useCallback(async () => {
    try {
      const res = await fetch('/api/titans', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as TitansOverviewResponse;
      setTitanOverview(data);
    } catch {
      // Ignore transient network errors
    }
  }, []);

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

  const runOracleScan = useCallback(async (polisId: string) => {
    setOracleLoading(true);
    setOracleError(null);
    try {
      const res = await fetch(
        `/api/oracle/scan?polisId=${encodeURIComponent(polisId)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) {
        setOracleError(data.error || tMap('oracle.scanError'));
        setOracleData(null);
        return;
      }
      setOracleData(data as OracleScanResponse);
    } catch {
      setOracleError(tMap('oracle.scanError'));
      setOracleData(null);
    } finally {
      setOracleLoading(false);
    }
  }, [tMap]);

  useEffect(() => {
    let active = true;
    fetch('/api/titans', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as TitansOverviewResponse;
        if (active) setTitanOverview(data);
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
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

  // Re-scan if active polis changes while Oracle radar is enabled
  useEffect(() => {
    if (!oracleActive) return;
    let active = true;
    fetch(`/api/oracle/scan?polisId=${encodeURIComponent(snapshot.id)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setOracleError(data.error || tMap('oracle.scanError'));
          setOracleData(null);
          return;
        }
        setOracleError(null);
        setOracleData(data as OracleScanResponse);
      })
      .catch(() => {
        if (!active) return;
        setOracleError(tMap('oracle.scanError'));
        setOracleData(null);
      });
    return () => {
      active = false;
    };
  }, [oracleActive, snapshot.id, tMap]);

  const originGrid = useMemo(() => {
    if (!mapData) return null;
    return generateRealmGrid(mapData.mapSeed, snapshot.realm);
  }, [mapData, snapshot.realm]);

  const currentGrid = useMemo(() => {
    if (!mapData) return null;
    return generateRealmGrid(mapData.mapSeed, realm);
  }, [mapData, realm]);

  const originIslandId = useMemo(() => {
    if (!originGrid) return null;
    const found = originGrid.find(
      (t) => t.q === snapshot.q && t.r === snapshot.r
    );
    return found?.islandId ?? null;
  }, [originGrid, snapshot.q, snapshot.r]);

  const [drawerDismissedForCoord, setDrawerDismissedForCoord] = useState<
    string | null
  >(null);

  const deepLinkTile = useMemo(() => {
    const raw = searchParams.get('coord');
    if (!raw || !currentGrid) return null;
    const parsed = parseCoordParam(raw);
    if (!parsed || parsed.realm !== realm) return null;
    return (
      currentGrid.find((t) => t.q === parsed.q && t.r === parsed.r) ?? null
    );
  }, [currentGrid, realm, searchParams]);

  const effectiveSelectedTile = selectedTile ?? deepLinkTile;
  const effectiveDrawerOpen =
    drawerOpen ||
    (Boolean(deepLinkTile) &&
      drawerDismissedForCoord !== searchParams.get('coord'));

  const selectedPolis = useMemo(() => {
    if (!effectiveSelectedTile || !mapData) return null;
    return (
      mapData.polises.find(
        (p) =>
          p.q === effectiveSelectedTile.q && p.r === effectiveSelectedTile.r
      ) ?? null
    );
  }, [mapData, effectiveSelectedTile]);

  const selectedPoi = useMemo(() => {
    if (!effectiveSelectedTile || !mapData) return null;
    return (
      mapData.pois.find(
        (p) =>
          p.q === effectiveSelectedTile.q && p.r === effectiveSelectedTile.r
      ) ?? null
    );
  }, [mapData, effectiveSelectedTile]);

  const activeWorldTitan = useMemo(() => {
    const t = titanOverview?.currentTitan;
    if (t && (t.status === 'ACTIVE' || t.status === 'ANNOUNCED')) return t;
    return mapData?.titan ?? null;
  }, [mapData?.titan, titanOverview?.currentTitan]);

  const realmTitan = useMemo(() => {
    if (mapData?.titan) return mapData.titan;
    if (activeWorldTitan && activeWorldTitan.realm === realm) {
      return activeWorldTitan;
    }
    return null;
  }, [activeWorldTitan, mapData?.titan, realm]);

  const selectedTitan = useMemo(() => {
    if (!effectiveSelectedTile || !realmTitan) return null;
    if (
      realmTitan.q === effectiveSelectedTile.q &&
      realmTitan.r === effectiveSelectedTile.r
    ) {
      return realmTitan;
    }
    return null;
  }, [effectiveSelectedTile, realmTitan]);

  const selectedTerritory = useMemo(() => {
    if (!effectiveSelectedTile || !mapData?.territories) return null;
    return (
      mapData.territories.find(
        (t) =>
          t.q === effectiveSelectedTile.q && t.r === effectiveSelectedTile.r
      ) ?? null
    );
  }, [mapData, effectiveSelectedTile]);

  const activeTerritoryDetail =
    selectedTerritory && territoryDetail?.id === selectedTerritory.id
      ? territoryDetail
      : null;
  const territoryLoading =
    Boolean(selectedTerritory) &&
    territoryLoadedId !== selectedTerritory?.id;

  // Load full territory detail when a territory hex is selected
  useEffect(() => {
    if (!selectedTerritory) return;
    const targetId = selectedTerritory.id;
    let active = true;
    fetch(`/api/territories/${encodeURIComponent(targetId)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as TerritoryDetailView;
          if (active) setTerritoryDetail(data);
        }
        if (active) setTerritoryLoadedId(targetId);
      })
      .catch(() => {
        if (active) setTerritoryLoadedId(targetId);
      });
    return () => {
      active = false;
    };
  }, [selectedTerritory]);

  const selectedIsland = useMemo(() => {
    if (
      !effectiveSelectedTile ||
      !mapData ||
      effectiveSelectedTile.islandId === '00'
    )
      return null;
    return (
      mapData.islands.find((i) => i.id === effectiveSelectedTile.islandId) ??
      null
    );
  }, [mapData, effectiveSelectedTile]);

  const nearbyExpeditions = useMemo(() => {
    if (!effectiveSelectedTile || !mapData) return [];
    const targetKey = hexKey(effectiveSelectedTile.q, effectiveSelectedTile.r);
    return mapData.expeditions.filter((exp) =>
      exp.path.some((pt) => hexKey(pt.q, pt.r) === targetKey)
    );
  }, [mapData, effectiveSelectedTile]);

  const oracleOverlay: OracleOverlayData | null = useMemo(() => {
    if (!oracleActive || !oracleData || oracleData.realm !== realm) return null;
    return {
      q: oracleData.q,
      r: oracleData.r,
      range: oracleData.oracleRange,
      movements: oracleData.movements,
    };
  }, [oracleActive, oracleData, realm]);

  const selectedOracleMovements = useMemo(() => {
    if (!effectiveSelectedTile || !oracleOverlay) return [];
    const targetKey = hexKey(effectiveSelectedTile.q, effectiveSelectedTile.r);
    return oracleOverlay.movements.filter(
      (mov) =>
        hexKey(mov.currentHex.q, mov.currentHex.r) === targetKey ||
        hexKey(mov.targetHex.q, mov.targetHex.r) === targetKey
    );
  }, [oracleOverlay, effectiveSelectedTile]);

  const selectedColonizationTier: ColonizationTier = useMemo(() => {
    if (!effectiveSelectedTile) return 'same_island';
    if (realm !== snapshot.realm) return 'cross_realm';
    if (
      originIslandId !== null &&
      effectiveSelectedTile.islandId !== '00' &&
      effectiveSelectedTile.islandId === originIslandId
    ) {
      return 'same_island';
    }
    return 'cross_island';
  }, [originIslandId, realm, effectiveSelectedTile, snapshot.realm]);

  const activeDisplayTile = hoveredTile ?? effectiveSelectedTile;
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

  const handleToggleOracle = () => {
    if (oracleActive) {
      setOracleActive(false);
      return;
    }
    setOracleActive(true);
    setRealm(snapshot.realm);
    setFocusCoord({ q: snapshot.q, r: snapshot.r });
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

  const computeRouteFlags = (tile: HexTile, targetRealm: RealmType) => {
    const isCrossRealm = targetRealm !== snapshot.realm;
    const isSameIsland =
      !isCrossRealm &&
      originIslandId !== null &&
      tile.islandId !== '00' &&
      tile.islandId === originIslandId;
    return { isCrossRealm, isSameIsland };
  };

  const handleOpenDispatch = (
    mission: ExpeditionMissionType,
    poi: MapPoiView
  ) => {
    if (!effectiveSelectedTile) return;
    const { isCrossRealm, isSameIsland } = computeRouteFlags(
      effectiveSelectedTile,
      realm
    );
    setDispatchState({
      mission,
      target: {
        kind: 'poi',
        poiId: poi.id,
        poiType: poi.type,
        nameKey: poi.nameKey,
        tier: poi.tier,
        realm,
        islandId: effectiveSelectedTile.islandId,
        islandName: effectiveSelectedTile.islandName,
        q: poi.q,
        r: poi.r,
        terrain: effectiveSelectedTile.terrain,
        isSameIslandAsOrigin: isSameIsland,
        isCrossRealm,
      },
    });
  };

  const handleOpenDispatchPolis = (
    mission: ExpeditionMissionType,
    targetPolis: MapPolisView
  ) => {
    if (!effectiveSelectedTile) return;
    const { isCrossRealm, isSameIsland } = computeRouteFlags(
      effectiveSelectedTile,
      realm
    );
    setDispatchState({
      mission,
      target: {
        kind: 'polis',
        polisId: targetPolis.id,
        polisName: targetPolis.name,
        ownerUsername: targetPolis.ownerUsername ?? targetPolis.username,
        isOwnPolis: targetPolis.isOwn,
        era: targetPolis.era,
        newbieProtected: targetPolis.newbieProtected,
        realm,
        islandId: effectiveSelectedTile.islandId,
        islandName: effectiveSelectedTile.islandName,
        q: targetPolis.q,
        r: targetPolis.r,
        terrain: effectiveSelectedTile.terrain,
        isSameIslandAsOrigin: isSameIsland,
        isCrossRealm,
      },
    });
  };

  const handleOpenDispatchColonize = (
    targetTile: HexTile,
    tier: ColonizationTier
  ) => {
    const { isCrossRealm, isSameIsland } = computeRouteFlags(targetTile, realm);
    setDispatchState({
      mission: 'COLONIZE',
      target: {
        kind: 'empty_hex',
        colonizationTier: tier,
        colonizationSummary: mapData?.colonization ?? null,
        realm,
        islandId: targetTile.islandId,
        islandName: targetTile.islandName,
        q: targetTile.q,
        r: targetTile.r,
        terrain: targetTile.terrain,
        isSameIslandAsOrigin: isSameIsland,
        isCrossRealm,
      },
    });
  };

  const handleOpenDispatchTerritory = (
    mission: ExpeditionMissionType,
    territory: MapTerritoryView
  ) => {
    if (!effectiveSelectedTile) return;
    const { isCrossRealm, isSameIsland } = computeRouteFlags(
      effectiveSelectedTile,
      realm
    );
    setDispatchState({
      mission,
      target: {
        kind: 'territory',
        territoryId: territory.id,
        territoryType: territory.type,
        nameKey: territory.nameKey,
        realm,
        islandId: effectiveSelectedTile.islandId,
        islandName: effectiveSelectedTile.islandName,
        q: territory.q,
        r: territory.r,
        terrain: effectiveSelectedTile.terrain,
        isSameIslandAsOrigin: isSameIsland,
        isCrossRealm,
      },
    });
  };

  const handleOpenDispatchTitan = (titan: WorldTitanView) => {
    const tile =
      currentGrid?.find((t) => t.q === titan.q && t.r === titan.r) ?? null;
    const isCrossRealm = titan.realm !== snapshot.realm;
    const isSameIsland =
      !isCrossRealm &&
      originIslandId !== null &&
      tile !== null &&
      tile.islandId !== '00' &&
      tile.islandId === originIslandId;

    setDispatchState({
      mission: 'ATTACK_TITAN',
      target: {
        kind: 'titan',
        titanId: titan.id,
        titanKey: titan.titanKey,
        titanStatus: titan.status,
        realm: titan.realm,
        islandId: tile?.islandId ?? '00',
        islandName: tile?.islandName ?? null,
        q: titan.q,
        r: titan.r,
        terrain: tile?.terrain ?? 'MOUNTAIN',
        isSameIslandAsOrigin: isSameIsland,
        isCrossRealm,
      },
    });
  };

  const handleFocusTitan = (titan: WorldTitanView) => {
    setRealm(titan.realm);
    setFocusCoord({ q: titan.q, r: titan.r });
    if (titan.realm === realm && currentGrid) {
      const tile = currentGrid.find((t) => t.q === titan.q && t.r === titan.r);
      if (tile) {
        setSelectedTile(tile);
        setDrawerOpen(true);
      }
    }
  };

  const handleUpdateTerritoryDoctrine = async (
    territoryId: string,
    doctrine: DoctrineId
  ): Promise<boolean> => {
    try {
      const res = await fetch(
        `/api/territories/${encodeURIComponent(territoryId)}/doctrine`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ doctrine }),
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        pushToast(data.error || tMap('territoryDrawer.doctrineError'), 'warning');
        return false;
      }
      setTerritoryDetail((prev) =>
        prev && prev.id === territoryId
          ? { ...prev, defensiveDoctrine: doctrine }
          : prev
      );
      pushToast(tMap('territoryDrawer.doctrineSaved'), 'success');
      return true;
    } catch {
      pushToast(tMap('territoryDrawer.doctrineError'), 'warning');
      return false;
    }
  };

  const handleOpenDispatchIntercept = (movement: OracleMovementView) => {
    const targetRealm = movement.targetRealm;
    const tile =
      currentGrid?.find(
        (t) => t.q === movement.currentHex.q && t.r === movement.currentHex.r
      ) ?? null;
    const isCrossRealm = targetRealm !== snapshot.realm;

    setDispatchState({
      mission: 'INTERCEPT',
      target: {
        kind: 'expedition',
        expeditionId: movement.expeditionId,
        expeditionOwnerUsername: movement.ownerUsername,
        expeditionMissionType: movement.missionType,
        realm: targetRealm,
        islandId: tile?.islandId ?? '00',
        islandName: tile?.islandName ?? null,
        q: movement.currentHex.q,
        r: movement.currentHex.r,
        terrain: tile?.terrain ?? 'PLAINS',
        isSameIslandAsOrigin: false,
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
              variant={oracleActive ? 'primary' : 'secondary'}
              size="sm"
              onClick={handleToggleOracle}
              aria-pressed={oracleActive}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              <Radar className="w-3.5 h-3.5" />
              <span>{tMap('oracle.toggleCta')}</span>
            </Button>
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
              onClick={() => {
                void fetchMap(realm);
                void fetchTitans();
                if (oracleActive) void runOracleScan(snapshot.id);
              }}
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
                ['territories', tMap('filters.territories')],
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
            {mapData?.colonization && (
              <Badge
                tone={mapData.colonization.canColonizeMore ? 'pewter' : 'ochre'}
              >
                {tMap('colonization.capLabel', {
                  owned: mapData.colonization.ownedPolisCount,
                  cap: mapData.colonization.polisCap,
                })}
              </Badge>
            )}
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

      {/* World Titan Event Banner */}
      {activeWorldTitan && (activeWorldTitan.status === 'ACTIVE' || activeWorldTitan.status === 'ANNOUNCED') && (
        <Surface
          tier="gilded"
          elevation="surface"
          className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-[2px] border border-[var(--ds-terracotta)]/60 bg-[var(--ds-recessed)] flex items-center justify-center shrink-0 mt-0.5">
              <Flame className="w-4 h-4 text-[var(--ds-terracotta-soft)]" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="ds-eyebrow text-[var(--ds-terracotta-soft)]">
                  {tTitans('bannerEyebrow')}
                </span>
                <span className="ds-title text-base text-[var(--ds-ink)] truncate leading-none">
                  {tTitans.has(`${activeWorldTitan.titanKey}.name`)
                    ? tTitans(`${activeWorldTitan.titanKey}.name`)
                    : activeWorldTitan.titanKey}
                </span>
                <Badge
                  tone={activeWorldTitan.status === 'ACTIVE' ? 'terracotta' : 'ochre'}
                  dot
                >
                  {tTitans(`status.${activeWorldTitan.status}`)}
                </Badge>
                <span className="ds-num text-[11px] text-[var(--ds-ink-subtle)]">
                  {tRealms(activeWorldTitan.realm)} ({activeWorldTitan.q}, {activeWorldTitan.r})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-40 sm:w-56">
                  <Gauge
                    percent={(activeWorldTitan.currentHp / Math.max(1, activeWorldTitan.maxHp)) * 100}
                    tone={activeWorldTitan.status === 'ACTIVE' ? 'terracotta' : 'ochre'}
                    size="sm"
                  />
                </div>
                <span className="ds-num text-[11px] font-semibold text-[var(--ds-ink-muted)]">
                  {activeWorldTitan.currentHp.toLocaleString()} / {activeWorldTitan.maxHp.toLocaleString()}
                </span>
                <span className="ds-num text-[11px] text-[var(--ds-gold-bright)]">
                  {activeWorldTitan.status === 'ANNOUNCED'
                    ? tTitans('startsIn', {
                        time: fmtDuration(
                          Math.max(0, Math.round((new Date(activeWorldTitan.startsAt).getTime() - nowMs) / 1000))
                        ),
                      })
                    : tTitans('endsIn', {
                        time: fmtDuration(
                          Math.max(0, Math.round((new Date(activeWorldTitan.endsAt).getTime() - nowMs) / 1000))
                        ),
                      })}
                </span>
                {titanOverview && titanOverview.playerLeaderboard.length > 0 && (
                  <span className="ds-num text-[11px] text-[var(--ds-ink-subtle)] hidden md:inline">
                    #1 {titanOverview.playerLeaderboard[0].username} (
                    {tTitans('damageLabel', {
                      damage: titanOverview.playerLeaderboard[0].damage.toLocaleString(),
                    })}
                    )
                  </span>
                )}
              </div>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleFocusTitan(activeWorldTitan)}
            className="min-h-[44px] sm:min-h-[36px] shrink-0"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{tTitans('focusCta')}</span>
          </Button>
        </Surface>
      )}

      {/* Realm Hegemon Banner */}
      {mapData?.hegemon && (
        <Surface
          tier="gilded"
          elevation="surface"
          className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 text-xs">
            <Crown className="w-4 h-4 text-[var(--ds-gold-bright)] shrink-0" />
            <span className="text-[var(--ds-ink-muted)]">
              {tMap('hegemonBanner', {
                realm: tRealms(realm),
                tag: mapData.hegemon.tag,
                alliance: mapData.hegemon.name,
              })}
            </span>
          </div>
          <Badge tone="gold">{`[${mapData.hegemon.tag}]`}</Badge>
        </Surface>
      )}

      {/* Oracle Watchtower Radar Panel */}
      {oracleActive && (
        <Surface
          tier="gilded"
          elevation="surface"
          className="p-3 space-y-2.5 shrink-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Radar className="w-4 h-4 text-[var(--ds-lapis-soft)] shrink-0" />
              <span className="ds-eyebrow text-[var(--ds-gold-bright)]">
                {tMap('oracle.panelTitle')}
              </span>
              {oracleData && (
                <Badge tone={oracleData.oracleRange > 0 ? 'lapis' : 'pewter'}>
                  {tMap('oracle.rangeBadge', { range: oracleData.oracleRange })}
                </Badge>
              )}
              {oracleData && (
                <Badge
                  tone={oracleData.movements.length > 0 ? 'terracotta' : 'olive'}
                >
                  {tMap('oracle.detectedCount', {
                    count: oracleData.movements.length,
                  })}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                disabled={oracleLoading}
                onClick={() => void runOracleScan(snapshot.id)}
                className="min-h-[36px] border border-[var(--ds-border-frame)]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${oracleLoading ? 'animate-spin' : ''}`}
                />
                <span>{tMap('oracle.rescanCta')}</span>
              </Button>
              <button
                type="button"
                aria-label={tMap('oracle.closePanel')}
                onClick={() => setOracleActive(false)}
                className="ds-btn ds-btn-ghost min-h-[36px] min-w-[36px] p-0 border border-[var(--ds-border-frame)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {oracleError ? (
            <p className="text-xs text-[var(--ds-terracotta-soft)]">
              {oracleError}
            </p>
          ) : oracleLoading && !oracleData ? (
            <p className="text-xs text-[var(--ds-ink-subtle)]">
              {tMap('oracle.scanning')}
            </p>
          ) : oracleData && oracleData.oracleRange <= 0 ? (
            <p className="text-xs text-[var(--ds-ink-muted)]">
              {tMap('oracle.noRangeHint')}
            </p>
          ) : oracleData && oracleData.realm !== realm ? (
            <p className="text-xs text-[var(--ds-ochre-soft)]">
              {tMap('oracle.differentRealmNote', {
                realm: tRealms(oracleData.realm),
              })}
            </p>
          ) : oracleData && oracleData.movements.length === 0 ? (
            <p className="text-xs text-[var(--ds-ink-subtle)]">
              {tMap('oracle.clearSkies')}
            </p>
          ) : oracleData ? (
            <div className="flex items-stretch gap-2 overflow-x-auto pb-0.5">
              {oracleData.movements.map((mov) => {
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
                    className="min-w-[230px] max-w-[270px] shrink-0 p-2.5 rounded-[2px] border border-[var(--ds-border-frame)] bg-[var(--ds-recessed)] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ds-ink)] truncate">
                        {mov.ownerUsername ?? tMap('oracle.unknownFleet')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-[var(--ds-lapis-soft)] shrink-0">
                        {mov.isNaval ? (
                          <Anchor className="w-3 h-3" />
                        ) : (
                          <Footprints className="w-3 h-3 text-[var(--ds-gold-bright)]" />
                        )}
                        {tMil(`movements.status.${mov.status}`)}
                      </span>
                    </div>
                    <div className="ds-num text-[11px] text-[var(--ds-ink-subtle)] flex items-center justify-between gap-2">
                      <span className="truncate">
                        {tMil.has(`movements.missions.${mov.missionType}`)
                          ? tMil(`movements.missions.${mov.missionType}`)
                          : mov.missionType}
                      </span>
                      <span className="text-[var(--ds-gold-bright)] font-semibold shrink-0">
                        {tMap('oracle.etaShort', { time: fmtDuration(etaSec) })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setFocusCoord({
                            q: mov.currentHex.q,
                            r: mov.currentHex.r,
                          })
                        }
                        className="min-h-[36px] flex-1 border border-[var(--ds-border-frame)]"
                      >
                        {tMap('oracle.focusCta')}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenDispatchIntercept(mov)}
                        className="min-h-[36px] flex-1"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>{tMap('actions.intercept')}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </Surface>
      )}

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
            territories={mapData.territories ?? []}
            titan={realmTitan}
            islands={mapData.islands}
            expeditions={mapData.expeditions}
            oracleOverlay={oracleOverlay}
            filters={filters}
            selectedCoord={
              effectiveSelectedTile
                ? { q: effectiveSelectedTile.q, r: effectiveSelectedTile.r }
                : null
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
            <span className="w-2.5 h-2.5 rotate-45 bg-[var(--ds-lapis)] border border-[var(--ds-gold-bright)]" />
            <span>{tMap('legend.shrine')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[var(--ds-gold)] border border-[var(--ds-ink)]" />
            <span>{tMap('legend.bastion')}</span>
          </span>
          {realmTitan && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-[var(--ds-terracotta)] border border-[var(--ds-gold-bright)]" />
              <span>{tMap('legend.titan')}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rotate-45 bg-[var(--ds-gold-bright)]" />
            <span>{tMap('expeditionsLegend.land')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rotate-45 bg-[var(--ds-lapis-soft)]" />
            <span>{tMap('expeditionsLegend.naval')}</span>
          </span>
          {oracleOverlay && oracleOverlay.range > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border border-[var(--ds-gold-bright)] bg-[var(--ds-lapis)]/35" />
              <span>{tMap('oracle.legendRing')}</span>
            </span>
          )}
        </div>
      </Surface>

      {/* Contextual Hex Inspector Slide-Over Drawer */}
      <HexInspectorDrawer
        open={effectiveDrawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setDrawerDismissedForCoord(searchParams.get('coord'));
        }}
        tile={effectiveSelectedTile}
        realm={realm}
        originPolis={{
          id: snapshot.id,
          name: snapshot.name,
          realm: snapshot.realm,
          q: snapshot.q,
          r: snapshot.r,
        }}
        island={selectedIsland}
        polis={selectedPolis}
        poi={selectedPoi}
        territory={selectedTerritory}
        territoryDetail={activeTerritoryDetail}
        territoryLoading={territoryLoading}
        titan={selectedTitan}
        titanOverview={titanOverview}
        nearbyExpeditions={nearbyExpeditions}
        oracleMovements={selectedOracleMovements}
        colonizationSummary={mapData?.colonization ?? null}
        colonizationTier={selectedColonizationTier}
        nowMs={nowMs}
        onCenterHere={(coord) => setFocusCoord(coord)}
        onDispatch={handleOpenDispatch}
        onDispatchPolis={handleOpenDispatchPolis}
        onDispatchTerritory={handleOpenDispatchTerritory}
        onDispatchTitan={handleOpenDispatchTitan}
        onUpdateTerritoryDoctrine={handleUpdateTerritoryDoctrine}
        onDispatchColonize={handleOpenDispatchColonize}
        onDispatchIntercept={handleOpenDispatchIntercept}
      />

      {/* Dispatch Expedition Modal */}
      <DispatchExpeditionModal
        target={dispatchState?.target ?? null}
        initialMission={dispatchState?.mission ?? 'ATTACK_PVE'}
        open={Boolean(dispatchState)}
        onClose={() => setDispatchState(null)}
        onDispatched={() => {
          void fetchMap(realm);
          void fetchTitans();
          if (oracleActive) void runOracleScan(snapshot.id);
        }}
      />
    </div>
  );
}
