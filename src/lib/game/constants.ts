import type { BuildingType, GodType, PoiType, RealmType } from '@/db/schema';

export type ResourceKey = 'wood' | 'stone' | 'grain' | 'gold' | 'faith';
export type CoreResourceKey = 'wood' | 'stone' | 'grain' | 'gold';

export type GodDefinition = {
  id: GodType;
  realm: RealmType;
  accentHex: string;
  secondaryHex: string;
  resourceBonuses: Record<CoreResourceKey, number>;
  buildTimeMultiplier: number;
  fleetSpeedMultiplier: number;
  joyBonus: number;
  workersBonus: number;
  faithBonus: number;
  storageBonus: number;
};

export const GODS: Record<GodType, GodDefinition> = {
  ZEUS: {
    id: 'ZEUS',
    realm: 'OLYMPUS',
    accentHex: '#E5B84B',
    secondaryHex: '#4F8FEA',
    resourceBonuses: { wood: 1.0, stone: 1.0, grain: 1.0, gold: 1.15 },
    buildTimeMultiplier: 0.9,
    fleetSpeedMultiplier: 1.1,
    joyBonus: 2,
    workersBonus: 0,
    faithBonus: 1.15,
    storageBonus: 1.0,
  },
  POSEIDON: {
    id: 'POSEIDON',
    realm: 'ATLANTIS',
    accentHex: '#38BDF8',
    secondaryHex: '#0EA5E9',
    resourceBonuses: { wood: 1.15, stone: 1.0, grain: 1.1, gold: 1.0 },
    buildTimeMultiplier: 1.0,
    fleetSpeedMultiplier: 1.3,
    joyBonus: 0,
    workersBonus: 4,
    faithBonus: 1.0,
    storageBonus: 1.05,
  },
  HADES: {
    id: 'HADES',
    realm: 'TARTARUS',
    accentHex: '#F97316',
    secondaryHex: '#B91C1C',
    resourceBonuses: { wood: 1.0, stone: 1.15, grain: 1.0, gold: 1.25 },
    buildTimeMultiplier: 1.0,
    fleetSpeedMultiplier: 1.0,
    joyBonus: -1,
    workersBonus: 6,
    faithBonus: 1.1,
    storageBonus: 1.1,
  },
  HERA: {
    id: 'HERA',
    realm: 'SKY',
    accentHex: '#C084FC',
    secondaryHex: '#FDE047',
    resourceBonuses: { wood: 1.05, stone: 1.05, grain: 1.15, gold: 1.05 },
    buildTimeMultiplier: 0.95,
    fleetSpeedMultiplier: 1.0,
    joyBonus: 6,
    workersBonus: 6,
    faithBonus: 1.1,
    storageBonus: 1.05,
  },
  DEMETER: {
    id: 'DEMETER',
    realm: 'ELYSIAN_FIELDS',
    accentHex: '#4ADE80',
    secondaryHex: '#EAB308',
    resourceBonuses: { wood: 1.15, stone: 1.0, grain: 1.3, gold: 1.0 },
    buildTimeMultiplier: 1.0,
    fleetSpeedMultiplier: 1.0,
    joyBonus: 4,
    workersBonus: 8,
    faithBonus: 1.05,
    storageBonus: 1.15,
  },
  HESTIA: {
    id: 'HESTIA',
    realm: 'GARDEN_OF_HESPERIDES',
    accentHex: '#FB7185',
    secondaryHex: '#F59E0B',
    resourceBonuses: { wood: 1.1, stone: 1.2, grain: 1.1, gold: 1.05 },
    buildTimeMultiplier: 0.85,
    fleetSpeedMultiplier: 1.0,
    joyBonus: 8,
    workersBonus: 2,
    faithBonus: 1.2,
    storageBonus: 1.2,
  },
};

export const ALL_GODS = Object.values(GODS);

export type RealmDefinition = {
  id: RealmType;
  patronGod: GodType;
  palette: {
    deepSea: string;
    coastalSea: string;
    beach: string;
    plains: string;
    forest: string;
    mountain: string;
    sacredGrove: string;
    gridStroke: string;
  };
};

