import { z } from 'zod';
import { MINOR_GOD_REGISTRY, MinorGodIdSchema, type MinorGodId } from './minor-gods';
import { ModifierSpecSchema } from './types';

export const DIVINE_POWER_IDS = [
  'AEGIS_SHIELD',
  'FAVORABLE_WIND',
  'MARTIAL_FURY',
  'SPRING_HARVEST',
  'DELPHIC_VISION',
  'DIONYSIAN_FEAST',
  'CIVIC_CONCORD',
  'LUNAR_AMBUSH',
  'DIVINE_FORGE',
  'VEIL_OF_CROSSROADS',
  'SOLAR_FIRE',
  'TRIUMPHAL_MARCH',
] as const;

export const DivinePowerIdSchema = z.enum(DIVINE_POWER_IDS);
export type DivinePowerId = z.infer<typeof DivinePowerIdSchema>;

export const DivinePowerScopeSchema = z.enum([
  'polis',
  'fleet',
  'expedition',
  'target_polis',
  'shrine',
]);
export type DivinePowerScope = z.infer<typeof DivinePowerScopeSchema>;

export const DivinePowerCategorySchema = z.enum([
  'economy',
  'civic',
  'defense',
  'combat',
  'map',
]);
export type DivinePowerCategory = z.infer<typeof DivinePowerCategorySchema>;

export const DivinePowerEffectModeSchema = z.enum([
  'polis_buff',
  'combat_contract',
  'map_contract',
]);
export type DivinePowerEffectMode = z.infer<typeof DivinePowerEffectModeSchema>;

export const DivinePowerDefinitionSchema = z.object({
  id: DivinePowerIdSchema,
  minorGodId: MinorGodIdSchema,
  era: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  scope: DivinePowerScopeSchema,
  category: DivinePowerCategorySchema,
  effectMode: DivinePowerEffectModeSchema,
  faithCost: z.number().int().positive(),
  cooldownSeconds: z.number().int().positive(),
  durationSeconds: z.number().int().nonnegative(),
  modifiers: z.array(ModifierSpecSchema),
});

export type DivinePowerDefinition = z.infer<typeof DivinePowerDefinitionSchema>;

