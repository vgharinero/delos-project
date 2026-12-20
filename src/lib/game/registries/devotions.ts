import { z } from 'zod';
import { EraNumberSchema, ScaledModifierSpecSchema } from './types';

export const DEVOTION_IDS = [
  'TEMPLE_MYSTERIES',
  'SHRINE_ATTUNEMENT',
  'HEROIC_AWAKENING',
  'REALM_CROSSING_RITE',
  'TITAN_SLAYER_RITES',
] as const;

export const DevotionIdSchema = z.enum(DEVOTION_IDS);
export type DevotionId = z.infer<typeof DevotionIdSchema>;

export const DevotionPrerequisiteSchema = z.object({
  devotionId: DevotionIdSchema,
  level: z.number().int().positive(),
});
export type DevotionPrerequisite = z.infer<typeof DevotionPrerequisiteSchema>;

export const DevotionDefinitionSchema = z.object({
  id: DevotionIdSchema,
  minEra: EraNumberSchema,
  requiredTempleLevel: z.number().int().positive(),
  maxLevel: z.number().int().positive(),
  prerequisites: z.array(DevotionPrerequisiteSchema),
  baseFaithCost: z.number().int().positive(),
  costFactor: z.number().positive(),
  baseTimeSeconds: z.number().positive(),
  timeFactor: z.number().positive(),
  unlocksInterRealmCrossing: z.boolean().optional(),
  modifiersPerLevel: z.array(ScaledModifierSpecSchema),
});

export type DevotionDefinition = z.infer<typeof DevotionDefinitionSchema>;

const RAW_DEVOTIONS: Record<DevotionId, DevotionDefinition> = {
  TEMPLE_MYSTERIES: {
    id: 'TEMPLE_MYSTERIES',
    minEra: 2,
    requiredTempleLevel: 2,
    maxLevel: 10,
    prerequisites: [],
    baseFaithCost: 90,
    costFactor: 1.55,
    baseTimeSeconds: 120,
    timeFactor: 1.45,
    modifiersPerLevel: [
      { target: 'faith_production', operation: 'mul', perLevel: 0.08 },
      { target: 'faith_capacity', operation: 'mul', perLevel: 0.1 },
    ],
  },
  SHRINE_ATTUNEMENT: {
    id: 'SHRINE_ATTUNEMENT',
    minEra: 2,
    requiredTempleLevel: 3,
    maxLevel: 8,
    prerequisites: [{ devotionId: 'TEMPLE_MYSTERIES', level: 1 }],
    baseFaithCost: 130,
    costFactor: 1.58,
    baseTimeSeconds: 180,
    timeFactor: 1.48,
    modifiersPerLevel: [
      { target: 'shrine_faith_bonus', operation: 'mul', perLevel: 0.1 },
      { target: 'shrine_defense', operation: 'mul', perLevel: 0.08 },
    ],
  },
  HEROIC_AWAKENING: {
    id: 'HEROIC_AWAKENING',
    minEra: 3,
    requiredTempleLevel: 4,
    maxLevel: 6,
    prerequisites: [{ devotionId: 'TEMPLE_MYSTERIES', level: 2 }],
    baseFaithCost: 180,
    costFactor: 1.65,
    baseTimeSeconds: 240,
    timeFactor: 1.5,
    modifiersPerLevel: [
      { target: 'hero_cap', operation: 'add', perLevel: 1 },
      { target: 'hero_power', operation: 'mul', perLevel: 0.08 },
    ],
  },
  REALM_CROSSING_RITE: {
    id: 'REALM_CROSSING_RITE',
    minEra: 3,
    requiredTempleLevel: 6,
    maxLevel: 1,
    prerequisites: [
      { devotionId: 'TEMPLE_MYSTERIES', level: 3 },
      { devotionId: 'HEROIC_AWAKENING', level: 1 },
      { devotionId: 'SHRINE_ATTUNEMENT', level: 1 },
    ],
    baseFaithCost: 300,
    costFactor: 1,
    baseTimeSeconds: 420,
    timeFactor: 1,
    unlocksInterRealmCrossing: true,
    modifiersPerLevel: [{ target: 'fleet_speed', operation: 'mul', perLevel: 0.05 }],
  },
  TITAN_SLAYER_RITES: {
    id: 'TITAN_SLAYER_RITES',
    minEra: 4,
    requiredTempleLevel: 8,
    maxLevel: 5,
    prerequisites: [{ devotionId: 'REALM_CROSSING_RITE', level: 1 }],
    baseFaithCost: 420,
    costFactor: 1.7,
    baseTimeSeconds: 600,
    timeFactor: 1.55,
    modifiersPerLevel: [
      { target: 'titan_damage', operation: 'mul', perLevel: 0.15 },
      { target: 'titan_relic_loot', operation: 'mul', perLevel: 0.12 },
    ],
  },
};

export const DevotionRegistrySchema = z.record(
  DevotionIdSchema,
  DevotionDefinitionSchema
);

export const DEVOTION_REGISTRY: Record<DevotionId, DevotionDefinition> =
  DevotionRegistrySchema.parse(RAW_DEVOTIONS);

export const ALL_DEVOTIONS: DevotionDefinition[] = Object.values(DEVOTION_REGISTRY);

export function parseDevotionId(value: string): DevotionId | null {
  const result = DevotionIdSchema.safeParse(value);
  return result.success ? result.data : null;
}
