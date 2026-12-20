import {
  ALL_BUILDINGS,
  ALL_MAJOR_GODS,
  ALL_REALMS,
  BUILDING_REGISTRY,
  MAJOR_GOD_REGISTRY,
  POI_BASE_REWARDS,
  REALM_REGISTRY,
  STARTER_BUILDING_LEVELS,
  type BuildingCategory,
  type BuildingDefinition,
  type CoreResourceKey,
  type MajorGodDefinition,
  type RealmDefinition,
  type ResourceKey,
} from './registries';

export type {
  BuildingCategory,
  BuildingDefinition,
  CoreResourceKey,
  RealmDefinition,
  ResourceKey,
};
export type GodDefinition = MajorGodDefinition;

export const GODS = MAJOR_GOD_REGISTRY;
export const ALL_GODS = ALL_MAJOR_GODS;
export const REALMS = REALM_REGISTRY;
export { ALL_REALMS };

export const BUILDINGS = BUILDING_REGISTRY;
export { ALL_BUILDINGS, STARTER_BUILDING_LEVELS, POI_BASE_REWARDS };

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

export const BASE_STORAGE_CAPACITY = 2000;
export const BASE_FAITH_CAPACITY = 200;
export const BASE_WORKERS_CAPACITY = 12;
export const MAX_BUILDING_QUEUE_ITEMS = 2;