const RAW_DIVINE_POWERS: Record<DivinePowerId, DivinePowerDefinition> = {
  AEGIS_SHIELD: {
    id: 'AEGIS_SHIELD',
    minorGodId: 'ATHENA',
    era: MINOR_GOD_REGISTRY.ATHENA.era,
    scope: 'polis',
    category: 'defense',
    effectMode: 'polis_buff',
    faithCost: MINOR_GOD_REGISTRY.ATHENA.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.ATHENA.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.ATHENA.divinePower.durationSeconds,
    modifiers: [
      { target: 'damage_taken', operation: 'mul', value: 0.75 },
      { target: 'wall_defense', operation: 'mul', value: 1.25 },
    ],
  },
  FAVORABLE_WIND: {
    id: 'FAVORABLE_WIND',
    minorGodId: 'HERMES',
    era: MINOR_GOD_REGISTRY.HERMES.era,
    scope: 'fleet',
    category: 'map',
    effectMode: 'map_contract',
    faithCost: MINOR_GOD_REGISTRY.HERMES.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.HERMES.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.HERMES.divinePower.durationSeconds,
    modifiers: [{ target: 'fleet_speed', operation: 'mul', value: 1.3 }],
  },
  MARTIAL_FURY: {
    id: 'MARTIAL_FURY',
    minorGodId: 'ARES',
    era: MINOR_GOD_REGISTRY.ARES.era,
    scope: 'expedition',
    category: 'combat',
    effectMode: 'combat_contract',
    faithCost: MINOR_GOD_REGISTRY.ARES.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.ARES.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.ARES.divinePower.durationSeconds,
    modifiers: [
      { target: 'expedition_attack', operation: 'mul', value: 1.2 },
      { target: 'infantry_attack', operation: 'mul', value: 1.15 },
    ],
  },
  SPRING_HARVEST: {
    id: 'SPRING_HARVEST',
    minorGodId: 'PERSEPHONE',
    era: MINOR_GOD_REGISTRY.PERSEPHONE.era,
    scope: 'polis',
    category: 'economy',
    effectMode: 'polis_buff',
    faithCost: MINOR_GOD_REGISTRY.PERSEPHONE.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.PERSEPHONE.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.PERSEPHONE.divinePower.durationSeconds,
    modifiers: [{ target: 'grain_production', operation: 'mul', value: 1.35 }],
  },
  DELPHIC_VISION: {
    id: 'DELPHIC_VISION',
    minorGodId: 'APOLLO',
    era: MINOR_GOD_REGISTRY.APOLLO.era,
    scope: 'target_polis',
    category: 'map',
    effectMode: 'map_contract',
    faithCost: MINOR_GOD_REGISTRY.APOLLO.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.APOLLO.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.APOLLO.divinePower.durationSeconds,
    modifiers: [{ target: 'delphic_reveal', operation: 'add', value: 1 }],
  },
  DIONYSIAN_FEAST: {
    id: 'DIONYSIAN_FEAST',
    minorGodId: 'DIONYSUS',
    era: MINOR_GOD_REGISTRY.DIONYSUS.era,
    scope: 'polis',
    category: 'civic',
    effectMode: 'polis_buff',
    faithCost: MINOR_GOD_REGISTRY.DIONYSUS.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.DIONYSUS.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.DIONYSUS.divinePower.durationSeconds,
    modifiers: [
      { target: 'joy_flat', operation: 'add', value: 12 },
      { target: 'defensive_moral', operation: 'mul', value: 1.15 },
    ],
  },
  CIVIC_CONCORD: {
    id: 'CIVIC_CONCORD',
    minorGodId: 'APHRODITE',
    era: MINOR_GOD_REGISTRY.APHRODITE.era,
    scope: 'polis',
    category: 'civic',
    effectMode: 'polis_buff',
    faithCost: MINOR_GOD_REGISTRY.APHRODITE.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.APHRODITE.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.APHRODITE.divinePower.durationSeconds,
    modifiers: [
      { target: 'upkeep_cost', operation: 'mul', value: 0.75 },
      { target: 'build_time', operation: 'mul', value: 0.85 },
      { target: 'workers_cap', operation: 'add', value: 10 },
    ],
  },
  LUNAR_AMBUSH: {
    id: 'LUNAR_AMBUSH',
    minorGodId: 'ARTEMIS',
    era: MINOR_GOD_REGISTRY.ARTEMIS.era,
    scope: 'shrine',
    category: 'combat',
    effectMode: 'combat_contract',
    faithCost: MINOR_GOD_REGISTRY.ARTEMIS.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.ARTEMIS.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.ARTEMIS.divinePower.durationSeconds,
    modifiers: [
      { target: 'shrine_defense', operation: 'mul', value: 1.25 },
      { target: 'ranged_attack', operation: 'mul', value: 1.15 },
    ],
  },
  DIVINE_FORGE: {
    id: 'DIVINE_FORGE',
    minorGodId: 'HEPHAESTUS',
    era: MINOR_GOD_REGISTRY.HEPHAESTUS.era,
    scope: 'polis',
    category: 'economy',
    effectMode: 'polis_buff',
    faithCost: MINOR_GOD_REGISTRY.HEPHAESTUS.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.HEPHAESTUS.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.HEPHAESTUS.divinePower.durationSeconds,
    modifiers: [
      { target: 'unit_armor', operation: 'mul', value: 1.25 },
      { target: 'gold_production', operation: 'mul', value: 1.2 },
    ],
  },
  VEIL_OF_CROSSROADS: {
    id: 'VEIL_OF_CROSSROADS',
    minorGodId: 'HECATE',
    era: MINOR_GOD_REGISTRY.HECATE.era,
    scope: 'polis',
    category: 'civic',
    effectMode: 'polis_buff',
    faithCost: MINOR_GOD_REGISTRY.HECATE.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.HECATE.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.HECATE.divinePower.durationSeconds,
    modifiers: [
      { target: 'counter_espionage', operation: 'add', value: 5 },
      { target: 'faith_production', operation: 'mul', value: 1.2 },
    ],
  },
  SOLAR_FIRE: {
    id: 'SOLAR_FIRE',
    minorGodId: 'HELIOS',
    era: MINOR_GOD_REGISTRY.HELIOS.era,
    scope: 'target_polis',
    category: 'combat',
    effectMode: 'combat_contract',
    faithCost: MINOR_GOD_REGISTRY.HELIOS.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.HELIOS.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.HELIOS.divinePower.durationSeconds,
    modifiers: [{ target: 'siege_burn', operation: 'add', value: 0.15 }],
  },
  TRIUMPHAL_MARCH: {
    id: 'TRIUMPHAL_MARCH',
    minorGodId: 'NIKE',
    era: MINOR_GOD_REGISTRY.NIKE.era,
    scope: 'expedition',
    category: 'combat',
    effectMode: 'combat_contract',
    faithCost: MINOR_GOD_REGISTRY.NIKE.divinePower.faithCost,
    cooldownSeconds: MINOR_GOD_REGISTRY.NIKE.divinePower.cooldownSeconds,
    durationSeconds: MINOR_GOD_REGISTRY.NIKE.divinePower.durationSeconds,
    modifiers: [
      { target: 'expedition_attack', operation: 'mul', value: 1.25 },
      { target: 'titan_damage', operation: 'mul', value: 1.2 },
    ],
  },
};

export const DivinePowerRegistrySchema = z.record(
  DivinePowerIdSchema,
  DivinePowerDefinitionSchema
);

export const DIVINE_POWER_REGISTRY: Record<DivinePowerId, DivinePowerDefinition> =
  DivinePowerRegistrySchema.parse(RAW_DIVINE_POWERS);

export const ALL_DIVINE_POWERS: DivinePowerDefinition[] = Object.values(
  DIVINE_POWER_REGISTRY
);

export function parseDivinePowerId(value: string): DivinePowerId | null {
  const result = DivinePowerIdSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function getDivinePowerByMinorGod(
  minorGodId: MinorGodId
): DivinePowerDefinition {
  const found = ALL_DIVINE_POWERS.find((p) => p.minorGodId === minorGodId);
  if (!found) {
    throw new Error(`No divine power registered for minor god: ${minorGodId}`);
  }
  return found;
}
