import { z } from 'zod';
import {
  CoreResourceCostSchema,
  EraIdSchema,
  EraNumberSchema,
  ModifierSpecSchema,
  type EraId,
  type EraNumber,
} from './types';

export const EraDefinitionSchema = z.object({
  id: EraIdSchema,
  number: EraNumberSchema,
  roman: z.enum(['I', 'II', 'III', 'IV']),
  grantsMinorGodChoice: z.boolean(),
  unlocksSeaTravel: z.boolean(),
  unlocksInterRealmTravel: z.boolean(),
  unlocksTitans: z.boolean(),
  ascendDurationSeconds: z.number().int().nonnegative(),
  modifiers: z.array(ModifierSpecSchema),
  requirements: z.object({
    agoraLevel: z.number().int().nonnegative(),
    academyLevel: z.number().int().nonnegative(),
    templeLevel: z.number().int().nonnegative(),
    cost: CoreResourceCostSchema,
  }),
});

export type EraDefinition = z.infer<typeof EraDefinitionSchema>;

const RAW_ERAS: Record<EraId, EraDefinition> = {
  ARCHAIC: {
    id: 'ARCHAIC',
    number: 1,
    roman: 'I',
    grantsMinorGodChoice: false,
    unlocksSeaTravel: false,
    unlocksInterRealmTravel: false,
    unlocksTitans: false,
    ascendDurationSeconds: 0,
    modifiers: [],
    requirements: {
      agoraLevel: 1,
      academyLevel: 0,
      templeLevel: 0,
      cost: { wood: 0, stone: 0, grain: 0, gold: 0 },
    },
  },
  CLASSICAL: {
    id: 'CLASSICAL',
    number: 2,
    roman: 'II',
    grantsMinorGodChoice: true,
    unlocksSeaTravel: true,
    unlocksInterRealmTravel: false,
    unlocksTitans: false,
    ascendDurationSeconds: 180,
    modifiers: [
      { target: 'workers_cap', operation: 'add', value: 4 },
      { target: 'storage_capacity', operation: 'mul', value: 1.05 },
    ],
    requirements: {
      agoraLevel: 2,
      academyLevel: 0,
      templeLevel: 0,
      cost: { wood: 400, stone: 350, grain: 300, gold: 150 },
    },
  },
  HEROIC: {
    id: 'HEROIC',
    number: 3,
    roman: 'III',
    grantsMinorGodChoice: true,
    unlocksSeaTravel: true,
    unlocksInterRealmTravel: true,
    unlocksTitans: false,
    ascendDurationSeconds: 600,
    modifiers: [
      { target: 'workers_cap', operation: 'add', value: 10 },
      { target: 'storage_capacity', operation: 'mul', value: 1.1 },
      { target: 'faith_capacity', operation: 'mul', value: 1.1 },
    ],
    requirements: {
      agoraLevel: 5,
      academyLevel: 3,
      templeLevel: 3,
      cost: { wood: 1600, stone: 1500, grain: 1200, gold: 900 },
    },
  },
  MYTHIC: {
    id: 'MYTHIC',
    number: 4,
    roman: 'IV',
    grantsMinorGodChoice: true,
    unlocksSeaTravel: true,
    unlocksInterRealmTravel: true,
    unlocksTitans: true,
    ascendDurationSeconds: 1800,
    modifiers: [
      { target: 'workers_cap', operation: 'add', value: 18 },
      { target: 'storage_capacity', operation: 'mul', value: 1.15 },
      { target: 'faith_capacity', operation: 'mul', value: 1.2 },
      { target: 'faith_production', operation: 'mul', value: 1.1 },
    ],
    requirements: {
      agoraLevel: 9,
      academyLevel: 6,
      templeLevel: 6,
      cost: { wood: 5000, stone: 4800, grain: 3600, gold: 3200 },
    },
  },
};

export const EraRegistrySchema = z.record(EraIdSchema, EraDefinitionSchema);

export const ERA_REGISTRY: Record<EraId, EraDefinition> =
  EraRegistrySchema.parse(RAW_ERAS);

export const ALL_ERAS: EraDefinition[] = Object.values(ERA_REGISTRY).sort(
  (a, b) => a.number - b.number
);

export function getEraById(id: EraId): EraDefinition {
  return ERA_REGISTRY[id];
}

export function getEraByNumber(eraNumber: EraNumber): EraDefinition {
  const found = ALL_ERAS.find((era) => era.number === eraNumber);
  if (!found) {
    throw new Error(`Unknown era number: ${eraNumber}`);
  }
  return found;
}
