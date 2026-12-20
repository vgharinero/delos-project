import alea from 'alea';
import { createNoise2D } from 'simplex-noise';
import { collectModifiersForContext, evaluateModifiers } from './modifiers';
import {
  getRealmByCode,
  getRealmCode,
  POI_REGISTRY,
  REALM_REGISTRY,
  type MajorGodId,
  type PoiId,
  type RealmId,
} from './registries';

export const MAP_COLS = 24;
export const MAP_ROWS = 18;

export const OPEN_SEA_ISLAND_ID = '00';

export type TerrainType =
  | 'DEEP_SEA'
  | 'COASTAL_SEA'
  | 'BEACH'
  | 'PLAINS'
  | 'FOREST'
  | 'MOUNTAIN'
  | 'SACRED_GROVE';

export type HexTile = {
  col: number;
  row: number;
  q: number;
  r: number;
  terrain: TerrainType;
  elevation: number;
  moisture: number;
  buildable: boolean;
  islandId: string;
  islandName: string | null;
};

export type IslandCluster = {
  islandId: string;
  name: string;
  realm: RealmId;
  tiles: Array<{ q: number; r: number }>;
  size: number;
  centroid: { q: number; r: number };
};

export type CanonicalCoordinate = {
  realm: RealmId;
  realmCode: number;
  islandId: string;
  q: number;
  r: number;
};

const AXIAL_DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

const MYTHIC_ISLAND_NAMES: readonly string[] = [
  'Delos',
  'Naxos',
  'Paros',
  'Samos',
  'Chios',
  'Lesbos',
  'Rhodes',
  'Thera',
  'Milos',
  'Kos',
  'Patmos',
  'Ikaria',
  'Skyros',
  'Lemnos',
  'Thasos',
  'Aegina',
  'Hydra',
  'Ithaca',
  'Zakynthos',
  'Corfu',
  'Kefalonia',
  'Lefkada',
  'Kythira',
  'Sifnos',
  'Syros',
  'Tinos',
  'Andros',
  'Amorgos',
  'Mykonos',
  'Astypalaia',
  'Karpathos',
  'Samothrace',
  'Euboea',
  'Salamis',
  'Spetses',
  'Kea',
];

const ROMAN_SUFFIXES: readonly string[] = [
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
];

const CANONICAL_COORD_REGEX =
  /^\s*([1-6]):(\d{2,3}):\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)\s*$/;

export function isLandTerrain(terrain: TerrainType): boolean {
  return terrain !== 'DEEP_SEA' && terrain !== 'COASTAL_SEA';
}

export function offsetToAxial(col: number, row: number): { q: number; r: number } {
  const q = col - Math.floor((row - (row & 1)) / 2);
  const r = row;
  return { q, r };
}

export function axialToOffset(q: number, r: number): { col: number; row: number } {
  const col = q + Math.floor((r - (r & 1)) / 2);
  const row = r;
  return { col, row };
}

export function hexDistance(
  a: { q: number; r: number },
  b: { q: number; r: number }
): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

