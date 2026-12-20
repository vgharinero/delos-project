import {
  generateRealmGrid,
  hexDistance,
  hexKey,
  isLandTerrain,
  OPEN_SEA_ISLAND_ID,
  type HexTile,
  type TerrainType,
} from './map-generator';
import { computeFleetCapacity, type ArmyComposition } from './military';
import { collectModifiersForContext, evaluateModifiers } from './modifiers';
import {
  UNIT_REGISTRY,
  type DevotionId,
  type DivinePowerId,
  type EraNumber,
  type MajorGodId,
  type MinorGodId,
  type RealmId,
  type TechId,
  type UnitId,
} from './registries';

export type AxialPoint = { q: number; r: number };

export const INTER_REALM_DISTANCE_BONUS = 12;

const AXIAL_DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

export type PathfindingResult =
  | {
      ok: true;
      path: AxialPoint[];
      distance: number;
      isNaval: boolean;
      crossedSea: boolean;
      originIslandId: string;
      targetIslandId: string;
      originTerrain: TerrainType;
      targetTerrain: TerrainType;
    }
  | {
      ok: false;
      reason:
        | 'ORIGIN_NOT_FOUND'
        | 'TARGET_NOT_FOUND'
        | 'NAVAL_TRANSPORT_REQUIRED'
        | 'NO_PATH_FOUND';
      originIslandId?: string;
      targetIslandId?: string;
    };

function stepCost(tile: HexTile, preferSea: boolean): number {
  if (isLandTerrain(tile.terrain)) {
    if (tile.terrain === 'MOUNTAIN') return preferSea ? 3 : 1.5;
    if (tile.terrain === 'FOREST') return preferSea ? 2.5 : 1.15;
    return preferSea ? 2.2 : 1;
  }
  return preferSea ? 1 : 100;
}

