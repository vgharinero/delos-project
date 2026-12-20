import { z } from 'zod';

export const CoreResourceKeySchema = z.enum(['wood', 'stone', 'grain', 'gold']);
export type CoreResourceKey = z.infer<typeof CoreResourceKeySchema>;

export const ResourceKeySchema = z.enum(['wood', 'stone', 'grain', 'gold', 'faith']);
export type ResourceKey = z.infer<typeof ResourceKeySchema>;

export const CoreResourceCostSchema = z.object({
  wood: z.number().nonnegative(),
  stone: z.number().nonnegative(),
  grain: z.number().nonnegative(),
  gold: z.number().nonnegative(),
});
export type CoreResourceCost = z.infer<typeof CoreResourceCostSchema>;

export const EraNumberSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type EraNumber = z.infer<typeof EraNumberSchema>;

export const EraIdSchema = z.enum(['ARCHAIC', 'CLASSICAL', 'HEROIC', 'MYTHIC']);
export type EraId = z.infer<typeof EraIdSchema>;

export const NightTruceModeSchema = z.enum(['OFF', 'DEFENSE_BONUS', 'STRICT_BLOCK']);
export type NightTruceMode = z.infer<typeof NightTruceModeSchema>;

export const BuildingCategorySchema = z.enum([
  'resource',
  'civic',
  'knowledge',
  'military',
]);
export type BuildingCategory = z.infer<typeof BuildingCategorySchema>;

export const MODIFIER_SOURCE_ORDER = [
  'major_god',
  'minor_god',
  'realm',
  'era',
  'tech',
  'devotion',
  'shrine',
  'bastion',
  'divine_power',
  'terrain',
  'doctrine',
  'server_config',
] as const;

export const ModifierSourceSchema = z.enum(MODIFIER_SOURCE_ORDER);
export type ModifierSource = z.infer<typeof ModifierSourceSchema>;

export const ModifierOperationSchema = z.enum(['add', 'mul']);
export type ModifierOperation = z.infer<typeof ModifierOperationSchema>;

export const ModifierTargetSchema = z.enum([
  'wood_production',
  'stone_production',
  'grain_production',
  'gold_production',
  'faith_production',
  'storage_capacity',
  'faith_capacity',
  'warehouse_protection_ratio',
  'workers_cap',
  'joy_flat',
  'build_time',
  'fleet_speed',
  'wall_defense',
  'infantry_attack',
  'infantry_defense',
  'ranged_attack',
  'cavalry_defense',
  'siege_attack',
  'mythic_power',
  'pve_reward',
  'oracle_range',
  'cargo_capacity',
  'research_time',
  'polis_cap',
  'cavalry_attack',
  'unit_armor',
  'ship_hull',
  'espionage_power',
  'counter_espionage',
  'hero_cap',
  'hero_power',
  'shrine_faith_bonus',
  'shrine_defense',
  'titan_damage',
  'titan_relic_loot',
  'upkeep_cost',
  'damage_taken',
  'expedition_attack',
  'siege_burn',
  'delphic_reveal',
  'defensive_moral',
]);
export type ModifierTarget = z.infer<typeof ModifierTargetSchema>;

export const ModifierSpecSchema = z.object({
  target: ModifierTargetSchema,
  operation: ModifierOperationSchema,
  value: z.number(),
  labelKey: z.string().optional(),
});
export type ModifierSpec = z.infer<typeof ModifierSpecSchema>;

export const ScaledModifierSpecSchema = z.object({
  target: ModifierTargetSchema,
  operation: ModifierOperationSchema,
  perLevel: z.number(),
  labelKey: z.string().optional(),
});
export type ScaledModifierSpec = z.infer<typeof ScaledModifierSpecSchema>;
