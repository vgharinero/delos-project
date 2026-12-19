import type { BuildingType, GodType } from '@/db/schema';
import {
  BASE_FAITH_CAPACITY,
  BASE_STORAGE_CAPACITY,
  BUILDINGS,
  GODS,
  type CoreResourceKey,
  type ResourceKey,
} from './constants';

export type BuildingLevelMap = Partial<Record<BuildingType, number>>;

export type ServerSpeedConfig = {
  resourceSpeed: number;
  buildSpeed: number;
  fleetSpeed: number;
};

export type PolisConstraintsSummary = {
  workers: {
    used: number;
    max: number;
    efficiency: number;
  };
  joy: {
    current: number;
    max: number;
    multiplier: number;
  };
  faith: {
    current: number;
    max: number;
    ratePerHour: number;
  };
};

export type PolisEconomy = {
  ratesPerHour: Record<ResourceKey, number>;
  baseRatesPerHour: Record<ResourceKey, number>;
  storageCapacity: Record<ResourceKey, number>;
  constraints: PolisConstraintsSummary;
};

export type ResourcePoolState = {
  wood: number;
  woodFraction: number;
  stone: number;
  stoneFraction: number;
  grain: number;
  grainFraction: number;
  gold: number;
  goldFraction: number;
  faith: number;
  faithFraction: number;
};

export function getBuildingLevel(
  levels: BuildingLevelMap,
  type: BuildingType
): number {
  return levels[type] ?? 0;
}

export function getUpgradeCost(
  type: BuildingType,
  targetLevel: number
): Record<CoreResourceKey, number> {
  const def = BUILDINGS[type];
  const exponent = Math.max(0, targetLevel - 1);
  return {
    wood: Math.floor(def.baseCost.wood * Math.pow(def.costFactor, exponent)),
    stone: Math.floor(def.baseCost.stone * Math.pow(def.costFactor, exponent)),
    grain: Math.floor(def.baseCost.grain * Math.pow(def.costFactor, exponent)),
    gold: Math.floor(def.baseCost.gold * Math.pow(def.costFactor, exponent)),
  };
}

export function getUpgradeDurationSeconds(
  type: BuildingType,
  targetLevel: number,
  godId: GodType,
  buildSpeed: number,
  agoraLevel = 1
): number {
  const def = BUILDINGS[type];
  const god = GODS[godId];
  const exponent = Math.max(0, targetLevel - 1);
  const rawSeconds = def.baseTimeSeconds * Math.pow(def.timeFactor, exponent);
  // Higher Agora level provides a modest civic build-speed reduction (up to 35%)
  const agoraFactor = Math.max(0.65, 1 - Math.max(0, agoraLevel - 1) * 0.025);
  const speed = Math.max(0.1, buildSpeed);
  const adjusted = (rawSeconds * god.buildTimeMultiplier * agoraFactor) / speed;
  return Math.max(3, Math.round(adjusted));
}

export function canMeetPrerequisites(
  type: BuildingType,
  levels: BuildingLevelMap
): boolean {
  const req = BUILDINGS[type].prerequisite;
  if (!req) return true;
  return getBuildingLevel(levels, req.type) >= req.level;
}

