import { z } from 'zod';
import {
  CoreResourceCostSchema,
  EraNumberSchema,
  ScaledModifierSpecSchema,
} from './types';

export const TECH_BRANCHES = [
  'economy_logistics',
  'warfare',
  'sea_watch',
] as const;

export const TechBranchSchema = z.enum(TECH_BRANCHES);
export type TechBranch = z.infer<typeof TechBranchSchema>;

export const TECH_IDS = [
  // Economy & Logistics
  'ARCHITECTURE',
  'AGRONOMY',
  'MINING',
  'LOGISTICS',
  'COLONIZATION',
  // Warfare
  'BRONZE_METALLURGY',
  'PHALANX_TACTICS',
  'COMPOSITE_ARCHERY',
  'EQUESTRIAN_BREEDING',
  'SIEGE_ENGINEERING',
  // Sea & Watch
  'NAVAL_CARTOGRAPHY',
  'NAVAL_HULL',
  'ESPIONAGE',
  'WATCHTOWER_ORACLE',
] as const;

export const TechIdSchema = z.enum(TECH_IDS);
export type TechId = z.infer<typeof TechIdSchema>;

export const TechPrerequisiteSchema = z.object({
  techId: TechIdSchema,
  level: z.number().int().positive(),
});
export type TechPrerequisite = z.infer<typeof TechPrerequisiteSchema>;

export const TechDefinitionSchema = z.object({
  id: TechIdSchema,
  branch: TechBranchSchema,
  minEra: EraNumberSchema,
  requiredAcademyLevel: z.number().int().positive(),
  maxLevel: z.number().int().positive(),
  prerequisites: z.array(TechPrerequisiteSchema),
  baseCost: CoreResourceCostSchema,
  costFactor: z.number().positive(),
  baseTimeSeconds: z.number().positive(),
  timeFactor: z.number().positive(),
  modifiersPerLevel: z.array(ScaledModifierSpecSchema),
});

export type TechDefinition = z.infer<typeof TechDefinitionSchema>;

