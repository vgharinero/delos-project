import { OPEN_SEA_ISLAND_ID, type HexTile } from './map-generator';
import { computeFleetCapacity, type ArmyComposition } from './military';
import {
  collectModifiersForContext,
  evaluateModifiers,
} from './modifiers';
import type { DevotionLevelMap, TechLevelMap } from './progression';
import type {
  CoreResourceKey,
  EraNumber,
  MajorGodId,
  MinorGodId,
  RealmId,
} from './registries';

export const COLONIZATION_FOUNDING_COST: Record<CoreResourceKey, number> = {
  wood: 400,
  stone: 300,
  grain: 350,
  gold: 200,
};

export type ColonizationTier = 'same_island' | 'cross_island' | 'cross_realm';

export type ColonizationErrorCode =
  | 'POLIS_CAP_REACHED'
  | 'INVALID_TILE'
  | 'HEX_OCCUPIED'
  | 'INSUFFICIENT_RESOURCES'
  | 'EMPTY_ARMY'
  | 'COLONY_SHIP_REQUIRED'
  | 'REALM_CROSSING_LOCKED'
  | 'LAND_UNIT_REQUIRED';

export type ColonizationValidationResult =
  | {
      ok: true;
      tier: ColonizationTier;
      requiresColonyShip: boolean;
      foundingCost: Record<CoreResourceKey, number>;
      polisCap: number;
    }
  | {
      ok: false;
      errorCode: ColonizationErrorCode;
      errorMessage: string;
      polisCap: number;
    };

export function computePolisCap(params: {
  basePolisCap: number;
  maxPolisCap: number;
  techLevels: TechLevelMap;
  majorGod?: MajorGodId;
  minorGods?: MinorGodId[];
  realm?: RealmId;
  era?: EraNumber;
}): number {
  const base = Math.max(1, Math.floor(params.basePolisCap));
  const max = Math.max(base, Math.floor(params.maxPolisCap));
  const evalResult = evaluateModifiers({
    target: 'polis_cap',
    base,
    modifiers: collectModifiersForContext({
      majorGod: params.majorGod,
      minorGods: params.minorGods,
      realm: params.realm,
      era: params.era,
      techLevels: params.techLevels,
    }),
    clamp: { min: 1, max },
  });
  return Math.floor(evalResult.final);
}

export function validateColonization(params: {
  basePolisCap: number;
  maxPolisCap: number;
  ownedPolisCount: number;
  originRealm: RealmId;
  originTile: Pick<HexTile, 'islandId'>;
  targetRealm: RealmId;
  targetTile: Pick<HexTile, 'buildable' | 'islandId'> | null | undefined;
  isOccupied: boolean;
  units: ArmyComposition;
  resources: Record<CoreResourceKey, number>;
  techLevels: TechLevelMap;
  devotionLevels: DevotionLevelMap;
  isNavalPath: boolean;
  majorGod?: MajorGodId;
  minorGods?: MinorGodId[];
  era?: EraNumber;
}): ColonizationValidationResult {
  const polisCap = computePolisCap({
    basePolisCap: params.basePolisCap,
    maxPolisCap: params.maxPolisCap,
    techLevels: params.techLevels,
    majorGod: params.majorGod,
    minorGods: params.minorGods,
    realm: params.originRealm,
    era: params.era,
  });

  if (params.ownedPolisCount >= polisCap) {
    return {
      ok: false,
      errorCode: 'POLIS_CAP_REACHED',
      errorMessage: `Polis cap reached (${params.ownedPolisCount}/${polisCap})`,
      polisCap,
    };
  }

  if (!params.targetTile || !params.targetTile.buildable) {
    return {
      ok: false,
      errorCode: 'INVALID_TILE',
      errorMessage: 'Target hex is not buildable terrain',
      polisCap,
    };
  }

  if (params.isOccupied) {
    return {
      ok: false,
      errorCode: 'HEX_OCCUPIED',
      errorMessage: 'Target hex is already occupied by a polis or POI',
      polisCap,
    };
  }

  const capacity = computeFleetCapacity(params.units);
  if (capacity.totalUnits <= 0) {
    return {
      ok: false,
      errorCode: 'EMPTY_ARMY',
      errorMessage: 'Colonization expedition must include at least one unit',
      polisCap,
    };
  }

  const isCrossRealm = params.originRealm !== params.targetRealm;
  const sameIsland =
    !isCrossRealm &&
    params.originTile.islandId !== OPEN_SEA_ISLAND_ID &&
    params.originTile.islandId === params.targetTile.islandId;

  let tier: ColonizationTier = 'same_island';
  let requiresColonyShip = false;

  if (isCrossRealm) {
    tier = 'cross_realm';
    requiresColonyShip = true;
    if ((params.devotionLevels.REALM_CROSSING_RITE ?? 0) < 1) {
      return {
        ok: false,
        errorCode: 'REALM_CROSSING_LOCKED',
        errorMessage: 'Cross-realm colonization requires the Realm Crossing Rite devotion',
        polisCap,
      };
    }
    if (capacity.colonyShipCount < 1) {
      return {
        ok: false,
        errorCode: 'COLONY_SHIP_REQUIRED',
        errorMessage: 'Cross-realm colonization requires at least one COLONY_SHIP',
        polisCap,
      };
    }
  } else if (!sameIsland || params.isNavalPath) {
    tier = 'cross_island';
    requiresColonyShip = true;
    if (capacity.colonyShipCount < 1) {
      return {
        ok: false,
        errorCode: 'COLONY_SHIP_REQUIRED',
        errorMessage: 'Cross-island colonization requires at least one COLONY_SHIP',
        polisCap,
      };
    }
  } else if (capacity.landUnitCount < 1) {
    return {
      ok: false,
      errorCode: 'LAND_UNIT_REQUIRED',
      errorMessage: 'Same-island colonization requires at least one land unit',
      polisCap,
    };
  }

  const cost = COLONIZATION_FOUNDING_COST;
  if (
    params.resources.wood < cost.wood ||
    params.resources.stone < cost.stone ||
    params.resources.grain < cost.grain ||
    params.resources.gold < cost.gold
  ) {
    return {
      ok: false,
      errorCode: 'INSUFFICIENT_RESOURCES',
      errorMessage: 'Insufficient resources to found a new polis',
      polisCap,
    };
  }

  return {
    ok: true,
    tier,
    requiresColonyShip,
    foundingCost: { ...cost },
    polisCap,
  };
}
