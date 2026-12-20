import { z } from 'zod';
import { ModifierSpecSchema } from './types';

export const MINOR_GOD_IDS = [
  'ATHENA',
  'HERMES',
  'ARES',
  'PERSEPHONE',
  'APOLLO',
  'DIONYSUS',
  'APHRODITE',
  'ARTEMIS',
  'HEPHAESTUS',
  'HECATE',
  'HELIOS',
  'NIKE',
] as const;

export const MinorGodIdSchema = z.enum(MINOR_GOD_IDS);
export type MinorGodId = z.infer<typeof MinorGodIdSchema>;

export const MinorGodDefinitionSchema = z.object({
  id: MinorGodIdSchema,
  era: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  passiveKey: z.string(),
  modifiers: z.array(ModifierSpecSchema),
  divinePower: z.object({
    id: z.string(),
    faithCost: z.number().int().positive(),
    cooldownSeconds: z.number().int().positive(),
    durationSeconds: z.number().int().nonnegative(),
  }),
  mythicUnitId: z.string(),
});

export type MinorGodDefinition = z.infer<typeof MinorGodDefinitionSchema>;

const RAW_MINOR_GODS: Record<MinorGodId, MinorGodDefinition> = {
  ATHENA: {
    id: 'ATHENA',
    era: 2,
    passiveKey: 'minorGods.ATHENA.passive',
    modifiers: [
      { target: 'wall_defense', operation: 'mul', value: 1.15 },
      { target: 'infantry_defense', operation: 'mul', value: 1.1 },
    ],
    divinePower: {
      id: 'AEGIS_SHIELD',
      faithCost: 80,
      cooldownSeconds: 14400,
      durationSeconds: 3600,
    },
    mythicUnitId: 'MINOTAUR',
  },
  HERMES: {
    id: 'HERMES',
    era: 2,
    passiveKey: 'minorGods.HERMES.passive',
    modifiers: [
      { target: 'fleet_speed', operation: 'mul', value: 1.15 },
      { target: 'cargo_capacity', operation: 'mul', value: 1.2 },
    ],
    divinePower: {
      id: 'FAVORABLE_WIND',
      faithCost: 60,
      cooldownSeconds: 10800,
      durationSeconds: 1800,
    },
    mythicUnitId: 'CENTAUR',
  },
  ARES: {
    id: 'ARES',
    era: 2,
    passiveKey: 'minorGods.ARES.passive',
    modifiers: [{ target: 'infantry_attack', operation: 'mul', value: 1.12 }],
    divinePower: {
      id: 'MARTIAL_FURY',
      faithCost: 85,
      cooldownSeconds: 14400,
      durationSeconds: 3600,
    },
    mythicUnitId: 'CYCLOPS',
  },
  PERSEPHONE: {
    id: 'PERSEPHONE',
    era: 2,
    passiveKey: 'minorGods.PERSEPHONE.passive',
    modifiers: [
      { target: 'grain_production', operation: 'mul', value: 1.12 },
      { target: 'warehouse_protection_ratio', operation: 'add', value: 0.05 },
    ],
    divinePower: {
      id: 'SPRING_HARVEST',
      faithCost: 70,
      cooldownSeconds: 14400,
      durationSeconds: 7200,
    },
    mythicUnitId: 'SATYR',
  },
  APOLLO: {
    id: 'APOLLO',
    era: 3,
    passiveKey: 'minorGods.APOLLO.passive',
    modifiers: [
      { target: 'ranged_attack', operation: 'mul', value: 1.15 },
      { target: 'oracle_range', operation: 'add', value: 2 },
    ],
    divinePower: {
      id: 'DELPHIC_VISION',
      faithCost: 110,
      cooldownSeconds: 18000,
      durationSeconds: 0,
    },
    mythicUnitId: 'SPHINX',
  },
  DIONYSUS: {
    id: 'DIONYSUS',
    era: 3,
    passiveKey: 'minorGods.DIONYSUS.passive',
    modifiers: [
      { target: 'joy_flat', operation: 'add', value: 5 },
      { target: 'cavalry_defense', operation: 'mul', value: 1.12 },
    ],
    divinePower: {
      id: 'DIONYSIAN_FEAST',
      faithCost: 100,
      cooldownSeconds: 18000,
      durationSeconds: 7200,
    },
    mythicUnitId: 'HYDRA',
  },
  APHRODITE: {
    id: 'APHRODITE',
    era: 3,
    passiveKey: 'minorGods.APHRODITE.passive',
    modifiers: [
      { target: 'workers_cap', operation: 'add', value: 12 },
      { target: 'cargo_capacity', operation: 'mul', value: 1.15 },
    ],
    divinePower: {
      id: 'CIVIC_CONCORD',
      faithCost: 95,
      cooldownSeconds: 18000,
      durationSeconds: 7200,
    },
    mythicUnitId: 'SIREN',
  },
  ARTEMIS: {
    id: 'ARTEMIS',
    era: 3,
    passiveKey: 'minorGods.ARTEMIS.passive',
    modifiers: [
      { target: 'pve_reward', operation: 'mul', value: 1.2 },
      { target: 'ranged_attack', operation: 'mul', value: 1.1 },
    ],
    divinePower: {
      id: 'LUNAR_AMBUSH',
      faithCost: 105,
      cooldownSeconds: 18000,
      durationSeconds: 3600,
    },
    mythicUnitId: 'CHIMERA',
  },
  HEPHAESTUS: {
    id: 'HEPHAESTUS',
    era: 4,
    passiveKey: 'minorGods.HEPHAESTUS.passive',
    modifiers: [
      { target: 'gold_production', operation: 'mul', value: 1.15 },
      { target: 'infantry_defense', operation: 'mul', value: 1.15 },
    ],
    divinePower: {
      id: 'DIVINE_FORGE',
      faithCost: 150,
      cooldownSeconds: 21600,
      durationSeconds: 3600,
    },
    mythicUnitId: 'BRONZE_COLOSSUS',
  },
  HECATE: {
    id: 'HECATE',
    era: 4,
    passiveKey: 'minorGods.HECATE.passive',
    modifiers: [
      { target: 'faith_production', operation: 'mul', value: 1.2 },
      { target: 'mythic_power', operation: 'mul', value: 1.15 },
    ],
    divinePower: {
      id: 'VEIL_OF_CROSSROADS',
      faithCost: 140,
      cooldownSeconds: 21600,
      durationSeconds: 7200,
    },
    mythicUnitId: 'EMPUSA',
  },
  HELIOS: {
    id: 'HELIOS',
    era: 4,
    passiveKey: 'minorGods.HELIOS.passive',
    modifiers: [
      { target: 'oracle_range', operation: 'add', value: 3 },
      { target: 'siege_attack', operation: 'mul', value: 1.18 },
    ],
    divinePower: {
      id: 'SOLAR_FIRE',
      faithCost: 160,
      cooldownSeconds: 21600,
      durationSeconds: 0,
    },
    mythicUnitId: 'PHOENIX',
  },
  NIKE: {
    id: 'NIKE',
    era: 4,
    passiveKey: 'minorGods.NIKE.passive',
    modifiers: [
      { target: 'infantry_attack', operation: 'mul', value: 1.15 },
      { target: 'mythic_power', operation: 'mul', value: 1.1 },
    ],
    divinePower: {
      id: 'TRIUMPHAL_MARCH',
      faithCost: 155,
      cooldownSeconds: 21600,
      durationSeconds: 3600,
    },
    mythicUnitId: 'WINGED_PEGASUS',
  },
};

export const MinorGodRegistrySchema = z.record(
  MinorGodIdSchema,
  MinorGodDefinitionSchema
);

export const MINOR_GOD_REGISTRY: Record<MinorGodId, MinorGodDefinition> =
  MinorGodRegistrySchema.parse(RAW_MINOR_GODS);

export const ALL_MINOR_GODS: MinorGodDefinition[] = Object.values(MINOR_GOD_REGISTRY);

export function getMinorGodsByEra(era: 2 | 3 | 4): MinorGodDefinition[] {
  return ALL_MINOR_GODS.filter((god) => god.era === era);
}