export function estimateTravelSeconds(
  distance: number,
  fleetSpeed: number,
  godId: MajorGodId,
  options?: { realm?: RealmId }
): number {
  if (distance <= 0) return 0;
  const speedResult = evaluateModifiers({
    target: 'fleet_speed',
    base: 1,
    modifiers: [
      ...collectModifiersForContext({
        majorGod: godId,
        realm: options?.realm,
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
  const baseSecondsPerHex = 180;
  return Math.max(
    5,
    Math.round((distance * baseSecondsPerHex) / speedResult.final)
  );
}

function formatIslandId(index: number): string {
  return String(index).padStart(2, '0');
}

function normalizeIslandId(islandId: string | number): string {
  if (typeof islandId === 'number') {
    return formatIslandId(Math.max(0, Math.floor(islandId)));
  }
  const trimmed = islandId.trim();
  if (/^\d+$/.test(trimmed)) {
    return trimmed.padStart(2, '0');
  }
  return OPEN_SEA_ISLAND_ID;
}

function buildShuffledIslandNames(seed: string, realm: RealmId): string[] {
  const rng = alea(`${seed}:${realm}:island-names`);
  const pool = [...MYTHIC_ISLAND_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

function pickIslandName(namesPool: string[], clusterIndex: number): string {
  const base = namesPool[clusterIndex % namesPool.length];
  const cycle = Math.floor(clusterIndex / namesPool.length);
  if (cycle === 0) return base;
  const suffix = ROMAN_SUFFIXES[cycle - 1] ?? String(cycle + 1);
  return `${base} ${suffix}`;
}

function assignIslandClusters(
  tiles: HexTile[],
  seed: string,
  realm: RealmId
): void {
  const tileByKey = new Map<string, HexTile>();
  for (const tile of tiles) {
    tileByKey.set(hexKey(tile.q, tile.r), tile);
  }

  const visited = new Set<string>();
  const namesPool = buildShuffledIslandNames(seed, realm);
  let islandIndex = 0;

  for (const startTile of tiles) {
    if (!isLandTerrain(startTile.terrain)) {
      startTile.islandId = OPEN_SEA_ISLAND_ID;
      startTile.islandName = null;
      continue;
    }

    const startKey = hexKey(startTile.q, startTile.r);
    if (visited.has(startKey)) continue;

    islandIndex += 1;
    const islandId = formatIslandId(islandIndex);
    const islandName = pickIslandName(namesPool, islandIndex - 1);

    const queue: HexTile[] = [startTile];
    visited.add(startKey);

    while (queue.length > 0) {
      const current = queue.shift()!;
      current.islandId = islandId;
      current.islandName = islandName;

      for (const [dq, dr] of AXIAL_DIRECTIONS) {
        const nq = current.q + dq;
        const nr = current.r + dr;
        const nKey = hexKey(nq, nr);
        if (visited.has(nKey)) continue;
        const neighbor = tileByKey.get(nKey);
        if (!neighbor || !isLandTerrain(neighbor.terrain)) continue;
        visited.add(nKey);
        queue.push(neighbor);
      }
    }
  }
}

export function extractRealmIslands(
  tiles: HexTile[],
  realm: RealmId
): IslandCluster[] {
  const grouped = new Map<
    string,
    { name: string; tiles: Array<{ q: number; r: number }> }
  >();

  for (const tile of tiles) {
    if (tile.islandId === OPEN_SEA_ISLAND_ID || !isLandTerrain(tile.terrain)) {
      continue;
    }
    const existing = grouped.get(tile.islandId);
    if (existing) {
      existing.tiles.push({ q: tile.q, r: tile.r });
    } else {
      grouped.set(tile.islandId, {
        name: tile.islandName ?? `Island ${tile.islandId}`,
        tiles: [{ q: tile.q, r: tile.r }],
      });
    }
  }

  return Array.from(grouped.entries())
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([islandId, data]) => {
      const sumQ = data.tiles.reduce((acc, t) => acc + t.q, 0);
      const sumR = data.tiles.reduce((acc, t) => acc + t.r, 0);
      return {
        islandId,
        name: data.name,
        realm,
        tiles: data.tiles,
        size: data.tiles.length,
        centroid: {
          q: Math.round(sumQ / data.tiles.length),
          r: Math.round(sumR / data.tiles.length),
        },
      };
    });
}

export function getRealmIslands(seed: string, realm: RealmId): IslandCluster[] {
  const grid = generateRealmGrid(seed, realm);
  return extractRealmIslands(grid, realm);
}

export function formatCanonicalCoord(input: {
  realm: RealmId | number;
  islandId: string | number;
  q: number;
  r: number;
}): string {
  const realmCode =
    typeof input.realm === 'number'
      ? input.realm
      : getRealmCode(input.realm);
  if (!Number.isInteger(realmCode) || realmCode < 1 || realmCode > 6) {
    throw new Error(`Invalid realm code: ${String(input.realm)}`);
  }
  const islandId = normalizeIslandId(input.islandId);
  return `${realmCode}:${islandId}:(${Math.trunc(input.q)},${Math.trunc(input.r)})`;
}

export function parseCanonicalCoord(raw: string): CanonicalCoordinate | null {
  const match = CANONICAL_COORD_REGEX.exec(raw);
  if (!match) return null;

  const realmCode = Number(match[1]);
  const realmDef = getRealmByCode(realmCode);
  if (!realmDef) return null;

  const islandId = match[2].padStart(2, '0');
  const q = Number(match[3]);
  const r = Number(match[4]);
  if (!Number.isSafeInteger(q) || !Number.isSafeInteger(r)) return null;

  return {
    realm: realmDef.id,
    realmCode: realmDef.code,
    islandId,
    q,
    r,
  };
}

export function isValidCanonicalCoord(raw: string): boolean {
  return parseCanonicalCoord(raw) !== null;
}

export function formatReadableCoord(
  input: {
    realm: RealmId | number;
    islandId: string | number;
    q: number;
    r: number;
  },
  islandLabel = 'Island'
): string {
  const realmDef =
    typeof input.realm === 'number'
      ? getRealmByCode(input.realm)
      : REALM_REGISTRY[input.realm];
  if (!realmDef) {
    throw new Error(`Invalid realm: ${String(input.realm)}`);
  }
  const islandId = normalizeIslandId(input.islandId);
  return `${realmDef.shortCode} · ${islandLabel} ${islandId} · (${Math.trunc(input.q)}, ${Math.trunc(input.r)})`;
}

type IslandCenter = { x: number; y: number; radius: number };

function buildIslandCenters(seed: string, realm: RealmId): IslandCenter[] {
  const rng = alea(`${seed}:${realm}:islands`);
  const centers: IslandCenter[] = [];
  const count = 8;

  for (let i = 0; i < count; i++) {
    // Spread islands across the viewport with safe ocean borders
    const x = 3 + rng() * (MAP_COLS - 6);
    const y = 2.5 + rng() * (MAP_ROWS - 5);
    const radius = 2.3 + rng() * 2.1;
    centers.push({ x, y, radius });
  }
  return centers;
}

export function generateRealmGrid(seed: string, realm: RealmId): HexTile[] {
  const elevationNoise = createNoise2D(alea(`${seed}:${realm}:elev`));
  const moistureNoise = createNoise2D(alea(`${seed}:${realm}:moist`));
  const islandCenters = buildIslandCenters(seed, realm);

  const tiles: HexTile[] = [];

  for (let row = 0; row < MAP_ROWS; row++) {
    for (let col = 0; col < MAP_COLS; col++) {
      const { q, r } = offsetToAxial(col, row);

      // Compute radial attraction to island cluster centers
      let islandBoost = 0;
      for (const center of islandCenters) {
        const dx = col - center.x;
        const dy = (row - center.y) * 1.15;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const falloff = Math.max(0, 1 - dist / center.radius);
        islandBoost = Math.max(islandBoost, falloff);
      }

      // Edge ocean falloff so archipelago feels bounded by open sea
      const edgeDist = Math.min(
        col,
        MAP_COLS - 1 - col,
        row,
        MAP_ROWS - 1 - row
      );
      const edgeMask = edgeDist === 0 ? 0 : edgeDist === 1 ? 0.55 : 1;

      const n1 = elevationNoise(col * 0.19, row * 0.19) * 0.5 + 0.5;
      const n2 = elevationNoise(col * 0.41 + 17, row * 0.41 - 11) * 0.5 + 0.5;
      const blendedNoise = n1 * 0.72 + n2 * 0.28;

      const elevation = (islandBoost * 0.68 + blendedNoise * 0.42) * edgeMask;
      const moisture =
        moistureNoise(col * 0.24 - 9, row * 0.24 + 13) * 0.5 + 0.5;

      let terrain: TerrainType;
      if (elevation < 0.34) {
        terrain = 'DEEP_SEA';
      } else if (elevation < 0.45) {
        terrain = 'COASTAL_SEA';
      } else if (elevation < 0.52) {
        terrain = 'BEACH';
      } else if (elevation < 0.72) {
        terrain = moisture > 0.6 ? 'FOREST' : 'PLAINS';
      } else if (elevation < 0.82) {
        terrain = moisture > 0.68 ? 'SACRED_GROVE' : 'MOUNTAIN';
      } else {
        terrain = 'MOUNTAIN';
      }

      const buildable =
        terrain === 'BEACH' ||
        terrain === 'PLAINS' ||
        terrain === 'FOREST' ||
        terrain === 'SACRED_GROVE';

      tiles.push({
        col,
        row,
        q,
        r,
        terrain,
        elevation,
        moisture,
        buildable,
        islandId: OPEN_SEA_ISLAND_ID,
        islandName: null,
      });
    }
  }

  assignIslandClusters(tiles, seed, realm);
  return tiles;
}

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function findSpawnHex(
  seed: string,
  realm: RealmId,
  occupiedKeys: Set<string>,
  preferenceSeed = ''
): { q: number; r: number } {
  const grid = generateRealmGrid(seed, realm);
  const candidates = grid.filter(
    (tile) => tile.buildable && !occupiedKeys.has(hexKey(tile.q, tile.r))
  );

  const pool =
    candidates.length > 0
      ? candidates
      : grid.filter((tile) => !occupiedKeys.has(hexKey(tile.q, tile.r)));

  const rng = alea(`${seed}:${realm}:spawn:${preferenceSeed}:${occupiedKeys.size}`);
  // Prefer pleasant coastal/plains tiles near archipelago heart
  const preferred = pool.filter(
    (t) =>
      (t.terrain === 'PLAINS' || t.terrain === 'BEACH') &&
      t.col >= 3 &&
      t.col <= MAP_COLS - 4 &&
      t.row >= 2 &&
      t.row <= MAP_ROWS - 3
  );
  const finalPool = preferred.length > 0 ? preferred : pool;
  const chosen = finalPool[Math.floor(rng() * finalPool.length)] ?? grid[0];
  return { q: chosen.q, r: chosen.r };
}

export type SeededPoi = {
  realm: RealmId;
  q: number;
  r: number;
  type: PoiId;
  nameKey: string;
  tier: number;
  power: number;
  rewardWood: number;
  rewardStone: number;
  rewardGrain: number;
  rewardGold: number;
  rewardAmbrosia: number;
};

const INITIAL_POI_TYPES: readonly PoiId[] = [
  'BARBARIAN_CAMP',
  'MONSTER_LAIR',
  'SACRED_SHRINE',
  'ANCIENT_RUINS',
];

export function generateInitialPois(
  seed: string,
  realm: RealmId,
  density: string
): SeededPoi[] {
  const grid = generateRealmGrid(seed, realm);
  const rng = alea(`${seed}:${realm}:pois`);
  const landTiles = grid.filter(
    (tile) => tile.buildable || tile.terrain === 'MOUNTAIN'
  );

  // Shuffle deterministically
  const shuffled = [...landTiles];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const targetCount =
    density === 'abundant' ? 14 : density === 'sparse' ? 6 : 10;
  const selected = shuffled.slice(0, Math.min(targetCount, shuffled.length));

  return selected.map((tile, idx) => {
    const type = INITIAL_POI_TYPES[idx % INITIAL_POI_TYPES.length];
    const poiDef = POI_REGISTRY[type];
    const tier = 1 + (idx % 3);
    const nameKey = poiDef.nameKeys[Math.floor(rng() * poiDef.nameKeys.length)];

    return {
      realm,
      q: tile.q,
      r: tile.r,
      type,
      nameKey,
      tier,
      power: tier * 120 + Math.floor(rng() * 60),
      rewardWood: poiDef.baseRewards.wood * tier,
      rewardStone: poiDef.baseRewards.stone * tier,
      rewardGrain: poiDef.baseRewards.grain * tier,
      rewardGold: poiDef.baseRewards.gold * tier,
      rewardAmbrosia: poiDef.baseRewards.ambrosia + (tier - 1) * 4,
    };
  });
}
