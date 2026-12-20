import { z } from 'zod';
import { BuildingIdSchema } from './buildings';
import { EraNumberSchema } from './types';
import { MilitaryCostSchema, MilitaryPrerequisitesSchema } from './units';

export const DEFENSE_IDS = [
  'WATCHTOWER',
  'BALLISTA',
  'COASTAL_BATTERY',
  'GREEK_FIRE_SIPHON',
] as const;

export const DefenseIdSchema = z.enum(DEFENSE_IDS);
export type DefenseId = z.infer<typeof DefenseIdSchema>;

export const DefenseDefinitionSchema = z.object({
  id: DefenseIdSchema,
  building: BuildingIdSchema,
  minEra: EraNumberSchema,
  isCoastal: z.boolean(),
  prerequisites: MilitaryPrerequisitesSchema,
  cost: MilitaryCostSchema,
  buildTimeSeconds: z.number().positive(),
  attack: z.number().nonnegative(),
  defense: z.number().nonnegative(),
  hp: z.number().positive(),
  antiNavalMultiplier: z.number().positive(),
  antiLandMultiplier: z.number().positive(),
  rebuildRatio: z.number().min(0.5).max(0.7),
});

export type DefenseDefinition = z.infer<typeof DefenseDefinitionSchema>;

const RAW_DEFENSES: Record<DefenseId, DefenseDefinition> = {
  WATCHTOWER: {
    id: 'WATCHTOWER',
    building: 'WALL',
    minEra: 2,
    isCoastal: false,
    prerequisites: {
      buildings: [{ type: 'WALL', level: 1 }],
      techs: [],
      devotions: [],
    },
    cost: { wood: 110, stone: 130, grain: 20, gold: 45, faith: 0, relics: 0 },
    buildTimeSeconds: 75,
    attack: 28,
    defense: 36,
    hp: 120,
    antiNavalMultiplier: 0.7,
    antiLandMultiplier: 1.15,
    rebuildRatio: 0.65,
  },
  BALLISTA: {
    id: 'BALLISTA',
    building: 'WALL',
    minEra: 2,
    isCoastal: false,
    prerequisites: {
      buildings: [{ type: 'WALL', level: 2 }],
      techs: [],
      devotions: [],
    },
    cost: { wood: 185, stone: 150, grain: 30, gold: 95, faith: 0, relics: 0 },
    buildTimeSeconds: 110,
    attack: 62,
    defense: 44,
    hp: 155,
    antiNavalMultiplier: 0.9,
    antiLandMultiplier: 1.35,
    rebuildRatio: 0.6,
  },
  COASTAL_BATTERY: {
    id: 'COASTAL_BATTERY',
    building: 'WALL',
    minEra: 2,
    isCoastal: true,
    prerequisites: {
      buildings: [
        { type: 'WALL', level: 3 },
        { type: 'SHIPYARD', level: 1 },
      ],
      techs: [],
      devotions: [],
    },
    cost: { wood: 210, stone: 240, grain: 25, gold: 130, faith: 0, relics: 0 },
    buildTimeSeconds: 135,
    attack: 74,
    defense: 66,
    hp: 210,
    antiNavalMultiplier: 1.5,
    antiLandMultiplier: 0.65,
    rebuildRatio: 0.62,
  },
  GREEK_FIRE_SIPHON: {
    id: 'GREEK_FIRE_SIPHON',
    building: 'WALL',
    minEra: 3,
    isCoastal: true,
    prerequisites: {
      buildings: [
        { type: 'WALL', level: 5 },
        { type: 'SHIPYARD', level: 3 },
      ],
      techs: [{ techId: 'SIEGE_ENGINEERING', level: 1 }],
      devotions: [],
    },
    cost: { wood: 260, stone: 280, grain: 40, gold: 240, faith: 35, relics: 0 },
    buildTimeSeconds: 195,
    attack: 128,
    defense: 82,
    hp: 260,
    antiNavalMultiplier: 1.65,
    antiLandMultiplier: 1.25,
    rebuildRatio: 0.55,
  },
};

export const DefenseRegistrySchema = z.record(
  DefenseIdSchema,
  DefenseDefinitionSchema
);

export const DEFENSE_REGISTRY: Record<DefenseId, DefenseDefinition> =
  DefenseRegistrySchema.parse(RAW_DEFENSES);

export const ALL_DEFENSES: DefenseDefinition[] = Object.values(DEFENSE_REGISTRY);

export function parseDefenseId(value: string): DefenseId | null {
  const result = DefenseIdSchema.safeParse(value);
  return result.success ? result.data : null;
}