export const REALMS: Record<RealmType, RealmDefinition> = {
  OLYMPUS: {
    id: 'OLYMPUS',
    patronGod: 'ZEUS',
    palette: {
      deepSea: '#0F2A43',
      coastalSea: '#194A6E',
      beach: '#D4BE8A',
      plains: '#6B8F4E',
      forest: '#3A5E36',
      mountain: '#8D959E',
      sacredGrove: '#D4A843',
      gridStroke: 'rgba(229, 184, 75, 0.16)',
    },
  },
  ATLANTIS: {
    id: 'ATLANTIS',
    patronGod: 'POSEIDON',
    palette: {
      deepSea: '#08263A',
      coastalSea: '#0F5275',
      beach: '#C7C9A5',
      plains: '#4F8B78',
      forest: '#245F5A',
      mountain: '#6B8798',
      sacredGrove: '#38BDF8',
      gridStroke: 'rgba(56, 189, 248, 0.18)',
    },
  },
  TARTARUS: {
    id: 'TARTARUS',
    patronGod: 'HADES',
    palette: {
      deepSea: '#1A1112',
      coastalSea: '#361B16',
      beach: '#684A3E',
      plains: '#4D3B36',
      forest: '#3B2825',
      mountain: '#5A4A4D',
      sacredGrove: '#EA580C',
      gridStroke: 'rgba(249, 115, 22, 0.18)',
    },
  },
  SKY: {
    id: 'SKY',
    patronGod: 'HERA',
    palette: {
      deepSea: '#1E2547',
      coastalSea: '#344173',
      beach: '#DDD1B5',
      plains: '#7B9B6F',
      forest: '#4A6D53',
      mountain: '#B2B8C9',
      sacredGrove: '#E9D5FF',
      gridStroke: 'rgba(192, 132, 252, 0.18)',
    },
  },
  ELYSIAN_FIELDS: {
    id: 'ELYSIAN_FIELDS',
    patronGod: 'DEMETER',
    palette: {
      deepSea: '#122D36',
      coastalSea: '#1F5159',
      beach: '#DFC785',
      plains: '#7DA84E',
      forest: '#3E6E33',
      mountain: '#989984',
      sacredGrove: '#FACC15',
      gridStroke: 'rgba(74, 222, 128, 0.16)',
    },
  },
  GARDEN_OF_HESPERIDES: {
    id: 'GARDEN_OF_HESPERIDES',
    patronGod: 'HESTIA',
    palette: {
      deepSea: '#1E1A36',
      coastalSea: '#352D5C',
      beach: '#D6B68B',
      plains: '#5D8C5B',
      forest: '#2E5942',
      mountain: '#897D8F',
      sacredGrove: '#FB7185',
      gridStroke: 'rgba(251, 113, 133, 0.18)',
    },
  },
};

export const ALL_REALMS = Object.values(REALMS);

export type BuildingCategory = 'resource' | 'civic' | 'military';

export type BuildingDefinition = {
  id: BuildingType;
  category: BuildingCategory;
  maxLevel: number;
  baseCost: Record<CoreResourceKey, number>;
  costFactor: number;
  baseTimeSeconds: number;
  timeFactor: number;
  workersPerLevel: number;
  joyPerLevel: number;
  faithRatePerLevel: number;
  baseProductionPerHour: number;
  productionFactor: number;
  storageBonusPerLevel: number;
  prerequisite?: {
    type: BuildingType;
    level: number;
  };
};