export function computePolisEconomy(
  levels: BuildingLevelMap,
  godId: GodType,
  serverSpeed: Pick<ServerSpeedConfig, 'resourceSpeed'>,
  currentFaithAmount = 0
): PolisEconomy {
  const god = GODS[godId];
  const agoraLevel = getBuildingLevel(levels, 'AGORA');
  const grainLevel = getBuildingLevel(levels, 'GRAIN_FARM');
  const templeLevel = getBuildingLevel(levels, 'TEMPLE');
  const amphitheaterLevel = getBuildingLevel(levels, 'AMPHITHEATER');
  const warehouseLevel = getBuildingLevel(levels, 'WAREHOUSE');

  // Workers available scales with Agora and Grain Farm, plus patron god blessing
  const maxWorkers =
    20 +
    agoraLevel * 12 +
    grainLevel * 3 +
    god.workersBonus;

  let usedWorkers = 0;
  let joyDeltaFromBuildings = 0;

  for (const def of Object.values(BUILDINGS)) {
    const lvl = getBuildingLevel(levels, def.id);
    if (lvl <= 0) continue;
    usedWorkers += lvl * def.workersPerLevel;
    joyDeltaFromBuildings += lvl * def.joyPerLevel;
  }

  const workerEfficiency =
    usedWorkers <= maxWorkers || usedWorkers === 0
      ? 1
      : Math.max(0.35, maxWorkers / usedWorkers);

  // Joy baseline + civic buildings + patron god bonus
  const baseJoy = 10;
  const maxJoy = 30 + agoraLevel * 3 + amphitheaterLevel * 5 + Math.max(0, god.joyBonus);
  const rawJoy = baseJoy + joyDeltaFromBuildings + god.joyBonus;
  const currentJoy = Math.max(0, Math.min(maxJoy, rawJoy));

  // Joy affects production: neutral around 12; surplus up to +20%, deficit down to -30%
  const joyBalance = currentJoy - 12;
  const joyMultiplier =
    joyBalance >= 0
      ? Math.min(1.2, 1 + joyBalance * 0.01)
      : Math.max(0.7, 1 + joyBalance * 0.025);

  const storagePerCore = Math.floor(
    (BASE_STORAGE_CAPACITY + warehouseLevel * BUILDINGS.WAREHOUSE.storageBonusPerLevel) *
      god.storageBonus
  );

  const faithCapacity = Math.floor(
    (BASE_FAITH_CAPACITY + templeLevel * 80) * god.faithBonus
  );

  const productionRate = (buildingType: BuildingType, baseIdleRate: number) => {
    const def = BUILDINGS[buildingType];
    const lvl = getBuildingLevel(levels, buildingType);
    if (lvl <= 0) return baseIdleRate;
    return def.baseProductionPerHour * Math.pow(def.productionFactor, lvl - 1);
  };

  const baseRatesPerHour: Record<ResourceKey, number> = {
    wood: productionRate('LUMBER_MILL', 10),
    stone: productionRate('STONE_QUARRY', 8),
    grain: productionRate('GRAIN_FARM', 10),
    gold: productionRate('GOLD_MINE', 4),
    faith: 2 + templeLevel * BUILDINGS.TEMPLE.faithRatePerLevel,
  };

  const speed = Math.max(0.1, serverSpeed.resourceSpeed);

  const ratesPerHour: Record<ResourceKey, number> = {
    wood:
      Math.round(
        baseRatesPerHour.wood *
          god.resourceBonuses.wood *
          joyMultiplier *
          workerEfficiency *
          speed *
          100
      ) / 100,
    stone:
      Math.round(
        baseRatesPerHour.stone *
          god.resourceBonuses.stone *
          joyMultiplier *
          workerEfficiency *
          speed *
          100
      ) / 100,
    grain:
      Math.round(
        baseRatesPerHour.grain *
          god.resourceBonuses.grain *
          joyMultiplier *
          workerEfficiency *
          speed *
          100
      ) / 100,
    gold:
      Math.round(
        baseRatesPerHour.gold *
          god.resourceBonuses.gold *
          joyMultiplier *
          workerEfficiency *
          speed *
          100
      ) / 100,
    faith:
      Math.round(baseRatesPerHour.faith * god.faithBonus * speed * 100) / 100,
  };

  return {
    ratesPerHour,
    baseRatesPerHour,
    storageCapacity: {
      wood: storagePerCore,
      stone: storagePerCore,
      grain: storagePerCore,
      gold: storagePerCore,
      faith: faithCapacity,
    },
    constraints: {
      workers: {
        used: usedWorkers,
        max: maxWorkers,
        efficiency: workerEfficiency,
      },
      joy: {
        current: currentJoy,
        max: maxJoy,
        multiplier: joyMultiplier,
      },
      faith: {
        current: Math.min(faithCapacity, currentFaithAmount),
        max: faithCapacity,
        ratePerHour: ratesPerHour.faith,
      },
    },
  };
}

function advanceSingleResource(
  amount: number,
  fraction: number,
  ratePerHour: number,
  maxCapacity: number,
  elapsedHours: number
): { amount: number; fraction: number } {
  if (amount >= maxCapacity) {
    return { amount: maxCapacity, fraction: 0 };
  }
  if (elapsedHours <= 0 || ratePerHour <= 0) {
    return { amount, fraction };
  }

  const produced = ratePerHour * elapsedHours + fraction;
  const whole = Math.floor(produced);
  const nextAmount = amount + whole;

  if (nextAmount >= maxCapacity) {
    return { amount: maxCapacity, fraction: 0 };
  }

  return {
    amount: nextAmount,
    fraction: produced - whole,
  };
}

export function advanceResources(
  state: ResourcePoolState,
  ratesPerHour: Record<ResourceKey, number>,
  storageCapacity: Record<ResourceKey, number>,
  elapsedMs: number
): ResourcePoolState {
  const safeElapsedMs = Math.max(0, elapsedMs);
  const elapsedHours = safeElapsedMs / 3_600_000;

  const wood = advanceSingleResource(
    state.wood,
    state.woodFraction,
    ratesPerHour.wood,
    storageCapacity.wood,
    elapsedHours
  );
  const stone = advanceSingleResource(
    state.stone,
    state.stoneFraction,
    ratesPerHour.stone,
    storageCapacity.stone,
    elapsedHours
  );
  const grain = advanceSingleResource(
    state.grain,
    state.grainFraction,
    ratesPerHour.grain,
    storageCapacity.grain,
    elapsedHours
  );
  const gold = advanceSingleResource(
    state.gold,
    state.goldFraction,
    ratesPerHour.gold,
    storageCapacity.gold,
    elapsedHours
  );
  const faith = advanceSingleResource(
    state.faith,
    state.faithFraction,
    ratesPerHour.faith,
    storageCapacity.faith,
    elapsedHours
  );

  return {
    wood: wood.amount,
    woodFraction: wood.fraction,
    stone: stone.amount,
    stoneFraction: stone.fraction,
    grain: grain.amount,
    grainFraction: grain.fraction,
    gold: gold.amount,
    goldFraction: gold.fraction,
    faith: faith.amount,
    faithFraction: faith.fraction,
  };
}

export function canAffordCost(
  state: Pick<ResourcePoolState, CoreResourceKey>,
  cost: Record<CoreResourceKey, number>
): boolean {
  return (
    state.wood >= cost.wood &&
    state.stone >= cost.stone &&
    state.grain >= cost.grain &&
    state.gold >= cost.gold
  );
}
