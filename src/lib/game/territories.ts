import alea from 'alea';
import type { ArmyComposition } from './military';
import {
  collectModifiersForContext,
  evaluateModifiers,
  type ModifierEntry,
} from './modifiers';
import {
  extractRealmIslands,
  generateRealmGrid,
  hexDistance,
  hexKey,
} from './map-generator';
import {
  POI_REGISTRY,
  REALM_IDS,
  type DevotionId,
  type RealmId,
} from './registries';

export type TerritoryType = 'SACRED_SHRINE' | 'REALM_BASTION';

export type TerritoryBonus = {
  faithProductionMul?: number;
  woodProductionMul?: number;
  stoneProductionMul?: number;
  grainProductionMul?: number;
  goldProductionMul?: number;
  expeditionAttackMul?: number;
  wallDefenseMul?: number;
  shrineDefenseBonus?: number;
  isHegemon?: boolean;
};

export type SeededTerritory = {
  id: string;
  realm: RealmId;
  q: number;
  r: number;
  type: TerritoryType;
  nameKey: string;
  bonus: TerritoryBonus;
  bonusJson: string;
};

export type OwnedTerritoryRecord = {
  id: string;
  realm: RealmId;
  type: TerritoryType;
  ownerUserId: string | null;
  ownerAllianceId: string | null;
  bonusJson: string;
};

const SHRINE_SECONDARY_BONUS_POOL: ReadonlyArray<Partial<TerritoryBonus>> = [
  { woodProductionMul: 1.08 },
  { stoneProductionMul: 1.08 },
  { grainProductionMul: 1.08 },
  { goldProductionMul: 1.08 },
];

const BASTION_BONUS: TerritoryBonus = {
  faithProductionMul: 1.25,
  woodProductionMul: 1.1,
  stoneProductionMul: 1.1,
  grainProductionMul: 1.1,
  goldProductionMul: 1.1,
  expeditionAttackMul: 1.05,
  wallDefenseMul: 1.1,
  isHegemon: true,
};

export function parseTerritoryBonus(raw: string): TerritoryBonus {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as TerritoryBonus;
  } catch {
    return {};
  }
}

export function deterministicTerritoryId(
  realm: RealmId,
  type: TerritoryType,
  index: number
): string {
  const prefix = type === 'REALM_BASTION' ? 'bastion' : 'shrine';
  return `${realm.toLowerCase()}-${prefix}-${index}`;
}

/**
 * Deterministically generates 3–4 SACRED_SHRINE + 1 REALM_BASTION per realm from mapSeed.
 * Does not mutate or depend on database state.
 */