export const BUILDINGS: Record<BuildingType, BuildingDefinition> = {
  LUMBER_MILL: {
    id: 'LUMBER_MILL',
    category: 'resource',
    maxLevel: 30,
    baseCost: { wood: 60, stone: 40, grain: 20, gold: 0 },
    costFactor: 1.5,
    baseTimeSeconds: 45,
    timeFactor: 1.45,
    workersPerLevel: 4,
    joyPerLevel: 0,
    faithRatePerLevel: 0,
    baseProductionPerHour: 40,
    productionFactor: 1.24,
    storageBonusPerLevel: 0,
  },
  STONE_QUARRY: {
    id: 'STONE_QUARRY',
    category: 'resource',
    maxLevel: 30,
    baseCost: { wood: 75, stone: 35, grain: 25, gold: 0 },
    costFactor: 1.52,
    baseTimeSeconds: 55,
    timeFactor: 1.45,
    workersPerLevel: 5,
    joyPerLevel: 0,
    faithRatePerLevel: 0,
    baseProductionPerHour: 32,
    productionFactor: 1.24,
    storageBonusPerLevel: 0,
  },
  GRAIN_FARM: {
    id: 'GRAIN_FARM',
    category: 'resource',
    maxLevel: 30,
    baseCost: { wood: 50, stone: 35, grain: 15, gold: 0 },
    costFactor: 1.48,
    baseTimeSeconds: 40,
    timeFactor: 1.42,
    workersPerLevel: 2,
    joyPerLevel: 1,
    faithRatePerLevel: 0,
    baseProductionPerHour: 45,
    productionFactor: 1.25,
    storageBonusPerLevel: 0,
  },
  GOLD_MINE: {
    id: 'GOLD_MINE',
    category: 'resource',
    maxLevel: 25,
    baseCost: { wood: 110, stone: 95, grain: 40, gold: 15 },
    costFactor: 1.58,
    baseTimeSeconds: 80,
    timeFactor: 1.5,
    workersPerLevel: 6,
    joyPerLevel: -1,
    faithRatePerLevel: 0,
    baseProductionPerHour: 22,
    productionFactor: 1.23,
    storageBonusPerLevel: 0,
  },
  AGORA: {
    id: 'AGORA',
    category: 'civic',
    maxLevel: 20,
    baseCost: { wood: 90, stone: 90, grain: 60, gold: 25 },
    costFactor: 1.55,
    baseTimeSeconds: 70,
    timeFactor: 1.45,
    workersPerLevel: 0,
    joyPerLevel: 2,
    faithRatePerLevel: 0,
    baseProductionPerHour: 0,
    productionFactor: 1,
    storageBonusPerLevel: 0,
  },
  TEMPLE: {
    id: 'TEMPLE',
    category: 'civic',
    maxLevel: 20,
    baseCost: { wood: 100, stone: 130, grain: 40, gold: 50 },
    costFactor: 1.6,
    baseTimeSeconds: 95,
    timeFactor: 1.5,
    workersPerLevel: 2,
    joyPerLevel: 2,
    faithRatePerLevel: 4,
    baseProductionPerHour: 0,
    productionFactor: 1,
    storageBonusPerLevel: 0,
    prerequisite: { type: 'AGORA', level: 1 },
  },
  AMPHITHEATER: {
    id: 'AMPHITHEATER',
    category: 'civic',
    maxLevel: 15,
    baseCost: { wood: 130, stone: 150, grain: 70, gold: 45 },
    costFactor: 1.62,
    baseTimeSeconds: 105,
    timeFactor: 1.5,
    workersPerLevel: 2,
    joyPerLevel: 5,
    faithRatePerLevel: 0,
    baseProductionPerHour: 0,
    productionFactor: 1,
    storageBonusPerLevel: 0,
    prerequisite: { type: 'AGORA', level: 2 },
  },
  WAREHOUSE: {
    id: 'WAREHOUSE',
    category: 'civic',
    maxLevel: 25,
    baseCost: { wood: 85, stone: 85, grain: 20, gold: 10 },
    costFactor: 1.55,
    baseTimeSeconds: 60,
    timeFactor: 1.45,
    workersPerLevel: 1,
    joyPerLevel: 0,
    faithRatePerLevel: 0,
    baseProductionPerHour: 0,
    productionFactor: 1,
    storageBonusPerLevel: 1200,
  },
  BARRACKS: {
    id: 'BARRACKS',
    category: 'military',
    maxLevel: 20,
    baseCost: { wood: 140, stone: 120, grain: 80, gold: 40 },
    costFactor: 1.6,
    baseTimeSeconds: 110,
    timeFactor: 1.5,
    workersPerLevel: 3,
    joyPerLevel: 0,
    faithRatePerLevel: 0,
    baseProductionPerHour: 0,
    productionFactor: 1,
    storageBonusPerLevel: 0,
    prerequisite: { type: 'AGORA', level: 1 },
  },
  SHIPYARD: {
    id: 'SHIPYARD',
    category: 'military',
    maxLevel: 20,
    baseCost: { wood: 190, stone: 130, grain: 70, gold: 65 },
    costFactor: 1.64,
    baseTimeSeconds: 135,
    timeFactor: 1.52,
    workersPerLevel: 4,
    joyPerLevel: 0,
    faithRatePerLevel: 0,
    baseProductionPerHour: 0,
    productionFactor: 1,
    storageBonusPerLevel: 0,
    prerequisite: { type: 'BARRACKS', level: 2 },
  },
};

export const ALL_BUILDINGS = Object.values(BUILDINGS);

export const STARTER_BUILDING_LEVELS: Record<BuildingType, number> = {
  LUMBER_MILL: 1,
  STONE_QUARRY: 1,
  GRAIN_FARM: 1,
  GOLD_MINE: 0,
  AGORA: 1,
  TEMPLE: 0,
  AMPHITHEATER: 0,
  WAREHOUSE: 1,
  BARRACKS: 0,
  SHIPYARD: 0,
};

export type SpeedPresetId = 'classic' | 'heroic' | 'titan' | 'crazy';

export type SpeedPreset = {
  id: SpeedPresetId;
  resourceSpeed: number;
  buildSpeed: number;
  fleetSpeed: number;
};

export const SPEED_PRESETS: Record<SpeedPresetId, SpeedPreset> = {
  classic: { id: 'classic', resourceSpeed: 1, buildSpeed: 1, fleetSpeed: 1 },
  heroic: { id: 'heroic', resourceSpeed: 5, buildSpeed: 5, fleetSpeed: 3 },
  titan: { id: 'titan', resourceSpeed: 25, buildSpeed: 25, fleetSpeed: 10 },
  crazy: { id: 'crazy', resourceSpeed: 100, buildSpeed: 100, fleetSpeed: 25 },
};

export const POI_BASE_REWARDS: Record<
  PoiType,
  { wood: number; stone: number; grain: number; gold: number; ambrosia: number }
> = {
  MONSTER_LAIR: { wood: 180, stone: 140, grain: 100, gold: 220, ambrosia: 8 },
  BARBARIAN_CAMP: { wood: 260, stone: 200, grain: 180, gold: 160, ambrosia: 3 },
  SACRED_SHRINE: { wood: 90, stone: 120, grain: 140, gold: 200, ambrosia: 12 },
  ANCIENT_RUINS: { wood: 210, stone: 240, grain: 90, gold: 260, ambrosia: 10 },
};

export const BASE_STORAGE_CAPACITY = 2000;
export const BASE_FAITH_CAPACITY = 200;
export const MAX_BUILDING_QUEUE_ITEMS = 2;
