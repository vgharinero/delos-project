import { z } from 'zod';
import { CoreResourceCostSchema, EraNumberSchema } from './types';

export const POI_IDS = [
  'BARBARIAN_CAMP',
  'MONSTER_LAIR',
  'ANCIENT_RUINS',
  'SACRED_SHRINE',
  'REALM_BASTION',
] as const;

export const PoiIdSchema = z.enum(POI_IDS);
export type PoiId = z.infer<typeof PoiIdSchema>;

export const PoiDefinitionSchema = z.object({
  id: PoiIdSchema,
  category: z.enum(['pve', 'pvp_territory', 'pvp_bastion']),
  conquerable: z.boolean(),
  grantsRelics: z.boolean(),
  requiresAllianceAcs: z.boolean(),
  minEra: EraNumberSchema,
  respawnSeconds: z.number().int().nonnegative(),
  perRealmRange: z
    .object({
      min: z.number().int().nonnegative(),
      max: z.number().int().nonnegative(),
    })
    .optional(),
  baseRewards: CoreResourceCostSchema.extend({
    ambrosia: z.number().nonnegative(),
  }),
  nameKeys: z.array(z.string()).min(1),
});

export type PoiDefinition = z.infer<typeof PoiDefinitionSchema>;

const RAW_POIS: Record<PoiId, PoiDefinition> = {
  BARBARIAN_CAMP: {
    id: 'BARBARIAN_CAMP',
    category: 'pve',
    conquerable: false,
    grantsRelics: false,
    requiresAllianceAcs: false,
    minEra: 1,
    respawnSeconds: 3600,
    baseRewards: { wood: 260, stone: 200, grain: 180, gold: 160, ambrosia: 3 },
    nameKeys: ['thracian_raiders', 'corsair_outpost', 'pelasgian_warband'],
  },
  MONSTER_LAIR: {
    id: 'MONSTER_LAIR',
    category: 'pve',
    conquerable: false,
    grantsRelics: true,
    requiresAllianceAcs: false,
    minEra: 1,
    respawnSeconds: 7200,
    baseRewards: { wood: 180, stone: 140, grain: 100, gold: 220, ambrosia: 8 },
    nameKeys: [
      'hydra_cove',
      'cyclops_ridge',
      'minotaur_labyrinth',
      'harpy_crag',
    ],
  },
  ANCIENT_RUINS: {
    id: 'ANCIENT_RUINS',
    category: 'pve',
    conquerable: false,
    grantsRelics: true,
    requiresAllianceAcs: false,
    minEra: 1,
    respawnSeconds: 10800,
    baseRewards: { wood: 210, stone: 240, grain: 90, gold: 260, ambrosia: 10 },
    nameKeys: ['mycenaean_vault', 'minoan_palace', 'bronze_citadel'],
  },
  SACRED_SHRINE: {
    id: 'SACRED_SHRINE',
    category: 'pvp_territory',
    conquerable: true,
    grantsRelics: true,
    requiresAllianceAcs: false,
    minEra: 2,
    respawnSeconds: 0,
    perRealmRange: { min: 3, max: 5 },
    baseRewards: { wood: 90, stone: 120, grain: 140, gold: 200, ambrosia: 12 },
    nameKeys: ['oracle_stone', 'oracle_spring', 'sunken_altar'],
  },
  REALM_BASTION: {
    id: 'REALM_BASTION',
    category: 'pvp_bastion',
    conquerable: true,
    grantsRelics: true,
    requiresAllianceAcs: true,
    minEra: 3,
    respawnSeconds: 0,
    perRealmRange: { min: 1, max: 1 },
    baseRewards: { wood: 400, stone: 450, grain: 300, gold: 500, ambrosia: 25 },
    nameKeys: ['realm_bastion'],
  },
};

export const PoiRegistrySchema = z.record(PoiIdSchema, PoiDefinitionSchema);

export const POI_REGISTRY: Record<PoiId, PoiDefinition> =
  PoiRegistrySchema.parse(RAW_POIS);

export const ALL_POIS: PoiDefinition[] = Object.values(POI_REGISTRY);

export const POI_BASE_REWARDS: Record<
  PoiId,
  { wood: number; stone: number; grain: number; gold: number; ambrosia: number }
> = Object.fromEntries(
  ALL_POIS.map((poi) => [poi.id, poi.baseRewards])
) as Record<
  PoiId,
  { wood: number; stone: number; grain: number; gold: number; ambrosia: number }
>;