export function generateRealmTerritories(
  mapSeed: string,
  realm: RealmId
): SeededTerritory[] {
  const grid = generateRealmGrid(mapSeed, realm);
  const islands = extractRealmIslands(grid, realm);
  const rng = alea(`${mapSeed}:${realm}:territories`);

  const landByKey = new Map(grid.map((t) => [hexKey(t.q, t.r), t]));
  const used = new Set<string>();
  const territories: SeededTerritory[] = [];

  // Place 1 REALM_BASTION near the largest island's heart (or map center fallback)
  const sortedIslands = [...islands].sort((a, b) => b.size - a.size);
  const bastionIsland = sortedIslands[0];
  let bastionHex: { q: number; r: number } | null = null;

  if (bastionIsland) {
    const buildableOnIsland = bastionIsland.tiles
      .map((pt) => landByKey.get(hexKey(pt.q, pt.r)))
      .filter((t): t is NonNullable<typeof t> => Boolean(t?.buildable))
      .sort(
        (a, b) =>
          hexDistance(a, bastionIsland.centroid) -
          hexDistance(b, bastionIsland.centroid)
      );
    bastionHex = buildableOnIsland[0]
      ? { q: buildableOnIsland[0].q, r: buildableOnIsland[0].r }
      : bastionIsland.tiles[0];
  } else {
    const fallback = grid.find((t) => t.buildable) ?? grid[0];
    bastionHex = { q: fallback.q, r: fallback.r };
  }

  used.add(hexKey(bastionHex.q, bastionHex.r));
  territories.push({
    id: deterministicTerritoryId(realm, 'REALM_BASTION', 1),
    realm,
    q: bastionHex.q,
    r: bastionHex.r,
    type: 'REALM_BASTION',
    nameKey: POI_REGISTRY.REALM_BASTION.nameKeys[0] ?? 'realm_bastion',
    bonus: { ...BASTION_BONUS },
    bonusJson: JSON.stringify(BASTION_BONUS),
  });

  // Always 3 or 4 SACRED_SHRINE per realm (canon: 3–5 per realm)
  const shrineCount = 3 + (rng() > 0.5 ? 1 : 0);
  const shrineNameKeys = POI_REGISTRY.SACRED_SHRINE.nameKeys;

  // Prefer spreading shrines across distinct islands first
  const candidateHexes: Array<{ q: number; r: number }> = [];
  for (const island of sortedIslands) {
    const islandTiles = island.tiles
      .map((pt) => landByKey.get(hexKey(pt.q, pt.r)))
      .filter(
        (t): t is NonNullable<typeof t> =>
          Boolean(t?.buildable) && !used.has(hexKey(t!.q, t!.r))
      );
    if (islandTiles.length === 0) continue;
    const picked = islandTiles[Math.floor(rng() * islandTiles.length)];
    candidateHexes.push({ q: picked.q, r: picked.r });
  }

  // Fallback fill from remaining buildable tiles across the realm
  const remainingBuildable = grid.filter(
    (t) =>
      t.buildable &&
      !used.has(hexKey(t.q, t.r)) &&
      !candidateHexes.some((c) => c.q === t.q && c.r === t.r)
  );
  const shuffledRemaining = [...remainingBuildable];
  for (let i = shuffledRemaining.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledRemaining[i], shuffledRemaining[j]] = [
      shuffledRemaining[j],
      shuffledRemaining[i],
    ];
  }
  for (const tile of shuffledRemaining) {
    if (candidateHexes.length >= shrineCount + 6) break;
    candidateHexes.push({ q: tile.q, r: tile.r });
  }

  let placed = 0;
  for (const pt of candidateHexes) {
    if (placed >= shrineCount) break;
    const key = hexKey(pt.q, pt.r);
    if (used.has(key)) continue;
    used.add(key);
    placed += 1;

    const secondary =
      SHRINE_SECONDARY_BONUS_POOL[
        Math.floor(rng() * SHRINE_SECONDARY_BONUS_POOL.length)
      ];
    const bonus: TerritoryBonus = {
      faithProductionMul: 1.15,
      shrineDefenseBonus: 0.08,
      ...secondary,
    };
    const nameKey =
      shrineNameKeys[(placed - 1 + Math.floor(rng() * shrineNameKeys.length)) % shrineNameKeys.length] ??
      'oracle_stone';

    territories.push({
      id: deterministicTerritoryId(realm, 'SACRED_SHRINE', placed),
      realm,
      q: pt.q,
      r: pt.r,
      type: 'SACRED_SHRINE',
      nameKey,
      bonus,
      bonusJson: JSON.stringify(bonus),
    });
  }

  return territories;
}

/**
 * Deterministic neutral NPC garrison for unowned territories.
 */
export function generateNeutralTerritoryGarrison(type: TerritoryType): ArmyComposition {
  if (type === 'REALM_BASTION') {
    return {
      HOPLITE: 45,
      ARCHER: 25,
      HIPPEIS: 15,
    };
  }
  return {
    HOPLITE: 16,
    ARCHER: 8,
  };
}

/**
 * Evaluates devotion-scaled shrine faith multiplier via the modifier pipeline.
 */
export function computeShrineFaithAttunement(
  devotionLevels?: Partial<Record<DevotionId, number>>
): number {
  if (!devotionLevels) return 1;
  const mods = collectModifiersForContext({ devotionLevels });
  return evaluateModifiers({
    target: 'shrine_faith_bonus',
    base: 1,
    modifiers: mods,
    clamp: { min: 1 },
  }).final;
}

/**
 * Evaluates devotion-scaled shrine defense multiplier via the modifier pipeline.
 */
export function computeShrineDefenseMultiplier(
  devotionLevels?: Partial<Record<DevotionId, number>>
): number {
  if (!devotionLevels) return 1;
  const mods = collectModifiersForContext({ devotionLevels });
  return evaluateModifiers({
    target: 'shrine_defense',
    base: 1,
    modifiers: mods,
    clamp: { min: 1 },
  }).final;
}

/**
 * Converts owned/alliance territories into ModifierEntry[] for the unified modifier pipeline.
 * Uses 'shrine' source for SACRED_SHRINE and 'bastion' source for REALM_BASTION.
 */