export function findHexPath(
  grid: HexTile[],
  origin: AxialPoint,
  target: AxialPoint,
  options?: {
    hasShips?: boolean;
    forceNaval?: boolean;
  }
): PathfindingResult {
  const tileByKey = new Map<string, HexTile>();
  for (const tile of grid) {
    tileByKey.set(hexKey(tile.q, tile.r), tile);
  }

  const originKey = hexKey(origin.q, origin.r);
  const targetKey = hexKey(target.q, target.r);

  const originTile = tileByKey.get(originKey);
  if (!originTile) {
    return { ok: false, reason: 'ORIGIN_NOT_FOUND' };
  }
  const targetTile = tileByKey.get(targetKey);
  if (!targetTile) {
    return { ok: false, reason: 'TARGET_NOT_FOUND' };
  }

  const sameLandIsland =
    originTile.islandId !== OPEN_SEA_ISLAND_ID &&
    originTile.islandId === targetTile.islandId &&
    isLandTerrain(originTile.terrain) &&
    isLandTerrain(targetTile.terrain);

  const needsSea = !sameLandIsland || Boolean(options?.forceNaval);
  const hasShips = Boolean(options?.hasShips);

  if (needsSea && !hasShips) {
    return {
      ok: false,
      reason: 'NAVAL_TRANSPORT_REQUIRED',
      originIslandId: originTile.islandId,
      targetIslandId: targetTile.islandId,
    };
  }

  if (originKey === targetKey) {
    return {
      ok: true,
      path: [{ q: origin.q, r: origin.r }],
      distance: 0,
      isNaval: Boolean(options?.forceNaval),
      crossedSea: false,
      originIslandId: originTile.islandId,
      targetIslandId: targetTile.islandId,
      originTerrain: originTile.terrain,
      targetTerrain: targetTile.terrain,
    };
  }

  // Deterministic A* search with canonical tie-breaking
  type OpenNode = {
    key: string;
    q: number;
    r: number;
    g: number;
    f: number;
  };

  const open: OpenNode[] = [
    {
      key: originKey,
      q: origin.q,
      r: origin.r,
      g: 0,
      f: hexDistance(origin, target),
    },
  ];
  const gScore = new Map<string, number>([[originKey, 0]]);
  const cameFrom = new Map<string, string>();
  const closed = new Set<string>();

  const allowSea = needsSea;

  while (open.length > 0) {
    open.sort((a, b) => {
      if (a.f !== b.f) return a.f - b.f;
      if (a.g !== b.g) return a.g - b.g;
      if (a.q !== b.q) return a.q - b.q;
      return a.r - b.r;
    });

    const current = open.shift()!;
    if (closed.has(current.key)) continue;

    if (current.key === targetKey) {
      const path: AxialPoint[] = [];
      let trace: string | undefined = targetKey;
      while (trace) {
        const t = tileByKey.get(trace)!;
        path.push({ q: t.q, r: t.r });
        trace = cameFrom.get(trace);
      }
      path.reverse();

      const crossedSea = path.some((pt) => {
        const t = tileByKey.get(hexKey(pt.q, pt.r));
        return t ? !isLandTerrain(t.terrain) : false;
      });

      return {
        ok: true,
        path,
        distance: Math.max(0, path.length - 1),
        isNaval: crossedSea || !sameLandIsland || Boolean(options?.forceNaval),
        crossedSea,
        originIslandId: originTile.islandId,
        targetIslandId: targetTile.islandId,
        originTerrain: originTile.terrain,
        targetTerrain: targetTile.terrain,
      };
    }

    closed.add(current.key);

    for (const [dq, dr] of AXIAL_DIRECTIONS) {
      const nq = current.q + dq;
      const nr = current.r + dr;
      const nKey = hexKey(nq, nr);
      if (closed.has(nKey)) continue;

      const neighbor = tileByKey.get(nKey);
      if (!neighbor) continue;

      if (!allowSea && !isLandTerrain(neighbor.terrain)) {
        continue;
      }

      const tentativeG = current.g + stepCost(neighbor, allowSea);
      const prevG = gScore.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nKey, current.key);
        gScore.set(nKey, tentativeG);
        open.push({
          key: nKey,
          q: nq,
          r: nr,
          g: tentativeG,
          f: tentativeG + hexDistance({ q: nq, r: nr }, target),
        });
      }
    }
  }

  return {
    ok: false,
    reason: 'NO_PATH_FOUND',
    originIslandId: originTile.islandId,
    targetIslandId: targetTile.islandId,
  };
}

export function findSeaExitPath(
  grid: HexTile[],
  origin: AxialPoint
): PathfindingResult {
  const deepSeaTiles = grid
    .filter((t) => t.terrain === 'DEEP_SEA')
    .sort((a, b) => {
      const da = hexDistance(origin, a);
      const db = hexDistance(origin, b);
      if (da !== db) return da - db;
      if (a.q !== b.q) return a.q - b.q;
      return a.r - b.r;
    });

  const target = deepSeaTiles[0] ?? grid[0];
  return findHexPath(grid, origin, { q: target.q, r: target.r }, {
    hasShips: true,
    forceNaval: true,
  });
}

export function computeTravelGrainCost(
  units: ArmyComposition,
  distance: number
): number {
  if (distance <= 0) return 0;
  let total = 0;
  let hasUnits = false;
  for (const [rawId, rawCount] of Object.entries(units)) {
    const qty = Math.max(0, Math.floor(rawCount ?? 0));
    if (qty <= 0) continue;
    const def = UNIT_REGISTRY[rawId as UnitId];
    if (!def) continue;
    hasUnits = true;
    total += def.travelGrainPerHex * qty * distance;
  }
  if (!hasUnits) return 0;
  return Math.max(1, Math.ceil(total));
}