const RAW_TECHS: Record<TechId, TechDefinition> = {
  // === Economy & Logistics ===
  ARCHITECTURE: {
    id: 'ARCHITECTURE',
    branch: 'economy_logistics',
    minEra: 1,
    requiredAcademyLevel: 1,
    maxLevel: 10,
    prerequisites: [],
    baseCost: { wood: 140, stone: 180, grain: 60, gold: 80 },
    costFactor: 1.6,
    baseTimeSeconds: 90,
    timeFactor: 1.48,
    modifiersPerLevel: [{ target: 'build_time', operation: 'mul', perLevel: -0.04 }],
  },
  AGRONOMY: {
    id: 'AGRONOMY',
    branch: 'economy_logistics',
    minEra: 1,
    requiredAcademyLevel: 1,
    maxLevel: 10,
    prerequisites: [],
    baseCost: { wood: 120, stone: 90, grain: 140, gold: 60 },
    costFactor: 1.58,
    baseTimeSeconds: 85,
    timeFactor: 1.46,
    modifiersPerLevel: [
      { target: 'grain_production', operation: 'mul', perLevel: 0.06 },
      { target: 'workers_cap', operation: 'add', perLevel: 2 },
    ],
  },
  MINING: {
    id: 'MINING',
    branch: 'economy_logistics',
    minEra: 1,
    requiredAcademyLevel: 1,
    maxLevel: 10,
    prerequisites: [],
    baseCost: { wood: 130, stone: 150, grain: 60, gold: 100 },
    costFactor: 1.6,
    baseTimeSeconds: 95,
    timeFactor: 1.48,
    modifiersPerLevel: [
      { target: 'gold_production', operation: 'mul', perLevel: 0.06 },
      { target: 'stone_production', operation: 'mul', perLevel: 0.05 },
    ],
  },
  LOGISTICS: {
    id: 'LOGISTICS',
    branch: 'economy_logistics',
    minEra: 1,
    requiredAcademyLevel: 2,
    maxLevel: 10,
    prerequisites: [],
    baseCost: { wood: 180, stone: 110, grain: 100, gold: 90 },
    costFactor: 1.6,
    baseTimeSeconds: 110,
    timeFactor: 1.5,
    modifiersPerLevel: [{ target: 'cargo_capacity', operation: 'mul', perLevel: 0.1 }],
  },
  COLONIZATION: {
    id: 'COLONIZATION',
    branch: 'economy_logistics',
    minEra: 2,
    requiredAcademyLevel: 3,
    maxLevel: 6,
    prerequisites: [{ techId: 'LOGISTICS', level: 2 }],
    baseCost: { wood: 420, stone: 360, grain: 320, gold: 280 },
    costFactor: 1.85,
    baseTimeSeconds: 240,
    timeFactor: 1.65,
    modifiersPerLevel: [{ target: 'polis_cap', operation: 'add', perLevel: 1 }],
  },

  // === Warfare ===
  BRONZE_METALLURGY: {
    id: 'BRONZE_METALLURGY',
    branch: 'warfare',
    minEra: 1,
    requiredAcademyLevel: 1,
    maxLevel: 10,
    prerequisites: [],
    baseCost: { wood: 150, stone: 160, grain: 80, gold: 120 },
    costFactor: 1.62,
    baseTimeSeconds: 100,
    timeFactor: 1.48,
    modifiersPerLevel: [
      { target: 'infantry_attack', operation: 'mul', perLevel: 0.05 },
      { target: 'unit_armor', operation: 'mul', perLevel: 0.05 },
    ],
  },
  PHALANX_TACTICS: {
    id: 'PHALANX_TACTICS',
    branch: 'warfare',
    minEra: 2,
    requiredAcademyLevel: 2,
    maxLevel: 10,
    prerequisites: [{ techId: 'BRONZE_METALLURGY', level: 2 }],
    baseCost: { wood: 210, stone: 180, grain: 140, gold: 150 },
    costFactor: 1.64,
    baseTimeSeconds: 135,
    timeFactor: 1.5,
    modifiersPerLevel: [
      { target: 'infantry_defense', operation: 'mul', perLevel: 0.06 },
      { target: 'infantry_attack', operation: 'mul', perLevel: 0.03 },
    ],
  },
  COMPOSITE_ARCHERY: {
    id: 'COMPOSITE_ARCHERY',
    branch: 'warfare',
    minEra: 2,
    requiredAcademyLevel: 2,
    maxLevel: 10,
    prerequisites: [{ techId: 'BRONZE_METALLURGY', level: 2 }],
    baseCost: { wood: 240, stone: 120, grain: 120, gold: 140 },
    costFactor: 1.64,
    baseTimeSeconds: 130,
    timeFactor: 1.5,
    modifiersPerLevel: [{ target: 'ranged_attack', operation: 'mul', perLevel: 0.07 }],
  },
  EQUESTRIAN_BREEDING: {
    id: 'EQUESTRIAN_BREEDING',
    branch: 'warfare',
    minEra: 2,
    requiredAcademyLevel: 3,
    maxLevel: 10,
    prerequisites: [{ techId: 'BRONZE_METALLURGY', level: 2 }],
    baseCost: { wood: 200, stone: 140, grain: 260, gold: 170 },
    costFactor: 1.65,
    baseTimeSeconds: 150,
    timeFactor: 1.52,
    modifiersPerLevel: [
      { target: 'cavalry_attack', operation: 'mul', perLevel: 0.06 },
      { target: 'cavalry_defense', operation: 'mul', perLevel: 0.05 },
    ],
  },
  SIEGE_ENGINEERING: {
    id: 'SIEGE_ENGINEERING',
    branch: 'warfare',
    minEra: 3,
    requiredAcademyLevel: 4,
    maxLevel: 8,
    prerequisites: [{ techId: 'PHALANX_TACTICS', level: 3 }],
    baseCost: { wood: 380, stone: 340, grain: 180, gold: 260 },
    costFactor: 1.72,
    baseTimeSeconds: 220,
    timeFactor: 1.58,
    modifiersPerLevel: [{ target: 'siege_attack', operation: 'mul', perLevel: 0.08 }],
  },

  // === Sea & Watch ===
  NAVAL_CARTOGRAPHY: {
    id: 'NAVAL_CARTOGRAPHY',
    branch: 'sea_watch',
    minEra: 2,
    requiredAcademyLevel: 2,
    maxLevel: 10,
    prerequisites: [],
    baseCost: { wood: 220, stone: 110, grain: 130, gold: 140 },
    costFactor: 1.62,
    baseTimeSeconds: 125,
    timeFactor: 1.5,
    modifiersPerLevel: [{ target: 'fleet_speed', operation: 'mul', perLevel: 0.06 }],
  },
  NAVAL_HULL: {
    id: 'NAVAL_HULL',
    branch: 'sea_watch',
    minEra: 2,
    requiredAcademyLevel: 3,
    maxLevel: 10,
    prerequisites: [{ techId: 'NAVAL_CARTOGRAPHY', level: 2 }],
    baseCost: { wood: 280, stone: 160, grain: 110, gold: 160 },
    costFactor: 1.65,
    baseTimeSeconds: 145,
    timeFactor: 1.52,
    modifiersPerLevel: [
      { target: 'ship_hull', operation: 'mul', perLevel: 0.07 },
      { target: 'cargo_capacity', operation: 'mul', perLevel: 0.05 },
    ],
  },
  ESPIONAGE: {
    id: 'ESPIONAGE',
    branch: 'sea_watch',
    minEra: 2,
    requiredAcademyLevel: 2,
    maxLevel: 10,
    prerequisites: [],
    baseCost: { wood: 140, stone: 130, grain: 110, gold: 220 },
    costFactor: 1.65,
    baseTimeSeconds: 120,
    timeFactor: 1.5,
    modifiersPerLevel: [
      { target: 'espionage_power', operation: 'add', perLevel: 1 },
      { target: 'counter_espionage', operation: 'add', perLevel: 1 },
    ],
  },
  WATCHTOWER_ORACLE: {
    id: 'WATCHTOWER_ORACLE',
    branch: 'sea_watch',
    minEra: 2,
    requiredAcademyLevel: 4,
    maxLevel: 8,
    prerequisites: [{ techId: 'ESPIONAGE', level: 3 }],
    baseCost: { wood: 240, stone: 280, grain: 140, gold: 260 },
    costFactor: 1.72,
    baseTimeSeconds: 190,
    timeFactor: 1.55,
    modifiersPerLevel: [{ target: 'oracle_range', operation: 'add', perLevel: 1 }],
  },
};

export const TechRegistrySchema = z.record(TechIdSchema, TechDefinitionSchema);

export const TECH_REGISTRY: Record<TechId, TechDefinition> =
  TechRegistrySchema.parse(RAW_TECHS);

export const ALL_TECHS: TechDefinition[] = Object.values(TECH_REGISTRY);

export function parseTechId(value: string): TechId | null {
  const result = TechIdSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function getTechsByBranch(branch: TechBranch): TechDefinition[] {
  return ALL_TECHS.filter((tech) => tech.branch === branch);
}