export function computeTerritoryModifiers(
  territories: OwnedTerritoryRecord[],
  options?: {
    devotionLevels?: Partial<Record<DevotionId, number>>;
  }
): ModifierEntry[] {
  if (!territories || territories.length === 0) return [];

  const shrineFaithScale = computeShrineFaithAttunement(options?.devotionLevels);
  const shrineDefenseScale = computeShrineDefenseMultiplier(options?.devotionLevels);
  const entries: ModifierEntry[] = [];

  for (const territory of territories) {
    const bonus = parseTerritoryBonus(territory.bonusJson);
    const source = territory.type === 'REALM_BASTION' ? 'bastion' : 'shrine';

    if (bonus.faithProductionMul && bonus.faithProductionMul > 1) {
      const extra = bonus.faithProductionMul - 1;
      const scaledExtra =
        territory.type === 'SACRED_SHRINE' ? extra * shrineFaithScale : extra;
      entries.push({
        source,
        sourceId: territory.id,
        target: 'faith_production',
        operation: 'mul',
        value: Math.round((1 + scaledExtra) * 10000) / 10000,
      });
    }

    if (bonus.woodProductionMul && bonus.woodProductionMul !== 1) {
      entries.push({
        source,
        sourceId: territory.id,
        target: 'wood_production',
        operation: 'mul',
        value: bonus.woodProductionMul,
      });
    }
    if (bonus.stoneProductionMul && bonus.stoneProductionMul !== 1) {
      entries.push({
        source,
        sourceId: territory.id,
        target: 'stone_production',
        operation: 'mul',
        value: bonus.stoneProductionMul,
      });
    }
    if (bonus.grainProductionMul && bonus.grainProductionMul !== 1) {
      entries.push({
        source,
        sourceId: territory.id,
        target: 'grain_production',
        operation: 'mul',
        value: bonus.grainProductionMul,
      });
    }
    if (bonus.goldProductionMul && bonus.goldProductionMul !== 1) {
      entries.push({
        source,
        sourceId: territory.id,
        target: 'gold_production',
        operation: 'mul',
        value: bonus.goldProductionMul,
      });
    }
    if (bonus.expeditionAttackMul && bonus.expeditionAttackMul !== 1) {
      entries.push({
        source,
        sourceId: territory.id,
        target: 'expedition_attack',
        operation: 'mul',
        value: bonus.expeditionAttackMul,
      });
    }
    if (bonus.wallDefenseMul && bonus.wallDefenseMul !== 1) {
      entries.push({
        source,
        sourceId: territory.id,
        target: 'wall_defense',
        operation: 'mul',
        value: bonus.wallDefenseMul,
      });
    }
    if (bonus.shrineDefenseBonus && bonus.shrineDefenseBonus > 0) {
      entries.push({
        source,
        sourceId: territory.id,
        target: 'shrine_defense',
        operation: 'mul',
        value:
          Math.round((1 + bonus.shrineDefenseBonus * shrineDefenseScale) * 10000) /
          10000,
      });
    }
  }

  return entries;
}

/**
 * Determines whether a given territory grants passive bonuses to a specific user/alliance.
 * - SACRED_SHRINE: direct owner OR any member of owning alliance.
 * - REALM_BASTION: owning alliance (or direct owner if unallied).
 */
export function doesTerritoryBenefitUser(
  territory: Pick<OwnedTerritoryRecord, 'ownerUserId' | 'ownerAllianceId'>,
  userId: string,
  userAllianceId: string | null
): boolean {
  if (territory.ownerAllianceId && userAllianceId && territory.ownerAllianceId === userAllianceId) {
    return true;
  }
  if (territory.ownerUserId && territory.ownerUserId === userId) {
    return true;
  }
  return false;
}

/**
 * Returns the Realm Hegemon allianceId (holder of the realm's REALM_BASTION) for a single realm.
 */
export function getRealmHegemonAllianceId(
  realm: RealmId,
  territories: Array<{
    realm: RealmId;
    type: TerritoryType;
    ownerAllianceId: string | null;
  }>
): string | null {
  const bastion = territories.find(
    (t) => t.realm === realm && t.type === 'REALM_BASTION'
  );
  return bastion?.ownerAllianceId ?? null;
}

/**
 * Returns a map of every realm -> Hegemon allianceId (or null if neutral / unallied holder).
 */
export function getRealmHegemons(
  territories: Array<{
    realm: RealmId;
    type: TerritoryType;
    ownerAllianceId: string | null;
  }>
): Record<RealmId, string | null> {
  const result = {} as Record<RealmId, string | null>;
  for (const realm of REALM_IDS) {
    result[realm] = getRealmHegemonAllianceId(realm, territories);
  }
  return result;
}