export type TransitPlan =
  | {
      ok: true;
      path: AxialPoint[];
      distance: number;
      isNaval: boolean;
      crossedSea: boolean;
      isCrossRealm: boolean;
      originIslandId: string;
      targetIslandId: string;
      targetTerrain: TerrainType;
      slowestSpeed: number;
      durationSeconds: number;
      grainCost: number;
    }
  | {
      ok: false;
      reason:
        | 'ORIGIN_NOT_FOUND'
        | 'TARGET_NOT_FOUND'
        | 'NAVAL_TRANSPORT_REQUIRED'
        | 'NO_PATH_FOUND';
    };

export function computeTransitPlan(params: {
  seed: string;
  originRealm: RealmId;
  targetRealm: RealmId;
  origin: AxialPoint;
  target: AxialPoint;
  fleetUnits: ArmyComposition;
  fleetSpeed: number;
  godId: MajorGodId;
  minorGods?: MinorGodId[];
  era?: EraNumber;
  techLevels?: Partial<Record<TechId, number>>;
  devotionLevels?: Partial<Record<DevotionId, number>>;
  activeDivinePowers?: DivinePowerId[];
}): TransitPlan {
  const {
    seed,
    originRealm,
    targetRealm,
    origin,
    target,
    fleetUnits,
    fleetSpeed,
    godId,
    minorGods,
    era,
    techLevels,
    devotionLevels,
    activeDivinePowers,
  } = params;

  const isCrossRealm = originRealm !== targetRealm;
  const capacity = computeFleetCapacity(fleetUnits);
  const hasShips = capacity.hasAnyNavalUnit;

  const originGrid = generateRealmGrid(seed, originRealm);

  let route: PathfindingResult;
  let totalDistance: number;
  let targetTerrain: TerrainType;
  let targetIslandId: string;

  if (isCrossRealm) {
    if (!hasShips) {
      return { ok: false, reason: 'NAVAL_TRANSPORT_REQUIRED' };
    }
    const targetGrid = generateRealmGrid(seed, targetRealm);
    const targetTile = targetGrid.find(
      (t) => t.q === target.q && t.r === target.r
    );
    if (!targetTile) {
      return { ok: false, reason: 'TARGET_NOT_FOUND' };
    }
    route = findSeaExitPath(originGrid, origin);
    if (!route.ok) return { ok: false, reason: route.reason };
    totalDistance = route.distance + INTER_REALM_DISTANCE_BONUS;
    targetTerrain = targetTile.terrain;
    targetIslandId = targetTile.islandId;
  } else {
    route = findHexPath(originGrid, origin, target, { hasShips });
    if (!route.ok) return { ok: false, reason: route.reason };
    totalDistance = route.distance;
    targetTerrain = route.targetTerrain;
    targetIslandId = route.targetIslandId;
  }

  const speedEval = evaluateModifiers({
    target: 'fleet_speed',
    base: Math.max(0.25, capacity.slowestSpeed),
    modifiers: [
      ...collectModifiersForContext({
        majorGod: godId,
        minorGods,
        realm: originRealm,
        era,
        techLevels,
        devotionLevels,
        activeDivinePowers,
      }),
      {
        source: 'server_config',
        sourceId: 'server_fleet_speed',
        target: 'fleet_speed',
        operation: 'mul',
        value: Math.max(0.1, fleetSpeed),
      },
    ],
    clamp: { min: 0.1 },
  });

  const baseSecondsPerHex = route.isNaval ? 180 : 120;
  const durationSeconds =
    totalDistance <= 0
      ? 0
      : Math.max(5, Math.round((totalDistance * baseSecondsPerHex) / speedEval.final));

  const grainCost = computeTravelGrainCost(fleetUnits, totalDistance);

  return {
    ok: true,
    path: route.path,
    distance: totalDistance,
    isNaval: isCrossRealm ? true : route.isNaval,
    crossedSea: isCrossRealm ? true : route.crossedSea,
    isCrossRealm,
    originIslandId: route.originIslandId,
    targetIslandId,
    targetTerrain,
    slowestSpeed: capacity.slowestSpeed,
    durationSeconds,
    grainCost,
  };
}
