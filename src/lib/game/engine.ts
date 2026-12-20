import {
  BASE_FAITH_CAPACITY,
  BASE_STORAGE_CAPACITY,
  BASE_WORKERS_CAPACITY,
  BUILDINGS,
  type CoreResourceKey,
  type ResourceKey,
} from './constants';
import {
  collectModifiersForContext,
  evaluateModifiers,
  type ModifierEntry,
  type ModifierPipelineResult,
} from './modifiers';
import type {
  BuildingId,
  DevotionId,
  DivinePowerId,
  EraNumber,
  MajorGodId,
  MinorGodId,
  ModifierTarget,
  RealmId,
  TechId,
} from './registries';

export type BuildingLevelMap = Partial<Record<BuildingId, number>>;

export type ServerSpeedConfig = {
  resourceSpeed: number;
  buildSpeed: number;
  fleetSpeed: number;
};

export type PolisEconomyOptions = {
  realm?: RealmId;
  era?: EraNumber;
  minorGods?: MinorGodId[];
  techLevels?: Partial<Record<TechId, number>>;
  devotionLevels?: Partial<Record<DevotionId, number>>;
  activeDivinePowers?: DivinePowerId[];
  extraModifiers?: ModifierEntry[];
  unitWorkersUsed?: number;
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

export type PolisEconomyBreakdowns = {
  ratesPerHour: Record<ResourceKey, ModifierPipelineResult>;
  storageCapacity: ModifierPipelineResult;
  faithCapacity: ModifierPipelineResult;
  protectedStorageRatio: ModifierPipelineResult;
  maxWorkers: ModifierPipelineResult;
  joy: ModifierPipelineResult;
};

export type PolisEconomy = {
  ratesPerHour: Record<ResourceKey, number>;
  baseRatesPerHour: Record<ResourceKey, number>;
  storageCapacity: Record<ResourceKey, number>;
  protectedStorage: Record<CoreResourceKey, number>;
  protectedStorageRatio: number;
  constraints: PolisConstraintsSummary;
  breakdowns: PolisEconomyBreakdowns;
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

const PRODUCTION_TARGET_BY_RESOURCE: Record<CoreResourceKey, ModifierTarget> = {
  wood: 'wood_production',
  stone: 'stone_production',
  grain: 'grain_production',
  gold: 'gold_production',
};

export function getBuildingLevel(
  levels: BuildingLevelMap,
  type: BuildingId
): number {
  return levels[type] ?? 0;
}

export function getUpgradeCost(
  type: BuildingId,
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
  type: BuildingId,
  targetLevel: number,
  godId: MajorGodId,
  buildSpeed: number,
  agoraLevel = 1,
  options?: PolisEconomyOptions
): number {
  const def = BUILDINGS[type];
  const exponent = Math.max(0, targetLevel - 1);
  const rawSeconds = def.baseTimeSeconds * Math.pow(def.timeFactor, exponent);
  // Higher Agora level provides a modest civic build-speed reduction (up to 35%)
  const agoraFactor = Math.max(0.65, 1 - Math.max(0, agoraLevel - 1) * 0.025);
  const speed = Math.max(0.1, buildSpeed);

  const modifiers: ModifierEntry[] = [
    ...collectModifiersForContext({
      majorGod: godId,
      minorGods: options?.minorGods,
      realm: options?.realm,
      era: options?.era,
      techLevels: options?.techLevels,
      devotionLevels: options?.devotionLevels,
      activeDivinePowers: options?.activeDivinePowers,
      extraModifiers: options?.extraModifiers,
    }),
    {
      source: 'era',
      sourceId: 'agora_civic_speed',
      target: 'build_time',
      operation: 'mul',
      value: agoraFactor,
    },
    {
      source: 'server_config',
      sourceId: 'server_build_speed',
      target: 'build_time',
      operation: 'mul',
      value: 1 / speed,
    },
  ];

  const result = evaluateModifiers({
    target: 'build_time',
    base: rawSeconds,
    modifiers,
    clamp: { min: 3 },
  });

  return Math.max(3, Math.round(result.final));
}

export function canMeetPrerequisites(
  type: BuildingId,
  levels: BuildingLevelMap,
  polisEra?: EraNumber
): boolean {
  const def = BUILDINGS[type];
  if (polisEra !== undefined && polisEra < def.minEra) {
    return false;
  }
  return def.prerequisites.every(
    (req) => getBuildingLevel(levels, req.type) >= req.level
  );
}

export function computePolisEconomy(
  levels: BuildingLevelMap,
  godId: MajorGodId,
  serverSpeed: Pick<ServerSpeedConfig, 'resourceSpeed'>,
  currentFaithAmount = 0,
  options?: PolisEconomyOptions
): PolisEconomy {
  const contextModifiers = collectModifiersForContext({
    majorGod: godId,
    minorGods: options?.minorGods,
    realm: options?.realm,
    era: options?.era,
    techLevels: options?.techLevels,
    devotionLevels: options?.devotionLevels,
    activeDivinePowers: options?.activeDivinePowers,
    extraModifiers: options?.extraModifiers,
  });

  const agoraLevel = getBuildingLevel(levels, 'AGORA');
  const templeLevel = getBuildingLevel(levels, 'TEMPLE');
  const amphitheaterLevel = getBuildingLevel(levels, 'AMPHITHEATER');
  const warehouseLevel = getBuildingLevel(levels, 'WAREHOUSE');

  let usedWorkers = Math.max(0, Math.floor(options?.unitWorkersUsed ?? 0));
  let workersCapFromBuildings = 0;
  let joyDeltaFromBuildings = 0;

  for (const def of Object.values(BUILDINGS)) {
    const lvl = getBuildingLevel(levels, def.id);
    if (lvl <= 0) continue;
    usedWorkers += lvl * def.workersPerLevel;
    workersCapFromBuildings += lvl * def.workersCapacityPerLevel;
    joyDeltaFromBuildings += lvl * def.joyPerLevel;
  }

  // Workers cap driven primarily by HOUSING + AGORA base + GRAIN_FARM support
  const maxWorkersResult = evaluateModifiers({
    target: 'workers_cap',
    base: BASE_WORKERS_CAPACITY + workersCapFromBuildings,
    modifiers: contextModifiers,
    clamp: { min: 1 },
  });
  const maxWorkers = Math.floor(maxWorkersResult.final);

  const workerEfficiency =
    usedWorkers <= maxWorkers || usedWorkers === 0
      ? 1
      : Math.max(0.35, maxWorkers / usedWorkers);

  // Positive flat joy bonuses expand the civic cap proportionally
  const positiveJoyModSum = contextModifiers
    .filter((m) => m.target === 'joy_flat' && m.operation === 'add' && m.value > 0)
    .reduce((acc, m) => acc + m.value, 0);

  const maxJoy = 30 + agoraLevel * 3 + amphitheaterLevel * 5 + positiveJoyModSum;
  const joyResult = evaluateModifiers({
    target: 'joy_flat',
    base: 10 + joyDeltaFromBuildings,
    modifiers: contextModifiers,
    clamp: { min: 0, max: maxJoy },
  });
  const currentJoy = joyResult.final;

  // Joy affects physical production: neutral around 12; surplus up to +20%, deficit down to -30%
  const joyBalance = currentJoy - 12;
  const joyMultiplier =
    joyBalance >= 0
      ? Math.min(1.2, 1 + joyBalance * 0.01)
      : Math.max(0.7, 1 + joyBalance * 0.025);

  const storageResult = evaluateModifiers({
    target: 'storage_capacity',
    base:
      BASE_STORAGE_CAPACITY +
      warehouseLevel * BUILDINGS.WAREHOUSE.storageBonusPerLevel,
    modifiers: contextModifiers,
    clamp: { min: 100 },
  });
  const storagePerCore = Math.floor(storageResult.final);

  const baseProtectedRatio =
    warehouseLevel > 0 ? BUILDINGS.WAREHOUSE.protectedStorageRatio : 0;
  const protectedRatioResult = evaluateModifiers({
    target: 'warehouse_protection_ratio',
    base: baseProtectedRatio,
    modifiers: warehouseLevel > 0 ? contextModifiers : [],
    clamp: { min: 0, max: 0.5 },
  });
  const protectedStorageRatio = protectedRatioResult.final;
  const protectedPerCore = Math.floor(storagePerCore * protectedStorageRatio);

  const faithCapacityResult = evaluateModifiers({
    target: 'faith_capacity',
    base: BASE_FAITH_CAPACITY + templeLevel * 80,
    modifiers: contextModifiers,
    clamp: { min: 50 },
  });
  const faithCapacity = Math.floor(faithCapacityResult.final);

  const productionRate = (buildingType: BuildingId, baseIdleRate: number) => {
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

  const evaluateCoreRate = (key: CoreResourceKey): ModifierPipelineResult =>
    evaluateModifiers({
      target: PRODUCTION_TARGET_BY_RESOURCE[key],
      base: baseRatesPerHour[key],
      modifiers: [
        ...contextModifiers,
        {
          source: 'era',
          sourceId: 'civic_joy',
          target: PRODUCTION_TARGET_BY_RESOURCE[key],
          operation: 'mul',
          value: joyMultiplier,
        },
        {
          source: 'era',
          sourceId: 'civic_workers',
          target: PRODUCTION_TARGET_BY_RESOURCE[key],
          operation: 'mul',
          value: workerEfficiency,
        },
        {
          source: 'server_config',
          sourceId: 'server_resource_speed',
          target: PRODUCTION_TARGET_BY_RESOURCE[key],
          operation: 'mul',
          value: speed,
        },
      ],
      clamp: { min: 0 },
    });

  const woodRateResult = evaluateCoreRate('wood');
  const stoneRateResult = evaluateCoreRate('stone');
  const grainRateResult = evaluateCoreRate('grain');
  const goldRateResult = evaluateCoreRate('gold');

  const faithRateResult = evaluateModifiers({
    target: 'faith_production',
    base: baseRatesPerHour.faith,
    modifiers: [
      ...contextModifiers,
      {
        source: 'server_config',
        sourceId: 'server_resource_speed',
        target: 'faith_production',
        operation: 'mul',
        value: speed,
      },
    ],
    clamp: { min: 0 },
  });

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const ratesPerHour: Record<ResourceKey, number> = {
    wood: round2(woodRateResult.final),
    stone: round2(stoneRateResult.final),
    grain: round2(grainRateResult.final),
    gold: round2(goldRateResult.final),
    faith: round2(faithRateResult.final),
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
    protectedStorage: {
      wood: protectedPerCore,
      stone: protectedPerCore,
      grain: protectedPerCore,
      gold: protectedPerCore,
    },
    protectedStorageRatio,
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
    breakdowns: {
      ratesPerHour: {
        wood: woodRateResult,
        stone: stoneRateResult,
        grain: grainRateResult,
        gold: goldRateResult,
        faith: faithRateResult,
      },
      storageCapacity: storageResult,
      faithCapacity: faithCapacityResult,
      protectedStorageRatio: protectedRatioResult,
      maxWorkers: maxWorkersResult,
      joy: joyResult,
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
